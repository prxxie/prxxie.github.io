---
id: US-FND-001
title: Scaffold the Astro project with its build, test, typecheck and link checks
epic: EPIC-00-foundation
status: done
priority: P0
size: M
depends_on: []
open_questions: []
accepted_assumptions: []
refs: [01-overview/architecture.md#source-layout, 04-decisions/adr/ADR-0001-astro-static-site.md]
---

# US-FND-001 — Scaffold the Astro project with its build, test, typecheck and link checks

## 1. Story

**As the** owner
**I want** a working Astro project whose build, typecheck, tests and link check run from one command each
**so that** every later story is built and verified the same way.

## 2. Context

First story; nothing exists in the repository but `docs/` and `.agents/`. Stack and allowed dependencies are fixed by
ADR-0001; the layout by [architecture.md § Source layout](../../01-overview/architecture.md#source-layout). Covers
NFR-08 (link half; the schema half is US-BLOG-001).

| Topic | Reference |
|-------|-----------|
| Stack, dependencies | [ADR-0001](../../04-decisions/adr/ADR-0001-astro-static-site.md) |
| Source layout, configuration | [architecture.md](../../01-overview/architecture.md#configuration) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | A clean checkout with Node 24 and pnpm 10 | `pnpm install && pnpm build` runs | Both exit 0 and `dist/index.html` exists | [x] |
| AC2 | The scaffolded project | `pnpm check` runs | It exits 0 and reports 0 errors | [x] |
| AC3 | The scaffolded project | `pnpm test` runs | Vitest runs at least one test file under `tests/unit/` and exits 0 | [x] |
| AC4 | A fixture `dist` directory where a page links to `/missing/` | `node scripts/check-links.mjs <dir>` runs | It exits non-zero and prints the page's file path and `/missing/` | [x] |
| AC5 | A fixture `dist` directory where every internal link resolves (incl. `/about/` → `about/index.html`, `/rss.xml`, `/#top`) | `node scripts/check-links.mjs <dir>` runs | It exits 0; external `https://` links are not checked | [x] |
| AC6 | The repository | `package.json`, `.nvmrc`, `astro.config.mjs`, `tsconfig.json` are read | `packageManager` is `pnpm@10.x`; `.nvmrc` is `24`; `site` is `https://prxxie.github.io`; tsconfig extends `astro/tsconfigs/strict`; dependencies are a subset of ADR-0001's list; `pnpm-lock.yaml` is committed | [x] |
| AC7 | AGENTS.md § PROJECT | The story is finished | Every command listed there was run successfully in this story and no `(planned — …)` marker remains | [x] |

## 4. Contract

`package.json` scripts:

| Script | Command | Purpose |
|--------|---------|---------|
| `dev` | `astro dev` | Dev server on `http://localhost:4321` |
| `build` | `astro build` | Static build into `dist/` |
| `preview` | `astro preview` | Serve `dist/` locally |
| `check` | `astro check` | Typecheck `.astro` and `.ts` |
| `test` | `vitest run` | Unit tests in `tests/unit/` |
| `check:links` | `node scripts/check-links.mjs dist` | Internal link check of the build |

`scripts/check-links.mjs <dir>`: scans every `.html` file in `<dir>` for `href` and `src` values starting with a single
`/`; strips `#fragment` and `?query`; a link resolves when `<dir><path>` is a file, or `<dir><path>/index.html` exists,
or `<dir><path>.html` exists. Output: one line `<file>: <link>` per broken link; exit 1 if any, else 0.

## 5. Rules and edge cases

- `/#top` (fragment on an existing page) resolves; `//cdn.example` (protocol-relative) is external and ignored.
- A temporary `src/pages/index.astro` with a single heading is enough for AC1; US-FND-003 replaces it.

## 6. Implementation notes

- `pnpm create astro@latest` with the minimal template, then trim to the layout in architecture.md.
- Export the link checker's core as a function so `tests/unit/check-links.test.ts` drives it on temp fixture dirs.

## 7. Out of scope

- Deployment workflow — US-FND-002. Layout, theme, SEO head — US-FND-003.

## 8. Test notes

Unit: `tests/unit/check-links.test.ts` (AC4, AC5) with fixtures written to a temp dir. AC1–AC3, AC6, AC7 are command
runs recorded in the review.

Red: tests/unit/check-links.test.ts::findBrokenLinks failed before implementation — 1 failed suite,
`Cannot find module '../../scripts/check-links.mjs'`; green after implementing the script (5 passed).

`astro check` typechecks `src/` only (tsconfig excludes `tests/`): `@types/node` is outside ADR-0001's
dependency list, so the Vitest tests run untypechecked.

## 9. Open questions

None.
