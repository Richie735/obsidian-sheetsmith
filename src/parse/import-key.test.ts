import { describe, expect, it } from 'vitest';
import { formsOf } from '../test/json-forms';
import { withoutMark } from './compendium';
import type { JsonObject } from './compendium-edit';
import { fitOf, importKeyFor, importKeyOf, ImportKey, wasChanged, withImportKey } from './import-key';
import { listAt } from './import-lists';
import { rowsOf } from './import-rows';
import { newJson } from './json-splice';

const KEY: ImportKey = {
	file: 'emberfall-spells.json',
	list: ['results'],
	kind: 'spell',
	name: ['name'],
	id: ['index'],
	fields: [{ from: ['school', 'name'], to: 'school' }],
	keys: [['index'], ['name'], ['school', 'name'], ['cost', 'unit'], ['url']],
};
const BOOK: JsonObject = { book: { id: 'emberfall-spells', name: 'Emberfall spells' }, note: 'mine', entries: [{ id: 'a', kind: 'spell', name: 'A', fields: { cost: 2.5 } }] };
const parsed = (text: string): JsonObject => JSON.parse(withoutMark(text)) as JsonObject;

describe('the import key', () => {
	it('is written after the book, and read back as it was', () => {
		const root = withImportKey(BOOK, KEY, false);
		expect(Object.keys(root)).toEqual(['book', 'import', 'note', 'entries']);
		expect(importKeyOf(parsed(newJson(root)))).toEqual(KEY);
	});

	it.each(['list', 'kind', 'name', 'id', 'fields'])('is no sign without %s, or with the wrong thing in it', (part) => {
		const held = withImportKey(BOOK, KEY, false).import as JsonObject;
		const { [part]: _, ...without } = held;
		expect(importKeyOf({ ...BOOK, import: without })).toBeNull();
		for (const wrong of [4, null, [3], [{ from: 'x', to: 'y' }], 'a/b']) expect(importKeyOf({ ...BOOK, import: { ...held, [part]: wrong } })).toBeNull();
	});

	it.each([undefined, null, 'yes', [], true])('is no sign where it is %j', (held) => {
		expect(importKeyOf({ ...BOOK, import: held })).toBeNull();
		expect(importKeyOf(BOOK)).toBeNull();
	});

	it('is still a sign where its places or its file cannot be read', () => {
		const held = withImportKey(BOOK, KEY, false).import as JsonObject;
		expect(importKeyOf({ ...BOOK, import: { ...held, keys: ['index'], file: 4 } })).toEqual({ ...KEY, keys: null, file: '' });
	});
});

describe('wasChanged', () => {
	const text = newJson(withImportKey(BOOK, KEY, false));

	it('is not after an import, however the file is laid out', () => {
		expect(wasChanged(parsed(text))).toBe(false);
		for (const form of Object.values(formsOf(parsed(text)))) expect(wasChanged(parsed(`\ufeff${form}`))).toBe(false);
	});

	it.each([
		['an entry', { entries: [] }],
		['the book', { book: { id: 'emberfall-spells', name: 'Mine' } }],
		['a kind', { kinds: [] }],
	])('is after a change of %s', (_, change) => {
		expect(wasChanged({ ...parsed(text), ...change })).toBe(true);
	});

	it('is for a book whose fingerprint is missing or broken', () => {
		expect(wasChanged(withImportKey(BOOK, KEY, true))).toBe(true);
		const { import: held } = parsed(text);
		expect(wasChanged({ ...parsed(text), import: { ...(held as JsonObject), left: 4 } })).toBe(true);
	});
});

const list = (...all: unknown[]): ReturnType<typeof listAt> => listAt({ results: all }, undefined, ['results']);
const RECORD = { index: 'a', name: 'A', school: { name: 'Ash' }, cost: { unit: 'sp' }, url: '/a/b' };

describe('fitOf', () => {
	it('fits where every old key still says something in some record', () => {
		expect(fitOf(KEY, list(RECORD))).toEqual({ fits: true });
		expect(fitOf(KEY, list({ ...RECORD, url: '' }, { ...RECORD, school: null }))).toEqual({ fits: true });
		expect(fitOf(KEY, list({ ...RECORD, more: 1, cost: { tax: 1 } }))).toEqual({ fits: true });
	});

	it('names what is gone', () => {
		expect(fitOf(KEY, list({ ...RECORD, url: undefined, cost: {} }))).toEqual({ fits: false, missing: ['cost', 'url'] });
	});

	it('does not fit where a place it fills from is empty, though its key is not', () => {
		expect(fitOf(KEY, list({ ...RECORD, school: { index: 'ash' } }))).toEqual({ fits: false, missing: ['school: name'] });
	});

	it('does not fit a list that moved, or one that is gone', () => {
		expect(fitOf(KEY, null)).toEqual({ fits: false, missing: null });
		expect(fitOf({ ...KEY, list: [] }, list(RECORD))).toEqual({ fits: false, missing: null });
	});

	it('fits nothing where its own places cannot be read', () => {
		expect(fitOf({ ...KEY, keys: null }, list(RECORD))).toEqual({ fits: false, missing: [] });
	});

	it('looks under a wrapper for the keys that were in it', () => {
		const wrapped: ImportKey = { ...KEY, name: ['fields', 'name'], id: ['pk'], fields: [], keys: [['pk'], ['fields', 'name'], ['fields', 'cost', 'unit'], ['fields', 'url']] };
		const { url: _, ...fields } = RECORD;
		expect(fitOf(wrapped, list({ pk: 1, fields: RECORD }))).toEqual({ fits: true });
		expect(fitOf(wrapped, list({ pk: 1, fields }))).toEqual({ fits: false, missing: ['url'] });
	});
});

describe('importKeyFor', () => {
	it('keeps every place that held something, placed or not', () => {
		const rows = rowsOf([{ value: { name: 'A', level: 1, none: '', cost: { unit: 'sp' } }, spelled: undefined }], ['name']);
		expect(importKeyFor(KEY, rows).keys).toEqual([['name'], ['level'], ['cost', 'unit']]);
	});
});
