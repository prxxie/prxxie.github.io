#!/usr/bin/env node
/**
 * Serve the docs viewer and `docs/` read-only over HTTP.
 *
 * Nothing else is reachable: the viewer page and what resolves under `docs/` are the whole surface. Every path is
 * decoded once, resolved, and kept only when its real path is inside `docs/`, so `..`, `%2e%2e`, an encoded separator
 * and a symlink out of `docs/` all answer 404. GET and HEAD only; no write, no upload.
 *
 * `GET /events` is the one path outside `docs/`: a Server-Sent Events stream that carries the name of each file that
 * changes under `docs/`, so the viewer can redraw what a person is watching (US-VWR-003). It serves no file, answers no
 * other method, and the `fs.watch` behind it is closed with the server.
 *
 * Exit codes: 0 stopped by a signal, 2 usage error (unknown option, a port that is taken or out of range, a root
 * without `docs/` or the viewer). Node standard library only (NFR-03).
 */

import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const DEFAULT_HOST = "0.0.0.0";
export const DEFAULT_PORT = 8000;
export const LAST_TRIED_PORT = 8010;
export const VIEWER_URL = "/.agents/scripts/docs-viewer.html";
const VIEWER_FILE = [".agents", "scripts", "docs-viewer.html"];
const DOCS_URL = "/docs";
const DOCS_PREFIX = "/docs/";

/** The event stream's path: the only thing served outside `docs/`, and nothing but file names travels on it. */
export const EVENTS_URL = "/events";

const CONTENT_TYPES = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
};

/** A request the command line cannot act on; the caller prints it and exits 2. */
export class UsageError extends Error {}

/**
 * Parse `[--host <address>] [--port <n>] [--root <dir>]`, each also as `--name=value`.
 *
 * @returns {{ host: string, port: number | null, root: string }} `port` is null when none was given: only then may the
 *   server move off default ports that are taken.
 * @throws {UsageError} an unknown option, an option without a value, or a port outside 1–65535.
 */
export function parseArgs(argv, cwd = process.cwd()) {
    const options = { host: DEFAULT_HOST, port: null, root: cwd };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        const eq = arg.indexOf("=");
        const name = arg.startsWith("--") && eq > 0 ? arg.slice(0, eq) : arg;
        const value = () => {
            if (eq > 0) return arg.slice(eq + 1);
            const next = argv[++i];
            if (next === undefined) throw new UsageError(`${name} needs a value`);
            return next;
        };
        switch (name) {
            case "--host": {
                const host = value();
                if (!host) throw new UsageError("--host needs an address");
                options.host = host;
                break;
            }
            case "--port": {
                const raw = value();
                if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 65535) {
                    throw new UsageError(`--port '${raw}' is not a port number between 1 and 65535`);
                }
                options.port = Number(raw);
                break;
            }
            case "--root": {
                const root = value();
                if (!root) throw new UsageError("--root needs a directory");
                options.root = path.resolve(root);
                break;
            }
            default:
                throw new UsageError(`unknown option '${arg}'`);
        }
    }
    return options;
}

/**
 * Resolve one request path to what the server may read, by real path.
 *
 * Pure: it touches the file system to resolve symlinks, never a socket, so the confinement rule is tested on its own.
 *
 * @param {string} root the project root.
 * @param {string} urlPath the request path, query and fragment ignored.
 * @returns {{ status: number, file?: string, directory?: boolean, contentType?: string, location?: string }}
 *   `200` with the real path to read, `301` to a directory that lacks its slash, `404` for everything else.
 */
export function resolveServedPath(root, urlPath) {
    const decoded = decodePath(urlPath);
    if (decoded === null) return { status: 404 };

    const rootAbs = path.resolve(root);
    if (decoded === VIEWER_URL) {
        const file = path.join(rootAbs, ...VIEWER_FILE);
        try {
            if (!fs.statSync(file).isFile()) return { status: 404 };
        } catch {
            return { status: 404 };
        }
        return { status: 200, file, contentType: CONTENT_TYPES[".html"] };
    }

    if (decoded === DOCS_URL) return { status: 301, location: DOCS_PREFIX };
    if (!decoded.startsWith(DOCS_PREFIX)) return { status: 404 };

    const docsRoot = path.join(rootAbs, "docs");
    const real = contained(docsRoot, path.resolve(docsRoot, decoded.slice(DOCS_PREFIX.length)));
    if (real === null) return { status: 404 };

    let stat;
    try {
        stat = fs.statSync(real);
    } catch {
        return { status: 404 };
    }
    if (stat.isDirectory()) {
        if (!decoded.endsWith("/")) return { status: 301, location: `${decoded}/` };
        return { status: 200, file: real, directory: true, contentType: CONTENT_TYPES[".html"] };
    }
    if (!stat.isFile() || decoded.endsWith("/")) return { status: 404 };
    return { status: 200, file: real, contentType: contentTypeOf(real) };
}

/** A directory listing in the shape the viewer discovers files from: relative `<a href>` entries, a slash per directory. */
export function renderListing(directory, urlPath) {
    const entries = fs
        .readdirSync(directory, { withFileTypes: true })
        .filter((entry) => !entry.name.startsWith("."))
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
        .map((entry) => {
            const name = entry.name + (isDirectory(path.join(directory, entry.name)) ? "/" : "");
            const href = escapeHtml(encodeURI(name));
            return `<li><a href="${href}">${escapeHtml(name)}</a></li>`;
        });
    const title = escapeHtml(urlPath);
    return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>docs${title}</title></head>
<body><h1>docs${title}</h1>
<ul>
${entries.join("\n")}
</ul></body>
</html>
`;
}

/**
 * Watch `<root>/docs` and hand each changed file's path — relative to `docs/`, `/`-separated — to `onChange`.
 *
 * Recursive, so a story under `03-stories/EPIC-…/` is seen. The caller owns the handle: `close()` it, or let
 * `createServer`'s `close()` do it.
 *
 * @returns {import("node:fs").FSWatcher | null} null when `docs/` is not a directory, so nothing is watched.
 */
export function watchDocs(root, onChange) {
    const dir = path.join(path.resolve(root), "docs");
    if (!isDirectory(dir)) return null;
    const watcher = fs.watch(dir, { recursive: true }, (_event, filename) => {
        if (filename === null || filename === undefined) return;
        const absolute = String(filename);
        const name = path.isAbsolute(absolute) ? path.relative(dir, absolute) : absolute;
        const posix = name.split(path.sep).join("/");
        if (posix === "" || posix.startsWith("..") || path.isAbsolute(posix)) return;
        onChange(posix);
    });
    // A watcher that loses its directory must not take the server down with it; the next request still answers.
    watcher.on("error", (error) => {
        process.stderr.write(`docs-serve: stopped watching docs/ — ${error.message}\n`);
    });
    return watcher;
}

/** The clients on `/events`: one write per changed name, and `close()` for whoever stops the server. */
function eventStream() {
    const clients = new Set();
    return {
        add(res) {
            clients.add(res);
        },
        drop(res) {
            clients.delete(res);
        },
        send(name) {
            for (const res of clients) res.write(`data: ${name}\n\n`);
        },
        close() {
            for (const res of clients) res.end();
            clients.clear();
        },
    };
}

/**
 * The server, not yet listening. `root` is resolved once; every request is re-checked against it.
 *
 * The watcher and the open event streams belong to the server: its `close()` releases both, so no caller — a test, a
 * command, or the process's own signal handler — leaves a handle behind.
 *
 * @param {{ root: string }} options
 * @returns {import("node:http").Server}
 */
export function createServer({ root }) {
    const rootAbs = path.resolve(root);
    const events = eventStream();
    let watcher = null;
    const server = http.createServer((req, res) => {
        try {
            serve(rootAbs, req, res, events);
        } catch (error) {
            process.stderr.write(`docs-serve: ${req.method} ${req.url} failed — ${error.message}\n`);
            if (!res.headersSent) {
                res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
            }
            res.end("Internal error\n");
        }
    });
    // Watching starts with the socket, not before: a server that cannot bind (a taken `--port`) exits with no handle left
    // behind to keep the process alive.
    server.on("listening", () => {
        watcher ??= watchDocs(rootAbs, (name) => events.send(name));
    });
    const close = server.close.bind(server);
    server.close = (callback) => {
        watcher?.close();
        watcher = null;
        events.close();
        return close(callback);
    };
    return server;
}

function serve(rootAbs, req, res, events) {
    if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
        res.end("Method not allowed\n");
        return;
    }
    const urlPath = req.url || "/";
    if (stripQuery(urlPath) === EVENTS_URL) {
        openEvents(req, res, events);
        return;
    }
    const resolved = resolveServedPath(rootAbs, urlPath);
    if (resolved.status === 301) {
        res.writeHead(301, { Location: resolved.location });
        res.end();
        return;
    }
    if (resolved.status !== 200) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found\n");
        return;
    }
    const body = resolved.directory ? renderListing(resolved.file, stripQuery(urlPath)) : null;
    const length = body === null ? fs.statSync(resolved.file).size : Buffer.byteLength(body);
    res.writeHead(200, { "Content-Type": resolved.contentType, "Content-Length": String(length) });
    if (req.method === "HEAD") {
        res.end();
    } else if (body === null) {
        fs.createReadStream(resolved.file).on("error", (error) => {
            process.stderr.write(`docs-serve: cannot read ${resolved.file} — ${error.message}\n`);
            res.destroy();
        }).pipe(res);
    } else {
        res.end(body);
    }
}

/**
 * Answer one `/events` request: headers, the opening comment, then one `data:` line per change until the client or the
 * server goes away. `HEAD` gets the headers and nothing else.
 */
function openEvents(req, res, events) {
    res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
    });
    if (req.method === "HEAD") {
        res.end();
        return;
    }
    // A comment line opens the stream: the browser fires `onopen` on it, and nothing depends on an event having happened.
    res.write(": connected\n\n");
    events.add(res);
    res.on("close", () => events.drop(res));
}

/**
 * Listen on one port; resolves with the port the operating system bound.
 *
 * @returns {Promise<number>}
 */
export function listen(server, host, port) {
    return new Promise((resolve, reject) => {
        const onError = (error) => {
            server.off("listening", onListening);
            reject(error);
        };
        const onListening = () => {
            server.off("error", onError);
            resolve(server.address().port);
        };
        server.once("error", onError);
        server.once("listening", onListening);
        server.listen(port, host);
    });
}

/** The URLs and the risk line the command prints once it listens; `--host 127.0.0.1` prints neither network line. */
export function startLines(root, host, port) {
    const local = `http://localhost:${port}${VIEWER_URL}`;
    const lines = [`docs-serve: serving docs/ read-only from ${path.resolve(root)}`, `  local:   ${local}`];
    if (isLoopback(host)) return lines;
    for (const address of networkAddresses(host)) {
        lines.push(`  network: http://${address.includes(":") ? `[${address}]` : address}:${port}${VIEWER_URL}`);
    }
    lines.push("Warning: anyone who can reach this machine can read docs/ while this runs. --host 127.0.0.1 keeps it local.");
    return lines;
}

/**
 * Run the command. Never returns while serving: it resolves only when the server stops, with the exit code.
 *
 * @returns {Promise<number>}
 */
export async function main(argv = process.argv.slice(2), io = {}) {
    const stdout = io.stdout ?? process.stdout;
    const stderr = io.stderr ?? process.stderr;
    let options;
    try {
        options = parseArgs(argv);
    } catch (error) {
        if (error instanceof UsageError) {
            stderr.write(`docs-serve: ${error.message}\n`);
            return 2;
        }
        throw error;
    }
    if (!isServedRoot(options.root)) {
        stderr.write(`docs-serve: ${options.root} holds no docs/ or no .agents/scripts/docs-viewer.html\n`);
        return 2;
    }

    const server = createServer({ root: options.root });
    const tried = options.port === null ? portsBetween(DEFAULT_PORT, LAST_TRIED_PORT) : [options.port];
    let bound = null;
    for (const port of tried) {
        try {
            bound = await listen(server, options.host, port);
            break;
        } catch (error) {
            if (error.code !== "EADDRINUSE" && error.code !== "EACCES") {
                stderr.write(`docs-serve: cannot listen on ${options.host}:${port} — ${error.message}\n`);
                return 2;
            }
            if (options.port !== null) {
                stderr.write(`docs-serve: port ${port} is taken\n`);
                return 2;
            }
        }
    }
    if (bound === null) {
        stderr.write(`docs-serve: ports ${DEFAULT_PORT}–${LAST_TRIED_PORT} are all taken\n`);
        return 2;
    }

    for (const line of startLines(options.root, options.host, bound)) stdout.write(`${line}\n`);
    const stop = () => server.close(() => process.exit(0));
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    await new Promise((resolve) => server.once("close", resolve));
    return 0;
}

// ---------- helpers ----------

/** The request path without its query and fragment, percent-decoded once; null when it does not decode. */
function decodePath(urlPath) {
    let decoded;
    try {
        decoded = decodeURIComponent(stripQuery(urlPath));
    } catch {
        return null;
    }
    return decoded.includes("\0") ? null : decoded;
}

function stripQuery(urlPath) {
    return urlPath.split("?")[0].split("#")[0];
}

/** The real path of `candidate` when it is `root` or under it, else null. Symlinks are resolved before the check. */
function contained(root, candidate) {
    try {
        const real = fs.realpathSync(candidate);
        const realRoot = fs.realpathSync(root);
        return real === realRoot || real.startsWith(realRoot + path.sep) ? real : null;
    } catch {
        return null;
    }
}

function isDirectory(target) {
    try {
        return fs.statSync(target).isDirectory();
    } catch {
        return false;
    }
}

function contentTypeOf(file) {
    return CONTENT_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function isLoopback(host) {
    return host === "localhost" || host === "::1" || host.startsWith("127.");
}

/** The IPv4 addresses `host` makes reachable: every non-internal one for `0.0.0.0`, else `host` itself. */
function networkAddresses(host) {
    if (host !== "0.0.0.0" && host !== "::") return [host];
    const addresses = [];
    for (const list of Object.values(os.networkInterfaces())) {
        for (const entry of list ?? []) {
            if (entry.family === "IPv4" && !entry.internal) addresses.push(entry.address);
        }
    }
    return addresses;
}

function isServedRoot(root) {
    return fs.existsSync(path.join(root, "docs")) && fs.existsSync(path.join(root, ...VIEWER_FILE));
}

function portsBetween(first, last) {
    const ports = [];
    for (let port = first; port <= last; port++) ports.push(port);
    return ports;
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
    main().then((code) => {
        process.exitCode = code;
    }, (error) => {
        // 2 is the usage code; a failure this file did not foresee is 1, so a script can tell them apart.
        process.stderr.write(`docs-serve: ${error.message}\n`);
        process.exitCode = 1;
    });
}
