---
name: cpt-review
description: Review a change (working tree, branch, or PR) against its user story, the project docs, the rules in .agents/rules, and the Definition of Done, and return findings ranked Critical / Medium / Nit with a verdict. Use when the user asks to review changes, before opening a PR, or as the self-review step of cpt-ship.
---

# cpt-review

Review is read-only. Do not edit files unless the user asks you to apply fixes. **Stop** and report instead of
grading when there is no diff to read, or the story the change claims to ship cannot be found and rules-only review
was not the ask.

## 1. Scope

- Target: the argument (PR, branch, commit range, path) or, by default, uncommitted changes plus commits on the
  current branch not on the default branch.
- Story: from the branch name, commit messages, or the argument. No story → review against rules and docs only, and
  note that traceability could not be checked.

## 2. Read

First the evidence bundle, when the change has a story and a git work tree — **read the bundle; do not trust the summary**.
The bundle commands, the files they produce and the stale re-run rule are in
[references/evidence.md](references/evidence.md); load it at this step. The bundle (`cpt/review/<STORY-ID>.md`) holds the story, its context, the
diff, drift and verifier findings; its header names the review tier and mode (§ 3).

Then: the full diff · the story · the docs the story links to · `.agents/rules/` (R1–R8/D1–D9 are defined in
`.agents/rules/03-definition-of-ready-and-done.md`; link it, do not restate it) · `AGENTS.md` § PROJECT · the review
checklist of every stack pack (`cpt-stack-*`) whose layer the diff touches — its items are added to § 3. A layer with
no pack is graded against `conventions.md`; a pack a story needed and did not get is a Medium finding for `cpt-pack`.
Read [references/ui-verification.md](references/ui-verification.md) when the diff changes what a user sees, and the
matching section of [references/areas.md](references/areas.md) for each area the diff touches (§ 3). Read enough
surrounding code to judge each change in context.

Batch independent reads into one call — several files, or several read-only commands joined in one shell call —
rather than one probe per turn: a review's cost is its turns times its context.

Take the tier from `AGENTS.md` § PROJECT (`Docs tier`) and grade only what it requires: `lite` = R1–R3, R8 and
D1–D3, `standard` and `full` = all of them (`.agents/skills/cpt-interview/references/tiers.md`).

## 3. Check

Grade each area the diff touches, on its own — skimming hides the one area that fails. For each area read its section
in [references/areas.md](references/areas.md) first, then ask in order, stopping at the first that fails: **Is it
there?** (a test per AC, a validation, the doc update) · **Does it hold?** (it would fail without the change and
matches the docs exactly — name the command or line) · **Does it fit?** (surrounding code and `conventions.md`, not
an invented pattern). What an area does not grade is at most a Nit; a wall of nits never adds up to a Critical.

| Area | Pass criterion (detail in `references/areas.md`) |
|------|---------------------------------------------------|
| **Correctness vs story** | Every AC implemented, nothing extra; contract matches the docs exactly; every met criterion `[x]` backed by a covering test, any `[ ]` on a `done` story fails D1 |
| **Tests** | Each AC has a test that would fail without the change; unhappy paths covered; deterministic; none weakened or skipped |
| **Security** (rule 06) | Input validation, server-side authz and ownership, injection, secrets, sensitive data in logs, new dependencies |
| **Rendered surface** | Visible change loads, new control reachable (labelled, keyboard, narrow width), console clean, no failed request — `references/ui-verification.md`; D9 gate run: `mockup-check` green, and the built screen matches the approved mockup its story names |
| **Robustness** | Errors not swallowed; null/empty/limit cases; concurrency, transactions, idempotency where needed |
| **Docs** (D5) | Changed contracts reflected in `docs/`; story status and indexes updated; `verify-docs.mjs --diff <default branch>` clean or each warning explained |
| **Scope and style** | No unrelated changes, reformatting or introduced dead code; `conventions.md` and `AGENTS.md` followed |

Checks the bundle lists as `fresh` ran on this exact state: cite them, do not re-run them. Run the suite and the other
`AGENTS.md` § PROJECT checks it lists as `stale` or does not list, and report those as executed. Grade the `Done`
ticks, the `Red:` line, D7 and D8 from the bundle's § Mechanical DoD; open the source only to judge a `fail`. With
no bundle, run them all.

### Two passes and the review tier

Run § 3 twice, each pass working only from the diff, the story and the docs — not from the other pass:

- **Pass A — requirement**: AC by AC against the code and its tests, contract against `02-reference/`, doc updates (D1, D2, D5).
- **Pass B — risk**: security and rule 06, robustness, scope and style (D3, D4).

A finding both passes reach is confirmed; one only one reaches is marked `[single pass]`. When the passes disagree
about whether an AC is met, that disagreement **is** the finding — the criterion usually needed interpretation
(rule 03 R5) and the story is what has to change. The bundle's tier decides who runs which pass, and each reviewer's
turn budget (ADR-0008):

- `light` — `cpt-reviewer-light`: one merged pass, no `[single pass]` marks — 12 turns
- `full` — `cpt-reviewer-requirement`: pass A only, in parallel with `cpt-reviewer-risk`, each seeing only the bundle and the repository, not each other — 25 turns
- `full` — `cpt-reviewer-risk`: pass B only, in parallel with the requirement reviewer — 25 turns
- `full`, by name — `cpt-reviewer`: both passes, one after the other — 40 turns

Inline, with no subagents, `light` runs as one pass (12 turns) and `full` as two passes in sequence (40 turns together).
A review that reaches its budget stops reading and reports what it verified, marking the rest "unverified".

### Delta mode

When the bundle's `Review mode` row reads `delta`, do not review the whole change again:

- Mark each previous Critical and Medium `resolved` or `unresolved`, citing the line that proves it; one the delta does not touch is `unresolved` unless you name the line that fixes it.
- Draw new findings from the delta only, and read each file § Delta marks `in full` whole — a sensitive path (the tier is then `full`) or a file no previous finding named.

`Review mode: full` — no saved report, a verdict other than CHANGES REQUIRED, the third CHANGES REQUIRED, or any
other reason the bundle gives — is a whole review.

## 4. Report

```
Review — <target> (<story id or "no story">)
Mode: delta | full — <the bundle's reason>
Bundle: <the bundle's change hash>

Previous findings (delta mode)
- <finding> — resolved|unresolved — path:line

Critical (must fix before merge)
- path:line — problem → concrete fix (origin: code|story|contract|interview, area: <§ 3 area>, key: <kebab-case-key>)

Medium (should fix)
- path:line — problem → concrete fix (origin: …, area: …, key: …)

Promote: <key> — <proposed line> → <file>
Route: <key> — <interview|contract|story> → <OQ|CR|story>: <proposed record in one sentence>

Nit (optional)
- path:line — suggestion (origin: …)

Definition of Done: D1 ✅ D2 ✅ D3 ❌ (lint: 2 errors) D4 ✅ D5 ⚠️ D6 … D8
Verdict: APPROVE | APPROVE WITH NITS | CHANGES REQUIRED
Turns: <used>/<budget>
```

Standard and full tiers: key each Critical and Medium, route a non-`code` one, and propose a recurring key as a
convention, per [references/review-findings.md](references/review-findings.md). Every finding carries its **origin**
— the stage that produced it, not the line it landed on: `code` (criterion clear, code does not do it), `story`
(criteria missing, ambiguous or not decidable), `contract` (`02-reference/` and code cannot both be right),
`interview` (a brief fact never settled). An upstream defect gets the upstream tag plus the fix that removes it.

Grade D8 (changes committed) as **ready to commit** when reviewing a working tree: `cpt-ship` commits after this
review (§ 8), so no commit can exist yet; grade it failed only when the project commits before review and the commit
is missing. Every finding names a location and a fix — no vague "consider improving". Only report what you verified;
mark an unconfirmed suspicion "unverified".

Verdict mapping: any Critical or any failed DoD item → CHANGES REQUIRED · any Medium → CHANGES REQUIRED unless the
user explicitly accepts each Medium as follow-up (record each as a new story or open question, then APPROVE WITH
NITS) · nits only → APPROVE WITH NITS · none → APPROVE.

Review the story's own changes plus any test or infrastructure code they rely on; an issue in an already-merged story
is "pre-existing in US-…" and handled as a fix story, not a blocker here. Not in scope: whether the change is
deployed, and whether operations has a runbook for it — a missing release record is not a review finding.
