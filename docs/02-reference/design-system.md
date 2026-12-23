---
design: 1
direction: signal-grid
locales: [en, vi]
color-brand: "#c9f45a"
color-accent: none
color-neutral: green-tinted
color-chroma: 0.72
chroma-curve: bell
ladder: low-key
finish: flat
ground-tint: 0.2
ground-default: dark
modes: [light, dark]
font-display: IBM Plex Sans
font-body: IBM Plex Sans
font-mono: JetBrains Mono
type-base: 17
type-ratio: 1.2
space-base: 4
density: airy
radius: 2
elevation: flat
motion: 3
surface: page
overrides:
out-css: docs/02-reference/design-tokens.css
out-dtcg: docs/02-reference/design-tokens.json
---

# Design system

> The design record for `prxxie.github.io`. The seeds above record the `signal-grid` direction prepared as a
> redesign preview on 2026-12-22 (pending the owner's review via the Tailscale preview). It supersedes the
> `warm-paper` direction chosen on 2026-12-13. `locales` keeps `vi` although the UI is English-only today
> (brief W6): every family must still set Vietnamese.

## Overview

**Technical editorial with a signal accent — not a terminal costume, not a startup landing page.**

The redesign moves from warm paper and serif display type to a dark, green-tinted ink ground with a faint
72 px blueprint grid, a single electric lime accent, sharp 2–6 px corners and IBM Plex Sans set tight and
heavy for display. JetBrains Mono carries the system voice: kickers, dates, tags, nav, status rows and
metadata. The page reads like a systems ledger crossed with an engineering journal.

What it is not: a rounded card dashboard, a blue SaaS landing page, a gradient/glass showcase, or a fake shell
prompt. The lime accent is a signal, not decoration: it marks links, the one filled call to action, the current
nav item, section marks and the pulsing status dots. Everything else is ink, bone, and hairlines.

The memorable element is the home hero: the owner's name in oversized sans (`Pham Thanh` in ink, `Chung` in
lime), the CV summary at a comfortable measure, and a bordered "core stacks" ledger aligned to the hero's
baseline. Below it a wrapping "toolbelt" of skills as mono chips, then numbered rows for writing and work.

## Colors

Roles:

- `--bg` page ground; `--panel` cards, panels and code blocks; `--accent-soft` hover/selected wash.
- `--fg` all primary text; `--muted` secondary text (summary, dates, meta, footer, labels). Never body copy alone
  where the information is primary.
- `--accent-text` links, current nav, section marks and emphasis; `--accent` mirrors it for the brand.
- `--accent-fill` is a surface behind `--accent-fg` only (the `Email me` button, selection): never text on the
  ground. `--edge` draws every control boundary (theme toggle, ghost buttons, chips) and clears 3:1.
- `--line` is decoration only: rules, borders, the background grid. `--focus` is the 2 px focus ring.
- `--success`, `--warning`, `--danger` only for callouts inside posts.

| Role | Dark (base) | Light |
|---|---|---|
| `--bg` | `#0b0e0c` | `#f2f0e6` |
| `--panel` | `#131814` | `#fbfaf2` |
| `--fg` | `#eef0e4` | `#121611` |
| `--muted` | `#a4ab9c` | `#545b52` |
| `--line` | `#262d27` | `#d2cfc0` |
| `--edge` | `#7b857a` | `#6f776c` |
| `--accent` / `--accent-text` | `#c9f45a` | `#375700` |
| `--accent-fill` | `#c9f45a` | `#c3ef3f` |
| `--accent-fg` | `#0c1206` | `#0d1204` |
| `--accent-soft` | `#1b2416` | `#e4f2bd` |
| `--focus` | `#c9f45a` | `#375700` |
| `--success` | `#a8e06a` | `#2f5a18` |
| `--warning` | `#f0cc6a` | `#6b4e00` |
| `--danger` | `#ff9b8a` | `#963527` |

Contrast (WCAG 2.x): `--fg` on `--bg` 16.8:1 dark / 16.0:1 light; `--muted` 8.2 / 6.1; `--accent-text` 15.3 /
7.3; `--accent-fg` on `--accent-fill` 15.0 / 14.2; `--edge` 5.1 / 4.1; `--focus` 15.3 / 7.3.

## Typography

- **IBM Plex Sans** (display + body): `h1`–`h3`, name, buttons, body. Headings are 700 with tight tracking
  (`-0.03em` on h1, `-0.045em` on the home name); body 400/600.
- **JetBrains Mono** (mono): kickers, nav, dates, tags, metadata, code, status ledger, chips, footer meta.
- Playfair Display remains in `public/fonts/` but is no longer loaded or used in this direction.

| Token | Size | Use |
|---|---|---|
| `--fs-1` | 12px | reserved micro label |
| `--fs-2` | 14px | mono labels, dates, tags, nav, footer, code |
| `--fs-3` | 17px | body, hero summary on mobile, inline code |
| `--fs-4` | 20px | lead, summary, h3, post titles on mobile |
| `--fs-5` | 28px | h2, post titles from 40rem |
| `--fs-6` | 40px | page h1 and post title |
| `--fs-7` | `clamp(44px, 11vw, 108px)` | home name and 404 numeral |

Line height: 1.65 body, 1.08 headings, 0.92 on the home name. Kickers are lowercase mono with an accent square,
never ALL-CAPS letter-spaced eyebrows.

## Layout

- Rhythm: `--space-1` 4 px, 2 8, 3 12, 4 16, 5 24, 6 32, 7 48, 8 64, 9 96. Inside components `--space-1`…`--space-4`;
  between sections `--space-7`/`--space-8`.
- Container: `--container` 1280 px; gutters `--space-4` below 40 rem, `--space-5` from 40 rem.
- Measure: running text and `.prose` capped at `--measure` 68 ch; post column 52 rem.
- Breakpoints: `40rem` (tablet: gutters widen, skill/card grids to 2 columns, hero summary grows) and `64rem`
  (desktop: home hero 1.45fr + 20 rem panel, About sticky 12 rem nav, card grid 3 columns, About pairs 2 columns).
- Background: body carries a 72 px square grid drawn from `color-mix` of `--line` at 42%, fixed behind content;
  panels and header are opaque or blurred.
- Stroke widths: 1 px rules/borders, 2 px focus outline (offset 2 px), 2 px accent bars on panels/cards.
- DOM order never changes with breakpoint; only placement does.
- Page layouts:
  - Home: hero (kicker, two-line name, summary, CTAs, core-stacks panel), toolbelt chips, latest posts rows,
    featured project cards. Sections appear only when they have content.
  - About: sticky "on this page" index beside numbered sections Summary / Skills / Certifications / Languages /
    Contact; contact is a `--panel` block.
  - Blog and tag pages: page head, count, numbered post rows with title, description, date and tag chips.
  - Post: back link, kicker, title, meta row, prose, back-to-blog button.
  - Projects: page head; cards grid or a `--panel` empty state with a GitHub next step.
  - 404: large accent numeral, message and home button.

## Elevation

`flat`: no shadows (`--shadow-1 … 3` are `none`). Surfaces separate by `--panel`, 1 px `--line` borders and
accent top bars; hover changes border colour or reveals the accent bar, never lifts.

## Shapes

`--radius-1` 2 px for chips, inline code and small inputs; `--radius-2` 6 px for panels, cards, buttons and the
theme toggle; `--radius-3` 999 px for status dots. Panels are sharp and architectural; no large soft corners.

## Motion

Motion seed 3 — almost still. `--dur-1` 160 ms for hover/focus transitions, `--dur-2` 260 ms reserved,
`--dur-3` 600 ms for the brand typing reveal and caret blink. Status dots pulse a ring over 2.4 s. Nothing
animates on scroll and the theme switch never animates. Under `prefers-reduced-motion: reduce` the brand typing,
caret, pulse ring and transitions are off; the brand renders fully and dots stay solid.

## Voice

Plain first-person English, short sentences, the vocabulary of an engineer writing for engineers. Labels say
what happens: "Email me", "More about me", "All posts", "View repo", "Live demo", "See code on GitHub",
"Switch to dark theme". Empty and error states state the fact and the next step.

## Components

States: D default · H hover · F focus-visible · A active · X disabled · L loading · E empty · R error. A static
site has no loading state and no form errors; `—` means the state cannot occur.

| Component | D | H | F | A | X | L | E | R |
|-----------|---|---|---|---|---|---|---|---|
| Text link | `--accent-text`, underlined | underline 2 px | `--focus` outline | `--fg` | — | — | — | — |
| Nav item | mono `--fs-2`, `--muted`, lowercase | `--fg` | `--focus` outline | current: `--accent-text` + 2 px underline, `aria-current="page"` | — | — | — | — |
| Theme toggle | 36 px square, 1 px `--edge`, `--fg` icon | `--accent-soft` ground, accent border | `--focus` outline | — | — | — | — | — |
| Filled button | `--accent-fill`, `--accent-fg`, 1 px `--edge`, `--radius-2` | `--accent-soft` ground, `--fg` text, accent border | `--focus` outline | translateY(1px) | — | — | — | — |
| Ghost button | transparent, `--fg`, 1 px `--edge` | `--accent-soft`, accent text/border | `--focus` outline | translateY(1px) | — | — | — | — |
| Post row | numbered mono index, title, description, meta/chips | title `--accent-text`, arrow shifts | `--focus` outline | — | — | — | "No posts yet." | — |
| Chip | mono `--fs-2`, 1 px `--line`, `--radius-1`, `--muted` | accent text/border | `--focus` outline | — | — | — | — | — |
| Core-stacks panel | `--panel`, 1 px `--line`, 2 px accent top bar, pulsing dots + words | — | — | — | — | — | — | — |
| Project card | `--panel`, 1 px `--line`, `--radius-2`, top bar hidden | `--edge` border, accent top bar | `--focus` outline on links | — | — | — | "Projects are on the way." + GitHub link | — |
| Code block | `--panel`, 1 px `--line`, `--radius-2`, mono `--fs-2`, scrolls inside | — | `--focus` outline | — | — | — | — | — |
| 404 page | accent `404`, heading, home button | — | — | — | — | — | — | the page itself is the error state |

## Do's and Don'ts

- Do use only tokens from `design-tokens.css`: no hex, no px font size at a call site, no raw colour outside the
  two breakpoints and stroke widths listed above.
- Do keep `--accent-fill` as a surface behind `--accent-fg` only. Use `--accent-text` for text/links, `--focus`
  for rings, `--edge` for control boundaries.
- Do test every page in both modes and at 375, 768 and 1280 px.
- Do keep the accent budget to one lime signal per view hierarchy level; the background grid uses `--line` only.
- Don't add gradients, illustrations, shadows, glass cards or a second accent colour.
- Don't put an ALL-CAPS, letter-spaced eyebrow above sections; use the lowercase mono kicker with an accent square.
- Don't make every section a card: panels are the hero ledger, project cards, the contact block and empty states.
- Don't load a font from a CDN or add a client script beyond the theme toggle and analytics beacon.

## The gate

The old design generator scripts (`design-tokens.mjs`, `check-tells.mjs`, `check-fonts.mjs`, `check-contrast.mjs`,
`check-tokens.mjs`, `design-audit.mjs`) were retired with CPT kit 4.0.1; tokens are maintained by hand in
`docs/02-reference/design-tokens.css` and derived into `src/styles/tokens.css`.

Must pass before this record counts as green:

| Checked by | What it proves |
|------------|----------------|
| `node scripts/derive-tokens.mjs` | `src/styles/tokens.css` matches the token source |
| `pnpm test` (`tests/unit/`) | content, profile, SEO, RSS, theme helpers unchanged |
| `pnpm check` | Astro/TypeScript diagnostics clean |
| `pnpm build` + `node scripts/check-links.mjs dist` | static build succeeds and internal links resolve |
| `node .agents/scripts/verify-docs.mjs` | docs contracts and generated blocks stay valid |
| visual pass at 375 / 768 / 1280 px in light and dark | layout, focus and contrast hold in both modes |

All token pairs above are checked against the ratios in § Colors (Oracle: the values listed there and the
`tests/unit/` suite).
