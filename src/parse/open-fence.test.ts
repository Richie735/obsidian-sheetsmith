import { describe, expect, it } from 'vitest';
import { afterLine, endsInProse, openFenceAtEnd, opensBlock, OUTSIDE } from './open-fence';

describe('a code block left open at the end', () => {
	it.each<[string, string, string]>([
		['a fence at the margin', 'a\n```js\nx', '```'],
		['one indented up to three columns', 'a\n\n   ```\nx', '```'],
		['tildes, whatever follows them', '~~~~ a ` b\nx\n~~~', '~~~~'],
		['a run shorter than the one that opened it', '````\nx\n```', '````'],
		['the other mark', '```\nx\n~~~', '```'],
		['a closing run with a word after it', '```\nx\n``` js', '```'],
		['a closing run four columns in', '```\nx\n    ```', '```'],
		['one after a list has ended', '- a\n\nb\n\n  ```\nx', '```'],
		['one after a rule, which is no list', '* * *\n  ```\nx', '```'],
		['one after an empty item a blank line ended', '-\n\n  ```\nx', '```'],
		['one under a heading a lone dash makes', 'a\n-\n  ```\nx', '```'],
		['one under a paragraph a marker cannot turn into a list', 'a\n2. b\n   ```\nx', '```'],
		['one at the margin straight after an item', '- a\n```\nx', '```'],
	])('is found: %s', (_what, text, run) => {
		expect(openFenceAtEnd(text)).toBe(run);
	});

	it.each<[string, string]>([
		['a block closed at the margin', '```\nx\n```'],
		['a block closed by an indented fence', '```\nx\n  ```'],
		['a block closed by a longer run', '```\nx\n`````  '],
		['a line that starts with inline code in three backticks', '```code``` and more'],
		['an indented code block', 'a\n\n    ```\n    x'],
		['a block inside a list item, closed there', '- ```\n  x\n  ```'],
		['one the end of its list closes', '1. a\n\n   ```\n   x'],
		['one in an item whose text ran on at the margin', '- item\ntext\n  ```\n  x'],
		['one in a nested item whose text ran on', '- a\n  - b\ntext\n    ```\n    x'],
		['one in an item that starts empty', '-\n  ```\n  x'],
		['one a quote holds', '> ```\n> x'],
		['one in a list a quote holds', '> - a\ntext\n>   ```\n> x'],
		['nothing at all', ''],
	])('is not: %s', (_what, text) => {
		expect(openFenceAtEnd(text)).toBeNull();
	});
});

/** The state after every line of a text but the last, and the last. */
function atLast(text: string): [ReturnType<typeof afterLine>, string] {
	const lines = text.split('\n');
	const last = lines.pop() ?? '';
	return [lines.reduce(afterLine, OUTSIDE), last];
}

describe('whether a line opens a block', () => {
	it.each([
		['at the margin', '```js'],
		['in a quote', '> a\n> ~~~js'],
		['in a list', '- a\n  ```js'],
		['in a list in a quote in a list', '1. - > ```js'],
		['after one that was closed', '```\nx\n```\n```js'],
		['in a list, after one in the item above', '- ```\n  x\n- ```js'],
	])('it does: %s', (_, text) => {
		expect(opensBlock(...atLast(text))).toBe(true);
	});

	it.each([
		['inside another', '````\n```js'],
		['inside another in a list', '- ````\n  ```js'],
		['closing one', '```\nx\n```'],
		['four columns in', 'a\n\n    ```js'],
		['starting with inline code', '```a``` b'],
	])('it does not: %s', (_, text) => {
		expect(opensBlock(...atLast(text))).toBe(false);
	});
});

it('tells a paragraph from code four columns in', () => {
	expect(endsInProse(...atLast('- a\n\n    b'))).toBe(true);
	expect(endsInProse(...atLast('a\n\n    b'))).toBe(false);
});

it('takes a line of a space that is not blank for a paragraph', () => {
	expect(openFenceAtEnd('\u00a0\n2. b\n   ```\nx')).toBe('```');
	expect(openFenceAtEnd(' \n2. b\n   ```\n   x')).toBeNull();
});

describe('display math', () => {
	it.each<[string, string, boolean]>([
		['opens at the margin and under a paragraph', 'a\n$$', true],
		['holds a fence, and is not ended by one', '$$\n```\nx', true],
		['ends at a line that ends in its mark', '$$\na $$  ', false],
		['goes on past a mark with text after it', '$$\na\n$$ b', true],
		['goes on past a line with another mark in it', '$$\na $x$ b $$\n$$x$$', true],
		['goes on past a mark with any other space after it', '$$\na\n$$\t\n$$\u00a0', true],
		['may go on under one line with a third mark in it', '$$\\text{if $y$}$$', true],
		['is no block where text and another mark follow', '$$a$$ b', false],
		['does not end at a mark with a backslash of its own on its line', '$$a\\$$', true],
		['is no block in code, or four columns in', '```\n$$\n```\n\n    $$', false],
		['ends with the list it is in', '- $$\n  a\n\nb', false],
		['ends the list it is no part of', '- a\n$$', true],
	])('%s', (_, text, math) => {
		expect(text.split('\n').reduce(afterLine, OUTSIDE).math).toBe(math);
	});

	it('hides a fence from what comes after it', () => {
		expect(openFenceAtEnd('$$\n```\n$$')).toBeNull();
		expect(openFenceAtEnd('$$\n```\n$$\n```')).toBe('```');
		expect(openFenceAtEnd('- $$\n  ```\n\n~~~')).toBe('~~~');
	});
});

it('reads a line of a million quotes', () => {
	expect(openFenceAtEnd(`${'>'.repeat(1_000_000)}\n\n\`\`\`\nx`)).toBe('```');
});
