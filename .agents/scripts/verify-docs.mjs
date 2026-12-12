#!/usr/bin/env node
/**
 * Verify the CPT doc set against the contracts in .agents/rules/02-docs-navigation.md.
 *
 * Usage: node .agents/scripts/verify-docs.mjs [--docs DIR] [--strict] [--fix] [--time]
 *        (agent-facing: [--diff BASE] [--context STORY_ID [--budget WORDS]] [--review STORY_ID --diff BASE [--ran CMD=EXIT]…])
 *
 *   --fix     regenerate every generated block (<!-- cpt:<kind> --> … <!-- /cpt:<kind> -->) before checking
 *   --strict  treat warnings as errors
 *   --time    report wall-clock runtime on stderr as `verify-docs: <seconds>s`; stdout is unchanged and the exit code
 *             does not move, so the hook and CI can watch the 2.0 s budget (NFR-09) without parsing the report
 *
 * Exit codes: 0 = no errors, 1 = errors found (or warnings with --strict), 2 = docs directory not found.
 * Node standard library only.
 *
 * This is a byte-for-byte port of the Python verifier it replaced (US-NOD-002). The message strings, the order findings are produced
 * in, and the bytes `--fix` writes are frozen by tests/parity/golden/ — do not "improve" them.
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { readSeeds } from "./design-seeds.mjs";
import { generatedTokens, projectRoot, ROLE_STEPS } from "./design-tokens.mjs";
import { parseFrontmatter, pyLstrip, pySplitWs, pyStrip, splitLines, subAll } from "./frontmatter.mjs";

export { parseFrontmatter, pyLstrip, pySplitWs, pyStrip, splitLines };

export const STORY_STATUSES = ["done", "in-progress", "ready", "blocked", "draft", "closed"]; // order used in stats
export const PRIORITIES = new Set(["P0", "P1", "P2", "P3"]);
const SIZES = new Set(["S", "M", "L"]);
// A skill is loaded whole into an agent's context. 1800 words is the ceiling that keeps the biggest one (cpt-release,
// 1663 words at 2.3.0) from crowding out the task it was loaded for; see NFR-09's sibling in conventions.md.
export const SKILL_WORDS_BUDGET = 1800;
// ADR-0008: a size-S story whose change is at most this many lines (diff plus untracked files) may be reviewed `light`.
export const REVIEW_LIGHT_MAX_LINES = 200;
// US-RVW-004: the CHANGES REQUIRED count on one story from which the next review is a full one, not a delta.
export const REVIEW_FULL_AFTER = 3;
// What `--context` lets one story pull in before it reports `over budget` (US-LNK-002): the largest pack measured in the
// kit's own doc set and examples/lite, rounded up to the next 500 words — the measurement is in conventions.md.
export const CONTEXT_WORDS_BUDGET = 12500;

const SIZE_DAYS = new Map([["S", 1.0], ["M", 2.5], ["L", 4.5]]); // story-days per size, the delivery plan's only source
export const OQ_STATUSES = new Set(["open", "answered", "withdrawn"]);
const OQ_REQUIRED_FIELDS = ["Status", "Raised", "Blocks", "Assumption", "Answer"];
const ADR_STATUSES = new Set(["proposed", "accepted", "superseded", "deprecated"]);
const TIERS = new Set(["lite", "standard", "full"]);
const RELEASE_ENVIRONMENTS = new Set(["staging", "production"]);
const RELEASE_STATUSES = new Set(["planned", "deployed", "rolled-back"]);
const RELEASE_REQUIRED = ["id", "version", "date", "environment", "status", "previous", "stories"];
const RELEASE_SECTIONS = ["Included stories", "Changes", "Migrations", "Pre-release gates", "Deployment",
    "Post-deploy checks", "Rollback"];
const INCIDENT_SEVERITIES = new Set(["SEV1", "SEV2", "SEV3", "SEV4"]);
const INCIDENT_STATUSES = new Set(["open", "mitigated", "resolved", "closed"]);
const INCIDENT_REQUIRED = ["id", "title", "severity", "status", "detected"];
const INCIDENT_SECTIONS = ["Impact", "Timeline", "Mitigation", "Root cause", "Detection", "Actions"];
const SIGN_OFF_STATUSES = new Set(["pending", "signed", "waived"]);
// ADR-0004: an independent acceptance is a review file in 05-quality/reviews/, with these fields and sections.
const REVIEW_SECTIONS = ["Scope", "What was checked", "Findings", "Verdict"];
const REVIEW_ACCEPTS = new Set(["accept", "accepted", "accept-with-findings", "accept with findings"]);
const SIGN_OFF_GATES = ["G1", "G2", "G3", "G4"];
// § 4 of US-DSN-008: the record's sections, in Google DESIGN.md's order, so another tool can read it.
const DESIGN_SYSTEM_SECTIONS = ["Overview", "Directions", "Colors", "Typography", "Layout", "Elevation", "Shapes",
    "Motion", "Voice", "Components", "Do's and Don'ts", "The gate"];
/** The one kind of generated block a design record holds, in § Colors and § Typography (US-DSN-008 § 4). */
const DESIGN_TOKENS_BLOCK = "design-tokens";
const SIGN_OFF_COLUMNS = ["Gate", "Criterion", "Evidence", "Status", "Signed by", "Role", "Date", "Note"];
const PACK_PREFIX = "cpt-stack-";
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const COMMIT_RE = /^[0-9a-f]{7,40}$/i;
const COMMAND_RE = /`([^`\n]{1,200})`/;
// A span is a command when its first word is one of the runners a reader is meant to type.
const COMMAND_PREFIXES = ["python3 ", "python ", "node ", "./install.sh", "bash ", "git ", "pytest", "npm ", "npx "];
// Current-state prose: the files where a repeated command is drift. The record directories (00-source, 03-stories,
// 04-decisions, 05-quality, 06-reports, 07-release) are excluded on purpose — a record keeps the command it ran, forever.
const IN_SCOPE_DOC_FILES = ["README.md", "01-overview", "02-reference", "08-ops"];

const TC_RE = /\bTC-[A-Z]{2,6}-\d{3}\b/;
export const TC_ROW_RE = /^\|\s*(TC-[A-Z]{2,6}-\d{3})\s*\|\s*(US-[A-Z]+-\d{3})\s*\|\s*([^|]*)\|/m;
const GAP_ROW_RE = /^\|\s*(US-[A-Z]+-\d{3})\s*\|\s*(AC\d+)\s*\|\s*([^|]*)\|/m;
const AC_ROW_RE = /^\|\s*(AC\d+)\s*\|/m;
const AC_CELL_RE = /AC(\d+)(?:\s*[\u2013\u2014-]\s*AC?(\d+))?/;
const PROJECT_TYPES = new Set([
    "web-app", "api-service", "mobile-app", "cli-tool",
    "library", "data-ml", "integration", "desktop-app",
]);
const STORY_REQUIRED = ["id", "title", "epic", "status", "priority", "size", "depends_on", "open_questions"];
const STORY_LISTS = ["depends_on", "open_questions", "accepted_assumptions", "refs"];
const FINISHED = new Set(["done", "closed"]);

export const EPIC_DIR_RE = /^EPIC-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EPIC_CODE_RE = /^[A-Z]{2,6}$/;
export const STORY_ID_RE = /^US-([A-Z]{2,6})-\d{3}$/;
export const STORY_FILE_RE = /^(US-[A-Z]{2,6}-\d{3})(?:-[a-z0-9-]+)?\.md$/;
export const ADR_FILE_RE = /^(ADR-\d{4})(?:-[a-z0-9-]+)?\.md$/;
export const RELEASE_FILE_RE = /^(REL-\d{3})(?:-[a-z0-9-]+)?\.md$/;
export const INCIDENT_FILE_RE = /^(INC-\d{3})(?:-[a-z0-9-]+)?\.md$/;
export const OQ_HEADING_RE = /^##\s+(OQ-\d{2,})\b\s*(?:[—–-]\s*)?(.*)$/;
const OQ_FIELD_RE = /^-\s+\*\*([A-Za-z][A-Za-z ]*)\*\*:\s*(.*)$/;
const LINK_RE = /(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/;
const MENTION_RE = /\b(US-[A-Z]{2,6}-\d{3}|OQ-\d{2,}|ADR-\d{4}|REL-\d{3}|INC-\d{3})\b/;
const ASSUMPTION_TAG_RE = /\[assumption:\s*(OQ-\d{2,})\]/;
const PACK_REF_RE = /cpt-stack-([a-z0-9]+(?:-[a-z0-9]+)*)/;
const NFR_RE = /\bNFR-\d{2,}\b/;
// Something a reference contract can be checked against: a test-case id, a path under tests/, a test file name, or a
// test runner command. Table separators and header cells are checked separately (ORACLE_COLUMN_RE).
const ORACLE_RE = new RegExp(
    "\\bTC-[A-Z]{2,6}-\\d{3}\\b"
    + "|\\btests?/[\\w./-]+"
    + "|\\b(?:test_[\\w]+|[\\w-]+_(?:test|spec))\\.(?:py|js|ts|tsx|jsx|go|rs|java|kt|rb|php|cs|swift)\\b"
    + "|\\b(?:pytest|npm (?:run )?test|yarn test|go test|cargo test|dotnet test|phpunit|rspec|swift test|mvn test)\\b"
);
const ORACLE_COLUMN_RE = /^\|\s*(?:oracle|checked by|test|tests)\s*\|/im;
// The verifier's own separator: loose on purpose (the stricter first definition in the Python module is replaced).
const TABLE_SEPARATOR_RE = /^\|?[\s:|-]+\|?$/;
// Template placeholders look like `<capability>` or `<What problem, for whom>`: '<' at a word boundary, a letter first,
// and no characters that occur in comparisons, generics after a word, e-mails, or URLs.
const PLACEHOLDER_RE = /(?:^|(?<=[\s(|]))<([A-Za-z][^<>@=:/\n]*)>/;
const EMPTY_FIELD_RE = /^-\s+\*\*[^*]+\*\*:\s*$/;
export const BLOCK_RE = /(<!-- cpt:([a-z-]+) -->[ \t]*\r?\n)(.*?)(<!-- \/cpt:\2 -->)/sd;
const BLOCK_MARKER_RE = /<!-- (\/?)cpt:([a-z-]+) -->/;
const FENCE_RE = /^\s*(`{3,}|~{3,})(.*)$/;
const INLINE_CODE_RE = /`[^`]*`/;
// Directories under docs/ that are never documentation: walking them is slow and `--fix` must not rewrite
// vendored or VCS files that happen to sit beside the docs.
const IGNORED_DOC_DIRS = new Set(["node_modules", ".git", ".hg", ".svn", ".venv", "venv", "__pycache__", ".tox", ".cache"]);
const NO_ANSWER = new Set(["", "—", "-", "none"]);

/** Python string ordering compares code points; JavaScript's < compares UTF-16 code units. */
export function cmpStr(a, b) {
    if (a === b) return 0;
    const left = Array.from(a);
    const right = Array.from(b);
    const count = Math.min(left.length, right.length);
    for (let i = 0; i < count; i += 1) {
        const ca = left[i].codePointAt(0);
        const cb = right[i].codePointAt(0);
        if (ca !== cb) return ca < cb ? -1 : 1;
    }
    if (left.length === right.length) return 0;
    return left.length < right.length ? -1 : 1;
}

function sortedStrings(values) {
    return [...values].sort(cmpStr);
}

/** str(value) as an f-string renders it: None, True/False, and list repr for containers. */
function pyStr(value) {
    if (value === undefined || value === null) return "None";
    if (typeof value === "string") return value;
    if (typeof value === "boolean") return value ? "True" : "False";
    if (typeof value === "number") return String(value);
    if (Array.isArray(value)) return `[${value.map(pyRepr).join(", ")}]`;
    return String(value);
}

function pyRepr(value) {
    if (typeof value === "string") {
        return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
    }
    return pyStr(value);
}

export function globalClone(re) {
    return new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
}

function findAll(re, text) {
    return [...text.matchAll(globalClone(re))];
}

function escapeRe(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function capitalize(text) {
    if (!text) return "";
    return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

function stripChars(text, chars) {
    let out = text;
    let start = 0;
    while (start < out.length && chars.includes(out[start])) start += 1;
    out = out.slice(start);
    let end = out.length;
    while (end > 0 && chars.includes(out[end - 1])) end -= 1;
    return out.slice(0, end);
}

/** A frontmatter scalar as text: an absent field and an empty one both read as "", never as the "[]" an empty
 *  field parses to (that made `release:` report `release '[]' does not exist`). */
function scalarText(meta, key) {
    const value = meta.get(key);
    return isBlank(value) ? "" : pyStrip(pyStr(value));
}

function isBlank(value) {
    // Python's `value or ""`: an empty list or object is falsy there, while [] and {} are truthy in JS. An empty
    // frontmatter field parses to [], so without this `approved_by:` would not read as blank.
    const nothing = value === undefined || value === null || value === false || value === 0
        || (Array.isArray(value) && value.length === 0)
        || (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0);
    const text = pyStrip(nothing ? "" : pyStr(value));
    return ["", "—", "-", "none", "tbd", "TBD", '""'].includes(text) || text.toLowerCase().startsWith("<");
}

function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    if (year < 1 || year > 9999 || month < 1 || month > 12) return false;
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    return day >= 1 && day <= days;
}

/** urllib.parse.unquote(): %XX bytes decoded as UTF-8, invalid sequences replaced, '+' untouched. */
export function unquote(text) {
    if (!text.includes("%")) return text;
    const chunks = [];
    let literal = "";
    for (let i = 0; i < text.length; i += 1) {
        if (text[i] === "%" && i + 2 < text.length && /^[0-9A-Fa-f]{2}$/.test(text.slice(i + 1, i + 3))) {
            if (literal) {
                chunks.push(Buffer.from(literal, "utf8"));
                literal = "";
            }
            chunks.push(Buffer.from([parseInt(text.slice(i + 1, i + 3), 16)]));
            i += 2;
        } else {
            literal += text[i];
        }
    }
    if (literal) chunks.push(Buffer.from(literal, "utf8"));
    return Buffer.concat(chunks).toString("utf8");
}

// --------------------------------------------------------------------------- paths and files

/** Path.resolve(): realpath the deepest existing ancestor, keep the rest lexical. */
export function resolvePath(target) {
    const absolute = path.resolve(target);
    const tail = [];
    let current = absolute;
    for (;;) {
        try {
            return path.join(fs.realpathSync.native(current), ...tail);
        } catch {
            const parent = path.dirname(current);
            if (parent === current) return absolute;
            tail.unshift(path.basename(current));
            current = parent;
        }
    }
}

export function isUnder(target, base) {
    if (target === base) return true;
    const rel = path.relative(base, target);
    return rel !== "" && rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** str(path.relative_to(root)), falling back to the absolute path as Python does. */
function relativeTo(target, root) {
    const rel = path.relative(root, target);
    if (rel === "") return ".";
    if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return target;
    return rel.split(path.sep).join("/");
}

function exists(target) {
    try {
        fs.statSync(target);
        return true;
    } catch {
        return false;
    }
}

export function isFile(target) {
    try {
        return fs.statSync(target).isFile();
    } catch {
        return false;
    }
}

export function isDir(target) {
    try {
        return fs.statSync(target).isDirectory();
    } catch {
        return false;
    }
}

function readdirNames(directory) {
    try {
        return fs.readdirSync(directory);
    } catch {
        return [];
    }
}

/** Path.glob("<prefix>*<suffix>") in one directory, sorted like Python (by the full path string). */
function globDir(directory, namePattern) {
    return readdirNames(directory)
        .filter((name) => namePattern.test(name))
        .map((name) => path.join(directory, name))
        .sort(cmpStr);
}

/** Path.rglob("*.md"): recursive, symlinked directories are not followed, results sorted. */
export function rglobDir(directory, namePattern) {
    const out = [];
    const walk = (current) => {
        let entries;
        try {
            entries = fs.readdirSync(current, { withFileTypes: true });
        } catch {
            return;
        }
        for (const entry of entries) {
            const full = path.join(current, entry.name);
            if (entry.isDirectory()) {
                if (IGNORED_DOC_DIRS.has(entry.name)) continue;
                walk(full);
            } else if (namePattern.test(entry.name)) {
                out.push(full);
            }
        }
    };
    walk(directory);
    return out.sort(cmpStr);
}

/** Path.read_text(encoding="utf-8-sig", errors="replace"). */
export function readText(target) {
    let text = fs.readFileSync(target).toString("utf8");
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    return text;
}

function hasUtf8Bom(buffer) {
    return buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf;
}

// --------------------------------------------------------------------------- regex helpers on lines

function fenceMask(lines) {
    const mask = [];
    let opener = null;
    for (const rawLine of lines) {
        // splitLines(keepends=true) hands us lines with their terminator; Python's FENCE_RE relies on `$` matching
        // before it. Strip it here so both callers behave the same.
        const line = rawLine.replace(/[\r\n\v\f\x1c\x1d\x1e\x85\u2028\u2029]+$/u, "");
        const fence = FENCE_RE.exec(line);
        if (opener === null) {
            if (fence && !(fence[1][0] === "`" && fence[2].includes("`"))) opener = fence[1]; // ```a``` is inline code
            mask.push(opener !== null);
            continue;
        }
        mask.push(true);
        if (fence && fence[1][0] === opener[0] && fence[1].length >= opener.length && pyStrip(fence[2]) === "") {
            opener = null;
        }
    }
    return mask;
}

/** [line_number, line] outside fenced code blocks, with inline code and HTML comments removed. */
/** Drop HTML comments, keeping their newlines so line numbers survive. Linear: a lazy `/<!--.*?-->/s` regex
 *  backtracks quadratically on a file with one unclosed `<!--` (18 s on 320 KB against a 2 s budget). An unclosed
 *  comment is left verbatim, as the regex did when it failed to match. */
function stripHtmlComments(text) {
    let out = "";
    let index = 0;
    for (;;) {
        const start = text.indexOf("<!--", index);
        if (start < 0) return out + text.slice(index);
        const end = text.indexOf("-->", start + 4);
        out += text.slice(index, start);
        if (end < 0) return out + text.slice(start);
        const comment = text.slice(start, end + 3);
        out += "\n".repeat((comment.match(/\n/g) || []).length);
        index = end + 3;
    }
}

function proseLines(text) {
    const cleaned = stripHtmlComments(text);
    const lines = splitLines(cleaned);
    const mask = fenceMask(lines);
    const out = [];
    for (let i = 0; i < lines.length; i += 1) {
        if (!mask[i]) out.push([i + 1, subAll(INLINE_CODE_RE, "", lines[i])]);
    }
    return out;
}

/** Every inline-code span that starts with a runnable command, outside fenced blocks. */
function commandSpans(text) {
    const lines = splitLines(text);
    const mask = fenceMask(lines);
    const spans = [];
    for (let i = 0; i < lines.length; i += 1) {
        if (mask[i]) continue;
        for (const match of findAll(COMMAND_RE, lines[i])) {
            const command = pySplitWs(match[1]).join(" ");
            if (COMMAND_PREFIXES.some((prefix) => command.startsWith(prefix))) spans.push(command);
        }
    }
    return spans;
}

function githubSlug(heading) {
    let text = pyStrip(heading).toLowerCase();
    text = subAll(/<[^>]+>/, "", text);
    text = subAll(/\[([^\]]*)\]\([^)]*\)/, "$1", text);
    text = subAll(/[^\p{L}\p{N}_\- ]/gu, "", text); // keeps letters, digits, '_', '-', spaces — as GitHub does
    return text.replace(/ /g, "-");
}

/** Every heading outside fenced blocks: its line index, level, text, and anchor (GitHub's `-1` suffix on repeats). */
export function headings(lines) {
    const found = [];
    const counts = new Map();
    const mask = fenceMask(lines);
    for (let i = 0; i < lines.length; i += 1) {
        if (mask[i]) continue;
        const match = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(lines[i]);
        if (!match) continue;
        const slug = githubSlug(match[2]);
        const seen = counts.get(slug) ?? 0;
        found.push({ index: i, level: match[1].length, text: match[2], anchor: seen === 0 ? slug : `${slug}-${seen}` });
        counts.set(slug, seen + 1);
    }
    return found;
}

function headingAnchors(target) {
    return new Set(headings(splitLines(readText(target))).map((heading) => heading.anchor));
}

/** The section a link anchor names: its heading to the next heading of the same or higher level, or null. */
export function anchoredSection(text, anchor) {
    const lines = splitLines(text);
    const all = headings(lines);
    const start = all.findIndex((heading) => heading.anchor === unquote(anchor).toLowerCase());
    if (start === -1) return null;
    const next = all.slice(start + 1).find((heading) => heading.level <= all[start].level);
    return lines.slice(all[start].index, next ? next.index : lines.length).join("\n");
}

function sectionText(text, heading) {
    const match = new RegExp(`^##\\s+${escapeRe(heading)}\\s*$`, "m").exec(text);
    if (!match) return "";
    const rest = text.slice(match.index + match[0].length);
    const following = /^##\s+/m.exec(rest);
    return following ? rest.slice(0, following.index) : rest;
}

function numberedSection(text, number) {
    const match = new RegExp(`^##\\s*${number}\\.\\s*\\S.*$`, "m").exec(text);
    if (!match) return "";
    const rest = text.slice(match.index + match[0].length);
    const following = /^##\s+/m.exec(rest);
    return following ? rest.slice(0, following.index) : rest;
}

/** The lines of § 3 that are really table rows: a fenced example is illustration, not a criterion. */
function criterionLines(text) {
    // The fence mask is computed over the whole document, not over the § 3 slice: a fence opened in § 2 that closes just
    // after the heading would otherwise mask every criterion of a healthy story and turn its figure into a dash.
    const lines = splitLines(text);
    const mask = fenceMask(lines);
    const heading = lines.findIndex((line, index) => !mask[index] && /^##\s*3\.\s*\S/.test(line));
    if (heading === -1) return [];
    let end = lines.length;
    for (let index = heading + 1; index < lines.length; index += 1) {
        if (/^##\s+/.test(lines[index])) {
            end = index;
            break;
        }
    }
    return lines.slice(heading + 1, end).filter((_, offset) => !mask[heading + 1 + offset]);
}

/** A `## <n>.` heading that exists only inside a fenced block: the document has no such section, which is worth saying. */
function maskedSectionHeading(text, number) {
    const lines = splitLines(text);
    const mask = fenceMask(lines);
    const pattern = new RegExp(`^##\\s*${number}\\.\\s*\\S`);
    return lines.some((line, index) => mask[index] && pattern.test(line));
}

function storyAcIds(text) {
    return findAll(AC_ROW_RE, criterionLines(text).join("\n")).map((match) => match[1]);
}

function splitCriterionRow(line) {
    // Split on unescaped pipes: a criterion may quote a Markdown table whose pipes are escaped (`\|`), and a naive
    // split would both miscount the row and push the `Done` cell out of reach (US-ACP-002 migrated that row).
    const cells = [];
    let cell = "";
    for (let index = 0; index < line.length; index += 1) {
        if (line[index] === "\\" && line[index + 1] === "|") {
            cell += "|";
            index += 1;
        } else if (line[index] === "|") {
            cells.push(pyStrip(cell));
            cell = "";
        } else {
            cell += line[index];
        }
    }
    cells.push(pyStrip(cell));
    if (cells.length && cells[0] === "") cells.shift();
    if (cells.length && cells[cells.length - 1] === "") cells.pop();
    return cells;
}

function criterionRows(text) {
    // One entry per § 3 criterion row: its id, the raw `Done` cell, and what that cell says.
    const rows = [];
    for (const line of criterionLines(text)) {
        const match = AC_ROW_RE.exec(line);
        if (!match) continue;
        const cells = splitCriterionRow(line);
        // Only the five-cell shape declares a state. A row written before the cell existed carries four, and an older
        // story quoting a table may carry more: neither is an error, so an install upgrading from an older kit stays
        // green until `US-ACP-002`'s migration is run over its stories. A row wider than five in a file this kit wrote is
        // a typo with a cause we can name, so it warns instead of vanishing in silence.
        if (cells.length !== 5) {
            rows.push({ ac: match[1], raw: "", state: "absent", width: cells.length });
            continue;
        }
        const raw = cells[cells.length - 1];
        const bracketed = /^\[(?<mark>.*)\]$/s.exec(raw);
        let state = "invalid";
        if (raw === "" || (bracketed && bracketed.groups.mark.trim() === "")) state = "unmet";
        else if (bracketed && bracketed.groups.mark.trim().toLowerCase() === "x") state = "met";
        rows.push({ ac: match[1], raw, state });
    }
    return rows;
}

function criterionProgress(text) {
    const rows = criterionRows(text).filter((row) => row.state !== "absent");
    return { met: rows.filter((row) => row.state === "met").length, total: rows.length };
}

function storyRedLine(text) {
    for (const line of splitLines(numberedSection(text, 8))) {
        // the convention writes the marker bold ("- **Red:** …"), so drop the bullet and the emphasis first
        const marker = pyStrip(pyStrip(line).replace(/^[-*]+/, "")).replace(/\*\*/g, "");
        const match = /^red:\s*(?<rest>.*)$/i.exec(marker);
        if (match) return pyStrip(match.groups.rest.replace(/`/g, ""));
    }
    return null;
}

/**
 * The form a `Red:` line takes when the test that failed was deleted later (rule 05 § 1): the id no longer resolves, so
 * the line is accepted only when it says which story deleted it, that story exists, and it names the sha the run was on.
 */
const RED_DELETED_RE = /^none\s+[\u2014\u2013-]\s+.*?failed before the fix at\s+(?<sha>[0-9a-f]{7,40});\s*deleted by\s+(?<story>US-[A-Z]{2,6}-\d{3})/i;

function redTestIds(line) {
    const ids = [];
    // `.py[::Class.method]` until the migration, `.mjs[::case name]` after it: the suite is Node now, so a
    // Node-only story must be able to name its red test. `.py` ids stay valid: a CPT project may be a Python one.
    // A `node:test` case is registered by its display name, which may contain spaces
    // (`test("adds two numbers")`). Such a name must be quoted — `::"adds two numbers"` — because a bare qualifier is
    // followed by prose on the same line ("… failed before the fix"), and guessing where the name ends would make the
    // check unfalsifiable.
    const pattern = /(tests\/[A-Za-z0-9_.\/-]+\.(?:py|mjs|js))(?:::(?<qual>"[^"\n]+"|'[^'\n]+'|[A-Za-z_$][A-Za-z0-9_.$-]*))?/;
    for (const match of findAll(pattern, line.replace(/`/g, ""))) {
        const id = pyStrip(match[0]);
        if (!ids.includes(id)) ids.push(id);
    }
    return ids;
}

function testExists(root, testId) {
    const split = testId.indexOf("::");
    const pathPart = split >= 0 ? testId.slice(0, split) : testId;
    let qualifier = split >= 0 ? testId.slice(split + 2) : "";
    if (/^(?:"[^"]*"|'[^']*')$/.test(qualifier)) qualifier = qualifier.slice(1, -1);
    const target = path.join(root, pathPart);
    if (!isFile(target)) return false;
    if (!qualifier) return true;
    const text = readText(target);
    if (target.endsWith(".mjs") || target.endsWith(".js")) {
        // A node:test case is registered by name, so the name must appear as a string literal.
        return text.includes(`"${qualifier}"`) || text.includes(`'${qualifier}'`);
    }
    const dot = qualifier.lastIndexOf(".");
    const klass = dot >= 0 ? qualifier.slice(0, dot) : "";
    const method = dot >= 0 ? qualifier.slice(dot + 1) : qualifier;
    if (klass && !new RegExp(`^class\\s+${escapeRe(klass)}\\b`, "m").test(text)) return false;
    return new RegExp(`^\\s*def\\s+${escapeRe(method)}\\s*\\(`, "m").test(text);
}

function expandAcCell(cell) {
    const result = new Set();
    for (const match of findAll(AC_CELL_RE, cell)) {
        const first = parseInt(match[1], 10);
        const last = match[2] ? parseInt(match[2], 10) : first;
        if (last >= first) {
            for (let n = first; n <= Math.min(last, first + 50); n += 1) result.add(`AC${n}`);
        }
    }
    return result;
}

function parseTestCases(text) {
    const covered = new Map();
    for (const match of findAll(TC_ROW_RE, text)) {
        if (!covered.has(match[2])) covered.set(match[2], new Set());
        for (const ac of expandAcCell(match[3])) covered.get(match[2]).add(ac);
    }
    const gaps = findAll(GAP_ROW_RE, sectionText(text, "Known gaps"))
        .map((match) => [match[1], match[2], pyStrip(match[3])]);
    return [covered, gaps];
}

// --------------------------------------------------------------------------- parsing

function isOneOf(value, allowed) {
    return typeof value === "string" && (allowed instanceof Set ? allowed.has(value) : allowed.includes(value));
}

/** A frontmatter value as a list: lists as-is, a non-empty scalar as one item, anything else empty. */
function asList(value) {
    if (Array.isArray(value)) return value;
    return typeof value === "string" && value ? [value] : [];
}

function listOf(meta, key) {
    const value = meta.get(key);
    return Array.isArray(value) ? value : [];
}

/** Every story a story waits on, directly or through another story. A cycle is reported by checkCycles; this walk
 *  returns what it found instead of hanging, so the plan still renders. */
export function transitiveDeps(stories) {
    const result = new Map();
    const visit = (id) => {
        if (result.has(id)) return result.get(id);
        const deps = new Set();
        result.set(id, deps); // set first: a back edge then reads an empty set instead of recursing forever
        for (const dep of listOf(stories.get(id).meta, "depends_on")) {
            if (!stories.has(dep)) continue;
            deps.add(dep);
            for (const next of visit(dep)) deps.add(next);
        }
        return deps;
    };
    for (const id of sortedStrings([...stories.keys()])) visit(id);
    return result;
}

/**
 * The story dependency graph as lanes: connected components under transitive `depends_on`, each listed in dependency
 * order. Different lanes never depend on each other, so they are what a plan may run in parallel; inside a lane the
 * order is a topological one. A branching lane can still leave two stories unordered — the in-progress check is
 * pairwise dependency, not lane equality.
 */
export function storyLanes(stories, waves = new Map()) {
    const ids = sortedStrings([...stories.keys()]);
    const parent = new Map(ids.map((id) => [id, id]));
    const find = (id) => {
        let root = id;
        while (parent.get(root) !== root) root = parent.get(root);
        while (parent.get(id) !== root) {
            const next = parent.get(id);
            parent.set(id, root);
            id = next;
        }
        return root;
    };
    for (const id of ids) {
        for (const dep of listOf(stories.get(id).meta, "depends_on")) {
            if (!stories.has(dep)) continue;
            const a = find(id);
            const b = find(dep);
            if (a !== b) parent.set(cmpStr(a, b) <= 0 ? b : a, cmpStr(a, b) <= 0 ? a : b);
        }
    }
    const groups = new Map();
    for (const id of ids) {
        const root = find(id);
        if (!groups.has(root)) groups.set(root, []);
        groups.get(root).push(id);
    }
    const days = (id) => SIZE_DAYS.get(pyStr(stories.get(id).meta.get("size") ?? "")) ?? 0.0;
    const lane = (root, members) => {
        const inside = new Set(members);
        const waiting = new Map(members.map((id) => [id,
            listOf(stories.get(id).meta, "depends_on").filter((dep) => inside.has(dep)).length]));
        const blockedBy = new Map(members.map((id) => [id, []]));
        for (const id of members) {
            for (const dep of listOf(stories.get(id).meta, "depends_on")) {
                if (inside.has(dep)) blockedBy.get(dep).push(id);
            }
        }
        const ready = members.filter((id) => waiting.get(id) === 0).sort(cmpStr);
        const order = [];
        while (ready.length) {
            const id = ready.shift();
            order.push(id);
            for (const next of blockedBy.get(id).sort(cmpStr)) {
                waiting.set(next, waiting.get(next) - 1);
                if (waiting.get(next) === 0) ready.push(next);
            }
            ready.sort(cmpStr);
        }
        // A cycle leaves members behind; checkCycles names it, and the block still has to list every story once.
        if (order.length < members.length) order.push(...members.filter((id) => !order.includes(id)).sort(cmpStr));
        const epicWaves = members.map((id) => waves.get(stories.get(id).meta.get("epic")) ?? 1);
        return {
            root,
            wave: Math.min(...epicWaves),
            order,
            days: members.reduce((sum, id) => sum + days(id), 0),
            done: members.filter((id) => FINISHED.has(stories.get(id).status)).length,
        };
    };
    const lanes = [...groups.entries()].map(([root, members]) => lane(root, members)).sort((a, b) =>
        (a.wave !== b.wave ? a.wave - b.wave : cmpStr(a.root, b.root)));
    return lanes.map((entry, index) => ({ ...entry, id: `L${index + 1}` }));
}

export function fenceSpans(text) {
    const spans = [];
    let offset = 0;
    let start = null;
    const lines = splitLines(text, true);
    const mask = fenceMask(lines);
    for (let i = 0; i < lines.length; i += 1) {
        if (mask[i] && start === null) start = offset;
        else if (!mask[i] && start !== null) {
            spans.push([start, offset]);
            start = null;
        }
        offset += lines[i].length;
    }
    if (start !== null) spans.push([start, offset]);
    return spans;
}

function inSpans(position, spans) {
    return spans.some(([start, end]) => start <= position && position < end);
}

export function blankSpans(text, spans) {
    let out = text;
    for (const [start, end] of spans) {
        out = out.slice(0, start) + out.slice(start, end).replace(/[^\r\n]/g, " ") + out.slice(end);
    }
    return out;
}

function isBriefContent(line, nextLine) {
    const stripped = pyStrip(line);
    if (!stripped || stripped.startsWith("#") || stripped.startsWith(">") || /^\*\*[^*]+\*\*$/.test(stripped)) {
        return false;
    }
    if (stripped.startsWith("|")) {
        if (TABLE_SEPARATOR_RE.test(stripped) || TABLE_SEPARATOR_RE.test(pyStrip(nextLine) || "x")) {
            return false; // separator row, or header row (followed by a separator)
        }
        return subAll(/[|\s]/, "", stripped) !== "";
    }
    return !EMPTY_FIELD_RE.test(stripped);
}

function docSections(text) {
    const result = new Map();
    let current = null;
    for (const [, line] of proseLines(text)) {
        if (line.startsWith("## ")) {
            current = pyStrip(line.slice(3));
            if (!result.has(current)) result.set(current, []);
            continue;
        }
        if (current !== null) result.get(current).push(line);
    }
    return result;
}

function sectionHasContent(lines) {
    for (let index = 0; index < lines.length; index += 1) {
        const nextLine = index + 1 < lines.length ? lines[index + 1] : "";
        if (["—", "-", "_not applicable_"].includes(pyStrip(lines[index]))) continue;
        if (isBriefContent(lines[index], nextLine)) return true;
    }
    return false;
}

function tableRows(lines) {
    const rows = [];
    let seenSeparator = false;
    for (const line of lines) {
        const stripped = pyStrip(line);
        if (!stripped.startsWith("|")) {
            if (rows.length) break;
            continue;
        }
        if (TABLE_SEPARATOR_RE.test(stripped)) {
            seenSeparator = true;
            continue;
        }
        if (!seenSeparator) continue; // header
        rows.push(stripped.replace(/^\|+/, "").replace(/\|+$/, "").split("|").map((cell) => pyStrip(cell)));
    }
    return rows;
}

/**
 * The id a `routed:` part of an Outcome cell names: the text of a Markdown link to the record, with no leading
 * parenthesis and no trailing sentence punctuation (`(OQ-10)`, `OQ-10.`, `OQ-10,`), so a typo there does not read as
 * a missing record (US-FBL-001).
 * A part with no id after it names nothing.
 */
function routedId(part) {
    const match = /^routed:\s*(.*)$/.exec(part);
    if (!match) return null;
    const link = /^\[([^\]]+)\]\([^)]*\)/.exec(match[1]);
    const id = (link ? link[1] : match[1].split(/\s+/)[0]).replace(/^\(+/, "").replace(/[.,)]+$/, "");
    return id || null;
}

function table(header, rows) {
    const lines = [`| ${header.join(" | ")} |`, `|${header.map(() => "---").join("|")}|`];
    lines.push(...rows.map((row) => `| ${row.map((cell) => cell.replace(/\|/g, "\\|")).join(" | ")} |`));
    return `${lines.join("\n")}\n`;
}

function hasTable(text) {
    const lines = splitLines(text);
    const fenced = fenceMask(lines);
    for (let index = 0; index < lines.length - 1; index += 1) {
        if (fenced[index] || !pyLstrip(lines[index]).startsWith("|")) continue;
        if (!fenced[index + 1] && TABLE_SEPARATOR_RE.test(pyStrip(lines[index + 1]))) return true;
    }
    return false;
}

function skillFiles(docs) {
    const directory = path.join(docs, "..", ".agents", "skills");
    const files = [];
    for (const name of readdirNames(directory)) {
        const candidate = path.join(directory, name, "SKILL.md");
        if (exists(candidate)) files.push(candidate);
    }
    return files.sort(cmpStr);
}

function linkTo(fromFile, toFile, anchor = "") {
    const rel = path.relative(path.dirname(fromFile), toFile).split(path.sep).join("/");
    return anchor ? `${rel}#${anchor}` : rel;
}

// --------------------------------------------------------------------------- data

class Finding {
    constructor(level, target, message) {
        this.level = level; // "error" | "warning"
        this.path = target;
        this.message = message;
    }

    render() {
        return `${this.level.toUpperCase().padEnd(7)} ${this.path}: ${this.message}`;
    }
}

export class Story {
    constructor(id, target, meta) {
        this.id = id;
        this.path = target;
        this.meta = meta;
    }

    get status() {
        const value = this.meta.get("status");
        return typeof value === "string" ? value : "";
    }
}

class Question {
    constructor(id, title, heading, line, fields = new Map()) {
        this.id = id;
        this.title = title;
        this.heading = heading; // raw heading text, for the GitHub anchor
        this.line = line;
        this.fields = fields;
    }

    get status() {
        return this.fields.get("Status") ?? "";
    }

    get isOpen() {
        return this.status === "open";
    }
}

class Release {
    constructor(id, target, meta) {
        this.id = id;
        this.path = target;
        this.meta = meta;
    }

    get status() {
        const value = this.meta.get("status");
        return typeof value === "string" ? value : "";
    }

    get version() {
        const value = this.meta.get("version");
        return typeof value === "string" ? value : "";
    }
}

/** The `## ` heading a generated block sits under, read from the fence-blanked copy so offsets are unchanged. */
function enclosingSection(masked, index) {
    let heading = "";
    for (const match of masked.matchAll(/^##[ \t]+(.+)$/gm)) {
        if (match.index > index) break;
        heading = pyStrip(match[1]);
    }
    return heading;
}

/** One role of the DTCG file, resolved: an alias (`{brand.11}`) through the scale it names, a literal as itself. Any
 *  other shape is a finding `tokensFault` has already reported, so it renders as no value rather than a crash. */
function dtcgRole(dtcg, mode, role) {
    const value = dtcg.role?.[mode]?.[role]?.$value;
    if (typeof value === "string") {
        const [scale, step] = value.replace(/[{}]/g, "").split(".");
        return { step: `${scale}.${step}`, hex: dtcg[scale]?.[step]?.[mode]?.$value?.hex ?? null };
    }
    if (value && typeof value === "object") return { step: "solved", hex: value.hex ?? null };
    return { step: "solved", hex: null };
}

/** § Colors: role, the scale step it derives from, and the value in each generated mode. A value the seeds pin says
 *  so — per mode, because a step may be pinned in one mode and solved in the other. */
function colourBlock(dtcg, seeds) {
    const pinned = new Set(seeds.overrides.map((item) => `${item.scale}.${item.step}.${item.mode}`));
    const rows = Object.keys(dtcg.role?.[seeds.modes[0]] ?? {}).sort().map((role) => {
        const alias = ROLE_STEPS[role] ? `${ROLE_STEPS[role][0]}.${ROLE_STEPS[role][1]}` : null;
        return [
            `\`--${role}\``,
            alias ? `\`${alias}\`` : "solved",
            ...seeds.modes.map((mode) => {
                const value = dtcgRole(dtcg, mode, role);
                if (!value.hex) return "—";
                return pinned.has(`${alias}.${mode}`) ? `\`${value.hex}\` (pinned)` : `\`${value.hex}\``;
            }),
        ];
    });
    return table(["Role", "Scale step", ...seeds.modes.map(capitalize)], rows);
}

/** § Typography: the size steps with their size, then the three families. */
function typeBlock(dtcg) {
    const rows = Object.keys(dtcg.size ?? {}).sort((a, b) => Number(a) - Number(b))
        .map((step) => [`\`--fs-${step}\``, `\`${dtcg.size[step].$value.value}px\``, "—"]);
    for (const name of Object.keys(dtcg.font ?? {}).sort()) {
        rows.push([`\`--f-${name}\``, "—", `\`${dtcg.font[name].$value.join(", ")}\``]);
    }
    return table(["Type step", "Size", "Family"], rows);
}

/**
 * Everything a design record's checks and its two tables need, read once: the seeds, the generated files with their
 * markers, and the parsed DTCG file (or null). The verifier and the block renderer share the result through one Map, so
 * a run reads and parses the record's file once (US-DSN-008 AC9).
 */
function readDesignRecord(target) {
    const { seeds, problems } = readSeeds(readText(target));
    if (problems.length) return { seeds: null, problems, root: null, state: null, dtcg: null };
    const root = projectRoot(target);
    if (root === null) return { seeds, problems, root, state: null, dtcg: null };
    return { seeds, problems, root, ...generatedTokens(root, seeds) };
}

/** Renders the content of generated blocks from the parsed doc set. */
export class Generator {
    constructor(stories, questions, epics, oqFile, releases = new Map(), designRecords = new Map()) {
        this.stories = stories;
        this.questions = questions;
        this.epics = epics;
        this.oqFile = oqFile;
        this.releases = releases;
        this.designRecords = designRecords; // the verifier's cache: one reading per record per run
    }

    designRecord(target) {
        if (!this.designRecords.has(target)) this.designRecords.set(target, readDesignRecord(target));
        return this.designRecords.get(target);
    }

    blocking() {
        const result = new Map();
        for (const story of [...this.stories.values()].sort((a, b) => cmpStr(a.id, b.id))) {
            if (story.status !== "blocked") continue;
            for (const oq of listOf(story.meta, "open_questions")) {
                if (this.questions.has(oq) && this.questions.get(oq).isOpen) {
                    if (!result.has(oq)) result.set(oq, []);
                    result.get(oq).push(story.id);
                }
            }
        }
        return result;
    }

    oqCounts() {
        const statuses = [...this.questions.values()].map((question) => question.status);
        const count = (status) => statuses.filter((value) => value === status).length;
        return `**Open: ${count("open")} · Blocking: ${this.blocking().size} · `
            + `Answered: ${count("answered")} · Withdrawn: ${count("withdrawn")}**`;
    }

    acProgress() {
        const totals = { met: 0, total: 0 };
        for (const story of this.stories.values()) {
            const { met, total } = criterionProgress(readText(story.path));
            totals.met += met;
            totals.total += total;
        }
        return totals;
    }

    stats() {
        const counts = STORY_STATUSES.map((status) => String(
            [...this.stories.values()].filter((story) => story.status === status).length,
        ));
        const header = ["Stories", ...STORY_STATUSES.map((status) => capitalize(status.replace(/-/g, " ")))];
        const { met, total } = this.acProgress();
        const ac = total ? `${met}/${total} (${((met / total) * 100).toFixed(1)}%)` : "—";
        return `${table(header, [[String(this.stories.size), ...counts]])}\nAC met ${ac}\n`
            + `Open questions: ${this.oqCounts()}\n`;
    }

    epicsTable(target) {
        const rows = [];
        for (const epic of this.epics) {
            const own = [...this.stories.values()].filter((story) => story.meta.get("epic") === epic.name);
            const done = own.filter((story) => story.status === "done").length;
            const blocked = own.filter((story) => story.status === "blocked").length;
            rows.push([`[${epic.name}](${linkTo(target, epic.path)})`, epic.code, epic.title,
                String(own.length), String(done), String(blocked)]);
        }
        return table(["Epic", "Code", "Title", "Stories", "Done", "Blocked"], rows);
    }

    epicStories(target) {
        const epicName = path.basename(path.dirname(target));
        const rows = [];
        for (const story of [...this.stories.values()].sort((a, b) => cmpStr(a.id, b.id))) {
            if (story.meta.get("epic") !== epicName) continue;
            const deps = listOf(story.meta, "depends_on").join(", ") || "—";
            const { met, total } = criterionProgress(readText(story.path));
            rows.push([`[${story.id}](${linkTo(target, story.path)})`, pyStr(story.meta.get("title") ?? ""),
                pyStr(story.meta.get("priority") ?? ""), pyStr(story.meta.get("size") ?? ""), story.status, deps,
                total ? `${met}/${total}` : "—"]);
        }
        return table(["Id", "Title", "Priority", "Size", "Status", "Depends on", "AC"], rows);
    }

    /** Epic name → the epics its stories depend on (other epics only). */
    epicNeeds() {
        const epicOf = new Map();
        for (const story of this.stories.values()) epicOf.set(story.id, pyStr(story.meta.get("epic") ?? ""));
        const needs = new Map();
        for (const epic of this.epics) needs.set(epic.name, new Set());
        for (const story of this.stories.values()) {
            const epic = epicOf.get(story.id) ?? "";
            if (!needs.has(epic)) continue;
            for (const dependency of listOf(story.meta, "depends_on")) {
                const other = epicOf.get(dependency) ?? "";
                if (other && other !== epic && needs.has(other)) needs.get(epic).add(other);
            }
        }
        return needs;
    }

    /** The epics as strongly connected components (Tarjan), each a sorted list of names; a cycle is one of size ≥ 2. */
    epicComponents(needs) {
        const index = new Map();
        const low = new Map();
        const onStack = new Set();
        const stack = [];
        const components = [];
        const visit = (name) => {
            index.set(name, index.size);
            low.set(name, index.get(name));
            stack.push(name);
            onStack.add(name);
            for (const next of sortedStrings(needs.get(name))) {
                if (!index.has(next)) {
                    visit(next);
                    low.set(name, Math.min(low.get(name), low.get(next)));
                } else if (onStack.has(next)) {
                    low.set(name, Math.min(low.get(name), index.get(next)));
                }
            }
            if (low.get(name) !== index.get(name)) return;
            const members = [];
            let member;
            do {
                member = stack.pop();
                onStack.delete(member);
                members.push(member);
            } while (member !== name);
            components.push(sortedStrings(members));
        };
        for (const name of sortedStrings(needs.keys())) if (!index.has(name)) visit(name);
        return components;
    }

    /**
     * Wave = cross-epic dependency depth. The epics of a cycle collapse into one component, which takes one wave: one
     * more than the highest wave it depends on outside itself, or 1. Without a cycle this is the plain depth.
     */
    epicWaves() {
        const needs = this.epicNeeds();
        const componentOf = new Map();
        for (const members of this.epicComponents(needs)) for (const name of members) componentOf.set(name, members);
        const waveOf = new Map(); // component (by its first member) → wave
        const wave = (members) => {
            const key = members[0];
            if (waveOf.has(key)) return waveOf.get(key);
            let deepest = 0;
            for (const name of members) {
                for (const other of needs.get(name)) {
                    const theirs = componentOf.get(other);
                    if (theirs !== members) deepest = Math.max(deepest, wave(theirs));
                }
            }
            waveOf.set(key, deepest + 1);
            return deepest + 1;
        };
        const waves = new Map();
        for (const [name, members] of componentOf) waves.set(name, wave(members));
        return waves;
    }

    /**
     * One closed walk per group of epics that wait on each other (a strongly connected component of two or more): from
     * its alphabetically first epic through every member and back, `[A, B, C, B, A]`, each step a real dependency. A
     * group holding several overlapping cycles is one walk, so no member goes unnamed.
     */
    epicCycles() {
        const needs = this.epicNeeds();
        const cycles = [];
        for (const members of this.epicComponents(needs)) {
            if (members.length < 2) continue;
            const inside = new Set(members);
            // Shortest path inside the group from `from` to the first member `wanted` accepts, neighbours in name order,
            // so the walk is the same on every run.
            const shortest = (from, wanted) => {
                const previous = new Map([[from, null]]);
                const queue = [from];
                while (queue.length) {
                    const name = queue.shift();
                    for (const next of sortedStrings(needs.get(name))) {
                        if (!inside.has(next)) continue;
                        if (wanted(next)) {
                            const steps = [next];
                            for (let at = name; at !== from; at = previous.get(at)) steps.unshift(at);
                            return steps;
                        }
                        if (!previous.has(next)) {
                            previous.set(next, name);
                            queue.push(next);
                        }
                    }
                }
                return [];
            };
            const start = members[0];
            const walk = [start];
            const seen = new Set([start]);
            while (seen.size < members.length) {
                const steps = shortest(walk[walk.length - 1], (name) => !seen.has(name));
                for (const name of steps) seen.add(name);
                walk.push(...steps);
            }
            walk.push(...shortest(walk[walk.length - 1], (name) => name === start));
            cycles.push(walk);
        }
        return cycles.sort((x, y) => cmpStr(x[0], y[0]));
    }

    skillBudget() {
        const docs = path.dirname(path.dirname(this.oqFile));
        const counts = skillFiles(docs).map((target) => [path.basename(path.dirname(target)),
            pySplitWs(fs.readFileSync(target).toString("utf8")).length]);
        counts.sort((a, b) => (a[1] !== b[1] ? b[1] - a[1] : cmpStr(a[0], b[0])));
        const rows = counts.map(([name, words]) => [name, String(words)]);
        rows.push(["**Total**", String(counts.reduce((sum, [, words]) => sum + words, 0))]);
        return `${table(["Skill", "Words"], rows)}\n`;
    }

    deliveryPlan(target) {
        const waves = this.epicWaves();
        const rows = [];
        const epics = [...this.epics].sort((a, b) => {
            const waveA = waves.get(a.name) ?? 1;
            const waveB = waves.get(b.name) ?? 1;
            return waveA !== waveB ? waveA - waveB : cmpStr(a.name, b.name);
        });
        const days = (story) => SIZE_DAYS.get(pyStr(story.meta.get("size") ?? "")) ?? 0.0;
        for (const epic of epics) {
            const own = [...this.stories.values()].filter((story) => story.meta.get("epic") === epic.name);
            const total = own.reduce((sum, story) => sum + days(story), 0);
            const finished = own.filter((story) => FINISHED.has(story.status)).length;
            rows.push([`[${epic.name}](${linkTo(target, epic.path)})`, String(waves.get(epic.name) ?? 1),
                String(own.length), String(finished), total.toFixed(1)]);
        }
        const all = [...this.stories.values()];
        const totalDays = all.reduce((sum, story) => sum + days(story), 0);
        rows.push(["**Total**", "—", String(this.stories.size),
            String(all.filter((story) => FINISHED.has(story.status)).length), totalDays.toFixed(1)]);
        return table(["Epic", "Wave", "Stories", "Done", "Story-days"], rows);
    }

    lanes(target) {
        const lanes = storyLanes(this.stories, this.epicWaves());
        const link = (id) => `[${id}](${linkTo(target, this.stories.get(id).path)})`;
        const rows = lanes.map((lane) => {
            const next = lane.order.find((id) => !FINISHED.has(this.stories.get(id).status));
            return [lane.id, String(lane.wave), lane.order.map(link).join(" → "), lane.days.toFixed(1),
                `${lane.done}/${lane.order.length}`, next ? link(next) : "—"];
        });
        const total = lanes.reduce((sum, lane) => sum + lane.days, 0);
        const heaviest = lanes.reduce((best, lane) => (lane.days > best.days ? lane : best), lanes[0]);
        const widest = lanes.reduce((best, lane) => (lane.order.length > best.order.length ? lane : best), lanes[0]);
        const summary = lanes.length
            ? `**${lanes.length} lanes** · ${total.toFixed(1)} story-days · heaviest ${heaviest.id} `
                + `(${heaviest.days.toFixed(1)}) · widest ${widest.id} (${widest.order.length} stories)`
            : "**no lanes** — the backlog holds no story yet";
        return `${summary}\n\n${table(["Lane", "Wave", "Stories (dependency order)", "Story-days", "Done", "Next"],
            rows)}`;
    }

    laneMap() {
        const lanes = storyLanes(this.stories, this.epicWaves());
        if (!lanes.length) return "**no lanes** — the backlog holds no story to ship yet\n";
        const node = (id) => id.replace(/[^A-Za-z0-9_]/g, "_");
        const lines = ["✓ shipped · ▶ next story in the lane", "", "```mermaid", "flowchart LR"];
        const nextIds = [];
        for (const lane of lanes) {
            const stories = lane.order.map((id) => this.stories.get(id));
            const next = stories.find((story) => !FINISHED.has(story.status));
            if (next) nextIds.push(node(next.id));
            lines.push(`    subgraph ${lane.id}["${lane.id} · ${lane.days.toFixed(1)}d · ${lane.done}/${lane.order.length}"]`);
            lines.push("        direction LR");
            for (const story of stories) {
                const mark = FINISHED.has(story.status) ? " ✓" : story === next ? " ▶" : "";
                lines.push(`        ${node(story.id)}["${story.id}${mark}"]`);
            }
            for (const story of stories) {
                for (const dep of listOf(story.meta, "depends_on")) {
                    if (lane.order.includes(dep)) lines.push(`        ${node(dep)} --> ${node(story.id)}`);
                }
            }
            lines.push("    end");
        }
        lines.push("    classDef next stroke:#1565c0,stroke-width:2px");
        if (nextIds.length) lines.push(`    class ${nextIds.join(",")} next`);
        lines.push("```");
        return `${lines.join("\n")}\n`;
    }

    oqSummary(target) {
        const blocking = this.blocking();
        const rows = [];
        const questions = [...this.questions.values()].sort((a, b) => parseInt(a.id.slice(3), 10) - parseInt(b.id.slice(3), 10));
        for (const question of questions) {
            const anchor = githubSlug(question.heading);
            rows.push([`[${question.id}](${linkTo(target, this.oqFile, anchor)})`, question.title,
                question.status, (blocking.get(question.id) ?? []).join(", ") || "—"]);
        }
        return `${this.oqCounts()}\n\n${table(["Id", "Question", "Status", "Blocking"], rows)}`;
    }

    releasesTable(target) {
        const rows = [];
        // newest first: the README says the newest deployed row is what a project can install
        const releases = [...this.releases.values()]
            .sort((a, b) => parseInt(b.id.slice(4), 10) - parseInt(a.id.slice(4), 10));
        for (const release of releases) {
            rows.push([`[${release.id}](${linkTo(target, release.path)})`, release.version,
                pyStr(release.meta.get("date") ?? ""), pyStr(release.meta.get("environment") ?? ""),
                release.status, String(listOf(release.meta, "stories").length)]);
        }
        return table(["Release", "Version", "Date", "Environment", "Status", "Stories"], rows);
    }

    render(kind, target, section = "") {
        const renderers = {
            stats: "stats",
            epics: "epicsTable",
            "epic-stories": "epicStories",
            "oq-summary": "oqSummary",
            releases: "releasesTable",
            delivery: "deliveryPlan",
            lanes: "lanes",
            "lane-map": "laneMap",
            skills: "skillBudget",
            [DESIGN_TOKENS_BLOCK]: "designTokens",
        };
        const renderer = renderers[kind];
        return renderer ? this[renderer](target, section) : null;
    }

    /**
     * The design record's two token tables, from the DTCG file its seeds generate (US-DSN-008 AC5). `undefined` leaves
     * the block alone: an unfilled record, or generated tokens that no longer match the seeds, is already the one
     * design finding the record gets.
     */
    designTokens(target, section) {
        if (section !== "Colors" && section !== "Typography") return undefined; // § 4 allows the block nowhere else
        const record = this.designRecord(target);
        // `dtcg` is null only when a finding was already raised: the seeds are empty, the outputs are stale, or the
        // file does not hold the tokens (AC2, AC4, AC9).
        if (!record.dtcg) return undefined;
        return section === "Typography" ? typeBlock(record.dtcg) : colourBlock(record.dtcg, record.seeds);
    }
}

// --------------------------------------------------------------------------- checks

export class Verifier {
    constructor(docs, { logicalDocs, assumeDone = null } = {}) {
        this.docs = docs;
        this.assumeDone = assumeDone; // `--review`: this story id is read as `status: done`
        this.root = path.dirname(docs);
        // `docs/` may be a symlink. `docs` is canonical (for walk/compare); `logicalDocs` is where the user points, so a
        // relative link like `../AGENTS.md` and every reported path resolve the way the author wrote them.
        this.logicalDocs = logicalDocs ?? docs;
        this.logicalRoot = path.dirname(this.logicalDocs);
        this.findings = [];
        this.epics = [];
        this.designRecords = new Map(); // one Reading per design record per run, shared with the block renderer
    }

    designRecord(target) {
        if (!this.designRecords.has(target)) this.designRecords.set(target, readDesignRecord(target));
        return this.designRecords.get(target);
    }

    /** A canonical path back to the spelling the user asked for: `docs/` may be a symlink, and every relative link in a
     *  doc is written against the logical location, not the directory the link points at. */
    logicalPath(target) {
        if (this.logicalDocs !== this.docs && isUnder(target, this.docs)) {
            return path.join(this.logicalDocs, path.relative(this.docs, target));
        }
        return target;
    }

    rel(target) {
        if (this.logicalDocs !== this.docs && isUnder(target, this.docs)) {
            return relativeTo(this.logicalPath(target), this.logicalRoot);
        }
        return relativeTo(target, this.root);
    }

    error(target, message) {
        this.findings.push(new Finding("error", this.rel(target), message));
    }

    warn(target, message) {
        this.findings.push(new Finding("warning", this.rel(target), message));
    }

    get oqFile() {
        return path.join(this.docs, "04-decisions", "open-questions.md");
    }

    // -- open questions ----------------------------------------------------

    parseQuestions() {
        const target = this.oqFile;
        if (!exists(target)) return new Map();
        const questions = new Map();
        let current = null;
        const text = readText(target);
        const rawLines = splitLines(text);
        for (const [number, line] of proseLines(text)) {
            const heading = OQ_HEADING_RE.exec(line);
            if (heading) {
                const oqId = heading[1];
                if (questions.has(oqId)) this.error(target, `line ${number}: duplicate question id ${oqId}`);
                const rawHeading = pyStrip(subAll(/^#+\s+/, "", rawLines[number - 1]));
                const rawTitle = subAll(/^OQ-\d+\s*(?:[—–-]\s*)?/, "", rawHeading);
                current = new Question(oqId, rawTitle, rawHeading, number);
                questions.set(oqId, current);
                continue;
            }
            if (line.startsWith("#")) {
                current = null;
                continue;
            }
            const field = OQ_FIELD_RE.exec(line);
            if (field && current) current.fields.set(pyStrip(field[1]), pyStrip(field[2]));
        }
        return questions;
    }

    checkQuestions(questions) {
        const target = this.oqFile;
        for (const question of questions.values()) {
            const where = `line ${question.line}: ${question.id}`;
            for (const name of OQ_REQUIRED_FIELDS) {
                if (!question.fields.has(name)) this.error(target, `${where} is missing the **${name}** field`);
            }
            if (question.fields.has("Status") && !OQ_STATUSES.has(question.status)) {
                this.error(target, `${where} has invalid status '${question.status}'`);
            }
            if (question.status === "answered" && NO_ANSWER.has((question.fields.get("Answer") ?? "").toLowerCase())) {
                this.error(target, `${where} is answered but **Answer** is empty`);
            }
        }
    }

    // -- ADRs --------------------------------------------------------------

    checkAdrs() {
        const adrDir = path.join(this.docs, "04-decisions", "adr");
        const ids = new Set();
        if (!isDir(adrDir)) return ids;
        for (const target of globDir(adrDir, /\.md$/)) {
            if (path.basename(target).toLowerCase() === "readme.md") continue;
            const match = ADR_FILE_RE.exec(path.basename(target));
            if (!match) {
                this.error(target, "ADR filename must be ADR-<nnnn>-<slug>.md");
                continue;
            }
            const adrId = match[1];
            if (ids.has(adrId)) this.error(target, `duplicate ADR id ${adrId}`);
            ids.add(adrId);
            const meta = parseFrontmatter(readText(target));
            if (meta === null) {
                this.error(target, "missing frontmatter");
                continue;
            }
            if (meta.get("id") !== adrId) {
                this.error(target, `frontmatter id '${pyStr(meta.get("id"))}' does not match filename (${adrId})`);
            }
            if (!isOneOf(meta.get("status"), ADR_STATUSES)) {
                this.error(target, `invalid status '${pyStr(meta.get("status"))}'`);
            }
            if (typeof meta.get("title") !== "string" || !meta.get("title")) {
                this.error(target, "frontmatter 'title' is missing or empty");
            }
            if (!validDate(meta.get("date"))) {
                this.error(target, `date '${pyStr(meta.get("date"))}' is not a valid YYYY-MM-DD date`);
            }
            for (const old of asList(meta.get("supersedes"))) {
                if (!/^ADR-\d{4}$/.test(old)) this.error(target, `supersedes entry '${old}' is not an ADR id`);
            }
        }
        return ids;
    }

    // -- epics and stories -------------------------------------------------

    parseEpic(epicDir, codes) {
        const readme = path.join(epicDir, "README.md");
        if (!exists(readme)) {
            this.error(epicDir, "epic directory has no README.md");
            return null;
        }
        const meta = parseFrontmatter(readText(readme)) ?? new Map();
        const code = meta.get("code");
        if (typeof code !== "string" || !EPIC_CODE_RE.test(code)) {
            this.error(readme, `frontmatter 'code' must be 2-6 uppercase letters, got '${pyStr(code)}'`);
            return null;
        }
        if (codes.has(code)) this.error(readme, `epic code ${code} already used by ${this.rel(codes.get(code))}`);
        codes.set(code, epicDir);
        const title = meta.get("title");
        this.epics.push({ name: path.basename(epicDir), code, title: typeof title === "string" ? title : "", path: readme });
        return code;
    }

    collectStories() {
        const storiesDir = path.join(this.docs, "03-stories");
        const stories = new Map();
        if (!isDir(storiesDir)) return stories;
        for (const stray of globDir(storiesDir, /^US-.*\.md$/)) {
            this.error(stray, "story must live inside an EPIC-<nn>-<slug> directory");
        }

        const codes = new Map();
        const epicDirs = readdirNames(storiesDir)
            .map((name) => path.join(storiesDir, name))
            .filter((target) => isDir(target))
            .sort(cmpStr);
        for (const epicDir of epicDirs) {
            if (!EPIC_DIR_RE.test(path.basename(epicDir))) {
                this.error(epicDir, "epic directory must be named EPIC-<nn>-<slug>");
                continue;
            }
            const code = this.parseEpic(epicDir, codes);
            for (const target of globDir(epicDir, /^US-.*\.md$/)) {
                const story = this.parseStory(target, path.basename(epicDir), code);
                if (story === null) continue;
                if (stories.has(story.id)) {
                    this.error(target, `duplicate story id ${story.id} (also ${this.rel(stories.get(story.id).path)})`);
                    continue;
                }
                stories.set(story.id, story);
            }
        }
        return stories;
    }

    parseStory(target, epicName, code) {
        const fileMatch = STORY_FILE_RE.exec(path.basename(target));
        if (!fileMatch) {
            this.error(target, "story filename must be US-<CODE>-<nnn>-<slug>.md");
            return null;
        }
        const meta = parseFrontmatter(readText(target));
        if (meta === null) {
            this.error(target, "missing frontmatter");
            return null;
        }

        for (const key of STORY_REQUIRED) {
            if (!meta.has(key)) this.error(target, `frontmatter missing '${key}'`);
        }
        const storyId = meta.get("id") ?? "";
        if (storyId !== fileMatch[1]) {
            this.error(target, `id '${pyStr(storyId)}' does not match filename (${fileMatch[1]})`);
        }
        const idMatch = STORY_ID_RE.exec(typeof storyId === "string" ? storyId : "");
        if (code && idMatch && idMatch[1] !== code) {
            this.error(target, `id code ${idMatch[1]} does not match epic code ${code}`);
        }
        if (meta.get("epic") !== epicName) {
            this.error(target, `epic '${pyStr(meta.get("epic"))}' does not match directory ${epicName}`);
        }
        this.checkEnum(target, meta, "status", STORY_STATUSES);
        this.checkEnum(target, meta, "priority", PRIORITIES);
        this.checkEnum(target, meta, "size", SIZES);
        const title = meta.get("title") ?? "";
        if (typeof title === "string" && title.endsWith(".")) {
            this.warn(target, "title should not end with a period");
        }
        for (const key of STORY_LISTS) {
            if (meta.has(key) && !Array.isArray(meta.get(key))) this.error(target, `'${key}' must be a list`);
        }
        if (fileMatch[1] === this.assumeDone) meta.set("status", "done");
        return new Story(fileMatch[1], target, meta);
    }

    checkEnum(target, meta, key, allowed) {
        if (meta.has(key) && !isOneOf(meta.get(key), allowed)) {
            this.error(target, `${key} '${pyStr(meta.get(key))}' is not one of ${pyStr(sortedStrings(allowed))}`);
        }
    }

    checkStoryRelations(stories, questions) {
        for (const story of stories.values()) {
            this.checkDependencies(story, stories);
            this.checkStoryQuestions(story, questions);
            for (const ref of listOf(story.meta, "refs")) {
                const [file, anchor] = splitRef(ref);
                const target = path.join(this.docs, file);
                if (!exists(target)) {
                    this.error(story.path, `ref '${ref}' does not exist under docs/`);
                } else if (anchor && isFile(target) && file.endsWith(".md")
                    && !headingAnchors(target).has(unquote(anchor).toLowerCase())) {
                    this.error(story.path, `ref '${ref}': anchor '#${anchor}' not found in ${file}`);
                }
            }
        }
        this.checkCycles(stories);
        this.checkLanes(stories);
    }

    /** No story in progress beside one it waits on; two independent ones still warn when they share a ref. */
    checkLanes(stories) {
        const running = [...stories.values()]
            .filter((story) => story.status === "in-progress")
            .sort((a, b) => cmpStr(a.id, b.id));
        const reach = transitiveDeps(stories);
        const reported = new Set();
        for (let i = 0; i < running.length; i += 1) {
            for (let j = i + 1; j < running.length; j += 1) {
                const a = running[i];
                const b = running[j];
                const dependent = reach.get(a.id).has(b.id) ? a : reach.get(b.id).has(a.id) ? b : null;
                if (dependent) {
                    const other = dependent === a ? b : a;
                    if (reported.has(dependent.id)) continue; // a chain of three reports each blocked story once
                    reported.add(dependent.id);
                    this.error(dependent.path, `is in-progress together with ${other.id}, which it depends on — one `
                        + "story at a time per lane");
                    continue;
                }
                const shared = listOf(a.meta, "refs").filter((ref) => listOf(b.meta, "refs").includes(ref));
                if (shared.length) {
                    this.warn(a.path, `and ${b.id} are both in progress and share ${shared.join(", ")} — expect a `
                        + "merge conflict there");
                }
            }
        }
    }

    checkDependencies(story, stories) {
        for (const dep of listOf(story.meta, "depends_on")) {
            if (dep === story.id) {
                this.error(story.path, "story depends on itself");
            } else if (!stories.has(dep)) {
                this.error(story.path, `depends_on ${dep} does not exist`);
            } else if (["in-progress", "done"].includes(story.status) && !FINISHED.has(stories.get(dep).status)) {
                this.error(story.path, `is ${story.status} but dependency ${dep} is '${stories.get(dep).status}'`);
            }
        }
    }

    checkStoryQuestions(story, questions) {
        const listed = listOf(story.meta, "open_questions");
        const accepted = listOf(story.meta, "accepted_assumptions");
        for (const oq of [...listed, ...accepted]) {
            if (!questions.has(oq)) this.error(story.path, `${oq} not found in 04-decisions/open-questions.md`);
        }
        const known = listed.filter((oq) => questions.has(oq));
        if (story.status === "blocked") {
            if (!listed.length) {
                this.error(story.path, "blocked story must list at least one open question");
            } else if (known.length && !known.some((oq) => questions.get(oq).isOpen)) {
                this.error(story.path, "is blocked but none of its open_questions is still open");
            }
        } else if (["ready", "in-progress", "done"].includes(story.status)) {
            for (const oq of known) {
                if (questions.get(oq).isOpen) {
                    this.error(story.path, `is ${story.status} but lists open question ${oq} — answer it, mark the `
                        + "story blocked, or move it to accepted_assumptions");
                } else {
                    this.warn(story.path, `${oq} is ${questions.get(oq).status}; remove it from open_questions`);
                }
            }
        }
        for (const oq of accepted) {
            if (questions.has(oq) && NO_ANSWER.has((questions.get(oq).fields.get("Assumption") ?? "").toLowerCase())) {
                this.error(story.path, `accepted assumption ${oq} has no **Assumption** recorded`);
            }
        }
    }

    checkCycles(stories) {
        const state = new Map(); // 1 = visiting, 2 = done

        const visit = (node, trail) => {
            if (state.get(node) === 2 || !stories.has(node)) return;
            if (state.get(node) === 1) {
                const cycle = [...trail.slice(trail.indexOf(node)), node].join(" -> ");
                this.error(stories.get(node).path, `dependency cycle: ${cycle}`);
                return;
            }
            state.set(node, 1);
            for (const dep of listOf(stories.get(node).meta, "depends_on")) visit(dep, [...trail, node]);
            state.set(node, 2);
        };

        for (const storyId of sortedStrings(stories.keys())) visit(storyId, []);
    }

    // -- brief and AGENTS.md -------------------------------------------------

    checkBrief() {
        const target = path.join(this.docs, "00-source", "brief.md");
        if (!exists(target)) return false;
        const text = readText(target);
        const meta = parseFrontmatter(text);
        if (meta === null) {
            this.error(target, "missing frontmatter");
            return false;
        }
        if (!isOneOf(meta.get("tier"), TIERS)) {
            this.error(target, `tier '${pyStr(meta.get("tier"))}' is not one of ${pyStr(sortedStrings(TIERS))}`);
        }
        const types = meta.get("project_types");
        if (!Array.isArray(types)) {
            this.error(target, "project_types must be a list");
        } else {
            for (const unknown of sortedStrings(new Set(types).difference(PROJECT_TYPES))) {
                this.error(target, `unknown project type '${unknown}'`);
            }
        }
        if (!isOneOf(meta.get("status"), new Set(["draft", "confirmed"]))) {
            this.error(target, `status '${pyStr(meta.get("status"))}' must be draft or confirmed`);
        }
        const confirmed = meta.get("status") === "confirmed";
        if (confirmed) {
            if (!validDate(meta.get("updated"))) {
                this.error(target, `updated '${pyStr(meta.get("updated"))}' is not a valid YYYY-MM-DD date`);
            }
            this.checkBriefComplete(target, text);
        }
        return confirmed;
    }

    checkBriefComplete(target, text) {
        const lines = proseLines(text);
        let section = null;
        let hasContent = false;
        for (let index = 0; index < lines.length; index += 1) {
            const [number, line] = lines[index];
            if (line.startsWith("## ")) {
                this.reportEmptySection(target, section, hasContent);
                section = pyStrip(line.slice(3));
                hasContent = false;
                continue;
            }
            if (PLACEHOLDER_RE.test(line)) {
                this.error(target, `line ${number}: confirmed brief still has a template placeholder`);
            }
            if (EMPTY_FIELD_RE.test(line)) {
                this.error(target, `line ${number}: confirmed brief has an empty field`);
            }
            const nextLine = index + 1 < lines.length ? lines[index + 1][1] : "";
            if (section && isBriefContent(line, nextLine)) hasContent = true;
        }
        this.reportEmptySection(target, section, hasContent);
    }

    reportEmptySection(target, section, hasContent) {
        if (section && !hasContent) {
            this.error(target, `confirmed brief has an empty section '${section}' (write _not applicable_ and why)`);
        }
    }

    checkAgentsMd(confirmed) {
        const target = path.join(this.root, "AGENTS.md");
        if (!confirmed || !exists(target) || !isDir(path.join(this.docs, "01-overview"))) return;
        for (const [number, line] of proseLines(readText(target))) {
            if (line.includes("_not set_")) {
                this.error(target, `line ${number}: PROJECT field not set although docs exist (${pyStrip(line)})`);
            }
        }
    }

    /**
     * cpt-plan § 1 (US-HRD-009): while `AGENTS.md` § PROJECT holds a `(planned — …)` command, an unfinished US-FND-001
     * must exist to make it runnable, and every ready or in-progress story whose id is not `US-FND-…` must reach a
     * foundation story through `depends_on` — else a story is "ready" on a skeleton nothing builds. Warnings.
     */
    checkFoundation(stories) {
        const target = path.join(this.root, "AGENTS.md");
        if (!exists(target)) return;
        const lines = splitLines(readText(target));
        const start = lines.findIndex((line) => /^##\s+\d+\.\s+PROJECT\b/.test(line));
        if (start < 0) return;
        const end = lines.findIndex((line, index) => index > start && line.startsWith("## "));
        if (!lines.slice(start + 1, end < 0 ? lines.length : end).some((line) => line.includes("(planned"))) return;
        const isFoundation = (id) => id.startsWith("US-FND-");
        const fnd = stories.get("US-FND-001");
        if (!fnd || FINISHED.has(fnd.status)) {
            this.warn(target, "§ PROJECT holds a (planned — …) command, but no unfinished US-FND-001 makes it runnable (cpt-plan § 1)");
            return;
        }
        const reaches = (id, seen = new Set()) => {
            if (seen.has(id)) return false; // a cycle is not followed twice
            seen.add(id);
            const story = stories.get(id);
            return (story ? listOf(story.meta, "depends_on") : [])
                .some((dep) => typeof dep === "string" && (isFoundation(dep) || reaches(dep, seen)));
        };
        for (const story of stories.values()) {
            if (isFoundation(story.id) || !["ready", "in-progress"].includes(story.status) || reaches(story.id)) continue;
            this.warn(story.path, `${story.id} is ${story.status} but depends on no foundation story while AGENTS.md § PROJECT commands are planned`);
        }
    }

    checkStackPacks() {
        const target = path.join(this.root, "AGENTS.md");
        if (!exists(target) || !isDir(path.join(this.docs, "01-overview"))) return;
        if (!isDir(path.join(this.root, ".agents"))) return; // a docs-only export: nothing installed to compare against
        // raw lines: prose_lines() strips inline code, and the pack names are written in backticks
        const line = splitLines(readText(target)).find((text) => text.includes("**Stack packs**"));
        if (line === undefined || line.includes("_not set_")) return; // check_agents_md reports the unset field
        const marker = line.indexOf("**Stack packs**:");
        const value = (marker >= 0 ? line.slice(marker + "**Stack packs**:".length) : line).split("(", 1)[0];
        let listed;
        if (value.includes("_none_")) {
            listed = new Set();
        } else {
            listed = new Set(findAll(PACK_REF_RE, value).map((match) => match[1]));
            if (!listed.size) { // bare names, as in "fastapi, react-vite"
                listed = new Set();
                for (const token of value.split(/[,/]/)) {
                    const clean = stripChars(token, "`* ");
                    if (clean && !clean.startsWith("_")) listed.add(clean);
                }
            }
        }
        const skills = path.join(this.root, ".agents", "skills");
        const installed = new Set();
        if (isDir(skills)) {
            for (const name of readdirNames(skills).sort(cmpStr)) {
                if (!name.startsWith(PACK_PREFIX)) continue;
                if (isDir(path.join(skills, name))) installed.add(name.slice(PACK_PREFIX.length));
            }
        }
        for (const pack of sortedStrings(new Set([...installed].filter((item) => !listed.has(item))))) {
            this.error(target, `stack pack ${PACK_PREFIX}${pack} is installed but 'Stack packs' does not list it`);
        }
        for (const pack of sortedStrings(new Set([...listed].filter((item) => !installed.has(item))))) {
            this.error(target, `'Stack packs' lists '${pack}' but .agents/skills/${PACK_PREFIX}${pack} is not installed`);
        }
    }

    // -- NFR traceability ----------------------------------------------------

    checkNfrCoverage(stories) {
        const target = path.join(this.docs, "01-overview", "nonfunctional-requirements.md");
        if (!exists(target) || !stories.size) return;
        const defined = new Map();
        for (const [, line] of proseLines(readText(target))) {
            for (const nfr of findAll(NFR_RE, line).map((match) => match[0])) {
                if (!defined.has(nfr)) defined.set(nfr, line);
            }
        }
        const covered = new Set();
        for (const story of stories.values()) {
            for (const match of findAll(NFR_RE, readText(story.path))) covered.add(match[0]);
        }
        for (const nfr of sortedStrings(defined.keys())) {
            if (!covered.has(nfr) && !defined.get(nfr).toLowerCase().includes("operational")) {
                this.warn(target, `${nfr} is not referenced by any story and not marked operational`);
            }
        }
    }

    // -- contract oracles ----------------------------------------------------

    currentStateFiles() {
        const files = [path.join(this.root, "README.md"), path.join(this.root, "AGENTS.md")]
            .filter((target) => isFile(target));
        for (const rel of IN_SCOPE_DOC_FILES) {
            const base = path.join(this.docs, rel);
            if (isFile(base)) {
                files.push(base);
            } else if (isDir(base)) {
                files.push(...globDir(base, /\.md$/));
            }
        }
        return files;
    }

    /** Docs under 01-overview/ and 02-reference/ that declare `covers:` — `{ target, rel, globs }`, read once. */
    coverDeclarations() {
        if (this.covers) return this.covers;
        this.covers = [];
        const pending = ["01-overview", "02-reference"].map((dir) => path.join(this.docs, dir)).filter(isDir);
        const files = [];
        while (pending.length) {
            const dir = pending.pop();
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const target = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    if (!IGNORED_DOC_DIRS.has(entry.name)) pending.push(target);
                } else if (entry.name.endsWith(".md")) {
                    files.push(target);
                }
            }
        }
        for (const target of files.sort()) {
            const meta = parseFrontmatter(readText(target));
            if (!meta || !meta.has("covers")) continue;
            const globs = meta.get("covers");
            if (!Array.isArray(globs)) {
                this.error(target, "'covers' must be a list");
                continue;
            }
            const rel = path.relative(this.docs, target).split(path.sep).join("/");
            const relative = [];
            for (const glob of globs.filter((item) => typeof item === "string" && item)) {
                // git reports `src/a.js`, never `./src/a.js`, `/src/a.js` or `src//a.js`: such a glob would pass the
                // file-system match here and never match a changed path.
                if (glob.split("/").some((segment) => segment === "" || segment === "." || segment === "..")) {
                    this.error(target, `covers '${glob}' must be relative to the repository root`);
                } else {
                    relative.push(glob);
                }
            }
            this.covers.push({ target, rel, globs: relative });
        }
        return this.covers;
    }

    checkCovers() {
        for (const { target, globs } of this.coverDeclarations()) {
            for (const glob of globs) {
                if (!globMatchesAFile(this.root, glob)) this.warn(target, `covers '${glob}' matches no file`);
            }
        }
    }

    /** A `## Sensitive paths` glob that matches no file protects nothing (ADR-0008): warn, as for `covers:`. */
    checkSensitivePaths() {
        const target = path.join(this.docs, "01-overview", "conventions.md");
        for (const glob of sensitiveGlobs(this.docs) ?? []) {
            if (!globMatchesAFile(this.root, glob)) this.warn(target, `sensitive path '${glob}' matches no file`);
        }
    }

    /**
     * US-RVW-005: a key of 05-quality/review-findings.md logged for two or more stories with no outcome on any of its
     * rows is a recurring finding nobody decided on; a key logged twice for one story breaks "one row per key per
     * story", and only a Promote line for a different story could clear it. US-FBL-001 adds the routing half: a row
     * whose origin is not `code` is routed to an OQ, a CR or a story, and a `routed:` id must exist. An Outcome cell
     * holds several outcomes separated by '; ', and each part is read on its own. A lite project keeps no log.
     */
    checkReviewFindings(questions) {
        const target = path.join(this.docs, "05-quality", "review-findings.md");
        if (this.tier() === "lite" || !isFile(target)) return;
        const raw = splitLines(stripHtmlComments(readText(target)));
        const fenced = fenceMask(raw);
        const lines = raw.filter((_, index) => !fenced[index]);
        const header = /^\|\s*Date\s*\|\s*Story\s*\|\s*Origin\s*\|\s*Area\s*\|\s*Key\s*\|\s*Outcome\s*\|$/;
        const start = lines.findIndex((line) => header.test(pyStrip(line)));
        if (start < 0) return;
        const routable = new Set(["interview", "contract", "story"]);
        const records = this.routeTargets(questions);
        const keys = new Map();
        const plain = (cell = "") => pyStrip(cell.replace(/`/g, ""));
        for (const row of tableRows(lines.slice(start))) {
            const [story, key, origin] = [plain(row[1]), plain(row[4]), plain(row[2])];
            if (!key) continue;
            const parts = plain(row[5]).split(";").map((part) => pyStrip(part));
            const routed = parts.map(routedId).filter(Boolean);
            const notRouted = parts.some((part) => /^not routed:\s*\S/.test(part));
            const decided = parts.some((part) => /^(?:promoted|declined):\s*\S/.test(part));
            const logged = story || "—";
            for (const id of routed) {
                if (!records.has(id)) {
                    this.warn(target, `finding '${key}' of ${logged} is routed to '${id}', which does not exist`);
                }
            }
            if (routable.has(origin) && !routed.length && !notRouted) {
                this.warn(target, `finding '${key}' of ${logged} has origin '${origin}' and is not routed — open an OQ, CR `
                    + "or story edit, then record 'routed: <id>' or 'not routed: <reason>' on its row");
            }
            if (!keys.has(key)) keys.set(key, { stories: new Map(), decided: false });
            const entry = keys.get(key);
            if (story) entry.stories.set(story, (entry.stories.get(story) ?? 0) + 1);
            if (decided) entry.decided = true;
        }
        for (const [key, entry] of [...keys].sort(([a], [b]) => cmpStr(a, b))) {
            const stories = [...entry.stories.keys()].sort(cmpStr);
            for (const story of stories.filter((name) => entry.stories.get(name) > 1)) {
                this.warn(target, `finding key '${key}' is logged ${entry.stories.get(story)} times for ${story} — keep one `
                    + "row per key per story");
            }
            if (stories.length < 2 || entry.decided) continue;
            this.warn(target, `finding key '${key}' recurs in ${stories.join(", ")} with no outcome `
                + "— propose a line for conventions.md or a pack checklist, then record 'promoted: <file>' or "
                + "'declined: <reason>' on its rows");
        }
    }

    /** The ids a `routed:` outcome may name — an open question, a story or a change request (US-FBL-001 AC5). */
    routeTargets(questions) {
        const ids = new Set([...questions.keys(), ...(this.stories?.keys() ?? [])]);
        const directory = path.join(this.docs, "00-source", "change-requests");
        for (const name of readdirNames(directory)) {
            const id = name.replace(/\.md$/, "");
            if (name.endsWith(".md") && isFile(path.join(directory, name))
                && /^CR-\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) ids.add(id);
        }
        return ids;
    }

    /** `--diff`: a covered file that changed while no doc covering it did. Files under docs/ are never covered. */
    checkDrift(changed) {
        const docsDir = path.relative(this.root, this.docs).split(path.sep).join("/");
        const declarations = this.coverDeclarations().map((declaration) => ({
            ...declaration,
            changed: changed.has(`${docsDir}/${declaration.rel}`),
            patterns: declaration.globs.map((glob) => [glob, globRegex(glob)]),
        }));
        for (const file of [...changed].sort(cmpStr)) {
            if (file === docsDir || file.startsWith(`${docsDir}/`)) continue;
            const covering = declarations
                .map((declaration) => [declaration, declaration.patterns.find(([, pattern]) => pattern.test(file))])
                .filter(([, match]) => match);
            if (!covering.length || covering.some(([declaration]) => declaration.changed)) continue;
            for (const [declaration, [glob]] of covering) {
                this.warn(declaration.target, `${file} changed but ${declaration.rel} (covers '${glob}') did not`);
            }
        }
    }

    checkSkillBudget() {
        for (const target of skillFiles(this.docs)) {
            const words = pySplitWs(fs.readFileSync(target).toString("utf8")).length;
            if (words > SKILL_WORDS_BUDGET) {
                this.error(target, `skill ${path.basename(path.dirname(target))} is ${words} words, over the `
                    + `${SKILL_WORDS_BUDGET}-word budget — move the detail behind a link`);
            }
        }
    }

    checkRedProofs(stories) {
        if (!isDir(path.join(this.root, "tests"))) return;
        const known = new Set([...stories.values()].map((story) => story.id));
        for (const story of [...stories.values()].sort((a, b) => cmpStr(a.id, b.id))) {
            if (!FINISHED.has(story.status)) continue;
            const line = storyRedLine(readText(story.path));
            if (line === null) {
                this.warn(story.path, "§ 8 has no 'Red:' line — name the test that failed before the fix, or 'none' "
                    + "and why");
                continue;
            }
            const ids = redTestIds(line);
            if (!ids.length) {
                if (line.toLowerCase().startsWith("none")) {
                    if (!/^none\s+[—-]\s+\S/i.test(line)) {
                        this.warn(story.path, "'Red: none' needs a reason after — or -");
                    }
                } else {
                    this.warn(story.path, "'Red:' names no tests/… id");
                }
                continue;
            }
            const deleted = RED_DELETED_RE.exec(line);
            if (deleted && !known.has(deleted.groups.story)) {
                this.error(story.path, `'Red:' says the test was deleted by ${deleted.groups.story}, which does not exist`);
                continue;
            }
            for (const testId of ids) {
                if (!testExists(this.root, testId)) {
                    if (deleted) continue;
                    const trailing = line.slice(line.indexOf(testId) + testId.length);
                    const hint = /^\s+[A-Za-z0-9]/.test(trailing) && !/^\s+[\u2014\u2013-]\s/.test(trailing)
                        ? " (a test name with spaces must be quoted: ::'the full name')" : "";
                    this.error(story.path, `'Red:' names ${testId}, which does not exist${hint}`);
                }
            }
        }
    }

    checkDuplicateCommands() {
        const homes = new Map();
        for (const target of this.currentStateFiles()) {
            for (const command of commandSpans(readText(target))) {
                if (!homes.has(command)) homes.set(command, []);
                const paths = homes.get(command);
                const rel = this.rel(target);
                if (!paths.includes(rel)) paths.push(rel);
            }
        }
        for (const command of sortedStrings(homes.keys())) {
            const paths = homes.get(command);
            if (paths.length < 2) continue;
            const ordered = sortedStrings(paths);
            const listed = ordered.join(", ");
            this.warn(path.join(this.root, ordered[0]),
                `command '${command}' appears in ${paths.length} files: ${listed} — keep it in one home and link there`);
        }
    }

    checkTestCaseCoverage(stories) {
        const target = path.join(this.docs, "05-quality", "test-cases.md");
        if (!isFile(target)) return;
        const [covered, gaps] = parseTestCases(readText(target));
        const recorded = new Set(gaps.map(([storyId, ac]) => `${storyId}\u0000${ac}`));
        for (const story of [...stories.values()].sort((a, b) => cmpStr(a.id, b.id))) {
            if (!FINISHED.has(story.status)) continue;
            for (const ac of storyAcIds(readText(story.path))) {
                if ((covered.get(story.id) ?? new Set()).has(ac) || recorded.has(`${story.id}\u0000${ac}`)) continue;
                this.error(target, `${story.id}: ${ac} has no test case in 05-quality/test-cases.md`);
            }
        }
        for (const [storyId, ac, reason] of gaps) {
            const story = stories.get(storyId);
            if (story === undefined) {
                this.error(target, `'Known gaps' names ${storyId}, which is not a story`);
            } else if (!FINISHED.has(story.status)) {
                this.error(target, `'Known gaps' lists ${storyId} ${ac}, but ${storyId} is not done `
                    + `('${story.status}')`);
            } else {
                const known = storyAcIds(readText(story.path));
                if (!known.includes(ac)) {
                    this.error(target, `'Known gaps' lists ${storyId} ${ac}, but ${storyId} has no such criterion`);
                } else if ((covered.get(storyId) ?? new Set()).has(ac)) {
                    this.error(target, `${storyId} ${ac} is listed in 'Known gaps' but is already covered — `
                        + "drop the row");
                }
            }
            if (!reason) this.error(target, `'Known gaps' row ${storyId} ${ac} needs a reason`);
        }
    }

    /** A `Done` cell is `[ ]` or `[x]`, and a `done` story may not keep a criterion unticked (rule 03 `D1`). A row
     * without the cell declares no state and is out of both laws — that is what keeps an upgrade green. */
    checkTicks(stories) {
        for (const story of [...stories.values()].sort((a, b) => cmpStr(a.id, b.id))) {
            const text = readText(story.path);
            if (maskedSectionHeading(text, 3)) {
                this.warn(story.path, "the § 3 heading sits inside a fenced block — its criteria are not read");
            }
            for (const row of criterionRows(text)) {
                if (row.state === "absent" && row.width > 5) {
                    this.warn(story.path, `${row.ac} row has ${row.width} cells, expected 5; its Done cell is not read`);
                } else if (row.state === "invalid") {
                    this.error(story.path, `${row.ac} has Done cell "${row.raw}", expected [ ] or [x]`);
                } else if (row.state === "unmet" && story.status === "done") {
                    this.error(story.path, `${row.ac} is not ticked, but the story is done`);
                }
            }
        }
    }

    checkContractOracles() {
        const reference = path.join(this.docs, "02-reference");
        if (!isDir(reference)) return;
        for (const target of rglobDir(reference, /\.md$/)) {
            const text = readText(target);
            if (!hasTable(text) || ORACLE_RE.test(text) || ORACLE_COLUMN_RE.test(text)) continue;
            this.warn(target, "contract table names no oracle — say how it is checked: a TC-… id, a tests/ path, a "
                + "test runner command, or an 'Oracle' column (cpt-docs references/doc-specs.md)");
        }
    }

    // -- releases, operations, and gates -------------------------------------

    tier() {
        const target = path.join(this.docs, "00-source", "brief.md");
        if (!exists(target)) return "";
        const meta = parseFrontmatter(readText(target)) ?? new Map();
        const value = meta.get("tier");
        return typeof value === "string" ? value : "";
    }

    collectReleases() {
        const directory = path.join(this.docs, "07-release");
        const releases = new Map();
        if (!isDir(directory)) return releases;
        for (const target of globDir(directory, /^REL-.*\.md$/)) {
            const match = RELEASE_FILE_RE.exec(path.basename(target));
            if (!match) {
                this.error(target, "release record filename must be REL-<nnn>-<slug>.md");
                continue;
            }
            const meta = parseFrontmatter(readText(target));
            if (meta === null) {
                this.error(target, "missing frontmatter");
                continue;
            }
            if (releases.has(match[1])) {
                this.error(target, `duplicate release id ${match[1]}`);
                continue;
            }
            releases.set(match[1], new Release(match[1], target, meta));
        }
        return releases;
    }

    checkReleases(releases, stories) {
        if (!releases.size) return;
        const numbers = [...releases.values()].map((release) => parseInt(release.id.slice(4), 10)).sort((a, b) => a - b);
        const expected = Array.from({ length: numbers.length }, (_, index) => index + 1);
        if (numbers.length !== expected.length || numbers.some((value, index) => value !== expected[index])) {
            this.warn(path.join(this.docs, "07-release"), `release ids are not contiguous from 1: ${pyStr(numbers)}`);
        }
        const versions = new Set([...releases.values()].map((release) => release.version).filter((value) => value));
        for (const release of releases.values()) {
            const target = release.path;
            const meta = release.meta;
            const text = readText(target);
            for (const key of RELEASE_REQUIRED) {
                if (!meta.has(key)) this.error(target, `frontmatter missing '${key}'`);
            }
            if (meta.get("id") !== release.id) {
                this.error(target, `id '${pyStr(meta.get("id"))}' does not match filename (${release.id})`);
            }
            this.checkEnum(target, meta, "environment", RELEASE_ENVIRONMENTS);
            this.checkEnum(target, meta, "status", RELEASE_STATUSES);
            if (!VERSION_RE.test(pyStr(meta.get("version")))) {
                this.error(target, `version '${pyStr(meta.get("version"))}' is not <major>.<minor>.<patch>`);
            }
            if (!validDate(meta.get("date"))) {
                this.error(target, `date '${pyStr(meta.get("date"))}' is not a valid YYYY-MM-DD date`);
            }
            const previous = meta.get("previous");
            if (previous === meta.get("version")) {
                this.error(target, "previous must not be the version being released");
            } else if (previous !== "none" && !versions.has(previous)) {
                this.warn(target, `previous '${pyStr(previous)}' is not the version of any recorded release`);
            }
            const included = listOf(meta, "stories");
            if (!included.length) this.error(target, "stories must list at least one story");
            for (const storyId of included) {
                const story = stories.get(storyId);
                if (story === undefined) {
                    this.error(target, `includes unknown story ${storyId}`);
                } else if (!FINISHED.has(story.status)) {
                    this.error(target, `includes ${storyId}, which is '${story.status}', not done`);
                }
            }
            if (release.status === "deployed") {
                const commit = scalarText(meta, "commit");
                if (!COMMIT_RE.test(commit)) {
                    this.error(target, `a deployed record needs the deployed commit sha, not '${commit}'`);
                }
                if (isBlank(meta.get("deployed_at"))) {
                    this.error(target, "a deployed record needs 'deployed_at' (UTC)");
                }
            }
            if (meta.get("environment") === "production" && ["deployed", "rolled-back"].includes(release.status)
                && isBlank(meta.get("approved_by"))) {
                this.error(target, "a production release needs 'approved_by' — who cleared it");
            }
            const sections = docSections(text);
            for (const heading of RELEASE_SECTIONS) {
                if (!sections.has(heading)) {
                    this.error(target, `missing required section '## ${heading}'`);
                } else if (!sectionHasContent(sections.get(heading))) {
                    this.error(target, `section '${heading}' is empty — state the facts or write 'none — <reason>'`);
                }
            }
            if (release.status !== "planned") {
                for (const [number, line] of proseLines(text)) {
                    const placeholder = PLACEHOLDER_RE.exec(line);
                    if (placeholder) {
                        this.error(target, `line ${number}: release record still has a template placeholder `
                            + `'${placeholder[0]}'`);
                        break;
                    }
                }
            }
        }
    }

    collectIncidents() {
        const directory = path.join(this.docs, "08-ops", "incidents");
        const incidents = new Map();
        if (!isDir(directory)) return incidents;
        for (const target of globDir(directory, /^INC-.*\.md$/)) {
            const match = INCIDENT_FILE_RE.exec(path.basename(target));
            if (!match) {
                this.error(target, "incident filename must be INC-<nnn>-<slug>.md");
                continue;
            }
            if (incidents.has(match[1])) {
                this.error(target, `duplicate incident id ${match[1]}`);
                continue;
            }
            incidents.set(match[1], target);
        }
        return incidents;
    }

    checkIncidents(incidents, releases) {
        for (const [incidentId, target] of incidents) {
            const text = readText(target);
            const meta = parseFrontmatter(text);
            if (meta === null) {
                this.error(target, "missing frontmatter");
                continue;
            }
            for (const key of INCIDENT_REQUIRED) {
                if (!meta.has(key)) this.error(target, `frontmatter missing '${key}'`);
            }
            if (meta.get("id") !== incidentId) {
                this.error(target, `id '${pyStr(meta.get("id"))}' does not match filename (${incidentId})`);
            }
            this.checkEnum(target, meta, "severity", INCIDENT_SEVERITIES);
            this.checkEnum(target, meta, "status", INCIDENT_STATUSES);
            if (!validDate(meta.get("detected"))) {
                this.error(target, `detected '${pyStr(meta.get("detected"))}' is not a valid YYYY-MM-DD date`);
            }
            const status = meta.get("status");
            if (["resolved", "closed"].includes(status) && !validDate(meta.get("resolved"))) {
                this.error(target, `status '${status}' needs a 'resolved' date`);
            }
            const releaseId = scalarText(meta, "release");
            if (!["", "none"].includes(releaseId) && !releases.has(releaseId)) {
                this.error(target, `release '${releaseId}' does not exist`);
            }
            const sections = docSections(text);
            for (const heading of INCIDENT_SECTIONS) {
                if (!sections.has(heading)) {
                    this.error(target, `missing required section '## ${heading}'`);
                } else if (!sectionHasContent(sections.get(heading))) {
                    this.error(target, `section '${heading}' is empty — say what happened, or 'none — <reason>'`);
                }
            }
            const rootCause = sections.get("Root cause") ?? [];
            if (status === "closed" && rootCause.some((line) => pyStrip(line).toLowerCase().startsWith("unknown"))) {
                this.error(target, "closed with an unknown root cause — record the mechanism or leave it open");
            }
            if (["SEV1", "SEV2"].includes(meta.get("severity"))) {
                const postmortem = sections.get("Postmortem");
                const required = "not required";
                if (postmortem === undefined) {
                    this.error(target, `${pyStr(meta.get("severity"))} needs a '## Postmortem' section`);
                } else if (postmortem.some((line) => pyStrip(line).toLowerCase().startsWith(required))
                    || !sectionHasContent(postmortem)) {
                    this.error(target, `a ${pyStr(meta.get("severity"))} postmortem is required`);
                }
            }
            for (const row of tableRows(sections.get("Actions") ?? [])) {
                const joined = row.join(" | ");
                if (!MENTION_RE.test(joined) && !/\bnone\b|\bno action\b/i.test(joined)) {
                    this.warn(target, `action '${row[0]}' names no story or question id`);
                }
            }
        }
    }

    checkDesignSystem() {
        const target = path.join(this.docs, "02-reference", "design-system.md");
        if (!exists(target)) return; // a project with no rendered surface is not failed for having no record
        const text = readText(target);
        const record = this.designRecord(target);
        if (record.problems.length) {
            // An unfilled record is one finding per seed key and nothing else: neither its sections nor its tables can
            // be judged before the seeds say what the values are (US-DSN-008 AC2).
            for (const problem of record.problems) this.error(target, problem);
            return;
        }
        const sections = docSections(text);
        for (const heading of DESIGN_SYSTEM_SECTIONS) {
            if (!sections.has(heading)) {
                this.error(target, `missing required section '## ${heading}'`);
            } else if (!sectionHasContent(sections.get(heading))) {
                this.error(target, `section '${heading}' is empty — state the decision or write 'none — <reason>'`);
            }
        }
        const present = [...sections.keys()].filter((heading) => DESIGN_SYSTEM_SECTIONS.includes(heading));
        const expected = DESIGN_SYSTEM_SECTIONS.filter((heading) => present.includes(heading));
        if (present.join("\n") !== expected.join("\n")) {
            this.error(target, `sections are out of order — § 4 lists ${DESIGN_SYSTEM_SECTIONS.join(" · ")}`);
        }
        // The seeds are the one fact; the two files they name are derived from them and cannot drift (ADR-0018).
        const file = record.root === null ? target : path.relative(record.root, target);
        const stale = `design tokens are stale — run design-tokens.mjs ${file}`;
        const state = record.state;
        if (record.root === null || !state || state.problems.length || !state.rows.every((row) => row.current)) {
            for (const problem of state?.problems ?? []) this.error(target, problem);
            this.error(target, stale);
            return;
        }
        // The tables are read from the DTCG file, so its shape is checked before either of them reads it (AC9).
        if (record.dtcg === null) {
            this.error(target, `design-tokens.json does not hold the expected tokens — run design-tokens.mjs ${file}`);
        }
    }

    checkSignoff() {
        const target = path.join(this.docs, "05-quality", "acceptance-signoff.md");
        const full = this.tier() === "full";
        if (!exists(target)) {
            if (full) this.error(target, "full tier needs the gate record — copy .agents/templates/signoff.md");
            return;
        }
        const rows = [];
        for (const [, line] of proseLines(readText(target))) {
            const stripped = pyStrip(line);
            if (/^\|\s*G\d\b/.test(stripped)) {
                // Unescaped-pipe split, like the story criteria: an Evidence cell may quote a Markdown table, and a
                // naive split would shift `Status` far enough to validate a gate that was never signed.
                rows.push(splitCriterionRow(stripped));
            }
        }
        const seen = new Set();
        const signed = new Map();
        for (const row of rows) {
            const gate = row[0];
            if (!SIGN_OFF_GATES.includes(gate)) {
                this.error(target, `unknown gate '${gate}' — the gates are ${SIGN_OFF_GATES.join(", ")}`);
                continue;
            }
            if (seen.has(gate)) this.error(target, `gate ${gate} has more than one row`);
            seen.add(gate);
            if (row.length < SIGN_OFF_COLUMNS.length) {
                this.error(target, `gate ${gate}: row needs ${SIGN_OFF_COLUMNS.length} columns, has ${row.length}`);
                continue;
            }
            const cell = {};
            SIGN_OFF_COLUMNS.forEach((column, index) => { cell[column] = row[index]; });
            const status = cell.Status;
            if (!SIGN_OFF_STATUSES.has(status)) {
                this.error(target, `gate ${gate}: status '${status}' is not one of ${pyStr(sortedStrings(SIGN_OFF_STATUSES))}`);
                continue;
            }
            if (status === "pending") continue;
            if (isBlank(cell["Signed by"])) {
                this.error(target, `gate ${gate} is ${status} with nobody named in 'Signed by'`);
            }
            if (!validDate(cell.Date)) {
                this.error(target, `gate ${gate} is ${status} without a valid 'Date'`);
            }
            if (status === "signed") {
                if (isBlank(cell.Evidence)) {
                    this.error(target, `gate ${gate} is signed with no evidence — a gate without evidence is pending`);
                }
                if (gate === "G3" && !TC_RE.test(cell.Evidence)) {
                    this.error(target, `gate ${gate} is signed without a TC-… id in 'Evidence'`);
                }
                if (gate === "G3" && pyStrip(cell.Role) !== "independent") {
                    this.error(target, "G3 is acceptance by the client or an outside reviewer — the maintainer cannot "
                        + "sign their own delivery (ADR-0004)");
                }
                signed.set(gate, [pyStrip(cell["Signed by"]), pyStrip(cell.Role)]);
            }
            if (status === "waived" && isBlank(cell.Note)) {
                this.error(target, `gate ${gate} is waived with no 'Note' — name the gap, the risk, the control`);
            }
        }
        if (full) {
            for (const gate of SIGN_OFF_GATES) {
                if (!seen.has(gate)) this.error(target, `full tier needs a row for gate ${gate}`);
            }
        }
        this.checkReviews(target, signed);
    }

    checkReviews(signoff, signed) {
        const directory = path.join(this.docs, "05-quality", "reviews");
        const reviews = new Map();
        for (const target of globDir(directory, /^REVIEW-.*\.md$/)) {
            const text = readText(target);
            const meta = parseFrontmatter(text);
            if (meta === null) {
                this.error(target, "missing frontmatter — ADR-0004 fixes the four fields");
                continue;
            }
            const gate = pyStrip(pyStr(meta.get("gate") ?? ""));
            const reviewer = pyStrip(pyStr(meta.get("reviewer") ?? ""));
            const role = pyStrip(pyStr(meta.get("role") ?? ""));
            const verdict = pyStrip(pyStr(meta.get("verdict") ?? ""));
            if (!SIGN_OFF_GATES.includes(gate)) {
                this.error(target, `gate '${gate}' is not one of ${SIGN_OFF_GATES.join(", ")}`);
                continue;
            }
            if (!reviewer) {
                this.error(target, "frontmatter needs 'reviewer' — a review without a name is not a signature");
            }
            if (!verdict) {
                this.error(target, "frontmatter needs 'verdict' — accepted or rejected");
            }
            if (role !== "independent") {
                this.error(target, `role is '${role}', but an acceptance review is the independent party's (ADR-0004)`);
            }
            for (const heading of REVIEW_SECTIONS) {
                if (!pyStrip(sectionText(text, heading))) {
                    this.error(target, `missing the **${heading}** section`);
                }
            }
            if (!reviews.has(gate)) reviews.set(gate, []);
            reviews.get(gate).push({ reviewer, verdict });
        }

        const maintainers = new Set([...signed.values()].filter(([, role]) => role === "maintainer").map(([signer]) => signer));
        for (const gate of sortedStrings(signed.keys())) {
            const [signer, role] = signed.get(gate);
            if (role !== "independent") continue;
            const found = reviews.get(gate) ?? [];
            if (!found.length) {
                this.error(signoff, `gate ${gate} is signed by an independent reviewer but `
                    + `05-quality/reviews/REVIEW-*-${gate.toLowerCase()}.md does not exist — ADR-0004 makes the `
                    + "review file the evidence");
                continue;
            }
            const accepting = found.filter((review) => REVIEW_ACCEPTS.has(review.verdict));
            if (!accepting.length) {
                this.error(signoff, `the review for ${gate} does not accept — its verdict is `
                    + `'${found[0].verdict}'`);
                continue;
            }
            if (accepting.every((review) => maintainers.has(review.reviewer))) {
                this.error(signoff, `the independent reviewer of ${gate} is the same person who signed another gate `
                    + "as the maintainer — independence needs a different party");
            }
            if (maintainers.has(signer)) {
                this.error(signoff, `gate ${gate} is signed by '${signer}', the same person who signed another gate as `
                    + "the maintainer");
            }
        }
    }

    checkedFiles() {
        const source = path.join(this.docs, "00-source");
        const keep = new Set([path.join(source, "brief.md"), path.join(source, "ingest-report.md"),
            path.join(source, "research.md")]);
        const changeRequests = path.join(source, "change-requests");
        const files = rglobDir(this.docs, /\.md$/).filter((target) => !isUnder(target, source)
            || keep.has(target) || isUnder(target, changeRequests));
        const agents = path.join(this.root, "AGENTS.md");
        return exists(agents) ? [agents, ...files] : files;
    }

    checkLinksAndMentions(knownIds, questions) {
        const anchorCache = new Map();
        for (const target of this.checkedFiles()) {
            for (const [number, line] of proseLines(readText(target))) {
                for (const match of findAll(LINK_RE, line)) {
                    this.checkLink(target, number, match[1], anchorCache);
                }
                const mentions = new Set(findAll(MENTION_RE, line).map((match) => match[0]));
                for (const mention of sortedStrings([...mentions].filter((item) => !knownIds.has(item)))) {
                    this.warn(target, `line ${number}: mentions unknown id ${mention}`);
                }
                for (const match of findAll(ASSUMPTION_TAG_RE, line)) {
                    const oq = match[1];
                    if (questions.has(oq) && !questions.get(oq).isOpen) {
                        this.warn(target, `line ${number}: stale [assumption: ${oq}] — ${oq} is `
                            + `${questions.get(oq).status}; replace with the decided fact`);
                    }
                }
                if (line.includes("⚠️ Assumption") && !ASSUMPTION_TAG_RE.test(line)) {
                    this.warn(target, `line ${number}: assumption without an [assumption: OQ-nn] tag`);
                }
            }
        }
    }

    checkLink(target, number, linkTarget, cache) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(linkTarget)) return; // external URL, mailto:, etc.
        const hash = linkTarget.indexOf("#");
        const rawFile = hash >= 0 ? linkTarget.slice(0, hash) : linkTarget;
        const anchor = hash >= 0 ? linkTarget.slice(hash + 1) : "";
        const filePart = unquote(rawFile);
        let resolved;
        if (!filePart) {
            resolved = target;
        } else if (filePart.startsWith("/")) { // root-relative: resolved from the repository root
            resolved = resolvePath(path.join(this.root, filePart.replace(/^\/+/, "")));
        } else {
            // Resolve from the logical location: with `docs/` as a symlink, resolving from the canonical path would
            // send `../AGENTS.md` to the symlink's real parent and report a working link as broken.
            resolved = resolvePath(path.join(path.dirname(this.logicalPath(target)), filePart));
        }
        if (!exists(resolved)) {
            this.error(target, `line ${number}: broken link '${linkTarget}'`);
            return;
        }
        if (anchor && path.extname(resolved) === ".md") {
            if (!cache.has(resolved)) cache.set(resolved, headingAnchors(resolved));
            if (!cache.get(resolved).has(unquote(anchor).toLowerCase())) {
                this.warn(target, `line ${number}: anchor '#${anchor}' not found in ${path.basename(resolved)}`);
            }
        }
    }

    // -- generated blocks ----------------------------------------------------

    syncBlocks(generator, fix) {
        const fixed = [];
        for (const target of this.checkedFiles()) {
            const raw = fs.readFileSync(target);
            let text;
            try {
                text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
            } catch {
                this.error(target, "not valid UTF-8; generated blocks were not checked");
                continue;
            }
            const fences = fenceSpans(text);
            if (!this.markersBalanced(target, text, fences)) continue;
            const newline = text.includes("\r\n") ? "\r\n" : "\n";
            const stale = [];
            // Match on a copy with fenced code blanked, so a marker example in a fence never pairs with a real marker.
            // Offsets are unchanged, so every slice below is taken from the original text.
            const masked = blankSpans(text, fences);
            const pieces = [];
            const matched = new Set();
            const designSections = [];
            let hasDelivery = false;
            let last = 0;
            for (const match of masked.matchAll(globalClone(BLOCK_RE))) {
                matched.add(match.index);
                const kind = match[2];
                const section = enclosingSection(masked, match.index);
                if (kind === DESIGN_TOKENS_BLOCK) designSections.push(section);
                let expected = generator.render(kind, target, section);
                if (expected === undefined) continue; // the block waits on another finding, and is left as it is
                if (expected === null) {
                    this.error(target, `unknown generated block 'cpt:${kind}'`);
                    continue;
                }
                if (kind === "delivery") hasDelivery = true;
                expected = expected.replace(/\n/g, newline);
                if (text.slice(match.indices[3][0], match.indices[3][1]) !== expected) stale.push(kind);
                pieces.push(text.slice(last, match.indices[1][1]), expected);
                last = match.indices[4][0];
            }
            const updated = pieces.join("") + text.slice(last);
            // Once per file, however many delivery blocks it holds: the cycle is the plan's, not the block's.
            if (hasDelivery) {
                for (const cycle of generator.epicCycles()) {
                    this.warn(target, `epic dependency cycle: ${cycle.join(" -> ")}; the wave column cannot order `
                        + "these epics");
                }
            }
            for (const match of masked.matchAll(globalClone(BLOCK_MARKER_RE))) {
                if (match[1] !== "/" && !matched.has(match.index)) {
                    this.error(target, `generated block 'cpt:${match[2]}' is malformed — put each marker on a `
                        + "line of its own");
                }
            }
            // AC8: the two blocks § 4 requires, in the two sections it names, and no third one anywhere.
            if (designSections.length || target === path.join(this.docs, "02-reference", "design-system.md")) {
                this.checkDesignBlocks(target, text, designSections);
            }
            if (!stale.length) continue;
            if (fix) {
                // Writing through a symlink would rewrite a file outside docs/ (the same reason the installer refuses
                // to write through one into .claude/).
                if (fs.lstatSync(target).isSymbolicLink()) {
                    this.error(target, "generated block sits behind a symlink — replace the link with a real file");
                    continue;
                }
                const body = Buffer.from(updated, "utf8");
                fs.writeFileSync(target, hasUtf8Bom(raw) ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]) : body);
                fixed.push(this.rel(target));
            } else {
                for (const kind of stale) {
                    this.error(target, `generated block 'cpt:${kind}' is out of date — run node .agents/scripts/verify-docs.mjs --fix`);
                }
            }
        }
        return fixed;
    }

    /**
     * § 4 places one `cpt:design-tokens` block in § Colors and one in § Typography. Anywhere else is drift, and a doc
     * that is not a design record has no seeds to render a table from at all (US-DSN-008 AC8).
     */
    checkDesignBlocks(target, text, sections) {
        if (target !== path.join(this.docs, "02-reference", "design-system.md")) {
            if (sections.length) {
                this.error(target, "'cpt:design-tokens' block outside a design record — the block belongs in "
                    + "02-reference/design-system.md, § Colors and § Typography");
            }
            return;
        }
        // An unfilled record is one finding per seed key and nothing else (AC2); the blocks wait for the seeds.
        if (readSeeds(text).problems.length) return;
        for (const heading of ["Colors", "Typography"]) {
            const count = sections.filter((section) => section === heading).length;
            if (!count) this.error(target, `§ ${heading} has no 'cpt:design-tokens' block — § 4 requires one there`);
            else if (count > 1) this.error(target, `§ ${heading} holds ${count} 'cpt:design-tokens' blocks — § 4 allows one`);
        }
        for (const section of sections) {
            if (section === "Colors" || section === "Typography") continue;
            this.error(target, section
                ? `'cpt:design-tokens' block in § ${section} — § 4 allows one in § Colors and one in § Typography`
                : "'cpt:design-tokens' block outside any section — § 4 allows one in § Colors and one in § Typography");
        }
    }

    markersBalanced(target, text, fences) {
        const openKinds = [];
        for (const match of findAll(BLOCK_MARKER_RE, text)) {
            if (inSpans(match.index, fences)) continue;
            const closing = match[1] === "/";
            const kind = match[2];
            if (!closing && !openKinds.length) {
                openKinds.push(kind);
            } else if (closing && openKinds.length && openKinds[openKinds.length - 1] === kind) {
                openKinds.pop();
            } else {
                this.error(target, `unbalanced generated block markers near 'cpt:${kind}' — fix them by hand`);
                return false;
            }
        }
        if (openKinds.length) {
            this.error(target, `unbalanced generated block markers: 'cpt:${openKinds[openKinds.length - 1]}' is never closed`);
            return false;
        }
        return true;
    }

    // -- run -----------------------------------------------------------------

    run(fix = false) {
        const confirmed = this.checkBrief();
        this.checkAgentsMd(confirmed);
        this.checkStackPacks();
        const questions = this.parseQuestions();
        this.checkQuestions(questions);
        const adrIds = this.checkAdrs();
        const stories = this.collectStories();
        this.stories = stories; // `--review` grades one of them as if it were done
        this.checkStoryRelations(stories, questions);
        this.checkFoundation(stories);
        this.checkNfrCoverage(stories);
        this.checkContractOracles();
        this.checkTestCaseCoverage(stories);
        this.checkTicks(stories);
        this.checkDuplicateCommands();
        this.checkSkillBudget();
        this.checkCovers();
        this.checkSensitivePaths();
        this.checkReviewFindings(questions);
        this.checkRedProofs(stories);
        const releases = this.collectReleases();
        this.checkReleases(releases, stories);
        const incidents = this.collectIncidents();
        this.checkIncidents(incidents, releases);
        this.checkSignoff();
        this.checkDesignSystem();
        const fixed = this.syncBlocks(new Generator(stories, questions, this.epics, this.oqFile, releases,
            this.designRecords), fix);
        const knownIds = new Set([
            ...questions.keys(),
            ...adrIds,
            ...stories.keys(),
            ...releases.keys(),
            ...incidents.keys(),
        ]);
        this.checkLinksAndMentions(knownIds, questions);
        return [this.findings, fixed];
    }
}

// --------------------------------------------------------------------------- covered code (covers:, --diff)

/** A `covers` glob as a regex over repository-relative paths: `*` within a segment, `**` across segments. */
function globRegex(glob) {
    let source = "";
    for (let i = 0; i < glob.length; i += 1) {
        if (glob[i] !== "*") {
            source += escapeRe(glob[i]);
        } else if (glob[i + 1] !== "*") {
            source += "[^/]*";
        } else if (glob[i + 2] === "/") {
            source += "(?:[^/]*/)*";
            i += 2;
        } else {
            source += ".*";
            i += 1;
        }
    }
    return new RegExp(`^${source}$`);
}

/** True when some file under `root` matches the glob. Walks only the glob's literal prefix, never vendored trees. */
function globMatchesAFile(root, glob) {
    const segments = glob.split("/");
    const literal = [];
    for (const segment of segments) {
        if (segment.includes("*")) break;
        literal.push(segment);
    }
    if (literal.length === segments.length) return isFile(path.join(root, glob));
    const pattern = globRegex(glob);
    const maxDepth = glob.includes("**") ? Infinity : segments.length - 1; // `*` never crosses a `/`
    const pending = [literal.join("/")];
    while (pending.length) {
        const dir = pending.pop();
        const depth = dir ? dir.split("/").length : 0;
        let entries;
        try {
            entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true });
        } catch {
            continue;
        }
        for (const entry of entries) {
            const rel = dir ? `${dir}/${entry.name}` : entry.name;
            if (entry.isDirectory()) {
                if (!IGNORED_DOC_DIRS.has(entry.name) && depth < maxDepth) pending.push(rel);
            } else if (pattern.test(rel)) {
                return true;
            }
        }
    }
    return false;
}

class GitError extends Error {}

function git(root, args, encoding = "utf8", env = undefined) {
    // An argument array, never a shell: the base comes from the command line. `--review` copies a whole diff, so the
    // buffer is far above the 1 MiB default.
    try {
        return execFileSync("git", args, {
            cwd: root, encoding, env, maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "pipe"],
        });
    } catch (error) {
        if (error.code === "ENOENT") throw new GitError("--diff needs git on PATH");
        throw error;
    }
}

/** Files changed since `base` — committed, uncommitted and untracked — relative to `root`, or a GitError. */
function changedFiles(root, base) {
    if (base.startsWith("-")) throw new GitError(`--diff base '${base}' is not a commit`);
    let inside = "";
    try {
        inside = git(root, ["rev-parse", "--is-inside-work-tree"]).trim();
    } catch (error) {
        if (error instanceof GitError) throw error;
    }
    if (inside !== "true") throw new GitError(`not a git work tree: ${root}`); // `false` inside .git or a bare repo
    try {
        git(root, ["rev-parse", "--verify", "--quiet", `${base}^{commit}`]);
    } catch (error) {
        if (error instanceof GitError) throw error;
        throw new GitError(`--diff base '${base}' is not a commit`);
    }
    const names = (args) => {
        try {
            return git(root, args).split("\0").filter(Boolean);
        } catch (error) {
            if (error instanceof GitError) throw error;
            throw new GitError(`git ${args[0]} failed in ${root}`);
        }
    };
    // --no-renames: a file moved out of a covered path must still show its old path as changed.
    return new Set([
        ...names(["diff", "--name-only", "-z", "--no-renames", "--relative", base, "--"]),
        ...names(["ls-files", "-z", "--others", "--exclude-standard"]),
    ]);
}

// --------------------------------------------------------------------------- story context pack (--context)

/** The story without its frontmatter: ids in `refs` paths are not "named" by the story. */
function storyBody(text) {
    const lines = splitLines(text, true);
    if (!lines.length || pyStrip(lines[0]) !== "---") return text;
    const end = lines.findIndex((line, index) => index > 0 && pyStrip(line) === "---");
    return end < 0 ? text : lines.slice(end + 1).join("");
}

/** `path#anchor` → [path, anchor]; the anchor is "" when the ref names a whole file. */
function splitRef(ref) {
    const hash = ref.indexOf("#");
    return hash === -1 ? [ref, ""] : [ref.slice(0, hash), ref.slice(hash + 1)];
}

const countWords = (text) => pySplitWs(text).length; // as the skill budget counts them

export function findStoryFile(docs, storyId) {
    const stories = path.join(docs, "03-stories");
    if (!isDir(stories)) return null;
    for (const epic of fs.readdirSync(stories).sort()) {
        const dir = path.join(stories, epic);
        if (!isDir(dir)) continue;
        for (const name of fs.readdirSync(dir).sort()) {
            if (STORY_FILE_RE.exec(name)?.[1] === storyId) return path.join(dir, name);
        }
    }
    return null;
}

/**
 * What one story needs to read: the story, each `refs` entry (an anchored ref counts its section only), then each
 * ADR and OQ the story's body names. Each entry is `{ label, words, section, file }` — `section` is the text of an
 * anchored ref or an OQ, null for a whole file; `file` the path the words were counted from — or `{ label, words: null }`
 * when it does not exist.
 * One level deep on purpose — links inside a referenced section are not followed.
 */
export function contextPack(docs, storyFile) {
    const rel = (target) => path.relative(docs, target).split(path.sep).join("/");
    const text = readText(storyFile);
    const entries = [{ label: rel(storyFile), words: countWords(text), section: null, file: storyFile }];
    const wholeFiles = new Set(); // refs without an anchor
    const refFiles = new Set(); // every ref's file, anchored or not
    const seen = new Set();
    const add = (label, words, section = null, file = null) => {
        const key = label.toLowerCase(); // anchors match case-insensitively, so `#OQ-01…` and `#oq-01…` are one section
        if (seen.has(key)) return;
        seen.add(key);
        entries.push({ label, words, section, file });
    };
    for (const ref of listOf(parseFrontmatter(text) ?? new Map(), "refs")) {
        if (typeof ref !== "string") continue;
        const [file, anchor] = splitRef(ref);
        const target = path.join(docs, file);
        refFiles.add(file);
        if (!isFile(target)) {
            add(ref, null);
        } else if (!anchor || !file.endsWith(".md")) {
            wholeFiles.add(file);
            add(ref, countWords(readText(target)), null, target);
        } else {
            const section = anchoredSection(readText(target), anchor);
            if (section === null) add(ref, null);
            else add(ref, countWords(section), section, target);
        }
    }
    const body = storyBody(text);
    const named = (re) => [...new Set(findAll(re, body).map((match) => match[0]))];
    const adrDir = path.join(docs, "04-decisions", "adr");
    for (const id of named(/\bADR-\d{4}\b/)) {
        const name = isDir(adrDir) ? fs.readdirSync(adrDir).sort().find((file) => file.startsWith(`${id}-`) && file.endsWith(".md")) : undefined;
        const file = name ? `04-decisions/adr/${name}` : null;
        if (file && refFiles.has(file)) continue; // the ref already decides how much of it to read
        if (file) add(file, countWords(readText(path.join(docs, file))), null, path.join(docs, file));
        else add(id, null);
    }
    const oqFile = "04-decisions/open-questions.md";
    if (!wholeFiles.has(oqFile)) {
        const oqText = isFile(path.join(docs, oqFile)) ? readText(path.join(docs, oqFile)) : "";
        const oqHeadings = headings(splitLines(oqText)).filter((heading) => heading.level === 2);
        for (const id of named(/\bOQ-\d{2,}\b/)) {
            const heading = oqHeadings.find((candidate) => OQ_HEADING_RE.exec(`## ${candidate.text}`)?.[1] === id);
            if (heading) {
                const section = anchoredSection(oqText, heading.anchor);
                add(`${oqFile}#${heading.anchor}`, countWords(section), section, path.join(docs, oqFile));
            }
            else add(id, null);
        }
    }
    return entries;
}

/** The `--context` listing: one line per entry, then the total. */
function contextListing(entries) {
    let total = 0;
    const lines = [];
    for (const { label, words } of entries) {
        lines.push(words === null ? `${label}: missing\n` : `${label}: ${words} words\n`);
        total += words ?? 0;
    }
    lines.push(`total: ${total} words\n`);
    return { lines, total };
}

/** `--context`: list the pack, its total, and whether it fits the budget. Read-only; runs no other check. */
function printContext(docs, storyId, budget, stdout, stderr) {
    const storyFile = findStoryFile(docs, storyId);
    if (storyFile === null) {
        stderr.write(`verify-docs: no story ${storyId} under ${docs}\n`);
        return 1;
    }
    const { lines, total } = contextListing(contextPack(docs, storyFile));
    stdout.write(lines.join(""));
    if (total > budget) {
        stdout.write(`over budget: ${total} > ${budget}\n`);
        return 1;
    }
    return 0;
}

// --------------------------------------------------------------------------- evidence bundle (--review)

// The machine copy of § Checks run, read back on the next run. Anchored to the end of the file: the bundle quotes the
// story and its context verbatim, and a quoted line of this shape must not hide the real records.
const CHECKS_RE = /\n<!-- checks: (.*) -->\n$/;
// The recent bundle states and the saved reports the bundle has seen, on the line just before the checks: read back the
// same way.
const REVIEWS_RE = /\n<!-- reviews: (.*) -->\n<!-- checks: .* -->\n$/;
// A report's verdict line and the change hash of the bundle it reviewed (`cpt-review` § 4); the last of each counts.
const VERDICT_RE = /^[\s>*_-]*Verdict\W*(APPROVE WITH NITS|APPROVE|CHANGES REQUIRED)\b/gm;
const REPORT_BUNDLE_RE = /^[\s>*_-]*Bundle\W*([0-9a-f]{64})\b/gm;
// How many bundle states (change hash → snapshot tree and base) are kept for a report to name.
const REVIEW_STATES_KEPT = 20;
// What the bundle diffs: from the parent of --docs (`.`), so the diff, the untracked list and D8 share one root, and
// with no colour, external driver or textconv, so a user's git config cannot change the bytes.
const DIFF_OPTIONS = ["--no-color", "--no-ext-diff", "--no-textconv"];

/** Files git does not track and does not ignore, relative to `root`, sorted; a nested repository ends in `/`. */
function untrackedFiles(root) {
    return git(root, ["ls-files", "-z", "--others", "--exclude-standard"]).split("\0").filter(Boolean).sort(cmpStr);
}

/** SHA-256 of `git diff --binary <base>`, then each untracked file's path and content: the state a check ran on. */
function changeHash(root, base, untracked) {
    const hash = crypto.createHash("sha256");
    hash.update(git(root, ["diff", "--binary", ...DIFF_OPTIONS, base, "--", "."], "buffer"));
    for (const file of untracked) {
        const target = path.join(root, file);
        hash.update(`${file}\0`);
        if (!file.endsWith("/")) { // an untracked nested repository counts by its path alone
            let content;
            try {
                content = fs.lstatSync(target).isSymbolicLink() ? fs.readlinkSync(target) : fs.readFileSync(target);
            } catch (error) {
                throw new GitError(`cannot read untracked ${file} (${error.code ?? error.message})`);
            }
            hash.update(content);
        }
        hash.update("\0");
    }
    return hash.digest("hex");
}

/**
 * The tree of the working state the hash covers — tracked changes, `git add -N` files and untracked files under `root`
 * — written through a throwaway copy of the index, so the real index is never touched and no identity is needed. The
 * same content gives the same sha. Returns `{ tree }` or `{ error }`; the next delta (US-RVW-004) runs from it.
 */
function snapshotTree(root) {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "cpt-review-"));
    try {
        const index = path.join(scratch, "index");
        const real = path.resolve(root, git(root, ["rev-parse", "--git-path", "index"]).trim());
        if (isFile(real)) {
            fs.copyFileSync(real, index);
            // Keep the index's own mtime: git treats an entry as possibly stale when the file is not older than the
            // index, and a fresh copy would make a same-size edit in the same second read as unchanged.
            const { atime, mtime } = fs.statSync(real);
            fs.utimesSync(index, atime, mtime);
        }
        const env = { ...process.env, GIT_INDEX_FILE: index };
        git(root, ["add", "-A", "--", "."], "utf8", env);
        return { tree: git(root, ["write-tree"], "utf8", env).trim() };
    } catch (error) {
        const detail = pyStrip(String(error.stderr ?? error.message ?? "")).split("\n")[0];
        return { error: detail || "git failed" };
    } finally {
        fs.rmSync(scratch, { recursive: true, force: true });
    }
}

/** A fence longer than any backtick run in `text`, so a story's or a diff's own fences cannot close it. */
function fenced(text, info = "") {
    const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
    const fence = "`".repeat(longest + 1);
    return `${fence}${info}\n${text.endsWith("\n") || !text ? text : `${text}\n`}${fence}\n`;
}

/** Earlier `--ran` records from the bundle being replaced; a record that does not parse is dropped, never guessed. */
function readChecks(target) {
    if (!isFile(target)) return [];
    const match = CHECKS_RE.exec(readText(target));
    if (!match) return [];
    try {
        const records = JSON.parse(match[1]);
        if (!Array.isArray(records)) return [];
        return records.filter((record) => typeof record?.command === "string" && Number.isInteger(record.exit)
            && typeof record.hash === "string");
    } catch {
        return [];
    }
}

/**
 * The review records of the bundle being replaced: `states` (`{ hash, tree, base }`, the most recent bundles) and
 * `reports` (`{ report, verdict, reviewed, tree, base }`, one per saved report). A record that does not parse is dropped.
 */
function readReviews(target) {
    const empty = { states: [], reports: [] };
    if (!isFile(target)) return empty;
    const match = REVIEWS_RE.exec(readText(target));
    if (!match) return empty;
    const sha = (value) => value === null || (typeof value === "string" && /^[0-9a-f]{40,64}$/.test(value));
    try {
        const records = JSON.parse(match[1]);
        if (!Array.isArray(records?.states) || !Array.isArray(records?.reports)) return empty;
        return {
            states: records.states.filter((state) => typeof state?.hash === "string" && sha(state.hash)
                && sha(state.tree) && sha(state.base)),
            reports: records.reports.filter((record) => typeof record?.report === "string"
                && typeof record.verdict === "string" && sha(record.reviewed) && sha(record.tree) && sha(record.base)),
        };
    } catch {
        return empty;
    }
}

function gitObjectExists(root, spec) {
    try {
        git(root, ["cat-file", "-e", spec]);
        return true;
    } catch (error) {
        if (error instanceof GitError) throw error;
        return false;
    }
}

/**
 * The review mode (US-RVW-004). `delta` needs a saved report whose verdict is CHANGES REQUIRED, fewer than
 * REVIEW_FULL_AFTER such reports on the story, and the state it reviewed: the report's `Bundle:` line names a change
 * hash, and the snapshot tree (or, that tree unrecorded or pruned, the base) of the bundle that had that hash is looked
 * up among the recent states. A report is recognised by its own hash, so re-running `--review` on it changes nothing.
 * Returns `{ reviews, full }` or `{ reviews, label, files, stat, diff, report }`; `reviews` already holds this state.
 */
function reviewDelta(root, storyId, target, current) {
    const reviews = readReviews(target);
    // The bundle about to be replaced, from its header too: one an older verifier wrote has no recorded states.
    const header = isFile(target) ? readText(target).split("\n## Story\n")[0] : "";
    const replaced = {
        hash: /^\| Change hash \| `([0-9a-f]{64})` \|$/m.exec(header)?.[1] ?? null,
        tree: /^\| Snapshot tree \| `([0-9a-f]{40,64})` \|$/m.exec(header)?.[1] ?? null,
        base: /^\| Base \| .*→ `([0-9a-f]{40,64})` \|$/m.exec(header)?.[1] ?? null,
    };
    const known = (state) => state.hash !== null && !reviews.states.some((entry) => entry.hash === state.hash);
    reviews.states = [...reviews.states, ...[replaced].filter(known)]
        .filter((state) => state.hash !== current.hash).concat([current]).slice(-REVIEW_STATES_KEPT);
    const reportFile = path.join(path.dirname(target), `${storyId}.report.md`);
    if (!isFile(reportFile)) return { reviews, full: `no saved report cpt/review/${storyId}.report.md` };
    const report = readText(reportFile);
    const digest = crypto.createHash("sha256").update(report).digest("hex");
    let record = reviews.reports.at(-1);
    if (record?.report !== digest) {
        const reviewed = [...report.matchAll(REPORT_BUNDLE_RE)].at(-1)?.[1] ?? null;
        const state = reviews.states.find((entry) => entry.hash === reviewed);
        record = {
            report: digest,
            verdict: [...report.matchAll(VERDICT_RE)].at(-1)?.[1] ?? "unknown",
            reviewed,
            tree: state?.tree ?? null,
            base: state?.base ?? null,
        };
        reviews.reports.push(record);
    }
    const requested = reviews.reports.filter((entry) => entry.verdict === "CHANGES REQUIRED").length;
    if (record.verdict !== "CHANGES REQUIRED") {
        return { reviews, full: `the previous verdict is ${record.verdict}, not CHANGES REQUIRED` };
    }
    if (requested >= REVIEW_FULL_AFTER) {
        return { reviews, full: `CHANGES REQUIRED ${requested} times on this story: the third and later get a full review` };
    }
    if (record.reviewed === null) return { reviews, full: "the report names no reviewed change hash (its `Bundle:` line)" };
    if (record.tree === null && record.base === null) {
        return { reviews, full: `the report reviewed change hash \`${record.reviewed}\`, which no recent bundle recorded` };
    }
    if (!current.tree) return { reviews, full: "no snapshot tree of this state" };
    let from;
    let label;
    if (record.tree !== null && gitObjectExists(root, `${record.tree}^{tree}`)) {
        from = record.tree;
        label = `against the snapshot tree \`${from}\` the previous review read`;
    } else if (record.base !== null && gitObjectExists(root, `${record.base}^{commit}`)) {
        from = record.base;
        const why = record.tree === null ? "no snapshot tree recorded" : `snapshot tree \`${record.tree}\` is gone`;
        label = `against base \`${from}\` (${why})`;
    } else {
        return { reviews, full: "neither the reviewed snapshot tree nor its base is in the repository" };
    }
    // No rename detection: a file moved out of a sensitive path must still show its old path.
    const args = [...DIFF_OPTIONS, "--no-renames", "--relative", from, current.tree];
    return {
        reviews,
        label,
        report,
        files: git(root, ["diff", "--name-only", "-z", ...args]).split("\0").filter(Boolean).sort(cmpStr),
        stat: git(root, ["diff", "--stat", ...args]),
        diff: git(root, ["diff", ...args]),
    };
}

/** True when `report` names `file` as a whole path — `src/a.js` in `src/a.js:3`, not in `src/a.json`. */
function reportNames(report, file) {
    return new RegExp(`(?<![\\w./-])${escapeRe(file)}(?![\\w/-]|\\.\\w)`).test(report);
}

/** The files of `files` a review must treat as sensitive: matching `## Sensitive paths`, or with no list, code. */
function sensitiveFiles(docs, files) {
    const globs = sensitiveGlobs(docs);
    if (globs === null) {
        const docsDir = path.relative(path.dirname(docs), docs).split(path.sep).join("/");
        return { listed: false, hits: files.filter((file) => file !== docsDir && !file.startsWith(`${docsDir}/`)) };
    }
    const patterns = globs.map(globRegex);
    return { listed: true, hits: files.filter((file) => patterns.some((pattern) => pattern.test(file))) };
}

/** Added plus deleted lines of the diff, plus the lines of each untracked text file: what the tier threshold reads. */
function changedLineCount(root, base, untracked) {
    let total = 0;
    for (const line of git(root, ["diff", "--numstat", ...DIFF_OPTIONS, base, "--", "."]).split("\n")) {
        const [added, deleted] = line.split("\t");
        if (/^\d+$/.test(added ?? "")) total += parseInt(added, 10);
        if (/^\d+$/.test(deleted ?? "")) total += parseInt(deleted, 10);
    }
    for (const file of untracked) {
        if (file.endsWith("/")) continue;
        const target = path.join(root, file);
        if (fs.lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink() ?? true) continue;
        let bytes;
        try {
            bytes = fs.readFileSync(target);
        } catch {
            continue; // gone since the hash read it: the hash, not the count, is what names the state
        }
        if (bytes.includes(0)) continue; // binary, as git decides it: a NUL byte; numstat counts a tracked one as `-`
        total += splitLines(bytes.toString("utf8")).length;
    }
    return total;
}

/**
 * The globs `## Sensitive paths` of 01-overview/conventions.md lists — every code span on a list line (`-`, `*`, `+`,
 * `1.`, `1)`) — or null when there is no such section or it yields no glob: a list nobody can match must not read as
 * "nothing is sensitive". Taking every span errs toward `full`: a span that is not a path only matches nothing.
 */
function sensitiveGlobs(docs) {
    const target = path.join(docs, "01-overview", "conventions.md");
    if (!isFile(target)) return null;
    const text = readText(target);
    if (!/^##\s+Sensitive paths\s*$/m.test(text)) return null;
    const globs = [];
    for (const line of splitLines(sectionText(text, "Sensitive paths"))) {
        if (!/^\s*(?:[-*+]|\d+[.)])\s/.test(line)) continue;
        for (const match of line.matchAll(/`([^`\n]+)`/g)) globs.push(match[1]);
    }
    return globs.length ? globs : null;
}

/**
 * True when a prose line of the story begins with ⚠ (U+26A0, with or without the emoji selector) after heading, list,
 * numbering, checkbox, quote and emphasis markers and an optional label ending in a colon (`**Safety:** ⚠️ …`,
 * `Safety: ⚠ …`): a flag. A ⚠ further into a line — a table cell, a sentence — is a mention.
 */
function storyFlagged(text) {
    const flag = /^[\s>*_#+\d.)-]*(?:\[[ xX]\]\s*)?(?:[*_]{0,2}\w[\w -]*(?::[*_]{0,2}|[*_]{0,2}:)\s*)?\u26A0/u;
    return proseLines(storyBody(text)).some(([, line]) => flag.test(line));
}

/**
 * The review tier (ADR-0008) and the inputs that decided it. `light` needs all four: size S, at most
 * REVIEW_LIGHT_MAX_LINES changed lines, no sensitive path, no ⚠️ flag — size and flag read from the story both as it
 * stands and as it was at the base. With no `## Sensitive paths` list, a change that touches anything outside docs/
 * counts as sensitive. A delta (US-RVW-004) that touches a sensitive path makes the tier `full` too, even when the
 * whole change no longer does.
 */
function reviewTier(docs, storyTexts, changed, lines, deltaFiles = []) {
    // The story as it stands and as it was at the base: a change cannot lower its own tier by editing its story.
    const sizes = storyTexts.map((text) => {
        const value = (parseFrontmatter(text) ?? new Map()).get("size");
        return typeof value === "string" && value ? value : "unknown";
    });
    const size = sizes.find((value) => value !== "S") ?? "S";
    const files = [...changed].sort(cmpStr);
    const { listed, hits } = sensitiveFiles(docs, files);
    const reasons = [];
    if (size !== "S") reasons.push(`size ${size}`);
    const threshold = `(light at ${REVIEW_LIGHT_MAX_LINES} or fewer)`;
    if (lines > REVIEW_LIGHT_MAX_LINES) reasons.push(`${lines} changed lines ${threshold}`);
    let sensitive;
    if (!listed) {
        sensitive = hits.length ? `no list, code: ${hits.join(", ")}` : "no list, docs only";
        if (hits.length) {
            reasons.push(`no glob under \`## Sensitive paths\` in 01-overview/conventions.md and the change touches code: `
                + hits.join(", "));
        }
    } else {
        sensitive = hits.length ? hits.join(", ") : "none";
        if (hits.length) reasons.push(`sensitive path: ${hits.join(", ")}`);
    }
    const flagged = storyTexts.some(storyFlagged);
    if (flagged) reasons.push("⚠️ flag in the story");
    const delta = sensitiveFiles(docs, deltaFiles).hits;
    if (delta.length) {
        reasons.push(`${listed ? "sensitive path in the delta" : "no sensitive list and the delta touches code"}: `
            + delta.join(", "));
    }
    return {
        tier: reasons.length ? "full" : "light",
        reasons,
        inputs: `size ${size} · ${lines} changed lines ${threshold} · sensitive paths: ${sensitive} · `
            + `⚠️ flag: ${flagged ? "yes" : "none"}`,
    };
}

/**
 * Rule 03's mechanical items for one story, graded as if it were done — the verifier's own checks run on a doc set that
 * reads the story as `status: done`, and their findings are the reasons. D1: the test-case coverage and `Done`-tick
 * checks; Red: the § 8 red-proof check; D7: every error of the whole check, except that a stale generated block is taken
 * from the tree as it stands (marking the story done changes the counts, and `--fix` rewrites them); D8: untracked
 * files outside docs/ and tests/.
 */
function mechanicalDod(verifier, plain, storyId, storyFile, untracked) {
    const asDone = new Verifier(verifier.docs, { logicalDocs: verifier.logicalDocs, assumeDone: storyId });
    const [whole] = asDone.run(false);
    const all = asDone.stories ?? new Map();
    const story = all.get(storyId) ?? new Story(storyId, storyFile, new Map([["status", "done"]]));
    const one = new Map([[storyId, story]]);
    const scratch = new Verifier(verifier.docs, { logicalDocs: verifier.logicalDocs });
    const storyRel = verifier.rel(storyFile);
    const names = new RegExp(`\\b${escapeRe(storyId)}\\b`);
    scratch.checkTestCaseCoverage(all);
    scratch.checkTicks(one);
    const d1 = scratch.findings.filter((finding) => finding.path === storyRel || names.test(finding.message));
    scratch.findings = [];
    scratch.checkRedProofs(one);
    const red = scratch.findings;
    const stale = (finding) => /^generated block '[^']+' is out of date/.test(finding.message);
    const d7 = [...whole.filter((finding) => !stale(finding)), ...plain.filter(stale)]
        .filter((finding) => finding.level === "error");
    const docsDir = path.relative(verifier.root, verifier.docs).split(path.sep).join("/");
    const stray = untracked.filter((file) => !file.startsWith(`${docsDir}/`) && !file.startsWith("tests/"));
    return [
        ["D1", d1.map((finding) => finding.render())],
        ["Red", red.map((finding) => finding.render())],
        ["D7", d7.map((finding) => finding.render())],
        ["D8", stray.map((file) => `${file} is untracked and outside ${docsDir}/ and tests/ — add it to the change or delete it`)],
    ];
}

/** § Delta: the files since the reviewed state, how each must be read, the delta's diff and the previous report. */
function deltaSection(docs, delta, cell) {
    if (delta.full) return `\n## Delta\n\nNone — full review: ${delta.full}.\n`;
    const { listed, hits } = sensitiveFiles(docs, delta.files);
    const sensitive = listed ? "in full — sensitive path, tier `full`" : "in full — code with no sensitive list, tier `full`";
    const read = (file) => {
        if (hits.includes(file)) return sensitive;
        return reportNames(delta.report, file) ? "delta" : "in full — named by no previous finding";
    };
    return [
        `\n## Delta\n\nSince the reviewed state, ${cell(delta.label).replace(/^against/, "diffed against")}.\n\n`,
        delta.files.length ? "| File | Read |\n|---|---|\n" : "No file changed since the reviewed state.\n",
        ...delta.files.map((file) => `| \`${cell(file)}\` | ${read(file)} |\n`),
        `\n${fenced(delta.stat)}\n${fenced(delta.diff, "diff")}`,
        `\n### Previous report\n\n${fenced(delta.report, "markdown")}`,
    ].join("");
}

/** `--review`: write the evidence bundle into the git directory and print its path, the hash and what went stale. */
function writeReview(docs, logicalDocs, args, stdout, stderr) {
    const storyId = args.review;
    const storyFile = findStoryFile(docs, storyId);
    if (storyFile === null) {
        stderr.write(`verify-docs: no story ${storyId} under ${docs}\n`);
        return 1;
    }
    const root = path.dirname(docs);
    let changed;
    let untracked;
    let hash;
    let gitDir;
    try {
        changed = changedFiles(root, args.diff);
        untracked = untrackedFiles(root);
        hash = changeHash(root, args.diff, untracked);
        gitDir = git(root, ["rev-parse", "--absolute-git-dir"]).trim();
    } catch (error) {
        if (error instanceof GitError) {
            stderr.write(`verify-docs: ${error.message}\n`);
            return 1;
        }
        stderr.write(`verify-docs: git failed in ${root}\n`);
        return 1;
    }
    const baseSha = git(root, ["rev-parse", "--verify", `${args.diff}^{commit}`]).trim();
    const snapshot = snapshotTree(root); // writes blobs and trees into the object store, nothing else
    const storyTexts = [readText(storyFile)];
    // The story at the base, found by its id so a story moved by the change is still read; none for a new story.
    const docsRel = path.relative(root, docs).split(path.sep).join("/");
    const atBase = git(root, ["ls-tree", "-r", "-z", "--name-only", baseSha, "--", `${docsRel}/03-stories`])
        .split("\0").find((file) => STORY_FILE_RE.exec(path.posix.basename(file))?.[1] === storyId);
    if (atBase) storyTexts.push(git(root, ["show", `${baseSha}:${atBase}`]));
    const target = path.join(gitDir, "cpt", "review", `${storyId}.md`);
    // reads the bundle about to be replaced
    const delta = reviewDelta(root, storyId, target, { hash, tree: snapshot.tree ?? null, base: baseSha });
    const tier = reviewTier(docs, storyTexts, changed, changedLineCount(root, args.diff, untracked), delta.files);
    const diffArgs = [...DIFF_OPTIONS, args.diff, "--", "."];
    const stat = git(root, ["diff", "--stat", ...diffArgs]);
    const diff = git(root, ["diff", ...diffArgs]);

    const verifier = new Verifier(docs, { logicalDocs });
    const [findings] = verifier.run(false);
    const plain = findings.slice();
    verifier.checkDrift(changed);
    const drift = verifier.findings.slice(plain.length);
    const dod = mechanicalDod(verifier, plain, storyId, storyFile, untracked);

    const checks = new Map(readChecks(target).map((record) => [record.command, record]));
    for (const { command, exit } of args.ran ?? []) checks.set(command, { command, exit, hash });
    const records = [...checks.values()];
    const stale = records.filter((record) => record.hash !== hash).map((record) => record.command);

    const entries = contextPack(docs, storyFile);
    const errors = plain.filter((finding) => finding.level === "error").length;
    const cell = (text) => text.replace(/\|/g, "\\|");
    const out = [
        `# Evidence bundle — ${storyId}\n`,
        "\nWritten by `verify-docs.mjs --review`; regenerate it, do not edit it.\n",
        "\n## Header\n\n| Field | Value |\n|---|---|\n",
        `| Story | ${storyId} |\n`,
        `| Base | \`${cell(args.diff)}\` → \`${baseSha}\` |\n`,
        `| Change hash | \`${hash}\` |\n`,
        `| Review tier | \`${tier.tier}\`${tier.reasons.length ? ` — ${cell(tier.reasons.join("; "))}` : ""} |\n`,
        `| Tier inputs | ${cell(tier.inputs)} |\n`,
        `| Review mode | ${delta.full ? `\`full\` — ${cell(delta.full)}` : `\`delta\` — ${cell(delta.label)}`} |\n`,
        `| Snapshot tree | ${snapshot.tree ? `\`${snapshot.tree}\`` : `— (unavailable: ${cell(snapshot.error)})`} |\n`,
        `| Generated | ${new Date().toISOString()} |\n`,
        `\n## Story\n\n\`${verifier.rel(storyFile)}\`\n\n${fenced(readText(storyFile), "markdown")}`,
        `\n## Context\n\n${fenced(contextListing(entries).lines.join(""))}`,
        ...entries.filter((entry) => entry.section !== null && entry.section !== undefined)
            .map((entry) => `\n### ${entry.label}\n\n${fenced(entry.section, "markdown")}`),
        `\n## Diff\n\n${fenced(stat)}\n${fenced(diff, "diff")}`,
        `\nUntracked: ${untracked.length ? "" : "none"}\n`,
        ...untracked.map((file) => `- \`${file}\`\n`),
        deltaSection(docs, delta, cell),
        `\n## Drift\n\n${drift.length ? drift.map((finding) => `- ${finding.render()}\n`).join("") : "None.\n"}`,
        `\n## Verifier\n\n${fenced([...plain.map((finding) => finding.render()),
            `verify-docs: ${errors} error(s), ${plain.length - errors} warning(s)`].join("\n"))}`,
        "\n## Mechanical DoD\n\n",
        ...dod.map(([item, reasons]) => `- **${item}**: ${reasons.length ? "fail" : "pass"}\n`
            + reasons.map((reason) => `  - ${reason}\n`).join("")),
        "\n## Checks run\n\n",
        records.length ? "| Command | Exit | Hash | State |\n|---|---|---|---|\n" : "None recorded.\n",
        ...records.map((record) => `| \`${cell(record.command)}\` | ${record.exit} | \`${record.hash}\` | `
            + `${record.hash === hash ? "fresh" : "dropped"} |\n`),
        // `>` escaped so a command holding `-->` cannot end the comment
        `\n<!-- reviews: ${JSON.stringify(delta.reviews).replace(/>/g, "\\u003e")} -->`,
        `\n<!-- checks: ${JSON.stringify(records).replace(/>/g, "\\u003e")} -->\n`,
    ];
    fs.mkdirSync(path.dirname(target), { recursive: true });
    // Written beside the target and renamed over it, so a concurrent reader (two reviewers) never sees half a bundle.
    const partial = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(partial, out.join(""), "utf8");
    fs.renameSync(partial, target);
    stdout.write(`bundle: ${target}\nhash: ${hash}\n`);
    for (const command of stale) stdout.write(`stale: re-run ${command}\n`);
    return 0;
}

// --------------------------------------------------------------------------- CLI

const PROGRAM = path.basename(process.argv[1] ?? "verify-docs.mjs");
const USAGE = `usage: ${PROGRAM} [-h] [--docs DOCS] [--strict] [--fix] [--time] [--diff BASE] [--context STORY_ID] [--budget WORDS]
       [--review STORY_ID] [--ran COMMAND=EXIT]`;
const HELP = `${USAGE}

Verify the CPT doc set.

options:
  -h, --help  show this help message and exit
  --docs DOCS  docs directory (default: ./docs)
  --strict     treat warnings as errors
  --fix        regenerate generated blocks before checking
  --time       report wall-clock runtime on stderr as \`verify-docs: <seconds>s\` (NFR-09 budget)
  --diff BASE  also warn about a file a doc's \`covers:\` names that changed since BASE (committed, uncommitted or
               untracked) while no doc covering it did; needs git
  --context STORY_ID
               list what the story needs to read — the story, its refs (an anchored ref counts its section), the
               ADRs and OQs it names — with word counts and a total; read-only, runs no other check
  --budget WORDS
               with --context: exit 1 when the total is above WORDS (default: ${CONTEXT_WORDS_BUDGET})
  --review STORY_ID
               with --diff: write the evidence bundle to <git-dir>/cpt/review/STORY_ID.md and print its path, the
               change hash, and each recorded check that ran on another hash
  --ran COMMAND=EXIT
               with --review, repeatable: record that COMMAND ran on this exact state and exited EXIT
`;

function cliError(message, stderr = process.stderr) {
    stderr.write(`${USAGE}\n${PROGRAM}: error: ${message}\n`);
    process.exitCode = 2;
    return null;
}

/** A tiny argparse: long flags, six of them take a value (`--ran` repeats), unambiguous prefixes are accepted. */
export function parseCli(argv, stderr = process.stderr) {
    const options = {
        docs: "docs", strict: false, fix: false, time: false, help: false, diff: null, context: null, budget: null,
        review: null, ran: [],
    };
    const long = ["--help", "--docs", "--strict", "--fix", "--time", "--diff", "--context", "--budget", "--review", "--ran"];
    const takesValue = new Set(["--docs", "--diff", "--context", "--budget", "--review", "--ran"]);
    for (let index = 0; index < argv.length; index += 1) {
        const raw = argv[index];
        if (raw === "-h") {
            options.help = true;
            continue;
        }
        if (!raw.startsWith("--")) return cliError(`unrecognized arguments: ${raw}`, stderr);
        const equals = raw.indexOf("=");
        let name = equals >= 0 ? raw.slice(0, equals) : raw;
        let value = equals >= 0 ? raw.slice(equals + 1) : null;
        if (!long.includes(name)) {
            const candidates = long.filter((option) => option.startsWith(name));
            if (candidates.length === 1) {
                name = candidates[0];
            } else if (candidates.length > 1) {
                return cliError(`ambiguous option: ${raw}`, stderr);
            } else {
                return cliError(`unrecognized arguments: ${raw}`, stderr);
            }
        }
        if (value !== null && !takesValue.has(name)) {
            // argparse verbosity, reproduced because a wrapper script may grep stderr
            return cliError(`argument ${name}: ignored explicit argument '${value}'`, stderr);
        }
        if (name === "--help") {
            options.help = true;
            continue;
        }
        if (takesValue.has(name)) {
            if (value === null) {
                if (index + 1 >= argv.length) return cliError(`argument ${name}: expected one argument`, stderr);
                index += 1;
                value = argv[index];
            }
            if (name === "--ran") {
                // the last `=` splits: a command may set a variable (`FOO=1 make lint=0`), an exit code never holds one
                const split = value.lastIndexOf("=");
                const command = split > 0 ? pyStrip(value.slice(0, split)) : "";
                const exit = split > 0 ? pyStrip(value.slice(split + 1)) : "";
                if (!command || !/^\d{1,3}$/.test(exit) || parseInt(exit, 10) > 255) {
                    return cliError(`argument --ran: expected '<command>=<exit>', got '${value}'`, stderr);
                }
                options.ran.push({ command, exit: parseInt(exit, 10) });
                continue;
            }
            options[name.slice(2)] = value;
            continue;
        }
        options[name.slice(2)] = true;
    }
    if (options.context !== null && options.diff !== null) {
        return cliError("argument --context: not allowed with argument --diff", stderr);
    }
    if (options.context !== null && options.fix) {
        return cliError("argument --context: not allowed with argument --fix", stderr);
    }
    if (options.ran.length && options.review === null) {
        return cliError("argument --ran: only allowed with argument --review", stderr);
    }
    if (options.review !== null && options.diff === null) {
        return cliError("argument --review: requires argument --diff", stderr);
    }
    if (options.review !== null && options.fix) {
        return cliError("argument --review: not allowed with argument --fix", stderr);
    }
    if (options.review !== null && options.strict) {
        return cliError("argument --review: not allowed with argument --strict", stderr); // it grades, it never fails
    }
    if (options.budget !== null) {
        if (options.context === null) return cliError("argument --budget: only allowed with argument --context", stderr);
        if (!/^[+-]?\d+$/.test(pyStrip(options.budget))) {
            return cliError(`argument --budget: invalid int value: '${options.budget}'`, stderr);
        }
        options.budget = parseInt(options.budget, 10);
        if (options.budget < 1) return cliError("argument --budget: must be a positive integer", stderr);
    }
    return options;
}

/** Run the verifier, writing to `streams` (the CLI passes process streams; tests pass buffers). */
export function check(args, streams = {}) {
    const stdout = streams.stdout ?? process.stdout;
    const stderr = streams.stderr ?? process.stderr;
    const docs = resolvePath(args.docs);
    const logicalDocs = path.resolve(args.docs);
    if (!isDir(docs)) {
        stderr.write(`verify-docs: docs directory not found: ${docs}\n`);
        return 2;
    }
    if (args.context !== null && args.context !== undefined) {
        return printContext(docs, args.context, args.budget ?? CONTEXT_WORDS_BUDGET, stdout, stderr);
    }

    if (args.review !== null && args.review !== undefined) {
        return writeReview(docs, logicalDocs, args, stdout, stderr);
    }

    let changed = null;
    if (args.diff !== null && args.diff !== undefined) {
        try {
            changed = changedFiles(path.dirname(docs), args.diff);
        } catch (error) {
            if (!(error instanceof GitError)) throw error;
            stderr.write(`verify-docs: ${error.message}\n`);
            return 1;
        }
    }
    const verifier = new Verifier(docs, { logicalDocs });
    const [findings, fixed] = verifier.run(args.fix);
    if (changed !== null) verifier.checkDrift(changed);
    for (const target of fixed) {
        stdout.write(`FIXED   ${target}: regenerated generated blocks\n`);
    }
    for (const finding of findings) stdout.write(`${finding.render()}\n`);
    const errors = findings.filter((finding) => finding.level === "error").length;
    const warnings = findings.length - errors;
    stdout.write(`verify-docs: ${errors} error(s), ${warnings} warning(s)\n`);
    return errors || (args.strict && warnings) ? 1 : 0;
}

/** The Python `main(argv)`: parse, run, report --time on stderr, and return the exit code. */
export function main(argv = process.argv.slice(2), streams = {}) {
    const stdout = streams.stdout ?? process.stdout;
    const stderr = streams.stderr ?? process.stderr;
    const options = parseCli(argv, stderr);
    if (options === null) return 2;
    if (options.help) {
        stdout.write(HELP);
        return 0;
    }
    const started = process.hrtime.bigint();
    try {
        return check(options, { stdout, stderr });
    } finally {
        if (options.time) {
            // stderr only: stdout is the summary scripts and the hook grep for, byte for byte
            const seconds = Number(process.hrtime.bigint() - started) / 1e9;
            stderr.write(`verify-docs: ${seconds.toFixed(2)}s\n`);
        }
    }
}

/** True only when this file is the process entry point (tolerates a missing argv[1]). */
function isMainModule() {
    const entry = process.argv[1];
    if (!entry) return false;
    try {
        return fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url));
    } catch {
        return false;
    }
}

if (isMainModule()) {
    process.exitCode = main();
}
