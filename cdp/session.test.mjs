/*
 * The session's own rules, without a browser. `connect` itself is not driven:
 * Node has a WebSocket client built in but no server, and a server would be the
 * dependency this module exists without. Its callers drive it against a real
 * page (`harness/shot.mjs`, `npm run vault:check`).
 */

import { createServer } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { attach, evaluateParams, evaluateResult } from './session.mjs';

afterEach(() => {
	vi.unstubAllGlobals();
});

/** Serve one JSON body on a free local port, and resolve to the port and a closer. */
async function serve(body) {
	const server = createServer((_, response) => {
		response.setHeader('content-type', 'application/json');
		response.end(JSON.stringify(body));
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	return { port: server.address().port, close: () => new Promise((resolve) => server.close(resolve)) };
}

describe('attach', () => {
	it.each([undefined, null, ''])('refuses %j as a port without touching the network', async (port) => {
		const fetch = vi.fn();
		vi.stubGlobal('fetch', fetch);
		await expect(attach(port)).rejects.toThrow('attach needs a debug port.');
		expect(fetch).not.toHaveBeenCalled();
	});

	it('names the port and how to open it when nothing listens there', async () => {
		const { port, close } = await serve([]);
		await close();
		await expect(attach(port)).rejects.toThrow(`No debug port on ${port}.`);
	});

	it('refuses an app with no page open, skipping devtools pages', async () => {
		const { port, close } = await serve([
			{ type: 'page', url: 'devtools://devtools/bundled/inspector.html', webSocketDebuggerUrl: 'ws://x' },
			{ type: 'service_worker', url: 'app://obsidian.md/sw.js', webSocketDebuggerUrl: 'ws://y' },
		]);
		try {
			await expect(attach(port)).rejects.toThrow('No page target. Is a vault open?');
		} finally {
			await close();
		}
	});
});

describe('evaluate', () => {
	it('asks for the value and awaits a promise', () => {
		expect(evaluateParams('1 + 1')).toEqual({ expression: '1 + 1', returnByValue: true, awaitPromise: true });
	});

	it('returns the value of a result', () => {
		expect(evaluateResult({ result: { type: 'number', value: 2 } })).toBe(2);
	});

	it('throws what the page threw, falling back to the exception text', () => {
		expect(() =>
			evaluateResult({ exceptionDetails: { text: 'Uncaught', exception: { description: 'Error: boom' } } }),
		).toThrow('Error: boom');
		expect(() => evaluateResult({ exceptionDetails: { text: 'Uncaught' } })).toThrow('Uncaught');
	});
});
