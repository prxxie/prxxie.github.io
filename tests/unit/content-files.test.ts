import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe("content files (AC3)", () => {
  it("names every non-kebab-case file in src/content/blog", () => {
    const blogDir = fileURLToPath(new URL("../../src/content/blog", import.meta.url));
    const files = readdirSync(blogDir).filter((f) => f.endsWith(".md"));
    const bad = files.filter((f) => !KEBAB.test(f.replace(/\.md$/, "")));
    expect(bad, `non-kebab-case content files: ${bad.join(", ")}`).toEqual([]);
  });
});
