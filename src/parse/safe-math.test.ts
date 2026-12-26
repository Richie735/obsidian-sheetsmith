import { describe, expect, it } from 'vitest';
import { GOT_A_CLOSING_FENCE, HARMLESS_IN_DOUBT, HARMLESS_MATH, LEFT_OPEN, UNCOVERS_A_BLOCK, UNCOVERS_NOTHING } from '../test/display-math-forms';
import { expectSafe } from '../test/made-safe';
import { codeTakesRecord, openMathIn } from '../test/markdown-reader';
import { plainMath } from './safe-math';
import { safeText } from './safe-text';
import { NO_CHANGES } from './safe-text-changes';

const NEXT = '\n\n### Other\n';

/** Every `$$` that starts a line, with a backslash before each of its signs. */
const allAsText = (text: string) => text.replace(/^[ \t]*\$\$+/gm, (mark) => mark.replaceAll('$', '\\$'));

/** Text that changes in the marks at the start of its lines and in nothing else. */
function expectText(text: string): void {
	expect(allAsText(text)).not.toBe(text);
	expectSafe(text, allAsText(text));
	expect(openMathIn(allAsText(text) + NEXT)).toEqual([]);
}

describe('display math', () => {
	it.each(LEFT_OPEN.map((text) => [text]))('is text where it is left open: %j', (text) => {
		expect(openMathIn(text + NEXT)).not.toEqual([]);
		expectText(text);
	});

	it.each(HARMLESS_MATH.map((text) => [text]))('is the same where it takes in nothing: %j', (text) => {
		expectSafe(text, text.trim());
	});

	it.each<readonly [string, string]>([
		...HARMLESS_IN_DOUBT.map((text) => ['though it takes in nothing', text] as const),
		['under a tag, where a later mark would close it for one reader only', '<div>\n$$\n</div>\n\n$$\nx\n$$'],
		['in a `<pre>`, past a blank line', '<pre>\n\n$$\n</pre>\n\n$$\nx\n$$'],
		['with a mark that some would not take for an end', '$$\na \\$$\n\n$$\nb\n$$'],
		['with nothing between two on a line', '$$ $$\nx'],
		['with a third sign between two on a line', '$$\\text{if $y$}$$'],
		['straight under a tag, with a blank line in it', '<b>Note</b>\n$$\nx\n\ny\n$$'],
		['in a list straight under a tag', '<br>\n- a\n  $$\n  x\n  $$'],
		['after a list straight under a tag', '<br>\n- a\n\n$$\nx\n$$'],
		['under a list that only a comment above it lets start', '<!-- c -->\n2. a\n   $$\n$$'],
		['after a list item that starts with a tag', '- <b>Fire</b> deals:\n\n$$\nx\n$$'],
		['after a code block straight under a tag', '<br>\n```\na\n```\n\n$$\nx\n$$'],
		['after math in a list item with a line at the margin', '1.  $$\n1. x\n\n   $$'],
		['after math in a list item with a code block at the margin', '- $$\n```\nx\n```\n\n$$\ny\n$$'],
		['after math in a list item with an empty item under it', '2. $$\n-\n  $$\n\n  $$'],
	])('is text in doubt: %s, %j', (_, text) => {
		expectText(text);
	});

	it.each<[string, string, string]>([
		['at the start once blank space is trimmed', '\n    $$\nx', '\\$\\$\nx'],
		['after a comment that starts the line', '%%a%% $$ x', '\\%\\%a\\%\\% $$ x'],
		['before a code block left open', '$$\n```\nx', '\\$\\$\n```\nx\n```'],
		['in a code block too', '```\n$$\n```\n\n$$\nx', '```\n\\$\\$\n```\n\n\\$\\$\nx'],
	])('is text %s', (_, before, after) => {
		expectSafe(before, after);
	});

	it.each([
		['Deals:\n$$\n\\frac{a}{b}\n$$\nor half.'],
		['<div>\n$$\nx\n$$\n</div>'],
		['<b>x</b>\n$$\n```\n$$'],
		['- <b>Fire</b> deals:\n\n  2d6'],
		['```\n<div>\n\n$$\n```\n\n$$\nx\n$$'],
		['- a\n```\nx\n```\n\n$$\ny\n\nz\n$$'],
		['> $$\n> x\n\n$$\ny\n$$'],
		['$$\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned} \\\\$$'],
	])('is the same where it ends, whatever is around it: %j', (text) => {
		expectSafe(text, text);
	});

	it.each<[string, string, string, Partial<typeof NO_CHANGES>]>([
		['one after closed math that holds a fence', '$$\n```\n$$\n\n```js\nx\n```', '$$\n```\n$$\n\n```\nx\n```', { blocks: 1 }],
		['one that math left open would have taken in', '$$\n```js\nx\n```', '\\$\\$\n```\nx\n```', { blocks: 1 }],
		['one that closed math held, where other math is left open', '$$\n```\n$$\n\n$$\nx', '\\$\\$\n```\n\\$\\$\n\n\\$\\$\nx\n```', {}],
		['none in closed math', '$$\n```js\n$$', '$$\n\\```js\n$$', {}],
	])('leaves a code block what it is: %s', (_, before, after, counts) => {
		expectSafe(before, after, counts);
	});

	it.each([['$$ a\n'], ['$$\n\n'], ['$$$\n'], ['$$\na \\$$\n'], ['$$$$']])('settles however many are open: %j', (piece) => {
		const { text, changes } = safeText(`${piece.repeat(1001)}end`);
		expect(text).not.toContain('&#');
		expect(text.endsWith('end')).toBe(true);
		expect(changes).toEqual(NO_CHANGES);
		expect(openMathIn(text + NEXT)).toEqual([]);
		expect(safeText(text).text).toBe(text);
	});

	it('is done in one go, which the report of a code block left open reads it in', () => {
		for (const text of [...LEFT_OPEN, ...HARMLESS_MATH, ...HARMLESS_IN_DOUBT]) {
			const once = plainMath(text);
			expect(plainMath(once)).toBe(once);
		}
	});

	it('uncovers a code block under a tag that math had taken in, which is a known limit', () => {
		for (const text of [UNCOVERS_A_BLOCK, '<br>\n```\n\n$$ b\n```\na $$']) {
			expectSafe(text, allAsText(text));
			expect(codeTakesRecord(text + NEXT)).toBe(false);
			expect(codeTakesRecord(allAsText(text) + NEXT)).toBe(true);
		}
	});

	it('adds no closing fence to a code block that a tag may hide', () => {
		expectSafe(GOT_A_CLOSING_FENCE, allAsText(GOT_A_CLOSING_FENCE));
		expect(codeTakesRecord(allAsText(GOT_A_CLOSING_FENCE) + NEXT)).toBe(false);
	});

	it('leaves the note alone after a code block in a list item that starts with a tag, as measured in Obsidian', () => {
		expectSafe(UNCOVERS_NOTHING, '- <br>\n\\$\\$\\$\n  ```\na $$');
		// The independent reader is wrong here: it says the block takes in the note, and Obsidian does not.
		expect(codeTakesRecord(allAsText(UNCOVERS_NOTHING) + NEXT)).toBe(true);
	});

	it('closes a code block that math in a list item had taken in, which is a known limit', () => {
		const text = '- $$\n```\n\n- x';
		expectSafe(text, `${text}\n\`\`\``);
		expect(codeTakesRecord(text + NEXT)).toBe(false);
		expect(codeTakesRecord(`${text}\n\`\`\`${NEXT}`)).toBe(true);
	});
});
