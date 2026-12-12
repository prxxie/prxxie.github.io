---
id: US-BLOG-005
title: Show the newest posts on the home page
epic: EPIC-02-blog
status: done
priority: P2
size: S
depends_on: [US-BLOG-002, US-ABOUT-002]
open_questions: []
accepted_assumptions: [OQ-02]
refs: [01-overview/architecture.md#routes]
---

# US-BLOG-005 — Show the newest posts on the home page

## 1. Story

**As a** visitor on the home page
**I want** to see what the owner wrote most recently
**so that** I can tell the site is alive and jump into a post.

## 2. Context

Adds a "Latest posts" block below the intro from US-ABOUT-002.

| Topic | Reference |
|-------|-----------|
| `/` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `latestPosts(posts, n)` in `src/lib/posts.ts` | Called with 5 published posts and `n = 3` | Returns the 3 newest in `sortPosts` order; with 2 posts returns 2 | [x] |
| AC2 | Five published posts | `dist/index.html` is read | A "Latest posts" section lists the 3 newest with title link, date and description, and an "All posts" link to `/blog/` | [x] |
| AC3 | No published posts | `dist/index.html` is read | No "Latest posts" section exists | [x] |

## 4. Contract

No new data; uses `visiblePosts`, `sortPosts`, `formatDate`.

## 5. Rules and edge cases

- Count is 3 [assumption: OQ-02].

## 6. Implementation notes

- Reuse the post list item component from US-BLOG-002.

## 7. Out of scope

- Featured projects on home — US-PROJ-002.

## 8. Test notes

Unit: `tests/unit/posts.test.ts` (AC1). AC2, AC3 by building fixtures and reading `dist/`.

Red: tests/unit/posts.test.ts::latestPosts failed before implementation (latestPosts is not a function); green after (40 passed).

## 9. Open questions

OQ-02 accepted as assumption: 3 posts. A different answer changes the `n` in AC1 and AC2.
