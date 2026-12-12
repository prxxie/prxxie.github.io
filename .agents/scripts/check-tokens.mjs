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
const COLOUR = /(#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\s*\()/i;
/** A CSS number, exponent included: `1e3px` is one number, not `1` and `3px`. */
const NUMBER = "-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:[eE][+-]?\\d+)?";
/** The length units this gate reads, in a value and in a record's exception table alike. */
const LENGTH_UNITS = "px|rem|em|pt|vw|vh|vmin|vmax|ch|ex|cm|mm|in|pc";
/** Every length in a value, in order: `matchAll` so a second literal is never hidden behind the first. */
const LENGTH = new RegExp(`${NUMBER}(?:${LENGTH_UNITS})\\b`, "gi");
/** A text measure: `ch`, the unit a line length is written in. */
const MEASURE = new RegExp(`${NUMBER}ch\\b`, "gi");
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
  if (COLOUR.test(clean)) return [`literal colour "${value}" — use a token`];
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
export function scan(source, { file = "input", kind = file.endsWith(".css") ? "css" : "html", exceptions = new Set() } = {}) {
  const masked = maskComments(source);
  const problems = [];
  let checked = 0;
  let declared = 0;
  const add = (text, baseLine) => {
    declared += addProblems(problems, text, baseLine, { exceptions });
  };
  if (kind === "css") {
    checked += declarations(masked).length;
    add(masked, 1);
    return { problems, checked, declared };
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
      if (COLOUR.test(value)) problems.push({ line, message: `literal ${attribute} colour "${value}" — use a token` });
    }
  }
  return { problems, checked, declared };
}

function usage() {
  process.stderr.write("usage: check-tokens.mjs <file.html|file.css>\n");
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
    const { problems, checked, declared } = scan(source, { file, kind: path.extname(file).toLowerCase() === ".css" ? "css" : "html", exceptions });
    const honoured = declared ? ` (${declared} declared exception${declared === 1 ? "" : "s"} honoured)` : "";
    for (const problem of problems) process.stdout.write(`FAIL ${file}:${problem.line}: ${problem.message}\n`);
    if (problems.length) {
      process.stdout.write(`check-tokens: ${problems.length} literal value(s) in ${file}${honoured}\n`);
      process.exitCode = 1;
    } else {
      process.stdout.write(`ok   ${file}: ${checked} declaration(s), no literal colour, font or spacing value${honoured}\n`);
      process.exitCode = 0;
    }
  }
}
