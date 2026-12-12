import { describe, expect, it } from "vitest";
import { feedItems } from "../../src/lib/rss";

const mk = (id: string, title: string, pubDate: string, draft?: boolean) => ({
  id,
  data: {
    title,
    description: `Description of ${title}.`,
    pubDate: new Date(pubDate),
    ...(draft === undefined ? {} : { draft }),
  },
});

describe("feedItems (AC1)", () => {
  it("returns two published posts newest first with the AC1 fields, draft excluded", () => {
    const older = mk("older-post", "Older", "2026-01-01");
    const newer = mk("newer-post", "Newer", "2026-03-01");
    const draft = mk("draft-post", "Draft", "2026-06-01", true);
    const items = feedItems([older, draft, newer]);
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      title: "Newer",
      description: "Description of Newer.",
      pubDate: new Date("2026-03-01"),
      link: "/blog/newer-post/",
    });
    expect(items[1]?.link).toBe("/blog/older-post/");
  });

  it("returns no items when every post is a draft", () => {
    expect(feedItems([mk("d", "D", "2026-01-01", true)])).toEqual([]);
  });
});
