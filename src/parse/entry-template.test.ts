import { describe, expect, it } from 'vitest';
import { EntryValue } from '../types';
import { entryBody, fillTemplate, safeBody, templateFields } from './entry-template';

const values = (held: Record<string, EntryValue>): Map<string, EntryValue> =>
	new Map(Object.entries(held));

const KIND = {
	fields: [
		{ id: 'level', name: 'Level', type: 'number' as const, filter: false },
		{ id: 'text', name: 'Text', type: 'prose' as const, filter: false },
		{ id: 'stronger', name: 'Stronger casts', type: 'prose' as const, filter: false },
	],
};

describe('fillTemplate', () => {
	const template = '{text}\n\n**Stronger casts.** {stronger}\n\n*{paths}*';

	it('fills each field, a list with commas and a flag as a word', () => {
		expect(
			fillTemplate(template, values({ text: 'One.', stronger: 'Two.', paths: ['Ash', 'Tide'] })),
		).toBe('One.\n\n**Stronger casts.** Two.\n\n*Ash, Tide*');
		expect(fillTemplate('{a} {b} {c}', values({ a: true, b: false, c: 0 }))).toBe('yes no 0');
	});

	it('drops a line whose value is missing, and leaves one blank line there', () => {
		expect(fillTemplate(template, values({ text: 'One.', paths: ['Ash'] }))).toBe('One.\n\n*Ash*');
		expect(fillTemplate(template, values({ text: 'One.' }))).toBe('One.');
		expect(fillTemplate(template, values({ paths: ['Ash'] }))).toBe('*Ash*');
		expect(fillTemplate('{a}, {b}', values({ a: 'x' }))).toBe('');
	});

	it('keeps the blank lines the author wrote elsewhere', () => {
		expect(fillTemplate('a\n\n\nb\n{gone}\nc', values({}))).toBe('a\n\n\nb\nc');
	});

	it('leaves braces that name no field as text', () => {
		expect(fillTemplate('{ text } {} {a b} {-x} {text}', values({ text: 'x' }))).toBe(
			'{ text } {} {a b} {-x} x',
		);
		expect(templateFields('{ text } {-x} {text} {stronger} {text}')).toEqual(['text', 'stronger']);
	});

	it('does not fill a brace a value brought with it', () => {
		expect(fillTemplate('{a}', values({ a: '{b}', b: 'x' }))).toBe('{b}');
	});

	it('finds nothing inherited', () => {
		expect(fillTemplate('{constructor}', values({}))).toBe('');
	});
});

describe('entryBody', () => {
	it('is every prose field in order where there is no template', () => {
		const held = values({ stronger: 'Two.', level: 1, text: 'One.' });
		expect(entryBody('', KIND, held)).toBe('One.\n\nTwo.');
		expect(entryBody('  ', KIND, values({ level: 1 }))).toBe('');
	});
});

describe('safeBody', () => {
	it('puts a backslash before a line that starts a section or a record', () => {
		expect(safeBody('## One\n### Two\n#### Three\n##Four')).toBe(
			'\\## One\n\\### Two\n#### Three\n##Four',
		);
	});

	it('does so inside a code block too', () => {
		expect(safeBody('~~~\n## One\n~~~')).toBe('~~~\n\\## One\n~~~');
	});

	it('opens a sheet block as a plain one, and closes nothing by it', () => {
		expect(safeBody('```sheet\na: 1\n```')).toBe('```\na: 1\n```');
		expect(safeBody('```\n```sheet\n```')).toBe('```\n\\```sheet\n```');
	});

	it.each(['```', '~~~~', '```js'])('closes a block %s leaves open', (opening) => {
		const run = opening.replace(/[a-z]/g, '');
		expect(safeBody(`a\n${opening}\ncode`)).toBe(`a\n${opening}\ncode\n${run}`);
		expect(safeBody(`a\n${opening}\ncode\n${run}\nb`)).toBe(`a\n${opening}\ncode\n${run}\nb`);
	});

	it('closes an indented one, and adds nothing to prose that closed its own', () => {
		expect(safeBody('a\n\n  ```\ncode')).toBe('a\n\n  ```\ncode\n```');
		for (const closed of ['```\ncode\n  ```\nb', '```code``` leads this line.', '- One\n\n  ```\n  code\n  ```']) {
			expect(safeBody(closed)).toBe(closed);
		}
	});
});
