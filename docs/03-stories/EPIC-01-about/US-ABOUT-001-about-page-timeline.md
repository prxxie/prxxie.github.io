---
id: US-ABOUT-001
title: Show my profile, skills and experience timeline on the about page
epic: EPIC-01-about
status: done
priority: P1
size: M
depends_on: [US-FND-003]
open_questions: []
accepted_assumptions: []
refs: [01-overview/architecture.md#content-contracts, 01-overview/architecture.md#routes]
---

# US-ABOUT-001 — Show my profile, skills and experience timeline on the about page

## 1. Story

**As a** recruiter or prospective client
**I want** the owner's experience, skills and background on one page
**so that** I can judge fit without asking for a CV.

## 2. Context

All content comes from `docs/00-source/CV_Pham_Thanh_Chung_TechLead_V3_2Pages.pdf`; the data shape is
[architecture.md § Profile](../../01-overview/architecture.md#content-contracts). The phone number on the CV is never
published (NFR-06). First story on the owner's priority list after foundation.

| Topic | Reference |
|-------|-----------|
| Profile fields and values | [architecture.md § Content contracts](../../01-overview/architecture.md#content-contracts) |
| `/about` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `src/data/profile.ts` | `pnpm check` runs | It passes, and `profile.experience` holds exactly 4 entries: FPT Software / Technical Lead / Senior Backend Developer / `2021-04`–`null`; IFI Solution / Technical Team Lead / Fullstack Developer / `2019-09`–`2021-04`; Relipa Software / Senior Fullstack Developer / `2018-02`–`2019-08`; VNPT Technology / Backend Developer / `2013-06`–`2018-02` | [x] |
| AC2 | `formatPeriod(start, end)` in `src/lib/dates.ts` | Called with `("2021-04", null)` and `("2019-09", "2021-04")` | Returns `Apr 2021 – Present` and `Sep 2019 – Apr 2021` | [x] |
| AC3 | `sortExperience(entries)` in `src/lib/profile.ts` | Called with entries in any order | Returns them by `start` descending | [x] |
| AC4 | The built `/about/` page | Its HTML is read | Sections appear in this order with these headings: Summary, Skills (4 groups as in the CV), Experience (4 employers newest first, each with period, role and its work projects with highlights), Education, Certifications, Languages, Contact | [x] |
| AC5 | The built `/about/` page | The Contact section is read | It links `mailto:it.chungpt1291@gmail.com`, `https://github.com/prxxie` and `https://www.linkedin.com/in/prxxie` | [x] |
| AC6 | The whole `dist/` | `grep -rE "989 ?617 ?744" dist/` runs | It prints nothing | [x] |
| AC7 | `src/lib/nav.ts` | Any page is built | The header nav shows Home, About; on `/about/` the About link has `aria-current="page"` | [x] |

## 4. Contract

Profile type and fields: [architecture.md § Profile](../../01-overview/architecture.md#content-contracts). Page title
`About — Pham Thanh Chung`; description: the first sentence of `profile.summary`.

## 5. Rules and edge cases

- Text is transcribed from the CV, not rewritten; obvious PDF extraction breaks are joined. The GPA line is copied as in
  the CV.
- `end: null` renders as "Present".
- The timeline is a semantic list (`<ol>`), readable without CSS.

## 6. Implementation notes

- Keep `profile.ts` data-only; formatting and sorting live in `src/lib/`.

## 7. Out of scope

- Home page intro — US-ABOUT-002. CV download, LinkedIn — excluded in the brief.

## 8. Test notes

Unit: `tests/unit/dates.test.ts` (AC2), `tests/unit/profile.test.ts` (AC1 entries, AC3). AC4–AC7 by reading `dist/`
HTML and the browser pass.

Red: tests/unit/dates.test.ts::formatPeriod and tests/unit/profile.test.ts::profile.experience failed before implementation — Cannot find module '../../src/lib/dates' / '../../src/data/profile'; both green after (19 passed).

## 9. Open questions

None.
