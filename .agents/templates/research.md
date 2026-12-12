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

## 5. Third-party API facts

| # | Service | Fact | Version / date | Source |
|---|---------|------|----------------|--------|

Example row: `| 1 | Stripe | A refund beyond 180 days is rejected, not partial | API 2025-09-30 [source: https://docs.stripe.com/refunds — accessed 2026-11-24] |  … |`

Pin the version or the read date; an unpinned API fact is an assumption.

## 6. Conflicts with the brief

| # | Topic | The brief says | The sources say | Source |
|---|-------|----------------|-----------------|--------|

Never reconcile silently: a conflict becomes a question in `cpt-interview` or an open question via `cpt-decide`.

## 7. Remaining gaps

| # | Gap | Who can answer it | What it blocks |
|---|-----|-------------------|----------------|

Each gap that has no candidate answer becomes `[assumption: OQ-nn]` — and that tag is only legal once the open question
exists in `docs/04-decisions/open-questions.md`.
