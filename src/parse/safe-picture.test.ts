import { describe, expect, it } from 'vitest';
import { expectSafe } from '../test/made-safe';
import { liveIn } from '../test/markdown-reader';
import { safeText } from './safe-text';
import { NO_CHANGES } from './safe-text-changes';

const M = 'https://h.example/m.png';

describe('a web picture', () => {
	it.each([
		['with a title', `![Map](${M} "The coast")`, `[Map](${M} "The coast")`],
		['with only a size', `![200](${M})`, `[${M}](${M})`],
		['with a size of two numbers', `![Map|200x100](${M})`, `[Map](${M})`],
		['in angle brackets', '![Map](<https://h.example/a b.png>)', '[Map](<https://h.example/a b.png>)'],
		['in the middle of a link', `[see ![Map](${M}) here](https://h.example/page)`, `[see [Map](${M}) here](https://h.example/page)`],
		['inside inline code', `\`![Map](${M})\``, `\`[Map](${M})\``],
		['behind an escaped backslash', `\\\\![Map](${M})`, `\\\\[Map](${M})`],
		['with an embed\'s size', `![[${M}|200]]`, `[${M}](${M})`],
		['with brackets a browser would not take in a link', '![[https://h.example/a(1) b]]', '[https://h.example/a%281%29%20b](https://h.example/a%281%29%20b)'],
		['that a label before it would join', `[a]![Map](${M})`, `[a]\\![Map](${M})`],
	])('is a link: %s', (_, before, after) => {
		expectSafe(before, after, { web: 1 });
	});

	it.each([
		['code in its text', `![a \`b\`](${M})`, `\\![a \`b\`](${M})`],
		['brackets that do not pair', `![a [b](${M})`, `\\![a [b](${M})`],
		['math in its text', `![a $b](${M})`, `\\![a $b](${M})`],
		['a space in its address', '![Map](https://h.example/a b.png)', '\\![Map](https://h.example/a b.png)'],
		['its address on the next line of a quote', `> ![Map](\n> ${M})`, `> \\![Map](\n> ${M})`],
	])('is escaped where it cannot be read whole: %s', (_, before, after) => {
		expectSafe(before, after, { web: 1 });
	});
});

describe('a picture of another scheme', () => {
	it.each([
		['data:', '![a](data:text/html,x)', '\\!\\[a\\](data\\:text/html,x)'],
		['in angle brackets', '![a](<file:///m b.png>)', '\\!\\[a\\](\\<file\\:///m b.png>)'],
		['in an embed with a size', '![[javascript:x|200]]', '\\!\\[\\[javascript\\:x|200\\]\\]'],
		['after a bracket left open', '[left ![x](javascript:run())', '[left \\!\\[x\\](javascript\\:run())'],
		['that cannot be read whole', '![a `b`](javascript:run()) [c](d)', '\\!\\[a `b`\\](javascript\\:run()) \\[c\\](d)'],
		['encoded', '![a](javascript&#58;run())', '\\!\\[a\\](javascript&#58;run())'],
	])('is text: %s', (_, before, after) => {
		expectSafe(before, after, { pictures: 1 });
	});
});

describe('a picture by reference', () => {
	it.each([
		['each way to write it', '![Map][m] ![m][] ![m]', '![Map](map.png) ![m](map.png) ![m](map.png)', 'map.png', {}],
		['an address with a space', '![m]', '![m](<my map.png>)', '<my map.png>', {}],
		['a label in another case', '![Map][M]', `[Map](${M})`, M, { web: 1 }],
	])('is written out: %s', (_, before, after, address, counts) => {
		expectSafe(`${before}\n\n[m]: ${address}`, `${after}\n\n[m]: ${address}`, counts);
	});

	it('goes by the worst of two definitions', () => {
		const defined = `\n\n[m]: map.png\n[m]: ${M}`;
		expectSafe(`![m]${defined}`, `[m](${M})${defined}`, { web: 1 });
		expectSafe(`![m]${defined}\n[m]: file:///m`, `\\!\\[m\\](file\\:///m)${defined}\n[m]: file:///m`, { pictures: 1 });
	});

	it.each([
		['itself', `[m]: ${M}![m]`, `[m]: ${M}\\![m]`, { web: 1 }],
		['another that names it', `[a]: ${M}![b]\n\n[b]: ${M}![a]`, `[a]: ${M}\\![b]\n\n[b]: ${M}\\![a]`, { web: 2 }],
		['itself, in the vault', '[m]: map.png![m]', '[m]: map.png\\![m]', { pictures: 1 }],
		['itself, in another scheme', '[m]: javascript:x![m]', '[m]: javascript:x\\!\\[m\\]', { pictures: 1 }],
	])('is not written out where its address names %s', (_, before, after, counts) => {
		expectSafe(before, after, counts);
	});

	it.each(['https://h.example/', 'art/', 'file:///'])('writes out no more than the text could hold: %s', (start) => {
		const text = `${'![m] '.repeat(5000)}\n\n[m]: ${start}${'a'.repeat(40_000)}`;
		const safe = safeText(text);
		expect(safe.text.length).toBeLessThan(text.length * 12);
		expect(liveIn(safe.text)).toEqual([]);
		expect(safeText(safe.text)).toEqual({ text: safe.text, changes: NO_CHANGES });
	});

	it('is defined under a footnote too', () => {
		expectSafe('![m]\n\n[^1]: [m]: javascript:x', '\\!\\[m\\](javascript\\:x)\n\n[^1]: [m]: javascript:x', { pictures: 1 });
	});

	it('leaves no link where its second label holds a bracket', () => {
		expectSafe('![m][a[b]]\n\n[m]: javascript:run()', '\\!\\[m\\]\\[a\\[b\\]\\]\n\n[m]: javascript:run()', { pictures: 1 });
	});

	it('leaves a footnote after a `!` a footnote', () => {
		expectSafe('Wow![^1]\n\n[^1]: Errata', 'Wow\\![^1]\n\n[^1]: Errata');
	});
});

describe('a picture in doubt whose first address is in the vault', () => {
	it.each([
		['behind a backtick', `![a \`](map.png)\` ][m]\n\n[m]: ${M}`, `\\![a \`](map.png)\` ][m]\n\n[m]: ${M}`],
		['behind a tag', `![a <b title="](map.png)"> ][m]\n\n[m]: ${M}`, `\\![a <b title="](map.png)"> ][m]\n\n[m]: ${M}`],
		['behind a link to a note', '![a [[b] ] ](map.png)', '\\![a [[b] ] ](map.png)'],
		['with nothing else in the text', '![a `b`](map.png)', '\\![a `b`](map.png)'],
	])('is escaped, and counted since it no longer shows: %s', (_, before, after) => {
		expectSafe(before, after, { pictures: 1 });
	});
});

it('leaves a picture in the vault, a link and an escaped picture alone', () => {
	for (const text of ['![Map](art/my%20map(1).png "x")', '[a](javascript:x)', `\\![Map](${M})`, '![[Rules#Step 1: Attack|x]]', 'Wow! [a](b)', '![](map.png)']) {
		expectSafe(text, text);
	}
	expect.hasAssertions();
});
