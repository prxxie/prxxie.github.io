import { describe, expect, it } from "vitest";
import { isPublished, visiblePosts } from "../../src/lib/posts";

const draft = { id: "draft-post", data: { draft: true } };
const published = { id: "hello", data: { draft: false } };
const plain = { id: "hello-2", data: {} as { draft?: boolean } };

describe("isPublished / visiblePosts (AC6)", () => {
  it("isPublished is false for a draft and true otherwise", () => {
    expect(isPublished(draft)).toBe(false);
    expect(isPublished(published)).toBe(true);
    expect(isPublished(plain)).toBe(true);
  });

  it("visiblePosts without drafts returns only published posts", () => {
    expect(visiblePosts([draft, published], { includeDrafts: false })).toEqual([published]);
  });

  it("visiblePosts with drafts returns both", () => {
    expect(visiblePosts([draft, published], { includeDrafts: true })).toEqual([draft, published]);
  });
});
