import { describe, expect, it } from "vitest";
import { postSchema, projectSchema } from "../../src/content/schemas";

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

const validProject = {
  name: "N",
  description: "D",
  stack: ["Astro"],
  liveUrl: "https://x.pages.dev",
  repoUrl: "https://github.com/prxxie/x",
};

describe("projectSchema (AC1)", () => {
  it("parses a minimal project with featured false", () => {
    expect(projectSchema.parse(validProject).featured).toBe(false);
  });

  it("accepts a *.workers.dev liveUrl (any https host)", () => {
    const parsed = projectSchema.parse({ ...validProject, liveUrl: "https://x.workers.dev" });
    expect(parsed.liveUrl).toBe("https://x.workers.dev");
  });

  it("accepts a project without a public repo", () => {
    const { repoUrl: _repoUrl, ...withoutRepo } = validProject;
    expect(projectSchema.safeParse(withoutRepo).success).toBe(true);
  });
});

describe("projectSchema (AC2)", () => {
  it.each([
    ["http liveUrl", { ...validProject, liveUrl: "http://x.pages.dev" }],
    ["repoUrl not a URL", { ...validProject, repoUrl: "github.com/x" }],
    ["empty stack", { ...validProject, stack: [] }],
    ["name over 60 chars", { ...validProject, name: "x".repeat(61) }],
    ["description over 160 chars", { ...validProject, description: "x".repeat(161) }],
  ])("rejects %s", (_label, input) => {
    expect(projectSchema.safeParse(input).success).toBe(false);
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
