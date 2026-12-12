import { describe, expect, it } from "vitest";
import { visiblePosts } from "../../src/lib/posts";
import { tagIndex } from "../../src/lib/tags";

const mk = (id: string, title: string, pubDate: string, tags: string[], draft?: boolean) => ({
  id,
  data: { title, pubDate: new Date(pubDate), tags, ...(draft === undefined ? {} : { draft }) },
});

const p1 = mk("p1", "P1", "2026-03-01", ["kafka", "nodejs"]);
const p2 = mk("p2", "P2", "2026-01-01", ["kafka"]);
const d = mk("d", "D", "2026-06-01", ["draft-only"], true);

describe("tagIndex (AC1)", () => {
  it("groups visible posts by tag, each list newest first, drafts excluded upstream", () => {
    const index = tagIndex(visiblePosts([p2, d, p1], { includeDrafts: false }));
    expect(index.kafka).toEqual([p1, p2]);
    expect(index.nodejs).toEqual([p1]);
    expect(Object.keys(index).sort()).toEqual(["kafka", "nodejs"]);
    expect("draft-only" in index).toBe(false);
  });

  it("returns an empty index when no post has tags", () => {
    expect(tagIndex([mk("x", "X", "2026-01-01", [])])).toEqual({});
  });
});
