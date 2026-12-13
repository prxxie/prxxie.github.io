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
 * The pairs to check, each with its floor. `accent-fg` and `accent2-fg` sit on their fills (the second only when a
 * page declares the accent roles at all, US-DSN-019 — a pair whose role is absent is skipped); every text role is
 * read on every ground a control sits on; a boundary role — the focus ring, the control edge — owes the 3:1 of non-text content, and the
 * decorative `--line` owes nothing, so it is in no pair at all (US-DSN-014 AC3). The generator checks the same list in
 * `design-tokens.mjs` `PAIRS`, and a test holds the two to each other (US-DSN-012 AC8).
 */
export const ROLE_PAIRS = [
  ["accent-fg", "accent-fill"],
  ["accent2-fg", "accent2-fill"],
  ...["fg", "muted", "accent", "accent-text", "danger", "success", "warning", "accent2-text", "info", "idle"]
    .flatMap((fg) => ["bg", "panel", "accent-soft", "accent2-soft"].map((bg) => [fg, bg])),
  ...["focus", "edge"].flatMap((fg) => ["bg", "panel", "accent-soft", "accent2-soft"].map((bg) => [fg, bg, AA_LARGE])),
];

/** A `color(display-p3 r g b)` value: three plain numbers, each `0 … 1` (US-DSN-031 AC2) — the only wide form read. */
const P3_VALUE = /^color\(\s*display-p3\s+(\d*\.?\d+)\s+(\d*\.?\d+)\s+(\d*\.?\d+)\s*\)$/i;
const p3Value = (value) => {
  const match = P3_VALUE.exec(value);
  if (!match) return null;
  const components = match.slice(1).map(Number);
  return components.every((component) => component >= 0 && component <= 1) ? { colorSpace: "display-p3", components } : null;
};

/** Every `--name: #rrggbb` or `--name: color(display-p3 r g b)` in a css block. */
export function tokens(css) {
  const out = {};
  for (const match of css.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-f]{6}\b|color\(\s*display-p3\s+\d*\.?\d+\s+\d*\.?\d+\s+\d*\.?\d+\s*\))/gi)) {
    const name = match[1].toLowerCase();
    const wide = p3Value(match[2]);
    if (match[2].startsWith("#")) out[name] = match[2].toLowerCase();
    else if (wide) out[name] = wide;
  }
  return out;
}

/**
 * Every `:root { … }` block with the `@media` condition enclosing it (`""` when unconditional), in source order.
 * `@media` blocks are brace-matched, so a block written before the base `:root` is classified by its own header.
 */
function rootBlocks(source) {
  const mediaSpans = [];
  for (const match of source.matchAll(/@media\s*([^{]+)\{/g)) {
    let depth = 1;
    let index = match.index + match[0].length;
    for (; index < source.length && depth > 0; index += 1) {
      if (source[index] === "{") depth += 1;
      else if (source[index] === "}") depth -= 1;
    }
    mediaSpans.push({ from: match.index, to: index, condition: match[1].trim() });
  }
  return [...source.matchAll(/:root\s*\{([^}]*)\}/g)].map((match) => ({
    css: match[1],
    condition: mediaSpans.find((span) => match.index >= span.from && match.index < span.to)?.condition ?? "",
  }));
}

/** A colour this script cannot measure: 3/4/8-digit hex, a function colour, or transparent/currentColor. */
const COLORISH = /^(#[0-9a-f]{3,4}(?:[0-9a-f]{2})?|rgba?\(|hsla?\(|hwb\(|oklch\(|oklab\(|lab\(|lch\(|color\(|transparent$|currentcolor$)/i;

/**
 * Declarations in a token block whose colour cannot be measured, so the pair count would lie. A well-formed
 * `color(display-p3 r g b)` inside a `color-gamut: p3` block is measured (US-DSN-031 AC2); anywhere else, and every
 * other `color(…)` form, is reported with the hint that names what was wrong with it.
 */
export function unsupported(source) {
  const out = [];
  const clean = source.replace(/<!--[\s\S]*?-->/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
  for (const block of rootBlocks(clean)) {
    const inP3 = /color-gamut\s*:\s*p3\b/i.test(block.condition);
    for (const declaration of block.css.matchAll(/--([a-z0-9-]+)\s*:\s*([^;{}]+)/gi)) {
      const value = declaration[2].trim().replace(/\s*!important\s*$/i, "");
      if (/^#[0-9a-f]{6}$/i.test(value)) continue;
      if (p3Value(value) && inP3) continue;
      let hint;
      if (p3Value(value)) hint = "a display-p3 token belongs in an @media (color-gamut: p3) block";
      else if (/^color\(/i.test(value)) hint = "use color(display-p3 r g b) with three numbers from 0 to 1";
      else if (/^#[0-9a-f]{3,8}$/i.test(value) || COLORISH.test(value)) hint = "use opaque #rrggbb";
      else continue;
      out.push({ name: `--${declaration[1].toLowerCase()}`, value, hint });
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
 * The views a page holds: one per scheme, and — when the file writes a `color-gamut: p3` block — one per scheme on
 * the wide side (US-DSN-031 AC3), keyed `light`/`dark` and `light p3`/`dark p3`. A view's tokens are the declarations
 * of every block whose condition holds in it, applied base first and then the `@media` blocks in source order, the
 * later winning — so a dark block written after a P3 block puts its fallback over the P3 colour in the dark view.
 * The unconditional `:root` is the ground-default mode: a `@media (prefers-color-scheme: light)` block then holds
 * the other mode's tokens, so a dark-default page yields both (US-DSN-012 AC3), and a file with no `color-gamut`
 * block yields exactly what it yielded before.
 */
export function schemes(page) {
  const source = cssOf(page);
  const blocks = rootBlocks(source).map((block) => ({
    css: block.css,
    scheme: /prefers-color-scheme\s*:\s*(light|dark)/i.exec(block.condition)?.[1]?.toLowerCase() ?? null,
    gamut: /color-gamut\s*:\s*(p3|srgb)/i.exec(block.condition)?.[1]?.toLowerCase() ?? null,
  }));
  const base = blocks.filter((block) => !block.scheme && !block.gamut);
  if (!base.length) return null;
  const hasLight = blocks.some((block) => block.scheme === "light");
  const hasDark = blocks.some((block) => block.scheme === "dark");
  const view = (scheme, gamut) =>
    Object.assign(
      {},
      ...base.map((block) => tokens(block.css)),
      ...blocks
        .filter((block) => (block.scheme || block.gamut) && (!block.scheme || block.scheme === scheme) && (!block.gamut || block.gamut === gamut))
        .map((block) => tokens(block.css)),
    );
  const out = { light: view("light", "srgb"), dark: hasLight || hasDark ? view("dark", "srgb") : null };
  const p3For = (scheme) => blocks.some((block) => block.gamut === "p3" && (!block.scheme || block.scheme === scheme));
  if (p3For("light")) out["light p3"] = view("light", "p3");
  if (out.dark && p3For("dark")) out["dark p3"] = view("dark", "p3");
  return out;
}

const linear = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
/** A unit component linearised with the same curve: display-p3 shares the sRGB transfer function (US-DSN-020). */
const linearUnit = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/**
 * Relative luminance of a colour: a `#rrggbb` through its sRGB channels, or a display-p3 colour
 * `{ colorSpace: "display-p3", components: [r, g, b] }` (the DTCG `$value` shape) through CIE Y — the Y row of
 * the display-p3 → XYZ D65 matrix, which sums to 1, so white is `Y = 1` in either gamut (US-DSN-020 AC9). The
 * sRGB path and its constants are untouched, so two hex arguments measure exactly what they measured before.
 */
export function luminance(colour) {
  if (colour !== null && typeof colour === "object") {
    if (colour.colorSpace !== "display-p3" || !Array.isArray(colour.components) || colour.components.length !== 3) {
      throw new Error(`luminance takes a #rrggbb or a display-p3 colour, got ${JSON.stringify(colour)}`);
    }
    const [r, g, b] = colour.components.map(linearUnit);
    return 0.2289746 * r + 0.6917385 * g + 0.0792869 * b;
  }
  const n = parseInt(colour.slice(1), 16);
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
  // The data colours (US-DSN-022): every series colour and the three ramp ends a chart draws from owe 3:1 on the
  // two grounds a chart sits on — `DATA_FLOOR` in the generator, which `dataPairs` there mirrors pair for pair.
  if (block.bg && block.panel) {
    for (const name of Object.keys(block).sort()) {
      if (!/^data-\d+$/.test(name) && name !== "seq-9" && name !== "div-1" && name !== "div-11") continue;
      out.push([name, "bg", 3], [name, "panel", 3]);
    }
  }
  return out;
}

/**
 * Every pair in every view it finds, sRGB rows first and then the scheme's `p3` rows (US-DSN-031 AC3). `min`
 * overrides each pair's own floor, which is what the `--min` flag does. A `p3` row exists only for a pair with a
 * display-p3 member in that view: the pair is already proven on its fallback, which the sRGB rows above it carry.
 */
export function check(source, min = null) {
  const parsed = schemes(source);
  if (!parsed) return null;
  const rows = [];
  const isWide = (value) => value !== null && typeof value === "object";
  for (const [scheme, block] of Object.entries(parsed)) {
    if (!block) continue;
    const gamut = scheme.endsWith(" p3") ? "p3" : "srgb";
    const name = gamut === "p3" ? scheme.slice(0, -3) : scheme;
    for (const [a, b, floor] of pairs(block)) {
      if (gamut === "p3" && !isWide(block[a]) && !isWide(block[b])) continue;
      const r = ratio(block[a], block[b]);
      const need = min ?? floor;
      rows.push({ scheme: name, gamut, fg: a, bg: b, ratio: r, min: need, ok: r >= need });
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
      process.stderr.write(`check-contrast: ${item.name} is ${item.value} — unsupported colour; ${item.hint ?? "use opaque #rrggbb"}\n`);
    }
    process.exit(2);
  }
  const rows = check(source, min);
  if (!rows || !rows.length) {
    process.stderr.write(`check-contrast: no token block in ${file} (a :root with --name: #rrggbb pairs)\n`);
    process.exit(2);
  }
  for (const row of rows) {
    process.stdout.write(`${row.ok ? "ok  " : "FAIL"} ${row.scheme.padEnd(5)}${row.gamut === "p3" ? " p3" : ""} ${row.fg} on ${row.bg} — ${row.ratio.toFixed(2)}\n`);
  }
  const bad = fail(rows);
  if (bad.length) {
    const floors = [...new Set(bad.map((row) => row.min))].sort((a, b) => a - b);
    process.stderr.write(`check-contrast: ${bad.length} pair(s) below ${floors.map((floor) => `${floor}:1`).join(", ")}\n`);
  }
  process.exit(bad.length ? 1 : 0);
}
