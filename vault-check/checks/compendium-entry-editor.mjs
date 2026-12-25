/*
 * Writing compendium entries, checked in the real app
 * (`docs/features/compendium-entry-editor.md`, **Held by `npm run vault:check`**).
 *
 * The fixture is not in a clone's vault until it is built, which
 *
 *     node vault-check/compendium-editor-fixture.mjs
 *
 * does from the feature doc's recipe, over nothing already there.
 *
 * **What the editor keeps outside the vault is put back here**, since the
 * runner's hashes cover neither the plugin's settings nor the device's storage:
 * each check starts with the four books marked, no game marked and nothing kept,
 * and ends with the marks, the drafts and what was deleted lately as it found them.
 *
 * Every byte compared is read off the disk, never through the app.
 */

import { existsSync, readFileSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ADD, boxOf, component, onPhone, openPicker, PICKER, pickButton, recordAt, row, shut, tabUntil } from '../compendium-drive.mjs';
import { BROKEN, CORE_RULES, fixtureFiles, LATIN, LAYOUT, MADE, MARKED, MORE, MY_TABLE, NO_LIST, NOTE, OWN, SYSTEM, SYSTEM_JSON } from '../compendium-editor-fixture.mjs';
import {
	clickAt,
	noteBytes,
	OPEN_BOUND_MS,
	press,
	RELOAD_BOUND_MS,
	ROOT,
	selectAll,
	settle,
	tapAt,
	type,
	until,
	wait,
	waitForWrite,
	writtenOnce,
} from '../drive.mjs';
import { MIN_RATIO, PAGE_HELPERS } from '../contrast.mjs';
import { expectBytes } from '../expectation.mjs';
import { shotName, withThemeMatrix } from '../theme-matrix.mjs';

/** The note every check opens, as a vault path. */
export const note = NOTE;

/** Every fixture file as the recipe builds it, as bytes, by its vault path. */
const BUILT = Object.fromEntries(Object.entries(fixtureFiles()).map(([path, held]) => [path, Buffer.from(held)]));

/** The vault files these checks may change, as vault paths. */
export const fixtures = Object.keys(BUILT);

/** What the check that makes a game makes, which it also takes away again. */
export const created = [MADE.system, MADE.book];

/* --- What is kept outside the vault --------------------------------------- */

const PLUGIN = 'app.plugins.plugins.sheetsmith';
/** Every key the editor may use on the device (`compendium-drafts.ts`). */
const KEYS = ['sheetsmith-compendium-deleted', 'sheetsmith-compendium-last-book', ...Array.from({ length: 100 }, (_, at) => `sheetsmith-compendium-draft-${at}`)];
const TAB = 'sheetsmith-compendium-editor';

/** What the device holds for the editor, by key, only where it holds something. */
const kept = (ctx) =>
	ctx.evaluate(`Object.fromEntries(${JSON.stringify(KEYS)}.map((key) => [key, app.loadLocalStorage(key)]).filter(([, value]) => value != null))`);

async function reloadPlugin(ctx) {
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

/** What is marked as the user's now, in both settings. */
const marks = (ctx) => ctx.evaluate(`(({ ownBooks, ownGames }) => ({ own: [...(ownBooks ?? [])], games: [...(ownGames ?? [])] }))(${PLUGIN}.settings)`);

/** Run `body` with these books marked and nothing kept, and put both back after it. */
async function staged(ctx, books, body) {
	const settings = join(ctx.vault, '.obsidian/plugins/sheetsmith/data.json');
	asFound ??= {
		bytes: existsSync(settings) ? readFileSync(settings) : null,
		marked: await marks(ctx),
		keys: await kept(ctx),
	};
	const { bytes, marked, keys } = asFound;
	await setKept(ctx, { own: books.map((book) => `${SYSTEM}/${book}`), games: [] }, {});
	let failure = null;
	try {
		await ctx.open();
		await body();
	} catch (thrown) {
		failure = thrown;
	}
	try {
		await setKept(ctx, marked, keys);
		if (bytes !== null) writeFileSync(settings, bytes);
		ctx.expect(await marks(ctx), marked, 'the marks are put back as the run found them');
		ctx.expect(await kept(ctx), keys, 'the device keeps what it did before');
	} catch (thrown) {
		if (failure === null) throw thrown;
		ctx.log(`and putting back the marks and the drafts failed too: ${thrown.message}`);
	}
	if (failure !== null) throw failure;
}

/* --- Files ----------------------------------------------------------------- */

/** Write a file as something other than Obsidian does, and wait until the app has seen it. */
async function outside(ctx, path, bytes) {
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

/** Every fixture file as built, whatever has been tried on the vault's copy since. */
async function asBuilt(ctx) {
	await until(
		() => ctx.evaluate(`${JSON.stringify(fixtures)}.every((path) => app.vault.getFileByPath(path) !== null)`),
		OPEN_BOUND_MS,
		'The app does not have every fixture file; build the fixture as the header says.',
	);
	for (const [path, bytes] of Object.entries(BUILT)) {
		if (noteBytes(ctx, path).equals(bytes)) continue;
		ctx.log(`${path} was changed since the fixture was built; this check reads it as built`);
		await outside(ctx, path, bytes);
	}
}

/** `bytes` with one run of them, there once, as another. */
function swapped(bytes, from, to) {
	const text = bytes.toString('latin1');
	if (text.split(from).length !== 2) throw new Error(`"${from}" is not there once.`);
	return Buffer.from(text.replace(from, to), 'latin1');
}

/** How many bytes differ between two files of one length, or -1 where their lengths do. */
const bytesApart = (one, other) => (one.length !== other.length ? -1 : one.reduce((sum, byte, at) => sum + Number(byte !== other[at]), 0));

/* --- The editor ------------------------------------------------------------- */

const EDITOR = `app.workspace.getLeavesOfType(${JSON.stringify(TAB)})[0]?.view.containerEl`;
const found = (selector) => `[...(${EDITOR}?.querySelectorAll(${JSON.stringify(selector)}) ?? [])]`;
const button = (words) => `${found('button')}.find((el) => el.offsetParent !== null && el.textContent === ${JSON.stringify(words)})`;
/** A box of the form, by its field's key: `name`, `book`, `field-range`. */
const boxIn = (key, tag = 'textarea') => `${EDITOR}?.querySelector('[data-field=${JSON.stringify(key)}] ${tag}')`;
/** A row of the list, by its entry's name and, where two share one, its book. */
const entryRow = (name, book = '') =>
	`${found('.sheetsmith-compendium-editor-found .sheetsmith-compendium-editor-row')}.find((el) =>
		el.querySelector('.sheetsmith-compendium-editor-row-name')?.textContent === ${JSON.stringify(name)} &&
		(el.querySelector('.sheetsmith-compendium-editor-row-detail')?.textContent ?? '').startsWith(${JSON.stringify(book)}))`;
const titleIs = (name) => `${EDITOR}?.querySelector('.sheetsmith-compendium-editor-page .sheetsmith-compendium-editor-title')?.textContent === ${JSON.stringify(name)}`;

const stateLine = (ctx) => ctx.evaluate(`${EDITOR}?.querySelector('.sheetsmith-compendium-editor-state')?.textContent ?? ''`);
/** What stands over the form: a question, or why it was not saved. */
const messages = (ctx) => ctx.evaluate(`${found('.sheetsmith-compendium-editor-messages .sheetsmith-compendium-editor-message')}.map((el) => el.textContent).join(' ')`);

const says = (ctx, words) => until(async () => (await messages(ctx)).includes(words), OPEN_BOUND_MS, `The form did not say "${words}".`);

/** Choose in one of the editor's menus, as the platform reports a choice: a native menu is not in the page to press. */
async function choose(ctx, selectExpr, words) {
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

const menu = (label) => `${found('.sheetsmith-compendium-editor-filter')}.find((el) => el.querySelector('label')?.textContent === ${JSON.stringify(label)})?.querySelector('select')`;

/** Run the command, and show the fixture's game. */
async function openEditor(ctx) {
	await ctx.command('command', { id: 'sheetsmith:open-compendium-editor' });
	const game = `${EDITOR}?.querySelector('.sheetsmith-compendium-editor-game select')`;
	await until(() => ctx.evaluate(`${game} != null`), OPEN_BOUND_MS, 'The compendium editor did not open.');
	await choose(ctx, game, 'Emberfall workshop');
	await until(() => ctx.evaluate(`${found('.sheetsmith-compendium-editor-found .sheetsmith-compendium-editor-row')}.length > 0`), OPEN_BOUND_MS, 'The editor listed no entries.');
}

/** Open an entry from the list. */
async function openEntry(ctx, kind, name, { by = clickAt, book = '' } = {}) {
	await choose(ctx, menu('Kind'), kind);
	await by(ctx, entryRow(name, book), `the row of ${name}`);
	await until(() => ctx.evaluate(titleIs(name)), OPEN_BOUND_MS, `The page of ${name} did not open.`);
}

/** Type over what a box holds. */
async function fill(ctx, key, text, by = clickAt) {
	const box = boxIn(key);
	await by(ctx, box, `the box of ${key}`);
	await until(() => ctx.evaluate(`document.activeElement === ${box}`), OPEN_BOUND_MS, `The box of ${key} did not take focus.`);
	await selectAll(ctx);
	await type(ctx, text);
}

/** Save, and return the bytes the file then has. */
async function save(ctx, path, by = clickAt) {
	const before = noteBytes(ctx, path);
	await by(ctx, button('Save'), 'Save');
	const after = await writtenOnce(ctx, path, before);
	await until(async () => (await stateLine(ctx)).startsWith('Saved in'), OPEN_BOUND_MS, 'late').catch(async () => {
		throw new Error(`The form did not say it was saved. It says "${await stateLine(ctx)}", and "${await messages(ctx)}".`);
	});
	return after;
}

/** Press Save where it is to be refused, wait it out, and hold the file to the bytes it had. */
async function saveRefused(ctx, path, words) {
	const before = noteBytes(ctx, path);
	await clickAt(ctx, button('Save'), 'Save');
	await says(ctx, words);
	ctx.log(await messages(ctx));
	expectBytes(await settle(ctx, path), before, `${path} is byte-identical`);
}

/** Press **Undo** in the notice on screen. */
const undo = (ctx) => clickAt(ctx, `[...document.querySelectorAll('.notice .sheetsmith-notice-action')].find((el) => el.textContent === 'Undo')`, 'Undo in the notice');

/** Change one field of an entry, with everything else in its file as it was. */
async function changeField(ctx, { kind, name, key, to, path, from, by = clickAt, apart }) {
	const before = noteBytes(ctx, path);
	await openEntry(ctx, kind, name, { by });
	await fill(ctx, key, to, by);
	const after = await save(ctx, path, by);
	const [was, is] = from;
	expectBytes(after, swapped(before, was, is), `${path} differs in that value's bytes alone`);
	if (apart !== undefined) ctx.expect(bytesApart(before, after), apart, `${apart} byte differs`);
}

/** Glass oath's rank, in the file with Windows line endings. */
const CHANGE_CRLF = { kind: 'Knack', name: 'Glass oath', key: 'field-rank', to: '2', path: MORE, from: ['"rank": 1', '"rank": 2'], apart: 1 };
/** Chalk oath's rank, in the file that starts with a byte order mark. */
const CHANGE_MARKED = { ...CHANGE_CRLF, name: 'Chalk oath', path: MARKED };

/** The end of a line for each `\n`, and none alone. */
const allWindows = (bytes) => !/(^|[^\r])\n/.test(bytes.toString('latin1'));

/* --- The sheet the picker was opened from ------------------------------------ */

const SPELLS = 'Spells';
const RANGE = `${recordAt(SPELLS, 0)}?.querySelector('[aria-label*="Range"]')`;
/** What scrolls the sheet. */
const SCROLLER = `[...${ROOT}.querySelectorAll('*')].find((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1 && el.contains(${component(SPELLS)}))`;

/** The sheet as a reader would find it again. */
const sheetNow = (ctx) =>
	ctx.evaluate(`({
		type: window.__sheetsmithVaultCheck.leaf.view.getViewType(),
		same: window.__sheetsmithVaultCheck.view === window.__sheetsmithVaultCheck.leaf.view,
		scroll: Math.round(${SCROLLER}?.scrollTop ?? -1),
		open: ${recordAt(SPELLS, 0)}?.querySelector('.sheetsmith-record-disclosure')?.getAttribute('aria-expanded') ?? null,
		range: ${RANGE}?.value ?? null,
	})`);
const sheetShown = `(() => { const el = ${ROOT}; return el.offsetParent !== null && el.getBoundingClientRect().width > 0; })()`;

/** Scroll the sheet, open a record and type in it, and say how it stands. */
async function useSheet(ctx, by) {
	const arrow = `${recordAt(SPELLS, 0)}?.querySelector('.sheetsmith-record-disclosure')`;
	await by(ctx, arrow, 'the arrow of the first spell');
	await until(() => ctx.evaluate(`${arrow}?.getAttribute('aria-expanded') === 'true'`), OPEN_BOUND_MS, 'The record did not open.');
	const before = noteBytes(ctx, note);
	await by(ctx, RANGE, 'Range on the sheet');
	await until(() => ctx.evaluate(`document.activeElement === ${RANGE}`), OPEN_BOUND_MS, 'Range on the sheet did not take focus.');
	await selectAll(ctx);
	await type(ctx, '44 paces');
	await press(ctx, 'Tab');
	const after = await writtenOnce(ctx, note, before);
	expectBytes(after, swapped(before, 'Range: 40 paces', 'Range: 44 paces'), 'the note changed in that field alone');
	// The picker's own button, in view, so pressing it scrolls nothing further.
	await ctx.evaluate(`(() => { ${pickButton(SPELLS)}.scrollIntoView({ block: 'center' }); window.__sheetsmithVaultCheck.view = window.__sheetsmithVaultCheck.leaf.view; return true; })()`);
	await wait(500);
	const now = await sheetNow(ctx);
	ctx.log(`the sheet before: ${JSON.stringify(now)}`);
	ctx.expect(now.scroll > 0, true, 'the sheet is scrolled');
	return { now, bytes: after };
}

/** Wait until the sheet is on screen again, and hold it to how it stood. */
async function sheetAsLeft(ctx, { now, bytes }, how) {
	await until(() => ctx.evaluate(sheetShown), OPEN_BOUND_MS, `${how} did not show the sheet.`);
	await wait(400);
	ctx.expect(await sheetNow(ctx), now, `${how}: the sheet has the same view, scroll, open record and typed text`);
	expectBytes(noteBytes(ctx, note), bytes, `${how}: the note is byte-identical`);
}

/** Open the picker, then the entry on Tide step, the long way, from its preview. */
async function throughPicker(ctx, by) {
	await openPicker(ctx, SPELLS, by);
	await by(ctx, `${row('Tide step, the long way')}?.querySelector('button')`, 'the row of Tide step, the long way');
	await by(ctx, `${PICKER}?.querySelector('.sheetsmith-compendium-picker-edit')`, 'Open in compendium editor');
	await shut(ctx);
	await until(() => ctx.evaluate(titleIs('Tide step, the long way')), OPEN_BOUND_MS, 'The entry did not open in the editor.');
}

/** Back to the sheet through Obsidian's own tabs. */
async function backByTabs(ctx, by) {
	const mobile = await ctx.evaluate('app.isMobile === true');
	if (!mobile) {
		await by(ctx, 'window.__sheetsmithVaultCheck.leaf.tabHeaderEl', "the sheet's tab");
		return;
	}
	await by(ctx, `document.querySelector('.mobile-navbar-action-tabs')`, 'the tabs button of the phone bar');
	const name = note.split('/').at(-1).replace('.md', '');
	const card = `[...document.querySelectorAll('.mobile-tab-switcher .mobile-tab')].find((el) => el.textContent.includes(${JSON.stringify(name)}))`;
	await by(ctx, `(${card})?.querySelector('.mobile-tab-preview, .mobile-tab-contents') ?? ${card}`, 'the card of the sheet');
}

/** From the sheet to the editor and back, both ways there are, with a save in between. */
async function thereAndBack(ctx, by, slug) {
	const left = await useSheet(ctx, by);
	const before = noteBytes(ctx, MY_TABLE);
	await throughPicker(ctx, by);
	const back = `Back to ${note.split('/').at(-1).replace('.md', '')}`;
	await fill(ctx, 'field-range', '45 paces', by);
	const after = await save(ctx, MY_TABLE, by);
	expectBytes(after, swapped(before, '"40 paces"', '"45 paces"'), 'the entry changed in that value alone');
	ctx.log(`shot: ${await ctx.shotOf(EDITOR, `${slug}-editor`)}`);
	await by(ctx, button(back), back);
	await sheetAsLeft(ctx, left, back);
	ctx.expect(await ctx.evaluate(`document.activeElement === ${pickButton(SPELLS)}`), true, 'focus is on the button the picker was opened from');
	ctx.log(`shot: ${await ctx.shotOf(ROOT, `${slug}-sheet`)}`);

	await throughPicker(ctx, by);
	await backByTabs(ctx, by);
	await sheetAsLeft(ctx, left, "Obsidian's own tabs");
	return left.bytes;
}

/** Leave the picker for the editor with one entry chosen: the question, its **Cancel**, and its **Open editor**. */
async function leaveWithAChoice(ctx, by, slug) {
	const before = noteBytes(ctx, note);
	await openPicker(ctx, SPELLS, by);
	await by(ctx, boxOf('Cinder lash'), 'the checkbox of Cinder lash');
	await by(ctx, `${row('Tide step, the long way')}?.querySelector('button')`, 'the row of Tide step, the long way');
	const edit = `${PICKER}?.querySelector('.sheetsmith-compendium-picker-edit')`;
	const question = `[...document.querySelectorAll('.modal')].find((el) => el.textContent.includes('Open the compendium editor?'))`;
	const answer = (words) => `[...(${question}?.querySelectorAll('button') ?? [])].find((el) => el.textContent === ${JSON.stringify(words)})`;
	await by(ctx, edit, 'Open in compendium editor');
	await until(() => ctx.evaluate(`${question} !== undefined`), OPEN_BOUND_MS, 'Leaving with a choice made asked nothing.');
	ctx.log(await ctx.evaluate(`${question}.textContent`));
	// It slides in on a phone, and a shot taken on the way holds only its top edge.
	await until(
		() => ctx.evaluate(`${question}.getAnimations({ subtree: true }).every((one) => one.playState !== 'running') && ${question}.getBoundingClientRect().bottom <= innerHeight + 1`),
		OPEN_BOUND_MS,
		'The question did not settle on screen.',
	);
	ctx.log(`shot: ${await ctx.shotOf(question, `${slug}-question`)}`);
	await by(ctx, answer('Cancel'), 'Cancel');
	await until(() => ctx.evaluate(`${question} === undefined`), OPEN_BOUND_MS, 'The question did not close.');
	ctx.expect(await ctx.evaluate(`${boxOf('Cinder lash')}?.checked`), true, 'the choice is still made');
	ctx.log(`shot: ${await ctx.shotOf(PICKER, `${slug}-picker`)}`);
	await by(ctx, edit, 'Open in compendium editor');
	await by(ctx, answer('Open editor'), 'Open editor');
	await shut(ctx);
	await until(() => ctx.evaluate(titleIs('Tide step, the long way')), OPEN_BOUND_MS, 'The entry did not open.');
	expectBytes(await settle(ctx, note), before, 'nothing was added to the note');
}

/** Add a knack by whatever `by` presses with, and hold the file to one entry more. */
async function addKnack(ctx, by, name) {
	const before = noteBytes(ctx, MY_TABLE).toString('utf8');
	await choose(ctx, menu('Kind'), 'Knack');
	await by(ctx, button('New knack'), 'New knack');
	await until(() => ctx.evaluate(titleIs('New knack')), OPEN_BOUND_MS, 'The form of a new knack did not open.');
	await fill(ctx, 'name', name, by);
	await choose(ctx, boxIn('book', 'select'), 'My table');
	await fill(ctx, 'field-rank', '3', by);
	expectAdded(ctx, before, (await save(ctx, MY_TABLE, by)).toString('utf8'), name);
}

/** One entry more at the end of the list, and every byte before and after it as it was. */
function expectAdded(ctx, before, after, name) {
	const tail = before.slice(before.lastIndexOf('}\n  ]') + 1);
	const head = before.slice(0, before.length - tail.length);
	ctx.expect(after.startsWith(head) && after.endsWith(tail), true, 'every byte around the new entry is as it was');
	const added = JSON.parse(after.slice(head.length + 1, after.length - tail.length));
	ctx.log(JSON.stringify(added));
	ctx.expect({ kind: added.kind, name: added.name, rank: added.fields?.rank }, { kind: 'knack', name, rank: 3 }, 'what was typed is what was added');
}

/* --- A game and its kinds --------------------------------------------------- */

const savedIn = (ctx, file) => until(async () => (await stateLine(ctx)) === `Saved in ${file}`, OPEN_BOUND_MS, `The form did not say it was saved in ${file}.`);
const inApp = (ctx, path) => until(() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(path)}) !== null`), OPEN_BOUND_MS, `${path} was not made.`);
const madeJson = (ctx, path) => JSON.parse(noteBytes(ctx, path).toString('utf8'));

/** Add a field to the kind on screen, and name it. */
async function addField(ctx, name) {
	await clickAt(ctx, button('Add field'), 'Add field');
	const boxes = `${found('[data-field^="kind-"][data-field$="-name"]')}.filter((el) => el.querySelector('textarea') !== null)`;
	await until(() => ctx.evaluate(`${boxes}.at(-1)?.querySelector('textarea').value === ''`), OPEN_BOUND_MS, 'No empty field was added.');
	await fill(ctx, await ctx.evaluate(`${boxes}.at(-1).dataset.field`), name);
}

/** Press Save, for what is in no file yet. */
async function saveNew(ctx, path, file) {
	await clickAt(ctx, button('Save'), 'Save');
	await inApp(ctx, path);
	await savedIn(ctx, file);
}

/** The folder a check made, taken away again as it made it, whatever came of the check. */
async function takeAway(ctx) {
	for (const path of created) rmSync(join(ctx.vault, path), { force: true });
	// Only where they are empty: anything else in them is not the check's.
	for (const folder of [`${MADE.folder}/homebrew`, MADE.folder]) if (existsSync(join(ctx.vault, folder))) rmdirSync(join(ctx.vault, folder));
	await until(() => ctx.evaluate(`app.vault.getFolderByPath(${JSON.stringify(MADE.folder)}) === null`), OPEN_BOUND_MS, 'The app still has the folder of the game that was made.');
}

/** Hold the app's next write until it is let go. */
const holdWrite = (ctx) =>
	ctx.evaluate(`(() => {
		const { vault } = app;
		window.__heldWrite = { asked: false, over: null };
		const held = new Promise((resolve) => (window.__heldWrite.go = resolve));
		// On the object, over the prototype's own, which is all there is again after.
		vault.process = async function (file, change) {
			delete vault.process;
			window.__heldWrite.asked = true;
			await held;
			try {
				const text = await vault.process(file, change);
				window.__heldWrite.over = 'wrote ' + text.length;
				return text;
			} catch (error) {
				window.__heldWrite.over = String(error);
				throw error;
			}
		};
		return true;
	})()`);
const writeAsked = (ctx) => until(() => ctx.evaluate('window.__heldWrite.asked'), OPEN_BOUND_MS, 'The write was not asked for.');

/** Let the write go, and answer what came of it. */
async function letWrite(ctx) {
	await ctx.evaluate('(() => { window.__heldWrite.go(); return true; })()');
	await until(() => ctx.evaluate('window.__heldWrite.over !== null'), OPEN_BOUND_MS, 'The write did not end.');
	const over = await ctx.evaluate('window.__heldWrite.over');
	await ctx.evaluate('(() => { delete app.vault.process; delete window.__heldWrite; return true; })()');
	return over;
}

/** As much of a control as is never behind anything: a button whole, and a line of a box taller than that. */
const LINE = 24;

/**
 * What has focus, and whether the row that sticks to the top of `scroller` leaves
 * a line of it or all of it clear. **The foot is another matter**: the browser
 * brings a text box in by its caret and may leave the box's edge below, which
 * `measured` tells and only a control wholly out of sight fails.
 */
const clearOfTop = (scroller, sticky) => `(() => {
	const el = document.activeElement;
	const box = el.getBoundingClientRect();
	const scrolled = ${EDITOR}.querySelector(${JSON.stringify(scroller)});
	const top = ${EDITOR}.querySelector(${JSON.stringify(sticky)}).getBoundingClientRect().bottom;
	const room = scrolled.getBoundingClientRect();
	const under = box.bottom - Math.max(box.top, top);
	const shows = Math.min(box.bottom, room.bottom) - Math.max(box.top, top);
	const px = (value) => Math.round(value * 10) / 10;
	return {
		on: el.dataset.key ?? el.closest('[data-field]')?.dataset.field ?? el.textContent.slice(0, 20),
		clear: under >= Math.min(box.height, ${LINE}) - 1 && shows > 0,
		measured: { tag: el.tagName, shows: px(shows), box: [px(box.top), px(box.bottom)], covered: px(top), room: [px(room.top), px(room.bottom)], scrollTop: px(scrolled.scrollTop), padding: getComputedStyle(scrolled).scrollPaddingTop, margin: getComputedStyle(el).scrollMarginTop },
	};
})()`;

const steps = [
	{
		name: 'changing a range changes those bytes and no others',
		async run(ctx) {
			await openEditor(ctx);
			await changeField(ctx, { kind: 'Spell', name: 'Tide step, the long way', key: 'field-range', to: '45 paces', path: MY_TABLE, from: ['"40 paces"', '"45 paces"'] });
		},
	},
	{
		name: 'a file with Windows line endings keeps every one',
		async run(ctx) {
			await openEditor(ctx);
			await changeField(ctx, CHANGE_CRLF);
			ctx.expect(allWindows(noteBytes(ctx, MORE)), true, 'every line still ends as Windows ends one');
		},
	},
	{
		name: 'a file that starts with a byte order mark keeps it',
		async run(ctx) {
			await openEditor(ctx);
			await changeField(ctx, CHANGE_MARKED);
			ctx.expect(noteBytes(ctx, MARKED).subarray(0, 3).toString('hex'), 'efbbbf', 'the file starts with the mark');
		},
	},
	{
		name: 'my version of an entry leaves its book alone and is offered in its place',
		async run(ctx) {
			const core = noteBytes(ctx, CORE_RULES);
			await openEditor(ctx);
			await choose(ctx, menu('Kind'), 'Spell');
			await clickAt(ctx, `${found('.sheetsmith-compendium-editor-switch')}.find((el) => el.textContent === 'Show replaced entries')?.querySelector('input')`, 'Show replaced entries');
			await openEntry(ctx, 'Spell', 'Ember lash', { book: 'Core rules' });
			await clickAt(ctx, button('Make my version'), 'Make my version');
			await until(() => ctx.evaluate(`${boxIn('book', 'select')} != null`), OPEN_BOUND_MS, 'The form of the version did not open.');
			await choose(ctx, boxIn('book', 'select'), 'My table');
			await fill(ctx, 'field-range', 'Far');
			const after = JSON.parse((await save(ctx, MY_TABLE)).toString('utf8'));
			const mine = after.entries.at(-1);
			ctx.log(JSON.stringify(mine));
			ctx.expect([mine.replaces, mine.fields.range, mine.fields.casting], ['core-rules/ember-lash', 'Far', '1 action'], 'the version is a copy that names what it replaces');
			expectBytes(noteBytes(ctx, CORE_RULES), core, 'core-rules.json is byte-identical');

			await ctx.evaluate('(() => { app.workspace.setActiveLeaf(window.__sheetsmithVaultCheck.leaf, { focus: true }); return true; })()');
			await openPicker(ctx, SPELLS);
			ctx.expect(await ctx.evaluate(`${row('Ember lash', 'My table')} !== undefined`), true, 'the picker offers the version');
			ctx.expect(await ctx.evaluate(`${row('Ember lash', 'Core rules')} === undefined`), true, 'and not the one it replaces');
			await press(ctx, 'Escape');
			await shut(ctx);
		},
	},
	{
		name: 'a deleted entry comes back byte for byte, at once and after a reload',
		async run(ctx) {
			const before = noteBytes(ctx, MY_TABLE);
			await openEditor(ctx);
			await openEntry(ctx, 'Knack', 'Salt oath');
			await clickAt(ctx, button('Delete'), 'Delete');
			ctx.expect((await waitForWrite(ctx, MY_TABLE, before)).includes('Salt oath'), false, 'the entry is gone from the file');
			// A key can reach the way back, and it reads as a link in its sentence.
			const undoing = await ctx.evaluate(`(() => {
				const el = [...document.querySelectorAll('.notice .sheetsmith-notice-action')].at(-1);
				const { backgroundColor, boxShadow, textDecorationLine } = getComputedStyle(el);
				el.focus();
				const reached = document.activeElement === el && el.tabIndex === 0;
				el.blur();
				// No taller than a line of the sentence, which its own span holds.
				const line = Math.max(...[...el.previousElementSibling.getClientRects()].map((one) => one.height));
				const { height } = el.getBoundingClientRect();
				return { reached, backgroundColor, boxShadow, textDecorationLine, taller: Math.max(0, Math.round(height - line - 4)) };
			})()`);
			ctx.expect(undoing, { reached: true, backgroundColor: 'rgba(0, 0, 0, 0)', boxShadow: 'none', textDecorationLine: 'underline', taller: 0 }, 'Undo is a button in the shape of a link');
			ctx.log(`shot: ${await ctx.shotOf("[...document.querySelectorAll('.notice')].at(-1)", 'notice')}`);
			await undo(ctx);
			await until(() => noteBytes(ctx, MY_TABLE).equals(before), OPEN_BOUND_MS, 'Undo did not give the file back byte for byte.');
			expectBytes(await settle(ctx, MY_TABLE), before, 'and it stays so');

			await openEntry(ctx, 'Knack', 'Salt oath');
			await clickAt(ctx, button('Delete'), 'Delete');
			await waitForWrite(ctx, MY_TABLE, before);
			await reloadPlugin(ctx);
			await openEditor(ctx);
			await clickAt(ctx, `${found('.sheetsmith-compendium-editor-row')}.find((el) => el.textContent.startsWith('Emberfall workshop: '))`, "the game's own row");
			const back = `${found('button')}.find((el) => el.offsetParent !== null && el.textContent === 'Put back')`;
			await until(() => ctx.evaluate(`${back} !== undefined`), OPEN_BOUND_MS, 'Deleted lately does not offer the entry.');
			ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'game')}`);
			await clickAt(ctx, back, 'Put back');
			await until(() => noteBytes(ctx, MY_TABLE).equals(before), OPEN_BOUND_MS, 'Put back did not give the file back byte for byte.');
			expectBytes(await settle(ctx, MY_TABLE), before, 'and it stays so');
		},
	},
	{
		name: 'an entry changed outside while it was typed in asks, and both answers hold',
		async run(ctx) {
			const before = noteBytes(ctx, MY_TABLE);
			const theirs = swapped(before, '"40 paces"', '"50 paces"');
			await openEditor(ctx);
			await openEntry(ctx, 'Spell', 'Tide step, the long way');
			await fill(ctx, 'field-casting', '2 actions');
			await outside(ctx, MY_TABLE, theirs);
			// From the foot of the form, where the question is out of sight.
			await ctx.evaluate(`((page) => { page.style.maxHeight = '300px'; page.scrollTop = page.scrollHeight; return true; })(${EDITOR}.querySelector('.sheetsmith-compendium-editor-page'))`);
			await saveRefused(ctx, MY_TABLE, 'changed in');
			const seen = await ctx.evaluate(`(() => {
				const asked = document.activeElement;
				const box = asked.getBoundingClientRect();
				const head = ${EDITOR}.querySelector('.sheetsmith-compendium-editor-head').getBoundingClientRect();
				const page = ${EDITOR}.querySelector('.sheetsmith-compendium-editor-page');
				const all = box.top >= head.bottom - 1 && box.bottom <= page.getBoundingClientRect().bottom + 1;
				page.style.maxHeight = '';
				return { asks: asked.className, all };
			})()`);
			ctx.expect(seen, { asks: 'sheetsmith-compendium-editor-message', all: true }, 'the question has focus and is whole in view');
			ctx.expect(await stateLine(ctx), 'Not saved, a question needs your answer', 'the head says one waits');
			// Focus reads it out, so the live region says nothing of it.
			ctx.expect(await ctx.evaluate(`[document.activeElement.getAttribute('role'), ${EDITOR}.querySelector('[aria-live]').textContent.includes('changed in')]`), ['group', false], 'and is said once');
			ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'question')}`);
			await clickAt(ctx, button('Save my changes'), 'Save my changes');
			const both = swapped(theirs, '"casting": "1 action"', '"casting": "2 actions"');
			await until(() => noteBytes(ctx, MY_TABLE).equals(both), OPEN_BOUND_MS, 'Save my changes did not write what was typed over what the file says now.');
			expectBytes(await settle(ctx, MY_TABLE), both, 'and it stays so');

			await fill(ctx, 'field-casting', '3 actions');
			const later = swapped(both, '"50 paces"', '"60 paces"');
			await outside(ctx, MY_TABLE, later);
			await says(ctx, 'changed in');
			await clickAt(ctx, button('Discard my changes'), 'Discard my changes');
			expectBytes(await settle(ctx, MY_TABLE), later, 'Discard my changes writes nothing');
			ctx.expect(
				await ctx.evaluate(`[${boxIn('field-casting')}.value, ${boxIn('field-range')}.value]`),
				['2 actions', '60 paces'],
				'the form shows what the file says',
			);
		},
	},
	{
		name: 'text typed while a save is on its way stays, in the form opened again',
		async run(ctx) {
			const before = noteBytes(ctx, MY_TABLE);
			await openEditor(ctx);
			await openEntry(ctx, 'Spell', 'Tide step, the long way');
			await fill(ctx, 'field-range', '45 paces');
			await holdWrite(ctx);
			await clickAt(ctx, button('Save'), 'Save');
			await writeAsked(ctx);
			await openEntry(ctx, 'Knack', 'Salt oath');
			await openEntry(ctx, 'Spell', 'Tide step, the long way');
			await fill(ctx, 'field-range', '77 paces');
			ctx.log(await letWrite(ctx));
			const first = swapped(before, '"40 paces"', '"45 paces"');
			await until(() => noteBytes(ctx, MY_TABLE).equals(first), OPEN_BOUND_MS, 'The held save did not write what was typed before it.');
			expectBytes(await settle(ctx, MY_TABLE), first, 'and it stays so');
			await wait(600);
			ctx.expect(await ctx.evaluate(`${boxIn('field-range')}.value`), '77 paces', 'what was typed since is in the box');
			ctx.expect([await stateLine(ctx), await messages(ctx)], ['Not saved, kept on this device', ''], 'and waits, with nothing asked');
			expectBytes(await save(ctx, MY_TABLE), swapped(before, '"40 paces"', '"77 paces"'), 'the next save writes it');
		},
	},
	{
		name: 'a file deleted between Save and the write is made by nobody',
		async run(ctx) {
			const before = noteBytes(ctx, MORE);
			await openEditor(ctx);
			await openEntry(ctx, 'Knack', 'Glass oath');
			await fill(ctx, 'field-rank', '4');
			await holdWrite(ctx);
			await clickAt(ctx, button('Save'), 'Save');
			await writeAsked(ctx);
			unlinkSync(join(ctx.vault, MORE));
			const over = await letWrite(ctx);
			ctx.log(`the app's write of a file that is gone: ${over}`);
			await says(ctx, 'is no longer in');
			const said = await messages(ctx);
			ctx.log(said);
			ctx.expect([said.includes('ENOENT'), said.includes(ctx.vault)], [false, false], 'one answer, without where the vault is on the disk');
			ctx.expect(over.includes('ENOENT'), true, 'the app refuses it, as the test stub does');
			ctx.expect(existsSync(join(ctx.vault, MORE)), false, 'the file is not made again');
			ctx.expect(await ctx.evaluate(`${boxIn('field-rank')}.value`), '4', 'what was typed stays in the form');
			await outside(ctx, MORE, before);
		},
	},
	{
		name: 'focus and the results are never behind what stays at the top',
		async run(ctx) {
			await openEditor(ctx);
			// An entry waiting, so there is a list over the search to lose.
			await openEntry(ctx, 'Spell', 'Tide step, the long way');
			await fill(ctx, 'field-casting', '2 actions');
			await openEntry(ctx, 'Knack', 'Salt oath');
			await choose(ctx, menu('Kind'), 'Spell');
			const search = `${EDITOR}.querySelector('input[type="search"]')`;
			const scroller = '.sheetsmith-compendium-editor-scroller';
			const scrolled = () => ctx.evaluate(`Math.round(${EDITOR}.querySelector('${scroller}').scrollTop)`);
			await clickAt(ctx, search, 'Search');
			await type(ctx, 'o');
			ctx.expect(await scrolled(), 0, 'a letter typed on a desktop moves nothing while a result is in sight');
			await press(ctx, 'Backspace');

			// As much of the list as a keyboard leaves.
			await ctx.evaluate(`((el) => { el.style.flex = '0 0 260px'; return true; })(${EDITOR}.querySelector('${scroller}'))`);
			await ctx.evaluate(`(() => { ${search}.scrollIntoView({ block: 'center' }); return true; })()`);
			const rest = await scrolled();
			await type(ctx, 'o');
			ctx.expect((await scrolled()) > rest, true, 'the results come up where none would be in sight');
			await tabUntil(ctx, `document.activeElement === ${button('New spell')}`, 'New spell');
			for (let back = 0; back < 4; back++) {
				await press(ctx, 'Tab', { shift: true });
				const at = await ctx.evaluate(clearOfTop(scroller, '.sheetsmith-compendium-editor-search'));
				if (at.on === 'search') break;
				ctx.log(JSON.stringify(at));
				ctx.expect(at.clear ? [] : [at], [], `${at.on} is not behind the search`);
			}
			await clickAt(ctx, search, 'Search');
			await selectAll(ctx);
			await press(ctx, 'Backspace');
			ctx.expect(await scrolled(), rest, 'clearing the search puts the list back');

			// The form, with its head as tall as a question makes it.
			await openEntry(ctx, 'Spell', 'Tide step, the long way');
			await outside(ctx, MY_TABLE, swapped(noteBytes(ctx, MY_TABLE), '"40 paces"', '"50 paces"'));
			await says(ctx, 'changed in');
			// Long enough that boxes of every kind are scrolled to from below.
			for (let more = 0; more < 2; more++) await clickAt(ctx, button('Add modifier'), 'Add modifier');
			const page = '.sheetsmith-compendium-editor-page';
			await ctx.evaluate(`(() => {
				const el = ${EDITOR}.querySelector('${page}');
				el.style.maxHeight = '320px';
				el.scrollTop = el.scrollHeight;
				${button('Delete')}.focus();
				return true;
			})()`);
			for (const shift of [true, false]) {
				const behind = [];
				let seen = 0;
				let least = null;
				for (let step = 0; step < 60; step++) {
					await press(ctx, 'Tab', { shift });
					const where = await ctx.evaluate(`(() => {
						const el = document.activeElement;
						return el.closest('.sheetsmith-compendium-editor-head') !== null ? 'head' : ${EDITOR}.querySelector('${page}').contains(el) ? 'form' : 'out';
					})()`);
					if (where !== 'form') break;
					const at = await ctx.evaluate(clearOfTop(page, '.sheetsmith-compendium-editor-head'));
					seen++;
					if (!at.clear) behind.push(at);
					const part = at.measured.shows / (at.measured.box[1] - at.measured.box[0]);
					if (least === null || part < least.part) least = { part, ...at };
				}
				ctx.log(`${seen} controls of the form reached with ${shift ? 'Shift+Tab' : 'Tab'}. The least in view: ${JSON.stringify(least)}`);
				ctx.expect([seen > 20, behind], [true, []], `none of them is behind the head with ${shift ? 'Shift+Tab' : 'Tab'}`);
				// Back past the head's own buttons, for the way down.
				await ctx.evaluate(`(() => { ${button('Save')}.focus(); return true; })()`);
			}
		},
	},
	{
		name: 'what is typed and not saved is there after a reload',
		async run(ctx) {
			const before = noteBytes(ctx, MY_TABLE);
			await openEditor(ctx);
			await openEntry(ctx, 'Spell', 'Tide step, the long way');
			await fill(ctx, 'field-text', 'Unsaved words.');
			await wait(800);
			await reloadPlugin(ctx);
			await openEditor(ctx);
			ctx.expect(await ctx.evaluate(`${entryRow('Tide step, the long way')}?.textContent.includes('Not saved')`), true, 'the row says it is not saved');
			await openEntry(ctx, 'Spell', 'Tide step, the long way');
			ctx.expect(await ctx.evaluate(`${boxIn('field-text')}.value`), 'Unsaved words.', 'the text is back');
			expectBytes(noteBytes(ctx, MY_TABLE), before, 'the file is byte-identical');
		},
	},
	{
		name: 'a new entry is refused by a file that cannot be written',
		async run(ctx) {
			await openEditor(ctx);
			for (const [book, path, words] of [['Latin', LATIN, 'UTF-8'], ['No list', NO_LIST, 'list']]) {
				await choose(ctx, menu('Kind'), 'Spell');
				await clickAt(ctx, button('New spell'), 'New spell');
				await until(() => ctx.evaluate(titleIs('New spell')), OPEN_BOUND_MS, 'The form of a new spell did not open.');
				await fill(ctx, 'name', `Into ${book}`);
				await choose(ctx, boxIn('book', 'select'), book);
				await saveRefused(ctx, path, words);
				ctx.expect(await ctx.evaluate(`${boxIn('name')}.value`), `Into ${book}`, 'nothing typed is lost');
			}
			await openEntry(ctx, 'Spell', '\uFFFDclat');
			const said = await ctx.evaluate(`${EDITOR}.querySelector('.sheetsmith-compendium-editor-message')?.textContent ?? ''`);
			ctx.log(said);
			ctx.expect([said.includes('latin.json'), /line \d+/.test(said), await ctx.evaluate(`${boxIn('name')} == null`)], [true, true, true], 'an entry of that file is a page to read, naming the line');
		},
	},
	{
		name: 'a file broken while its entry was typed in is not written',
		async run(ctx) {
			await openEditor(ctx);
			await openEntry(ctx, 'Knack', 'Glass oath');
			await fill(ctx, 'field-rank', '4');
			await outside(ctx, MORE, BUILT[BROKEN]);
			await saveRefused(ctx, MORE, 'my-table-more.json');
			expectBytes(noteBytes(ctx, MORE), BUILT[BROKEN], 'the swapped bytes stay');
			ctx.expect(await ctx.evaluate(`${boxIn('field-rank')}.value`), '4', 'what was typed stays in the form');
		},
	},
	{
		name: 'an entry added by keyboard alone',
		// The book a new entry starts in, since a native menu is not in the page to drive.
		own: ['my-table'],
		async run(ctx) {
			const before = noteBytes(ctx, MY_TABLE).toString('utf8');
			await openEditor(ctx);
			await choose(ctx, menu('Kind'), 'Knack');
			const on = (expr) => `document.activeElement === ${expr}`;
			await tabUntil(ctx, on(`${EDITOR}?.querySelector('input[type="search"]')`), 'Search');
			await tabUntil(ctx, on(button('New knack')), 'New knack');
			await press(ctx, 'Space');
			await until(() => ctx.evaluate(titleIs('New knack')), OPEN_BOUND_MS, 'Space did not open the form of a new knack.');
			await tabUntil(ctx, on(boxIn('name')), 'Name');
			await type(ctx, 'Keyed oath');
			await tabUntil(ctx, on(boxIn('field-rank')), 'Rank');
			await type(ctx, '3');
			ctx.log(await ctx.evaluate(`${EDITOR}.querySelector('[data-field="book"]').textContent`));
			await tabUntil(ctx, on(button('Save')), 'Save', { shift: true });
			const held = noteBytes(ctx, MY_TABLE);
			await press(ctx, 'Space');
			expectAdded(ctx, before, (await writtenOnce(ctx, MY_TABLE, held)).toString('utf8'), 'Keyed oath');
		},
	},
	{
		name: 'an entry added by tapping on a phone, and both hard files changed there',
		async run(ctx) {
			await onPhone(ctx, async () => {
				await openEditor(ctx);
				const small = async (where) =>
					ctx.expect(
						await ctx.evaluate(`${found('button, select, textarea, input[type="search"], summary, label.sheetsmith-entry-check, .sheetsmith-copyable')}
							.filter((el) => el.offsetParent !== null && el.getBoundingClientRect().height < 44).map((el) => el.className + ' ' + el.textContent)`),
						[],
						`every control of ${where} is at least 44px tall under a finger`,
					);
				const fits = async (where) =>
					ctx.expect(await ctx.evaluate(`((el) => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth)(${EDITOR})`), true, `nothing of ${where} scrolls sideways`);
				await small('the list');
				await fits('the list');
				ctx.log(`shot: ${await ctx.shotOf('document.body', 'list')}`);
				await addKnack(ctx, tapAt, 'Tapped oath');
				await small('a form');
				await fits('a form');
				ctx.log(`shot: ${await ctx.shotOf('document.body', 'form')}`);
				const toList = () => tapAt(ctx, button('Back to the list'), 'Back to the list');
				// The foot of a page clears the phone's own bar once it is scrolled to.
				const foot = await ctx.evaluate(`(() => {
					const page = ${EDITOR}.querySelector('.sheetsmith-compendium-editor-page');
					page.scrollTop = page.scrollHeight;
					const last = ${button('Delete')}.getBoundingClientRect();
					const bar = document.querySelector('.mobile-navbar')?.getBoundingClientRect();
					const at = document.elementFromPoint(last.x + last.width / 2, last.y + last.height / 2);
					return { bottom: Math.round(last.bottom), bar: bar === undefined ? null : Math.round(bar.top), onTop: ${button('Delete')}.contains(at) };
				})()`);
				ctx.log(`the last button of a page, and the phone's bar: ${JSON.stringify(foot)}`);
				ctx.expect(foot.onTop, true, "the page's last button is not under the phone's bar");
				await toList();
				// As much of the list as a keyboard leaves: what a search finds comes up under the search, which stays.
				const over = await ctx.evaluate(`(() => {
					const scroller = ${EDITOR}.querySelector('.sheetsmith-compendium-editor-scroller');
					scroller.style.flex = '0 0 260px';
					scroller.scrollTop = 0;
					const search = scroller.querySelector('input[type="search"]');
					const read = (words) => {
						search.value = words;
						search.dispatchEvent(new Event('input', { bubbles: true }));
						const box = scroller.getBoundingClientRect();
						const row = scroller.querySelector('.sheetsmith-compendium-editor-found').getBoundingClientRect();
						const bar = search.getBoundingClientRect();
						return { search: Math.round(bar.top - box.top), results: Math.round(row.top - box.top), under: row.top >= bar.bottom, room: box.height };
					};
					const said = [read('o'), read('oa')];
					read('');
					scroller.style.flex = '';
					scroller.scrollTop = 0;
					return said;
				})()`);
				ctx.log(`a search over a keyboard: ${JSON.stringify(over)}`);
				ctx.expect(over.every((one) => one.search >= 0 && one.search <= 10 && one.under && one.results < one.room / 2), true, 'the results come up under the search, and stay there at the next key');
				for (const change of [CHANGE_CRLF, CHANGE_MARKED]) {
					await changeField(ctx, { ...change, by: tapAt });
					await toList();
				}
				ctx.expect(allWindows(noteBytes(ctx, MORE)), true, 'every line still ends as Windows ends one');
				ctx.expect(noteBytes(ctx, MARKED).subarray(0, 3).toString('hex'), 'efbbbf', 'the file starts with the mark');
				// What the save relies on, as the phone's own page has it.
				ctx.log(
					JSON.stringify(
						await ctx.evaluate(`(() => {
							const read = (bytes) => {
								try {
									return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(bytes)).replace('\\uFEFF', '<mark>');
								} catch (error) {
									return error.name;
								}
							};
							return { latin: read([0x63, 0xe9]), mark: read([0xef, 0xbb, 0xbf, 0x7b]), windows: read([0x7b, 0x0d, 0x0a, 0x7d]), app: app.isMobile };
						})()`),
					),
				);
			});
		},
	},
	{
		name: 'the sheet is where it was left, by Back to and by the tabs',
		async run(ctx) {
			// Short, so the sheet has somewhere to scroll.
			await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 640, deviceScaleFactor: 0, mobile: false });
			try {
				await wait(500);
				return { note: await thereAndBack(ctx, clickAt, 'desktop') };
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {});
			}
		},
	},
	{
		name: 'the sheet is where it was left on a phone too',
		async run(ctx) {
			let bytes = null;
			await onPhone(ctx, async () => {
				bytes = await thereAndBack(ctx, tapAt, 'phone');
			});
			return { note: bytes };
		},
	},
	{
		name: 'leaving the picker with something chosen asks first',
		async run(ctx) {
			await leaveWithAChoice(ctx, clickAt, 'desktop');
			await onPhone(ctx, () => leaveWithAChoice(ctx, tapAt, 'phone'));
		},
	},
	{
		name: 'a game, a kind and an entry made here are picked on a sheet',
		async run(ctx) {
			try {
				await openEditor(ctx);
				await clickAt(ctx, button('New game'), 'New game');
				await until(() => ctx.evaluate(titleIs('New game')), OPEN_BOUND_MS, 'The form of a new game did not open.');
				await fill(ctx, 'name', MADE.name);
				ctx.expect(existsSync(join(ctx.vault, MADE.folder)), false, 'nothing is made before Save');
				await saveNew(ctx, MADE.system, 'system.json');
				ctx.expect(madeJson(ctx, MADE.system).system, { id: MADE.id, name: MADE.name }, 'the game is what was typed');
				ctx.expect((await marks(ctx)).games, [MADE.id], "and is marked as the user's");

				await clickAt(ctx, button('Add kind'), 'Add kind');
				await until(() => ctx.evaluate(titleIs('New kind')), OPEN_BOUND_MS, 'The form of a new kind did not open.');
				await fill(ctx, 'name', 'Spell');
				await addField(ctx, 'Range');
				ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'new-kind')}`);
				const bare = noteBytes(ctx, MADE.system);
				await clickAt(ctx, button('Save'), 'Save');
				await writtenOnce(ctx, MADE.system, bare);
				await savedIn(ctx, 'system.json');
				ctx.expect(madeJson(ctx, MADE.system).kinds, [{ id: 'spell', name: 'Spell', fields: [{ id: 'range', name: 'Range', type: 'text' }] }], 'the kind is what was typed');

				await clickAt(ctx, button('New spell'), 'New spell');
				await until(() => ctx.evaluate(titleIs('New spell')), OPEN_BOUND_MS, 'The form of a new spell did not open.');
				await fill(ctx, 'name', 'Paper lantern');
				await fill(ctx, 'field-range', '30 paces');
				await saveNew(ctx, MADE.book, 'homebrew/homebrew.json');

				// The fixture's own layout on the new game for as long as this takes, since a sheet picks from the one it names.
				await ctx.close();
				await outside(ctx, LAYOUT, swapped(BUILT[LAYOUT], `"system": "${SYSTEM}"`, `"system": "${MADE.id}"`));
				await ctx.open();
				const before = noteBytes(ctx, note);
				await openPicker(ctx, SPELLS);
				await clickAt(ctx, boxOf('Paper lantern'), 'the checkbox of Paper lantern');
				await clickAt(ctx, ADD, 'Add');
				await shut(ctx);
				const after = await writtenOnce(ctx, note, before);
				const text = after.toString('utf8');
				ctx.expect([text.includes('### Paper lantern'), text.includes('Range: 30 paces'), text.includes('Compendium entry: homebrew/paper-lantern')], [true, true, true], 'the note holds the entry picked');
				return { note: after };
			} finally {
				await ctx.close();
				await outside(ctx, LAYOUT, BUILT[LAYOUT]);
				await takeAway(ctx);
			}
		},
	},
	{
		name: "a field added to a kind of somebody else's game goes into my book",
		async run(ctx) {
			const system = noteBytes(ctx, SYSTEM_JSON);
			const table = noteBytes(ctx, MY_TABLE);
			await openEditor(ctx);
			await clickAt(ctx, `${found('.sheetsmith-compendium-editor-row')}.find((el) => el.textContent.startsWith('Emberfall workshop: '))`, "the game's own row");
			await until(() => ctx.evaluate(titleIs('Emberfall workshop')), OPEN_BOUND_MS, 'The page of the game did not open.');
			const kind = `${found('.sheetsmith-compendium-editor-page button.sheetsmith-compendium-editor-row')}.find((el) => el.querySelector('.sheetsmith-compendium-editor-row-name')?.textContent === 'Spell')`;
			await clickAt(ctx, kind, 'the row of Spell');
			await until(() => ctx.evaluate(titleIs('Spell')), OPEN_BOUND_MS, 'The page of Spell did not open.');
			await choose(ctx, boxIn('book', 'select'), 'My table');
			const said = await ctx.evaluate(`${EDITOR}.querySelector('[data-field="book"]').textContent`);
			ctx.log(said);
			ctx.expect(
				[said.includes('Will be saved in homebrew/my-table-more.json'), said.includes('is not marked as yours'), await ctx.evaluate(`${button('This game is mine')} !== undefined`)],
				[true, true, true],
				'before Save it says which file, and offers the mark',
			);
			await addField(ctx, 'Mishap');
			ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'kind')}`);
			const after = await save(ctx, MORE);
			const [added] = JSON.parse(after.toString('utf8')).kinds;
			ctx.expect(added, { id: 'spell', fields: [{ id: 'mishap', name: 'Mishap', type: 'text' }] }, 'the file declares that field alone');
			// What was there before is there still, in one run before the new part and one after it.
			const old = BUILT[MORE];
			let start = 0;
			while (start < old.length && old[start] === after[start]) start++;
			expectBytes(after.subarray(after.length - (old.length - start)), old.subarray(start), 'every byte around the new part is as it was');
			ctx.expect(allWindows(after), true, 'every line ends as Windows ends one');
			expectBytes(noteBytes(ctx, SYSTEM_JSON), system, 'system.json is byte-identical');
			expectBytes(noteBytes(ctx, MY_TABLE), table, "and so is the book's other file");
			await openEntry(ctx, 'Spell', 'Tide step, the long way');
			ctx.expect(await ctx.evaluate(`${boxIn('field-mishap')} != null`), true, 'an entry of the kind has the field');
		},
	},
	{
		name: 'an entry and the list in the four themes',
		async run(ctx) {
			await openEditor(ctx);
			ctx.log(await ctx.evaluate(`${found('.sheetsmith-compendium-editor-problems li')}.map((el) => el.textContent).join(' | ')`));
			await openEntry(ctx, 'Spell', 'Tide step, the long way');
			await fill(ctx, 'field-range', '45 paces');
			await withThemeMatrix(ctx, async (combo) => {
				const chip = await ctx.evaluate(`(() => {
					${PAGE_HELPERS}
					const el = ${EDITOR}.querySelector('.sheetsmith-copyable');
					return contrastRatio(inkOf(el), groundOf(el));
				})()`);
				ctx.log(`the id chip in ${combo.name}: ${chip}:1`);
				ctx.expect(chip >= MIN_RATIO, true, `the id chip reads at least ${MIN_RATIO}:1 in ${combo.name}`);
				ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName('editor', combo))}`);
			});
		},
	},
];

export const checks = steps.map(({ name, run, own = OWN }) => ({
	name,
	async run(ctx) {
		await staged(ctx, own, async () => {
			await asBuilt(ctx);
			const changed = (await run(ctx)) ?? {};
			expectBytes(noteBytes(ctx, LAYOUT), BUILT[LAYOUT], 'the layout is byte-identical');
			expectBytes(noteBytes(ctx, note), changed.note ?? BUILT[NOTE], "the character's note changed only where it was typed in");
		});
	},
}));
