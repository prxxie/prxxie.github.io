---
description: Report the CPT backlog and what is blocking, without writing files
argument-hint: "[epic or story id]"
---
Read `docs/03-stories/README.md` (the generated stats and epic tables), ${1:-every story file under `docs/03-stories/`}, and
`docs/04-decisions/open-questions.md`, then report in this order:

1. the counts: stories, done, in progress, ready, blocked, and the acceptance-criteria figure;
2. the stories in progress or ready, grouped by epic, with size and what each depends on;
3. every open question that blocks a story, who it is waiting on, and the story it unblocks;
4. what you would pick next and why.

Write nothing. This is the read-only view that `cpt-report` turns into a report.
