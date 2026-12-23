---
type: mobile-app
requires:
  - 02-reference/screens.md
---

Load when the brief's `project_types` includes `mobile-app` — an app installed and driven on a phone or tablet.

# Project type — mobile-app

Baseline sections and quality criteria are in [doc-specs.md](../doc-specs.md); tier and layout in
[tiers.md](../../../cpt-interview/references/tiers.md). This profile adds what a mobile app changes.

## Required and conditional docs

- `02-reference/screens.md` — required at standard/full (enforced by `verify-docs.mjs` from `requires:`). At lite,
  write it when the brief names screens because the mockup gate reads the same contract.
- `02-reference/api/README.md` — when the app has its own backend; say "front-end over existing API" in architecture
  instead when it has none.
- `02-reference/data/README.md` — when the app keeps a local or offline store, including sync and conflict rules.
- `01-overview/roles-and-permissions.md` — when multiple roles see different screens or actions.
- `01-overview/workflow-state-machine.md` — when an entity survives app restarts or offline/online transitions.
- `01-overview/deployment.md`, `07-release/`, `08-ops/` — when the brief says the app is distributed or deployed
  (standard) or always at full.

## Shape the docs to a mobile app

- **architecture**: platforms and minimum OS versions, native vs cross-platform stack, navigation and state
  management, offline/sync model, device capabilities and permissions, and distribution channel.
- **screens**: one inventory row and one section per screen. Treat offline, permission-denied, loading, empty, error,
  and conflict as states only when the brief or sync contract can produce them; note device-specific layouts.
- **conventions**: project structure, navigation, local storage, deep links, push/notifications, analytics, and test
  tooling on device or simulator. Link stack packs rather than copying framework defaults.
- **nonfunctional-requirements**: startup time, app size, battery/data use, accessibility, OS support window, and
  privacy/permission handling where the brief states them.
- **environment-setup / deployment**: toolchain versions, simulator/emulator commands, signing and store release
  channels, and rollback or staged rollout where the brief names them.

## Do not

- Create `cli.md`, `public-api.md`, or `pipelines.md` unless the brief also names that project type.
- List platform permissions without saying when they are requested and why; that belongs in each affected screen.
- Invent screens, offline rules, or store processes; tag assumptions and open an OQ.

## Lite tier

`01-overview/architecture.md` absorbs glossary, NFRs, and most reference material. Keep `02-reference/screens.md`
when the brief names a rendered surface; put stack conventions in `AGENTS.md` instead of a separate
`conventions.md`.
