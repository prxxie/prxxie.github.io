---
id: CR-2026-12-13-remove-experience-section
status: applied
requested_by: owner (Pham Thanh Chung)
date: 2026-12-13
---

# CR-2026-12-13-remove-experience-section — Remove Experience from About

## Request

"Bỏ phần experience ra khỏi about đi" (remove the Experience section from About).
Clarifies the earlier correction in CR-2026-12-13-restore-projects: the Experience work projects nested
under each employer are not wanted on the page — the owner asked for the whole section off `/about`.

## Impact

Classification: **removal**, ⚠️ rework of done story US-ABOUT-001 (its Experience acceptance criteria are
superseded by US-ABOUT-003; US-ABOUT-001 itself stays `done` as history).

| Kind | Item | Change |
|------|------|--------|
| Doc | `01-overview/architecture.md` | `/about` route no longer lists an experience timeline |
| Doc | `01-overview/project-overview.md` | About scope row drops the experience timeline |
| Doc | `02-reference/design-system.md` | About grid areas lose the `experience` row; timeline entry component and timeline wording removed |
| Story | US-ABOUT-003 (new) | Rework story carrying the removal; depends on US-ABOUT-001 |
| Code | `src/pages/about.astro` | Experience section, timeline markup and its CSS removed; grid areas reflow to summary/skills, education/certifications, languages/contact |
| Code | `src/data/profile.ts`, `src/lib/{profile,dates}.ts` | Unchanged: experience data and helpers stay in the repo and their unit tests keep passing; only the page stops rendering them |
| Test | `tests/unit/profile.test.ts` | Unchanged (data-level) |
| Plan | EPIC-01-about | Gains US-ABOUT-003 |
| Decision | — | None |
| Stack / Operations / Gate | — | None (lite tier) |

## Decision

Approved by the owner in the request itself (2026-12-13). The section is removed from the rendered page;
the underlying CV data stays in `profile.ts` for now, so the change is reversible from the page alone.
