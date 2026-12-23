#!/usr/bin/env node
/**
 * Gate a Tailwind mockup set against the screen contract it was drawn from (skill `cpt-mockup`).
 *
 * Checks, each printed with its group letter when it fails:
 *   A coverage — every SCR in screens.md's Inventory has a mockup file carrying data-screen="<SCR>"
 *     and one data-state="<name>" block per state the contract lists; index.md lists each SCR once.
 *   B token discipline — no hex literal, no arbitrary-value class and no inline style in a mockup
 *     page; theme.css holds the required semantic roles, every colour role a page uses (read from
 *     class attributes only, so SVG presentation attributes never count) exists there, and the @theme
 *     block embedded in the page matches theme.css exactly (the browser build reads
 *     the theme only from an inline text/tailwindcss block, so the copy is gate-synced, not trusted).
 *   C contrast — WCAG 2.x ratios computed from the hex roles in theme.css, per mode: the light set
 *     from `@theme`, plus a dark set when a `.dark { ... }` override block exists: text pairs >= 4.5:1,
 *     the control boundary (`edge`) >= 3:1 on `bg` and `surface`.
 *   D hygiene — lang and charset declared, title names the SCR, images carry alt text, form controls
 *     are labelled, no emoji or pictograph character anywhere in the page, and the only external
 *     loads are the Tailwind browser build and font stylesheets.
 *   E approval integrity — an `approved` row names who approved it and on what date, and its Hash
 *     equals the recomputed hash of the mockup
 *     file, theme.css and the screen's contract section; a mismatch is a stale approval.
 *
 * Usage: node .agents/scripts/mockup-check.mjs --screens <screens.md> --mockups <dir>
 *          [--theme <theme.css>] [--print-hashes] [--sync-theme] [--write-index-html]
 *   --theme   defaults to <dir>/theme.css
 *   --sync-theme  rewrite each page's embedded @theme block from theme.css before checking
 *   --write-index-html  also write a client-openable index.html gallery from index.md
 * Exit codes: 0 = all groups pass, 1 = findings, 2 = usage or unreadable input. Node stdlib only.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import crypto from "node:crypto";

import { isMain } from "./is-main.mjs";

const REQUIRED_ROLES = ["bg", "surface", "ink", "muted", "line", "edge", "primary",
  "primary-fg", "success", "warning", "danger"];
const TEXT_PAIRS = [["ink", "bg"], ["ink", "surface"], ["muted", "bg"], ["muted", "surface"],
  ["primary-fg", "primary"], ["success", "bg"], ["success", "surface"],
  ["warning", "bg"], ["warning", "surface"], ["danger", "bg"], ["danger", "surface"]];
const BOUNDARY_PAIRS = [["edge", "bg"], ["edge", "surface"]];
const APPROVALS = new Set(["draft", "in-review", "approved", "stale"]);
const DEFAULT_PALETTE = new Set(["slate", "gray", "zinc", "neutral", "stone", "red", "orange",
  "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue", "indigo",
  "violet", "purple", "fuchsia", "pink", "rose", "white", "black", "transparent", "current", "inherit"]);
const TEXT_SIZES = new Set(["xs", "sm", "base", "lg", "xl"]);
// Suffixes that follow a colour prefix without naming a colour: alignment, border style/width side,
// background attachment/position/size/repeat and divide/ring width words. A role whose head is one of
// these is a utility, never a theme colour.
const NON_COLOUR = new Set(["left", "right", "center", "justify", "start", "end", "top", "bottom",
  "wrap", "nowrap", "balance", "pretty", "dashed", "dotted", "double", "hidden", "none", "solid",
  "collapse", "separate", "x", "y", "t", "r", "b", "l", "s", "e", "inset", "cover", "contain",
  "fixed", "local", "scroll", "repeat", "no", "round", "auto", "ellipsis", "clip", "offset"]);

function usage(message) {
  console.error(`mockup-check: ${message}`);
  console.error("usage: node .agents/scripts/mockup-check.mjs --screens <screens.md> --mockups <dir> [--theme <theme.css>] [--print-hashes] [--sync-theme] [--write-index-html]");
  process.exit(2);
}

function readRequired(file, what) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    usage(`cannot read ${what} at ${file}`);
    return "";
  }
}

/** One markdown table row as trimmed cells (escaped pipes kept as text). */
function cellsOf(line) {
  return line.replace(/^\s*\|/, "").replace(/\|\s*$/, "")
    .split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
}

/** The rows of the first table under a `## <heading>` section, as {header-name -> value} maps. */
function tableUnder(text, heading) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const at = lines.findIndex((line) => new RegExp(`^#{1,2}\\s+${heading}\\s*$`).test(line.trim()));
  if (at === -1) return { columns: null, rows: [] };
  const table = [];
  for (let i = at + 1; i < lines.length; i += 1) {
    if (/^\s*\|/.test(lines[i])) table.push(lines[i]);
    else if (lines[i].trim() && table.length) break;
  }
  if (!table.length) return { columns: null, rows: [] };
  const columns = cellsOf(table[0]).map((cell) => cell.toLowerCase());
  const rows = table.slice(1)
    .filter((line) => !cellsOf(line).every((cell) => /^:?-{3,}:?$/.test(cell.replace(/`/g, "").trim())))
    .map((line) => {
      const cells = cellsOf(line);
      const row = {};
      columns.forEach((name, index) => { row[name] = (cells[index] ?? "").replace(/`/g, "").trim(); });
      return row;
    });
  return { columns, rows };
}

/** The contract section text under a `## SCR-nn` heading, up to the next `## ` heading ("" if none). */
function sectionOf(text, scr) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const at = lines.findIndex((line) => new RegExp(`^##\\s+${scr}\\b`).test(line.trim()));
  if (at === -1) return "";
  const body = [];
  for (let i = at + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i].trim())) break;
    body.push(lines[i]);
  }
  return body.join("\n");
}

/** The first `@theme { ... }` block of a stylesheet, whitespace-normalised ("" when absent). */
function themeBlock(css) {
  const at = css.search(/@theme\s*\{/);
  if (at === -1) return "";
  const open = css.indexOf("{", at);
  if (open === -1) return "";
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(at, i + 1).replace(/\s+/g, " ").trim();
    }
  }
  return "";
}

/** The raw text of the first balanced `{ ... }` block after a regex match ("" when absent). */
function rawBlock(css, re) {
  const m = re.exec(css);
  if (!m) return "";
  const open = css.indexOf("{", m.index);
  if (open === -1) return "";
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return "";
}

/** Replace the @theme block embedded in a page's text/tailwindcss style with theme.css's own. */
function syncEmbeddedTheme(html, themeRawBlock) {
  return html.replace(/<style\s+type="text\/tailwindcss"[^>]*>([\s\S]*?)<\/style>/gi,
    (whole, inner) => {
      const at = inner.search(/@theme\s*\{/);
      if (at === -1) return whole;
      const open = inner.indexOf("{", at);
      let depth = 0;
      for (let i = open; i < inner.length; i += 1) {
        if (inner[i] === "{") depth += 1;
        else if (inner[i] === "}") {
          depth -= 1;
          if (depth === 0) {
            const tag = whole.slice(0, whole.indexOf(">") + 1);
            return `${tag}\n${inner.slice(0, at)}${themeRawBlock}${inner.slice(i + 1)}\n</style>`;
          }
        }
      }
      return whole;
    });
}

function parseTheme(css) {
  const roles = new Map();
  for (const match of css.matchAll(/--color-([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
    roles.set(match[1], match[2]);
  }
  return roles;
}

function luminance(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const channel = (i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function approvalHash(mockupText, themeText, sectionText) {
  return crypto.createHash("sha256")
    .update(mockupText).update("\n---theme---\n").update(themeText)
    .update("\n---contract---\n").update(sectionText)
    .digest("hex").slice(0, 8);
}

function main(argv) {
  let screensFile = null;
  let mockupsDir = null;
  let themeFile = null;
  let printHashes = false;
  let syncTheme = false;
  let writeIndexHtml = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--screens") screensFile = argv[++i];
    else if (arg === "--mockups") mockupsDir = argv[++i];
    else if (arg === "--theme") themeFile = argv[++i];
    else if (arg === "--print-hashes") printHashes = true;
    else if (arg === "--sync-theme") syncTheme = true;
    else if (arg === "--write-index-html") writeIndexHtml = true;
    else usage(`unknown argument ${arg}`);
  }
  if (!screensFile || !mockupsDir) usage("--screens and --mockups are required");
  themeFile = themeFile ?? path.join(mockupsDir, "theme.css");

  const findings = [];
  const fail = (group, message) => findings.push(`${group} ${message}`);

  const screensText = readRequired(screensFile, "screens contract");
  const themeText = readRequired(themeFile, "theme");
  const indexFile = path.join(mockupsDir, "index.md");
  const indexText = readRequired(indexFile, "mockup index");

  const inventory = tableUnder(screensText, "Inventory");
  if (!inventory.columns) usage(`${screensFile}: no '## Inventory' table`);
  for (const column of ["scr", "screen", "mockup", "states"]) {
    if (!inventory.columns.includes(column)) {
      fail("A", `${screensFile}: Inventory has no '${column}' column`);
    }
  }
  const screens = inventory.rows.filter((row) => row.scr && row.scr !== "—");
  if (!screens.length) fail("A", `${screensFile}: Inventory lists no screen`);

  const roles = parseTheme(rawBlock(themeText, /@theme\s*\{/));
  for (const role of REQUIRED_ROLES) {
    if (!roles.has(role)) fail("B", `${themeFile}: missing required role --color-${role}`);
  }
  const darkText = rawBlock(themeText, /\.dark\s*\{/);
  const modes = [["", roles]];
  if (darkText) {
    const darkRoles = new Map(roles);
    for (const [k, v] of parseTheme(darkText)) darkRoles.set(k, v);
    modes.push(["dark", darkRoles]);
  }
  for (const [mode, modeRoles] of modes) {
    const label = mode ? `${mode} ` : "";
    for (const [fg, bg] of TEXT_PAIRS) {
      if (modeRoles.has(fg) && modeRoles.has(bg)) {
        const value = ratio(modeRoles.get(fg), modeRoles.get(bg));
        if (value < 4.5) fail("C", `${label}${fg} on ${bg} is ${value.toFixed(2)}:1, below 4.5:1`);
      }
    }
    for (const [fg, bg] of BOUNDARY_PAIRS) {
      if (modeRoles.has(fg) && modeRoles.has(bg)) {
        const value = ratio(modeRoles.get(fg), modeRoles.get(bg));
        if (value < 3) fail("C", `${label}${fg} on ${bg} is ${value.toFixed(2)}:1, below the 3:1 control-boundary floor`);
      }
    }
  }

  const index = tableUnder(indexText, "Screen mockups");
  const indexRows = index.rows.filter((row) => row.scr && row.scr !== "—" && !/^-+$/.test(row.scr));
  const indexByScr = new Map();
  for (const row of indexRows) {
    if (indexByScr.has(row.scr)) fail("A", `${indexFile}: ${row.scr} is listed more than once`);
    indexByScr.set(row.scr, row);
  }

  for (const screen of screens) {
    const scr = screen.scr;
    if (!indexByScr.has(scr)) fail("A", `${scr}: missing from ${indexFile}`);
    if (!screen.mockup || screen.mockup === "—") {
      fail("A", `${scr}: Inventory names no mockup file`);
      continue;
    }
    const mockupPath = path.join(mockupsDir, screen.mockup);
    if (!fs.existsSync(mockupPath)) {
      fail("A", `${scr}: mockup file ${screen.mockup} does not exist`);
      continue;
    }
    let html = readRequired(mockupPath, "mockup");
    if (syncTheme) {
      const themeAt = themeText.search(/@theme\s*\{/);
      const themeOpen = themeText.indexOf("{", themeAt);
      let depth = 0;
      let themeEnd = -1;
      for (let i = themeOpen; i < themeText.length; i += 1) {
        if (themeText[i] === "{") depth += 1;
        else if (themeText[i] === "}") { depth -= 1; if (depth === 0) { themeEnd = i; break; } }
      }
      if (themeAt !== -1 && themeEnd !== -1) {
        const synced = syncEmbeddedTheme(html, themeText.slice(themeAt, themeEnd + 1));
        if (synced !== html) {
          fs.writeFileSync(mockupPath, synced);
          html = synced;
          console.log(`synced ${screen.mockup}`);
        }
      }
    }
    const sectionText = sectionOf(screensText, scr);
    if (!sectionText.trim()) {
      fail("A", `${scr}: no contract section '## ${scr}' in ${screensFile} — the inventory row alone is not a contract`);
    }
    if (!html.includes(`data-screen="${scr}"`)) {
      fail("A", `${scr}: ${screen.mockup} root does not carry data-screen="${scr}"`);
    }
    const states = (screen.states ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    for (const state of states) {
      if (!html.includes(`data-state="${state}"`)) {
        fail("A", `${scr}: ${screen.mockup} draws no data-state="${state}" block`);
      }
    }
    const outsideTheme = html.replace(/<style\s+type="text\/tailwindcss"[^>]*>[\s\S]*?<\/style>/gi, "");
    if (/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/.test(outsideTheme)) {
      fail("B", `${scr}: ${screen.mockup} carries a hex colour literal — put the value in theme.css`);
    }
    for (const match of html.matchAll(/class="([^"]*)"/g)) {
      if (match[1].includes("[")) {
        fail("B", `${scr}: ${screen.mockup} uses an arbitrary-value class (${match[1].split(/\s+/).find((c) => c.includes("["))}) — add a theme role instead`);
        break;
      }
    }
    if (/\sstyle\s*=/.test(html)) {
      fail("B", `${scr}: ${screen.mockup} carries an inline style attribute`);
    }
    const pageBlocks = [...html.matchAll(/<style\s+type="text\/tailwindcss"[^>]*>([\s\S]*?)<\/style>/gi)]
      .map((m) => themeBlock(m[1])).filter(Boolean);
    if (!pageBlocks.length) {
      fail("B", `${scr}: ${screen.mockup} has no <style type="text/tailwindcss"> @theme block — the browser build reads the theme only from there`);
    } else if (pageBlocks[0] !== themeBlock(themeText)) {
      fail("B", `${scr}: ${screen.mockup} embedded @theme differs from theme.css — copy the block again (one theme, two homes, gate-checked)`);
    }
    const usedRoles = new Set();
    const classText = [...html.matchAll(/\bclass="([^"]*)"/g)].map((m) => m[1]).join(" ");
    for (const match of classText.matchAll(/\b(?:bg|text|border|ring|from|via|to|fill|stroke|divide|placeholder)-([a-z][a-z0-9-]*)/g)) {
      const name = match[1].replace(/\/\d+$/, "");
      if (TEXT_SIZES.has(name) || /^\d+xl$/.test(name) || /^\d+$/.test(name)) continue;
      if (NON_COLOUR.has(name) || NON_COLOUR.has(name.split("-")[0])) continue;
      if (DEFAULT_PALETTE.has(name.split("-")[0])) continue;
      usedRoles.add(name);
    }
    for (const role of usedRoles) {
      if (!roles.has(role)) fail("B", `${scr}: ${screen.mockup} uses colour role '${role}' that theme.css does not define`);
    }
    const emoji = outsideTheme.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{25A0}-\u{25FF}\u{FE0F}]/u);
    if (emoji) fail("D", `${scr}: ${screen.mockup} carries '${emoji[0]}' (U+${emoji[0].codePointAt(0).toString(16).toUpperCase()}) — no emoji in the UI; say it with words`);
    if (!/<html[^>]*\blang="[a-z-]+"/.test(html)) fail("D", `${scr}: ${screen.mockup} declares no lang on <html>`);
    if (!/<meta[^>]*charset="utf-8"/i.test(html)) fail("D", `${scr}: ${screen.mockup} declares no utf-8 charset`);
    const title = html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "";
    if (!title.includes(scr)) fail("D", `${scr}: ${screen.mockup} <title> does not name ${scr}`);
    for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
      if (!/\balt\s*=/.test(match[0])) fail("D", `${scr}: ${screen.mockup} has an <img> without alt text`);
    }
    const labelled = new Set([...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gi)].map((m) => m[1]));
    for (const match of html.matchAll(/<(input|select|textarea)\b[^>]*>/gi)) {
      const tag = match[0];
      if (/type="(hidden|submit|button)"/i.test(tag)) continue;
      const id = tag.match(/\bid="([^"]+)"/i)?.[1];
      const before = html.slice(0, match.index);
      const wrapped = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
      if ((!id || !labelled.has(id)) && !wrapped) {
        fail("D", `${scr}: ${screen.mockup} has an unlabelled ${match[1]} control`);
      }
    }
    for (const match of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)) {
      if (!match[1].includes("@tailwindcss/browser")) {
        fail("D", `${scr}: ${screen.mockup} loads a script the gate does not allow (${match[1]})`);
      } else if (!/@tailwindcss\/browser@\d+\.\d+\.\d+\//.test(match[1])) {
        fail("D", `${scr}: ${screen.mockup} loads an unpinned Tailwind browser build (${match[1]}) — pin the exact version so an approved page cannot restyle itself`);
      } else if (!/\bintegrity="sha384-[A-Za-z0-9+/=]+"/.test(match[0])) {
        fail("D", `${scr}: ${screen.mockup} loads the Tailwind browser build without an SRI integrity hash`);
      }
    }
    for (const match of html.matchAll(/<link\b[^>]*\bhref="([^"]+)"/gi)) {
      const href = match[1];
      const allowed = href.startsWith("theme.css") || href.includes("fonts.googleapis.com") || href.includes("fonts.gstatic.com");
      if (/^https?:\/\//.test(href) && !allowed) {
        fail("D", `${scr}: ${screen.mockup} loads an external stylesheet the gate does not allow (${href})`);
      }
    }
    const hash = approvalHash(html, themeText, sectionText);
    if (printHashes) console.log(`${scr} ${hash}`);
    const indexRow = indexByScr.get(scr);
    if (indexRow) {
      const approval = indexRow.approval ?? "";
      if (!APPROVALS.has(approval)) {
        fail("E", `${scr}: index Approval '${approval}' is not one of ${[...APPROVALS].join(", ")}`);
      } else if (approval === "approved") {
        const by = indexRow["approved by"] ?? "";
        const on = indexRow["approved on"] ?? "";
        if (!by || by === "—") fail("E", `${scr}: approved but 'Approved by' is empty — name who signed this screen off`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) fail("E", `${scr}: approved but 'Approved on' is not a YYYY-MM-DD date`);
        if ((indexRow.hash ?? "") !== hash) {
          fail("E", `${scr}: approval is stale — index hash '${indexRow.hash ?? "—"}' != recomputed '${hash}'; re-approve or set Approval to in-review`);
        }
      }
    }
  }

  if (writeIndexHtml) {
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const vars = [...parseTheme(rawBlock(themeText, /@theme\s*\{/))]
      .map(([k, v]) => `--color-${k}: ${v};`).join(" ");
    const fontBody = rawBlock(themeText, /@theme\s*\{/).match(/--font-body:\s*([^;]+);/)?.[1] ?? "system-ui, sans-serif";
    const cards = indexRows.map((row) =>
      `    <li class="card"><p class="scr">${esc(row.scr)}</p><h2><a href="${esc(row.mockup ?? "")}">${esc(row.screen ?? row.scr)}</a></h2>` +
      `<p class="states">${esc(row.states ?? "")}</p><p class="approval">Approval: <strong>${esc(row.approval ?? "")}</strong>` +
      `${row["approved by"] && row["approved by"] !== "—" ? ` · ${esc(row["approved by"])}` : ""}` +
      `${row["approved on"] && row["approved on"] !== "—" ? ` · ${esc(row["approved on"])}` : ""}</p></li>`).join("\n");
    const gallery = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen mockups — mục lục duyệt</title>
<style>
:root { ${vars} }
body { margin: 0; background: var(--color-bg); color: var(--color-ink); font-family: ${fontBody}; }
main { max-inline-size: 60rem; margin: 0 auto; padding: 2rem 1rem 3rem; }
h1 { font-size: 1.75rem; }
ul { list-style: none; margin: 1.5rem 0 0; padding: 0; display: grid; gap: 1rem; }
.card { background: var(--color-surface); border: 1px solid var(--color-line); border-radius: 1rem; padding: 1.25rem 1.5rem; }
.scr { font-family: ui-monospace, monospace; font-size: 0.8rem; color: var(--color-primary); margin: 0; }
.card h2 { margin: 0.25rem 0 0; font-size: 1.25rem; }
.card a { color: var(--color-ink); }
.states { color: var(--color-muted); margin: 0.5rem 0 0; }
.approval { color: var(--color-muted); margin: 0.35rem 0 0; font-size: 0.9rem; }
</style>
</head>
<body>
<main>
<h1>Screen mockups</h1>
<p>Chọn một màn hình để mở bản mẫu cần duyệt. Trạng thái phê duyệt và hash nằm ở <a href="index.md">index.md</a>.</p>
<ul>
${cards}
</ul>
</main>
</body>
</html>
`;
    fs.writeFileSync(path.join(mockupsDir, "index.html"), gallery);
    console.log(`wrote ${path.join(mockupsDir, "index.html")}`);
  }

  if (findings.length) {
    for (const line of findings) console.error(line);
    console.error(`mockup-check: ${findings.length} finding(s)`);
    process.exit(1);
  }
  console.log(`mockup-check: ${screens.length} screen(s) pass (coverage, tokens, contrast, hygiene, approvals)`);
}

if (isMain(import.meta.url)) main(process.argv.slice(2));
