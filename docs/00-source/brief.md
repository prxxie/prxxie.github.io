---
name: homepage
tier: lite                # lite | standard | full
project_types: [web-app]  # web-app | api-service | mobile-app | cli-tool | library | data-ml | integration | desktop-app
status: confirmed         # draft | confirmed
updated: 2026-12-12
---

# Project brief — homepage

> Written by `cpt-interview`. Source of truth for `cpt-docs` and `cpt-plan`.
> Every fact carries a source tag: `[user]`, `[user: delegated]`, `[spec: <file>#<section>]`, `[inferred]`, or
> `[assumption: OQ-nn]`. A section with nothing to say reads `_not applicable_ — <reason>`.
> CV below = `CV_Pham_Thanh_Chung_TechLead_V3_2Pages.pdf`.

## 1. Problem

Pham Thanh Chung (Technical Lead / Senior Backend Architect, 12+ years [spec: CV#p1]) has no personal web presence
today — no homepage, blog, or project showcase [user]. He needs one public place that serves recruiters, freelance /
consulting clients, and technical readers, and that collects his personal projects [user].

## 2. Users

| User type | Needs to get done | Notes |
|-----------|-------------------|-------|
| Recruiter / hiring manager | Judge experience and skills quickly; find contact details | Purpose "job" [user] |
| Prospective freelance / consulting client | See relevant work and how to get in touch | Purpose "freelance" [user] |
| Technical reader | Read blog posts; follow via RSS | Purpose "personal brand" [user] |
| Visitor exploring projects | Browse personal projects; open the live demo and the repo | Purpose "showcase projects" [user] |
| Owner (Pham Thanh Chung) | Write posts and add projects as Markdown in git; publish by pushing | Sole author [inferred] |

## 3. Goals and success measures

| Goal | Measure | Target |
|------|---------|--------|
| Keep the site alive with content | Blog posts published, counted 3 months after launch [user] | ≥ 6 posts [user] |
| Showcase personal projects | Personal projects live on Cloudflare and listed on `/projects`, 3 months after launch [user] | ≥ 2 projects [user] |
| Know whether anyone visits | Page views in Cloudflare Web Analytics [user] | No target — observed only [inferred] |

## 4. Scope

**In scope (first release)** [user]

- Home / About, built from the CV
- Experience and work projects as a timeline, built from the CV
- Blog: Markdown posts, tags, RSS feed
- Personal projects index: one card per project (description, stack, live link, repo link); each project deployed
  separately on Cloudflare
- Contact: `mailto:it.chungpt1291@gmail.com`, `https://github.com/prxxie` and `https://www.linkedin.com/in/prxxie` [user, 2026-12-23]
- Delivery priority: Home + About + experience timeline first, then blog and projects [user]

**Out of scope (first release)**

- Blog comments [user]
- Newsletter / email subscription [user]
- Admin page / CMS — posts are Markdown files in git [user]
- Site-wide search [user]
- Downloadable CV PDF [user]
- Building the personal projects themselves — each is its own repo and deployment; this project holds only the
  homepage, the project list, and the hosting convention [inferred]
- Publishing the phone number from the CV [inferred]
- Vietnamese UI / bilingual site [inferred]

## 5. Constraints

- **Deadline**: none — "not urgent" [user]
- **Team**: owner alone [inferred]; skills: Node.js, TypeScript, React/NextJS, Docker, AWS, CI/CD
  [spec: CV#p1 Technical Core Competencies]
- **Budget**: zero for now — free tiers only [user]; a custom domain (~10–15 USD/year) may be bought later, so the
  site's base URL must be a single config value [user]
- **Mandated technology**: GitHub Pages for the homepage; Cloudflare free tier for personal projects [user]
- **Compliance**: none beyond keeping personal contact data minimal [inferred]

## 6. Tech stack

| Layer | Choice | Source | Rationale |
|-------|--------|--------|-----------|
| Homepage hosting | GitHub Pages, user site `prxxie.github.io` | [user] | |
| Project hosting | Cloudflare free tier, one deployment per personal project; the homepage stores any `https` live URL, and each project chooses Pages (`<project>.pages.dev`) or Workers (`<name>.<account>.workers.dev`) in its own repo | [user] (revised 2026-12-12 in `cpt-docs`, research § 6 #1) | Cloudflare now recommends Workers for new static sites |
| Content | Markdown files in the repo | [inferred] | No CMS (§ 4) |
| CI/CD | GitHub Actions: build and deploy on push to the default branch | [inferred] | |
| Site framework | Astro (static output) | [user] | Content-first SSG, Markdown/MDX built in, ships no JS by default, React islands possible, official GitHub Pages deploy action |
| Analytics | Cloudflare Web Analytics (JS beacon) | [user] | Free; no personal data, no cookies (research § 5 #15, #15b); no consent banner — owner's choice [inferred from those facts, not a legal assessment] |

**Candidate packs**: browser-verify (screens reviewed in a browser, Lighthouse target § 12) [inferred]. No pack covers
Astro or GitHub Actions — `conventions.md` carries them. A hint for `cpt-pack`, which installs nothing until the stack
ADR justifies it.

## 7. Data

No database: all content is files in the repo, rendered at build time [inferred].

- **Profile** — name, title, summary, location, skills, education, certification, languages [spec: CV#p1-2]. Phone
  number not published [inferred].
- **Experience** — employer, role, period, work projects with highlights: FPT Software (Apr 2021–present; SK Cloudz
  MCMP, OMSS), IFI Solution (Sep 2019–Apr 2021; iProfile, ITSM Enel), Relipa Software (Feb 2018–Aug 2019; Kireilign),
  VNPT Technology (Jun 2013–Feb 2018; TVOD2) [spec: CV#p1-2].
- **Post** — Markdown file: title, slug, publish date, summary, tags, draft flag, body; English [inferred]. Tags are
  derived from posts — no separate entity [inferred]. A draft post is not built into production [inferred].
- **Project** — Markdown/data entry: name, slug, one-line description, stack tags, live URL (any `https`), repo
  URL, featured flag [user: card fields; inferred: slug, featured]. Card only — no detail page; the repo README is the
  detail page [user]. No projects named at interview time [user] [assumption: OQ-01].

## 8. Identity and roles

| Role | Can do | Cannot do |
|------|--------|-----------|
| Visitor | Read every page | Write anything |
| Owner | Change content by committing to the repo | — |

Authentication method: none on the site; publishing is controlled by GitHub repo access [inferred].

## 9. Non-functional requirements

| Area | Requirement | Source |
|------|-------------|--------|
| Performance | Lighthouse ≥ 90 in all four categories on the home page | [inferred] |
| Availability | GitHub Pages / Cloudflare free-tier availability; no SLO | [inferred] |
| Security / privacy | No phone number published; no user data collected | [inferred] |
| Accessibility | WCAG 2.2 AA | [inferred] |
| Localization | English UI and English posts; Vietnamese / bilingual later | [inferred] |
| SEO | Meta tags + Open Graph per page, `sitemap.xml`, RSS | [inferred] |
| Browsers | Responsive; last 2 versions of Chrome, Firefox, Safari, Edge | [inferred] |
| Audit / logging | _not applicable_ — static site, no user actions | [inferred] |

## 10. Integrations

| System | Direction | Purpose | Auth | Docs / sandbox | Owner |
|--------|-----------|---------|------|----------------|-------|
| GitHub Pages | out (deploy) | Hosts the homepage at `https://prxxie.github.io` [user] | GitHub Actions token | docs.github.com/pages | GitHub |
| Cloudflare Pages or Workers | out (link only) | Hosts each personal project; chosen per project [user] | Per project, outside this repo | developers.cloudflare.com/pages, developers.cloudflare.com/workers | Cloudflare |
| Cloudflare Web Analytics | out (beacon) | Page-view analytics [user] | Site token in page (public, not a secret) | developers.cloudflare.com/web-analytics | Cloudflare |

## 11. Environments and deployment

- **Environments**: local dev + production only [inferred]
- **Hosting / distribution**: homepage at `https://prxxie.github.io` (repo `prxxie/prxxie.github.io`); each personal
  project on Cloudflare free tier at any `https` URL (Pages or Workers, chosen per project), linked from the projects
  index [user, revised 2026-12-12]. A custom
  domain with `<project>.<domain>` subdomains can be added later [user]. Subdomains of `prxxie.github.io` are not
  possible (ingest-report § Conflicts #1 — resolved).
- **Code hosting and CI/CD**: GitHub; GitHub Actions [inferred]

## 12. Quality expectations

- **Testing**: build passes; no broken internal links; Lighthouse ≥ 90 in all four categories on the home page
  [inferred]
- **Definition of Done extras**: _not applicable_ — lite tier

## 13. Delivery

_not applicable_ — lite tier, single owner, no reporting. Reporting language: `en` default.

## 14. Type-specific

### web-app

- **W1 pages** [inferred, proposed and accepted]:
  - `/` — short intro, latest posts, featured projects
  - `/about` — profile, experience timeline (from CV), contact links
  - `/blog` — post list, newest first
  - `/blog/<slug>` — post
  - `/blog/tags/<tag>` — posts with that tag
  - `/projects` — personal project cards; empty state while no project is listed
  - `/rss.xml` — blog feed
  - `/404` — not found
  - Footer on every page: contact links
- **W2 designs**: none; `cpt-design` proposes three directions for the owner to choose; light and dark mode
  [inferred]
- **W3 devices**: responsive, last 2 versions of evergreen browsers [inferred]
- **W4 design system**: decided in `cpt-design` [inferred]
- **W5 accessibility**: WCAG 2.2 AA [inferred]
- **W6 localization**: English only [inferred]
- **W7 backend**: none — static site, front-end only [inferred]
- **W8 rendering**: static site generation; SEO needed (public site) [inferred]
- **W9 real-time**: none [inferred]
- **W10 uploads / exports**: none [inferred]
- **W11 notifications**: none; no contact form — `mailto:` link only [inferred]

## 15. Assumptions and open questions

As of the interview only — later questions live in `docs/04-decisions/open-questions.md`.

| Id | Topic | Assumption in use |
|----|-------|-------------------|
| OQ-01 | First personal projects on `/projects` | Ships with an empty state; cards added as projects go live |
