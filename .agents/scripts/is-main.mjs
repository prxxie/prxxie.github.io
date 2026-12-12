#!/usr/bin/env node
/**
 * Decide whether the module holding a `metaUrl` is the file `node` was asked to run.
 *
 * The obvious guard compares `import.meta.url` with `file://` plus the raw `process.argv[1]`: a `file:` URL against the
 * path spelling the caller typed, and `node` builds the URL from the module's **realpath** with every character that a
 * URL must encode escaped. The two disagree whenever the path reaches the file through a symlink (`/tmp` and `/var` on
 * macOS are symlinks into `/private`) or holds a space, and the script then does nothing and exits `0` — a gate that
 * passes without having run. This compares realpaths instead (US-DSN-016).
 *
 * Node standard library only (NFR-03).
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * True when `process.argv[1]` names the same file as `metaUrl`.
 *
 * @param {string} metaUrl the caller's `import.meta.url`
 * @returns {boolean} false when there is no entry path, or it cannot be resolved — an import, never a fatal
 */
export function isMain(metaUrl) {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}
