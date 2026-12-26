/*
 * Text joined at random from pieces of every form a stranger could write, and what
 * is wrong with it once it is said to be safe (`docs/features/safe-entry-text.md`,
 * criterion 5). What it finds is found by `markdown-reader.ts`, not by the rule.
 */

import { safeText } from '../parse/safe-text';
import { NO_CHANGES } from '../parse/safe-text-changes';
import { liveIn, openMathIn, readMarkdown } from './markdown-reader';

/** In the address of whatever loads, and in no link an author wrote. */
const MARK = 'loaded';
const ADDRESSES = [
	`https://h.example/${MARK}.png`, `//h.example/${MARK}`, `HTTP://h.example/${MARK}`, `https&#58;//h.example/${MARK}`, `\\\\\\\\h.example/${MARK}`,
	`https%3A//h.example/${MARK}`, `https://h.example/${MARK}(1).png`, `javascript:${MARK}()`, `JavaScript&colon;${MARK}`, `file:///${MARK}`,
	`obsidian://${MARK}`, `data:text/html,${MARK}`, `java\\script:${MARK}`, `<https://h.example/${MARK} a.png>`, 'map.png', 'art/map.png', 'data:image/png;base64,AAAA',
];
const TAGS = [
	'<img src=@>', '<img src="@" alt="Map">', "<IMG SRC='@'>", '<img\nsrc="@">', '<img\n> src="@">', '<img/src=@/>', '<iframe src="@">', '<video poster="@" controls>', '<video controls><source src="@"></video>',
	'<img srcset="map.png 1x, @ 2x">', '<img srcset="map.png, @">', '<div style="background:url(@)">', '<td background=@>', '<svg><image href="@"/>', '<style>@import url(@);</style>',
	'<img title="<img src=@>">', '<a title="![x](@)" onclick="x">', '<object data="@">', '<link rel=stylesheet href="@">', '<img src="@', '<img src=', '"@">', '<b class="@">',
	'<div style="x\n">\n', '- <div style="x\n">\n', '> <div>\n> <img\n> src=@', '\n> <p\n> style="background:url(@)"', '<img src="map.png"\n> onerror=run() x', '\n- <div>\n  <img title="x\n">',
	'<div>\n<img\n \nsrc=@>', '\n<p\n \nstyle="background:url(@)">', 'HP <half of §\n> said §',
	'\\<img src="@" width="§">', '\\<b class="§">', '\n\n<!Attention: §', '<!x ', '<![CDATA[',
	'<img src="@" ', '<b\n\n', 'src="@">', '<img alt="\n\n', '<a href="@" ping="@">', '<img src=map.png onerror="x()">', '<image xlink:href="@">',
];
/** What finishes, past a blank line, a tag that did not end: a browser joins the two, and markdown reads each by itself. */
const FINISHES = ['</div style="background:url(@)">', '</p src="@">', '</td background="@">', '<!-- style="background:url(@)" -->', '<!-- src="@" -->', '<? background="@" ?>'];
/** Tags that do not end, with one of those at `¤`, or whatever comes next. */
const UNFINISHED = ['\n\n<div\n\n¤', '\n\n<p\nclass\n\n¤', '\n\n<div> <b\n\n¤', '\n\n> <table\n\n¤', '<img\n\n¤', 'HP <half\n\n¤', '\n\n<table\n\n', '\n\n<div\nclass\n\n'];
/** Tags that read as an address in angle brackets, and closing tags that do not end. */
const DISGUISED = [
	'\n\n<div>\n<xx:y/a="b"style=background:url(@)>', "\n\n<div>\n<xx:y/a='b'onclick=run()>", '\n\n<div>\n<xx:y/title="a>\n\n[z](style=background:url(@);)', '<xx:y/style=background:url(@)>',
	"<https://ok.example/it's>", '<xx:y/a="', '\n\n</div title="', "\n\n</p x='", '</b title="', '</div', '</b\n>', '</b >',
];
const PICTURES = [
	'![Map](@)', '![](@)', '![Map|200](@ "Title")', '![Map][m]', '![m]', '![m][]', '![[@]]', '![[@|200]]', '![[map.png]]', '![a `b](@)', '![a $b](@)',
	'[![Map](@)](https://page.example)', '[x ![Map](@) y](https://page.example)', '![![a](@)](@)', '![Map](\n@)', '![Map](\n> @)', '![', '!', '![Map]', '\\\\![Map](@)',
	'![Map](<@>)', '![Map]( @ )', '![^1]', '![a \\] b](@)', '![a <b>](@)',
	'![a `](map.png)` ][m]', '![a <b title="](map.png)"> ][m]', '![a [[b] ] ](map.png) ]] ][m]', '![m][a[b]]', '![m]'.repeat(20),
];
/** Halves of a link, pictures an author escaped, which are links of their own, and what a tag left open would take in. */
const HALVES = ['](@)', '(@)', '!\\[Map](@)', '\\![Map](@)', '[a](@)', '![a [b](@)', '!%%x%%[Map](@)', '![a ]b](@)', '\n;background:url(@);\n[a](b)', ' [a](src=@?)'];
const DEFINITIONS = ['\n[m]: @\n', '\n\n[m]: @\n\n', '\n> [m]: @\n', '\n[m]:\n@\n', '\n[^1]: note\n', '\n- [m]: <@>\n', '\n\n[^1]: [m]: @\n\n', '\n\n[m]: @![m]\n\n', '\n\n[m]: map.png![m]\n\n'];
const CODE = [
	'```js\n', '\n```js\n', '\n~~~js title\n', '\n````js\n', '\n```\n', '\n~~~\n', '\n> ```js\n', '\n- ```js\n', '\n1. - > ~~~js\n', '\n    ```js\n', '\n\t```js\n', '\n[^1]: ```js\n', '```js a``` b', '\n```a `b``` c\n', '\n```sheet\n',
	'<pre><code class="language-js">', '<code>', '</code>', '<CODE class=x>', '<pre>', '</pre>', '<pre\n', '<code ', '`', '``', '```', '~~~',
	'`= 1 + 1`', '`$= x`', '` = x`', '``= x``', '`\n= x`', '`\n> = x`', '= x', '$= x', '\n= x\n', '\n$= x\n', '\n    = x\n', '\n    $= x\n', '\n\t= x\n', '&#61; x', '&#36;= x',
	'\n\n    \u00a0= x\n', '\n\n    \ufeff$= x\n', '\n\n    \u3000= x\n', '\n\n\t\f= x\n', '\n\n    \u2003$= x\n', '\n- [ ] ```js\n', '\n- [x] ~~~js\n', '\n- [ ]     = x\n', '\n[^1]:     = x\n', '\n\u00a0\n',
	'> <code>a\n> -     </code>\n\n', '\n> <code>\n> 1.      </code>\n\n', '\n- <code>a\n  -     </code>\n\n', '\n\n= x\n', '\n\n    \u2028= x\n', '\n\n    \u2029$= x\n', '`\0= x`', '`$\0= x`', '```\n\0= x\n```\n', '\0', '\u2028',
	'<code>`</code>`', '<code>$</code>$', '<code>[](</code>)', '<code>\n\n[m]: /</code>\n\n', '<code>a\n\n    </code>\n\n', '&#61; x\n',
	'<code><b title="</code>">= x</b></code>', "<code><b title='</code>'>$= x</b></code>", '\\`= x`', '`a` = 15', '\n===\n', '\n=\n', '`$',
];
const OTHER = [
	'<% tp.x %>', '<%', '%>', '%%', '%', '\n%%\n', '$\\bbox[background:url(@)]{x}$', '\\style', '\\require{x}', '$', '$$', '|', '\n| a | `= x` |\n| --- | --- |\n| `$= x` | b |\n',
	'<!--', '-->', '<!-- x -->', '<div>\n<!--\n\n-->', '- <!--\n- -->', '<', '>', '"', "'", '\\', '&', '[', ']', '(', ')', '*', '_', '#', '\n## ', '\n### ', '\n---\n', '<https://ok.example>', '<br>', '<b>', '</b>', '<div>', '\n<div>\n', '</div>', '<sub>2</sub>',
];
/** Display math, open and closed, where a tag, a comment, code, a list or a quote may hide its marks, and marks no two readers need agree on. */
const MATH = [
	'\n$$\n', '\n$$\n', '\n\n$$\n', '\n$$ ', ' $$\n', '$$', '\n$$x+1\n', '\n$$a$$ ', '\n   $$\n', '\n    $$\n', '\n$$$\n', '\n$$$$\n', ' $$$\n', '\\$$\n', '\\\\$$\n', '\n$$ $$\n', '\n$$a\\$$\n', '\n$$a$$$ b\n',
	'\n$$\nx+1\n$$\n', '\n$$\n```\n$$\n', '\n```\n$$\n```\n', '\n> $$\n', '\n- $$\n', '\n<div>\n$$\n</div>\n\n', '\n<pre>\n\n$$\n</pre>\n\n', '\n<b>a</b>\n$$\n', '\n%%\n$$\n%%\n', '\n\n$$\n```js\n', '\t$$\n', '$', '\\$',
	'\n<pre>\n<b>\n$$\n</pre>\n', '\n<b>x</b>\n$$\n```\n$$\n', '\n<div>\n```\n\n', '\n</div>\n```\nx\n```\n\n', '\n<!-- x -->\n- \n   $$\n', '\n\n<!-- x -->\n2. a\n   $$\n', '\n- <b>x</b>\nx\n  $$\n',
	'\n$$x$$\n', '\n$$ $$\n', '\na $x$ b $$\n', '\na $$ b $$\n', '\na \\$5 $$\n', '\n$$\t\n', '\n$$\u00a0\n', '\n- a\n$$\n', '\n1. a\n$$\nx\n', '\n- $$\nx\n$$\n\n', '\n\n- a\n\n$$\n',
];
const BREAKS = ['\n', '\n', '\n\n', ' ', ' ', '\n> ', '\n- ', '\n  ', '\n    ', '\n1. ', '\n> - ', '\r', '\r\n', '\t', '', '', ''];
const LINKS = ['[rules](https://ok.example/a)', '[[Rules]]', '[go](obsidian://open)', '[a](javascript:ok)', 'https://ok.example/b', '[note](note.md)'];

/** What may stand before a line's text, said loosely and on its own, since no reader here knows a task's box. */
const MARKS = String.raw`(?:[^\S\n]|>|[-+*][ \t]|\d+[.)][ \t]|\[[ x]\][ \t]|\[\^[^\]]*\]:)*`;
const LOOSE_FENCE = new RegExp(`(?:^|\\n)${MARKS}(?:\`{3,}[^\`\\n]*[^\`\\s][^\`\\n]*|~{3,}[^\\n]*[^~\\s][^\\n]*)(?=\\n|$)`);
const LOOSE_QUERY = new RegExp(`(?:^|\\n)${MARKS}(?: {4}|\\t)[^\\S\\n]*\\$?=.*`);

export function randomText(random: () => number): { text: string; words: string[] } {
	const of = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T;
	const words: string[] = [];
	const word = (): string => {
		words.push(`word${words.length}x`);
		return words.at(-1) ?? '';
	};
	const groups = [TAGS, UNFINISHED, FINISHES, DISGUISED, PICTURES, PICTURES, HALVES, DEFINITIONS, CODE, CODE, OTHER, LINKS, MATH, MATH];
	const pieces = Array.from({ length: 2 + Math.floor(random() * 10) }, () => {
		const group = of(groups);
		const piece = random() < 0.3 ? word() : of(group);
		const address = (): string => (group === HALVES ? of(ADDRESSES).replace(MARK, 'linked') : of(ADDRESSES));
		return piece.replace('¤', () => of(FINISHES)).replace(/@(?!import)/g, address).replace(/§/g, word) + of(BREAKS);
	});
	return { text: pieces.join(''), words };
}

/** What a player typed: nothing in it loads, unless something before it changes where its quotes pair. */
const TYPED = [
	'He said "yes". <b title="a style=background:url(https://h.example/typed) b">mineword</b>',
	"<div>\n<b title='a style=background:url(https://h.example/typed) onclick=run() b'>mineword</b>\n</div>",
	'Rope, "long", where 5 > 3, mineword.',
];

/**
 * What is wrong with a note that holds two entries' safe texts and a player's own
 * between them and after, in either order: a page drawn whole is where one text can
 * reach into another.
 */
export function pageProblems(one: string, other: string, random: () => number): string[] {
	const typed = TYPED[Math.floor(random() * TYPED.length)] ?? '';
	return [[one, other], [other, one]].flatMap(([first, second]) => {
		const note = `### One\n\n${first}\n\n### Mine\n\n${typed}\n\n### Other\n\n${second}\n\n### Last\n\n${typed}\n`;
		const found = liveIn(note).map((what) => `live: ${what}`);
		const shown = readMarkdown(note).text;
		if (['Mine', 'Other', 'Last'].some((heading) => !shown.includes(heading)) || shown.split('mineword').length !== 3) found.push('hides what comes after it');
		found.push(...openMathIn(note).map((what) => `math takes in: ${JSON.stringify(what)}`));
		return found.map((what) => `${what} IN ${JSON.stringify(note)}`);
	});
}

/** What is wrong with a text said to be safe, for one message with everything in it. */
export function problems(text: string, words: readonly string[]): string[] {
	const { text: out, changes } = safeText(text);
	const again = safeText(out);
	const found = liveIn(out).map((one) => `live: ${one}`);
	if (again.text !== out) found.push(`twice: ${JSON.stringify(again.text)}`);
	if (JSON.stringify(again.changes) !== JSON.stringify(NO_CHANGES)) found.push(`counts twice: ${JSON.stringify(again.changes)}`);
	if (Object.values(changes).some((one) => one < 0)) found.push('counts below none');
	if (out.length > 1000 + 12 * text.length) found.push(`grew: ${text.length} to ${out.length}`);
	found.push(...openMathIn(`${out}\n\n### Other\n`).map((what) => `math takes in: ${JSON.stringify(what)}`));
	if (!readMarkdown(`${out}\n\n### Other\n\nafterword\n`).text.includes('afterword')) found.push('hides what comes after it');
	if (out.includes('\0')) found.push('holds a character some readers drop');
	const fence = LOOSE_FENCE.exec(out)?.[0];
	if (fence !== undefined) found.push(`fence: ${fence}`);
	const query = LOOSE_QUERY.exec(out)?.[0];
	if (query !== undefined) found.push(`indented query: ${query}`);
	const raw = readMarkdown(text.replace(/\r\n?/g, '\n'));
	const written = new Set(raw.links.map(({ href }) => href));
	for (const { href, text: words } of readMarkdown(out).links) {
		// A link the author wrote may be live where broken HTML around it had hidden it.
		const label = words.replace(/\W/g, '\\\\?\\$&');
		const theirs =
			written.has(href) ||
			text.startsWith(`[${words}]`) ||
			new RegExp(`(?:[^!]|(?<!\\\\)(?:\\\\{2})*\\\\!)\\[${label}\\](?!:)`).test(text) ||
			// Behind other text, straight under a line of it, or with more after its address, it defines nothing and is a link.
			new RegExp(`\\S.*(?:\\r\\n?|\\n)?.*\\[${label}\\]:|\\[${label}\\]: *<[^>\\n]*>\\S`).test(text);
		if (href.includes(MARK) && !theirs && /^\s*(?!https?:|data:image\/)[a-z][\w+.-]*:/i.test(href)) found.push(`link: ${href}`);
	}
	const languages = text.split(/\r\n?|\n/).filter((line) => LOOSE_FENCE.test(line)).join();
	// A word after a run of three is a language to some reader, and never shown as text.
	for (const word of words) if (raw.text.includes(word) && !languages.includes(word) && !out.includes(word)) found.push(`lost: ${word}`);
	return found;
}
