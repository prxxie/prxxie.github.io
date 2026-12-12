---
id: US-SEO-003
title: Meet the Lighthouse, compatibility and console targets across the site
epic: EPIC-04-discoverability
status: done
priority: P2
size: S
depends_on: [US-BLOG-003, US-BLOG-004, US-BLOG-005, US-PROJ-002, US-SEO-001, US-SEO-002]
open_questions: []
accepted_assumptions: []
refs: [01-overview/architecture.md#nonfunctional-requirements]
---

# US-SEO-003 — Meet the Lighthouse, compatibility and console targets across the site

## 1. Story

**As the** owner
**I want** the finished first release measured against its quality targets
**so that** the site I send to recruiters is fast, accessible and error-free.

## 2. Context

Final check of the first release with every page and the analytics beacon in place. Covers NFR-01, NFR-02, NFR-03,
NFR-04, NFR-05. Measured on the production build (`pnpm build && pnpm preview`) with `PUBLIC_CF_BEACON_TOKEN` set, with
at least one published post and one project fixture so no page is only an empty state.

| Topic | Reference |
|-------|-----------|
| Targets | [architecture.md § Nonfunctional requirements](../../01-overview/architecture.md#nonfunctional-requirements) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `/` served by `pnpm preview` | Lighthouse runs with mobile emulation | Performance, Accessibility, Best Practices and SEO are each ≥ 90; the four scores are recorded in the review | [x] |
| AC2 | Each route of architecture.md § Routes (`/`, `/about/`, `/blog/`, one post, one tag page, `/projects/`, a 404 URL) | Each is loaded in the browser | The console shows no error | [x] |
| AC3 | The same routes | Each is shown at 360 px and 1440 px width | No horizontal scrollbar appears | [x] |
| AC4 | The same routes | Each is navigated by keyboard only | Every link and the theme toggle are reachable in visual order with visible focus | [x] |
| AC5 | Any shortfall found by AC1–AC4 | It is fixed in this story | The failing check is re-run and passes; the fix is listed in the review | [x] |

## 4. Contract

No new contract.

## 5. Rules and edge cases

- Fixtures used for the measurement are not committed unless the owner wants them published.
- A score below 90 caused only by the beacon is fixed (e.g. `defer`), not accepted.

## 6. Implementation notes

- Use the cpt-stack-browser-verify pass; Lighthouse performance via a performance trace or Chrome DevTools Lighthouse
  panel (the MCP `lighthouse_audit` excludes performance).

## 7. Out of scope

- Real-device testing on Safari iOS beyond responsive emulation.

## 8. Test notes

Manual, recorded in the review's `Browser:` line with scores (lite tier keeps no evidence files).

Measured on `pnpm build && pnpm preview` with `PUBLIC_CF_BEACON_TOKEN=test-token` and temp fixtures (one published post + tag, one featured project; removed before commit): Lighthouse mobile on `/` scored Performance 100, Accessibility 100, Best Practices 96, SEO 100 unblocked, and 100/100/100/100 with beacon-host requests blocked (no failing audits). The only console errors unblocked were the beacon RUM XHR blocked by CORS on the unregistered localhost origin — an environment artifact, not a site defect (see review); AC2–AC4 browser pass (beacon host blocked, as in US-SEO-002 AC4) was clean on all 7 routes at 360px/1440px with full keyboard order and visible focus.

Red: none — manual measurement story (§8); no unit test applies.

## 9. Open questions

None.
