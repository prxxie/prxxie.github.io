---
id: EPIC-01-about
code: ABOUT
title: About and portfolio
---

# EPIC-01 — About and portfolio

The owner's professional profile, transcribed from the CV, for recruiters and prospective clients. Shipped first, by
the owner's priority.

## Goal

A recruiter landing on `/` sees who the owner is in one screen and reaches the full experience timeline on `/about`.

## Stories

Generated from story frontmatter — run `node .agents/scripts/verify-docs.mjs --fix`; do not edit by hand.

<!-- cpt:epic-stories -->
| Id | Title | Priority | Size | Status | Depends on | AC |
|---|---|---|---|---|---|---|
| [US-ABOUT-001](US-ABOUT-001-about-page-timeline.md) | Show my profile, skills and experience timeline on the about page | P1 | M | ready | US-FND-003 | 0/7 |
| [US-ABOUT-002](US-ABOUT-002-home-intro.md) | Introduce me on the home page | P1 | S | ready | US-ABOUT-001 | 0/3 |
<!-- /cpt:epic-stories -->

## Out of scope

- Downloadable CV PDF, LinkedIn link, phone number — excluded in the brief.
