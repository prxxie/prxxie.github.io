Load when procedure step 3 runs — how to write a mockup page once the theme is locked.

# Authoring a mockup page

One file per screen, named as the inventory's `Mockup` column says. The page is static HTML with
Tailwind utilities; it reaches no backend and runs no application JavaScript (the Tailwind browser
build and font link from [tailwind-theme.md](tailwind-theme.md) are the only external loads).

## Skeleton

```html
<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>SCR-01 · Danh sách khiếu nại — ClaimDesk</title>
  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.3.5/dist/index.global.js" integrity="sha384-…" crossorigin="anonymous"></script>
  <style type="text/tailwindcss">
    /* @theme block copied verbatim from theme.css — mockup-check fails a drifted copy */
  </style>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap">
</head>
<body class="bg-bg text-ink font-body antialiased">
  <main data-screen="SCR-01" class="mx-auto max-w-6xl px-4 py-6">
    <!-- screen header, nav, then one labelled block per contract state -->
  </main>
</body>
</html>
```

## States on one page

A client approves a screen by scrolling, not by clicking through a fake app. Draw every contract state
as its own labelled block on the same page, in this order: `default` first, then the states the
contract lists (empty, loading, error, conflict…). Each block opens with a small mono caption naming
the state and its trigger in contract words, e.g.
`Trạng thái: rỗng — GET /api/v1/claims trả items: []`. The caption is presentation for the approver;
the real screen never shows it.

Tag each block `data-state="<name>"` with the exact name from the inventory's `States` column — the
gate matches on it.

Non-core directions translate rather than pretend: for `Immersive 3D & Scrollytelling` draw static
key frames as consecutive labelled blocks (`data-state` where the contract names a state, or a
mono caption naming the trigger otherwise); for `Interactive Product Sandbox` draw the contract's
states as static blocks with the resulting values. Never add JavaScript to fake scroll, 3D, live
calculation or filtering; record the missing behaviour in the story for `cpt-ship` instead.

Dashboard patterns follow the same rule. A side drawer, command/chat panel or inline edit is drawn
as its own labelled static block tagged `data-state="<name>"` (for example the contract's drawer-open,
loading, answer or editing state) beside the default state — never a clickable-looking control that
does nothing, and never a script that opens a drawer or submits an edit. Sparklines and micro-charts
are static inline SVG or CSS bars fed by sample values from the contract, coloured only through theme
role classes/tokens, with the value and period written beside the mark.

## Content rules

- **Words from the contract.** Labels, button text and status words copy the screen section and the
  glossary verbatim (status *codes* stay codes in data attributes; the visible word is the glossary's
  human label). Where the contract gives a code with no human label yet, that gap is an open question,
  not a translation you invent silently — flag it `[assumption: OQ-nn]` in the screen section.
- **Data from the examples.** Names, serials, amounts and timestamps copy example payloads in the API
  contracts where they exist; otherwise realistic values in the same shape (same field, same format).
  Never lorem ipsum, never "John Doe", never an entity the data contract does not define.
- **Stress-test with real data.** Run the layout through long labels or names, decimal values, negative deltas,
  empty or missing values and a narrow screen before approving it; a card, table cell or chart that only survives
  short ideal values is not done.
- **A state shows its trigger.** An error block shows the problem message the API contract specifies
  (title/detail in the page's language), an empty block says what would make it non-empty, a loading
  block is a skeleton in `surface`/`line` tones — not a spinner gif.
- **Roles change the page.** When the contract restricts an action by role, draw the restricted
  variant as its own state (the button absent or disabled exactly as the permission matrix says) —
  permission is part of the screen the client approves.
- **One primary action** per screen, in `primary`/`primary-fg`; secondary actions are bordered with
  `edge`. Status is a coloured word plus its dot or icon — never colour alone.
- **No emoji.** No pictograph or dingbat character anywhere in the page — not in a button, a status
  pill or a caption. If a state needs a mark, draw it with borders and dots or write the word.

## Responsive

Draw for the viewports the brief names (default audit widths 375 / 768 / 1280). Layout changes with
width via Tailwind responsive variants; type size does not scale with the viewport. If the brief
excludes mobile, say so in the screen section and draw desktop widths only.

- Navigation survives narrowing: a sidebar may hide below `md` only when a compact top nav replaces
  it on the same page.
- Tables scroll, pages do not: wrap wide tables in `overflow-x-auto` and give the table a minimum
  width from the spacing scale (`min-w-160`) — never let a table squeeze the page wider than the
  viewport, and never shrink columns into unreadability.

## Charts and data

- Every bar, segment and sparkline carries its number or its legend word beside it — colour never
  encodes alone, and a donut's centre total plus a word-and-percent legend beats a bare ring.
- Delta pills say the comparison in words (`+12,4% so với hôm qua`, `3 đơn trễ`), not a bare arrow
  glyph; the pill's soft background takes the ink-dark version of the accent so small text stays
  readable.
- Display type is the voice: headings in `font-display` at black weight — uppercase where the
  identity calls for it — while body copy stays sentence case and mono is reserved for codes,
  stamps and index labels. One family at two weights usually beats a second decorative family,
  and the first family must still carry every locale's subset.

## What not to draw

Navigation chrome, marketing sections and other screens belong to their own mockups — link to them by
`SCR` id in a caption, do not duplicate them. A mockup that grows a second screen's content is two
approvals pretending to be one.
