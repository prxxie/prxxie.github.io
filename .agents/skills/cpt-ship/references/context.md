# Stack-pack loading and the story-context pack

Load when § 1 of `cpt-ship` reaches a layer with an installed pack, a pack whose frontmatter says
`status: unverified`, or a layer with no pack; and when a `docs-query pack` entry does not resolve or the pack
reports `over budget`. A project with no pack installed and every ref resolved does not read this file. The body
keeps the always-load list (`AGENTS.md`, `conventions.md` when the tier needs it, the pack, the story pack); this
file is the mechanics behind it.

## Per-pack loading

For each layer the story touches, load its stack pack (`cpt-stack-<name>`, listed under Stack packs in `AGENTS.md`)
and follow its "How this plugs into cpt-ship" steps and references. `conventions.md` overrides a pack where they
differ.

- A pack whose frontmatter says `status: unverified` has never been run end to end: confirm each version-sensitive
  command and version pin against current official docs before you rely on it, and say in the report which ones you
  checked.
- If a layer has no pack, `conventions.md` (lite: `AGENTS.md`) governs it — do not install one mid-story on your own:
  note it and let `cpt-pack` decide.

## The `docs-query pack` mechanics

`node .agents/scripts/docs-query.mjs pack <STORY-ID>` prints the story, its `refs` (an anchored ref is one section,
not the file) and the ADRs and OQs it names, each with its word count. Read only that, and do not open those files
again.

- An entry marked `not printed` (not Markdown, or outside the project) is opened only if the story needs it.
- `over budget` (exit 1) means the story pulls in too much: say so in the plan, and prefer a section to a whole file.
