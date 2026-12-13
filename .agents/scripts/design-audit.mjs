#!/usr/bin/env node
/**
 * Audit what the browser rendered against the token set the generator wrote (US-DSN-010, ADR-0018 decision 4).
 *
 * `check-tokens.mjs` reads source; this reads `getComputedStyle`. Every colour, font size, family and radius the page
 * actually computed is compared with the DTCG file `design-tokens.mjs` wrote, so a framework class, an inline style or a
 * third-party widget that escapes the design is caught — including the one case a source scan cannot see, a value a
 * stylesheet no longer mentions but the page still renders.
 *
 * Usage: node .agents/scripts/design-audit.mjs (--url <url> | --values <json>) --tokens <dtcg.json>
 *          [--evidence <dir>] [--allow <file>]
 *        node .agents/scripts/design-audit.mjs --url <url> --shots-only --evidence <dir>
 *   --url        open this page in a local Chrome over CDP, evaluate design-audit.snippet.js once per mode the tokens
 *                carry, and audit what it returned
 *   --values     audit an already recorded snippet result (the chrome-devtools MCP route, and how a reviewer re-runs one);
 *                the recording's scheme is unknown, so colours are compared against every mode's tokens
 *   --tokens     the DTCG file the page's tokens came from
 *   --evidence   write one screenshot per width (375, 768, 1280 px) in each mode the tokens carry — in `--shots-only`,
 *                both schemes — and nothing leaves it
 *   --allow      one `<selector> — <reason>` per line, for a third-party embed the project accepts
 *   --shots-only screenshot the page and name its fonts, and audit nothing (US-DSN-013 AC3): the mode a specimen is
 *                proved in, where the page is not the product and has no token set to be judged against
 *
 * Every `--url` run prints one `fonts: loaded …; fell back: …` line, after the page's fonts settle and before any value
 * is read (AC1): a direction shown in a fallback face looks like a different design, so the run has to say so.
 *
 * It also judges each control's boundary (US-DSN-015): a text field or an outlined button whose only boundary is under
 * 3:1 against the ground it sits on is named, whatever colour drew it — token or literal. That is the one finding a
 * clean token set cannot prevent, so it exits `1` like an off-token value and `--allow` accepts it with a reason.
 *
 * Exit codes: 0 = every value inside the token set and every control boundary at 3:1 (or a shot-only run that wrote its
 * screenshots), 1 = off-token values or a control boundary under 3:1, 2 = usage, no browser, or a page the browser could
 * not load.
 * Node standard library only (NFR-03): CDP over the global `WebSocket` and `fetch`.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { FONTS_PROBE, fontsLine, readFonts } from "./design-audit-fonts.mjs";
import { CONTROL_FLOOR, MARK_FLOOR, controlFindings, isColourProp, markFindings, offToken, parseColour, parseControlColour } from "./design-audit-values.mjs";
import { HUD_FRAME_GAP_MS, HUD_FRAMES, HUD_VIEWPORT, decodePng, hudFindings } from "./design-audit-hud.mjs";
import { tokenSet } from "./design-token-set.mjs";
import { isMain } from "./is-main.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The page half of the audit: an expression that evaluates to the JSON this driver reads. */
export const SNIPPET = path.join(HERE, "design-audit.snippet.js");
const SCRIPT = "node .agents/scripts/design-audit.mjs";
const USAGE = `usage: ${SCRIPT} (--url <url> | --values <json>) --tokens <dtcg.json> [--evidence <dir>] [--allow <file>] [--state <?query|#hash>]… [--webgl] [--vision <protanopia|deuteranopia|tritanopia|achromatopsia>]…\n` +
  `       ${SCRIPT} --url <url> --shots-only --evidence <dir> [--state <?query|#hash>]… [--webgl] [--vision <protanopia|deuteranopia|tritanopia|achromatopsia>]…`;
const EVIDENCE_WIDTHS = [375, 768, 1280];
const VIEWPORT_HEIGHT = 900;
const START_TIMEOUT_MS = 20_000;
const LOAD_TIMEOUT_MS = 15_000;
const COMMAND_TIMEOUT_MS = 30_000;
const CLOSE_TIMEOUT_MS = 5_000;
const POLL_MS = 25;
const PROFILE_PREFIX = "design-audit-profile-";
const NO_CHROME = "no Chrome — run the snippet through the chrome-devtools MCP and pass --values";
const BROWSERS = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"];
/** Every property the snippet reads, in the order the JSON reports them. */
export const PROPS = [
  "color", "background-color", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
  "outline-color", "font-size", "font-family", "border-radius", "fill", "stroke", "stop-color",
];
const RECORD_KEYS = ["canvases", "charts", "controls", "hud", "marks", "motion", "note", "values"];
const MARK_KEYS = ["chart", "count", "decor", "fill", "kind", "mode", "selector", "stroke", "ground"];
/** The motion properties the snippet records (US-DSN-026), each `<n>ms` against the token set's durations. */
const MOTION_PROPS = ["transition-duration", "transition-delay", "animation-duration", "animation-delay"];
const MOTION_VALUE = /^(-?\d+(?:\.\d+)?)ms$/;
/** The keys one recorded control carries (US-DSN-015 AC7), and the two kinds § 4 selects. */
const CONTROL_KEYS = ["background", "borders", "ground", "kind", "mode", "selector"];
const CONTROL_KINDS = ["button", "text entry"];
/** The snippet refuses a page over 5000 visible elements, so a recording cannot honestly hold more controls than that. */
const MAX_CONTROLS = 5000;

// -------------------------------------------------------------------------------------------------------------------
// Values: what a colour or a length means, and whether the token set holds it
// -------------------------------------------------------------------------------------------------------------------

// -------------------------------------------------------------------------------------------------------------------
// Inputs: the recorded result and the allow file, both validated before they are read
// -------------------------------------------------------------------------------------------------------------------

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** A recorded snippet result: the shape the snippet returns, or the one line saying why it is not. */
export function readRecord(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: "does not parse as JSON" };
  }
  // A driver that hands the snippet's JSON string back (the MCP does) leaves it wrapped once more.
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return { error: "holds a string that does not parse as JSON" };
    }
  }
  if (!isRecord(parsed)) return { error: "is not a JSON object" };
  for (const key of Object.keys(parsed).sort()) {
    if (!RECORD_KEYS.includes(key)) return { error: `holds an unknown key '${key}' — expected values, motion and canvases` };
  }
  if (!Array.isArray(parsed.values)) return { error: "holds no values list" };
  const values = [];
  for (const [index, item] of parsed.values.entries()) {
    if (!isRecord(item)) return { error: `values[${index}] is not an object` };
    for (const key of Object.keys(item).sort()) {
      if (!["prop", "value", "selector", "count"].includes(key)) return { error: `values[${index}] holds an unknown key '${key}'` };
    }
    if (!PROPS.includes(item.prop)) return { error: `values[${index}] names '${item.prop}', which is not an audited property` };
    if (typeof item.value !== "string" || !item.value.trim()) return { error: `values[${index}] (${item.prop}) has no value` };
    if (typeof item.selector !== "string" || !item.selector.trim()) return { error: `values[${index}] (${item.prop}) names no selector` };
    if (!Number.isInteger(item.count) || item.count < 1) return { error: `values[${index}] (${item.prop}) has no element count` };
    values.push({ prop: item.prop, value: item.value, selector: item.selector, count: item.count });
  }
  // US-DSN-026: a recording with no `motion` key is audited as before; one present is validated like `values`,
  // each value a `<n>ms` the snippet wrote, so a hand-built recording can never be silently skipped either.
  if ("motion" in parsed && !Array.isArray(parsed.motion)) return { error: "holds a motion list that is not a list" };
  const motion = [];
  for (const [index, item] of (parsed.motion ?? []).entries()) {
    if (!isRecord(item)) return { error: `motion[${index}] is not an object` };
    for (const key of Object.keys(item).sort()) {
      if (!["prop", "value", "selector", "count"].includes(key)) return { error: `motion[${index}] holds an unknown key '${key}'` };
    }
    if (!MOTION_PROPS.includes(item.prop)) return { error: `motion[${index}] names '${item.prop}', which is not an audited motion property` };
    if (typeof item.value !== "string" || !MOTION_VALUE.test(item.value)) return { error: `motion[${index}] (${item.prop}) has no millisecond value` };
    if (typeof item.selector !== "string" || !item.selector.trim()) return { error: `motion[${index}] (${item.prop}) names no selector` };
    if (!Number.isInteger(item.count) || item.count < 1) return { error: `motion[${index}] (${item.prop}) has no element count` };
    motion.push({ prop: item.prop, value: item.value, selector: item.selector, count: item.count });
  }
  const canvases = parsed.canvases ?? [];
  if (!Array.isArray(canvases) || canvases.some((selector) => typeof selector !== "string" || !selector.trim())) {
    return { error: "holds a canvases list that is not a list of selectors" };
  }
  // US-DSN-015 AC7: a recording with no `controls` key is audited as before; a `null` one is not "no controls", and one
  // control of the wrong shape is refused, so a hand-built recording can never be silently skipped.
  if ("controls" in parsed && !Array.isArray(parsed.controls)) return { error: "holds a controls list that is not a list" };
  const controls = "controls" in parsed ? parsed.controls : [];
  if (controls.length > MAX_CONTROLS) {
    return { error: `holds ${controls.length} controls — the snippet refuses a page over ${MAX_CONTROLS} visible elements` };
  }
  const readControls = [];
  for (const [index, item] of controls.entries()) {
    if (!isRecord(item)) return { error: `controls[${index}] is not an object` };
    for (const key of Object.keys(item).sort()) {
      if (!CONTROL_KEYS.includes(key)) return { error: `controls[${index}] holds an unknown key '${key}'` };
    }
    if (typeof item.selector !== "string" || !item.selector.trim()) return { error: `controls[${index}] names no selector` };
    if (!CONTROL_KINDS.includes(item.kind)) {
      return { error: `controls[${index}] has kind '${item.kind}', which is neither 'text entry' nor 'button'` };
    }
    if (item.mode !== "light" && item.mode !== "dark") {
      return { error: `controls[${index}] was seen in mode '${item.mode}', which is neither light nor dark` };
    }
    if (!Array.isArray(item.borders) || item.borders.length !== 4) {
      return { error: `controls[${index}] holds ${Array.isArray(item.borders) ? item.borders.length : "no"} border sides — expected four, top, right, bottom and left` };
    }
    for (const [side, value] of item.borders.entries()) {
      if (typeof value !== "string" || parseControlColour(value) === null) {
        return { error: `controls[${index}].borders[${side}] is not a colour` };
      }
    }
    if (typeof item.background !== "string" || parseControlColour(item.background) === null) {
      return { error: `controls[${index}] holds a background that is not a colour` };
    }
    const ground = typeof item.ground === "string" ? parseControlColour(item.ground) : null;
    if (ground === null || ground.exempt || ground.alpha !== 1) {
      return { error: `controls[${index}] holds a ground that is not an opaque colour` };
    }
    readControls.push({
      selector: item.selector,
      kind: item.kind,
      mode: item.mode,
      borders: [...item.borders],
      background: item.background,
      ground: item.ground,
    });
  }
  // US-DSN-023 AC1: a recording with no `marks` or `charts` key is audited as before; either present is validated,
  // so a hand-built chart recording can never be silently skipped.
  if ("charts" in parsed && (!Array.isArray(parsed.charts) || parsed.charts.some((selector) => typeof selector !== "string" || !selector.trim()))) {
    return { error: "holds a charts list that is not a list of selectors" };
  }
  const charts = parsed.charts ?? [];
  if ("marks" in parsed && !Array.isArray(parsed.marks)) return { error: "holds a marks list that is not a list" };
  const paintOf = (value) => typeof value === "string" && (parseColour(value) !== null || /^url\(/i.test(value));
  const marks = [];
  for (const [index, item] of (parsed.marks ?? []).entries()) {
    if (!isRecord(item)) return { error: `marks[${index}] is not an object` };
    for (const key of Object.keys(item).sort()) {
      if (!MARK_KEYS.includes(key)) return { error: `marks[${index}] holds an unknown key '${key}'` };
    }
    if (typeof item.chart !== "string" || !item.chart.trim()) return { error: `marks[${index}] names no chart selector` };
    if (typeof item.selector !== "string" || !item.selector.trim()) return { error: `marks[${index}] names no selector` };
    if (item.kind !== "mark" && item.kind !== "label") {
      return { error: `marks[${index}] has kind '${item.kind}', which is neither 'mark' nor 'label'` };
    }
    if (item.mode !== "light" && item.mode !== "dark") {
      return { error: `marks[${index}] was seen in mode '${item.mode}', which is neither light nor dark` };
    }
    if (!paintOf(item.fill)) return { error: `marks[${index}].fill is not a colour, none or a url(…)` };
    if (!paintOf(item.stroke)) return { error: `marks[${index}].stroke is not a colour, none or a url(…)` };
    const ground = parseColour(item.ground);
    if (ground === null || ground.exempt || ground.alpha !== 1) return { error: `marks[${index}].ground is not an opaque colour` };
    if (typeof item.decor !== "boolean") return { error: `marks[${index}] has no decor flag` };
    if (!Number.isInteger(item.count) || item.count < 1) return { error: `marks[${index}] has no element count` };
    marks.push({
      chart: item.chart, selector: item.selector, kind: item.kind, mode: item.mode,
      fill: item.fill, stroke: item.stroke, ground: item.ground, decor: item.decor, count: item.count,
    });
  }
  // US-DSN-029 AC1/AC7: a recording may carry `hud` (read and, under --values, ignored — it has no pixels) and
  // a `note`; either present is validated, so a hand-built recording can never smuggle an unread shape past.
  if ("note" in parsed && (typeof parsed.note !== "string" || !parsed.note.trim())) return { error: "holds a note that is not a string" };
  const note = parsed.note ?? null;
  if ("hud" in parsed && !Array.isArray(parsed.hud)) return { error: "holds a hud list that is not a list" };
  const hud = [];
  for (const [index, item] of (parsed.hud ?? []).entries()) {
    if (!isRecord(item)) return { error: `hud[${index}] is not an object` };
    for (const key of Object.keys(item).sort()) {
      if (!["selector", "text", "color", "boxes"].includes(key)) return { error: `hud[${index}] holds an unknown key '${key}'` };
    }
    if (typeof item.selector !== "string" || !item.selector.trim()) return { error: `hud[${index}] names no selector` };
    if (typeof item.text !== "string") return { error: `hud[${index}] has no text` };
    if (typeof item.color !== "string" || !/^rgba?\([^)]*\)$/.test(item.color.trim()) || parseColour(item.color) === null) {
      return { error: `hud[${index}] holds a colour that is not rgb()` };
    }
    if (!Array.isArray(item.boxes) || !item.boxes.length) return { error: `hud[${index}] holds no boxes` };
    const boxes = [];
    for (const [at, box] of item.boxes.entries()) {
      if (!isRecord(box) || ["x", "y", "width", "height"].some((key) => typeof box[key] !== "number" || !Number.isFinite(box[key]))) {
        return { error: `hud[${index}].boxes[${at}] is not a box` };
      }
      boxes.push({ x: box.x, y: box.y, width: box.width, height: box.height });
    }
    hud.push({ selector: item.selector, text: item.text, color: item.color, boxes });
  }
  return { values, motion, canvases, controls: readControls, marks, charts, hud, note };
}

/** `<selector> — <reason>` per line; `#` starts a comment. An entry without its reason is a usage error. */
export function readAllow(text) {
  const entries = [];
  const problems = [];
  for (const [index, line] of text.split("\n").entries()) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const at = trimmed.indexOf(" — ");
    const selector = at > 0 ? trimmed.slice(0, at).trim() : "";
    const reason = at > 0 ? trimmed.slice(at + 3).trim() : "";
    if (!selector || !reason) {
      problems.push(`allow line ${index + 1} names no reason — write '<selector> — <reason>', with the separator ' — ' (an em dash with spaces)`);
      continue;
    }
    entries.push({ selector, reason });
  }
  return { entries, problems };
}

// -------------------------------------------------------------------------------------------------------------------
// The browser: a local Chrome with a throwaway profile, driven over CDP
// -------------------------------------------------------------------------------------------------------------------

const executable = (target) => {
  try {
    return fs.statSync(target).isFile() && (fs.accessSync(target, fs.constants.X_OK), true);
  } catch {
    return false;
  }
};

/** `CHROME_PATH` when it is set (and executable), else the first browser of `BROWSERS` found on `PATH`. */
export function findChrome(env = process.env) {
  const override = env.CHROME_PATH;
  if (override) return executable(override) ? override : null;
  for (const dir of String(env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue;
    for (const name of BROWSERS) {
      const candidate = path.join(dir, name);
      if (executable(candidate)) return candidate;
    }
  }
  return null;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Poll `read` until it answers, the deadline passes, or the browser process is gone. */
async function poll(read, timeout, what, gone) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = read();
    if (value !== null && value !== undefined && value !== false) return value;
    if (gone()) throw new Error(`${what}: Chrome exited before it was ready`);
    if (Date.now() > deadline) throw new Error(`${what}: no answer after ${timeout} ms`);
    await wait(POLL_MS);
  }
}

/** Every browser start registers one async cleanup; a signal runs them all before the process leaves (§ 5). */
const cleanups = new Set();
let signalsInstalled = false;

function installSignalHandlers() {
  if (signalsInstalled) return;
  signalsInstalled = true;
  const stop = (code) => {
    void Promise.allSettled([...cleanups].map((run) => run())).then(() => process.exit(code));
  };
  process.once("SIGINT", () => stop(130));
  process.once("SIGTERM", () => stop(143));
  process.once("SIGHUP", () => stop(129));
}

/**
 * Open `url` in a local Chrome started with a throwaway profile on a random port, and return the calls the audit makes:
 * `emulate(mode)`, `emulateReduced(mode)`, `evaluate(expression)`, `capture({width, scheme})` and `close()`. The tab is opened at
 * `about:blank` and then navigated, because a target created at the URL can be read — and screenshotted — while it
 * still holds the empty document, before a server has answered. A redirect is followed, and `url` is the document that
 * was finally audited. `close()` kills the browser group, waits for it to exit and removes the profile; so does a
 * signal, and so does any throw on the way in.
 */
/** The software-renderer flags `--webgl` swaps in for `--disable-gpu` (US-DSN-028 AC1, measured on the Chrome in use). */
export const WEBGL_FLAGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];

/** Chrome's static flags after the profile directory; `--webgl` replaces `--disable-gpu`, byte for byte otherwise. */
export function chromeFlags(webgl = false) {
  return [
    "--no-first-run",
    "--no-default-browser-check",
    ...(webgl ? WEBGL_FLAGS : ["--disable-gpu"]),
    "--disable-dev-shm-usage",
    "--disable-extensions",
    "--hide-scrollbars",
  ];
}

export async function launchBrowser({ url, binary, env = process.env, webgl = false }) {
  installSignalHandlers();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), PROFILE_PREFIX));
  // The cleanup is registered the moment the profile exists: a signal that lands while Chrome is still starting must
  // still find the directory it has to remove.
  let child = null;
  let exited = false;
  const remove = () => fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  /** SIGKILL the browser's process group, and only while the child has not exited: the pid is not ours after that. */
  const killGroup = () => {
    if (!child || exited) return;
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch (error) {
      if (error.code !== "ESRCH") {
        // any other failure is not ours to fix here; the wait below and the profile removal still run
      }
    }
  };
  const groupAlive = () => {
    if (!child) return false;
    try {
      process.kill(-child.pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  /**
   * § 5: SIGKILL the whole group, wait until no process in it remains (capped by `CLOSE_TIMEOUT_MS`), then remove the
   * profile. Killing one pid had left the browser — and the profile it keeps writing — behind.
   */
  const release = async () => {
    killGroup();
    if (child) {
      const deadline = Date.now() + CLOSE_TIMEOUT_MS;
      while (groupAlive() && Date.now() < deadline) await wait(10);
    }
    try {
      remove();
    } catch {
      // the profile is a throwaway; a leftover directory must not turn an exit into a failure
    }
  };
  cleanups.add(release);

  const args = [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    ...chromeFlags(webgl),
  ];
  // Chrome refuses to start as root without this, and a sandbox cannot be made to work there; elsewhere it stays on.
  if (typeof process.getuid === "function" && process.getuid() === 0) args.push("--no-sandbox");
  // `detached` puts Chrome in a process group of its own, so a signal can kill every process it started.
  child = spawn(binary, [...args, "about:blank"], { stdio: "ignore", env, detached: true });
  child.once("exit", () => {
    exited = true;
  });
  child.once("error", () => {
    exited = true;
  });

  let socket = null;
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    cleanups.delete(release);
    try {
      socket?.close();
    } catch {
      // the socket may already be closed by the browser's exit
    }
    await release();
  };

  try {
    const port = await poll(
      () => {
        let recorded = null;
        try {
          recorded = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8");
        } catch {
          return null;
        }
        const line = recorded.split("\n")[0].trim();
        return /^\d+$/.test(line) ? Number(line) : null;
      },
      START_TIMEOUT_MS,
      "cannot start Chrome",
      () => exited,
    );

    const target = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent("about:blank")}`, {
      method: "PUT",
      signal: AbortSignal.timeout(COMMAND_TIMEOUT_MS),
    });
    if (!target.ok) throw new Error(`cannot open a tab in Chrome: HTTP ${target.status}`);
    const opened = await target.json();
    if (typeof opened.webSocketDebuggerUrl !== "string") throw new Error("cannot open a tab in Chrome: no debugging socket");

    const session = await connect(opened.webSocketDebuggerUrl);
    socket = session.socket;
    const command = async (method, params, timeout = COMMAND_TIMEOUT_MS) => {
      const message = await session.send(method, params, timeout);
      if (message.error) throw new Error(`${method} failed: ${message.error.message ?? "unknown error"}`);
      return message.result;
    };
    await command("Runtime.enable", {});
    await command("Page.enable", {});

    const evaluate = async (expression) => {
      const result = await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (result?.exceptionDetails) {
        const thrown = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text;
        throw new Error(`the page threw while evaluating: ${String(thrown).split("\n")[0]}`);
      }
      return result?.result?.value;
    };

    // Navigate from the blank tab and wait for that navigation's load event — never for a document that was already
    // there. The listener is armed first so a fast response cannot outrun it.
    const loaded = session.once("Page.loadEventFired", LOAD_TIMEOUT_MS);
    // A navigation that fails before its load event leaves this promise unawaited: handle it, so the rejection the
    // closing socket delivers is not an unhandled one.
    loaded.catch(() => {});
    const navigation = await command("Page.navigate", { url }, LOAD_TIMEOUT_MS);
    if (navigation?.isDownload) throw new Error(`the browser downloaded ${url} instead of rendering it`);
    if (navigation?.errorText) throw new Error(`the browser could not load ${url} — ${navigation.errorText}`);
    await loaded;

    // What the load event produced: a redirect is followed, so this is the final document, not the requested URL. Only
    // a tab that never left `about:blank` and the browser's own error page are refused.
    const finalUrl = await evaluate("document.documentURI");
    if (typeof finalUrl !== "string" || finalUrl === "about:blank") {
      throw new Error(`the browser is still on about:blank — it never loaded ${url}`);
    }
    if (finalUrl.startsWith("chrome-error:")) throw new Error(`the browser could not load ${url} — it showed its own error page`);

    // Fonts are cosmetic: wait for them, but a font that never arrives must not fail a page that has already loaded.
    const fontsDeadline = Date.now() + LOAD_TIMEOUT_MS;
    for (;;) {
      const settled = await evaluate("document.fonts.status !== 'loading'");
      if (settled !== false || Date.now() > fontsDeadline) break;
      await wait(POLL_MS);
    }

    const emulate = (mode) =>
      command("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: mode }] });

    /** The one reduced-motion emulation (US-DSN-026 AC7): the scheme stays, `prefers-reduced-motion` goes `reduce`. */
    const emulateReduced = (mode) =>
      command("Emulation.setEmulatedMedia", { features: [
        { name: "prefers-color-scheme", value: mode },
        { name: "prefers-reduced-motion", value: "reduce" },
      ] });

    const capture = async ({ width, scheme }) => {
      await command("Emulation.setDeviceMetricsOverride", {
        width,
        height: VIEWPORT_HEIGHT,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await emulate(scheme);
      const shot = await command("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      if (typeof shot?.data !== "string") throw new Error("Page.captureScreenshot returned no image");
      return shot.data;
    };

    /** Emulate a colour-vision deficiency for the shots (US-DSN-028): `"none"` clears it; the audit itself never runs under one. */
    const vision = (type) => command("Emulation.setEmulatedVisionDeficiency", { type });

    /** Set the device-metrics override the HUD shots are taken at (US-DSN-029 AC2); no size clears it. */
    const viewport = (width, height, scaleFactor) =>
      width === undefined
        ? command("Emulation.clearDeviceMetricsOverride")
        : command("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scaleFactor, mobile: false });

    /** A viewport-only screenshot at the current override — the HUD frames (US-DSN-029 AC2), never beyond it. */
    const shot = async () => {
      const image = await command("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      if (typeof image?.data !== "string") throw new Error("Page.captureScreenshot returned no image");
      return image.data;
    };

    return { url: finalUrl, evaluate, emulate, emulateReduced, capture, vision, viewport, shot, close };
  } catch (error) {
    await close();
    throw error;
  }
}

/** A CDP session over the page target's WebSocket: one deadline per command, one per event wait, one for the handshake. */
function connect(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const pending = new Map();
    const listeners = new Map();
    let counter = 0;
    let failure = null;
    let settled = false;
    const handshake = setTimeout(() => {
      failure = new Error(`the debugging socket did not open within ${COMMAND_TIMEOUT_MS} ms`);
      try {
        socket.close();
      } catch {
        // nothing to close
      }
      if (!settled) {
        settled = true;
        reject(failure);
      }
    }, COMMAND_TIMEOUT_MS);
    const failAll = (error) => {
      failure = error;
      for (const { reject: rejectOne, timer } of pending.values()) {
        clearTimeout(timer);
        rejectOne(error);
      }
      pending.clear();
      for (const set of listeners.values()) for (const entry of set) entry.fail(error);
    };
    socket.addEventListener("message", (event) => {
      let message;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (message.method) {
        for (const entry of listeners.get(message.method) ?? []) entry.fire(message.params);
        return;
      }
      const waiting = pending.get(message.id);
      if (!waiting) return;
      pending.delete(message.id);
      clearTimeout(waiting.timer);
      waiting.resolve(message);
    });
    // A socket that fails or closes before it opens must reject, not wait for the handshake deadline.
    socket.addEventListener("error", () => {
      const error = failure ?? new Error("the debugging socket failed");
      if (!settled) {
        settled = true;
        clearTimeout(handshake);
        reject(error);
      }
      failAll(error);
    });
    socket.addEventListener("close", () => {
      const error = failure ?? new Error("the debugging socket closed");
      if (!settled) {
        settled = true;
        clearTimeout(handshake);
        reject(error);
      }
      failAll(error);
    });
    socket.addEventListener("open", () => {
      clearTimeout(handshake);
      settled = true;
      resolve({
        socket,
        send: (method, params, timeout = COMMAND_TIMEOUT_MS) =>
          new Promise((accept, deny) => {
            if (failure) {
              deny(failure);
              return;
            }
            const id = ++counter;
            const timer = setTimeout(() => {
              pending.delete(id);
              deny(new Error(`${method} timed out after ${timeout} ms`));
            }, timeout);
            pending.set(id, { resolve: accept, reject: deny, timer });
            socket.send(JSON.stringify({ id, method, params }));
          }),
        once: (method, timeout) =>
          new Promise((accept, deny) => {
            if (failure) {
              deny(failure);
              return;
            }
            const set = listeners.get(method) ?? new Set();
            listeners.set(method, set);
            const entry = {
              fire: (params) => {
                cleanup();
                accept(params);
              },
              fail: (error) => {
                cleanup();
                deny(error);
              },
            };
            const timer = setTimeout(() => entry.fail(new Error(`${method} did not arrive within ${timeout} ms`)), timeout);
            const cleanup = () => {
              clearTimeout(timer);
              set.delete(entry);
            };
            set.add(entry);
          }),
      });
    });
  });
}

// -------------------------------------------------------------------------------------------------------------------
// The audit and its report
// -------------------------------------------------------------------------------------------------------------------

/**
 * One line per distinct off-token value. With `--url` the driver passes one run per mode: colour properties are compared
 * against that mode's tokens and the mode is named, while sizes, families and radii — mode-independent per § 5 — are
 * read from the first run only. A `--values` run has no mode and compares colours against the union of the modes.
 */
export function auditRuns(runs, set, allow = new Set()) {
  const findings = [];
  const allowed = new Set();
  for (const [index, run] of runs.entries()) {
    const colours = run.mode === null ? set.colours : set.byMode.get(run.mode) ?? new Set();
    const tokens = { colours, sizes: set.sizes, radii: set.radii, families: set.families };
    for (const item of run.values) {
      const colourProp = isColourProp(item.prop);
      if (!colourProp && index > 0) continue;
      const reason = offToken(item, tokens);
      if (reason === null) continue;
      if (allow.has(item.selector)) {
        allowed.add(item.selector);
        continue;
      }
      findings.push({ ...item, reason, mode: colourProp ? run.mode : null });
    }
    // Motion (US-DSN-026): on a normal run each recorded time is compared against the duration tokens once, on the
    // first run like the other non-colour props; on the reduced run every motion that remains is its own finding.
    for (const item of run.motion ?? []) {
      if (allow.has(item.selector)) {
        allowed.add(item.selector);
        continue;
      }
      if (run.reduced) {
        findings.push({ ...item, reason: "runs under prefers-reduced-motion: reduce", mode: null, reduced: true });
        continue;
      }
      if (index > 0) continue;
      const ms = Number(MOTION_VALUE.exec(item.value)?.[1]);
      if (!Number.isFinite(ms)) continue;
      if (set.durations.some((duration) => Math.abs(duration - ms) <= 0.5)) continue;
      findings.push({ ...item, reason: "not in the token set", mode: null });
    }
  }
  findings.sort(
    (a, b) =>
      (a.mode ?? "").localeCompare(b.mode ?? "") ||
      a.prop.localeCompare(b.prop) ||
      a.value.localeCompare(b.value) ||
      a.selector.localeCompare(b.selector),
  );
  return { findings, allowed };
}

/** The evidence stem: the URL's last path segment, stripped of anything a file name cannot hold. */
function evidenceBase(url) {
  let pathname = url;
  try {
    pathname = new URL(url).pathname;
  } catch {
    // `--url` may be any string Chrome accepts; the path part is what names the screenshots either way
  }
  const name = path
    .basename(pathname)
    .replace(/\.[^.]*$/, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return name || "page";
}

/** Two pages called `index.html` must not overwrite each other's evidence, so the name carries a hash of the URL. */
const urlHash = (url) => createHash("sha256").update(url).digest("hex").slice(0, 8);

const plural = (count, word, words = `${word}s`) => `${count} ${count === 1 ? word : words}`;
const inMode = (mode) => (typeof mode === "string" ? ` in ${mode} mode` : "");

function usage(problems) {
  for (const problem of problems) process.stderr.write(`design-audit: ${problem}\n`);
  process.stderr.write(`${USAGE}\n`);
  return 2;
}

/** The accepted `--vision` values (US-DSN-028 AC7): the four colour deficiencies Chrome emulates by name. */
export const VISION_TYPES = ["protanopia", "deuteranopia", "tritanopia", "achromatopsia"];

/** Apply one `--state` to a URL (US-DSN-028 AC4): `?` replaces the query and drops the hash; `#` the reverse. */
export function stateUrl(url, state) {
  const parsed = new URL(url);
  if (state.startsWith("?")) {
    parsed.search = state.slice(1);
    parsed.hash = "";
  } else {
    parsed.hash = state.slice(1);
  }
  return parsed.href;
}

/** Split `argv` into the flags this script takes; anything else is a usage error, never a guess. */
export function parseArgs(argv) {
  const flags = { url: null, values: null, tokens: null, evidence: null, allow: null, shotsOnly: false, states: [], vision: [], webgl: false };
  const problems = [];
  const names = { "--url": "url", "--values": "values", "--tokens": "tokens", "--evidence": "evidence", "--allow": "allow" };
  const takesValue = (index, arg) => {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) {
      problems.push(`${arg} needs a value`);
      return null;
    }
    return value;
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--shots-only") {
      flags.shotsOnly = true;
      continue;
    }
    if (arg === "--webgl") {
      flags.webgl = true;
      continue;
    }
    if (arg === "--state" || arg === "--vision") {
      const value = takesValue(index, arg);
      if (value === null) continue;
      index += 1;
      if (arg === "--state") {
        if (!value.startsWith("?") && !value.startsWith("#")) problems.push(`${arg} ${value} — a state starts with ? (the query) or # (the hash)`);
        else if (flags.states.includes(value)) problems.push(`${arg} ${value} is repeated`);
        else flags.states.push(value);
      } else if (!VISION_TYPES.includes(value)) {
        problems.push(`${arg} ${value} — pass one of ${VISION_TYPES.join(", ")}`);
      } else if (!flags.vision.includes(value)) {
        flags.vision.push(value);
      }
      continue;
    }
    const key = names[arg];
    if (!key) {
      problems.push(`unknown argument ${arg}`);
      continue;
    }
    const value = takesValue(index, arg);
    if (value === null) continue;
    flags[key] = value;
    index += 1;
  }
  if (flags.url !== null && flags.values !== null) problems.push("pass one of --url and --values, not both");
  if (flags.url === null && flags.values === null) problems.push("pass --url <url> or --values <json>");
  if (flags.evidence !== null && flags.url === null) problems.push("--evidence needs --url — a recorded result has no page to screenshot");
  if (flags.states.length && flags.url === null) problems.push("--state needs --url — a state is a query or hash applied to the page");
  if (flags.states.length && flags.url !== null) {
    try {
      new URL(flags.url);
    } catch {
      problems.push(`--url ${flags.url} is not a parseable URL — --state needs one to apply to`);
    }
  }
  if (flags.webgl && flags.url === null) problems.push("--webgl needs --url — it changes how Chrome is started");
  if (flags.vision.length && flags.evidence === null) problems.push("--vision needs --evidence <dir> — deficiency shots have nowhere to go");
  if (flags.vision.length && flags.values !== null) problems.push("--vision needs --url — shots come from a page, not a recording");
  if (flags.shotsOnly) {
    // AC3: the shot mode audits nothing, so a token set would be an argument taken and then not used.
    if (flags.url === null) problems.push("--shots-only needs --url — it screenshots a page");
    if (flags.evidence === null) problems.push("--shots-only needs --evidence <dir> — the screenshots have nowhere to go");
    if (flags.tokens !== null || flags.allow !== null) {
      problems.push(`--shots-only audits nothing — drop ${flags.tokens !== null ? "--tokens" : "--allow"}`);
    }
  } else if (flags.tokens === null) {
    problems.push("pass --tokens <dtcg.json>");
  }
  return { flags, problems };
}

/** What the run could not read: the note, the canvases, the exceptions, the findings, then the summary. */
function report({ runs, canvases, charts = [], note }, set, allowEntries, state = null) {
  const suffix = state ? ` in state ${state}` : "";
  if (note) process.stdout.write(`note: ${note}\n`);
  for (const selector of canvases) process.stdout.write(`design-audit: ${selector} — not auditable (canvas)${suffix}\n`);
  // US-DSN-023: a chart mark painted by a paint server is named once per selector and never judged (its stops are
  // judged as values instead); a chart that yielded no mark and no canvas is named and changes nothing.
  const marks = runs.flatMap((run) => run.marks ?? []);
  for (const selector of [...new Set(marks.filter((mark) => /^url\(/i.test(mark.fill)).map((mark) => mark.selector))].sort()) {
    process.stdout.write(`design-audit: ${selector} — not auditable (paint server)${suffix}\n`);
  }
  const markedCharts = new Set(marks.map((mark) => mark.chart));
  for (const chart of charts) {
    if (markedCharts.has(chart)) continue;
    if (canvases.some((selector) => selector === chart || selector.startsWith(`${chart} > `))) continue;
    process.stdout.write(`design-audit: ${chart} — chart holds no auditable mark${suffix}\n`);
  }
  const allow = new Map(allowEntries.map((entry) => [entry.selector, entry]));
  const { findings, allowed } = auditRuns(runs, set, new Set(allow.keys()));
  // US-DSN-015: one line per control whose only boundary is under 3:1, accepted by the same `<selector> — <reason>` entry
  // an off-token value is, and counted as a problem of its own — a clean token set does not make this page clean.
  const boundaries = controlFindings(runs.flatMap((run) => run.controls));
  const accepted = boundaries.filter((finding) => allow.has(finding.selector));
  const rejected = boundaries.filter((finding) => !allow.has(finding.selector));
  for (const finding of accepted) allowed.add(finding.selector);
  // US-DSN-023 AC6: a chart finding is accepted by the same `<selector> — <reason>` entry, and counted like a boundary.
  const chartFindings = markFindings(marks);
  const acceptedCharts = chartFindings.filter((finding) => allow.has(finding.selector));
  const rejectedCharts = chartFindings.filter((finding) => !allow.has(finding.selector));
  for (const finding of acceptedCharts) allowed.add(finding.selector);
  for (const selector of [...allowed].sort()) {
    process.stdout.write(`design-audit: allowed ${selector} — ${allow.get(selector).reason}\n`);
  }
  for (const finding of findings) {
    if (finding.reduced) {
      process.stdout.write(`FAIL ${finding.prop} ${finding.value} at ${finding.selector} — runs under prefers-reduced-motion: reduce${suffix}\n`);
      continue;
    }
    process.stdout.write(`FAIL ${finding.prop} ${finding.value} at ${finding.selector} — ${plural(finding.count, "element")}: ${finding.reason}${inMode(finding.mode)}${suffix}\n`);
  }
  for (const finding of rejected) process.stdout.write(`${finding.line}${suffix}\n`);
  for (const finding of rejectedCharts) process.stdout.write(`${finding.line}${suffix}\n`);
  if (findings.length || rejected.length || rejectedCharts.length) {
    const problems = [];
    if (findings.length) problems.push(plural(findings.length, "off-token value"));
    if (rejected.length) problems.push(`${plural(rejected.length, "control boundary", "control boundaries")} under ${CONTROL_FLOOR}:1`);
    if (rejectedCharts.length) problems.push(`${plural(rejectedCharts.length, "chart mark")} under ${MARK_FLOOR}:1`);
    process.stderr.write(`design-audit: ${problems.join(", ")}${suffix}\n`);
    return 1;
  }
  for (const run of runs) {
    if (run.reduced) continue;
    const elements = run.values.reduce((total, item) => total + item.count, 0);
    process.stdout.write(
      `design-audit: ${plural(run.values.length, "value")} over ${plural(elements, "element")}${inMode(run.mode)} — all inside the token set` +
        `${canvases.length ? `, ${plural(canvases.length, "canvas", "canvases")} not auditable` : ""}${suffix}\n`,
    );
  }
  if (charts.length) {
    const total = marks.reduce((sum, mark) => sum + mark.count, 0);
    process.stdout.write(`design-audit: ${plural(total, "chart mark")} in ${plural(charts.length, "chart")}${suffix}\n`);
  }
  return 0;
}

/** The modes in the order a reader expects: light (the resting state) first, then the rest. */
function modeOrder(modes) {
  const known = [...modes].sort((a, b) => (a === "light" ? -1 : b === "light" ? 1 : a.localeCompare(b)));
  return known.length ? known : ["light"];
}

/** Run the snippet once per mode, and report what the page cannot be asked about. */
async function auditUrl(browser, url, set, snippet) {
  const runs = [];
  const canvases = [];
  const charts = [];
  const notes = [];
  for (const mode of modeOrder(set.modes)) {
    await browser.emulate(mode);
    const evaluated = await browser.evaluate(snippet);
    const parsed = readRecord(typeof evaluated === "string" ? evaluated : JSON.stringify(evaluated));
    if (parsed.error) throw new Error(`the snippet returned a result that ${parsed.error}`);
    if (!parsed.values.length) throw new Error(`${url} rendered no visible element — check the URL`);
    runs.push({ mode, values: parsed.values, motion: parsed.motion, controls: parsed.controls, marks: parsed.marks, hud: parsed.hud });
    if (parsed.note && !notes.includes(parsed.note)) notes.push(parsed.note);
    for (const selector of parsed.canvases) if (!canvases.includes(selector)) canvases.push(selector);
    for (const selector of parsed.charts) if (!charts.includes(selector)) charts.push(selector);
  }
  // US-DSN-026 AC7: a web-game record (its token file holds `duration.juice-1`) is seen once more under reduced
  // motion, after the per-mode runs, and the emulation is reset to the plain scheme afterwards.
  if (set?.juice) {
    const mode = modeOrder(set.modes).at(-1) ?? "light";
    await browser.emulateReduced(mode);
    const evaluated = await browser.evaluate(snippet);
    const parsed = readRecord(typeof evaluated === "string" ? evaluated : JSON.stringify(evaluated));
    if (parsed.error) throw new Error(`the snippet returned a result that ${parsed.error}`);
    runs.push({ mode: null, reduced: true, values: [], controls: [], motion: parsed.motion, marks: [] });
    await browser.emulate(mode);
  }

  // What the audit cannot see is named, once: a shadow root and a nested document are not the page's own computed style.
  const unreached = await browser.evaluate(`JSON.stringify([
    document.querySelectorAll("iframe").length,
    [...document.querySelectorAll("*")].filter((element) => element.shadowRoot).length,
  ])`);
  if (typeof unreached === "string") {
    const [iframes, shadows] = JSON.parse(unreached);
    if (iframes + shadows > 0) {
      notes.push(`shadow DOM and iframes are not audited (${plural(iframes, "iframe")}, ${plural(shadows, "shadow host")})`);
    }
  }
  return { runs, canvases, charts, note: notes.length ? notes.join("; ") : null };
}

/** The schemes a run screenshots: the modes the tokens carry when there are tokens, both of them in `--shots-only`. */
const schemesOf = (set) => {
  if (set === null) return ["light", "dark"];
  const schemes = modeOrder(set.modes).filter((mode) => mode === "light" || mode === "dark");
  return schemes.length ? schemes : ["light"];
};

/** A state's evidence slug (US-DSN-028 AC6): the state without its `?`/`#`, unsafe runs collapsed to `-`. */
const stateSlug = (state) => state.slice(1).replace(/[^A-Za-z0-9._-]+/g, "-");

/**
 * One full-page screenshot per width and scheme, in `--evidence`, and one line per file written. A state names its
 * set `<base>-state-<slug>-<hash>-…` off the state's full URL (US-DSN-028 AC6); each `--vision` value adds a set
 * under that emulation after the ordinary one, cleared before the next (AC7) — the audit itself always reads plain.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * US-DSN-029 AC2: at 1280×900, three frames with the recorded text transparent, then — every canvas hidden —
 * one still with the text and one without. The injected style is removed afterwards whatever happens, and a
 * failed shot propagates (exit 2 in `main`), never a pass.
 */
async function measureHud(browser, records, mode, snippet = null) {
  await browser.emulate(mode);
  await browser.viewport(HUD_VIEWPORT[0], HUD_VIEWPORT[1], 1);
  // The snippet measured its boxes at the audit's own viewport; at the HUD override the page has moved, so the
  // records are re-read here — same elements, boxes in the pixels the shots actually contain (US-DSN-029 AC2).
  if (snippet) {
    const evaluated = await browser.evaluate(snippet);
    const fresh = readRecord(typeof evaluated === "string" ? evaluated : JSON.stringify(evaluated));
    if (!fresh.error && fresh.hud.length) {
      const wanted = new Set(records.map((record) => record.selector));
      const reread = fresh.hud.filter((record) => wanted.has(record.selector));
      if (reread.length) records = reread;
    }
  }
  const transparentText = `${records.map((record) => record.selector).join(", ")} { color: transparent !important; }`;
  const hideCanvas = "canvas { visibility: hidden !important; }";
  const setStyle = (css) =>
    browser.evaluate(
      `(() => { let style = document.getElementById("design-audit-hud"); if (!style) { style = document.createElement("style"); style.id = "design-audit-hud"; document.head.appendChild(style); } style.textContent = ${JSON.stringify(css)}; })()`,
    );
  const png = async () => decodePng(Buffer.from(await browser.shot(), "base64"));
  try {
    await setStyle(transparentText);
    const frames = [];
    for (let index = 0; index < HUD_FRAMES; index += 1) {
      if (index) await sleep(HUD_FRAME_GAP_MS);
      frames.push(await png());
    }
    await setStyle(hideCanvas);
    const withText = await png();
    await setStyle(`${hideCanvas}\n${transparentText}`);
    const withoutText = await png();
    return hudFindings(records, frames, withText, withoutText);
  } finally {
    await browser.evaluate(`document.getElementById("design-audit-hud")?.remove()`).catch(() => {});
    await browser.viewport().catch(() => {});
  }
}

/** Print one mode's HUD outcome (US-DSN-029 AC4): allowed lines, FAIL lines in ascending ratio, or the clean line. */
async function reportHud(browser, result, allowEntries, state = null, snippet = null) {
  const suffix = state ? ` in state ${state}` : "";
  const allow = new Map(allowEntries.map((entry) => [entry.selector, entry]));
  const measured = result.runs.filter((run) => !run.reduced && run.hud && run.hud.length);
  if (!measured.length) {
    if (result.canvases.length) process.stdout.write(`design-audit: hud — no text over a canvas${suffix}\n`);
    return 0;
  }
  let refused = 0;
  for (const run of measured) {
    const { findings, lowest, count } = await measureHud(browser, run.hud, run.mode, snippet);
    let accepted = 0;
    for (const finding of findings) {
      const entry = allow.get(finding.selector);
      if (entry) {
        process.stdout.write(`design-audit: allowed ${finding.selector} — ${entry.reason}${suffix}\n`);
        accepted += 1;
      } else {
        refused += 1;
        process.stdout.write(
          `FAIL hud contrast ${finding.selector} "${finding.text}" — ${finding.ratio.toFixed(2)}:1 over the scene ` +
            `(5th percentile of ${finding.pixels} pixels, lowest of ${HUD_FRAMES} frames), needs 4.5:1 in ${run.mode} mode${suffix}\n`,
        );
      }
    }
    if (accepted === findings.length) {
      process.stdout.write(
        `design-audit: hud — ${plural(count, "text element")} over a canvas, lowest ${lowest.toFixed(2)}:1 in ${run.mode} mode${suffix}\n`,
      );
    }
  }
  if (refused) process.stderr.write(`design-audit: ${plural(refused, "HUD text element")} under 4.5:1${suffix}\n`);
  return refused ? 1 : 0;
}

async function writeShots(browser, url, schemes, evidence, { state = null, vision = [] } = {}) {
  const directory = path.resolve(evidence);
  fs.mkdirSync(directory, { recursive: true });
  const base = state
    ? `${evidenceBase(url)}-state-${stateSlug(state)}-${urlHash(stateUrl(url, state))}`
    : `${evidenceBase(url)}-${urlHash(url)}`;
  for (const deficiency of [null, ...vision]) {
    if (deficiency) await browser.vision(deficiency);
    for (const width of EVIDENCE_WIDTHS) {
      for (const scheme of schemes) {
        const image = await browser.capture({ width, scheme });
        const name = `${base}-${width}-${scheme}${deficiency ? `-${deficiency}` : ""}.png`;
        fs.writeFileSync(path.join(directory, name), Buffer.from(image, "base64"));
        process.stdout.write(`design-audit: wrote ${name}\n`);
      }
    }
    if (deficiency) await browser.vision("none");
  }
}

async function main() {
  const { flags, problems } = parseArgs(process.argv.slice(2));
  if (problems.length) return usage(problems);

  // `--shots-only` audits nothing (AC3), so it reads no token set and no allow file: with either one it is a usage error.
  let set = null;
  let allowEntries = [];
  if (!flags.shotsOnly) {
    let tokensText;
    try {
      tokensText = fs.readFileSync(flags.tokens, "utf8");
    } catch {
      return usage([`cannot read ${flags.tokens}`]);
    }
    let dtcg;
    try {
      dtcg = JSON.parse(tokensText);
    } catch {
      return usage([`${flags.tokens} does not parse as JSON`]);
    }
    set = tokenSet(dtcg);
    if (set.problems.length) {
      for (const problem of set.problems) process.stderr.write(`design-audit: ${flags.tokens} ${problem}\n`);
      return 2;
    }

    if (flags.allow !== null) {
      let allowText;
      try {
        allowText = fs.readFileSync(flags.allow, "utf8");
      } catch {
        return usage([`cannot read ${flags.allow}`]);
      }
      const allow = readAllow(allowText);
      if (allow.problems.length) return usage([`${flags.allow}: ${allow.problems.join("; ")}`]);
      allowEntries = allow.entries;
    }
  }

  let result;
  if (flags.values !== null) {
    let text;
    try {
      text = fs.readFileSync(flags.values, "utf8");
    } catch {
      return usage([`cannot read ${flags.values}`]);
    }
    const parsed = readRecord(text);
    if (parsed.error) return usage([`${flags.values} ${parsed.error}`]);
    if (!parsed.values.length) return usage([`${flags.values} holds no value — the snippet found no visible element in the page`]);
    result = { runs: [{ mode: null, values: parsed.values, motion: parsed.motion, controls: parsed.controls, marks: parsed.marks }], canvases: parsed.canvases, charts: parsed.charts, note: null };
  } else {
    const binary = findChrome();
    if (binary === null) {
      process.stderr.write(`design-audit: ${NO_CHROME}\n`);
      return 2;
    }
    // US-DSN-028: one browser per state, in the order given — a fresh profile each time, so no storage carries
    // from one state of the game to the next. A run with no `--state` is the single iteration it always was.
    const fail = (state, error) => {
      process.stderr.write(state ? `design-audit: state ${state}: ${error.message}\n` : `design-audit: ${error.message}\n`);
    };
    let exitCode = 0;
    for (const state of flags.states.length ? flags.states : [null]) {
      const target = state ? stateUrl(flags.url, state) : flags.url;
      let browser;
      try {
        browser = await launchBrowser({ url: target, binary, webgl: flags.webgl });
      } catch (error) {
        fail(state, error);
        return 2;
      }
      try {
        if (state) process.stdout.write(`design-audit: state ${state} — audited ${browser.url}\n`);
        if (flags.webgl) {
          const hasContext = await browser.evaluate(`!!document.createElement("canvas").getContext("webgl")`);
          if (!hasContext) throw new Error(`--webgl — this Chrome gave no WebGL context with ${WEBGL_FLAGS.join(" ")}`);
        }
        // AC1: the fonts have settled by now (the driver waits on `document.fonts`, bounded by the load timeout), so this
        // is the line before any value is read or any pixel is captured.
        const fonts = readFonts(await browser.evaluate(FONTS_PROBE));
        if (fonts.error) throw new Error(`the fonts probe returned a result that ${fonts.error}`);
        process.stdout.write(`${fontsLine(fonts)}\n`);

        if (flags.shotsOnly) {
          await writeShots(browser, target, schemesOf(null), flags.evidence, { state, vision: flags.vision });
        } else {
          const snippet = fs.readFileSync(SNIPPET, "utf8");
          result = await auditUrl(browser, target, set, snippet);
          // Once per run, whatever the modes: the document that was actually audited, after any redirect.
          if (!state) process.stdout.write(`audited ${browser.url}\n`);
          if (flags.evidence !== null) await writeShots(browser, target, schemesOf(set), flags.evidence, { state, vision: flags.vision });
          exitCode = Math.max(exitCode, report(result, set, allowEntries, state));
          exitCode = Math.max(exitCode, await reportHud(browser, result, allowEntries, state, snippet));
        }
      } catch (error) {
        fail(state, error);
        await browser.close();
        return 2;
      }
      await browser.close();
    }
    return exitCode;
  }

  return report(result, set, allowEntries);
}

if (process.argv[1] && isMain(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      // § 5: an unexpected error is one line with exit 2, never a stack trace with exit 1.
      process.stderr.write(`design-audit: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 2;
    },
  );
}
