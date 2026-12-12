# The tells

A tell is a look that arrives when nobody is paying attention. None of them is ugly; that is the point. Each one is the
first answer a model reaches for, so a direction that reaches for one has not been derived — it has been generated.
`check-tells.mjs` measures what can be measured, on the tokens the seeds generate. The last one is a `judgement` call:
the lint does not pretend to check it.

| Tell | What it looks like | Measured as |
|------|--------------------|-------------|
| `cream-ground` | a warm off-white ground, the "paper" of every generated landing page | `ΔE_ok(--bg, #f4f1ea) ≤ 0.02` in any mode |
| `terracotta-accent` | the clay accent that pairs with it, on the same page | `ΔE_ok(--accent-fill, #d97757) ≤ 0.04` in any mode |
| `inter-everywhere` | one geometric sans at both ends, so the page has no typographic decision in it | `font-display` = `font-body` = Inter |
| `void-acid` | a near-black ground with one acid colour doing all the work | every mode's `--bg` at OKLab lightness ≤ 0.18 with `color-brand` chroma ≥ 0.12 |
| `round-card` | every surface a card: the same radius and the same lift, three or four across | `radius` ≥ 8 and `elevation` other than `flat` |
| `allcaps-eyebrow` | an ALL-CAPS eyebrow over every section, letter-spaced, in the muted colour | `judgement` |

## How to answer a tell

1. **Re-derive, don't restyle.** The tell says the direction came from the generator rather than the subject. Go back to
   [axes.md](axes.md), pick a different pair of axes and a different reference, and derive again. Changing the hex until
   the lint is quiet is how the default survives a review.
2. **Waive only what was decided.** A record may keep a tell on purpose — the brand's own ground, a client's family that
   happens to be Inter. Write one `Do's and Don'ts` row and give the reason:
   `waive cream-ground — the client's stationery is this exact paper`. The lint then prints `waived` and exits 0. A row
   with no reason waives nothing, and a row naming a tell that does not exist is a seed error, so a typo cannot pass.
3. **Judge the last one with your eyes.** `allcaps-eyebrow` cannot be measured from seeds: judge it on the rendered
   page, not the specimen — the specimen shows one block of each direction and the tell is about a section rhythm that
   only a whole page has. If every section starts the same way there, that is a template and not a design: say so in
   § Overview rather than in a waiver.

## Why `round-card` starts at 8

`8px` is the radius a generated stylesheet reaches for when nothing decided the shape: round enough to read as a card,
small enough to suit every component, and the same on every surface. Below 8 the corner is a decision (a square table, a
1–2 px rule); above 8 a radius is a direction of its own (a pill, a soft block). Pair it with a lift and every section
becomes the same card at the same distance — which is what a page looks like when nobody chose the shape.

## Why the list is short

A list of a hundred defaults is a list nobody reads. These six cover the look this kit's own output kept producing: the
cream-and-terracotta page, one sans everywhere, the dark hero with one acid button, the identical card row, the eyebrow
above every heading. The list is not a definition of good taste — it is the set of looks that arrive without a decision,
so that everything else can be argued about on its merits.
