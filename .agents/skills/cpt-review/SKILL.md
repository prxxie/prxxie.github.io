---
name: cpt-review
description: Review a change (working tree, branch, or PR) against its user story, the project docs, the rules in .agents/rules, and the Definition of Done, and return findings ranked Critical / Medium / Nit with a verdict. Use when the user asks to review changes, before opening a PR, or as the self-review step of cpt-ship.
---

# cpt-review

Review is read-only. Do not edit files unless the user asks you to apply fixes.

## 1. Scope

- Target: the argument (PR, branch, commit range, path) or, by default, uncommitted changes plus commits on the
  current branch not on the default branch.
- Story: from the branch name, commit messages, or the argument. No story → review against rules and docs only, and
  note that traceability could not be checked.

## 2. Read

First the evidence bundle, when the change has a story and a git work tree:
`node .agents/scripts/verify-docs.mjs --review <STORY-ID> --diff <default branch>` (no `--ran`) rewrites
`$(git rev-parse --git-dir)/cpt/review/<STORY-ID>.md` for this exact state — nothing outside `.git/` — and prints a
`stale: re-run …` line for each recorded check that ran on another state. It holds the story, its context, the diff, the
drift and verifier findings, § Delta, a § Mechanical DoD and § Checks run, and its header names the review tier and mode (§ 3).

Batch independent reads into one call — several files, or several read-only commands joined in one shell call — rather
than one probe per turn: a review's cost is its turns times its context.

Then: the full diff · the story · the docs the story links to · `.agents/rules/` · `AGENTS.md` § PROJECT · the review
checklist of every stack pack (`cpt-stack-*`) whose layer the diff touches — its items are added to § 3. A layer with no
pack is graded against `conventions.md`; a pack a story needed and did not get is a Medium finding for `cpt-pack`.
Read [references/ui-verification.md](references/ui-verification.md) when the diff changes what a user sees. Read enough of
the surrounding code to judge each change in context.

Take the tier from `AGENTS.md` § PROJECT (`Docs tier`) and grade only what it requires: `lite` = R1–R3, R8 and D1–D3,
`standard` and `full` = all of them (`.agents/skills/cpt-interview/references/tiers.md`).

## 3. Check

| Area | Questions |
|------|-----------|
| **Correctness vs story** | Is every acceptance criterion implemented? Anything implemented that the story does not ask for? Contract matches the docs exactly (names, types, status codes, errors)? Does every met criterion carry `[x]` in its `Done` cell, and is every `[x]` backed by a covering test that would fail without the change? A missing tick on a met criterion is a finding, and on a `done` story any `[ ]` fails D1. |
| **Tests** | Does each AC have a test that would fail without the change? Unhappy paths covered? Tests deterministic? Were tests weakened or skipped? |
| **Security** (rule 06) | Input validation, authz on server side, object-level ownership, injection, secrets, sensitive data in logs, new dependencies |
| **Rendered surface** | When the change is visible to a user: does the screen load and is the new control reachable (labelled, keyboard, narrow width)? Console free of new errors, no failed request, and a screenshot or the project's evidence directory — see `references/ui-verification.md`. Design gates (D9), in `.agents/scripts/`: `design-tokens --check`, `check-contrast`, `check-tokens`, `check-fonts` when `locales` holds `vi`, `check-tells`, `design-audit` |
| **Robustness** | Error handling without swallowing, null/empty/limit cases, concurrency and transactions, idempotency where needed |
| **Docs** (D5) | Contracts and behavior changes reflected in `docs/`? Story status and indexes updated? `verify-docs.mjs` passes? Run `node .agents/scripts/verify-docs.mjs --diff <default branch>`: each warning — a covered file changed, its doc did not — fails D5 unless the change says why the doc is unaffected |
| **Scope and style** | Unrelated changes, reformatting, dead code introduced, conventions from `conventions.md` / AGENTS.md followed |

Checks the bundle lists as `fresh` ran on this exact state: cite them, do not re-run them. Run the test suite and the
other `AGENTS.md` § PROJECT checks that it lists as `stale` or does not list, and report those as executed — a recorded
result you doubt you may re-run. Grade the `Done` ticks against test-case coverage (D1), the `Red:` line, D7 and D8 from
its § Mechanical DoD; open the source only to judge a `fail`. With no bundle, run them all.

### How to grade an area

Grade each area on its own, then combine: skimming hides the one area that fails. For each area ask these in
order, stopping at the first that fails:

1. **Is it there?** The thing the area asks about exists in the diff — a test per AC, a validation, a contract line, the
   doc update.
2. **Does it hold?** It would fail without the change, and it matches the docs exactly — name the command or line that
   proves it.
3. **Does it fit?** It follows the surrounding code and `conventions.md`, not a pattern invented for this change.

What the area does not grade is at most a Nit: formatting, comment style, commit wording, and anything `.agents/rules/`
does not require. A wall of nits never adds up to a Critical.

### Two passes and the review tier

Run § 3 twice, each pass working only from the diff, the story and the docs — not from the other pass:

- **Pass A — requirement**: AC by AC against the code and its tests, contract against `02-reference/`, the doc updates
  (D1, D2, D5).
- **Pass B — risk**: security and rule 06, robustness, scope and style (D3, D4).

A finding both passes reach is confirmed; one that only one reaches is reported and marked `[single pass]`. When the passes
disagree about whether an AC is met, that disagreement **is** the finding: report it rather than picking the more
convenient reading — the criterion usually needed interpretation (rule 03 R5) and the story is what has to change.

The bundle's tier decides who runs which pass, and each reviewer's turn budget (ADR-0008):

| Tier | Reviewer | Passes | Budget |
|------|----------|--------|--------|
| `light` | `cpt-reviewer-light` | A and B as one merged pass; no `[single pass]` marks | 12 turns |
| `full` | `cpt-reviewer-requirement` | pass A only, in parallel with the risk reviewer | 25 turns |
| `full` | `cpt-reviewer-risk` | pass B only, in parallel with the requirement reviewer | 25 turns |
| `full`, by name | `cpt-reviewer` | both passes, one after the other | 40 turns |

Inline, with no subagents, `light` runs as one pass (12 turns) and `full` as two passes in sequence (40 turns together). A review that reaches its
budget stops reading and reports what it verified, marking the rest "unverified".

### Delta mode

When the bundle's `Review mode` row reads `delta`, the previous review asked for changes, and § Delta holds its report
and what changed since the state it read. Do not review the whole change again:

- Mark each previous Critical and Medium `resolved` or `unresolved`, citing the line that proves it. One the delta does
  not touch is `unresolved` unless you name the line that fixes it.
- Draw new findings from the delta only, and read each file § Delta marks `in full` whole — a sensitive path (the tier
  is then `full`) or a file no previous finding named.

`Review mode: full` — no saved report, a verdict other than CHANGES REQUIRED, the third CHANGES REQUIRED, or any other
reason the bundle gives — is a whole review.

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

Standard and full tiers: key each Critical and Medium finding, route a non-`code` one, and propose a recurring key as
a convention, per [references/review-findings.md](references/review-findings.md).

Every finding carries its **origin** — the stage that produced it, not the line it landed on:

| Origin | The defect was introduced by |
|--------|------------------------------|
| `code` | the implementation: the criterion was clear and the code does not do it |
| `story` | the acceptance criteria: missing, ambiguous, or not decidable without asking |
| `contract` | `02-reference/` or the story's contract: the doc and the code cannot both be right |
| `interview` | the brief: a fact the work needed was never settled |

An issue in the change that only exists because something upstream is wrong gets that upstream tag plus the fix that
removes it ("story: AC3 does not say which role may cancel → split into admin/user criteria"). The tag is what makes a
pile of findings readable as a trend: countable per stage, it says whether the next fix belongs in `cpt-interview`,
`cpt-docs`, `cpt-plan` or the code.

Grade D8 (changes committed) as **ready to commit** when reviewing a working tree: `cpt-ship` commits after this
review (§ 8), so a commit cannot exist yet. Grade it as failed only when the project commits before review and the
commit is missing.

- Every finding names a location and a fix. No vague "consider improving".
- Only report what you verified. Mark a suspicion you could not confirm as "unverified".
Verdict mapping:

| Findings | Verdict |
|----------|---------|
| Any Critical, or any failed DoD item | CHANGES REQUIRED |
| Medium (no Critical) | CHANGES REQUIRED — unless the user explicitly accepts each Medium as follow-up; then record each as a new story or open question and the verdict is APPROVE WITH NITS |
| Nits only | APPROVE WITH NITS |
| None | APPROVE |

Review the **story's own changes plus any test or infrastructure code they rely on** — an issue found in an
already-merged story is reported as a separate finding with "pre-existing in US-…" and handled as a fix story, not
as a blocker of the current one.

Not in scope: whether the change is deployed, and whether operations has a runbook for it. Those are
`cpt-release` and `cpt-ops`; a review may note the gap, but a missing release record is not a review finding.
