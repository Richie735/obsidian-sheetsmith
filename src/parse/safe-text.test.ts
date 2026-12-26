import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CORE_RULES, CORE_REVISED, MY_TABLE } from '../test/compendium-example';
import { ENTRY_TEXT_FORMS, WEB } from '../test/entry-text-forms';
import { expectSafe } from '../test/made-safe';
import { liveIn } from '../test/markdown-reader';
import { STARTERS } from '../starters';
import { safeName, safeText, settled } from './safe-text';
import { NO_CHANGES } from './safe-text-changes';
import { withoutEntities } from './web-address';

describe('each form of the table', () => {
	/** The code in a cell, in the table's shorthand, as a pattern: `…/` is the web's address, any other `…` is anything. */
	const codeIn = (cell: string): RegExp[] =>
		[...cell.replace(/\\\|/g, '|').matchAll(/(`+) ?(.*?) ?\1(?!`)/g)].map(
			([, , code = '']) =>
				new RegExp(
					code
						.replace(/·/g, ' ')
						.split(/…(?!\/)/)
						.map((part) => part.replace(/…/g, WEB).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
						.join('.*'),
				),
		);
	const spec = readFileSync(new URL('../../docs/features/safe-entry-text.md', import.meta.url), 'utf8');
	const rows = ((spec.split('### Before and after')[1] ?? '').split('### The notes')[0] ?? '')
		.split('\n')
		.filter((line) => /^\| (?!---|Form)/.test(line))
		.map((line) => line.slice(2, -2).split(/(?<!\\) \| /));

	it('has the rows the spec has, and no other', () => {
		expect(rows.length).toBeGreaterThan(50);
		expect([...new Set(ENTRY_TEXT_FORMS.map(({ form }) => form))]).toEqual(rows.map(([form]) => form));
	});

	it.each(rows.map(([form = '', before = '', after = '']) => [form, before, after]))('is what the spec shows: %s', (form, before, after) => {
		const cases = ENTRY_TEXT_FORMS.filter((one) => one.form === form);
		// A row named by its tags has a case for each of them.
		for (const [, tag = ''] of form.matchAll(/`(<[a-z]+)/g)) expect(cases.map((one) => one.before)).toContainEqual(expect.stringMatching(new RegExp(`${tag}[ >]`)));
		for (const code of codeIn(before)) expect(cases.map((one) => one.before)).toContainEqual(expect.stringMatching(code));
		for (const code of codeIn(after)) expect(cases.map((one) => one.after)).toContainEqual(expect.stringMatching(code));
		expect(cases.every((one) => one.before === one.after)).toBe(after === 'Same');
		expect(codeIn(after).length > 0).toBe(after !== 'Same');
	});

	it.each(ENTRY_TEXT_FORMS.map((one) => [one.form, one] as const))('%s', (_, { before, after, counts }) => {
		expectSafe(before, after, counts);
	});
});

describe('a code block', () => {
	it.each([
		['with its language in a list that goes on', '1. a\n\n   ```js\n   x\n   ```', '1. a\n\n   ```\n   x\n   ```', { blocks: 1 }],
		['under a footnote', '[^1]: ```js\nx', '[^1]: \\```js\nx', {}],
		['behind a task box', '- [ ] ```js\n  x\n  ```', '- [ ] \\```js\n  x\n  ```', {}],
		['of tildes behind one', '- [x] ~~~js\n  x', '- [x] \\~~~js\n  x', {}],
		['whose first line is a query, counted once', '```js\n= 1 + 1\n```', '```\n\\= 1 + 1\n```', { blocks: 1 }],
		['after a lone carriage return', 'a\r```js\rx\r```', 'a\n```\nx\n```', { blocks: 1 }],
		['left open', 'a\n~~~js\ncode', 'a\n~~~\ncode\n~~~', { blocks: 1 }],
		['two of them', '```js\n```\n```py\n```', '```\n```\n```\n```', { blocks: 2 }],
	])('%s', (_, before, after, counts) => {
		expectSafe(before, after, counts);
	});

	it.each([
		['two backticks where one is taken', '```a `b``` c', '``a `b`` c'],
		['a backslash where both are', '```a `b`` c``` d', '\\```a `b`` c``` d'],
		['a backslash where it is not closed there', '```a `b', '\\```a `b'],
	])('is no block to any reader where a line starts with inline code: %s', (_, before, after) => {
		expectSafe(before, after);
	});
});

describe('a character some readers drop', () => {
	it.each([
		['before a query', '`\0= 1`', '`\ufffd= 1`'],
		['inside one', '`$\0= dv.x`', '`$\ufffd= dv.x`'],
		['at the start of a block', '```\n\0= 1\n```', '```\n\ufffd= 1\n```'],
	])('is one every reader shows: %s', (_, before, after) => {
		expectSafe(before, after);
		expect(safeName(before.replace(/\n/g, ' ')).text).not.toContain('\0');
	});
});

describe('a text that never settles', () => {
	it('ends as its own words, safe and the same twice', () => {
		for (const { before } of ENTRY_TEXT_FORMS) {
			const words = settled(before, (now) => (now.startsWith(before) ? `${now}!` : now));
			expect(withoutEntities(words)).toBe(before);
			expectSafe(words, words);
		}
	});
});

describe('what a text breaks around it in a note', () => {
	it('puts a backslash before a line that starts a section or a record', () => {
		expect(safeText('## One\n### Two\n#### Three\n##Four').text).toBe('\\## One\n\\### Two\n#### Three\n##Four');
	});

	it('does so inside a code block too', () => {
		expect(safeText('~~~\n## One\n~~~').text).toBe('~~~\n\\## One\n~~~');
	});

	it('opens a sheet block as a plain one, and closes nothing by it', () => {
		expect(safeText('```sheet\na: 1\n```').text).toBe('```\na: 1\n```');
		expect(safeText('```\n```sheet\n```').text).toBe('```\n\\```sheet\n```');
	});

	it.each(['```', '~~~~'])('closes a block %s leaves open', (run) => {
		expect(safeText(`a\n${run}\ncode`).text).toBe(`a\n${run}\ncode\n${run}`);
		expect(safeText(`a\n${run}\ncode\n${run}\nb`).text).toBe(`a\n${run}\ncode\n${run}\nb`);
	});

	it('closes an indented one, and adds nothing to prose that closed its own', () => {
		expect(safeText('a\n\n  ```\ncode').text).toBe('a\n\n  ```\ncode\n```');
		for (const closed of ['```\ncode\n  ```\nb', '- One\n\n  ```\n  code\n  ```']) expect(safeText(closed).text).toBe(closed);
	});
});

describe('math, Templater and comments', () => {
	it.each([
		['every math command that takes CSS', '$\\style{x}{y} \\mmlToken{mi}[a=b]{x} \\require{html}$', '$\\ style{x}{y} \\ mmlToken{mi}[a=b]{x} \\ require{html}$', { math: 3 }],
		['each Templater command', '<%* a %> and <%b%>', '<\\%* a %> and <\\%b%>', { commands: 2 }],
		['a comment that hides half of a command', '<%%x%%% y', '<\\%%x%%% y', { commands: 1 }],
		['a comment with no end, which would hide what the note holds after it', 'All of it.%%', 'All of it.\\%\\%', {}],
	])('%s', (_, before, after, counts) => {
		expectSafe(before, after, counts);
	});

	it('leaves math of its own and a comment alone', () => {
		for (const text of ['$\\frac{a}{b}$ and $\\styled$', '%%a note%% text', '%%\nlong\n\nnote\n%%\n\nText']) expectSafe(text, text);
	});
});

describe('ordinary text', () => {
	const PAGE = [
		'# A page of ordinary text, wow!',
		'A [link](https://h.example/a?b=c&d=e#f), [[Rules]], [[Rules#Step 1: Attack|the rules]], [a note](note.md), <https://h.example/x> and https://h.example/y.',
		'[one][m], [m], [go](obsidian://open?vault=v) and [mail](mailto:a@h.example).\n\n[m]: https://h.example/z "Title"',
		'![[map.png]] ![[map.png|200]] ![[Rules#Step 1: Attack]] ![Map](art/map.png) ![Map|200](art/my%20map(1).png "The coast") ![Map](<my map.png>)',
		'<img src="art/map.png" alt="Map" width="200">',
		'| Cost | `AC` | AC |\n| --- | --- | --- |\n| $5 | `dice: 8d6` | = 3 |',
		'> [!note] A callout\n> **Bold**, *italic*, ~~gone~~, ==marked== and `code`.\n> - a list\n>   1. inside',
		'- [ ] a task\n- [x] done\n\n* * *\n\n1. one\n   more\n2. two',
		'A footnote.[^1] Another[^2].\n\n[^1]: Its text, with `code`.\n[^2]: More.',
		'$5 = 5 sp, $x^2 + y$ and $$\\frac{a}{b}$$',
		'H<sub>2</sub>O<br>and <span style="color: red" class="x">red</span>, <kbd>Ctrl</kbd>, <details open><summary>More</summary>Hidden</details>',
		'<!-- a comment -->',
		'`dice: 8d6`, `AC` = 15 and `DC` = 12.\nThen `HP` is\n= 5 and `a` = 6.',
		'A heading that ends in `AC`\n===',
		'AC < 15, 2 <3 and a < b.',
		'```\nplain = code\n\n= not the first line\n```',
		'~~~\nplain\n~~~',
		'    indented code',
		'Tags #spell, a\\*star, 100%, a & b, a &amp; b, "quoted", it\'s — “so” … é 日本 🎲',
		'Two spaces  \nand a break.',
		'%%A comment to the reader.%%',
		'<code>AC</code> = 15 and <code>x = 3</code>',
	];

	it.each(PAGE.map((text) => [text]))('is the same: %s', (text) => {
		expect(safeText(`a\n\n${text}\n\nb`)).toEqual({ text: `a\n\n${text}\n\nb`, changes: NO_CHANGES });
	});

	it('is the same as a whole page', () => {
		const page = PAGE.join('\n\n');
		expect(safeText(page)).toEqual({ text: page, changes: NO_CHANGES });
	});

	it('is the same in the example compendium and the starters', () => {
		const texts = [CORE_RULES, CORE_REVISED, MY_TABLE]
			.flatMap(({ entries }) => entries.flatMap(({ fields }) => Object.values<unknown>(fields)))
			.concat([...JSON.stringify(STARTERS).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(([whole]) => JSON.parse(whole) as string))
			.filter((value): value is string => typeof value === 'string' && value.trim() !== '');
		expect(texts.length).toBeGreaterThan(100);
		for (const text of texts) expect(safeText(text)).toEqual({ text: text.trim(), changes: NO_CHANGES });
	});

	it.each([
		['a picture by reference', '![Map][m]\n\n[m]: map.png', '![Map](map.png)\n\n[m]: map.png'],
		['a label no address is given for', 'Hurrah![sic]', 'Hurrah\\![sic]'],
		['a line that starts with a price', 'a\n$= 5 gold', 'a\n\\$= 5 gold'],
		['an equals sign four columns into a list', '- a\n\n    = 5 gold', '- a\n\n    \\= 5 gold'],
		['one after a code block', '```\na\n```\n= 5', '```\na\n```\n\\= 5'],
		['one after inline code in doubt', '`a` = `$b`', '`a` \\= `$b`'],
		['inline code in three backticks at a line start', '```code``` leads.', '`code` leads.'],
		['a `<` before a word', 'HP <half, and a<b.', 'HP &lt;half, and a&lt;b.'],
		['blank space around it, and line ends', '\n a\r\nb \n', 'a\nb'],
	])('changes, and reads the same, only here: %s', (_, before, after) => {
		expectSafe(before, after);
	});
});

describe('a name', () => {
	it('is safe in the heading a note holds it in', () => {
		const { text, changes } = safeName('![Map](https://h.example/m.png) `$= x` `= 1` <% tp.x %> <img src=https://h.example/n.png>');
		expect(text).toBe('[Map](https://h.example/m.png) `\\$= x` `\\= 1` <\\% tp.x %> <a href="https://h.example/n.png">https://h.example/n.png</a>');
		expect(changes).toEqual({ ...NO_CHANGES, web: 2, scripts: 1, queries: 1, commands: 1 });
		expect(liveIn(`### ${text}`)).toEqual([]);
	});

	it('is the same where it is ordinary', () => {
		for (const name of ['Ember lash', 'Tide step, the long way', '[[Rules]]', 'Wow!', '= 5', '$= 5', '# 3', 'Rock & roll', '```', '$$ to spend']) {
			expect(safeName(name)).toEqual({ text: name, changes: NO_CHANGES });
		}
	});
});

describe('a long text', () => {
	const repeated = (opener: string) => (length: number): string => opener.repeat(Math.ceil(length / opener.length));
	const taken = (text: string, make: (text: string) => unknown): number => {
		const from = performance.now();
		make(text);
		return performance.now() - from;
	};

	/** How much longer the longer text is: a square cost would be the square of this. */
	const TIMES = 8;
	const ROUNDS = 6;
	/**
	 * Between the two costs, so a square one cannot pass. The sizes are read in turn,
	 * so a busy machine slows both, and the best of every round counts: stopping at
	 * the first good one would let a slow reading of the short text raise the bound.
	 */
	const holds = (textOf: (length: number) => string, most: number, make: (text: string) => unknown = safeText): void => {
		const [short, long] = [textOf(most / TIMES), textOf(most)];
		make(short);
		const rounds = Array.from({ length: ROUNDS }, () => [taken(short, make), taken(long, make)] as const);
		const best = (at: 0 | 1): number => Math.min(...rounds.map((round) => round[at]));
		expect(best(1)).toBeLessThan(Math.max(best(0) * TIMES * 3, 100));
	};

	it.each(['![', '<a ', '`', '>', '<code>', '[', '%%', '$$', '$$\n', '$$ a\n'])('takes as long as it is long, at 1 MB of %j', (opener) => {
		holds(repeated(opener), 1_000_000);
	}, 60_000);

	it.each(['](', '<a b="', '<a\n>', '<a:', '<a/b=', '<a:b/c="', '</a b="', '![a](', '![a](b "', '- ', '`\n', '=\n', '<pre>', '&', '\\', '<!a', '\\<a ', `<a b=' c=" `, '$$\n\n', '$$$\n', '$$\n\\$$\n', '<b>\n$$\n', '- <b>\na\n$$\n', '<pre>\n$$\n'])(
		'takes as long as it is long, at less of %j',
		(opener) => {
			holds(repeated(opener), 200_000);
		},
		60_000,
	);

	it.each<[string, (length: number) => string]>([
		['a line of spaces before a query', (length) => `${' '.repeat(length)}> $= x`],
		['a line of tabs before one', (length) => `${'\t'.repeat(length)}> $= x`],
		['spaces and no query', (length) => `${' '.repeat(length)}x = y`],
		['tags that end together', (length) => `${'<a '.repeat(length / 3)}>`],
		['one tag of many attributes', (length) => `<a ${'b '.repeat(length / 2)}>`],
		['pictures in pictures', (length) => `${'!['.repeat(length / 30)}a${'](https://h.example/m.png)'.repeat(length / 30)}`],
		['labels in labels', (length) => `${'!['.repeat(length / 3)}${']'.repeat(length / 3)}`],
		['pictures by one long address', (length) => `${'![m]'.repeat(length / 8)}\n\n[m]: https://h.example/${'a'.repeat(length / 2)}`],
		['math that ends, over and over', (length) => '- a\n\n$$\nx $y$\n$$\n\n'.repeat(length / 18)],
		['math that ends after one long line with no mark in it', (length) => `$$\n${'a \\'.repeat(length / 3)}\n$$`],
		['math that ends after one long line of single marks', (length) => `$$\n${'$ '.repeat(length / 2)}\n$$`],
		['math that ends after one long line of marks', (length) => `$$\n${'$$ '.repeat(length / 3)}\n$$`],
		['math that ends after many lines that do not end it', (length) => `$$\n${'$$x$$\n'.repeat(length / 6)}$$`],
		['math left open before one long line of backslashes', (length) => `${'$$ a\n'.repeat(length / 10)}${'\\'.repeat(length / 2)}$$`],
		['line separators', (length) => `${'\u2028'.repeat(length)}x`],
		['paragraph separators', (length) => `![m]${'\u2029'.repeat(length)}x`],
		['a style of one long word', (length) => `<b style="${'a'.repeat(length)}">`],
		['a style of blanks', (length) => `<b style="${' '.repeat(length)}">`],
		['a tag of many addresses and many words', (length) => `<img alt="${'a'.repeat(length / 2)}" srcset="${'//h.example/a, '.repeat(length / 30)}">`],
	])('takes as long as it is long: %s', (_, textOf) => {
		holds(textOf, 200_000);
	}, 60_000);

	it('takes as long as a name is long, at line separators', () => {
		holds((length) => `${'\u2028'.repeat(length)}x`, 200_000, safeName);
	}, 60_000);
});
