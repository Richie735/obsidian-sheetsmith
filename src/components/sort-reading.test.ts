import { describe, expect, it } from 'vitest';
import { computedReading, isSortable, storedReading, textReading } from './sort-reading';

/*
 * What a cell or a field is worth to a sort, driven directly: a policy two
 * components share, so a test of its own on `typed-value.test.ts`'s argument
 * (`docs/PATTERNS.md` §10's default rule).
 */

describe('storedReading', () => {
	const number = { type: 'number' as const };

	it('reads a blank number as 0 and anything Number() accepts as that number', () => {
		expect(storedReading(number, '')).toEqual({ value: 0 });
		expect(storedReading(number, undefined)).toEqual({ value: 0 });
		expect(storedReading(number, '05')).toEqual({ value: 5 });
		expect(storedReading(number, '5e0')).toEqual({ value: 5 });
		expect(storedReading(number, '0x10')).toEqual({ value: 16 });
		expect(storedReading(number, '-2.5')).toEqual({ value: -2.5 });
	});

	it('gives a number cell holding text that is not a number no value', () => {
		expect(storedReading(number, 'L')).toBeNull();
		expect(storedReading(number, '—')).toBeNull();
		expect(storedReading(number, 'heavy')).toBeNull();
	});

	it('reads a level as its index held to the list, and a blank as the first level', () => {
		const level = { type: 'level' as const, levels: ['Untrained', 'Proficient', 'Expertise'] };
		expect(storedReading(level, '1')).toEqual({ value: 1 });
		expect(storedReading(level, '')).toEqual({ value: 0 });
		expect(storedReading(level, '9')).toEqual({ value: 2 });
		expect(storedReading(level, '-3')).toEqual({ value: 0 });
	});

	it('reads a toggle as on or off', () => {
		const toggle = { type: 'toggle' as const };
		expect(storedReading(toggle, 'yes')).toEqual({ value: 1 });
		expect(storedReading(toggle, 'x')).toEqual({ value: 1 });
		expect(storedReading(toggle, 'no')).toEqual({ value: 0 });
		expect(storedReading(toggle, '')).toEqual({ value: 0 });
	});

	it('reads a text cell as its displayed text, and an empty one as no value', () => {
		expect(storedReading({ type: 'text' }, '[[Rope|Hempen rope]]')).toEqual({
			value: 'Hempen rope',
		});
		expect(storedReading({}, '  Dagger ')).toEqual({ value: 'Dagger' });
		expect(storedReading({ type: 'text' }, '   ')).toBeNull();
	});

	it('reads nothing from a computed or a modifier field, which store nothing a sort reads', () => {
		expect(storedReading({ type: 'computed' }, '3')).toBeNull();
		expect(storedReading({ type: 'modifier' }, 'Ring')).toBeNull();
	});
});

describe('textReading', () => {
	it('reads a name by what its link displays, its alias first', () => {
		expect(textReading('[[Rope|Hempen rope]]')).toEqual({ value: 'Hempen rope' });
		expect(textReading('[[Counterspell]]')).toEqual({ value: 'Counterspell' });
		expect(textReading('')).toBeNull();
	});
});

describe('computedReading', () => {
	it('reads the number it resolved to, a boolean as 1 or 0, and ? as no value', () => {
		expect(computedReading(7)).toEqual({ value: 7 });
		expect(computedReading(true)).toEqual({ value: 1 });
		expect(computedReading(false)).toEqual({ value: 0 });
		expect(computedReading(null)).toBeNull();
		expect(computedReading(undefined)).toBeNull();
	});
});

describe('isSortable', () => {
	it('offers every type but a modifier column', () => {
		for (const type of ['text', 'number', 'level', 'toggle', 'computed'] as const) {
			expect(isSortable({ type })).toBe(true);
		}
		expect(isSortable({})).toBe(true);
		expect(isSortable({ type: 'modifier' })).toBe(false);
	});
});
