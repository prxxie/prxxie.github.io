# Surfaces

The specimen draws a plain skeleton per surface — `page`, `dashboard`, `web-game` — around each direction's own
written fragments: `## Composition` (`css`), its layout of that surface, and `## Signature` (`html`), its one
memorable element, both in the body of its seeds file and rendered as written, scoped to the direction. The
skeleton owns no value beyond `var(--…)`, `0`, `%`, `fr` and keywords and is never a pattern to match:
no list of layouts or signature elements exists to pick from — a composition is derived from the subject and
written, and a list would be the catalog the kit retired.

## Dashboard

Numbers are set in `--num` and right-aligned in their column. Row heights come from `--row-1 … 3`, never a literal
length. A status is a dot in `--success`, `--info`, `--warning`, `--danger` or `--idle` **plus its word** — never
colour alone. A chart holds at most `data-series` (≤ 8) series, draws its marks at 3:1 against their ground
(WCAG 2.x SC 1.4.11) and sits beside a table or legend that carries the same numbers, so the numbers survive
without the colours. Ordered data takes a `--seq-*` ramp; data that crosses a midpoint (good against bad, above
against below zero) takes `--div-*`.

## Web game

The web game is in the core, not a pack, because it is HTML, CSS and JS in a browser: the same tokens, the same
gates, `design-audit` over `file://`. Nothing here is a native surface in disguise.

### Focus grid

Every control is reachable by arrow keys and by a gamepad D-pad — Standard Gamepad buttons 12 up, 13 down, 14 left,
15 right, 0 confirm, 1 back (the W3C mapping a browser reports; a controller that does not map to it is a browser
setting, not a token). The `--focus` ring is drawn on a gamepad-focused control exactly as on a keyboard-focused
one and is never removed (`outline: none` is a defect). After a screen change, focus lands on a named control. No
action is pointer-only.

### Type read from a distance

No HUD or menu text sits under `--fs-3`. A screen read from a couch sets `type-base` of at least 18 — this kit's
rule for distance, not a WCAG number. Changing numerals use `--num`, so a score does not jitter as digits change
width.

### Colour-blind mode

State is never colour alone: a shape, a pattern or a word accompanies every status and series colour. The setting
turns the redundant cue on; it is not a second palette. Check the page with `design-audit.mjs --vision
<deficiency>` and look at the shots yourself.

### Pixel faces that carry Vietnamese

`fonts-vi.csv` says which families carry a Vietnamese subset: `Press Start 2P`, `Pixelify Sans` and `Silkscreen`
read `no`; `VT323` reads `yes`. `check-fonts.mjs` fails a `no` family when `locales` holds `vi`. A pixel face may
set Latin-only strings (a title, a score); `font-body` sets any string that can hold a Vietnamese letter.

### HUD contrast

Text over a moving scene is fixed three ways: a scrim (a translucent layer over the scene), an outline
(`text-shadow` or stroke in the opposite tone), or an opaque panel behind the text — prefer the panel when the
scene fights back. A static gate does not measure text over a moving scene; `design-audit` samples the screenshot
under the text and holds HUD text to 4.5:1.

### Motion

The `juice` class (`--dur-juice-1 … 3`) exists only for `surface: web-game` — feedback and impact, above the web
budget on purpose. The web budget still governs menus: feedback ≤ 200 ms, entrances ≤ 400 ms. Every class
collapses under `prefers-reduced-motion` (the generator's reduce block takes durations to `0ms`).

Canvas colours come from the `out-js` tokens module (`export const colours`), never a literal in script. Game
states are audited with `design-audit --state`, one run per state.
