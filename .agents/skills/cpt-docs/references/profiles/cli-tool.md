---
type: cli-tool
requires:
  - 02-reference/cli.md
---

Load when the brief's `project_types` includes `cli-tool` — a command-line program a person or CI runs.

# Project type — cli-tool

Baseline sections and quality criteria are in [doc-specs.md](../doc-specs.md); tier and layout in
[tiers.md](../../../cpt-interview/references/tiers.md). This profile adds what a CLI tool changes.

## Required and conditional docs

- `02-reference/cli.md` — required at standard/full (enforced by `verify-docs.mjs` from `requires:`).
- `02-reference/api/README.md` — when the CLI calls a service with a contract the tool depends on.
- `02-reference/pipelines.md` — when batch or scheduled flows are a user-visible contract.
- `02-reference/data/README.md` — when the tool owns a local config, cache, or state store.
- `01-overview/workflow-state-machine.md` — when a command has resumable or multi-step state.
- `01-overview/deployment.md`, `07-release/`, `08-ops/` — when the brief says the tool is distributed or deployed
  (standard) or always at full.

## Shape the docs to a CLI tool

- **cli**: global options, then one section per command — synopsis, arguments and flags table, examples, human and
  `--json` output, exit codes, configuration/environment precedence. Each contract table names its oracle (`Oracle`
  column, a `TC-…` id, or a `tests/…` path).
- **architecture**: invocation flow and process boundaries, which commands are interactive vs non-interactive/CI,
  stdin/stdout/stderr split, configuration layering, and supported OS/architectures.
- **conventions**: command naming, error and exit-code format, logging destination, progress output, shell
  portability, and test tooling. Link stack packs instead of restating library defaults.
- **nonfunctional-requirements**: startup time, memory/package size, offline behavior, OS compatibility, and
  scriptability only where the brief states a number or the word `operational`.
- **environment-setup / deployment**: build, local link/install, and test commands; distribution channel and version
  command; rollback or pinning where the brief names it.
- **lite tier**: `01-overview/architecture.md` absorbs the command summary and exit-code/config conventions. Do not
  create `02-reference/cli.md` at lite.

## Do not

- Create `screens.md`, `public-api.md`, or `pipelines.md` unless the brief also names that project type.
- Document a flag, env var, exit code, or config key the brief does not name; tag assumptions and open an OQ.
- Copy generated `--help` output wholesale; keep only the contract a reader or test needs.

## Lite tier

`01-overview/architecture.md` absorbs glossary, NFRs, and the reference layer. Put stack conventions in `AGENTS.md`
instead of a separate `conventions.md`, and summarize commands there rather than creating `cli.md`.
