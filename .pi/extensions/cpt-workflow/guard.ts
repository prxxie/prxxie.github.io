/**
 * The done guard (US-PIA-008, [ADR-0011](../../../../docs/04-decisions/adr/ADR-0011-pi-done-guard-blocks-before-the-write.md)):
 * an `edit`/`write` that sets a story to `status: done` is stopped before the write while the Definition of Done is not
 * met, and with a UI the user is asked first and may allow the call once.
 *
 * It decides from the file as it would be after the call — the `edit`'s replacements applied in memory, or the `write`'s
 * content — so ticking the last criterion and setting `done` in one call passes. It never edits a file: it only answers
 * the tool call.
 */

import * as path from "node:path";

import { frontmatterOf, readText } from "./project.ts";
import { approves, parseStory } from "./story.ts";

/** The story a call writes, as the tool's own parameters carry it: `write` names `content`, `edit` names its blocks. */
export interface StoryEditInput {
	path?: unknown;
	content?: unknown;
	edits?: unknown;
	oldText?: unknown;
	newText?: unknown;
}

/** What the guard may ask, and whether it may ask at all. */
export interface GuardDialog {
	hasUI?: boolean;
	ui: { select?: (title: string, options: string[], opts?: unknown) => Promise<string | undefined> };
}

/** Where a saved review report is, and whether the project is a git work tree at all (§ 5). */
export interface GuardProject {
	review(id: string): string | null;
	hasGit: boolean;
}

/** The two answers the dialog offers; the first is the safe one. */
export const BLOCK = "Block and tell the agent why";
export const ALLOW = "Allow once";

/** One line of the dialog, and what the reason names when it failed. */
interface Check {
	name: string;
	met: boolean;
	/** The review check, in a project with no git work tree: shown as skipped rather than failed (§ 5). */
	skipped?: boolean;
}

/** The file as it would be after the call, or null when the call cannot be modelled from its parameters. */
function afterCall(toolName: string, input: StoryEditInput, before: string): string | null {
	if (toolName === "write") return typeof input.content === "string" ? input.content : null;
	const blocks = Array.isArray(input.edits)
		? input.edits
		: typeof input.oldText === "string" && typeof input.newText === "string"
			? [{ oldText: input.oldText, newText: input.newText }]
			: null;
	if (blocks === null) return null;
	let text = before;
	for (const block of blocks) {
		const { oldText, newText } = (block ?? {}) as { oldText?: unknown; newText?: unknown };
		if (typeof oldText !== "string" || typeof newText !== "string") return null;
		const at = text.indexOf(oldText);
		// An edit that does not match the file fails on its own; the guard has nothing to add to that answer.
		if (at < 0) return null;
		text = text.slice(0, at) + newText + text.slice(at + oldText.length);
	}
	return text;
}

/** What the dialog shows: the story, and the three checks with a mark each. */
function dialogTitle(id: string, checks: Check[]): string {
	const lines = checks.map((check) =>
		check.skipped ? `– ${check.name}: skipped, no git work tree` : `${check.met ? "OK" : "FAIL"} ${check.name}`);
	return `CPT: ${id} → status: done\n\n${lines.join("\n")}`;
}

/**
 * Answer a `tool_call` that would set a story to `done`: `{ block: true, reason }` when the Definition of Done is not
 * met and the user did not allow it, otherwise nothing. A call that leaves the status alone, or a path that is not a
 * story, is not looked at all (AC6).
 */
export async function guardDoneCall(
	ctx: GuardDialog,
	root: string,
	cwd: string,
	toolName: string,
	input: StoryEditInput,
	project: GuardProject,
): Promise<{ block: true; reason: string } | undefined> {
	if (typeof input.path !== "string") return undefined;
	const file = path.relative(root, path.resolve(cwd, input.path));
	if (path.isAbsolute(file) || file.startsWith("..")) return undefined;
	if (!file.startsWith(`${path.join("docs", "03-stories")}${path.sep}`)) return undefined;
	const named = path.basename(file).match(/^(US-[A-Z]{2,6}-\d{3})-/)?.[1];
	if (named === undefined) return undefined;

	const before = readText(path.join(root, file)) ?? "";
	const after = afterCall(toolName, input, before);
	if (after === null) return undefined;
	// The transition is the trigger: a story already `done` that stays `done` is not this guard's business (AC6).
	if (frontmatterOf(after).status !== "done" || frontmatterOf(before).status === "done") return undefined;

	const state = parseStory(named, after);
	const checks: Check[] = [
		{ name: "Every criterion ticked", met: state.acMet >= state.acTotal },
		{ name: "Red proof", met: state.red !== null },
		project.hasGit ? { name: "Review", met: approves(project.review(state.id)) } : { name: "Review", met: true, skipped: true },
	];
	const failed = checks.filter((check) => !check.met);
	if (failed.length === 0) return undefined;
	const reason = `CPT: ${state.id} is not done yet: ${failed.map((check) => check.name).join("; ")}. Finish them, or ask the user to allow it.`;

	if (ctx.hasUI !== true || typeof ctx.ui.select !== "function") return { block: true, reason };
	const answer = await ctx.ui.select(dialogTitle(state.id, checks), [BLOCK, ALLOW]);
	if (answer === ALLOW) return undefined;
	// A dismissed dialog is a no: nothing tells the user the story is finished, so the call is stopped.
	return { block: true, reason };
}
