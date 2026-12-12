# AGENTS.md

Entry point for every AI coding agent working in this repository. Read it fully before producing output.

**Precedence (high → low):** security → the user's instructions → hard rules below → `.agents/rules/` → defaults.
Overriding a hard rule needs the explicit procedure in [rule 01 §6](.agents/rules/01-workflow.md); security (rule 06)
is never overridden this way — ask instead.

---

## 1. How this project is built

This project follows the **Client Project Toolkit (CPT) workflow**: an idea or spec becomes a set of AI-friendly docs,
the docs become a backlog of user stories, and independent lanes ship in parallel while a lane ships one story at a
time. The docs are the source of truth for *what*
to build; `.agents/rules/` is the working agreement for *how*.

| Phase | Skill | Produces |
|-------|-------|----------|
| 1. Adopt existing code (only if the repo already has code) | `cpt-adopt` | Draft brief reverse-engineered from the code, adopt report, intent questions |
| 2. Ingest existing material (optional) | `cpt-ingest` | Draft facts and gaps from `docs/00-source/` |
| 3. Interview | `cpt-interview` | `docs/00-source/brief.md`, open questions |
| 4. Research (when the brief does not hold the fact) | `cpt-research` | `docs/00-source/research.md` — sourced business rules, architecture options, third-party API facts |
| 5. Choose the stack packs | `cpt-pack` | `cpt-stack-<name>` skills for the decided stack, recorded in AGENTS.md and conventions.md |
| 6. Generate docs | `cpt-docs` | `docs/01-overview/`, `docs/02-reference/`, ADRs, the PROJECT section below |
| 7. Plan | `cpt-plan` | Epics and stories in `docs/03-stories/`, delivery plan |
| 8. Ship a story | `cpt-ship <STORY-ID>` | Code, tests, updated story status |
| 9. Review | `cpt-review` | Review verdict against story, rules, and Definition of Done |
| 10. Gate (full tier) | `cpt-signoff` | Gate evidence and signatures in `docs/05-quality/acceptance-signoff.md` |
| 11. Release | `cpt-release` | Release record in `docs/07-release/`, deployed environment, rollback plan |
| 12. Operate | `cpt-ops` | Runbook and SLOs in `docs/08-ops/`, incident and postmortem records |
| Any time | `cpt-decide` | Open questions and ADRs in `docs/04-decisions/` |
| Any time | `cpt-change` | Change request applied across docs and stories |
| Any time | `cpt-visual` | Architecture and decision diagrams in `docs/02-reference/diagrams/` |
| Any time | `cpt-design` | Three directions derived from the subject and shown as a specimen, the chosen one locked as seeds in `docs/02-reference/design-system.md`, its tokens generated from those seeds and gated |
| Any time (full tier) | `cpt-report` | Status or sprint report in `docs/06-reports/` |

**Not sure where to start?** Code but no `docs/00-source/brief.md`: run `cpt-adopt`. No code yet: if
`docs/00-source/` holds specs, run `cpt-ingest` first, then `cpt-interview`. Otherwise read `docs/README.md`.

## 2. Hard rules

1. **Docs before code.** Do not implement behavior that no story or doc describes. If it is missing, raise an open
   question (`cpt-decide`) or a change request (`cpt-change`) — do not guess.
2. **Never invent facts.** Requirements, APIs, config keys, env vars, and library behavior you have not seen in the
   docs, the code, or official documentation must be verified or explicitly marked as an assumption.
3. **One story at a time per lane.** A lane is a connected component of `depends_on` in
   `docs/03-stories/delivery-plan.md` (standard and full tiers): different lanes may run in parallel, two stories where
   one waits on the other may not. Work through `cpt-ship`. A story must meet the Definition of Ready before work starts
   and the Definition of Done before it is marked `done` — see `.agents/rules/03-definition-of-ready-and-done.md`.
4. **Keep docs in sync.** If a change alters behavior, contracts, or data, update the affected docs in the same change.
5. **Verify the doc set** after editing anything under `docs/`: `node .agents/scripts/verify-docs.mjs --fix`
   (regenerates counts and index tables, then checks every contract). Never edit generated blocks by hand.
6. **Surgical changes.** Touch only what the task requires. No new dependencies without explicit approval.
7. **No secrets** in code, docs, or commits.

**These rules are defaults with one exception: the user may override them explicitly.** The override procedure (what
counts as explicit, what must be recorded, and the two rules with no override) is
[rule 01 §6](.agents/rules/01-workflow.md). Never override security (rule 06) this way; ask instead.

## 3. Where things live

```
AGENTS.md            ← you are here
.agents/
├─ skills/           CPT skills (cpt-*) and stack packs (cpt-stack-*), one folder per skill with SKILL.md
├─ cpt.json          Where the toolkit lives and which CPT version installed it (used for packs)
├─ rules/            Working agreement — read the one relevant to your task
├─ templates/        Templates the skills fill in
└─ scripts/          verify-docs.mjs (checks docs/), docs-query.mjs (reads docs by id: get, section, pack, list,
                     refs), docs-serve.mjs (serves the viewer and docs/ read-only), docs-viewer.html (the viewer)
docs/                ← WHAT to build (layout depends on tier; see docs/README.md)
├─ 00-source/        Original input: brief, specs, change requests. Read-only except brief.md and the ingest/adopt reports
├─ 01-overview/      Project overview, architecture, glossary, NFRs, conventions
├─ 02-reference/     Lookup material: API, data model, screens, CLI (standard and full tiers)
├─ 03-stories/       Backlog: EPIC-<nn>-<slug>/US-<CODE>-<nnn>-<slug>.md
├─ 04-decisions/     open-questions.md and adr/
├─ 05-quality/       Test cases and gate sign-off (full tier), review findings log (standard and full)
├─ 06-reports/       Status and sprint reports (full tier)
├─ 07-release/       Release records REL-… and their index
└─ 08-ops/           Runbook, SLOs, incident records
```

| Rule | Read when |
|------|-----------|
| [01-workflow.md](.agents/rules/01-workflow.md) | Starting any task |
| [02-docs-navigation.md](.agents/rules/02-docs-navigation.md) | Reading or editing `docs/` |
| [03-definition-of-ready-and-done.md](.agents/rules/03-definition-of-ready-and-done.md) | Picking up or finishing a story |
| [04-git.md](.agents/rules/04-git.md) | Branching, committing, opening a PR |
| [05-testing.md](.agents/rules/05-testing.md) | Writing or changing code |
| [06-security.md](.agents/rules/06-security.md) | Handling input, auth, data, secrets, dependencies |

## 4. PROJECT

> Filled in by `cpt-docs` after the interview. Until then, discover facts from config files before relying on them.
> Do not invent commands.

<!-- cpt:project:start -->
- **Name**: homepage — Pham Thanh Chung's personal site at `https://prxxie.github.io`
- **Docs tier**: lite
- **Project type**: web-app (static site, no backend)
- **Stack**: Astro 7 (static output) · TypeScript strict · pnpm 10 · Node 24 LTS · GitHub Pages via GitHub Actions
  (ADR-0001, ADR-0002)
- **Stack packs**: `cpt-stack-browser-verify` (skills `cpt-stack-<name>`; the conventions below override them)
- **Build**: `pnpm build` (`astro build` → `dist/`) (planned — verify after US-FND-001)
- **Test**: `pnpm test` (`vitest run`) (single test: `pnpm vitest run tests/unit/<file>.test.ts -t "<name>"`)
  (planned — verify after US-FND-001)
- **Lint / typecheck**: `pnpm check` (`astro check`); links: `pnpm check:links` after build (planned — verify after US-FND-001)
- **Run locally**: `pnpm install` then `pnpm dev` → `http://localhost:4321`; production preview `pnpm preview`
  (planned — verify after US-FND-001)
- **Browser pass** (cpt-stack-browser-verify): dev server `pnpm dev` → `http://localhost:4321`; seeded state: none —
  content files in the repo are the data, an empty collection shows its empty state; evidence: lite tier, no files —
  one `Browser:` line in the review
- **Layout**: `src/pages/` routes · `src/content/{blog,projects}/` Markdown · `src/content.config.ts` schemas ·
  `src/data/profile.ts` CV data · `src/lib/` pure helpers · `src/components/`, `src/layouts/`, `src/styles/` ·
  `tests/unit/` · `scripts/check-links.mjs` · `.github/workflows/deploy.yml` (see `docs/01-overview/architecture.md`)
- **Conventions**:
  - Files: components and layouts `PascalCase.astro`; helpers `camelCase.ts`; content files kebab-case (= URL slug).
  - Logic that filters, sorts or formats goes in `src/lib/` as pure functions with Vitest tests; pages only compose.
  - Content shape changes go through `src/content.config.ts` and `docs/01-overview/architecture.md` § Content contracts.
  - Absolute URLs are built from `Astro.site` only — never hard-code `prxxie.github.io` outside `astro.config.mjs`.
  - No client JS except the theme toggle and the analytics beacon; no UI or CSS framework (ADR-0001).
  - Styles use the tokens in `src/styles/tokens.css`; no raw colours or font sizes in components.
  - Errors: invalid content must fail the build, never be skipped silently.
  - Tests: Vitest in `tests/unit/<module>.test.ts`, named by behaviour; no network, fixed dates.
  - Dependencies allowed: those listed in ADR-0001; anything else needs the owner's approval.
  - Commit `pnpm-lock.yaml`; Node version from `.nvmrc`.
<!-- cpt:project:end -->
