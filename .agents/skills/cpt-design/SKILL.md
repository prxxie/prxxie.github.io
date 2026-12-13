---
name: cpt-design
description: Decide how a product looks and write it down — derive three directions from the subject's world, check them against the defaults, show them as a specimen with the brief's words, lock the seeds, generate and prove. Use when a product gains a rendered surface (web page, dashboard or web game), when a screen looks wrong for the product, or when a change alters a screen, a colour, a type scale or a logo. Not for diagrams (cpt-visual) and not for writing the screens themselves (cpt-ship).
---

# Design

A page does not look good by accident: someone looked at the subject, proposed differing directions, showed them
with the product's real words, and let a person choose. The choice becomes about a dozen seeds; tokens are
generated; a gate measures the result.

[ADR-0018](../../../docs/04-decisions/adr/ADR-0018-design-tokens-are-generated-from-seeds.md) is the decision this skill
serves: **derive → check the tells → show → lock → generate → prove**. There is no list of styles to pick from and no
keyword to search — a finite set gives every product the same pages.

## Inputs

- `docs/00-source/brief.md` — what the product is, who uses it, whose world it belongs to; the specimen is filled
  from it, so a vague brief shows as a vague page.
- `docs/02-reference/screens.md` — this product's surfaces.
- Brand material the client supplied — it wins over anything you propose.
- `docs/04-decisions/open-questions.md` — a choice that rests on an unanswered question gets `[assumption: OQ-nn]`.

## Outputs

- `docs/02-reference/design-system.md`, from `.agents/templates/design-system.md`: the seeds, then the twelve
  sections in order, each non-empty (`verify-docs.mjs` names any empty seed or missing section).
- The chosen specimen, kept as evidence (`docs/05-quality/evidence/…`; G2 at full tier).
- `docs/02-reference/design-assets.md` when assets arrive (place and limits of each).

## Surfaces

The specimen draws the surface the seeds name; the checklists are in
[references/surfaces.md](references/surfaces.md):

- `page` — hero, fields, table, in the brief's own words.
- `dashboard` — numbers in `--num`, heights in `--row-1 … 3`, status as dot plus word, `--data-*` beside its legend.
- `web-game` — a still scene under a HUD and a menu; focus grid, distance type, colour-blind cues, HUD contrast, juice.

## Procedure

1. **Derive** three directions from the subject, not from a preference. Read the brief, the screens and the client's
   material, then write three seed sets that differ on at least two of the eight axes — read
   [references/axes.md](references/axes.md) for the axes, their values and what each is derived from, and take the seed
   keys and their allowed values from the front matter of `.agents/templates/design-system.md`, listing every key
   with its range. Ground each in the subject's world, with its reference named. Sharing seven of eight axes is one direction with three names.
   Write each direction's seeds to `docs/05-quality/evidence/<story>/seeds-<direction>.md`, and point that file's
   `out-css` and `out-dtcg` at the same folder (`…/<story>/seeds-<direction>.css` and `.json`): generating
   mid-comparison must never touch the record's token files. Only the winner's `out-*` paths become the record's, in step 4. Name the surface first — `page`, `dashboard` or `web-game` (identity `page`); for `dashboard` or
   `web-game` read [references/surfaces.md](references/surfaces.md) before deriving.
2. **Check the tells** before anyone sees them. A tell is a generated default: cream ground, terracotta accent, Inter at
   both ends, near-black with one acid accent, the identical rounded card, the ALL-CAPS eyebrow. Run it on each; fix findings, never explain them away:
   ```bash
   node .agents/scripts/check-tells.mjs <direction-seeds.md>
   ```
   [references/tells.md](references/tells.md) lists each tell as the lint measures it, or `judgement` — read it first.
3. **Show** the directions side by side, with the brief's own words and a diacritic-heavy Vietnamese line. Two
   renders, and only one of them is kept:
   ```bash
   # the specimen the project keeps: self-contained, it reaches nothing
   node .agents/scripts/design-specimen.mjs docs/05-quality/evidence/<story>/seeds-a.md \
     docs/05-quality/evidence/<story>/seeds-b.md docs/05-quality/evidence/<story>/seeds-c.md \
     --content docs/00-source/brief.md --action "Đặt lịch" \
     --out docs/05-quality/evidence/<story>/design-specimen.html
   # the preview the person chooses from: the real typefaces, written outside the project and never kept
   node .agents/scripts/design-specimen.mjs docs/05-quality/evidence/<story>/seeds-a.md \
     docs/05-quality/evidence/<story>/seeds-b.md docs/05-quality/evidence/<story>/seeds-c.md \
     --content docs/00-source/brief.md --action "Đặt lịch" --preview-fonts \
     --out "$(mktemp -d)/design-preview.html"
   ```
   Exit `1` names the too-close pair — back to step 1, not a rename.
   The label comes from `--action`; `--preview-fonts` adds one Google Fonts stylesheet (network needed — OS temp
   directory, never kept), while the evidence specimen reaches nothing. Ask the person to choose — never choose for them, and never call one "the recommendation" first. Each direction also writes its composition and signature in
   the body of its own seeds file — `## Composition` holding one fenced `css` block and `## Signature` one
   fenced `html` block, tokens only, derived from the subject, never picked from a list (there is none). The specimen
   renders them as written, scoped to the direction, and refuses a literal or anything reaching outside the page.
4. **Lock** the chosen direction as seeds in the front matter of `docs/02-reference/design-system.md`: brand and accent
   colour, neutral temperature, chroma and the chroma curve, the lightness ladder, modes, the three families, base size
   and ratio, spacing base and density, radius, elevation, motion, surface, locales, output paths. `ladder`/`chroma-curve` are
   optional; name one only when the direction argues for it. `hue-shift`, `neutral-chroma` and `shadow-tint` (the colour depth) are optional too — hue drift around fixed
   step 9, the neutral's own chroma, shadows tinted to the brand; identity values change no output, so name one
   only when argued for. A `color-accent` colour reaches the page as `--accent2-fill`, `--accent2-soft`,
   `--accent2-text` and `--accent2-fg`, solved like the brand's roles; `none` writes none. Use them when the brief
   names a second colour the page must use. `data-series` is optional too (`0` writes no
   data colours); name it when the brief names a chart. Colour alone never carries a series — keep the label
   beside the colour. `gamut: p3` is optional too; name it only for wide-gamut screens — the sRGB
   fallback must pass. `finish` is an axis: name `gradient`/`grain` for texture; `flat` writes none.
   `dashboard` and `web-game` also write `--num`, `--row-1 … 3` and the solved `--info`/`--idle` status roles.
   `out-js` is optional too: absent writes no module and changes no byte (the path is not hashed). Record each loser
   in § Directions with its reason — rejected work survives. An insisted-on brand colour is a seed; an arbitrary
   value is an `overrides` entry — never re-solved.
5. **Generate** the tokens, then let the verifier keep them in sync:
   ```bash
   node .agents/scripts/design-tokens.mjs docs/02-reference/design-system.md
   node .agents/scripts/verify-docs.mjs --fix
   ```
   The generator writes the named files, stamped; the verifier fails any mismatch. Never
   edit a generated file or type a non-token colour, size or family. `out-js` also writes a tokens module (`export const colours`, `#rrggbb` per
   mode) for a canvas; `check-tokens` reads scripts and inline `<script>` too — never the generated module.
6. **Prove** it on the rendered page, because the static gates cannot see what a browser draws:
   ```bash
   node .agents/scripts/check-contrast.mjs docs/02-reference/design-tokens.css
   node .agents/scripts/check-tokens.mjs <page.html|page.css>
   node .agents/scripts/check-fonts.mjs docs/02-reference/design-system.md   # only when locales holds vi
   node .agents/scripts/design-audit.mjs --url <page> --tokens docs/02-reference/design-tokens.json
   node .agents/scripts/design-audit.mjs --url <page> --shots-only \
     --evidence docs/05-quality/evidence/<story>/shots
   node .agents/scripts/design-audit.mjs --url <page> --tokens docs/02-reference/design-tokens.json \
     --evidence docs/05-quality/evidence/<story>/shots --state ?scene=play --state ?scene=pause --webgl
   node .agents/scripts/design-audit.mjs --url <page> --tokens docs/02-reference/design-tokens.json \
     --evidence docs/05-quality/evidence/<story>/shots --vision achromatopsia --vision deuteranopia
   ```
   `design-audit` reports every computed colour, size, family and radius that is not in the token set, and every control
   whose only boundary is too faint to see: a field or outlined button under 3:1 against its ground is named, whatever
   drew it.
   A recording in `color(display-p3 …)` is judged like `rgb()`, so a wide-gamut page can be proved with `--values`.
   Mark charts `data-chart` and gridlines `data-chart-decor` so the audit holds marks to 3:1 and labels to 4.5:1.
   HUD text is judged on its pixels — the glyphs' neighbourhood over three frames, 5th percentile, lowest counting,
   under 4.5:1 a finding. Fix it with a scrim (`color-mix(in oklab, var(--fg) 70%, transparent)` over the scene), an
   outline (`text-shadow: 0 0 3px var(--bg)`) or a panel (`background: var(--panel)`) — prefer a panel when the scene
   fights back.
   One `fonts:` line names the families — a fallback is a different design. `--shots-only` writes both schemes,
   audits nothing. Look at the screenshots yourself; look at the vision shots yourself — a deuteranope sees
   none of these numbers. A pair below 4.5:1 is a defect, not taste; a faint boundary is the same defect;
   a font without Vietnamese mixes typefaces; a literal at the call site leaks the token set — container `var(--container)`, measure
   `var(--measure)`, only a § Layout length may stay.

## Never

- Never pick a direction silently, and never show a direction you have not run `check-tells.mjs` on.
- Never write a colour, spacing value or font that is not in the token set — no `style="color:#333"`, no one-off px,
  no `min(1200px, …)`, no `60ch`. `check-tokens` sees lengths inside functions and `ch` measures; a token literal in a script fails the same gate.
- Never ship the kit's own palette, or the cream-and-terracotta default, as "the design". `check-tells` fails both.
- Never embed or fetch a web font at render time: name it and fall back.
- Never install a design tool, a CSS framework, a font package or a licence-bound asset without asking.

## Rules

- Vietnamese is a first-class script: run the diacritic line (`ĐẶC BIỆT · xưởng · nghiệp · Ỷ`) through every direction,
  never "Hello". `check-fonts.mjs` fails a family without a Vietnamese subset — in the gate, not the browser.
- Motion is a budget: feedback ≤ 200 ms, entrances ≤ 400 ms. A web-game's `--dur-juice-*` is the one class
  above it; its reduce block collapses every duration to `0ms`, and a literal duration fails the token gate.
- Dark mode is generated, not inverted — its own targets and roles, audited as a mode.
- Two boundary roles, not one: `--line` is decoration (card edges, rules, dividers); `--edge` bounds a control
  (field, select, unfilled button, checkbox) and owes 3:1 (WCAG 2.x SC 1.4.11). A control in `--line` loses its
  boundary on regeneration. Write its width with a token length or drop the border — the width-less `border: solid var(--line)`
  shorthand takes the UA's 3px `medium`, passing only where a token length happens to equal it.
- The gates read HTML and CSS only. A web game is gated like a page; what they cannot see is reviewed by a
  person (see Out of scope).
- Keep the record under ~400 lines — unread, it is not followed.

## Out of scope

- Native token exporters (Swift, Compose, Flutter): the DTCG file is the handoff; a stack pack may take one later.
- Game-world art direction and sprites: the skill states the checklist for game-world art direction; it does not draw the sprites.
- Print (CMYK) layouts: the gates read rendered web pages only.
- Email layouts: an email is not a rendered web page the gates can read.
- Logos: logo generation is commissioned work, not a token.
