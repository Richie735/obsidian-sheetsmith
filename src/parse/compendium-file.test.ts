import { describe, expect, it } from 'vitest';
import {
	addedTo,
	asSheetbook,
	CopySide,
	inPathOrder,
	isCompendiumFile,
	inBookOrder,
	isNumberedCopy,
	isRenamedCopy,
	isSystemCopy,
	isSheetbook,
	isSystemFile,
	leftOutSaid,
	nameKey,
	namesOf,
	sameName,
	withoutEnding,
} from './compendium-file';

const self = (path: string): string => path;

describe('a name', () => {
	it.each([
		['core-rules.sheetbook', 'core-rules.json', true],
		['core-rules.SheetBook', 'Core-Rules.JSON', true],
		['homebrew/x.json', 'Homebrew/X.sheetbook', true],
		// One accent, composed and not.
		['caf\u00e9.json', 'cafe\u0301.sheetbook', true],
		['homebrew/x.json', 'x.json', false],
		['homebrew/x.json', 'imported/x.sheetbook', false],
		['x.json', 'x.json.json', false],
		['x.sheetbook', 'x', true],
		['x.md', 'x.json', false],
	])('of %s and %s is the same: %s', (one, other, same) => {
		expect(sameName(one, other)).toBe(same);
		expect(nameKey(one) === nameKey(other)).toBe(same);
	});

	it('is none for no path, which is the same only as no path', () => {
		expect([sameName(null, null), sameName(null, 'x.json'), sameName('x.json', null)]).toEqual([true, false, false]);
	});

	it('loses its ending and nothing else', () => {
		expect(['a/b.c.JSON', 'a.sheetbook', 'a.md', 'json'].map(withoutEnding)).toEqual(['a/b.c', 'a', 'a.md', 'json']);
		expect(['a/b.json', 'A/b.JSON', 'b.sheetbook'].map(asSheetbook)).toEqual(['a/b.sheetbook', 'A/b.sheetbook', 'b.sheetbook']);
	});

	it('is one a compendium may hold by its ending, in any letter case', () => {
		expect(['a.json', 'a.JSON', 'a.sheetbook', 'a.SheetBook', 'a.sheetsmith', 'a.md', 'sheetbook'].map(isCompendiumFile)).toEqual([true, true, true, true, false, false, false]);
		expect(['a.json', 'a.SHEETBOOK'].map(isSheetbook)).toEqual([false, true]);
	});

	it('is the game\'s own at the top of its folder alone', () => {
		expect(['system.json', 'System.Sheetbook', 'homebrew/system.json', 'system 1.json', 'systems.json'].map(isSystemFile)).toEqual([true, true, false, false, false]);
	});
});

describe('which of two files of one name is used', () => {
	it.each([
		['core-rules.json', 'core-rules.sheetbook', 'core-rules.sheetbook'],
		['Core-Rules.JSON', 'core-rules.SHEETBOOK', 'core-rules.SHEETBOOK'],
		['CORE-RULES.json', 'core-rules.Sheetbook', 'core-rules.Sheetbook'],
		// A disk that does not fold case may hold these two.
		['core-rules.json', 'Core-rules.json', 'Core-rules.json'],
	])('of %s and %s is %s', (one, other, used) => {
		for (const files of [[one, other], [other, one]]) {
			const names = namesOf(files, self);
			expect(names.used).toEqual([used]);
			expect(names.leftOut).toEqual([{ file: used === one ? other : one, by: used }]);
		}
	});

	it('is both where they are in different folders', () => {
		const files = ['core-rules.sheetbook', 'homebrew/core-rules.json'];
		expect(namesOf(files, self)).toEqual({ used: files, leftOut: [] });
	});

	it('is said with what to do, and how to see a hidden one', () => {
		expect(leftOutSaid('core-rules.json', 'core-rules.sheetbook')).toBe(
			'It is left out, because core-rules.sheetbook has the same name and is used instead. Delete the one you do not want, or rename this one if it is a different book. ' +
			'To see it in the file explorer, turn on Show all file types under Settings\u00a0→ Files\u00a0and\u00a0links.',
		);
		expect(leftOutSaid('system.json', 'system.sheetbook')).toBe(
			'It is left out, because system.sheetbook has the same name and is used instead. Delete the one you do not want. ' +
			'To see it in the file explorer, turn on Show all file types under Settings\u00a0→ Files\u00a0and\u00a0links.',
		);
		expect(leftOutSaid('X.sheetbook', 'x.sheetbook')).not.toContain('Show all file types');
	});
});

describe('the order', () => {
	const ENDINGS = ['json', 'sheetbook'];
	it.each(['x 1', 'x 1 1', 'x 10', 'X 1', 'x-more', 'x.1'])('has x before %s, whichever endings the two have', (copy) => {
		for (const [one, other] of ENDINGS.flatMap((first) => ENDINGS.map((second) => [first, second]))) {
			const files = [`homebrew/${copy}.${other}`, `homebrew/x.${one}`];
			expect(inPathOrder(files, self)).toEqual([`homebrew/x.${one}`, `homebrew/${copy}.${other}`]);
			// The same for a folder that was copied, and one file more.
			expect(inPathOrder([`${copy}/a.${other}`, `x/z.${one}`], self)).toEqual([`x/z.${one}`, `${copy}/a.${other}`]);
		}
	});

	it('is folder by folder, the shorter first, and the same however they come', () => {
		const files = ['a.json', 'a/b.json', 'a/b/c.json', 'a 1/b.json', 'B.sheetbook', 'b.json', 'c.json'];
		expect(inPathOrder([...files].reverse(), self)).toEqual(files);
		expect(inPathOrder(files, self)).toEqual(files);
	});
});

describe('what was added to a name', () => {
	it.each([
		['homebrew/my-table 1.sheetbook', 'homebrew/my-table.json', 'number'],
		['homebrew/My-Table 1.json', 'homebrew/my-table.sheetbook', 'number'],
		['my-table 1 1.json', 'my-table.json', 'number'],
		['my-table 1 1.json', 'my-table 1.json', 'number'],
		['homebrew 1 2/my-table 3 4.json', 'homebrew/my-table.json', 'number'],
		['my-table10.json', 'my-table.json', 'words'],
		['my-table  1.json', 'my-table.json', 'words'],
		['my-table 10.json', 'my-table 1.json', 'words'],
		['my-table 1 .json', 'my-table.json', 'words'],
		['homebrew 1/my-table-more.json', 'homebrew/my-table.json', 'words'],
		['homebrew 1/my-table.json', 'homebrew/my-table.json', 'number'],
		['homebrew 1/my-table 2.json', 'homebrew/my-table.json', 'number'],
		['my-table-more.json', 'my-table.json', 'words'],
		['my-table copy.json', 'my-table.json', 'words'],
		['my-table.json', 'my-table.json', null],
		['my-table.sheetbook', 'my-table.json', null],
		['my-table.json', 'my-table 1.json', null],
		['backup/my-table.json', 'my-table.json', null],
		['backup/my-table.json', 'homebrew/my-table.json', null],
		['1 my-table.json', 'my-table.json', null],
	])('%s, of %s: %s', (path, other, added) => {
		expect(addedTo(path, other)).toBe(added);
	});
});

describe('a copy', () => {
	const side = (file: string, ids: readonly string[], more: Partial<CopySide> = {}): CopySide => ({ file, book: 'mine', ids, count: ids.length, ...more });
	const original = side('mine.sheetbook', ['a', 'b', 'c', 'd', 'e', 'f']);

	it.each<[string, CopySide, boolean]>([
		['all of it', side('mine 1.json', ['a', 'b', 'c', 'd', 'e', 'f']), true],
		['nothing of it', side('mine 1.json', ['x', 'y', 'z']), true],
		['no entries', side('mine 1.json', []), true],
		['the book in another case', side('mine 1.json', ['a'], { book: 'MINE' }), true],
		['another book', side('mine 1.json', ['a', 'b', 'c'], { book: 'other' }), false],
		['words added', side('mine-more.json', ['a', 'b', 'c']), false],
	])('is one by the number after its name, holding %s', (_, one, is) => {
		expect(isNumberedCopy(one, original)).toBe(is);
		expect(isNumberedCopy(original, one)).toBe(false);
	});

	it.each<[string, CopySide, boolean]>([
		['three', side('mine-more.json', ['a', 'b', 'c', 'x', 'y', 'z']), true],
		['three, their ids in another case', side('mine-more.json', ['A', 'B', 'C']), true],
		['three and under half', side('mine-more.json', ['a', 'b', 'c', 'x', 'y', 'z', 'w']), false],
		['three, and entries with no id that make them under half', side('mine-more.json', ['a', 'b', 'c'], { count: 7 }), false],
		['two of two', side('mine-more.json', ['a', 'b']), false],
		['none', side('mine-more.json', []), false],
		['three, under a name of its own', side('backup.json', ['a', 'b', 'c']), true],
		['three, in another folder', side('old/backup.json', ['a', 'b', 'c']), true],
		['two of two, under a name of its own', side('backup.json', ['a', 'b']), false],
		['three, in a file named for the book too', side('old/mine.json', ['a', 'b', 'c']), false],
		['three, of another book', side('backup.json', ['a', 'b', 'c'], { book: 'other' }), false],
	])('is one by what it holds of the other: %s', (_, one, is) => {
		expect(isRenamedCopy(one, original)).toBe(is);
	});

	it('is one by what it holds where its own name says it is one, whatever the other is called', () => {
		const table = side('table.sheetbook', ['a', 'b', 'c', 'd']);
		for (const name of ['mine 1.json', 'mine 1 1.json', 'old/mine 3.json', 'mine 1-old.json']) {
			expect(isRenamedCopy(side(name, ['a', 'b', 'c', 'x', 'y', 'z']), table)).toBe(true);
			expect(isRenamedCopy(side(name, ['a', 'b', 'x', 'y']), table)).toBe(false);
			expect(isRenamedCopy(table, side(name, ['a', 'b', 'c', 'd']))).toBe(false);
		}
		expect(isRenamedCopy(side('mine 2.json', ['a', 'b', 'c']), side('mine 1.json', ['a', 'b', 'c']))).toBe(false);
		// The one named for the book is the original, though its name goes on from the other's.
		expect(isRenamedCopy(side('mine.json', ['a', 'b', 'c']), side('mi.json', ['a', 'b', 'c']))).toBe(false);
	});

	it('is none by what it holds where neither name says which is the other', () => {
		expect(isRenamedCopy(side('backup.json', ['a', 'b', 'c']), side('spells.json', ['a', 'b', 'c']))).toBe(false);
	});

	it('of the game\'s own file is known by its name', () => {
		expect(['system 1.json', 'System 1 2.sheetbook'].map(isSystemCopy)).toEqual([true, true]);
		expect(['system.json', 'system-1.json', 'systems 1.json', 'old/system 1.json'].map(isSystemCopy)).toEqual([false, false, false, false]);
	});
});

describe('the order a game\'s files are read in', () => {
	const read = (files: readonly (readonly [string, string | null])[]): string[] => inBookOrder(files, ([path]) => path, ([, book]) => book).map(([path]) => path);

	it('has the file named for a book before the others of it, which stay by path', () => {
		expect(read([['spells.json', 'core'], ['a/x.json', 'core'], ['homebrew/CORE.sheetbook', 'Core']])).toEqual(['homebrew/CORE.sheetbook', 'a/x.json', 'spells.json']);
	});

	it('has those named as a copy of that file after the others, whose original may have another name', () => {
		const copies = ['homebrew/mine 1.json', 'homebrew/mine 1 1.json', 'homebrew/mine 1-old.json', 'homebrew/Mine 12.json'];
		expect(read([...copies, 'homebrew/table.json', 'z.json', 'homebrew/mine 2nd.json', 'homebrew/mine-2.json', 'homebrew/mine10.json'].map((path) => [path, 'mine']))).toEqual([
			'homebrew/mine 2nd.json', 'homebrew/mine-2.json', 'homebrew/mine10.json', 'homebrew/table.json', 'z.json', ...copies,
		]);
		expect(read([['homebrew/mine 1.json', 'other'], ['homebrew/table.json', 'other']])).toEqual(['homebrew/mine 1.json', 'homebrew/table.json']);
	});

	it('moves no other book\'s, and none that says no book', () => {
		expect(read([['a.json', 'mine'], ['b.json', null], ['c.json', 'other'], ['d.json', 'mine'], ['mine.json', 'mine'], ['z.json', 'other']])).toEqual([
			'mine.json', 'b.json', 'c.json', 'a.json', 'd.json', 'z.json',
		]);
	});

	it('is by path among several of that name', () => {
		expect(read([['homebrew 1/mine.json', 'mine'], ['backup.json', 'mine'], ['homebrew/mine.json', 'mine']])).toEqual(['homebrew/mine.json', 'homebrew 1/mine.json', 'backup.json']);
	});
});
