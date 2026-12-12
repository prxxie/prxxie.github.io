# The review-findings log

A finding that recurs across stories is a convention nobody wrote down: the next session makes the same mistake and a
review pays to find it again. The log counts findings so the second occurrence becomes a proposal.

Standard and full tiers only. A `lite` project keeps no log: write no `key:` and no `Promote:` line.

## Keys

- Read `docs/05-quality/review-findings.md` before reporting, when it exists.
- Give each Critical and Medium finding `area:` (its § 3 area) and `key:` — a short kebab-case name for the defect,
  such as `i18n-key-missing` or `error-swallowed`. Reuse a logged key when the defect is the same; a new key only for a
  new defect. Name the defect, not the file: `unvalidated-cli-arg`, not `install-sh-line-40`.
- Nits are not logged and get no key: a wall of nits never adds up to a convention, as it never adds up to a Critical.

## Promote

When a finding's key is already logged for a different story and no row of that key carries an outcome, add one line
after the findings:

```
Promote: <key> — <proposed line> → `conventions.md` § <section> | the `cpt-stack-<name>` review checklist
```

The proposed line is the rule that would have prevented the finding, written the way `conventions.md` writes rules —
one imperative sentence, concrete enough to check. Send it to a stack pack's review checklist when the defect belongs to
that layer, to `conventions.md` otherwise. A key whose rows already say `promoted:` or `declined:` gets no new
`Promote:` line; name the earlier outcome in the finding instead — a promoted rule that did not prevent the defect is
itself worth saying.

The review stays read-only: it reports keys, proposals and routes. `cpt-ship` § 7 writes the rows, asks the user
about each `Promote:` line and each `Route:` line, and records the answer on the row — `promoted: <file>` or
`declined: <reason>` for a promotion, `routed: <id>` or `not routed: <reason>` for a route.

## Route

A finding whose origin is not `code` is also a defect in the stage that produced it: fixing only the code leaves the
brief, the contract or the criteria free to produce it again. Add one line per such key, after the findings and beside
any `Promote:` line:

```
Route: <key> — <interview|contract|story> → <OQ|CR|story>: <proposed record in one sentence>
```

| Origin | Routes to | Opened through |
|--------|-----------|----------------|
| `interview` | `OQ` | `cpt-decide` — the brief fact the work needed was never settled |
| `contract` | `CR` | `cpt-change` — the `02-reference/` contract the code and the doc cannot both satisfy |
| `story` | `story` | `cpt-plan` § Re-planning — an edit while the story is not started, a new story once it is `done` |

A `code` finding gets no `Route:` line: the fix is the code. A `lite` project keeps no log and gets no `Route:` line
either. The review proposes and never opens the record itself: `cpt-ship` § 7 asks the user, opens it, and writes
`routed: <id>` or `not routed: <reason>` on the row. The verifier warns
`finding '<key>' of <story> has origin '<origin>' and is not routed` while a non-`code` row carries neither, and
`finding '<key>' of <story> is routed to '<id>', which does not exist` when the id names no open question, change
request or story.
