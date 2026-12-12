/**
 * The docs check as pi shows it: the tools whose edits it watches, the generated indexes it never rewrites, and what a
 * verifier run means for the footer status and for the model (US-PIA-001 … US-PIA-003).
 */

import { VERIFIER } from "./project.ts";

/** The verifier regenerates these blocks from story frontmatter; fixing one mid-read rewrites the file. */
export const GENERATED_INDEXES = ["docs/README.md", "docs/03-stories/README.md"];

/** Tools whose `path` argument names a file the verifier cares about. */
export const FILE_TOOLS = new Set(["edit", "write"]);

export const STATUS_KEY = "cpt-docs";

/** errors_from <output>: the "N error(s)" count on the verifier's summary line, or undefined when it did not print one. */
export function errorsFrom(output: string): number | undefined {
	const matches = [...output.matchAll(/(\d+) error\(s\)/g)];
	const last = matches.at(-1);
	return last ? Number(last[1]) : undefined;
}

/** warnings_from <output>: the "N warning(s)" count on the verifier's summary line, or undefined. */
export function warningsFrom(output: string): number | undefined {
	const matches = [...output.matchAll(/(\d+) warning\(s\)/g)];
	const last = matches.at(-1);
	return last ? Number(last[1]) : undefined;
}

/** spawn_error <output>: Node's `spawn <cmd> E…` line when the verifier never started and printed no summary line. */
export function spawnError(output: string): string | undefined {
	if (errorsFrom(output) !== undefined) return undefined;
	return output.match(/^spawn \S+ E[A-Z]+$/m)?.[0];
}

/** The text a model gets when the verifier never ran (US-PIA-003 § 4). */
export const couldNotRun = (reason: string) =>
	`⚠️ CPT: the docs verifier could not run (${reason}). Run \`node ${VERIFIER}\` by hand before reporting this task done.`;

/** The text a model gets when pi stopped the verifier mid-run: a --fix may have rewritten part of docs/ (US-PIA-003 § 4). */
export const STOPPED = `⚠️ CPT: the docs verifier was stopped before it finished (timeout or abort), so files under docs/ may be half-fixed. Run \`node ${VERIFIER}\` by hand before reporting this task done.`;

/**
 * The footer text for one verifier run (US-PIA-002 § 4). A run pi stopped never finished, and a verifier that could not
 * be spawned never ran — pi reports that as code 1 with Node's `spawn <cmd> E…` text, not as a throw — so neither is a
 * docs result.
 */
export function statusFrom(code: number, output: string, killed = false): string {
	if (killed || spawnError(output) !== undefined) return "CPT: verifier failed";
	const errors = errorsFrom(output);
	if (code === 0) {
		const warnings = warningsFrom(output) ?? 0;
		return warnings > 0 ? `CPT: ${warnings} docs warning(s)` : "CPT: docs ok";
	}
	return errors === undefined ? "CPT: verifier reported problems" : `CPT: ${errors} docs error(s)`;
}
