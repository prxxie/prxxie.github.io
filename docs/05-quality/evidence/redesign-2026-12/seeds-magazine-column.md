---
design: 1
direction: magazine-column
locales: [en, vi]
color-brand: "#dfa08e"
color-accent: none
color-neutral: warm
color-chroma: 0.8
chroma-curve: even
ladder: high-key
finish: gradient
ground-tint: 0.3
ground-default: light
modes: [light, dark]
font-display: Fraunces
font-body: Lora
font-mono: IBM Plex Mono
type-base: 19
type-ratio: 1.333
space-base: 8
density: airy
radius: 16
elevation: flat
motion: 1
surface: page
overrides:
out-css: docs/05-quality/evidence/redesign-2026-12/seeds-magazine-column.css
out-dtcg: docs/05-quality/evidence/redesign-2026-12/seeds-magazine-column.json
---

# Direction C — magazine-column

Credited to the long-form magazine column and the personal essay — a named columnist's page in a weekly,
where Fraunces display type with its soft wonk serifs carries the byline and Lora carries the argument over
many paragraphs: a high-key warm ground, one dusty clay-rose held quiet so only its solved darker text
calls, big soft corners and air between sections. The blog is the product and the career is its standfirst.
Refuses: monospace headlines, dense tables, saturated accents, square spec-sheet rules.

## Composition

Centered, airy, column-like: the hero narrows to a measure and centers its standfirst, fields stack as soft
rounded panels with generous padding, the table softens into the column.

```css
.hero { text-align: center; padding-block: var(--space-6); border-radius: var(--radius-3); }
.hero h3 { font-size: var(--fs-7); }
.hero .lead { font-style: italic; max-width: var(--measure); margin-inline: auto; }
.hero button { border-radius: var(--radius-3); border: var(--space-1) solid var(--edge); }
.fields { grid-template-columns: 1fr; gap: var(--space-5); }
.field { background: var(--panel); border: var(--space-1) solid var(--line); border-radius: var(--radius-3); padding: var(--space-5); }
.data { border-radius: var(--radius-3); }
.data caption { font-family: var(--f-display); font-size: var(--fs-4); }
.diacritics { font-family: var(--f-body); font-style: italic; color: var(--muted); }
.signature .sig-col { border-inline-start: var(--space-2) solid var(--accent-fill); padding-inline-start: var(--space-5); max-width: var(--measure); }
.signature .sig-col p { font-size: var(--fs-4); font-style: italic; }
.signature .sig-col strong { color: var(--accent-text); font-style: normal; }
```

## Signature

A standfirst pull-quote with a thick soft rule — the columnist's one line the reader carries away.

```html
<div class="sig-col"><p><strong>12+ years</strong> building the systems other systems stand on.</p></div>
```
