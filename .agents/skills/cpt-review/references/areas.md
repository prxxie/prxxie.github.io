# The seven review areas, in detail

Load when § 3 of `cpt-review` reaches an area the diff touches — read that area's section before grading it. An area
the diff does not touch is not graded in detail. The body keeps the seven area names and their one-line pass
criteria; this file is the question bank behind them, so a new area is a section here plus one line in the body.

Grade each area in order, stopping at the first that fails: **Is it there?** — the thing the area asks about exists
in the diff. **Does it hold?** — it would fail without the change and matches the docs exactly; name the command or
line that proves it. **Does it fit?** — it follows the surrounding code and `conventions.md`. What an area does not
grade is at most a Nit: formatting, comment style, commit wording, anything `.agents/rules/` does not require. A
wall of nits never adds up to a Critical.

## Correctness vs story

- Is every acceptance criterion implemented? Anything implemented that the story does not ask for?
- Does the contract match the docs exactly (names, types, status codes, errors)?
- Does every met criterion carry `[x]` in its `Done` cell, and is every `[x]` backed by a covering test that would
  fail without the change? A missing tick on a met criterion is a finding; on a `done` story any `[ ]` fails D1.
- When the two passes disagree about whether an AC is met, report the disagreement itself as the finding: the
  criterion usually needed interpretation, and the story is what has to change.

## Tests

- Does each AC have a test that would fail without the change — the story's `Red:` line names it, and the test id
  still exists?
- Are the unhappy paths the criteria imply covered (invalid input, missing permission, not found, conflict)?
- Are the tests deterministic — no real network, wall clock or unseeded randomness, no order dependence?
- Were tests weakened, skipped or deleted to get green? Fixing the code is the answer; a wrong test needs its reason
  stated, never a quiet edit.

## Security (rule 06)

- Input validation at every boundary, authorisation checked server-side, object-level ownership on every read/write
  by id, no injection (SQL, shell, HTML), secrets never in code, docs or logs, sensitive data kept out of logs.
- New dependencies: researched, pinned, licensed, and approved before the manifest changed (rule 06) — an
  unresearched dependency is a finding, not a nit.

## Rendered surface

- When the change is visible to a user: does the screen load, and is the new control reachable — labelled,
  keyboard-operable, usable at narrow width? Console free of new errors, no failed request?
- Evidence (screenshot or the project's evidence directory) per `references/ui-verification.md`; grade what the pass
  saw, not that it ran. A criterion about what a user *sees* traces to the browser pass or a recorded manual check
  (D1).
- D9 mechanical gate, in `.agents/scripts/`: `mockup-check`. Theme utilities only at the call site — no literal
  colour, size or font.

## Robustness

- Error handling without swallowing: failures surface with their cause, retries are bounded, partial failures do not
  corrupt state.
- Null, empty and limit cases at every new boundary; concurrency and transactions where shared state changes;
  idempotency where a retry or a re-run would otherwise duplicate an effect.

## Docs (D5)

- Are the contracts and behaviour this change alters reflected in `docs/` in the same change — `02-reference/` and
  the overview docs, not only the story?
- Story status and generated indexes updated (`verify-docs.mjs --fix` passes, D7)?
- Run `node .agents/scripts/verify-docs.mjs --diff <default branch>`: each warning — a covered file changed, its doc
  did not — fails D5 unless the change says why the doc is unaffected.

## Scope and style

- Unrelated changes, reformatting, or dead code introduced; conventions from `conventions.md` and `AGENTS.md`
  followed; the change is surgical — every line traces to the story (rule 01 § 4).
- Code made unused by this change is removed; pre-existing dead code is mentioned, not silently fixed or silently
  kept in a changed file.
