---
id: US-ABOUT-002
title: Introduce me on the home page
epic: EPIC-01-about
status: done
priority: P1
size: S
depends_on: [US-ABOUT-001]
open_questions: []
accepted_assumptions: []
refs: [01-overview/architecture.md#routes]
---

# US-ABOUT-002 — Introduce me on the home page

## 1. Story

**As a** recruiter landing on the site
**I want** to see who the owner is in the first screen
**so that** I know within seconds whether to read further.

## 2. Context

Replaces the temporary `src/pages/index.astro` from US-FND-001. The latest-posts block (US-BLOG-005) and featured
projects block (US-PROJ-002) are added to this page later.

| Topic | Reference |
|-------|-----------|
| `/` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | The built `/` page | Its HTML is read | It has one `<h1>` with `profile.name`, the `profile.title` below it, `profile.summary` as one paragraph, and a link "More about me" to `/about/` | [x] |
| AC2 | The built `/` page | Its `<title>` and `meta description` are read | Title is `Pham Thanh Chung — ` followed by `profile.title` (the CV title, "Technical Lead / Senior Backend Architect" with the CV's separator); description is the first sentence of `profile.summary` | [x] |
| AC3 | The home page at 360 px width in the browser | It loads | Name, title and the "More about me" link are visible without horizontal scroll | [x] |

## 4. Contract

Uses `profile` and `buildSeo` (home case). No new data.

## 5. Rules and edge cases

- Text comes from `profile`; nothing is hard-coded in the page.

## 6. Implementation notes

- Change `buildSeo`'s home case to `Pham Thanh Chung — <profile.title>` and update its test.

## 7. Out of scope

- Latest posts on home — US-BLOG-005. Featured projects on home — US-PROJ-002.

## 8. Test notes

Update `tests/unit/seo.test.ts` (AC2). AC1 by reading `dist/index.html`; AC3 in the browser pass.

Red: tests/unit/seo.test.ts::buildSeo null-title home case failed before the fix — expected 'Pham Thanh Chung — Technical Lead | Senior Backend Architect', got 'Pham Thanh Chung'; green after (19 passed).

## 9. Open questions

None.
