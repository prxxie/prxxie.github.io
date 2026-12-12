#!/usr/bin/env node
/**
 * The fonts half of the rendered audit (US-DSN-013 AC1): which families the page names, which of them it really draws,
 * and the one line the driver prints about them.
 *
 * Kept beside `design-audit.snippet.js` and out of `design-audit.mjs` so the driver stays a driver. `FONTS_PROBE` is an
 * expression that evaluates to a JSON string in the page it is evaluated in — the same shape a recording would hold — and
 * `readFonts` validates it the way the audit validates a recorded result, so a driver that evaluates it through the
 * chrome-devtools MCP reads the same answer.
 *
 * What the probe reports (§ 5 of the story):
 *
 * - The families are the FIRST family of each distinct `font-family` stack that the page's own CSS sets on an element
 *   that renders text, in order of first use. A stack's backups are not the page's decision, so they are not reported:
 *   `"Lora", Georgia, serif` names `Lora`. Generic families (`serif`, `sans-serif`, `monospace`, `system-ui`, `ui-*`,
 *   `cursive`, `fantasy`, `emoji`, `math`, `fangsong`) are never reported.
 * - The user agent's own stack is not the page's either: an element no author rule styles inherits it, so a stack equal
 *   to the one a fresh, unstyled document computes is skipped. That is why a page that styles only `body` does not
 *   report the browser's `Times New Roman` on `<html>`.
 * - A family is `loaded` when an `@font-face` the page declares for it has finished loading, or when the classic
 *   two-generic test says the family is drawn: text set in `"F", monospace` measures the same as text set in `"F",
 *   serif`, which can only happen when F is used in both. Otherwise it `fell back` — the page shows some other face.
 *   A fontconfig metric-compatible alias (`Arial` → `Liberation Sans`) reads as loaded, because it is drawn.
 * - C0 and C1 control characters are stripped from a family name before it is printed.
 *
 * The probe reads no network and needs no settled state of its own — the driver waits for `document.fonts` first, so a
 * family still loading here is one that never arrived.
 */
const GENERIC = new Set([
  "serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace",
  "ui-rounded", "emoji", "math", "fangsong", "-apple-system", "blinkmacsystemfont",
]);
/** A long run of narrow, wide, digit and Vietnamese glyphs: two different faces almost never measure the same. */
const SAMPLE = "mmmmmmmmmmlliWW0ĐẶCđặcưỡnỹỷỹưỡng 0123456789 the quick brown fox jumps over the lazy dog";
/** C0, C1 and the bidi controls: a name out of a stylesheet is printed, so none of them may reach a terminal. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;
/** The same for any other string out of a page the audit prints — a selector, in a control-boundary finding (US-DSN-015). */
export const printable = (text) => String(text).replace(CONTROL, "").trim();

export const FONTS_PROBE = `(() => {
  const GENERIC = new Set(${JSON.stringify([...GENERIC])});
  const SAMPLE = ${JSON.stringify(SAMPLE)};
  const CONTROL = ${CONTROL.toString()};
  const clean = (name) => String(name).replace(CONTROL, "").trim();
  const unquote = (name) => clean(String(name).trim().replace(/^["']|["']$/g, "").trim());
  const key = (list) => list.map((part) => unquote(part).toLowerCase()).filter(Boolean).join(", ");

  const visible = (element) => {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") return false;
    const box = element.getBoundingClientRect();
    return !(box.width === 0 && box.height === 0);
  };
  /** The element puts words on the page itself, rather than only passing a stack on to a child. */
  const rendersText = (element) =>
    [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim() !== "");

  // The stack a document with no author CSS computes: what the browser would use if the page had said nothing.
  const userAgentStack = (() => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:absolute;top:0;left:0;width:0;height:0;border:0;visibility:hidden";
    document.documentElement.append(frame);
    let stack = "";
    try {
      const doc = frame.contentDocument;
      if (doc && doc.body) stack = key(getComputedStyle(doc.body).fontFamily.split(","));
    } catch {
      stack = "";
    }
    frame.remove();
    return stack;
  })();

  const families = [];
  const seen = new Set();
  for (const element of document.querySelectorAll("*")) {
    if (!rendersText(element) || !visible(element)) continue;
    const stack = getComputedStyle(element).fontFamily;
    const stackKey = key(stack.split(","));
    if (!stackKey || stackKey === userAgentStack || seen.has(stackKey)) continue;
    seen.add(stackKey);
    const first = unquote(String(stack).split(",")[0] ?? "");
    if (!first || GENERIC.has(first.toLowerCase())) continue;
    families.push(first);
  }

  const canvas = document.createElement("canvas").getContext("2d");
  const widthOf = (font) => {
    canvas.font = font;
    return canvas.measureText(SAMPLE).width;
  };
  const loadedByFace = new Set();
  for (const face of document.fonts) {
    if (face.status === "loaded") loadedByFace.add(unquote(face.family).toLowerCase());
  }
  const loaded = [];
  const fellBack = [];
  for (const family of families) {
    const quoted = family.replace(/["\\\\]/g, "");
    // The two-generic test: a family that is drawn is drawn behind both generics, so the widths agree.
    const throughMono = widthOf('40px "' + quoted + '", monospace');
    const throughSerif = widthOf('40px "' + quoted + '", serif');
    const drawn = Math.abs(throughMono - throughSerif) < 0.01;
    (loadedByFace.has(family.toLowerCase()) || drawn ? loaded : fellBack).push(family);
  }
  return JSON.stringify({ loaded, fellBack });
})()`;

/**
 * `{loaded, fellBack}` from the probe's JSON string (or the already parsed object), or `{error}` naming why it is not
 * that. Nothing is repaired: a result that is not the two lists the driver prints is refused, never read as clean — and
 * the driver refuses before it captures a pixel.
 */
export function readFonts(value) {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return { error: "does not parse as JSON" };
    }
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return { error: "is not a JSON object" };
  const keys = Object.keys(parsed).sort();
  if (keys.join(",") !== "fellBack,loaded") return { error: "holds keys other than loaded and fellBack" };
  for (const key of ["loaded", "fellBack"]) {
    const list = parsed[key];
    if (!Array.isArray(list) || list.some((item) => typeof item !== "string" || !item.trim())) {
      return { error: `holds a ${key} list that is not a list of family names` };
    }
  }
  return { loaded: parsed.loaded, fellBack: parsed.fellBack };
}

/** The line AC1 asks for: every family the page names, in order, in the list it ended up in. Control characters go. */
export function fontsLine(fonts) {
  const names = (list) => (list.length ? list.map((name) => String(name).replace(CONTROL, "")).join(", ") : "none");
  return `fonts: loaded ${names(fonts.loaded)}; fell back: ${names(fonts.fellBack)}`;
}
