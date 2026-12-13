# Open questions

Questions that block or shape the work and that only the product owner, client, or user can answer. Managed with
`cpt-decide`. Format: [.agents/rules/02-docs-navigation.md § 5](../../.agents/rules/02-docs-navigation.md#5-open-questions).

<!-- cpt:oq-summary -->
**Open: 4 · Blocking: 0 · Answered: 0 · Withdrawn: 0**

| Id | Question | Status | Blocking |
|---|---|---|---|
| [OQ-01](open-questions.md#oq-01--which-personal-projects-are-listed-on-projects-first) | Which personal projects are listed on `/projects` first? | open | — |
| [OQ-02](open-questions.md#oq-02--are-the-presentation-defaults-chosen-by-cpt-docs-acceptable) | Are the presentation defaults chosen by cpt-docs acceptable? | open | — |
| [OQ-03](open-questions.md#oq-03--how-do-the-generated-tokens-reach-srcstylestokenscss-and-follow-the-theme-toggle) | How do the generated tokens reach `src/styles/tokens.css` and follow the theme toggle? | open | — |
| [OQ-04](open-questions.md#oq-04--how-are-the-web-fonts-delivered) | How are the web fonts delivered? | open | — |
<!-- /cpt:oq-summary -->

---

## OQ-01 — Which personal projects are listed on `/projects` first?

No personal project was named during the interview, but the success measure needs ≥ 2 live projects three months
after launch. The projects index can ship with an empty state and gain cards as projects go live; each card needs a
name, one-line description, stack tags, a `*.pages.dev` URL and a repo URL. Recommended: ship the empty state, add a
card per project as it deploys.

- **Status**: open
- **Raised**: 2026-12-12 by cpt-interview
- **Blocks**: none
- **Assumption**: `/projects` ships with an empty state; cards are added as projects go live
- **Answer**: —

## OQ-02 — Are the presentation defaults chosen by cpt-docs acceptable?

The brief fixes which pages exist and what they show, but not how many items or in which order. `cpt-docs` chose
defaults so stories can state exact criteria; each is a one-line change in `src/lib/` or a page if the owner prefers
otherwise. Recommended: accept them and adjust after the first deploy.

- **Status**: open
- **Raised**: 2026-12-12 by cpt-docs
- **Blocks**: none
- **Assumption**: home shows the 3 newest posts and up to 3 featured projects; `/blog` lists every published post
  newest first with no pagination; `/projects` lists featured projects first, then by name A→Z; dates display as
  `12 Dec 2026` (`en-GB`); draft posts are visible in `pnpm dev` and absent from production builds
- **Answer**: —

## OQ-03 — How do the generated tokens reach `src/styles/tokens.css` and follow the theme toggle?

`design-tokens.mjs` writes `docs/02-reference/design-tokens.css` with light tokens on `:root` and dark tokens only under
`@media (prefers-color-scheme: dark)`. US-FND-003 AC6 needs a toggle that overrides the system preference through
`data-theme` on `<html>`, which a media query cannot see; the generated file must not be edited by hand. Options:
(a) a small build-time script derives `src/styles/tokens.css` from the generated file — the light block also under
`:root[data-theme="light"]`, the dark block under `:root[data-theme="dark"]` and under the media query for
`:root:not([data-theme="light"])`; (b) drop the toggle and follow the system preference only (changes AC5, AC6).
Recommended: (a) — no hand-typed value, the toggle stays.

- **Status**: open
- **Raised**: 2026-12-12 by cpt-design
- **Blocks**: none
- **Assumption**: option (a), implemented in US-FND-003 as a Node script with no dependency, run before `astro build`
  and `astro dev`
- **Answer**: —

## OQ-04 — How are the web fonts delivered?

The chosen design (`docs/02-reference/design-system.md`) uses Playfair Display, IBM Plex Sans and JetBrains Mono (SIL Open Font
License, Latin + Vietnamese subsets). ADR-0001 allows no font package. Options: (a) commit the `woff2` files with
their OFL licence under `public/fonts/` and declare them with `@font-face` — no request to a third party, no new
dependency; (b) link Google Fonts — no files in the repo, but every visit sends the visitor's IP to Google and adds a
cross-origin request against the Lighthouse target; (c) system fallbacks only — the design then renders in a
different face. Recommended: (a). The families changed with the 2026-12-13 redesign (control-room); the delivery
question and its recommendation are unchanged.

- **Status**: open
- **Raised**: 2026-12-12 by cpt-design
- **Blocks**: none
- **Assumption**: option (a), Latin and Vietnamese subsets only, `font-display: swap`
- **Answer**: —
