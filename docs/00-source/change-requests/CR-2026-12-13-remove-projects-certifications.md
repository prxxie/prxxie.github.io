---
id: CR-2026-12-13-remove-projects-certifications
status: applied
requested_by: owner (Pham Thanh Chung)
date: 2026-12-13
---

# CR-2026-12-13-remove-projects-certifications — Remove Projects, replace certifications

## Request

"Bỏ phần projects đi, tôi ko muốn công khai. Phần cert thay bằng ccarf và ccarp mới thi xong năm nay"
(remove the Projects part — I don't want it public; replace the certifications section with CCARF and CCARP,
just passed this year).

## Impact

Classification: **removal** (Projects) + modifying data (certifications). ⚠️ Rework of done stories: the two
Projects stories are closed, not edited (owners' history stays); no shipped behaviour is silently changed —
the public surfaces are removed in this change.

| Kind | Item | Change |
|------|------|--------|
| Doc | `01-overview/architecture.md` | Remove `/projects` route, Project collection contract, project rows in flows/tables/diagram/glossary; header order Home, About, Blog; certifications row now CCARF/CCARP 2026 |
| Doc | `01-overview/project-overview.md` | Remove Projects scope row, project goals and project-visitor row; routes count 8 → 7 |
| Doc | `02-reference/design-system.md` | Remove project card component row, project grid/empty-state layout notes, radius/elevation wording tied to project cards |
| Story | US-PROJ-001, US-PROJ-002 | Status `done` → `closed` with banner citing this CR; files kept |
| Story | US-ABOUT-001 | No AC change: the Certifications section and its order stay; only the profile data behind it changes |
| Code | `src/lib/nav.ts`, `src/pages/index.astro`, `src/pages/projects/` (deleted), `src/components/ProjectCard.astro` (deleted) | No Projects in navigation, on the home page, or at any URL |
| Code | `src/lib/projects.ts` (deleted), `src/content.config.ts`, `src/content/schemas.ts`, `src/content/projects/` (deleted) | Projects collection, schema and helpers removed with their only consumers |
| Code | `src/data/profile.ts`, `tests/unit/profile.test.ts` | `certifications` becomes CCARF (2026), CCARP (2026), asserted by a new unit test |
| Test | `tests/unit/projects.test.ts` (deleted), `tests/unit/content-schema.test.ts`, `tests/unit/content-files.test.ts` | Project-schema and projects-lib tests removed; content-file naming test covers `blog` only |
| Plan | EPIC-03-projects | All stories closed; epic goal superseded by this CR |
| Decision | OQ-01 | Withdrawn — superseded by this CR (no projects will be listed) |
| Stack | — | No pack changes |
| Operations | — | Lite tier: no runbook/SLOs |
| Gate | — | Lite tier: no G1–G4 sign-off records to reopen; no `docs/CHANGELOG.md` at this tier |

## Decision

Approved by the owner in the request itself (2026-12-13): Projects is removed from the public site
entirely (not merely hidden), and the certifications shown are CCARF and CCARP, passed in 2026.
No expansion of the two acronyms is recorded — the owner supplied the names as-is.
