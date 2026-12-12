---
design: 1
direction: technical-book
locales: [en, vi]
color-brand: "#a8c8b4"
color-accent: none
color-neutral: warm
color-chroma: 0.4
ground-tint: 0.25
ground-default: light
modes: [light, dark]
font-display: Newsreader
font-body: Literata
font-mono: Source Code Pro
type-base: 18
type-ratio: 1.25
space-base: 8
density: airy
radius: 4
elevation: soft
motion: 1
overrides:
out-css: docs/02-reference/design-tokens.css
out-dtcg: docs/02-reference/design-tokens.json
---

# Design system

> The design record for `prxxie.github.io`. The seeds above are the only source of a value; `design-tokens.mjs`
> derives everything else. Chosen by the owner on 2026-12-12 from the specimen in
> [`05-quality/evidence/US-FND-003/`](../05-quality/evidence/US-FND-003/design-specimen.html). `locales` holds `vi`
> although the UI is English-only today (brief W6): an assumption that the "Vietnamese / bilingual later" of brief § 9
> will happen, so every family must already set Vietnamese [inferred]. It narrows the font pool and nothing else.

## Overview

**Literate, calm, unhurried — not a dashboard, not a startup landing page, not a terminal cosplay.**

The subject argued for *type genre* first: the site is mostly reading (blog posts, a CV timeline, short project
descriptions), written by a backend architect for recruiters, clients and other engineers. So the direction is drawn
from the printed engineering book — the O'Reilly / Pragmatic Bookshelf shelf — and Edward Tufte's handouts: a serif
made for long reading on screens (Literata, designed for Google Play Books; Newsreader, by Production Type for reading
on screen), wide margins, a warm page-white ground, and one pale cloth-binding green as the only colour.

What it is not: a portfolio grid of shiny cards, a hero with a gradient, a "hire me" page that shouts. The colour is
quiet on purpose: the accent fill sits at 1.7:1 on the ground, so it marks, it never calls. Links and focus carry the
solved, darker green; buttons are rare.

The one memorable element: **the post page reads like a book page** — Newsreader headings over Literata text at 18 px on
a 75-character measure, with generous space between sections.

## Directions

Three directions were derived on 2026-12-12 and shown side by side. The owner chose from the network preview with the
real typefaces — kept as `shots/design-preview-*.png` (Source Code Pro and IBM Plex Mono fell back there); the
`shots/design-specimen-*.png` files are the self-contained specimen and show system fallback faces only. All three
passed `check-tells.mjs` and `check-fonts.mjs`; every pair differs on all five axes.

| Direction | Credited to | temperature | contrast | type-genre | density | shape | Outcome |
|-----------|-------------|-------------|----------|------------|---------|-------|---------|
| A — man-page | IETF RFC text pages, Unix `man` pages | pure | loud (ink blue `#1d3b8f`) | monospace (JetBrains Mono / IBM Plex Sans) | compact | square | not chosen |
| **B — technical-book** | O'Reilly books, Tufte handouts | warm | quiet (`#a8c8b4`) | serif (Newsreader / Literata) | airy | soft (4 px) | **chosen** |
| C — system-diagram | architect's blueprint, C4 container diagrams | cool, dark by default | measured (steel blue) | sans-serif (Be Vietnam Pro) | regular | round (12 px) | not chosen |

- **A — man-page** lost: the owner chose B without a stated reason. What it would have brought — a dense, exact
  reference-page look with monospace headings and a loud ink-blue — favours scanning over reading, and this site is
  mostly reading.
- **C — system-diagram** lost: the owner chose B without a stated reason. What it would have brought — a navy
  blueprint ground by default and rounded boxes for the timeline and project cards — makes the site look like a
  system, where B makes it look like writing.
- B's first derivation used a warmer paper ground (`ground-tint 0.5`, `--bg #fff3e6`) and failed `cream-ground`
  (ΔE_ok 0.017). It was re-derived from bright book stock rather than tinted paper: `ground-tint 0.25` gives
  `--bg #fff7ee`, and the pale green fill replaced the first, louder `#2f6b4f` so the direction holds the `quiet` end.

## Colors

Roles and what may use them:

- `--bg` the page; `--panel` code blocks, the project card body and the timeline marker; `--accent-soft` the background
  of a highlighted line or `:target` heading.
- `--fg` all text; `--muted` dates, reading time, tag counts, footer text — never body copy.
- `--accent` / `--accent-text` links, the current nav item, the timeline year. It is the brand solved to ≥ 4.5:1.
- `--accent-fill` the brand itself — a filled button or a selected tag chip, with `--accent-fg` on it. It is 1.7:1 on
  the ground, so a filled control also needs `--edge` around it; never use it as text or as the only sign of state.
- `--focus` the focus ring only. `--success`, `--warning`, `--danger` only in callouts inside posts (note / warning).
- `--line` is decoration only — a card edge, a rule, a divider, a table line, anything that identifies no control.
  `--edge` draws every boundary a person must see to find or operate a control — the theme toggle, any button with no
  fill of its own — and owes the 3:1 of WCAG 2.x SC 1.4.11; `--line` owes nothing.

<!-- cpt:design-tokens -->
| Role | Scale step | Light | Dark |
|---|---|---|---|
| `--accent` | `brand.11` | `#44584c` | `#aec4b6` |
| `--accent-fg` | solved | `#2e2e2d` | `#120c06` |
| `--accent-fill` | `brand.9` | `#a8c8b4` | `#a8c8b4` |
| `--accent-soft` | `brand.3` | `#e7f1ea` | `#1a211d` |
| `--accent-text` | `brand.11` | `#44584c` | `#aec4b6` |
| `--bg` | `neutral.1` | `#fff7ee` | `#120c06` |
| `--danger` | `danger.11` | `#684a42` | `#d8b5ab` |
| `--edge` | `neutral.7` | `#8b8986` | `#6c6a67` |
| `--fg` | `neutral.12` | `#2e2e2d` | `#f3f1f0` |
| `--focus` | `brand.8` | `#71907d` | `#6a8976` |
| `--line` | `neutral.6` | `#cdcbc8` | `#494745` |
| `--muted` | `neutral.11` | `#545250` | `#bfbdbb` |
| `--panel` | `neutral.2` | `#f9f2ea` | `#1a1510` |
| `--success` | `success.11` | `#4b583e` | `#b5c4a7` |
| `--warning` | `warning.11` | `#605037` | `#cdbb9f` |
<!-- /cpt:design-tokens -->

## Typography

Newsreader (display) sets `h1`–`h3` and the name on the home page; Literata (body) sets everything else, including nav
and buttons; Source Code Pro sets inline code and code blocks. All three ship a Vietnamese subset (`check-fonts.mjs`).

| Step | Use |
|------|-----|
| `--fs-1` | footnote markers only — too small for a line of text |
| `--fs-2` | dates, tags, reading time, footer, code blocks |
| `--fs-3` | body text, nav, buttons, inline code |
| `--fs-4` | `h3`, the post summary / lead paragraph |
| `--fs-5` | `h2` |
| `--fs-6` | page `h1` (post title, "About", "Blog", "Projects") |
| `--fs-7` | the owner's name on the home page only |

Line height: 1.6 for body text, 1.2 for headings. Headings are sentence case, never ALL CAPS.

<!-- cpt:design-tokens -->
| Type step | Size | Family |
|---|---|---|
| `--fs-1` | `11.52px` | — |
| `--fs-2` | `14.4px` | — |
| `--fs-3` | `18px` | — |
| `--fs-4` | `22.5px` | — |
| `--fs-5` | `28.13px` | — |
| `--fs-6` | `35.16px` | — |
| `--fs-7` | `43.95px` | — |
| `--f-body` | — | `Literata, serif` |
| `--f-display` | — | `Newsreader, serif` |
| `--f-mono` | — | `Source Code Pro, monospace` |
<!-- /cpt:design-tokens -->

## Layout

- Rhythm: `--space-*` only. Inside a component `--space-1`…`--space-4`; between blocks of a page `--space-5`…`--space-6`;
  between page sections and around header and footer `--space-7`…`--space-8`.
- Measure: running text (post body, about summary, list of posts) is capped at `var(--measure)`.
- Container: the header, footer and the project grid are capped at `var(--container)` with `--space-4` gutters
  (`--space-5` from the tablet breakpoint).
- Breakpoints: `40rem` (tablet: project grid goes to 2 columns, gutters widen) and `64rem` (desktop: project grid 3
  columns, the timeline puts the period beside the entry instead of above it).
- Single column below `40rem`; nothing scrolls sideways at 320 px except a code block, which scrolls inside itself.
- Stroke widths are not tokens: borders and rules are `1px`, the focus outline `2px` with a `2px` offset.

### Declared length exceptions

| Value | Where | Why |
|-------|-------|-----|
| `40rem` | `@media` in page and component CSS | tablet breakpoint — a media query cannot read a custom property |
| `64rem` | `@media` in page and component CSS | desktop breakpoint — a media query cannot read a custom property |

## Elevation

`soft`: only a project card lifts — `--shadow-1` at rest, `--shadow-2` on hover. A lift means "this whole box is one
link". Nothing else lifts: posts, timeline entries, code blocks and the header are flat on the page, separated by
space and `--line` rules, as in a book. `--shadow-3` is unused.

## Shapes

`--radius-1` (4 px) for project cards, code blocks, tag chips and buttons — a corner softened like a trimmed page, not
rounded. `--radius-2` and `--radius-3` are unused. Rules, the timeline line, images and the header are square.

## Motion

Motion seed 1 — almost still. `--dur-1` (120 ms) for colour change on hover and the card lift; `--dur-2` (180 ms) for
nothing yet; `--dur-3` (240 ms) is the ceiling for any future entrance. Easing `ease-out`. Every transition sits inside
`@media (prefers-reduced-motion: no-preference)`. The theme switch never animates; nothing animates on scroll or on load.

## Voice

Plain first-person English, short sentences, the vocabulary of an engineer writing for engineers. Labels say what
happens: "Email me", "View repo", "Live demo", "All posts", "Switch to dark theme". Empty and error states state the
fact and the next step: "No projects yet — they appear here as they go live." / "Page not found. Go to the home page."

Rejected: "Let's build something amazing together! 🚀" — marketing, an emoji, and a promise with no content; the
contact line is the address itself.

## Components

States: D default · H hover · F focus-visible · A active · X disabled · L loading · E empty · R error. A static site has
no loading state and no form errors; `—` means the state cannot occur.

| Component | D | H | F | A | X | L | E | R |
|-----------|---|---|---|---|---|---|---|---|
| Text link | `--accent`, underlined | underline thickens | `--focus` outline | `--fg` | — | — | — | — |
| Nav item | `--fg`, no underline | `--accent` | `--focus` outline | current page: `--accent`, underline, `aria-current="page"` | — | — | — | — |
| Theme toggle (button, no fill) | `--fg` icon, 1 px `--edge` border, `--radius-1` | `--accent-soft` ground | `--focus` outline | `--panel` ground | — | — | — | — |
| Filled button (rare) | `--accent-fill`, `--accent-fg`, 1 px `--edge` | `--accent-soft` border | `--focus` outline | `--panel` | `--muted` text, no fill | — | — | — |
| Post list item | title `--fs-4` display face, date and tags `--fs-2` `--muted` | title `--accent` | `--focus` outline on the title link | — | — | — | "No posts yet." | — |
| Tag chip | `--fs-2`, 1 px `--line`, `--radius-1` | `--accent` text | `--focus` outline | current tag: `--accent-fill` + `--accent-fg`, 1 px `--edge`, `aria-current="page"` | — | — | — | — |
| Project card | `--panel`, 1 px `--line`, `--shadow-1` | `--shadow-2` | `--focus` outline on the card's main link | — | — | — | "No projects yet — they appear here as they go live." | — |
| Timeline entry | period `--accent` `--fs-2`, role `--fs-4`, rule `--line` | — | — | — | — | — | — | — |
| Code block | `--panel`, `--f-mono` `--fs-2`, `--radius-1`, scrolls inside | — | scroll region focusable with `--focus` outline | — | — | — | — | — |
| 404 page | heading "Page not found", link home | — | — | — | — | — | — | the page itself is the error state |

## Do's and Don'ts

- Do use only tokens from `design-tokens.css`: no hex, no px font size, no `ch` or px width at a call site except the
  two breakpoints in § Layout.
- Do keep `--accent-fill` (1.7:1 on the ground) as a surface behind `--accent-fg` text only. Focus rings use `--focus`;
  link underlines and the current-nav marker use `--accent`; a control boundary or a selected state uses `--edge` —
  never `--accent-fill`, which fails WCAG 2.2 SC 1.4.11 on its own.
- Do test every page in both modes; dark is generated with its own lightness targets, not inverted.
- Don't put an ALL-CAPS, letter-spaced eyebrow above sections (`allcaps-eyebrow` — judged on each rendered page).
- Don't make every section a card: only projects are cards.
- Don't add a second colour, a gradient, or an illustration; the colour budget is one pale green.
- Don't load a font from a CDN or ship one without the decision in [OQ-04](../04-decisions/open-questions.md).

No tell is waived.

## The gate

Must exit 0 before this record counts as green:

| Checked by | What it proves |
|------------|----------------|
| `node .agents/scripts/design-tokens.mjs docs/02-reference/design-system.md --check` | the token files match the seeds |
| `node .agents/scripts/check-tells.mjs docs/02-reference/design-system.md` | no generated default, none waived |
| `node .agents/scripts/check-fonts.mjs docs/02-reference/design-system.md` | every family sets Vietnamese |
| `node .agents/scripts/check-contrast.mjs docs/02-reference/design-tokens.css` | every text pair ≥ 4.5:1, `--edge` and `--focus` ≥ 3:1, both modes |
| `node .agents/scripts/verify-docs.mjs` | sections present and in order, generated tables current |

Each built page owes, from US-FND-003 on (no page exists before US-FND-001):

```bash
node .agents/scripts/check-tokens.mjs dist/<page>.html
node .agents/scripts/design-audit.mjs --url http://localhost:4321/<page> --tokens docs/02-reference/design-tokens.json
```

with the `fonts:` line showing Newsreader, Literata and — on a page with code — Source Code Pro loaded, not fallen
back, and a review look at both modes at 375, 768 and 1280 px. How the generated tokens reach `src/styles/tokens.css`
and the `data-theme` toggle is [OQ-03](../04-decisions/open-questions.md).
