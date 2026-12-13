---
id: US-ABOUT-003
title: Remove the Experience section from the about page
epic: EPIC-01-about
status: done
priority: P2
size: S
depends_on: [US-ABOUT-001]
open_questions: []
accepted_assumptions: []
refs: [01-overview/architecture.md#routes, 00-source/change-requests/CR-2026-12-13-remove-experience-section.md]
---

# US-ABOUT-003 — Remove the Experience section from the about page

## 1. Story

**As a** visitor reading `/about`
**I want** the Experience timeline gone
**so that** the page shows only the profile summary, skills, education, certifications, languages and contact.

## 2. Context

Rework of US-ABOUT-001 under CR-2026-12-13-remove-experience-section: the owner asked for the Experience
section (employer timeline with nested work projects) off the page. US-ABOUT-001 stays `done` as history;
its AC4 section order is superseded by AC1 below.

| Topic | Reference |
|-------|-----------|
| `/about` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | The built `/about/` page | Its HTML is read | Sections appear in this order with these headings: Summary, Skills, Education, Certifications, Languages, Contact — and no "Experience" heading or employer timeline | [x] |
| AC2 | The whole `dist/` | `pnpm build` runs | It passes; no page links to a removed anchor | [x] |
| AC3 | `/about/` at 375 px and 1280 px in the browser | It loads | No horizontal scroll; the desktop grid pairs summary/skills, education/certifications and languages/contact | [x] |

## 4. Contract

`profile.experience` data and `sortExperience`/`formatPeriod` helpers are unchanged; only `about.astro` stops
rendering them.

## 5. Rules and edge cases

- DOM order of the remaining sections is unchanged from US-ABOUT-001 minus Experience.

## 6. Implementation notes

- Remove the section, its imports (`formatPeriod`, `sortExperience`) and timeline CSS; drop the `experience`
  grid area so the remaining areas reflow.

## 7. Out of scope

- Deleting `profile.experience` data — kept in the repo for now.
- Home page, blog and projects — unchanged by this story.

## 8. Test notes

AC1–AC2 by reading `dist/about/index.html` after `pnpm build`; AC3 in the browser pass. Existing unit tests
for experience data continue to pass unchanged.

Red: none — a removal of rendered markup; `dist/about/index.html` showed the Experience section before the fix and only the six remaining headings after it, with the full suite green throughout (54 passed).

## 9. Open questions

None.
