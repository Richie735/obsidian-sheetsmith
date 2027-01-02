/*
 * The compendium editor as a check drives it: what the checks of entries, of an
 * import, of the file type and of safe text need, held once so they agree about
 * where a row and its page are.
 */

import { existsSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { atRest } from './at-rest.mjs';
import { lowBoxes } from './boxes.mjs';
import { TAB } from './compendium-editor-state.mjs';
import { clickAt, noteBytes, OPEN_BOUND_MS, selectAll, type, until, wait, writtenOnce } from './drive.mjs';
import { pressItem, withPageMenus } from './page-menus.mjs';

/** Write a file as something other than Obsidian does, and wait until the app has seen it. Only one that the runner puts back or takes away after. */
export async function outside(ctx, path, bytes) {
	if (!ctx.mayWrite.includes(path)) throw new Error(`${path} is not among the files these checks say they change, so nothing would put it back.`);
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

/** Every file of a fixture, `built` by its vault path, as built, whatever has been tried on the vault's copy since. */
export async function asBuilt(ctx, built) {
	await until(
		() => ctx.evaluate(`${JSON.stringify(Object.keys(built))}.every((path) => app.vault.getFileByPath(path) !== null)`),
		OPEN_BOUND_MS,
		'The app does not have every fixture file; build the fixture as the header says.',
	);
	for (const [path, bytes] of Object.entries(built)) {
		if (noteBytes(ctx, path).equals(bytes)) continue;
		ctx.log(`${path} was changed since the fixture was built; this check reads it as built`);
		await outside(ctx, path, bytes);
	}
}

/* --- The editor ------------------------------------------------------------- */

export const EDITOR = `app.workspace.getLeavesOfType(${JSON.stringify(TAB)})[0]?.view.containerEl`;
export const found = (selector) => `[...(${EDITOR}?.querySelectorAll(${JSON.stringify(selector)}) ?? [])]`;
export const button = (words) => `${found('button')}.find((el) => el.offsetParent !== null && el.textContent === ${JSON.stringify(words)})`;
/** A box of the form, by its field's key: `name`, `book`, `field-range`. */
export const boxIn = (key, tag = 'textarea') => `${EDITOR}?.querySelector('[data-field=${JSON.stringify(key)}] ${tag}')`;
/** What has a key and is in sight: `back`, `edit-fields`, `unsaved`. */
export const keyed = (key) => `${found(`[data-key="${key}"]`)}.find((el) => el.offsetParent !== null)`;
/** The button of a row of the table, by its entry's name and, where two share one, its book. */
export const entryRow = (name, book = '') =>
	`${found('.sheetsmith-compendium-editor-entry')}.find((el) =>
		el.textContent === ${JSON.stringify(name)} &&
		(el.closest('tr').querySelector('.sheetsmith-compendium-editor-under-book')?.textContent ?? '').startsWith(${JSON.stringify(book)}))`;
/** The names in the table, in order. */
export const namesListed = (ctx) => ctx.evaluate(`${found('.sheetsmith-compendium-editor-entry')}.map((el) => el.textContent)`);
/** The row of a kind on the left, by the kind's name, whose plural here is always one more letter. */
export const kindRow = (kind) =>
	`${found('.sheetsmith-compendium-editor-line-row[data-key^="kind "]')}.find((el) => el.offsetParent !== null && el.firstElementChild.textContent === ${JSON.stringify(`${kind}s`)})`;
/** A book's row on the left, by its id. The page of all books has one of the same key (`pageKeyed`). */
export const bookRow = (id) => `${found(`.sheetsmith-compendium-editor-side [data-key="book ${id}"]`)}.find((el) => el.offsetParent !== null)`;
/** What has a key on the page that is open, beside the left side. */
export const pageKeyed = (key) => `${found(`.sheetsmith-compendium-editor-page [data-key="${key}"]`)}.find((el) => el.offsetParent !== null)`;
/** A book's name on the page of all books. */
export const pageRow = (name) => `${found('.sheetsmith-compendium-editor-page .sheetsmith-compendium-editor-entry')}.find((el) => el.offsetParent !== null && el.textContent === ${JSON.stringify(name)})`;
/** What is wrong with the game's files, as the left side lists it. */
export const problemsListed = (ctx) => ctx.evaluate(`${found('.sheetsmith-compendium-editor-wrongs li')}.map((el) => el.textContent).join(' | ')`);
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

/** Run the command, and show a game by its name. */
export async function openGame(ctx, name) {
	await ctx.command('command', { id: 'sheetsmith:open-compendium-editor' });
	const game = `${EDITOR}?.querySelector('.sheetsmith-compendium-editor-game select')`;
	await until(() => ctx.evaluate(`${game} != null`), OPEN_BOUND_MS, 'The compendium editor did not open.');
	await choose(ctx, game, name);
	await until(() => ctx.evaluate(`${found('.sheetsmith-compendium-editor-line-row[data-key^="kind "]')}.length > 0`), OPEN_BOUND_MS, 'The editor listed no kinds.');
}

/** Show the left side, which a narrow tab has up to three ways back from. */
export async function toKinds(ctx, by = clickAt) {
	const back = keyed('back');
	for (let left = 3; left > 0 && !(await ctx.evaluate(`${keyed('games')} !== undefined`)); left--) {
		await by(ctx, back, 'the way back');
		await wait(300);
	}
}

/** Whether what is over the table says this: a kind in the plural, or a book's name. */
export const tableIs = (title) =>
	`${found('.sheetsmith-compendium-editor-entries .sheetsmith-compendium-editor-title')}.some((el) => el.offsetParent !== null && el.textContent === ${JSON.stringify(title)})`;
export const tableOpened = (ctx, title) => until(() => ctx.evaluate(tableIs(title)), OPEN_BOUND_MS, `The entries of ${title} did not show.`);

/** Show the entries of a kind, by its row. */
export async function openKind(ctx, kind, by = clickAt) {
	await toKinds(ctx, by);
	await by(ctx, kindRow(kind), `the row of ${kind}`);
	await tableOpened(ctx, `${kind}s`);
}

/** Show a book that the left side lists, by its row there. */
export async function openBook(ctx, id, name, by = clickAt) {
	await toKinds(ctx, by);
	await by(ctx, bookRow(id), `the row of ${name}`);
	await tableOpened(ctx, name);
}

/** Show the page of all books. */
export async function openBooksPage(ctx, by = clickAt) {
	await toKinds(ctx, by);
	await by(ctx, keyed('books'), 'Books');
	await opened(ctx, 'Books');
}

/** Open the page of a kind, from over its entries. */
export async function openKindPage(ctx, kind, by = clickAt) {
	await openKind(ctx, kind, by);
	await by(ctx, keyed('edit-fields'), 'Edit fields');
	await opened(ctx, kind);
}

/** Begin a new entry of a kind. */
export async function newEntry(ctx, kind, by = clickAt) {
	await openKind(ctx, kind, by);
	const words = `New ${kind.toLowerCase()}`;
	await by(ctx, keyed('new'), words);
	await opened(ctx, words);
}

/** Choose in the menu of `[...]`: **New game**, **Import**, **Game settings**. */
export async function moreOption(ctx, words, by = clickAt) {
	await toKinds(ctx, by);
	await withPageMenus(ctx, async () => {
		await by(ctx, keyed('more-options'), 'More options');
		await pressItem(ctx, words, by);
	});
}

/** Open an entry from the table. */
export async function openEntry(ctx, kind, name, { by = clickAt, book = '' } = {}) {
	await openKind(ctx, kind, by);
	await by(ctx, entryRow(name, book), `the row of ${name}`);
	await until(() => ctx.evaluate(titleIs(name)), OPEN_BOUND_MS, `The page of ${name} did not open.`);
}

/* --- The filters over a table --------------------------------------------------- */

/** **More**, which holds the filters after the third on a wide tab, and its panel while that is open. */
export const MORE = keyed('more-filters');
export const MORE_PANEL = `${found('.sheetsmith-compendium-editor-more-open')}[0]`;
/** The button of a filter in sight, by its field's id, or `/book`. */
export const filterButton = (key) => keyed(`filter ${key}`);

/** Open **More** where a filter is behind it. Answers whether it is. */
export async function toFilter(ctx, key, by = clickAt) {
	const [there, opens, behind] = await ctx.evaluate(`[${filterButton(key)} !== undefined, ${MORE} !== undefined, ${MORE_PANEL}?.contains(${filterButton(key)} ?? null) === true]`);
	if (there || !opens) return behind;
	await by(ctx, MORE, 'More');
	await until(() => ctx.evaluate(`${filterButton(key)} !== undefined`), OPEN_BOUND_MS, `The filter ${key} is not behind More.`);
	return true;
}

/* --- Its forms ---------------------------------------------------------------- */

export const stateLine = (ctx) => ctx.evaluate(`${EDITOR}?.querySelector('.sheetsmith-compendium-editor-state')?.textContent ?? ''`);
/** What stands over the form: a question, or why it was not saved. */
export const messages = (ctx) => ctx.evaluate(`${found('.sheetsmith-compendium-editor-messages .sheetsmith-compendium-editor-message')}.map((el) => el.textContent).join(' ')`);
const savedIn = (ctx, file) => until(async () => (await stateLine(ctx)) === `Saved in ${file}`, OPEN_BOUND_MS, `The form did not say it was saved in ${file}.`);
/** Wait until the app has a file. */
export const inApp = (ctx, path) => until(() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(path)}) !== null`), OPEN_BOUND_MS, `${path} was not made.`);

/** Send a form to a book, which is behind **Change** until it is asked for. */
export async function chooseBook(ctx, words, by = clickAt) {
	const select = boxIn('book', 'select');
	if (await ctx.evaluate(`${select} == null`)) await by(ctx, keyed('change-book'), 'Change');
	await until(() => ctx.evaluate(`${select} != null`), OPEN_BOUND_MS, 'The menu of books did not open.');
	await choose(ctx, select, words);
}

/** What a form says of where it is saved. */
export const savesTo = (ctx) => ctx.evaluate(`${EDITOR}?.querySelector('.sheetsmith-compendium-editor-saves-to-line > span')?.textContent ?? ''`);

/** Type over what a box holds. */
export async function fill(ctx, key, text, by = clickAt) {
	const box = boxIn(key);
	await by(ctx, box, `the box of ${key}`);
	await until(() => ctx.evaluate(`document.activeElement === ${box}`), OPEN_BOUND_MS, `The box of ${key} did not take focus.`);
	await selectAll(ctx);
	await type(ctx, text);
}

export const focusOn = (expr) => `document.activeElement === ${expr}`;
export const expectFocus = async (ctx, expr, what) => {
	await until(() => ctx.evaluate(focusOn(expr)), OPEN_BOUND_MS, `Focus is not on ${what}.`);
	ctx.expect(await ctx.evaluate(focusOn(expr)), true, `focus is on ${what}`);
};

/** The button of what a modifier changes. */
export const changesOf = (at) => boxIn(`modifier-${at}-target`, 'button');
/** The rows of the app's lists in sight: the window of **Changes**, or what is under a box. */
export const SUGGESTED = "[...document.querySelectorAll('.suggestion-item')].filter((el) => el.offsetParent !== null)";
/** One of them, by all of its words. */
export const offer = (words) => `${SUGGESTED}.find((el) => el.textContent === ${JSON.stringify(words)})`;
export const SEARCH_BOX = "document.querySelector('.prompt-input')";

/** Open the window of **Changes**, and search it. */
export async function searchChanges(ctx, at, words, by = clickAt) {
	await by(ctx, changesOf(at), 'Changes');
	await expectFocus(ctx, SEARCH_BOX, 'the search of the window');
	if (words !== '') await type(ctx, words);
}

/** Choose what a modifier changes: search for it, and press what is offered. `seen` is run while the window is open. */
export async function chooseChange(ctx, at, words, offered, { by = clickAt, seen = async () => undefined } = {}) {
	await searchChanges(ctx, at, words, by);
	await until(() => ctx.evaluate(`${offer(offered)} !== undefined`), OPEN_BOUND_MS, `"${words}" did not offer ${offered}.`);
	await seen();
	await by(ctx, offer(offered), offered);
	await until(() => ctx.evaluate(`${SEARCH_BOX} === null`), OPEN_BOUND_MS, 'The window did not close.');
	await expectFocus(ctx, changesOf(at), 'Changes after a choice');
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

/** Make a game, whose own file is to be at `path`, and wait for it to be open with no kinds. Nothing is made before Save, its folder included. */
export async function makeNewGame(ctx, name, path) {
	await until(() => ctx.evaluate(`(${keyed('more-options')} ?? ${button('New game')}) !== undefined`), OPEN_BOUND_MS, 'The compendium editor offers no New game.');
	// With no game in the vault there is no menu, and it is a button.
	if (await ctx.evaluate(`${keyed('more-options')} !== undefined`)) await moreOption(ctx, 'New game');
	else await clickAt(ctx, button('New game'), 'New game');
	await opened(ctx, 'New game');
	await fill(ctx, 'name', name);
	const folder = dirname(path);
	ctx.expect(existsSync(join(ctx.vault, folder)), false, `nothing is made before Save: ${folder} is not in the vault`);
	await clickAt(ctx, button('Save'), 'Save');
	await inApp(ctx, path);
	// Over the empty table, or under the kinds on a narrow tab.
	await until(() => ctx.evaluate(`document.activeElement?.dataset.key === 'add-kind'`), OPEN_BOUND_MS, 'The new game did not open with focus on Add kind.');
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

/** Show **Game settings** of the open game. */
export async function openGamePage(ctx) {
	await moreOption(ctx, 'Game settings');
	await opened(ctx, 'Game settings');
}

/* --- Under a finger -------------------------------------------------------------- */

/** Hold every control in sight to the height a finger needs. A row of a table is pressed anywhere, so the row is measured and not the button that names it, and a row with none is a heading. */
export const expectTall = async (ctx, where) => {
	await atRest(ctx, EDITOR, `What is on ${where}`);
	ctx.expect(
		await ctx.evaluate(lowBoxes(`${found('button:not(.sheetsmith-compendium-editor-entry), .sheetsmith-compendium-editor-table tbody tr, select, textarea, input[type="search"], summary, label.sheetsmith-entry-check, .sheetsmith-copyable')}
			.filter((el) => el.offsetParent !== null && (el.tagName !== 'TR' || el.querySelector('button') !== null))`)),
		[],
		`every control of ${where} is at least 44px tall under a finger`,
	);
};

export const expectFits = async (ctx, where) => {
	await atRest(ctx, EDITOR, `What is on ${where}`);
	ctx.expect(await ctx.evaluate(`((el) => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth)(${EDITOR})`), true, `nothing of ${where} scrolls sideways`);
};

/**
 * What is said under the boxes of the form that is open and lies over another field's
 * name or box, over its own box, or outside its own field, and how many lines there are.
 * By their text, since a line may be drawn away from where its element stands.
 */
export const linesOver = `(() => {
	const seen = (el) => el.offsetParent !== null && el.getBoundingClientRect().height > 0;
	const fields = ${found('[data-field]')}.filter(seen);
	const textOf = (el) => {
		const range = document.createRange();
		range.selectNodeContents(el);
		return range.getBoundingClientRect();
	};
	const meet = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
	const own = (field, selector) => [...field.querySelectorAll(selector)].filter((el) => seen(el) && el.closest('[data-field]') === field);
	const lines = fields.flatMap((field) => own(field, '.sheetsmith-compendium-editor-line').map((el) => ({ field, el, box: textOf(el) })));
	const over = lines.flatMap(({ field, el, box }) => {
		const on = fields.flatMap((other) => [...own(other, '.sheetsmith-compendium-editor-control'), ...(other === field ? [] : own(other, 'label'))].filter((part) => meet(box, part.getBoundingClientRect())).map(() => other.dataset.field));
		const { top, bottom } = field.getBoundingClientRect();
		const out = box.top < top - 1 || box.bottom > bottom + 1 ? ['outside ' + field.dataset.field] : [];
		return [...on, ...out].map((where) => el.textContent + ' of ' + field.dataset.field + ' over ' + where);
	});
	return { over, lines: lines.map(({ field, el }) => field.dataset.field + ': ' + el.textContent) };
})()`;

/* --- An import, and a press that is watched ---------------------------------------- */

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
