/*
 * The import check's fixture, without the app: that it is what the recipe says, and
 * that the plugin reads each file as the check expects. That writing one lands on
 * nothing is `compendium-fixture.test.mjs`'s.
 */

import { describe, expect, it } from 'vitest';

import { filledFields, matchNew } from '../src/parse/import-match';
import { idPlace } from '../src/parse/import-ids';
import { readChosen } from '../src/parse/import-file';
import { rowsOf } from '../src/parse/import-rows';
import { parseLayout } from '../src/parse/layout';
import { ALL, EDITION, FIRST, fixtureFiles, LAYOUT, MADE, NEXT, NOTE, TREE } from './compendium-import-fixture.mjs';

const files = fixtureFiles();
const read = (path) => readChosen(path.split('/').at(-1), Buffer.from(files[path]), 'Sheetsmith compendiums');
const listIn = (path) => read(path).file.lists.lists[0];
const names = (path) => new Map(listIn(path).items.map(({ value }) => [value.index, value.name]));

describe('the import fixture', () => {
	it('starts its first file with a byte order mark, and spells a price 2.50', () => {
		expect([...Buffer.from(files[FIRST]).subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
		expect(files[FIRST]).toContain('"price": 2.50');
	});

	it('holds a newer copy with one new, one gone, a name changed and a new key', () => {
		const [was, is] = [names(FIRST), names(NEXT)];
		expect([was.size, is.size]).toEqual([12, 12]);
		expect([...is.keys()].filter((id) => !was.has(id))).toHaveLength(1);
		expect([...was.keys()].filter((id) => !is.has(id))).toHaveLength(1);
		expect([...is].filter(([id, name]) => was.has(id) && was.get(id) !== name)).toHaveLength(1);
		expect(listIn(FIRST).items.some(({ value }) => 'mishap' in value)).toBe(false);
		expect(listIn(NEXT).items.some(({ value }) => 'mishap' in value)).toBe(true);
	});

	it('holds a second edition of the same ids, three lists in one file, and one that is refused', () => {
		expect([...names(EDITION).keys()].sort()).toEqual([...names(FIRST).keys()].sort());
		expect(read(ALL).file.lists.lists).toHaveLength(3);
		expect(read(TREE).ok).toBe(false);
	});

	it('has a layout for the game the check makes, filled from fields the import makes', () => {
		const layout = parseLayout(files[LAYOUT]);
		expect(layout.compendium.system).toBe(MADE.id);
		expect(files[NOTE].startsWith(`---\nsheet-layout: ${layout.name}\n---\n`)).toBe(true);
		const { items, name } = listIn(FIRST);
		const rows = rowsOf(items, name);
		const made = filledFields(rows, matchNew(rows, idPlace(items, name)), null, items.length).map(({ field }) => field.id);
		const spells = layout.components.find(({ type }) => type === 'record-set');
		expect(made).toEqual(expect.arrayContaining([...spells.fields.flatMap(({ from }) => (from === undefined ? [] : [from])), 'school']));
		expect(Object.keys(files).some((path) => path.startsWith(MADE.folder))).toBe(false);
	});
});
