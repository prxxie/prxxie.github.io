---
type: desktop-app
requires:
  - 02-reference/screens.md
---

Load when the brief's `project_types` includes `desktop-app` — an application installed on a workstation with a
windowed UI, and possibly a companion CLI.

# Project type — desktop-app

Baseline sections and quality criteria are in [doc-specs.md](../doc-specs.md); tier and layout in
[tiers.md](../../../cpt-interview/references/tiers.md). This profile adds what a desktop app changes.

## Required and conditional docs

- `02-reference/screens.md` — required at standard/full (enforced by `verify-docs.mjs` from `requires:`). At lite,
  write it when the brief names screens because the mockup gate reads the same contract.
- `02-reference/api/README.md` — when the app has its own backend or local service API.
- `02-reference/cli.md` — when a command-line companion is a user-facing contract.
- `02-reference/data/README.md` — when the app owns local storage, files, or a synced database.
- `01-overview/roles-and-permissions.md` — when OS roles or app roles differ in what they can do.
- `01-overview/workflow-state-machine.md` — when a multi-step or background job has user-visible states.
- `01-overview/deployment.md`, `07-release/`, `08-ops/` — when the brief says the app is distributed or deployed
  (standard) or always at full.

## Shape the docs to a desktop app

- **architecture**: supported OS versions, framework and process model (main/renderer or native), IPC and window
  lifecycle, local storage, filesystem and OS permission handling, packaging, signing, and auto-update.
- **screens**: one inventory row and one section per screen; include window-level states (loading, empty, error,
  offline, update-required) only when the app can be in them, and note menus or shortcuts that are part of the
  screen's actions.
- **conventions**: IPC contracts, update channel, crash/log reporting, native dependency policy, and test tooling.
- **nonfunctional-requirements**: startup time, memory/disk footprint, offline behavior, accessibility, OS support,
  and security of local data where the brief states them.
- **environment-setup / deployment**: OS prerequisites, dev run and package commands, signing identities, installer
  channels, update rollout, and rollback to a previous version.

## Do not

- Create `public-api.md` or `pipelines.md` unless the brief also names that project type.
- Document an update channel, signed installer, or filesystem location the brief does not name; tag assumptions and
  open an OQ.
- Treat a companion CLI as required when it is only planned; mark its commands `(planned)` until a story ships it.

## Lite tier

`01-overview/architecture.md` absorbs glossary, NFRs, and most reference material. Keep `02-reference/screens.md`
when the brief names a rendered surface; put stack conventions in `AGENTS.md` instead of a separate
`conventions.md`.
