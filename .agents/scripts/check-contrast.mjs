#!/usr/bin/env node
// Check the contrast of a token block: each `--x` paired with the `--x-bg` it is drawn on, every text role on every
// ground a control sits on, and the focus ring and the control edge at the 3:1 a boundary owes. The decorative `--line`
// is not a pair (US-DSN-014). Reads a CSS file or an HTML page: the unconditional `:root` is one mode and a
// `prefers-color-scheme` block holds the other, whichever way round the record writes them (US-DSN-012 AC3). Node
// standard library only.
import fs from "node:fs";
import process from "node:process";

import { isMain } from "./is-main.mjs";

export const AA_TEXT = 4.5;
export const AA_LARGE = 3;
/**
 * The pairs to check, each with its floor. `accent-fg` sits on the fill; every text role is read on every ground a
 * control sits on; a boundary role — the focus ring, the control edge — owes the 3:1 of non-text content, and the
 * decorative `--line` owes nothing, so it is in no pair at all (US-DSN-014 AC3). The generator checks the same list in
 * `design-tokens.mjs` `PAIRS`, and a test holds the two to each other (US-DSN-012 AC8).
 */
export const ROLE_PAIRS = [
  ["accent-fg", "accent-fill"],
  ...["fg", "muted", "accent", "accent-text", "danger", "success", "warning"]
    .flatMap((fg) => ["bg", "panel", "accent-soft"].map((bg) => [fg, bg])),
  ...["focus", "edge"].flatMap((fg) => ["bg", "panel", "accent-soft"].map((bg) => [fg, bg, AA_LARGE])),
];

/** Every `--name: #rrggbb` in a css block. */
export function tokens(css) {
  return Object.fromEntries([...css.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-f]{6})\b/gi)].map(m => [m[1].toLowerCase(), m[2].toLowerCase()]));
}

/** A colour this script cannot measure: 3/4/8-digit hex, a function colour, or transparent/currentColor. */
const COLORISH = /^(#[0-9a-f]{3,4}(?:[0-9a-f]{2})?|rgba?\(|hsla?\(|oklch\(|oklab\(|lab\(|lch\(|transparent$|currentcolor$)/i;

/** Declarations in a token block whose colour is not an opaque `#rrggbb`, so the pair count would lie. */
export function unsupported(source) {
  const out = [];
  const clean = source.replace(/<!--[\s\S]*?-->/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
  for (const match of clean.matchAll(/:root\s*\{([\s\S]*?)\}/g)) {
    for (const declaration of match[1].matchAll(/--([a-z0-9-]+)\s*:\s*([^;{}]+)/gi)) {
      const value = declaration[2].trim().replace(/\s*!important\s*$/i, "");
      if (/^#[0-9a-f]{6}$/i.test(value)) continue;
      if (/^#[0-9a-f]{3,8}$/i.test(value) || COLORISH.test(value)) {
        out.push({ name: `--${declaration[1].toLowerCase()}`, value });
      }
    }
  }
  return out;
}

/**
 * The CSS a source holds, without comments: an HTML page contributes only its `<style>` contents, so prose or a script
 * that names `@media` is not read as a block, and a brace inside a comment does not close one.
 */
function cssOf(source) {
  const styles = [...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]);
  const css = styles.length ? styles.join("\n") : source;
  return css.replace(/<!--[\s\S]*?-->/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
}

/**
 * The source without its `@media` blocks — the unconditional rules, with each block's braces counted out so a block that
 * comes before the base `:root` (a light-default page written the other way round) is not read as the base one.
 */
function withoutMedia(source) {
  let out = "";
  let at = 0;
  for (;;) {
    const start = source.indexOf("@media", at);
    if (start === -1) return out + source.slice(at);
    out += source.slice(at, start);
    let depth = 0;
    let index = source.indexOf("{", start);
    if (index === -1) return out;
    for (; index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      else if (source[index] === "}") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    at = index + 1;
  }
}

/**
 * The light block, and the dark block when the file has one. The unconditional `:root` is the ground-default mode: a
 * `@media (prefers-color-scheme: light)` block then holds the other mode's tokens, so a dark-default page yields both
 * (US-DSN-012 AC3).
 */
export function schemes(page) {
  const source = cssOf(page);
  const base = withoutMedia(source).match(/:root\s*\{([\s\S]*?)\}/);
  if (!base) return null;
  const media = (mode) =>
    source.match(new RegExp(`prefers-color-scheme:\\s*${mode}\\s*\\)\\s*\\{\\s*:root\\s*\\{([\\s\\S]*?)\\}\\s*\\}`));
  const light = media("light");
  const dark = media("dark");
  const defaulted = tokens(base[1]);
  const merged = (match) => ({ ...defaulted, ...tokens(match[1]) });
  if (light) return { light: merged(light), dark: dark ? merged(dark) : defaulted };
  return { light: defaulted, dark: dark ? merged(dark) : null };
}

const linear = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16 & 255, n >> 8 & 255, n & 255].map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every pair to check with its floor: a declared role, or a stem whose `-bg` exists. */
export function pairs(block) {
  const out = ROLE_PAIRS.filter(([a, b]) => block[a] && block[b]).map(([a, b, min]) => [a, b, min ?? AA_TEXT]);
  for (const name of Object.keys(block).sort()) {
    if (!name.endsWith("-bg")) continue;
    const stem = name.slice(0, -3);
    if (/^(bg|code|accent)$/.test(stem) || !block[stem]) continue;
    if (!out.some(([a, b]) => a === stem && b === name)) out.push([stem, name, AA_TEXT]);
  }
  return out;
}

/** Every pair in every scheme it finds. `min` overrides each pair's own floor, which is what the `--min` flag does. */
export function check(source, min = null) {
  const parsed = schemes(source);
  if (!parsed) return null;
  const rows = [];
  for (const [scheme, block] of Object.entries(parsed)) {
    if (!block) continue;
    for (const [a, b, floor] of pairs(block)) {
      const r = ratio(block[a], block[b]);
      const need = min ?? floor;
      rows.push({ scheme, fg: a, bg: b, ratio: r, min: need, ok: r >= need });
    }
  }
  return rows;
}

const fail = rows => rows.filter(row => !row.ok);

if (process.argv[1] && isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const file = args.find(arg => !arg.startsWith("-"));
  const minFlag = args.indexOf("--min");
  // No `--min`: each pair uses its own floor, which is 3:1 for a ground a control sits on (US-DSN-012 AC8).
  const min = minFlag >= 0 ? Number(args[minFlag + 1]) : null;
  if (!file || (minFlag >= 0 && !Number.isFinite(min))) {
    process.stderr.write("usage: check-contrast.mjs <file.css|file.html> [--min 4.5]\n");
    process.exit(2);
  }
  let source;
  try { source = fs.readFileSync(file, "utf8"); }
  catch { process.stderr.write(`check-contrast: cannot read ${file}\n`); process.exit(2); }
  const unsupportedColours = unsupported(source);
  if (unsupportedColours.length) {
    for (const item of unsupportedColours) {
      process.stderr.write(`check-contrast: ${item.name} is ${item.value} — unsupported colour; use opaque #rrggbb\n`);
    }
    process.exit(2);
  }
  const rows = check(source, min);
  if (!rows || !rows.length) {
    process.stderr.write(`check-contrast: no token block in ${file} (a :root with --name: #rrggbb pairs)\n`);
    process.exit(2);
  }
  for (const row of rows) {
    process.stdout.write(`${row.ok ? "ok  " : "FAIL"} ${row.scheme.padEnd(5)} ${row.fg} on ${row.bg} — ${row.ratio.toFixed(2)}\n`);
  }
  const bad = fail(rows);
  if (bad.length) {
    const floors = [...new Set(bad.map((row) => row.min))].sort((a, b) => a - b);
    process.stderr.write(`check-contrast: ${bad.length} pair(s) below ${floors.map((floor) => `${floor}:1`).join(", ")}\n`);
  }
  process.exit(bad.length ? 1 : 0);
}
