---
type: library
requires:
  - 02-reference/public-api.md
---

Load when the brief's `project_types` includes `library` — code other projects import or install.

# Project type — library

Baseline sections and quality criteria are in [doc-specs.md](../doc-specs.md); tier and layout in
[tiers.md](../../../cpt-interview/references/tiers.md). This profile adds what a library changes.

## Required and conditional docs

- `02-reference/public-api.md` — required at standard/full (enforced by `verify-docs.mjs` from `requires:`).
- `02-reference/data/README.md` — only when the library owns a persistent store or serialized file format.
- `01-overview/roles-and-permissions.md` — only when the library exposes an authorization or role model.
- `01-overview/environment-setup.md` — when consumers must install, build, or run an example locally.
- `01-overview/deployment.md`, `07-release/`, `08-ops/` — when the brief says the package is published or operated
  (standard) or always at full.

## Shape the docs to a library

- **public-api**: install/import line, entry points, then one section per exported module, class, or function —
  signature, parameters, returns, errors raised, example, and stability (stable or experimental). Include the
  compatibility and deprecation policy; every contract table names its oracle.
- **architecture**: consumers and supported runtimes, module boundaries, dependency policy, and the public surface
  boundary (what is private by default).
- **conventions**: naming and type style, error/exception types, compatibility rules, lint/test commands, and
  documentation style. Link stack packs instead of restating language defaults.
- **nonfunctional-requirements**: supported language/runtime versions, package size or performance limits, and
  security guarantees where the brief states them.
- **deployment / release**: build and package commands, registry/package name, SemVer and changelog rules, and how a
  consumer pins or rolls back a version.

## Do not

- Create `screens.md`, `api/`, `cli.md`, or `pipelines.md` unless the brief also names that project type.
- Invent an exported symbol, option, or error type the brief does not name; tag assumptions and open an OQ.
- Write a consumer application's docs; an example belongs in `public-api.md` only when it illustrates the contract.

## Lite tier

`01-overview/architecture.md` absorbs glossary, NFRs, and the public surface summary. Put stack conventions in
`AGENTS.md` instead of a separate `conventions.md`, and do not create `02-reference/public-api.md` at lite.
