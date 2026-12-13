#!/usr/bin/env node
/**
 * Fail a page that writes a design value outside its token block: a colour, a font family, a font size, or a
 * spacing/radius length. Token declarations (`--name: value`) are the exemption — that is where a literal belongs.
 *
 * A literal length is a literal wherever it hides: inside a CSS function (`min(1200px, 100%)`, `calc(… + 3px)`) and in
 * `ch`, the unit a text measure was written in before the generator had a `--measure` token (US-DSN-013 AC8). Every
 * literal in a declaration is judged on its own: one that a record declares never hides the next one, and the spacing
 * and radius rule this gate started with is never satisfied by the table.
 *
 * A record may declare such a length: one exact value per row of its `### Declared length exceptions` table, in §
 * Layout of `docs/02-reference/design-system.md`, with the reason it is there — a row without a reason, or with a cell
 * that is not one length, declares nothing. A declared value is exempt wherever it appears in the project (the table's
 * Where column is information for a reader), in the two checks AC8 added and in those alone.
 *
 * This gate covers the mechanical half of D9 ("tokens only"). It cannot judge whether a token choice is good; it can
 * prove that the page does not contain a one-off value the design record never approved.
 *
 * Exit codes: 0 = no literal values, 1 = literals found, 2 = usage/unreadable input.
 * Node standard library only (NFR-03).
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { projectRoot } from "./design-tokens.mjs";
import { isMain } from "./is-main.mjs";

const SPACING = new Set(["padding", "padding-top", "padding-right", "padding-bottom", "padding-left", "margin", "margin-top", "margin-right", "margin-bottom", "margin-left", "gap", "row-gap", "column-gap", "border-radius"]);
const KEYWORDS = /^(?:inherit|initial|unset|revert|revert-layer)$/i;
const COLOUR = /(#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|hwb|oklch|oklab|lab|lch|color)\s*\()/i;
/** A gradient function anywhere but a token declaration is a literal texture (US-DSN-021 AC7). */
const GRADIENT = /(?:^|[^\w-])(?:-[a-z]+-)?(?:repeating-)?(?:linear|radial|conic)-gradient\s*\(/i;
/** The 148 CSS Color 4 named colours (US-DSN-032): a whole word in a colour property is a literal judgement. */
const NAMED_COLOURS = new Set(("aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen").split(" "));
const NAMED = new RegExp(`\\b(?:${[...NAMED_COLOURS].join("|")})\\b`, "i");
/** System colours follow the user's forced-colours palette, so they are never a finding (US-DSN-032 § 4). */
const SYSTEM_COLOURS = new Set(["canvas", "canvastext", "linktext", "visitedtext", "activetext", "buttonface", "buttontext", "buttonborder", "field", "fieldtext", "highlight", "highlighttext", "selecteditem", "selecteditemtext", "mark", "marktext", "graytext", "accentcolor", "accentcolortext"]);
/** Properties that take a colour: only in these is a named colour a literal (US-DSN-032 § 4); every `border-…` joins `border`. */
const COLOUR_PROPERTIES = new Set(["color", "background", "background-color", "outline", "outline-color", "box-shadow", "text-shadow", "text-decoration", "text-decoration-color", "caret-color", "accent-color", "column-rule", "column-rule-color", "fill", "stroke", "stop-color", "flood-color", "lighting-color"]);
const isColourProperty = (property) => COLOUR_PROPERTIES.has(property) || property.startsWith("border-");
/** A whole attribute value that is a named colour, system colours and keywords excluded. */
const isNamedAttribute = (value) => { const v = value.trim().toLowerCase(); return NAMED_COLOURS.has(v) && !SYSTEM_COLOURS.has(v); };
/** A CSS number, exponent included: `1e3px` is one number, not `1` and `3px`. */
const NUMBER = "-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:[eE][+-]?\\d+)?";
/** The length units this gate reads, in a value and in a record's exception table alike. */
const LENGTH_UNITS = "px|rem|em|pt|vw|vh|vmin|vmax|ch|ex|cm|mm|in|pc";
/** Every length in a value, in order: `matchAll` so a second literal is never hidden behind the first. */
const LENGTH = new RegExp(`${NUMBER}(?:${LENGTH_UNITS})\\b`, "gi");
/** A text measure: `ch`, the unit a line length is written in. */
const MEASURE = new RegExp(`${NUMBER}ch\\b`, "gi");
/** The properties that carry a duration (US-DSN-026): a non-zero time literal there names a speed unchecked. */
const TIME_PROPERTIES = new Set(["transition", "transition-duration", "transition-delay", "animation", "animation-duration", "animation-delay"]);
const TIME = new RegExp(`${NUMBER}(?:ms|s)\\b`, "gi");
const zeroTime = (literal) => /^-?(?:0+(?:\\.0+)?|\\.0+)(?:ms|s)$/i.test(literal);
/** One value of the record's table: exactly one length, nothing else in the cell. */
const EXCEPTION_VALUE = new RegExp(`^${NUMBER}(?:${LENGTH_UNITS})$`, "i");

/** Replace comments with spaces, keeping newlines so line numbers stay true. */
function maskComments(source) {
  return source
    .replace(/<!--[\s\S]*?-->/g, (match) => match.replace(/[^\n]/g, " "))
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, " "));
}

function lineAt(source, index) {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) if (source[i] === "\n") line += 1;
  return line;
}

/** Every `property: value` declaration in a CSS fragment. */
export function declarations(text) {
  const out = [];
  for (const match of text.matchAll(/([-\w]+)\s*:\s*([^;{}]+)/g)) {
    out.push({ property: match[1].toLowerCase(), value: match[2].trim(), index: match.index });
  }
  return out;
}

/**
 * The lengths this project declares in its design record's `### Declared length exceptions` table, as a set of exact
 * values. A row counts only when its first cell is exactly one length in inline code and its third cell says why
 * (`| \`46ch\` | .hero-lede | a shorter measure |`); a row with no reason, or with a cell holding anything but one
 * value, declares nothing. A file outside a project has no record to read and gets the empty set, so a stylesheet on its
 * own is judged on what it says alone.
 */
export function declaredExceptions(file) {
  const root = projectRoot(file);
  if (root === null) return new Set();
  let text;
  try {
    text = fs.readFileSync(path.join(root, "docs", "02-reference", "design-system.md"), "utf8");
  } catch {
    return new Set();
  }
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const at = lines.findIndex((line) => /^###\s+Declared length exceptions\s*$/.test(line));
  if (at === -1) return new Set();
  const values = new Set();
  for (const line of lines.slice(at + 1)) {
    if (/^#{1,3}\s/.test(line)) break;
    const cells = line.trim().replace(/^\|/, "").split("|").map((cell) => cell.trim());
    if (cells.length < 3) continue;
    const value = /^`([^`]+)`$/.exec(cells[0])?.[1]?.trim() ?? "";
    const why = cells.slice(2).join(" ").trim();
    if (EXCEPTION_VALUE.test(value) && why) values.add(value);
  }
  return values;
}

/** The name of the function whose parentheses enclose `at`, or `null` when the position is not inside one. */
function enclosingFunction(text, at) {
  const open = [];
  for (let index = 0; index < at; index += 1) {
    if (text[index] === "(") open.push(index);
    else if (text[index] === ")" && open.length) open.pop();
  }
  if (!open.length) return null;
  return /([a-z][a-z-]*)\s*$/.exec(text.slice(0, open[open.length - 1]))?.[1] ?? null;
}

/** A value with its string literals blanked: `content: "min(3px)"` is text, not a design value. */
function maskStrings(text) {
  return text.replace(/(["'])(?:\\[\s\S]|(?!\1)[^\\\n])*\1/g, (match) => `"${" ".repeat(Math.max(0, match.length - 2))}"`);
}

/**
 * A value with every `var(--name[, fallback])` reference blanked and its fallback kept: the reference is a token, the
 * fallback is a value the page wrote, so `calc(var(--x) + 3px)` still holds `3px` and `var(--a, 2px)` still holds `2px`.
 * Parentheses are matched by depth, so a fallback that is itself a function stays whole.
 */
function withoutVarReferences(text) {
  const chars = [...text];
  const blank = (from, to) => {
    for (let index = from; index < to; index += 1) if (chars[index] !== "\n") chars[index] = " ";
  };
  let at = text.toLowerCase().indexOf("var(");
  while (at !== -1) {
    let depth = 0;
    let close = text.length;
    for (let index = at + 4; index < text.length; index += 1) {
      if (text[index] === "(") depth += 1;
      else if (text[index] === ")") {
        if (depth === 0) {
          close = index;
          break;
        }
        depth -= 1;
      }
    }
    let comma = -1;
    depth = 0;
    for (let index = at + 4; index < close; index += 1) {
      if (text[index] === "(") depth += 1;
      else if (text[index] === ")") depth -= 1;
      else if (text[index] === "," && depth === 0) {
        comma = index;
        break;
      }
    }
    blank(at, comma === -1 ? Math.min(close + 1, text.length) : comma);
    const next = text.toLowerCase().indexOf("var(", at + 4);
    at = next === -1 || next >= close ? -1 : next;
  }
  return chars.join("");
}

/**
 * Every finding in one declaration, in the order a reader fixes them. A colour, a family or a size is its own finding
 * and ends the declaration's list. Otherwise each literal is judged on its own: a `ch` measure, a length inside a CSS
 * function that encloses it, and — for the spacing and radius rule this gate started with — the declaration itself,
 * which the record's table never satisfies (US-DSN-013 AC8).
 */
function problemsFor(property, value, exceptions = new Set()) {
  const problems = [];
  if (property.startsWith("--")) return problems;
  const clean = maskStrings(value.replace(/url\([^)]*\)/gi, " "));
  // A gradient is tested on the masked value, before the colour test (US-DSN-021 AC7): its finding names the token
  // a finish writes, and a declaration that holds one gradient holds no second finding.
  if (GRADIENT.test(clean)) return [`literal gradient "${value}" — use var(--finish-…)`];
  if (TIME_PROPERTIES.has(property)) {
    const found = [...clean.matchAll(TIME)].map((match) => match[0]).filter((literal) => !zeroTime(literal));
    if (found.length) return found.map((literal) => `literal duration "${literal}" — use var(--dur-…)`);
  }
  if (COLOUR.test(clean)) return [`literal colour "${value}" — use a token`];
  // A named colour is judged only where a colour belongs, and on the value with var() references blanked, so
  // `var(--red)` is a token while a named fallback `var(--x, red)` stays a literal (US-DSN-032).
  if (isColourProperty(property) && NAMED.test(withoutVarReferences(clean))) return [`literal colour "${value}" — use a token`];
  if (property === "font-family" && !/^\s*var\(--f-/.test(clean) && !KEYWORDS.test(clean.trim())) {
    return [`literal font-family "${value}" — use var(--f-…)`];
  }
  if (property === "font-size" && !/^\s*var\(--fs-/.test(clean) && !/^0(?:[a-z%]+)?$/i.test(clean.trim()) && !KEYWORDS.test(clean.trim())) {
    return [`literal font-size "${value}" — use var(--fs-…)`];
  }

  const scanned = withoutVarReferences(clean);
  const reported = [];
  const covered = (index) => reported.some(([start, end]) => index >= start && index < end);
  for (const match of scanned.matchAll(MEASURE)) {
    if (exceptions.has(match[0])) continue;
    problems.push(`literal measure "${match[0]}" — use var(--measure)`);
    reported.push([match.index, match.index + match[0].length]);
  }
  for (const match of scanned.matchAll(LENGTH)) {
    if (covered(match.index)) continue;
    const name = enclosingFunction(scanned, match.index);
    if (name === null || exceptions.has(match[0])) continue;
    problems.push(`literal length "${match[0]}" inside ${name}() — use a token`);
    reported.push([match.index, match.index + match[0].length]);
  }
  if (SPACING.has(property)) {
    const outside = [...scanned.matchAll(LENGTH)].some((match) => !covered(match.index) && enclosingFunction(scanned, match.index) === null);
    if (outside) problems.push(`literal ${property} "${value}" — use var(--space-…)`);
  }
  return problems;
}

/** Add this fragment's findings to `target`, and answer how many the record's exception table kept out of it. */
function addProblems(target, text, baseLine, { exceptions = new Set(), propertyFilter = null } = {}) {
  let suppressed = 0;
  for (const { property, value, index } of declarations(text)) {
    if (propertyFilter && property !== propertyFilter) continue;
    const found = problemsFor(property, value, exceptions);
    for (const message of found) {
      target.push({ line: baseLine + (text.slice(0, index).match(/\n/g) || []).length, message });
    }
    if (exceptions.size) suppressed += Math.max(0, problemsFor(property, value, new Set()).length - found.length);
  }
  return suppressed;
}

/**
 * Scan one HTML or CSS source. Returns `{ problems: [{line, message}], checked, declared }`; `checked` counts
 * declarations examined (token declarations included, so a report is not silently empty) and `declared` counts the
 * findings a record's exception table kept out of the report.
 */
/**
 * The script gate's colour shapes (US-DSN-027 § 4): a hex in any written length, a colour function call, and a
 * `0x` literal of exactly six hex digits. The hex lookbehind keeps `&#123;` entities and the lookahead keeps
 * `#count`-heads and five/seven-digit strings out; `0x` handling lives in the lexer, which knows a trailing
 * `n` (BigInt) or an eighth digit makes it not a colour.
 */
const SCRIPT_HEX = /(?<![\w&])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
const SCRIPT_FUNCTION = /\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\s*\([^)]*\)/gi;
const GENERATED_MODULE = /^\/\/ generated from seeds [0-9a-f]{12}\b/;
const ALLOW_COMMENT = /check-tokens:\s*allow\b([^\n]*)/;

/**
 * Lex a script's literals: every string, every template text part and every `0x` number, with line numbers,
 * plus its comments (the allow exceptions read them). `${}` expressions are lexed as code, so a colour in an
 * expression is found at its own line. Regex literals are not parsed — a quote inside one can confuse the
 * scan, which the contract accepts; strings, templates and comments nest correctly.
 */
function scriptLiterals(source) {
  const entries = [];
  const comments = [];
  let checked = 0;
  let i = 0;
  let line = 1;
  const step = (count) => {
    for (let n = 0; n < count && i < source.length; n += 1, i += 1) if (source[i] === "\n") line += 1;
  };
  function lexString(quote) {
    const startLine = line;
    step(1);
    const start = i;
    while (i < source.length && source[i] !== quote && source[i] !== "\n") {
      if (source[i] === "\\") step(2);
      else step(1);
    }
    entries.push({ kind: "string", text: source.slice(start, i), line: startLine });
    checked += 1;
    if (source[i] === quote) step(1);
  }
  function lexTemplate() {
    step(1);
    let partStart = i;
    let partLine = line;
    const flush = (end) => {
      entries.push({ kind: "template", text: source.slice(partStart, end), line: partLine });
      checked += 1;
    };
    while (i < source.length) {
      const ch = source[i];
      if (ch === "\\") {
        step(2);
      } else if (ch === "`") {
        flush(i);
        step(1);
        return;
      } else if (ch === "$" && source[i + 1] === "{") {
        flush(i);
        step(2);
        lexCode(true);
        partStart = i;
        partLine = line;
      } else {
        step(1);
      }
    }
    flush(i);
  }
  function lexHexNumber() {
    const startLine = line;
    const start = i;
    step(2);
    while (i < source.length && /[0-9a-fA-F_]/.test(source[i])) step(1);
    let bigint = false;
    if (source[i] === "n") {
      bigint = true;
      step(1);
    }
    entries.push({ kind: "number", text: source.slice(start, i), line: startLine, bigint });
    checked += 1;
  }
  function lexCode(stopAtBrace) {
    let depth = 0;
    while (i < source.length) {
      const ch = source[i];
      if (ch === "\n") {
        step(1);
      } else if (ch === "/" && source[i + 1] === "/") {
        const start = i;
        const startLine = line;
        while (i < source.length && source[i] !== "\n") i += 1;
        comments.push({ line: startLine, endLine: startLine, start, end: i, text: source.slice(start, i) });
      } else if (ch === "/" && source[i + 1] === "*") {
        const start = i;
        const startLine = line;
        step(2);
        while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) step(1);
        step(2);
        comments.push({ line: startLine, endLine: line, start, end: i, text: source.slice(start, i) });
      } else if (ch === "'" || ch === '"') {
        lexString(ch);
      } else if (ch === "`") {
        lexTemplate();
      } else if (ch === "}") {
        if (stopAtBrace && depth === 0) {
          step(1);
          return;
        }
        depth -= 1;
        step(1);
      } else if (ch === "{") {
        depth += 1;
        step(1);
      } else if (ch === "0" && (source[i + 1] === "x" || source[i + 1] === "X") && !/[\w$.]/.test(source[i - 1] ?? "")) {
        lexHexNumber();
      } else {
        step(1);
      }
    }
  }
  lexCode(false);
  return { entries, comments, checked };
}

/**
 * One script body's findings and allowances, at absolute lines (`baseLine` is the body's first line in its
 * file). An allow needs a reason and sits on the literal's line or alone on the line above it; a bare
 * same-line allow keeps the finding and says why in the message.
 */
function scriptFindings(source, baseLine = 1) {
  const { entries, comments, checked } = scriptLiterals(source);
  const lineStarts = [0];
  for (let at = 0; at < source.length; at += 1) if (source[at] === "\n") lineStarts.push(at + 1);
  const allows = [];
  for (const comment of comments) {
    const match = ALLOW_COMMENT.exec(comment.text);
    if (!match) continue;
    const before = source.slice(lineStarts[comment.line - 1] ?? 0, comment.start);
    const lineEnd = lineStarts[comment.endLine] === undefined ? source.length : (lineStarts[comment.endLine] ?? source.length + 1) - 1;
    const after = source.slice(comment.end, Math.max(comment.end, lineEnd));
    allows.push({ line: comment.line, ownLine: before.trim() === "" && after.trim() === "", reason: match[1].trim() });
  }
  const findings = [];
  for (const entry of entries) {
    if (entry.kind === "number") {
      if (!entry.bigint && entry.text.slice(2).replace(/_/g, "").length === 6) findings.push({ line: entry.line, literal: entry.text });
      continue;
    }
    for (const pattern of [SCRIPT_HEX, SCRIPT_FUNCTION]) {
      for (const match of entry.text.matchAll(pattern)) {
        const extra = entry.text.slice(0, match.index).split("\n").length - 1;
        findings.push({ line: entry.line + extra, literal: match[0] });
      }
    }
  }
  const problems = [];
  const allowed = [];
  for (const finding of findings) {
    const allow = allows.find((candidate) => candidate.reason && (candidate.line === finding.line || (candidate.ownLine && candidate.line === finding.line - 1)));
    if (allow) {
      allowed.push({ line: baseLine + finding.line - 1, literal: finding.literal, reason: allow.reason });
    } else {
      const bare = allows.some((candidate) => candidate.line === finding.line && !candidate.reason);
      problems.push({
        line: baseLine + finding.line - 1,
        message: `literal colour "${finding.literal}" — use the tokens module${bare ? " (the allow comment has no reason)" : ""}`,
      });
    }
  }
  return { problems, allowed, checked };
}

const kindOfFile = (file) => {
  const ext = path.extname(file).toLowerCase();
  return ext === ".css" ? "css" : ext === ".js" || ext === ".mjs" || ext === ".ts" ? "script" : "html";
};

export function scan(source, { file = "input", kind = kindOfFile(file), exceptions = new Set() } = {}) {
  const problems = [];
  let checked = 0;
  let declared = 0;
  const allowed = [];
  if (kind === "script") {
    const found = scriptFindings(source);
    return { problems: found.problems, checked: found.checked, declared: 0, allowed: found.allowed };
  }
  const masked = maskComments(source);
  const add = (text, baseLine) => {
    declared += addProblems(problems, text, baseLine, { exceptions });
  };
  if (kind === "css") {
    checked += declarations(masked).length;
    add(masked, 1);
    return { problems, checked, declared, allowed };
  }
  for (const match of masked.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    const body = match[1];
    const start = match.index + match[0].indexOf(">") + 1;
    checked += declarations(body).length;
    add(body, lineAt(masked, start));
  }
  for (const match of masked.matchAll(/\b(style|fill|stroke|stop-color)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const attribute = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? "";
    const line = lineAt(masked, match.index);
    if (attribute === "style") {
      checked += declarations(value).length;
      add(value, line);
    } else {
      checked += 1;
      if (COLOUR.test(value) || isNamedAttribute(value)) problems.push({ line, message: `literal ${attribute} colour "${value}" — use a token` });
    }
  }
  // Inline scripts are code (US-DSN-027): classic and module bodies are lexed at HTML line numbers, while
  // data blocks (JSON, import maps) and external files are not code and are never read.
  for (const match of masked.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = match[1];
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const typeMatch = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const type = (typeMatch?.[1] ?? typeMatch?.[2] ?? "").trim().toLowerCase();
    const readable = type === "" || type === "module" || type.endsWith("/javascript") || type.endsWith("+javascript") || type.endsWith("/ecmascript");
    if (!readable) continue;
    const bodyStart = match.index + match[0].indexOf(">") + 1;
    const body = source.slice(bodyStart, bodyStart + match[2].length);
    if (GENERATED_MODULE.test(body.split("\n")[0] ?? "")) continue;
    const found = scriptFindings(body, lineAt(masked, bodyStart));
    checked += found.checked;
    problems.push(...found.problems);
    allowed.push(...found.allowed);
  }
  return { problems, checked, declared, allowed };
}

function usage() {
  process.stderr.write("usage: check-tokens.mjs <file.html|file.css|file.js|file.mjs|file.ts>\n");
}

if (isMain(import.meta.url)) {
  const file = process.argv[2];
  if (!file || file.startsWith("--")) {
    usage();
    process.exitCode = 2;
  } else if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    process.stderr.write(`check-tokens: cannot read ${file}\n`);
    process.exitCode = 2;
  } else {
    const source = fs.readFileSync(file, "utf8");
    const exceptions = declaredExceptions(file);
    const kind = kindOfFile(file);
    // The generated tokens module is the one script the gate never reads: its hexes are the tokens themselves.
    if (kind === "script" && GENERATED_MODULE.test(source.split("\n")[0] ?? "")) {
      process.stdout.write(`ok   ${file}: generated tokens module — not read\n`);
      process.exitCode = 0;
    } else {
      const { problems, checked, declared, allowed = [] } = scan(source, { file, kind, exceptions });
      const honoured = declared ? ` (${declared} declared exception${declared === 1 ? "" : "s"} honoured)` : "";
      const allowance = allowed.length ? ` (${allowed.length} allowed)` : "";
      for (const entry of allowed) process.stdout.write(`allowed ${file}:${entry.line}: ${entry.literal} — ${entry.reason}\n`);
      for (const problem of problems) process.stdout.write(`FAIL ${file}:${problem.line}: ${problem.message}\n`);
      if (problems.length) {
        process.stdout.write(`check-tokens: ${problems.length} literal value(s) in ${file}${honoured}\n`);
        process.exitCode = 1;
      } else if (kind === "script") {
        process.stdout.write(`ok   ${file}: ${checked} literal(s) read, no literal colour${allowance}${honoured}\n`);
        process.exitCode = 0;
      } else {
        process.stdout.write(`ok   ${file}: ${checked} declaration(s), no literal colour, font, spacing or duration value${honoured}${allowance}\n`);
        process.exitCode = 0;
      }
    }
  }
}
