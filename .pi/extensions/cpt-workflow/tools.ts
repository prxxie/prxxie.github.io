/**
 * The doc query commands as pi tools (US-QRY-004 § 4). `parameters` are plain JSON Schema, which pi validates like a
 * TypeBox schema (pi-ai/dist/utils/validation.js), so the extension imports nothing pi does not load for it. `argv`
 * maps validated parameters to the CLI's arguments.
 *
 * Every result is cut to pi's own limit (extensions.md § Output Truncation) and a run pi stopped, a CLI that never
 * started, and a parameter that would be read as an option each come back as their own error result (US-PIA-003's
 * words, for the query).
 */

import * as path from "node:path";

import type { PlainComponent } from "./format.ts";
import { DEFAULT_PACK_BUDGET, packLines } from "./pack.ts";
import { QUERY } from "./project.ts";

type Params = Record<string, unknown>;
/** A tool result; pi counts a result as failed only when it says so (extensions.md § Signaling errors). */
const text = (value: string, isError = false) => ({
	content: [{ type: "text" as const, text: value }],
	details: {},
	...(isError ? { isError: true } : {}),
});

/** The text a tool result carries, part by part. */
function resultText(result: unknown): string {
	const content = (result as { content?: unknown })?.content;
	if (!Array.isArray(content)) return "";
	return content
		.map((part) => (part as { type?: string; text?: string }).type === "text" ? ((part as { text?: string }).text ?? "") : "")
		.join("\n");
}

/** The story a `cpt_doc_pack` call asked for, so the title names it. */
function packStory(args: unknown): string | undefined {
	const story = (args as { story?: unknown })?.story;
	return typeof story === "string" ? story : undefined;
}

/** The budget a `cpt_doc_pack` call asked for; the CLI's own default when it named none. */
function packBudget(args: unknown): number {
	const budget = (args as { budget?: unknown })?.budget;
	return typeof budget === "number" && budget > 0 ? budget : DEFAULT_PACK_BUDGET;
}

/** The last lines of stderr within its share of pi's limit, whole lines only. */
function tailOf(stderr: string): string {
	const lines = stderr.replace(/\n$/, "").split("\n");
	const kept: string[] = [];
	let bytes = 0;
	for (let i = lines.length - 1; i >= 0 && kept.length < STDERR_LINES; i -= 1) {
		const size = Buffer.byteLength(lines[i]) + 1;
		if (bytes + size > STDERR_BYTES) break;
		bytes += size;
		kept.unshift(lines[i]);
	}
	if (kept.length === lines.length) return stderr;
	return `…\n${kept.join("\n")}\n`;
}

/** One argument for a shell, so a command shown to the model for manual use cannot carry shell syntax. */
const shQuote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;

/** pi's limits for a tool's output — DEFAULT_MAX_BYTES and DEFAULT_MAX_LINES (extensions.md § Output Truncation). */
const MAX_BYTES = 50 * 1024;
const MAX_LINES = 2000;
/** What the note, a carried footer, stderr and the exit line may take, so the whole result stays within pi's limits. */
const NOTE_BYTES = 14 * 1024;
const NOTE_LINES = 80;
/** A named entry line is cut to this many characters, so 50 of them fit the note's share. */
const NAMED_CHARS = 200;
/** stderr's share on a failed run: its last lines, within these bounds. */
const STDERR_BYTES = 2 * 1024;
const STDERR_LINES = 20;
/** How many cut `pack` entries the note names; past that it gives a count. */
const MAX_NAMED = 50;
const ENTRY = "<!-- docs-query: ";
/** The lines `pack` ends with: carried past a cut, because they say why it exited 1. */
const FOOTER_RE = /^(total: \d+ words|over budget: \d+ > \d+)$/;

/**
 * `output` within pi's limits, note included. The head is kept; a first line longer than the limit is itself cut. The
 * note names the `pack` entry the cut fell inside ("partly shown") and each entry it dropped whole (the first 50), so a
 * model can read them with `cpt_doc_get` or `cpt_doc_section`; `pack`'s `total:` and `over budget:` lines are carried.
 */
function cutToLimit(output: string): string {
	const lines = output.endsWith("\n") ? output.slice(0, -1).split("\n") : output.split("\n");
	if (lines.length <= MAX_LINES && Buffer.byteLength(output) <= MAX_BYTES) return output;
	let footerStart = lines.length;
	while (footerStart > 0 && FOOTER_RE.test(lines[footerStart - 1])) footerStart -= 1;
	const body = lines.slice(0, footerStart);
	const footer = lines.slice(footerStart);
	let bytes = 0;
	let kept = 0;
	while (kept < body.length && kept < MAX_LINES - NOTE_LINES) {
		const size = Buffer.byteLength(body[kept]) + 1;
		if (bytes + size > MAX_BYTES - NOTE_BYTES) break;
		bytes += size;
		kept += 1;
	}
	const head = body.slice(0, kept);
	if (kept === 0 && body.length > 0) {
		// One line longer than the limit: keep its start rather than nothing.
		head.push(Buffer.from(body[0]).subarray(0, MAX_BYTES - NOTE_BYTES).toString("utf8").replace(/\uFFFD$/, ""));
	}
	const rest = body.slice(Math.max(kept, 1));
	const dropped = rest.filter((line) => line.startsWith(ENTRY));
	// The last entry shown is partly shown only if some of its text is in what was cut, before the next entry.
	const nextEntry = rest.findIndex((line) => line.startsWith(ENTRY));
	const lostText = (nextEntry === -1 ? rest : rest.slice(0, nextEntry)).some((line) => line.trim() !== "");
	const partly = [...head].reverse().find((line) => line.startsWith(ENTRY));
	const short = (line: string) => (line.length > NAMED_CHARS ? `${line.slice(0, NAMED_CHARS)}…` : line);
	const named = [
		...(partly && lostText ? [`${short(partly)} (partly shown)`] : []),
		...dropped.slice(0, MAX_NAMED).map(short),
	];
	const more = dropped.length > MAX_NAMED ? [`…and ${dropped.length - MAX_NAMED} more`] : [];
	const note = [
		`[output cut at pi's limit (50KB / 2000 lines): ${head.length + footer.length} of ${lines.length} lines shown.${named.length ? " Not shown in full:" : ""}`,
		...named,
		...more,
		...(named.length ? ["Read those with cpt_doc_get or cpt_doc_section.]"] : []),
	];
	if (!named.length) note[0] += "]";
	return `${[...head, ...note, ...footer].join("\n")}\n`;
}

/** The texts a model gets when a doc query did not finish or never started — US-PIA-003's words, for the query. */
const QUERY_STOPPED = (command: string) =>
	`⚠️ CPT: the doc query was stopped before it finished (timeout or abort). Run \`${command}\` by hand if you need it.`;
const queryCouldNotRun = (reason: string, command: string) =>
	`⚠️ CPT: the doc query could not run (${reason}). Run \`${command}\` by hand if you need it.`;

const string = (description: string) => ({ type: "string", description });

interface QueryTool {
	name: string;
	label: string;
	description: string;
	guideline: string;
	parameters: object;
	argv: (p: Params) => unknown[];
	/** Set on `cpt_doc_pack` alone: its result is drawn as one line per entry (US-PIA-005). */
	renderResult?: (result: unknown, options: { expanded?: boolean }, theme: { fg(color: string, value: string): string }, context: { args?: unknown; keyText?(id: string): string }) => PlainComponent;
}

export const QUERY_TOOLS: QueryTool[] = [
	{
		name: "cpt_doc_get",
		label: "CPT doc get",
		description: "Print a CPT doc artifact by its id, exactly as stored: a story (US-…), epic (EPIC-…), open question (OQ-…), ADR, test case (TC-…), change request (CR-…), release (REL-…) or incident (INC-…). Output past 50KB / 2000 lines is cut; the note at the cut names what was not shown.",
		guideline: "Use cpt_doc_get to read a story, question, ADR or other CPT artifact by its id instead of searching docs/ for its file.",
		parameters: { type: "object", properties: { id: string("The artifact id, e.g. US-AUTH-001 or OQ-07") }, required: ["id"], additionalProperties: false },
		argv: (p) => ["get", p.id],
	},
	{
		name: "cpt_doc_section",
		label: "CPT doc section",
		description: "Print one section of a Markdown doc under docs/: its heading to the next heading of the same or higher level. Output past 50KB / 2000 lines is cut; the note at the cut names what was not shown.",
		guideline: "Use cpt_doc_section to read one section of a doc under docs/ (file#anchor) instead of reading the whole file.",
		parameters: { type: "object", properties: { ref: string("file#anchor, the file relative to docs/") }, required: ["ref"], additionalProperties: false },
		argv: (p) => ["section", p.ref],
	},
	{
		name: "cpt_doc_pack",
		label: "CPT doc pack",
		description: "Print everything a story needs to read — the story, its refs, the ADRs and open questions it names — with word counts and a total. Output past 50KB / 2000 lines is cut; the note at the cut names what was not shown.",
		guideline: "Use cpt_doc_pack to load a story's whole context in one call before working on it, and do not open those files again.",
		parameters: {
			type: "object",
			properties: { story: string("The story id, e.g. US-AUTH-001"), budget: { type: "integer", minimum: 1, description: "Word budget (default 12500)" } },
			required: ["story"],
			additionalProperties: false,
		},
		argv: (p) => ["pack", p.story, ...(p.budget === undefined ? [] : ["--budget", String(p.budget)])],
		// The model still receives the whole text (§ 5); only what pi draws changes.
		renderResult(result, options, theme, context) {
			const drawn = (width: number): string[] => {
				const raw = resultText(result).split("\n");
				if (options?.expanded) return raw;
				const lines = packLines(resultText(result), packStory(context?.args), packBudget(context?.args), width,
					(value) => theme.fg("error", value), context?.keyText?.("app.tools.expand") ?? "");
				return lines ?? raw;
			};
			return { invalidate() {}, render: drawn };
		},
	},
	{
		name: "cpt_doc_list",
		label: "CPT doc list",
		description: "List the stories (filter by status, epic, priority) or the open questions (filter by status) as a table. Output past 50KB / 2000 lines is cut; the note at the cut names what was not shown.",
		guideline: "Use cpt_doc_list to find stories or open questions by status, epic or priority instead of reading the backlog files.",
		parameters: {
			type: "object",
			properties: {
				kind: { type: "string", enum: ["stories", "questions"] },
				status: string("Story status (draft, ready, in-progress, blocked, done, closed) or question status (open, answered, withdrawn)"),
				epic: string("Stories only: EPIC-<nn> or the epic directory name"),
				priority: string("Stories only: P0, P1, P2 or P3"),
			},
			required: ["kind"],
			additionalProperties: false,
		},
		argv: (p) => ["list", p.kind, ...["status", "epic", "priority"].flatMap((name) => (p[name] === undefined ? [] : [`--${name}`, p[name]]))],
	},
	{
		name: "cpt_doc_refs",
		label: "CPT doc refs",
		description: "Print every line of a doc under docs/ that mentions an id, outside the generated blocks. Output past 50KB / 2000 lines is cut; the note at the cut names what was not shown.",
		guideline: "Use cpt_doc_refs to find every doc that mentions an id before changing or answering it.",
		parameters: { type: "object", properties: { id: string("The id to look for, e.g. OQ-07") }, required: ["id"], additionalProperties: false },
		argv: (p) => ["refs", p.id],
	},
];

/** What `pi.exec` answers, as pi 1.5.2 defines it (`dist/core/exec.js`): a stop is code 0 with `killed`. */
export interface ExecResult {
	stdout: string;
	stderr: string;
	code: number;
	killed?: boolean;
}

/** The extension's one way to run a command: `pi.exec`'s signature, so the suite can answer instead of spawning. */
export type Exec = (command: string, args: string[], options: { cwd?: string; signal?: AbortSignal; timeout?: number }) => Promise<ExecResult>;

/** Run the query CLI with the tool's arguments as an array — never a shell — from the project root. */
export async function runQuery(exec: Exec, root: string, tool: QueryTool, params: Params, signal: AbortSignal | undefined) {
	// A parameter must stay an argument: a value that starts with "-" would be read as a CLI option such as --docs.
	const option = Object.values(params).find((value) => typeof value === "string" && value.startsWith("-"));
	if (option !== undefined) return text(`⚠️ CPT: '${option}' starts with '-', so the CLI would read it as an option: refused.`, true);
	const args = tool.argv(params).map(String);
	const command = `node ${QUERY} ${args.map(shQuote).join(" ")}`;
	let result: ExecResult;
	try {
		result = await exec("node", [path.join(root, QUERY), ...args], { cwd: root, signal, timeout: 30_000 });
	} catch (error) {
		return text(queryCouldNotRun(error instanceof Error ? error.message : String(error), command), true);
	}
	if (result.killed) return text(QUERY_STOPPED(command), true);
	const spawn = result.code === 1 && result.stdout === "" ? result.stderr.match(/^spawn \S+ E[A-Z]+$/m)?.[0] : undefined;
	if (spawn !== undefined) return text(queryCouldNotRun(spawn, command), true);
	if (result.code === 0) return text(cutToLimit(result.stdout));
	const stdout = cutToLimit(result.stdout);
	const stderr = tailOf(result.stderr);
	return text(`${stdout}${stdout && !stdout.endsWith("\n") ? "\n" : ""}${stderr}${stderr.endsWith("\n") || !stderr ? "" : "\n"}(exit ${result.code})`, true);
}
