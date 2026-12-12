#!/usr/bin/env node
/**
 * Check that every web font a page, a stylesheet or a design record declares can set Vietnamese.
 *
 * A `unicode-range` for Vietnamese is not a detail: without it the browser falls back to the system font for every
 * accented glyph, so a line mixes two typefaces — the defect this script exists to catch. The list of families Google
 * Fonts ships a `vietnamese` subset for is generated, not typed: `fonts-vi.csv` beside this script, written by
 * `tools/fonts/build-fonts-vi.mjs` from Google Fonts' metadata (US-DSN-009 AC6). `--online` asks the fonts API instead,
 * which is authoritative but needs the network.
 *
 * A design record — a Markdown file whose front matter holds the seeds of `US-DSN-007` § 4 — is checked only when its
 * `locales` holds `vi` (ADR-0018 decision 4), and its families are the three its seeds name. Any other file is scanned
 * for the families it declares, as it always was.
 *
 * Exit codes: 0 = every family sets Vietnamese (or the record carries no `vi` locale), 1 = at least one does not (or
 * cannot be vouched for), 2 = usage, or a font list or record this script cannot read.
 *
 * Node standard library only (NFR-03).
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { parseFrontmatter } from "./frontmatter.mjs";
import { readSeeds } from "./design-seeds.mjs";
import { isMain } from "./is-main.mjs";

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
/** The generated list this script reads: `<family>,<category>,<vietnamese>` plus a `# fetched <date>` header. */
export const FONT_LIST = "fonts-vi.csv";
const LIST_HEADER = "family,category,vietnamese";
const CATEGORIES = new Set(["sans-serif", "serif", "display", "handwriting", "monospace"]);

/** Generic and system families: never fetched, never failed. */
export const SYSTEM = new Set([
  "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "ui-rounded",
  "-apple-system", "blinkmacsystemfont", "segoe ui", "helvetica", "helvetica neue", "arial",
  "sans-serif", "serif", "monospace", "cursive", "fantasy", "consolas", "menlo", "sfmono-regular",
  "courier new", "courier", "noto sans", "noto serif", "roboto", "lucida console", "tahoma", "verdana",
]);

/**
 * `fonts-vi.csv` as a `Map` of lowercase family → `{family, category, vietnamese}`, and one problem line for every row
 * that is not what the builder writes. A `Map` and not an object: a family called `__proto__` must be a row, never a
 * prototype write. A missing list is one problem, never a `TypeError`.
 */
export function readFontList(dir = SCRIPTS_DIR) {
  const file = path.join(dir, FONT_LIST);
  const list = new Map();
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return { list, problems: [`cannot read ${file} — run node tools/fonts/build-fonts-vi.mjs`] };
  }
  const problems = [];
  let header = false;
  let fetched = false;
  for (const [index, line] of text.split("\n").entries()) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("#")) {
      if (!fetched && /^# fetched \d{4}-\d{2}-\d{2} from \S+$/.test(trimmed)) fetched = true;
      continue;
    }
    const fields = trimmed.split(",").map((field) => field.trim());
    if (!header) {
      if (trimmed !== LIST_HEADER) problems.push(`line ${index + 1}: the header is not ${LIST_HEADER}`);
      header = true;
      continue;
    }
    if (fields.length !== 3) {
      problems.push(`line ${index + 1}: expected ${LIST_HEADER}, got ${fields.length} field(s)`);
      continue;
    }
    const [family, category, vietnamese] = fields;
    if (!family) problems.push(`line ${index + 1}: holds no family name`);
    else if (!CATEGORIES.has(category)) problems.push(`line ${index + 1}: ${family} holds category '${category}' — allowed ${[...CATEGORIES].join(", ")}`);
    else if (vietnamese !== "yes" && vietnamese !== "no") problems.push(`line ${index + 1}: ${family} holds '${vietnamese}' — allowed yes or no`);
    else list.set(family.toLowerCase(), { family, category, vietnamese });
  }
  if (!fetched) problems.push("holds no '# fetched <date>' header — run node tools/fonts/build-fonts-vi.mjs");
  if (!header) problems.push(`holds no ${LIST_HEADER} header`);
  if (!list.size) problems.push("holds no family");
  return { list, problems };
}

const clean = (value) => value.trim().replace(/^["']|["']$/g, "").trim();
const key = (value) => clean(value).toLowerCase();

/** Every family a stylesheet or page names: `font-family` values, `--f-*` tokens and `fonts.googleapis` URLs. */
export function families(source) {
  const found = new Map();
  const add = (value, where) => {
    for (const part of value.split(",")) {
      const name = key(part);
      if (!name || name.includes("${") || name.includes("/") || name.includes("(") || name.startsWith("var")) continue;
      if (!found.has(name)) found.set(name, where);
    }
  };
  for (const match of source.matchAll(/font-family\s*:\s*([^;}\n]+)/g)) add(match[1], "font-family");
  for (const match of source.matchAll(/--f-[\w-]+\s*:\s*([^;}\n]+)/g)) add(match[1], "--f-* token");
  for (const match of source.matchAll(/fonts\.googleapis\.com\/css2?\?([^"'\s)]+)/g)) {
    for (const pair of match[1].split("&")) {
      if (!pair.startsWith("family=")) continue;
      add(pair.slice(7).replace(/\+/g, " ").replace(/:[^:]*$/, ""), "Google Fonts URL");
    }
  }
  return found;
}

/** Ask the fonts API for the css2 response of one family and report whether it carries a Vietnamese subset. */
export async function online(family) {
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}&display=swap`;
  const response = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36" },
  });
  if (!response.ok) return null;
  return (await response.text()).includes("/* vietnamese */");
}

/**
 * Classify each family. Returns rows of `{family, where, verdict}` where verdict is `ok`, `no` or `unknown`, in the
 * spelling the source used. `list` is the generated registry; with `use` set to the online checker (a promise-returning
 * function), a family the list does not hold is resolved from the API.
 */
async function verdicts(found, { list, use = null, only = null } = {}) {
  const rows = [];
  for (const [family, where] of found) {
    if (only && !only.has(family)) continue;
    if (SYSTEM.has(family)) {
      rows.push({ family, where, verdict: "ok", note: "system or generic family" });
      continue;
    }
    const listed = list.get(family);
    if (listed && listed.vietnamese === "no") {
      rows.push({ family: listed.family, where, verdict: "no", note: "no Vietnamese subset (fonts-vi.csv)" });
      continue;
    }
    if (listed) {
      rows.push({ family: listed.family, where, verdict: "ok", note: `Vietnamese subset (fonts-vi.csv, ${listed.category})` });
      continue;
    }
    if (use) {
      const answer = await use(family);
      if (answer === true) {
        rows.push({ family, where, verdict: "ok", note: "Vietnamese subset (live)" });
        continue;
      }
      if (answer === false) {
        rows.push({ family, where, verdict: "no", note: "no Vietnamese subset (live)" });
        continue;
      }
    }
    rows.push({ family, where, verdict: "unknown", note: "not in fonts-vi.csv — run --online" });
  }
  return rows;
}

/** `check(source)` keeps its shape: scan any text for the families it declares and classify them. */
export async function check(source, { only = null, use = null, list = readFontList().list } = {}) {
  return verdicts(families(source), { list, use, only });
}

/**
 * The families and locales of a design record, or `null` for any other file. A file whose front matter carries
 * `locales` is a record: its seeds are read strictly, and a seed problem is a finding rather than a scan of the prose.
 */
function recordOf(source) {
  const meta = parseFrontmatter(source);
  if (!meta || !meta.has("locales")) return null;
  const { seeds, problems } = readSeeds(source);
  if (problems.length) return { problems };
  const named = [seeds.fontDisplay, seeds.fontBody, seeds.fontMono].filter((family) => family && family !== "none");
  return { locales: seeds.locales, families: new Map([...new Set(named)].map((family) => [family.toLowerCase(), "seed"])) };
}

function usage() {
  process.stderr.write("usage: check-fonts.mjs <file.md|file.html|file.css> [--online]\n");
}

async function main(argv) {
  const args = argv.slice(2);
  const live = args.includes("--online");
  const file = args.find((arg) => !arg.startsWith("-"));
  const unknown = args.filter((arg) => arg.startsWith("-") && arg !== "--online");
  if (!file || unknown.length) {
    usage();
    return 2;
  }
  let source;
  try {
    source = fs.readFileSync(file, "utf8");
  } catch (error) {
    process.stderr.write(`check-fonts: cannot read ${file} — ${error.message}\n`);
    return 2;
  }
  const { list, problems } = readFontList();
  if (problems.length) {
    for (const problem of problems) process.stderr.write(`check-fonts: ${FONT_LIST} ${problem}\n`);
    return 2;
  }

  const record = recordOf(source);
  if (record && record.problems) {
    for (const problem of record.problems) process.stderr.write(`check-fonts: ${file}: ${problem}\n`);
    return 2;
  }
  if (record && !record.locales.includes("vi")) {
    process.stdout.write("vi not in locales — skipped\n");
    return 0;
  }

  const rows = record
    ? await verdicts(record.families, { list, use: live ? online : null })
    : await check(source, { list, use: live ? online : null });
  for (const row of rows) {
    const mark = row.verdict === "ok" ? "ok  " : row.verdict === "no" ? "FAIL" : "?   ";
    process.stdout.write(`${mark} ${row.family} — ${row.note} (${row.where})\n`);
  }
  const bad = rows.filter((row) => row.verdict !== "ok");
  if (bad.length) {
    process.stderr.write(`check-fonts: ${bad.length} famil${bad.length === 1 ? "y" : "ies"} cannot set Vietnamese\n`);
    return 1;
  }
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv);
