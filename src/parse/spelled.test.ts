import { describe, expect, it } from 'vitest';
import { namedOrCounted, series, spelled, tooManyToName } from './spelled';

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
