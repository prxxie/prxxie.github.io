#!/usr/bin/env node
/**
 * Claude Code PostToolUse hook: after an edit under docs/, run `verify-docs.mjs --fix` (AGENTS.md hard rule 5).
 *
 * Reads the hook event as JSON on stdin and acts only when `tool_input.file_path` is inside the project's docs/.
 * The generated index files are checked but never fixed: `--fix` rewrites them, so fixing *because* one of them was
 * edited would replace the file the agent just read ("File has been modified since read") and cost a re-read per turn.
 * Exit codes follow the Claude Code hook contract: 0 = nothing to report, 2 = verifier errors (stderr is shown to
 * Claude), 1 = the hook itself failed (shown to the user, non-blocking). Node standard library only.
 *
 * This is a faithful port of the Python hook it replaced (US-NOD-004): same stdin contract, same exit codes, same messages.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";

const VERIFIER = path.join(".agents", "scripts", "verify-docs.mjs");
const VERIFY_ERRORS = 1; // verify-docs.mjs: 1 = errors found, 2 = no docs directory
// Indexes that `--fix` regenerates. Checking them is useful; fixing them from their own edit is not.
const GENERATED = [path.join("docs", "README.md"), path.join("docs", "03-stories", "README.md")];

/** Path.resolve() that also resolves symlinks in the deepest existing ancestor, like Python's Path.resolve(). */
function resolved(target) {
  const absolute = path.resolve(target);
  const tail = [];
  let current = absolute;
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(current), ...tail);
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return absolute;
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}

function editedPath(event) {
  const toolInput = event !== null && typeof event === "object" ? event.tool_input : null;
  if (toolInput === null || typeof toolInput !== "object" || Array.isArray(toolInput)) return "";
  const edited = toolInput.file_path;
  return typeof edited === "string" ? edited : "";
}

function main() {
  let event;
  try {
    event = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch (exc) {
    console.error(`cpt-verify-docs: hook input is not JSON: ${exc.message}`);
    return 1;
  }
  const edited = editedPath(event);
  if (!edited) return 0;
  const cwd = event !== null && typeof event === "object" && typeof event.cwd === "string" ? event.cwd : "";
  const project = resolved(process.env.CLAUDE_PROJECT_DIR || cwd || process.cwd());
  const target = resolved(path.resolve(project, edited));
  const docs = path.join(project, "docs");
  const parents = new Set();
  for (let parent = path.dirname(target); parent !== path.dirname(parent); parent = path.dirname(parent)) {
    parents.add(parent);
  }
  if (!parents.has(docs) && !parents.has(resolved(docs))) return 0; // docs/ may be a symlink
  if (!fs.statSync(path.join(project, VERIFIER), { throwIfNoEntry: false })?.isFile()) {
    // Nothing to verify against. Say so on stderr (visible to the user) instead of failing silently, but stay
    // non-blocking: editing docs in a project that never installed CPT is not an error.
    console.error("cpt-verify-docs: .agents/scripts/verify-docs.mjs is missing — docs edits are not being checked");
    return 0;
  }

  // Compare canonical paths: `docs/` may be a symlink, and a raw join would never match, so every edit of a generated
  // index would be `--fix`ed right after the agent read it (the one case this hook must not touch).
  const command = [process.execPath, VERIFIER];
  if (!GENERATED.some((name) => target === resolved(path.join(project, name)))) command.push("--fix");
  const result = spawnSync(command[0], command.slice(1), {
    cwd: project,
    encoding: "utf8",
    timeout: 20_000,
    killSignal: "SIGKILL",
  });
  if (result.error) {
    console.error(`cpt-verify-docs: could not run the verifier: ${result.error.message}`);
    return 1;
  }
  if (result.status === VERIFY_ERRORS) {
    console.error("verify-docs.mjs found errors in docs/ — fix them before moving on:");
    console.error((result.stdout ?? "") + (result.stderr ?? ""));
    return 2;
  }
  return 0;
}

process.exitCode = main();
