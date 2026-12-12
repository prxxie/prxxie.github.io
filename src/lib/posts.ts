/**
 * Published/draft rule for blog posts (US-BLOG-001, assumption OQ-02):
 * a post is published unless `draft: true`; drafts are visible in dev only.
 */

export interface PostLike {
  data: { draft?: boolean };
}

export function isPublished(post: PostLike): boolean {
  return post.data.draft !== true;
}

export function visiblePosts<T extends PostLike>(
  posts: T[],
  options: { includeDrafts: boolean },
): T[] {
  return options.includeDrafts ? [...posts] : posts.filter(isPublished);
}

export interface DatedPostLike {
  data: { pubDate: Date; title: string };
}

/** Newest first (pubDate descending); ties by title ascending. Does not mutate the input. */
export function sortPosts<T extends DatedPostLike>(posts: T[]): T[] {
  return [...posts].sort((a, b) => {
    const byDate = b.data.pubDate.getTime() - a.data.pubDate.getTime();
    return byDate !== 0 ? byDate : a.data.title.localeCompare(b.data.title);
  });
}

/** The `n` newest posts in sortPosts order (US-BLOG-005). Callers filter drafts via visiblePosts first. */
export function latestPosts<T extends DatedPostLike>(posts: T[], n: number): T[] {
  return sortPosts(posts).slice(0, n);
}
