---
id: US-FND-003
title: Give every page the shared layout, SEO head, light and dark theme, and a 404 page
epic: EPIC-00-foundation
status: done
priority: P0
size: M
depends_on: [US-FND-001]
open_questions: []
accepted_assumptions: [OQ-03, OQ-04]
refs: [01-overview/architecture.md#routes, 01-overview/architecture.md#cross-cutting, 01-overview/architecture.md#nonfunctional-requirements]
---

# US-FND-003 — Give every page the shared layout, SEO head, light and dark theme, and a 404 page

## 1. Story

**As a** visitor
**I want** every page to share the same navigation, footer and readable theme
**so that** I can move around the site and reach the owner from anywhere.

## 2. Context

The base layout every later page uses. Visual tokens come from `docs/02-reference/design-system.md`, written by
`cpt-design` before this story starts (owner's decision, 2026-12-12); its generated file is
`docs/02-reference/design-tokens.css`. This story derives `src/styles/tokens.css` from it so the `data-theme` toggle can
override the system preference [assumption: OQ-03], and ships the three web fonts as committed `woff2` files
[assumption: OQ-04]. Navigation grows story by story: this story ships "Home" only; US-ABOUT-001, US-BLOG-002 and US-PROJ-001 each add their entry, so
no link ever points at a page that does not exist yet. Covers NFR-02, NFR-03, NFR-04 (head tags), NFR-05, NFR-06,
NFR-09.

| Topic | Reference |
|-------|-----------|
| Every-page requirements | [architecture.md § Routes](../../01-overview/architecture.md#routes) |
| Theme, client JS | [architecture.md § Cross-cutting](../../01-overview/architecture.md#cross-cutting) |

## 3. Acceptance criteria

| # | Given | When | Then | Done |
|---|-------|------|------|------|
| AC1 | `buildSeo({ title, description, path, type }, site)` in `src/lib/seo.ts` | Called with `{ title: "About", description: "d", path: "/about/", type: "website" }` and `https://prxxie.github.io` | Returns document title `About — Pham Thanh Chung`, canonical `https://prxxie.github.io/about/`, `og:url` equal to the canonical, `og:type` `website` | [x] |
| AC2 | `buildSeo` | Called with `title: null` (home page) and path `/` | Document title is `Pham Thanh Chung`, canonical `https://prxxie.github.io/` (US-ABOUT-002 sets the home title) | [x] |
| AC3 | Any built page | Its HTML is read | It has `<html lang="en">`, one `<title>`, `meta name="description"`, `link rel="canonical"`, `og:title`, `og:description`, `og:url`, `og:type`, and a "Skip to content" link as the first focusable element | [x] |
| AC4 | Any built page | Its header and footer are read | Header nav lists the entries of `src/lib/nav.ts` (this story: Home `/`), the current page's link has `aria-current="page"`; footer has `mailto:it.chungpt1291@gmail.com`, `https://github.com/prxxie` and `https://www.linkedin.com/in/prxxie`, and no phone number | [x] |
| AC5 | `resolveTheme(stored, prefersDark)` in `src/lib/theme.ts` | Called with `(null, true)`, `(null, false)`, `("light", true)`, `("dark", false)`, `("bogus", true)` | Returns `dark`, `light`, `light`, `dark`, `dark` | [x] |
| AC6 | A page in the browser with no stored theme | The theme toggle is pressed, then the page is reloaded | The theme flips, `localStorage.theme` holds the new value, the reloaded page shows it with no flash of the other theme, and the toggle has an accessible name and visible focus | [x] |
| AC7 | The built site | `/does-not-exist` is requested from `pnpm preview` | `dist/404.html` is served with heading "Page not found", the header nav, and a link to `/` | [x] |
| AC8 | Any page in the browser | `document.cookie` is read after load and after using the toggle | It is the empty string | [x] |

## 4. Contract

- `src/layouts/BaseLayout.astro` props: `title: string | null`, `description: string`, `type?: "website" | "article"`
  (default `website`).
- `src/lib/nav.ts`: `export const nav: { label: string; href: string }[]`.
- Internal URLs end with `/` (Astro's default directory build format) [inferred].
- Theme: `data-theme="light|dark"` on `<html>`, set by an inline script in `<head>` before first paint
  when a stored choice exists; with none stored the attribute stays absent and the tokens follow
  `prefers-color-scheme` (US-FND-003 as shipped — see review).

## 5. Rules and edge cases

- An unknown stored theme value falls back to the system preference (AC5 last case).
- Only two scripts may ship to the client in the whole site: this toggle and the analytics beacon (US-SEO-002).
- Styles use tokens only — no literal colours or font sizes in components.

## 6. Implementation notes

- `prefers-color-scheme` read with `matchMedia`; keep the inline script tiny.

## 7. Out of scope

- Sitemap and robots — US-SEO-001. RSS link in footer and head — US-BLOG-004.

## 8. Test notes

Unit: `tests/unit/seo.test.ts` (AC1, AC2), `tests/unit/theme.test.ts` (AC5). AC3, AC4 by reading `dist/` HTML in a test
or the review; AC6–AC8 in the browser pass (cpt-stack-browser-verify).

Red: tests/unit/seo.test.ts::buildSeo and tests/unit/theme.test.ts::resolveTheme failed before implementation —
`Cannot find module '../../src/lib/seo'` / `'../../src/lib/theme'` (2 failed suites); green after (7 lib tests).

## 9. Open questions

None.
