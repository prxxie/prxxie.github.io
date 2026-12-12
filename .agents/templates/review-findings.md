# Review findings

The Critical and Medium findings of this project's reviews, one row per key per story. `cpt-ship` § 7 appends the rows
from each merged review report and records the outcome when a recurring key is proposed as a convention or a finding's
`Route:` line is accepted; nobody edits a row otherwise, except to remove a duplicate that `verify-docs.mjs` names. Nits
are not logged. Standard and full tiers only — a `lite` project keeps no log.

| Column | Holds |
|--------|-------|
| Date | the review's date, `YYYY-MM-DD` |
| Story | the story under review |
| Origin | `code`, `story`, `contract` or `interview` — the stage that produced the defect (`cpt-review` § 4) |
| Area | the `cpt-review` § 3 area: Correctness vs story, Tests, Security, Rendered surface, Robustness, Docs, Scope and style |
| Key | a short kebab-case name for the defect (`i18n-key-missing`), chosen by the reviewer and reused when it recurs |
| Outcome | empty; `promoted: <file>` once the proposed line is written there; `declined: <reason>` when the promotion is declined; `routed: <id>` once the review's `Route:` line is accepted and the record is opened; or `not routed: <reason>` when it is declined. Several outcomes are separated by `; ` |

A `Route: <key> — <interview|contract|story> → <OQ|CR|story>: <proposed record in one sentence>` line in the review
report is what fills `routed:` or `not routed:`.

`verify-docs.mjs` warns about a key logged for two or more stories with no outcome on any of its rows, and about a key
logged twice for one story. It also warns `finding '<key>' of <story> has origin '<origin>' and is not routed — open an
OQ, CR or story edit, then record 'routed: <id>' or 'not routed: <reason>' on its row` for a row whose origin is
`interview`, `contract` or `story`, and `finding '<key>' of <story> is routed to '<id>', which does not exist` when a
`routed:` id names no open question, change request or story. Each outcome is read on its own, so
`routed: OQ-15; promoted: conventions.md` decides the key and routes the row. Append rows directly under the last one:
the table ends at the first line that is not a row.

| Date | Story | Origin | Area | Key | Outcome |
|------|-------|--------|------|-----|---------|
