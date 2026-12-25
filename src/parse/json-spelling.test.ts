import { describe, expect, it } from 'vitest';
import { restored, spellingOf } from './json-spelling';
import { newJson, Spelling } from './json-splice';

describe('what parsing loses of the numbers in a text', () => {
	it('is nothing where each is what its value prints', () => {
		expect(spellingOf('{ "a": [1, -2.5, 1e+21, 0], "b": "2.50" }')).toBeUndefined();
	});

	it('is the characters of each other one, where it is, and nothing beside', () => {
		expect(spellingOf('{ "text": "long 2.50", "a": [1, { "n": 2.50 }], "b": 1.0, "c": { "d": -0.0 }, "e": 1e999 }')).toEqual({
			a: { 1: { n: '2.50' } }, b: '1.0', c: { d: '-0.0' }, e: '1e999',
		});
	});

	it('is of the last of two equal keys, as the value is', () => {
		expect(spellingOf('{ "a": 1.0, "a": 2.50 }')).toEqual({ a: '2.50' });
		expect(spellingOf('{ "a": 1.0, "a": 2 }')).toBeUndefined();
	});

	it('is nothing of a number deeper than anyone writes, and still the others', () => {
		const deep = (levels: number): string => `${'['.repeat(levels)}2.50${']'.repeat(levels)}`;
		expect(spellingOf(`{ "a": ${deep(5000)}, "b": 1.0 }`)).toEqual({ b: '1.0' });
		expect(newJson(JSON.parse(deep(90)), spellingOf(deep(90)))).toContain('2.50');
	});
});

describe('a value written with a spelling', () => {
	const text = '{ "a": 2.50, "b": [1e3, "2.50"], "c": 12345678901234567891, "d": 1e999, "e": -0 }';
	const value = JSON.parse(text) as unknown;

	it('has the characters its text had', () => {
		expect(newJson(value, spellingOf(text)).replace(/\s+/g, ' ')).toBe(`${text} `);
	});

	it('has them after a store of JSON held both', () => {
		const [held, spelling] = JSON.parse(JSON.stringify([value, spellingOf(text)])) as [unknown, Spelling];
		expect(held).toMatchObject({ d: null });
		expect(restored(held, spelling)).toEqual({ ...(value as object), e: 0 });
		expect(newJson(restored(held, spelling), spelling)).toBe(newJson(value, spellingOf(text)));
	});

	it.each<[string, unknown, unknown]>([
		['it is another number by now', 3, '2.50'],
		['it is a text by now', '2.5', '2.50'],
		['it is nothing', null, '2.50'],
		['they are no number of JSON', 16, '0x10'],
		['they are empty', 0, ''],
		['they have more around them', 2, '2 '],
		['they are a list', 2, ['2.0']],
		['they are nothing', 2, null],
		['they are a number', 2, 2],
	])('says its value alone where %s', (_, now, spelling) => {
		expect(newJson({ n: now }, { n: spelling } as unknown as Spelling)).toBe(newJson({ n: now }));
		expect(newJson({ n: now }, spelling as Spelling)).toBe(newJson({ n: now }));
		expect(restored({ n: now }, { n: spelling } as unknown as Spelling)).toEqual({ n: now });
	});
});
