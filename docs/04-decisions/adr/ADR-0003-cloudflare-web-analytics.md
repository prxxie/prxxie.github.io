---
id: ADR-0003
title: Count page views with the Cloudflare Web Analytics beacon, enabled only in production builds
status: accepted
date: 2026-12-12
supersedes: []
---

# ADR-0003 — Count page views with the Cloudflare Web Analytics beacon, enabled only in production builds

## Context

The owner wants to know whether anyone visits, without a consent banner and at no cost ([brief § 3, § 6](../../00-source/brief.md)).
The site is served by GitHub Pages, not proxied through Cloudflare ([ADR-0002](ADR-0002-hosting-and-urls.md)).

## Decision

Load the Cloudflare Web Analytics JS snippet on every page of the production build; its site token comes from the
public build variable `PUBLIC_CF_BEACON_TOKEN`, and when the variable is empty the snippet is not rendered.

| Concern | Rule |
|---------|------|
| Setup | Dashboard → Web Analytics → Add a site → hostname `prxxie.github.io` → copy the JS snippet; place it before `</body>` [source: https://developers.cloudflare.com/web-analytics/get-started/ — accessed 2026-12-12] |
| Token | Not a secret (it is sent to every browser). Stored as a GitHub repository **variable** `PUBLIC_CF_BEACON_TOKEN` and passed to the build through the workflow's `env:` |
| Local / dev | Variable unset → no snippet → no local page views counted |
| Failure | Beacon blocked by an ad blocker or the network: the page renders and works unchanged; only that view is not counted |
| Privacy | The beacon does not collect or use visitors' personal data [source: https://developers.cloudflare.com/web-analytics/about/ — accessed 2026-12-12]; it uses no cookies or localStorage and does not fingerprint visitors [source: https://developers.cloudflare.com/web-analytics/data-metrics/core-web-vitals/ — accessed 2026-12-12]. The site therefore shows no consent banner — the owner's choice [user], resting on those facts [inferred]; no legal assessment was made |

## Options considered

| Option | Pros | Cons |
|--------|------|------|
| **Cloudflare Web Analytics** | Free; works on a non-proxied site, no DNS change; no personal data, no cookies (sources above) | Page views and Web Vitals only — no funnels or events |
| No analytics | Zero third-party script | No way to see visits — owner declined [user] |
| Google Analytics 4 | Detailed reports | Cookie-based — owner declined to need a consent banner [user] |

## Consequences

- One third-party script on every page; it must not push the home page below the Lighthouse ≥ 90 target (NFR-01 in
  [architecture.md](../../01-overview/architecture.md#nonfunctional-requirements)).
- The exact snippet markup is copied from the dashboard when the analytics story ships; only the token is a variable.
- Personal projects on Cloudflare Pages can enable the same analytics with one click in their own project
  [source: https://developers.cloudflare.com/web-analytics/get-started/ — accessed 2026-12-12].
