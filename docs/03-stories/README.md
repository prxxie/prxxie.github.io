# Backlog — homepage

Lite tier: no delivery plan; the order below is the plan. One story at a time per lane (AGENTS.md hard rule 3).

<!-- cpt:stats -->
| Stories | Done | In progress | Ready | Blocked | Draft | Closed |
|---|---|---|---|---|---|---|
| 18 | 18 | 0 | 0 | 0 | 0 | 0 |

AC met 84/84 (100.0%)
Open questions: **Open: 4 · Blocking: 0 · Answered: 0 · Withdrawn: 0**
<!-- /cpt:stats -->

<!-- cpt:epics -->
| Epic | Code | Title | Stories | Done | Blocked |
|---|---|---|---|---|---|
| [EPIC-00-foundation](EPIC-00-foundation/README.md) | FND | Foundation | 3 | 3 | 0 |
| [EPIC-01-about](EPIC-01-about/README.md) | ABOUT | About and portfolio | 4 | 4 | 0 |
| [EPIC-02-blog](EPIC-02-blog/README.md) | BLOG | Blog | 5 | 5 | 0 |
| [EPIC-03-projects](EPIC-03-projects/README.md) | PROJ | Personal projects | 3 | 3 | 0 |
| [EPIC-04-discoverability](EPIC-04-discoverability/README.md) | SEO | Discoverability and quality | 3 | 3 | 0 |
<!-- /cpt:epics -->

## Before the first story

Run `cpt-design` first (owner's decision, 2026-12-12): it writes `docs/02-reference/design-system.md` and the tokens that
US-FND-003 and every later screen use.

## Blocked stories

None. Two open questions are accepted as assumptions: OQ-01 (US-PROJ-001) and OQ-02 (US-BLOG-001, US-BLOG-002,
US-BLOG-005, US-PROJ-001, US-PROJ-002).

## Suggested order

Owner priority: foundation → about → blog → projects → discoverability.

| # | Story | Size | Waits on |
|---|-------|------|----------|
| 1 | US-FND-001 | M | — |
| 2 | US-FND-002 | S | US-FND-001 |
| 3 | US-FND-003 | M | US-FND-001, `cpt-design` |
| 4 | US-ABOUT-001 | M | US-FND-003 |
| 5 | US-ABOUT-002 | S | US-ABOUT-001 |
| 6 | US-BLOG-001 | M | US-FND-003 |
| 7 | US-BLOG-002 | S | US-BLOG-001 |
| 8 | US-BLOG-003 | M | US-BLOG-002 |
| 9 | US-BLOG-004 | S | US-BLOG-001 |
| 10 | US-BLOG-005 | S | US-BLOG-002, US-ABOUT-002 |
| 11 | US-PROJ-001 | M | US-FND-003 |
| 12 | US-PROJ-002 | S | US-PROJ-001, US-ABOUT-002 |
| 13 | US-SEO-001 | S | US-FND-003 |
| 14 | US-SEO-002 | S | US-FND-002, US-FND-003 |
| 15 | US-SEO-003 | S | US-BLOG-003, US-BLOG-004, US-BLOG-005, US-PROJ-002, US-SEO-001, US-SEO-002 |
| 16 | US-PROJ-003 | S | US-PROJ-002 |

Critical path: US-FND-001 → US-FND-003 → US-ABOUT-001 → US-ABOUT-002 → US-BLOG-005 → US-SEO-003 (with US-BLOG-001 →
US-BLOG-002 joining at US-BLOG-005). First three to ship: US-FND-001, US-FND-002, US-FND-003.
