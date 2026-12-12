/**
 * The ids the editor completes after `#` and the hint a prompt gets (US-PIA-006): a catalog read from the two `list`
 * commands plus the ADRs, change requests, releases and incidents on disk.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { QUERY, frontmatterOf, headingTitle, readText } from "./project.ts";
import type { Exec } from "./tools.ts";

/** What the editor's `#` completes from: an id, the status it holds and its title. */
export interface CatalogEntry {
	id: string;
	status: string;
	title: string;
}

/** The text before the cursor that asks for an id, and the kind it starts (the kind part is case-insensitive). */
const ID_KIND_RE = /(?:^|\s)#((?:US|EPIC|OQ|ADR|TC|CR|REL|INC)[A-Z0-9-]*)$/i;
/** The ids a prompt may name, written the way `docs/` names them. */
const ID_IN_PROMPT_RE = /#((?:US-[A-Z]{2,6}-\d{3})|(?:EPIC-\d{2}[A-Z0-9-]*)|(?:OQ-\d{2,})|(?:ADR-\d{4})|(?:TC-[A-Z]{2,6}-\d{3})|(?:CR-\d[\w-]*)|(?:REL-\d{3})|(?:INC-\d{3}))/g;
const MAX_SUGGESTIONS = 20;

/** The ADRs, change requests, releases and incidents on disk: the id, the status and the title their files hold. */
function readArtifacts(dir: string, prefix: string): CatalogEntry[] {
	let names: string[];
	try {
		names = fs.readdirSync(dir);
	} catch {
		return [];
	}
	const entries: CatalogEntry[] = [];
	for (const name of names.sort()) {
		if (!name.endsWith(".md") || !name.startsWith(prefix)) continue;
		const text = readText(path.join(dir, name)) ?? "";
		const meta = frontmatterOf(text);
		entries.push({
			id: meta.id ?? name.replace(/\.md$/, ""),
			status: meta.status ?? "",
			title: meta.title ?? headingTitle(text),
		});
	}
	return entries;
}

/** `docs-query.mjs list` draws a Markdown table; the header names the id, status and title columns. */
function parseListTable(output: string): CatalogEntry[] {
	const lines = output.split("\n");
	const header = lines.find((line) => line.startsWith("| Id |"));
	if (header === undefined) return [];
	const columns = header.split("|").slice(1, -1).map((cell) => cell.trim());
	const idAt = columns.indexOf("Id");
	const statusAt = columns.indexOf("Status");
	const titleAt = columns.includes("Title") ? columns.indexOf("Title") : columns.indexOf("Question");
	if (idAt < 0 || statusAt < 0 || titleAt < 0) return [];
	const entries: CatalogEntry[] = [];
	for (const line of lines) {
		if (!line.startsWith("| ") || line.startsWith("| Id |")) continue;
		const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
		if (cells.length !== columns.length || cells[idAt] === "" || /^-+$/.test(cells[idAt])) continue;
		entries.push({ id: cells[idAt], status: cells[statusAt], title: cells[titleAt] });
	}
	return entries;
}

/** One doc query for the catalog: its output, whether it answered, and the command that would run it by hand. */
async function runList(exec: Exec, root: string, args: string[]): Promise<{ output: string; failed: boolean; command: string }> {
	const command = `node ${QUERY} ${args.join(" ")}`;
	try {
		const result = await exec("node", [path.join(root, QUERY), ...args], { cwd: root, timeout: 5_000 });
		const output = `${result.stdout}${result.stderr}`;
		const failed = result.killed === true || result.code !== 0;
		return { output, failed, command };
	} catch (error) {
		return { output: error instanceof Error ? error.message : String(error), failed: true, command };
	}
}

/**
 * The ids the editor completes from: the stories the screen already listed, the questions, then the artifacts on disk.
 * `failed` is true when the `list questions` call did not answer, so no id from this session can be trusted and
 * completion delegates to pi's own provider.
 */
export async function loadCatalog(
	exec: Exec,
	root: string,
	stories: CatalogEntry[],
): Promise<{ entries: CatalogEntry[]; failed: boolean; command?: string }> {
	const questions = await runList(exec, root, ["list", "questions"]);
	return {
		entries: [
			...stories,
			...parseListTable(questions.output),
			...readArtifacts(path.join(root, "docs", "04-decisions", "adr"), "ADR-"),
			...readArtifacts(path.join(root, "docs", "00-source", "change-requests"), "CR-"),
			...readArtifacts(path.join(root, "docs", "07-release"), "REL-"),
			...readArtifacts(path.join(root, "docs", "08-ops", "incidents"), "INC-"),
		],
		failed: questions.failed,
		...(questions.failed ? { command: questions.command } : {}),
	};
}

/** The `#` completion provider, stacked on pi's own (US-PIA-006 § 4). */
export function registerIdCompletion(
	ctx: { ui: { addAutocompleteProvider?: (factory: unknown) => void } },
	state: { entries: CatalogEntry[]; failed: boolean },
) {
	if (typeof ctx.ui.addAutocompleteProvider !== "function") return;
	ctx.ui.addAutocompleteProvider((current: unknown) => {
		type Suggest = (lines: string[], line: number, col: number, options: unknown) => unknown;
		const fallback = current as { getSuggestions: Suggest; applyCompletion?: (...args: unknown[]) => unknown; shouldTriggerFileCompletion?: (...args: unknown[]) => boolean };
		return {
			triggerCharacters: ["#"],
			async getSuggestions(lines: string[], cursorLine: number, cursorCol: number, options: unknown) {
				const before = (lines[cursorLine] ?? "").slice(0, cursorCol);
				const match = before.match(ID_KIND_RE);
				if (match === null || state.failed) return fallback.getSuggestions(lines, cursorLine, cursorCol, options);
				const prefix = match[1].toUpperCase();
				const items = state.entries
					.filter((entry) => entry.id.toUpperCase().startsWith(prefix))
					.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
					.slice(0, MAX_SUGGESTIONS)
					.map((entry) => ({ value: `#${entry.id}`, label: entry.id, description: `${entry.status}  ${entry.title}`.trim() }));
				if (items.length === 0) return fallback.getSuggestions(lines, cursorLine, cursorCol, options);
				return { prefix: `#${match[1]}`, items };
			},
			applyCompletion(...args: unknown[]) {
				return fallback.applyCompletion?.(...args);
			},
			shouldTriggerFileCompletion(...args: unknown[]) {
				return fallback.shouldTriggerFileCompletion?.(...args) ?? true;
			},
		};
	});
}

/** The ids a prompt names that this project actually holds, sorted, so a typo names nothing (§ 5). */
export function mentionedIds(entries: CatalogEntry[], prompt: string): string[] {
	const known = new Set(entries.map((entry) => entry.id));
	const found = [...prompt.matchAll(ID_IN_PROMPT_RE)].map((match) => match[1]).filter((id) => known.has(id));
	return [...new Set(found)].sort();
}
