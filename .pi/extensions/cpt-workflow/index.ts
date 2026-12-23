/**
 * CPT workflow extension for pi.
 *
 * pi already reads the kit's core without an adapter: `AGENTS.md` is a context file and `.agents/skills/` is a
 * discovery path. Two promises are left to prose, and this extension is the tool that keeps them:
 *
 * 1. The doc set stays clean. After an edit under `docs/`, the same verifier the Claude Code adapter runs from its
 *    `PostToolUse` hook runs here, and its output is appended to the tool result the model already reads. The
 *    generated indexes are checked but never rewritten — regenerating one while the model is reading it would change
 *    the file under it.
 * 2. The rules are reachable. pi loads `AGENTS.md`, never `.agents/rules/`, so the rule files are named in the system
 *    prompt and the model reads the one its task needs.
 *
 * The footer status `cpt-docs` names the docs state from the start of a session: a check-only run at `session_start`
 * sets it, and only a later verifier run moves it (pi keeps a status until it is set again). Above the editor sits
 * either the next stories or the active story's five stages, and the working line names the story the agent is on.
 *
 * This directory is one extension: pi discovers `.pi/extensions/<name>/index.ts` and loads it together with the modules
 * beside it, so each part of the workflow has a file of its own. Installed by `install.sh` as a directory; CPT-owned like
 * `.agents/`, so `--force` replaces it and `--uninstall` removes it.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { loadCatalog, mentionedIds, registerIdCompletion, type CatalogEntry } from "./catalog.ts";
import { cutToWidth, fitSides, type PlainComponent } from "./format.ts";
import { guardDoneCall, type GuardDialog, type StoryEditInput } from "./guard.ts";
import { QUERY, VERIFIER, findRoot, headerLines, readStats, ruleFiles, storyIdOf } from "./project.ts";
import {
	catalogEntryOf,
	currentStage,
	gitDirOf,
	listStories,
	readStory,
	reviewVerdict,
	stagesOf,
	type StoryRow,
	type StoryState,
} from "./story.ts";
import { ViewerServer, defaultHost, type HostEnvironment } from "./server.ts";
import { QUERY_TOOLS, runQuery, type Exec } from "./tools.ts";
import { FILE_TOOLS, GENERATED_INDEXES, STATUS_KEY, STOPPED, couldNotRun, spawnError, statusFrom, warningsFrom } from "./verify.ts";
import { nextLines, storyLines, type NextEntry, type NextView } from "./widgets.ts";

/** How long the board waits for the server's `local:` line before notifying what it knows (§ 4). */
const WAIT_FOR_URL = 3_000;

/** A story that resolved to nothing: every stage unmet, so the first one is current. */
const UNKNOWN: StoryState = { id: "", title: "", status: "", priority: "", size: "", dependsOn: [], acMet: 0, acTotal: 0, red: null };

/** What the widgets and the working line need from a pi context, as both handlers see it. */
interface StoryCtx {
	ui: {
		notify?(message: string, type?: string): void;
		setWidget?(key: string, content: ((tui: unknown, theme: unknown) => PlainComponent) | undefined): void;
		setWorkingMessage?(message?: string): void;
	};
}

/** What the board needs from a pi context: whether there is a UI, and where to say the URL. */
interface BoardCtx {
	hasUI?: boolean;
	ui: { notify?(message: string, type?: string): void };
}

interface ScreenCtx extends StoryCtx {
	hasUI?: boolean;
	getContextUsage?: () => { percent: number | null } | undefined;
	ui: StoryCtx["ui"] & {
		setHeader?: (factory: (tui: { requestRender(): void }) => PlainComponent) => void;
		setFooter?: (
			factory: (
				tui: { requestRender(): void },
				_theme: unknown,
				footerData: { getGitBranch(): string | null; getExtensionStatuses(): ReadonlyMap<string, string> },
			) => PlainComponent,
		) => void;
	};
}

export default function cptWorkflow(pi: ExtensionAPI, host: HostEnvironment = defaultHost()) {
	const exec: Exec = (command, args, options) => pi.exec(command, args, options);
	let root = "";
	let rules: string[] = [];
	let toolsRegistered = false;

	/** Once per extension instance, and only in a project whose kit ships the query script (EPIC-16 and later). */
	function registerQueryTools() {
		if (toolsRegistered || !fs.existsSync(path.join(root, QUERY))) return;
		toolsRegistered = true;
		for (const tool of QUERY_TOOLS) {
			pi.registerTool({
				name: tool.name,
				label: tool.label,
				description: tool.description,
				promptSnippet: tool.description,
				promptGuidelines: [tool.guideline],
				parameters: tool.parameters as never,
				execute: (_id: string, params: Record<string, unknown>, signal: AbortSignal | undefined) => runQuery(exec, root, tool, params, signal),
				...(tool.renderResult === undefined ? {} : { renderResult: tool.renderResult }),
			} as never);
		}
	}

	/** Every mounted component's redraw hook; a verifier run asks pi to draw them again (US-PIA-004 AC4). */
	const redraws: (() => void)[] = [];

	/** What the editor's `#` completes from, read at session start and after each docs edit (US-PIA-006). */
	let catalog: CatalogEntry[] = [];
	/** True when a `list` call did not answer, so no id can be trusted from this session; completion then delegates. */
	let catalogFailed = false;
	/** The once-per-session warning that names the command which failed. */
	let catalogWarned = false;

	/** The branch pi's footer reports, once it has mounted; the active story is read from it (rule 04 § 1). */
	let branch: string | null = null;
	/** True once pi handed the footer its data, so a null branch means "no branch", not "not known yet". */
	let branchReported = false;
	/** What the widgets draw, refreshed at session start and after every edit that can change it (§ 4). */
	let nextView: NextView = { ready: 0, progress: 0, entries: [] };
	/** The id the branch names, or null — the two widgets never show together (§ 5). */
	let activeId: string | null = null;
	let activeState: StoryState | null = null;
	let activeVerdict: string | null = null;
	/** The active story's stage name, or `no story`: the footer's right part ends with it (AC4). */
	let activeLabel = "no story";

	/** The viewer's server: one process per session, started by the first board open (US-PIA-010). */
	let viewer: ViewerServer | null = null;

	/** The session's server, started or not. */
	function viewerServer(): ViewerServer {
		if (viewer === null) viewer = new ViewerServer(host, root);
		return viewer;
	}

	/**
	 * Open the board in the browser (AC1): start the viewer's server once per session, then hand over its URL. Nothing is
	 * drawn in the terminal, no turn is taken, and no story's status changes.
	 */
	async function openBoard(ctx: BoardCtx) {
		if (ctx.hasUI !== true) {
			ctx.ui.notify?.("the board needs pi's interactive mode", "warning");
			return;
		}
		const server = viewerServer();
		server.start();
		const url = await server.url(WAIT_FOR_URL);
		ctx.ui.notify?.(`CPT board: ${url ?? server.statusLine()}`);
	}

	/** The branch, from pi's footer when it has mounted and from git until then. */
	async function readBranch(): Promise<string | null> {
		if (branch !== null || branchReported) return branch;
		try {
			const result = await exec("git", ["branch", "--show-current"], { cwd: root, timeout: 5_000 });
			if (result.code !== 0) return null;
			const name = result.stdout.trim();
			return name === "" ? null : name;
		} catch {
			return null;
		}
	}

	/**
	 * The story table and the ids the editor completes from, in one read: a `docs/` edit can add an id anywhere, so this
	 * follows every edit (US-PIA-006 AC5), while the story state below follows the edits that can move it.
	 */
	async function refreshCatalog(ctx: StoryCtx) {
		const table = await listStories(exec, root);
		const loaded = await loadCatalog(exec, root, table.rows.map(catalogEntryOf));
		catalog = loaded.entries;
		catalogFailed = table.failed || loaded.failed;
		if (catalogFailed && !catalogWarned && typeof ctx.ui.notify === "function") {
			catalogWarned = true;
			ctx.ui.notify(`CPT: \`${table.failed ? table.command : loaded.command}\` failed, so id completion is off for this session.`, "warning");
		}
		return table;
	}

	/**
	 * One read of the story state: the table, then either the active story — its § 3 ticks, its `Red:` line and its saved
	 * review verdict — or the ready stories with their pack sizes.
	 */
	async function refreshStoryState(ctx: StoryCtx) {
		const table = await refreshCatalog(ctx);
		const id = storyIdOf(await readBranch());
		activeId = id;
		activeState = null;
		activeVerdict = null;
		nextView = { ready: 0, progress: 0, entries: [] };
		if (id === null) {
			activeLabel = "no story";
			nextView = await nextUp(table);
		} else {
			activeState = await readStory(exec, root, id);
			activeVerdict = reviewVerdict(root, id);
			activeLabel = `${id} ${currentStage(stagesOf(activeState ?? UNKNOWN, activeVerdict))}`;
		}
		paintWidgets(ctx, id);
	}

	/** The ready stories by priority then id (at most three), every in-progress story, and why each is worth picking. */
	async function nextUp(table: { rows: StoryRow[]; failed: boolean; command: string }): Promise<NextView> {
		const view: NextView = { ready: 0, progress: 0, entries: [] };
		if (table.failed) {
			view.note = `\`${table.command}\` failed`;
			return view;
		}
		const done = new Set(table.rows.filter((row) => row.status === "done").map((row) => row.id));
		const ready = table.rows
			.filter((row) => row.status === "ready")
			.sort((a, b) => (a.priority < b.priority ? -1 : a.priority > b.priority ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
		const progress = table.rows
		.filter((row) => row.status === "in-progress")
		.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
		view.ready = ready.length;
		view.progress = progress.length;
		for (const row of ready.slice(0, 3)) {
			const waiting = row.dependsOn.find((id) => !done.has(id));
			// A story that waits says what it waits for instead of its size: the size would not explain why it is idle.
			view.entries.push({ row, ending: waiting === undefined ? await packSize(row.id) : `waits ${waiting}` });
		}
		for (const row of progress) {
			const state = await readStory(exec, root, row.id);
			view.entries.push({ row, ending: state === null ? "AC ?" : `AC ${state.acMet}/${state.acTotal}` });
		}
		return view;
	}

	/** `pack <n> w` for one story, or `pack ?` when the call did not answer — the story is listed either way (§ 5). */
	async function packSize(id: string): Promise<string> {
		try {
			const result = await exec("node", [path.join(root, QUERY), "pack", id], { cwd: root, timeout: 5_000 });
			const total = /^total: (\d+) words$/m.exec(result.stdout)?.[1];
			return total === undefined || result.killed === true ? "pack ?" : `pack ${total} w`;
		} catch {
			return "pack ?";
		}
	}

	/** Draw the widget the branch calls for, clear the other, and name the stage in the working line (US-PIA-007). */
	function paintWidgets(ctx: StoryCtx, id: string | null) {
		if (typeof ctx.ui.setWidget === "function") {
			if (id === null) {
				ctx.ui.setWidget("cpt-story", undefined);
				const view = nextView;
				ctx.ui.setWidget("cpt-next", () => ({ invalidate() {}, render: (width: number) => nextLines(view, width) }));
			} else {
				ctx.ui.setWidget("cpt-next", undefined);
				const state = activeState;
				ctx.ui.setWidget("cpt-story", () => ({ invalidate() {}, render: (width: number) => storyLines(state, id, activeVerdict, width) }));
			}
		}
		if (typeof ctx.ui.setWorkingMessage !== "function") return;
		if (id !== null && activeState !== null) ctx.ui.setWorkingMessage(`cpt-ship · ${id} · ${currentStage(stagesOf(activeState, activeVerdict))}`);
		else ctx.ui.setWorkingMessage();
	}

	/** Re-read `AGENTS.md`, the manifest and the backlog, and ask pi to draw both components again. */
	function refreshScreen() {
		for (const redraw of redraws) redraw();
	}

	// US-PIA-010 § 4, as reworked by US-PIA-011: `/cpt-board` alone reaches the browser board. There is no shortcut:
	// the `ctrl+b` US-PIA-010 registered is pi's built-in `tui.editor.cursorLeft`, so pi logged an extension
	// shortcut conflict at every start (CR-2026-12-13-pi-board-shortcut-removed). The handler answers without a UI.
	pi.registerCommand("cpt-board", {
		description: "Start the docs viewer and show the backlog board's URL",
		handler: (_args: string, ctx: unknown) => openBoard(ctx as BoardCtx),
	});

	// AC3: the server this extension started is stopped with the session; pi makes a new extension instance per session.
	pi.on("session_shutdown", () => {
		viewer?.stop();
	});

	pi.on("session_start", async (_event, ctx) => {
		root = findRoot(ctx.cwd);
		rules = root ? ruleFiles(root) : [];
		if (root) registerQueryTools();
		// The footer is the only reader of this check, so a session without one skips it. Check only: nothing has been
		// asked for yet, so nothing is rewritten. pi awaits this handler and no turn (so no abort signal) exists yet, so
		// the run gets a short timeout of its own — the verifier's budget is 2 s.
		if (!root || !ctx.hasUI) return;
		setHeaderAndFooter(ctx as unknown as ScreenCtx);
		try {
			const result = await exec("node", [path.join(root, VERIFIER)], { cwd: root, timeout: 5_000 });
			ctx.ui.setStatus(STATUS_KEY, statusFrom(result.code, `${result.stdout}${result.stderr}`, result.killed));
		} catch {
			ctx.ui.setStatus(STATUS_KEY, "CPT: verifier failed");
		}
		refreshScreen();
		await refreshStoryState(ctx as unknown as StoryCtx);
		registerIdCompletion(ctx, { get entries() { return catalog; }, get failed() { return catalogFailed; } });
	});

	/**
	 * The header (US-PIA-004 § 4) above the chat and the footer below the editor, from the verifier's own counts. Both are
	 * plain `{ render(width), invalidate() }` objects, so nothing here imports pi's TUI and the suite needs no UI.
	 */
	function setHeaderAndFooter(ctx: ScreenCtx) {
		if (typeof ctx.ui.setHeader !== "function" || typeof ctx.ui.setFooter !== "function") return;
		const project = root;
		ctx.ui.setHeader(() => ({
			invalidate() {},
			render: (width: number) => headerLines(project).map((line) => cutToWidth(line, width)),
		}));
		ctx.ui.setFooter((tui, _theme, footerData) => {
			redraws.push(() => tui.requestRender());
			// The branch is pi's, and it is the only source of the active story (rule 04 § 1). pi hands it to the footer
			// when it mounts, which is before the first draw — so the widget load that follows reads it from here.
			branch = footerData.getGitBranch();
			branchReported = true;
			return {
				invalidate() {},
				render(width: number) {
					const usage = ctx.getContextUsage?.();
					const percent = usage?.percent ?? null;
					const left = `${branch ?? "no branch"}${percent === null ? "" : ` · ctx ${Math.round(percent)}%`}`;
					const statuses = [...footerData.getExtensionStatuses()];
					const own = statuses.find(([key]) => key === STATUS_KEY)?.[1];
					const stats = readStats(project);
					const parts = [
						own === undefined ? undefined : own.replace(/\u001b\[[0-9;]*m/g, ""),
						stats?.open === undefined ? undefined : `OQ ${stats.open}`,
						activeLabel,
						...statuses.filter(([key]) => key !== STATUS_KEY).map(([, text]) => text.replace(/\u001b\[[0-9;]*m/g, "")),
					].filter((part): part is string => part !== undefined && part !== "");
					return [fitSides(left, parts.join(" · "), width)];
				},
			};
		});
	}

	// pi loads AGENTS.md but not .agents/rules/: name the files so the model can read the one its task needs.
	pi.on("before_agent_start", async (event) => {
		if (!root || rules.length === 0) return;
		const list = rules.map((file) => `- ${file}`).join("\n");
		// US-PIA-006 AC4: an id the prompt names and the project holds is one doc, not the whole set.
		const prompt = (event as { prompt?: unknown }).prompt;
		const ids = typeof prompt === "string" ? mentionedIds(catalog, prompt) : [];
		const hint = ids.length === 0
			? ""
			: `\nThe user mentioned ${ids.join(", ")}. Read each with cpt_doc_get, or cpt_doc_section for one heading, instead of opening the whole file.\n`;
		return {
			systemPrompt: `${event.systemPrompt}

## CPT rules

This project follows the CPT workflow: \`AGENTS.md\` is the entry point and \`docs/\` is the source of truth for what to
build. Reading \`AGENTS.md\` is not enough — the working agreement lives in \`.agents/rules/\` and is not loaded for you:

${list}

Before a task, read the rule that covers it (workflow, doc contracts, Definition of Ready and Done, git, testing,
security) and follow it. The precedence order is stated at the top of \`AGENTS.md\`. Edits under \`docs/\` are verified
automatically and the verifier's problems appear in the tool result that made the edit: fix them before reporting work
as done.
${hint}`,
		};
	});

	/** The edits that can move a story's stage: its own file, the backlog index, and a saved review report (§ 4). */
	const STORIES_DIR = `${path.join("docs", "03-stories")}${path.sep}`;
	const isReviewReport = (file: string) => {
		const gitDir = gitDirOf(root);
		return gitDir !== null && path.resolve(root, file).startsWith(`${path.join(gitDir, "cpt", "review")}${path.sep}`);
	};

	// US-PIA-008, ADR-0011: a story may not be recorded done on the agent's word alone. This runs before the write, so
	// the file never holds a false `done`; the verifier still says the same thing afterwards.
	pi.on("tool_call", async (event, ctx) => {
		if (!root || !FILE_TOOLS.has(event.toolName)) return;
		return guardDoneCall(
			ctx as unknown as GuardDialog,
			root,
			ctx.cwd,
			event.toolName,
			event.input as StoryEditInput,
			{ hasGit: gitDirOf(root) !== null, review: (id) => reviewVerdict(root, id) },
		);
	});

	pi.on("tool_result", async (event, ctx) => {
		if (!root || !FILE_TOOLS.has(event.toolName)) return;
		const input = event.input as { path?: unknown };
		if (typeof input.path !== "string") return;
		const file = path.relative(root, path.resolve(ctx.cwd, input.path));
		if (path.isAbsolute(file) || file.startsWith("..")) return;
		// A saved review report moves the Review stage; the verifier has nothing to say about it.
		const review = isReviewReport(file);
		// The same scope the Claude Code hook uses: the doc set is what the verifier verifies.
		if (!review && file !== "docs" && !file.startsWith(`docs${path.sep}`)) return;
		if (review) {
			if (ctx.hasUI) await refreshStoryState(ctx as unknown as StoryCtx);
			return;
		}
		const touchesStories = file.startsWith(STORIES_DIR);

		const checkOnly = GENERATED_INDEXES.includes(file);
		const args = [path.join(root, VERIFIER)];
		if (!checkOnly) args.push("--fix");

		let result: { stdout: string; stderr: string; code: number; killed?: boolean };
		try {
			result = await exec("node", args, { cwd: root, signal: ctx.signal, timeout: 30_000 });
		} catch (error) {
			// Only what pi does throw lands here (an invalid maxBuffer, a synchronous spawn throw).
			const message = error instanceof Error ? error.message : String(error);
			if (ctx.hasUI) ctx.ui.setStatus(STATUS_KEY, "CPT: verifier failed");
			return { content: [...event.content, { type: "text" as const, text: couldNotRun(message) }] };
		}

		const output = `${result.stdout}${result.stderr}`.trim();
		if (ctx.hasUI) {
			ctx.ui.setStatus(STATUS_KEY, statusFrom(result.code, output, result.killed));
			// The header's counts came from the block this run may have regenerated (US-PIA-004 AC4), and the edit may have
			// added or removed an id the editor completes (US-PIA-006 AC5). Only a story can move the widget (§ 4).
			refreshScreen();
			if (touchesStories) await refreshStoryState(ctx as unknown as StoryCtx);
			else await refreshCatalog(ctx as unknown as StoryCtx);
		}
		// pi does not throw for either of these (dist/core/exec.js): a stopped run comes back as code 0 with `killed`, a
		// verifier that never started as code 1 with Node's spawn error. Neither is a docs result, so the model is told
		// what happened instead of nothing, or of problems the verifier never reported.
		if (result.killed) return { content: [...event.content, { type: "text" as const, text: STOPPED }] };
		const notStarted = spawnError(output);
		if (notStarted !== undefined) {
			return { content: [...event.content, { type: "text" as const, text: couldNotRun(notStarted) }] };
		}
		// A warning-only run is reported too: the doc contracts are warnings until someone reads them.
		if (result.code === 0 && (warningsFrom(output) ?? 0) === 0) return;

		const scope = checkOnly ? "checked only, because the verifier generates this file" : "checked and fixed";
		const tail = output.length > 4000 ? `…\n${output.slice(-4000)}` : output;
		return {
			content: [
				...event.content,
				{
					type: "text" as const,
					text: `CPT docs verifier (exit ${result.code}, ${scope}) reported problems after this edit. The doc
set is the source of truth: fix these before reporting the task done, and re-read the file if the fix rewrote it.

${tail}`,
				},
			],
		};
	});
}
