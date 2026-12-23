Load when § 4 writes the release record — the section checklist and the evidence shapes below; the record's front
matter and section order come from `.agents/templates/release.md`, which this file does not restate.

## Section checklist

- **Included stories** — table of `US-…` ids with title and epic. Only `done` stories.
- **Changes** — breaking ⚠️ first, then features, then fixes, in the user's words, not commit subjects.
- **Migrations** — forward, backfill, reverse; `none — <reason>` when there are none. Irreversible steps say ⚠️ and
  name the backup that makes them recoverable.
- **Pre-release gates** — RR1–RR8 with the evidence: commit sha, exact commands, result lines.
- **Deployment** — the exact steps per environment, in order, as commands from `deployment.md`. Not "run the pipeline".
- **Post-deploy checks** — the smoke path through each critical flow, the SLO/error-budget signal, and how long to watch.
- **Rollback** — trigger, steps, data implications, who runs it. Copy the commands, not a reference to another doc.
- **Notes** — known issues shipped anyway, follow-ups, related change requests and incidents.

## Evidence recorded per environment

For each environment: environment, timestamp (UTC), commit sha, pipeline/run id or command, who ran it, result.
Redact secrets — a token in a release record is a leaked token.
