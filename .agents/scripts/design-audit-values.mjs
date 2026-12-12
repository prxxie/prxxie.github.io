#!/usr/bin/env node
/**
 * What a rendered value means, and whether a token set holds it (US-DSN-010). Kept beside `design-audit.mjs` rather than
 * inside it so the driver stays a driver: this is the one place that decides that a colour is compared after rounding to
 * 8-bit sRGB, that a size is compared to 0.5 px, that `transparent`, `currentcolor`, `inherit`, an alpha of zero and a
 * `0px` radius component carry no design decision, and that a translucent colour is its own finding.
 *
 * It judges a control's boundary too (US-DSN-015): whether what the page painted around a text field or an outlined
 * button is strong enough to find it (WCAG 2.x SC 1.4.11). That rule reads no token — a control drawn in any colour,
 * token or literal, is judged by the 3:1 against the ground it sits on.
 *
 * The token set itself — `{colours, sizes, radii, families}` — comes from `design-token-set.mjs`, i.e. from the DTCG file
 * the generator wrote. Nothing here reads a file.
 */
import { ratio } from "./check-contrast.mjs";
import { printable } from "./design-audit-fonts.mjs";

export const NEAR = 0.5;
/** The 3:1 a control's boundary owes against the ground it sits on (WCAG 2.x SC 1.4.11). */
export const CONTROL_FLOOR = 3;
/** Words that carry no design decision: computed style resolves most of them, a recorded result may still hold them. */
export const EXEMPT = new Set(["transparent", "currentcolor", "inherit"]);

const PX = /^(-?\d+(?:\.\d+)?)px$/;
const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

/** `#rrggbb` to rounded 8-bit channels: the notation a token file and a hand-written recording use. */
const readHex = (text) => {
  const match = HEX.exec(text);
  return match ? { channels: match.slice(1, 4).map((channel) => Number.parseInt(channel, 16)), alpha: 1 } : null;
};

/**
 * A rendered value's colour: `rgb()` / `rgba()` (comma or space separated) to rounded 8-bit channels, or `null` when it is
 * not a colour. A computed value never arrives as hex, and it is not read as one: every `values` verdict stays what it was.
 */
export function parseColour(value) {
  return read(value, false);
}

/** A recorded control's colour, which may also be the `#rrggbb` a person copied out of a token file. */
export function parseControlColour(value) {
  return read(value, true);
}

function read(value, allowHex) {
  const text = String(value).trim().toLowerCase().replace(/\s+/g, " ");
  if (EXEMPT.has(text)) return { exempt: true };
  const hex = allowHex ? readHex(text) : null;
  if (hex) return hex;
  const match = /^rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+)(%?))?\)$/.exec(text);
  if (!match) return null;
  const channels = [match[1], match[2], match[3]].map(Number);
  const alpha = match[4] === undefined ? 1 : Number(match[4]) / (match[5] === "%" ? 100 : 1);
  if (!channels.every((channel) => Number.isFinite(channel) && channel >= 0 && channel <= 255)) return null;
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return null;
  return { channels: channels.map((channel) => Math.round(channel)), alpha: Math.round(alpha * 1000) / 1000 };
}

/** Rounded 8-bit channels back to the `#rrggbb` the DTCG file holds, which is what a token colour is compared as. */
const colourHex = (channels) => `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;

/** A parsed colour that paints as itself: an opaque `rgb()` and not one of the words in `EXEMPT`. */
const opaque = (colour) => colour !== null && !colour.exempt && colour.alpha === 1;
/** A colour the browser blends with what is under it, so no ratio against the ground can be measured from it (AC5). */
const translucent = (colour) => colour !== null && !colour.exempt && colour.alpha > 0 && colour.alpha < 1;

/** A pixel length (`17px`, `-0.5px`), or `null`. */
export function parseLength(value) {
  const match = PX.exec(String(value).trim());
  if (!match) return null;
  const size = Number(match[1]);
  return Number.isFinite(size) ? size : null;
}

/** A `font-family` list as a comparable key: unquoted, lower case, one space after each comma. */
export function familyKey(value) {
  return String(value)
    .split(",")
    .map((part) => part.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, " ").toLowerCase())
    .filter(Boolean)
    .join(", ");
}

/** The components of a `border-radius` value, elliptical half included. */
const radiusParts = (value) => String(value).trim().split(/\s*\/\s*|\s+/).filter(Boolean);

/**
 * Why this value is outside `tokens` — `{colours, sizes, radii, families}` — or `null` when it is inside (§ 5). A colour
 * is compared after rounding to 8-bit sRGB and a size to 0.5 px; an alpha of zero and the three words in `EXEMPT` never
 * fail, a translucent colour is its own finding, and a `0px` radius component is exempt because no rounding is the
 * absence of a radius.
 */
export function offToken({ prop, value }, tokens) {
  if (prop === "color" || prop.endsWith("-color")) {
    const colour = parseColour(value);
    if (colour === null) return "it is not a colour";
    if (colour.exempt || colour.alpha === 0) return null;
    if (colour.alpha < 1) return "it is a translucent colour";
    return tokens.colours.has(colourHex(colour.channels)) ? null : "it is not a token colour";
  }
  if (prop === "font-family") {
    const families = new Set(tokens.families.map((list) => familyKey(list.join(", "))));
    return families.has(familyKey(value)) ? null : "it is not a token font family";
  }
  if (prop === "border-radius") {
    const parts = radiusParts(value);
    if (!parts.length) return "it is not a pixel length";
    for (const part of parts) {
      const size = parseLength(part);
      if (size === null) return "it is not a pixel length";
      if (size === 0) continue;
      if (!tokens.radii.some((radius) => Math.abs(radius - size) <= NEAR)) return "it is not a radius token";
    }
    return null;
  }
  const size = parseLength(value);
  if (size === null) return "it is not a pixel length";
  return tokens.sizes.some((token) => Math.abs(token - size) <= NEAR) ? null : "it is not a font-size token";
}

// ---------------------------------------------------------------------------------------------------------------------
// A control's boundary: what identifies a field or an outlined button, and the 3:1 it owes (US-DSN-015)
// ---------------------------------------------------------------------------------------------------------------------

/** The finding text for a visible border that misses the floor: the best side is the one that explains the miss. */
const borderFinding = ({ selector, mode, ratio: measured, border, ground }) => ({
  selector,
  mode,
  ratio: measured,
  line: `control boundary ${measured.toFixed(2)}:1 under ${CONTROL_FLOOR}:1 (${mode}): ${printable(selector)} — border ${border} on ${ground}`,
});

/** The finding text for a text field that draws no border at all (AC3). */
const fillFinding = ({ selector, mode, ratio: measured }) => ({
  selector,
  mode,
  ratio: measured,
  line: `control boundary — no border and fill ${measured.toFixed(2)}:1 under ${CONTROL_FLOOR}:1 (${mode}): ${printable(selector)}`,
});

/**
 * What one recorded control owes, or `null` when it owes nothing and draws it (§ 4, AC4, AC5). The ground is the colour
 * the snippet measured under the control; a border side counts only when it is opaque (`transparent` and a translucent
 * colour are not a boundary), and an alpha of zero in the fill is no fill at all — the ground shows through, so the
 * ratio is 1:1 rather than an exemption.
 */
function boundaryProblem(control) {
  const ground = parseControlColour(control.ground);
  const fill = parseControlColour(control.background);
  const sides = control.borders.map(parseControlColour);
  // AC5: a translucent border or fill is not judged here; `offToken` already reports the colour itself.
  if (sides.some(translucent) || translucent(fill)) return null;
  const groundHex = colourHex(ground.channels);
  // AC6: a side painted in the control's own fill colour adds no edge, so it is not a visible border.
  const fillHex = opaque(fill) ? colourHex(fill.channels) : null;
  const visible = sides
    .filter(opaque)
    .map((colour) => colourHex(colour.channels))
    .filter((hex) => hex !== fillHex)
    .map((hex) => ({ hex, ratio: ratio(hex, groundHex) }));
  const best = visible.reduce((a, b) => (a === null || b.ratio > a.ratio ? b : a), null);
  const fillRatio = opaque(fill) ? ratio(colourHex(fill.channels), groundHex) : 1;
  const passes = (measured) => measured >= CONTROL_FLOOR;

  if (control.kind === "button") {
    // AC4: a button's label identifies it, so with no boundary of its own it owes nothing; when it draws one over a fill
    // that does not identify it, that boundary has to reach 3:1.
    if (best === null || passes(fillRatio) || passes(best.ratio)) return null;
    return borderFinding({ selector: control.selector, mode: control.mode, ratio: best.ratio, border: best.hex, ground: groundHex });
  }
  if (best !== null) {
    if (passes(best.ratio) || passes(fillRatio)) return null;
    return borderFinding({ selector: control.selector, mode: control.mode, ratio: best.ratio, border: best.hex, ground: groundHex });
  }
  if (passes(fillRatio)) return null;
  return fillFinding({ selector: control.selector, mode: control.mode, ratio: fillRatio });
}

/**
 * One finding per control, or none: a control the driver saw in each mode is judged in each, and the faintest rendering
 * is the one named, so a control that only loses its boundary in dark mode is still reported — once, in that mode.
 */
export function controlFindings(controls) {
  const worst = new Map();
  for (const control of controls) {
    const problem = boundaryProblem(control);
    if (problem === null) continue;
    const seen = worst.get(problem.selector);
    if (!seen || problem.ratio < seen.ratio) worst.set(problem.selector, problem);
  }
  return [...worst.values()].sort((a, b) => a.selector.localeCompare(b.selector));
}
