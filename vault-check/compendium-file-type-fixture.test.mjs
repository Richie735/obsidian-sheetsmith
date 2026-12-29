/*
 * The file type check's fixture, without the app: that it holds no compendium, and
 * that the plugin reads what the check writes as the check expects.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { convertJsonCompendiums } from '../src/compendium-conversion';
import { bookIdFor, bookNameFor } from '../src/parse/import-names';
import { readChosen } from '../src/parse/import-file';
import { entryTitle, readBook } from '../src/parse/compendium';
import { parseLayout } from '../src/parse/layout';
import { App, Notice } from '../src/test/obsidian-stub';
import { fakePlugin } from '../src/test/plugin';
import { BY_HAND, CONVERT, FIRST, fixtureFiles, IMPORTED, LAYOUT, LINKS, LINKS_TEXT, MADE, MORE_SPELLS, NEXT, NOTE, OWN_FOLDER } from './compendium-file-type-fixture.mjs';

const files = fixtureFiles();
beforeEach(() => {
	Notice.messages = [];
});

const listOf = (bytes) => {
	const read = readChosen(IMPORTED, bytes, 'Sheetsmith compendiums');
	expect(read.ok).toBe(true);
	expect(read.file.lists.lists).toHaveLength(1);
	return read.file.lists.lists[0];
};

describe('the file type fixture', () => {
	it('is a character and its layout, and no file of a compendium', () => {
		expect(Object.keys(files)).toEqual([LAYOUT, NOTE]);
		const layout = parseLayout(files[LAYOUT]);
		expect(layout.compendium.system).toBe(MADE.id);
		expect(files[NOTE].startsWith(`---\nsheet-layout: ${layout.name}\n---\n`)).toBe(true);
	});

	it('has a layout filled from the one field the check makes', () => {
		const layout = parseLayout(files[LAYOUT]);
		const spells = layout.components.find(({ type }) => type === 'record-set');
		expect(spells.fields.map(({ from }) => from)).toEqual(['range']);
		expect(files[NOTE]).toContain('Compendium entry: homebrew/paper-lantern');
	});

	it('writes a book by hand that is read where it is put', () => {
		expect(JSON.parse(BY_HAND).book.id).toBe('by-hand');
		// Already a compendium file, so an import of it is refused.
		expect(readChosen('by-hand.json', Buffer.from(BY_HAND), 'Sheetsmith compendiums').ok).toBe(false);
	});

	it('imports a list into the book the check looks for, and a newer copy of it', () => {
		const [first, next] = [listOf(FIRST), listOf(NEXT)];
		const name = bookNameFor(IMPORTED, first.at, false);
		expect(name).toBe('Sparks');
		expect(MADE.imported.endsWith(`/imported/${bookIdFor(name)}.sheetbook`)).toBe(true);
		const values = (list) => list.items.map(({ value }) => value);
		expect(values(first).filter((value, at) => JSON.stringify(value) !== JSON.stringify(values(next)[at]))).toHaveLength(1);
	});

	it('gives the book enough spells for a copy of it to be told by what it holds', () => {
		const made = { book: { id: 'homebrew', name: 'Homebrew' }, entries: [{ id: 'paper-lantern', kind: 'spell', name: 'Paper lantern', fields: {} }, ...MORE_SPELLS] };
		const read = readBook(JSON.stringify(made), 'homebrew/homebrew.sheetbook');
		expect([read.ok, read.entries.length, read.problems]).toEqual([true, 5, []]);
	});

	it('has the plugin convert the files of its own folder as the check expects', async () => {
		const app = new App();
		for (const [path, bytes] of CONVERT.before) await app.vault.create(path, bytes.toString('utf8'));
		const plugin = fakePlugin(app);
		plugin.settings.compendiumFolder = CONVERT.folder;
		await convertJsonCompendiums(plugin);
		expect(Notice.messages).toEqual([CONVERT.said]);
		expect(app.vault.getFiles().map(({ path }) => [path, app.vault.rawContent(path)]).sort()).toEqual(CONVERT.after.map(([path, bytes]) => [path, bytes.toString('utf8')]).sort());
		const system = await plugin.compendiums.open(MADE.id);
		expect([system.file, system.problems.length]).toEqual(['system.sheetbook', 2]);
		expect(entryTitle(system.byTie.get('homebrew/paper-lantern'))).toBe('Paper lantern (Homebrew)');
	});

	it('keeps the folder it converts out of the vault\'s own compendiums, with every file of it in a folder it takes away', () => {
		expect(OWN_FOLDER).toBe(fakePlugin(new App()).settings.compendiumFolder);
		expect(`${CONVERT.folder}/`.startsWith(`${OWN_FOLDER}/`)).toBe(false);
		for (const [path] of [...CONVERT.before, ...CONVERT.after]) {
			expect(CONVERT.folders).toContain(path.slice(0, path.lastIndexOf('/')));
			expect(path in files).toBe(false);
		}
	});

	it('keeps every place a file goes inside the game, its two copies or one note', () => {
		const places = Object.values(MADE).flatMap((value) => (Array.isArray(value) ? value : typeof value === 'string' && value.includes('/') ? [value] : []));
		expect(places.every((path) => path.startsWith(MADE.folder) || path === MADE.backup || path.startsWith(`${MADE.backup}/`))).toBe(true);
		expect(LINKS_TEXT).toContain(MADE.book);
		expect(LINKS in files).toBe(false);
	});
});
