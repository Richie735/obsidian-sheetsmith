import { describe, expect, it } from 'vitest';
import { EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { bytesOf, SPELLS, textOf, TREE } from '../test/import-example';
import { makeEntries } from './import-entries';
import { ChosenRead, notRead, readChosen, tooLarge } from './import-file';
import { filledFields, matchNew } from './import-match';
import { rowsOf } from './import-rows';

const read = (text: string, name = 'a.json'): ChosenRead => readChosen(name, bytesOf(text), 'Sheetsmith compendiums');
const said = (text: string, name?: string): string => {
	const chosen = read(text, name);
	if (chosen.ok) throw new Error('it was read');
	return chosen.said;
};

describe('readChosen', () => {
	it('reads a file with a byte order mark or without, and its numbers as they are spelled', () => {
		for (const mark of ['', '\ufeff']) {
			const chosen = read(mark + textOf(SPELLS));
			expect(chosen.ok && chosen.file.lists.lists[0]?.items[1]?.spelled).toEqual({ price: '2.50' });
		}
	});

	it('refuses what is not JSON, with the line', () => {
		expect(said('[\n{"name": "A",\n}]')).toBe('a.json is not valid JSON at line 3. Ask whoever made it for another copy, or fix it there.');
	});

	it('refuses what is not UTF-8, with the line', () => {
		const chosen = readChosen('a.json', Uint8Array.of(0x5b, 0x0a, 0x22, 0xe9, 0x22, 0x5d), 'X');
		expect(chosen).toEqual({ ok: false, said: 'a.json is not saved as UTF-8 text (line 2). Save it as UTF-8 in a text editor, then choose it again.' });
	});

	it('refuses an empty file, and one that is too large', () => {
		expect(said(' \n')).toBe('a.json is empty. Choose another file.');
		expect(said('\ufeff')).toBe('a.json is empty. Choose another file.');
		expect(tooLarge('a.json', 80 * 1024 * 1024)).toBe('a.json is 80 MB. Sheetsmith can import up to 50 MB.');
		expect(tooLarge('a.json', 50 * 1024 * 1024)).toBeNull();
	});

	it('refuses one that is a book or a game already', () => {
		const ours = 'a.json is already a Sheetsmith file. Put it in its game\'s folder in "Sheetsmith compendiums", and it is read as it is.';
		expect(said(JSON.stringify(MY_TABLE))).toBe(ours);
		expect(said(JSON.stringify(EMBERFALL_SYSTEM))).toBe(ours);
	});

	it('refuses a .sheetbook by its ending, whole or broken, before it is read', () => {
		const ours = (name: string): string => `${name} is already a Sheetsmith file. Put it in its game's folder in "Sheetsmith compendiums", and it is read as it is.`;
		for (const name of ['core-rules.sheetbook', 'Core-Rules.SheetBook']) {
			for (const text of [JSON.stringify(MY_TABLE), '{', '', textOf(SPELLS)]) expect(said(text, name)).toBe(ours(name));
			expect(notRead(name, 80 * 1024 * 1024, 'Sheetsmith compendiums')).toBe(ours(name));
		}
		expect(notRead('spells.json', 10, 'Sheetsmith compendiums')).toBeNull();
		expect(read(textOf(SPELLS), 'spells.sheetbook.json').ok).toBe(true);
	});

	it('takes a file with a key called book for what it is', () => {
		expect(read(JSON.stringify({ book: 'Emberfall', entries: SPELLS })).ok).toBe(true);
	});

	it('refuses a tree of entries, and a single one', () => {
		expect(said(textOf(TREE), 'tree.json')).toBe(
			'tree.json is not a list of entries, or keeps them in a way Sheetsmith cannot read. Sheetsmith can import a file where most of what it holds is one or more lists. Look for another file from the same source, such as one for spells or items only. Nothing was written.',
		);
		expect(said(textOf(SPELLS[0]), 'ember-lash.json')).toBe('ember-lash.json holds one entry, not a list. Sheetsmith can import a file that holds a list of them. Look for one from the same source.');
	});

	it('refuses a list a million deep, whole or broken, and never throws', () => {
		const deep = '['.repeat(1_000_000);
		expect(said(deep + ']'.repeat(1_000_000))).toContain('a.json is not a list of entries');
		expect(said(deep)).toBe('a.json is nested too deeply to be read. Look for another file from the same source.');
		const inside = read(`[{"name": "A", "level": 1, "in": ${deep}1.50${']'.repeat(1_000_000)}}]`);
		if (!inside.ok) throw new Error(inside.said);
		const [list] = inside.file.lists.lists;
		const rows = rowsOf(list?.items ?? [], ['name']);
		const filled = filledFields(rows, matchNew(rows, ['name']), null, 1);
		const made = makeEntries(list?.items ?? [], { kind: 'spell', name: ['name'], id: ['name'], filled });
		expect(made.entries.map(({ fields }) => fields)).toEqual([{ level: 1 }]);
		expect([...made.unfit.values()]).toEqual([{ count: 1, of: 1, names: ['A'] }]);
	}, 60_000);
});
