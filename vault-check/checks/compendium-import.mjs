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

import { boxIn, button, choose, EDITOR, found, openEntry, openGame, PLUGIN, reloadPlugin, staged, titleIs } from '../compendium-editor-drive.mjs';
import { ADD, boxOf, listed, openPicker, PICKER, row, shut } from '../compendium-drive.mjs';
import { EDITION, FIRST, fixtureFiles, LAYOUT, MADE, NEXT, NOTE, TREE } from '../compendium-import-fixture.mjs';
import { clickAt, noteBytes, OPEN_BOUND_MS, press, selectAll, settle, type, until, wait, waitForWrite, writtenOnce } from '../drive.mjs';
import { expectBytes } from '../expectation.mjs';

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

const PAGE = '.sheetsmith-compendium-editor-page';
const stateLine = (ctx) => ctx.evaluate(`${EDITOR}?.querySelector('.sheetsmith-compendium-editor-state')?.textContent ?? ''`);
const pageSays = (ctx) => ctx.evaluate(`${EDITOR}?.querySelector('${PAGE}')?.textContent ?? ''`);
const says = (ctx, words) =>
	until(async () => (await pageSays(ctx)).includes(words), OPEN_BOUND_MS, 'late').catch(async () => {
		throw new Error(`The page did not say "${words}". It says "${await pageSays(ctx)}".`);
	});
const opened = (ctx, title) => until(() => ctx.evaluate(titleIs(title)), OPEN_BOUND_MS, `The page did not become "${title}".`);

/** Hand a file of the vault to the page's input, as the device's picker would. */
async function hand(ctx, path) {
	await until(() => ctx.evaluate(`${EDITOR}?.querySelector('input[type="file"]') != null`), OPEN_BOUND_MS, 'The page of an import did not open.');
	await ctx.evaluate(`(async () => {
		const bytes = await app.vault.adapter.readBinary(${JSON.stringify(path)});
		const files = new DataTransfer();
		files.items.add(new File([bytes], ${JSON.stringify(path.split('/').at(-1))}));
		const input = ${EDITOR}.querySelector('input[type="file"]');
		input.files = files.files;
		input.dispatchEvent(new Event('change'));
		return true;
	})()`);
	await wait(500);
}

async function fill(ctx, key, text) {
	const box = boxIn(key);
	await clickAt(ctx, box, `the box of ${key}`);
	await until(() => ctx.evaluate(`document.activeElement === ${box}`), OPEN_BOUND_MS, `The box of ${key} did not take focus.`);
	await selectAll(ctx);
	await type(ctx, text);
}

const inApp = (ctx, path) => until(() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(path)}) !== null`), OPEN_BOUND_MS, `${path} was not made.`);

/** Which of the three menus the page of an import has. */
const menusOf = (ctx) => ctx.evaluate(`['book', 'game', 'kind'].filter((key) => ${EDITOR}?.querySelector('[data-field="' + key + '"] select') != null)`);
const gamesIn = (ctx) => ctx.evaluate(`(async () => (await ${PLUGIN}.compendiums.list()).systems.length)()`);

/** Import the first file into a game of its own, by the command. */
async function importFirst(ctx) {
	await ctx.command('command', { id: 'sheetsmith:import-compendium-entries' });
	await hand(ctx, FIRST);
	// The page has no such menu in a vault with no game, where there is nothing else to choose.
	await until(() => ctx.evaluate(`${boxIn('bookName')} != null`), OPEN_BOUND_MS, 'The page did not ask for the name of a book.');
	if (await ctx.evaluate(`${boxIn('game', 'select')} != null`)) await choose(ctx, boxIn('game', 'select'), 'New game…');
	await until(() => ctx.evaluate(`${boxIn('gameName')} != null`), OPEN_BOUND_MS, 'The page did not ask for the name of a new game.');
	ctx.expect(await menusOf(ctx), (await gamesIn(ctx)) > 0 ? ['game'] : [], 'a menu is there only while it has a choice');
	await says(ctx, 'This is how one entry will be saved. If something is in the wrong place, change its menu.');
	await fill(ctx, 'gameName', MADE.name);
	await clickAt(ctx, button('Import 12 entries'), 'Import 12 entries');
	await inApp(ctx, MADE.book);
	await opened(ctx, 'Imported 12 entries');
	await says(ctx, `delete the folder ${MADE.name} in Sheetsmith compendiums`);
}

/** Press **Update from a file** on the book, and hand it one. */
async function updateFrom(ctx, path) {
	await openGame(ctx, MADE.name);
	await clickAt(ctx, `${found('.sheetsmith-compendium-editor-row')}.find((el) => el.textContent.startsWith(${JSON.stringify(`${MADE.name}: `)}))`, "the game's own row");
	await opened(ctx, MADE.name);
	await clickAt(ctx, button('Update from a file'), 'Update from a file');
	await hand(ctx, path);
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

const toSheet = (ctx) => ctx.evaluate('(() => { app.workspace.setActiveLeaf(window.__sheetsmithVaultCheck.leaf, { focus: true }); return true; })()');

/** The folder a check made, taken away again, whatever came of the check. */
async function takeAway(ctx) {
	for (const path of created) rmSync(join(ctx.vault, path), { force: true });
	// Only where they are empty: anything else in them is not the check's.
	for (const folder of [`${MADE.folder}/imported`, MADE.folder]) if (existsSync(join(ctx.vault, folder))) rmdirSync(join(ctx.vault, folder));
	await until(() => ctx.evaluate(`app.vault.getFolderByPath(${JSON.stringify(MADE.folder)}) === null`), OPEN_BOUND_MS, 'The app still has the folder of the game that was made.');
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
			await says(ctx, 'New in this file, and left out: Mishap.');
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
			await fill(ctx, 'modifier-0-target', 'armor');
			await fill(ctx, 'modifier-0-amount', '2');
			await save(ctx);
			const { modifiers } = entryOf(ctx, 'lantern-ward');
			ctx.log(JSON.stringify(modifiers));
			await updateFrom(ctx, NEXT);
			await pressUpdate(ctx, 'It is marked as yours.');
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
			await says(ctx, 'This book was changed after it was imported');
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
			ctx.expect((await pageSays(ctx)).includes(LASTS), false, 'and not once it was pressed');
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
			await says(ctx, `This file is laid out differently from the last one imported into ${BOOK}`);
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
		name: 'a file that is no list is refused, and nothing is written',
		async run(ctx) {
			await ctx.command('command', { id: 'sheetsmith:import-compendium-entries' });
			await hand(ctx, TREE);
			await says(ctx, 'emberfall-tree.json is not a list of entries');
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
