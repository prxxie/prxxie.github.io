/**
 * One line of pi's screen: how wide it is, and how its two sides give way when it does not fit.
 *
 * pi asks a component for `render(width)` and draws every line verbatim, so nothing here may hand back a line wider than
 * the width pi asked for. All of it is plain strings: the suite renders the components without pi or its TUI installed.
 */

/** How many cells a bar has, and what fills each kind of cell. */
export const BAR_CELLS = 20;
export const BAR_DONE = "█";
export const BAR_PROGRESS = "▒";
export const BAR_REST = "░";

/** The 20-cell bar of the header: done, then in progress, then the rest. */
export function storyBar(done: number, progress: number, total: number): string {
	if (total <= 0) return "";
	const cells = (count: number) => Math.round((count * BAR_CELLS) / total);
	const doneCells = Math.min(BAR_CELLS, cells(done));
	const progressCells = Math.min(BAR_CELLS - doneCells, cells(progress));
	return BAR_DONE.repeat(doneCells) + BAR_PROGRESS.repeat(progressCells) + BAR_REST.repeat(BAR_CELLS - doneCells - progressCells);
}

/** A count with its thousands separator, as the pack's title line shows it. */
export const count = (value: number) => value.toLocaleString("en-US");

/** Terminal width of a line: its characters, escape sequences not counted. */
export const visibleWidth = (value: string) => value.replace(/\u001b\[[0-9;]*m/g, "").length;

/** `value` cut to `width` visible characters. */
export function cutToWidth(value: string, width: number): string {
	if (width <= 0) return "";
	if (visibleWidth(value) <= width) return value;
	return value.replace(/\u001b\[[0-9;]*m/g, "").slice(0, width);
}

/** One line: `left` padded to `width` and `right` kept whole, so the left side is what gives way. */
export function fitSides(left: string, right: string, width: number): string {
	if (visibleWidth(right) >= width) return cutToWidth(right, width);
	const room = width - visibleWidth(right) - 1;
	const keptLeft = room <= 0 ? "" : cutToWidth(left, room);
	const pad = Math.max(0, width - visibleWidth(keptLeft) - visibleWidth(right));
	return keptLeft + " ".repeat(pad) + right;
}

/** A pi component: pi calls `render(width)` and disposes or invalidates it; no pi type is imported. */
export interface PlainComponent {
	render(width: number): string[];
	invalidate(): void;
	dispose?(): void;
}
