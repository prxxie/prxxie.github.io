import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import type { APIContext } from "astro";
import { feedItems } from "../lib/rss";

export async function GET(context: APIContext) {
  const posts = await getCollection("blog");
  return rss({
    title: "Pham Thanh Chung — Blog",
    description: "Posts by Pham Thanh Chung",
    site: context.site?.href ?? "",
    items: feedItems(posts),
  });
}
