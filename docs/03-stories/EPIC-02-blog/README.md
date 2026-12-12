---
id: EPIC-02-blog
code: BLOG
title: Blog
---

# EPIC-02 — Blog

Markdown posts written in the repo, published by pushing to `main`, readable by page, list, tag and RSS.

## Goal

A reader can read any published post, browse all posts and posts by tag, subscribe by RSS, and see the newest posts on
the home page; drafts never reach production.

## Stories

Generated from story frontmatter — run `node .agents/scripts/verify-docs.mjs --fix`; do not edit by hand.

<!-- cpt:epic-stories -->
| Id | Title | Priority | Size | Status | Depends on | AC |
|---|---|---|---|---|---|---|
| [US-BLOG-001](US-BLOG-001-read-a-post.md) | Publish a Markdown post and read it at its own URL | P1 | M | ready | US-FND-003 | 0/8 |
| [US-BLOG-002](US-BLOG-002-blog-list.md) | Browse all published posts at /blog | P1 | S | ready | US-BLOG-001 | 0/4 |
| [US-BLOG-003](US-BLOG-003-tag-pages.md) | Browse posts by tag | P2 | M | ready | US-BLOG-002 | 0/5 |
| [US-BLOG-004](US-BLOG-004-rss-feed.md) | Subscribe to the blog by RSS | P2 | S | ready | US-BLOG-001 | 0/4 |
| [US-BLOG-005](US-BLOG-005-latest-posts-on-home.md) | Show the newest posts on the home page | P2 | S | ready | US-BLOG-002, US-ABOUT-002 | 0/3 |
<!-- /cpt:epic-stories -->

## Out of scope

- Comments, newsletter, search, CMS — excluded in the brief.
- Vietnamese posts and bilingual UI — later change request.
