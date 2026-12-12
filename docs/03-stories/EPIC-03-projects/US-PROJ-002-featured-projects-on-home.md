---
id: US-PROJ-002
title: Show featured projects on the home page
epic: EPIC-03-projects
status: done
priority: P2
size: S
depends_on: [US-PROJ-001, US-ABOUT-002]
open_questions: []
accepted_assumptions: [OQ-02]
refs: [01-overview/architecture.md#routes]
---

# US-PROJ-002 — Show featured projects on the home page

## 1. Story

**As a** recruiter or client on the home page
**I want** to see the owner's best personal projects
**so that** I can try one without hunting for it.

## 2. Context

Adds a "Featured projects" block to `/`, after the intro (and after "Latest posts" when US-BLOG-005 is done).

| Topic | Reference |
|-------|-----------|
| `/` route | [architecture.md § Routes](../../01-overview/architecture.md#routes) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `featuredProjects(projects, n)` in `src/lib/projects.ts` | Called with 4 featured and 2 non-featured projects and `n = 3` | Returns 3 featured projects by name A→Z; with no featured projects returns `[]` | [x] |
| AC2 | Four featured projects | `dist/index.html` is read | A "Featured projects" section shows 3 cards (same card as `/projects/`) and an "All projects" link to `/projects/` | [x] |
| AC3 | No featured project | `dist/index.html` is read | No "Featured projects" section exists | [x] |

## 4. Contract

No new data; reuses the project card from US-PROJ-001.

## 5. Rules and edge cases

- Maximum 3 [assumption: OQ-02].

## 6. Implementation notes

- Reuse the card component; do not duplicate markup.

## 7. Out of scope

- Ranking other than `featured` + name.

## 8. Test notes

Unit: `tests/unit/projects.test.ts` (AC1). AC2, AC3 by building fixtures and reading `dist/`.

Red: tests/unit/projects.test.ts::featuredProjects failed before implementation (TypeError: featuredProjects is not a function). Green after (52 passed). Card markup extracted to src/components/ProjectCard.astro per §6 and reused by /projects/ (heading h2) and home (heading h3).

## 9. Open questions

OQ-02 accepted as assumption: up to 3. A different answer changes `n` in AC1 and AC2.
