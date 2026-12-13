---
id: US-ABOUT-004
title: Remove the Education section from the about page
epic: EPIC-01-about
status: done
priority: P2
size: S
depends_on: [US-ABOUT-001]
open_questions: []
accepted_assumptions: []
refs: [01-overview/architecture.md#routes, 00-source/change-requests/CR-2026-12-13-remove-education-section.md]
---

# US-ABOUT-004 — Remove the Education section from the about page

## 1. Story

**As a** visitor reading `/about`
**I want** the Education section gone
**so that** the page shows only Summary, Skills, Certifications, Languages and Contact.

## 2. Context

Rework of US-ABOUT-001 under CR-2026-12-13-remove-education-section, companion to US-ABOUT-003 (Experience
removal). US-ABOUT-001 stays `done` as history; its AC4 order is superseded by AC1 below.

| Topic | Reference |
|-------|-----------|
| `/about` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | The built `/about/` page | Its HTML is read | Sections appear in this order with these headings: Summary, Skills, Certifications, Languages, Contact — and no "Education" heading or degree text | [x] |
| AC2 | The whole `dist/` | `pnpm build` runs | It passes; no page links to a removed anchor | [x] |
| AC3 | `/about/` at 375 px and 1280 px in the browser | It loads | No horizontal scroll; the desktop grid pairs summary/skills and certifications/languages, contact spans the last row | [x] |

## 4. Contract

`profile.education` data is unchanged; only `about.astro` stops rendering it.

## 5. Rules and edge cases

- DOM order of the remaining sections is unchanged from US-ABOUT-003 minus Education.

## 6. Implementation notes

- Remove the section and its `education` grid area; contact spans both columns in the last row.

## 7. Out of scope

- Deleting `profile.education` data — kept in the repo for now.
- Summary, Skills, Certifications, Languages, Contact — unchanged.

## 8. Test notes

AC1–AC2 by reading `dist/about/index.html` after `pnpm build`; AC3 in the browser pass. Existing unit tests
continue to pass unchanged.

Red: none — a removal of rendered markup; `dist/about/index.html` showed the Education section before the fix and only the five remaining headings after it, with the full suite green throughout.

## 9. Open questions

None.
