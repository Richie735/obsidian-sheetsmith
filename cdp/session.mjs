/*
 * One Chrome DevTools Protocol session over a WebSocket.
 *
 * Two callers drive a page over a CDP WebSocket: the harness's headless Chrome
 * (`harness/cdp.mjs`) and the read-outs taken from the running Obsidian
 * (`harness/inspect.mjs`). Each used to carry its own session, and the two had
 * already drifted: one named the method in a protocol error and routed events
 * to `next`, the other did neither. This is the surviving copy. The vault check
 * reaches the app through the CLI's `dev:cdp` instead, and shares only the
 * evaluate policy below.
 *
 * **It knows none of its callers.** It launches nothing, names no feature, no
 * fixture and no vault, and imports nothing from `harness/` or `vault-check/`,
 * so either folder can be retired without touching it (`docs/PATTERNS.md` §2).
 *
 * **No dependency.** CDP is HTTP for discovery and a WebSocket for the session,
 * and Node has both built in.
 */

/**
 * The params every `Runtime.evaluate` here sends besides its expression: the
 * value itself rather than a remote handle, and a promise awaited.
 */
export const evaluateParams = (expression) => ({ expression, returnByValue: true, awaitPromise: true });

/**
 * Read a `Runtime.evaluate` result as the value it returned, and throw what the
 * page threw. One spelling for everything that evaluates: this session and
 * the vault check's CLI, which receives the same protocol JSON as text.
 */
export function evaluateResult(result) {
	if (result.exceptionDetails) {
		throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
	}
	return result.result?.value;
}

/**
 * Open a session on a page target's WebSocket URL. Resolves each command by id,
 * as the protocol requires.
 *
 * Resolves to `{ send, evaluate, next, close }`: `send` resolves with the
 * command's result and rejects with its error, naming the method; `evaluate`
 * returns a value rather than a remote handle and throws what the page threw;
 * `next(method)` resolves on the next event of that name, so a caller can wait
 * for `Page.loadEventFired` instead of guessing at a sleep.
 */
export async function connect(url) {
	const socket = new WebSocket(url);
	const pending = new Map();
	const listeners = new Map();
	let nextId = 1;
	await new Promise((resolve, reject) => {
		socket.addEventListener('open', resolve, { once: true });
		socket.addEventListener('error', () => reject(new Error('CDP connect failed')), { once: true });
	});
	socket.addEventListener('message', (event) => {
		const message = JSON.parse(event.data);
		if (message.method !== undefined) {
			const waiting = listeners.get(message.method) ?? [];
			listeners.delete(message.method);
			for (const resolve of waiting) resolve(message.params);
			return;
		}
		const waiter = pending.get(message.id);
		if (!waiter) return;
		pending.delete(message.id);
		if (message.error) waiter.reject(new Error(`${waiter.method}: ${message.error.message}`));
		else waiter.resolve(message.result);
	});
	const send = (method, params = {}) => {
		const id = nextId++;
		return new Promise((resolve, reject) => {
			pending.set(id, { resolve, reject, method });
			socket.send(JSON.stringify({ id, method, params }));
		});
	};
	return {
		send,
		async evaluate(expression) {
			return evaluateResult(await send('Runtime.evaluate', evaluateParams(expression)));
		},
		next(method) {
			return new Promise((resolve) => {
				listeners.set(method, [...(listeners.get(method) ?? []), resolve]);
			});
		},
		close: () => socket.close(),
	};
}

/**
 * Open a session on the page of an app already listening on a debug port: the
 * running Obsidian, launched with `--remote-debugging-port=<port>`.
 *
 * **The port has no default here.** Which app a caller attaches to is that
 * caller's decision: `inspect.mjs` falls back to 9222 itself, where a reader of
 * it can see the choice, rather than inheriting one from a shared module.
 *
 * Throws a sentence a person can act on when nothing listens on the port or no
 * page is open, rather than a bare fetch failure.
 */
export async function attach(port) {
	if (port === undefined || port === null || `${port}` === '') {
		throw new Error('attach needs a debug port.');
	}
	let targets;
	try {
		targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
	} catch {
		throw new Error(
			`No debug port on ${port}. Start Obsidian with:\n` +
				`  /Applications/Obsidian.app/Contents/MacOS/Obsidian --remote-debugging-port=${port}\n` +
				'(quit the running instance first — Electron is single-instance).',
		);
	}
	const page = targets.find((target) => target.type === 'page' && !target.url.startsWith('devtools://'));
	if (!page) throw new Error('No page target. Is a vault open?');
	return connect(page.webSocketDebuggerUrl);
}
