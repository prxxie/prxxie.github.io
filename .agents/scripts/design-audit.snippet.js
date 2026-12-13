// The rendered audit's page half (US-DSN-010): one expression that reads every audited computed value in the page it is
// evaluated in and evaluates to a JSON string. Run it through the chrome-devtools MCP's `evaluate_script`, or let
// `design-audit.mjs` evaluate it over CDP; the result is the same shape:
//
//   { values:   [{prop, value, selector, count}], canvases: [selector],
//     motion:   [{prop, value, selector, count}],
//     marks:    [{chart, selector, kind, mode, fill, stroke, ground, decor, count}],
//     charts:   [selector],
//     controls: [{selector, kind, mode, borders: [colour], background, ground}] }
//
// `marks`/`charts` are what a chart drawn in SVG owes (US-DSN-023): every visible shape inside a `[data-chart]`
// element is a mark, every visible `text`/`tspan` a label, with its paints' alphas folded over its ground. Nothing
// outside a chart is read as a mark, so the default black `fill` of an HTML element is never judged.
//
// `motion` is what the page actually animates with (US-DSN-026): computed transition/animation durations and
// delays in `<n>ms>`, `0ms` items dropped, so the driver can hold them against the recording's duration tokens.
//
// `value` is normalised to `rgb()` / `rgba()` and `px` so a recorded result compares byte-for-byte with the next run.
// `count` is how many elements the selector covers: the path is a coarse one (tag, id, classes, at most four levels), so
// a class shared by three paragraphs is one row with `count: 3`. Hidden elements and elements with no box are skipped;
// `canvases` names the elements whose content is drawn and cannot be read from computed style. A page with more than
// 5000 visible elements is refused rather than partly audited.
//
// `controls` is what the boundary check needs (US-DSN-015): one entry per text-entry control and per button, with the
// four border sides in top/right/bottom/left order — `transparent` for a side that draws nothing at all — the fill, the
// ground it sits on, and the colour scheme it was seen in. Deciding the rule from these numbers is
// `design-audit-values.mjs`'s job; deciding what is a visible side is this file's, because only the page knows it.
//
// The snippet reads the page and writes nothing to it, with two exceptions: to learn a canvas colour it appends one
// hidden `div` (`display: none; background-color: Canvas`) and removes it at once, which a `MutationObserver` on the
// page will see. The driver likewise appends one `<style id="design-audit-hud">` while it samples HUD text and
// removes it afterwards (US-DSN-029) — also visible to a `MutationObserver`.
(() => {
  const PROPS = [
    ["color", "color"],
    ["background-color", "backgroundColor"],
    ["border-top-color", "borderTopColor"],
    ["border-right-color", "borderRightColor"],
    ["border-bottom-color", "borderBottomColor"],
    ["border-left-color", "borderLeftColor"],
    ["outline-color", "outlineColor"],
    ["font-size", "fontSize"],
    ["font-family", "fontFamily"],
    ["border-radius", "borderRadius"],
  ];
  /** One computed time (`0.15s`) as the `<n>ms` a duration token is compared in, or null when it is not a time. */
  const millis = (text) => {
    const match = /^(-?[\d.]+)s$/.exec(String(text).trim());
    return match ? `${Math.round(Number(match[1]) * 1000000) / 1000}ms` : null;
  };
  const list = (text) => String(text).split(",").map((item) => item.trim());
  /**
   * The running transitions and animations of one element (US-DSN-026): a transition counts when its property list
   * names one, an animation when its name list does; a `0ms` duration or delay animates nothing and is dropped.
   */
  const motionOf = (style, sel) => {
    const out = [];
    const push = (prop, text) => {
      for (const item of list(text)) {
        const value = millis(item);
        if (value && value !== "0ms") out.push({ prop, value, selector: sel });
      }
    };
    if (list(style.transitionProperty).some((name) => name !== "none")) {
      push("transition-duration", style.transitionDuration);
      push("transition-delay", style.transitionDelay);
    }
    if (list(style.animationName).some((name) => name !== "none")) {
      push("animation-duration", style.animationDuration);
      push("animation-delay", style.animationDelay);
    }
    return out;
  };

  const MAX_ELEMENTS = 5000;
  const MAX_DEPTH = 4;
  /** The kinds of control that owe a boundary (US-DSN-015 § 4), and the input types that owe nothing (AC5). */
  const TEXT_ENTRY_ROLES = ["combobox", "searchbox", "textbox"];
  const BUTTON_TYPES = ["button", "reset", "submit"];
  const EXEMPT_TYPES = ["checkbox", "color", "file", "hidden", "image", "radio", "range"];
  const SIDES = ["Top", "Right", "Bottom", "Left"];

  const number = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? String(Math.round(parsed * 100) / 100) : null;
  };

  /**
   * `rgb(r, g, b)` / `rgba(r, g, b, a)` with the channels Chrome rendered. A wide-gamut colour Chrome reports —
   * `color(display-p3 …)`, `oklch()` or `lab()` (US-DSN-031 AC8) — is passed through normalised (lower case, one
   * space), so the driver reads the same text the page painted; anything else is passed through untouched.
   */
  const colour = (value) => {
    const text = String(value).trim().toLowerCase().replace(/\s+/g, " ");
    const match = /^rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+)(%?))?\)$/.exec(text);
    if (!match) return text;
    const channels = [match[1], match[2], match[3]].map((channel) => Math.round(Number(channel)));
    const alpha = match[4] === undefined ? 1 : Number(match[4]) / (match[5] === "%" ? 100 : 1);
    if (!channels.every((channel) => Number.isFinite(channel) && channel >= 0 && channel <= 255)) return text;
    if (!Number.isFinite(alpha) || alpha >= 1) return `rgb(${channels.join(", ")})`;
    return `rgba(${channels.join(", ")}, ${Math.round(alpha * 1000) / 1000})`;
  };

  /** A length: `17px`, `17.5px`, `8px 12px`, `8px / 12px`; every component keeps its unit so the comparison sees it. */
  const length = (value) => {
    const parts = String(value).trim().split(/\s+/).filter(Boolean);
    const normalised = parts.map((part) => {
      if (part === "/") return part;
      const match = /^(-?\d+(?:\.\d+)?)([a-z%]*)$/i.exec(part);
      if (!match) return part;
      const size = number(match[1]);
      return size === null ? part : `${size}${match[2].toLowerCase()}`;
    });
    return normalised.join(" ");
  };

  const family = (value) => String(value).replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").trim();

  const normalise = (prop, value) => {
    if (prop === "color" || prop.endsWith("-color") || prop === "fill" || prop === "stroke" || prop === "stop-color") return colour(value);
    if (prop === "font-family") return family(value);
    return length(value);
  };

  /** `tag#id` for an element with an id, else tag plus up to two classes, at most four levels up. */
  const selector = (element) => {
    const parts = [];
    let node = element;
    for (let depth = 0; node && node.nodeType === 1 && depth < MAX_DEPTH; depth += 1) {
      if (node.id && /^[A-Za-z][\w-]*$/.test(node.id)) {
        parts.unshift(`#${node.id}`);
        return parts.join(" > ");
      }
      const classes = [...node.classList].slice(0, 2).filter((name) => /^[A-Za-z][\w-]*$/.test(name));
      parts.unshift(`${node.tagName.toLowerCase()}${classes.map((name) => `.${name}`).join("")}`);
      node = node.parentElement;
    }
    return parts.join(" > ") || "html";
  };

  const visible = (element) => {
    const style = getComputedStyle(element);
    if (style.display === "none") return false;
    if (style.visibility === "hidden" || style.visibility === "collapse") return false;
    const box = element.getBoundingClientRect();
    return !(box.width === 0 && box.height === 0);
  };

  /**
   * The alpha a computed colour paints with, or `null` when it is not a colour the driver reads: `rgb()`/`rgba()`,
   * or a wide-gamut `color(display-p3 …)`, `oklch()` or `lab()` with an optional `/ alpha` (US-DSN-031 AC8).
   */
  const alpha = (value) => {
    const text = String(value).trim().toLowerCase().replace(/\s+/g, " ");
    const match = /^rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+)(%?))?\)$/.exec(text);
    if (match) return match[4] === undefined ? 1 : Number(match[4]) / (match[5] === "%" ? 100 : 1);
    if (!/^(?:color\(display-p3\s+[\d.]+\s+[\d.]+\s+[\d.]+(?:\s*\/\s*[\d.]+%?)?\)|(?:oklch|lab)\([^()]*\))$/.test(text)) return null;
    const alphaMatch = /\/\s*([\d.]+)(%?)\)$/.exec(text);
    if (!alphaMatch) return 1;
    const a = Number(alphaMatch[1]) / (alphaMatch[2] === "%" ? 100 : 1);
    return Number.isFinite(a) && a >= 0 && a <= 1 ? a : null;
  };

  /**
   * The ground under a page that paints none of its own (AC6): the canvas colour the browser uses in this run, read from a
   * probe styled `background-color: Canvas` under the root's `color-scheme`, so a dark run of a page declaring
   * `color-scheme: light dark` is judged against the dark canvas and not against a fixed white. `null` when the browser
   * does not report it as `rgb()`, which exempts the control rather than inventing a ground.
   */
  const canvas = (() => {
    const probe = document.createElement("div");
    probe.style.cssText = "display: none; background-color: Canvas";
    document.documentElement.append(probe);
    const painted = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return alpha(painted) === 1 ? colour(painted) : null;
  })();

  /**
   * The ground a control sits on (AC6): the background of the nearest ancestor that paints one opaquely, else the canvas
   * above. A translucent wrapper is skipped, because what a person sees under the control is what is under the wrapper; a
   * wrapper painted in a colour the browser does not report as `rgb()` is `null` instead — the control is exempt, since
   * nothing can be measured against it.
   */
  const ground = (element) => {
    for (let node = element.parentElement; node; node = node.parentElement) {
      const painted = getComputedStyle(node).backgroundColor;
      const transparency = alpha(painted);
      if (transparency === null) return null;
      if (transparency === 1) return colour(painted);
    }
    return canvas;
  };

  /** `text entry`, `button`, or `null` for anything that is not a control — the tag or the role decides, never a class. */
  const kind = (element) => {
    const tag = element.tagName.toLowerCase();
    const type = (element.getAttribute("type") || "text").toLowerCase();
    if (tag === "input" && EXEMPT_TYPES.indexOf(type) !== -1) return null;
    const role = (element.getAttribute("role") || "").toLowerCase();
    if (role === "button") return "button";
    if (TEXT_ENTRY_ROLES.indexOf(role) !== -1) return "text entry";
    if (tag === "button") return "button";
    if (tag === "select" || tag === "textarea") return "text entry";
    if (tag !== "input") return null;
    return BUTTON_TYPES.indexOf(type) !== -1 ? "button" : "text entry";
  };

  /** AC5: a control a person cannot operate or does not need to find owes no boundary, so it is not recorded at all. */
  const exempt = (element) =>
    element.matches(":disabled") ||
    (element.getAttribute("aria-disabled") || "").toLowerCase() === "true" ||
    element.hasAttribute("hidden");

  /**
   * AC6: a side is drawn when it is at least 1px and styled; every other side is recorded as `transparent`, so the four
   * entries always map to top, right, bottom and left. Whether a drawn colour is opaque enough to be a boundary is the
   * judge's rule — recording a translucent side as itself is what lets AC5 exempt the control, and what makes a recorded
   * result judge the same way a rendered page does.
   */
  const borders = (style) =>
    SIDES.map((side) => {
      const width = Number.parseFloat(style[`border${side}Width`]);
      const line = style[`border${side}Style`];
      if (!(width >= 1) || line === "none" || line === "hidden") return null;
      return style[`border${side}Color`];
    });

  /**
   * One recorded control (AC7's shape), or `null` when a colour in it is not one the driver reads — `rgb()`, or a
   * wide-gamut `color(display-p3 …)`, `oklch()` or `lab()` result (US-DSN-031 AC8); a `color(srgb …)`, `lch()` or
   * `color-mix()` result still exempts the control. Writing text the driver refuses into the recording would make it
   * refuse its own snippet, and the colour rule already reports the colour itself, so the control is exempt instead.
   */
  const record = (element, style, path, control, scheme) => {
    const sides = borders(style);
    const fill = style.backgroundColor;
    const paintedGround = ground(element);
    if (paintedGround === null || alpha(fill) === null) return null;
    if (sides.some((painted) => painted !== null && alpha(painted) === null)) return null;
    return {
      selector: path,
      kind: control,
      mode: scheme,
      borders: sides.map((painted) => (painted === null ? "transparent" : colour(painted))),
      background: colour(fill),
      ground: paintedGround,
    };
  };

  /** The shapes a chart draws with, and the text a chart labels with (US-DSN-023 AC2): the tag decides the kind. */
  const SHAPES = new Set(["rect", "circle", "ellipse", "path", "polygon", "polyline", "line"]);
  const LABELS = new Set(["text", "tspan"]);
  const num = (text) => {
    const parsed = Number.parseFloat(text);
    return Number.isFinite(parsed) ? parsed : 1;
  };
  /** The group opacity an element paints through (US-DSN-023 AC3): `opacity` multiplies down the ancestor chain. */
  const opacityOf = (element) => {
    let product = 1;
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
      product *= num(getComputedStyle(node).opacity);
    }
    return product;
  };
  /**
   * A paint with an alpha folded in (US-DSN-023 AC3): an `rgb()`/`rgba()` is rebuilt at the folded alpha, a wide
   * notation has its `/ alpha` set, so the judge blends exactly what the page paints.
   */
  const folded = (paint, alpha) => {
    const match = /^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+)(%?))?\)$/.exec(paint);
    if (match) {
      const channels = [match[1], match[2], match[3]];
      const own = match[4] === undefined ? 1 : Number(match[4]) / (match[5] === "%" ? 100 : 1);
      const foldedAlpha = Math.round(alpha * own * 1000) / 1000;
      return foldedAlpha >= 1 ? `rgb(${channels.join(", ")})` : `rgba(${channels.join(", ")}, ${foldedAlpha})`;
    }
    if (alpha >= 1) return paint;
    const at = paint.lastIndexOf(")");
    const slash = paint.indexOf("/");
    return slash === -1 ? `${paint.slice(0, at)} / ${alpha})` : `${paint.slice(0, slash).trimEnd()} / ${alpha})`;
  };
  /**
   * One recorded chart mark or label (US-DSN-023 AC2/AC3), or `null` when its ground is a colour the browser does not
   * report as `rgb()` — the mark is unrecorded for the ratio, as a control is. A paint of `none`, and a stroke under
   * 1px, record as `transparent`; a paint server records as the `url(…)` it is.
   */
  const markOf = (element, style, path, chart, scheme) => {
    const paintedGround = ground(element);
    if (paintedGround === null) return null;
    const opacity = opacityOf(element);
    const fillText = String(style.fill).trim();
    const fill = /^url\(/i.test(fillText)
      ? fillText
      : fillText.toLowerCase() === "none"
        ? "transparent"
        : folded(colour(fillText), opacity * num(style.fillOpacity));
    const strokeText = String(style.stroke).trim();
    const width = Number.parseFloat(style.strokeWidth);
    const stroke = !(width >= 1) || strokeText.toLowerCase() === "none"
      ? "transparent"
      : /^url\(/i.test(strokeText)
        ? strokeText
        : folded(colour(strokeText), opacity * num(style.strokeOpacity));
    const decorEl = element.closest("[data-chart-decor]");
    return {
      chart: selector(chart),
      selector: path,
      kind: LABELS.has(element.tagName.toLowerCase()) ? "label" : "mark",
      mode: scheme,
      fill,
      stroke,
      ground: paintedGround,
      decor: decorEl !== null && chart.contains(decorEl),
      count: 1,
    };
  };

  const controls = [];
  const marks = [];
  const charts = [];
  // `prefers-color-scheme` has two values, and the driver emulates one of them per run, so this is the scheme the
  // template below is painted in — the mode a finding is reported against.
  const scheme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

  const values = [];
  const motion = [];
  const canvases = [];
  const hud = [];
  let hudUnreadable = 0;
  // US-DSN-029 AC1: HUD text is only sampled on a page with a visible canvas to be read against.
  const hasCanvas = [...document.querySelectorAll("canvas")].some((candidate) => visible(candidate));
  let audited = 0;
  for (const element of document.querySelectorAll("*")) {
    if (!visible(element)) continue;
    audited += 1;
    // Refuse rather than audit part of a page: a truncated result must never read as a clean one.
    if (audited > MAX_ELEMENTS) throw new Error(`page exceeds ${MAX_ELEMENTS} visible elements`);
    const style = getComputedStyle(element);
    const path = selector(element);
    if (element.tagName.toLowerCase() === "canvas" && !canvases.includes(path)) canvases.push(path);
    for (const [prop, property] of PROPS) values.push({ prop, value: normalise(prop, style[property]), selector: path });
    for (const item of motionOf(style, path)) motion.push(item);
    // US-DSN-023 AC2/AC5: inside a chart, shapes and labels are marks, stops record their stop-color, and every
    // mark/label also writes fill (and stroke, unless paint-server) rows beside the values — nowhere else.
    const chart = element.closest ? element.closest("[data-chart]") : null;
    if (chart) {
      if (element.matches("[data-chart]") && !charts.includes(path)) charts.push(path);
      const tag = element.tagName.toLowerCase();
      if (SHAPES.has(tag) || LABELS.has(tag)) {
        if (!/^url\(/i.test(String(style.fill).trim())) {
          values.push({ prop: "fill", value: normalise("fill", style.fill), selector: path });
        }
        if (!/^url\(/i.test(String(style.stroke).trim())) {
          const strokeWidth = Number.parseFloat(style.strokeWidth);
          values.push({ prop: "stroke", value: strokeWidth >= 1 ? normalise("stroke", style.stroke) : "transparent", selector: path });
        }
        const recordedMark = markOf(element, style, path, chart, scheme);
        if (recordedMark !== null) marks.push(recordedMark);
      }
      if (tag === "stop") values.push({ prop: "stop-color", value: normalise("stop-color", style.stopColor), selector: path });
    }
    const control = kind(element);
    if (control !== null && !exempt(element)) {
      const recorded = record(element, style, path, control, scheme);
      if (recorded !== null) controls.push(recorded);
    }
    // US-DSN-029 AC1: DOM text over a canvas is a HUD element when its own text has a box whose centre lies in
    // the 1280×900 viewport with the element before a canvas in `elementsFromPoint` order. A colour that is not
    // rgb()/rgba() cannot be composited by the sampler, so it is counted for the note, never silently dropped.
    if (hasCanvas) {
      const ownText = [...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join("");
      if (ownText.trim()) {
        const boxes = [];
        for (const node of element.childNodes) {
          if (node.nodeType !== 3 || !node.textContent.trim()) continue;
          const range = document.createRange();
          range.selectNode(node);
          for (const rect of range.getClientRects()) {
            const box = {
              x: Math.round(rect.left),
              y: Math.round(rect.top),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            };
            const cx = box.x + box.width / 2;
            const cy = box.y + box.height / 2;
            if (cx < 0 || cy < 0 || cx >= 1280 || cy >= 900) continue;
            const stack = document.elementsFromPoint(cx, cy);
            const at = stack.indexOf(element);
            if (at >= 0 && stack.slice(at + 1).some((other) => other.tagName && other.tagName.toLowerCase() === "canvas")) boxes.push(box);
          }
        }
        if (boxes.length) {
          const match = /^rgba?\(([^)]*)\)$/.exec(String(style.color).trim());
          if (!match) {
            hudUnreadable += 1;
          } else {
            const parts = match[1].split(",").map((part) => Number.parseFloat(part));
            const alpha = (parts.length > 3 ? parts[3] : 1) * opacityOf(element);
            hud.push({
              selector: path,
              text: ownText.replace(/\s+/g, " ").trim().slice(0, 40),
              color: `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alpha})`,
              boxes,
            });
          }
        }
      }
    }
  }

  const counted = new Map();
  for (const value of values) {
    const key = `${value.prop}\u0000${value.value}\u0000${value.selector}`;
    const seen = counted.get(key);
    if (seen) seen.count += 1;
    else counted.set(key, { ...value, count: 1 });
  }
  const countedMotion = new Map();
  for (const item of motion) {
    const key = `${item.prop}\u0000${item.value}\u0000${item.selector}`;
    const seen = countedMotion.get(key);
    if (seen) seen.count += 1;
    else countedMotion.set(key, { ...item, count: 1 });
  }
  const countedMarks = new Map();
  for (const item of marks) {
    const key = [item.chart, item.selector, item.kind, item.mode, item.fill, item.stroke, item.ground, item.decor].join("\u0000");
    const seen = countedMarks.get(key);
    if (seen) seen.count += 1;
    else countedMarks.set(key, { ...item });
  }
  const note = hudUnreadable ? `${hudUnreadable} text element(s) not sampled — colour is not rgb()` : undefined;
  return JSON.stringify({
    values: [...counted.values()],
    motion: [...countedMotion.values()],
    canvases,
    controls,
    marks: [...countedMarks.values()],
    charts,
    hud,
    ...(note ? { note } : {}),
  });
})()
