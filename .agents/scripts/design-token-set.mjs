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
const METRIC_GROUPS = new Set(["size", "space", "radius", "duration", "shadow", "font", "container", "measure"]);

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
  const modes = [];
  if (!isRecord(dtcg)) return { problems: ["is not a JSON object"], colours, byMode, sizes, radii, families, modes };

  const addColour = (where, value, mode) => {
    let hex = null;
    if (typeof value === "string") {
      const [scale, step, aliasMode] = value.replace(/[{}]/g, "").split(".");
      const target = isRecord(dtcg[scale]) && isRecord(dtcg[scale][step]) ? dtcg[scale][step][aliasMode] : null;
      hex = isRecord(target) && isRecord(target.$value) ? target.$value.hex : null;
      if (typeof hex !== "string" || !HEX.test(hex)) {
        problems.push(`${where} aliases ${value}, which does not resolve to a colour`);
        return;
      }
    } else {
      hex = isRecord(value) ? value.hex : null;
      if (typeof hex !== "string" || !HEX.test(hex)) {
        problems.push(`${where} carries no hex colour`);
        return;
      }
    }
    const key = hex.toLowerCase();
    colours.add(key);
    if (typeof mode === "string") {
      if (!byMode.has(mode)) byMode.set(mode, new Set());
      byMode.get(mode).add(key);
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
        // Exactly the roles the generator writes: one no token derives from is as unusable as a missing one.
        if (role !== "accent-fg" && !Object.hasOwn(ROLE_STEPS, role)) {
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
    if (group.startsWith("$") || group === "role" || METRIC_GROUPS.has(group)) continue;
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
  return { problems, colours, byMode, sizes, radii, families, modes };
}
