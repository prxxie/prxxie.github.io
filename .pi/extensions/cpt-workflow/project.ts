/**
 * What the extension reads from the project itself: the kit's scripts and rules, the manifest, `AGENTS.md` § PROJECT, the
 * backlog index the verifier generates, and the branch that names the active story. Every reader opens a file at render
 * time, so a verifier run that regenerates a block moves the screen without a restart.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { storyBar } from "./format.ts";

export const VERIFIER = path.join(".agents", "scripts", "verify-docs.mjs");
export const QUERY = path.join(".agents", "scripts", "docs-query.mjs");
const STATS_README = path.join("docs", "03-stories", "README.md");
const MANIFEST = path.join(".agents", "cpt.json");

/** find_root <start>: the nearest directory at or above <start> holding the verifier, or "" outside a CPT project. */
export function findRoot(start: string): string {
	let dir = path.resolve(start);
	for (;;) {
		if (fs.existsSync(path.join(dir, VERIFIER))) return dir;
		const parent = path.dirname(dir);
		if (parent === dir) return "";
		dir = parent;
	}
}

export function ruleFiles(root: string): string[] {
	const dir = path.join(root, ".agents", "rules");
	let entries: string[];
	try {
		entries = fs.readdirSync(dir);
	} catch {
		return [];
	}
	return entries
		.filter((name) => name.endsWith(".md"))
		.sort()
		.map((name) => path.join(".agents", "rules", name));
}

export function readText(file: string): string | undefined {
	try {
		return fs.readFileSync(file, "utf8");
	} catch {
		return undefined;
	}
}

/** The frontmatter keys of a doc, as plain strings; the values are not parsed further. */
export function frontmatterOf(text: string): Record<string, string> {
	const meta: Record<string, string> = {};
	const block = text.match(/^---\n([\s\S]*?)\n---/);
	if (block === null) return meta;
	for (const line of block[1].split("\n")) {
		const pair = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
		if (pair !== null) meta[pair[1]] = pair[2].replace(/^["']|["']$/g, "").trim();
	}
	return meta;
}

/** A doc's `# <ID> — <title>` heading, when its frontmatter carries no `title`. */
export function headingTitle(text: string): string {
	const heading = text.match(/^# (.+)$/m)?.[1] ?? "";
	const parts = heading.split(" — ");
	return (parts.length > 1 ? parts.slice(1).join(" — ") : heading).trim();
}

/** The `version` the manifest records, or null when there is no manifest to read. */
export function readVersion(root: string): string | null {
	const text = readText(path.join(root, MANIFEST));
	if (text === undefined) return null;
	try {
		const version = (JSON.parse(text) as { version?: unknown }).version;
		return typeof version === "string" && version !== "" ? version : null;
	} catch {
		return null;
	}
}

/** What `AGENTS.md` § PROJECT says about the project; a field it does not set is absent. */
export interface ProjectFields {
	name?: string;
	tier?: string;
	packs?: string;
}

/** `<Name>`, `<Docs tier>` and `<Stack packs>` from the § PROJECT bullets, each cut where the bullet explains itself. */
export function readProjectFields(root: string): ProjectFields {
	const agents = readText(path.join(root, "AGENTS.md"));
	if (agents === undefined) return {};
	const start = agents.search(/^## \d+\. PROJECT$/m);
	if (start < 0) return {};
	const section = agents.slice(start).split("\n## ")[0];
	const field = (label: string): string | undefined => {
		const line = section.match(new RegExp(`^- \\*\\*${label}\\*\\*: (.*)$`, "m"))?.[1];
		if (line === undefined) return undefined;
		const cut = line.search(/ — | \(|;/);
		const value = (cut < 0 ? line : line.slice(0, cut)).trim();
		if (value === "") return undefined;
		return value.replace(/^_(.*)_$/, (_all, inner: string) => (inner === "not set" ? "not set" : "none"));
	};
	const fields: ProjectFields = {};
	const name = field("Name");
	const tier = field("Docs tier");
	const packs = field("Stack packs");
	if (name !== undefined) fields.name = name;
	if (tier !== undefined) fields.tier = tier;
	if (packs !== undefined) fields.packs = packs;
	return fields;
}

/** The counts the verifier's `cpt:stats` block holds, and the AC figure beside them. */
export interface BacklogStats {
	total: number;
	done: number;
	progress: number;
	ready: number;
	blocked: number;
	met: number;
	criteria: number;
	percent: string;
	open?: number;
	blocking?: number;
}

/** The counts in the generated `cpt:stats` block, or null when the backlog index has none. */
export function readStats(root: string): BacklogStats | null {
	const text = readText(path.join(root, STATS_README));
	if (text === undefined) return null;
	const begin = text.indexOf("<!-- cpt:stats -->");
	const end = text.indexOf("<!-- /cpt:stats -->");
	if (begin < 0 || end < begin) return null;
	const block = text.slice(begin, end);
	const rows = block.match(/^\| (\d+) \| (\d+) \| (\d+) \| (\d+) \| (\d+) \|/m);
	const ac = block.match(/^AC met (\d+)\/(\d+) \(([^)]+)\)/m);
	if (rows === null || ac === null) return null;
	const stats: BacklogStats = {
		total: Number(rows[1]),
		done: Number(rows[2]),
		progress: Number(rows[3]),
		ready: Number(rows[4]),
		blocked: Number(rows[5]),
		met: Number(ac[1]),
		criteria: Number(ac[2]),
		percent: ac[3],
	};
	const questions = block.match(/Open: (\d+) · Blocking: (\d+)/);
	if (questions !== null) {
		stats.open = Number(questions[1]);
		stats.blocking = Number(questions[2]);
	}
	return stats;
}

/** The three header lines of the story's § 4; a missing field loses its label with it. */
export function headerLines(root: string): string[] {
	const version = readVersion(root);
	const fields = readProjectFields(root);
	const project = [
		fields.name,
		fields.tier === undefined ? undefined : `tier ${fields.tier}`,
		fields.packs === undefined ? undefined : `packs ${fields.packs}`,
	]
		.filter((part): part is string => part !== undefined)
		.join(" · ");
	const first = [version === null ? "CPT" : `CPT ${version}`, project].filter((part) => part !== "").join("  ");

	const stats = readStats(root);
	if (stats === null) return [first, "no backlog yet"];
	const second = `stories ${stats.total}  ${storyBar(stats.done, stats.progress, stats.total)} ${stats.done} done · ${stats.progress} in progress · ${stats.ready} ready · ${stats.blocked} blocked`;
	const questions = [
		stats.open === undefined ? undefined : `open questions ${stats.open}`,
		stats.blocking === undefined ? undefined : `blocking ${stats.blocking}`,
	].filter((part): part is string => part !== undefined);
	const third = [`AC met ${stats.met}/${stats.criteria} (${stats.percent})`, ...questions].join(" · ");
	return [first, second, third];
}

/** The story id in a `<type>/<STORY-ID>-<slug>` branch name, else null (rule 04 § 1). */
export function storyIdOf(branch: string | null): string | null {
	if (branch === null) return null;
	return branch.match(/^[a-z]+\/(US-[A-Z]{2,6}-\d{3})-/)?.[1] ?? null;
}
