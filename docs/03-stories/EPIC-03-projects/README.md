---
id: EPIC-03-projects
code: PROJ
title: Personal projects
---

# EPIC-03 — Personal projects

The index of the owner's personal projects, each deployed elsewhere (Cloudflare Pages or Workers) and linked by URL.

## Goal

A visitor sees every personal project as a card with its live and code links, and the featured ones on the home page.

## Stories

Generated from story frontmatter — run `node .agents/scripts/verify-docs.mjs --fix`; do not edit by hand.

<!-- cpt:epic-stories -->
| Id | Title | Priority | Size | Status | Depends on | AC |
|---|---|---|---|---|---|---|
| [US-PROJ-001](US-PROJ-001-projects-page.md) | Browse my personal projects at /projects | P1 | M | done | US-FND-003 | 7/7 |
| [US-PROJ-002](US-PROJ-002-featured-projects-on-home.md) | Show featured projects on the home page | P2 | S | done | US-PROJ-001, US-ABOUT-002 | 3/3 |
| [US-PROJ-003](US-PROJ-003-tomas-edu-card.md) | List Tomas Edu, a project without a public repo | P1 | S | done | US-PROJ-002 | 3/3 |
<!-- /cpt:epic-stories -->

## Out of scope

- Building or deploying the projects themselves — each lives in its own repo (ADR-0002).
- Project detail pages — the repo README is the detail page.
