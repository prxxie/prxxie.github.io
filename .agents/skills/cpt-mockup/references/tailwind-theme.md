Load when procedure step 2 runs — how the theme is written once and consumed by every mockup and, later, by
the shipped screen.

# Tailwind theme

Mockups use **Tailwind CSS v4** (CSS-first configuration). The version is whatever the project pins;
this kit neither vendors nor downloads Tailwind for production code — the shipped screen gets Tailwind
through the project's own stack (for example the Vite plugin), at the version the project's manifest
holds.

## `theme.css` — the one place values live

`docs/02-reference/mockups/theme.css` starts with the Tailwind import and an `@theme` block. Theme
variables in the `--color-*` / `--font-*` / `--spacing-*` namespaces generate utilities (`bg-surface`,
`text-ink`, `font-body`); the same variables remain ordinary CSS custom properties.

Write **semantic roles**, not palette steps, for anything a screen touches:

```css
@import "tailwindcss";

@theme {
  --font-body: "Be Vietnam Pro", system-ui, sans-serif;
  --color-bg: #f6f7f5;
  --color-surface: #ffffff;
  --color-ink: #1c2420;
  --color-muted: #55635b;
  --color-line: #d9dedb;
  --color-edge: #6b7a71;
  --color-primary: #166b4d;
  --color-primary-fg: #ffffff;
  --color-success: #1e6b3a;
  --color-warning: #8a5a00;
  --color-danger: #b3261e;
}

@custom-variant dark (&:where(.dark, .dark *));
```

Rules:

- Colour values are hex in `theme.css`. That is a gate decision, not a taste: `mockup-check.mjs`
  computes WCAG contrast from the file, and hex is the notation it can check exactly.
- `--color-line` (decoration: card edges, dividers) owes no contrast floor; `--color-edge` (the
  boundary of a control a person must find) must reach 3:1 on `bg` and on `surface`.
- Text pairs must reach 4.5:1: `ink` and `muted` on `bg` and on `surface`, `primary-fg` on
  `primary`, and each status colour (`success`, `warning`, `danger`) used as text on `bg`/`surface`.
- Dark mode, when the brief asks for it, is a second set of values under a `.dark` class
  (`@custom-variant` above) — its own solved pairs, never an inversion of the light set. The gate
  checks the pairs per mode: light from `@theme`, dark from the `.dark` overrides merged over light.
- Spacing rides Tailwind's default scale; a project spacing decision is recorded by overriding
  `--spacing-*` here, not by arbitrary values in pages.

## Give it a face (identity, not a template)

Safe is the failure mode: any client, same blue-and-white admin. Before tokens, write the identity
down in the screen contract or theme comment — subject world, palette, shape language, type voice,
one motif, and what the product is *not*:

- An industrial workshop reads as charcoal + safety orange + hazard-yellow stripes, square corners,
  2px ink rules, mono index labels (`01 — Dịch vụ`) and a rotated stamp for the one confirmed state.
- A commerce admin reads as navy + royal blue with one lime data accent, soft `rounded-3xl` bento
  cards, black-weight tabular numbers and KPI sparklines — the accent marks only what matters
  (the peak bar, the delta, the online dot).

A motif is CSS defined once in `theme.css` (after the `@custom-variant` line) using theme variables
only — no hex in the page copy either — and embedded in every page beside the `@theme` block:

```css
.hazard {
  background-image: repeating-linear-gradient(
    45deg,
    var(--color-accent) 0 14px,
    var(--color-dark) 14px 28px
  );
}
```

The gate syncs the `@theme` block exactly; motif CSS is copied by hand and kept identical in
`theme.css` and every page — the screenshot review is what catches a missing stripe. Use the motif
as a system (hero edge, footer edge, the confirmed stamp), not as decoration on every card.

Surface treatments follow the same rule: define glow, glass, mesh or shadow helpers as CSS classes
in `theme.css` (after `@custom-variant`) and build them from theme roles with `color-mix()` —
`color-mix(in srgb, var(--color-glow-a) 35%, transparent)` — never a literal colour. When a
direction needs extra atmosphere, add optional effect roles (for example `--color-glow-a`,
`--color-glow-b`) to `@theme` and sync them like every other token. CSS-only motion uses classes
defined in the theme with a `@media (prefers-reduced-motion: reduce)` stop; no animation library
or application JavaScript. See [directions.md](directions.md) for the direction cookbook.

## How a mockup loads Tailwind (preview only)

A mockup page is a single HTML file a client can open from disk. It loads the Tailwind **browser
build** (`@tailwindcss/browser`) and embeds the theme in a `text/tailwindcss` style block — the
browser build reads `@theme` only from there, never from a linked stylesheet (verified against
`@tailwindcss/browser@4`: an external `@import` of the theme compiles no utilities):

```html
<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4.3.5/dist/index.global.js" integrity="sha384-t+qLIxS5zM/KF99/doWY+dxTsavdvgayaZt8A9ntLsUjEkiXzYl5M3Ij8zVFPL9j" crossorigin="anonymous"></script>
<style type="text/tailwindcss">
  /* the @theme block copied verbatim from theme.css */
</style>
```

`theme.css` stays the canonical copy (the shipped app imports it through the project's build), and
`mockup-check.mjs` fails any page whose embedded `@theme` differs from it by one character — one
theme, two homes, gate-synced. Consequences, both accepted deliberately:

- Viewing a mockup needs a network connection. That is fine for a client preview; it is why a mockup
  is never production code. The build is pinned to one exact version with an SRI hash (group D fails
  an unpinned or integrity-less load): an approved page cannot restyle itself when the CDN moves,
  and changing the pin changes the page — hence its approval hash.
- Approval reproducibility has one honest limit: the hash covers the page (pin included), the theme
  and the contract, not the CDN's bytes beyond what SRI pins. Offline, a mockup shows no styles;
  bring the file up on a networked machine for the approval meeting.
- Changing a token means editing `theme.css` and re-copying the block into every page; the gate
  names every page that was missed.

Fonts load the same preview way: a stylesheet link naming the families in `--font-*`, first family
carrying every subset the brief needs (Vietnamese when the UI is Vietnamese). The shipped app loads
fonts through its own pipeline; the mockup link is not copied into production.

Screenshot proof is part of the build, not a courtesy: an unstyled screenshot means the embedding
broke (the classic cause is copying from the word `@theme` inside a comment instead of the real
`@theme {` block) — a green static gate over an unstyled page is a failed build, never a pass.

## What the shipped screen inherits

`cpt-ship` builds the real screen in the project stack and imports the same `theme.css` values into
the project's Tailwind setup (the Vite plugin or CLI build reads the identical `@theme` block). The
mockup page's utility classes are the reference for composition; the theme is the reference for
values. If the project's Tailwind major differs from the mockup's, the theme block is the handoff,
not the CDN script.

## Forbidden in mockup pages

`mockup-check.mjs` fails a page that carries: a hex colour anywhere; an arbitrary-value class
(`bg-[#123456]`, `mt-[13px]`); an inline `style` attribute; a value in `theme.css` that a page then
overrides locally. The fix is always at the theme — add the role, restyle every screen at once. A page also must not
add an application script or an animation library; only the pinned Tailwind browser build and the
font stylesheet are fetched.
