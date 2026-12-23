---
type: web-app
requires:
  - 02-reference/screens.md
---

Load when the brief's `project_types` includes `web-app` — a rendered application a user drives in a browser.

# Project type — web-app

Baseline sections and quality criteria are in [doc-specs.md](../doc-specs.md); tier and layout in
[tiers.md](../../../cpt-interview/references/tiers.md). This profile adds what a web app changes.

## Required and conditional docs

- `02-reference/screens.md` — required at standard/full (enforced by `verify-docs.mjs` from `requires:`). At lite,
  write it when the brief names screens because the mockup gate reads the same contract.
- `02-reference/api/README.md` and one file per resource — only when the brief gives the app its own backend. If it
  consumes an existing API, say so in `architecture.md` and do not create `api/`.
- `02-reference/data/README.md` — only when the app owns persistent data; omit when it stores nothing.
- `01-overview/roles-and-permissions.md` — when more than one role uses the UI.
- `01-overview/workflow-state-machine.md` — when a stateful entity has user-visible states.
- `01-overview/deployment.md`, `07-release/`, `08-ops/` — when the brief says the app is deployed (standard) or
  always at full.

## Shape the docs to a web app

- **architecture**: rendering mode (SPA, SSR, SSG, or mixed), frontend/backend boundary, session/auth flow, browser
  support, and whether the API is owned or consumed. Keep the context Mermaid and the component table on the same
  components.
- **screens**: one inventory row and one section per screen — purpose and role, layout areas in reading order,
  fields with validation and source, actions with effect/API/permission, and only the states the API can return.
  Point each row at its mockup file when one exists. Never invent a screen the brief does not name.
- **conventions**: frontend state and data-fetching, routing, styling/design-system use, i18n, responsive and
  accessibility rules, and the frontend test tooling. Link packs instead of restating framework defaults.
- **nonfunctional-requirements**: Core Web Vitals or browser support, accessibility target, and security (XSS, CSRF,
  cookie handling) and i18n where the brief states them; number every measurable target.
- **environment-setup / deployment**: dev server, build and preview commands, API base URLs per environment, and
  environment variable names (never values).

## Do not

- Create `cli.md`, `public-api.md`, or `pipelines.md` unless the brief also names that project type.
- Expand the doc-specs skeleton section by section when the brief has nothing for a section — use one
  `_not applicable_ — <reason>` line, or omit a doc this profile marks conditional.
- Invent endpoints, fields, roles, or screens; tag assumptions `[assumption: OQ-nn]` and open the question.

## Lite tier

`01-overview/architecture.md` absorbs glossary, NFRs, and most reference material. Keep `02-reference/screens.md`
when the brief names a rendered surface; put stack conventions in `AGENTS.md` instead of a separate
`conventions.md`.
