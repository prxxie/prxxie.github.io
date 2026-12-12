import { sortPosts, type DatedPostLike } from "./posts";

export interface TaggedPostLike extends DatedPostLike {
  data: DatedPostLike["data"] & { tags: string[] };
}

/**
 * Groups posts by tag (US-BLOG-003). Callers pass visible posts
 * (`visiblePosts` first), so a tag used only by drafts gets no entry —
 * and therefore no page in production. Each list is newest first.
 */
export function tagIndex<T extends TaggedPostLike>(posts: T[]): Record<string, T[]> {
  const index: Record<string, T[]> = {};
  for (const post of posts) {
    for (const tag of post.data.tags) {
      (index[tag] ??= []).push(post);
    }
  }
  for (const tag of Object.keys(index)) {
    index[tag] = sortPosts(index[tag]);
  }
  return index;
}
