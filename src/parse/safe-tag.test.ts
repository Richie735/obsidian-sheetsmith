import { describe, expect, it } from 'vitest';
import { expectSafe } from '../test/made-safe';
import { liveIn } from '../test/markdown-reader';
import { safeText } from './safe-text';
import { NO_CHANGES } from './safe-text-changes';

const M = 'https://h.example/m.png';
const LINK = `<a href="${M}">${M}</a>`;

describe('a tag that loads from the web', () => {
	it.each([
		['in upper case', `<IMG SRC="${M}" ALT="Map">`, `<a href="${M}">Map</a>`],
		['in single quotes', `<img src='${M}'>`, LINK],
		['with no quotes', `<img src=${M}>`, LINK],
		['encoded', '<img src="&#104;ttps://h.example/m.png">', LINK],
		['with backslashes', '<img src="\\\\h.example\\m.png">', LINK],
		['said by its title', `<iframe src="${M}" title="A *film*" allowfullscreen></iframe>`, `<a href="${M}">A &#42;film&#42;</a></iframe>`],
		['with a style of its own', `<img src="${M}" style="width: 2px">`, LINK],
	])('is a link: %s', (_, before, after) => {
		expectSafe(before, after, { web: 1 });
	});

	it('says what its text would do to markdown as entities', () => {
		expectSafe(`<img alt="![x](y) \`= z\` &lt;b&gt;" src="${M}">`, `<a href="${M}">&#33;&#91;x&#93;(y) &#96;= z&#96; &#60;b&#62;</a>`, { web: 1 });
	});

	it.each([
		['over several lines', `<img\n  src="${M}">`, `&lt;img\n  src="${M}">`],
		['harmless, over several lines', '<span\n  class="x">a</span>', '&lt;span\n  class="x">a</span>'],
		['with a slash for a space', `<img/src="${M}"/>`, `&lt;img/src="${M}"/>`],
		['split by the mark of the quote it is in', `> <img\n> src="${M}">`, `> &lt;img\n> src="${M}">`],
		['with another address in the vault', `<img src="map.png" srcset="${M} 2x">`, `&lt;img src="map.png" srcset="${M} 2x">`],
	])('is text where a link would be hard to make: %s', (_, before, after) => {
		expectSafe(before, after, { tags: 1 });
	});

	it('is told of a source at the end of each comma', () => {
		expectSafe(`<img srcset="map.png, ${M}">`, `&lt;img srcset="map.png, ${M}">`, { tags: 1 });
	});
});

describe('a tag of another scheme, or with no address', () => {
	it.each([
		['file:', '<img src="file:///m.png">', '&lt;img src="file&#58;///m.png">'],
		['obsidian:', '<img src="obsidian://x">', '&lt;img src="obsidian&#58;//x">'],
		['a page in the address', '<iframe src="data:text/html,x">', '&lt;iframe src="data&#58;text/html,x">'],
		['a page as an attribute', '<iframe srcdoc="Hello">', '&lt;iframe srcdoc="Hello">'],
		['an event', '<b onclick="x()">a</b>', '&lt;b onclick="x()">a</b>'],
		['a link written in an attribute', '<img alt="[x](javascript:run())" src="file:///m">', '&lt;img alt="&#91;x&#93;(javascript&#58;run())" src="file&#58;///m">'],
		['a style that hides what it loads', `<b style="background: u\\72l(${M})">a</b>`, `&lt;b style="background&#58; u&#92;72l(${M})">a</b>`],
	])('is text: %s', (_, before, after) => {
		expectSafe(before, after, { tags: 1 });
	});
});

describe('a player that loads through what is inside it', () => {
	it.each([
		['a video', `<video controls><source src="${M}"></video>`, `&lt;video controls>${LINK}</video>`],
		['a sound', `<audio><source src="${M}"></audio>`, `&lt;audio>${LINK}</audio>`],
	])('is text, or its link would be hidden in it: %s', (_, before, after) => {
		expectSafe(before, after, { tags: 1, web: 1 });
	});
});

describe('a tag that never ends', () => {
	it('is escaped, and not counted, since markdown shows it as text already', () => {
		expectSafe(`<img src="${M}`, `&lt;img src="${M}`);
		expectSafe('<img alt="\n\nb', '&lt;img alt="\n\nb');
	});

	it('is escaped where a blank line does not end it', () => {
		expectSafe(`<pre>\n<img\n\nsrc=${M}>\n</pre>`, `<pre>\n&lt;img\n\nsrc=${M}>\n</pre>`, { tags: 1 });
		expectSafe(`<pre\n\n<img/src=${M}>\n">\n</pre>`, `&lt;pre\n\n&lt;img/src=${M}>\n">\n</pre>`, { tags: 1 });
	});

	it('is escaped where a line holding only a space comes first, which ends it to some readers alone', () => {
		expectSafe(`<div>\n<img\n \nsrc=${M}>`, `<div>\n&lt;img\n \nsrc=${M}>`, { tags: 1 });
		expectSafe(`<p\n \nstyle="background:url(${M})">`, `&lt;p\n \nstyle="background:url(${M})">`, { tags: 1 });
	});

	it('is escaped where it closes one, which would take in what follows up to a quote', () => {
		expectSafe('</div title="\n\na', '&lt;/div title="\n\na');
		expectSafe('a</b\n>', 'a&lt;/b\n>');
		expectSafe('a \\</b title="', 'a &lt;/b title="');
		for (const text of ['<b>a</b >', '<b>a</B>', '<div>a</div\t>', '<p>a</p class="x > y">']) expectSafe(text, text);
	});

	it('is escaped where nothing follows that could, and reads the same', () => {
		expectSafe('HP <half', 'HP &lt;half');
		expectSafe('`if x <y`', '`if x &lt;y`');
		expectSafe('```\nif x <y\n```', '```\nif x &lt;y\n```');
		expectSafe('$a<b$', '$a&lt;b$');
	});

	it('is text where it would take in what a note holds after it', () => {
		expectSafe('<pre>a', '&lt;pre>a', { tags: 1 });
		expectSafe('a <!-- b', 'a &lt;!-- b', { tags: 1 });
		expectSafe('Cold iron.\n\n<!Attention: brittle', 'Cold iron.\n\n&lt;!Attention: brittle', { tags: 1 });
		expectSafe('<!Attention: brittle>', '<!Attention: brittle>');
	});

	it('is text where a comment goes on past its line, since what is around it may end before it does', () => {
		expectSafe('<div>\n<!-- a\n\nb -->', '<div>\n&lt;!-- a\n\nb -->', { tags: 1 });
		expectSafe('- <!-- a\n- b -->', '- &lt;!-- a\n- b -->', { tags: 1 });
		expectSafe('<!-- a --> b <!---->', '<!-- a --> b <!---->');
	});
});

describe('a tag that does not end on its own line', () => {
	it.each([
		['whose rest is on a quote\'s next line', `> <div>\n> <img\n> src=${M}`, `> <div>\n> &lt;img\n> src=${M}`],
		['with a style there', `> [!note] Rope\n> <p\n> style="background:url(${M})"`, `> [!note] Rope\n> &lt;p\n> style="background:url(${M})"`],
		['with an event there', '> <div>\n> <img src="map.png"\n> onerror=run() x', '> <div>\n> &lt;img src="map.png"\n> onerror=run() x'],
		['whose quote ends first', '> <div style="x\n">\n;background:url(//h.example/x.png);\n[a](b)', '> &lt;div style="x\n">\n;background:url(//h.example/x.png);\n[a](b)'],
		['whose list ends first', '- <div style="x\n">\n;background:url(//h.example/x.png);\n[a](b)', '- &lt;div style="x\n">\n;background:url(//h.example/x.png);\n[a](b)'],
		['that takes in a link', '- <div>\n  <img title="x\n"> [a](src=//h.example/x.png?)', '- <div>\n  &lt;img title="x\n"> [a](src=//h.example/x.png?)'],
	])('is text: %s', (_, before, after) => {
		expect(safeText(before).text).toBe(after);
		expect(liveIn(after)).toEqual([]);
		expect(safeText(after)).toEqual({ text: after, changes: NO_CHANGES });
	});

	it('is counted only where markdown would have read a tag', () => {
		expectSafe('HP <half\nand more\nlines', 'HP &lt;half\nand more\nlines');
		expectSafe('HP <half\nis "low", 5 > 3', 'HP &lt;half\nis "low", 5 > 3');
		expectSafe('HP <half of it\n> said he', 'HP &lt;half of it\n> said he');
		expectSafe('HP <half ](https://h.example)', 'HP &lt;half ](https://h.example)');
	});
});

describe('a `<` behind a backslash', () => {
	it('is text already, so no word of it is lost and nothing is counted', () => {
		expectSafe(`\\<img src="${M}" alt="word">`, `&lt;img src="${M}" alt="word">`);
		expectSafe('\\<half is "low"', '&lt;half is "low"');
		expectSafe('\\<code>= 1</code>', '&lt;code>= 1</code>');
	});

	it('stays where it is a tag that may', () => {
		expectSafe('\\<b>a</b> \\<sub>', '\\<b>a</b> \\<sub>');
	});
});

describe('a tag inside another', () => {
	it('reads the same in its quotes, and is no tag', () => {
		expectSafe(`<a title="<img src=${M}>" href="note.md">x</a>`, `<a title="&lt;img src=${M}>" href="note.md">x</a>`);
	});
});

describe('a code element', () => {
	it.each([
		['with a query past a tag', '<code><b>a</b>= 1</code>', '&lt;code><b>a</b>= 1</code>', { tags: 1 }],
		['with one on a later line', '<code>a\n= 1</code>', '&lt;code>a\n= 1</code>', { tags: 1 }],
		['with a tag that keeps it open', '<code><p>a</code>', '&lt;code><p>a</code>', { tags: 1 }],
		['with a query behind a tag\'s quotes', '<code><b title="</code>">= 1+1</b></code>', '&lt;code><b title="</code>">= 1+1</b></code>', { tags: 1 }],
		['behind single ones', "<code><b title='</code>'>= 1+1</b></code>", "&lt;code><b title='</code>'>= 1+1</b></code>", { tags: 1 }],
		['with JavaScript there', '<code><b title="</code>">$= dv.x</b></code>', '&lt;code><b title="</code>">$= dv.x</b></code>', { tags: 1 }],
		['with its end behind a backtick', '<code>`</code>`\n\n= 1', '&lt;code>`</code>`\n\n\\= 1', { tags: 1 }],
		['with its end behind a dollar', '<code>$</code>$\n\n= 1', '&lt;code>$</code>$\n\n= 1', { tags: 1 }],
		['with its end in a link', '<code>[](</code>)= 1', '&lt;code>[](</code>)= 1', { tags: 1 }],
		['with its end in a definition', '<code>\n\n[m]: /</code>\n\n= 1', '&lt;code>\n\n[m]: /</code>\n\n= 1', { tags: 1 }],
		['with its end in a block of its own', '<code>a\n\n    </code>\n\n= 1', '&lt;code>a\n\n    </code>\n\n= 1', { tags: 1 }],
		['with its end in a block four columns into a quoted list', '> <code>a\n> -     </code>\n\n= 1 + 1', '> &lt;code>a\n> -     </code>\n\n= 1 + 1', { tags: 1 }],
		['with it in a numbered one', '> <code>a\n> 1.      </code>\n\n$= x', '> &lt;code>a\n> 1.      </code>\n\n\\$= x', { tags: 1 }],
		['with it in a list in a list', '- <code>a\n  -     </code>\n\n= 1 + 1', '- &lt;code>a\n  -     </code>\n\n= 1 + 1', { tags: 1 }],
		['over two lines, harmless too', '<pre><code>let a = 1;\nlet b = 2;</code></pre>', '<pre>&lt;code>let a = 1;\nlet b = 2;</code></pre>', { tags: 1 }],
		['with its end in a fence', '<code>a\n~~~\n</code>\n~~~\n\n= 1', '&lt;code>a\n~~~\n</code>\n~~~\n\n\\= 1', { tags: 1 }],
		['that is never closed', 'Use <code> here', 'Use &lt;code> here', { tags: 1 }],
		['in a block that said a language, counted once', '<pre class="x"><code class="language-js">= 1</code></pre>', '<pre><code>&#92;= 1</code></pre>', { blocks: 1 }],
		['with an address', `<code style="background: url(${M})">a</code>`, `${LINK}a</code>`, { web: 1 }],
	])('is safe: %s', (_, before, after, counts) => {
		expectSafe(before, after, counts);
	});

	it('stays where what it holds is no query', () => {
		for (const text of ['<code>x = 3</code>', '<code>"a" = 3</code>', '<code>a<br>b</code>', '<pre><code>let a = 1;</code></pre>']) expectSafe(text, text);
	});
});

describe('what stays', () => {
	it.each([
		'<details open><summary>More</summary>Hidden</details>',
		'<span style="color: rgb(1, 2, 3); width: calc(1px + 2px)">a</span>',
		'<video src="clip.mp4" controls muted></video>',
		'<a href="javascript:x" target="_blank" rel="noopener">y</a>',
		'<table align="center" data-x="y"><tr><td colspan="2" aria-label="z">a</td></tr></table>',
		'<https://h.example/a=b> <mailto:a@h.example> <a@h.example>',
		'<img src="data:image/png;base64,AAAA">',
	])('%s', (text) => {
		expectSafe(text, text);
	});

	it('is an address with a quote in it, unless a value could end there', () => {
		for (const text of ["<https://h.example/Baldur's_Gate>", '<https://h.example/?c=1&d=e#f>']) expectSafe(text, text);
		expectSafe("<https://h.example/?q=it's>", "&lt;https://h.example/?q=it's>", { tags: 1 });
	});

	it('is not an address a browser would read a style in', () => {
		expectSafe(`<https:/style=background:url(//h.example/m.png)>`, `&lt;https:/style=background&#58;url(//h.example/m.png)>`, { tags: 1 });
	});
});
