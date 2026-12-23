---
type: integration
requires:
  - 02-reference/pipelines.md
---

Load when the brief's `project_types` includes `integration` — software that moves data or events between systems,
or automates a business process across them.

# Project type — integration

Baseline sections and quality criteria are in [doc-specs.md](../doc-specs.md); tier and layout in
[tiers.md](../../../cpt-interview/references/tiers.md). This profile adds what an integration changes.

## Required and conditional docs

- `02-reference/pipelines.md` — required at standard/full (enforced by `verify-docs.mjs` from `requires:`).
- `02-reference/api/README.md` — when the integration exposes its own API for callers or operators.
- `02-reference/data/README.md` — when it persists a mapping, queue, audit log, or reconciliation state.
- `01-overview/workflow-state-machine.md` — when a multi-step flow, approval, or retry has tracked states.
- `01-overview/roles-and-permissions.md` — when operators can replay, retry, or override a flow.
- `01-overview/deployment.md`, `07-release/`, `08-ops/` — when the brief says connectors are deployed (standard) or
  always at full; runbook and SLO where a shared environment is operated.

## Shape the docs to an integration

- **pipelines**: one section per flow — connected systems and contract/API versions, auth method for each system,
  trigger (event, webhook, schedule, polling), source → transform → destination table, and the field mapping
  (source field, target field, transform, default). Add volumes, rate limits/sandbox, retry and backoff policy,
  dead-letter or quarantine, reconciliation, idempotency/deduplication, and monitoring alerts.
- **architecture**: system context names every external system and the integration runtime; sync vs async paths,
  secrets/credential handling, and ownership of retries (the integration vs the upstream).
- **conventions**: external client conventions, credential storage names (never values), correlation IDs, mapping
  and transformation rules, and sandbox/test double usage.
- **nonfunctional-requirements**: timeliness, throughput, availability, auditability, and data residency/privacy only
  where the brief states them.
- **deployment / operations**: connector configuration per environment, feature flags, cutover and rollback,
  replay/reconciliation procedure, and the alert-to-action table where the brief names them.

## Do not

- Create `screens.md`, `cli.md`, or `public-api.md` unless the brief also names that project type.
- Invent an endpoint, event name, field mapping, or retry count the brief does not name; tag assumptions and open an
  OQ.
- Document credentials or customer data; name where secrets live, never their values.

## Lite tier

`01-overview/architecture.md` absorbs glossary, NFRs, and the flow summary (systems, triggers, mappings in brief).
Put stack conventions in `AGENTS.md` instead of a separate `conventions.md`, and do not create
`02-reference/pipelines.md` at lite.
