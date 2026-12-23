/**
 * One reader of a story's state, used by the widgets (US-PIA-007) and the done guard (US-PIA-008): its frontmatter, its
 * `Done` ticks, its `Red:` line and the verdict of the review report `cpt-ship` saved.
 *
 * The file itself comes from `docs-query.mjs get <id>`, so the extension finds a story by the same rules the CLI and the
 * verifier do. The parsing follows the verifier's own — § 3 rows are five cells, the `Red:` line drops the bullet and the
 * emphasis first — stated in one place here because the extension cannot import that script.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { QUERY, frontmatterOf, readText } from "./project.ts";
import type { Exec } from "./tools.ts";

/** What a story's own files say about it. */
export interface StoryState {
	id: string;
	title: string;
	status: string;
	priority: string;
	size: string;
	dependsOn: string[];
	/** The § 3 rows whose `Done` cell is `[x]`, and how many rows the § 3 table holds. */
	acMet: number;
	acTotal: number;
	/** The § 8 `Red:` line's value, or null when the section carries none. */
	red: string | null;
	/** The path `docs-query.mjs get` printed, relative to `docs/`; absent when the id was not resolved that way. */
	file?: string;
}

/** One row of `docs-query.mjs list stories`: what a card, a line and a dependency need. */
export interface StoryRow {
	id: string;
	title: string;
	status: string;
	priority: string;
	size: string;
	dependsOn: string[];
}

/** The five stages of the § 4 contract, in order. */
export const STAGES = ["DoR", "Red", "Green", "Review", "Done"] as const;

/** A Markdown table row's cells, split on unescaped pipes and trimmed — the verifier's `splitCriterionRow`. */
function cellsOf(line: string): string[] {
	const cells: string[] = [];
	let cell = "";
	for (let index = 0; index < line.length; index += 1) {
		if (line[index] === "\\" && line[index + 1] === "|") {
			cell += "|";
			index += 1;
		} else if (line[index] === "|") {
			cells.push(cell.trim());
			cell = "";
		} else {
			cell += line[index];
		}
	}
	cells.push(cell.trim());
	if (cells.length && cells[0] === "") cells.shift();
	if (cells.length && cells[cells.length - 1] === "") cells.pop();
	return cells;
}

/** `## <number>.` to the next `## ` — the verifier's `numberedSection`. */
function numberedSection(text: string, number: number): string {
	const match = new RegExp(`^##\\s*${number}\\.\\s*\\S.*$`, "m").exec(text);
	if (!match) return "";
	const rest = text.slice(match.index + match[0].length);
	const following = /^##\s+/m.exec(rest);
	return following ? rest.slice(0, following.index) : rest;
}

/** One `[x]`/`[ ]` per five-cell § 3 row; a row of another width declares no state and is left out, as in the verifier. */
function tickedCriteria(text: string): boolean[] {
	const ticked: boolean[] = [];
	for (const line of numberedSection(text, 3).split("\n")) {
		if (!/^\|\s*AC\d+\s*\|/.test(line)) continue;
		const cells = cellsOf(line);
		if (cells.length !== 5) continue;
		const bracketed = /^\[(.*)\]$/s.exec(cells[4]);
		ticked.push(bracketed !== null && bracketed[1].trim().toLowerCase() === "x");
	}
	return ticked;
}

/** The `Red:` line of § 8, value only, or null — the verifier's `storyRedLine`. */
function redLine(text: string): string | null {
	for (const line of numberedSection(text, 8).split("\n")) {
		const marker = line.trim().replace(/^[-*]+/, "").trim().replace(/\*\*/g, "");
		const match = /^red:\s*(.*)$/i.exec(marker);
		if (match) return match[1].replace(/`/g, "").trim();
	}
	return null;
}

/** The dependency ids of a frontmatter `depends_on: [A, B]` value, in order. */
function dependsOnOf(raw: string | undefined): string[] {
	if (raw === undefined) return [];
	const ids = raw.replace(/^\[|\]$/g, "").split(",").map((id) => id.trim()).filter((id) => id !== "");
	return ids;
}

/** A table `docs-query.mjs list` prints: its header cells and the body rows that match that width. */
export function parseTable(output: string): { header: string[]; rows: string[][] } {
	const lines = output.split("\n");
	const start = lines.findIndex((line) => line.startsWith("| "));
	if (start < 0) return { header: [], rows: [] };
	const header = cellsOf(lines[start]);
	const rows: string[][] = [];
	for (const line of lines.slice(start + 1)) {
		if (!line.startsWith("| ")) continue;
		const cells = cellsOf(line);
		if (cells.length === header.length) rows.push(cells);
	}
	return { header, rows };
}

/** `docs-query.mjs list stories`: the id, title, status, priority, size and dependencies of every story. */
export function parseStoryTable(output: string): StoryRow[] {
	const { header, rows } = parseTable(output);
	const at = (name: string) => header.indexOf(name);
	const [idAt, titleAt, statusAt, priorityAt, sizeAt, dependsAt] =
		["Id", "Title", "Status", "Priority", "Size", "Depends on"].map(at);
	if ([idAt, titleAt, statusAt, priorityAt, sizeAt, dependsAt].some((index) => index < 0)) return [];
	return rows
		.filter((cells) => /^US-/.test(cells[idAt]))
		.map((cells) => ({
			id: cells[idAt],
			title: cells[titleAt],
			status: cells[statusAt],
			priority: cells[priorityAt],
			size: cells[sizeAt],
			dependsOn: cells[dependsAt] === "—" ? [] : cells[dependsAt].split(",").map((id) => id.trim()).filter((id) => id !== ""),
		}));
}

/** The catalog's view of a listed story: an id, its status and its title. */
export const catalogEntryOf = (row: StoryRow) => ({ id: row.id, status: row.status, title: row.title });

/** The story table, or `failed` when the CLI did not answer — the panel then says so instead of drawing nothing. */
export async function listStories(exec: Exec, root: string): Promise<{ rows: StoryRow[]; failed: boolean; command: string }> {
	const command = `node ${QUERY} list stories`;
	try {
		const result = await exec("node", [path.join(root, QUERY), "list", "stories"], { cwd: root, timeout: 5_000 });
		const failed = result.killed === true || result.code !== 0;
		return { rows: failed ? [] : parseStoryTable(result.stdout), failed, command };
	} catch {
		return { rows: [], failed: true, command };
	}
}

/** What a story's own text says about it: the same reading for a file on disk and for one a tool is about to write. */
export function parseStory(id: string, text: string): StoryState {
	const meta = frontmatterOf(text);
	const ticked = tickedCriteria(text);
	return {
		id: meta.id ?? id,
		title: meta.title ?? "",
		status: meta.status ?? "",
		priority: meta.priority ?? "",
		size: meta.size ?? "",
		dependsOn: dependsOnOf(meta.depends_on),
		acMet: ticked.filter(Boolean).length,
		acTotal: ticked.length,
		red: redLine(text),
	};
}

/** One story by id, or null when the CLI does not resolve it (AC6). */
export async function readStory(exec: Exec, root: string, id: string): Promise<StoryState | null> {
	let result: { stdout: string; stderr: string; code: number; killed?: boolean };
	try {
		result = await exec("node", [path.join(root, QUERY), "get", id], { cwd: root, timeout: 5_000 });
	} catch {
		return null;
	}
	if (result.killed === true || result.code !== 0 || result.stdout === "") return null;
	const file = /^<!-- docs-query: (.+?) -->$/m.exec(result.stdout)?.[1];
	// `get` prints the label line first, then the file: the frontmatter has to start the text it is read from.
	const text = result.stdout.replace(/^<!-- docs-query: .*? -->\n\n?/, "");
	const state = parseStory(id, text);
	if (file !== undefined) state.file = file;
	return state;
}

/** `$(git rev-parse --git-dir)` without running git: the nearest `.git` directory, or the one a worktree points at. */
export function gitDirOf(root: string): string | null {
	let dir = path.resolve(root);
	for (;;) {
		const dotGit = path.join(dir, ".git");
		let stat: fs.Stats | undefined;
		try {
			stat = fs.statSync(dotGit);
		} catch {
			stat = undefined;
		}
		if (stat?.isDirectory()) return dotGit;
		if (stat?.isFile()) {
			// A worktree or a submodule keeps `.git` as a file holding `gitdir: <path>`, relative to this directory.
			const line = readText(dotGit)?.match(/^gitdir:\s*(.+)$/m)?.[1]?.trim();
			if (line !== undefined && line !== "") return path.resolve(dir, line);
		}
		const parent = path.dirname(dir);
		if (parent === dir) return null;
		dir = parent;
	}
}

/**
 * The verdict the saved review report states, or null when there is no report (AC2's `Review` stage, ADR-0011). The
 * report `cpt-ship` saves ends with a `## Verdict` heading and the verdict on the line after it; a report written as a
 * plain `Verdict: <text>` line reads the same way.
 */
export function reviewVerdict(root: string, id: string): string | null {
	const gitDir = gitDirOf(root);
	if (gitDir === null) return null;
	const text = readText(path.join(gitDir, "cpt", "review", `${id}.report.md`));
	if (text === undefined) return null;
	const lines = text.split("\n").map((line) => line.trim());
	let verdict: string | null = null;
	for (const line of lines) {
		const stated = /^(?:#+\s*)?(?:\*\*)?Verdict(?:\*\*)?\s*:\s*(.+)$/i.exec(line)?.[1];
		if (stated !== undefined) verdict = stated;
	}
	if (verdict === null) {
		const heading = lines.findIndex((line) => /^#+\s*Verdict\s*$/i.test(line));
		const tail = heading < 0 ? [] : lines.slice(heading + 1).filter((line) => line !== "");
		verdict = tail.length === 0 ? null : tail[tail.length - 1];
	}
	if (verdict === null) return null;
	const plain = verdict.replace(/\*\*/g, "").replace(/\.$/, "").trim();
	return plain === "" ? null : plain;
}

/** Whether a verdict lets a story be reviewed — the two `cpt-review` ends with (ADR-0011). */
export const approves = (verdict: string | null): boolean => verdict === "APPROVE" || verdict === "APPROVE WITH NITS";

/** Which of the five stages the story has met, and which one it is on: the first not met, else the last. */
export function stagesOf(state: StoryState, verdict: string | null): { name: string; met: boolean; current: boolean }[] {
	const met = [
		state.status === "in-progress" || state.status === "done",
		state.red !== null,
		state.acTotal > 0 && state.acMet === state.acTotal,
		approves(verdict),
		state.status === "done",
	];
	const current = met.indexOf(false);
	return STAGES.map((name, index) => ({ name, met: met[index], current: index === (current < 0 ? STAGES.length - 1 : current) }));
}

/** `DoR done ── Red current ── Green pending ── Review pending ── Done pending`: met, current, not reached yet. */
export function stageLine(stages: { name: string; met: boolean; current: boolean }[]): string {
	return stages.map((stage) => `${stage.name} ${stage.met ? "done" : stage.current ? "current" : "pending"}`).join(" ── ");
}

/** The stage's name, as the footer and the working message show it. */
export function currentStage(stages: { name: string; met: boolean; current: boolean }[]): string {
	return stages.find((stage) => stage.current)?.name ?? STAGES[STAGES.length - 1];
}
