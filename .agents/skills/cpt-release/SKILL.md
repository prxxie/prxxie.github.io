---
name: cpt-release
description: Cut and deploy a release — gather what shipped since the last one, choose the version, run the release-readiness checks, write the release record in docs/07-release/, promote staging → production following deployment.md, record evidence, and roll back when the checks fail. Use when the user says "release", "deploy", "cut a version", "tag v1.2.0", "promote to prod", or "hotfix".
---

# cpt-release [<version> | --hotfix <US-…>]

`cpt-ship` ends at "reviewed, committed, merged"; this skill ends at "running in an environment, with evidence and
a written way back": a **record plus proof**, never a push plus a promise.

Read first: `AGENTS.md` § PROJECT (commands, tier), `docs/01-overview/deployment.md` (environments, pipeline,
who may deploy), `docs/07-release/README.md` (last release), and the stories that shipped since it.

## 0. Tier and refusal

| Tier | Behaviour |
|------|-----------|
| `lite` | Records optional; deployed anywhere → a one-page record; skip § 5 promotion with one environment. |
| `standard` | Every deployment to a shared or production environment gets a record. |
| `full` | Every deployment gets a record, and production additionally needs `cpt-signoff` gate G4 before § 5. |

**Stop and report instead of deploying** when any of these is true — each has an owner, not a workaround:

- `deployment.md` is missing or still has `(planned)` steps for this environment → run `cpt-docs` for that file first.
- The rollback procedure is empty, untested, or requires a step nobody present can run.
- An included story is not `done`, or its DoD was graded against a different commit than the one you are shipping.
- A migration cannot be reversed and no backup/restore was verified.
- The only way forward requires a secret in the record, in a command line, or in the repo.
- Production, and `cpt-signoff` gate G4 is unsigned (full tier).

Never invent an environment, command or URL: reuse `deployment.md` and `AGENTS.md` § PROJECT, fixing them in the
same change if stale (rule 03 D5).

## 1. Gather what shipped

1. Find the previous release (newest `status: deployed` record in `docs/07-release/`): its `version` is `previous`,
   its `date`/`commit` the baseline.
2. List the stories that closed the gap — do not guess from memory: `git log <previous-commit>..HEAD --oneline
   --grep 'US-[A-Z]\{2,6\}-[0-9]\{3\}'`, then confirm each is `status: done` and not in an earlier record.
3. For each story, take the ⚠️ safety flags out of its review/commit messages: breaking contract, data migration,
   security-sensitive. These decide the version in § 2 and the order of § 3.
4. If nothing shipped, say so and stop. There is no empty release.

## 2. Choose the version

`<major>.<minor>.<patch>`, recorded in the record's frontmatter and in the tag. The change set decides it, not taste:

| Signal in the gathered set | Bump |
|----------------------------|------|
| A ⚠️ breaking change to a published contract (API response shape, CLI flag, DB column, exported signature) | **major** |
| Any new story, new endpoint, new screen, new capability | **minor** |
| Only `fix:` stories, refactors, docs, dependency patches | **patch** |

Pre-1.0 projects bump minor for breaking changes and say so in `## Changes` — breaking an unpublished contract is
not a major event nobody depends on yet.

`--hotfix` is always a patch; one needing minor/major is a release — stop and run the normal path on a branch.

## 3. Release-readiness gate — RR1–RR8

Run `.agents/rules/03-definition-of-ready-and-done.md` § 4 in full — the definitions live there, linked, not copied.
Gate names: RR1 stories done, DoD on this commit · RR2 built-and-tested commit · RR3 setup/deployment docs current ·
RR4 migrations reversible or backed up · RR5 rollback rehearsed · RR6 env config diffed · RR7 post-deploy checks
listed · RR8 version follows the change set, `previous` named. Report each check with its evidence; a check with no
evidence is a failed check, not a note. Any failure stops the release — do not deploy "the parts that are ready".

## 4. Write the release record

`docs/07-release/REL-<nnn>-<slug>.md`, `nnn` continuing from the highest existing record (no gaps, no reuse), slug from
the theme or version. Fill `docs/07-release/README.md`'s `cpt:releases` block by running
`node .agents/scripts/verify-docs.mjs --fix` — never type the index by hand.

Copy `.agents/templates/release.md` — the template is the record's shape — and complete every section;
`verify-docs.mjs` rejects a record with an empty required section, an unknown story id, a `deployed` record without
a commit, or a production record without an approver. The section-by-section checklist and the evidence shapes are
in [references/release-record.md](references/release-record.md); load it at this step. Required sections: Included stories · Changes · Migrations · Pre-release gates · Deployment · Post-deploy checks · Rollback · Notes.

The record is written **before** deploying (`status: planned`), updated **as** you deploy (evidence, sha), and finalized
(`status: deployed` or `rolled-back`) after § 6 — a record written from memory afterwards is a fiction.

## 5. Deploy

Promote in order; never skip an environment that `deployment.md` lists unless the record says why.

1. **Staging** (or the first non-production environment): deploy the exact commit you verified. Re-run the smoke path.
   If staging fails, fix on a story branch — never redeploy and hope.
2. **Production**: only with staging green, and (full tier) gate G4 signed. State in one line who deploys, what
   changes for users, and what you will watch; record that person in `approved_by` — a production record without an
   approver is rejected by `verify-docs.mjs` ("the release was approved" with no name is a claim no auditor can check).
3. Record each environment's evidence in the record (fields in
   [references/release-record.md](references/release-record.md)); redact secrets — a token in a release record is a
   leaked token.

A `deployment.md` step that turns out wrong is the doc's fault: fix it in the same change and say so in the report.

## 6. Verify after deploy

Run the post-deploy checks from the record, in the deployed environment, and paste the results:

- the smoke path for every critical flow the release touched (browser check where the tool has automation, per
  `cpt-ship` § 5);
- the health endpoint/readiness probe, with its expected response;
- the SLO/error-budget signal named in the record, watched for the recorded window;
- a rollback rehearsal for anything with a migration, on non-production data.

Green → `status: deployed`, `commit` and `deployed_at` filled. Red → § 7. A green pipeline proves the artifact,
not the behaviour — never report the release done on it.

## 7. Rollback

Execute the record's rollback procedure — written before deploying so nobody improvises it under pressure.

1. Announce in one line: what rolls back, to which version, what users expect.
2. Run the steps as written. If a step is wrong, stop, note it, and take the next safest step — then fix the record.
3. Set `status: rolled-back`; fill the outcome (what ran, how long, data state).
4. Open an incident with `cpt-ops` (SEV per impact); the record links it, the incident owns follow-up.
5. Never re-release the same commit: fix forward on a story branch, then a new record.

## 8. Hotfix path

`cpt-release --hotfix <US-…>` — a production defect that cannot wait for the next planned release.

1. There must be a `fix:` story (rule 03 § 3: a post-merge defect is a **new** story, not a reopened one); create
   it with `cpt-plan` first — no story, no acceptance criterion, no review.
2. Branch from the **deployed tag**, not the default branch, so the hotfix carries nothing unreleased.
3. Fast-track DoR to R1–R3 (R8 still applies: no waited-on story in progress); run the full DoD for that one story;
   `cpt-review` applies with the diff limited to the fix.
4. Patch version, minimal record, staging smoke, production, § 6 checks — shortened, never skipped.
5. Back-merge into the default branch the same day (`git merge --no-ff`) or the next release silently removes it;
   say so in the record.

## 9. Hand-off

```
Released REL-004 — 1.4.0 → production (commit 1a2b3c4)
Included: 5 stories (US-AUTH-003, US-CLAIM-002, …) · 1 ⚠️ migration
Verified: build ✅ · tests 412 passed ✅ · smoke 6/6 ✅ · error budget OK for 30 min
Rollback: written, rehearsed on staging · owner @ops
Docs: deployment.md, 07-release/README.md, CHANGELOG updated
Next: cpt-ops runbook/SLO refresh · cpt-report weekly includes REL-004
```

- Update the product changelog if there is one (root `CHANGELOG.md`), newest first.
- `cpt-report` reads release records for "done in period" — an unrecorded release does not exist there.
- A `deployment.md` change this release proved needed (or a new environment) is `cpt-docs` work: record it now.

## 10. Things this skill never does

- Deploy an unverified commit, or a commit other than the one the record names.
- Delete or rewrite a record to hide a failed release; `rolled-back` is a normal, honest status.
- Put a secret, token, password, or customer data in a record, a command line, or a commit.
- Move a story back to `in-progress` because its release failed — the story is still done; the release failed.
- Skip the rollback section because "the deploy is simple".
