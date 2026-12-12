import type { APIContext } from "astro";

/** robots.txt built from the configured `site` (US-SEO-001): no domain is written here. */
export function GET(context: APIContext) {
  const sitemap = new URL("sitemap-index.xml", context.site).href;
  const body = `User-agent: *\nAllow: /\nSitemap: ${sitemap}\n`;
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
