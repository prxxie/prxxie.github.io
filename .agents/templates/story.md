---
id: US-CODE-001
title: Imperative statement of the capability
epic: EPIC-01-name
status: draft
priority: P1
size: M
depends_on: []
open_questions: []
accepted_assumptions: []
refs: []
---

# US-CODE-001 — Imperative statement of the capability

## 1. Story

**As a** <role>
**I want** <capability>
**so that** <outcome>.

## 2. Context

<One paragraph: why this exists and where it sits in the overall flow. Link the docs it relies on.>

| Topic | Reference |
|-------|-----------|
| <e.g. API> | [<label>](../../02-reference/<path>.md#<anchor>) |
| Screen mockup (when the story touches a screen) | `SCR-<nn>` — [<file>](../../02-reference/mockups/<file>.html), approved in [mockups index](../../02-reference/mockups/index.md) |

## 3. Acceptance criteria

Each criterion is independently testable, becomes at least one test, and a stranger holding only this story and the
repository can say pass or fail without asking anyone (rule 03 R5). The `Done` cell is `[ ]` until the criterion is met;
tick it (`[x]`) only in the change whose covering test case is green.

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | | | | [ ] |
| AC2 | | | | [ ] |

## 4. Contract

<The exact interface this story adds or changes — endpoint request/response, screen fields and states, CLI command
and output, function signature, event payload, table columns. Link to the reference doc instead of repeating it if
it is already specified there. Delete sub-sections that do not apply.>

## 5. Rules and edge cases

- <validation, permission, empty state, conflict, limit>

<!-- Safety flags: one "- ⚠️ <flag>" line each (migration, breaking contract, security-sensitive — rule 06 § 5).
     verify-docs.mjs --review reads them: a flagged story is always reviewed `full` (ADR-0008). -->

## 6. Implementation notes

<Optional hints: affected modules, patterns to follow, known traps. Not a step-by-step plan.>

## 7. Out of scope

- <what a reader might expect here but is deliberately left to another story>

## 8. Test notes

<Test levels needed (unit / integration / e2e) and any data or fakes required. In the full tier, list TC ids.>

- **Red line** (rule 05 § 1): the section opens with `Red: tests/<file>.test.mjs::<test name>` — the test that failed
  before the fix, and the file named must contain that case name. A story with no failing test writes `none` followed by
  an em dash and the reason the oracle is a run instead.

## 9. Open questions

<For a blocked story: each OQ id, what it blocks, and what is unblocked once it is answered. For each
accepted assumption: the default being built and what changes if the answer differs. Otherwise "None".>
