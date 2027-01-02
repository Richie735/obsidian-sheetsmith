/*
 * Importing a file into a compendium, checked in the real app
 * (`docs/features/compendium-import.md`, **Held by `npm run vault:check`**).
 *
 * The fixture is not in a clone's vault until it is built, which
 *
 *     node vault-check/compendium-import-fixture.mjs
 *
 * does from the feature doc's recipe, over nothing already there.
 *
 * **The device's file picker is the one thing not driven.** No page can open or
 * answer one, so each file is handed to the page's own input, as the picker would
 * hand it over, with its bytes read out of the vault. That the picker opens on a
 * phone is the owner's to see.
 *
 * Each check makes its game by importing into it, and takes the folder away again.
 * The marks are put back by `staged`, since the runner's hashes do not cover them.
 */

import { existsSync, rmdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import {
	boxIn,
	button,
	choose,
	chooseChange,
	EDITOR,
	expectFits,
	expectTall,
	fill,
	hand,
	inApp,
	keyed,
	openBooksPage,
	openEntry,
	openGame,
	opened,
	pageRow,
	pageSays,
	pageText,
	stateLine,
	tableOpened,
	toSheet,
} from '../compendium-editor-drive.mjs';
import { staged } from '../compendium-editor-state.mjs';
import { ADD, boxOf, listed, onDesktop, onPhone, openPicker, PICKER, row, shut } from '../compendium-drive.mjs';
import { EDITION, FIRST, fixtureFiles, LAYOUT, MADE, NEXT, NOTE, TREE } from '../compendium-import-fixture.mjs';
import { clickAt, noteBytes, OPEN_BOUND_MS, PLUGIN, press, reloadPlugin, settle, tapAt, until, wait, waitForWrite, writtenOnce } from '../drive.mjs';
import { expectBytes } from '../expectation.mjs';
import { shotName, TWO_THEMES, withThemeMatrix } from '../theme-matrix.mjs';

/** The note every check opens, as a vault path. */
export const note = NOTE;

const BUILT = Object.fromEntries(Object.entries(fixtureFiles()).map(([path, held]) => [path, Buffer.from(held)]));

/** The vault files these checks may change, as vault paths. */
export const fixtures = Object.keys(BUILT);

/** What the checks make, which each also takes away again. */
export const created = [MADE.system, MADE.book, MADE.edition];

const BOOK = 'Emberfall spells';
const SPELLS = 'Spells';

const bookNow = (ctx, path = MADE.book) => JSON.parse(noteBytes(ctx, path).toString('utf8'));
const entryOf = (ctx, id) => bookNow(ctx).entries.find((one) => one.id === id);

/* --- The page of an import --------------------------------------------------- */

/** Hand a file of the vault to the page's input. */
const handFrom = (ctx, path) => hand(ctx, path.split('/').at(-1), noteBytes(ctx, path));

/** Which of the three menus the page of an import has. */
const menusOf = (ctx) => ctx.evaluate(`['book', 'game', 'kind'].filter((key) => ${EDITOR}?.querySelector('[data-field="' + key + '"] select') != null)`);
const gamesIn = (ctx) => ctx.evaluate(`(async () => (await ${PLUGIN}.compendiums.list()).systems.length)()`);

/** Import the first file, or what `handIt` hands over under its name, into a game of its own, by the command. `match` changes the match before it is imported. */
async function importFirst(ctx, handIt = () => handFrom(ctx, FIRST), match = async () => undefined) {
	await ctx.command('command', { id: 'sheetsmith:import-compendium-entries' });
	await handIt();
	// The page has no such menu in a vault with no game, where there is nothing else to choose.
	await until(() => ctx.evaluate(`${boxIn('bookName')} != null`), OPEN_BOUND_MS, 'The page did not ask for the name of a book.');
	if (await ctx.evaluate(`${boxIn('game', 'select')} != null`)) await choose(ctx, boxIn('game', 'select'), 'New game…');
	await until(() => ctx.evaluate(`${boxIn('gameName')} != null`), OPEN_BOUND_MS, 'The page did not ask for the name of a new game.');
	ctx.expect(await menusOf(ctx), (await gamesIn(ctx)) > 0 ? ['game'] : [], 'a menu is there only while it has a choice');
	await pageSays(ctx, 'This is how one entry will be saved. If something is in the wrong place, change its menu.');
	await fill(ctx, 'gameName', MADE.name);
	await match();
	await clickAt(ctx, button('Import 12 entries'), 'Import 12 entries');
	await inApp(ctx, MADE.book);
	await opened(ctx, 'Imported 12 entries');
	await pageSays(ctx, `delete the folder ${MADE.name} in Sheetsmith compendiums`);
}

/** Press **Update from a file** on the book's page, reached from **Books**, and hand it one of the vault's, or what `handIt` does. */
async function updateFrom(ctx, path, handIt = () => handFrom(ctx, path)) {
	await openGame(ctx, MADE.name);
	await openBooksPage(ctx);
	await clickAt(ctx, pageRow(BOOK), `the row of ${BOOK}`);
	await tableOpened(ctx, BOOK);
	await clickAt(ctx, button('Update from a file'), 'Update from a file');
	await handIt();
}

const QUESTION = `[...document.querySelectorAll('.modal')].find((el) => el.textContent.includes(${JSON.stringify(`Update ${BOOK}?`)}))`;

/** Press **Update**, answer the question where there is to be one, and return the file's bytes. */
async function pressUpdate(ctx, asks) {
	const before = noteBytes(ctx, MADE.book);
	await clickAt(ctx, button('Update'), 'Update');
	if (asks === null) {
		await wait(300);
		ctx.expect(await ctx.evaluate(`${QUESTION} === undefined`), true, 'a book nobody marked or changed asks nothing');
	} else {
		await until(() => ctx.evaluate(`${QUESTION} !== undefined`), OPEN_BOUND_MS, 'The update asked nothing.');
		const said = await ctx.evaluate(`${QUESTION}.textContent`);
		ctx.log(said);
		ctx.expect(said.includes(asks), true, `it asks, since ${asks}`);
		expectBytes(noteBytes(ctx, MADE.book), before, 'and nothing is written before the answer');
		await clickAt(ctx, `[...${QUESTION}.querySelectorAll('button')].find((el) => el.textContent === 'Update')`, 'Update in the question');
	}
	const after = await writtenOnce(ctx, MADE.book, before);
	await opened(ctx, `Updated ${BOOK}`);
	return after;
}

/** Save the form on screen, and return the bytes the book then has. */
async function save(ctx) {
	const before = noteBytes(ctx, MADE.book);
	await clickAt(ctx, button('Save'), 'Save');
	return writtenOnce(ctx, MADE.book, before);
}

const mark = (ctx) => ctx.evaluate(`(async () => { await ${PLUGIN}.ownBooks.mark(${JSON.stringify(MADE.id)}, 'emberfall-spells'); return true; })()`);

/** Take the mark away as another device would have it: the settings without it, read afresh. */
async function unmark(ctx) {
	await ctx.evaluate(`(async () => {
		const plugin = ${PLUGIN};
		plugin.settings.ownBooks = [];
		await plugin.saveData(plugin.settings);
		return true;
	})()`);
	await reloadPlugin(ctx);
}

/** The folder a check made, taken away again, whatever came of the check. */
async function takeAway(ctx) {
	for (const path of created) rmSync(join(ctx.vault, path), { force: true });
	// Only where they are empty: anything else in them is not the check's.
	for (const folder of [`${MADE.folder}/imported`, MADE.folder]) if (existsSync(join(ctx.vault, folder))) rmdirSync(join(ctx.vault, folder));
	await until(() => ctx.evaluate(`app.vault.getFolderByPath(${JSON.stringify(MADE.folder)}) === null`), OPEN_BOUND_MS, 'The app still has the folder of the game that was made.');
}

/** The headings in sight, each with how far it starts from its column in the first row under it, in pixels. */
const headsDrawn = (ctx) =>
	ctx.evaluate(`(() => {
		const heads = ${EDITOR}?.querySelector('.sheetsmith-compendium-import-heads');
		if (heads == null || heads.offsetParent === null) return [];
		const row = heads.parentElement.querySelector('.sheetsmith-compendium-import-heads ~ .sheetsmith-compendium-import-row');
		return [...heads.children].map((el, at) => [el.textContent, Math.round((el.getBoundingClientRect().left - row.children[at].getBoundingClientRect().left) * 10) / 10]);
	})()`);

/** The buttons of the example in sight, and how far the second starts from the end of the first, in pixels. */
const stepsApart = (ctx) =>
	ctx.evaluate(`((buttons) => [buttons.map((el) => el.textContent), Math.round((buttons[1]?.getBoundingClientRect().left - buttons[0]?.getBoundingClientRect().right) * 10) / 10])([...(${EDITOR}?.querySelectorAll('.sheetsmith-compendium-import-example button') ?? [])].filter((el) => el.offsetParent !== null))`);

/**
 * Hand the page the first file, and picture its rows with **Recognized by** closed and
 * open, each named for `where`. Closed, the picture starts at the example's name, with
 * **Previous** and **Next** beside it, and open, at what was opened. Nothing is imported.
 */
async function rowsPictured(ctx, by, what, where) {
	await ctx.command('command', { id: 'sheetsmith:import-compendium-entries' });
	await handFrom(ctx, FIRST);
	const summary = keyed('recognized');
	await until(() => ctx.evaluate(`${summary} !== undefined`), OPEN_BOUND_MS, 'The page does not say what it recognizes an entry by.');
	const opens = () => ctx.evaluate(`${summary}.closest('details').open`);
	const pictures = (name, from) =>
		withThemeMatrix(ctx, async (combo) => {
			await ctx.evaluate(`(() => { ${from}.scrollIntoView({ block: 'start' }); return true; })()`);
			ctx.log(`shot: ${await ctx.shotOf(what, shotName(name, combo))}`);
		});
	await pictures(`${where}-closed`, `${EDITOR}.querySelector('.sheetsmith-compendium-import-example')`);
	ctx.expect([await opens(), await ctx.evaluate(`${summary}.textContent`)], [false, 'Recognized by index'], 'it is closed, and says what was chosen');
	await by(ctx, summary, 'Recognized by');
	await until(opens, OPEN_BOUND_MS, 'Recognized by did not open.');
	await pictures(`${where}-open`, summary);
	ctx.expect(await ctx.evaluate(`${boxIn('id', 'select')}.offsetParent !== null`), true, 'open, it has its menu');
}

const steps = [
	{
		name: 'a file becomes a game, one of its entries is picked, and an update keeps the tie',
		async run(ctx) {
			await importFirst(ctx);
			ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'done')}`);
			const lantern = entryOf(ctx, 'lantern-ward');
			ctx.expect([lantern.kind, lantern.name, bookNow(ctx).entries.length], ['spell', 'Lantern ward', 12], 'the book holds the entries of the file');
			ctx.expect(noteBytes(ctx, MADE.book).includes('"price": 2.50'), true, 'a number keeps its characters');

			await toSheet(ctx);
			const before = noteBytes(ctx, note);
			await openPicker(ctx, SPELLS);
			await clickAt(ctx, boxOf('Lantern ward'), 'the checkbox of Lantern ward');
			await clickAt(ctx, ADD, 'Add');
			await shut(ctx);
			await waitForWrite(ctx, note, before);
			const picked = await settle(ctx, note);
			ctx.expect(picked.includes('Compendium entry: emberfall-spells/lantern-ward'), true, 'the record is tied to its entry');

			await updateFrom(ctx, NEXT);
			ctx.expect(await stateLine(ctx), '1 new, 3 changed, 1 not in this file.', 'it counts what changes');
			await pageSays(ctx, 'New in this file, and left out: Mishap.');
			ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'update')}`);
			await pressUpdate(ctx, null);
			ctx.expect(entryOf(ctx, 'lantern-ward')?.id, 'lantern-ward', 'the entry keeps its id');
			expectBytes(await settle(ctx, note), picked, 'the note is byte-identical');
			return { note: picked };
		},
	},
	{
		name: 'a marked book asks, and a modifier written in it stays',
		async run(ctx) {
			await importFirst(ctx);
			await mark(ctx);
			await openGame(ctx, MADE.name);
			await openEntry(ctx, 'Spell', 'Lantern ward');
			await clickAt(ctx, button('Add modifier'), 'Add modifier');
			await chooseChange(ctx, 0, 'armor', 'Use "armor" as typed');
			await fill(ctx, 'modifier-0-amount', '2');
			await save(ctx);
			const { modifiers } = entryOf(ctx, 'lantern-ward');
			ctx.log(JSON.stringify(modifiers));
			await updateFrom(ctx, NEXT);
			await pressUpdate(ctx, 'You allowed editing it.');
			ctx.expect(entryOf(ctx, 'lantern-ward').modifiers, modifiers, 'the modifier is there');
		},
	},
	{
		name: 'a changed book asks on a device without the mark, at every later update',
		async run(ctx) {
			await importFirst(ctx);
			await mark(ctx);
			await openGame(ctx, MADE.name);
			await openEntry(ctx, 'Spell', 'Kindle');
			await fill(ctx, 'name', 'Kindle, at my table');
			await save(ctx);
			await unmark(ctx);
			await updateFrom(ctx, FIRST);
			await pageSays(ctx, 'This book was changed after it was imported');
			await pressUpdate(ctx, 'It was changed after it was imported.');
			ctx.expect('left' in bookNow(ctx).import, false, 'its file still says that it was changed');
			await updateFrom(ctx, NEXT);
			await pressUpdate(ctx, 'It was changed after it was imported.');
		},
	},
	{
		name: "Undo gives the book's file back byte for byte",
		async run(ctx) {
			await importFirst(ctx);
			const before = noteBytes(ctx, MADE.book);
			await updateFrom(ctx, NEXT);
			await pressUpdate(ctx, null);
			const LASTS = 'Undo works only until you leave this page.';
			ctx.expect(await ctx.evaluate(`document.getElementById(${button('Undo')}.getAttribute('aria-describedby'))?.textContent`), LASTS, 'beside Undo it says how long it works');
			await clickAt(ctx, button('Undo'), 'Undo');
			await until(() => noteBytes(ctx, MADE.book).equals(before), OPEN_BOUND_MS, 'Undo did not give the file back byte for byte.');
			await opened(ctx, `${BOOK} is as it was`);
			ctx.expect((await pageText(ctx)).includes(LASTS), false, 'and not once it was pressed');
			expectBytes(await settle(ctx, MADE.book), before, 'and it stays so');
		},
	},
	{
		name: 'a second edition is offered as the newer version, and the picker shows each entry once',
		async run(ctx) {
			await importFirst(ctx);
			await updateFrom(ctx, NEXT);
			await pressUpdate(ctx, null);
			await updateFrom(ctx, EDITION);
			await pageSays(ctx, `This file is laid out differently from the last one imported into ${BOOK}`);
			ctx.expect(await menusOf(ctx), ['book', 'game', 'kind'], 'each menu is there, having a second option');
			await choose(ctx, boxIn('updates', 'select'), `${BOOK}, 12 of 12 shared`);
			ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'edition')}`);
			await clickAt(ctx, button('Import 12 entries'), 'Import 12 entries');
			await inApp(ctx, MADE.edition);
			await opened(ctx, 'Imported 12 entries');
			ctx.expect(bookNow(ctx, MADE.edition).book.updates, 'emberfall-spells', 'the new book says which it updates');

			await toSheet(ctx);
			await openPicker(ctx, SPELLS);
			const older = `${row('Kindle', BOOK)} !== undefined`;
			ctx.expect(await ctx.evaluate(`${row('Kindle', 'Emberfall second edition')} !== undefined`), true, 'the picker offers the newer one');
			ctx.expect(await ctx.evaluate(older), false, 'and not the older one');
			const replaced = `[...${PICKER}.querySelectorAll('label')].find((el) => el.textContent === 'Show replaced entries')?.querySelector('input')`;
			await clickAt(ctx, replaced, 'Show replaced entries');
			await listed(ctx);
			await until(() => ctx.evaluate(older), OPEN_BOUND_MS, 'The older one is not behind Show replaced entries.');
			await press(ctx, 'Escape');
			await shut(ctx);
		},
	},
	{
		name: 'the rows have their headings, and what recognizes an entry is folded, on desktop and on a phone',
		async run(ctx) {
			await onDesktop(ctx, async () => {
				await rowsPictured(ctx, clickAt, EDITOR, 'desktop');
				const heads = await headsDrawn(ctx);
				ctx.log(`the headings on desktop, and how far each is off its column: ${JSON.stringify(heads)}`);
				ctx.expect(heads.map(([words]) => words), ['In the file', 'Example', 'Goes to'], 'the three headings are there');
				ctx.expect(heads.filter(([, off]) => Math.abs(off) > 1), [], 'each starts where its column does');
				ctx.expect(await stepsApart(ctx), [['Previous', 'Next'], 8], 'Previous and Next are 8px apart');
			});
			await onPhone(ctx, async () => {
				await rowsPictured(ctx, tapAt, 'document.body', 'phone');
				ctx.expect(await headsDrawn(ctx), [], 'a phone has no headings');
				await expectFits(ctx, 'the page of an import on a phone');
				await expectTall(ctx, 'the page of an import on a phone');
			});
			ctx.expect(existsSync(join(ctx.vault, MADE.folder)), false, 'nothing was written');
		},
	},
	{
		name: 'Recognized by opens by itself on an update by ids that are only numbers, and warns',
		async run(ctx) {
			// The first file with a number for each entry in place of its key. Neither is a file of the vault.
			const list = JSON.parse(noteBytes(ctx, FIRST).toString('utf8').replace(/^\uFEFF/, '')).map(({ index: _, ...one }, at) => ({ id: at + 1, ...one }));
			const handList = (entries) => () => hand(ctx, FIRST.split('/').at(-1), Buffer.from(JSON.stringify(entries)));
			const summary = keyed('recognized');
			const stands = () => ctx.evaluate(`[${summary}?.textContent, ${summary}?.closest('details').open]`);
			const WARNS = 'These are only numbers.';
			await importFirst(ctx, handList(list), async () => {
				ctx.expect(await stands(), ['Recognized by name', false], 'such ids are not guessed, and it is closed');
				await clickAt(ctx, summary, 'Recognized by');
				await choose(ctx, boxIn('id', 'select'), await ctx.evaluate(`[...${boxIn('id', 'select')}.options].find((el) => el.value === '["id"]')?.textContent ?? 'id'`));
				await pageSays(ctx, WARNS);
			});
			await updateFrom(ctx, FIRST, handList(list.map((one, at) => (at === 0 ? { ...one, name: 'Ember whip' } : one))));
			await pageSays(ctx, WARNS);
			ctx.expect(await stands(), ['Recognized by id, as last time', true], 'on an update by them it is open from the start');
			await withThemeMatrix(ctx, async (combo) => {
				await ctx.evaluate(`(() => { ${summary}.scrollIntoView({ block: 'start' }); return true; })()`);
				ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName('warns', combo))}`);
			}, { combos: TWO_THEMES });
		},
	},
	{
		name: 'a file that is no list is refused, and nothing is written',
		async run(ctx) {
			await ctx.command('command', { id: 'sheetsmith:import-compendium-entries' });
			await handFrom(ctx, TREE);
			await pageSays(ctx, 'emberfall-tree.json is not a list of entries');
			await wait(1000);
			ctx.expect(existsSync(join(ctx.vault, MADE.folder)), false, 'no folder was made');
		},
	},
];

export const checks = steps.map(({ name, run }) => ({
	name,
	async run(ctx) {
		await staged(ctx, [], async () => {
			if (existsSync(join(ctx.vault, MADE.folder))) throw new Error(`${MADE.folder} is in the vault already, and these checks make it. Move it away first.`);
			let changed;
			try {
				changed = (await run(ctx)) ?? {};
			} finally {
				await takeAway(ctx);
			}
			expectBytes(noteBytes(ctx, LAYOUT), BUILT[LAYOUT], 'the layout is byte-identical');
			expectBytes(noteBytes(ctx, note), changed.note ?? BUILT[NOTE], "the character's note changed only where an entry was picked");
		});
	},
}));
