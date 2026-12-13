---
name: cpt-ship
description: Implement one user story end to end — check Definition of Ready, plan, write tests first, implement, verify, self-review against Definition of Done, update docs and story status, and commit. Use when the user says "ship US-…", "implement US-…", "build the next story", or "work on <story>".
---

# cpt-ship <STORY-ID>

Ship exactly one story. If no id is given, pick the first `ready` story in the delivery plan (or backlog index) whose
dependencies are `done`, and confirm it with the user.

## 1. Load context (read only)

1. `AGENTS.md` § PROJECT — commands and conventions. In standard/full tiers also `docs/01-overview/conventions.md`.
   For each layer the story touches, load its stack pack (`cpt-stack-<name>`, listed under Stack packs) and follow its
   "How this plugs into cpt-ship" steps and references. `conventions.md` overrides a pack where they differ. A pack
   whose frontmatter says `status: unverified` has never been run end to end: confirm each version-sensitive command
   and version pin against current official docs before you rely on it, and say in the report which ones you checked.
   If a layer has no pack, `conventions.md` (lite: `AGENTS.md`) governs it — do not install one mid-story on your own:
   note it and let `cpt-pack` decide.
2. The story's context: `node .agents/scripts/docs-query.mjs pack <STORY-ID>` prints the story, its `refs` (an
   anchored ref is one section, not the file) and the ADRs and OQs it names, each with its word count. Read **only**
   that, and do not open those files again. An entry marked `not printed` (not Markdown, or outside the project) is
   opened only if the story needs it. `over budget` (exit 1) means the story pulls in too much: say so in the plan, and
   prefer a section to a whole file.
3. The code the story will touch: find it, and read up to three neighbouring files of the same kind to match their
   conventions. In a greenfield project with no such files yet, the stack pack's references are the convention.

## 2. Definition of Ready gate

Check R1–R8 from `.agents/rules/03-definition-of-ready-and-done.md` (lite tier: R1–R3, plus R8 as soon as two stories are in progress). If any fails, **stop**:
report which check failed and what unblocks it (an OQ to answer, a dependency to ship, a contract to specify, or a
lane still `in-progress`). Do not start "the parts that are clear".

## 3. Plan

State in ≤10 lines: files to create or change, the test list (one or more per AC, plus edge cases from § 5), and
safety flags (⚠️ migration, breaking contract, security-sensitive per rule 06). Write each flag into the story's § 5 as
a `- ⚠️ <flag>` line: the review tier reads it (ADR-0008). For stories touching security-sensitive areas or breaking a
contract, wait for the user's go-ahead.

Set story `status: in-progress`. Create the branch per `.agents/rules/04-git.md` if the tier and repo use branches.

A lane is one dependency chain from `docs/03-stories/delivery-plan.md`. A story it waits on, or one that waits on it, must
not be `in-progress` — that is an R8 failure, so finish or park it first. An independent lane, and a branch of its own lane,
may run at the same time; run `verify-docs.mjs` after both status changes and expect no lane error. A shared `refs` warning fails `--strict`: split the edited docs between the stories, or sequence them.

## 4. Build — tests first

For each acceptance criterion, in order:
1. Write the test. Run it. Confirm it fails for the expected reason (rule 05 § 1 defines acceptable red).
2. Implement the minimum to pass. Run it.
3. Refactor with tests green.

Foundation stories and stories with many small similar criteria may batch: all tests first, one red run, then
implement (rule 05 § 1) — say so in the report.

Then: edge cases and unhappy paths from § 5. Follow rules 05 (testing) and 06 (security).

**New dependency?** Run `cpt-research` scoped to that library first — one § 5 row (pinned version, license,
maintenance, compatibility, CVE/deprecation, alternative considered) — and get rule 06 approval before any manifest
changes. A version bump needs the same row re-checked.

**Discovered a gap?** If the story or docs do not say what to do and the answer would change behavior: stop, record
an open question (`cpt-decide`), and ask the user. Do not pick an answer silently.

## 5. Verify (executed, not assumed)

Run, in this order, using the commands in `AGENTS.md` § PROJECT: build, lint/typecheck, full test suite. Paste the
summary lines of each result into your report. If a command is missing or marked `(planned)`, say so — do not claim
it passed. If something fails, fix it; if it fails twice the same way, stop and report.

**A story that changes a screen also runs the design gates (D9)**, all in `.agents/scripts/`: `design-tokens --check`,
`check-contrast`, `check-tokens`, `check-fonts` when `locales` holds `vi`, `check-tells`, `design-audit`.

**Record what ran in the evidence bundle.** First `git add -N <file>` each new file, so it is in the diff the bundle
copies and hashes (an untracked file outside `docs/` and `tests/` fails D8 as a scratch file). Then, one `--ran` per
command with its exit code:
`node .agents/scripts/verify-docs.mjs --review <STORY-ID> --diff <default branch> --ran "<command>=<exit>"`. Each record
carries a hash of the change, so the reviewer re-runs only what ran on another state; after § 6's last edit, run the
command again — every `stale: re-run …` line it prints is a check to run and record again before § 7.

**A story with a user interface is also checked in a real browser** where the tool has browser automation, per
`cpt-review/references/ui-verification.md`: walk each acceptance criterion, and record the page, the action, the result
and a screenshot. This complements the automated tests; it never replaces them. Use only local or test environments and
test data, never production or real accounts.

## 6. Docs

- Update `02-reference/` (and overview docs) for any contract or behavior that changed or was added.
- If this story made a `(planned — …)` command runnable (normally US-FND-001), replace it in `AGENTS.md` § PROJECT
  and `environment-setup.md` with the command exactly as you ran it, and remove the marker.
- Story file: tick the `Done` cell of every criterion the change meets (`[x]`). Every row must be ticked before
  `status: done` — **only after** § 7 approves — because `D1` asks for all of them; a criterion that cannot be met keeps
  the story out of `done`, and § 7's verdict keeps it out.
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
  not each other; merge their findings with `cpt-review`'s `[single pass]` rule unchanged — a finding both reach is
  confirmed, one only one reaches is marked `[single pass]`.

Run `full` whenever the user asks for it; never run `light` when the bundle names a sensitive path or a ⚠️ flag, whoever
asks. Without those agents (another tool, no subagents), run the tier inline as `cpt-review` § 3 describes.

**Save each report, then re-review the delta** (US-RVW-004). After every review, write the merged report verbatim to
`$(git rev-parse --git-dir)/cpt/review/<STORY-ID>.report.md`, next to the bundle, keeping its `Bundle:` line: the next
`--review` finds the state that report read by that change hash. After CHANGES REQUIRED, fix, re-verify (§ 5) and rerun `--review`; its
`Review mode` row reads `delta`, and the reviewers of its tier check the previous findings and the delta only
(`cpt-review` § 3). The third CHANGES REQUIRED on the same story makes the next review a full one: the bundle reads
`full` with the reason, and the report repeats it.

**Log the findings** (US-RVW-005; standard and full tiers, never `lite`). After saving the report, append each Critical
and Medium finding to `docs/05-quality/review-findings.md` (create it from `.agents/templates/review-findings.md`): date,
story, origin, area, key, empty outcome — one row per key per story, so a finding that survives a round is not logged
twice. For each `Promote:` line, ask the user. On yes, write the proposed line through the normal doc flow and set
`promoted: <file>` on every row of that key; on no, set `declined: <reason>` with the user's reason.

For each `Route:` line, ask the user — it reads
`Route: <key> — <interview|contract|story> → <OQ|CR|story>: <proposed record in one sentence>`. On yes, open the record
through `cpt-decide` (`OQ-…`), `cpt-change` (`CR-…`) or `cpt-plan` § Re-planning (`story`; a `done` story takes a new
story, not an edit) and write `routed: <id>` on that row; on no, write `not routed: <reason>` with the user's reason.
Never open a record without the yes. Two warnings stand until the row settles them:
`finding '<key>' of <story> has origin '<origin>' and is not routed` stands until the row carries `routed:` or
`not routed:`; `finding '<key>' of <story> is routed to '<id>', which does not exist` stands until the id names an
existing OQ, CR or story.

**Review in a fresh context where the tool allows it** — a subagent, a new session, or a separate model call that sees
only the story, the diff and the rules. The agent that wrote a change has already decided it is correct; with no fresh
context, read the diff as a reviewer would — findings first, in writing, and fix nothing until the list is complete.

## 8. Commit and report

Commit per rule 04 (code + docs together) if the user asked for commits or the project's workflow says so. Without
a remote, merge the approved branch locally per rule 04 § 4. Report:

```
Shipped US-XXX-nnn — <title>
Changed: <files, one line each>
Verified: build ✅/❌ · lint ✅/❌ · tests <n passed / n failed> (commands as run)
Docs: <docs updated>
⚠️ Flags: <or none>
Open questions raised: <OQ ids or none>
Next: <next ready story | cpt-release when the scope is complete | cpt-ops when this touched a live failure mode>
```
