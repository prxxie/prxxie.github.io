# Project overview — homepage

## Purpose

Pham Thanh Chung's personal homepage at `https://prxxie.github.io`: one public place where recruiters, prospective
freelance clients and technical readers see his experience, read his blog, and find his personal projects. Today he has
no web presence of his own [user]. The site is static, built from files in this repository, and costs nothing to run
([ADR-0001](../04-decisions/adr/ADR-0001-astro-static-site.md), [ADR-0002](../04-decisions/adr/ADR-0002-hosting-and-urls.md)).

## Users and actors

| Actor | Goal on the site | Main pages |
|-------|------------------|------------|
| Recruiter / hiring manager | Judge experience and skills fast; find a contact | `/`, `/about` |
| Prospective freelance / consulting client | See relevant work; get in touch | `/about`, `/projects` |
| Technical reader | Read posts; browse by tag; subscribe | `/blog`, `/blog/<slug>`, `/blog/tags/<tag>`, `/rss.xml` |
| Project visitor | Open a project's live demo and its repo | `/projects` |
| Owner | Publish posts and projects by committing Markdown and pushing to `main` | repository, GitHub Actions |
| GitHub Actions | Build and deploy on push | `.github/workflows/deploy.yml` |

Nobody signs in; every page is public and read-only [inferred].

## Goals and success measures

| Goal | Measure | Target | When |
|------|---------|--------|------|
| Keep the site alive with content | Published (non-draft) posts in `src/content/blog/` | ≥ 6 | 3 months after launch [user] |
| Showcase personal projects | Entries in `src/content/projects/` with a working live URL | ≥ 2 | 3 months after launch [user] |
| Know whether anyone visits | Page views in Cloudflare Web Analytics | observed, no target | continuous [user] |

## In scope (first release)

Delivery order: home, about and timeline first, then blog, then projects [user].

| Area | Capability |
|------|------------|
| Foundation | Astro project, base layout, design tokens, deploy to GitHub Pages on push to `main` |
| Home | Short intro, 3 newest posts, up to 3 featured projects [assumption: OQ-02] |
| About / portfolio | Profile, skills, certifications (CCARF, CCARP — 2026 [user] via CR-2026-12-13-remove-projects-certifications), languages — from the CV [spec: CV_Pham_Thanh_Chung_TechLead_V3_2Pages.pdf] except certifications; Experience and Education sections removed by their 2026-12-13 CRs |
| Blog | Markdown posts, post list, post page, tag pages, RSS feed |
| Projects | One card per personal project: name, description, stack, live link, repo link; empty state when none [assumption: OQ-01] |
| Contact | `mailto:it.chungpt1291@gmail.com`, `https://github.com/prxxie` and `https://www.linkedin.com/in/prxxie` in the footer and on `/about` [user, 2026-12-23] |
| SEO | Title, description, canonical, Open Graph per page; sitemap; `robots.txt` |
| Analytics | Cloudflare Web Analytics beacon in production ([ADR-0003](../04-decisions/adr/ADR-0003-cloudflare-web-analytics.md)) |
| Theme | Light and dark mode [inferred] |

## Out of scope (first release)

| Item | Why |
|------|-----|
| Comments, newsletter, contact form | Need a backend; owner excluded comments and newsletter [user] |
| Admin page / CMS | Posts are Markdown in git [user] |
| Site-wide search | Excluded by the owner [user] |
| Downloadable CV PDF | Not selected by the owner [user] |
| LinkedIn link | Owner chose not to show it [user] |
| Phone number | Privacy — not published [inferred] |
| Vietnamese UI or bilingual content | English only for now [inferred] |
| Project detail pages | The project's repo README is its detail page [user] |
| Building or hosting the personal projects | Each project has its own repo and deployment ([ADR-0002](../04-decisions/adr/ADR-0002-hosting-and-urls.md)) |
| Custom domain | Zero budget for now; a later change request [user] |

## Constraints

| Constraint | Value |
|------------|-------|
| Deadline | None [user] |
| Team | Owner alone [inferred] |
| Budget | Zero — free tiers only [user] |
| Hosting | GitHub Pages for the homepage [user] |
| Stack | Astro 7 static, TypeScript, pnpm, Node 24 ([ADR-0001](../04-decisions/adr/ADR-0001-astro-static-site.md)) |
| Compliance | No personal data collected; contact data limited to email and GitHub [inferred] |

## Key numbers

| Item | Count |
|------|-------|
| Routes | 8 (`/`, `/about`, `/blog`, `/blog/<slug>`, `/blog/tags/<tag>`, `/projects`, `/rss.xml`, `/404`) plus generated `sitemap-index.xml` |
| Content types | 3 (Profile, Post, Project) |
| External services | 3 (GitHub Pages, GitHub Actions, Cloudflare Web Analytics) |
| Personal projects at launch | 0 [assumption: OQ-01] |
