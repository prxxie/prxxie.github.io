# Architecture — homepage

Lite tier: this file also carries the glossary, the non-functional requirements and the main contracts (routes, content
schemas, configuration). Decisions: [ADR-0001](../04-decisions/adr/ADR-0001-astro-static-site.md) (stack),
[ADR-0002](../04-decisions/adr/ADR-0002-hosting-and-urls.md) (hosting and URLs),
[ADR-0003](../04-decisions/adr/ADR-0003-cloudflare-web-analytics.md) (analytics).

## Context

```mermaid
flowchart LR
  owner([Owner]) -- "commit Markdown, git push main" --> repo[(GitHub repo<br/>prxxie/prxxie.github.io)]
  repo -- "push triggers" --> gha[GitHub Actions<br/>build + deploy]
  gha -- "upload dist/" --> ghp[GitHub Pages<br/>https://prxxie.github.io]
  visitor([Visitor: recruiter, client, reader]) -- "HTTPS GET" --> ghp
  visitor -- "beacon" --> cfwa[Cloudflare Web Analytics]
  visitor -- "card links" --> proj[Personal projects<br/>any https URL]
  reader([RSS reader]) -- "GET /rss.xml" --> ghp
```

| Element | Kind | Role |
|---------|------|------|
| Owner | person | Writes content and code; the only publisher |
| GitHub repo `prxxie/prxxie.github.io` | external (GitHub) | Source of truth for code and content |
| GitHub Actions | external (GitHub) | Builds with `withastro/action@v6`, deploys with `actions/deploy-pages@v5` |
| GitHub Pages | external (GitHub) | Serves the static `dist/` at `https://prxxie.github.io` |
| Cloudflare Web Analytics | external (Cloudflare) | Receives page-view beacons; dashboard for the owner |
| Personal projects | external (each its own repo and host) | Targets of the project cards' links; not built here |
| Visitor / RSS reader | person / client | Read-only consumers |

## Components

Everything is one deployable: the static site produced by `pnpm build`.

| Component | Path | Responsibility | Owns |
|-----------|------|----------------|------|
| Site config | `astro.config.mjs` | `site` URL, integrations (`@astrojs/sitemap`), static output | The single base URL |
| Content schemas | `src/content.config.ts` | Define and validate the `blog` and `projects` collections | Post and Project shapes |
| Content | `src/content/blog/*.md`, `src/content/projects/*.md` | The posts and project entries | Post and Project data |
| Profile data | `src/data/profile.ts` | Typed portfolio data transcribed from the CV | Profile, Experience |
| Content helpers | `src/lib/` | Pure functions: published-post filter, sort, tag index, date format, featured selection | Ordering and filtering rules |
| Layouts and components | `src/layouts/`, `src/components/` | Base layout (head meta, header, footer, theme), cards | Page chrome, SEO tags |
| Pages | `src/pages/` | One file per route (see [Routes](#routes)) | URL structure |
| Feed | `src/pages/rss.xml.ts` | RSS 2.0 feed of published posts via `@astrojs/rss` | Feed format |
| Styles | `src/styles/` | Design tokens and global CSS from `cpt-design` | Visual language |
| Link checker | `scripts/check-links.mjs` | Fails when an internal link in `dist/` points at no file | — |
| Deploy workflow | `.github/workflows/deploy.yml` | Build on push to `main`, deploy to Pages | Release path |

## Key flows

### 1. Publish a post

```mermaid
sequenceDiagram
  actor O as Owner
  participant R as GitHub repo
  participant A as GitHub Actions
  participant P as GitHub Pages
  O->>R: add src/content/blog/<slug>.md (draft: false), push main
  R->>A: push event
  A->>A: pnpm install (lockfile), astro build — schema validation
  alt frontmatter invalid
    A-->>O: build fails, workflow red; previous site stays live
  else valid
    A->>P: deploy dist/
    P-->>O: /blog/<slug>, /blog, /, tag pages, /rss.xml, sitemap updated
  end
```

### 2. Visitor reads the site

1. Browser requests a route from GitHub Pages; static HTML and CSS return.
2. The page renders without JavaScript; only the theme toggle and the analytics beacon run scripts.
3. In production builds with `PUBLIC_CF_BEACON_TOKEN` set, the beacon reports one page view to Cloudflare. If blocked,
   nothing else changes ([ADR-0003](../04-decisions/adr/ADR-0003-cloudflare-web-analytics.md)).
4. An unknown path gets GitHub Pages' `404.html`, which is the site's `/404` page.

### 3. Add a personal project

1. The project is deployed from its own repo (Cloudflare Pages or Workers — outside this repo).
2. Owner adds `src/content/projects/<slug>.md` with its `liveUrl` (and `repoUrl` when the code is public), pushes `main`.
3. Flow 1 builds and deploys; the card appears on `/projects` (and on `/` when `featured: true`).

## Routes

What each page shows, its unhappy states, and the stories that ship it.

Final header order: Home, About, Blog, Projects; each entry is added by the story that ships its page.

| Route | Source file | Shows | Empty / error state | Oracle | Story |
|-------|-------------|-------|---------------------|--------|-------|
| `/` | `src/pages/index.astro` | Name, title, one-paragraph intro, links to `/about`; 3 newest published posts; up to 3 featured projects [assumption: OQ-02] | No published posts → posts block hidden; no featured project → projects block hidden | `tests/unit/posts.test.ts`, `tests/unit/projects.test.ts`; browser-verify pass | US-ABOUT-002, US-BLOG-005, US-PROJ-002 |
| `/about` | `src/pages/about.astro` | Profile summary, skills by group, certifications, languages, contact links (Experience and Education sections removed by their 2026-12-13 CRs) | — (data is static and required by type) | `pnpm check` (types); browser-verify pass | US-ABOUT-001, US-ABOUT-003, US-ABOUT-004 |
| `/blog` | `src/pages/blog/index.astro` | Every published post, newest first: title, date, description, tags [assumption: OQ-02] | No published posts → "No posts yet." | `tests/unit/posts.test.ts` | US-BLOG-002 |
| `/blog/<slug>` | `src/pages/blog/[slug].astro` | Title, publish date, updated date if set, tags (linked), rendered Markdown | Draft post → page not generated in production (404) | `tests/unit/posts.test.ts`; `pnpm check:links` | US-BLOG-001 |
| `/blog/tags/<tag>` | `src/pages/blog/tags/[tag].astro` | Posts carrying the tag, newest first | Tag used only by drafts → page not generated (404) | `tests/unit/tags.test.ts` | US-BLOG-003 |
| `/projects` | `src/pages/projects.astro` | One card per project: name, description, stack tags, "Live" link, "Code" link when the repo is public; featured first, then name A→Z [assumption: OQ-02] | No projects → "Projects are on the way." [assumption: OQ-01] | `tests/unit/projects.test.ts` | US-PROJ-001 |
| `/rss.xml` | `src/pages/rss.xml.ts` | RSS of published posts: title, description, pubDate, absolute link | No posts → valid feed with zero items | `tests/unit/rss.test.ts` | US-BLOG-004 |
| `/404` | `src/pages/404.astro` | "Page not found", the header nav and a link to `/` | — | browser-verify pass | US-FND-003 |
| `/sitemap-index.xml` | generated by `@astrojs/sitemap` | Every generated page except `/404` | — | `pnpm build` output inspected | US-SEO-001 |

Every page: `<html lang="en">`, `<title>`, meta description, canonical URL, Open Graph `og:title`, `og:description`,
`og:url`, `og:type`; header navigation (Home, About, Blog, Projects); footer with contact links and RSS link.

## Content contracts

Validated at build time by `src/content.config.ts`; a violation fails `pnpm build` (flow 1). The entry `id` is the file
name without extension and is the URL slug. Field names and required/optional come from the brief (§ 7); the length
limits, kebab-case rules and the `https://`-only rule are cpt-docs defaults [inferred]; ordering and counts rest on
[assumption: OQ-02].

### Post — collection `blog`

| Field | Type | Required | Rule | Oracle |
|-------|------|----------|------|--------|
| `id` (file name) | string | yes | kebab-case `^[a-z0-9]+(-[a-z0-9]+)*$`; unique | `tests/unit/content-schema.test.ts` |
| `title` | string | yes | 1–120 chars | `tests/unit/content-schema.test.ts` |
| `description` | string | yes | 1–200 chars; used as meta description and RSS description | `tests/unit/content-schema.test.ts` |
| `pubDate` | date | yes | `YYYY-MM-DD` | `tests/unit/content-schema.test.ts` |
| `updatedDate` | date | no | ≥ `pubDate` | `tests/unit/content-schema.test.ts` |
| `tags` | string[] | no (default `[]`) | each kebab-case, no duplicates | `tests/unit/content-schema.test.ts` |
| `draft` | boolean | no (default `false`) | `true` → excluded from production pages, tags, RSS and sitemap | `tests/unit/posts.test.ts` |
| body | Markdown | yes | rendered on `/blog/<slug>` | browser-verify pass |

**Published post** = `draft !== true`. In `pnpm dev`, drafts are listed too [assumption: OQ-02]. Order: `pubDate`
descending, ties by `title` ascending.

### Project — collection `projects`

| Field | Type | Required | Rule | Oracle |
|-------|------|----------|------|--------|
| `id` (file name) | string | yes | kebab-case; unique; used as the card's HTML `id` | `tests/unit/content-schema.test.ts` |
| `name` | string | yes | 1–60 chars | `tests/unit/content-schema.test.ts` |
| `description` | string | yes | 1–160 chars, one line | `tests/unit/content-schema.test.ts` |
| `stack` | string[] | yes | ≥ 1 item | `tests/unit/content-schema.test.ts` |
| `liveUrl` | URL | yes | absolute, `https://` only; any host ([ADR-0002](../04-decisions/adr/ADR-0002-hosting-and-urls.md)) | `tests/unit/content-schema.test.ts` |
| `repoUrl` | URL | no | absolute, `https://` only; omitted when the code is not public, the card then shows no repo link | `tests/unit/content-schema.test.ts` |
| `featured` | boolean | no (default `false`) | featured projects appear on `/` (max 3) and first on `/projects` | `tests/unit/projects.test.ts` |
| body | Markdown | no | unused in the first release | — |

### Profile — `src/data/profile.ts`

Typed constant transcribed from the CV [spec: CV_Pham_Thanh_Chung_TechLead_V3_2Pages.pdf#p1-2]. The type makes every
field below required unless marked optional.

| Field | Type | Value source | Oracle |
|-------|------|--------------|--------|
| `name` | string | "Pham Thanh Chung" (CV p1) | `pnpm check` |
| `title` | string | "Technical Lead \| Senior Backend Architect" (CV p1) | `pnpm check` |
| `summary` | string | CV p1 Executive Summary | `pnpm check` |
| `location` | string | "Ha Noi, Vietnam" (CV p1) | `pnpm check` |
| `email` | string | `it.chungpt1291@gmail.com` [user] | `pnpm check` |
| `githubUrl` | string | `https://github.com/prxxie` [user] | `pnpm check` |
| `linkedinUrl` | string | `https://www.linkedin.com/in/prxxie` [user, 2026-12-23] | `pnpm check` |
| `skills` | `{ group, items[] }[]` | 4 groups: Languages & Frameworks; Database & Storage; Architecture & Messaging; Infrastructure & DevOps (CV p1) | `pnpm check` |
| `experience` | `{ company, role, start, end, projects[] }[]` | 4 employers, newest first; `start`/`end` as `YYYY-MM`, `end: null` = present (CV p1-2) | `tests/unit/profile.test.ts` (order, dates) |
| `experience[].projects` | `{ name, context, highlights[] }[]` | SK Cloudz MCMP, OMSS, iProfile, ITSM (Enel), Kireilign, TVOD2 (CV p2) | `pnpm check` |
| `education` | `{ school, degree, start, end }` | Hanoi University of Business and Technology, BIT, 2009–2013 (CV p2) | `pnpm check` |
| `certifications` | `{ name, year }[]` | CCARF (2026), CCARP (2026) [user, CR-2026-12-13-remove-projects-certifications] | `tests/unit/profile.test.ts` |
| `languages` | `{ name, level }[]` | English — Professional Working; Vietnamese — Native (CV p2) | `pnpm check` |

No phone number field exists; the phone number from the CV must never appear in `dist/` (NFR-06).

## Configuration

| Name | Where | Required | Example | Purpose |
|------|-------|----------|---------|---------|
| `site` | `astro.config.mjs` | yes | `https://prxxie.github.io` | Base for canonical, Open Graph, sitemap and RSS URLs; the only place the domain is written |
| `PUBLIC_CF_BEACON_TOKEN` | GitHub repo **variable**, passed via workflow `env:` | no | `0123abcd…` (public) | Cloudflare Web Analytics site token; unset → no beacon |

No secrets exist in this project. Deploy auth is the workflow's OIDC token (`id-token: write`).

## Cross-cutting

- **Auth**: none; publishing rights = push rights on the GitHub repo.
- **Errors**: content errors are caught at build time by the schemas; unknown URLs get `/404`. No runtime errors to
  handle beyond the browser.
- **Logging**: build logs in GitHub Actions; no runtime logs. Page views in Cloudflare Web Analytics.
- **Configuration**: see [Configuration](#configuration); no `.env` file is needed for local work.
- **i18n**: English only, `lang="en"`, dates in `en-GB` [assumption: OQ-02].
- **Theme**: follows `prefers-color-scheme`; a toggle overrides it and is remembered in `localStorage` [inferred].
  Tokens and colours come from `cpt-design`.
- **Client JavaScript**: only the theme toggle and the analytics beacon.

## Source layout

```
.github/workflows/deploy.yml   build + deploy to GitHub Pages on push to main
.nvmrc                         24
astro.config.mjs               site URL, integrations
package.json                   scripts, packageManager (pnpm 10)
pnpm-lock.yaml                 committed; the deploy action needs it
public/                        favicon, robots.txt (points to /sitemap-index.xml)
scripts/check-links.mjs        internal link checker over dist/
src/content.config.ts          blog + projects schemas
src/content/blog/              one .md per post
src/content/projects/          one .md per personal project
src/data/profile.ts            portfolio data from the CV
src/lib/                       pure helpers (posts, tags, projects, dates)
src/layouts/                   BaseLayout (head, header, footer)
src/components/                cards, analytics beacon
src/pages/                     routes (see Routes)
src/styles/                    tokens.css, global.css
tests/unit/                    Vitest tests for src/lib and schemas
```

## Glossary

| Term | Meaning | Code name |
|------|---------|-----------|
| Post | A blog article written in Markdown | collection `blog`, `CollectionEntry<'blog'>` |
| Published post | A post with `draft` not `true` | `isPublished(post)` in `src/lib/posts.ts` |
| Draft | A post hidden from production | `draft: true` |
| Tag | Lower-case kebab-case label on a post; has its own page | `tags` |
| Project | A personal project card linking to a separate deployment | collection `projects` |
| Featured project | A project shown on the home page | `featured: true` |
| Profile | Portfolio data from the CV | `profile` in `src/data/profile.ts` |
| Experience | One employer period in the timeline | `profile.experience[]` |
| Work project | A client project inside an experience entry (not a personal project) | `profile.experience[].projects[]` |
| Slug | URL segment of a post; the content file name | entry `id` |
| Site URL | The single base URL of the deployment | `site` in `astro.config.mjs` |
| Beacon token | Public Cloudflare Web Analytics token | `PUBLIC_CF_BEACON_TOKEN` |

## Nonfunctional requirements

| Id | Area | Requirement | How it is measured |
|----|------|-------------|--------------------|
| NFR-01 | Performance | Lighthouse Performance ≥ 90 on `/`, mobile emulation | Lighthouse on `pnpm preview` during the review browser pass |
| NFR-02 | Accessibility | WCAG 2.2 AA; Lighthouse Accessibility ≥ 90 on `/`; every page keyboard-navigable with visible focus | browser-verify pass (accessibility snapshot, `lighthouse_audit`) |
| NFR-03 | Best practices | Lighthouse Best Practices ≥ 90 on `/`; no console errors on any route | browser-verify pass |
| NFR-04 | SEO | Lighthouse SEO ≥ 90 on `/`; every page has title, meta description, canonical, Open Graph tags; sitemap and `robots.txt` present | browser-verify pass; inspection of `dist/` in the SEO story |
| NFR-05 | Compatibility | Last 2 versions of Chrome, Firefox, Safari, Edge; no horizontal scroll from 360 px to 1440 px width | browser-verify pass at phone and desktop widths |
| NFR-06 | Privacy | Site sets no cookies (the analytics beacon uses none [source: https://developers.cloudflare.com/web-analytics/data-metrics/core-web-vitals/ — accessed 2026-12-12]); phone number never appears in `dist/`; contact limited to email and GitHub | `grep -rE "989 ?617 ?744" dist/` returns nothing; cookie check in browser pass |
| NFR-07 | Availability | Served by GitHub Pages; no SLO. Limits: site ≤ 1 GB, deploy ≤ 10 min, soft 100 GB/month bandwidth [source: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits — accessed 2026-12-12] | `operational` |
| NFR-08 | Build integrity | Invalid content fails the build; no broken internal link in `dist/` | `pnpm build`; `pnpm check:links` |
| NFR-09 | Localization | English UI, `<html lang="en">` on every page | browser-verify pass |
