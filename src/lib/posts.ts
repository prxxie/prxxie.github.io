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
