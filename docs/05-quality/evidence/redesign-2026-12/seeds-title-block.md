---
design: 1
direction: title-block
locales: [en, vi]
color-brand: "#1d3b8f"
color-accent: none
color-neutral: pure
color-chroma: 0.5
chroma-curve: vivid
ladder: even
finish: flat
ground-tint: 0.1
ground-default: light
modes: [light, dark]
font-display: Archivo
font-body: Archivo
font-mono: IBM Plex Mono
type-base: 17
type-ratio: 1.333
space-base: 8
density: compact
radius: 0
elevation: flat
motion: 1
surface: page
overrides:
out-css: docs/05-quality/evidence/redesign-2026-12/seeds-title-block.css
out-dtcg: docs/05-quality/evidence/redesign-2026-12/seeds-title-block.json
---

# Direction A — title-block

Credited to the engineering drawing title block and the DIN spec sheet — the bordered box at the foot of a
drawing that names the part, the scale and the draughtsman, and to Müller-Brockmann's Swiss grid posters:
one grotesque (Archivo) at display and body sizes, ink-blue at full strength, square corners, dense rows a
recruiter can scan in seconds. The site reads as a specification sheet for a system that happens to be a
person. Refuses: serif ornament, soft corners, lifts and shadows, any colour but the ink blue.

## Composition

Square, ruled, dense: a thick ink rule over the hero, the fields as a two-column spec table, the data table
flat against the ground with rule lines only.

```css
.hero { border-block-start: var(--space-1) solid var(--accent-fill); padding-block-start: var(--space-4); border-radius: var(--radius-1); }
.hero h3 { font-size: var(--fs-7); }
.hero .lead { max-width: var(--measure); }
.hero button { border-radius: var(--radius-1); border: var(--space-1) solid var(--edge); }
.fields { grid-template-columns: 1fr 1fr; }
.field { background: var(--panel); border: var(--space-1) solid var(--line); border-radius: var(--radius-1); padding: var(--space-3); }
.data { border-radius: var(--radius-1); }
.data th { color: var(--accent-text); }
.diacritics { font-family: var(--f-mono); color: var(--muted); }
.signature .sig-block { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; border: var(--space-1) solid var(--fg); border-radius: var(--radius-1); }
.signature .sig-block span { padding: var(--space-2) var(--space-3); font-family: var(--f-mono); font-size: var(--fs-2); border-inline-start: var(--space-1) solid var(--line); }
.signature .sig-block span:first-child { border-inline-start: 0; color: var(--accent-text); font-weight: 700; }
```

## Signature

The drawing's title block, filled with the site's own facts instead of a part number.

```html
<div class="sig-block"><span>PRXXIE.GITHUB.IO</span><span>TECH LEAD — BACKEND</span><span>HA NOI · VIETNAM</span><span>12+ YRS · SCALE 1:1</span></div>
```
