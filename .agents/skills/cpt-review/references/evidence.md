# The review evidence bundle

Load when § 2 of `cpt-review` must generate the bundle, re-run it, or record a check in it. The body keeps when to
read the bundle and the stale rule; this file is how the bundle is produced and what it must contain.

## Generating the bundle

When the change has a story and a git work tree, generate the evidence bundle first:

```bash
node .agents/scripts/verify-docs.mjs --review <STORY-ID> --diff <default branch>
```

With no `--ran`, it rewrites `$(git rev-parse --git-dir)/cpt/review/<STORY-ID>.md` for this exact state — nothing
outside `.git/` — and prints a `stale: re-run …` line for each recorded check that ran on another state. It holds
the story, its context, the diff, the drift and verifier findings, § Delta, a § Mechanical DoD and § Checks run,
and its header names the review tier and mode (§ 3 of the skill). Read the bundle from those files, not from the
summary that introduced it.

## Recording a check you ran

Record each check you ran on this exact state with `--ran COMMAND=EXIT` (repeatable, only with `--review`), so the
next review cites it instead of re-running it:

```bash
node .agents/scripts/verify-docs.mjs --review <STORY-ID> --diff <default branch> --ran "npm test=0"
```

Never edit the bundle by hand — regenerate it with `--review`; a recorded check that no longer matches the state is
printed as `stale: re-run …` and must be run again.

## Freshness, the Mechanical DoD and § Delta

- Checks the bundle lists as `fresh` ran on this exact state: cite them, do not re-run them. Run the test suite and
  the other `AGENTS.md` § PROJECT checks it lists as `stale` or does not list, and report those as executed — a
  recorded result you doubt you may re-run. With no bundle, run them all.
- Grade the `Done` ticks against test-case coverage (D1), the `Red:` line, D7 and D8 from its § Mechanical DoD; open
  the source only to judge a `fail`.
- § Delta holds the previous report and what changed since the state it read: a `changed` file is graded from its
  delta, and each file it marks `in full` is read whole — a sensitive path (the tier is then `full`) or a file no
  previous finding named.
