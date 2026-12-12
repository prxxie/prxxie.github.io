import { profile } from "../data/profile";

export interface SeoInput {
  title: string | null;
  description: string;
  path: string;
  type?: "website" | "article";
}

export interface Seo {
  title: string;
  canonical: string;
  ogTitle: string;
  ogDescription: string;
  ogUrl: string;
  ogType: string;
}

/**
 * Builds the `<head>` values for a page (US-FND-003).
 * A null title is the home page: `<profile.name> — <profile.title>`
 * (US-ABOUT-002 home case).
 */
export function buildSeo(input: SeoInput, site: string): Seo {
  const title = input.title ? `${input.title} — Pham Thanh Chung` : `${profile.name} — ${profile.title}`;
  const base = site.replace(/\/+$/, "");
  const path = input.path.startsWith("/") ? input.path : `/${input.path}`;
  const canonical = `${base}${path}`;
  return {
    title,
    canonical,
    ogTitle: title,
    ogDescription: input.description,
    ogUrl: canonical,
    ogType: input.type ?? "website",
  };
}
