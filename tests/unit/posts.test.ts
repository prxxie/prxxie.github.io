import { describe, expect, it } from "vitest";
import { isPublished, latestPosts, sortPosts, visiblePosts } from "../../src/lib/posts";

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

describe("sortPosts (AC1)", () => {
  const dated = (title: string, pubDate: string) => ({
    id: title.toLowerCase(),
    data: { title, pubDate: new Date(pubDate) },
  });

  it("orders by date descending, ties by title ascending: A, C, B", () => {
    const posts = [dated("B", "2026-01-01"), dated("A", "2026-03-01"), dated("C", "2026-03-01")];
    expect(sortPosts(posts).map((p) => p.data.title)).toEqual(["A", "C", "B"]);
  });

  it("does not mutate its input", () => {
    const posts = [dated("B", "2026-01-01"), dated("A", "2026-03-01")];
    sortPosts(posts);
    expect(posts.map((p) => p.data.title)).toEqual(["B", "A"]);
  });
});

describe("latestPosts (AC1)", () => {
  const dated = (title: string, pubDate: string) => ({
    id: title.toLowerCase(),
    data: { title, pubDate: new Date(pubDate) },
  });
  const five = [
    dated("E", "2026-01-01"),
    dated("A", "2026-05-01"),
    dated("C", "2026-03-01"),
    dated("B", "2026-04-01"),
    dated("D", "2026-02-01"),
  ];

  it("returns the 3 newest in sortPosts order for n = 3", () => {
    expect(latestPosts(five, 3).map((p) => p.data.title)).toEqual(["A", "B", "C"]);
  });

  it("returns 2 when only 2 posts exist", () => {
    expect(latestPosts(five.slice(0, 2), 3)).toHaveLength(2);
  });
});
