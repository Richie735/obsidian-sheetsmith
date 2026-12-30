/*
 * Compendium files with a file type of their own, checked in the real app
 * (`docs/features/compendium-file-type.md`, **Acceptance criteria**).
 *
 * The fixture is not in a clone's vault until it is built, which
 *
 *     node vault-check/compendium-file-type-fixture.mjs
 *
 * does from the feature doc's recipe, over nothing already there.
 *
 * **Every compendium file these touch is one they made**, in a folder of their own.
 * **Convert JSON compendium files** renames every `.json` file of every compendium
 * there is, so it is run with the compendium folder set to one of the check's, in
 * memory only, and the vault's own is held to its hashes (`convert-there.mjs`).
 *
 * A rename, a move and a delete go through the app's own `renameFile` and `delete`,
 * which is what the explorer's own rename and menu end in. Its delete also asks, and
 * may put the file in a trash folder inside the vault, which the runner would find.
 */

import { existsSync, mkdirSync, rmdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { sourceOf } from '../compendium-drive.mjs';
import {
	addField,
	boxIn,
	button,
	choose,
	EDITOR,
	fill,
	found,
	hand,
	inApp,
	keyed,
	makeNewGame,
	namesListed,
	newEntry,
	openBooksPage,
	openEntry,
	openGame,
	opened,
	outside,
	pageRow,
	pageSays,
	pageText,
	problemsListed,
	save,
	saveNew,
	tableOpened,
	titleIs,
	toSheet,
} from '../compendium-editor-drive.mjs';
import { savedSettings, staged, TAB } from '../compendium-editor-state.mjs';
import { BY_HAND, CONVERT, FIRST, fixtureFiles, IMPORTED, LAYOUT, LINKS, LINKS_TEXT, MADE, MORE_SPELLS, NEXT, NOTE, OWN_FOLDER } from '../compendium-file-type-fixture.mjs';
import { convertIn } from '../convert-there.mjs';
import { clickAt, noteBytes, OPEN_BOUND_MS, PLUGIN, press, restartApp, settle, type, until, wait, writtenOnce } from '../drive.mjs';
import { expectBytes } from '../expectation.mjs';
import { ACTIVE, copyInExplorer, explorerRow, selectInExplorer, showInExplorer, withExplorer } from '../explorer-drive.mjs';
import { manifest } from '../vault-guard.mjs';

/** The note every check opens, as a vault path. */
export const note = NOTE;

const BUILT = Object.fromEntries(Object.entries(fixtureFiles()).map(([path, held]) => [path, Buffer.from(held)]));

/** The vault files these checks may change, as vault paths. */
export const fixtures = Object.keys(BUILT);

/** What the checks make, under every name they give it, which each also takes away again. */
export const created = [
	MADE.system,
	MADE.systemAway,
	MADE.book,
	MADE.bookCopy,
	MADE.bookRenamed,
	MADE.bookMoved,
	MADE.hand,
	MADE.imported,
	MADE.importedRenamed,
	...MADE.copied,
	...MADE.backedUp,
	LINKS,
	...new Set([...CONVERT.before, ...CONVERT.after].map(([path]) => path)),
];

const ENTRY = 'Paper lantern';
const json = (ctx, path) => JSON.parse(noteBytes(ctx, path).toString('utf8'));
const namesIn = (ctx, path) => json(ctx, path).entries.map(({ name }) => name);
const rangeIn = (ctx, path) => json(ctx, path).entries.find(({ name }) => name === ENTRY)?.fields.range;

/* --- What a tab shows ---------------------------------------------------------- */

/** The tab a reader is in: which it is, and which page and table of the editor it has. */
const shown = (ctx) =>
	ctx.evaluate(`((leaf) => {
		const root = leaf?.view.containerEl;
		return {
			tab: leaf?.id ?? null,
			type: leaf?.view.getViewType() ?? null,
			title: root?.querySelector('.sheetsmith-compendium-editor-page .sheetsmith-compendium-editor-title')?.textContent ?? null,
			kind: root?.querySelector('[data-key^="kind "][aria-current]')?.firstElementChild.textContent ?? null,
			over: root?.querySelector('.sheetsmith-compendium-editor-entries .sheetsmith-compendium-editor-title')?.textContent ?? null,
			book: root?.querySelector('[data-key="menu book"]')?.selectedOptions[0]?.textContent ?? null,
		};
	})(${ACTIVE})`);

/** Wait until the tab a reader is in shows what `wanted` holds, and return all it shows. */
async function shows(ctx, wanted, how) {
	let last = null;
	await until(
		async () => {
			last = await shown(ctx);
			return last.type === TAB && Object.entries(wanted).every(([key, value]) => last[key] === value);
		},
		OPEN_BOUND_MS,
		() => `${how} did not show ${JSON.stringify(wanted)}. It shows ${JSON.stringify(last)}.`,
	);
	return last;
}
const showsGame = (ctx, how) => shows(ctx, { title: null, kind: 'Spells', over: 'Spells', book: 'All' }, how);
/** The book's page, which is no kind's and has no menu of books. */
const showsBook = (ctx, how) => shows(ctx, { title: null, kind: null, over: 'Homebrew', book: null }, how);

const editors = (ctx) => ctx.evaluate(`app.workspace.getLeavesOfType(${JSON.stringify(TAB)}).length`);
const closeEditors = (ctx) => ctx.evaluate(`(() => { app.workspace.getLeavesOfType(${JSON.stringify(TAB)}).forEach((leaf) => leaf.detach()); return true; })()`);
const sheetTab = (ctx) => ctx.evaluate('window.__sheetsmithVaultCheck.leaf.id');
const sheetFile = (ctx) => ctx.evaluate('window.__sheetsmithVaultCheck.leaf.getViewState().state?.file ?? null');
const typedRange = (ctx) => ctx.evaluate(`${boxIn('field-range')}?.value ?? null`);
const unsaved = (ctx) => ctx.evaluate(`${found('[data-key^="unsaved "] .sheetsmith-compendium-editor-row-name')}.map((el) => el.textContent)`);

/* --- Files --------------------------------------------------------------------- */

/** Make the game in the editor: its name, a kind with one field, and an entry. */
async function makeGame(ctx) {
	await ctx.command('command', { id: 'sheetsmith:open-compendium-editor' });
	await makeNewGame(ctx, MADE.name, MADE.system);
	await clickAt(ctx, keyed('add-kind'), 'Add kind');
	await opened(ctx, 'New kind');
	await fill(ctx, 'name', 'Spell');
	await addField(ctx, 'Range');
	await save(ctx, MADE.system);
	await clickAt(ctx, button('Write the first spell'), 'Write the first spell');
	await opened(ctx, 'New spell');
	await fill(ctx, 'name', ENTRY);
	await fill(ctx, 'field-range', '30 paces');
	await saveNew(ctx, MADE.book, 'homebrew/homebrew.sheetbook');
	// A `.json` book beside it, so every check here is of a game with both endings.
	await outside(ctx, MADE.hand, Buffer.from(BY_HAND));
}

/** Rename or move a file or a folder as the app does it for a reader. */
async function rename(ctx, from, to) {
	await ctx.evaluate(`(async () => {
		await app.fileManager.renameFile(app.vault.getAbstractFileByPath(${JSON.stringify(from)}), ${JSON.stringify(to)});
		return true;
	})()`);
	await until(() => ctx.evaluate(`app.vault.getAbstractFileByPath(${JSON.stringify(to)}) !== null`), OPEN_BOUND_MS, `${to} was not made.`);
	await wait(500);
}

/** Delete a file or a folder through the app, past any trash. */
async function remove(ctx, path) {
	await ctx.evaluate(`(async () => { await app.vault.delete(app.vault.getAbstractFileByPath(${JSON.stringify(path)}), true); return true; })()`);
	await until(() => !existsSync(join(ctx.vault, path)), OPEN_BOUND_MS, `${path} was not deleted.`);
	await wait(500);
}

/** What is said of a copied folder of the game, by what the folder is called. */
const leftOut = (folder) => `Its id "${MADE.id}" is already used by the game in the folder ${MADE.name}, so the folder ${folder} is left out.`;

/** Everything a check made, taken away again, whatever came of the check. */
async function takeAway(ctx) {
	for (const path of created) rmSync(join(ctx.vault, path), { force: true });
	// Only where they are empty: anything else in them is not the check's.
	for (const folder of [`${MADE.copy}/homebrew`, MADE.copy, `${MADE.backup}/homebrew`, MADE.backup, `${MADE.folder}/imported`, `${MADE.folder}/homebrew`, MADE.folder, ...CONVERT.folders]) {
		if (existsSync(join(ctx.vault, folder))) rmdirSync(join(ctx.vault, folder));
	}
	await until(
		() => ctx.evaluate(`${JSON.stringify([MADE.folder, MADE.copy, MADE.backup, LINKS, CONVERT.folder])}.every((path) => app.vault.getAbstractFileByPath(path) === null)`),
		OPEN_BOUND_MS,
		'The app still has something that was made.',
	);
}

/** Open the entry, and type a range that is not saved. */
async function typeRange(ctx, words) {
	await openGame(ctx, MADE.name);
	await openEntry(ctx, 'Spell', ENTRY);
	await fill(ctx, 'field-range', words);
}

/** Hold the page to the entry and what is typed in it, then save it where the book's file now is. */
async function savesIn(ctx, path, words, how) {
	ctx.expect([await ctx.evaluate(titleIs(ENTRY)), await typedRange(ctx)], [true, words], `${how}: the page and what is typed in it stay`);
	await save(ctx, path);
	ctx.expect(rangeIn(ctx, path), words, `${how}: it is saved in the file as it is now called`);
}

/** Import the list into the game, and update it from its newer copy. Returns the bytes before the update. */
async function importAndUpdate(ctx) {
	await ctx.command('command', { id: 'sheetsmith:import-compendium-entries' });
	await hand(ctx, IMPORTED, FIRST);
	await until(() => ctx.evaluate(`${boxIn('game', 'select')} != null`), OPEN_BOUND_MS, 'The page did not ask which game.');
	await choose(ctx, boxIn('game', 'select'), MADE.name);
	await clickAt(ctx, button('Import 3 entries'), 'Import 3 entries');
	await inApp(ctx, MADE.imported);
	await opened(ctx, 'Imported 3 entries');
	const before = await settle(ctx, MADE.imported);
	await openGame(ctx, MADE.name);
	await openBooksPage(ctx);
	await clickAt(ctx, pageRow('Sparks'), 'the row of Sparks');
	await tableOpened(ctx, 'Sparks');
	await clickAt(ctx, button('Update from a file'), 'Update from a file');
	await hand(ctx, IMPORTED, NEXT);
	await clickAt(ctx, button('Update'), 'Update');
	await writtenOnce(ctx, MADE.imported, before);
	await opened(ctx, 'Updated Sparks');
	return before;
}

const steps = [
	{
		name: 'explorer: a game made here is listed, its own file opens its entries, and a book its page',
		async run(ctx) {
			await makeGame(ctx);
			await withExplorer(ctx, async () => {
				await showInExplorer(ctx, MADE.book);
				for (const path of [MADE.system, MADE.book]) {
					ctx.expect(await ctx.evaluate(`${explorerRow(path)}?.textContent.includes('sheetbook')`), true, `${path} is listed, with its ending`);
				}
				ctx.expect(await ctx.evaluate(`${explorerRow(MADE.hand)} === undefined`), true, 'the .json book beside it is not');
				ctx.log(`shot: ${await ctx.shotOf('document.body', 'listed')}`);
				await selectInExplorer(ctx, MADE.system);
				await showsGame(ctx, "The game's own file");
				await selectInExplorer(ctx, MADE.book);
				await showsBook(ctx, "The book's file");
				ctx.expect(await namesListed(ctx), [ENTRY], 'the table is of that book alone');
				ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'book')}`);
			});
		},
	},
	{
		name: 'tabs: a file opens over a note, in the editor there is, and never over an import',
		async run(ctx) {
			await makeGame(ctx);
			await closeEditors(ctx);
			await withExplorer(ctx, async () => {
				await toSheet(ctx);
				const sheet = await sheetTab(ctx);
				await selectInExplorer(ctx, MADE.system);
				ctx.expect((await showsGame(ctx, 'Over a note')).tab, sheet, 'it opens in the tab the note was in');
				await ctx.command('command', { id: 'app:go-back' });
				await until(async () => (await sheetFile(ctx)) === note, OPEN_BOUND_MS, 'Back did not return to the note.');
				await wait(500);
				ctx.expect(await editors(ctx), 0, 'and the editor is not left in another tab');

				await typeRange(ctx, '99 paces');
				const { tab } = await shown(ctx);
				const bytes = noteBytes(ctx, MADE.book);
				await selectInExplorer(ctx, MADE.system);
				ctx.expect((await showsGame(ctx, 'In the editor')).tab, tab, 'it opens in the editor there is');
				ctx.expect([await editors(ctx), await unsaved(ctx)], [1, [ENTRY]], 'and what was typed is under Unsaved');
				await clickAt(ctx, keyed('unsaved'), 'Unsaved');
				await clickAt(ctx, `${found('[data-key^="unsaved "]')}[0]`, 'the unsaved entry');
				await opened(ctx, ENTRY);
				ctx.expect(await typedRange(ctx), '99 paces', 'as it was typed');
				expectBytes(await settle(ctx, MADE.book), bytes, 'and nothing is written');

				await closeEditors(ctx);
				await ctx.command('command', { id: 'sheetsmith:import-compendium-entries' });
				await hand(ctx, IMPORTED, FIRST);
				await until(() => ctx.evaluate(`${boxIn('bookName')} != null`), OPEN_BOUND_MS, 'The page did not ask for the name of a book.');
				await fill(ctx, 'bookName', 'Held sparks');
				const held = await shown(ctx);
				await selectInExplorer(ctx, MADE.book);
				const beside = await showsBook(ctx, 'Beside an import');
				ctx.expect([beside.tab === held.tab, await editors(ctx)], [false, 2], 'with an import open, it opens in another tab');
				const importing = await ctx.evaluate(`((root) => ({
					title: root.querySelector('.sheetsmith-compendium-editor-page .sheetsmith-compendium-editor-title')?.textContent ?? null,
					name: root.querySelector('[data-field="bookName"] textarea')?.value ?? null,
				}))(app.workspace.getLeafById(${JSON.stringify(held.tab)}).view.containerEl)`);
				ctx.expect(importing, { title: held.title, name: 'Held sparks' }, 'and the import is as it was');
			});
		},
	},
	{
		name: 'ways in: a link, the quick switcher, a click for a new tab, and a restart',
		async run(ctx) {
			await makeGame(ctx);
			await closeEditors(ctx);
			await outside(ctx, LINKS, Buffer.from(LINKS_TEXT));
			try {
				const tab = await ctx.evaluate(`(async () => {
					const leaf = app.workspace.getLeaf('tab');
					await leaf.openFile(app.vault.getFileByPath(${JSON.stringify(LINKS)}), { active: true, state: { mode: 'preview' } });
					return leaf.id;
				})()`);
				const link = `${ACTIVE}.view.containerEl.querySelector('.markdown-preview-view a.internal-link')`;
				await until(() => ctx.evaluate(`${link} != null`), OPEN_BOUND_MS, 'The note with the link did not open.');
				await clickAt(ctx, link, 'the link to the book');
				ctx.expect((await showsBook(ctx, 'A link')).tab, tab, 'a link opens it in the tab it is in');
			} finally {
				await ctx.evaluate(`(() => {
					const open = [];
					app.workspace.iterateAllLeaves((leaf) => { if (leaf.getViewState().state?.file === ${JSON.stringify(LINKS)}) open.push(leaf); });
					open.forEach((leaf) => leaf.detach());
					return true;
				})()`);
				// Before anything is renamed or deleted: the app asks about a file that is linked to.
				rmSync(join(ctx.vault, LINKS), { force: true });
			}

			await closeEditors(ctx);
			await ctx.evaluate("(() => { app.workspace.setActiveLeaf(app.workspace.getLeaf('tab'), { focus: true }); return true; })()");
			await ctx.command('command', { id: 'switcher:open' });
			await until(() => ctx.evaluate("document.activeElement?.classList.contains('prompt-input') === true"), OPEN_BOUND_MS, 'The quick switcher did not open.');
			await type(ctx, MADE.book);
			await until(() => ctx.evaluate("document.querySelector('.prompt .suggestion-item.is-selected')?.textContent.includes('homebrew') === true"), OPEN_BOUND_MS, 'The quick switcher did not find the book. Its option to show attachments has to be on.');
			await press(ctx, 'Enter');
			await showsBook(ctx, 'The quick switcher');

			await closeEditors(ctx);
			await withExplorer(ctx, async () => {
				await toSheet(ctx);
				const sheet = await sheetTab(ctx);
				await selectInExplorer(ctx, MADE.book, { mod: true });
				ctx.expect((await showsBook(ctx, 'A click for a new tab')).tab === sheet, false, 'it opens in a tab of its own');
				ctx.expect(await sheetFile(ctx), note, 'and the sheet is still in its own');
			});

			await restartApp(ctx);
			await showsBook(ctx, 'A restart');
			// The restart took the runner's handle on its tab, which this adopts again.
			await ctx.open();
		},
	},
	{
		name: 'moves: a copy is never written, and a rename, a move and a delete lose nothing',
		async run(ctx) {
			await makeGame(ctx);
			const made = json(ctx, MADE.book);
			await outside(ctx, MADE.book, Buffer.from(`${JSON.stringify({ ...made, entries: [...made.entries, ...MORE_SPELLS] }, null, 2)}\n`));
			await withExplorer(ctx, async () => {
				await copyInExplorer(ctx, MADE.book, MADE.bookCopy);
				await shows(ctx, { title: 'homebrew/homebrew 1.sheetbook' }, 'The copied file');
				await pageSays(ctx, 'It looks like a copy of homebrew/homebrew.sheetbook, so it is not used or changed.');
				ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'copy')}`);
				// Obsidian numbers each copy, and offers to rename it. One is, and one keeps the number.
				await copyInExplorer(ctx, MADE.folder, MADE.copy);
				for (const path of MADE.copied) await inApp(ctx, path);
				await rename(ctx, MADE.copy, MADE.backup);
				for (const path of MADE.backedUp) await inApp(ctx, path);
				await copyInExplorer(ctx, MADE.folder, MADE.copy);
				for (const path of MADE.copied) await inApp(ctx, path);
				await selectInExplorer(ctx, MADE.backedUp[0]);
				await pageSays(ctx, leftOut('Backup'));
				ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'backup')}`);
				await selectInExplorer(ctx, MADE.system);
				await showsGame(ctx, "The original's own file, beside a copy called Backup");
			});
			ctx.expect(
				await ctx.evaluate(`(async () => (await ${PLUGIN}.compendiums.openAt(${JSON.stringify(MADE.id)}))?.folder ?? null)()`),
				MADE.folder,
				'the original opens, beside a copy called Backup and a numbered one',
			);
			const copies = [MADE.bookCopy, ...MADE.copied, ...MADE.backedUp].map((path) => [path, noteBytes(ctx, path)]);
			const copiesAsMade = (how) => copies.forEach(([path, bytes]) => expectBytes(noteBytes(ctx, path), bytes, `${how}: ${path} is byte-identical`));

			await typeRange(ctx, '35 paces');
			await save(ctx, MADE.book);
			ctx.expect(rangeIn(ctx, MADE.book), '35 paces', 'an edit goes to the original');
			await newEntry(ctx, 'Spell');
			await fill(ctx, 'name', 'Reed kite');
			await save(ctx, MADE.book);
			ctx.expect(namesIn(ctx, MADE.book).includes('Reed kite'), true, 'and so does a new entry');
			await clickAt(ctx, keyed('add-kind'), 'Add kind');
			await opened(ctx, 'New kind');
			await fill(ctx, 'name', 'Knack');
			await addField(ctx, 'Rank');
			await save(ctx, MADE.system);
			ctx.expect(json(ctx, MADE.system).kinds.map(({ name }) => name), ['Spell', 'Knack'], 'and a kind');
			copiesAsMade('after all three');
			const problems = await problemsListed(ctx);
			ctx.log(problems);
			for (const folder of ['Backup', `${MADE.name} 1`]) {
				ctx.expect(problems.includes(`${folder}/system.sheetbook: ${leftOut(folder)}`), true, `Problems names ${folder} and ${MADE.name}`);
			}

			// The original renamed while its copy is there, which then has the book's name with a number.
			await typeRange(ctx, '45 paces');
			await rename(ctx, MADE.book, MADE.bookRenamed);
			await savesIn(ctx, MADE.bookRenamed, '45 paces', 'a rename');
			await newEntry(ctx, 'Spell');
			await fill(ctx, 'name', 'Wool drum');
			await save(ctx, MADE.bookRenamed);
			ctx.expect(namesIn(ctx, MADE.bookRenamed).includes('Wool drum'), true, 'after a rename, a new entry goes to the original');
			await openEntry(ctx, 'Spell', 'Tin bell');
			const withBell = noteBytes(ctx, MADE.bookRenamed);
			await clickAt(ctx, button('Delete'), 'Delete');
			await writtenOnce(ctx, MADE.bookRenamed, withBell);
			await wait(1000);
			const left = await namesListed(ctx);
			ctx.expect([left.includes('Moth lamp'), left.includes('Tin bell')], [true, false], 'and one deleted from it does not come back from the copy');
			copiesAsMade('after the rename');
			await withExplorer(ctx, () => selectInExplorer(ctx, MADE.bookCopy));
			await pageSays(ctx, 'It looks like a copy of homebrew/table.sheetbook, so it is not used or changed.');
			await remove(ctx, MADE.bookCopy);
			await remove(ctx, MADE.copy);
			await remove(ctx, MADE.backup);

			await openGame(ctx, MADE.name);
			await openEntry(ctx, 'Spell', ENTRY);
			await fill(ctx, 'field-range', '46 paces');
			await rename(ctx, MADE.bookRenamed, MADE.bookMoved);
			await savesIn(ctx, MADE.bookMoved, '46 paces', 'a move');

			await rename(ctx, MADE.system, MADE.systemAway);
			await until(() => ctx.evaluate(`${EDITOR}?.textContent.includes('No compendium called') === true`), OPEN_BOUND_MS, 'The editor did not say that the game is gone.');
			ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'no-game')}`);
			await rename(ctx, MADE.systemAway, MADE.system);
			await openGame(ctx, MADE.name);

			const before = await importAndUpdate(ctx);
			await rename(ctx, MADE.imported, MADE.importedRenamed);
			await clickAt(ctx, button('Undo'), 'Undo');
			await opened(ctx, 'Sparks is as it was');
			expectBytes(await settle(ctx, MADE.importedRenamed), before, 'Undo works after a rename');
			ctx.expect(existsSync(join(ctx.vault, MADE.imported)), false, 'and makes no file at the old name');

			await typeRange(ctx, '47 paces');
			await remove(ctx, MADE.bookMoved);
			await pageSays(ctx, 'is no longer in');
			ctx.log(await pageText(ctx));
			ctx.expect(await typedRange(ctx), '47 paces', 'after a delete, what was typed is still there');
			await wait(1000);
			ctx.expect(existsSync(join(ctx.vault, MADE.bookMoved)), false, 'and the file is not made again unasked');
		},
	},
	{
		name: 'convert: the command renames the files of its own folder, and of no other',
		async run(ctx) {
			const own = () => manifest(join(ctx.vault, OWN_FOLDER));
			const untied = `From homebrew/paper-lantern. The compendium "${MADE.id}" was not found. This spell keeps everything it holds.`;
			ctx.expect(await sourceOf(ctx, 'Spells', 0), untied, "the vault's own folder has no such game");

			// Written on the disk and not made in the editor, which would save a setting.
			mkdirSync(join(ctx.vault, CONVERT.folders[0]), { recursive: true });
			for (const [path, bytes] of CONVERT.before) await outside(ctx, path, bytes);
			// Both have to be there, or that they are the same after says nothing.
			const { path: settings, bytes: settingsBefore } = savedSettings(ctx);
			if (settingsBefore === null) throw new Error(`${settings} is not there, so nothing would show that no setting is saved. Change a setting of the plugin and run again.`);
			const ownBefore = own();
			const ownJson = Object.keys(ownBefore).filter((path) => path.toLowerCase().endsWith('.json')).length;
			ctx.log(`${Object.keys(ownBefore).length} files under ${OWN_FOLDER}, ${ownJson} of them .json`);
			ctx.expect(ownJson > 0, true, `${OWN_FOLDER} has .json files the command could have taken`);

			const came = await convertIn(ctx, CONVERT.folder, [...CONVERT.before, ...CONVERT.after].map(([path]) => path), MADE.id);
			ctx.expect(came.stopped, undefined, 'the command ran in the folder of the check');
			ctx.expect(await ctx.evaluate('app.plugins.plugins.sheetsmith.compendiums.folder'), OWN_FOLDER, 'the setting is put back');
			ctx.expect(own(), ownBefore, `every file under ${OWN_FOLDER} is there, byte-identical`);
			expectBytes(savedSettings(ctx).bytes ?? Buffer.alloc(0), settingsBefore, 'and no setting was saved');

			ctx.expect(came.said, CONVERT.said, 'the notice says what became of each file');
			ctx.expect(Object.keys(manifest(join(ctx.vault, CONVERT.folder))).sort(), CONVERT.after.map(([path]) => path.slice(CONVERT.folder.length + 1)).sort(), 'two files have the new ending, and three are as they were');
			for (const [path, bytes] of CONVERT.after) expectBytes(noteBytes(ctx, path), bytes, `${path} is byte-identical`);
			const source = `From ${ENTRY} (Homebrew)`;
			ctx.expect([came.before, came.after], [{ file: 'system.json', source }, { file: 'system.sheetbook', source }], "the character's entry finds its book before and after");
			await toSheet(ctx);
			await until(async () => {
				await ctx.evaluate(`(() => { const el = ${ACTIVE}.view.containerEl.querySelector('.sheetsmith-record-disclosure'); if (el.getAttribute('aria-expanded') === 'true') el.click(); return true; })()`);
				return (await sourceOf(ctx, 'Spells', 0)) === untied;
			}, OPEN_BOUND_MS, "The sheet still reads the check's folder.");
		},
	},
];

export const checks = steps.map(({ name, run }) => ({
	name,
	async run(ctx) {
		await staged(ctx, [], async () => {
			for (const folder of [MADE.folder, MADE.copy, MADE.backup, CONVERT.folder]) {
				if (existsSync(join(ctx.vault, folder))) throw new Error(`${folder} is in the vault already, and these checks make it. Move it away first.`);
			}
			try {
				await run(ctx);
			} finally {
				await takeAway(ctx);
			}
			for (const path of fixtures) expectBytes(noteBytes(ctx, path), BUILT[path], `${path === LAYOUT ? 'the layout' : "the character's note"} is byte-identical`);
		});
	},
}));
