---
description: Review a CPT change against its story, the docs, the rules and the Definition of Done
argument-hint: "[path, branch, or story id]"
---
Read `.agents/skills/cpt-review/SKILL.md` and review ${1:-the current working tree} with it.

pi has no subagents, so the tier runs inline. Write the evidence bundle first
(`node .agents/scripts/verify-docs.mjs --review <STORY-ID> --diff <default branch>`) and read the tier its header names:
`light` runs as one inline pass, requirement and risk together, within 12 turns; `full` runs as two inline passes in sequence
— requirement first, then risk, each from the bundle and not from the other pass — within 40 turns together, the budget
of `cpt-reviewer`, which runs the same two passes in one context.

Report findings ranked Critical / Medium / Nit, each tagged with the stage that caused it, and end with the
Definition of Done verdict. Do not edit files: the review is a reading.
