import { describe, expect, it } from 'vitest';
import { SortColumn, sortSentence, validSortKeys } from './sort-control';

/*
 * The words a sort is said in, by what each column holds, in both directions
 * (`docs/features/sorted-entries.md` D2, D8), and which stored keys a component
 * draws by. The panel draws the same words as its direction options: the Table
 * suite's "words each column's directions" case reads them for a name, a number
 * and a toggle, in order, and the direction a changed column starts at. The
 * sentence is the one place every branch can be read at once.
 */

const NAME: SortColumn = { by: '', label: 'Name' };
const WEIGHT: SortColumn = { by: 'Weight', label: 'Weight', field: { type: 'number' } };
const WORN: SortColumn = { by: 'Worn', label: 'Worn', field: { type: 'toggle' } };
const LOAD: SortColumn = { by: 'Load', label: 'Load', field: { type: 'level', levels: ['Light', 'Normal', 'Heavy'] } };
/** A level whose end levels have no name: its words fall back to a number's. */
const RANK: SortColumn = { by: 'Rank', label: 'Rank', field: { type: 'level', levels: ['', 'Trained', ''] } };
/** A level counted by `max`, with no names at all. */
const STEP: SortColumn = { by: 'Step', label: 'Step', field: { type: 'level', max: 3 } };
const COLUMNS = [NAME, WEIGHT, WORN, LOAD, RANK, STEP];

const said = (by: string, dir: 'asc' | 'desc'): string => sortSentence([{ by, dir }], COLUMNS);

describe('sortSentence', () => {
	it.each([
		['', 'asc', 'Sorted by Name, A to Z'],
		['', 'desc', 'Sorted by Name, Z to A'],
		['Weight', 'asc', 'Sorted by Weight, low to high'],
		['Weight', 'desc', 'Sorted by Weight, high to low'],
		['Worn', 'asc', 'Sorted by Worn, off first'],
		['Worn', 'desc', 'Sorted by Worn, on first'],
		['Load', 'asc', 'Sorted by Load, Light to Heavy'],
		['Load', 'desc', 'Sorted by Load, Heavy to Light'],
		['Rank', 'asc', 'Sorted by Rank, low to high'],
		['Rank', 'desc', 'Sorted by Rank, high to low'],
		['Step', 'asc', 'Sorted by Step, low to high'],
		['Step', 'desc', 'Sorted by Step, high to low'],
	] as const)('says %s %s as "%s"', (by, dir, sentence) => {
		expect(said(by, dir)).toBe(sentence);
	});

	it('joins the keys with "then by", in precedence', () => {
		expect(
			sortSentence(
				[
					{ by: 'Worn', dir: 'desc' },
					{ by: 'Weight', dir: 'desc' },
					{ by: '', dir: 'asc' },
				],
				COLUMNS,
			),
		).toBe('Sorted by Worn, on first, then by Weight, high to low, then by Name, A to Z');
	});

	it('is empty where nothing is sorted', () => {
		expect(sortSentence([], COLUMNS)).toBe('');
	});
});

describe('validSortKeys', () => {
	it('keeps the stored keys naming a column this component offers, in their order', () => {
		expect(
			validSortKeys(
				[
					{ by: 'Gone', dir: 'asc' },
					{ by: 'Weight', dir: 'desc' },
					{ by: '', dir: 'asc' },
				],
				[NAME, WEIGHT],
			),
		).toEqual([
			{ by: 'Weight', dir: 'desc' },
			{ by: '', dir: 'asc' },
		]);
	});

	it('draws nothing from no keys', () => {
		expect(validSortKeys(undefined, COLUMNS)).toEqual([]);
	});
});
