import { isPublished, sortPosts, type DatedPostLike } from "./posts";

export interface FeedPostLike extends DatedPostLike {
  id: string;
  data: DatedPostLike["data"] & { description: string; draft?: boolean };
}

export interface FeedItem {
  title: string;
  description: string;
  pubDate: Date;
  link: string;
}

/**
 * RSS items (US-BLOG-004): published posts only — drafts never appear,
 * even in a dev build of the feed — newest first.
 */
export function feedItems<T extends FeedPostLike>(posts: T[]): FeedItem[] {
  return sortPosts(posts.filter(isPublished)).map((post) => ({
    title: post.data.title,
    description: post.data.description,
    pubDate: post.data.pubDate,
    link: `/blog/${post.id}/`,
  }));
}
