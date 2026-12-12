// The rendered audit's page half (US-DSN-010): one expression that reads every audited computed value in the page it is
// evaluated in and evaluates to a JSON string. Run it through the chrome-devtools MCP's `evaluate_script`, or let
// `design-audit.mjs` evaluate it over CDP; the result is the same shape:
//
//   { values:   [{prop, value, selector, count}], canvases: [selector],
//     controls: [{selector, kind, mode, borders: [colour], background, ground}] }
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
// The snippet reads the page and writes nothing to it, with one exception: to learn the canvas colour it appends one
// hidden `div` (`display: none; background-color: Canvas`) and removes it at once, which a `MutationObserver` on the
// page will see.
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

  /** `rgb(r, g, b)` / `rgba(r, g, b, a)` with the channels Chrome rendered; anything else is passed through untouched. */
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
    if (prop === "color" || prop.endsWith("-color")) return colour(value);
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

  /** The alpha a computed colour paints with, or `null` when it is not a colour this page rendered. */
  const alpha = (value) => {
    const match = /^rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+)(%?))?\)$/.exec(
      String(value).trim().toLowerCase().replace(/\s+/g, " "),
    );
    if (!match) return null;
    return match[4] === undefined ? 1 : Number(match[4]) / (match[5] === "%" ? 100 : 1);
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
   * One recorded control (AC7's shape), or `null` when a colour in it is not one the browser reports as `rgb()` — a
   * wide-gamut `oklch()`, `lab()`, `color()` or `color-mix()` result (AC5). Writing that text into the recording would
   * make the driver refuse its own snippet, and the colour rule already reports the colour itself, so the control is
   * exempt instead.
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

  const controls = [];
  // `prefers-color-scheme` has two values, and the driver emulates one of them per run, so this is the scheme the
  // template below is painted in — the mode a finding is reported against.
  const scheme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

  const values = [];
  const canvases = [];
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
    const control = kind(element);
    if (control !== null && !exempt(element)) {
      const recorded = record(element, style, path, control, scheme);
      if (recorded !== null) controls.push(recorded);
    }
  }

  const counted = new Map();
  for (const value of values) {
    const key = `${value.prop}\u0000${value.value}\u0000${value.selector}`;
    const seen = counted.get(key);
    if (seen) seen.count += 1;
    else counted.set(key, { ...value, count: 1 });
  }
  return JSON.stringify({ values: [...counted.values()], canvases, controls });
})()
