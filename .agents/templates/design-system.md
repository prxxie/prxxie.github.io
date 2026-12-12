---
design:                   # 1
direction:                # a lowercase slug, e.g. reconcile-the-record
locales:                  # a list of BCP 47 primary tags, e.g. [en, vi]
color-brand:              # #rrggbb
color-accent:             # #rrggbb or none
color-neutral:            # warm · cool · pure
color-chroma:             # 0 … 1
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
overrides:                # <scale>.<1-12>.<light|dark>=#rrggbb
out-css:                  # a repository-relative path ending .css
out-dtcg:                 # a repository-relative path ending .json
---

# Design system

> The design record for this product. Copy it to `docs/02-reference/design-system.md`, fill the seeds above (they are the
> only source of a value: the generator derives everything else), run `design-tokens.mjs` on this file, then
> `verify-docs.mjs --fix` to fill the two tables it generates. Replace each prompt below; leave no section empty. Write a
> colour seed quoted — unquoted, the `#` opens a comment in the verifier's YAML subset.

## Overview

*Three adjectives that exclude, the credited references from this subject's world, what the product is not, and the one memorable element.*

## Directions

*The three derived directions, the one chosen, and why the other two lost.*

## Colors

*The roles and what may use them; the table below is generated from the seeds, never edited by hand. `--line` is decoration only — a card edge, a rule, a divider, a table line, anything that identifies no control. `--edge` draws every boundary a person must see to find or operate a control — a text field, a select, a button with no fill of its own, a checkbox — and it owes the 3:1 of WCAG 2.x SC 1.4.11; `--line` owes nothing.*

<!-- cpt:design-tokens -->
<!-- /cpt:design-tokens -->

## Typography

*The steps and their work, the families, and the locales they must cover; the table below is generated from the seeds.*

<!-- cpt:design-tokens -->
<!-- /cpt:design-tokens -->

## Layout

*The spacing rhythm, the measure, the gutters and the breakpoints, and which step a component may use.*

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

## The gate

*The commands that must exit 0 before this record counts as green — the generator's `--check`, the contrast gate on the generated CSS, the token gate on each page — and the browser evidence a page owes.*
