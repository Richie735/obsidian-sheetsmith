import { describe, expect, it } from 'vitest';
import { placeLabel, rowsOf, SourceRow, tallyOf } from './import-rows';
import type { SourceValue } from './import-value';

const records = (...all: unknown[]): SourceValue[] => all.map((value) => ({ value, spelled: undefined }));
const rows = (...all: unknown[]): readonly SourceRow[] => rowsOf(records(...all), ['name']);
const labels = (all: readonly SourceRow[]): string[] => all.map(({ label }) => label);
const row = (all: readonly SourceRow[], label: string): SourceRow => {
	const found = all.find((one) => one.label === label);
	if (found === undefined) throw new Error(`no row "${label}" in ${labels(all).join()}`);
	return found;
};

describe('rowsOf', () => {
	it('gives a row to a key only a later record has, and none to the name', () => {
		const all = rows({ name: 'A', level: 1 }, { name: 'B', mishap: 'Sparks fly.' });
		expect(all.map(({ label, values }) => [label, values.length])).toEqual([['Level', 1], ['Mishap', 1]]);
	});

	it('takes an object with no name apart, three steps down', () => {
		const all = rows({ name: 'A', cost: { quantity: 1, unit: 'sp' }, area: { shape: { of: { side: 2, way: 'up' } } }, school: { name: 'Ash' } });
		expect(labels(all)).toEqual(['Cost: quantity', 'Cost: unit', 'Area: shape: of', 'School']);
		expect(all[1]?.from).toEqual(['cost', 'unit']);
	});

	it('keeps a table whole: keys that are all numbers, or more than twelve', () => {
		const wide = Object.fromEntries(Array.from({ length: 13 }, (_, at) => [`k${at}`, at]));
		expect(labels(rows({ name: 'A', by_level: { 1: '1d6', 2: '2d6' }, wide }))).toEqual(['By level', 'Wide']);
	});

	it('keeps whole what only some records have as an object', () => {
		expect(labels(rows({ name: 'A', range: { far: 1 } }, { name: 'B', range: 'Near' }))).toEqual(['Range']);
	});

	it('drops a last step that says nothing, unless two rows would then be called the same', () => {
		expect(labels(rows({ name: 'A', range: { value: 3, unit: 'paces' } }))).toEqual(['Range', 'Range: unit']);
		expect(labels(rows({ name: 'A', range: { label: 3, value: 4 } }))).toEqual(['Range', 'Range: value']);
	});

	it('reads through a wrapper, whose keys are no part of a label', () => {
		const all = rowsOf(records({ pk: 1, fields: { name: 'A', casting_time: '1 action', slug: 'a' } }), ['fields', 'name']);
		expect(all.map(({ label, from, machine }) => [label, from, machine])).toEqual([
			['Pk', ['pk'], true],
			['Casting time', ['fields', 'casting_time'], false],
			['Slug', ['fields', 'slug'], true],
		]);
	});

	it('knows a key that is empty, one that says the same, and one that holds addresses', () => {
		const ten = Array.from({ length: 10 }, (_, at) => ({ name: `N${at}`, none: '', srd: true, level: at, url: `/api/spells/${at}`, page: `https://example.com/${at}` }));
		const all = rows(...ten);
		expect(row(all, 'None').values).toHaveLength(0);
		expect([row(all, 'Srd').same, row(all, 'Level').same]).toEqual([true, false]);
		expect([row(all, 'Url').addresses, row(all, 'Page').addresses, row(all, 'Level').addresses]).toEqual([true, true, false]);
		expect(row(rows(...ten.slice(0, 9)), 'Srd').same).toBe(false);
	});

	it('is long text where a list of short texts is called what a text is, and a list anywhere else', () => {
		const lines = ['One line.', 'And one more.'];
		const rows = rowsOf([{ value: { name: 'A', text: lines, Desc: lines, paths: lines }, spelled: undefined }], ['name']);
		expect(rows.map(({ label, type }) => [label, type])).toEqual([['Text', 'prose'], ['Desc', 'prose'], ['Paths', 'list']]);
	});

	it('is text where a key is true in most and text in some', () => {
		expect(row(rows({ name: 'A', ritual: true }, { name: 'B', ritual: 'If you wish' }), 'Ritual').type).toBe('text');
	});

	it('reads keys every object inherits as keys like any other', () => {
		const all = rows(JSON.parse('{"name": "A", "__proto__": {"in": 1}, "constructor": "x"}'));
		expect(all.map(({ from }) => from)).toEqual([['__proto__', 'in'], ['constructor']]);
		expect(Object.prototype).not.toHaveProperty('in');
	});
});

describe('tallyOf', () => {
	it('counts what fits, what does not and how many things are said', () => {
		const { values } = row(rows({ name: 'A', level: 1 }, { name: 'B', level: '4th-level' }, { name: 'C', level: '1' }), 'Level');
		expect(tallyOf(values, 'number')).toEqual({ fit: 2, unfit: 1, different: 1, unsaid: null });
		expect(tallyOf(values, 'text')).toEqual({ fit: 3, unfit: 0, different: 2, unsaid: null });
	});

	it('counts each item of a list, and says what is left unsaid', () => {
		const { values } = row(rows({ name: 'A', paths: [{ name: 'Ash', url: '/a' }] }, { name: 'B', paths: [{ name: 'Ash' }, { name: 'Tide' }] }), 'Paths');
		expect(tallyOf(values, 'list')).toEqual({ fit: 2, unfit: 0, different: 2, unsaid: 'names' });
	});
});

describe('placeLabel', () => {
	it('reads a place as its row would, without the wrapper', () => {
		expect(placeLabel(['fields', 'cost', 'unit'], ['fields', 'name'])).toBe('Cost: unit');
		expect(placeLabel(['school', 'name'], ['name'])).toBe('School');
	});
});
