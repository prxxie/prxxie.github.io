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

/** Bumped when generation changes in a way the seeds do not describe: an upgrade then makes the outputs stale. */
export const TOKENS_VERSION = 5;

/** The seeds, in the order § 4 lists them. `overrides` is the only optional key. */
export const SEED_KEYS = [
  "design", "direction", "locales", "color-brand", "color-accent", "color-neutral", "color-chroma", "ground-tint",
  "ground-default", "modes", "font-display", "font-body", "font-mono", "type-base", "type-ratio", "space-base",
  "density", "radius", "elevation", "motion", "overrides", "out-css", "out-dtcg",
];

/** The scales an override may name; `accent` exists only when `color-accent` is a colour. */
const SCALE_NAMES = ["brand", "danger", "neutral", "success", "warning"];

const ENUMS = {
  "color-neutral": ["warm", "cool", "pure"],
  "ground-default": ["light", "dark"],
  density: ["compact", "regular", "airy"],
  elevation: ["flat", "soft", "layered"],
};

const NUMBERS = {
  "color-chroma": { min: 0, max: 1 },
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
  "color-accent": "#rrggbb or none",
  "color-neutral": "warm · cool · pure",
  "color-chroma": "0 … 1",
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
  overrides: "<scale>.<1-12>.<light|dark>=#rrggbb",
  "out-css": "a repository-relative path ending .css",
  "out-dtcg": "a repository-relative path ending .json",
};

const HEX = /^#[0-9a-f]{6}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A number is parsed only when it is written as one: `0x10`, `1e1` and `" 16"` are seed errors, not repairs. */
const NUMBER = /^\d+(?:\.\d+)?$/;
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
  return { outCss: out["out-css"], outDtcg: out["out-dtcg"] };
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
  const ground = readGround(input, { modes: base.modesValid ? base.modes : null });
  const scale = readScale(input);
  const fonts = readFonts(input);
  const paths = readPaths(input);
  const scales = colours.colorAccent ? [...SCALE_NAMES, "accent"] : SCALE_NAMES;
  const overrides = readOverrides(input, { modes: base.modesValid ? base.modes : null, scales });
  if (problems.length) return { seeds: null, problems };

  return {
    seeds: { ...base, ...colours, ...ground, ...scale, ...fonts, ...paths, overrides },
    problems,
  };
}

/** The seeds' 12-hex sha256 marker: every value that changes the output, each override's colour, and the version. */
export function seedsHash(seeds) {
  const canonical = {
    version: TOKENS_VERSION,
    design: seeds.design,
    direction: seeds.direction,
    locales: seeds.locales,
    colorBrand: seeds.colorBrand,
    colorAccent: seeds.colorAccent,
    colorNeutral: seeds.colorNeutral,
    colorChroma: seeds.colorChroma,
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
    overrides: [...seeds.overrides.map((item) => `${item.key}=${item.hex}`)].sort(),
  };
  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex").slice(0, 12);
}
