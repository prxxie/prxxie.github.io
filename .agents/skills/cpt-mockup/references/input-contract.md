Load when procedure step 1 runs — what this skill reads, and what it does when the reading comes up short.

# Input contract

`cpt-mockup` draws what `cpt-docs` wrote. It reads four places, in this order, and invents nothing:

| Source | What it decides in the mockup |
|--------|-------------------------------|
| `docs/00-source/brief.md` | audience, language of the UI, project type, constraints (viewports, devices) |
| `docs/01-overview/` | roles and permissions (who sees which action), glossary (the words and codes a status carries), NFRs (budgets the page must respect) |
| `docs/02-reference/screens.md` | the screen inventory and, per screen, its fields, actions and states — the drawing list |
| API / data contracts under `docs/02-reference/` | what an action sends and receives, and realistic sample data |

## The screens contract this skill needs

`screens.md` carries an `## Inventory` table with these columns — `mockup-check.mjs` parses it, so
the header names are the contract:

| Column | Holds |
|--------|-------|
| `SCR` | a stable screen id (`SCR-01`, `SCR-02`, …). Stories reference this id, never a file path. |
| `Screen` | the screen's name as the user sees it (its page title) |
| `Path` | the route the shipped screen will have, or the mockup file name before a route exists |
| `Mockup` | the mockup file under `docs/02-reference/mockups/` |
| `States` | comma-separated state names the contract requires drawn, e.g. `default, empty, loading, error` |
| `Stories` | story ids that build this screen (`—` until `cpt-plan` fills it) |
| `Approval` | `draft`, `in-review`, `approved` or `stale` — mirrored in the mockup index, which is the record |

Below the table, one section per screen states: purpose and audience role; layout areas in reading
order; fields (name · type · validation · source); actions (label · effect · API · permission);
states beyond `default` (loading, empty, error, conflict, permission-denied — the ones the API
contract can actually return). State names in the inventory are the names the mockup must tag with
`data-state`.

## When the contract is short

- A screen in an epic or story but not in the inventory: add the inventory row and its section first
  (that is `cpt-docs`/`cpt-plan` work), then draw. Do not draw from a story's prose alone when no
  screen section exists.
- A field, action or state the screen needs but no contract describes: stop and raise an open question
  (`cpt-decide`). Until it is answered, either omit the piece or draw it tagged with the assumption in
  the screen section (`[assumption: OQ-nn]`) so the client approves the guess knowingly.
- Sample data is not contract: picking a realistic name or value to show is authoring, governed by
  [authoring.md](authoring.md). Inventing a *field* to hold the data is contract work.

## Lite tier

In the lite tier the contracts live inside the overview and story files (endpoints, entities and
lifecycle values in `architecture.md` or the story § 4). The same rule applies: derive the inventory
from those lines, cite the source line in each screen section, and write the section down in
`docs/02-reference/screens.md` before drawing — the gate parses that file, so the contract must exist
as a file for the mockup to be checked against it.
