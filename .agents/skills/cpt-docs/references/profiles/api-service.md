---
type: api-service
requires:
  - 02-reference/api/README.md
---

Load when the brief's `project_types` includes `api-service` — an API other software calls.

# Project type — api-service

Baseline sections and quality criteria are in [doc-specs.md](../doc-specs.md); tier and layout in
[tiers.md](../../../cpt-interview/references/tiers.md). This profile adds what an API service changes.

## Required and conditional docs

- `02-reference/api/README.md` and one file per resource — required at standard/full (enforced by `verify-docs.mjs`
  from `requires:`).
- `02-reference/data/README.md` — when the service owns persistent data or migrations; schema lives there, not
  duplicated in `api/`.
- `01-overview/workflow-state-machine.md` — when an entity has a long-running or multi-step lifecycle (orders, jobs,
  subscriptions).
- `01-overview/roles-and-permissions.md` — when callers, scopes, or roles have distinct permissions.
- `02-reference/pipelines.md` — when event, webhook, or background-job flows are a first-class contract.
- `01-overview/deployment.md`, `07-release/`, `08-ops/` — when the brief says the service is deployed (standard) or
  always at full.

## Shape the docs to an API service

- **architecture**: who calls the API (own front end, internal services, third parties), sync vs async transport,
  service boundaries, auth, idempotency, and versioning. The component table names the datastore each component owns.
- **api**: conventions summary (envelope, pagination, error format, dates, IDs), auth, error-code table, and the
  endpoint index; per endpoint request/response schemas, statuses, errors, permissions, and an example. Every
  contract table names its oracle (an `Oracle` column, a `TC-…` id, or a `tests/…` path).
- **data**: entities, columns (type, null, default), keys and indexes, relations, retention, and the transactions or
  consistency rules the API promises.
- **nonfunctional-requirements**: latency, throughput, availability, rate limits, and observability only where the
  brief sets a number or marks the requirement `operational`; do not invent SLO numbers.
- **conventions**: versioning and deprecation promises, idempotency keys, webhook retry rules, and configuration
  names per environment without values.

## Do not

- Create `screens.md`, `cli.md`, or `public-api.md` unless another type in `project_types` needs it.
- Document an endpoint, field, error code, or DB table the brief does not name; tag assumptions and open an OQ.
- Copy deployment or operations procedures into the API reference; link them.

## Lite tier

`01-overview/architecture.md` absorbs the endpoint summary and data model as short tables or prose, plus auth, error
and versioning conventions and NFRs. Do not create `02-reference/api/` at lite.
