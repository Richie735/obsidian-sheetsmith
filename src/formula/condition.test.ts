import { describe, expect, it } from 'vitest';
import { readCondition } from './condition';

/*
 * What a modifier's condition comes to (`docs/features/field-change-conditions.md`, 1).
 */

describe('which words read as off', () => {
	/** What a condition on one name comes to, with that name holding each value. */
	const reads = (value: number | string | boolean, when = 'x'): string =>
		readCondition(when, (name) => (name === 'x' ? value : undefined), {}).kind;

	it.each([false, 0, '', '  ', 'no', 'No', ' NO ', 'false', 'FALSE', 'False'])('%j is off', (value) => {
		expect(reads(value)).toBe('off');
	});

	// The text 0 is a word in a text column. A number column's 0 is a number.
	it.each([true, 1, -1, 'yes', 'off', '0', 'none'])('%j is on', (value) => {
		expect(reads(value)).toBe('holds');
	});

	it.each([
		['x && 1', 'no', 'off'],
		['1 && x', 'no', 'off'],
		['x || 1', 'no', 'holds'],
		['!x', 'no', 'holds'],
		['!(x)', 3, 'off'],
		['(x && (2))', 3, 'holds'],
		['!!x', 0, 'off'],
	])('%s at the outside, with x %j, is %s', (when, value, kind) => {
		expect(reads(value, when)).toBe(kind);
	});

	it('stays strict inside if(), so a number there is not a yes', () => {
		expect(reads(3, 'if(x, 1, 0)')).toBe('unreadable');
	});

	it('stops at the first side of && that is off', () => {
		expect(reads('no', 'x && nowhere')).toBe('off');
	});
});
