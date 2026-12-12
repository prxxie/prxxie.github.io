#!/usr/bin/env node
// Internal link check over a built directory (US-FND-001).
// Scans every .html file for href/src values starting with a single `/`
// (protocol-relative `//…` is external and ignored), strips `#fragment`
// and `?query`, and reports one `<file>: <link>` line per broken link.
// A link resolves when `<dir><path>` is a file, `<dir><path>/index.html`
// exists, or `<dir><path>.html` exists.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * @param {string} dir directory to scan
 * @returns {string[]} one `<file>: <link>` line per broken internal link
 */
export function findBrokenLinks(dir) {
  /** @type {string[]} */
  const broken = [];
  for (const file of htmlFiles(dir)) {
    const html = readFileSync(file, "utf8");
    for (const link of internalLinks(html)) {
      if (!resolves(dir, link)) broken.push(`${file}: ${link}`);
    }
  }
  return broken;
}

/** @param {string} dir @returns {string[]} */
function htmlFiles(dir) {
  /** @type {string[]} */
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...htmlFiles(path));
    else if (entry.isFile() && entry.name.endsWith(".html")) files.push(path);
  }
  return files.sort();
}

/** @param {string} html @returns {string[]} raw href/src values starting with a single `/` */
function internalLinks(html) {
  /** @type {string[]} */
  const links = [];
  const pattern = /\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of html.matchAll(pattern)) {
    const value = match[1] ?? match[2] ?? "";
    if (value.startsWith("/") && !value.startsWith("//")) links.push(value);
  }
  return links;
}

/**
 * @param {string} dir
 * @param {string} link raw link including any fragment/query
 * @returns {boolean}
 */
function resolves(dir, link) {
  const pathOnly = link.split("#")[0].split("?")[0];
  const isFile = (/** @type {string} */ p) => existsSync(p) && statSync(p).isFile();
  if (pathOnly === "" || pathOnly === "/") return isFile(join(dir, "index.html"));
  return (
    isFile(join(dir, pathOnly)) ||
    isFile(join(dir, pathOnly, "index.html")) ||
    isFile(join(dir, `${pathOnly}.html`))
  );
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const dir = process.argv[2] ?? "dist";
  if (!existsSync(dir)) {
    console.error(`check-links: directory not found: ${dir}`);
    process.exit(1);
  }
  const broken = findBrokenLinks(dir);
  for (const line of broken) console.log(line);
  process.exit(broken.length > 0 ? 1 : 0);
}
