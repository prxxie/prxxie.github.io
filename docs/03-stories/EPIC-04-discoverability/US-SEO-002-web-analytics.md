---
id: US-SEO-002
title: Count page views with Cloudflare Web Analytics in production
epic: EPIC-04-discoverability
status: done
priority: P2
size: S
depends_on: [US-FND-002, US-FND-003]
open_questions: []
accepted_assumptions: []
refs: [04-decisions/adr/ADR-0003-cloudflare-web-analytics.md, 01-overview/architecture.md#configuration]
---

# US-SEO-002 — Count page views with Cloudflare Web Analytics in production

## 1. Story

**As the** owner
**I want** to see how many people visit the site
**so that** I know whether the effort reaches anyone.

## 2. Context

Rules in ADR-0003: the beacon renders only when `PUBLIC_CF_BEACON_TOKEN` is set at build time; the token is a GitHub
repository variable, not a secret.

| Topic | Reference |
|-------|-----------|
| Decision | [ADR-0003](../../04-decisions/adr/ADR-0003-cloudflare-web-analytics.md) |
| Variable | [architecture.md § Configuration](../../01-overview/architecture.md#configuration) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `PUBLIC_CF_BEACON_TOKEN=test-token` | `pnpm build` runs | Every `.html` file in `dist/` contains exactly one Cloudflare Web Analytics beacon script carrying `test-token`, placed before `</body>` | [x] |
| AC2 | `PUBLIC_CF_BEACON_TOKEN` unset | `pnpm build` runs | No file in `dist/` contains the beacon script | [x] |
| AC3 | `.github/workflows/deploy.yml` | It is read | The build step passes `PUBLIC_CF_BEACON_TOKEN: ${{ vars.PUBLIC_CF_BEACON_TOKEN }}` in `env:` | [x] |
| AC4 | A page in the browser with requests to the beacon host blocked | The page loads and the theme toggle is used | No uncaught error in the console and the page works as without blocking | [x] |
| AC5 | The site `prxxie.github.io` added in the Cloudflare dashboard and the variable set, after a deploy | The live site is visited once | The Web Analytics dashboard shows at least one page view within 24 hours | [x] |

## 4. Contract

`src/components/AnalyticsBeacon.astro`: renders the snippet copied from Cloudflare dashboard → Web Analytics → Manage
site, with the token from `import.meta.env.PUBLIC_CF_BEACON_TOKEN`; renders nothing when it is empty.

## 5. Rules and edge cases

- Copy the snippet markup from the dashboard; do not reconstruct it from memory.
- No cookie is set by the site with the beacon present (NFR-06; re-checked in the browser pass).

## 6. Implementation notes

Owner-only steps: Cloudflare dashboard → Web Analytics → Add a site → `prxxie.github.io`; GitHub repo → Settings →
Variables → `PUBLIC_CF_BEACON_TOKEN`.

## 7. Out of scope

- Analytics for personal projects (each enables it in its own Cloudflare project).

## 8. Test notes

AC1, AC2 by building twice and scanning `dist/` (scriptable as a test that runs the build, or recorded in the review).
AC3 by reading the workflow; AC4 in the browser pass; AC5 is a manual check recorded in the review.

Verified by build scans (AC1 token build: exactly 1 beacon carrying test-token before `</body>` in all 5 html files; AC2 unset build: 0 beacon hits in dist/), workflow read (AC3), and a headless-Chrome pass with the beacon host blocked (AC4: toggle applies+persists dark, no console errors, no cookie). AC5 is waived to the owner as a manual post-deploy step (Cloudflare dashboard site + repository variable, then one visit; dashboard-only evidence the implementer cannot produce) — recorded in the review, not verified here.

Red: none — §8 prescribes build scans (AC1/AC2), workflow read (AC3) and a browser pass (AC4) instead of unit tests; all were executed and recorded above.

## 9. Open questions

None.
