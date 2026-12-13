---
id: CR-2026-12-13-remove-education-section
status: applied
requested_by: owner (Pham Thanh Chung)
date: 2026-12-13
---

# CR-2026-12-13-remove-education-section — Remove Education from About

## Request

"Bỏ cả education đi" (remove Education too), following CR-2026-12-13-remove-experience-section.

## Impact

Classification: **removal**, ⚠️ rework of done story US-ABOUT-001 (superseded for this section by
US-ABOUT-004; US-ABOUT-001 stays `done` as history).

| Kind | Item | Change |
|------|------|--------|
| Doc | `01-overview/architecture.md`, `01-overview/project-overview.md` | `/about` no longer lists education |
| Doc | `02-reference/design-system.md` | About grid areas lose `education`; certifications pairs with languages, contact spans the last row |
| Story | US-ABOUT-004 (new) | Rework story carrying the removal; depends on US-ABOUT-001 |
| Code | `src/pages/about.astro` | Education section and its grid area removed |
| Code | `src/data/profile.ts` | Unchanged: education data stays in the repo, only the page stops rendering it |
| Test / Plan / Decision / Stack / Operations / Gate | — | No unit-test change; EPIC-01 gains US-ABOUT-004; lite tier otherwise |

## Decision

Approved by the owner in the request itself (2026-12-13), on the same basis as the Experience removal:
the section leaves the rendered page; the underlying data stays in `profile.ts` for now.
