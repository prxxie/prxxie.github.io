---
id: US-BLOG-002
title: Browse all published posts at /blog
epic: EPIC-02-blog
status: done
priority: P1
size: S
depends_on: [US-BLOG-001]
open_questions: []
accepted_assumptions: [OQ-02]
refs: [01-overview/architecture.md#routes]
---

# US-BLOG-002 — Browse all published posts at /blog

## 1. Story

**As a** technical reader
**I want** one page listing every post, newest first
**so that** I can pick what to read.

## 2. Context

Adds the Blog list and the Blog nav entry.

| Topic | Reference |
|-------|-----------|
| `/blog` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `sortPosts(posts)` in `src/lib/posts.ts` | Called with posts dated 2026-01-01 "B", 2026-03-01 "A", 2026-03-01 "C" | Returns A, C, B (date descending, ties by title ascending) | [x] |
| AC2 | Three published posts and one draft | `pnpm build` runs and `dist/blog/index.html` is read | It lists the three published posts in `sortPosts` order, each with its title linking to `/blog/<slug>/`, its date as `12 Dec 2026`, its description and its tags; the draft is absent; no pagination | [x] |
| AC3 | No published posts | `pnpm build` runs | `dist/blog/index.html` shows "No posts yet." and no list | [x] |
| AC4 | `src/lib/nav.ts` | Any page is built | Header nav gains a Blog entry (`/blog/`) placed after About when present, before Projects when present; on `/blog/` and every `/blog/<slug>/` that link has `aria-current="page"` | [x] |

## 4. Contract

Page title `Blog — Pham Thanh Chung`; description `Posts by Pham Thanh Chung on backend architecture and engineering`
[inferred].

## 5. Rules and edge cases

- No pagination in the first release [assumption: OQ-02].

## 6. Implementation notes

- The page composes `visiblePosts` and `sortPosts`; no sorting in the page itself.

## 7. Out of scope

- Tag links — US-BLOG-003.

## 8. Test notes

Unit: `tests/unit/posts.test.ts` (AC1). AC2–AC4 by building fixtures and reading `dist/`.

Red: tests/unit/posts.test.ts::sortPosts failed before implementation (sortPosts is not a function); green after (34 passed).

## 9. Open questions

OQ-02 accepted as assumption: newest first, no pagination. A different answer changes AC1 and AC2.
