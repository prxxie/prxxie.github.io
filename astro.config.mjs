import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// `site` is the only place the domain is written (architecture.md § Configuration).
export default defineConfig({
  site: "https://prxxie.github.io",
  integrations: [
    sitemap({
      // The 404 page is not a real page: keep it out of the sitemap (US-SEO-001 §6).
      filter: (page) => {
        const pathname = new URL(page).pathname.replace(/\/$/, "");
        return pathname !== "/404" && pathname !== "/404.html";
      },
    }),
  ],
});
