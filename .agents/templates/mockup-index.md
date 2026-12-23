---
title: Screen mockups
---

# Screen mockups

The approvable picture of every screen in [screens.md](screens.md). One row per `SCR`; open the file,
scroll the states, record the verdict in `Approval`. Changing a mockup, `theme.css` or the screen's
contract section changes its `Hash` — an `approved` row whose hash no longer matches is `stale` until
re-approved (`mockup-check.mjs` (`tests/mockup-check.test.mjs`) recomputes it).

| SCR | Screen | Mockup | States | Approval | Approved by | Approved on | Hash | Oracle |
|---|---|---|---|---|---|---|---|---|
| SCR-01 | <screen name> | <file.html> | default, … | draft | — | — | — | `mockup-check.mjs` (`tests/mockup-check.test.mjs`) |
