---
id: ADR-0001
title: Build the homepage as a static Astro site with content collections
status: accepted
date: 2026-12-12
supersedes: []
---

# ADR-0001 — Build the homepage as a static Astro site with content collections

## Context

The homepage is a public, content-first site with no backend: portfolio from the CV, a Markdown blog with tags and RSS,
and a list of personal projects ([brief § 4, § 7](../../00-source/brief.md)). It must be served by GitHub Pages for
free ([brief § 5](../../00-source/brief.md)), needs SEO (sitemap, Open Graph) and Lighthouse ≥ 90 on the home page
([brief § 9](../../00-source/brief.md)), and is built by one owner who knows TypeScript and React
[spec: CV_Pham_Thanh_Chung_TechLead_V3_2Pages.pdf#p1]. The owner chose Astro in the interview [user] and approved the
detailed stack below, with pnpm, on 2026-12-12 [user].

## Decision

Build with Astro 7 in static output mode, TypeScript strict, content in Astro content collections validated by a schema,
pnpm as package manager, Node 24 LTS; no UI framework and no CSS framework.

| Layer | Choice | Version policy |
|-------|--------|----------------|
| Runtime | Node.js 24 (maintenance LTS; `.nvmrc` = `24`) | Astro needs ≥ 22.23.4, even versions only [source: https://docs.astro.build/en/install-and-setup/ — accessed 2026-12-12]; 24 is supported to 2028-04-30, while 22 ends 2027-04-30 [source: https://raw.githubusercontent.com/nodejs/Release/main/schedule.json — accessed 2026-12-12]; 24 is the deploy action's default Node [source: https://docs.astro.build/en/guides/deploy/github/ — accessed 2026-12-12] and the version on the owner's machine (v24.22.3) [inferred] |
| Package manager | pnpm 10, version pinned in `package.json#packageManager`, lockfile committed | [user] |
| Framework | `astro` 7.x (latest 7.5.1 on 2026-12-12) | Caret range on the major |
| Content | Content collections `blog` and `projects` in `src/content.config.ts`, built-in `glob()` loader, zod schemas | [source: https://docs.astro.build/en/guides/content-collections/ — accessed 2026-12-12] |
| Portfolio data | Typed TypeScript module `src/data/profile.ts` transcribed from the CV | Not a collection: one record, no Markdown body |
| SEO | `@astrojs/sitemap` 3.x; per-page meta and Open Graph in the base layout | Sitemap needs `site` [source: https://docs.astro.build/en/guides/integrations-guide/sitemap/ — accessed 2026-12-12] |
| Feed | `@astrojs/rss` 4.x at `/rss.xml` | [source: https://docs.astro.build/en/recipes/rss/ — accessed 2026-12-12] |
| Styling | Plain CSS with design tokens from `cpt-design` | — |
| Typecheck | `@astrojs/check` + `typescript` (`astro check`) | — |
| Unit tests | Vitest, for the pure helpers in `src/lib/` | — |
| Link check | Own script `scripts/check-links.mjs` over `dist/` (internal links only) — no extra dependency | — |

Dependencies allowed by this ADR: `astro`, `@astrojs/sitemap`, `@astrojs/rss`, `@astrojs/check`, `typescript`,
`vitest`, `zod`. Any other dependency needs the owner's approval (AGENTS.md hard rule 6).

Amendment 2026-12-12 (US-BLOG-001): `zod` added to the allowed list. The Decision table above already selects
"zod schemas" for content collections; Astro 7 no longer re-exports `z` from `astro:content`, so the schema
module imports `zod` directly (same 4.6.7 Astro bundles). Flagged to the owner in the US-BLOG-001 report.

## Options considered

| Option | Pros | Cons |
|--------|------|------|
| **Astro static** | Content collections validate frontmatter at build; ships no JS by default (helps the Lighthouse target); official GitHub Pages action | New framework for the owner; Astro-specific `.astro` syntax |
| Next.js static export | Owner already knows Next.js/React | Heavier client bundle for a content site; `next/image` needs a custom loader in static export — rejected by the owner in the interview |
| Hugo | Fastest builds, no Node toolchain | Go templates, outside the owner's skills — rejected by the owner in the interview |
| npm instead of pnpm | Ships with Node | Owner chose pnpm [user] |
| Node 22 LTS | Approved by the owner in the first proposal | Ends 2027-04-30, four months after project start — replaced by 24, reported to the owner 2026-12-12 |
| Node 26 (Active LTS since 2026-10-28) | Longest support (to 2029-04-30) | Not the deploy action's default and not installed locally; a second Node line to manage for no feature this site needs. Revisit before 24 reaches end of life |

## Consequences

- Invalid frontmatter in a post or project fails the build, so a bad commit never reaches production.
- No server: no contact form, no comments, no search endpoint — consistent with brief § 4 out-of-scope.
- A React island can be added later with `@astrojs/react` if an interactive widget is ever needed — that is a new
  dependency and needs approval.
- Revisit if the site ever needs per-request rendering (would need an adapter and a host other than GitHub Pages).
