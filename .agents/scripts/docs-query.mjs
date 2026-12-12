#!/usr/bin/env node
/**
 * Read the CPT doc set by id: print one artifact, one section of a doc, or a story's whole context pack, as stored;
 * list stories and questions by their fields; name every doc line that mentions an id.
 *
 * Read-only — it writes no file and runs no check. Every parser it uses is the verifier's own (imported from
 * verify-docs.mjs), so an id the verifier resolves and an id this script prints cannot disagree.
 *
 * Exit codes: 0 found, 1 not found, 2 usage error, unknown id format, a path outside the docs directory, or no docs
 * directory — the verifier's codes. Node standard library only.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
    ADR_FILE_RE,
    BLOCK_RE,
    CONTEXT_WORDS_BUDGET,
    EPIC_DIR_RE,
    INCIDENT_FILE_RE,
    OQ_HEADING_RE,
    OQ_STATUSES,
    PRIORITIES,
    RELEASE_FILE_RE,
    STORY_FILE_RE,
    STORY_ID_RE,
    STORY_STATUSES,
    TC_ROW_RE,
    Verifier,
    anchoredSection,
    blankSpans,
    cmpStr,
    contextPack,
    fenceSpans,
    findStoryFile,
    globalClone,
    headings,
    isDir,
    isFile,
    isUnder,
    readText,
    resolvePath,
    rglobDir,
    splitLines,
    unquote,
} from "./verify-docs.mjs";

const PROGRAM = "docs-query";
const ID_FORMATS = "US-<CODE>-<nnn>, EPIC-<nn>[-<slug>], OQ-<nn>, ADR-<nnnn>, TC-<CODE>-<nnn>, "
    + "CR-<YYYY-MM-DD>-<slug>, REL-<nnn> or INC-<nnn>";
const USAGE = `usage: docs-query.mjs [-h] [--docs DIR] [--budget WORDS] [--status S] [--epic E] [--priority P]
                     <command> <argument>

commands:
  get <ID>               print a doc artifact by its id: ${ID_FORMATS}
  section <file#anchor>  print one section of a Markdown doc (file relative to the docs directory): its heading to the
                         next heading of the same or higher level
  pack <STORY-ID>        print what the story needs to read — the story, its refs, the ADRs and OQs it names — as
                         verify-docs.mjs --context lists it, then the total
  list stories           a table of the stories matching every filter (--status, --epic, --priority), sorted by id
  list questions         a table of the questions in open-questions.md, optionally of one --status, in file order
  refs <ID>              every line of a doc under the docs directory that mentions the id, generated blocks skipped

options:
  -h, --help      show this help message and exit
  --docs DIR      docs directory (default: ./docs; must be inside the working directory)
  --budget WORDS  with pack: exit 1 when the total is above WORDS (default: ${CONTEXT_WORDS_BUDGET})
  --status S      with list: stories ${[...STORY_STATUSES].join("|")}; questions ${[...OQ_STATUSES].join("|")}
  --epic E        with list stories: EPIC-<nn> or the epic's directory name
  --priority P    with list stories: ${[...PRIORITIES].join("|")}

Read-only. Exit codes: 0 found (pack: within budget); 1 not found, a file that cannot be read, or pack over budget;
2 usage error, unknown id format, a pack argument that is not a story id, a section target that is not Markdown, a path
outside the docs directory, a --docs outside the working directory, or no docs directory.`;

const rel = (docs, target) => path.relative(docs, target).split(path.sep).join("/");

/** The files in `dir` whose name carries `id` as the pattern's first group, sorted. */
function named(dir, pattern, id) {
    if (!isDir(dir)) return [];
    return fs.readdirSync(dir).sort()
        .filter((name) => pattern.exec(name)?.[1] === id)
        .map((name) => path.join(dir, name))
        .filter(isFile);
}

/** A directory's entries, or none when it cannot be read — as the verifier's own listing treats it. */
function listNames(dir) {
    try {
        return fs.readdirSync(dir);
    } catch {
        return [];
    }
}

function epicDirs(docs) {
    const stories = path.join(docs, "03-stories");
    if (!isDir(stories)) return [];
    return fs.readdirSync(stories).sort().filter((name) => EPIC_DIR_RE.test(name) && isDir(path.join(stories, name)))
        .map((name) => path.join(stories, name));
}

/** A file is read only when its real path, symlinks resolved, is inside the docs directory. */
const confined = (docs, file) => isUnder(resolvePath(file), docs);

/** Does the epic directory `name` answer to `id` — its whole name, or `EPIC-<nn>` alone? */
const isEpic = (name, id) => name === id || (/^EPIC-\d{2}$/.test(id) && name.startsWith(`${id}-`));

/** One file → the whole file; none → null; several → ambiguous, so that neither is printed. */
function wholeFile(docs, files) {
    if (files.length === 0) return null;
    if (files.length > 1) return { ambiguous: files.map((file) => rel(docs, file)) };
    if (!confined(docs, files[0])) return { outside: rel(docs, files[0]) };
    return { label: rel(docs, files[0]), text: readText(files[0]) };
}

function findQuestion(docs, id) {
    const file = path.join(docs, "04-decisions", "open-questions.md");
    if (!isFile(file)) return null;
    if (!confined(docs, file)) return { outside: rel(docs, file) };
    const text = readText(file);
    const heading = headings(splitLines(text))
        .find((candidate) => candidate.level === 2 && OQ_HEADING_RE.exec(`## ${candidate.text}`)?.[1] === id);
    if (!heading) return null;
    return { label: `${rel(docs, file)}#${heading.anchor}`, text: anchoredSection(text, heading.anchor) };
}

/** Each row that names the TC id, under its own table's header and separator rows, in file order. */
function findTestCase(docs, id) {
    const file = path.join(docs, "05-quality", "test-cases.md");
    if (!isFile(file)) return null;
    if (!confined(docs, file)) return { outside: rel(docs, file) };
    const lines = splitLines(readText(file));
    const tables = new Map(); // first line of the table → its matching rows
    lines.forEach((line, index) => {
        if (TC_ROW_RE.exec(line)?.[1] !== id) return;
        let start = index;
        while (start > 0 && lines[start - 1].startsWith("|")) start -= 1;
        if (!tables.has(start)) tables.set(start, []);
        tables.get(start).push(line);
    });
    if (tables.size === 0) return null;
    const blocks = [...tables].map(([start, rows]) => [lines[start], lines[start + 1], ...rows].join("\n") + "\n");
    return { label: rel(docs, file), text: blocks.join("\n") };
}

const KINDS = [
    [/^US-[A-Z]{2,6}-\d{3}$/, (docs, id) => wholeFile(docs, epicDirs(docs).flatMap((dir) => named(dir, STORY_FILE_RE, id)))],
    [/^EPIC-\d{2}(?:-[a-z0-9]+(?:-[a-z0-9]+)*)?$/, (docs, id) => wholeFile(docs, epicDirs(docs)
        .filter((dir) => isEpic(path.basename(dir), id))
        .map((dir) => path.join(dir, "README.md")).filter(isFile))],
    [/^OQ-\d{2,}$/, findQuestion],
    [/^ADR-\d{4}$/, (docs, id) => wholeFile(docs, named(path.join(docs, "04-decisions", "adr"), ADR_FILE_RE, id))],
    [/^TC-[A-Z]{2,6}-\d{3}$/, findTestCase],
    [/^CR-\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/, (docs, id) => wholeFile(docs,
        [path.join(docs, "00-source", "change-requests", `${id}.md`)].filter(isFile))],
    [/^REL-\d{3}$/, (docs, id) => wholeFile(docs, named(path.join(docs, "07-release"), RELEASE_FILE_RE, id))],
    [/^INC-\d{3}$/, (docs, id) => wholeFile(docs, named(path.join(docs, "08-ops", "incidents"), INCIDENT_FILE_RE, id))],
];

function print(stdout, { label, text }) {
    stdout.write(`<!-- docs-query: ${label} -->\n\n${text.endsWith("\n") ? text : `${text}\n`}`);
    return 0;
}

function get(docs, id, { stdout, stderr }) {
    const kind = KINDS.find(([pattern]) => pattern.test(id));
    if (!kind) {
        stderr.write(`${PROGRAM}: unknown id format '${id}' — expected ${ID_FORMATS}\n`);
        return 2;
    }
    const found = kind[1](docs, id);
    if (found === null) {
        stderr.write(`${PROGRAM}: no artifact with id ${id}\n`);
        return 1;
    }
    if (found.ambiguous) {
        stderr.write(`${PROGRAM}: ${id} is ambiguous — ${found.ambiguous.join(", ")}\n`);
        return 1;
    }
    if (found.outside) {
        stderr.write(`${PROGRAM}: ${found.outside}: outside the docs directory, refused\n`);
        return 2;
    }
    return print(stdout, found);
}

function section(docs, ref, { stdout, stderr }) {
    const hash = ref.indexOf("#");
    const [file, anchor] = hash === -1 ? [ref, ""] : [ref.slice(0, hash), ref.slice(hash + 1)];
    if (!file || !anchor) return usageError(`section: expected <file#anchor>, got '${ref}'`, stderr);
    // Resolved before anything is opened, symlinks included: a ref may only name a file inside the docs directory.
    const target = resolvePath(path.resolve(docs, file));
    if (!isUnder(target, docs)) {
        stderr.write(`${PROGRAM}: ${ref}: outside the docs directory, refused\n`);
        return 2;
    }
    // Markdown only, judged on the real path: the script runs without a prompt, so a `#` line in `.env` or a config
    // file must not make it a section (CR-2026-11-18-query-markdown-only).
    if (!isMarkdown(target)) {
        stderr.write(`${PROGRAM}: ${ref}: only Markdown (.md) is printed, refused\n`);
        return 2;
    }
    if (!isFile(target)) {
        stderr.write(`${PROGRAM}: no file ${file} in the docs directory\n`);
        return 1;
    }
    const text = anchoredSection(readText(target), anchor);
    if (text === null) {
        stderr.write(`${PROGRAM}: no heading '#${anchor}' in ${file}\n`);
        return 1;
    }
    return print(stdout, { label: `${rel(docs, target)}#${unquote(anchor).toLowerCase()}`, text });
}

const isMarkdown = (file) => /\.md$/i.test(file);

/**
 * The story's context pack, printed: the entries `verify-docs.mjs --context` lists, from the same `contextPack()`, each
 * under an entry line and separated by a blank line, then the total. An entry is printed only when its real path is
 * Markdown inside the working directory; any other is listed with its count (CR-2026-11-18-query-markdown-only).
 */
function pack(docs, storyId, { stdout, stderr, cwd, budget }) {
    if (!STORY_ID_RE.test(storyId)) {
        stderr.write(`${PROGRAM}: pack takes a story id (US-<CODE>-<nnn>), got '${storyId}'\n`);
        return 2;
    }
    const storyFile = findStoryFile(docs, storyId);
    if (storyFile === null) {
        stderr.write(`${PROGRAM}: no story ${storyId}\n`);
        return 1;
    }
    let total = 0;
    const blocks = contextPack(docs, storyFile).map(({ label, words, section, file }) => {
        if (words === null) return `<!-- ${PROGRAM}: ${label} (missing) -->\n`;
        total += words;
        const real = resolvePath(file);
        if (!isMarkdown(real) || !isUnder(real, cwd)) return `<!-- ${PROGRAM}: ${label} (${words} words, not printed) -->\n`;
        const text = section ?? readText(real);
        return `<!-- ${PROGRAM}: ${label} (${words} words) -->\n\n${text.endsWith("\n") ? text : `${text}\n`}`;
    });
    stdout.write(`${blocks.join("\n")}\ntotal: ${total} words\n`);
    const limit = budget ?? CONTEXT_WORDS_BUDGET;
    if (total > limit) {
        stdout.write(`over budget: ${total} > ${limit}\n`);
        return 1;
    }
    return 0;
}

const EPIC_ID_RE = /^EPIC-\d{2}(?:-[a-z0-9]+(?:-[a-z0-9]+)*)?$/;
const cell = (value) => String(value ?? "").replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
// The verifier's own table shape: `| a | b |` rows under a `|---|---|` separator.
const table = (header, rows) => [`| ${header.join(" | ")} |\n`, `|${header.map(() => "---").join("|")}|\n`,
    ...rows.map((row) => `| ${row.map(cell).join(" | ")} |\n`)].join("");

/** Which filters each kind takes, and the values each filter allows (null: checked by its own pattern). */
const LIST_FILTERS = {
    stories: { status: STORY_STATUSES, epic: null, priority: PRIORITIES },
    questions: { status: OQ_STATUSES },
};

/** Stories or questions as a table, from the verifier's own parsing; the verifier's findings are not reported here. */
function list(docs, kind, { stdout, stderr, filters }) {
    const allowed = Object.hasOwn(LIST_FILTERS, kind) ? LIST_FILTERS[kind] : null;
    if (!allowed) return usageError(`list: expected stories or questions, got '${kind}'`, stderr);
    for (const [name, value] of Object.entries(filters)) {
        if (!(name in allowed)) return usageError(`argument --${name}: not allowed with list ${kind}`, stderr);
        const values = allowed[name];
        const valid = values ? [...values].includes(value) : EPIC_ID_RE.test(value);
        if (!valid) {
            const expected = values ? [...values].join(", ") : "EPIC-<nn> or EPIC-<nn>-<slug>";
            stderr.write(`${PROGRAM}: --${name} '${value}' — expected one of ${expected}\n`);
            return 2;
        }
    }
    const refuse = (file) => {
        stderr.write(`${PROGRAM}: ${rel(docs, file)}: outside the docs directory, refused\n`);
        return 2;
    };
    // Every path the verifier will open is checked first — on existence, not file type, so a link to a directory,
    // a device or a FIFO outside the docs directory is refused before anything reads it.
    const verifier = new Verifier(docs);
    if (kind === "questions") {
        if (fs.existsSync(verifier.oqFile) && !confined(docs, verifier.oqFile)) return refuse(verifier.oqFile);
        const rows = [...verifier.parseQuestions().values()]
            .filter((question) => !filters.status || question.status === filters.status)
            .map((question) => [question.id, question.title, question.status, question.fields.get("Blocks") ?? ""]);
        stdout.write(table(["Id", "Question", "Status", "Blocks"], rows));
        return 0;
    }
    // What `collectStories()` opens: each epic's README.md (`parseEpic`) and its US-*.md files (the verifier's glob).
    const leaving = epicDirs(docs)
        .flatMap((dir) => [path.join(dir, "README.md"), ...listNames(dir).filter((name) => /^US-.*\.md$/.test(name))
            .map((name) => path.join(dir, name))])
        .find((file) => fs.existsSync(file) && !confined(docs, file));
    if (leaving) return refuse(leaving);
    const rows = [...verifier.collectStories().values()]
        .map((story) => ({ story, epic: path.basename(path.dirname(story.path)) }))
        .filter(({ story, epic }) => (!filters.status || story.status === filters.status)
            && (!filters.priority || story.meta.get("priority") === filters.priority)
            && (!filters.epic || isEpic(epic, filters.epic)))
        .sort((a, b) => cmpStr(a.story.id, b.story.id))
        .map(({ story, epic }) => {
            const depends = story.meta.get("depends_on");
            return [story.id, story.meta.get("title"), epic, story.status, story.meta.get("priority"),
                story.meta.get("size"), Array.isArray(depends) && depends.length ? depends.join(", ") : "—"];
        });
    stdout.write(table(["Id", "Title", "Epic", "Status", "Priority", "Size", "Depends on"], rows));
    return 0;
}

/**
 * The generated blocks of a doc as character spans, found exactly as the verifier's `syncBlocks` finds them: `BLOCK_RE`
 * on a copy with fenced code blanked, so a marker must be closed by its own name and a quoted or fenced one opens nothing.
 */
function generatedSpans(text) {
    return [...blankSpans(text, fenceSpans(text)).matchAll(globalClone(BLOCK_RE))]
        .map((match) => [match.index, match.index + match[0].length]);
}

/** Every line of a Markdown doc under the docs directory that names the id, outside the generated blocks. */
function refs(docs, id, { stdout, stderr }) {
    if (!KINDS.some(([pattern]) => pattern.test(id))) {
        stderr.write(`${PROGRAM}: unknown id format '${id}' — expected ${ID_FORMATS}\n`);
        return 2;
    }
    // Ids hold only letters, digits and '-', so the id is safe in a pattern. A slugged id (CR-…, EPIC-<nn>-…) must not
    // match the start of a longer slug, which `\b` alone allows at a '-'.
    const after = /^(?:CR-|EPIC-\d{2}-)/.test(id) ? "(?![-a-z0-9])" : "\\b";
    const mention = new RegExp(`\\b${id}${after}`);
    const found = [];
    for (const file of rglobDir(docs, /\.md$/i)) {
        const real = resolvePath(file);
        if (!confined(docs, file) || !isMarkdown(real) || !isFile(real)) continue;
        const text = readText(real);
        const skipped = generatedSpans(text);
        let offset = 0;
        splitLines(text, true).forEach((raw, index) => {
            const start = offset;
            offset += raw.length;
            if (skipped.some(([from, to]) => from <= start && start < to)) return;
            const line = raw.replace(/\r?\n$/, "");
            if (mention.test(line)) found.push(`${rel(docs, file)}:${index + 1}: ${line}\n`);
        });
    }
    stdout.write(found.length ? found.join("") : "no mentions\n");
    return 0;
}

const COMMANDS = new Map([["get", get], ["section", section], ["pack", pack], ["list", list], ["refs", refs]]);
const COMMAND_NAMES = "get, section, pack, list or refs";
const FILTER_FLAGS = ["status", "epic", "priority"];

function usageError(message, stderr) {
    stderr.write(`${USAGE.split("\n")[0]}\n${PROGRAM}: error: ${message}\n`);
    return 2;
}

/** `io` holds `stdout`, `stderr` and `cwd`, each defaulting to the process's own. */
export function main(argv = process.argv.slice(2), io = {}) {
    const stdout = io.stdout ?? process.stdout;
    const stderr = io.stderr ?? process.stderr;
    const cwd = resolvePath(io.cwd ?? process.cwd());
    let docsArg = "docs";
    let budget;
    const filters = {};
    const positional = [];
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "-h" || arg === "--help") {
            stdout.write(`${USAGE}\n`);
            return 0;
        }
        if (arg === "--docs" || arg.startsWith("--docs=")) {
            const value = arg === "--docs" ? argv[(i += 1)] : arg.slice("--docs=".length);
            if (!value) return usageError("argument --docs: expected one argument", stderr);
            docsArg = value;
        } else if (arg === "--budget" || arg.startsWith("--budget=")) {
            const value = arg === "--budget" ? argv[(i += 1)] : arg.slice("--budget=".length);
            if (!/^\d+$/.test(value ?? "") || Number(value) < 1) {
                return usageError(`argument --budget: expected a positive integer, got '${value ?? ""}'`, stderr);
            }
            budget = Number(value);
        } else if (FILTER_FLAGS.some((name) => arg === `--${name}` || arg.startsWith(`--${name}=`))) {
            const name = arg.slice(2).split("=")[0];
            const value = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : argv[(i += 1)];
            if (!value) return usageError(`argument --${name}: expected one argument`, stderr);
            if (name in filters) return usageError(`argument --${name}: given more than once`, stderr);
            filters[name] = value;
        } else if (arg.startsWith("-")) {
            return usageError(`unrecognized arguments: ${arg}`, stderr);
        } else {
            positional.push(arg);
        }
    }
    const [command, argument, ...extra] = positional;
    if (!command) return usageError(`a command is required: ${COMMAND_NAMES}`, stderr);
    if (!COMMANDS.has(command)) return usageError(`unknown command '${command}': expected ${COMMAND_NAMES}`, stderr);
    if (budget !== undefined && command !== "pack") return usageError("argument --budget: only allowed with pack", stderr);
    if (Object.keys(filters).length && command !== "list") {
        return usageError(`argument --${Object.keys(filters)[0]}: only allowed with list`, stderr);
    }
    if (argument === undefined) return usageError(`${command}: an argument is required`, stderr);
    if (extra.length) return usageError(`unrecognized arguments: ${extra.join(" ")}`, stderr);

    // The allow rule lets an agent run this without a prompt, so the docs directory itself is confined to the working
    // directory: otherwise `--docs /` would turn `section` into a reader for any file with a `#` line.
    const docs = resolvePath(path.resolve(cwd, docsArg));
    if (!isUnder(docs, cwd)) {
        stderr.write(`${PROGRAM}: --docs ${docsArg}: outside the working directory, refused\n`);
        return 2;
    }
    if (!isDir(docs)) {
        stderr.write(`${PROGRAM}: docs directory not found: ${docs}\n`);
        return 2;
    }
    try {
        return COMMANDS.get(command)(docs, argument, { stdout, stderr, cwd, budget, filters });
    } catch (error) {
        if (typeof error?.code !== "string" || !error.syscall) throw error; // a bug, not a file the user cannot read
        const where = typeof error.path === "string" ? relTo(docs, error.path) : "a file";
        stderr.write(`${PROGRAM}: cannot read ${where}: ${error.code}\n`);
        return 1;
    }
}

/** A path under the docs directory as the docs see it; anything else as given. */
function relTo(docs, target) {
    return isUnder(path.resolve(target), docs) ? rel(docs, path.resolve(target)) : target;
}

/** True only when this file is the process entry point, so importing it runs nothing. */
function isMainModule() {
    const entry = process.argv[1];
    if (!entry) return false;
    try {
        return fs.realpathSync(entry) === fs.realpathSync(fileURLToPath(import.meta.url));
    } catch {
        return false;
    }
}

if (isMainModule()) {
    process.exitCode = main();
}
