/*
 * The compendium editor as a check drives it, and what the plugin keeps outside
 * the vault put back around a check: what the checks of
 * entries, of an import, of the file type and of safe text need, held once so they
 * agree about where a row and its page are.
 */

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { clickAt, noteBytes, OPEN_BOUND_MS, RELOAD_BOUND_MS, selectAll, type, until, wait, writtenOnce } from './drive.mjs';

export const PLUGIN = 'app.plugins.plugins.sheetsmith';
/** Every key the editor may use on the device (`compendium-drafts.ts`). */
const KEYS = ['sheetsmith-compendium-deleted', 'sheetsmith-compendium-last-book', ...Array.from({ length: 100 }, (_, at) => `sheetsmith-compendium-draft-${at}`)];
export const TAB = 'sheetsmith-compendium-editor';

/** What the device holds for the editor, by key, only where it holds something. */
const kept = (ctx) =>
	ctx.evaluate(`Object.fromEntries(${JSON.stringify(KEYS)}.map((key) => [key, app.loadLocalStorage(key)]).filter(([, value]) => value != null))`);

export async function reloadPlugin(ctx) {
	await ctx.command('plugin:reload', { id: 'sheetsmith' });
	await until(() => ctx.evaluate(`${PLUGIN}?._loaded === true`), RELOAD_BOUND_MS, 'The plugin did not load again after a reload.');
	await wait(1000);
}

/** Reload with these marks and these keys, and nothing of the editor open. */
async function setKept(ctx, { own, games }, keys) {
	await ctx.close();
	await ctx.evaluate(`(async () => {
		const plugin = ${PLUGIN};
		plugin.settings.ownBooks = ${JSON.stringify(own)};
		plugin.settings.ownGames = ${JSON.stringify(games)};
		await plugin.saveData(plugin.settings);
		// Before the keys: a tab stores what is typed in it as it closes.
		app.workspace.getLeavesOfType(${JSON.stringify(TAB)}).forEach((leaf) => leaf.detach());
		await new Promise((resolve) => setTimeout(resolve, 100));
		const keys = ${JSON.stringify(keys)};
		for (const key of ${JSON.stringify(KEYS)}) app.saveLocalStorage(key, keys[key] ?? null);
		return true;
	})()`);
	await reloadPlugin(ctx);
}

/**
 * What the run found: read before the first check changes it and never again, so
 * a check that could not put it back is not what the next one puts back to.
 */
let asFound = null;

/** The plugin's saved settings: where they are, and their bytes, or null where none were ever saved. */
export function savedSettings(ctx) {
	const path = join(ctx.vault, '.obsidian/plugins/sheetsmith/data.json');
	return { path, bytes: existsSync(path) ? readFileSync(path) : null };
}

/** What is marked as the user's now, in both settings. */
export const marks = (ctx) => ctx.evaluate(`(({ ownBooks, ownGames }) => ({ own: [...(ownBooks ?? [])], games: [...(ownGames ?? [])] }))(${PLUGIN}.settings)`);

/** Run `body` with these books, each as `<system>/<book>`, marked and nothing kept, and put both back after it. */
export async function staged(ctx, own, body) {
	asFound ??= {
		saved: savedSettings(ctx),
		marked: await marks(ctx),
		keys: await kept(ctx),
	};
	const { saved, marked, keys } = asFound;
	await setKept(ctx, { own, games: [] }, {});
	let failure = null;
	try {
		await ctx.open();
		await body();
	} catch (thrown) {
		failure = thrown;
	}
	try {
		await setKept(ctx, marked, keys);
		if (saved.bytes !== null) writeFileSync(saved.path, saved.bytes);
		ctx.expect(await marks(ctx), marked, 'the marks are put back as the run found them');
		ctx.expect(await kept(ctx), keys, 'the device keeps what it did before');
	} catch (thrown) {
		if (failure === null) throw thrown;
		ctx.log(`and putting back the marks and the drafts failed too: ${thrown.message}`);
	}
	if (failure !== null) throw failure;
}

/** Write a file as something other than Obsidian does, and wait until the app has seen it. */
export async function outside(ctx, path, bytes) {
	const at = join(ctx.vault, path);
	writeFileSync(at, bytes);
	const { mtimeMs, size } = statSync(at);
	await until(
		() =>
			ctx.evaluate(`((file) => file !== null && file.stat.size === ${size} && Math.abs(file.stat.mtime - ${mtimeMs}) < 2)(app.vault.getFileByPath(${JSON.stringify(path)}))`),
		OPEN_BOUND_MS,
		`The app did not notice that ${path} changed.`,
	);
	await wait(300);
}

/** Make the runner's sheet the active tab. */
export const toSheet = (ctx) => ctx.evaluate('(() => { app.workspace.setActiveLeaf(window.__sheetsmithVaultCheck.leaf, { focus: true }); return true; })()');

/* --- The editor ------------------------------------------------------------- */

export const EDITOR = `app.workspace.getLeavesOfType(${JSON.stringify(TAB)})[0]?.view.containerEl`;
export const found = (selector) => `[...(${EDITOR}?.querySelectorAll(${JSON.stringify(selector)}) ?? [])]`;
export const button = (words) => `${found('button')}.find((el) => el.offsetParent !== null && el.textContent === ${JSON.stringify(words)})`;
/** A box of the form, by its field's key: `name`, `book`, `field-range`. */
export const boxIn = (key, tag = 'textarea') => `${EDITOR}?.querySelector('[data-field=${JSON.stringify(key)}] ${tag}')`;
/** A row of the list, by its entry's name and, where two share one, its book. */
export const entryRow = (name, book = '') =>
	`${found('.sheetsmith-compendium-editor-found .sheetsmith-compendium-editor-row')}.find((el) =>
		el.querySelector('.sheetsmith-compendium-editor-row-name')?.textContent === ${JSON.stringify(name)} &&
		(el.querySelector('.sheetsmith-compendium-editor-row-detail')?.textContent ?? '').startsWith(${JSON.stringify(book)}))`;
export const titleIs = (name) => `${EDITOR}?.querySelector('.sheetsmith-compendium-editor-page .sheetsmith-compendium-editor-title')?.textContent === ${JSON.stringify(name)}`;

/** Choose in one of the editor's menus, as the platform reports a choice: a native menu is not in the page to press. */
export async function choose(ctx, selectExpr, words) {
	const done = await ctx.evaluate(`((select) => {
		const option = [...(select?.options ?? [])].find((one) => one.textContent === ${JSON.stringify(words)});
		if (option === undefined) return [...(select?.options ?? [])].map((one) => one.textContent);
		if (select.value === option.value) return true;
		select.value = option.value;
		select.dispatchEvent(new Event('change', { bubbles: true }));
		return true;
	})(${selectExpr})`);
	if (done !== true) throw new Error(`No "${words}" in that menu, which holds ${JSON.stringify(done)}.`);
	await wait(300);
}

export const menu = (label) => `${found('.sheetsmith-compendium-editor-filter')}.find((el) => el.querySelector('label')?.textContent === ${JSON.stringify(label)})?.querySelector('select')`;

/** Run the command, and show a game by its name. */
export async function openGame(ctx, name) {
	await ctx.command('command', { id: 'sheetsmith:open-compendium-editor' });
	const game = `${EDITOR}?.querySelector('.sheetsmith-compendium-editor-game select')`;
	await until(() => ctx.evaluate(`${game} != null`), OPEN_BOUND_MS, 'The compendium editor did not open.');
	await choose(ctx, game, name);
	await until(() => ctx.evaluate(`${found('.sheetsmith-compendium-editor-found .sheetsmith-compendium-editor-row')}.length > 0`), OPEN_BOUND_MS, 'The editor listed no entries.');
}

/** Open an entry from the list. */
export async function openEntry(ctx, kind, name, { by = clickAt, book = '' } = {}) {
	await choose(ctx, menu('Kind'), kind);
	await by(ctx, entryRow(name, book), `the row of ${name}`);
	await until(() => ctx.evaluate(titleIs(name)), OPEN_BOUND_MS, `The page of ${name} did not open.`);
}

/* --- Its forms ---------------------------------------------------------------- */

export const stateLine = (ctx) => ctx.evaluate(`${EDITOR}?.querySelector('.sheetsmith-compendium-editor-state')?.textContent ?? ''`);
/** What stands over the form: a question, or why it was not saved. */
export const messages = (ctx) => ctx.evaluate(`${found('.sheetsmith-compendium-editor-messages .sheetsmith-compendium-editor-message')}.map((el) => el.textContent).join(' ')`);
export const savedIn = (ctx, file) => until(async () => (await stateLine(ctx)) === `Saved in ${file}`, OPEN_BOUND_MS, `The form did not say it was saved in ${file}.`);
/** Wait until the app has a file. */
export const inApp = (ctx, path) => until(() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(path)}) !== null`), OPEN_BOUND_MS, `${path} was not made.`);

/** Type over what a box holds. */
export async function fill(ctx, key, text, by = clickAt) {
	const box = boxIn(key);
	await by(ctx, box, `the box of ${key}`);
	await until(() => ctx.evaluate(`document.activeElement === ${box}`), OPEN_BOUND_MS, `The box of ${key} did not take focus.`);
	await selectAll(ctx);
	await type(ctx, text);
}

/** Save, and return the bytes the file then has. */
export async function save(ctx, path, by = clickAt) {
	const before = noteBytes(ctx, path);
	await by(ctx, button('Save'), 'Save');
	const after = await writtenOnce(ctx, path, before);
	await until(async () => (await stateLine(ctx)).startsWith('Saved in'), OPEN_BOUND_MS, 'late').catch(async () => {
		throw new Error(`The form did not say it was saved. It says "${await stateLine(ctx)}", and "${await messages(ctx)}".`);
	});
	return after;
}

/** Press Save, for what is in no file yet. */
export async function saveNew(ctx, path, file) {
	await clickAt(ctx, button('Save'), 'Save');
	await inApp(ctx, path);
	await savedIn(ctx, file);
}

/** Add a field to the kind on screen, and name it. */
export async function addField(ctx, name) {
	await clickAt(ctx, button('Add field'), 'Add field');
	const boxes = `${found('[data-field^="kind-"][data-field$="-name"]')}.filter((el) => el.querySelector('textarea') !== null)`;
	await until(() => ctx.evaluate(`${boxes}.at(-1)?.querySelector('textarea').value === ''`), OPEN_BOUND_MS, 'No empty field was added.');
	await fill(ctx, await ctx.evaluate(`${boxes}.at(-1).dataset.field`), name);
}

/* --- Its other pages ----------------------------------------------------------- */

const PAGE = '.sheetsmith-compendium-editor-page';
export const pageText = (ctx) => ctx.evaluate(`${EDITOR}?.querySelector('${PAGE}')?.textContent ?? ''`);
export const pageSays = (ctx, words) =>
	until(async () => (await pageText(ctx)).includes(words), OPEN_BOUND_MS, 'late').catch(async () => {
		throw new Error(`The page did not say "${words}". It says "${await pageText(ctx)}".`);
	});
export const opened = (ctx, title) => until(() => ctx.evaluate(titleIs(title)), OPEN_BOUND_MS, `The page did not become "${title}".`);

/** Show a game's own page, by the row over the list. */
export async function openGamePage(ctx, name) {
	await clickAt(ctx, `${found('.sheetsmith-compendium-editor-row')}.find((el) => el.textContent.startsWith(${JSON.stringify(`${name}: `)}))`, "the game's own row");
	await opened(ctx, name);
}

/** Hand the page of an import a file of this name and these bytes, as the device's picker would. */
export async function hand(ctx, name, bytes) {
	const input = `${EDITOR}?.querySelector('input[type="file"]')`;
	await until(() => ctx.evaluate(`${input} != null`), OPEN_BOUND_MS, 'The page of an import did not open.');
	await ctx.evaluate(`(() => {
		const held = Uint8Array.from(atob(${JSON.stringify(Buffer.from(bytes).toString('base64'))}), (one) => one.charCodeAt(0));
		const files = new DataTransfer();
		files.items.add(new File([held], ${JSON.stringify(name)}));
		const input = ${input};
		input.files = files.files;
		input.dispatchEvent(new Event('change'));
		return true;
	})()`);
	await wait(500);
}

const HEARD = 'window.__sheetsmithHeard';

/**
 * Press an element and wait for `openExpr` to hold, saying what the page heard of
 * the press where it does not.
 *
 * A press is several calls to the app, so a press the app never handed to the page
 * and one the plugin did not answer end alike: nothing opened. **Only the first is
 * made again, once, and logged.** A press the page heard is the plugin's to answer,
 * so whatever it landed on, or a button drawn again under it, fails.
 */
export async function pressToOpen(ctx, elementExpr, openExpr, what) {
	for (let left = 1; ; left--) {
		await ctx.evaluate(`(() => {
			${HEARD}?.stop();
			const target = ${elementExpr};
			const said = [];
			const stop = new AbortController();
			for (const type of ['mousedown', 'mouseup', 'click', 'blur']) {
				window.addEventListener(type, (event) => {
					const on = event.target;
					if (type === 'blur' && on !== window) return;
					said.push(type === 'blur' ? 'the window lost focus' : type + ' on ' + (target?.contains(on) ? 'it' : on.tagName.toLowerCase() + '.' + String(on.className)));
				}, { capture: true, signal: stop.signal });
			}
			${HEARD} = { said, stop: () => stop.abort(), replaced: () => target?.isConnected !== true };
			return true;
		})()`);
		try {
			await clickAt(ctx, elementExpr, what);
			const open = await until(() => ctx.evaluate(openExpr), OPEN_BOUND_MS, 'late').catch(() => false);
			if (open) return;
			const { said, replaced } = await ctx.evaluate(`({ said: ${HEARD}.said, replaced: ${HEARD}.replaced() })`);
			const heard = `${said.join(', ') || 'nothing'}${replaced ? ', and it was drawn again since' : ''}`;
			if (left === 0 || replaced || said.some((one) => one.includes(' on '))) throw new Error(`${what} did not open. The page heard ${heard}.`);
			ctx.log(`${what}: the page heard ${heard}, so it is pressed again`);
		} finally {
			await ctx.evaluate(`(() => { ${HEARD}?.stop(); delete ${HEARD}; return true; })()`);
		}
	}
}
