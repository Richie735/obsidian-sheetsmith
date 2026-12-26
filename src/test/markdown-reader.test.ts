import { describe, expect, it } from 'vitest';
import { HARMLESS_IN_DOUBT, HARMLESS_MATH, LEFT_OPEN } from './display-math-forms';
import { ENTRY_TEXT_FORMS } from './entry-text-forms';
import { liveIn, openMathIn, readMarkdown } from './markdown-reader';

/*
 * The reader says an output is safe, so what has to be proved of it is that it
 * can say otherwise (`docs/features/safe-entry-text.md`, criterion 4).
 */
describe('the independent reader is not blind', () => {
	const raw = ENTRY_TEXT_FORMS.filter(({ live }) => live);

	it.each(raw.map(({ form, before }) => [form, before]))('it reports %s', (_, before) => {
		expect(liveIn(before)).not.toEqual([]);
	});

	it.each(ENTRY_TEXT_FORMS.filter(({ live }) => !live).map(({ form, before }) => [form, before]))(
		'and says nothing of %s, where nothing runs in the raw form',
		(_, before) => {
			expect(liveIn(before)).toEqual([]);
		},
	);

	it.each([
		['a language', '> - ```js\n>   x', 'language language-js'],
		['a query after spaces', '` $= x`', 'query $= x'],
		['a query a block starts with', '```\n\n  = x\n```', 'query = x'],
		['a file on another computer', '![a](file://h/x)', 'loads img src=file://h/x'],
		['an address with two backslashes', '<img src="\\\\h\\x">', 'loads img src=\\\\h\\x'],
		['one of two in a srcset', '<img srcset="a.png 1x, https://h/x 2x">', 'loads img srcset=a.png 1x, https://h/x 2x'],
		['a tag a quote splits', '> <img\n> src=https://h/x>', 'loads img src=https://h/x'],
		['a tag finished in another block', '<div\n\n</p src="https://h/x">', 'loads div src=https://h/x'],
		['an event', '<b onclick="x()">', 'loads b onclick=x()'],
		['math', '$\\require{x}$', 'command \\require'],
	])('it names %s', (_, text, found) => {
		expect(liveIn(text)).toContain(found);
	});

	it('gives each link with where it leads', () => {
		expect(readMarkdown('[a](javascript:x) <a href="https://h">b</a>').links).toEqual([
			{ href: 'javascript:x', text: 'a' },
			{ href: 'https://h', text: 'b' },
		]);
	});

	const beforeMore = (text: string): string => `### One\n\n${text}\n\n### Two\n\nb\n`;

	it.each(LEFT_OPEN.map((text) => [text]))('it sees math that takes in what follows: %j', (text) => {
		expect(openMathIn(beforeMore(text))).not.toEqual([]);
	});

	it.each([...HARMLESS_MATH, ...HARMLESS_IN_DOUBT].map((text) => [text]))('and none in %j', (text) => {
		expect(openMathIn(beforeMore(text))).toEqual([]);
	});

	it('reads a mark under a tag that was not measured both ways', () => {
		expect(openMathIn(beforeMore('<p>\n$$\nx'))).not.toEqual([]);
		expect(openMathIn(beforeMore('<p>\n$$\n</p>\n\n$$\nx\n$$'))).not.toEqual([]);
	});
});
