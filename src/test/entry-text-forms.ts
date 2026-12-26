/*
 * The table of `docs/features/safe-entry-text.md`, **Before and after**, a row
 * each: what an entry holds, what a reader gets, and what is counted for the
 * preview's notes. Read by the rule's own test, by the test that the independent
 * reader is not blind, and by the harness.
 */

import type { TextChanges } from '../types';

export interface EntryTextForm {
	/** The row's own name, which its test finds it by. A row that shows several forms has a case for each. */
	readonly form: string;
	readonly before: string;
	readonly after: string;
	readonly counts?: Partial<TextChanges>;
	/** Whether the raw form runs or loads something where the independent reader can see it. */
	readonly live: boolean;
}

export const WEB = 'https://h.example';
const web = (path: string): string => `${WEB}/${path}`;
const link = (path: string): string => `[${web(path)}](${web(path)})`;
const anchor = (path: string, text = web(path)): string => `<a href="${web(path)}">${text}</a>`;

const row = (form: string, before: string, after: string, counts: Partial<TextChanges> = {}, live = true): EntryTextForm => ({
	form,
	before,
	after,
	counts,
	live,
});
/** A form that stays, byte for byte. */
const same = (form: string, text: string): EntryTextForm => row(form, text, text, {}, false);

const STYLE = `style="height:40px;background:url(${web('b.png')})"`;
/** A tag with a blank line in it, whose `<` is the last before that. */
const unfinished = (text: string, live = true): EntryTextForm =>
	row('Tag finished past a blank line', text, text.replace(/<(?=[a-z]+(?:\nclass)?\n\n)/, '&lt;'), {}, live);

export const ENTRY_TEXT_FORMS: readonly EntryTextForm[] = [
	row('Backtick block', '```dataviewjs\nrun()\n```', '```\nrun()\n```', { blocks: 1 }),
	row('Tilde block', '~~~js title\nrun()\n~~~', '~~~\nrun()\n~~~', { blocks: 1 }),
	row('Longer fence', '````js\nrun()\n````', '````\nrun()\n````', { blocks: 1 }),
	row('In a quote or callout', '> [!note]\n> ```js\n> run()\n> ```', '> [!note]\n> ```\n> run()\n> ```', { blocks: 1 }),
	row('In a list', '- ```js\n  run()\n  ```', '- ```\n  run()\n  ```', { blocks: 1 }),
	row('Deeper in a list', '1. - > ~~~js\n     > run()\n     > ~~~', '1. - > ~~~\n     > run()\n     > ~~~', { blocks: 1 }),
	row('Inside another block', '````\n```js\n````', '````\n\\```js\n````', {}, false),
	row('Indented four columns, outside a list', 'a\n\n    ```js', 'a\n\n    \\```js', {}, false),
	row('`sheet` block', '```sheet\na: 1\n```', '```\na: 1\n```', { blocks: 1 }),
	same('Block with no language', '```\na\n```'),
	row('Inline code in three backticks at a line start', '```js a``` b', '`js a` b', {}, false),
	row('HTML code block', '<pre><code class="language-js">run()</code></pre>', '<pre><code>run()</code></pre>', { blocks: 1 }),
	row('HTML code block that starts with a query', '<pre><code>= 1 + 1</code></pre>', '<pre><code>&#92;= 1 + 1</code></pre>', { blocks: 1 }),
	row('Plain block that starts with a query', '```\n$= dv.x\n```', '```\n\\$= dv.x\n```', { blocks: 1 }),
	row('Plain block that starts with a query', '```\n= 1 + 1\n```', '```\n\\= 1 + 1\n```', { blocks: 1 }),
	same('Inline code', '`dice: 8d6`'),
	same('Inline code before an equals sign', '`AC` = 15'),
	row('Inline query', '`= 1 + 1`', '`\\= 1 + 1`', { queries: 1 }),
	row('Inline JavaScript', '`$= dv.x`', '`\\$= dv.x`', { scripts: 1 }),
	row('The same in HTML', '<code>&#36;= x</code>', '<code>&#92;&#36;= x</code>', { scripts: 1 }),
	row('The same in HTML', '<code>= 1 + 1</code>', '<code>&#92;= 1 + 1</code>', { queries: 1 }),
	row('Web picture', `![Map](${web('m.png')})`, `[Map](${web('m.png')})`, { web: 1 }),
	row('With a size', `![Map|200](${web('m.png')})`, `[Map](${web('m.png')})`, { web: 1 }),
	row('No text', `![](${web('m.png')})`, link('m.png'), { web: 1 }),
	row('Page or video', '![](https://www.youtube.com/watch?v=x)', '[https://www.youtube.com/watch?v=x](https://www.youtube.com/watch?v=x)', { web: 1 }),
	row('Starts with `//`', '![Map](//h.example/m.png)', `[Map](${web('m.png')})`, { web: 1 }),
	row('Encoded', '![Map](https&#58;//h.example/m.png)', `[Map](${web('m.png')})`, { web: 1 }),
	row('`file:`, in any case', '![Map](FILE://h.example/m.png)', '\\!\\[Map\\](FILE\\://h.example/m.png)', { pictures: 1 }),
	row('`javascript:`', '![x](javascript:run())', '\\!\\[x\\](javascript\\:run())', { pictures: 1 }),
	row('`obsidian:`', '![x](obsidian://open?vault=v)', '\\!\\[x\\](obsidian\\://open?vault=v)', { pictures: 1 }),
	row('Another scheme in an embed', '![[obsidian://open]]', '\\!\\[\\[obsidian\\://open\\]\\]', { pictures: 1 }),
	row('Reference, web', `![Map][m]\n\n[m]: ${web('m.png')}`, `[Map](${web('m.png')})\n\n[m]: ${web('m.png')}`, { web: 1 }),
	row('Reference, another scheme', '![Map][m]\n\n[m]: file:///m.png', '\\!\\[Map\\](file\\:///m.png)\n\n[m]: file:///m.png', { pictures: 1 }),
	row('Reference, vault', '![Map][m]\n\n[m]: map.png', '![Map](map.png)\n\n[m]: map.png', {}, false),
	row('Reference, undefined', 'Hurrah![sic]', 'Hurrah\\![sic]', {}, false),
	row('Picture inside a link', `[![Map](${web('m.png')})](${web('page')})`, `[Map](${web('page')}) ${link('m.png')}`, { web: 1 }),
	row('Another scheme inside a link', `[![x](javascript:run())](${web('page')})`, `[\\!\\[x\\](javascript\\:run())](${web('page')})`, { pictures: 1 }),
	row('Picture inside a picture', `![![a](${web('1.png')})](${web('2.png')})`, `\\![[a](${web('1.png')})](${web('2.png')})`, { web: 2 }),
	row('Web address in an embed', `![[${web('m.png')}]]`, link('m.png'), { web: 1 }),
	row('Split by a comment', `!%%x%%[Map](${web('m.png')})`, `!\\%\\%x\\%\\%[Map](${web('m.png')})`),
	row('`!` in front', `Look!![Map](${web('m.png')})`, `Look\\![Map](${web('m.png')})`, { web: 1 }),
	same('Vault pictures and embeds', '![[map.png|200]]'),
	same('Vault pictures and embeds', '![Map](art/map.png)'),
	row('`<img>`', `<img src="${web('m.png')}" alt="Map">`, anchor('m.png', 'Map'), { web: 1 }),
	same('`<img>` in the vault', '<img src="art/map.png">'),
	row('`srcset`', `<img srcset="${web('1.png')} 1x, ${web('2.png')} 2x">`, `${anchor('1.png')} ${anchor('2.png')}`, { web: 2 }),
	row('`<iframe>`, `<embed>`, `<object>`', `<iframe src="${web('p')}"></iframe>`, `${anchor('p')}</iframe>`, { web: 1 }),
	row('`<iframe>`, `<embed>`, `<object>`', `<embed src="${web('p')}">`, anchor('p'), { web: 1 }),
	row('`<iframe>`, `<embed>`, `<object>`', `<object data="${web('p')}"></object>`, `${anchor('p')}</object>`, { web: 1 }),
	row('The same with another scheme', '<iframe src="javascript:run()"></iframe>', '&lt;iframe src="javascript&#58;run()"></iframe>', { tags: 1 }),
	row('`<video>`, `<audio>`, `<source>`, `<track>`', `<video poster="${web('p.png')}" controls>`, anchor('p.png'), { web: 1 }),
	row('`<video>`, `<audio>`, `<source>`, `<track>`', `<audio src="${web('a.mp3')}" controls>`, anchor('a.mp3'), { web: 1 }),
	row('`<video>`, `<audio>`, `<source>`, `<track>`', `<source src="${web('a.mp3')}">`, anchor('a.mp3'), { web: 1 }),
	row('`<video>`, `<audio>`, `<source>`, `<track>`', `<track src="${web('a.vtt')}">`, anchor('a.vtt'), { web: 1 }),
	row('`<input type="image">`', `<input type="image" src="${web('b.png')}">`, anchor('b.png'), { web: 1 }),
	row('`<link>`', `<link rel="stylesheet" href="${web('s.css')}">`, anchor('s.css'), { web: 1 }),
	row('`<style>`', `<style>@import url(${web('s.css')});`, `&lt;style>@import url(${web('s.css')});`, { tags: 1 }),
	row('`<svg>`', `<svg><image href="${web('m.svg')}"/></svg>`, `&lt;svg>${anchor('m.svg')}</svg>`, { tags: 1, web: 1 }),
	row('`style` attribute', `<div style="background:url(${web('b.png')})">Hi</div>`, `${anchor('b.png')}Hi</div>`, { web: 1 }),
	row('`background`', `<table><tr><td background="${web('b.png')}">`, `<table><tr>${anchor('b.png')}`, { web: 1 }),
	...[
		`<div\n\n</div ${STYLE}>`,
		`<table\n\n</div background="${web('b.png')}">\n<tr><td>Hello</td></tr></table>`,
		`<div\n\n<!-- ${STYLE} -->\nHello`,
		`<p\n\n</p ${STYLE}>Words`,
		`<div\nclass\n\n</div ${STYLE}>`,
		`<div> <b\n\n</p ${STYLE}>`,
	].map((text) => unfinished(text)),
	// No block to a reader of markdown, so nothing loads. The rule does not ask.
	unfinished(`<br> <b\n\n</b ${STYLE}>`, false),
	...[
		['a="b"style=height:40px;background:url(//h.example/b.png)>', 'a="b"style=height&#58;40px;background&#58;url(//h.example/b.png)>'],
		["a='b'style=height:40px;background:url(//h.example/b.png)>", "a='b'style=height&#58;40px;background&#58;url(//h.example/b.png)>"],
		['a="b"onclick=run()>', 'a="b"onclick=run()>'],
	].map(([before = '', after = '']) => row('Tag that reads as an address', `<div>\n<xx:y/${before}`, `<div>\n&lt;xx&#58;y/${after}`, { tags: 1 })),
	row(
		'Tag that reads as an address',
		'<div>\n<xx:y/title="a>\n\n[z](style=height:40px;background:url(//h.example/b.png);)',
		'<div>\n&lt;xx:y/title="a>\n\n[z](style=height:40px;background:url(//h.example/b.png);)',
	),
	row('Closing tag that never ends', 'Rope.</div title="', 'Rope.&lt;/div title="', {}, false),
	row('A `<` before a word', 'HP <half', 'HP &lt;half', {}, false),
	same('Harmless HTML', 'H<sub>2</sub>O<br>'),
	same('Harmless HTML', '<span style="color: red">Red</span>'),
	row('Math that takes CSS', `$\\bbox[background: url(${web('b.png')})]{x}$`, `$\\ bbox[background: url(${web('b.png')})]{x}$`, { math: 1 }),
	row('Math left open', '$$x+1\nmore', '\\$\\$x+1\nmore', {}, false),
	row('Math left open after some that ends', '$$\na\n$$\n\n$$\nb', '\\$\\$\na\n\\$\\$\n\n\\$\\$\nb', {}, false),
	same('Math that ends', '$$x+1$$'),
	same('Math that ends', '$$\nx+1\n$$'),
	row('Templater', '<% tp.x %>', '<\\% tp.x %>', { commands: 1 }),
];

/** One text with something for every note a preview can hold, and ordinary text beside it. */
export const STRAY_TEXT = [
	'Salt and driftwood, with `AC` = 15.',
	'![[map.png|40]]',
	'```dataviewjs\nrun()\n```',
	'High water at `$= dv.tide`, low at `= this.tide`.',
	`![The coast](${web('coast.png')})`,
	'![The cave](file:///cave.png)',
	'<iframe src="javascript:run()"></iframe>',
	'$\\style{color: red}{x}$',
	'<% tp.date.now() %>',
].join('\n\n');

export const STRAY_TEXT_SAFE = [
	'Salt and driftwood, with `AC` = 15.',
	'![[map.png|40]]',
	'```\nrun()\n```',
	'High water at `\\$= dv.tide`, low at `\\= this.tide`.',
	`[The coast](${web('coast.png')})`,
	'\\!\\[The cave\\](file\\:///cave.png)',
	'&lt;iframe src="javascript&#58;run()"></iframe>',
	'$\\ style{color: red}{x}$',
	'<\\% tp.date.now() %>',
].join('\n\n');

export const STRAY_NOTES = [
	'1 code block is shown as plain code.',
	'1 inline Dataview script will not run.',
	'1 inline Dataview query will not run.',
	'1 web picture or embed is shown as a link.',
	'1 picture or embed does not show.',
	'1 HTML tag is shown as text.',
	'1 math command is shown as text.',
	'1 Templater command will not run.',
];
