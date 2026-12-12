/**
 * The frontmatter reader: the verifier's YAML subset, `key: value`, `key: [a, b]`, and `key:` followed by `- item`
 * lines — plus the Python string primitives it is written in.
 *
 * It lives in its own module because two readers share it: `verify-docs.mjs` (stories, ADRs, open questions) and
 * `design-seeds.mjs` (a design record's seeds). Importing it from `verify-docs.mjs` would make that pair circular, and
 * a circular import is a load-order trap for whoever imports the generator first.
 *
 * Node standard library only.
 */

// --------------------------------------------------------------------------- python-compatible primitives

const PY_WS_CLASS = "\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const PY_WS_START = new RegExp(`^[${PY_WS_CLASS}]+`);
const PY_WS_END = new RegExp(`[${PY_WS_CLASS}]+$`);
const PY_WS_SPLIT = new RegExp(`[${PY_WS_CLASS}]+`);

/** str.strip() with no argument: Python's whitespace set, not JavaScript's. */
export function pyStrip(text) {
    return text.replace(PY_WS_START, "").replace(PY_WS_END, "");
}

export function pyLstrip(text) {
    return text.replace(PY_WS_START, "");
}

/** str.split() with no argument. */
export function pySplitWs(text) {
    return text.split(PY_WS_SPLIT).filter((item) => item !== "");
}

/** str.splitlines(): \n, \r\n, \r, \v, \f, \x1c, \x1d, \x1e, \x85, \u2028 and \u2029 all end a line. */
export function splitLines(text, keepends = false) {
    const separator = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/g;
    const out = [];
    let last = 0;
    for (const match of text.matchAll(separator)) {
        const end = keepends ? match.index + match[0].length : match.index;
        out.push(text.slice(last, end));
        last = match.index + match[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
}

/** Every match replaced, whatever flags the caller passed: `String.replace` keeps the first one without `g`. */
export function subAll(re, replacement, text) {
    return text.replace(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`), replacement);
}

// --------------------------------------------------------------------------- parsing

function scalar(raw) {
    const value = pyStrip(raw);
    // A `#` where a value belongs is a comment, not a value: `key:   # allowed values` reads as no value at all.
    if (value.startsWith("#")) return "";
    const quoted = /^(["'])(.*?)\1\s*(?:#.*)?$/.exec(value);
    if (quoted) return quoted[2];
    return pyStrip(subAll(/\s+#.*$/, "", value));
}

function inlineList(raw) {
    const inner = subAll(/\s+#.*$/, "", pyStrip(raw)).slice(1, -1);
    return inner.split(",").filter((item) => pyStrip(item) !== "").map((item) => scalar(item));
}

/** A minimal YAML subset: `key: value`, `key: [a, b]`, and `key:` followed by `- item` lines. */
export function parseFrontmatter(text) {
    const lines = splitLines(text);
    if (!lines.length || pyStrip(lines[0]) !== "---") return null;
    let end = -1;
    for (let i = 1; i < lines.length; i += 1) {
        if (pyStrip(lines[i]) === "---") {
            end = i;
            break;
        }
    }
    if (end < 0) return null;

    const meta = new Map();
    let currentListKey = null;
    for (const line of lines.slice(1, end)) {
        if (!pyStrip(line) || pyLstrip(line).startsWith("#")) continue;
        const item = /^\s*-\s+(.*)$/.exec(line);
        if (item && currentListKey !== null) {
            meta.set(currentListKey, [...meta.get(currentListKey), scalar(item[1])]);
            continue;
        }
        const pair = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
        if (!pair) continue;
        const key = pair[1];
        const raw = pair[2];
        // The same rule as `scalar()`: a line that is only a comment leaves the key empty, as `key:` alone does.
        const stripped = pyStrip(raw).startsWith("#") ? "" : pyStrip(subAll(/\s+#.*$/, "", raw));
        if (stripped === "") {
            meta.set(key, []);
            currentListKey = key;
        } else if (stripped.startsWith("[") && stripped.endsWith("]")) {
            meta.set(key, inlineList(stripped));
            currentListKey = null;
        } else {
            meta.set(key, scalar(raw));
            currentListKey = null;
        }
    }
    return meta;
}
