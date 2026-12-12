---
id: US-FND-002
title: Deploy the site to GitHub Pages on every push to main
epic: EPIC-00-foundation
status: in-progress
priority: P0
size: S
depends_on: [US-FND-001]
open_questions: []
accepted_assumptions: []
refs: [04-decisions/adr/ADR-0002-hosting-and-urls.md]
---

# US-FND-002 — Deploy the site to GitHub Pages on every push to main

## 1. Story

**As the** owner
**I want** every push to `main` to build and publish the site at `https://prxxie.github.io`
**so that** publishing is one `git push` and a broken build never replaces the live site.

## 2. Context

Hosting and workflow rules are fixed by ADR-0002. The working directory is not yet a git repository; the owner creates
`prxxie/prxxie.github.io` on GitHub and sets Pages → Source to **GitHub Actions** (owner-only steps, listed in § 6).

| Topic | Reference |
|-------|-----------|
| Workflow rules | [ADR-0002](../../04-decisions/adr/ADR-0002-hosting-and-urls.md) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `.github/workflows/deploy.yml` | It is read | Triggers are `push` on `main` and `workflow_dispatch`; permissions are exactly `contents: read`, `pages: write`, `id-token: write`; job `build` uses `actions/checkout` and `withastro/action@v6`; job `deploy` uses `actions/deploy-pages@v5`, declares `needs: build` and environment `github-pages` | [x] |
| AC2 | The repo `prxxie/prxxie.github.io` with Pages source "GitHub Actions" and US-FND-001 merged | A commit is pushed to `main` | The workflow run ends green and `curl -sI https://prxxie.github.io/` returns HTTP 200 | [ ] |
| AC3 | A workflow run whose `build` job fails | The run finishes | The `deploy` job is skipped (guaranteed by `needs: build`, checked in AC1) and `https://prxxie.github.io/` still returns 200 | [ ] |

## 4. Contract

See ADR-0002 § Decision table. The action detects pnpm from the committed `pnpm-lock.yaml`.

## 5. Rules and edge cases

- No secrets are added; deploy auth is the workflow's OIDC token.
- `base` is not set in `astro.config.mjs` (user site at the domain root).

## 6. Implementation notes

Owner-only steps, done once: create the public repo `prxxie/prxxie.github.io`; `git init`, add remote, push `main`;
Settings → Pages → Source: GitHub Actions.

## 7. Out of scope

- Passing `PUBLIC_CF_BEACON_TOKEN` to the build — US-SEO-002.

## 8. Test notes

No unit test: the oracle is the workflow run and the `curl` result, recorded in the review (AC2, AC3).

Red: none — no unit test exists for a workflow definition (§ 8); the oracle is the GitHub Actions run
after the push and `curl -sI https://prxxie.github.io/` returning HTTP 200.

## 9. Open questions

None.
