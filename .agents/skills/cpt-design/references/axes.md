# The five axes

A direction is not a mood, it is a set of values. Two directions differ only when at least two of these five differ;
`design-specimen.mjs` reads them from the seeds and refuses a pair that shares four or five.

| Axis | Values | Read from |
|------|--------|-----------|
| `temperature` | `warm` · `cool` · `pure` | **measured on the ground**: the `color-neutral` seed names the hue, and the axis only counts when the ground those seeds paint is a different colour — two directions whose grounds are within ΔE_ok 0.02 share it, whatever they are called |
| `contrast` | `quiet` · `measured` · `loud` | the ratio of `--accent-fill` to `--bg` **in the `ground-default` mode** — the tokens the page gets before any media query: `quiet` under 3:1, `measured` 3:1 … 7:1, `loud` above 7:1 |
| `type-genre` | `serif` · `sans-serif` · `display` · `handwriting` · `monospace` · `unknown` | the category the generated list `fonts-vi.csv` gives `font-display`; `unknown` when it lists no such family |
| `density` | `compact` · `regular` · `airy` | the `density` seed, which scales the spacing base |
| `shape` | `square` · `soft` · `round` | the `radius` seed: `square` at 0, `soft` up to 8px, `round` above 8px |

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

## How to derive with them

1. **Pick the axis the subject argues for first.** A workshop that smells of oil and metal argues about temperature and
   shape; a hospital queue argues about contrast and density; a parts ledger argues about type genre. Write the sentence
   that says which, and keep it for § Overview of the record.
2. **Vary two axes per direction, and not the same two.** Changing temperature and density three times gives three
   variations of one direction. Walk the axes table and mark the pairs you have used.
3. **Keep the extremes visible.** If all three directions land in `measured`, the person is being asked to choose
   between three safe options. One `quiet` and one `loud` direction makes the middle one a decision.
4. **Ground each direction in something credited.** A product, a printed piece, a typeface, a building, a machine
   interface — named, so the next agent knows what was being aimed at. "Modern and clean" credits nothing.
5. **Say what the direction refuses.** Three adjectives that exclude ("quiet, precise, not playful") plus what the
   product is *not*. A direction that excludes nothing will drift on the first screen somebody else writes.

## What an axis is not

- Not a hue. Two directions with different brand hues and the same four other axes are the same direction: that is how
  a generated look reproduces itself, and `check-tells.mjs` exists to catch what the axes cannot.
- Not a style name. There is no list of directions to pick from; the seeds are the direction.
- Not a taste argument. Every value above is measured from the seeds or from the tokens they generate, so a claim about
  a direction can be checked by running the scripts rather than by remembering the conversation.
