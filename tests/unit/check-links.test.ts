import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error -- plain .mjs module, types come from its JSDoc-less exports
import { findBrokenLinks } from "../../scripts/check-links.mjs";

function fixture(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "check-links-"));
  for (const [name, content] of Object.entries(files)) {
    const path = join(dir, name);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, content);
  }
  return dir;
}

const page = (body: string) => `<html><body>${body}</body></html>`;

describe("findBrokenLinks", () => {
  it("reports a page linking to /missing/ with its file path (AC4)", () => {
    const dir = fixture({ "index.html": page('<a href="/missing/">Missing</a>') });
    const broken = findBrokenLinks(dir);
    expect(broken).toHaveLength(1);
    expect(broken[0]).toContain("index.html");
    expect(broken[0]).toContain("/missing/");
  });

  it("resolves /about/, /rss.xml, /#top, /page and query strings (AC5)", () => {
    const dir = fixture({
      "index.html": page(
        '<a href="/about/">About</a><a href="/rss.xml">RSS</a>' +
          '<a href="/#top">Top</a><a href="/page">Page</a>' +
          '<a href="/about/?ref=home">About with query</a>',
      ),
      "about/index.html": page("About"),
      "rss.xml": "<rss/>",
      "page.html": page("Page"),
    });
    expect(findBrokenLinks(dir)).toEqual([]);
  });

  it("does not check external or protocol-relative links (AC5)", () => {
    const dir = fixture({
      "index.html": page(
        '<a href="https://example.com/missing/">External</a>' +
          '<script src="//cdn.example.com/lib.js"></script>',
      ),
    });
    expect(findBrokenLinks(dir)).toEqual([]);
  });
});

describe("check-links CLI", () => {
  it("exits non-zero and prints file and link for a broken link (AC4)", () => {
    const dir = fixture({ "index.html": page('<a href="/missing/">Missing</a>') });
    const result = spawnSync("node", ["scripts/check-links.mjs", dir], {
      encoding: "utf8",
    });
    expect(result.status).not.toBe(0);
    expect(result.stdout).toContain("index.html");
    expect(result.stdout).toContain("/missing/");
  });

  it("exits 0 when every internal link resolves (AC5)", () => {
    const dir = fixture({
      "index.html": page('<a href="/about/">About</a>'),
      "about/index.html": page("About"),
    });
    const result = spawnSync("node", ["scripts/check-links.mjs", dir], {
      encoding: "utf8",
    });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe("");
  });
});
