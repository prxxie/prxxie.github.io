#!/usr/bin/env node
/**
 * Show two or three directions side by side, each drawn from the tokens its own seeds generate, on the same blocks and
 * the same words — so a person chooses by looking instead of by reading a table of names (ADR-0018 decisions 1 and 2).
 *
 * The five axes a direction may differ on are read from the seeds, never declared:
 *
 *   temperature  `color-neutral` — warm · cool · pure, measured on the ground the tokens paint: two directions whose
 *                grounds are within ΔE_ok 0.02 of each other have not changed it (a tint of 0 leaves every direction
 *                the same near-white, US-DSN-012 AC6)
 *   contrast     the accent's ratio against the ground, in the `ground-default` mode — quiet < 3:1 · measured 3:1…7:1 ·
 *                loud > 7:1
 *   type-genre   the `category` of `font-display` in `fonts-vi.csv` — serif · sans-serif · display · handwriting ·
 *                monospace · unknown
 *   density      `density` — compact · regular · airy
 *   shape        `radius` — square 0 · soft 1…8 · round > 8
 *
 * Two directions that share four or five of the five are the same direction twice, so the page is refused: a specimen
 * that shows one look three times is a formality, not a choice.
 *
 * The tokens come from `build()` in memory; this script writes no token file, embeds no web font and makes no network
 * request. Each direction's declarations are scoped to its own `<section>`, so `--bg`, `--fg`, `--f-body` and `--fs-3`
 * are what the browser applies inside it, while the page chrome carries plain fallbacks of its own.
 *
 * The copy is taken from the brief as text: escaping for `& < > " '` is what keeps a brief from putting a tag, an
 * event handler or an element on the page, and it is the only protection there is. On top of it, four things are
 * tidied, because they are markup rather than words: inline emphasis and code spans are unwrapped, a link keeps its
 * text and loses its target (`[text](target)` → `text`), an autolink loses its angle brackets (`<url>` → `url`), and a
 * bare URL in prose is dropped. Nothing else is removed: `<script>`, `<=` and `>` all reach the page, escaped. The
 * paragraph is capped at 600 characters.
 *
 * The button label is `--action` when given, else the first list item or line under a heading named `Primary action`
 * in the brief, else `Bắt đầu` when the first seed locale is `vi` and `Get started` otherwise. An arbitrary emphasised
 * phrase is never used as a label.
 *
 * Usage: node .agents/scripts/design-specimen.mjs <seeds.md>… --content <brief.md> [--action <label>]
 *          [--preview-fonts] [--out <file>]
 *   --content        the brief whose own heading, paragraph and action fill the blocks
 *   --action         the button's label, overriding the brief's `Primary action` and the locale fallback
 *   --preview-fonts  add the Google Fonts stylesheet the families need, and say on the page that this copy needs the
 *                    network — the one mode that is not self-contained (US-DSN-013 AC2)
 *   --out            the page to write; without it the page goes to stdout
 *
 * Without `--preview-fonts` the page reaches nothing, as it always has: it names each family and falls back.
 *
 * `--out` may not be a symbolic link, may not resolve (after `realpath`) to one of this run's inputs, and may
 * overwrite only a page that starts with the exact preamble this script writes, marker included.
 *
 * Exit codes: 0 = written, 1 = two directions are too close, 2 = usage, seed error, a refused `--out` or a write
 * failure. Node standard library only (NFR-03).
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { ratio } from "./check-contrast.mjs";
import { readFontList } from "./check-fonts.mjs";
import { build, deltaEok } from "./design-tokens.mjs";
import { readSeeds } from "./design-seeds.mjs";
import { isMain } from "./is-main.mjs";

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = "node .agents/scripts/design-specimen.mjs";
const VI_LINE = "ĐẶC BIỆT · xưởng · nghiệp · Ỷ";
const MARKER = '<meta name="generator" content="cpt design-specimen">';
/** The exact opening `page()` writes. A page of ours is recognised by this, never by a marker quoted anywhere. */
const PREAMBLE = [
  "<!doctype html>",
  '<html lang="vi">',
  "<head>",
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  MARKER,
].join("\n");
const STATES = ["default", "hover", "focus-visible", "active", "disabled", "loading", "empty", "error"];
const STATE_HINT = {
  default: "Sẵn sàng nhập",
  hover: "Trỏ chuột lên trên",
  "focus-visible": "Tiêu điểm bàn phím",
  active: "Đang nhấn",
  disabled: "Không cho sửa",
  loading: "Đang kiểm tra…",
  empty: "Chưa có gì",
  error: "Email chưa đúng",
};
const PARAGRAPH_CAP = 600;
const ACTION_FALLBACK = { vi: "Bắt đầu", en: "Get started" };

/** The five axes and the values each may take; `cpt-design/references/axes.md` states the same table for a reader. */
export const AXES = [
  { id: "temperature", source: "`color-neutral`, measured on the ground", values: ["warm", "cool", "pure"] },
  { id: "contrast", source: "the accent's ratio against the ground, in the `ground-default` mode", values: ["quiet", "measured", "loud"] },
  { id: "type-genre", source: "`font-display`'s category in `fonts-vi.csv`", values: ["serif", "sans-serif", "display", "handwriting", "monospace", "unknown"] },
  { id: "density", source: "`density`", values: ["compact", "regular", "airy"] },
  { id: "shape", source: "`radius`", values: ["square", "soft", "round"] },
];

/** `quiet` under 3:1, `measured` up to 7:1, `loud` above it. */
export const contrastValue = (value) => (value < 3 ? "quiet" : value <= 7 ? "measured" : "loud");
/** `square` at 0, `soft` up to 8px, `round` above it. */
export const shapeValue = (radius) => (radius === 0 ? "square" : radius <= 8 ? "soft" : "round");
/** The category the generated font list gives a family; `unknown` when it does not list one. */
export const genreValue = (family, list) => list.get(String(family).toLowerCase())?.category ?? "unknown";
/** Two grounds closer than this are the same ground to the eye, so the temperature axis has not moved (AC6). */
export const TEMPERATURE_DELTA = 0.02;

/** The light `:root` declarations of a generated stylesheet, in the order `build()` wrote them; `null` when the text
 *  holds no such block, so a caller reports a generator it cannot read instead of inventing values. */
function declarations(css) {
  const block = /:root \{([\s\S]*?)\n\}/.exec(css);
  if (!block) return null;
  return new Map([...block[1].matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]));
}

/** One direction's five axis values, read from its seeds and the tokens they generated. `tokens` is the light `:root`
 *  set `build()` writes, so both colours the contrast axis needs are always in it. */
export function axes(seeds, tokens, list) {
  return {
    temperature: seeds.colorNeutral,
    contrast: contrastValue(ratio(tokens.get("accent-fill"), tokens.get("bg"))),
    "type-genre": genreValue(seeds.fontDisplay, list),
    density: seeds.density,
    shape: shapeValue(seeds.radius),
  };
}

/**
 * The axes two directions share. Four of them are their own value; `temperature` is measured on the ground, so two
 * directions that name different neutrals but paint the same ground — the near-white a `ground-tint` of 0 leaves every
 * direction with — share it (US-DSN-012 AC6). `first` and `second` are `{values, ground}`.
 */
export function sharedAxes(first, second) {
  return AXES.map((axis) => axis.id).filter((id) =>
    id === "temperature"
      ? deltaEok(first.ground, second.ground) < TEMPERATURE_DELTA
      : first.values[id] === second.values[id]);
}

// ---------------------------------------------------------------------------------------------------------------
// The brief's own words, as text
// ---------------------------------------------------------------------------------------------------------------

/** Everything the page renders goes through this: `&`, `<`, `>`, `"` and `'` are escaped, so a brief cannot close an
 *  attribute or open a tag. */
export const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** A markdown link keeps its text and loses its target: `[text](target)` → `text`. */
const MARKDOWN_LINK = /!?\[([^\]]*)\]\([^)]*\)/g;
/** An autolink keeps its URL and loses the angle brackets: `<https://x>` → `https://x`. */
const AUTOLINK = /<((?:[a-z][a-z0-9+.-]*:)?\/\/[^\s<>]+)>/gi;
/** A bare URL — one not written as an autolink — is dropped from prose: a specimen shows words, not hosts. */
const BARE_URL = /(?<![<\w:/])(?:[a-z][a-z0-9+.-]*:)?\/\/[^\s<>"')]+/gi;
/** The brief's source tags: `[user]`, `[user: delegated]`, `[spec: …]`, `[inferred: …]`, `[assumption: OQ-01]`. */
const SOURCE_TAG = /\[(?:user|spec|inferred|assumption)(?::[^\]]*)?\]/gi;
/**
 * A source citation is `path/to/file.ext:12` or `:12-30`, and a brief ends a paragraph with a list of them
 * (`— README.md:3-5, template/AGENTS.md:11-30.`).
 *
 * It is found from its own tail — a dot, one of the extensions below, a colon and a line — and the path is then walked
 * back over the characters a path may hold. Nothing here backtracks over whitespace: the match starts on the path, so a
 * run of spaces or of commas costs one failed attempt per character and not a scan per position.
 */
const CITATION_TAIL = /\.(?:md|mjs|cjs|js|ts|tsx|jsx|py|sh|json|yml|yaml|toml|html|css|txt|csv):\d+(?:-\d+)?/g;
/** What a path is made of, and what ends it: a backslash is a Windows separator, a colon already ended a host. */
const PATH_CHAR = /[\w./-]/;
/** Paths separated only by a comma and spaces are one citation list, and the separator goes with them. */
const LIST_SEPARATOR = /^[ \t]*,[ \t]*$/;

/**
 * The text with every source citation dropped, list and separators included. A URL keeps its own `path:line` (the
 * character before the path is `:`), and a Windows path is not a citation at all (the character before it is `\`).
 */
function dropCitations(text) {
  const ranges = [];
  for (const match of text.matchAll(CITATION_TAIL)) {
    let start = match.index;
    while (start > 0 && PATH_CHAR.test(text[start - 1])) start -= 1;
    const before = text[start - 1] ?? "";
    if (start === match.index || before === ":" || before === "\\" || before === "/") continue;
    const end = match.index + match[0].length;
    const previous = ranges[ranges.length - 1];
    if (previous && LIST_SEPARATOR.test(text.slice(previous.end, start))) previous.end = end;
    else ranges.push({ start, end });
  }
  if (!ranges.length) return text;
  let out = "";
  let cursor = 0;
  for (const { start, end } of ranges) {
    out += text.slice(cursor, start);
    cursor = end;
  }
  return out + text.slice(cursor);
}

/** The brief's words with its markup tidied away — see the header for what is removed and what is only unwrapped. */
export function plain(text) {
  const linked = String(text ?? "").replace(MARKDOWN_LINK, "$1");
  return dropCitations(linked)
    // One space per run first, so the cleanups below never meet two unbounded quantifiers over the same run of
    // whitespace (docs/01-overview/conventions.md § Node — a linear regex on brief text).
    .replace(/\s+/g, " ")
    // What dropping a citation leaves behind: an emptied bracket, a connective with nothing to introduce, an em dash
    // before the full stop, and a comma with no list.
    .replace(/\(\s*(?:(?:xem|see|cf\.?|theo|in)\s*)?[,;]?\s*\)/gi, "")
    .replace(/^\s*[,;]\s*/, "")
    .replace(/\s*[,;]?\s*—\s*(?=[.,;]|$)/g, "")
    .replace(/\s*[,;]\s*(?=[.,;]|$)/g, "")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(SOURCE_TAG, "")
    .replace(BARE_URL, " ")
    .replace(AUTOLINK, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/(^|[\s(])_([^_]+)_(?=[\s).,!?]|$)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

/** `plain(text)` capped at `limit` characters, the ellipsis counted in the cap. */
export function cap(text, limit) {
  const value = String(text ?? "");
  const trimmed = value.trim();
  if (trimmed.length <= limit) return trimmed;
  return `${trimmed.slice(0, Math.max(0, limit - 1)).trimEnd()}…`;
}

/** The first list item or line under a heading named `Primary action`, or `null`. */
function primaryAction(body) {
  const lines = body.split("\n");
  const at = lines.findIndex((line) => /^#{1,6}\s*Primary action\s*$/i.test(line.trim()));
  if (at === -1) return null;
  for (const line of lines.slice(at + 1)) {
    const trimmed = line.trim();
    if (/^#{1,6}\s/.test(trimmed)) return null;
    if (!trimmed) continue;
    const item = trimmed.replace(/^(?:[-*+]|\d+\.)\s+/, "");
    const text = plain(item);
    if (text) return text;
  }
  return null;
}

/**
 * The brief's own words: its first heading, its first paragraph (capped), and the action label of § 5 — `--action`,
 * else the `Primary action` section, else the first seed locale's fallback. A blockquote is the brief's commentary
 * about the brief, so its paragraph is not taken as the product's.
 */
export function briefCopy(text, { action = null, locale = "en" } = {}) {
  const body = plainBody(text);
  const lines = body.split("\n");
  const heading = cap(plain(/^#\s+(.+)$/m.exec(body)?.[1] ?? lines.find((line) => line.trim()) ?? "Specimen"), 120);
  let run = [];
  let fenced = false;
  let paragraph = null;
  const flush = () => {
    const joined = plain(run.join(" "));
    run = [];
    return joined.length >= 40 ? joined : null;
  };
  for (const line of lines) {
    const trimmed = line.trim();
    const special = trimmed === "" || /^(?:#{1,6}\s|\||>|[-*+]\s|\d+\.\s|---|<!--)/.test(trimmed);
    if (/^(?:```|~~~)/.test(trimmed)) {
      fenced = !fenced;
      paragraph = paragraph ?? flush();
      continue;
    }
    if (fenced || special) {
      paragraph = paragraph ?? flush();
      continue;
    }
    run.push(trimmed);
  }
  paragraph = paragraph ?? flush();
  const fromBrief = primaryAction(body);
  const fallback = ACTION_FALLBACK[locale] ?? ACTION_FALLBACK.en;
  const label = action === null ? (fromBrief ?? fallback) : plain(action);
  // AC6: where the label came from, so the run can say when it invented one.
  const actionSource = action !== null ? "argument" : fromBrief !== null ? "brief" : "fallback";
  return {
    heading: heading || "Specimen",
    paragraph: cap(paragraph ?? heading, PARAGRAPH_CAP),
    action: cap(label, 80) || ACTION_FALLBACK.en,
    actionSource,
    actionLocale: locale,
  };
}

/** The text without its front matter: the seeds above `---` are configuration, not prose. */
function plainBody(text) {
  return String(text).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
}

// ---------------------------------------------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------------------------------------------

function field(slug, state) {
  const id = `${slug}-field-${state}`;
  const extra =
    state === "disabled" ? " disabled"
    : state === "error" ? ' aria-invalid="true" value="ban@"'
    : state === "loading" ? ' aria-busy="true"'
    : state === "empty" ? ' placeholder="Chưa có gì"'
    : "";
  return `<div class="field" data-state="${state}">
        <p class="state">${state}</p>
        <label for="${id}">Email</label>
        <input id="${id}" name="email" type="email" placeholder="ban@xuong.vn"${extra}>
        <p class="hint">${STATE_HINT[state]}</p>
      </div>`;
}

function blocks(slug, copy) {
  return `<div class="blocks">
      <h3>${escapeHtml(copy.heading)}</h3>
      <p class="lead">${escapeHtml(copy.paragraph)}</p>
      <p><button type="button">${escapeHtml(copy.action)}</button></p>
      <div class="fields">
      ${STATES.map((state) => field(slug, state)).join("\n      ")}
      </div>
      <table class="data">
        <caption>Ba lịch gần nhất</caption>
        <thead><tr><th>Xe</th><th>Ngày</th><th>Trạng thái</th></tr></thead>
        <tbody>
          <tr><td>Honda Vision</td><td>2026-11-25</td><td>Đã xong</td></tr>
          <tr><td>Toyota Vios</td><td>2026-11-26</td><td>Đang làm</td></tr>
        </tbody>
      </table>
      <p class="diacritics">${VI_LINE}</p>
    </div>`;
}

/** The chrome outside a direction: its own families and colours, because no direction's tokens are in scope there. */
const CHROME = `  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px 20px 64px; background: #ffffff; color: #1c1b19;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 16px; line-height: 1.55; }
  .page-head { max-width: 72ch; margin: 0 auto 24px; }
  h1 { font-family: inherit; font-size: 28px; line-height: 1.15; margin: 0 0 8px; }
  .page-head p { margin: 0 0 8px; }
  .note { color: #5c5750; font-size: 13px; }
  .directions { display: grid; gap: 20px; grid-template-columns: 1fr; align-items: start; }
  .direction { min-width: 0; padding: var(--space-4); background: var(--bg); color: var(--fg);
    font-family: var(--f-body); font-size: var(--fs-3); border: 1px solid var(--line);
    border-radius: var(--radius-2); box-shadow: var(--shadow-1); }
  .direction-head { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; }
  .direction h2 { font-family: var(--f-display); font-size: var(--fs-4); margin: 0; }
  .axes { color: var(--muted); font-size: var(--fs-1); font-family: var(--f-mono); margin: 4px 0 16px; }
  .blocks h3 { font-family: var(--f-display); font-size: var(--fs-4); margin: 0 0 8px; }
  .lead { font-size: var(--fs-3); }
  button { font: inherit; padding: var(--space-2) var(--space-4); color: var(--accent-fg);
    background: var(--accent-fill); border: 1px solid var(--accent-fill); border-radius: var(--radius-1);
    transition: background var(--dur-1) ease; }
  button:hover { background: var(--accent); }
  button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  .fields { display: grid; gap: 8px; grid-template-columns: 1fr; margin: 16px 0; }
  .field { padding: 8px; border: 1px dashed var(--line); border-radius: var(--radius-1); }
  .state { margin: 0 0 4px; font-family: var(--f-mono); font-size: var(--fs-1); color: var(--accent); }
  .field label { display: block; font-size: var(--fs-1); color: var(--muted); }
  .field input { font: inherit; width: 100%; padding: 4px 8px; color: var(--fg);
    background: var(--panel); border: 1px solid var(--edge); border-radius: var(--radius-1); }
  .field[data-state="hover"] input { border-color: var(--accent); }
  .field[data-state="focus-visible"] input { outline: 2px solid var(--focus); outline-offset: 2px; }
  .field[data-state="active"] input { background: var(--accent-soft); }
  .field[data-state="disabled"] input { opacity: 0.5; }
  .field[data-state="error"] input { border-color: var(--danger); }
  .hint { margin: 4px 0 0; font-size: var(--fs-1); color: var(--muted); }
  .field[data-state="error"] .hint { color: var(--danger); }
  table { width: 100%; border-collapse: collapse; font-size: var(--fs-2); }
  caption { text-align: left; color: var(--muted); font-size: var(--fs-1); padding-bottom: 4px; }
  th, td { text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--line); }
  th { font-family: var(--f-display); font-weight: 600; }
  .diacritics { margin: 16px 0 0; padding-top: 8px; border-top: 1px solid var(--line);
    font-family: var(--f-display); font-size: var(--fs-4); }`;

/** The token block of one direction: the generated declarations, scoped to that direction's own section. A seed cannot
 *  put `;`, `}` or `<` in a family name (the seed schema's FAMILY rule), so no value can close this rule. */
function tokenBlock(slug, tokens) {
  const lines = [...tokens.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, value]) => `  --${name}: ${value};`);
  return `[data-direction="${slug}"] {\n${lines.join("\n")}\n}`;
}

/** The Google Fonts CSS2 request for `families`: one `family` per name, spaces as `+`, `swap`, and the `vietnamese`
 *  subset the diacritic line needs. The API is asked for the families the page names, never for a weight they lack. */
export function fontStylesheet(families) {
  const query = families.map((family) => `family=${encodeURIComponent(family).replace(/%20/g, "+")}`).join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap&subset=vietnamese`;
}

/** What the header says about the fonts: named and falling back, or — with `--preview-fonts` — fetched from the web. */
function fontsNote(families, previewFonts) {
  const names = escapeHtml(families.join(", "));
  if (previewFonts) {
    return `<p class="note">This preview loads ${names} from Google Fonts, so it needs the network — and it shows the
  direction as intended only while that request succeeds. The families are still named, not embedded: the page the
  project commits carries none of this, and a screenshot taken offline shows the fallback faces.</p>`;
  }
  return `<p class="note">Fonts are not embedded: each direction names ${names} and falls back to that family's generic (serif, sans-serif, monospace or cursive, from <code>fonts-vi.csv</code>), so open this page where the fonts are installed to see the direction as intended. The line at the foot of each block is the diacritic check — if it mixes two typefaces, the family has no Vietnamese subset.</p>`;
}

function page(directions, copy, { previewFonts = false } = {}) {
  const families = [...new Set(directions.flatMap(({ seeds }) => [seeds.fontDisplay, seeds.fontBody]))];
  // AC2: the one network reference this page may carry, and only on request.
  const preview = previewFonts
    ? `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="stylesheet" href="${fontStylesheet(families)}">`
    : "";
  const wide = `@media (min-width: 1024px) { .directions { grid-template-columns: repeat(${directions.length}, minmax(0, 1fr)); } }`;
  const tokens = directions.map(({ seeds, tokens: set }) => tokenBlock(seeds.direction, set)).join("\n");
  const sections = directions
    .map(({ seeds, values }) => {
      const summary = AXES.map((axis) => `${axis.id}=${values[axis.id]}`).join(" · ");
      // § 5: `pure` has no hue to tint toward, so the direction says its ground tint is not read.
      const note = seeds.colorNeutral === "pure" ? " · ground-tint adds no chroma on pure (there is no hue to tint toward)" : "";
      return `<section class="direction" data-direction="${escapeHtml(seeds.direction)}" data-axes="${escapeHtml(summary)}">
    <header class="direction-head">
      <h2>${escapeHtml(seeds.direction)}</h2>
    </header>
    <p class="axes">${escapeHtml(summary)}${escapeHtml(note)}</p>
    ${blocks(seeds.direction, copy)}
  </section>`;
    })
    .join("\n");
  return `${PREAMBLE}
${preview}
<title>Design specimen — ${escapeHtml(copy.heading)}</title>
<style>
${CHROME}
${wide}
${tokens}
</style>
</head>
<body>
<header class="page-head">
  <h1>Design specimen — ${escapeHtml(copy.heading)}</h1>
  <p>${directions.length} directions on the same blocks and the same words, each drawn from the tokens its own seeds generate. Choose by looking, then lock the winner's seeds in <code>docs/02-reference/design-system.md</code>.</p>
  ${fontsNote(families, previewFonts)}
</header>
<main class="directions">
${sections}
</main>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------------------------------------------
// The CLI
// ---------------------------------------------------------------------------------------------------------------

function parseArgs(argv) {
  const args = argv.slice(2);
  const problems = [];
  const seeds = [];
  let content = null;
  let out = null;
  let action = null;
  let previewFonts = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--preview-fonts") {
      previewFonts = true;
      continue;
    }
    if (arg === "--content" || arg === "--out" || arg === "--action") {
      const value = args[index + 1];
      if (value === undefined || value.startsWith("--")) {
        problems.push(`${arg} needs ${arg === "--action" ? "a label" : arg === "--content" ? "a brief" : "a path"}`);
        index += 1;
        continue;
      }
      if (arg === "--content") content = value;
      else if (arg === "--out") out = value;
      else action = value;
      index += 1;
      continue;
    }
    if (arg.startsWith("-")) {
      problems.push(`unknown option ${arg}`);
      continue;
    }
    seeds.push(arg);
  }
  if (seeds.length < 2 || seeds.length > 3) problems.push(`takes 2 or 3 seed files, got ${seeds.length}`);
  if (content === null) problems.push("--content <brief.md> is required");
  return { seeds, content, out, action, previewFonts, problems };
}

/** `realpath` of a file, or `null` when it is not there: what a symlinked directory in the path hides. */
function realPathOf(file) {
  try {
    return fs.realpathSync(file);
  } catch {
    return null;
  }
}

/**
 * Why `--out` may not be written: it is a symbolic link, it resolves to one of this run's inputs (directly or through
 * a symlinked directory), or it is a file that does not open with the preamble `page()` writes. A marker quoted
 * anywhere in a file — in this script's own source, in a doc, in a story — is not a page of ours.
 */
function outProblem(out, inputs) {
  const target = path.resolve(out);
  let link = false;
  try {
    link = fs.lstatSync(target).isSymbolicLink();
  } catch {
    link = false;
  }
  if (link) return `--out ${out} is a symbolic link — write the page to a file of its own`;
  const realTarget = realPathOf(target);
  for (const input of inputs) {
    if (path.resolve(input) === target) return `--out ${out} is one of this run's inputs — write the page elsewhere`;
    if (realTarget !== null && realTarget === realPathOf(input)) {
      return `--out ${out} resolves to ${input}, one of this run's inputs — write the page elsewhere`;
    }
  }
  if (realTarget === null) return null;
  let existing;
  try {
    existing = fs.readFileSync(target, "utf8");
  } catch (error) {
    return `--out ${out} exists and cannot be read — ${error.message}`;
  }
  if (existing.startsWith(PREAMBLE)) return null;
  return `--out ${out} exists and does not open with the preamble this script writes — refusing to overwrite it`;
}

function usage() {
  process.stderr.write(`usage: ${SCRIPT} <seeds.md>… --content <brief.md> [--action <label>] [--preview-fonts] [--out <file>]\n`);
}

function main() {
  const { seeds: files, content, out, action, previewFonts, problems } = parseArgs(process.argv);
  if (problems.length) {
    for (const problem of problems) process.stderr.write(`${SCRIPT}: ${problem}\n`);
    usage();
    return 2;
  }

  const { list, problems: listProblems } = readFontList(SCRIPTS_DIR);
  if (listProblems.length) {
    for (const problem of listProblems) process.stderr.write(`${SCRIPT}: ${problem}\n`);
    return 2;
  }

  let brief;
  try {
    brief = fs.readFileSync(content, "utf8");
  } catch (error) {
    process.stderr.write(`${SCRIPT}: cannot read ${content} — ${error.message}\n`);
    return 2;
  }

  const directions = [];
  for (const file of files) {
    let text;
    try {
      text = fs.readFileSync(file, "utf8");
    } catch (error) {
      process.stderr.write(`${SCRIPT}: cannot read ${file} — ${error.message}\n`);
      return 2;
    }
    const { seeds, problems: seedProblems } = readSeeds(text);
    if (seedProblems.length) {
      for (const problem of seedProblems) process.stderr.write(`${SCRIPT}: ${file}: ${problem}\n`);
      return 2;
    }
    const built = build(seeds);
    const tokens = declarations(built.css);
    if (tokens === null) {
      process.stderr.write(`${SCRIPT}: ${file}: the generator produced no :root block — cannot read the tokens to show\n`);
      return 2;
    }
    directions.push({ file, seeds, tokens, values: axes(seeds, tokens, list), ground: tokens.get("bg") });
  }

  let tooClose = false;
  for (let first = 0; first < directions.length; first += 1) {
    for (let second = first + 1; second < directions.length; second += 1) {
      const values = [directions[first], directions[second]];
      const same = sharedAxes(values[0], values[1]);
      if (same.length < 4) continue;
      process.stderr.write(
        `${SCRIPT}: ${directions[first].file} and ${directions[second].file} are too close — they share ${same.join(", ")} ` +
          `(${same.length} of ${AXES.length} axes); a direction has to differ on at least two\n`,
      );
      tooClose = true;
    }
  }
  if (tooClose) {
    process.stderr.write(`${SCRIPT}: nothing written\n`);
    return 1;
  }

  const copy = briefCopy(brief, { action, locale: directions[0].seeds.locales[0] });
  // AC6: a label the run invented is announced, once, with the label it used — never quietly shown as if it were chosen.
  if (copy.actionSource === "fallback") {
    process.stderr.write(
      `notice: no --action and no 'Primary action' heading in ${content} — the button reads "${copy.action}" ` +
        `(the fallback label for locale ${copy.actionLocale})\n`,
    );
  }
  const html = page(directions, copy, { previewFonts });
  if (out === null) {
    process.stdout.write(html);
    return 0;
  }

  const refused = outProblem(out, [...files, content]);
  if (refused) {
    process.stderr.write(`${SCRIPT}: ${refused}\n`);
    return 2;
  }
  try {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, html);
  } catch (error) {
    process.stderr.write(`${SCRIPT}: cannot write ${out} — ${error.message}\n`);
    return 2;
  }
  process.stdout.write(`${SCRIPT}: wrote ${out} — ${directions.length} directions\n`);
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = main();
