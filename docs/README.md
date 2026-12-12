# Documentation — homepage

Pham Thanh Chung's personal homepage: portfolio from his CV, a Markdown blog, and links to his personal projects. A
static Astro site deployed to `https://prxxie.github.io` by GitHub Actions; personal projects live in their own repos
and hosts.

| Fact | Value |
|------|-------|
| Tier | lite |
| Project types | web-app (static site, no backend) |
| Stack | Astro 7 · TypeScript · pnpm · Node 24 · GitHub Pages ([ADR-0001](04-decisions/adr/ADR-0001-astro-static-site.md)) |
| Stack packs | `cpt-stack-browser-verify` |

<!-- cpt:stats -->
| Stories | Done | In progress | Ready | Blocked | Draft | Closed |
|---|---|---|---|---|---|---|
| 15 | 15 | 0 | 0 | 0 | 0 | 0 |

AC met 75/75 (100.0%)
Open questions: **Open: 4 · Blocking: 0 · Answered: 0 · Withdrawn: 0**
<!-- /cpt:stats -->

## Start here

| You are… | Read |
|----------|------|
| New to the project | [01-overview/project-overview.md](01-overview/project-overview.md) |
| Picking up work | [03-stories/README.md](03-stories/README.md) |
| Setting up locally or writing code | [01-overview/architecture.md](01-overview/architecture.md) § Source layout, then [AGENTS.md](../AGENTS.md) § PROJECT |
| Frontend (pages, components, content) | [01-overview/architecture.md](01-overview/architecture.md) § Routes and § Content contracts |
| Writing a post or adding a project | [01-overview/architecture.md](01-overview/architecture.md) § Content contracts |
| Reviewing a UI change (QA) | [01-overview/architecture.md](01-overview/architecture.md) § Nonfunctional requirements, `.agents/skills/cpt-stack-browser-verify/` |
| Owner / product decisions | [04-decisions/open-questions.md](04-decisions/open-questions.md), [04-decisions/adr/](04-decisions/adr/) |
| Using an AI agent | [AGENTS.md](../AGENTS.md) |

## Layout

```
docs/
├─ 00-source/      brief.md, ingest-report.md, research.md, the owner's CV (read-only)
├─ 01-overview/    project-overview.md, architecture.md (incl. glossary, NFRs, contracts)
├─ 03-stories/     backlog: 5 epics, 15 stories
├─ 04-decisions/   open-questions.md, adr/ (ADR-0001 stack, ADR-0002 hosting, ADR-0003 analytics)
└─ README.md       this file
```

`02-reference/design-system.md` is added by `cpt-design`.

## Blocking open questions

None block work. Open with an assumption in use: [OQ-01](04-decisions/open-questions.md#oq-01--which-personal-projects-are-listed-on-projects-first)
(first projects), [OQ-02](04-decisions/open-questions.md#oq-02--are-the-presentation-defaults-chosen-by-cpt-docs-acceptable)
(presentation defaults).
