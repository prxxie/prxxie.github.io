---
id: US-BLOG-004
title: Subscribe to the blog by RSS
epic: EPIC-02-blog
status: done
priority: P2
size: S
depends_on: [US-BLOG-001]
open_questions: []
accepted_assumptions: []
refs: [01-overview/architecture.md#routes, 04-decisions/adr/ADR-0001-astro-static-site.md]
---

# US-BLOG-004 — Subscribe to the blog by RSS

## 1. Story

**As a** technical reader
**I want** an RSS feed of the posts
**so that** new posts reach my feed reader without visiting the site.

## 2. Context

`@astrojs/rss` at `src/pages/rss.xml.ts` (ADR-0001). Absolute links come from `site` (ADR-0002).

| Topic | Reference |
|-------|-----------|
| `/rss.xml` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `feedItems(posts)` in `src/lib/rss.ts` | Called with two published posts and one draft | Returns two items newest first, each `{ title, description, pubDate, link: "/blog/<slug>/" }` | [x] |
| AC2 | Two published posts | `pnpm build` runs and `dist/rss.xml` is read | It is RSS 2.0 with channel title `Pham Thanh Chung — Blog`, channel link `https://prxxie.github.io/`, and two `<item>`s whose `<link>` is `https://prxxie.github.io/blog/<slug>/` | [x] |
| AC3 | No published posts | `pnpm build` runs | `dist/rss.xml` is a valid RSS 2.0 document with zero `<item>` | [x] |
| AC4 | Any built page | Its HTML is read | `<head>` has `<link rel="alternate" type="application/rss+xml" href="/rss.xml">` and the footer links `/rss.xml` | [x] |

## 4. Contract

Channel description: `Posts by Pham Thanh Chung` [inferred]. Item fields as AC1.

## 5. Rules and edge cases

- Drafts never appear, even in a dev build of the feed.

## 6. Implementation notes

- The endpoint passes `context.site` to `@astrojs/rss`; never hard-code the domain.

## 7. Out of scope

- Full post content in the feed (description only).

## 8. Test notes

Unit: `tests/unit/rss.test.ts` (AC1). AC2–AC4 by building fixtures and reading `dist/`.

Red: tests/unit/rss.test.ts::feedItems failed before implementation (Cannot find module '../../src/lib/rss'); green after (38 passed).

## 9. Open questions

None.
