---
id: US-PROJ-001
title: Browse my personal projects at /projects
epic: EPIC-03-projects
status: done
priority: P1
size: M
depends_on: [US-FND-003]
open_questions: []
accepted_assumptions: [OQ-01, OQ-02]
refs: [01-overview/architecture.md#content-contracts, 01-overview/architecture.md#routes, 04-decisions/adr/ADR-0002-hosting-and-urls.md]
---

# US-PROJ-001 — Browse my personal projects at /projects

## 1. Story

**As a** visitor
**I want** a card for each of the owner's personal projects with links to the live demo and the code
**so that** I can try what he builds and read how.

## 2. Context

Introduces the `projects` content collection and the `/projects` page. Projects are deployed elsewhere; the site stores
only their `https` URLs (ADR-0002). No project exists yet, so the page ships with its empty state.

| Topic | Reference |
|-------|-----------|
| Project schema | [architecture.md § Content contracts](../../01-overview/architecture.md#content-contracts) |
| `/projects` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `projectSchema` exported from `src/content/schemas.ts` | It parses `{ name: "N", description: "D", stack: ["Astro"], liveUrl: "https://x.pages.dev", repoUrl: "https://github.com/prxxie/x" }` | It succeeds with `featured: false`; a `*.workers.dev` `liveUrl` also succeeds | [x] |
| AC2 | `projectSchema` | It parses, one at a time: `liveUrl: "http://x.pages.dev"`; `repoUrl: "github.com/x"`; `stack: []`; a 61-char `name`; a 161-char `description` | Each fails | [x] |
| AC3 | `sortProjects(projects)` in `src/lib/projects.ts` | Called with `b` (featured), `a`, `c` (featured) | Returns `b`, `c`, `a` (featured first, then name A→Z within each group) | [x] |
| AC4 | Two project files | `pnpm build` runs and `dist/projects/index.html` is read | Each card has `id="<slug>"`, the name as a heading, the description, the stack as a list, a link "Live" to `liveUrl` and a link "Code" to `repoUrl`, in `sortProjects` order | [x] |
| AC5 | No project files | `pnpm build` runs | `dist/projects/index.html` shows "Projects are on the way." and no cards | [x] |
| AC6 | A project file whose name is not kebab-case | `pnpm test` runs | `tests/unit/content-files.test.ts` fails naming the file | [x] |
| AC7 | `src/lib/nav.ts` | Any page is built | Header nav gains a Projects entry (`/projects/`) as its last item; on `/projects/` that link has `aria-current="page"` | [x] |

## 4. Contract

Project fields: [architecture.md § Project](../../01-overview/architecture.md#content-contracts). Page title
`Projects — Pham Thanh Chung`; description `Personal projects by Pham Thanh Chung` [inferred].

## 5. Rules and edge cases

- Empty state at launch [assumption: OQ-01]; order featured-first then A→Z [assumption: OQ-02].
- "Live" and "Code" link text is followed by visually hidden project name so screen readers hear "Live: <name>".
- `pnpm check:links` ignores the external URLs; a dead project URL is the owner's to fix.

## 6. Implementation notes

- Add `projects` to `src/content.config.ts` with the `glob()` loader over `src/content/projects/*.md`.

## 7. Out of scope

- Project detail pages; featured projects on home — US-PROJ-002.

## 8. Test notes

Unit: `tests/unit/content-schema.test.ts` (AC1, AC2), `tests/unit/projects.test.ts` (AC3),
`tests/unit/content-files.test.ts` (AC6). AC4, AC5, AC7 by building fixtures and reading `dist/`.

Red: tests/unit/content-schema.test.ts::projectSchema cases and tests/unit/projects.test.ts::sortProjects failed before implementation (projectSchema undefined, Cannot find module '../../src/lib/projects'); tests/unit/content-files.test.ts::content-files oracle proven against a temporary 'Bad Name.md' in src/content/projects (failed naming it, fixture removed). Green after (50 passed).

## 9. Open questions

OQ-01 accepted: ships empty; adding the first project is a content commit, not a story. OQ-02 accepted: ordering. A
different answer changes AC3 only.
