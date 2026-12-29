import { describe, expect, it } from 'vitest';
import { entryIdsIn, isFileOf, isGame, mayHold, namesBook } from './compendium-unread';

describe('an id in a file that cannot be read', () => {
	it.each([
		['"id": "salt-oath", }', true],
		['"id": " Salt-Oath "', true],
		// One of its quotes missing, which may be the mistake.
		['"id": "salt-oath, "kind"', true],
		['"id": salt-oath", "kind"', true],
		['salt-oath"', true],
		// All of them another, or none.
		['\u201cid\u201d: \u201csalt-oath\u201d', true],
		["'id': 'salt-oath'", true],
		['id: salt-oath', true],
		['salt-oath', true],
		['"text": "the salt-oath is old"', true],
		['"id": "salt-oaths", "x": "salt-oath"', true],
		['"id": "salt-oath-2"', false],
		['\u201cid\u201d: \u201csalt-oath-2\u201d', false],
		['"id": "old-salt-oath"', false],
		['"id": "salt-oaths"', false],
		['"id": "salt-oath\u{1D4B6}"', false],
		['', false],
	])('%s', (text, may) => {
		expect(mayHold(text, 'salt-oath')).toBe(may);
	});
});

describe('the entries of a file that cannot be read', () => {
	const ids = (text: string): string[] => [...entryIdsIn(text, 'my-table')];

	it('are what follows an id key, whichever quote of it is the mistake', () => {
		for (const text of [
			'"id": "Fire-Bolt", }', '"id": " fire-bolt ",', '"id": "fire-bolt, "kind"', '"id": fire-bolt", "kind"', '"id" "fire-bolt"', '"id: "fire-bolt"', 'id": "fire-bolt"',
			'\u201cid\u201d: \u201cfire-bolt\u201d', "'id': 'fire-bolt'", 'id: fire-bolt', '{id:"fire-bolt"}', '[{"id":"fire-bolt"},{"id":"fire-bolt"}]',
		]) expect(ids(text), text).toEqual(['fire-bolt']);
	});

	it('are no other word, key or value', () => {
		for (const text of [
			'"classes": ["Wizard", "Cleric"], "name": "Bard"', '"replaces": ["core/wizard"]', '"paid": "wizard"', '"wizard-id": "bard"', '"kind": "id", "name": "wizard"',
			'"text": "the id wizard is taken"', '"import": { "id": ["index"], "name": ["name"] }', '',
		]) expect(ids(text), text).toEqual([]);
	});

	it('are not the book, its kinds or their fields, wherever those are', () => {
		const kinds = '"kinds": [{ "id": "spell", "name": "Spell", "fields": [{ "id": "range", "name": "Range" }] }]';
		const entries = '"entries": [{ "id": "a", "kind": "spell", "fields": { "kinds": ["fire"] } }, { "id": "b" }]';
		const book = '"book": { "id": "my-table", "name": "My table" }';
		for (const order of [[book, kinds, entries], [entries, kinds, book], [book, entries, kinds], [kinds, book, entries]]) expect(ids(`{ ${order.join(', ')}`)).toEqual(['a', 'b']);
		// A stray quote after the key, in the order the plugin writes, and an entry whose field called kinds is empty.
		expect(ids(`{ ${kinds}, ${book}, ${entries.replace('"entries": ', '"entries":" ')}`)).toEqual(['a', 'b']);
		expect(ids(`{ ${book}, ${kinds}, ${entries.replace('["fire"]', '[]')}`)).toEqual(['a', 'b']);
		// The mistake is in the key itself.
		expect(ids(`{ ${book}, ${kinds}, ${entries.replace('"entries"', '"entries')}`)).toEqual(['a', 'b']);
		expect(ids(`{ ${book}, ${kinds.replace('"kinds"', 'kinds"')}, ${entries}`)).toEqual(['a', 'b']);
	});
});

describe('which game a file that cannot be read is', () => {
	const KINDS = '"kinds": [{ "id": "spell", "name": "Emberfall" }]';
	it.each([
		['"system": { "id": "Emberfall", "name": "Tide" }, "kinds": [', true],
		[`${KINDS}, "system": { "id": "emberfall", }`, true],
		['"system": { "id": "emberfall, "name": "Tide" }', true],
		['\u201csystem\u201d: { \u201cid\u201d: \u201cemberfall\u201d }', true],
		[`"system": { "id": "emberfall-2", "name": "Emberfall" }, ${KINDS}, }`, false],
		['"system": { "id": "tide" }, "kinds": [{ "id": "emberfall" }, ]', false],
		['"kinds": [{ "id": "emberfall" }], "system": { "id": "tide", }', false],
		['', false],
	])('%s', (inside, is) => {
		expect(isGame(inside === '' ? '' : `{ ${inside}`, 'emberfall')).toBe(is);
	});
});

describe('whose book a file that cannot be read is', () => {
	const BROKEN = '{ "book": { "id": "my-table", "name": "My table" }, "entries": [ }';
	it.each([
		['by its text', 'any.json', BROKEN, true],
		['not, by its text, whatever its name', 'my-table.json', BROKEN.replace('"my-table"', '"other"'), false],
		['by its name where the text says none, under either ending', 'homebrew/my-table.json', '{', true],
		['by its name where the text says none, under either ending', 'homebrew/My-Table.SHEETBOOK', '{', true],
		['by no name with another ending', 'my-table.md', '{', null],
		['not to be told', 'any.sheetbook', '{', null],
	])('%s: %s', (_, file, text, is) => {
		expect(isFileOf({ file, text }, 'my-table')).toBe(is);
	});

	it('is named where its text has the id and does not say another', () => {
		expect(namesBook({ file: 'any.json', text: BROKEN }, 'My-Table')).toBe(true);
		// The text has lost what says which one it is.
		expect(namesBook({ file: 'any.json', text: '"id": "my-table"' }, 'my-table')).toBe(true);
		expect(namesBook({ file: 'any.json', text: '{ "book": { "id": "other", "updates": "my-table" }, }' }, 'my-table')).toBe(false);
		// The name alone is no reason to leave another file out.
		expect(namesBook({ file: 'my-table.json', text: '{' }, 'my-table')).toBe(false);
	});
});
