---
name: cpt-research
description: Find the facts the brief cannot hold — behaviour of a third-party API, whether a candidate or existing library is safe to adopt or keep, business rules that exist only in an old repository, trade-offs between architecture options — and record each with its source in docs/00-source/research.md. Use after cpt-interview (or before cpt-docs on an adopted codebase) when a docs step needs a fact nobody supplied, and the web or the code can answer it.
---

# cpt-research

Go and find out. Every fact comes back with where it came from, or it is an assumption facing an open question.

## Inputs

- `docs/00-source/brief.md` — what the project must do, and what it already claims.
- The sources the brief cites, the repository (generated or adopted), and `docs/04-decisions/open-questions.md`.
- The web, when the fact is public: service documentation, public specs and schemas, release notes.
- The questions this run must answer, written down before any searching starts (§ procedure step 1).

## Outputs

- `docs/00-source/research.md` shaped by `.agents/templates/research.md`, seven sections.
- Conflicts and gaps sent to the next `cpt-interview`; architecture recommendations sent to `cpt-decide` as an open
  question or an ADR — **this skill never writes an ADR itself**.

**Never write `docs/01-overview/`, `docs/02-reference/` or a story.** Never edit a source file. Prose that reads like a
product document is the failure mode of this skill.

## Procedure

1. **List the questions.** Read the brief and the open questions; write the facts the doc set will need but nobody
   supplied — one line each, with why it matters. Refuse the vague ones ("research the market") — the scope is what
   the project must integrate with, what rules its data obeys, and what it must decide. Adopting a library, bumping
   one, or auditing the dependencies an adopted repository already carries are questions too — name the library or
   the manifest, never "check the dependencies" in the abstract.
2. **Read the code for rules it never states.** Validation, pricing and rounding, state machines and their illegal
   transitions, permission checks, scheduled jobs, default values. Each rule is `[source: path/to/file#line]` evidence
   with high/medium/low confidence; a rule you only guessed from names is low and belongs in § 7.
3. **Read the official documentation of every service the brief names, and of every library in scope.** Pin the API
   or library version or the read date. For each library — a candidate to adopt, or one already in the
   manifests and lockfiles of an adopted (or generated) repository — record one § 5 row: pinned version, license,
   maintenance and support evidence, runtime/framework compatibility, known CVEs or deprecations, and the
   standard-library or existing-dependency alternative considered. License, maintenance and safety claims come from
   the official docs, the registry page, release notes or an official advisory — never download counts, stars, or a
   blog post alone. An end-of-life, unmaintained, known-CVE or license-incompatible dependency is a § 7 gap, never a
   silent replacement: adopting or swapping a library needs the rule 06 approval, and the § 5 row is its evidence.
   For an open stack question, read the primary docs of each candidate — not blog posts about them — and record what
   the proof would be, not what a marketing page claims.
4. **Compare the architecture options** on the criteria the project actually has (team size, deadline, cost, existing
   skills, data residency). At least two options, each with its trade-offs and cost; a recommendation is advice to
   `cpt-decide`, never a decision.
5. **Write the report** from `.agents/templates/research.md`. Facts with sources first; conflicts with the brief in § 6
   stated plainly; gaps in § 7 with who could answer them.

## Fact tags

| Tag | Means | Legal when |
|-----|-------|------------|
| `[source: https://… — accessed YYYY-MM-DD]` | read from a public source today | the page was actually read this run |
| `[source: path/to/file#section-or-line]` | read from the repository or a supplied file | the location exists |
| `[inferred]` | a conclusion drawn from repository evidence | the evidence is cited next to it |
| `[assumption: OQ-nn]` | nothing supports it | the open question `OQ-nn` exists in `docs/04-decisions/open-questions.md` |

A fact without a tag is a defect, and `cpt-review` treats it as one.

## Hand-off

One line, naming what is next: "Research complete: N findings, M conflicts, K gaps → run `cpt-interview` (conflicts
and gaps) before `cpt-docs`." When the report answers everything and the stack is decided, say so and hand straight to
`cpt-docs`.

## Rules

- **Never assert a fact without a source.** If a search returns nothing authoritative, the finding is a gap, not a
  best guess.
- **Never send secrets or confidential material to a search engine.** If the brief marks material as confidential
  (client contracts, personal data, unreleased pricing), ask before searching, and record the refusal and the reason
  in § 7 when you do not search.
- **Never delete a finding.** Re-running updates the report in place: a source keeps its first access date, and a
  finding that no longer holds is struck through with the date it was withdrawn.
- **Never turn the report into documentation.** It is evidence with an expiry; the doc set cites it, and the cited
  fact is restated in the doc that needs it.
- **Only inside a CPT project.** Write nothing when `docs/00-source/` does not exist; say so in one line and stop.
