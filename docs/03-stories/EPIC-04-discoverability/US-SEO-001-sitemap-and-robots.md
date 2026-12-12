---
id: US-SEO-001
title: Let search engines find every page through a sitemap and robots file
epic: EPIC-04-discoverability
status: ready
priority: P2
size: S
depends_on: [US-FND-003]
open_questions: []
accepted_assumptions: []
refs: [01-overview/architecture.md#routes, 04-decisions/adr/ADR-0001-astro-static-site.md]
---

# US-SEO-001 — Let search engines find every page through a sitemap and robots file

## 1. Story

**As the** owner
**I want** search engines to discover every page of the site
**so that** recruiters searching my name find it.

## 2. Context

`@astrojs/sitemap` (ADR-0001) needs `site` set — done in US-FND-001. Covers NFR-04 (sitemap and robots half).

| Topic | Reference |
|-------|-----------|
| Sitemap route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | The built site | `dist/sitemap-index.xml` and the sitemap file it references are read | Every URL is absolute under `https://prxxie.github.io/`, every generated HTML page except `404` is listed, and `404` is not | [ ] |
| AC2 | The built site | `dist/robots.txt` is read | It contains `User-agent: *`, `Allow: /` and `Sitemap: https://prxxie.github.io/sitemap-index.xml` | [ ] |
| AC3 | `robots.txt` source | It is read | The domain is not written in it — it is generated from `site` (endpoint `src/pages/robots.txt.ts`) | [ ] |

## 4. Contract

`src/pages/robots.txt.ts` returns `text/plain` built from `context.site`.

## 5. Rules and edge cases

- Draft posts are never in the sitemap (they are not built in production).

## 6. Implementation notes

- Add `sitemap()` to `integrations` in `astro.config.mjs` with a `filter` excluding `/404`.

## 7. Out of scope

- Search console registration (owner's manual step, optional).

## 8. Test notes

AC1–AC3 by reading `dist/` after `pnpm build`; a small test may parse `robots.txt` output from the endpoint function.

## 9. Open questions

None.
