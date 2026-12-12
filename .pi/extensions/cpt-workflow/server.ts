/**
 * The docs viewer's server, as the board starts it (US-PIA-010): spawned once per session on the loopback address with an
 * argument array, its `local:` line read from stdout to get the URL, and stopped at `session_shutdown`. Nothing else in
 * the extension listens on a socket.
 *
 * ⚠️ security-sensitive: `--host 127.0.0.1` keeps `docs/` on this machine (ADR-0013), so there is no network URL to show
 * and no warning to keep on screen. A person who wants the board on another device runs the command by hand. The command
 * is never run through a shell.
 */

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

/** The script the server is: the kit ships it, and an install older than `US-VWR-002` has none. */
export const DOCS_SERVE = path.join(".agents", "scripts", "docs-serve.mjs");

/** The address the server pi starts listens on: the loopback one, so the local network cannot read `docs/` (ADR-0013). */
export const LOOPBACK = "127.0.0.1";

/** The fragment that opens the viewer on its board. */
const BOARD_FRAGMENT = "#board";

/** The read end of a child process, as pi's host hands it over; a fake in the suite answers instead. */
export interface ChildLike {
	stdout?: { on(event: "data", listener: (chunk: Buffer | string) => void): void } | null;
	stderr?: { on(event: "data", listener: (chunk: Buffer | string) => void): void } | null;
	on(event: "exit", listener: (code: number | null, signal: string | null) => void): void;
	kill(signal?: string): boolean;
}

/** The machine the board runs on: what the suite replaces, so no test spawns a real server. */
export interface HostEnvironment {
	spawn(command: string, args: string[], options: { cwd: string }): ChildLike;
}

/** The host pi runs on: Node's own `child_process.spawn`. */
export function defaultHost(): HostEnvironment {
	return {
		spawn(command, args, options) {
			// No shell: an argument array, from the project root, writing nowhere the board could not read.
			return spawn(command, args, { cwd: options.cwd, stdio: ["ignore", "pipe", "pipe"] });
		},
	};
}

/**
 * One server for the session. `start()` spawns it the first time and returns at once: the URL arrives on stdout a moment
 * later and `url()` waits for it. `stop()` ends it; a server that exits on its own says why, and the next `start()`
 * spawns a new one.
 */
export class ViewerServer {
	/** The local URL the server printed, without the board fragment; null until it prints one. */
	local: string | null = null;
	private child: ChildLike | null = null;
	private stderr = "";
	private stopped: string | null = null;
	private buffer = "";
	private readonly host: HostEnvironment;
	private readonly root: string;

	constructor(host: HostEnvironment, root: string) {
		this.host = host;
		this.root = root;
	}

	/** True while the process this extension started is alive. */
	get running(): boolean {
		return this.child !== null;
	}

	/** True when this install ships the server at all. */
	available(): boolean {
		return fs.existsSync(path.join(this.root, DOCS_SERVE));
	}

	/** Start it, or do nothing when it already runs. */
	start(): void {
		if (this.child !== null) return;
		// An install older than US-VWR-002 ships no server: `statusLine()` says so, and nothing is spawned to fail on us.
		if (!this.available()) return;
		this.stopped = null;
		this.stderr = "";
		this.buffer = "";
		let child: ChildLike;
		try {
			child = this.host.spawn("node", [path.join(this.root, DOCS_SERVE), "--host", LOOPBACK, "--root", this.root], { cwd: this.root });
		} catch (error) {
			this.stopped = `viewer stopped: ${error instanceof Error ? error.message : String(error)}`;
			return;
		}
		this.child = child;
		child.stdout?.on("data", (chunk) => this.read(String(chunk)));
		child.stderr?.on("data", (chunk) => {
			const last = String(chunk).trim().split("\n").filter((line) => line !== "").at(-1);
			if (last !== undefined) this.stderr = last;
		});
		child.on("exit", (code, signal) => {
			if (this.child !== child) return; // stopped by us, not stopped on its own
			this.child = null;
			this.local = null;
			this.stopped = `viewer stopped: ${this.stderr === "" ? (signal ?? `exit ${code}`) : this.stderr}`;
		});
	}

	/** Stop the server this extension started, and only that one. */
	stop(): void {
		const child = this.child;
		this.child = null;
		child?.kill("SIGTERM");
	}

	/** The local URL with the board fragment: what the notification hands the user. */
	localUrl(): string | null {
		return this.local === null ? null : `${this.local}${BOARD_FRAGMENT}`;
	}

	/** The board URL once the server has printed one, or null when it cannot come — stopped, absent, or out of time. */
	async url(timeout: number): Promise<string | null> {
		const deadline = Date.now() + timeout;
		for (;;) {
			const url = this.localUrl();
			if (url !== null) return url;
			if (this.stopped !== null || !this.available() || Date.now() >= deadline) return null;
			await new Promise((resolve) => setTimeout(resolve, 25));
		}
	}

	/** What to tell the user: the board URL, or why there is none. */
	statusLine(): string {
		if (this.stopped !== null) return this.stopped;
		if (!this.available()) return "no viewer server in this install — run ./install.sh --force";
		return this.localUrl() ?? "viewer starting…";
	}

	/** One line of stdout: the start lines are the only thing the board needs from the server. */
	private read(chunk: string) {
		this.buffer += chunk;
		const lines = this.buffer.split("\n");
		this.buffer = lines.pop() ?? "";
		for (const line of lines) {
			const local = /^\s+local:\s+(\S+)$/.exec(line)?.[1];
			if (local !== undefined) this.local = local;
		}
	}
}
