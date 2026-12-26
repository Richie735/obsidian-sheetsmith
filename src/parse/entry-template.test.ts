import { describe, expect, it } from 'vitest';
import { EntryValue } from '../types';
import { entryBody, fillTemplate, templateFields } from './entry-template';
import { NO_CHANGES } from './safe-text-changes';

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
		expect(entryBody('', KIND, held)).toEqual({ text: 'One.\n\nTwo.', changes: NO_CHANGES });
		expect(entryBody('  ', KIND, values({ level: 1 })).text).toBe('');
	});

	it('makes the layout\'s own template safe', () => {
		const { text, changes } = entryBody('```js\nrun()\n```\n\n![Map](https://h.example/m.png) {text}', KIND, values({ text: 'One.' }));
		expect(text).toBe('```\nrun()\n```\n\n[Map](https://h.example/m.png) One.');
		expect(changes).toEqual({ ...NO_CHANGES, blocks: 1, web: 1 });
	});

	it('makes safe what two values make only once they are joined', () => {
		const held = values({ text: 'See ![Map]', stronger: '(https://h.example/m.png)' });
		expect(entryBody('{text}{stronger}', KIND, held)).toEqual({ text: 'See [Map](https://h.example/m.png)', changes: { ...NO_CHANGES, web: 1 } });
		const code = values({ text: '`', stronger: '= x`' });
		expect(entryBody('{text}{stronger}', KIND, code).text).toBe('`\\= x`');
	});
});
