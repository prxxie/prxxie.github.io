---
id: US-BLOG-001
title: Publish a Markdown post and read it at its own URL
epic: EPIC-02-blog
status: done
priority: P1
size: M
depends_on: [US-FND-003]
open_questions: []
accepted_assumptions: [OQ-02]
refs: [01-overview/architecture.md#content-contracts, 01-overview/architecture.md#routes]
---

# US-BLOG-001 — Publish a Markdown post and read it at its own URL

## 1. Story

**As the** owner
**I want** to add a Markdown file and have it published as a post page on push
**so that** writing a post needs nothing but a text editor and git.

## 2. Context

Introduces the `blog` content collection and its schema, the published/draft rule, and the post page. Covers NFR-08
(schema half: invalid content fails the build).

| Topic | Reference |
|-------|-----------|
| Post schema, published rule | [architecture.md § Content contracts](../../01-overview/architecture.md#content-contracts) |
| `/blog/<slug>` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `postSchema` exported from `src/content/schemas.ts` | It parses `{ title: "T", description: "D", pubDate: "2026-12-12" }` | It succeeds with `tags: []` and `draft: false` | [x] |
| AC2 | `postSchema` | It parses, one at a time: no `title`; a 121-char `title`; a 201-char `description`; `tags: ["Astro"]`; `tags: ["a", "a"]`; `updatedDate` before `pubDate` | Each fails | [x] |
| AC3 | A file in `src/content/blog/` whose name is not kebab-case (e.g. `My Post.md`) | `pnpm test` runs | `tests/unit/content-files.test.ts` fails naming the file | [x] |
| AC4 | A published post `hello-astro.md` (fixture) | `pnpm build` runs | `dist/blog/hello-astro/index.html` exists with `<h1>` = title, `<time datetime="2026-12-12">12 Dec 2026</time>`, the tags as text, the rendered Markdown body, and `og:type` `article` | [x] |
| AC5 | A post with `updatedDate: 2026-12-20` | The page is built | It also shows `Updated 20 Dec 2026` | [x] |
| AC6 | `isPublished(post)` and `visiblePosts(posts, { includeDrafts })` in `src/lib/posts.ts` | Called with one draft and one published post | `isPublished` is false for the draft; `visiblePosts(…, { includeDrafts: false })` returns only the published one; `{ includeDrafts: true }` returns both | [x] |
| AC7 | A post with `draft: true` | `pnpm build` runs | No page for it exists under `dist/blog/`; with `pnpm dev` its page is served | [x] |
| AC8 | `formatDate(date)` in `src/lib/dates.ts` | Called with `2026-12-12` | Returns `12 Dec 2026` (`en-GB`, UTC) | [x] |

## 4. Contract

Post fields and rules: [architecture.md § Post](../../01-overview/architecture.md#content-contracts). Page title
`<post title> — Pham Thanh Chung`; description: post `description`.

## 5. Rules and edge cases

- Draft visibility: dev only (`import.meta.env.DEV`) [assumption: OQ-02].
- Dates are formatted in UTC so a build machine's time zone never shifts a day.
- Tags render as plain text here; US-BLOG-003 turns them into links.
- Ship one sample post `src/content/blog/hello-world.md` with `draft: true` so dev has something to show; production
  stays empty until the owner publishes.

## 6. Implementation notes

- Define the schema in `src/content/schemas.ts` and import it into `src/content.config.ts`, so tests use the same
  schema the build uses.

## 7. Out of scope

- `/blog` list — US-BLOG-002. Tag pages — US-BLOG-003. RSS — US-BLOG-004.

## 8. Test notes

Unit: `tests/unit/content-schema.test.ts` (AC1, AC2), `tests/unit/content-files.test.ts` (AC3),
`tests/unit/posts.test.ts` (AC6), `tests/unit/dates.test.ts` (AC8). AC4, AC5, AC7 by building a fixture post and
reading `dist/`.

Red: tests/unit/content-schema.test.ts::postSchema and tests/unit/posts.test.ts::visiblePosts failed before implementation (missing modules); tests/unit/dates.test.ts::formatDate failed (not exported); tests/unit/content-files.test.ts::content-files oracle proven against a temporary 'My Post.md' fixture (failed naming it, fixture removed). All green after (32 passed).

## 9. Open questions

OQ-02 accepted as assumption: drafts visible in dev, dates as `12 Dec 2026`. A different answer changes AC7 and AC8
only.
