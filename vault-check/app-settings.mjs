/*
 * A setting of Obsidian's own, changed for part of a check and put back: the one way
 * a check may change one.
 *
 * **Read off the app's own table and never through `getConfig`**, which answers an
 * unset setting with its default, and which `withPageMenus` may have replaced, a
 * killed run's included. So an unset one goes back to unset.
 *
 * **It is back once the app has it in memory and in its file.** The file alone could
 * hold the right bytes under an app that writes the other value at its next save.
 */

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { sameSettings, settingIsRuns } from './app-state.mjs';
import { SETTLE_MS, thenAlways, wait } from './drive.mjs';

const fileOf = (vault) => join(vault, '.obsidian/app.json');
const bytesOf = (path) => (existsSync(path) ? readFileSync(path) : null);
const shown = (one) => ('value' in one ? JSON.stringify(one.value) : 'unset');

/** A setting as the app has it in memory: `{ value }`, or `{}` where it is unset. */
const inMemory = (session, key) =>
	session.evaluate(`(({ config }) => (Object.hasOwn(config, ${JSON.stringify(key)}) ? { value: config[${JSON.stringify(key)}] } : {}))(app.vault)`);

/** Set it, or unset it, and wait until the app has written it. */
async function set(session, key, to) {
	await session.evaluate(`(() => { app.vault.setConfig(${JSON.stringify(key)}, ${'value' in to ? JSON.stringify(to.value) : 'undefined'}); return true; })()`);
	await wait(SETTLE_MS);
}

/** Put one back, its file byte for byte unless another setting changed too, and read both back. */
async function putBack(session, key, { was, file: held }) {
	await set(session, key, was);
	const bytes = held === null ? null : Buffer.from(held, 'base64');
	const path = fileOf(session.vault);
	const now = bytesOf(path);
	if (sameSettings(now, bytes) && !isDeepStrictEqual(now, bytes)) {
		if (bytes === null) rmSync(path);
		else writeFileSync(path, bytes);
		// The app reads its file again when somebody else writes it.
		await wait(SETTLE_MS);
	}
	const said = JSON.parse(bytesOf(path)?.toString('utf8') ?? '{}');
	const stored = Object.hasOwn(said, key) ? { value: said[key] } : {};
	const memory = await inMemory(session, key);
	if (!isDeepStrictEqual([memory, stored], [was, was])) {
		throw new Error(`Obsidian's setting ${key} was ${shown(was)}, and is ${shown(memory)} in the app and ${shown(stored)} in its file`);
	}
}

/** Let go of one that is back. */
function drop(store, key) {
	const { [key]: _, ...left } = store.read().settings;
	if (Object.keys(left).length === 0) store.drop('settings');
	else store.hold({ settings: left });
}

/** Run `body` with an on-or-off setting of the app at `value`, and put it back whatever came of it. One that is so already is left alone. */
export async function withAppSetting(ctx, key, value, body) {
	const on = await ctx.evaluate(`Object.getPrototypeOf(app.vault).getConfig.call(app.vault, ${JSON.stringify(key)}) === true`);
	if (on === value) {
		await body();
		return;
	}
	const { settings = {} } = ctx.appState.read();
	// One a check could not put back is still held as the run found it, and stays so.
	const held = settings[key] ?? {
		was: await inMemory(ctx, key),
		put: value,
		file: bytesOf(fileOf(ctx.vault))?.toString('base64') ?? null,
	};
	ctx.appState.hold({ settings: { ...settings, [key]: held } });
	await thenAlways(async () => {
		await set(ctx, key, { value });
		await body();
	}, async () => {
		await putBack(ctx, key, held);
		drop(ctx.appState, key);
	});
}

/**
 * Put back every setting still held, the last one set first, since the file held with
 * it has the others as they were then. One somebody set since to neither what it was nor
 * what the run made it is left, and `name` says so before it is let go of, since after
 * that nothing does.
 */
export async function putSettingsBack(session, name) {
	const { settings = {} } = session.appState.read();
	for (const [key, held] of Object.entries(settings).reverse()) {
		const now = await inMemory(session, key);
		if (!settingIsRuns(held, now)) {
			name(`Obsidian's setting ${key} was ${shown(held.was)}, a run set it to ${JSON.stringify(held.put)}, and it is ${shown(now)} now, which is left. Change it in Obsidian if that is not what you want.`);
			drop(session.appState, key);
			continue;
		}
		await putBack(session, key, held);
		drop(session.appState, key);
	}
}
