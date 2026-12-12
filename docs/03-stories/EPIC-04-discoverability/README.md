---
id: EPIC-04-discoverability
code: SEO
title: Discoverability and quality
---

# EPIC-04 — Discoverability and quality

Make the site findable by search engines, measurable by page views, and prove the Lighthouse targets.

## Goal

Search engines get a sitemap and robots file, the owner sees page views in Cloudflare Web Analytics, and the home page
meets Lighthouse ≥ 90 in all four categories.

## Stories

Generated from story frontmatter — run `node .agents/scripts/verify-docs.mjs --fix`; do not edit by hand.

<!-- cpt:epic-stories -->
| Id | Title | Priority | Size | Status | Depends on | AC |
|---|---|---|---|---|---|---|
| [US-SEO-001](US-SEO-001-sitemap-and-robots.md) | Let search engines find every page through a sitemap and robots file | P2 | S | ready | US-FND-003 | 0/3 |
| [US-SEO-002](US-SEO-002-web-analytics.md) | Count page views with Cloudflare Web Analytics in production | P2 | S | ready | US-FND-002, US-FND-003 | 0/5 |
| [US-SEO-003](US-SEO-003-lighthouse-targets.md) | Meet the Lighthouse, compatibility and console targets across the site | P2 | S | ready | US-BLOG-003, US-BLOG-004, US-BLOG-005, US-PROJ-002, US-SEO-001, US-SEO-002 | 0/5 |
<!-- /cpt:epic-stories -->

## Out of scope

- Google Analytics or any cookie-based tracking — ADR-0003.
- Custom domain — later change request (ADR-0002).
