---
id: ADR-0002
title: Host the homepage on GitHub Pages and link personal projects by any https URL
status: accepted
date: 2026-12-12
supersedes: []
---

# ADR-0002 — Host the homepage on GitHub Pages and link personal projects by any https URL

## Context

The owner wants the homepage on GitHub Pages and each personal project on Cloudflare's free tier, at zero cost for now
([brief § 5, § 11](../../00-source/brief.md)). Subdomains of `prxxie.github.io` cannot be created
([ingest-report § Conflicts #1](../../00-source/ingest-report.md)); the owner chose free platform URLs, with a custom
domain possible later [user]. Cloudflare Pages still works, but Cloudflare now recommends Workers for new static sites,
whose free URL has a different shape ([research § 6 #1](../../00-source/research.md)). The owner decided the homepage
must not depend on that choice [user, 2026-12-12].

## Decision

Deploy the homepage from the repository `prxxie/prxxie.github.io` to `https://prxxie.github.io` with GitHub Actions on
every push to `main`; each personal project lives in its own repository and deployment, and the homepage only stores
its public `https` URL.

| Concern | Rule |
|---------|------|
| Homepage repo | `prxxie/prxxie.github.io` — a user site must use this name, and needs no `base` path [source: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages — accessed 2026-12-12] [source: https://docs.astro.build/en/guides/deploy/github/ — accessed 2026-12-12] |
| Pages source | Repository Settings → Pages → Source: **GitHub Actions** [source: https://docs.astro.build/en/guides/deploy/github/ — accessed 2026-12-12] |
| Workflow | `.github/workflows/deploy.yml`: `withastro/action@v6` builds, `actions/deploy-pages@v5` deploys; permissions `contents: read`, `pages: write`, `id-token: write`; triggers `push` to `main` and `workflow_dispatch` (same source) |
| Base URL | One value: `site` in `astro.config.mjs`. Every absolute URL (canonical, Open Graph, sitemap, RSS) is derived from it |
| Custom domain later | Add `public/CNAME`, change `site`; nothing else changes (same source) |
| Project live URL | Any `https://` URL — `<project>.pages.dev` (Pages), `<name>.<account>.workers.dev` (Workers), or a future custom domain |
| Project hosting | Chosen in each project's own repo; outside this repository's scope |

## Diagram

```mermaid
flowchart LR
  owner([Owner]) -- git push main --> repo[(prxxie/prxxie.github.io)]
  repo -- GitHub Actions: withastro/action + deploy-pages --> ghp[GitHub Pages\nhttps://prxxie.github.io]
  visitor([Visitor]) --> ghp
  ghp -- card link liveUrl --> cf1[Project A\n*.pages.dev or *.workers.dev]
  ghp -- card link repoUrl --> gh[GitHub repo of project A]
  projrepo[(Project A repo)] -- its own deploy --> cf1
```

## Options considered

| Option | Pros | Cons |
|--------|------|------|
| **GitHub Pages + any-https project links** | Zero cost; the homepage never changes when a project moves host or a domain is bought | Project URLs are not under one domain until a domain is bought |
| Custom domain now (`<domain>` + `<project>.<domain>`) | Subdomain per project, matches the original idea | ~10–15 USD/year — owner declined for now [user] |
| Projects as GitHub Pages project sites (`prxxie.github.io/<repo>`) | One host, one domain | Static projects only; no Cloudflare — owner declined [user] |
| Cloudflare Pages only (`<project>.pages.dev`) | Matches the brief literally | Locks every project to a product Cloudflare no longer recommends for new sites |

## Consequences

- GitHub Pages limits apply: published site ≤ 1 GB, deploy ≤ 10 min, soft 100 GB/month bandwidth
  [source: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits — accessed 2026-12-12].
- A failed build stops the workflow before deploy; the previous deployment stays live [inferred].
- GitHub logs visitor IP addresses for every Pages site, independent of this code
  [source: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages — accessed 2026-12-12].
- Buying a domain later is a change to `site` plus `public/CNAME` (and DNS), recorded as a change request.
