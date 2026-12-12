/**
 * The two story widgets of pi's screen (US-PIA-007): the next stories while no story is active, and the active story's
 * five stages while one is. Both are plain line builders, so the suite renders them without pi's TUI.
 */

import { cutToWidth, fitSides } from "./format.ts";
import { stageLine, stagesOf, type StoryRow, type StoryState } from "./story.ts";

/** One line of the next-up widget: the story, and why it is worth picking or what it waits for. */
export interface NextEntry {
	row: StoryRow;
	/** `pack <n> w` for a ready story, `waits <id>` for one whose dependency is not done, `AC <met>/<total>` otherwise. */
	ending: string;
}

/** What the next-up widget draws, from one read of the story table. */
export interface NextView {
	ready: number;
	progress: number;
	entries: NextEntry[];
	/** A line saying why the table is empty, such as the failed `list stories` command. */
	note?: string;
}

/** A story id with its priority and size: what both widgets show before the title. */
const label = (row: { id: string; priority: string; size: string; title: string }) =>
	`${row.id}  ${row.priority} ${row.size}  ${row.title}`;

/** `◆ next  <n> ready · <n> in progress`, one line per story, and its ending on the right (AC1). */
export function nextLines(view: NextView, width: number): string[] {
	const lines = [cutToWidth(`◆ next  ${view.ready} ready · ${view.progress} in progress`, width)];
	if (view.note !== undefined) lines.push(cutToWidth(`  ${view.note}`, width));
	else if (view.entries.length === 0) lines.push(cutToWidth("  nothing ready", width));
	for (const entry of view.entries) lines.push(fitSides(`  ${label(entry.row)}`, entry.ending, width));
	return lines;
}

/**
 * `◆ <ID>  <title>  P<n> <size>`, the five stages, then the AC figure and the `Red:` line (AC2). A story the branch
 * names but `docs-query.mjs get` does not resolve reads `<ID>: no such story` (AC6).
 */
export function storyLines(state: StoryState | null, id: string, verdict: string | null, width: number): string[] {
	if (state === null) return [cutToWidth(`${id}: no such story`, width)];
	const stages = stagesOf(state, verdict);
	return [
		fitSides(`◆ ${state.id}  ${state.title}`, `${state.priority} ${state.size}`, width),
		cutToWidth(stageLine(stages), width),
		cutToWidth(`AC ${state.acMet}/${state.acTotal} · ${state.red === null ? "Red: —" : `Red: ${state.red}`}`, width),
	];
}
