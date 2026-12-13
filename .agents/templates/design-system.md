---
design:                   # 1
direction:                # a lowercase slug, e.g. reconcile-the-record
locales:                  # a list of BCP 47 primary tags, e.g. [en, vi]
color-brand:              # #rrggbb
color-accent:             # #rrggbb or none — only when it is a colour does it also write --accent2-fill, --accent2-soft, --accent2-text and --accent2-fg, solved like the brand roles
color-neutral:            # warm · cool · pure
color-chroma:             # 0 … 1
ladder:                   # even · high-key · low-key
chroma-curve:             # bell · even · vivid · muted
hue-shift:                # -30 … 30 (degrees)
neutral-chroma:           # 0 … 0.04
shadow-tint:              # 0 … 1
data-series:              # 0 … 8 — how many categorical series colours to write; 0 writes no data colours
gamut:                    # srgb · p3
finish:                   # flat · gradient · grain
ground-tint:              # 0 … 1 — chroma of neutral steps 1–3 toward the color-neutral hue, plus up to 0.04 lower lightness in light mode; 0 is today's output
ground-default:           # light · dark
modes:                    # [light] or [light, dark]
font-display:             # a family name
font-body:                # a family name
font-mono:                # a family name or none
type-base:                # 14 … 20 (px)
type-ratio:               # 1.067 … 1.5
space-base:               # 4 or 8
density:                  # compact · regular · airy
radius:                   # 0 … 24 (px)
elevation:                # flat · soft · layered
motion:                   # 0 … 3
surface:                  # page · dashboard · web-game
overrides:                # <scale>.<1-12>.<light|dark>=#rrggbb
out-css:                  # a repository-relative path ending .css
out-dtcg:                 # a repository-relative path ending .json
out-js:                   # a repository-relative path ending .js or .mjs
---

# Design system

> The design record for this product. Copy it to `docs/02-reference/design-system.md`, fill the seeds above (they are the
> only source of a value: the generator derives everything else), run `design-tokens.mjs` on this file, then
> `verify-docs.mjs --fix` to fill the two tables it generates. Replace each prompt below; leave no section empty. Write a
> colour seed quoted — unquoted, the `#` opens a comment in the verifier's YAML subset.

## Overview

*Three adjectives that exclude, the credited references from this subject's world, what the product is not, the surface this product is (`page`, `dashboard` or `web-game`), and each direction's composition and signature element in words — the fragment that draws them (`## Composition`, `## Signature`) lives in the direction's seeds file.*

## Directions

*The three derived directions — each with its composition and signature element recorded in words — the one chosen, and why the other two lost.*

## Colors

*The roles and what may use them; the table below is generated from the seeds, never edited by hand. `--line` is decoration only — a card edge, a rule, a divider, a table line, anything that identifies no control. `--edge` draws every boundary a person must see to find or operate a control — a text field, a select, a button with no fill of its own, a checkbox — and it owes the 3:1 of WCAG 2.x SC 1.4.11; `--line` owes nothing. At `surface: dashboard` or `web-game` the record also writes `--info` and `--idle` — `--info` and `--idle` are status roles for a dashboard or a game (US-DSN-024): the blue that says something needs attention and the quiet grey that says nothing is happening, each solved to 4.5:1 like the other statuses.*

<!-- cpt:design-tokens -->
<!-- /cpt:design-tokens -->

## Typography

*The steps and their work, the families, and the locales they must cover; the table below is generated from the seeds.* Figures that must align in a column are set with `font-feature-settings: var(--num)` — tabular, lining figures a face without `tnum` simply ignores — written only at `surface: dashboard` or `web-game` (US-DSN-024), like the row heights in Layout.

<!-- cpt:design-tokens -->
<!-- /cpt:design-tokens -->

## Layout

*The spacing rhythm, the measure, the gutters and the breakpoints, and which step a component may use.* A table row takes `min-height: var(--row-1 … 3)` (US-DSN-024): a line box plus two paddings following the density, never under 24px — a floor content can grow past, not a fixed height, and written only at the dense surfaces.

## Elevation

*Which surfaces lift, by how much, and what a lift means here.*

## Shapes

*The radii and the edges: what is square, what is round, and why.*

## Motion

*The durations and easing per interaction class, and what never animates.*

## Voice

*Tone in labels, buttons and errors, with one line that was rejected and why.*

## Components

*Every component and its eight states — default, hover, focus-visible, active, disabled, loading, empty, error.*

## Do's and Don'ts

*What a screen must and must not do, including every waived tell and the reason it was waived.*

- Mark every chart `data-chart` and every decorative gridline `data-chart-decor`: the audit then holds each mark
  to 3:1 (SC 1.4.11) and each label to 4.5:1 (SC 1.4.3) against its ground — an unmarked SVG is not judged, and a
  bar painted in `--panel` is invisible to every other gate (US-DSN-023).

## The gate

*The commands that must exit 0 before this record counts as green — the generator's `--check`, the contrast gate on the generated CSS, the token gate on each page — and the browser evidence a page owes.*
