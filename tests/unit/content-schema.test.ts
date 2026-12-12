import { describe, expect, it } from "vitest";
import { postSchema } from "../../src/content/schemas";

const valid = { title: "T", description: "D", pubDate: "2026-12-12" };

describe("postSchema (AC1)", () => {
  it("parses a minimal post with tags [] and draft false", () => {
    const parsed = postSchema.parse(valid);
    expect(parsed.tags).toEqual([]);
    expect(parsed.draft).toBe(false);
    expect(parsed.pubDate).toBeInstanceOf(Date);
    expect(parsed.pubDate.toISOString().slice(0, 10)).toBe("2026-12-12");
  });

  it("accepts an updatedDate on or after pubDate", () => {
    const parsed = postSchema.parse({ ...valid, updatedDate: "2026-12-20" });
    expect(parsed.updatedDate?.toISOString().slice(0, 10)).toBe("2026-12-20");
  });
});

describe("postSchema (AC2)", () => {
  it.each([
    ["no title", { description: "D", pubDate: "2026-12-12" }],
    ["title over 120 chars", { ...valid, title: "x".repeat(121) }],
    ["description over 200 chars", { ...valid, description: "x".repeat(201) }],
    ["non-kebab tag", { ...valid, tags: ["Astro"] }],
    ["duplicate tags", { ...valid, tags: ["a", "a"] }],
    ["updatedDate before pubDate", { ...valid, updatedDate: "2026-12-11" }],
  ])("rejects %s", (_label, input) => {
    expect(postSchema.safeParse(input).success).toBe(false);
  });
});
