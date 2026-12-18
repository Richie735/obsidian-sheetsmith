import { describe, expect, it } from 'vitest';
import { EntryReading, orderEntries, SortDirection, withHeldLast } from './entry-order';

/** An entry is its readings at each key, plus a name to find it by. */
interface Entry {
	name: string;
	at: (number | string | null)[];
}

const reading = (value: number | string | null | undefined): EntryReading =>
	value === null || value === undefined ? null : { value };

const order = (entries: Entry[], directions: SortDirection[]): string[] =>
	orderEntries(entries, directions, (entry, key) => reading(entry.at[key]), 'en').map(
		(entry) => entry.name,
	);

const entry = (name: string, ...at: (number | string | null)[]): Entry => ({ name, at });

/** A seeded shuffle, so a failure reproduces. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
	const out = [...items];
	let state = seed;
	for (let i = out.length - 1; i > 0; i--) {
		state = (state * 1103515245 + 12345) % 2147483648;
		const j = state % (i + 1);
		[out[i], out[j]] = [out[j] as T, out[i] as T];
	}
	return out;
}

describe('orderEntries', () => {
	it('returns the entries as they came where there are no keys', () => {
		expect(order([entry('b', 2), entry('a', 1)], [])).toEqual(['b', 'a']);
	});

	it('applies keys in precedence, each with its own direction', () => {
		const spells = [
			entry('Shield', 1, 'Shield'),
			entry('Fireball', 3, 'Fireball'),
			entry('Light', 0, 'Light'),
			entry('Magic Missile', 1, 'Magic Missile'),
		];
		expect(order(spells, ['asc', 'asc'])).toEqual([
			'Light',
			'Magic Missile',
			'Shield',
			'Fireball',
		]);
		expect(order(spells, ['desc', 'desc'])).toEqual([
			'Fireball',
			'Shield',
			'Magic Missile',
			'Light',
		]);
		expect(order(spells, ['asc', 'desc'])).toEqual([
			'Light',
			'Shield',
			'Magic Missile',
			'Fireball',
		]);
	});

	it('sorts Level 2 before Level 10 under en', () => {
		expect(order([entry('ten', 'Level 10'), entry('two', 'Level 2')], ['asc'])).toEqual([
			'two',
			'ten',
		]);
	});

	it('puts an entry with no value after every value, in both directions', () => {
		const rows = [entry('blank', null), entry('one', 1), entry('three', 3)];
		expect(order(rows, ['asc'])).toEqual(['one', 'three', 'blank']);
		expect(order(rows, ['desc'])).toEqual(['three', 'one', 'blank']);
	});

	it('orders the entries with no value among themselves by the later keys', () => {
		const rows = [
			entry('z', null, 'z'),
			entry('one', 1, 'q'),
			entry('a', null, 'a'),
		];
		expect(order(rows, ['desc', 'asc'])).toEqual(['one', 'a', 'z']);
		expect(order(rows, ['asc', 'desc'])).toEqual(['one', 'z', 'a']);
	});

	it('keeps the unsorted order between 05 and 5, and two collator-equal names, across shuffles', () => {
		const base = [
			entry('Arrows 05', 'Arrows 05'),
			entry('Arrows 5', 'Arrows 5'),
			// One name spelled composed and decomposed: canonically equivalent, so the
			// collator calls them equal.
			entry('Café composed', 'Caf\u00e9'),
			entry('Café decomposed', 'Cafe\u0301'),
			entry('Rope', 'Rope'),
		];
		for (let seed = 1; seed <= 50; seed++) {
			const input = shuffled(base, seed);
			const position = (name: string) => input.findIndex((one) => one.name === name);
			const result = order(input, ['asc']);
			// The two pairs a collator calls equal keep whichever order the input
			// gave them, so the order is a function of the input and not of the
			// engine's sort.
			for (const [first, second] of [
				['Arrows 05', 'Arrows 5'],
				['Café composed', 'Café decomposed'],
			] as const) {
				const earlier = position(first) < position(second) ? first : second;
				const later = earlier === first ? second : first;
				expect(result.indexOf(earlier)).toBeLessThan(result.indexOf(later));
			}
			expect(result.indexOf('Rope')).toBe(4);
			// And the result is the same every time it is asked.
			expect(order(input, ['asc'])).toEqual(result);
		}
	});

	it('puts a number before a text where one key somehow holds both', () => {
		expect(order([entry('word', 'L'), entry('num', 2)], ['asc'])).toEqual(['num', 'word']);
	});
});

describe('withHeldLast', () => {
	it('moves the held entry to the end, keeping the rest in order', () => {
		expect(withHeldLast(['a', 'b', 'c', 'd'], (one) => one === 'b')).toEqual(['a', 'c', 'd', 'b']);
	});

	it('leaves the order as it was where nothing is held', () => {
		expect(withHeldLast(['a', 'b'], () => false)).toEqual(['a', 'b']);
	});
});
