#!/usr/bin/env node
/**
 * Check a design record's seeds against the generated defaults — the `tells` — before anyone is shown the direction.
 *
 * A tell is a look that arrives whenever nobody is paying attention: the cream ground and terracotta accent that
 * Anthropic's `frontend-design` skill names as the commonest generated palette, Inter at both ends of a page, a
 * near-black ground with one acid accent, the identical rounded card. `cpt-design` derives three directions and checks
 * each one here, so a "new" direction that is a default in disguise fails before it reaches a person (ADR-0018 § 1).
 *
 * Every tell is measured on the tokens the seeds generate — `build()` in memory, never a hand-typed hex — or, when it
 * can only be judged by looking at the rendered page, it is listed as `judgement` in `cpt-design/references/tells.md`
 * and this script does not pretend to check it.
 *
 * Usage: node .agents/scripts/check-tells.mjs <design-system.md|seeds.md>
 *
 * A record may waive a tell it has decided to keep: one `Do's and Don'ts` row `waive <tell-id> — <reason>`. The waiver
 * turns that tell's line into `waived`. A row this script cannot parse — no reason, a separator that is not the dash, an
 * id that is not a tell — is a seed error, because a typo would otherwise silently waive nothing.
 *
 * Exit codes: 0 = no tell, or every tell found is waived, 1 = at least one tell found, 2 = usage or seed error.
 * Node standard library only (NFR-03).
 */
import fs from "node:fs";
import process from "node:process";

import { ROLE_STEPS, build, deltaEok, hexToOklch } from "./design-tokens.mjs";
import { readSeeds } from "./design-seeds.mjs";
import { isMain } from "./is-main.mjs";

const SCRIPT = "node .agents/scripts/check-tells.mjs";

/** The generated defaults, in the order they are reported. `measure` is the form `tells.md` states. */
export const TELLS = [
  { id: "cream-ground", measure: "ΔE_ok(--bg, #f4f1ea) ≤ 0.02 in any mode" },
  { id: "terracotta-accent", measure: "ΔE_ok(--accent-fill, #d97757) ≤ 0.04 in any mode" },
  { id: "inter-everywhere", measure: "font-display = font-body = Inter" },
  { id: "void-acid", measure: "every mode's --bg has OKLab lightness ≤ 0.18 and color-brand chroma ≥ 0.12" },
  { id: "round-card", measure: "radius ≥ 8 and elevation other than flat" },
  { id: "allcaps-eyebrow", measure: "judgement" },
];

const CREAM = "#f4f1ea";
const TERRACOTTA = "#d97757";
const CREAM_DE = 0.02;
const TERRACOTTA_DE = 0.04;
const VOID_LIGHTNESS = 0.18;
const ACID_CHROMA = 0.12;

const round = (value) => value.toFixed(3);

/**
 * One line per tell the seeds reach, keyed by its id. `built` is `build(seeds)`: a role's colour is found through
 * `ROLE_STEPS`, so the tell is measured on the generated token and not on a value it was told about.
 */
export function tells(seeds, built) {
  const generated = new Map(built.colours.map((colour) => [colour.key, colour]));
  const roleOf = (role, mode) => {
    const [scale, step] = ROLE_STEPS[role];
    return generated.get(`${scale}.${step}.${mode}`) ?? null;
  };
  const findings = new Map();
  const add = (id, line) => {
    if (!findings.has(id)) findings.set(id, line);
  };

  for (const mode of seeds.modes) {
    const ground = roleOf("bg", mode);
    if (ground) {
      const distance = deltaEok(ground.hex, CREAM);
      if (distance <= CREAM_DE) {
        add("cream-ground", `cream-ground: --bg ${ground.hex} (${mode}) is ΔE_ok ${round(distance)} from ${CREAM}, under ${CREAM_DE} — the cream ground a generated palette reaches for`);
      }
    }
    const accent = roleOf("accent-fill", mode);
    if (accent) {
      const distance = deltaEok(accent.hex, TERRACOTTA);
      if (distance <= TERRACOTTA_DE) {
        add("terracotta-accent", `terracotta-accent: --accent-fill ${accent.hex} (${mode}) is ΔE_ok ${round(distance)} from ${TERRACOTTA}, under ${TERRACOTTA_DE} — the terracotta accent that pairs with it`);
      }
    }
  }

  if (seeds.fontDisplay.toLowerCase() === "inter" && seeds.fontBody.toLowerCase() === "inter") {
    add("inter-everywhere", "inter-everywhere: --f-display and --f-body are both Inter — a display face and a body face are two decisions");
  }

  const grounds = seeds.modes.map((mode) => roleOf("bg", mode));
  if (grounds.every((ground) => ground && ground.l <= VOID_LIGHTNESS)) {
    const brand = hexToOklch(seeds.colorBrand);
    if (brand.c >= ACID_CHROMA) {
      add("void-acid", `void-acid: every mode's --bg is at OKLab lightness ${round(Math.max(...grounds.map((ground) => ground.l)))}, and color-brand ${seeds.colorBrand} at chroma ${round(brand.c)} is the one acid colour`);
    }
  }

  if (seeds.radius >= 8 && seeds.elevation !== "flat") {
    add("round-card", `round-card: radius ${seeds.radius}px on every surface and a lift from elevation ${seeds.elevation} — the identical rounded card`);
  }

  return findings;
}

/** The waived tells: a `Do's and Don'ts` row `waive <tell-id> — <reason>`. Every line that starts with `waive` is
 *  read, and one this script cannot parse — no reason, a `:` or a `-` where the dash belongs, an id that is not a tell —
 *  is a seed error rather than a waiver that silently does nothing. */
export function waivers(text, problems) {
  const waived = new Map();
  const section = /^##\s+Do['’]s and Don['’]ts\s*$([\s\S]*?)(?=^#{1,2}\s|(?![\s\S]))/m.exec(text);
  if (!section) return waived;
  for (const line of section[1].split("\n")) {
    const row = /^\s*(?:[-*+]\s+)?waive\b(.*)$/.exec(line);
    if (!row) continue;
    const rest = row[1].trim();
    const parsed = /^(\S+)\s+—\s+(\S.*)$/.exec(rest);
    if (!parsed) {
      problems.push(`waive ${rest} is not '<tell-id> — <reason>' — the dash and a reason are both required`);
      continue;
    }
    const [, id, reason] = parsed;
    if (!TELLS.some((tell) => tell.id === id)) {
      problems.push(`waive ${id} is not a tell — allowed ${TELLS.map((tell) => tell.id).join(", ")}`);
      continue;
    }
    waived.set(id, reason.trim());
  }
  return waived;
}

function usage() {
  process.stderr.write(`usage: ${SCRIPT} <design-system.md|seeds.md>\n`);
}

function main() {
  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith("-"));
  if (!file || args.length !== 1) {
    usage();
    return 2;
  }

  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    process.stderr.write(`${SCRIPT}: cannot read ${file} — ${error.message}\n`);
    return 2;
  }

  const { seeds, problems } = readSeeds(text);
  if (problems.length) {
    for (const problem of problems) process.stderr.write(`${SCRIPT}: ${file}: ${problem}\n`);
    return 2;
  }
  const waiverProblems = [];
  const waived = waivers(text, waiverProblems);
  if (waiverProblems.length) {
    for (const problem of waiverProblems) process.stderr.write(`${SCRIPT}: ${file}: ${problem}\n`);
    return 2;
  }

  const findings = tells(seeds, build(seeds));
  let failed = false;
  for (const tell of TELLS) {
    const line = findings.get(tell.id);
    if (line === undefined) continue;
    if (waived.has(tell.id)) {
      process.stdout.write(`waived ${tell.id} — ${waived.get(tell.id)}\n`);
      continue;
    }
    process.stdout.write(`${line}\n`);
    failed = true;
  }
  return failed ? 1 : 0;
}

if (isMain(import.meta.url)) process.exitCode = main();
