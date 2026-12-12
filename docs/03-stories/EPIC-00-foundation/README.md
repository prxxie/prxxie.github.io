---
id: EPIC-00-foundation
code: FND
title: Foundation
---

# EPIC-00 — Foundation

The Astro project, its checks, the GitHub Pages deployment and the layout every page shares. Nothing here is visible
content yet; everything after it builds on it.

## Goal

A push to `main` builds, checks and deploys `https://prxxie.github.io`, and every page gets the same header, footer, SEO
head, light/dark theme and a 404 page.

## Stories

Generated from story frontmatter — run `node .agents/scripts/verify-docs.mjs --fix`; do not edit by hand.

<!-- cpt:epic-stories -->
| Id | Title | Priority | Size | Status | Depends on | AC |
|---|---|---|---|---|---|---|
| [US-FND-001](US-FND-001-scaffold-astro-project.md) | Scaffold the Astro project with its build, test, typecheck and link checks | P0 | M | done | — | 7/7 |
| [US-FND-002](US-FND-002-deploy-to-github-pages.md) | Deploy the site to GitHub Pages on every push to main | P0 | S | in-progress | US-FND-001 | 1/3 |
| [US-FND-003](US-FND-003-shared-layout-seo-theme.md) | Give every page the shared layout, SEO head, light and dark theme, and a 404 page | P0 | M | ready | US-FND-001 | 0/8 |
<!-- /cpt:epic-stories -->

## Out of scope

- Visual design decisions — `cpt-design` writes `docs/02-reference/design-system.md` and the tokens before US-FND-003.
- Sitemap, robots and analytics — EPIC-04-discoverability.
