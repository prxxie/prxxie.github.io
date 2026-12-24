---
id: US-PROJ-003
title: List Tomas Edu, a project without a public repo
epic: EPIC-03-projects
status: done
priority: P1
size: S
depends_on: [US-PROJ-002]
open_questions: []
accepted_assumptions: [OQ-02]
refs: [01-overview/architecture.md#content-contracts]
---

# US-PROJ-003 — List Tomas Edu, a project without a public repo

## 1. Story

**As a** visitor
**I want** to open the owner's live project Tomas Edu from the site
**so that** I can try what he builds, without meeting a dead repo link.

## 2. Context

The owner asked for Tomas Edu in the showcase [user]. Its code is not public, and `repoUrl` was required, so the card would
link to a 404. `repoUrl` becomes optional.

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `projectSchema` | It parses a project with no `repoUrl` | It succeeds; a present but invalid `repoUrl` still fails | [x] |
| AC2 | A project with no `repoUrl` | `dist/projects/index.html` is read | Its card has a "Live demo" link and no "View repo" link | [x] |
| AC3 | `src/content/projects/tomas-edu.md` with `featured: true` | `pnpm build` runs | The card shows on `/projects/` and under "Featured projects" on `/`, linking to `https://tomas-edu.pages.dev` | [x] |

## 4. Contract

`repoUrl` optional: [architecture.md § Project](../../01-overview/architecture.md#content-contracts).

## 5. Rules and edge cases

- A project without a public repo omits `repoUrl`; never point it at a private repo or a placeholder.

## 6. Implementation notes

- Render the repo link in `ProjectCard.astro` only when `repoUrl` exists.

## 7. Out of scope

- Screenshots or detail pages for projects.

## 8. Test notes

Unit: `tests/unit/content-schema.test.ts` (AC1). AC2, AC3 by building and reading `dist/`.

Red: tests/unit/content-schema.test.ts::accepts a project without a public repo — failed before `repoUrl` became optional; green after (56 passed).

## 9. Open questions

None.
