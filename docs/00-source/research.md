# Research report — 2026-12-12

> Written by `cpt-research`. Evidence, not a contract: the brief stays the source of truth, and this report says where
> it and the sources disagree. Facts carry `[source: https://… — accessed YYYY-MM-DD]`, `[source: path#section]`,
> `[inferred]`, or `[assumption: OQ-nn]` — nothing else.

## 1. Questions

| # | Question | Why it matters | Answered |
|---|----------|----------------|----------|
| Q1 | How is a GitHub Pages user site named, served, and limited? | Repo name, URL and size limits fix the deploy design | yes — § 5 #1–#4 |
| Q2 | How does Astro deploy to GitHub Pages, and what config does a user site need? | The CI workflow and `astro.config` are written from it | yes — § 5 #5–#8 |
| Q3 | Which Astro and Node versions are current? | `environment-setup` and the stack ADR pin them | yes — § 5 #9–#10 |
| Q4 | What do sitemap and RSS need from the config? | SEO and RSS are in scope (brief § 9) | yes — § 5 #11–#13 |
| Q5 | Does Cloudflare Web Analytics work on a site not proxied by Cloudflare, and what does it collect? | Analytics is in scope; privacy claim in brief § 6 | yes — § 5 #14–#16 |
| Q6 | What does Cloudflare's free tier give a personal static project, and on which URL? | Project cards link to these URLs (brief § 7, § 11) | yes — § 5 #17–#22 |

## 2. Sources

| # | Source | Type | Accessed | Used for |
|---|--------|------|----------|----------|
| S1 | https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages | official docs | 2026-12-12 | Q1 |
| S2 | https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits | official docs | 2026-12-12 | Q1 |
| S3 | https://docs.astro.build/en/guides/deploy/github/ | official docs | 2026-12-12 | Q2 |
| S4 | https://docs.astro.build/en/install-and-setup/ | official docs | 2026-12-12 | Q3 |
| S5 | https://registry.npmjs.org/astro/latest (and `@astrojs/rss`, `@astrojs/sitemap`) | public registry | 2026-12-12 | Q3, Q4 |
| S6 | https://docs.astro.build/en/guides/integrations-guide/sitemap/ | official docs | 2026-12-12 | Q4 |
| S7 | https://docs.astro.build/en/recipes/rss/ | official docs | 2026-12-12 | Q4 |
| S8 | https://docs.astro.build/en/guides/content-collections/ | official docs | 2026-12-12 | Q4 |
| S9 | https://developers.cloudflare.com/web-analytics/get-started/ | official docs | 2026-12-12 | Q5 |
| S10 | https://developers.cloudflare.com/web-analytics/about/ | official docs | 2026-12-12 | Q5 |
| S11 | https://developers.cloudflare.com/pages/ | official docs | 2026-12-12 | Q6 |
| S12 | https://developers.cloudflare.com/pages/platform/limits/ | official docs | 2026-12-12 | Q6 |
| S13 | https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ | official docs | 2026-12-12 | Q6 |
| S14 | https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ | official docs | 2026-12-12 | Q6 |
| S15 | https://raw.githubusercontent.com/nodejs/Release/main/schedule.json | official schedule | 2026-12-12 | Q3 |
| S16 | https://developers.cloudflare.com/web-analytics/data-metrics/core-web-vitals/ (via the docs search endpoint) | official docs | 2026-12-12 | Q5 |

## 3. Business rules found

_not applicable_ — new project, no existing code; the only supplied file is the owner's CV, already ingested
(`ingest-report.md`).

## 4. Architecture options

The architecture is fixed by the brief (static site on GitHub Pages, framework chosen by the owner in the interview);
no open option remains to compare. The framework alternatives (Next.js static export, Hugo) were presented and declined
in the interview — brief § 6.

## 5. Third-party API facts

| # | Service | Fact | Version / date | Source |
|---|---------|------|----------------|--------|
| 1 | GitHub Pages | A user site's source must live in a repository named `<owner>.github.io`; it is served at `https://<owner>.github.io`; one user site per account | read 2026-12-12 | [source: S1 — accessed 2026-12-12] |
| 2 | GitHub Pages | Published site ≤ 1 GB; source repo recommended ≤ 1 GB; deployment times out after 10 minutes; soft bandwidth limit 100 GB/month | read 2026-12-12 | [source: S2 — accessed 2026-12-12] |
| 3 | GitHub Pages | The soft limit of 10 builds per hour does not apply when publishing with a custom GitHub Actions workflow | read 2026-12-12 | [source: S2 — accessed 2026-12-12] |
| 4 | GitHub Pages | Visitor IP addresses are logged by GitHub for security purposes, regardless of the site's own code | read 2026-12-12 | [source: S1 — accessed 2026-12-12] |
| 5 | Astro → GitHub Pages | The recommended deploy path is the official `withastro/action` (v6) plus `actions/deploy-pages` (v5), with permissions `contents: read`, `pages: write`, `id-token: write`; Pages source set to **GitHub Actions** in repo settings | guide read 2026-12-12 | [source: S3 — accessed 2026-12-12] |
| 6 | Astro → GitHub Pages | `site` must be `https://<username>.github.io`; `base` is not needed when the repo is named `<username>.github.io` | guide read 2026-12-12 | [source: S3 — accessed 2026-12-12] |
| 7 | Astro → GitHub Pages | The action detects the package manager from the committed lockfile — the lockfile must be committed; default Node for the action is 24 | guide read 2026-12-12 | [source: S3 — accessed 2026-12-12] |
| 8 | Astro → GitHub Pages | Moving to a custom domain later = add `public/CNAME` with the domain, change `site` to the domain | guide read 2026-12-12 | [source: S3 — accessed 2026-12-12] |
| 9 | Astro | Latest release `7.5.1`; `engines.node >= 22.23.4` | npm 2026-12-12 | [source: S5 — accessed 2026-12-12] |
| 10 | Astro | Node.js `v22.23.4` or higher; odd-numbered Node versions are not supported | docs read 2026-12-12 | [source: S4 — accessed 2026-12-12] |
| 10b | Node.js | v22: maintenance, end of life 2027-04-30. v24: maintenance LTS since 2026-10-20, end of life 2028-04-30. v26: Active LTS since 2026-10-28, end of life 2029-04-30 | schedule read 2026-12-12 | [source: S15 — accessed 2026-12-12] |
| 11 | `@astrojs/sitemap` | Needs the deployed URL in the `site` option to generate a sitemap; latest `3.7.8` | 2026-12-12 | [source: S6 — accessed 2026-12-12] [source: S5 — accessed 2026-12-12] |
| 12 | `@astrojs/rss` | Generates RSS from an endpoint; latest `4.0.20` | 2026-12-12 | [source: S7 — accessed 2026-12-12] [source: S5 — accessed 2026-12-12] |
| 13 | Astro content collections | Build-time collections are defined in `src/content.config.*`; local Markdown is loaded with the built-in `glob()` loader against a schema | docs read 2026-12-12 | [source: S8 — accessed 2026-12-12] |
| 14 | Cloudflare Web Analytics | Works on sites not proxied through Cloudflare: add the hostname in the dashboard, then paste the JS snippet before `</body>` on each page | docs read 2026-12-12 | [source: S9 — accessed 2026-12-12] |
| 15 | Cloudflare Web Analytics | Needs only a Cloudflare account and the JS beacon; does not collect or use visitors' personal data | docs read 2026-12-12 | [source: S10 — accessed 2026-12-12] |
| 15b | Cloudflare Web Analytics | The beacon uses no client-side state (no cookies, no localStorage) and does not fingerprint visitors by IP address or User-Agent | docs read 2026-12-12 | [source: S16 — accessed 2026-12-12] |
| 16 | Cloudflare Web Analytics | A Cloudflare Pages project can enable it with one click (Metrics → Enable); the snippet is injected on the next deployment | docs read 2026-12-12 | [source: S9 — accessed 2026-12-12] |
| 17 | Cloudflare Pages | Available on all plans, but Cloudflare now says: "For new static sites and full-stack applications, start with Cloudflare Workers" | docs read 2026-12-12 | [source: S11 — accessed 2026-12-12] |
| 18 | Cloudflare Pages (Free) | 500 builds/month, 1 concurrent build, 20-minute build timeout; 100 custom domains per project; 20,000 files per site; 25 MiB per file; 100 projects per account | docs read 2026-12-12 | [source: S12 — accessed 2026-12-12] |
| 19 | Cloudflare Pages | Preview URLs take the form `<hash>.<project>.pages.dev` — the project is served on `<project>.pages.dev` | docs read 2026-12-12 | [source: S12 — accessed 2026-12-12] |
| 20 | Cloudflare Workers static assets | Requests to static assets are free and unlimited; only requests that invoke the Worker script are billed / count toward free limits | docs read 2026-12-12 | [source: S13 — accessed 2026-12-12] |
| 21 | Cloudflare Workers | Default URL is `<worker-name>.<account-subdomain>.workers.dev`; intended for personal or hobby projects; Browser Integrity Check cannot be turned off on `workers.dev` | docs read 2026-12-12 | [source: S14 — accessed 2026-12-12] |
| 22 | Cloudflare Workers | Free plan: 100 Workers per account (separate from the 100 Pages projects limit) | docs read 2026-12-12 | [source: S12 — accessed 2026-12-12] |

## 6. Conflicts with the brief

| # | Topic | The brief says | The sources say | Source |
|---|-------|----------------|-----------------|--------|
| 1 | Personal project URL shape | Each project at `<project>.pages.dev` on Cloudflare Pages (brief § 6, § 10, § 11) | Pages still works on every plan, but Cloudflare recommends Workers for new static sites; a Worker's free URL is `<name>.<account>.workers.dev`, not `<project>.pages.dev` | § 5 #17, #21 |

Conflict #1 resolved 2026-12-12 by the owner during `cpt-docs`: the homepage accepts any `https` live URL; each project
chooses Pages or Workers in its own repo — recorded in ADR-0002.

## 7. Remaining gaps

| # | Gap | Who can answer it | What it blocks |
|---|-----|-------------------|----------------|
| 1 | Which personal projects are listed first | Owner | Nothing — `/projects` ships with an empty state ([assumption: OQ-01]) |
