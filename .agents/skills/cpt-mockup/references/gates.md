Load when procedure step 4 runs — the acceptance criteria, grouped so a failure names the group that owns it.

# Acceptance gates

The gate command is the whole mechanical verdict; run it from the project root:

```bash
node .agents/scripts/mockup-check.mjs --screens docs/02-reference/screens.md \
  --mockups docs/02-reference/mockups --sync-theme --write-index-html
```

`--sync-theme` rewrites each page's embedded `@theme` block from `theme.css` before checking (use it
after any token change); `--write-index-html` writes the client-openable gallery beside the record.

Exit `0` = every group below passes. Exit `1` prints one line per finding, prefixed with its group.
Exit `2` = usage or unreadable input. A finding is fixed in the mockup, the theme or the contract —
never waived in prose and never edited away in the index by hand (the approval hash is recomputed,
not trusted).

## A · Coverage (the mockup draws the contract)

- Every `SCR` row in the `## Inventory` table has a `Mockup` file that exists.
- The file's root element carries `data-screen="<SCR>"`.
- Every state named in the row's `States` column appears as `data-state="<name>"` in the file.
- The screen has its contract section (`## SCR-nn` in `screens.md`, non-empty) — an inventory row
  alone is not a contract, and the hash needs the section text to cover.
- `index.md` lists every `SCR` exactly once.

## B · Token discipline (values come from the theme)

- No hex colour literal anywhere in a mockup HTML file.
- No arbitrary-value class (`[...]`) in any `class` attribute.
- No inline `style` attribute.
- `theme.css` parses, holds the required semantic roles, and every role the pages use exists there.
  Role usage is read from `class` attributes only — SVG presentation attributes (`stroke-width`,
  `text-anchor`, `stroke-dasharray`) are not colour roles, and non-colour utilities (`text-center`,
  `border-collapse`, `divide-y`, text sizes) are not roles either. The hex scan skips the embedded
  `text/tailwindcss` block, because that block *is* the theme copy.
- The `@theme` block embedded in each page (the only place the browser build reads it) matches
  `theme.css` exactly — a one-character drift fails the page that carries it.

## C · Contrast (the theme is readable)

Computed from the hex values in `theme.css` (WCAG 2.x relative luminance):

- Text pairs ≥ 4.5:1 — `ink`/`muted` on `bg` and `surface`; `primary-fg` on `primary`; each of
  `success`/`warning`/`danger` on `bg` and `surface` (they are text colours the moment a status word
  is set in them).
- Control boundary ≥ 3:1 — `edge` on `bg` and on `surface` (WCAG SC 1.4.11 for component boundaries).
  `line` is decoration and owes no floor.
- Modes are checked separately: the light pairs from `@theme`, and — when the theme carries a `.dark`
  override block — the dark pairs from the merged dark values, each finding named by mode.

## D · Page hygiene (a client can open and read it)

- `<html lang="…">` present (the UI language from the brief), UTF-8 declared, a `<title>` naming the screen.
- Every `<img>` has an `alt`; every form control is labelled (`<label for>` or wrapping `<label>`).
- No emoji or pictograph character anywhere in the page (emoji ranges, dingbats and geometric
  pictographs) — words only. Typographic arrows and punctuation in captions are not pictographs.
- The only external loads are the Tailwind browser build and font stylesheets. No other `<script>`,
  no application behaviour. The browser build must be pinned to an exact version
  (`@tailwindcss/browser@4.3.5/...`) with a `sha384-…` SRI `integrity` attribute — an unpinned or
  hash-less load fails, so an approved page cannot restyle itself under the approval hash.

## E · Approval integrity

- An index row marked `approved` carries a `Hash` equal to the recomputed hash of its mockup file,
  `theme.css` and the screen's contract section. Any change to those three makes the recomputed hash
  differ, the row reads `stale`, and the screen returns to `in-review` until the client re-approves —
  the checker reports it, a person records the new verdict.
- `Approval` values are only `draft`, `in-review`, `approved`, `stale`.
- An `approved` row must name `Approved by` and an `Approved on` date (`YYYY-MM-DD`); a hash alone
  is not a signature.

## What the gate cannot see

Layout quality, hierarchy, whether the copy reads well — judgement. Look at screenshots
(375 / 768 / 1280px, light and dark when the theme has both) and check, by eye:

- the brand colour is actually applied — an unstyled or grey page means the `@theme` embedding broke;
- the identity is present: palette, corner language, type voice and the motif read as one system,
  not a generic template, and the chosen cookbook direction is visible in the composition;
- blurring or muting the small text still leaves the most important region obvious, and the screen's states readable;
- a non-core direction (3D/scrollytelling, live sandbox) reads as labelled static key frames or
  states, not as a fake interactive control that does nothing when clicked;
- a chosen dashboard pattern (drawer, command/chat panel, inline edit, sparkline, low-glare dark
  mode) is visibly an honest static state with its kpi/sparkline values labelled, not a dead widget;
- no horizontal page overflow at the widths the brief claims, and navigation is still reachable
  (a hidden sidebar needs its compact replacement);
- every chart value is labelled in words or numbers beside its colour.

Record the screenshots as evidence beside the story that ships the screen. A screenshot is evidence
for a person; it is never reported as a gate pass by this script.
