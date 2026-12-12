---
description: Ship a CPT user story end to end (DoR → tests → code → docs → commit)
argument-hint: "[STORY-ID]"
---
Read `.agents/skills/cpt-ship/SKILL.md` and follow it end to end for ${1:-the next story under `docs/03-stories/` whose status is `ready`}.

Stop where the skill stops — do not tick a criterion, set `status: done`, or commit until its covering test is green.
