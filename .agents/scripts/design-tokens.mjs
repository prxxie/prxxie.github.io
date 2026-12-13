#!/usr/bin/env node
/**
 * Generate a project's design tokens from the seeds recorded in a design record.
 *
 * The seeds are flat frontmatter keys (`color-brand`, `color-neutral`, `type-base`, `out-css`, …); everything else is
 * derived: twelve-step OKLCH scales, the fixed roles, a type/space/radius/shadow/motion scale, and a DTCG 2025.10 file
 * next to the CSS the page loads. The scales are built with a fixed hue per scale, a lightness target per step and a
 * bell-shaped chroma, then reduced in chroma until the colour is inside sRGB — never clipped per channel. The text
 * steps and the 3:1 structural ones are solved by moving lightness only, so contrast holds before a page exists.
 *
 * The brand colour is kept exactly where it belongs, as a filled surface (`--accent-fill`), and the role used as text
 * (`--accent`, `--accent-text`) is the solved brand step that reaches 4.5:1 on every ground it is drawn on. So the
 * generated CSS passes `check-contrast.mjs` unchanged for any brand colour, light or dark.
 *
 * The ground is a seed, not a by-product: `ground-tint` moves neutral steps 1–3 toward the neutral hue (0 is the
 * near-white ladder US-DSN-007 shipped) and `ground-default` says which mode the unconditional `:root` holds. An
 * override pins a value, so every unpinned step that reads on it is solved again — lightness only — and the run says so;
 * a pair pinned on both sides is refused rather than moved.
 *
 * Usage: node .agents/scripts/design-tokens.mjs <design-system.md> [--check]
 *   --check  write nothing; exit 1 when either output is missing or its marker is not the seeds' hash
 *
 * Exit codes: 0 = generated (or in sync), 1 = contrast or sync failure, 2 = usage or seed error.
 * Node standard library only (NFR-03). Decided in ADR-0018, generated for US-DSN-007.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { ratio } from "./check-contrast.mjs";
import { FONT_LIST, readFontList } from "./check-fonts.mjs";
import { readSeeds, seedsHash } from "./design-seeds.mjs";
import { isMain } from "./is-main.mjs";

export { readSeeds, seedsHash } from "./design-seeds.mjs";

/** Test seam: the file operations a failure path needs to be exercised, and nothing else. */
export const fileOps = {
  exists: (target) => fs.existsSync(target),
  readFile: (target) => fs.readFileSync(target, "utf8"),
  writeFile: (target, text, options) => fs.writeFileSync(target, text, options),
  rename: (from, to) => fs.renameSync(from, to),
  unlink: (target) => fs.unlinkSync(target),
};

/**
 * The roles, each an alias of one scale step. `accent-fg` is solved against `accent-fill` instead. Two of them draw a
 * boundary (US-DSN-014): `line` is decoration — a card edge, a rule, a divider, a table line — and is never solved;
 * `edge` is the boundary a person must see to find or operate a control, and owes 3:1 like the focus ring.
 */
export const ROLE_STEPS = {
  bg: ["neutral", 1],
  panel: ["neutral", 2],
  "accent-soft": ["brand", 3],
  line: ["neutral", 6],
  edge: ["neutral", 7],
  focus: ["brand", 8],
  "accent-fill": ["brand", 9],
  accent: ["brand", 11],
  muted: ["neutral", 11],
  "accent-text": ["brand", 11],
  // The accent's roles (US-DSN-019), written only when the record names a `color-accent`: `--accent2-fg` is solved
  // against `--accent2-fill` instead, as `--accent-fg` is against the brand fill.
  "accent2-soft": ["accent", 3],
  "accent2-fill": ["accent", 9],
  "accent2-text": ["accent", 11],
  fg: ["neutral", 12],
  danger: ["danger", 11],
  success: ["success", 11],
  warning: ["warning", 11],
  // The dense-data statuses (US-DSN-024), written only at `dashboard`/`web-game`: like the accent roles, every
  // reader of this table skips a role whose scale the record lacks, so a `page` record is untouched.
  info: ["info", 11],
  idle: ["idle", 11],
};

/** The roles § 4 calls text: each is read on every ground a control can sit on, not only the page. */
const TEXT_ROLES = ["fg", "muted", "accent", "accent-text", "danger", "success", "warning", "accent2-text", "info", "idle"];
/** The grounds a control sits on: the page, a panel, the brand wash and, when there is an accent, its wash. */
const CONTROL_GROUNDS = ["bg", "panel", "accent-soft", "accent2-soft"];

/**
 * Every pair § 4 checks: `accent-fg` on the fill it sits on, every text role on every control ground at 4.5:1, and
 * `--edge` and `--focus` on the same three grounds at the 3:1 a boundary owes (US-DSN-012 AC8, US-DSN-014 AC3).
 * `--line` is in neither list: it identifies no control, so it owes no contrast. `check-contrast.mjs` checks the same
 * list, and `test_focus_and_line_clear_every_ground` holds the two to each other.
 */
export const PAIRS = [
  { fg: "accent-fg", bg: "accent-fill", min: 4.5 },
  { fg: "accent2-fg", bg: "accent2-fill", min: 4.5 },
  ...TEXT_ROLES.flatMap((fg) => CONTROL_GROUNDS.map((bg) => ({ fg, bg, min: 4.5 }))),
  ...["focus", "edge"].flatMap((fg) => CONTROL_GROUNDS.map((bg) => ({ fg, bg, min: 3 }))),
];

/**
 * OKLCH lightness per step, one ladder per rhythm: light mode is a tint ladder off a near-white ground, dark mode its
 * own, not an inversion. `even` is the ladder every direction had before the rhythm became a seed, so naming it changes
 * no token (US-DSN-017 AC2); `high-key` lifts the whole set a notch, `low-key` sinks it, both monotone end to end.
 */
export const LADDERS = {
  light: {
    even: [0.99, 0.972, 0.948, 0.918, 0.884, 0.842, 0.766, 0.672, 0.56, 0.50, 0.44, 0.30],
    "high-key": [0.996, 0.986, 0.966, 0.940, 0.910, 0.872, 0.808, 0.722, 0.612, 0.542, 0.478, 0.34],
    "low-key": [0.978, 0.956, 0.928, 0.892, 0.852, 0.802, 0.716, 0.618, 0.512, 0.462, 0.412, 0.28],
  },
  dark: {
    even: [0.16, 0.20, 0.24, 0.28, 0.32, 0.40, 0.52, 0.60, 0.66, 0.72, 0.80, 0.96],
    "high-key": [0.215, 0.255, 0.295, 0.335, 0.372, 0.448, 0.560, 0.640, 0.700, 0.758, 0.830, 0.975],
    "low-key": [0.105, 0.145, 0.185, 0.225, 0.268, 0.352, 0.478, 0.562, 0.622, 0.682, 0.762, 0.935],
  },
};
/**
 * Chroma per step as a factor of the seed's own chroma: step 9 is the seed exactly in every curve, step 1 is nearly
 * neutral. `bell` is the shape every direction had before the curve became a seed, so naming it changes no token
 * (US-DSN-017 AC3); `even` keeps one chroma throughout, `vivid` carries chroma to the ends, `muted` keeps it low.
 */
export const CHROMA_CURVES = {
  bell: [0.08, 0.16, 0.30, 0.44, 0.60, 0.78, 0.92, 1.00, 1.00, 0.92, 0.72, 0.45],
  even: [1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00],
  vivid: [0.34, 0.50, 0.66, 0.78, 0.88, 0.95, 1.00, 1.00, 1.00, 1.00, 1.00, 1.00],
  muted: [0.02, 0.05, 0.11, 0.19, 0.29, 0.42, 0.58, 0.78, 1.00, 0.68, 0.44, 0.20],
};
/**
 * Hue drift per step, as a factor of `hue-shift` (US-DSN-018): index 8 (step 9) is `0` in both modes, so the seed
 * step never moves. Light mode lists its lightest step first and dark mode its lightest last, so a positive shift
 * moves the lighter steps to a larger hue angle and the darker to a smaller one in both modes.
 */
export const HUE_DRIFT = {
  light: [1, 0.85, 0.7, 0.55, 0.4, 0.28, 0.16, 0.07, 0, -0.3, -0.65, -1],
  dark: [-1, -0.85, -0.7, -0.55, -0.4, -0.28, -0.16, -0.07, 0, 0.3, 0.65, 1],
};
/** Neutral temperature: a hue and the tint it keeps on every step (none for `pure`). */
const NEUTRAL = { warm: { h: 70, c: 0.012 }, cool: { h: 258, c: 0.012 }, pure: { h: 0, c: 0 } };
/**
 * What `ground-tint` moves on neutral steps 1–3, per mode, at a full tint: a lightness step and the chroma the ground
 * adds on top of its ladder. The light ground steps come down as the tint rises, because at lightness 0.99 no hue holds
 * enough chroma to be seen — the near-white ground of every direction was that symptom (US-DSN-012 AC1) — while the
 * dark ones keep their lightness, since a near-black holds the tint already.
 */
const GROUND_TINT = {
  light: [{ l: -0.04, c: 0.06 }, { l: -0.03, c: 0.05 }, { l: -0.022, c: 0.04 }],
  dark: [{ l: 0, c: 0.06 }, { l: 0, c: 0.05 }, { l: 0, c: 0.04 }],
};
/** Fixed status hues, tinted toward the neutral hue (§ 5). */
const STATUS = { danger: 27, success: 145, warning: 80, info: 250, idle: 250 };
/** The dense-data condition (US-DSN-024): the surfaces whose tables and HUD counters the dense tokens serve. */
const denseSurface = (seeds) => seeds?.surface === "dashboard" || seeds?.surface === "web-game";
const STATUS_CHROMA = 0.15;
/** Steps solved for contrast, and the minimum each must reach against the grounds it is drawn on. */
const SOLVED = [
  ["neutral", 7, 3],
  ["brand", 8, 3],
  ["neutral", 11, 4.5],
  ["neutral", 12, 4.5],
  ["brand", 11, 4.5],
  ["accent", 11, 4.5],
  ["danger", 11, 4.5],
  ["success", 11, 4.5],
  ["warning", 11, 4.5],
  ["info", 11, 4.5],
  ["idle", 11, 4.5],
];
const DENSITY = { compact: 0.75, regular: 1, airy: 1.25 };
const SPACE_FACTORS = [0.5, 1, 1.5, 2, 3, 4, 6, 8];
/**
 * The container and the readable measure at `regular` density, before `DENSITY` scales them: 1200 px of content and 60
 * characters of body copy, the pair the kit's own landing page uses. A page writes `var(--container)` and
 * `var(--measure)` and needs neither length itself (US-DSN-013 AC8).
 */
const CONTAINER_PX = 1200;
const MEASURE_CH = 60;
/** The floor `--space-1` may not go under: below two pixels a gap is a rendering artefact, not a step. */
const MIN_SPACE_PX = 2;
const RADIUS_FACTORS = [1, 1.5, 2.5];
const DURATION_FACTORS = [1, 1.5, 2];
/** The web-game juice class (US-DSN-026): the same motion base at 3×, 4.5× and 6× — above the web budget. */
const JUICE_FACTORS = [3, 4.5, 6];
/** The shadow ink at a full tint (`shadow-tint: 1`), in OKLCH at the brand hue; `0` is the black shadow (US-DSN-018). */
export const SHADOW_INK = { l: 0.25, c: 0.09 };
const SHADOW_SET = {
  soft: [
    { y: 1, blur: 2, spread: 0, alpha: 0.06 },
    { y: 2, blur: 6, spread: 0, alpha: 0.08 },
    { y: 8, blur: 24, spread: -4, alpha: 0.12 },
  ],
  layered: [
    { y: 1, blur: 1, spread: 0, alpha: 0.1 },
    { y: 4, blur: 10, spread: -2, alpha: 0.14 },
    { y: 16, blur: 40, spread: -8, alpha: 0.2 },
  ],
};
/** The generic a family falls back to, from its `fonts-vi.csv` category (US-DSN-009 § 5); a role's own generic when
 *  the list does not hold the family. */
const CATEGORY_GENERIC = { serif: "serif", "sans-serif": "sans-serif", monospace: "monospace", handwriting: "cursive", display: "sans-serif" };
const ROLE_GENERIC = { display: "sans-serif", body: "sans-serif", mono: "monospace" };
let fontList = null;
/** The generated font list, read once per run: generating 200 seed sets must not read the CSV 200 times. */
function fontListState() {
  if (fontList === null) fontList = readFontList();
  return fontList;
}
const familyList = () => fontListState().list;
/**
 * What is wrong with the `fonts-vi.csv` beside this script, if anything. The CLI refuses to generate from a list it
 * cannot read, rather than silently falling every family back to its role's generic (US-DSN-009 § 5).
 */
export function fontListProblems() {
  return fontListState().problems;
}
const genericFor = (role, family) => CATEGORY_GENERIC[familyList().get(String(family).toLowerCase())?.category] ?? ROLE_GENERIC[role];
/** Families and system keywords never quoted in a `font-family` value. */
const UNQUOTED = new Set(["serif", "sans-serif", "monospace", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded", "cursive", "fantasy"]);
const SCRIPT = "node .agents/scripts/design-tokens.mjs";
const MARKER = (hash) => `generated from seeds ${hash}`;
const MARKER_RE = /generated from seeds ([0-9a-f]{12})/;
const HEX = /^#[0-9a-f]{6}$/i;

// ---------------------------------------------------------------------------------------------------------------
// Colour: OKLab and OKLCH after Björn Ottosson's published matrices; WCAG luminance and ratio come from the gate.
// ---------------------------------------------------------------------------------------------------------------

const IN_GAMUT = 1e-6;
const toLinear = (channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
const toSrgb = (channel) => (channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055);

/** The unclamped linear-sRGB channels of an OKLCH colour: outside 0–1 means outside the sRGB gamut. */
export function linearChannels(l, c, h) {
  const radians = (h * Math.PI) / 180;
  const a = c * Math.cos(radians);
  const b = c * Math.sin(radians);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

function inGamut(l, c, h) {
  return linearChannels(l, c, h).every((channel) => channel >= -IN_GAMUT && channel <= 1 + IN_GAMUT);
}

/** The chroma this hue can hold at this lightness: bisected down, so a channel is never clipped. */
function reduceChroma(l, c, h) {
  if (inGamut(l, c, h)) return c;
  let low = 0;
  let high = c;
  for (let i = 0; i < 26; i += 1) {
    const mid = (low + high) / 2;
    if (inGamut(l, mid, h)) low = mid;
    else high = mid;
  }
  return low;
}

/** `#rrggbb` for an OKLCH colour: chroma reduced into gamut, then rounded to the 8-bit channel. */
export function hexFromOklch(l, c, h) {
  const channels = linearChannels(l, reduceChroma(l, c, h), h);
  return `#${channels
    .map((channel) => Math.round(toSrgb(Math.min(1, Math.max(0, channel))) * 255))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** The OKLCH of a `#rrggbb` colour. */
export function hexToOklch(hex) {
  const value = parseInt(hex.slice(1), 16);
  const [r, g, b] = [value >> 16 & 255, value >> 8 & 255, value & 255].map((channel) => toLinear(channel / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const axisB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: lightness, c: Math.hypot(a, axisB), h: ((Math.atan2(axisB, a) * 180) / Math.PI + 360) % 360 };
}

/**
 * ΔE_ok: the Euclidean distance between two `#rrggbb` colours in OKLab — the unit a "near this generated default" tell
 * is measured in (US-DSN-009). 0 is the same colour; 0.02 is a step a reader cannot tell apart at a glance. Anything
 * that is not a `#rrggbb` is refused, so a tell can never be measured against a value it could not read.
 */
/** The OKLab coordinates of a colour given as linear sRGB channels (the LMS half of `hexToOklch`). */
function oklabOfLinear([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** A colour as linear sRGB: a hex through its OKLCH ask, a display-p3 colour through the inverse matrix. */
function linearSrgbOf(colour) {
  if (typeof colour === "string") {
    const { l, c, h } = hexToOklch(colour);
    return linearChannels(l, c, h);
  }
  const [r, g, b] = colour.components.map(toLinear);
  return P3_TO_SRGB.map((row) => row[0] * r + row[1] * g + row[2] * b);
}

/**
 * ΔE_ok between two colours, each a `#rrggbb` or a display-p3 colour (US-DSN-020 § 4): what the P3 side of a
 * data pair is apart by. `deltaEok` above keeps refusing anything but two hex colours.
 */
export function deltaEokWide(a, b) {
  const takes = (x) => (typeof x === "string" ? HEX.test(x) : Boolean(x && x.colorSpace === "display-p3" && Array.isArray(x.components) && x.components.length === 3));
  if (!takes(a) || !takes(b)) throw new Error("deltaEokWide takes #rrggbb or display-p3 colours");
  return labDistance(oklabOfLinear(linearSrgbOf(a)), oklabOfLinear(linearSrgbOf(b)));
}

export function deltaEok(a, b) {
  if (!HEX.test(String(a)) || !HEX.test(String(b))) throw new Error(`deltaEok takes two #rrggbb colours, got ${a} and ${b}`);
  const lab = (hex) => {
    const { l, c, h } = hexToOklch(hex);
    const radians = (h * Math.PI) / 180;
    return [l, c * Math.cos(radians), c * Math.sin(radians)];
  };
  const [first, second] = [lab(a), lab(b)];
  return Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);
}

/**
 * A colour carried through generation: the OKLCH it was built from, the chroma it could keep (`c`, reduced into
 * sRGB), the chroma it was asked for (`want`, before that reduction — the wide-gamut pass reads it, US-DSN-020),
 * and its hex. The sRGB path reads `c` exactly as before, so carrying `want` changes no sRGB byte.
 */
const fromOklch = (l, c, h) => {
  const chroma = reduceChroma(l, c, h);
  return { l, c: chroma, h, hex: hexFromOklch(l, chroma, h), want: c };
};
const fromHex = (hex) => {
  const oklch = hexToOklch(hex);
  return { ...oklch, want: oklch.c, hex: hex.toLowerCase() };
};

// ---------------------------------------------------------------------------------------------------------------
// Wide gamut (US-DSN-020): the display-p3 twin of a colour the sRGB reduction had to shrink. The same OKLCH hue
// and lightness with the requested chroma reduced into display-p3 instead (both D65, no adaptation needed): more
// chroma where the screen can show it, the sRGB hex kept as the fallback of every P3 token.

const SRGB_TO_P3 = [
  [0.8224621, 0.177538, 0],
  [0.0331941, 0.9668058, 0],
  [0.0170827, 0.0723974, 0.9105199],
];
const P3_TO_SRGB = [
  [1.22494, -0.2249401, 0],
  [-0.0420568, 1.0420569, 0],
  [-0.0196377, -0.078636, 1.0982736],
];

/** The unclamped linear display-p3 channels of an OKLCH colour: linear sRGB through the matrix above. */
export function linearP3Channels(l, c, h) {
  const [r, g, b] = linearChannels(l, c, h);
  return SRGB_TO_P3.map((row) => row[0] * r + row[1] * g + row[2] * b);
}

function inP3Gamut(l, c, h) {
  return linearP3Channels(l, c, h).every((channel) => channel >= -IN_GAMUT && channel <= 1 + IN_GAMUT);
}

/** The chroma this hue can hold at this lightness in display-p3: the same bisection as `reduceChroma`. */
function reduceChromaP3(l, c, h) {
  if (inP3Gamut(l, c, h)) return c;
  let low = 0;
  let high = c;
  for (let i = 0; i < 26; i += 1) {
    const mid = (low + high) / 2;
    if (inP3Gamut(l, mid, h)) low = mid;
    else high = mid;
  }
  return low;
}

/**
 * The display-p3 colour of an OKLCH ask: `{ l, c, h, components, hex }` where `c` is the chroma kept in
 * display-p3, `components` are the unit display-p3 channels printed as `Number(value.toFixed(6))` — the exact
 * numbers the CSS and the DTCG file hold — and `hex` is the sRGB fallback of the same ask.
 */
export function p3FromOklch(l, c, h) {
  const chroma = reduceChromaP3(l, c, h);
  const components = linearP3Channels(l, chroma, h).map((channel) => Number(toSrgb(Math.min(1, Math.max(0, channel))).toFixed(6)));
  return { colorSpace: "display-p3", l, c: chroma, h, components, hex: hexFromOklch(l, chroma, h) };
}

// ---------------------------------------------------------------------------------------------------------------
// Data colours (US-DSN-022): the colours a chart is drawn in, derived from the final grounds after every override
// has been re-solved — a pinned ground is the ground they are measured on. Three families: `data` categorical
// series colours searched for separation, `seq` a single-hue sequential ramp, and `div` a diverging ramp whose
// two arms are chosen apart. Written only when `data-series` is above `0`; never overridable, never a role.

/** The floor every data colour owes on each ground a chart sits on: WCAG 2.x SC 1.4.11 for a mark carrying meaning. */
export const DATA_FLOOR = 3;
/** How far apart two series must be on the colours as written — five times the 0.02 glance step `deltaEok` names. */
export const DATA_MIN_DELTA = 0.1;
/** The same separation after a colour-vision deficiency is simulated: 2.5 times the glance step. */
export const DATA_MIN_DELTA_VISION = 0.05;
/** How far apart neighbouring ramp steps, and the ramp ends from the ground, must be in ΔE_ok. */
export const RAMP_MIN_STEP = 0.04;

const VISION_KINDS = ["protanopia", "deuteranopia", "tritanopia"];
/** Machado, Oliveira and Fernandes (2009), severity 1.0: rows of linear `[r g b]`, each summing to 1. */
const VISION_MATRICES = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

/**
 * A colour as a deficient eye sees it (US-DSN-022): decode the 8-bit channels with the sRGB transfer function,
 * multiply by the Machado 2009 severity-1.0 matrix, clamp to `0 … 1`, encode and round — stdlib arithmetic only.
 */
export function simulateVision(hex, kind) {
  const matrix = VISION_MATRICES[kind];
  if (!matrix) throw new Error(`simulateVision takes one of ${VISION_KINDS.join(", ")}, got ${kind}`);
  const value = parseInt(hex.slice(1), 16);
  const linear = [value >> 16 & 255, value >> 8 & 255, value & 255].map((channel) => toLinear(channel / 255));
  const seen = matrix.map((row) => Math.min(1, Math.max(0, row[0] * linear[0] + row[1] * linear[1] + row[2] * linear[2])));
  return `#${seen.map((channel) => Math.round(toSrgb(channel) * 255).toString(16).padStart(2, "0")).join("")}`;
}

const oklabOf = (hex) => {
  const { l, c, h } = hexToOklch(hex);
  const radians = (h * Math.PI) / 180;
  return [l, c * Math.cos(radians), c * Math.sin(radians)];
};
const labDistance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** A colour with its OKLab coordinates as written and as each deficiency sees it, computed once per candidate. */
const enriched = (hex) => ({ hex, lab: oklabOf(hex), vision: VISION_KINDS.map((kind) => oklabOf(simulateVision(hex, kind))) });
/** The naming floor a pair leaves the data families when its separation is read: halved normal, worst vision. */
const pairScore = (colours) => {
  let score = Infinity;
  for (let a = 0; a < colours.length; a += 1) {
    for (let b = a + 1; b < colours.length; b += 1) {
      const seen = Math.min(...VISION_KINDS.map((_, kind) => labDistance(colours[a].vision[kind], colours[b].vision[kind])));
      score = Math.min(score, labDistance(colours[a].lab, colours[b].lab) / 2, seen);
    }
  }
  return score;
};

/** The pairs the data families owe, in the shape `check-contrast.mjs` derives from a block (US-DSN-022 AC8). */
export function dataPairs(count) {
  if (!count || count < 1) return [];
  const names = [...Array(count).keys()].map((index) => `data-${index + 1}`).concat(["seq-9", "div-1", "div-11"]);
  return names.flatMap((name) => [
    [name, "bg", DATA_FLOOR],
    [name, "panel", DATA_FLOOR],
  ]);
}

const DATA_PATTERNS = [[0, 1], [0.5, 1, 0], [0, 0.66, 0.33, 1], [0, 0.5, 1], [0, 1, 0.5, 0.75, 0.25]];
const DATA_CHROMAS = [0.12, 0.16];

/**
 * The lightness band a series colour may sit in: in light mode from the fixed dark end `0.32` up to the lightest
 * achromatic lightness (0.004 steps) still holding 3.15:1 on both grounds — the margin bands in, the floor is 3:1 —
 * and in dark mode mirrored about `0.88`. A pinned ground can leave the band empty; the search then reports it.
 */
function dataBand(mode, bgHex, panelHex) {
  const holds = (lightness) => {
    const grey = hexFromOklch(lightness, 0, 0);
    return ratio(grey, bgHex) >= 3.15 && ratio(grey, panelHex) >= 3.15;
  };
  if (mode === "light") {
    for (let lightness = 1; lightness >= 0; lightness -= 0.004) if (holds(lightness)) return [0.32, lightness];
    return [0.32, 1];
  }
  for (let lightness = 0; lightness <= 1; lightness += 0.004) if (holds(lightness)) return [lightness, 0.88];
  return [0, 0.88];
}

/**
 * The categorical set for one mode: 5 lightness patterns × 24 hue origins (15° steps from the brand hue) × 2
 * chromas — 240 candidates, the first with the greatest separation score among those whose every colour clears
 * `DATA_FLOOR` on both grounds. Chroma is fixed per candidate and does not follow `color-chroma`: a data palette
 * with no chroma cannot be told apart. `first` is kept so a band with no passing candidate still names its misses.
 */
function categoricalSet(mode, count, brandHue, bgHex, panelHex) {
  const [lo, hi] = dataBand(mode, bgHex, panelHex);
  let best = null;
  let first = null;
  for (const pattern of DATA_PATTERNS) {
    for (let origin = 0; origin < 360; origin += 15) {
      for (const chroma of DATA_CHROMAS) {
        const colours = [...Array(count).keys()].map((index) => {
          const colour = enriched(hexFromOklch(lo + (hi - lo) * pattern[index % pattern.length], chroma, normHue(brandHue + origin + (index * 360) / count)));
          colour.want = chroma; // the chroma the search asked for, before sRGB reduced it — the P3 pass reads it (US-DSN-020)
          return colour;
        });
        if (!first) first = colours;
        if (!colours.every((colour) => ratio(colour.hex, bgHex) >= DATA_FLOOR && ratio(colour.hex, panelHex) >= DATA_FLOOR)) continue;
        const score = pairScore(colours);
        if (!best || score > best.score) best = { colours, score };
      }
    }
  }
  return { best: best ? best.colours : null, score: best ? best.score : -Infinity, first };
}

/** The sequential ramp: the brand hue, chroma toward the ramp's far end, lightness off the final `--bg` toward its end. */
function sequentialRamp(mode, brandHue, brandChroma, bgHex) {
  const ground = hexToOklch(bgHex).l;
  const from = mode === "light" ? ground - 0.05 : ground + 0.05;
  const to = mode === "light" ? 0.38 : 0.9;
  return [...Array(9).keys()].map((index) => {
    const t = index / 8;
    return hexFromOklch(from + (to - from) * t, Math.min(brandChroma, 0.16) * (0.2 + 0.8 * t), brandHue);
  });
}

/**
 * The diverging ramp: steps 1–5 in the brand hue, 7–11 in the hue opposition that stays furthest apart — the best
 * of `150 … 210°` by the categorical score, chosen because a fixed 180° folds red against cyan under a deficiency —
 * both arms interpolated linearly in lightness and chroma to the chroma-0 middle at the ground's edge.
 */
function divergingRamp(mode, brandHue, bgHex) {
  const end = mode === "light" ? 0.5 : 0.74;
  const ground = hexToOklch(bgHex).l;
  const middle = mode === "light" ? ground - 0.05 : ground + 0.05;
  let offset = 180;
  let bestScore = -Infinity;
  for (let candidate = 150; candidate <= 210; candidate += 15) {
    const score = pairScore([enriched(hexFromOklch(end, 0.14, brandHue)), enriched(hexFromOklch(end, 0.14, normHue(brandHue + candidate)))]);
    if (score > bestScore) {
      bestScore = score;
      offset = candidate;
    }
  }
  const arm = (hue, flip) =>
    [...Array(5).keys()].map((index) => {
      const t = flip ? (index + 1) / 5 : 1 - index / 5;
      return hexFromOklch(middle + (end - middle) * t, 0.14 * t, hue);
    });
  return [...arm(brandHue, false), hexFromOklch(middle, 0, brandHue), ...arm(normHue(brandHue + offset), true)];
}

/** The refusal lines a data family that missed a floor prints, one per miss (US-DSN-022 AC7). */
function dataFailures(mode, names, colours, bgHex, panelHex) {
  const failures = [];
  const line = (text) => failures.push({ mode, fg: names[0], bg: "bg", ratio: 0, min: DATA_FLOOR, overrides: [], line: text });
  colours.forEach((colour, index) => {
    for (const [ground, hex] of [["bg", bgHex], ["panel", panelHex]]) {
      const value = ratio(colour.hex, hex);
      if (value < DATA_FLOOR) line(`--${names[index]} ${value.toFixed(2)}:1 under ${DATA_FLOOR}:1 on --${ground} (${mode})`);
    }
  });
  for (let a = 0; a < colours.length; a += 1) {
    for (let b = a + 1; b < colours.length; b += 1) {
      const normal = labDistance(colours[a].lab, colours[b].lab);
      if (normal < DATA_MIN_DELTA) line(`--${names[a]} / --${names[b]} ${normal.toFixed(3)} under ${DATA_MIN_DELTA} (${mode})`);
      VISION_KINDS.forEach((kind, index) => {
        const seen = labDistance(colours[a].vision[index], colours[b].vision[index]);
        if (seen < DATA_MIN_DELTA_VISION) line(`--${names[a]} / --${names[b]} ${seen.toFixed(3)} under ${DATA_MIN_DELTA_VISION} after ${kind} (${mode})`);
      });
    }
  }
  return failures;
}

/** The refusal lines the ramps print when a step misses its step, its direction or its distance from the ground. */
function rampFailures(mode, family, hexes, bgHex) {
  const failures = [];
  const line = (text) => failures.push({ mode, fg: `${family}-1`, bg: "bg", ratio: 0, min: RAMP_MIN_STEP, overrides: [], line: text });
  const lights = hexes.map((hex) => hexToOklch(hex).l);
  for (let index = 0; index + 1 < hexes.length; index += 1) {
    const apart = deltaEok(hexes[index], hexes[index + 1]);
    if (apart < RAMP_MIN_STEP) line(`--${family}-${index + 1} / --${family}-${index + 2} ${apart.toFixed(3)} under ${RAMP_MIN_STEP} (${mode})`);
  }
  const monotone = (from, to) => {
    const direction = Math.sign(lights[from + 1] - lights[from]);
    for (let index = from; index < to; index += 1) {
      if (Math.sign(lights[index + 1] - lights[index]) !== direction || direction === 0) {
        line(`--${family}-${index + 2} lightness ${lights[index + 1].toFixed(3)} breaks the ramp (${mode})`);
      }
    }
  };
  if (family === "seq") {
    monotone(0, hexes.length - 1);
    const fromGround = deltaEok(hexes[0], bgHex);
    if (fromGround < RAMP_MIN_STEP) line(`--seq-1 ${fromGround.toFixed(3)} under ${RAMP_MIN_STEP} from --bg (${mode})`);
  } else {
    monotone(0, 5);
    monotone(6, hexes.length - 1);
    const chroma = hexToOklch(hexes[5]).c;
    if (chroma > 0.005) line(`--div-6 chroma ${chroma.toFixed(3)} over 0.005 (${mode})`);
    const fromGround = deltaEok(hexes[5], bgHex);
    if (fromGround < RAMP_MIN_STEP) line(`--div-6 ${fromGround.toFixed(3)} under ${RAMP_MIN_STEP} from --bg (${mode})`);
    const ends = [enriched(hexes[0]), enriched(hexes[10])];
    const normal = labDistance(ends[0].lab, ends[1].lab);
    if (normal < DATA_MIN_DELTA) line(`--div-1 / --div-11 ${normal.toFixed(3)} under ${DATA_MIN_DELTA} (${mode})`);
    VISION_KINDS.forEach((kind, index) => {
      const seen = labDistance(ends[0].vision[index], ends[1].vision[index]);
      if (seen < DATA_MIN_DELTA_VISION) line(`--div-1 / --div-11 ${seen.toFixed(3)} under ${DATA_MIN_DELTA_VISION} after ${kind} (${mode})`);
    });
  }
  return failures;
}

/**
 * Move lightness only, one way, until every ground reaches the minimum: the colour reached, or `null` when the ladder
 * ends first. Pure black and pure white are not colours to ship — a step that cannot read on a ground without becoming
 * one is a refusal, not a token (US-DSN-012).
 */
function walk(colour, grounds, min, direction) {
  let { l } = colour;
  for (let i = 0; i < 250; i += 1) {
    l = Math.min(1, Math.max(0, l + direction * 0.004));
    const next = fromOklch(l, colour.c, colour.h);
    if (l <= 0 || l >= 1 || next.hex === "#000000" || next.hex === "#ffffff") return null;
    if (grounds.every((ground) => ratio(next.hex, ground) >= min)) return next;
  }
  return null;
}

/**
 * Move lightness only, away from the grounds, until every one of them reaches the minimum: the mode's own direction
 * first — darker in light mode, lighter in dark — then the other one, because a pinned ground can leave only one way out
 * (US-DSN-012 AC4). A colour that reaches no ground is returned unmoved, and the pair check reports it.
 */
function solve(colour, grounds, min, mode) {
  if (grounds.every((ground) => ratio(colour.hex, ground) >= min)) return { colour, moved: false };
  const away = mode === "light" ? -1 : 1;
  const reached = walk(colour, grounds, min, away) ?? walk(colour, grounds, min, -away);
  return reached ? { colour: reached, moved: true } : { colour, moved: false };
}

/**
 * The wide-gamut twin of `solve` (US-DSN-020 AC10): move the P3 colour's lightness only — the mode's own
 * direction first (darker in light, lighter in dark), then the other, in steps of `0.004` — until every ground
 * reaches its floor, each ground measured on the colour it will show (a P3 colour's CIE Y, a fallback's hex).
 * Grounds are `{ name, value, min? }` and carry their own floor when pairs disagree. Returns the moved colour,
 * the colour unmoved, or `null` when no lightness rescues it before the ladder ends — the caller then drops the
 * override and the token keeps only its fallback.
 */
export function solveWide(colour, grounds, min, mode) {
  const reaches = (candidate) => grounds.every((ground) => ratio(candidate, ground.value) >= (ground.min ?? min));
  if (reaches(colour)) return { colour, moved: false };
  const away = mode === "light" ? -1 : 1;
  for (const direction of [away, -away]) {
    let { l } = colour;
    for (let i = 0; i < 250; i += 1) {
      l = Math.min(1, Math.max(0, l + direction * 0.004));
      if (l <= 0 || l >= 1) break;
      const next = p3FromOklch(l, colour.c, colour.h);
      if (reaches(next)) return { colour: next, moved: true };
    }
  }
  return null;
}

/** Mix a status hue a fifth of the way toward the neutral hue, so a status reads as part of the same palette. */
const tilt = (hue, neutralHue) => {
  const delta = ((neutralHue - hue + 540) % 360) - 180;
  return (hue + delta * 0.2 + 360) % 360;
};

// ---------------------------------------------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------------------------------------------

const normHue = (h) => ((h % 360) + 360) % 360;

/** Twelve steps per mode for one scale, with step 9 replaced by the seed colour when there is one. `tint` is the
 *  neutral scale's own: how far its three ground steps move, and 0 for every other scale. `hueShift` drifts the hue
 *  of every step but step 9, before the colour is made — the solve after it moves lightness only, so the drift survives. */
function makeScale(seeds, hue, chroma, seedHex, tint = { l: 0, c: 0 }, hueShift = 0) {
  const out = {};
  const seed = seedHex ? hexToOklch(seedHex) : null;
  for (const mode of seeds.modes) {
    const targets = LADDERS[mode][seeds.ladder] ?? LADDERS[mode].even;
    const curve = CHROMA_CURVES[seeds.chromaCurve] ?? CHROMA_CURVES.bell;
    out[mode] = targets.map((target, index) => {
      if (seed && index === 8) {
        // The seed is step 9 in light mode, exactly as recorded. Dark mode is generated, not the seed dimmed.
        return mode === "light" ? fromHex(seedHex) : fromOklch(Math.max(seed.l, target), seed.c, seed.h);
      }
      const ground = GROUND_TINT[mode][index];
      const lightness = ground ? target + ground.l * tint.l : target;
      const groundChroma = ground ? ground.c * tint.c : 0;
      return fromOklch(lightness, chroma * curve[index] + groundChroma, normHue(hue + hueShift * HUE_DRIFT[mode][index]));
    });
  }
  return out;
}

/**
 * Every ground a control or a text role can sit on: the page, a panel, and the brand wash (US-DSN-012 AC8). Solving
 * against all three covers the darkest of them — the binding one in light mode — and the lightest, which is what binds
 * in dark mode.
 */
const groundsOf = (mode, scales) => [
  scales.neutral[mode][0].hex,
  scales.neutral[mode][1].hex,
  scales.brand[mode][2].hex,
  // With an accent, its wash is a fourth ground a control can sit on, so every solved step answers to it too
  // (US-DSN-019 § 5); without one the three grounds above, in this order, are the whole list.
  ...(scales.accent ? [scales.accent[mode][2].hex] : []),
];

/** The scale step a role aliases, as the key an override names; `null` for a role solved against a fill (`accent-fg`). */
const aliasOf = (role, mode) => {
  if (!ROLE_STEPS[role]) return null;
  const [scale, step] = ROLE_STEPS[role];
  return `${scale}.${step}.${mode}`;
};
/** The colour a role carries once the overrides have landed. */
const hexOf = (role, mode, scales) => {
  const [scale, step] = ROLE_STEPS[role];
  return scales[scale][mode][step - 1].hex;
};

/** Walk one neutral end toward white or black until it reads on the fill; `null` when even the end cannot. */
function reach(end, direction, fill) {
  if (ratio(end.hex, fill) >= 4.5) return end;
  let { l } = end;
  for (let i = 0; i < 250; i += 1) {
    l = Math.min(1, Math.max(0, l + direction * 0.004));
    const next = fromOklch(l, end.c, end.h);
    if (ratio(next.hex, fill) >= 4.5) return next;
    if (l <= 0 || l >= 1) break;
  }
  return null;
}

/**
 * The foreground on a fill — `--accent-fg` on `--accent-fill`, `--accent2-fg` on `--accent2-fill` (US-DSN-019).
 * Both neutral ends are walked — toward white from the light one, toward black from the dark one — because a
 * mid-luminance fill can need either (pure black reads on `#ff0000`, not white), then the nearer result wins. Pure
 * black or white is the fallback when a walk never reaches 4.5:1.
 */
function accentForeground(scales, mode, scale = "brand") {
  const fill = scales[scale][mode][8].hex;
  const fillLightness = hexToOklch(fill).l;
  const ends = [scales.neutral[mode][0], scales.neutral[mode][11]];
  const lighter = ends.reduce((a, b) => (a.l >= b.l ? a : b));
  const darker = ends.reduce((a, b) => (a.l <= b.l ? a : b));
  const candidates = [reach(lighter, 1, fill), reach(darker, -1, fill)].filter(Boolean);
  if (!candidates.length) {
    const fallback = ratio("#ffffff", fill) >= ratio("#000000", fill) ? "#ffffff" : "#000000";
    return fromHex(fallback);
  }
  candidates.sort((a, b) => Math.abs(a.l - fillLightness) - Math.abs(b.l - fillLightness));
  return candidates[0];
}

/** The type, space, container, measure, radius, duration and shadow scales, and the three families. */
function metrics(seeds) {
  const round = (value) => Math.round(value * 100) / 100;
  const density = DENSITY[seeds.density];
  const sizes = [];
  for (let step = 1; step <= 7; step += 1) sizes.push({ step, value: round(seeds.typeBase * seeds.typeRatio ** (step - 3)) });
  const spaces = SPACE_FACTORS.map((factor, index) => ({ step: index + 1, value: round(seeds.spaceBase * factor * density) }));
  const radii = RADIUS_FACTORS.map((factor, index) => ({ step: index + 1, value: round(seeds.radius * factor) }));
  const durations = DURATION_FACTORS.map((factor, index) => ({ step: index + 1, value: Math.round((80 + 40 * seeds.motion) * factor) }));
  const juice = seeds.surface === "web-game"
    ? JUICE_FACTORS.map((factor, index) => ({ step: index + 1, value: Math.round((80 + 40 * seeds.motion) * factor) }))
    : [];
  const shadows = seeds.elevation === "flat"
    ? [1, 2, 3].map((step) => ({ step, shadow: null }))
    : SHADOW_SET[seeds.elevation].map((shadow, index) => ({ step: index + 1, shadow }));
  // The shadow ink (US-DSN-018): at `shadow-tint` 0 the black shadow of before, byte for byte; above it the brand
  // hue at SHADOW_INK scaled by the tint, reduced into sRGB like every other generated colour.
  const tint = seeds.shadowTint ?? 0;
  const shadowInk = tint === 0 ? "#000000" : fromOklch(SHADOW_INK.l * tint, SHADOW_INK.c * tint, hexToOklch(seeds.colorBrand).h).hex;
  const shadowInkRgb = [1, 3, 5].map((at) => parseInt(shadowInk.slice(at, at + 2), 16)).join(" ");
  const mono = seeds.fontMono === "none" ? "ui-monospace" : seeds.fontMono;
  const fonts = [
    { name: "display", family: seeds.fontDisplay, generic: genericFor("display", seeds.fontDisplay) },
    { name: "body", family: seeds.fontBody, generic: genericFor("body", seeds.fontBody) },
    { name: "mono", family: mono, generic: genericFor("mono", mono) },
  ];
  // The dense row heights (US-DSN-024 AC2): a line box (`round(type-base × 1.5)`) plus two paddings of the
  // `--space-(n+1)` step, so a row follows `density` and never drops under the 24px target floor.
  const lineBox = Math.round(seeds.typeBase * 1.5);
  const rows = denseSurface(seeds)
    ? [1, 2, 3].map((step) => ({ step, value: round(lineBox + 2 * spaces[step].value) }))
    : [];
  return { sizes, spaces, radii, durations, juice, rows, shadows, shadowInk, shadowInkRgb, fonts, container: round(CONTAINER_PX * density), measure: round(MEASURE_CH * density) };
}

const px = (value) => `${value}px`;
const familyCss = (family) => (UNQUOTED.has(family) ? family : `"${family}"`);
const shadowCss = (shadow, inkRgb = "0 0 0") => `0px ${px(shadow.y)} ${px(shadow.blur)} ${px(shadow.spread)} rgb(${inkRgb} / ${shadow.alpha})`;

/** A sorted copy of a plain object, so the DTCG bytes never depend on insertion order. */
function sortedDeep(value) {
  if (Array.isArray(value)) return value.map(sortedDeep);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedDeep(value[key])]));
}

/**
 * The steps an override broke, solved again. An override pins a value the first solve never read, so every unpinned step
 * whose pair now fails is solved again — lightness only, never the pinned step (US-DSN-012 AC4). A step that can only
 * reach pure black or white is left where it is, and the pair check refuses it (AC5); so is a pair whose own step is
 * pinned. Returns one `re-solved …` line per step it moved, and records the move in `changed`.
 */
function reSolve(scales, seeds, overridden, changed) {
  const messages = [];
  // A pair whose role's scale the record lacks (the accent2 roles without an accent) cannot be failing: its roles
  // are not written, so there is nothing to re-solve against (US-DSN-019).
  const hasScale = (role) => !ROLE_STEPS[role] || scales[ROLE_STEPS[role][0]];
  const pairs = PAIRS.filter((pair) => hasScale(pair.fg) && hasScale(pair.bg));
  for (const mode of seeds.modes) {
    for (const [name, step] of SOLVED) {
      if (!scales[name]) continue;
      const key = `${name}.${step}.${mode}`;
      if (overridden.has(key)) continue;
      const failing = pairs.find(
        (pair) => aliasOf(pair.fg, mode) === key && ratio(hexOf(pair.fg, mode, scales), hexOf(pair.bg, mode, scales)) < pair.min,
      );
      if (!failing) continue;
      const solved = solve(scales[name][mode][step - 1], groundsOf(mode, scales), failing.min, mode);
      if (!solved.moved) continue;
      scales[name][mode][step - 1] = solved.colour;
      changed[key] = true;
      messages.push(`re-solved ${key} for ${failing.fg} on ${failing.bg}`);
    }
  }
  return messages;
}

/**
 * Build the whole token set from typed seeds. Returns the CSS and DTCG text, the files to write, the substitution
 * notice, every role pair below its minimum (a refusal, never a warning), the OKLCH of every generated colour, and
 * which solved steps the solve moved.
 */
/**
 * The ground finish (US-DSN-021): three sampled textures per mode, each a pair of scale-step stops the ground is
 * painted from. `gradient` ramps between neighbouring steps; `grain` dots one step over the other at half a pixel.
 * The stops are scale steps, never solved steps, so an override moves a stop and the pairs refuse or pass on the
 * new colour. Indexed by token number; slot `0` is unused.
 */
export const FINISHES = {
  gradient: [
    null,
    { angle: "180deg", stops: [["neutral", 1], ["neutral", 2]] },
    { angle: "180deg", stops: [["brand", 2], ["brand", 3]] },
    { angle: "135deg", stops: [["neutral", 2], ["neutral", 1]] },
  ],
  grain: [
    null,
    { stops: [["neutral", 2], ["neutral", 1]] },
    { stops: [["brand", 3], ["brand", 2]] },
    { stops: [["neutral", 1], ["neutral", 2]] },
  ],
};

const finishStops = (kind, mode, scales) =>
  [1, 2, 3].map((n) => {
    const def = FINISHES[kind][n];
    return {
      n,
      angle: def.angle ?? null,
      stops: def.stops.map(([scale, step]) => ({ alias: `${scale}.${step}.${mode}`, hex: scales[scale][mode][step - 1].hex })),
    };
  });

/** Interpolated colours between two stops, in sRGB and in OKLab (US-DSN-021 AC3): what a browser paints between them. */
const mixSrgbHex = (a, b, t) =>
  `#${[1, 3, 5].map((at) => Math.round(Number.parseInt(a.slice(at, at + 2), 16) + (Number.parseInt(b.slice(at, at + 2), 16) - Number.parseInt(a.slice(at, at + 2), 16)) * t).toString(16).padStart(2, "0")).join("")}`;
const mixOklabHex = (a, b, t) => {
  const oa = hexToOklch(a);
  const ob = hexToOklch(b);
  const dh = ((ob.h - oa.h + 540) % 360) - 180;
  return hexFromOklch(oa.l + (ob.l - oa.l) * t, oa.c + (ob.c - oa.c) * t, oa.h + dh * t);
};

export function build(seeds) {
  const hash = seedsHash(seeds);
  const neutral = NEUTRAL[seeds.colorNeutral];
  const brand = hexToOklch(seeds.colorBrand);

  const scales = {
    // `neutral-chroma`, when written, is the neutral's chroma itself: the scale no longer reads `color-chroma`
    // (US-DSN-018). Absent, it is today's `neutral.c * color-chroma`.
    neutral: makeScale(seeds, neutral.h, seeds.neutralChroma !== null && seeds.neutralChroma !== undefined ? seeds.neutralChroma : neutral.c * seeds.colorChroma, null, {
      // The lightness step moves every ground, `pure` included: a full tint may not leave a direction a near-white.
      l: seeds.groundTint,
      // The chroma step needs a hue to tint toward, and `pure` has none (§ 5).
      c: neutral.c === 0 ? 0 : seeds.groundTint,
    }, seeds.hueShift ?? 0),
    brand: makeScale(seeds, brand.h, brand.c, seeds.colorBrand, undefined, seeds.hueShift ?? 0),
  };
  for (const [name, hue] of Object.entries(STATUS)) {
    if ((name === "info" || name === "idle") && !denseSurface(seeds)) continue;
    // `idle` is the quiet status (US-DSN-024): the info hue at a fixed low chroma, so it reads as a state, not a colour.
    // A `pure` neutral has no hue to tilt toward: the two new scales keep their hue there, where tilting toward 0
    // would drag info out of its band — the older statuses keep the tilt they always had, byte for byte.
    const tilted = (name === "info" || name === "idle") && neutral.c === 0 ? hue : tilt(hue, neutral.h);
    const chroma = name === "idle" ? 0.035 * seeds.colorChroma : STATUS_CHROMA * seeds.colorChroma;
    scales[name] = makeScale(seeds, tilted, chroma);
  }
  if (seeds.colorAccent) {
    const accent = hexToOklch(seeds.colorAccent);
    scales.accent = makeScale(seeds, accent.h, accent.c, seeds.colorAccent, undefined, seeds.hueShift ?? 0);
  }

  // The chroma each brand and accent step was asked for, captured before the solve moves lightness (which would
  // otherwise rewrite `want` to the reduced chroma): the wide-gamut pass builds its candidates from these.
  const wanted = {};
  for (const name of ["brand", "accent"]) {
    if (!scales[name]) continue;
    for (const mode of seeds.modes) {
      scales[name][mode].forEach((colour, index) => {
        wanted[`${name}.${index + 1}.${mode}`] = colour.want;
      });
    }
  }

  const changed = {};
  for (const mode of seeds.modes) {
    for (const [name, step, min] of SOLVED) {
      if (!scales[name]) continue;
      const index = step - 1;
      const solved = solve(scales[name][mode][index], groundsOf(mode, scales), min, mode);
      scales[name][mode][index] = solved.colour;
      changed[`${name}.${step}.${mode}`] = solved.moved;
    }
  }

  const overridden = new Map();
  for (const item of seeds.overrides) {
    scales[item.scale][item.mode][item.step - 1] = fromHex(item.hex);
    overridden.set(item.key, item.hex);
  }

  const reSolved = reSolve(scales, seeds, overridden, changed);

  const roles = {};
  for (const mode of seeds.modes) {
    roles[mode] = {};
    for (const [role, [scale, step]] of Object.entries(ROLE_STEPS)) {
      // A role whose scale the record lacks — the accent2 roles without a `color-accent` — is not written at all
      // (US-DSN-019): no CSS variable, no DTCG role, and its pairs are skipped below.
      if (!scales[scale]) continue;
      const alias = `${scale}.${step}.${mode}`;
      roles[mode][role] = { hex: scales[scale][mode][step - 1].hex, alias, moved: changed[alias] === true };
    }
    const foreground = accentForeground(scales, mode);
    roles[mode]["accent-fg"] = { hex: foreground.hex, alias: null, moved: false, colour: foreground };
    if (scales.accent) {
      const accent2Foreground = accentForeground(scales, mode, "accent");
      roles[mode]["accent2-fg"] = { hex: accent2Foreground.hex, alias: null, moved: false, colour: accent2Foreground };
    }
  }

  const failures = [];
  for (const mode of seeds.modes) {
    for (const pair of PAIRS) {
      const foreground = roles[mode][pair.fg];
      const background = roles[mode][pair.bg];
      if (!foreground || !background) continue;
      const value = ratio(foreground.hex, background.hex);
      if (value >= pair.min) continue;
      const touched = [...new Set([foreground.alias, background.alias].filter((alias) => alias && overridden.has(alias)))];
      failures.push({
        mode,
        fg: pair.fg,
        bg: pair.bg,
        ratio: value,
        min: pair.min,
        overrides: touched.map((alias) => ({ key: alias, hex: overridden.get(alias) })),
      });
    }
  }

  // The ground finish (US-DSN-021): a finish is sampled texture under the text, so every sample between its stops
  // — the stops themselves and the quarter points in sRGB and OKLab — owes the floors the grounds owe. A stop an
  // override moved under a role refuses the run like any unsolved pair and nothing is written.
  let finish = null;
  if (seeds.finish && seeds.finish !== "flat") {
    finish = { kind: seeds.finish, byMode: {} };
    for (const mode of seeds.modes) {
      const tokens = finishStops(seeds.finish, mode, scales);
      finish.byMode[mode] = tokens;
      const checked = [
        ...["fg", "muted", "accent", "accent-text", "danger", "success", "warning", ...(roles[mode]["accent2-text"] ? ["accent2-text"] : [])].map((role) => [role, roles[mode][role].hex, 4.5]),
        ["focus", roles[mode].focus.hex, 3],
        ["edge", roles[mode].edge.hex, 3],
      ];
      for (const token of tokens) {
        const [from, to] = token.stops.map((stop) => stop.hex);
        const samples = [from, to];
        for (const at of [0.25, 0.5, 0.75]) samples.push(mixSrgbHex(from, to, at), mixOklabHex(from, to, at));
        for (const [role, hex, min] of checked) {
          const worst = Math.min(...samples.map((sample) => ratio(hex, sample)));
          if (worst < min) {
            failures.push({ mode, fg: role, bg: `finish-${token.n}`, ratio: worst, min, overrides: [], line: `pair ${role} on finish-${token.n} (${mode}) is unsolved — ${worst.toFixed(2)}:1, needs ${min}:1` });
          }
        }
      }
    }
  }

  const messages = [...reSolved];
  for (const mode of seeds.modes) {
    const fill = roles[mode]["accent-fill"].hex;
    const bg = roles[mode].bg.hex;
    if (ratio(fill, bg) >= 4.5) continue;
    const text = roles[mode].accent.hex;
    messages.push(
      `color-brand ${seeds.colorBrand} is ${ratio(fill, bg).toFixed(2)}:1 on --bg — --accent-fill keeps it for surfaces; ` +
        `--accent and --accent-text are the solved brand.11 ${text} at ${ratio(text, bg).toFixed(2)}:1`,
    );
    break;
  }
  if (scales.accent) {
    for (const mode of seeds.modes) {
      const fill = roles[mode]["accent2-fill"].hex;
      const bg = roles[mode].bg.hex;
      if (ratio(fill, bg) >= 4.5) continue;
      const text = roles[mode]["accent2-text"].hex;
      messages.push(
        `color-accent ${seeds.colorAccent} is ${ratio(fill, bg).toFixed(2)}:1 on --bg — --accent2-fill keeps it for surfaces; ` +
          `--accent2-text is the solved accent.11 ${text} at ${ratio(text, bg).toFixed(2)}:1`,
      );
      break;
    }
  }

  const colours = [];
  for (const [name, modes] of Object.entries(scales)) {
    for (const mode of seeds.modes) {
      modes[mode].forEach((colour, index) => colours.push({ key: `${name}.${index + 1}.${mode}`, ...colour }));
    }
  }
  for (const mode of seeds.modes) colours.push({ key: `role.accent-fg.${mode}`, ...roles[mode]["accent-fg"].colour });
  if (scales.accent) {
    for (const mode of seeds.modes) colours.push({ key: `role.accent2-fg.${mode}`, ...roles[mode]["accent2-fg"].colour });
  }

  // The data colours are derived last, from the final grounds: a pinned or re-solved ground is the ground the
  // floors are measured on, and a miss among them refuses the whole run like any unsolved pair (US-DSN-022 AC7).
  let data = null;
  let dataWants = null;
  if (seeds.dataSeries >= 1) {
    data = { series: {}, seq: {}, div: {} };
    dataWants = {};
    const brand = hexToOklch(seeds.colorBrand);
    for (const mode of seeds.modes) {
      const bgHex = roles[mode].bg.hex;
      const panelHex = roles[mode].panel.hex;
      const categorical = categoricalSet(mode, seeds.dataSeries, brand.h, bgHex, panelHex);
      const chosen = categorical.best ?? categorical.first;
      data.series[mode] = chosen.map((colour) => colour.hex);
      dataWants[mode] = chosen.map((colour) => colour.want);
      if (!categorical.best || categorical.score < DATA_MIN_DELTA_VISION) {
        failures.push(...dataFailures(mode, chosen.map((_, index) => `data-${index + 1}`), chosen, bgHex, panelHex));
      }
      data.seq[mode] = sequentialRamp(mode, brand.h, brand.c, bgHex);
      data.div[mode] = divergingRamp(mode, brand.h, bgHex);
      failures.push(...rampFailures(mode, "seq", data.seq[mode], bgHex));
      failures.push(...rampFailures(mode, "div", data.div[mode], bgHex));
      for (const [name, hex] of [["seq-9", data.seq[mode][8]], ["div-1", data.div[mode][0]], ["div-11", data.div[mode][10]]]) {
        for (const [ground, groundHex] of [["bg", bgHex], ["panel", panelHex]]) {
          const value = ratio(hex, groundHex);
          if (value < DATA_FLOOR) {
            failures.push({ mode, fg: name, bg: ground, ratio: value, min: DATA_FLOOR, overrides: [], line: `--${name} ${value.toFixed(2)}:1 under ${DATA_FLOOR}:1 on --${ground} (${mode})` });
          }
        }
      }
    }
  }

  // The wide-gamut pass (US-DSN-020): after the sRGB solve and `reSolve`, reading the finished scales and writing
  // a separate list, so it cannot change an sRGB byte. A pair passes only if it passes twice — on the fallback
  // every sRGB screen shows (proven above) and on the P3 side — so the pass drops or walks P3 colours until the
  // whole list passes on that side too, at worst with no override at all, which is `gamut: srgb`.
  let wide = [];
  if (seeds.gamut === "p3") {
    const entries = new Map();
    const addCandidate = (key, mode, l, kept, h, want, fallback) => {
      if (!(want > kept + 1e-9)) return; // a step whose requested chroma already fits sRGB carries no P3 colour
      const colour = p3FromOklch(l, want, h);
      if (colour.c - kept < 0.01) return; // and one P3 can barely widen is not written either
      entries.set(`${key}.${mode}`, { key, mode, fallback, colour });
    };
    for (const name of ["brand", "accent"]) {
      if (!scales[name]) continue;
      for (const mode of seeds.modes) {
        scales[name][mode].forEach((entry, index) => {
          const key = `${name}.${index + 1}`;
          if (overridden.has(`${key}.${mode}`)) return; // a pinned colour is the person's colour exactly
          addCandidate(key, mode, entry.l, entry.c, entry.h, wanted[`${key}.${mode}`], entry.hex);
        });
      }
    }
    if (data) {
      for (const mode of seeds.modes) {
        data.series[mode].forEach((hex, index) => {
          const oklch = hexToOklch(hex);
          addCandidate(`data.${index + 1}`, mode, oklch.l, oklch.c, oklch.h, dataWants[mode][index], hex);
        });
      }
    }
    const roleValue = (role, mode) => {
      const key = aliasOf(role, mode);
      const entry = key ? entries.get(key) : null;
      return entry ? entry.colour : roles[mode][role].hex;
    };
    const drop = (mapKey, fg, bg, floor) => {
      if (!entries.delete(mapKey)) return false;
      messages.push(`p3 dropped ${mapKey} — ${fg} on ${bg} cannot reach ${floor}:1`);
      return true;
    };
    // The P3 grounds first: a ground that would put a pair under its floor against the foregrounds' fallbacks is
    // dropped before any foreground is moved.
    for (const mode of seeds.modes) {
      for (const pair of PAIRS) {
        const bgKey = aliasOf(pair.bg, mode);
        const ground = bgKey === `brand.3.${mode}` || bgKey === `brand.9.${mode}` || bgKey === `accent.3.${mode}` || bgKey === `accent.9.${mode}`;
        if (!ground || !entries.has(bgKey) || !roles[mode][pair.fg]) continue;
        if (ratio(roles[mode][pair.fg].hex, entries.get(bgKey).colour) < pair.min) drop(bgKey, pair.fg, pair.bg, pair.min);
      }
    }
    // Then each foreground against the grounds as they ended up: lightness only, or its override is dropped.
    const jobs = [];
    for (const mode of seeds.modes) {
      const byKey = new Map();
      for (const pair of PAIRS) {
        const fgKey = aliasOf(pair.fg, mode);
        if (!fgKey || !entries.has(fgKey) || !roles[mode][pair.bg]) continue;
        if (!byKey.has(fgKey)) byKey.set(fgKey, { key: fgKey, mode, grounds: new Map(), pairs: [] });
        const job = byKey.get(fgKey);
        job.pairs.push(pair);
        const ground = job.grounds.get(pair.bg) ?? { name: pair.bg, value: roleValue(pair.bg, mode), min: pair.min };
        ground.min = Math.max(ground.min, pair.min);
        job.grounds.set(pair.bg, ground);
      }
      if (data) {
        data.series[mode].forEach((hex, index) => {
          const mapKey = `data.${index + 1}.${mode}`;
          if (!entries.has(mapKey)) return;
          byKey.set(mapKey, {
            key: mapKey,
            mode,
            grounds: new Map([
              ["bg", { name: "bg", value: roles[mode].bg.hex, min: DATA_FLOOR }],
              ["panel", { name: "panel", value: roles[mode].panel.hex, min: DATA_FLOOR }],
            ]),
            pairs: [{ fg: `data-${index + 1}`, bg: "bg", min: DATA_FLOOR }],
          });
        });
      }
      jobs.push(...byKey.values());
    }
    for (const job of jobs) {
      const entry = entries.get(job.key);
      if (!entry) continue;
      const grounds = [...job.grounds.values()];
      const failing = grounds.find((ground) => ratio(entry.colour, ground.value) < ground.min);
      if (!failing) continue;
      const solvedWide = solveWide(entry.colour, grounds, Math.max(...grounds.map((ground) => ground.min)), job.mode);
      if (solvedWide?.moved) {
        entry.colour = solvedWide.colour;
        messages.push(`p3 moved ${job.key} for ${job.pairs[0].fg} on ${failing.name}`);
      } else if (!solvedWide) {
        drop(job.key, job.pairs[0].fg, failing.name, failing.min);
      }
    }
    // The data set on the P3 side (US-DSN-022's floor, on the colours the wide screen shows): a series colour
    // that would break the separation keeps only its fallback.
    if (data) {
      for (const mode of seeds.modes) {
        const kept = [];
        data.series[mode].forEach((hex, index) => {
          const mapKey = `data.${index + 1}.${mode}`;
          const entry = entries.get(mapKey);
          const clash = kept.find((other) => deltaEokWide(entry ? entry.colour : hex, other.value) < DATA_MIN_DELTA);
          if (clash && entry) {
            drop(mapKey, `data-${index + 1}`, clash.name, DATA_MIN_DELTA);
            kept.push({ name: `data-${index + 1}`, value: hex });
          } else kept.push({ name: `data-${index + 1}`, value: entry ? entry.colour : hex });
        });
      }
    }
    // Finally the whole list on the P3 side: a pair still under its floor drops its ground's override, then its
    // foreground's, and is checked again — the loop ends, at worst with no override at all.
    let dropped = true;
    while (dropped) {
      dropped = false;
      for (const mode of seeds.modes) {
        for (const pair of PAIRS) {
          if (!roles[mode][pair.fg] || !roles[mode][pair.bg]) continue;
          if (ratio(roleValue(pair.fg, mode), roleValue(pair.bg, mode)) >= pair.min) continue;
          const bgKey = aliasOf(pair.bg, mode);
          const fgKey = aliasOf(pair.fg, mode);
          if ((bgKey && drop(bgKey, pair.fg, pair.bg, pair.min)) || (fgKey && drop(fgKey, pair.fg, pair.bg, pair.min))) dropped = true;
        }
      }
    }
    wide = [...entries.values()].map((entry) => ({ key: entry.key, mode: entry.mode, fallback: entry.fallback, components: entry.colour.components }));
  }

  const scale = metrics(seeds);
  const css = cssText(seeds, hash, roles, scale, data, wide, finish);
  const dtcg = dtcgText(seeds, hash, scales, roles, scale, data, wide, finish);
  return {
    hash,
    css,
    dtcg,
    data,
    finish,
    wide,
    files: [
      { path: seeds.outCss, content: css },
      { path: seeds.outDtcg, content: dtcg },
      ...(seeds.outJs ? [{ path: seeds.outJs, content: jsText(seeds, hash, roles, scales, data) }] : []),
    ],
    messages,
    warnings: spaceWarnings(seeds, scale),
    failures,
    colours,
    changed,
  };
}

/**
 * A step under two pixels is not a spacing step: the browser rounds it and a hairline gap looks like a mistake. The seeds
 * are still the decision, so this is one warning naming the pairing that avoids it, never a refusal (US-DSN-013 AC5).
 */
function spaceWarnings(seeds, scale) {
  const first = scale.spaces[0];
  if (first.value >= MIN_SPACE_PX) return [];
  const other = seeds.spaceBase === 4 ? 8 : 4;
  const otherDensity = seeds.density === "regular" ? "compact" : "regular";
  return [
    `--space-1 is ${px(first.value)}, below ${MIN_SPACE_PX}px — space-base ${seeds.spaceBase} pairs with density ` +
      `${otherDensity} (${px(seeds.spaceBase * SPACE_FACTORS[0] * DENSITY[otherDensity])}) or density ${seeds.density} ` +
      `with space-base ${other} (${px(other * SPACE_FACTORS[0] * DENSITY[seeds.density])})`,
  ];
}

/**
 * The CSS the page loads. `ground-default` is the unconditional `:root`; the other mode the seeds name sits under its
 * own `prefers-color-scheme` query, so a dark-default record still ships both (US-DSN-012 AC3).
 */
function cssText(seeds, hash, roles, scale, data, wide, finish) {
  const wideByKey = new Map((wide ?? []).map((entry) => [`${entry.key}.${entry.mode}`, entry]));
  // The P3 declarations of one mode (US-DSN-020 AC3): the widened tokens only, sorted by token name, each
  // `color(display-p3 r g b)` with the components the DTCG file holds — and nothing when the mode widens nothing.
  const p3Lines = (mode, indent) => {
    const decls = [];
    for (const role of Object.keys(roles[mode])) {
      const alias = aliasOf(role, mode);
      const entry = alias ? wideByKey.get(alias) : null;
      if (entry) decls.push([`--${role}`, entry.components]);
    }
    if (data) {
      data.series[mode].forEach((hex, index) => {
        const entry = wideByKey.get(`data.${index + 1}.${mode}`);
        if (entry) decls.push([`--data-${index + 1}`, entry.components]);
      });
    }
    decls.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return decls.map(([name, c]) => `${indent}${name}: color(display-p3 ${c[0]} ${c[1]} ${c[2]});`);
  };
  const other = seeds.groundDefault === "light" ? "dark" : "light";
  const base = Object.keys(roles[seeds.groundDefault]).sort().map((role) => `  --${role}: ${roles[seeds.groundDefault][role].hex};`);
  const dataLines = (mode, indent) =>
    !data
      ? []
      : [
          ...data.series[mode].map((hex, index) => `${indent}--data-${index + 1}: ${hex};`),
          ...data.seq[mode].map((hex, index) => `${indent}--seq-${index + 1}: ${hex};`),
          ...data.div[mode].map((hex, index) => `${indent}--div-${index + 1}: ${hex};`),
        ];
  // The finish lines (US-DSN-021): after the role lines, before the data colours, in the mode block they belong to.
  const finishLines = (mode, indent) =>
    !finish
      ? []
      : finish.byMode[mode].map((token) => {
          const [from, to] = token.stops;
          return token.angle
            ? `${indent}--finish-${token.n}: linear-gradient(${token.angle}, ${from.hex}, ${to.hex});`
            : `${indent}--finish-${token.n}: radial-gradient(circle, ${from.hex} 0.5px, ${to.hex} 0.5px) 0 0 / 3px 3px;`;
        });
  base.push(...finishLines(seeds.groundDefault, "  "));
  base.push(...dataLines(seeds.groundDefault, "  "));
  for (const item of scale.sizes) base.push(`  --fs-${item.step}: ${px(item.value)};`);
  for (const item of scale.spaces) base.push(`  --space-${item.step}: ${px(item.value)};`);
  base.push(`  --container: ${px(scale.container)};`);
  base.push(`  --measure: ${scale.measure}ch;`);
  if (scale.rows.length) {
    base.push(`  --num: "tnum" 1, "lnum" 1;`);
    for (const item of scale.rows) base.push(`  --row-${item.step}: ${px(item.value)};`);
  }
  for (const item of scale.radii) base.push(`  --radius-${item.step}: ${px(item.value)};`);
  for (const item of scale.shadows) base.push(`  --shadow-${item.step}: ${item.shadow ? shadowCss(item.shadow, scale.shadowInkRgb) : "none"};`);
  for (const item of scale.durations) base.push(`  --dur-${item.step}: ${item.value}ms;`);
  for (const item of scale.juice) base.push(`  --dur-juice-${item.step}: ${item.value}ms;`);
  for (const font of scale.fonts) base.push(`  --f-${font.name}: ${familyCss(font.family)}, ${font.generic};`);

  const lines = [
    `/* ${MARKER(hash)} — do not edit; run ${SCRIPT} <design-system.md> */`,
    ":root {",
    ...base,
    "}",
  ];
  const defaultP3 = p3Lines(seeds.groundDefault, "    ");
  if (defaultP3.length) lines.push("", "@media (color-gamut: p3) {", "  :root {", ...defaultP3, "  }", "}");
  if (seeds.modes.includes(other)) {
    lines.push("", `@media (prefers-color-scheme: ${other}) {`, "  :root {");
    for (const role of Object.keys(roles[other]).sort()) lines.push(`    --${role}: ${roles[other][role].hex};`);
    lines.push(...finishLines(other, "    "));
    lines.push(...dataLines(other, "    "));
    lines.push("  }", "}");
    const otherP3 = p3Lines(other, "    ");
    if (otherP3.length) lines.push("", `@media (prefers-color-scheme: ${other}) and (color-gamut: p3) {`, "  :root {", ...otherP3, "  }", "}");
  }
  // The reduced-motion collapse (US-DSN-026 AC4): web-game only, last block, every duration token at 0ms — a rule
  // written with var(--dur-*) collapses without the author adding a media query. `0ms`, not `1ms`: an infinite
  // animation at 1ms strobes, at 0ms it resolves to its end state.
  if (seeds.surface === "web-game") {
    lines.push("", "@media (prefers-reduced-motion: reduce) {", "  :root {",
      ...["1", "2", "3", "juice-1", "juice-2", "juice-3"].map((name) => `    --dur-${name}: 0ms;`),
      "  }", "}");
  }
  return `${lines.join("\n")}\n`;
}

const colourValue = (hex) => ({
  colorSpace: "srgb",
  components: [1, 3, 5].map((at) => Number((parseInt(hex.slice(at, at + 2), 16) / 255).toFixed(6))),
  hex,
  alpha: 1,
});
const dimension = (value) => ({ $type: "dimension", $value: { value, unit: "px" } });
/** A solved role is an alias when the solve left its step alone, and a literal colour when it had to move it. */
const roleToken = (entry, wideValue) => ({
  $type: "color",
  $value: entry.alias && !entry.moved ? `{${entry.alias}}` : (wideValue ?? colourValue(entry.hex)),
});

function dtcgText(seeds, hash, scales, roles, scale, data, wide, finish) {
  const wideByKey = new Map((wide ?? []).map((entry) => [`${entry.key}.${entry.mode}`, entry]));
  // A colour with a P3 override is a display-p3 `$value` carrying its sRGB fallback as `hex` (US-DSN-020 AC7);
  // every other colour keeps today's srgb shape, byte for byte.
  const valueFor = (mapKey, hex) => {
    const entry = wideByKey.get(mapKey);
    return entry ? { colorSpace: "display-p3", components: entry.components, hex, alpha: 1 } : colourValue(hex);
  };
  const dtcg = { $description: `${MARKER(hash)} — do not edit; run ${SCRIPT} <design-system.md>` };
  for (const name of Object.keys(scales).sort()) {
    dtcg[name] = Object.fromEntries(
      [...Array(12).keys()].map((index) => [
        String(index + 1),
        Object.fromEntries(seeds.modes.map((mode) => [mode, { $type: "color", $value: valueFor(`${name}.${index + 1}.${mode}`, scales[name][mode][index].hex) }])),
      ]),
    );
  }
  if (data) {
    const dataGroup = (perMode, family) =>
      Object.fromEntries(
        perMode[seeds.modes[0]].map((_, index) => [
          String(index + 1),
          Object.fromEntries(seeds.modes.map((mode) => [mode, { $type: "color", $value: valueFor(`${family}.${index + 1}.${mode}`, perMode[mode][index]) }])),
        ]),
      );
    dtcg.data = dataGroup(data.series, "data");
    dtcg.seq = dataGroup(data.seq, "seq");
    dtcg.div = dataGroup(data.div, "div");
  }
  // The finish group (US-DSN-021): gradient tokens whose stops alias the scale steps, named by their kind.
  if (finish) {
    dtcg.finish = Object.fromEntries(
      seeds.modes.map((mode) => [
        mode,
        Object.fromEntries(
          finish.byMode[mode].map((token) => [
            String(token.n),
            {
              $type: "gradient",
              $value: token.stops.map((stop, index) => ({ color: `{${stop.alias}}`, position: index })),
              $extensions: { "dev.cpt.finish": finish.kind },
            },
          ]),
        ),
      ]),
    );
  }
  dtcg.role = Object.fromEntries(
    seeds.modes.map((mode) => [
      mode,
      Object.fromEntries(
        Object.keys(roles[mode]).sort().map((role) => [role, roleToken(roles[mode][role], roles[mode][role].alias ? valueFor(roles[mode][role].alias, roles[mode][role].hex) : null)]),
      ),
    ]),
  );
  dtcg.size = Object.fromEntries(scale.sizes.map((item) => [String(item.step), dimension(item.value)]));
  dtcg.space = Object.fromEntries(scale.spaces.map((item) => [String(item.step), dimension(item.value)]));
  // The container and the readable measure: one value each, and the measure is the one token in `ch`.
  dtcg.container = { $type: "dimension", $value: { value: scale.container, unit: "px" } };
  dtcg.measure = { $type: "dimension", $value: { value: scale.measure, unit: "ch" } };
  // The dense row heights (US-DSN-024): dimension tokens like the spaces; `--num` has no DTCG type and is CSS-only.
  if (scale.rows.length) {
    dtcg.row = Object.fromEntries(scale.rows.map((item) => [String(item.step), dimension(item.value)]));
  }
  dtcg.radius = Object.fromEntries(scale.radii.map((item) => [String(item.step), dimension(item.value)]));
  dtcg.duration = Object.fromEntries([
    ...scale.durations.map((item) => [String(item.step), { $type: "duration", $value: { value: item.value, unit: "ms" } }]),
    ...scale.juice.map((item) => [`juice-${item.step}`, { $type: "duration", $value: { value: item.value, unit: "ms" } }]),
  ]);
  dtcg.shadow = Object.fromEntries(
    scale.shadows.map((item) => {
      // `flat` keeps the token: a zero shadow is a shadow of nothing, where `$value: "none"` would not be DTCG.
      const shadow = item.shadow ?? { y: 0, blur: 0, spread: 0, alpha: 0 };
      return [
        String(item.step),
        {
          $type: "shadow",
          $value: {
            color: { ...colourValue(item.shadow ? scale.shadowInk : "#000000"), alpha: shadow.alpha },
            offsetX: { value: 0, unit: "px" },
            offsetY: { value: shadow.y, unit: "px" },
            blur: { value: shadow.blur, unit: "px" },
            spread: { value: shadow.spread, unit: "px" },
          },
        },
      ];
    }),
  );
  dtcg.font = Object.fromEntries(scale.fonts.map((font) => [font.name, { $type: "fontFamily", $value: [font.family, font.generic] }]));
  return `${JSON.stringify(sortedDeep(dtcg), null, 2)}\n`;
}

// ---------------------------------------------------------------------------------------------------------------
// Output paths and the CLI
// ---------------------------------------------------------------------------------------------------------------

/**
 * The project root: the nearest ancestor of the seed file holding a `.agents/` directory. Every installed project has
 * one, and `.git` is deliberately not used — a checkout that happens to sit inside an unrelated repository higher up
 * must never become the root. `null` when there is none, which the CLI reports as a seed error.
 */
export function projectRoot(file) {
  const start = path.dirname(path.resolve(file));
  for (let dir = start; ;) {
    const candidate = path.join(dir, ".agents");
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** The real parent of a target still inside the root: catches a symlinked directory the segment rules cannot see. */
function insideRepository(realRoot, target) {
  let dir = path.dirname(target);
  while (!fs.existsSync(dir)) {
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  let real;
  try {
    real = fs.realpathSync(dir);
  } catch {
    return false;
  }
  return real === realRoot || real.startsWith(realRoot + path.sep);
}

/** Absolute targets for the two output paths, or one problem line each when a target leaves the project root. */
export function outputTargets(root, seeds) {
  const problems = [];
  const targets = [];
  let realRoot;
  try {
    realRoot = fs.realpathSync(root);
  } catch {
    return { targets, problems: [`the project root ${root} is not readable — the seeds are read from a file`] };
  }
  for (const [key, rel] of [["out-css", seeds.outCss], ["out-dtcg", seeds.outDtcg], ...(seeds.outJs ? [["out-js", seeds.outJs]] : [])]) {
    const target = path.resolve(root, rel);
    if (!insideRepository(realRoot, target)) {
      problems.push(`${key} '${rel}' — allowed a path that resolves inside ${root}`);
      continue;
    }
    targets.push({ key, rel, path: target });
  }
  return { targets, problems };
}

function usage() {
  process.stderr.write(`usage: ${SCRIPT} <design-system.md> [--check]\n`);
}

/** One refusal line. A pinned step is named; both are, when the pair is pinned on both sides (§ AC5). */
function describe(failure) {
  if (failure.line) return failure.line;
  const head = failure.overrides.length
    ? `override${failure.overrides.length > 1 ? "s" : ""} ${failure.overrides.map((item) => `${item.key}=${item.hex}`).join(" and ")} ` +
      `${failure.overrides.length > 1 ? "fail" : "fails"} ${failure.fg} on ${failure.bg} (${failure.mode})`
    : `pair ${failure.fg} on ${failure.bg} (${failure.mode}) is unsolved`;
  return `${head} — ${failure.ratio.toFixed(2)}:1, needs ${failure.min}:1`;
}

const CSS_MARKER_LINE = /^\/\*\s*generated from seeds [0-9a-f]{12}\b/;
/** The tokens module's marker (US-DSN-027): the same `generated from seeds` line, as a JS comment. */
export const JS_MARKER_LINE = /^\/\/ generated from seeds [0-9a-f]{12}\b/;
const DTCG_MARKER_PREFIX = "generated from seeds ";

/** True when this file was written by this script: the CSS marker heads its first line, the DTCG one its description. */
function isGenerated(target, text) {
  if (target.key === "out-css" || target.key === "out-js")
    return (target.key === "out-css" ? CSS_MARKER_LINE : JS_MARKER_LINE).test(text.split("\n")[0] ?? "");
  try {
    const parsed = JSON.parse(text);
    return typeof parsed.$description === "string" && parsed.$description.startsWith(DTCG_MARKER_PREFIX);
  } catch {
    return false;
  }
}

/** Refuse to lose a file this script did not write: a target may be missing or carry the marker where it lives. */
function overwriteProblem(target) {
  if (!fileOps.exists(target.path)) return null;
  let text;
  try {
    text = fileOps.readFile(target.path);
  } catch {
    return { code: 1, message: `${target.key} ${target.rel} exists and cannot be read — refusing to overwrite it` };
  }
  if (isGenerated(target, text)) return null;
  const where = target.key === "out-dtcg" ? "its root $description" : "its first line";
  return { code: 2, message: `${target.key} ${target.rel} exists and ${where} does not start with the 'generated from seeds' marker — refusing to overwrite it` };
}

/**
 * Write both files beside their targets under an exclusive temporary name (`wx`, so a stale temp fails the run instead
 * of being clobbered), then rename both. If the second rename fails the first target is restored to what it held, or
 * removed when it did not exist, so a failure never leaves one output written and the other stale.
 */
export function writeOutputs(targets, contentFor) {
  const writes = targets.map((target) => ({ target, temp: `${target.path}.${process.pid}.tmp`, previous: undefined }));
  const attempted = [];
  try {
    for (const write of writes) {
      fs.mkdirSync(path.dirname(write.target.path), { recursive: true });
      fileOps.writeFile(write.temp, contentFor(write.target), { flag: "wx" });
    }
    for (const write of writes) {
      attempted.push(write);
      write.previous = fileOps.exists(write.target.path) ? fileOps.readFile(write.target.path) : null;
      fileOps.rename(write.temp, write.target.path);
    }
    return null;
  } catch (error) {
    for (const write of writes) {
      try {
        fileOps.unlink(write.temp);
      } catch {
        // the temp was never written, or the rename already moved it
      }
    }
    for (const write of attempted) {
      try {
        if (write.previous === null) fileOps.unlink(write.target.path);
        else if (write.previous !== undefined) fileOps.writeFile(write.target.path, write.previous);
      } catch {
        // best effort: the target may be the one whose rename failed, and it still holds its previous content
      }
    }
    return `cannot write ${error.path ?? "the outputs"}: ${error.message}`;
  }
}

/**
 * The `--check` logic, in-process: one row per output naming whether the file is there and whether its marker is the
 * seeds' hash. The verifier calls this instead of a child process, so a design record stays inside the 2 s doc budget
 * (US-DSN-008 § 5).
 */
export function outputState(root, seeds, built) {
  const { targets, problems } = outputTargets(root, seeds);
  const rows = targets.map((target) => {
    let existing = null;
    try {
      existing = fs.readFileSync(target.path, "utf8");
    } catch {
      existing = null;
    }
    const marker = existing === null ? null : MARKER_RE.exec(existing);
    return {
      key: target.key,
      rel: target.rel,
      path: target.path,
      text: existing,
      missing: existing === null,
      marker: marker ? marker[1] : null,
      hash: built.hash,
      current: Boolean(marker) && marker[1] === built.hash,
    };
  });
  return { rows, problems };
}

/**
 * What the two generated tables read, checked before they read it: a marker-only or hand-reshaped DTCG file must be a
 * finding, never a `TypeError` in the hook that runs on every docs edit (US-DSN-008 AC9). Takes the parsed file and
 * returns the first reason it is not what the generator writes, or `null` when it holds the expected tokens.
 */
/**
 * The tokens module a canvas reads (US-DSN-027): every colour the CSS holds, as plain `#rrggbb` per mode, behind
 * one `colours` export — roles resolved, scale steps and data colours as written. sRGB only: a wide-gamut page
 * keeps its fallback hexes here, exactly as the CSS fallback block holds them.
 */
export function jsText(seeds, hash, roles, scales, data) {
  const byMode = {};
  for (const mode of [...seeds.modes].sort()) {
    const colours = {};
    for (const role of Object.keys(roles[mode])) colours[role] = roles[mode][role].hex;
    for (const name of Object.keys(scales)) {
      scales[name][mode].forEach((item, index) => {
        colours[`${name}-${index + 1}`] = item.hex;
      });
    }
    if (data) {
      data.series[mode].forEach((hex, index) => {
        colours[`data-${index + 1}`] = hex;
      });
      data.seq[mode].forEach((hex, index) => {
        colours[`seq-${index + 1}`] = hex;
      });
      data.div[mode].forEach((hex, index) => {
        colours[`div-${index + 1}`] = hex;
      });
    }
    byMode[mode] = Object.fromEntries(Object.keys(colours).sort().map((key) => [key, colours[key]]));
  }
  return `// ${MARKER(hash)} — do not edit; run ${SCRIPT} <design-system.md>\nexport const colours = ${JSON.stringify(byMode, null, 2)};\n`;
}

export function tokensFault(dtcg, seeds) {
  if (!dtcg || typeof dtcg !== "object" || Array.isArray(dtcg)) return "is not a JSON object";
  for (const mode of seeds.modes) {
    const roles = dtcg.role?.[mode];
    if (!roles || typeof roles !== "object") return `holds no role set for ${mode}`;
    // Exactly the roles the colour table renders: one the generator does not write is as unusable as a missing one.
    // Which roles those are depends on the record: the accent2 roles exist only with a `color-accent` (US-DSN-019),
    // so a none file holding one derives it from no token, and an accent file missing one is unusable by name.
    const hasAccent = Boolean(seeds?.colorAccent);
    const dense = denseSurface(seeds);
    const expected = [
      ...Object.keys(ROLE_STEPS).filter((role) =>
        (hasAccent || ROLE_STEPS[role][0] !== "accent") && (dense || (role !== "info" && role !== "idle"))),
      "accent-fg",
      ...(hasAccent ? ["accent2-fg"] : []),
    ];
    for (const role of Object.keys(roles).sort()) {
      if (!expected.includes(role)) return `holds role ${role}, which no token derives from`;
    }
    for (const role of expected) {
      const value = roles[role]?.$value;
      if (value === null || (typeof value !== "string" && typeof value !== "object")) {
        return `holds no usable $value for role ${role} (${mode})`;
      }
      if (typeof value === "string") {
        const [scale, step] = value.replace(/[{}]/g, "").split(".");
        const target = dtcg[scale]?.[step]?.[mode]?.$value;
        if (!target || !HEX.test(target.hex ?? "")) return `role ${role} (${mode}) aliases ${value}, which does not resolve`;
      } else if (!HEX.test(value.hex ?? "")) {
        return `role ${role} (${mode}) carries no hex colour`;
      }
    }
  }
  // The data groups, when the record writes any: exactly the count `data-series` names, each step a usable hex in
  // every mode — a shorter group is a file this generator did not write (US-DSN-022 AC9).
  const series = seeds?.dataSeries >= 1 ? seeds.dataSeries : 0;
  for (const [group, count] of [["data", series], ["seq", series ? 9 : 0], ["div", series ? 11 : 0]]) {
    const steps = dtcg[group];
    const holds =
      count === 0
        ? steps === undefined
        : steps && typeof steps === "object" && !Array.isArray(steps)
          && Object.keys(steps).length === count
          && [...Array(count).keys()].every((index) => seeds.modes.every((mode) => HEX.test(steps[String(index + 1)]?.[mode]?.$value?.hex ?? "")));
    if (!holds) return `holds a ${group} group that does not match data-series ${series}`;
  }
  // The finish group (US-DSN-021): exactly the three tokens a non-flat finish writes, aliased to the stops it names;
  // under a flat record any finish group is one this generator did not write.
  const finishKind = seeds?.finish && seeds.finish !== "flat" ? seeds.finish : null;
  if (!finishKind) {
    if (dtcg.finish !== undefined) return "holds a finish group, which no seed asks for";
  } else {
    for (const mode of seeds.modes) {
      for (let n = 1; n <= 3; n += 1) {
        const stops = FINISHES[finishKind][n].stops;
        const value = dtcg.finish?.[mode]?.[String(n)]?.$value;
        const holds =
          Array.isArray(value) &&
          value.length === 2 &&
          value.every((stop, index) => {
            const [scale, step] = stops[index];
            return stop.color === `{${scale}.${step}.${mode}}` && HEX.test(dtcg[scale]?.[step]?.[mode]?.$value?.hex ?? "");
          });
        if (!holds) return `holds no usable finish-${n} (${mode}) for finish ${finishKind}`;
      }
    }
  }
  // The row group (US-DSN-024): exactly the three dimension steps a dense surface writes; under `page` any row
  // group is one this generator did not write.
  if (!denseSurface(seeds)) {
    if (dtcg.row !== undefined) return "holds a row group, which no surface asks for";
  } else {
    for (let step = 1; step <= 3; step += 1) {
      const value = dtcg.row?.[String(step)]?.$value;
      if (!value || typeof value.value !== "number" || value.unit !== "px") return `holds no usable dimension for row ${step}`;
    }
  }
  if (!dtcg.size || typeof dtcg.size !== "object") return "holds no size tokens";
  for (const step of Object.keys(dtcg.size)) {
    if (typeof dtcg.size[step]?.$value?.value !== "number") return `size ${step} has no numeric value`;
  }
  if (!dtcg.font || typeof dtcg.font !== "object") return "holds no font tokens";
  for (const name of Object.keys(dtcg.font)) {
    const value = dtcg.font[name]?.$value;
    if (!Array.isArray(value) || !value.length || value.some((item) => typeof item !== "string")) {
      return `font ${name} is not a list of families`;
    }
  }
  return null;
}

/**
 * What a design record's checks and its two tables need from one reading: the generated files with their markers, and
 * the DTCG file parsed — or `null` when its marker is not the seeds' hash, it does not parse, or it does not hold the
 * tokens the tables read. Called once per record per verifier run, so the file is read once and parsed once
 * (US-DSN-008 AC9).
 */
export function generatedTokens(root, seeds) {
  const state = outputState(root, seeds, build(seeds));
  const row = state.rows.find((item) => item.key === "out-dtcg");
  if (state.problems.length || !state.rows.every((item) => item.current) || !row) return { state, dtcg: null };
  let parsed;
  try {
    parsed = JSON.parse(row.text);
  } catch {
    return { state, dtcg: null };
  }
  return { state, dtcg: tokensFault(parsed, seeds) === null ? parsed : null };
}

function main() {
  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith("-"));
  const unknown = args.filter((arg) => arg.startsWith("-") && arg !== "--check");
  if (!file || unknown.length) {
    usage();
    return 2;
  }
  const checkOnly = args.includes("--check");

  const listProblems = fontListProblems();
  if (listProblems.length) {
    for (const problem of listProblems) process.stderr.write(`design-tokens: ${FONT_LIST} ${problem}\n`);
    process.stderr.write("design-tokens: nothing written\n");
    return 2;
  }

  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    process.stderr.write(`design-tokens: cannot read ${file}\n`);
    return 2;
  }

  const { seeds, problems } = readSeeds(text);
  if (problems.length) {
    for (const problem of problems) process.stderr.write(`design-tokens: ${problem}\n`);
    return 2;
  }

  const root = projectRoot(file);
  if (root === null) {
    process.stderr.write(`design-tokens: cannot find the project root above ${file} — the seeds live in a project whose root holds a .agents/ directory\n`);
    return 2;
  }

  const targets = outputTargets(root, seeds);
  if (targets.problems.length) {
    for (const problem of targets.problems) process.stderr.write(`design-tokens: ${problem}\n`);
    return 2;
  }

  const built = build(seeds);
  if (built.failures.length) {
    for (const failure of built.failures) process.stderr.write(`design-tokens: ${describe(failure)}\n`);
    process.stderr.write("design-tokens: nothing written\n");
    return 1;
  }
  for (const message of built.messages) process.stdout.write(`design-tokens: ${message}\n`);
  for (const warning of built.warnings) process.stderr.write(`design-tokens: warning: ${warning}\n`);

  if (checkOnly) {
    const { rows } = outputState(root, seeds, built);
    let failure = false;
    for (const row of rows) {
      if (row.missing) {
        process.stderr.write(`design-tokens: ${row.rel} is missing — run ${SCRIPT} ${file}\n`);
        failure = true;
      } else if (!row.current) {
        process.stderr.write(`design-tokens: ${row.rel} is stale — its marker is ${row.marker ?? "absent"}, the seeds hash to ${built.hash}; run ${SCRIPT} ${file}\n`);
        failure = true;
      }
    }
    if (!failure) process.stdout.write(`design-tokens: ${rows.map((row) => row.rel).join(" and ")} are in sync (${built.hash})\n`);
    return failure ? 1 : 0;
  }

  for (const target of targets.targets) {
    const problem = overwriteProblem(target);
    if (problem) {
      process.stderr.write(`design-tokens: ${problem.message}\n`);
      return problem.code;
    }
  }
  const failure = writeOutputs(targets.targets, (target) => built.files.find((item) => item.path === target.rel).content);
  if (failure) {
    process.stderr.write(`design-tokens: ${failure}\n`);
    return 1;
  }
  for (const target of targets.targets) process.stdout.write(`design-tokens: wrote ${target.rel} (${built.hash})\n`);
  return 0;
}

if (process.argv[1] && isMain(import.meta.url)) {
  process.exitCode = main();
}
