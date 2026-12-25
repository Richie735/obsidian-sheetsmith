import { describe, expect, it } from 'vitest';
import { answersSearch, folded, PAGE, problemsSummary, searchWords } from './compendium-list';

/** Whether a search as typed finds a name as written. */
const finds = (search: string, name: string): boolean => answersSearch(folded(name), searchWords(search));

describe('the search rule', () => {
	it('finds every word, in any order, whatever the case', () => {
		expect(finds('WAY tide', 'Tide step, the long way')).toBe(true);
		expect(finds('tide bell', 'Tide step, the long way')).toBe(false);
	});

	it('folds an accent, composed or not', () => {
		expect(finds('eclat', 'Éclat')).toBe(true);
		expect(finds('éclat', 'E\u0301clat')).toBe(true);
	});

	it('leaves everything where nothing is asked', () => {
		expect(finds('  ', 'Salt oath')).toBe(true);
	});
});

it('pages a hundred rows at a time', () => {
	expect(PAGE).toBe(100);
});

it('counts problems', () => {
	expect(problemsSummary(1)).toBe('1 problem in this compendium');
	expect(problemsSummary(2)).toBe('2 problems in this compendium');
});
