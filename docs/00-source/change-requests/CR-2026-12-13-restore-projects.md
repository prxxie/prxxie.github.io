---
id: CR-2026-12-13-restore-projects
status: applied
requested_by: owner (Pham Thanh Chung)
date: 2026-12-13
---

# CR-2026-12-13-restore-projects — Restore Projects; correction of intent

## Request

"Nhầm rồi. Projects thì vẫn để. Ý tôi là phần experience trong cv cơ"
(I was mistaken. Keep Projects. I meant the Experience part of the CV.)

## Impact

Corrects CR-2026-12-13-remove-projects-certifications: its Projects removal is superseded and reversed
(navigation, `/projects` route, home featured block, content collection, schema, helpers, component and
their tests restored; US-PROJ-001/002 back to `done`; OQ-01 reopened; architecture, overview, design
system, README and AGENTS.md restored). The certifications half of that CR stands unchanged: CCARF and
CCARP (2026) remain the certifications shown.

Still to decide (owner clarification pending, recorded here so it is not lost): the original request's
"bỏ phần projects" pointed at the work projects nested inside each Experience entry on `/about` — whether
to remove those blocks entirely (project names and their highlights) or only the project names/contexts
while keeping the achievement bullets under each employer. No Experience content was changed by this CR.

## Decision

Approved by the owner in the correction itself (2026-12-13): Projects stays public as before. The
Experience work-projects question above is the only open part and will be applied under a follow-up CR
once the owner answers.
