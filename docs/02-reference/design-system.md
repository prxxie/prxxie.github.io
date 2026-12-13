---
design: 1
direction: warm-paper
locales: [en, vi]
color-brand: "#d97757"
color-accent: none
color-neutral: warm
color-chroma: 0.55
chroma-curve: bell
ladder: high-key
finish: flat
ground-tint: 0.35
ground-default: light
modes: [light, dark]
font-display: Playfair Display
font-body: IBM Plex Sans
font-mono: JetBrains Mono
type-base: 18
type-ratio: 1.25
space-base: 8
density: airy
radius: 12
elevation: flat
motion: 3
surface: page
overrides:
out-css: docs/02-reference/design-tokens.css
out-dtcg: docs/02-reference/design-tokens.json
---

# Design system

> The design record for `prxxie.github.io`. The seeds above are the only source of a value; `design-tokens.mjs`
> derives everything else. Redesign chosen by the owner on 2026-12-13 from the specimen in
> [`05-quality/evidence/redesign-2026-12/`](../05-quality/evidence/redesign-2026-12/design-specimen.html),
> superseding the `technical-book` direction chosen on 2026-12-12 (its specimen stays in
> `05-quality/evidence/US-FND-003/`). Later the same day the owner replaced the style with a warm paper
> direction (`warm-paper`, below) referencing Anthropic, keeping the control-room layout. `locales` holds `vi`
> although the UI is English-only today (brief W6): an assumption that the "Vietnamese / bilingual later" of brief § 9
> will happen, so every family must already set Vietnamese [inferred]. It narrows the font pool and nothing else.

## Overview

**Warm, editorial, unhurried — not a console, not a startup landing page, not a book clone.**

The owner asked for warm paper referencing Anthropic: a cream paper ground, warm near-black ink, one clay
accent, serif display type and generous air — the editorial surface Anthropic and Claude are recognised by.
That style now carries the control-room layout derived earlier the same day: the console survives only as
small mono details (the status ledger, dates, code), while headings are Playfair Display — a more artistic,
high-contrast editorial serif than the Fraunces it replaced — and body is IBM Plex Sans at an airy density.
The dark mode is a generated warm dark brown, not an inversion of the paper.

What it is not: a cold blue dashboard, a portfolio grid of shiny cards, or a terminal costume with fake shell
prompts. The clay marks links, focus and the one filled call to action; it never shouts. Buttons are rare.

The one memorable element: **the home page opens as one paper panel** — the name in Playfair Display serif, the full
summary at text measure, an `Email me` filled clay button beside "More about me", and at the panel's side a
status ledger (`node`, `kafka`, `k8s · aws`) with a live dot plus its word on every row. The post page reads
as a magazine column: serif title, date and tags as metadata chips, sans body inside the measure, code in a panel.

## Directions

Three directions were derived on 2026-12-13 for the redesign and shown side by side in
[`05-quality/evidence/redesign-2026-12/`](../05-quality/evidence/redesign-2026-12/design-specimen.html). The owner
chose direction B from the network preview with the real typefaces (`--preview-fonts`, kept outside the repo).
All three passed `check-tells.mjs` and `check-fonts.mjs`; every pair differs on all eight axes.

| Direction | Credited to | temperature | contrast | type-genre | density | shape | Outcome |
|-----------|-------------|-------------|----------|------------|---------|-------|---------|
| A — title-block | Engineering drawing title block, DIN spec sheet | pure | loud (ink blue `#1d3b8f`) | sans-serif (Archivo) | compact | square (0 px) | not chosen |
| **B — control-room** | AWS / Kubernetes operations console, status pages | cool, dark by default | measured (steel blue `#4d8aa6`) | monospace (JetBrains Mono / IBM Plex Sans) | regular | soft (6 px) | **chosen** |
| C — magazine-column | Long-form magazine column, personal essay | warm | quiet (clay-rose `#dfa08e`) | serif (Fraunces / Lora) | airy | round (16 px) | not chosen |

- **A — title-block** lost: the owner chose B without a stated reason. What it would have brought — a loud
  ink-blue spec sheet with square corners and a title-block signature — favours contract scanning over the
  console record B keeps.
- **C — magazine-column** lost: the owner chose B without a stated reason. What it would have brought — a
  quiet, round, serif editorial column — is close in spirit to the superseded `technical-book` direction and
  would have kept the site reading as writing first, where B reads as a system record.
- B's first derivation used a brighter steel blue (`#5da9c5`) and measured `loud` against the dark ground; it
  was re-derived at `#4d8aa6` so the three directions span `quiet` / `measured` / `loud` and the choice is a
  decision, not three safe options.
- **Style replaced later on 2026-12-13**: the owner asked to change the style to warm paper referencing
  Anthropic. Only the seeds changed (warm neutral, clay `#d97757`, serif display, airy density, 12 px
  radius, flat finish, light ground by default); the direction's layout, compositions and this derivation
  record are unchanged. The clay accent is the `terracotta-accent` tell — waived in § Do's and Don'ts
  because it is the owner's chosen Anthropic-referenced colour, not a generated default.
- **Display font replaced later on 2026-12-13**: the owner asked for a more artistic face. Playfair Display
  replaced Fraunces — SIL OFL 1.1 (Reserved Font Name "Playfair Display"; committed unmodified with its OFL
  text in `public/fonts/`, which the licence permits), Vietnamese subset verified in `fonts-vi.csv`.
  More artistic candidates without a Vietnamese subset (Bodoni Moda, DM Serif Display, Instrument Serif)
  were rejected on that check alone.

## Colors

Roles and what may use them:

- `--bg` the page; `--panel` code blocks and the project card body; `--accent-soft` the background
  of a highlighted line or `:target` heading.
- `--fg` all text; `--muted` dates, reading time, tag counts, footer text — never body copy.
- `--accent` / `--accent-text` links and the current nav item. It is the brand solved to ≥ 4.5:1.
- `--accent-fill` the brand itself (the Anthropic-referenced clay), solved per mode — a filled button or a
  selected tag chip, with `--accent-fg` on it. Against the paper ground the seed sits at 2.96:1, so it is a
  surface behind `--accent-fg` text only, never text on its own; a filled control also carries `--edge` so its
  boundary never depends on the fill alone.
- `--focus` the focus ring only. `--success`, `--warning`, `--danger` only in callouts inside posts (note / warning).
- `--line` is decoration only — a card edge, a rule, a divider, a table line, anything that identifies no control.
  `--edge` draws every boundary a person must see to find or operate a control — the theme toggle, any button with no
  fill of its own — and owes the 3:1 of WCAG 2.x SC 1.4.11; `--line` owes nothing.

<!-- cpt:design-tokens -->
| Role | Scale step | Light | Dark |
|---|---|---|---|
| `--accent` | `brand.11` | `#894833` | `#fdb29a` |
| `--accent-fg` | solved | `#2c2b29` | `#20180e` |
| `--accent-fill` | `brand.9` | `#d97757` | `#e2805f` |
| `--accent-soft` | `brand.3` | `#fff0eb` | `#3e261e` |
| `--accent-text` | `brand.11` | `#894833` | `#fdb29a` |
| `--bg` | `neutral.1` | `#fff8f0` | `#20180e` |
| `--danger` | `danger.11` | `#7b5146` | `#ebbaad` |
| `--edge` | `neutral.7` | `#8f8b88` | `#777471` |
| `--fg` | `neutral.12` | `#393836` | `#f8f6f5` |
| `--focus` | `brand.8` | `#d37152` | `#ce6d4d` |
| `--line` | `neutral.6` | `#d7d4d1` | `#575452` |
| `--muted` | `neutral.11` | `#5f5d5a` | `#c9c7c4` |
| `--panel` | `neutral.2` | `#fff5eb` | `#292119` |
| `--success` | `success.11` | `#526440` | `#bbd0a7` |
| `--warning` | `warning.11` | `#705935` | `#ddc39c` |
<!-- /cpt:design-tokens -->

## Typography

Playfair Display (display) sets `h1`–`h3` and the name on the home page — the artistic editorial serif voice,
high contrast with ball terminals; IBM Plex Sans
(body) sets everything else, including nav and buttons; JetBrains Mono (mono) sets inline code, code blocks
and the small data labels (status ledger, dates, hero facts) left over from the control-room layout. All
three families ship a Vietnamese subset (`check-fonts.mjs`).

| Step | Use |
|------|-----|
| `--fs-1` | footnote markers only — too small for a line of text |
| `--fs-2` | dates, tags, reading time, footer, code blocks |
| `--fs-3` | body text, nav, buttons, inline code |
| `--fs-4` | `h3`, the post summary / lead paragraph |
| `--fs-5` | `h2` |
| `--fs-6` | page `h1` (post title, "About", "Blog", "Projects") |
| `--fs-7` | the owner's name on the home page only |

Line height: 1.6 for body text, 1.2 for headings. Headings are sentence case in the serif face, never ALL CAPS
(the ledger rows are data labels, not section eyebrows).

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
| `--f-body` | — | `IBM Plex Sans, sans-serif` |
| `--f-display` | — | `Playfair Display, serif` |
| `--f-mono` | — | `JetBrains Mono, monospace` |
<!-- /cpt:design-tokens -->

## Layout

- Rhythm: `--space-*` only. Inside a component `--space-1`…`--space-4`; between blocks of a page `--space-5`…`--space-6`;
  between page sections and around header and footer `--space-7`…`--space-8`.
- Measure: running text (post body, about summary, list of posts) is capped at `var(--measure)`.
- Container: the header, footer and the project grid are capped at `var(--container)` with `--space-4` gutters
  (`--space-5` from the tablet breakpoint).
- Breakpoints: `40rem` (tablet: project grid goes to 2 columns, gutters widen) and `64rem` (desktop: project grid 3
  columns, and the home hero and the About grid gain their second column).
- Single column below `40rem`; nothing scrolls sideways at 320 px except a code block, which scrolls inside itself.
- Stroke widths are not tokens: borders and rules are `1px`, the focus outline `2px` with a `2px` offset.
- Finish: `flat` — the paper ground carries no texture and writes no finish token; panels are `--panel`
  paper steps separated by `--line` rules.
- Page layouts (DOM order never changes; only the desktop placement does):
  - Home: one hero panel — name/title/summary/CTA in the main column, the status ledger in a side column from
    `64rem`; below it, "Latest posts" and "Featured projects" as ruled sections whose heading row carries the
    "All posts" / "All projects" link opposite the heading.
  - About: grid areas `summary | skills` and `certifications | languages` pairs from `64rem`, with contact
    spanning the last row; Skills is a `--panel` with a `--radius-2` edge. (Experience and Education removed
    by their 2026-12-13 CRs.)
  - Blog index and post lists: entries separated by `--line` rules, meta (date, tags) in mono `--fs-2`.
    A post page sets its date/tags as `--panel` chips and a code block as a `--panel` with `--radius-1`.
  - Projects: the card grid above; the empty state is one `--panel` reading "Projects are on the way."

### Declared length exceptions

| Value | Where | Why |
|-------|-------|-----|
| `40rem` | `@media` in page and component CSS | tablet breakpoint — a media query cannot read a custom property |
| `64rem` | `@media` in page and component CSS | desktop breakpoint — a media query cannot read a custom property |

## Elevation

`flat`: nothing lifts and there are no shadows (`--shadow-1 … 3` are `none`). Surfaces separate by `--panel`
paper steps and `--line` rules, as fields separate on a printed page. A project card is a flat panel with a
`--line` edge; hover changes its ground or edge, never a lift. The header and footer are flat rules.

## Shapes

`--radius-1` (12 px) for code blocks, tag chips and filled buttons — a soft paper corner. `--radius-2` (18 px) for
project cards, the hero panel, the status ledger and the skills panel, the largest surfaces a person reads
whole. `--radius-3` (30 px) for the small stack chips inside a project card and the circular theme toggle.
Rules, images and the header are square.

## Motion

Motion seed 3 — almost still, with one deliberate exception. `--dur-1` (200 ms) for colour change on hover and
the brand typing delay; `--dur-2` (300 ms) is unused yet; `--dur-3` (400 ms) is the ceiling for any entrance,
at the web budget's limit. Easing `ease-out` for transitions, inside
`@media (prefers-reduced-motion: no-preference)`. The theme switch never animates; nothing animates on scroll.
The one load animation is the header brand, at the owner's request: `prxxie` types itself in six steps in the
mono face (`--dur-3`, `--dur-1` delay, clip-path reveal, no JavaScript), and once the last step lands an
underscore caret in `--accent-text` behind it blinks on the same `--dur-3` cycle. Under
`prefers-reduced-motion: reduce` both animations are off: the full word and a static `_` render immediately.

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
| Theme toggle (button, no fill) | `--fg` icon, 1 px `--edge` border, circular (`--radius-3`) | `--accent-soft` ground | `--focus` outline | `--panel` ground | — | — | — | — |
| Filled button (rare) | `--accent-fill`, `--accent-fg`, 1 px `--edge` | `--accent-soft` border | `--focus` outline | `--panel` | `--muted` text, no fill | — | — | — |
| Post list item | title `--fs-4` display face, date and tags `--fs-2` `--muted` | title `--accent` | `--focus` outline on the title link | — | — | — | "No posts yet." | — |
| Tag chip | `--fs-2`, 1 px `--line`, `--radius-1` | `--accent` text | `--focus` outline | current tag: `--accent-fill` + `--accent-fg`, 1 px `--edge`, `aria-current="page"` | — | — | — | — |
| Status ledger (home hero) | mono `--fs-2` rows on `--bg` inside the hero `--panel`, 1 px `--line`, `--radius-2`; dot in `--accent-fill` plus its word | — | — | — | — | — | — | — |
| Project card | `--panel`, 1 px `--line`, `--radius-2`, flat (no shadow) | `--edge` border | `--focus` outline on the card's main link | — | — | — | "No projects yet — they appear here as they go live." | — |
| Code block | `--panel`, `--f-mono` `--fs-2`, `--radius-1`, scrolls inside | — | scroll region focusable with `--focus` outline | — | — | — | — | — |
| 404 page | heading "Page not found", link home | — | — | — | — | — | — | the page itself is the error state |

## Do's and Don'ts

- Do use only tokens from `design-tokens.css`: no hex, no px font size, no `ch` or px width at a call site except the
  two breakpoints in § Layout.
- Do keep `--accent-fill` as a surface behind `--accent-fg` text only (≥ 4.5:1 in both modes, per the gate).
  Focus rings use `--focus`; link underlines and the current-nav marker use `--accent`; a control boundary uses
  `--edge`. Never set text in `--accent-fill` on the ground — at 2.96:1 on paper it is a surface, not a text colour.
- Do test every page in both modes; dark is generated with its own lightness targets, not inverted.
- Don't put an ALL-CAPS, letter-spaced eyebrow above sections (`allcaps-eyebrow` — judged on each rendered page).
- Don't make every section a card: only projects are cards (plus the hero, ledger and skills panels).
- Don't add a second colour, a gradient, or an illustration; the colour budget is one clay accent on warm paper.
- Don't load a font from a CDN or ship one without the decision in [OQ-04](../04-decisions/open-questions.md).
- waive terracotta-accent — the owner asked on 2026-12-13 for a warm paper style referencing Anthropic, whose clay accent is this exact colour; it is a decided brand colour, not a generated default.

One tell waived, above: `terracotta-accent`, for the reason stated in its row.

## The gate

Must exit 0 before this record counts as green:

| Checked by | What it proves |
|------------|----------------|
| `node .agents/scripts/design-tokens.mjs docs/02-reference/design-system.md --check` | the token files match the seeds |
| `node .agents/scripts/check-tells.mjs docs/02-reference/design-system.md` | no generated default, except the one waived clay accent |
| `node .agents/scripts/check-fonts.mjs docs/02-reference/design-system.md` | every family sets Vietnamese |
| `node .agents/scripts/check-contrast.mjs docs/02-reference/design-tokens.css` | every text pair ≥ 4.5:1, `--edge` and `--focus` ≥ 3:1, both modes |
| `node .agents/scripts/verify-docs.mjs` | sections present and in order, generated tables current |

Each built page owes, from US-FND-003 on (no page exists before US-FND-001):

```bash
node .agents/scripts/check-tokens.mjs dist/<page>.html
node .agents/scripts/design-audit.mjs --url http://localhost:4321/<page> --tokens docs/02-reference/design-tokens.json
```

with the `fonts:` line showing Playfair Display, IBM Plex Sans and JetBrains Mono loaded, not fallen back, and a review look at
both modes at 375, 768 and 1280 px. How the generated tokens reach `src/styles/tokens.css`
and the `data-theme` toggle is [OQ-03](../04-decisions/open-questions.md).
