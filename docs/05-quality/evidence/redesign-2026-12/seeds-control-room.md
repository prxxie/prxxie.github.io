---
design: 1
direction: control-room
locales: [en, vi]
color-brand: "#4d8aa6"
color-accent: none
color-neutral: cool
color-chroma: 0.6
chroma-curve: muted
ladder: low-key
finish: grain
ground-tint: 0.7
ground-default: dark
modes: [light, dark]
font-display: JetBrains Mono
font-body: IBM Plex Sans
font-mono: JetBrains Mono
type-base: 16
type-ratio: 1.2
space-base: 8
density: regular
radius: 6
elevation: flat
motion: 1
surface: page
overrides:
out-css: docs/05-quality/evidence/redesign-2026-12/seeds-control-room.css
out-dtcg: docs/05-quality/evidence/redesign-2026-12/seeds-control-room.json
---

# Direction B — control-room

Credited to the cloud operations console the subject works in daily — AWS and Kubernetes dashboards, status
pages and incident timelines: a dark, cool ground by default, monospace headings like log lines, a steel-blue
accent held at measured strength, small soft corners on the panels that hold state. The CV reads as a system
inventory: what ran, where, and whether it is still up. Refuses: light paper, serif display, loud calls to
action, anything that pretends a career is prose.

## Composition

Dark panel hero with a status line, fields as stacked console rows, the data table as a ledger with soft
panel rows.

```css
.hero { background: var(--panel); border: var(--space-1) solid var(--line); border-radius: var(--radius-2); padding: var(--space-5); }
.hero h3 { font-family: var(--f-display); font-size: var(--fs-6); }
.hero .lead { color: var(--muted); max-width: var(--measure); }
.hero button { border-radius: var(--radius-2); border: var(--space-1) solid var(--edge); }
.fields { grid-template-columns: 1fr; }
.field { background: var(--panel); border: var(--space-1) solid var(--line); border-radius: var(--radius-2); padding: var(--space-3); }
.field .state { font-family: var(--f-mono); color: var(--accent-text); }
.data caption { font-family: var(--f-mono); }
.diacritics { font-family: var(--f-mono); color: var(--accent-text); }
.signature .sig-ledger { display: grid; gap: var(--space-2); background: var(--panel); border: var(--space-1) solid var(--line); border-radius: var(--radius-2); padding: var(--space-4); font-family: var(--f-mono); font-size: var(--fs-2); }
.signature .sig-ledger span { display: flex; gap: var(--space-3); align-items: center; }
.signature .sig-dot { inline-size: var(--space-2); block-size: var(--space-2); border-radius: 50%; background: var(--accent-fill); flex: none; }
.signature .sig-ledger strong { color: var(--accent-text); }
```

## Signature

A console status ledger naming the stacks behind the career, each with its live dot.

```html
<div class="sig-ledger"><span><span class="sig-dot"></span><strong>node</strong> operational</span><span><span class="sig-dot"></span><strong>kafka</strong> streaming</span><span><span class="sig-dot"></span><strong>k8s · aws</strong> in production</span></div>
```
