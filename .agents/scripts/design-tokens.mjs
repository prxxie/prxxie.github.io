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
  fg: ["neutral", 12],
  danger: ["danger", 11],
  success: ["success", 11],
  warning: ["warning", 11],
};

/** The roles § 4 calls text: each is read on every ground a control can sit on, not only the page. */
const TEXT_ROLES = ["fg", "muted", "accent", "accent-text", "danger", "success", "warning"];
/** The grounds a control sits on: the page, a panel, and the brand wash. */
const CONTROL_GROUNDS = ["bg", "panel", "accent-soft"];

/**
 * Every pair § 4 checks: `accent-fg` on the fill it sits on, every text role on every control ground at 4.5:1, and
 * `--edge` and `--focus` on the same three grounds at the 3:1 a boundary owes (US-DSN-012 AC8, US-DSN-014 AC3).
 * `--line` is in neither list: it identifies no control, so it owes no contrast. `check-contrast.mjs` checks the same
 * list, and `test_focus_and_line_clear_every_ground` holds the two to each other.
 */
export const PAIRS = [
  { fg: "accent-fg", bg: "accent-fill", min: 4.5 },
  ...TEXT_ROLES.flatMap((fg) => CONTROL_GROUNDS.map((bg) => ({ fg, bg, min: 4.5 }))),
  ...["focus", "edge"].flatMap((fg) => CONTROL_GROUNDS.map((bg) => ({ fg, bg, min: 3 }))),
];

/** OKLCH lightness per step: light mode is a tint ladder off a near-white ground, dark mode its own, not an inversion. */
const STEPS_LIGHT = [0.99, 0.972, 0.948, 0.918, 0.884, 0.842, 0.766, 0.672, 0.56, 0.50, 0.44, 0.30];
const STEPS_DARK = [0.16, 0.20, 0.24, 0.28, 0.32, 0.40, 0.52, 0.60, 0.66, 0.72, 0.80, 0.96];
/** Chroma per step, bell-shaped around the solid step: step 1 and step 12 are nearly neutral, step 9 is the seed. */
const CHROMA_BELL = [0.08, 0.16, 0.30, 0.44, 0.60, 0.78, 0.92, 1.00, 1.00, 0.92, 0.72, 0.45];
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
const STATUS = { danger: 27, success: 145, warning: 80 };
const STATUS_CHROMA = 0.15;
/** Steps solved for contrast, and the minimum each must reach against the grounds it is drawn on. */
const SOLVED = [
  ["neutral", 7, 3],
  ["brand", 8, 3],
  ["neutral", 11, 4.5],
  ["neutral", 12, 4.5],
  ["brand", 11, 4.5],
  ["danger", 11, 4.5],
  ["success", 11, 4.5],
  ["warning", 11, 4.5],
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

/** A colour carried through generation: the OKLCH it was built from, the chroma it could keep, and its hex. */
const fromOklch = (l, c, h) => {
  const chroma = reduceChroma(l, c, h);
  return { l, c: chroma, h, hex: hexFromOklch(l, chroma, h) };
};
const fromHex = (hex) => ({ ...hexToOklch(hex), hex: hex.toLowerCase() });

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

/** Mix a status hue a fifth of the way toward the neutral hue, so a status reads as part of the same palette. */
const tilt = (hue, neutralHue) => {
  const delta = ((neutralHue - hue + 540) % 360) - 180;
  return (hue + delta * 0.2 + 360) % 360;
};

// ---------------------------------------------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------------------------------------------

/** Twelve steps per mode for one scale, with step 9 replaced by the seed colour when there is one. `tint` is the
 *  neutral scale's own: how far its three ground steps move, and 0 for every other scale. */
function makeScale(seeds, hue, chroma, seedHex, tint = { l: 0, c: 0 }) {
  const out = {};
  const seed = seedHex ? hexToOklch(seedHex) : null;
  for (const mode of seeds.modes) {
    const targets = mode === "light" ? STEPS_LIGHT : STEPS_DARK;
    out[mode] = targets.map((target, index) => {
      if (seed && index === 8) {
        // The seed is step 9 in light mode, exactly as recorded. Dark mode is generated, not the seed dimmed.
        return mode === "light" ? fromHex(seedHex) : fromOklch(Math.max(seed.l, target), seed.c, seed.h);
      }
      const ground = GROUND_TINT[mode][index];
      const lightness = ground ? target + ground.l * tint.l : target;
      const groundChroma = ground ? ground.c * tint.c : 0;
      return fromOklch(lightness, chroma * CHROMA_BELL[index] + groundChroma, hue);
    });
  }
  return out;
}

/**
 * Every ground a control or a text role can sit on: the page, a panel, and the brand wash (US-DSN-012 AC8). Solving
 * against all three covers the darkest of them — the binding one in light mode — and the lightest, which is what binds
 * in dark mode.
 */
const groundsOf = (mode, scales) => [scales.neutral[mode][0].hex, scales.neutral[mode][1].hex, scales.brand[mode][2].hex];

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
 * `--accent-fg`: text on `--accent-fill`. Both neutral ends are walked — toward white from the light one, toward black
 * from the dark one — because a mid-luminance fill can need either (pure black reads on `#ff0000`, not white), then
 * the nearer result wins. Pure black or white is the fallback when a walk never reaches 4.5:1.
 */
function accentForeground(scales, mode) {
  const fill = scales.brand[mode][8].hex;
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
  const shadows = seeds.elevation === "flat"
    ? [1, 2, 3].map((step) => ({ step, shadow: null }))
    : SHADOW_SET[seeds.elevation].map((shadow, index) => ({ step: index + 1, shadow }));
  const mono = seeds.fontMono === "none" ? "ui-monospace" : seeds.fontMono;
  const fonts = [
    { name: "display", family: seeds.fontDisplay, generic: genericFor("display", seeds.fontDisplay) },
    { name: "body", family: seeds.fontBody, generic: genericFor("body", seeds.fontBody) },
    { name: "mono", family: mono, generic: genericFor("mono", mono) },
  ];
  return { sizes, spaces, radii, durations, shadows, fonts, container: round(CONTAINER_PX * density), measure: round(MEASURE_CH * density) };
}

const px = (value) => `${value}px`;
const familyCss = (family) => (UNQUOTED.has(family) ? family : `"${family}"`);
const shadowCss = (shadow) => `0px ${px(shadow.y)} ${px(shadow.blur)} ${px(shadow.spread)} rgb(0 0 0 / ${shadow.alpha})`;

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
  for (const mode of seeds.modes) {
    for (const [name, step] of SOLVED) {
      const key = `${name}.${step}.${mode}`;
      if (overridden.has(key)) continue;
      const failing = PAIRS.find(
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
export function build(seeds) {
  const hash = seedsHash(seeds);
  const neutral = NEUTRAL[seeds.colorNeutral];
  const brand = hexToOklch(seeds.colorBrand);

  const scales = {
    neutral: makeScale(seeds, neutral.h, neutral.c * seeds.colorChroma, null, {
      // The lightness step moves every ground, `pure` included: a full tint may not leave a direction a near-white.
      l: seeds.groundTint,
      // The chroma step needs a hue to tint toward, and `pure` has none (§ 5).
      c: neutral.c === 0 ? 0 : seeds.groundTint,
    }),
    brand: makeScale(seeds, brand.h, brand.c, seeds.colorBrand),
  };
  for (const [name, hue] of Object.entries(STATUS)) {
    scales[name] = makeScale(seeds, tilt(hue, neutral.h), STATUS_CHROMA * seeds.colorChroma);
  }
  if (seeds.colorAccent) {
    const accent = hexToOklch(seeds.colorAccent);
    scales.accent = makeScale(seeds, accent.h, accent.c, seeds.colorAccent);
  }

  const changed = {};
  for (const mode of seeds.modes) {
    for (const [name, step, min] of SOLVED) {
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
      const alias = `${scale}.${step}.${mode}`;
      roles[mode][role] = { hex: scales[scale][mode][step - 1].hex, alias, moved: changed[alias] === true };
    }
    const foreground = accentForeground(scales, mode);
    roles[mode]["accent-fg"] = { hex: foreground.hex, alias: null, moved: false, colour: foreground };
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

  const colours = [];
  for (const [name, modes] of Object.entries(scales)) {
    for (const mode of seeds.modes) {
      modes[mode].forEach((colour, index) => colours.push({ key: `${name}.${index + 1}.${mode}`, ...colour }));
    }
  }
  for (const mode of seeds.modes) colours.push({ key: `role.accent-fg.${mode}`, ...roles[mode]["accent-fg"].colour });

  const scale = metrics(seeds);
  const css = cssText(seeds, hash, roles, scale);
  const dtcg = dtcgText(seeds, hash, scales, roles, scale);
  return {
    hash,
    css,
    dtcg,
    files: [
      { path: seeds.outCss, content: css },
      { path: seeds.outDtcg, content: dtcg },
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
function cssText(seeds, hash, roles, scale) {
  const other = seeds.groundDefault === "light" ? "dark" : "light";
  const base = Object.keys(roles[seeds.groundDefault]).sort().map((role) => `  --${role}: ${roles[seeds.groundDefault][role].hex};`);
  for (const item of scale.sizes) base.push(`  --fs-${item.step}: ${px(item.value)};`);
  for (const item of scale.spaces) base.push(`  --space-${item.step}: ${px(item.value)};`);
  base.push(`  --container: ${px(scale.container)};`);
  base.push(`  --measure: ${scale.measure}ch;`);
  for (const item of scale.radii) base.push(`  --radius-${item.step}: ${px(item.value)};`);
  for (const item of scale.shadows) base.push(`  --shadow-${item.step}: ${item.shadow ? shadowCss(item.shadow) : "none"};`);
  for (const item of scale.durations) base.push(`  --dur-${item.step}: ${item.value}ms;`);
  for (const font of scale.fonts) base.push(`  --f-${font.name}: ${familyCss(font.family)}, ${font.generic};`);

  const lines = [
    `/* ${MARKER(hash)} — do not edit; run ${SCRIPT} <design-system.md> */`,
    ":root {",
    ...base,
    "}",
  ];
  if (seeds.modes.includes(other)) {
    lines.push("", `@media (prefers-color-scheme: ${other}) {`, "  :root {");
    for (const role of Object.keys(roles[other]).sort()) lines.push(`    --${role}: ${roles[other][role].hex};`);
    lines.push("  }", "}");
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
const roleToken = (entry) => ({ $type: "color", $value: entry.alias && !entry.moved ? `{${entry.alias}}` : colourValue(entry.hex) });

function dtcgText(seeds, hash, scales, roles, scale) {
  const dtcg = { $description: `${MARKER(hash)} — do not edit; run ${SCRIPT} <design-system.md>` };
  for (const name of Object.keys(scales).sort()) {
    dtcg[name] = Object.fromEntries(
      [...Array(12).keys()].map((index) => [
        String(index + 1),
        Object.fromEntries(seeds.modes.map((mode) => [mode, { $type: "color", $value: colourValue(scales[name][mode][index].hex) }])),
      ]),
    );
  }
  dtcg.role = Object.fromEntries(
    seeds.modes.map((mode) => [
      mode,
      Object.fromEntries(Object.keys(roles[mode]).sort().map((role) => [role, roleToken(roles[mode][role])])),
    ]),
  );
  dtcg.size = Object.fromEntries(scale.sizes.map((item) => [String(item.step), dimension(item.value)]));
  dtcg.space = Object.fromEntries(scale.spaces.map((item) => [String(item.step), dimension(item.value)]));
  // The container and the readable measure: one value each, and the measure is the one token in `ch`.
  dtcg.container = { $type: "dimension", $value: { value: scale.container, unit: "px" } };
  dtcg.measure = { $type: "dimension", $value: { value: scale.measure, unit: "ch" } };
  dtcg.radius = Object.fromEntries(scale.radii.map((item) => [String(item.step), dimension(item.value)]));
  dtcg.duration = Object.fromEntries(
    scale.durations.map((item) => [String(item.step), { $type: "duration", $value: { value: item.value, unit: "ms" } }]),
  );
  dtcg.shadow = Object.fromEntries(
    scale.shadows.map((item) => {
      // `flat` keeps the token: a zero shadow is a shadow of nothing, where `$value: "none"` would not be DTCG.
      const shadow = item.shadow ?? { y: 0, blur: 0, spread: 0, alpha: 0 };
      return [
        String(item.step),
        {
          $type: "shadow",
          $value: {
            color: { colorSpace: "srgb", components: [0, 0, 0], hex: "#000000", alpha: shadow.alpha },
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
  for (const [key, rel] of [["out-css", seeds.outCss], ["out-dtcg", seeds.outDtcg]]) {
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
  const head = failure.overrides.length
    ? `override${failure.overrides.length > 1 ? "s" : ""} ${failure.overrides.map((item) => `${item.key}=${item.hex}`).join(" and ")} ` +
      `${failure.overrides.length > 1 ? "fail" : "fails"} ${failure.fg} on ${failure.bg} (${failure.mode})`
    : `pair ${failure.fg} on ${failure.bg} (${failure.mode}) is unsolved`;
  return `${head} — ${failure.ratio.toFixed(2)}:1, needs ${failure.min}:1`;
}

const CSS_MARKER_LINE = /^\/\*\s*generated from seeds [0-9a-f]{12}\b/;
const DTCG_MARKER_PREFIX = "generated from seeds ";

/** True when this file was written by this script: the CSS marker heads its first line, the DTCG one its description. */
function isGenerated(target, text) {
  if (target.key === "out-css") return CSS_MARKER_LINE.test(text.split("\n")[0] ?? "");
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
  const where = target.key === "out-css" ? "its first line" : "its root $description";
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
export function tokensFault(dtcg, seeds) {
  if (!dtcg || typeof dtcg !== "object" || Array.isArray(dtcg)) return "is not a JSON object";
  for (const mode of seeds.modes) {
    const roles = dtcg.role?.[mode];
    if (!roles || typeof roles !== "object") return `holds no role set for ${mode}`;
    // Exactly the roles the colour table renders: one the generator does not write is as unusable as a missing one.
    for (const role of Object.keys(roles).sort()) {
      if (!Object.hasOwn(ROLE_STEPS, role) && role !== "accent-fg") return `holds role ${role}, which no token derives from`;
    }
    for (const role of [...Object.keys(ROLE_STEPS), "accent-fg"]) {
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
