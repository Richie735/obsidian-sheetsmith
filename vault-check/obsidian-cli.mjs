/*
 * The Obsidian CLI as a transport: spawn it, read what it printed, and turn a
 * printed failure into a thrown one.
 *
 * **The CLI exits 0 on every failure** (probed against Obsidian 1.15.1):
 * `Vault not found.`, `Error: <message>` and `Error: '<method>' wasn't found` all
 * arrive on stdout with a zero exit code. So `parseOutput` is the only failure
 * signal there is, and a parser that missed one would turn a failure into a
 * pass that nobody sees. `obsidian-cli.test.mjs` holds it to the strings the CLI
 * really printed.
 *
 * **Raw CDP goes through `dev:cdp`, never `eval`.** `dev:cdp
 * method=Runtime.evaluate` prints the protocol's own JSON, with
 * `exceptionDetails` on a throw, while `eval` prints `=> value` and rejects a
 * top-level `return`. One output format means one parser.
 *
 * **Spawned with an argument array and no shell**, so neither a quote inside a
 * param nor an unusual character in a vault path is ever reinterpreted.
 *
 * `connectCli` exposes `{ command, send, evaluate, close }`; `send` and
 * `evaluate` have the shape of `cdp/session.mjs`'s session, so `drive.mjs` reads
 * as plain CDP.
 */

import { spawn } from 'node:child_process';

import { evaluateParams, evaluateResult } from '../cdp/session.mjs';

/**
 * How long one CLI call may take to print anything. A call normally answers in
 * tens of milliseconds, and a run that waited for ever could never reach its
 * restore.
 */
const CALL_TIMEOUT_MS = 30000;

/**
 * How long a call that has printed its answer is given to exit. **The CLI
 * sometimes prints its whole answer and then never exits**: measured at 6 of
 * 150 `dev:cdp` calls, each holding complete JSON, and the process ignores
 * SIGTERM. So a `dev:cdp` reply is taken the moment it parses, and any other
 * reply once its output has gone quiet for this long.
 */
const QUIET_AFTER_OUTPUT_MS = 2000;

/** A call the app gave no answer to in time. */
export class NoAnswer extends Error {}

/** The CLI's own failure lines, as printed on its first line with exit code 0. */
export function failureLine(stdout) {
	const first = stdout.trimStart().split('\n', 1)[0].trimEnd();
	if (first.startsWith('Error:') || first === 'Vault not found.') return first;
	return null;
}

/**
 * Read one CLI reply. Throws the CLI's own line when it printed a failure, and
 * otherwise returns the text with its trailing newline removed.
 */
export function parseOutput(stdout) {
	const failed = failureLine(stdout);
	if (failed !== null) throw new Error(failed);
	return stdout.replace(/\n$/, '');
}

/** Read a `dev:cdp` reply as the protocol's JSON. */
export function parseCdp(stdout) {
	const text = parseOutput(stdout);
	try {
		return JSON.parse(text);
	} catch {
		throw new Error(`dev:cdp printed something that is not JSON: ${text.slice(0, 200)}`);
	}
}

/**
 * Read a `dev:cdp method=Runtime.evaluate` reply as the value it returned, and
 * throw what the page threw.
 */
export function parseEvaluate(stdout) {
	return evaluateResult(parseCdp(stdout));
}

/** Whether a `dev:cdp` reply has fully arrived: it parses as JSON. */
const wholeJson = (text) => {
	try {
		JSON.parse(text);
		return true;
	} catch {
		return false;
	}
};

/**
 * Run the CLI once. `args` are passed as they are, after `vault=<name>` when a
 * vault is given: the CLI reads `vault=` only as its first argument. Resolves to
 * stdout. Rejects only when the process failed or printed nothing in time; a
 * printed failure is for the parsers above.
 *
 * Resolves early, and kills the process with SIGKILL, once the answer is whole
 * (`QUIET_AFTER_OUTPUT_MS`): a call that hangs after answering must not cost a
 * check its result.
 */
export function runCli(args, { vault = null, timeout = CALL_TIMEOUT_MS } = {}) {
	const argv = vault === null ? args : [`vault=${vault}`, ...args];
	const isCdp = argv.includes('dev:cdp');
	const name = argv[vault === null ? 0 : 1] ?? '';
	return new Promise((resolve, reject) => {
		// In a group of its own, which Ctrl-C does not reach: the app goes on with a call
		// whose CLI was stopped, so the runner has to hear when that is over.
		const child = spawn('obsidian', argv, { stdio: ['ignore', 'pipe', 'pipe'], shell: false, detached: true });
		let stdout = '';
		let settled = false;
		let quiet = null;
		const finish = (fn) => {
			if (settled) return;
			settled = true;
			clearTimeout(deadline);
			clearTimeout(quiet);
			if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
			fn();
		};
		const deadline = setTimeout(
			() => finish(() => reject(new NoAnswer(`obsidian ${name}: printed nothing within ${timeout / 1000}s`))),
			timeout,
		);
		child.stdout.setEncoding('utf8');
		child.stdout.on('data', (chunk) => {
			stdout += chunk;
			if (isCdp && wholeJson(stdout)) {
				finish(() => resolve(stdout));
				return;
			}
			clearTimeout(quiet);
			quiet = setTimeout(() => finish(() => resolve(stdout)), QUIET_AFTER_OUTPUT_MS);
		});
		child.on('error', (error) => finish(() => reject(new Error(`obsidian ${name}: ${error.message}`))));
		child.on('close', () => finish(() => resolve(stdout)));
	});
}

/**
 * A session on one vault through the CLI. `command(name, params)` runs a CLI
 * command, where `params` maps a key to its value, or to `true` for a bare flag
 * such as `newtab`, and returns the parsed text.
 */
export function connectCli(vault) {
	const command = async (name, params = {}) => {
		const args = [name];
		for (const [key, value] of Object.entries(params)) {
			args.push(value === true ? key : `${key}=${value}`);
		}
		return parseOutput(await runCli(args, { vault }));
	};
	const send = async (method, params = {}) =>
		parseCdp(await runCli(['dev:cdp', `method=${method}`, `params=${JSON.stringify(params)}`], { vault }));
	return {
		command,
		send,
		async evaluate(expression) {
			const params = JSON.stringify(evaluateParams(expression));
			return parseEvaluate(await runCli(['dev:cdp', 'method=Runtime.evaluate', `params=${params}`], { vault }));
		},
		close() {},
	};
}
