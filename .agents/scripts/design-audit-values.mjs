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
/** A chart mark owes SC 1.4.11's 3:1 against its ground; a chart label, being text, owes SC 1.4.3's 4.5:1 (US-DSN-023). */
export const MARK_FLOOR = 3;
export const LABEL_FLOOR = 4.5;
/** Words that carry no design decision: computed style resolves most of them, a recorded result may still hold them. */
export const EXEMPT = new Set(["transparent", "currentcolor", "inherit", "none"]);

/**
 * Whether a property takes a colour — the one test `offToken`, the driver's `auditRuns` and the snippet share
 * (US-DSN-023 § 4): `color` and every `-color` property, plus the SVG paints `fill`, `stroke` and `stop-color`.
 */
export function isColourProp(prop) {
  return prop === "color" || prop.endsWith("-color") || prop === "fill" || prop === "stroke" || prop === "stop-color";
}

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

// ---------------------------------------------------------------------------------------------------------------------
// Wide-gamut notations (US-DSN-031): `color(display-p3 …)`, `oklch()` and `lab()` are read into the same shape —
// 8-bit sRGB channels and 8-bit display-p3 channels, each `null` when the colour sits outside that gamut (more than
// half an 8-bit step past an edge), plus the alpha. `lch()`, `oklab()` and every other `color(…)` space are not read:
// a value in one of those is not a colour here, so a recording holding one is refused rather than judged. `none`
// components carry no channel to compare, so they are not read either.
// ---------------------------------------------------------------------------------------------------------------------

const SRGB_TO_XYZ = [[0.41239079926595934, 0.357584339383878, 0.1804807884018343], [0.21263900587151027, 0.715168678767756, 0.07219231536073371], [0.01933081871559182, 0.11919477979462598, 0.9505321522496607]];
const XYZ_TO_SRGB = [[3.240969941904521, -1.537383177570093, -0.498610760293003], [-0.969243636280879, 1.87596750150772, 0.041555057407175], [0.055630079696993, -0.203976958888976, 1.056971514242878]];
const XYZ_TO_P3 = [[2.493496911941425, -0.931383617919123, -0.402710784095796], [-0.829488969561995, 1.762664060318346, 0.023624685841943], [0.035845830243784, -0.076172389268041, 0.956884524007687]];
const P3_TO_XYZ = [[0.4865709486482162, 0.26566769316909306, 0.1982172842345251], [0.22897462604832855, 0.6917385218365064, 0.07928685011116793], [0, 0.04511338185840997, 1.043944368900976]];
/** Bradford adaptation, CIE D50 (the `lab()` white) to D65. */
const D50_TO_D65 = [[0.9555766, -0.0230393, 0.0631636], [-0.0282895, 1.0099416, 0.0210077], [0.0122982, -0.020483, 1.3299098]];

const mul3 = (matrix, v) => matrix.map((row) => row.reduce((sum, x, j) => sum + x * v[j], 0));
const decodeUnit = (c) => (c < 0 ? -decodeUnit(-c) : c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const encodeUnit = (c) => (c < 0 ? -encodeUnit(-c) : c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
/** 8-bit channels of a linear colour, or `null` when a channel sits more than half a step outside `0 … 255`. */
const channels8 = (linear) => {
  const scaled = linear.map((c) => encodeUnit(c) * 255);
  return scaled.every((c) => c >= -0.5 && c <= 255.5) ? scaled.map((c) => Math.round(Math.min(255, Math.max(0, c)))) : null;
};
const srgb8ToP3 = (channels) => channels8(mul3(XYZ_TO_P3, mul3(SRGB_TO_XYZ, channels.map((c) => decodeUnit(c / 255)))));

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const amount = (token, percentIs) => {
  if (token.endsWith("%")) { const n = Number(token.slice(0, -1)); return NUMBER.test(token.slice(0, -1)) ? (n / 100) * percentIs : null; }
  return NUMBER.test(token) ? Number(token) : null;
};
const hueOf = (token) => {
  if (token === "none") return null;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|rad|grad|turn)?$/.exec(token);
  if (!match) return null;
  const n = Number(match[1]);
  return ({ deg: n, rad: (n * 180) / Math.PI, grad: n * 0.9, turn: n * 360, undefined: n }[match[2] ?? "undefined"]);
};
const alphaOf = (token) => {
  if (token === undefined) return 1;
  const a = token.endsWith("%") ? Number(token.slice(0, -1)) / 100 : Number(token);
  return Number.isFinite(a) && a >= 0 && a <= 1 ? Math.round(a * 1000) / 1000 : null;
};
/** `name(a b c)` / `name(a b c / alpha)` split into component tokens and the alpha token, or `null`. */
const callOf = (text, name) => {
  const match = new RegExp(`^${name}\\(([^()]*)\\)$`).exec(text);
  if (!match) return null;
  const [main, alpha] = match[1].split("/").map((part) => part.trim());
  const tokens = main.split(/\s+/).filter(Boolean);
  return tokens.length === 3 && (alpha === undefined || (alpha && !/\s/.test(alpha))) ? { tokens, alpha } : null;
};

/** Oklab to XYZ D65, through the linear-sRGB form (the coefficients `design-tokens.mjs` inverts). */
const oklabToXyz = (L, A, B) => {
  const l = L + 0.3963377774 * A + 0.2158037573 * B;
  const m = L - 0.1055613458 * A - 0.0638541728 * B;
  const s = L - 0.0894841775 * A - 1.291485548 * B;
  const [L3, M3, S3] = [l ** 3, m ** 3, s ** 3];
  return mul3(SRGB_TO_XYZ, [
    4.0767416621 * L3 - 3.3077115913 * M3 + 0.2309699292 * S3,
    -1.2684380046 * L3 + 2.6097574011 * M3 - 0.3413193965 * S3,
    -0.0041960863 * L3 - 0.7034186147 * M3 + 1.707614701 * S3,
  ]);
};

/** CIE Lab (D50) to XYZ D65. */
const labToXyz = (L, a, b) => {
  const fy = (L + 16) / 116;
  const g = (t) => { const t3 = t * t * t; return t3 > 216 / 24389 ? t3 : (116 * t - 16) / (24389 / 27); };
  return mul3(D50_TO_D65, [0.96422 * g(fy + a / 500), g(fy), 0.82521 * g(fy - b / 200)]);
};

/** A wide colour from its XYZ: both keys where they fit, the text as given for the finding line. */
const fromXyz = (xyz, alpha, text) => ({ channels: channels8(mul3(XYZ_TO_SRGB, xyz)), p3: channels8(mul3(XYZ_TO_P3, xyz)), alpha, wide: true, text });

function readWide(text) {
  const p3call = /^color\(\s*display-p3\s+([^()]*)\)$/.exec(text);
  if (p3call) {
    const [main, alphaToken] = p3call[1].split("/").map((part) => part.trim());
    const tokens = main.split(/\s+/).filter(Boolean);
    const alpha = alphaOf(alphaToken);
    if (tokens.length !== 3 || alpha === null) return null;
    const components = tokens.map((token) => amount(token, 1));
    if (components.some((c) => c === null)) return null;
    const p3 = components.every((c) => c >= -1 / 510 && c <= 1 + 1 / 510)
      ? components.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255)) : null;
    const xyz = mul3(P3_TO_XYZ, components.map(decodeUnit));
    return { channels: channels8(mul3(XYZ_TO_SRGB, xyz)), p3, alpha, wide: true, text };
  }
  const oklch = callOf(text, "oklch");
  if (oklch) {
    const L = amount(oklch.tokens[0], 1);
    const C = amount(oklch.tokens[1], 0.4);
    const H = hueOf(oklch.tokens[2]);
    const alpha = alphaOf(oklch.alpha);
    if (L === null || C === null || H === null || alpha === null) return null;
    const rad = (H * Math.PI) / 180;
    return fromXyz(oklabToXyz(L, C * Math.cos(rad), C * Math.sin(rad)), alpha, text);
  }
  const lab = callOf(text, "lab");
  if (lab) {
    const L = amount(lab.tokens[0], 100);
    const a = amount(lab.tokens[1], 125);
    const b = amount(lab.tokens[2], 125);
    const alpha = alphaOf(lab.alpha);
    // `amount` gives Lab's L as its percentage number either way (54.29 or 54.29%), and a/b at 125 per 100%.
    if (L === null || a === null || b === null || alpha === null) return null;
    return fromXyz(labToXyz(L, a, b), alpha, text);
  }
  return null;
}

function read(value, allowHex) {
  const text = String(value).trim().toLowerCase().replace(/\s+/g, " ");
  if (EXEMPT.has(text)) return { exempt: true };
  const hex = allowHex ? readHex(text) : null;
  if (hex) return { ...hex, p3: srgb8ToP3(hex.channels), wide: false, text };
  const match = /^rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+)(%?))?\)$/.exec(text);
  if (match) {
    const channels = [match[1], match[2], match[3]].map(Number);
    const alpha = match[4] === undefined ? 1 : Number(match[4]) / (match[5] === "%" ? 100 : 1);
    if (!channels.every((channel) => Number.isFinite(channel) && channel >= 0 && channel <= 255)) return null;
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return null;
    const rounded = channels.map((channel) => Math.round(channel));
    return { channels: rounded, p3: srgb8ToP3(rounded), alpha: Math.round(alpha * 1000) / 1000, wide: false, text };
  }
  return readWide(text);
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
  if (isColourProp(prop)) {
    const colour = parseColour(value);
    if (colour === null) return "it is not a colour";
    if (colour.exempt || colour.alpha === 0) return null;
    if (colour.alpha < 1) return "it is a translucent colour";
    // US-DSN-031 AC5: a wide colour is on-token when either of its keys is — the sRGB leaf it falls back to, or the
    // display-p3 leaf the generator wrote beside it.
    if (colour.channels && tokens.colours.has(colourHex(colour.channels))) return null;
    if (colour.p3 && tokens.colours.has(`display-p3:${colourHex(colour.p3)}`)) return null;
    return "it is not a token colour";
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
  // US-DSN-031 AC7: a colour outside display-p3 leaves the control unchecked, as a translucent one does — no CIE Y
  // can be taken from it. Same-colour, ratio and the printed word all work from the wide form when a pair is wide.
  const outsideP3 = (colour) => colour !== null && !colour.exempt && colour.alpha > 0 && colour.p3 === null;
  if (outsideP3(fill) || outsideP3(ground) || sides.some(outsideP3)) return null;
  const shown = (colour) => (colour.wide ? colour.text : colourHex(colour.channels));
  const widePair = (a, b) => a.wide || b.wide;
  const pairRatio = (a, b) =>
    widePair(a, b)
      ? ratio({ colorSpace: "display-p3", components: a.p3.map((c) => c / 255) }, { colorSpace: "display-p3", components: b.p3.map((c) => c / 255) })
      : ratio(colourHex(a.channels), colourHex(b.channels));
  const groundText = shown(ground);
  // AC6: a side painted in the control's own fill colour adds no edge, so it is not a visible border — sameness is
  // the 8-bit display-p3 channels, so an `oklch()` side and an `rgb()` fill of the same colour are the same colour.
  const sameAsFill = (colour) => opaque(fill) && colour.p3.every((c, i) => c === fill.p3[i]);
  const visible = sides
    .filter(opaque)
    .filter((colour) => !sameAsFill(colour))
    .map((colour) => ({ text: shown(colour), ratio: pairRatio(colour, ground) }));
  const best = visible.reduce((a, b) => (a === null || b.ratio > a.ratio ? b : a), null);
  const fillRatio = opaque(fill) ? pairRatio(fill, ground) : 1;
  const passes = (measured) => measured >= CONTROL_FLOOR;

  if (control.kind === "button") {
    // AC4: a button's label identifies it, so with no boundary of its own it owes nothing; when it draws one over a fill
    // that does not identify it, that boundary has to reach 3:1.
    if (best === null || passes(fillRatio) || passes(best.ratio)) return null;
    return borderFinding({ selector: control.selector, mode: control.mode, ratio: best.ratio, border: best.text, ground: groundText });
  }
  if (best !== null) {
    if (passes(best.ratio) || passes(fillRatio)) return null;
    return borderFinding({ selector: control.selector, mode: control.mode, ratio: best.ratio, border: best.text, ground: groundText });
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

/**
 * One ink of a chart mark or label (US-DSN-023 AC3): its colour blended over the opaque ground at its folded alpha
 * and rounded to 8 bits, with the ratio that blend reaches — or `null` when the paint is no colour, exempt, or
 * carries no alpha a person can see.
 */
const inkOf = (text, ground) => {
  const colour = typeof text === "string" ? parseColour(text) : null;
  if (colour === null || colour.exempt || !colour.channels || !(colour.alpha > 0)) return null;
  const blended = colour.channels.map((channel, index) => Math.round(colour.alpha * channel + (1 - colour.alpha) * ground[index]));
  const hex = colourHex(blended);
  return { ratio: ratio(hex, colourHex(ground)), hex };
};

/**
 * One finding per chart selector whose mark or label cannot be seen against its ground (US-DSN-023 AC3/AC4),
 * following `controlFindings`: judged in each mode, the faintest rendering is the one named (`count` is how many
 * marks of that selector fail in that mode). A mark passes on either ink — its fill, or its stroke when it has one —
 * and a decorative mark owes nothing; a label is judged on its fill alone and is never decoration.
 */
export function markFindings(marks) {
  const worst = new Map();
  for (const mark of marks) {
    if (mark.kind === "mark" && mark.decor) continue;
    const groundColour = parseColour(mark.ground);
    if (groundColour === null || groundColour.exempt || !groundColour.channels) continue;
    const ground = groundColour.channels;
    const floor = mark.kind === "label" ? LABEL_FLOOR : MARK_FLOOR;
    const inks = [];
    const fill = inkOf(mark.fill, ground);
    if (fill) inks.push({ name: "fill", ...fill });
    if (mark.kind === "mark") {
      const stroke = inkOf(mark.stroke, ground);
      if (stroke) inks.push({ name: "stroke", ...stroke });
    }
    if (!inks.length) continue;
    const best = inks.reduce((a, b) => (b.ratio > a.ratio ? b : a));
    if (best.ratio >= floor) continue;
    const count = Number.isInteger(mark.count) && mark.count >= 1 ? mark.count : 1;
    const problem = {
      selector: mark.selector,
      kind: mark.kind,
      ratio: best.ratio,
      mode: mark.mode,
      count,
      line:
        `chart ${mark.kind} ${best.ratio.toFixed(2)}:1 under ${floor}:1 (${mark.mode}): ${mark.selector} — ` +
        `${best.name} ${best.hex} on ${colourHex(ground)}` +
        (mark.kind === "mark" ? ` — ${count} mark${count === 1 ? "" : "s"}` : ""),
    };
    const seen = worst.get(mark.selector);
    if (!seen || problem.ratio < seen.ratio) worst.set(mark.selector, problem);
  }
  return [...worst.values()].sort((a, b) => a.selector.localeCompare(b.selector));
}
