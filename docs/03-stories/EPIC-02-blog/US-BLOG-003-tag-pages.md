---
id: US-BLOG-003
title: Browse posts by tag
epic: EPIC-02-blog
status: done
priority: P2
size: M
depends_on: [US-BLOG-002]
open_questions: []
accepted_assumptions: []
refs: [01-overview/architecture.md#routes]
---

# US-BLOG-003 — Browse posts by tag

## 1. Story

**As a** technical reader
**I want** to see every post on a topic I care about
**so that** I can read related posts in one go.

## 2. Context

Generates one page per tag used by a published post, and turns tag text on the post page and `/blog` into links.

| Topic | Reference |
|-------|-----------|
| `/blog/tags/<tag>` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `tagIndex(posts)` in `src/lib/tags.ts` | Called with published posts P1 `[kafka, nodejs]`, P2 `[kafka]` and draft D `[draft-only]` filtered out by `visiblePosts` first | Returns `{ kafka: [P1, P2 sorted by sortPosts], nodejs: [P1] }` and no `draft-only` key | [x] |
| AC2 | The fixtures of AC1 | `pnpm build` runs | `dist/blog/tags/kafka/index.html` and `dist/blog/tags/nodejs/index.html` exist; `dist/blog/tags/draft-only/` does not | [x] |
| AC3 | `dist/blog/tags/kafka/index.html` | It is read | Heading `Posts tagged “kafka”`, the two posts newest first with title link, date and description | [x] |
| AC4 | A post page and `/blog/` | They are read | Every tag is a link to `/blog/tags/<tag>/` | [x] |
| AC5 | The build | `pnpm check:links` runs | It exits 0 | [x] |

## 4. Contract

Page title `Posts tagged “<tag>” — Pham Thanh Chung`; description `Posts about <tag> by Pham Thanh Chung` [inferred].

## 5. Rules and edge cases

- A tag used only by drafts gets no page in production.
- Tags are already kebab-case (schema), so the tag is the URL segment as-is.

## 6. Implementation notes

- `getStaticPaths` from `tagIndex(visiblePosts(…))`.

## 7. Out of scope

- A page listing all tags.

## 8. Test notes

Unit: `tests/unit/tags.test.ts` (AC1). AC2–AC5 by building fixtures and reading `dist/`.

Red: tests/unit/tags.test.ts::tagIndex failed before implementation (Cannot find module '../../src/lib/tags'); green after (36 passed).

## 9. Open questions

None.
