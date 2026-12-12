/**
 * A `cpt_doc_pack` result drawn as one line per entry (US-PIA-005 § 4), with the budget bar. The model still receives
 * the whole text: only what pi draws changes, and a result that holds no entry — a stopped run, one that could not
 * start, a refused parameter — is drawn as it was.
 */

import { BAR_DONE, BAR_REST, count, fitSides } from "./format.ts";

/** How many cells the pack's budget bar has. */
const PACK_BAR_CELLS = 30;
/** The budget `docs-query.mjs pack` uses when the call named none (its `CONTEXT_WORDS_BUDGET`). */
export const DEFAULT_PACK_BUDGET = 12_500;

/** One `<!-- docs-query: … -->` line of a pack result. */
export interface PackEntry {
	kind: string;
	label: string;
	/** The entry's word count, absent when the CLI did not print it. */
	words?: number;
	notPrinted: boolean;
}

/** What a pack result says: its entries and the lines it closes with. */
export interface PackSummary {
	entries: PackEntry[];
	total?: number;
	/** The `over budget: <total> > <limit>` line, when the run exceeded its budget (exit 1). */
	overBudget?: string;
}

/** The kind of a pack entry, by where its path sits under `docs/`. */
function packKind(label: string): string {
	if (label.startsWith("04-decisions/adr/")) return "adr";
	if (label.startsWith("04-decisions/open-questions.md#")) return "oq";
	if (label.startsWith("00-source/change-requests/")) return "cr";
	if (label.startsWith("03-stories/")) return "story";
	return "ref";
}

/** The entries and totals of a pack result; each line it cannot read is left out, as § 5 allows. */
export function parsePack(text: string): PackSummary {
	const entries: PackEntry[] = [];
	for (const line of text.split("\n")) {
		const entry = line.match(/^<!-- docs-query: (.+?) \((\d+) words(, not printed)?\) -->$/);
		if (entry === null) continue;
		const parsed: PackEntry = { kind: packKind(entry[1]), label: entry[1], notPrinted: entry[3] !== undefined };
		if (entry[3] === undefined) parsed.words = Number(entry[2]);
		entries.push(parsed);
	}
	const total = text.match(/^total: (\d+) words$/m);
	const over = text.match(/^over budget: \d+ > \d+$/m)?.[0];
	const summary: PackSummary = { entries };
	if (total !== null) summary.total = Number(total[1]);
	if (over !== undefined) summary.overBudget = over;
	return summary;
}

/** The 30-cell bar and the share of the budget the pack took, or the whole bar when it went over. */
function packBar(summary: PackSummary, budget: number): { bar: string; percent: number } {
	const total = summary.total ?? 0;
	const filled = summary.overBudget !== undefined ? PACK_BAR_CELLS : Math.min(PACK_BAR_CELLS, Math.round((total * PACK_BAR_CELLS) / budget));
	return { bar: BAR_DONE.repeat(filled) + BAR_REST.repeat(PACK_BAR_CELLS - filled), percent: Math.round((total * 100) / budget) };
}

/**
 * The collapsed drawing of a `cpt_doc_pack` result (US-PIA-005 § 4): a title line with the total against the budget, one
 * line per entry, then the bar. Returns null when the result holds no entry, so an error result — a stopped run, a
 * verifier that never started, a refused parameter — is drawn as it was.
 */
export function packLines(text: string, story: string | undefined, budget: number, width: number, errorColour: (value: string) => string, expandKey: string): string[] | null {
	const summary = parsePack(text);
	if (summary.entries.length === 0) return null;
	const lines = [fitSides(`◆ cpt_doc_pack ${story ?? ""}`.trimEnd(), `${count(summary.total ?? 0)} / ${count(budget)} words`, width)];
	for (const entry of summary.entries) {
		lines.push(fitSides(`${entry.kind.padEnd(5)}  ${entry.label}`, entry.notPrinted ? "not printed" : count(entry.words ?? 0), width));
	}
	const { bar, percent } = packBar(summary, budget);
	lines.push(`       ${bar} ${percent}% of budget${expandKey ? ` · ${expandKey} expands the text` : ""}`);
	if (summary.overBudget !== undefined) lines.push(errorColour(summary.overBudget));
	return lines;
}
