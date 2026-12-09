import { describe, expect, it } from 'vitest';
import { spliceText } from './text-splice';

describe('the splice', () => {
	it('returns its input byte for byte with no edits', () => {
		const text = 'a [[b]] c\r\n';
		expect(spliceText(text, [])).toBe(text);
	});

	it('applies edits from the last offset to the first, whatever order they come in', () => {
		const text = 'see [[a]] and [[b]].';
		const edits = [
			{ start: 4, end: 9, replacement: '[[x/a|a]]' },
			{ start: 14, end: 19, replacement: '[[longer/path/b]]' },
		];
		const expected = 'see [[x/a|a]] and [[longer/path/b]].';
		expect(spliceText(text, edits)).toBe(expected);
		expect(spliceText(text, [...edits].reverse())).toBe(expected);
	});
});
