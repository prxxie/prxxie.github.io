# Research report — YYYY-MM-DD

> Written by `cpt-research`. Evidence, not a contract: the brief stays the source of truth, and this report says where
> it and the sources disagree. Facts carry `[source: https://… — accessed YYYY-MM-DD]`, `[source: path#section]`,
> `[inferred]`, or `[assumption: OQ-nn]` — nothing else.

## 1. Questions

| # | Question | Why it matters | Answered |
|---|----------|----------------|----------|

## 2. Sources

| # | Source | Type | Accessed | Used for |
|---|--------|------|----------|----------|

Type: official docs · repository code · public spec or schema · article · other. A source that could not be read is
listed with `unread` in the last column and is never paraphrased.

## 3. Business rules found

| # | Rule | Evidence | Confidence | Carrier |
|---|------|----------|------------|---------|

Example row: `| 1 | An order is refundable for 30 days after delivery, not 30 days after payment | `src/refunds.ts#L41-L58` [source: src/refunds.ts#L41] | high | 02-reference/data-model.md, US-ORD-014 |`

Confidence: high (one explicit location) · medium (several consistent locations) · low (inferred from names or
usage). A low-confidence rule belongs in § 7, not in a doc.

## 4. Architecture options

| # | Option | Trade-offs | Cost | Recommendation | ADR candidate |
|---|--------|------------|------|----------------|---------------|

Recommendation is advice to `cpt-decide`, not a decision. An option with no runnable proof stays out of the table.

## 5. Third-party services & libraries

### Services and APIs

| # | Service | Fact | Version / date | Source |
|---|---------|------|----------------|--------|

Example row: `| 1 | Stripe | A refund beyond 180 days is rejected, not partial | API 2025-09-30 [source: https://docs.stripe.com/refunds — accessed 2026-11-24] |  … |`

Pin the version or the read date; an unpinned API fact is an assumption.

### Libraries and dependencies

| # | Library | Version | License | Maintenance | Compatibility | Known CVE / deprecation | Alternative considered | Evidence |
|---|---------|---------|---------|-------------|---------------|-------------------------|------------------------|----------|

Example row: `| 1 | example-lib | 1.4.2 (pinned) | MIT [source: https://… — accessed YYYY-MM-DD] | active: security fixes on the 1.x line [source: …] | Node 24, framework X ≥ 2 [source: …] | none known at access date; advisory feed checked [source: …] | stdlib `…` covers half the need; existing dependency `…` lacks streaming | [source: …] |`

One row per library the project already depends on — read from its manifests and lockfiles — and per library it is
considering adopting. Pin the version (or, for an existing dependency, the version the lockfile resolves). Maintenance
is official evidence read this run — a support or end-of-life policy, release notes, the registry page — never download
counts or stars alone. Compatibility is the runtime and framework versions the official docs support. CVE and
deprecation findings come from an official advisory or the vendor's security page. The alternative column names the
standard-library facility, the existing dependency, or the build-it-yourself cost that was weighed — or states that
none was found.

An end-of-life, unmaintained, known-CVE or license-incompatible row is a § 7 gap (an open question when it blocks),
never a silent swap or removal: adopting, adding or replacing a dependency needs the approval in rule 06 § 4, and
this table is the evidence that approval reads.

## 6. Conflicts with the brief

| # | Topic | The brief says | The sources say | Source |
|---|-------|----------------|-----------------|--------|

Never reconcile silently: a conflict becomes a question in `cpt-interview` or an open question via `cpt-decide`.

## 7. Remaining gaps

| # | Gap | Who can answer it | What it blocks |
|---|-----|-------------------|----------------|

Each gap that has no candidate answer becomes `[assumption: OQ-nn]` — and that tag is only legal once the open question
exists in `docs/04-decisions/open-questions.md`.
