---
name: cpt-ship
description: Implement one user story end to end — check Definition of Ready, plan, write tests first, implement, verify, self-review against Definition of Done, update docs and story status, and commit. Use when the user says "ship US-…", "implement US-…", "build the next story", or "work on <story>".
---

# cpt-ship <STORY-ID>

Ship exactly one story. If no id is given, pick the first `ready` story in the delivery plan (or backlog index) whose
dependencies are `done`, and confirm it with the user.

## 1. Load context (read only)

1. `AGENTS.md` § PROJECT — commands and conventions. In standard/full tiers also `docs/01-overview/conventions.md`.
   For each layer the story touches, load its stack pack (`cpt-stack-<name>`, listed under Stack packs). The per-pack
   loading sequence, the `status: unverified` rule and the no-pack fallback are in
   [references/context.md](references/context.md); load it when a pack is installed, `unverified`, or a layer has none.
2. The story's context, in one call: `node .agents/scripts/docs-query.mjs pack <STORY-ID>`. Read **only** what it
   prints. What it prints, and the `not printed` / `over budget` fallbacks, are in
   [references/context.md](references/context.md); load it when a ref does not resolve or the pack is over budget.
   Reuse loaded context across back-to-back stories.
3. The code the story touches: find it, read up to three neighbouring files of the same kind to match conventions;
   greenfield with none yet, the stack pack's references are the convention.

## 2. Definition of Ready gate

Check R1–R8 from `.agents/rules/03-definition-of-ready-and-done.md` (lite tier: R1–R3, plus R8 as soon as two stories are in progress). If any fails — R4, an open question still open, is the usual one — **stop**:
report which check failed and what unblocks it (an OQ to answer, a dependency to ship, a contract to specify, or a
lane still `in-progress`). Do not start "the parts that are clear".

## 3. Plan

State in ≤10 lines: files to create or change, the test list (one or more per AC, plus § 5 edge cases), and safety
flags (⚠️ migration, breaking contract, security-sensitive per rule 06). Write each flag into the story's § 5 as a
`- ⚠️ <flag>` line — the review tier reads it (ADR-0008). For a security-sensitive area or a breaking contract, wait
for the user's go-ahead.

Set story `status: in-progress`. Create the branch per `.agents/rules/04-git.md` if the tier and repo use branches.

A lane is one dependency chain from `docs/03-stories/delivery-plan.md`: a story it waits on, or that waits on it, must
not be `in-progress` (R8) — finish or park it first. An independent lane, and a branch of its own lane, may run at the
same time; run `verify-docs.mjs` after both status changes and expect no lane error. A shared `refs` warning fails
`--strict`: split the edited docs between the stories, or sequence them.

## 4. Build — tests first

For each acceptance criterion, in order:
1. Write the test. Run it. Confirm it fails for the expected reason (rule 05 § 1 defines acceptable red).
2. Implement the minimum to pass. Run it.
3. Refactor with tests green.

Stories with many small similar criteria may batch: all tests first, one red run, then implement (rule 05 § 1) — say
so in the report.

Then edge cases and unhappy paths from § 5, under rules 05 (testing) and 06 (security).

**New dependency?** Run `cpt-research` scoped to that library first — one § 5 row (pinned version, license,
maintenance, compatibility, CVE/deprecation, alternative considered) — and get rule 06 approval before any manifest
changes. A version bump needs the same row re-checked.

**Discovered a gap?** If the story or docs do not say what to do and the answer would change behavior, stop, record
an open question (`cpt-decide`) and ask — never pick an answer silently.

## 5. Verify (executed, not assumed)

Run, in this order, using the commands in `AGENTS.md` § PROJECT: build, lint/typecheck, full test suite. Paste each
result's summary lines into your report. A command missing or marked `(planned)` is reported as such, never as
passed. Fix failures; the same failure twice means stop and report.

**A story that changes a screen also runs the mockup gate (D9)** (`mockup-check.mjs` over `screens.md` + `mockups/`). Load its approved mockup (§ 2 names the `SCR` id) before building; screenshot the result beside it.

**Record what ran in the evidence bundle.** First `git add -N <file>` each new file, so it is in the diff the bundle
copies and hashes (an untracked file outside `docs/` and `tests/` fails D8 as a scratch file). Then one `--ran` per
command with its exit code:
`node .agents/scripts/verify-docs.mjs --review <STORY-ID> --diff <default branch> --ran "<command>=<exit>"`. After
§ 6's last edit, run it again — every `stale: re-run …` line is a check to run and record again before § 7.

**A story with a user interface is also checked in a real browser** where the tool has browser automation, per
`cpt-review/references/ui-verification.md`: walk each criterion, record page, action, result and a screenshot — it
complements the tests, never replaces them. Local or test environments and test data only, never production.

## 6. Docs

- Update `02-reference/` (and overview docs) for any contract or behavior that changed or was added.
- When this story makes a `(planned — …)` command runnable (normally US-FND-001), replace the marker in `AGENTS.md`
  § PROJECT and `environment-setup.md` with the command exactly as you ran it.
- Story file: tick the `Done` cell of every criterion the change meets (`[x]`) — every row ticked before
  `status: done`, **only after** § 7 approves (D1 asks for all); an unmet criterion, and § 7's verdict, keep it out.
- Full tier: update TC rows in `05-quality/test-cases.md`.
- Run `node .agents/scripts/verify-docs.mjs --fix` — it regenerates the epic table and all counts.
- Run `node .agents/scripts/verify-docs.mjs --diff <default branch>`: a warning names a file a doc `covers:` that
  changed while that doc did not. Update the doc, or say in the report why it is unaffected — otherwise D5 fails.

## 7. Self-review

Run `cpt-review` on the change. The story may become `done` only with verdict APPROVE or APPROVE WITH NITS. Review
grades D8 as ready-to-commit — the commit itself happens in § 8. On
CHANGES REQUIRED: fix every Critical and Medium finding, re-verify (§ 5), and review again. If the story was already
marked `done` but not merged, set it back to `in-progress` first (rule 03 § 3 reopen).

**Size the review by the tier the evidence bundle's header names** (ADR-0008):

- `light` — one reviewer, `cpt-reviewer-light`: one merged pass on a cheaper model.
- `full` — `cpt-reviewer-requirement` and `cpt-reviewer-risk` in parallel, each seeing only the bundle and the repository,
  not each other; merge findings by `cpt-review`'s `[single pass]` rule — both reach it: confirmed, one reaches it:
  marked `[single pass]`.

Run `full` whenever the user asks for it; never run `light` when the bundle names a sensitive path or a ⚠️ flag, whoever
asks. Without those agents (another tool, no subagents), run the tier inline as `cpt-review` § 3 describes.

**Save each report, then re-review the delta** (US-RVW-004). After every review, write the merged report verbatim to
`$(git rev-parse --git-dir)/cpt/review/<STORY-ID>.report.md`, keeping its `Bundle:` line — the next `--review` finds
the state it read by that hash. After CHANGES REQUIRED, fix, re-verify (§ 5) and rerun `--review`: its `Review mode` row reads `delta`,
and its tier checks the previous findings and the delta only (`cpt-review` § 3). The third CHANGES REQUIRED makes the next review full — the bundle states the reason and the report repeats it.

**Log the findings** (US-RVW-005; standard and full tiers, never `lite`). After saving the report, append each Critical
and Medium finding to `docs/05-quality/review-findings.md` (create from `.agents/templates/review-findings.md`): date,
story, origin, area, key, empty outcome — one row per key per story, so a finding surviving a round is not logged
twice. For each `Promote:` line, ask the user; on yes write it through the normal doc flow and set `promoted: <file>` and, on no, `declined: <reason>`
(with the user's reason) on every row of that key.

For each `Route:` line, ask the user — `Route: <key> — <interview|contract|story> → <OQ|CR|story>: <proposed
record in one sentence>`. On yes, open it through `cpt-decide` (`OQ-…`), `cpt-change` (`CR-…`) or `cpt-plan` § Re-planning (`story`; a `done`
story takes a new story, not an edit) and write `routed: <id>`; on no, `not routed: <reason>` with the user's reason.
Never open a record without the yes. Two warnings stand until the row settles them:
`finding '<key>' of <story> has origin '<origin>' and is not routed` stands until the row carries `routed:` or
`not routed:`; `finding '<key>' of <story> is routed to '<id>', which does not exist` stands until the id names an
existing OQ, CR or story.

**Review in a fresh context where the tool allows it** — a subagent, a new session, or a separate model call that sees
only the story, the diff and the rules (the author has already decided the change is correct). With no fresh context,
read the diff as a reviewer: findings first, in writing, fix nothing until the list is complete.

## 8. Commit and report

Commit per rule 04 (code + docs together) when asked or the workflow says so; without a remote, merge the approved
branch locally (rule 04 § 4). Report:

```
Shipped US-XXX-nnn — <title>
Changed: <files, one line each>
Verified: build ✅/❌ · lint ✅/❌ · tests <n passed / n failed> (commands as run)
Docs: <docs updated>
⚠️ Flags: <or none>
Open questions raised: <OQ ids or none>
Next: <next ready story | cpt-release when the scope is complete | cpt-ops when this touched a live failure mode>
```
