import { describe, expect, it } from 'vitest';
import { spliceText } from './text-splice';

describe('the splice', () => {
	it('returns its input byte for byte with no edits', () => {
		const text = 'a [[b]] c\r\n';
		expect(spliceText(text, [])).toBe(text);
	});

	it('applies edits by their first offsets, whatever order they come in', () => {
		const text = 'see [[a]] and [[b]].';
		const edits = [
			{ start: 4, end: 9, replacement: '[[x/a|a]]' },
			{ start: 14, end: 19, replacement: '[[longer/path/b]]' },
		];
		const expected = 'see [[x/a|a]] and [[longer/path/b]].';
		expect(spliceText(text, edits)).toBe(expected);
		expect(spliceText(text, [...edits].reverse())).toBe(expected);
	});

	it('leaves out an edit that starts inside another, and keeps both of two at one place', () => {
		const edits = [
			{ start: 0, end: 3, replacement: 'x' },
			{ start: 2, end: 4, replacement: 'lost' },
			{ start: 4, end: 5, replacement: 'z' },
			{ start: 4, end: 4, replacement: 'y' },
		];
		expect(spliceText('abcdef', edits)).toBe('xdyzf');
	});
});
