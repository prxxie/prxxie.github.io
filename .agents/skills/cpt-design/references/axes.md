# The eight axes

A direction is not a mood, it is a set of values. Two directions differ only when at least two of these eight differ;
`design-specimen.mjs` reads them from the seeds and refuses a pair that shares seven of eight.

| Axis | Values | Read from |
|------|--------|-----------|
| `temperature` | `warm` · `cool` · `pure` | **measured on the ground**: the `color-neutral` seed names the hue, and the axis only counts when the ground those seeds paint is a different colour — two directions whose grounds are within ΔE_ok 0.02 share it, whatever they are called |
| `contrast` | `quiet` · `measured` · `loud` | the ratio of `--accent-fill` to `--bg` **in the `ground-default` mode** — the tokens the page gets before any media query: `quiet` under 3:1, `measured` 3:1 … 7:1, `loud` above 7:1 |
| `chroma` | `bell` · `even` · `vivid` · `muted` | the `chroma-curve` seed, or `bell` when the record names none: how much of the seed's own chroma each step of a scale keeps. `bell` is quiet at both ends and full at the solid step, `even` keeps one chroma throughout, `vivid` carries chroma toward the ends, `muted` keeps it low |
| `rhythm` | `even` · `high-key` · `low-key` | the `ladder` seed, or `even` when the record names none: the lightness of each of the twelve steps. `even` is the ladder every direction had before this was a seed, `high-key` lifts the whole set, `low-key` sinks it |
| `type-genre` | `serif` · `sans-serif` · `display` · `handwriting` · `monospace` · `unknown` | the category the generated list `fonts-vi.csv` gives `font-display`; `unknown` when it lists no such family |
| `density` | `compact` · `regular` · `airy` | the `density` seed, which scales the spacing base |
| `shape` | `square` · `soft` · `round` | the `radius` seed: `square` at 0, `soft` up to 8px, `round` above 8px |
| `finish` | `flat` · `gradient` · `grain` | the `finish` seed, or `flat` when the record names none: the sampled texture the ground is painted from (US-DSN-021). `flat` writes no finish token; `gradient` ramps the neighbouring neutral steps (and the brand's for `--finish-2`); `grain` dots one step over the other. It is an axis because a direction can be chosen for its texture — but two directions that differ only in finish are still one direction twice, so the specimen refuses them |

## The two seeds the ground is made of

The ground is a decision, not a by-product of the neutral scale: at a lightness of 0.99 no hue holds enough chroma to be
seen, so without these two every direction paints the same near-white. `ground-tint` is defined in one sentence, the one
the template and the public contract repeat (§ 4 of the story that added it).

| Seed | Allowed | What it decides |
|------|---------|-----------------|
| `ground-tint` | `0 … 1` | chroma of neutral steps 1–3 toward the color-neutral hue, plus up to 0.04 lower lightness in light mode; 0 is today's output. Tuned up, a direction gets a ground a reader can name instead of the near-white ladder; `color-neutral: pure` has no hue to tint toward, so it takes the lightness step and none of the chroma |
| `ground-default` | light · dark | which mode is the unconditional `:root`; the other one sits under its own `prefers-color-scheme` query. It must be one of the modes the record generates |

Both are required. Tune them before the axis is judged: a direction whose ground is invisible has no temperature to
choose between.

## The rhythm and the curve

These two are not a hue and not a body text choice: they decide how the twelve steps of every scale are spaced, which is
what a page actually looks like at a glance. Both are optional, and both default to the shape the generator shipped
before they existed — so a record that names neither is unchanged, byte for byte.

| Seed | Allowed | What it decides |
|------|---------|-----------------|
| `ladder` | `even` · `high-key` · `low-key` | the lightness of each step, per mode. `high-key` lifts the ground and the mid-tones, `low-key` sinks the whole ladder; both stay monotone, so the text steps still solve for contrast |
| `chroma-curve` | `bell` · `even` · `vivid` · `muted` | the factor of the seed's chroma each step keeps. `even` names one saturated set, `vivid` keeps chroma to the ends, `muted` is a quieter scale that still ends on the seed at step 9 |

Step 9 stays the seed itself in every curve, and the contrast floors are solved per step after the curve is applied, so
neither seed can buy a look with an unreadable text.

## The colour depth

Three optional seeds give a scale its depth: a hue that drifts across the steps, a neutral that carries a chosen amount
of colour on all twelve steps, and shadows that take the brand hue instead of black. None of them is an axis — two
directions that differ only in these are still the same direction twice.

| Seed | Allowed | What it decides |
|------|---------|-----------------|
| `hue-shift` | `-30 … 30` (degrees) | how far the hue drifts from step 9 toward the ends of the brand, accent and neutral scales: the lighter steps lean one way, the darker the other, in both modes. `hue-shift` never moves step 9 — it stays the seed colour exactly — and the status scales never drift, because a danger that drifts toward orange is no longer danger |
| `neutral-chroma` | `0 … 0.04` | the chroma the neutral scale carries on every step, shaped by `chroma-curve` like any other ceiling. Writing it replaces the `color-chroma` scaling of the neutral (today's `0.012 × color-chroma`); with `chroma-curve: even` it is the chroma of every step. It has no identity value — absent is the identity, and any written value, `0` included, is hashed |
| `shadow-tint` | `0 … 1` | how far the shadows take the brand hue instead of black, written as sRGB `rgb(R G B / alpha)`. It needs a non-`flat` elevation: above `0` beside `elevation: flat` is a seed error, as `neutral-chroma` above `0` beside `color-neutral: pure` is |

Omitting a seed is the identity: `hue-shift: 0` and `shadow-tint: 0` generate a record without the keys byte for byte,
and `neutral-chroma` absent keeps the neutral every direction already had. The contrast floors are solved after the
drift, lightness only, so a drifted hue never buys a faint text role.

## How to derive with them

1. **Pick the axes the subject argues for first.** A workshop that smells of oil and metal argues about temperature and
   shape; a hospital queue argues about contrast and density; a parts ledger argues about type genre and rhythm. Write
   the sentence that says which, and keep it for § Overview of the record.
2. **Vary two axes per direction, and not the same two.** Changing temperature and density three times gives three
   variations of one direction. Walk the axes table and mark the pairs you have used.
3. **Keep the extremes visible.** If all three directions land in `measured`, the person is being asked to choose
   between three safe options. One `quiet` and one `loud` direction makes the middle one a decision — and one `high-key`
   against one `low-key` makes the rhythm a decision rather than a default.
4. **Ground each direction in something credited.** A product, a printed piece, a typeface, a building, a machine
   interface — named, so the next agent knows what was being aimed at. "Modern and clean" credits nothing.
5. **Say what the direction refuses.** Three adjectives that exclude ("quiet, precise, not playful") plus what the
   product is *not*. A direction that excludes nothing will drift on the first screen somebody else writes.

## What an axis is not

- Not a hue. Two directions with different brand hues and the same six other axes are the same direction: that is how
  a generated look reproduces itself, and `check-tells.mjs` exists to catch what the axes cannot.
- Not a style name. There is no list of directions to pick from; the seeds are the direction.
- Not a taste argument. Every value above is measured from the seeds or from the tokens they generate, so a claim about
  a direction can be checked by running the scripts rather than by remembering the conversation.
- Not `gamut`. `gamut: p3` (US-DSN-020) changes no direction's look on an sRGB screen — it only adds wider colours on
  top of the same fallbacks — so it is a distribution decision in the lock step, never an axis to derive directions from.
- Not a composition or a signature. A direction's composition and signature element are written as fragments in its
  seeds file (`## Composition` css, `## Signature` html), drawn by the specimen around the skeleton and judged by the
  person — they change no token, so two directions differing only in their fragments still share seven of eight axes
  and the specimen refuses them.
