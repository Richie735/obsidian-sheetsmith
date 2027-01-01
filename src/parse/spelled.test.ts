import { describe, expect, it } from 'vitest';
import { firstFew, namedOrCounted, series, spelled, tooManyToName } from './spelled';

describe('firstFew', () => {
	it('names five, and counts what is past them', () => {
		const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
		expect([1, 2, 5, 6, 8].map((count) => firstFew(names.slice(0, count)))).toEqual([
			'a',
			'a and b',
			'a, b, c, d and e',
			'a, b, c, d, e and 1 more',
			'a, b, c, d, e and 3 more',
		]);
	});

	it('takes a bound of its own, and groups the digits of what is past it', () => {
		expect(firstFew(['a', 'b', 'c'], 3)).toBe('a, b and c');
		expect(firstFew(Array.from({ length: 1203 }, () => 'a'), 3)).toBe('a, a, a and 1,200 more');
	});
});

describe('tooManyToName', () => {
	it('names five and counts six', () => {
		expect(tooManyToName(['a', 'b', 'c', 'd', 'e'])).toBe(false);
		expect(tooManyToName(['a', 'b', 'c', 'd', 'e', 'f'])).toBe(true);
	});
});

describe('spelled', () => {
	it('quotes a series the way a sentence reads one', () => {
		expect(spelled([])).toBe('');
		expect(spelled(['a'])).toBe('"a"');
		expect(spelled(['a', 'b'])).toBe('"a" and "b"');
		expect(spelled(['a', 'b', 'c'])).toBe('"a", "b" and "c"');
	});
});

describe('series', () => {
	it('reads the same series with no quotes', () => {
		expect(series([])).toBe('');
		expect(series(['Short rest'])).toBe('Short rest');
		expect(series(['Short rest', 'Long rest'])).toBe('Short rest and Long rest');
		expect(series(['a', 'b', 'c'])).toBe('a, b and c');
	});
});

describe('namedOrCounted', () => {
	it('names every note while the list is short enough, and the first five past it', () => {
		expect(namedOrCounted('2 notes', ['A', 'B'])).toBe('2 notes: A, B');
		expect(namedOrCounted('5 notes', ['A', 'B', 'C', 'D', 'E'])).toBe('5 notes: A, B, C, D, E');
		expect(namedOrCounted('6 notes', ['A', 'B', 'C', 'D', 'E', 'F'])).toBe(
			'6 notes, among them A, B, C, D and E',
		);
	});
});
