#!/usr/bin/env node
/**
 * The token set a rendered page is compared against (US-DSN-010), read from the DTCG file `design-tokens.mjs` writes.
 *
 * The shape is the one `dtcgText` writes — a colour scale is `<scale>.<step>.<mode>.$value.hex`, a role is an alias
 * string or a literal colour, `size`/`radius` are pixel dimensions and `font` is a family list — so this module keeps
 * that knowledge beside the generator instead of letting the audit re-parse it. It carries the colours per mode as well
 * as their union: with `--url` each mode is audited against its own tokens, and a recording of unknown scheme against
 * all of them.
 *
 * Everything it reads from the file is validated: a missing, null or reshaped token is one line on `problems` and never
 * a `TypeError`, and a role no token derives from is refused exactly as `tokensFault` refuses it for the doc tables.
 */
import { ROLE_STEPS } from "./design-tokens.mjs";

const HEX = /^#[0-9a-f]{6}$/i;
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** `prefers-color-scheme` has two values to emulate, so a token file may not name another mode (§ 5). */
const MODES = new Set(["light", "dark"]);
/**
 * The groups that hold a dimension, a duration, a shadow or a family list rather than a colour scale. `container` and
 * `measure` are single dimension tokens, not groups, and the measure is the one value in `ch` (US-DSN-013 AC8).
 */
const METRIC_GROUPS = new Set(["size", "space", "radius", "duration", "shadow", "font", "container", "measure", "row"]);

/**
 * `{problems, colours, byMode, sizes, radii, families, modes}`: `colours` is the union of every mode the file carries,
 * `byMode` a `Map` of the same set per mode, `sizes`/`radii` are pixel numbers and `families` are the `font` family
 * lists. A `Map` and not an object: a mode called `__proto__` must be a refusal, never a prototype write.
 */
export function tokenSet(dtcg) {
  const problems = [];
  const colours = new Set();
  const byMode = new Map();
  const sizes = [];
  const radii = [];
  const families = [];
  const durations = [];
  let juice = false;
  const modes = [];
  if (!isRecord(dtcg)) return { problems: ["is not a JSON object"], colours, byMode, sizes, radii, families, modes };

  /** `display-p3:#rrggbb` for a wide `$value`, or `null` when its components are not three numbers in `0 … 1`. */
  const p3KeyOf = (value) => {
    if (!isRecord(value) || value.colorSpace !== "display-p3") return null;
    const { components } = value;
    if (!Array.isArray(components) || components.length !== 3 || !components.every((c) => Number.isFinite(c) && c >= 0 && c <= 1)) return null;
    return `display-p3:#${components.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;
  };

  const addColour = (where, value, mode) => {
    let hex = null;
    let wideKey = null;
    if (typeof value === "string") {
      const [scale, step, aliasMode] = value.replace(/[{}]/g, "").split(".");
      const target = isRecord(dtcg[scale]) && isRecord(dtcg[scale][step]) ? dtcg[scale][step][aliasMode] : null;
      const resolved = isRecord(target) && isRecord(target.$value) ? target.$value : null;
      hex = resolved?.hex ?? null;
      if (typeof hex !== "string" || !HEX.test(hex)) {
        problems.push(`${where} aliases ${value}, which does not resolve to a colour`);
        return;
      }
      wideKey = p3KeyOf(resolved);
    } else {
      hex = isRecord(value) ? value.hex : null;
      if (typeof hex !== "string" || !HEX.test(hex)) {
        problems.push(`${where} carries no hex colour`);
        return;
      }
      if (value.colorSpace === "display-p3") {
        wideKey = p3KeyOf(value);
        if (!wideKey) {
          problems.push(`${where} carries a malformed display-p3 colour`);
          return;
        }
      }
    }
    for (const key of wideKey ? [hex.toLowerCase(), wideKey] : [hex.toLowerCase()]) {
      colours.add(key);
      if (typeof mode === "string") {
        if (!byMode.has(mode)) byMode.set(mode, new Set());
        byMode.get(mode).add(key);
      }
    }
  };

  if (!isRecord(dtcg.role)) {
    problems.push("holds no role group");
  } else {
    for (const [mode, roles] of Object.entries(dtcg.role)) {
      if (mode.startsWith("$")) continue;
      if (!MODES.has(mode)) {
        problems.push(`holds mode ${mode}, which is not light or dark`);
        continue;
      }
      if (!isRecord(roles)) {
        problems.push(`role.${mode} is not a token group`);
        continue;
      }
      modes.push(mode);
      if (!byMode.has(mode)) byMode.set(mode, new Set());
      for (const [role, token] of Object.entries(roles)) {
        if (role.startsWith("$")) continue;
        // Exactly the roles the generator writes: one no token derives from is as unusable as a missing one. The
        // accent2 roles derive from the accent scale, so without that group they derive from nothing (US-DSN-019).
        const accent2 = role.startsWith("accent2-");
        if ((accent2 && !isRecord(dtcg.accent)) || (role !== "accent-fg" && role !== "accent2-fg" && !Object.hasOwn(ROLE_STEPS, role))) {
          problems.push(`role.${mode} holds role ${role}, which no token derives from`);
          continue;
        }
        if (!isRecord(token) || !("$value" in token)) problems.push(`role ${role} (${mode}) is not a token`);
        else addColour(`role ${role} (${mode})`, token.$value, mode);
      }
    }
  }

  // Every other group is a colour scale: `<scale>.<step>.<mode>.$value.hex`. A scalar or a list where a group belongs
  // is named rather than walked into.
  for (const [group, node] of Object.entries(dtcg)) {
    if (group.startsWith("$") || group === "role" || group === "finish" || METRIC_GROUPS.has(group)) continue;
    if (!isRecord(node)) {
      problems.push(`${group} is not a token group`);
      continue;
    }
    for (const [step, token] of Object.entries(node)) {
      if (!isRecord(token)) {
        problems.push(`${group}.${step} is not a token group`);
        continue;
      }
      for (const [mode, value] of Object.entries(token)) {
        if (!isRecord(value) || !("$value" in value)) problems.push(`${group}.${step}.${mode} is not a token`);
        else addColour(`${group}.${step}.${mode}`, value.$value, mode);
      }
    }
  }

  // The finish group (US-DSN-021 AC8): gradient tokens whose stops alias scale colours — validated as such, never
  // walked as a colour scale, and a malformed one is one problem line, never a throw.
  if (dtcg.finish !== undefined) {
    if (!isRecord(dtcg.finish)) {
      problems.push("finish is not a token group");
    } else {
      for (const [mode, tokens] of Object.entries(dtcg.finish)) {
        if (mode.startsWith("$")) continue;
        if (!MODES.has(mode)) {
          problems.push(`holds mode ${mode}, which is not light or dark`);
          continue;
        }
        if (!isRecord(tokens)) {
          problems.push(`finish.${mode} is not a token group`);
          continue;
        }
        for (const [n, token] of Object.entries(tokens)) {
          if (n.startsWith("$")) continue;
          const stops = isRecord(token) ? token.$value : null;
          const resolves = (stop) => {
            if (!isRecord(stop) || typeof stop.color !== "string") return false;
            const [scale, step, aliasMode] = stop.color.replace(/[{}]/g, "").split(".");
            const target = isRecord(dtcg[scale]) && isRecord(dtcg[scale][step]) ? dtcg[scale][step][aliasMode] : null;
            return isRecord(target) && isRecord(target.$value) && typeof target.$value.hex === "string" && HEX.test(target.$value.hex);
          };
          if (!isRecord(token) || token.$type !== "gradient" || !Array.isArray(stops) || stops.length !== 2 || !stops.every(resolves)) {
            problems.push(`finish ${mode} ${n} is not a gradient token whose stops resolve`);
          }
        }
      }
    }
  }

  const dimensions = (group, target, label) => {
    const node = dtcg[group];
    if (!isRecord(node)) {
      problems.push(`holds no ${label} tokens`);
      return;
    }
    for (const [step, token] of Object.entries(node)) {
      if (step.startsWith("$")) continue;
      const value = isRecord(token) && isRecord(token.$value) ? token.$value : null;
      if (!value || typeof value.value !== "number" || !Number.isFinite(value.value) || value.unit !== "px") {
        problems.push(`${label} ${step} is not a pixel dimension`);
        continue;
      }
      target.push(value.value);
    }
    if (!target.length) problems.push(`holds no ${label} tokens`);
  };
  dimensions("size", sizes, "font-size");
  dimensions("radius", radii, "radius");

  if (!isRecord(dtcg.font)) {
    problems.push("holds no font tokens");
  } else {
    for (const [name, token] of Object.entries(dtcg.font)) {
      if (name.startsWith("$")) continue;
      const value = isRecord(token) ? token.$value : null;
      if (!Array.isArray(value) || !value.length || value.some((item) => typeof item !== "string" || !item.trim())) {
        problems.push(`font ${name} is not a list of family names`);
        continue;
      }
      families.push(value);
    }
  }
  if (!families.length) problems.push("holds no font tokens");
  if (!colours.size) problems.push("holds no colour tokens");
  // The duration tokens (US-DSN-026): every `duration.*` millisecond value the audit's motion gate compares
  // against; `juice-1` marks a web-game record, whose page the driver also checks under reduced motion.
  if (isRecord(dtcg.duration)) {
    for (const [step, token] of Object.entries(dtcg.duration)) {
      if (step.startsWith("$")) continue;
      if (step === "juice-1") juice = true;
      const value = isRecord(token) ? token.$value : null;
      if (!value || typeof value.value !== "number" || !Number.isFinite(value.value) || value.unit !== "ms") {
        problems.push(`duration ${step} is not a millisecond duration`);
        continue;
      }
      durations.push(value.value);
    }
  }
  return { problems, colours, byMode, sizes, radii, families, durations, juice, modes };
}
