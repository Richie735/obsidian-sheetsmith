import { describe, it } from 'vitest';
import { expectSafe } from '../test/made-safe';

describe('an inline query', () => {
	it.each([
		['after spaces', '` = x`', '` \\= x`', { queries: 1 }],
		['on the next line', '`\n= x`', '`\n\\= x`', { queries: 1 }],
		['on the next line of a quote', '> `\n> $= x`', '> `\n> \\$= x`', { scripts: 1 }],
		['in two backticks', '``= x``', '``\\= x``', { queries: 1 }],
		['in a table', '| `= x` |\n| --- |\n| `$= y` |', '| `\\= x` |\n| --- |\n| `\\$= y` |', { queries: 1, scripts: 1 }],
		['after a backtick that is no code', 'a \\` b `= x`', 'a \\` b `\\= x`', {}],
	])('is stopped: %s', (_, before, after, counts) => {
		expectSafe(before, after, counts);
	});
});

describe('an equals sign after inline code', () => {
	it('stays where every reader closes the code', () => {
		for (const text of ['`AC` = 15', '`AC` = 15 and `DC` = 12', '`a` and `b`\n= 3', '- `AC` = 15\n- `DC` = 12', 'Use `AC`\n===', '``a`` = 2']) expectSafe(text, text);
	});

	it.each([
		['a run left open above', '`\n`AC` = 15', '`\n`AC` \\= 15'],
		['a run left open above a line that only looks blank', '`\n\u00a0\n`AC` = 15', '`\n\u00a0\n`AC` \\= 15'],
		['runs of two lengths', '`a `` b` = 15', '`a `` b` \\= 15'],
		['a backslash on the line', '`a\\` = 15', '`a\\` \\= 15'],
	])('is escaped in doubt, and not counted where it reads the same: %s', (_, before, after) => {
		expectSafe(before, after, before.includes('``') ? { queries: 1 } : {});
	});
});

describe('a query a block starts with', () => {
	it.each([
		['after blank lines', '```\n\n  = x\n```', '```\n\n  \\= x\n```', { blocks: 1 }],
		['in a quote', '> ~~~\n> $= x\n> ~~~', '> ~~~\n> \\$= x\n> ~~~', { blocks: 1 }],
		['of equals signs alone, which underline nothing there', '```\n===\n```', '```\n\\===\n```', { blocks: 1 }],
		['four columns in', 'a\n\n    = x', 'a\n\n    \\= x', { blocks: 1 }],
		['after a space a reader trims and markdown does not', 'a\n\n    \u00a0= 1+1', 'a\n\n    \u00a0\\= 1+1', { blocks: 1 }],
		['JavaScript after one', 'a\n\n    \u00a0$= 1+1', 'a\n\n    \u00a0\\$= 1+1', { blocks: 1 }],
		['after a mark of byte order', 'a\n\n    \ufeff= 1', 'a\n\n    \ufeff\\= 1', { blocks: 1 }],
		['after a wide space', 'a\n\n    \u3000= 1', 'a\n\n    \u3000\\= 1', { blocks: 1 }],
		['after a line separator', 'a\n\n    \u2028= 1', 'a\n\n    \u2028\\= 1', { blocks: 1 }],
		['after a tab and a form feed', 'a\n\n\t\f= 1', 'a\n\n\t\f\\= 1', { blocks: 1 }],
		['four columns into a quote', '> a\n>\n>     $= x', '> a\n>\n>     \\$= x', { blocks: 1 }],
	])('is stopped, and counted as the block: %s', (_, before, after, counts) => {
		expectSafe(before, after, counts);
	});

	it('is no line after the first', () => {
		expectSafe('```\na\n= x\n```', '```\na\n= x\n```');
	});

	it('may stand behind a task box or a footnote\'s mark', () => {
		expectSafe('- [ ]     = 1 + 1', '- [ ]     \\= 1 + 1');
		expectSafe('[^1]:     = x', '[^1]:     \\= x');
	});
});
