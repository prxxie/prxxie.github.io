# Test cases

Full-tier traceability: every acceptance criterion of a `done` story maps to a test case below, or to a row in
`## Known gaps` with a reason. Created by `cpt-plan`, extended by `cpt-ship` with the case its change ran. A test case is
written so that a stranger holding only this table and the repository can run it and get the stated result (rule 03 R5).

Levels: **unit** (in-process, mocked or fixture data), **integration** (real files, temp directories, the verifier or the
installer end to end), **e2e** (a scratch project driven the way a user would), **manual** (a person reads or runs
something and records the outcome).

The `AC` cell holds one criterion or a range — `AC1`, `AC1, AC2`, `AC1–AC3` — and the verifier reads it as a machine
grammar, not prose. Every `ACn` of a `done` story must appear in a row whose `Story` cell is that story, or in
`## Known gaps` with a reason.

## Known gaps

Criteria no test case covers, with the reason. A gap is allowed, a silent gap is not: the verifier errors on a row here
whose criterion is already covered above, whose story is not `done`, or whose reason is empty.

| Story | AC | Reason |
|-------|----|--------|
| US-CODE-001 | AC1 | <why no test covers it — name the oracle that does: a manual run in § 8, a suite whose ids were not folded in> |

## EPIC-01 — <epic title> (`<CODE>`)

| TC | Story | AC | Level | Steps | Expected result |
|----|-------|----|-------|-------|-----------------|
| TC-CODE-001 | US-CODE-001 | AC1 | integration | `<command a stranger can run>` | <observable result: exit code, output line, file state> |
