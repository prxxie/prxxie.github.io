---
name: cpt-design
description: Decide how a product looks and write it down — derive three directions from the subject's own world, check them against the generated defaults, show them as a specimen with the brief's real words, lock the chosen seeds in docs/02-reference/design-system.md, generate the tokens and prove the rendered page. Use when a product gains a rendered surface (web, mobile, desktop, game UI), when a screen looks wrong for the product, or when a change alters a screen, a colour, a type scale or a logo. Not for diagrams (cpt-visual) and not for writing the screens themselves (cpt-ship).
---

# Design

A page does not look good by accident, and an agent does not look good by instinct: it looks good because someone looked
at the subject, proposed directions that differ, showed them with the product's real words, and let a person choose.
Then the choice becomes about a dozen seeds, the tokens are generated from them, and a gate measures the result.

[ADR-0018](../../../docs/04-decisions/adr/ADR-0018-design-tokens-are-generated-from-seeds.md) is the decision this skill
serves: **derive → check the tells → show → lock → generate → prove**. There is no list of styles to pick from, and no
keyword to search: a finite set of looks gives every product the same twelve pages.

## Inputs

- `docs/00-source/brief.md` — what the product is, who uses it, whose world it belongs to. The specimen is filled from
  its own heading, paragraph and action label, so a vague brief shows up as a vague page.
- `docs/02-reference/screens.md` — the surfaces this product has; a direction with nothing to apply it to is decoration.
- Brand material the client supplied: logo, colours, typefaces, a guideline PDF. It wins over anything you propose.
- `docs/04-decisions/open-questions.md` — a choice that rests on an unanswered question gets `[assumption: OQ-nn]`.

## Outputs

- `docs/02-reference/design-system.md`, from `.agents/templates/design-system.md`: the seeds in the front matter, then
  § Overview, Directions, Colors, Typography, Layout, Elevation, Shapes, Motion, Voice, Components, Do's and Don'ts,
  The gate — every section non-empty, in that order (`verify-docs.mjs` names an empty seed or a missing section).
- The specimen that was shown and chosen: keep it where the project keeps evidence (`docs/05-quality/evidence/…`). At
  full tier an approved specimen is G2 evidence.
- `docs/02-reference/design-assets.md` when assets arrive: logo files, where they live, what each may not be used for.

## Procedure

1. **Derive** three directions from the subject, not from a preference. Read the brief, the screens and the client's
   material, then write three seed sets that differ on at least two of the five axes — read
   [references/axes.md](references/axes.md) for the axes, their values and what each is derived from, and take the seed
   keys and their allowed values from the front matter of `.agents/templates/design-system.md`, which lists every key
   with its range. Ground each direction in the subject's world (a workshop, a hospital queue, a parts ledger) and say
   which reference it credits. Three directions that share four axes are one direction with three names.
   Write each direction's seeds to `docs/05-quality/evidence/<story>/seeds-<direction>.md`, and point that file's
   `out-css` and `out-dtcg` at the same folder (`…/<story>/seeds-<direction>.css` and `.json`): generating while the
   directions are still being compared must never touch the record's own token files. Only the locked direction's
   `out-*` paths change, to `docs/02-reference/design-tokens.css` and `.json`, in step 4.
2. **Check the tells** before anyone sees them. A tell is a generated default: cream ground, terracotta accent, Inter at
   both ends, near-black with one acid accent, the identical rounded card, the ALL-CAPS eyebrow. Run the lint on each
   direction and fix what it finds rather than explaining it away:
   ```bash
   node .agents/scripts/check-tells.mjs <direction-seeds.md>
   ```
   [references/tells.md](references/tells.md) lists every tell with the form the lint measures it in, or `judgement`
   where only a person looking at the page can decide — read those yourself, before showing anything.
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
   Exit `1` names the pair that is too close and the axes they share: go back to step 1 rather than rename a direction.
   The page takes the action label from `--action`, else the brief's `Primary action`, else the first seed locale — and
   says which when it had to invent one. `--preview-fonts` adds one Google Fonts stylesheet for the families the
   directions name, Vietnamese subset included, so the person sees the typefaces rather than one fallback face three
   times; that page needs the network, which it says on itself — which is why it is written to the OS temp directory and
   never into the project, while the specimen kept as evidence is the self-contained one that reaches nothing. Ask the
   person to choose; never choose for them, and never present one direction as "the recommendation" before they look.
4. **Lock** the chosen direction as seeds in the front matter of `docs/02-reference/design-system.md`: brand and accent
   colour, neutral temperature, chroma, modes, the three families, base size and ratio, spacing base and density, radius,
   elevation, motion, locales, output paths. Record the other two directions in § Directions with the reason each lost —
   that paragraph is the only place the rejected work survives. A brand colour the person insists on is a seed, not a
   literal in a stylesheet; an arbitrary value is an `overrides` entry, and an override is never re-solved.
5. **Generate** the tokens, then let the verifier keep them in sync:
   ```bash
   node .agents/scripts/design-tokens.mjs docs/02-reference/design-system.md
   node .agents/scripts/verify-docs.mjs --fix
   ```
   The generator writes the DTCG file and the CSS file the seeds name, both stamped with the seeds' hash; the verifier
   fails when either no longer matches them. Never edit a generated file, and never type a colour, size or family that
   is not a token — that is what `check-tokens` exists to catch on a page.
6. **Prove** it on the rendered page, because the static gates cannot see what a browser draws:
   ```bash
   node .agents/scripts/check-contrast.mjs docs/02-reference/design-tokens.css
   node .agents/scripts/check-tokens.mjs <page.html|page.css>
   node .agents/scripts/check-fonts.mjs docs/02-reference/design-system.md   # only when locales holds vi
   node .agents/scripts/design-audit.mjs --url <page> --tokens docs/02-reference/design-tokens.json
   node .agents/scripts/design-audit.mjs --url <page> --shots-only \
     --evidence docs/05-quality/evidence/<story>/shots
   ```
   `design-audit` reports every computed colour, size, family and radius that is not in the token set, and every control
   whose only boundary is too faint to see: a text field or an outlined button whose border and fill both sit under 3:1
   against the ground it sits on is named, whatever token drew it, because a page can pass every token gate and still
   fade its fields. It also prints one
   `fonts:` line naming the families the page declared and which of them this machine really rendered — a direction
   shown in a fallback face is a different design, so say so before anyone chooses. `--shots-only` audits nothing and
   needs no token set: point `--url` at the specimen (`design-specimen.html`) or at the page you built, and it writes
   both schemes at 375, 768 and 1280 px. Then look at the screenshots yourself. A pair below 4.5:1 is a defect, not a
   taste difference; a faint control boundary is the same defect on the thing a person has to find and use; a font
   without a Vietnamese subset silently mixes two typefaces in one word; a literal at the call
   site is the token set leaking into the page — the container is `var(--container)` and the readable measure is
   `var(--measure)`, and only a length the record declares in § Layout may stay one.

## Never

- Never pick a direction silently, and never show a direction you have not run `check-tells.mjs` on.
- Never write a colour, spacing value or font that is not in the token set — no `style="color:#333"`, no one-off px,
  no `min(1200px, …)`, no `60ch`. `check-tokens` sees a length inside a CSS function and a `ch` measure now.
- Never ship the kit's own palette, or the cream-and-terracotta default, as "the design". `check-tells` fails both.
- Never embed a web font in a page the kit generates, and never fetch one at render time: name it and fall back.
- Never install a design tool, a CSS framework, a font package or a licence-bound asset without asking.

## Rules

- Vietnamese is a first-class script: run the diacritic line (`ĐẶC BIỆT · xưởng · nghiệp · Ỷ`) through every direction,
  never "Hello". `check-fonts.mjs` reads the generated list `fonts-vi.csv`, so a family without a Vietnamese subset is a
  failure rather than a surprise in the browser.
- Motion is a budget, not a decoration: feedback ≤ 200 ms, entrances ≤ 400 ms, nothing outside
  `prefers-reduced-motion: no-preference` that carries meaning.
- Dark mode is generated, not inverted: it has its own lightness targets and the same roles, so it is audited as its own
  mode. A screen that only looks right in light mode is half a screen.
- Two boundary roles, not one: `--line` is decoration — card edges, rules, dividers, table lines — and `--edge` is the
  boundary of a control (a field, a select, an unfilled button, a checkbox), which owes 3:1 (WCAG 2.x SC 1.4.11). A
  control drawn in `--line` loses that boundary once the tokens are regenerated.
- The gates read HTML and CSS. For a native surface (mobile, desktop, game UI) the token set is the source and the
  mapping into the platform's format is recorded in § The gate; the scripts do not replace that review.
- Keep the record under ~400 lines. A design system nobody finishes reading is a design system nobody follows.
