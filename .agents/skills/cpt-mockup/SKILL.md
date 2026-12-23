---
name: cpt-mockup
description: Turn the docs into an approvable Tailwind mockup set — one HTML page per screen in screens.md, drawn from a single @theme, gated by mockup-check, and handed to the client for sign-off before any story builds it. Use when a product with a rendered surface needs screens the client can see and approve, when cpt-docs has written screens.md, or when a screen or its contract changes. Not for deciding what a screen must do (cpt-docs), not for building the real screen (cpt-ship), and not for diagrams (cpt-visual).
---

# Mockup

A client cannot approve a contract table. This skill turns the contract `cpt-docs` wrote into pages
the client can open, look at, and sign off — then `cpt-ship` builds exactly those pages.

## Inputs

- `docs/02-reference/screens.md` — the screen contract: the `## Inventory` table (`SCR` · `Screen` ·
  `Path` · `Mockup` · `States` · `Stories` · `Approval`) and one section per screen (fields, actions,
  states, roles). This is the *only* source of what a screen contains; detail lives in
  [references/input-contract.md](references/input-contract.md).
- `docs/00-source/brief.md`, `docs/01-overview/` (audience, roles, glossary, NFRs, conventions) and
  the `02-reference/` API/data contracts the screen's actions and sample data come from.
- Brand material the client supplied — it wins over the default theme.
- `docs/04-decisions/open-questions.md` — a choice resting on an open question gets
  `[assumption: OQ-nn]` in the screen contract, never a silent invention in the HTML.

## Outputs

- `docs/02-reference/mockups/theme.css` — Tailwind v4 `@theme` with the semantic tokens every screen
  uses. The one place a colour, font or spacing value may be written (each page embeds a copy of the
  block for the browser build, and the gate fails any drift); see
  [references/tailwind-theme.md](references/tailwind-theme.md).
- One HTML mockup per inventoried screen under `docs/02-reference/mockups/`, plus `index.md` — the
  approval table (`SCR` · `Screen` · `Mockup` · `States` · `Approval` · `Approved by` · `Approved on` ·
  `Hash` · `Oracle`) from `.agents/templates/mockup-index.md`, plus a client-openable `index.html`
  gallery written by `mockup-check.mjs --write-index-html` (plain CSS over the theme variables, so it
  opens offline — the record stays `index.md`). A mockup is a preview of the shipped screen, never the shipped
  code itself: `cpt-ship` re-implements it in the project stack against the same `theme.css`.
- Approval state per screen in that index. `mockup-check.mjs` recomputes the hash, so an approval
  whose screen, theme or contract changed reads as `stale` until it is re-approved.

## Procedure

1. **Read the contract, list the gaps.** Load
   [references/input-contract.md](references/input-contract.md). Every inventoried screen needs its
   fields, actions and states written down. A screen, field or state the docs do not describe is a
   gap: stop, raise it (`cpt-decide`), and do not draw the missing piece. First name the surface intent —
   **Landing page** (one audience, one problem, one conversion goal) or **Dashboard/data tool** (viewer,
   frequency and the three questions answered in the first ten seconds) — before choosing a direction.
2. **Lock the theme — identity first.** Name the identity in one line before any colour: the subject's
   world, the shape language (square corners and thick rules, or soft bento cards), the type voice
   (display-black uppercase, or quiet sentence case) and the one memorable motif everything obeys
   (hazard stripes, a receipt stamp, a lime data accent). When the brief names no visual direction,
   read [references/directions.md](references/directions.md), shortlist two or three compatible
   directions with their trade-offs for the user, and let the user choose — brand material wins over
   any direction; when the user delegates, take the first recommended one and note
   `[user: delegated]`. Choose one visual direction per theme (`Tactile Micro-interactions` is an
   additive layer); 3D/scrollytelling and live sandbox behaviour are not core mockup capabilities —
   show their static key frames or states. For dashboard, report or admin screens, also shortlist
   one or two dashboard patterns from the same reference; drawer, command/chat, inline-edit and
   sparkline views are static `data-state` blocks from `screens.md`, never dead controls. Write or
   update `theme.css` from the brief
   and brand material: one accent, a neutral ramp, semantic roles (`bg`, `surface`, `ink`, `muted`,
   `line`, `edge`, `primary`, `primary-fg`, `success`, `warning`, `danger`), font stacks that carry
   every locale the brief names. A theme with no named identity is the generic template — a blue
   sidebar, white rounded cards and grey numbers that could belong to any client. After a token
   change, `mockup-check.mjs --sync-theme` rewrites every embedded copy in one run — never hand-copy
   page by page, and never patch a screen to compensate.
3. **Author each screen.** One HTML file per screen, Tailwind utilities over the theme roles only, the
   contract's own words and sample data (real names, values and labels from the glossary and API
   contracts — never lorem text, never an invented entity). Every state in the contract is drawn and
   tagged `data-state="<name>"`; the screen root carries `data-screen="<SCR>"`. Detail and the state
   rules are in [references/authoring.md](references/authoring.md).
4. **Gate it.** The gate is `mockup-check.mjs`; groups A–E and what each line proves are in
   [references/gates.md](references/gates.md). A red gate is fixed in the mockup or the contract —
   never waived in prose.
   ```bash
   node .agents/scripts/mockup-check.mjs --screens docs/02-reference/screens.md \
     --mockups docs/02-reference/mockups
   ```
5. **Put it in front of the client.** Serve or hand over `index.md` and let the client open each page
   (the Tailwind browser build needs a network connection; production code never uses it — see
   [references/tailwind-theme.md](references/tailwind-theme.md)). Record the verdict per screen in the
   index: `approved` with who and when, or the change requested. An approved screen is the contract
   `cpt-plan` points stories at and `cpt-ship` builds against; a changed theme, screen or contract
   section invalidates the hash and the approval with it.

## Never

- Never invent a screen, field, action, state or sample entity the docs do not hold. Missing contract
  is an open question, not a drawing decision.
- Never put a literal colour, length or font in a mockup page — no hex, no arbitrary `[...]` values,
  no inline styles. The value belongs in `theme.css` as a token, or it does not exist.
- Never present a mockup as the implementation, and never build production code inside `mockups/`.
  The shipped screen is `cpt-ship`'s work, in the project stack, against the same theme.
- Never mark a screen `approved` yourself. Approval is the client's line in the index; the gate only
  proves the hash still matches what they approved.
- Never fetch a runtime dependency into a mockup beyond the Tailwind browser build and a font
  stylesheet. No application JavaScript: a mockup shows states, it does not behave.

## Rules

- Vietnamese copy is first-class when the brief says the UI is Vietnamese: real diacritics everywhere,
  and a font stack whose first family carries a Vietnamese subset.
- One primary action per screen, labelled exactly as the contract labels it; status is never colour
  alone — a word accompanies every status colour.
- Identity is a system, not decoration: palette, corners, type voice and the motif repeat on every
  screen from the one theme. A screen that invents its own accent, corner radius or voice is drift
  the gate cannot see — the screenshot review catches it.
- No emoji in the UI, ever: no pictograph, dingbat or emoji character in any page — status and
  affordance are words, borders and CSS dots. The gate fails a page that carries one.
- The gate reads the files, not the pictures: coverage, token discipline and contrast are mechanical.
  Whether a page *looks* right at 375/768/1280px is eyeballed from screenshots and recorded as
  evidence with the story that ships the screen — judgement, never a pass the script invented.
- Keep the index small enough to read at a glance. If approvals need a paragraph each, the screen
  contract is wrong, not the table.

## Out of scope

- Building immersive 3D, scrollytelling or live sandbox behaviour — the cookbook offers static key
  frames or contract states; the shipped experience is `cpt-ship`'s work.
- Native screens (iOS/Android): the gate reads HTML only. A native project takes the tokens from
  `theme.css` through its stack pack.
- Print and email layouts: not rendered pages the gate can read.
- Logos and illustrations: commissioned or client-supplied assets, linked from the mockup, never drawn
  by this skill.
