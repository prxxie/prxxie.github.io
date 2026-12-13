#!/usr/bin/env node
/**
 * The seed schema of a design record: read the flat front-matter keys of US-DSN-007 § 4, validate them without
 * repairing them, and hash what decides the output.
 *
 * Seeds are the one fact ADR-0018 keeps; everything else is derived. So this module is deliberately strict: a missing
 * key, an unknown key, a value outside its range, a number that only looks numeric (`0x10`, `1e1`, `" 16"`), a
 * duplicated override and an output path that leaves the repository are one line each, and nothing is generated until
 * the set is clean. Nothing here writes a file.
 *
 * Node standard library only (NFR-03).
 */
import crypto from "node:crypto";
import path from "node:path";

import { parseFrontmatter } from "./frontmatter.mjs";

/**
 * Bumped when generation changes in a way the seeds do not describe: an upgrade then makes the outputs stale. The
 * version enters the hash as this value only for a record whose output the bump changes, and as
 * `BASELINE_VERSION` for one it does not (US-DSN-019): bumping the shared version for an accent-only change would
 * make every record that names `color-accent: none` stale for no decision it made.
 */
export const TOKENS_VERSION = 6;
/** The version a record hashes at when the current bump changed nothing for it — today, a record without an accent. */
export const BASELINE_VERSION = 5;

/** The seeds, in the order § 4 lists them. `overrides`, `ladder`, `chroma-curve`, `hue-shift`, `neutral-chroma`,
 *  `shadow-tint` and `data-series` are optional. */
export const SEED_KEYS = [
  "design", "direction", "locales", "color-brand", "color-accent", "color-neutral", "color-chroma", "ladder",
  "chroma-curve", "hue-shift", "neutral-chroma", "shadow-tint", "data-series", "gamut", "finish", "ground-tint", "ground-default", "modes", "font-display", "font-body", "font-mono", "type-base",
  "type-ratio", "space-base", "density", "radius", "elevation", "motion", "surface", "overrides", "out-css", "out-dtcg", "out-js",
];

/** The scales an override may name; `accent` exists only when `color-accent` is a colour. */
const SCALE_NAMES = ["brand", "danger", "neutral", "success", "warning"];

const ENUMS = {
  "color-neutral": ["warm", "cool", "pure"],
  ladder: ["even", "high-key", "low-key"],
  "chroma-curve": ["bell", "even", "vivid", "muted"],
  gamut: ["srgb", "p3"],
  finish: ["flat", "gradient", "grain"],
  "ground-default": ["light", "dark"],
  density: ["compact", "regular", "airy"],
  elevation: ["flat", "soft", "layered"],
  surface: ["page", "dashboard", "web-game"],
};

const NUMBERS = {
  "color-chroma": { min: 0, max: 1 },
  "neutral-chroma": { min: 0, max: 0.04 },
  "shadow-tint": { min: 0, max: 1 },
  "ground-tint": { min: 0, max: 1 },
  "type-base": { min: 14, max: 20 },
  "type-ratio": { min: 1.067, max: 1.5 },
  radius: { min: 0, max: 24 },
  motion: { min: 0, max: 3 },
};

const OUTPUTS = [["out-css", ".css"], ["out-dtcg", ".json"]];

/**
 * The one definition of `ground-tint`: the template's comment, `cpt-design/references/axes.md`, the public contract and
 * the story each repeat this sentence verbatim, so no document describes a different tint (US-DSN-012 § 4).
 */
export const GROUND_TINT_RULE =
  "chroma of neutral steps 1–3 toward the color-neutral hue, plus up to 0.04 lower lightness in light mode; 0 is today's output";

/**
 * What each seed may hold, in the words its error message and the template's front-matter comment use. One fact, two
 * readers: `--fix` never regenerates a template, so `test_template_seed_keys_carry_the_schema_s_allowed_values` holds
 * `.agents/templates/design-system.md` to this table instead (US-DSN-009 § 5).
 */
export const SEED_RULES = {
  design: "1",
  direction: "a lowercase slug, e.g. reconcile-the-record",
  locales: "a list of BCP 47 primary tags, e.g. [en, vi]",
  "color-brand": "#rrggbb",
  "color-accent": "#rrggbb or none — only when it is a colour does it also write --accent2-fill, --accent2-soft, --accent2-text and --accent2-fg, solved like the brand roles",
  "color-neutral": "warm · cool · pure",
  "color-chroma": "0 … 1",
  ladder: "even · high-key · low-key",
  "chroma-curve": "bell · even · vivid · muted",
  "hue-shift": "-30 … 30 (degrees)",
  "neutral-chroma": "0 … 0.04",
  "shadow-tint": "0 … 1",
  "data-series": "0 … 8 — how many categorical series colours to write; 0 writes no data colours",
  gamut: "srgb · p3",
  finish: "flat · gradient · grain",
  "ground-tint": `0 … 1 — ${GROUND_TINT_RULE}`,
  "ground-default": "light · dark",
  modes: "[light] or [light, dark]",
  "font-display": "a family name",
  "font-body": "a family name",
  "font-mono": "a family name or none",
  "type-base": "14 … 20 (px)",
  "type-ratio": "1.067 … 1.5",
  "space-base": "4 or 8",
  density: "compact · regular · airy",
  radius: "0 … 24 (px)",
  elevation: "flat · soft · layered",
  motion: "0 … 3",
  surface: "page · dashboard · web-game",
  overrides: "<scale>.<1-12>.<light|dark>=#rrggbb",
  "out-css": "a repository-relative path ending .css",
  "out-dtcg": "a repository-relative path ending .json",
  "out-js": "a repository-relative path ending .js or .mjs",
};

const HEX = /^#[0-9a-f]{6}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A number is parsed only when it is written as one: `0x10`, `1e1` and `" 16"` are seed errors, not repairs. */
const NUMBER = /^\d+(?:\.\d+)?$/;
/** A signed number, held to the same written-as-one rule: `+5`, `1e1` and `" 5"` are seed errors, not repairs. */
const SIGNED_NUMBER = /^-?\d+(?:\.\d+)?$/;
const HUE_SHIFT_RANGE = { min: -30, max: 30 };
const LOCALE = /^[a-z]{2,3}$/i;
/** A family a seed may name — the same rule `tools/fonts/build-fonts-vi.mjs` holds the generated list to. */
export const FAMILY = /^[A-Za-z][A-Za-z0-9 .-]*$/;
const OVERRIDE = /^([a-z]+)\.(1[0-2]|[1-9])\.(light|dark)=#([0-9a-f]{6})$/i;

const NO_FRONT_MATTER = "no front matter — the seeds live in a '---' block at the top of the file";

const quote = (value) => (typeof value === "string" ? `'${value}'` : String(value));

/** The three readers a validator needs: a problem line, a scalar, and a list. */
function reader(meta, problems) {
  return {
    problem: (key, shown, allowed) => problems.push(`${key} ${shown} — allowed ${allowed}`),
    scalar: (key) => {
      const value = meta.get(key);
      return typeof value === "string" && value !== "" ? value : null;
    },
    list: (key) => {
      const value = meta.get(key);
      if (Array.isArray(value)) return value.filter((item) => item !== "");
      return typeof value === "string" && value !== "" ? [value] : [];
    },
  };
}

function unknownKeys(meta, { problem }) {
  for (const key of [...meta.keys()].sort()) {
    if (!SEED_KEYS.includes(key)) problem(key, "is not a seed key", SEED_KEYS.join(", "));
  }
}

function hexOf(key, { problem, scalar }) {
  const allowed = SEED_RULES[key];
  const value = scalar(key);
  if (value === null) {
    problem(key, "is empty", `${allowed} — write it quoted, an unquoted # opens a comment`);
    return null;
  }
  if (!HEX.test(value)) {
    problem(key, quote(value), allowed);
    return null;
  }
  return value.toLowerCase();
}

function enumOf(key, { problem, scalar }) {
  const value = scalar(key);
  const allowed = SEED_RULES[key];
  if (value === null) problem(key, "is missing", allowed);
  else if (!ENUMS[key].includes(value)) problem(key, quote(value), allowed);
  return ENUMS[key].includes(value) ? value : null;
}

/** An optional enum seed: absent is the identity value, so a record that never names it is the record of before. */
function optionalEnumOf(key, input, fallback) {
  return input.scalar(key) === null ? fallback : enumOf(key, input);
}

function numberOf(key, { problem, scalar }) {
  const { min, max } = NUMBERS[key];
  const allowed = SEED_RULES[key];
  const value = scalar(key);
  if (value === null) {
    problem(key, "is missing", allowed);
    return null;
  }
  if (!NUMBER.test(value)) {
    problem(key, quote(value), allowed);
    return null;
  }
  const parsed = Number(value);
  if (parsed < min || parsed > max) {
    problem(key, quote(value), allowed);
    return null;
  }
  return parsed;
}

/** `design`, `direction`, `locales` and `modes`: the keys that say what this record is for. */
function readMeta(input) {
  const { problem, scalar, list } = input;
  const design = scalar("design");
  if (design === null) problem("design", "is missing", SEED_RULES.design);
  else if (design !== "1") problem("design", quote(design), SEED_RULES.design);

  const direction = scalar("direction");
  if (direction === null) problem("direction", "is missing", SEED_RULES.direction);
  else if (!SLUG.test(direction)) problem("direction", quote(direction), SEED_RULES.direction);

  const locales = list("locales");
  if (!locales.length) problem("locales", "is missing", SEED_RULES.locales);
  for (const locale of locales) {
    if (!LOCALE.test(locale)) problem("locales", `holds ${quote(locale)}`, SEED_RULES.locales);
  }

  const modes = list("modes");
  const modesValid = modes.length > 0 && modes[0] === "light"
    && modes.every((mode) => mode === "light" || mode === "dark") && new Set(modes).size === modes.length;
  if (!modes.length) problem("modes", "is missing", SEED_RULES.modes);
  else if (!modesValid) problem("modes", quote(modes.join(", ")), SEED_RULES.modes);

  return { design: 1, direction, locales, modes, modesValid };
}

/** A signed number seed (`hue-shift`): written as one, `-0` normalised to the identity `0`. */
function signedNumberOf(key, { problem, scalar }) {
  const { min, max } = HUE_SHIFT_RANGE;
  const allowed = SEED_RULES[key];
  const value = scalar(key);
  if (value === null || !SIGNED_NUMBER.test(value)) {
    problem(key, value === null ? "is missing" : quote(value), allowed);
    return null;
  }
  const parsed = Number(value);
  if (parsed < min || parsed > max) {
    problem(key, quote(value), allowed);
    return null;
  }
  return parsed === 0 ? 0 : parsed;
}

/** An optional number seed: absent is the fallback (`0`, or `null` where absence itself is the identity). */
function optionalNumberOf(key, input, fallback, read = numberOf) {
  return input.scalar(key) === null ? fallback : read(key, input);
}

/**
 * The colour depth: how far the hue drifts across a scale, how much chroma the neutral carries, and how far the
 * shadows take the brand hue (US-DSN-018). All optional; `hue-shift` and `shadow-tint` are identity at `0`, and
 * `neutral-chroma` has no identity value — absent, the neutral keeps today's `0.012 x color-chroma`. A seed that can
 * change nothing beside it is refused, naming both keys.
 */
function readColourDepth(input, { colorNeutral, elevation }) {
  const hueShift = optionalNumberOf("hue-shift", input, 0, signedNumberOf);
  const neutralChroma = optionalNumberOf("neutral-chroma", input, null);
  const shadowTint = optionalNumberOf("shadow-tint", input, 0);
  const shown = (key) => quote(input.scalar(key));
  if (neutralChroma !== null && neutralChroma > 0 && colorNeutral === "pure") {
    input.problem("neutral-chroma", `${shown("neutral-chroma")} with color-neutral 'pure'`, "0 when color-neutral is pure — a pure neutral carries no chroma");
  }
  if (shadowTint !== null && shadowTint > 0 && elevation === "flat") {
    input.problem("shadow-tint", `${shown("shadow-tint")} with elevation 'flat'`, "0 when elevation is flat — a flat elevation casts no shadow");
  }
  return { hueShift, neutralChroma, shadowTint };
}

/**
 * How many categorical series colours a chart gets (US-DSN-022): an integer `0 … 8`, absent the same as `0`, and
 * unlike the number seeds a fraction is refused — a chart cannot have two and a half series. The ramps are written
 * whenever the count is above `0`; the seed is hashed only then, so the identity changes no byte and no marker.
 */
function readDataSeries(input) {
  const raw = input.scalar("data-series");
  if (raw === null) return { dataSeries: 0 };
  if (!/^\d+$/.test(raw) || Number(raw) > 8) {
    input.problem("data-series", quote(raw), SEED_RULES["data-series"]);
    return { dataSeries: 0 };
  }
  return { dataSeries: Number(raw) };
}

/** The rhythm: the lightness ladder and the chroma curve, both optional and both identity at their default. */
function readRhythm(input) {
  return {
    ladder: optionalEnumOf("ladder", input, "even"),
    chromaCurve: optionalEnumOf("chroma-curve", input, "bell"),
    gamut: optionalEnumOf("gamut", input, "srgb"),
    finish: optionalEnumOf("finish", input, "flat"),
  };
}

/** The colours: the brand and accent seeds keep their own chroma, `color-chroma` scales the rest. */
function readColours(input) {
  const { problem, scalar } = input;
  const colorBrand = hexOf("color-brand", input);
  const accent = scalar("color-accent");
  let colorAccent = null;
  if (accent === null) problem("color-accent", "is empty", `${SEED_RULES["color-accent"]} — write a colour quoted, an unquoted # opens a comment`);
  else if (accent !== "none" && !HEX.test(accent)) problem("color-accent", quote(accent), SEED_RULES["color-accent"]);
  else if (accent !== "none") colorAccent = accent.toLowerCase();
  return {
    colorBrand,
    colorAccent,
    colorNeutral: enumOf("color-neutral", input),
    colorChroma: numberOf("color-chroma", input),
  };
}

/** The ground: how far neutral steps 1–3 are tinted, and which mode the unconditional `:root` holds. */
function readGround(input, { modes }) {
  const groundTint = numberOf("ground-tint", input);
  const groundDefault = enumOf("ground-default", input);
  // A mode the record does not generate would make the unconditional `:root` a block nothing else follows.
  if (groundDefault !== null && modes && !modes.includes(groundDefault)) {
    input.problem("ground-default", quote(groundDefault), `a mode in modes (${modes.join(", ")})`);
    return { groundTint, groundDefault: null };
  }
  return { groundTint, groundDefault };
}

/** The scales the seeds drive: type, space, radius, elevation and motion. */
function readScale(input) {
  const { problem, scalar } = input;
  const spaceBase = scalar("space-base");
  if (spaceBase === null) problem("space-base", "is missing", SEED_RULES["space-base"]);
  else if (!["4", "8"].includes(spaceBase)) problem("space-base", quote(spaceBase), SEED_RULES["space-base"]);
  return {
    typeBase: numberOf("type-base", input),
    typeRatio: numberOf("type-ratio", input),
    spaceBase: ["4", "8"].includes(spaceBase) ? Number(spaceBase) : null,
    density: enumOf("density", input),
    radius: numberOf("radius", input),
    elevation: enumOf("elevation", input),
    motion: numberOf("motion", input),
    surface: optionalEnumOf("surface", input, "page"),
  };
}

function readFonts(input) {
  const { problem, scalar } = input;
  const familyOf = (key, allowNone) => {
    const value = scalar(key);
    const allowed = SEED_RULES[key];
    if (value === null) problem(key, "is missing", allowed);
    else if (value === "none" && !allowNone) problem(key, quote(value), allowed);
    else if (value !== "none" && !FAMILY.test(value)) problem(key, quote(value), allowed);
    return value;
  };
  return { fontDisplay: familyOf("font-display", false), fontBody: familyOf("font-body", false), fontMono: familyOf("font-mono", true) };
}

/** Output paths: project-relative, never absolute, never through `..` or `.git` (in any case). The CLI adds the
 *  project root and the realpath check. */
function readPaths(input) {
  const out = {};
  for (const [key, extension] of OUTPUTS) {
    const value = input.scalar(key);
    const allowed = SEED_RULES[key];
    if (value === null) {
      input.problem(key, "is missing", allowed);
      out[key] = null;
      continue;
    }
    const segments = value.split(/[\\/]/).map((segment) => segment.toLowerCase());
    if (path.isAbsolute(value) || segments.includes("..") || segments.includes(".git") || !value.endsWith(extension)) {
      input.problem(key, quote(value), allowed);
      out[key] = null;
      continue;
    }
    out[key] = value;
  }
  // `out-js` is optional (US-DSN-027): naming it writes a third file, the tokens module a canvas reads; absent it
  // seeds null and no module is written. It is a path, never a token decision, so seedsHash ignores it.
  let outJs = null;
  const jsValue = input.scalar("out-js");
  if (jsValue !== null) {
    const segments = jsValue.split(/[\\/]/).map((segment) => segment.toLowerCase());
    if (path.isAbsolute(jsValue) || segments.includes("..") || segments.includes(".git") || !(jsValue.endsWith(".js") || jsValue.endsWith(".mjs"))) {
      input.problem("out-js", quote(jsValue), SEED_RULES["out-js"]);
    } else {
      outJs = jsValue;
    }
  }
  return { outCss: out["out-css"], outDtcg: out["out-dtcg"], outJs };
}

/** One override per `<scale>.<step>.<mode>`, naming a scale and a mode the seeds actually define. */
function readOverrides(input, { modes, scales }) {
  const overrides = [];
  const seen = new Set();
  for (const entry of input.list("overrides")) {
    const match = OVERRIDE.exec(entry);
    const allowed = SEED_RULES.overrides;
    if (!match) {
      input.problem("overrides", `holds ${quote(entry)}`, allowed);
      continue;
    }
    const scale = match[1].toLowerCase();
    const step = Number(match[2]);
    const mode = match[3].toLowerCase();
    const key = `${scale}.${step}.${mode}`;
    if (!scales.includes(scale)) {
      input.problem("overrides", `names scale ${quote(scale)}`, `one of ${[...scales].sort().join(" · ")}`);
      continue;
    }
    if (modes && !modes.includes(mode)) {
      input.problem("overrides", `names mode ${quote(mode)}`, `a mode in modes (${modes.join(", ")})`);
      continue;
    }
    if (seen.has(key)) {
      input.problem("overrides", `holds ${quote(key)} twice`, "one entry per scale, step and mode");
      continue;
    }
    seen.add(key);
    overrides.push({ scale, step, mode, hex: `#${match[4].toLowerCase()}`, key });
  }
  return overrides;
}

/**
 * Read and validate the seeds. Returns `{seeds, problems}`: `seeds` is the typed set, or `null` when any problem was
 * found, and `problems` is one line per problem naming the key and what it may hold.
 */
export function readSeeds(text) {
  const meta = parseFrontmatter(text);
  if (!meta) return { seeds: null, problems: [NO_FRONT_MATTER] };

  const problems = [];
  const input = reader(meta, problems);
  unknownKeys(meta, input);
  const base = readMeta(input);
  const colours = readColours(input);
  const rhythm = readRhythm(input);
  const ground = readGround(input, { modes: base.modesValid ? base.modes : null });
  const scale = readScale(input);
  const depth = readColourDepth(input, { colorNeutral: colours.colorNeutral, elevation: scale.elevation });
  const data = readDataSeries(input);
  const fonts = readFonts(input);
  const paths = readPaths(input);
  const scales = colours.colorAccent ? [...SCALE_NAMES, "accent"] : SCALE_NAMES;
  const overrides = readOverrides(input, { modes: base.modesValid ? base.modes : null, scales });
  if (problems.length) return { seeds: null, problems };

  return {
    seeds: { ...base, ...colours, ...rhythm, ...depth, ...data, ...ground, ...scale, ...fonts, ...paths, overrides },
    problems,
  };
}

/** The seeds' 12-hex sha256 marker: every value that changes the output, each override's colour, and the version. */
export function seedsHash(seeds) {
  const canonical = {
    // The token version a record's generator last changed its bytes at: 6 with an accent, whose roles and fourth
    // solve ground are new; 5 without one, whose bytes version 5 already wrote (US-DSN-019 AC7).
    version: seeds.colorAccent ? TOKENS_VERSION : BASELINE_VERSION,
    design: seeds.design,
    direction: seeds.direction,
    locales: seeds.locales,
    colorBrand: seeds.colorBrand,
    colorAccent: seeds.colorAccent,
    colorNeutral: seeds.colorNeutral,
    colorChroma: seeds.colorChroma,
    // The rhythm seeds are hashed only when they are a decision: `even` and `bell` reproduce the tokens a record
    // without the key generates, so naming the identity must not make every output stale (US-DSN-017 AC2).
    ...(seeds.ladder && seeds.ladder !== "even" ? { ladder: seeds.ladder } : {}),
    ...(seeds.chromaCurve && seeds.chromaCurve !== "bell" ? { chromaCurve: seeds.chromaCurve } : {}),
    // The colour-depth seeds are hashed only when decided (US-DSN-018): `hue-shift` and `shadow-tint` at their
    // identity `0` (a `-0` reads as `0`) reproduce an unseeded record, while `neutral-chroma` has no identity
    // value, so any written value — `0` included — is a decision.
    ...(seeds.hueShift ? { hueShift: seeds.hueShift } : {}),
    ...(seeds.neutralChroma !== null && seeds.neutralChroma !== undefined ? { neutralChroma: seeds.neutralChroma } : {}),
    ...(seeds.shadowTint ? { shadowTint: seeds.shadowTint } : {}),
    // The data-series count is hashed only when it writes colours (US-DSN-022): `0` and absent are the same record.
    ...(seeds.dataSeries >= 1 ? { dataSeries: seeds.dataSeries } : {}),
    ...(seeds.gamut === "p3" ? { gamut: "p3" } : {}),
    // The finish is hashed only when it writes tokens (US-DSN-021): `flat` and absent are the same record.
    ...(seeds.finish && seeds.finish !== "flat" ? { finish: seeds.finish } : {}),
    groundTint: seeds.groundTint,
    groundDefault: seeds.groundDefault,
    modes: seeds.modes,
    fontDisplay: seeds.fontDisplay,
    fontBody: seeds.fontBody,
    fontMono: seeds.fontMono,
    typeBase: seeds.typeBase,
    typeRatio: seeds.typeRatio,
    spaceBase: seeds.spaceBase,
    density: seeds.density,
    radius: seeds.radius,
    elevation: seeds.elevation,
    motion: seeds.motion,
    // The surface is hashed only when it is not the identity (US-DSN-026): `page` and absent are the same record.
    ...(seeds.surface && seeds.surface !== "page" ? { surface: seeds.surface } : {}),
    overrides: [...seeds.overrides.map((item) => `${item.key}=${item.hex}`)].sort(),
  };
  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex").slice(0, 12);
}
