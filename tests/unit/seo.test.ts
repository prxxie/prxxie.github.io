import { describe, expect, it } from "vitest";
import { buildSeo } from "../../src/lib/seo";

const SITE = "https://prxxie.github.io";

describe("buildSeo", () => {
  it("builds the document title, canonical and Open Graph tags for a page (AC1)", () => {
    const seo = buildSeo(
      { title: "About", description: "d", path: "/about/", type: "website" },
      SITE,
    );
    expect(seo.title).toBe("About — Pham Thanh Chung");
    expect(seo.canonical).toBe("https://prxxie.github.io/about/");
    expect(seo.ogTitle).toBe("About — Pham Thanh Chung");
    expect(seo.ogDescription).toBe("d");
    expect(seo.ogUrl).toBe(seo.canonical);
    expect(seo.ogType).toBe("website");
  });

  it("uses name — profile.title as the title when title is null, the home case (AC2)", () => {
    const seo = buildSeo(
      { title: null, description: "d", path: "/", type: "website" },
      SITE,
    );
    expect(seo.title).toBe("Pham Thanh Chung — Technical Lead | Senior Backend Architect");
    expect(seo.canonical).toBe("https://prxxie.github.io/");
    expect(seo.ogUrl).toBe("https://prxxie.github.io/");
  });

  it("defaults the type to website and accepts article", () => {
    const page = buildSeo({ title: "Post", description: "d", path: "/blog/x/" }, SITE);
    expect(page.ogType).toBe("website");
    const article = buildSeo(
      { title: "Post", description: "d", path: "/blog/x/", type: "article" },
      SITE,
    );
    expect(article.ogType).toBe("article");
  });

  it("tolerates a site value with a trailing slash", () => {
    const seo = buildSeo(
      { title: "About", description: "d", path: "/about/" },
      "https://prxxie.github.io/",
    );
    expect(seo.canonical).toBe("https://prxxie.github.io/about/");
  });
});
