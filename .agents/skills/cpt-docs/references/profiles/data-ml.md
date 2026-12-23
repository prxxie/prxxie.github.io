---
type: data-ml
requires:
  - 02-reference/pipelines.md
---

Load when the brief's `project_types` includes `data-ml` — data pipelines, analytics jobs, or model training and
serving.

# Project type — data-ml

Baseline sections and quality criteria are in [doc-specs.md](../doc-specs.md); tier and layout in
[tiers.md](../../../cpt-interview/references/tiers.md). This profile adds what a data/ML project changes.

## Required and conditional docs

- `02-reference/pipelines.md` — required at standard/full (enforced by `verify-docs.mjs` from `requires:`).
- `02-reference/data/README.md` — when datasets, source tables, or feature stores have a schema and retention rules.
- `02-reference/api/README.md` — when a model or data service is called over an API.
- `01-overview/workflow-state-machine.md` — when a job, run, or model has a tracked lifecycle.
- `01-overview/roles-and-permissions.md` — when data access or pipeline operation has distinct roles.
- `01-overview/deployment.md`, `07-release/`, `08-ops/` — when the brief says pipelines or models are deployed or
  scheduled (standard) or always at full; `08-ops/runbook.md` and `slo.md` when a service is operated.

## Shape the docs to a data/ML project

- **pipelines**: one section per flow — trigger or schedule, source → transformations → destination table, schema or
  field mapping, volumes, validation/quality rules, failure handling with retries or dead-letter, idempotency, and
  monitoring. For ML add dataset version/source, model artifact, evaluation metric and threshold, and serving path.
- **data**: entities and datasets with columns/types, keys, partitioning, lineage source, retention, and PII
  classification where the brief names it.
- **architecture**: batch vs streaming vs interactive serving, orchestrator and storage choices, processing
  boundaries, and reproducibility of a run. The context Mermaid matches the component table.
- **nonfunctional-requirements**: freshness/latency, throughput, cost envelope, reproducibility, and data quality
  only where the brief states a number or the word `operational`; do not invent targets.
- **conventions**: dataset and model naming, schema evolution, secrets handling for source systems, notebook vs
  package boundaries, and test/validation tooling.
- **deployment / operations**: backfill, retraining, model rollout and rollback, data migration, and the failure-mode
  runbook where the brief names them.

## Do not

- Create `screens.md`, `cli.md`, or `public-api.md` unless the brief also names that project type.
- Invent datasets, columns, metrics, thresholds, or schedules; tag assumptions `[assumption: OQ-nn]` and open the OQ.
- Copy a sample notebook or code dump into a reference doc; state the contract and link the code.

## Lite tier

`01-overview/architecture.md` absorbs glossary, NFRs, and the pipeline summary (sources, destinations, triggers in
brief). Put stack conventions in `AGENTS.md` instead of a separate `conventions.md`, and do not create
`02-reference/pipelines.md` at lite.
