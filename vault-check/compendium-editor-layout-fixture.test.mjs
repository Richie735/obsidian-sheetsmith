/*
 * The game to try the compendium editor's layout on, without the app: that it is
 * what the recipe says and that the plugin reads it so. That writing one lands on
 * nothing is `compendium-fixture.test.mjs`'s.
 */

import { describe, expect, it } from 'vitest';

import { countsOf } from '../src/editor/compendium-kinds';
import { isReplaced } from '../src/parse/compendium';
import { idFromName } from '../src/parse/compendium-id';
import { systemOf } from '../src/test/compendium-example';
import * as editor from './compendium-editor-fixture.mjs';
import * as fileType from './compendium-file-type-fixture.mjs';
import * as compendium from './compendium-fixture.mjs';
import * as imported from './compendium-import-fixture.mjs';
import { FOLDER, fixtureFiles, SYSTEM } from './compendium-editor-layout-fixture.mjs';
import * as fieldChange from './field-change-conditions-fixture.mjs';
import * as safeText from './safe-entry-text-fixture.mjs';

const files = fixtureFiles();
const system = systemOf(Object.fromEntries(Object.entries(files).map(([path, text]) => [path.slice(FOLDER.length + 1), text])));
const of = (kind, book = '') => system.entries.filter((entry) => entry.kind === kind && entry.tie.startsWith(book));

describe('the game to try the layout on', () => {
	it('is read with nothing wrong in it', () => {
		expect([system.id, system.name, system.problems]).toEqual([SYSTEM, 'Tidewater archive', []]);
		expect(system.books.map(({ name }) => name).sort()).toEqual(['Bestiary', 'Blank pages', 'Core rules', 'Core rules, revised', 'My table', 'Voyages']);
	});

	it('has the kinds, counts and columns of its table', () => {
		expect(system.kinds.map(({ name, fields }) => [name, fields.filter(({ filter }) => filter).length])).toEqual([
			['Spell', 3],
			['Species', 3],
			['Feats', 2],
			['Rumor', 0],
			['Relic', 7],
			['Creature', 2],
			['Vow', 1],
			['Voyage', 4],
			['Charter', 5],
		]);
		expect(Object.fromEntries(countsOf(system))).toEqual({ spell: 4, species: 3, feats: 4, rumor: 4, relic: 5, creature: 400, vow: 0, voyage: 6, charter: 5 });
		expect(system.entries.filter(({ tie }) => isReplaced(system, tie))).toHaveLength(4);
	});

	it('has a book whose every spell is replaced, and one with nothing in it', () => {
		const core = of('spell', 'core-rules/');
		expect([core.length, core.every(({ tie }) => isReplaced(system, tie))]).toEqual([3, true]);
		expect(system.entries.some(({ tie }) => tie.startsWith('blank-pages/'))).toBe(false);
	});

	it('gives each entry the id the editor would', () => {
		expect(system.entries.filter(({ tie, name, kind }) => tie.split('/')[1] !== idFromName(name, kind))).toEqual([]);
	});

	it('makes four hundred creatures of different names, forty of them with no level', () => {
		const creatures = of('creature');
		expect(new Set(creatures.map(({ name }) => name)).size).toBe(400);
		expect(creatures.slice(0, 2).map(({ name }) => name)).toEqual(['Ashen adder', 'Ashen badger']);
		const none = creatures.filter(({ values }) => !values.has('level'));
		expect([none.length, none.every(({ name }) => /(jackdaw|toad)$/.test(name))]).toEqual([40, true]);
		expect(creatures.filter(({ name }) => name.includes('heron'))).toHaveLength(20);
	});

	it('has six voyages, whose filters leave what the recipe says', () => {
		const voyages = of('voyage', 'voyages/');
		expect(system.books.at(-1)?.name).toBe('Voyages');
		expect(voyages.map(({ values }) => ['season', 'crew', 'ports', 'escorted'].map((id) => values.get(id)))).toEqual([
			['Autumn', 4, ['Reedmouth', 'Gull point'], true],
			['Winter', 2, ['Gull point'], false],
			['Autumn', 4, ['Reedmouth'], undefined],
			['Spring', 7, ['Bellwick', 'Reedmouth'], true],
			['Summer', 11, ['Bellwick', 'Gull point', 'Reedmouth'], false],
			['Spring', 2, ['Gull point'], false],
		]);
		const long = system.kinds.find(({ id }) => id === 'voyage')?.fields.flatMap(({ id, type }) => (type === 'prose' ? [id] : []));
		expect(long).toEqual(['log', 'aftermath']);
		expect(long?.map((id) => String(voyages[0]?.values.get(id)).split('\n\n').length > 2)).toEqual([true, true]);
	});

	it('has five charters in the book that replaces, whose filters leave what the recipe says', () => {
		const charters = of('charter');
		expect(charters.every(({ tie }) => tie.startsWith('core-revised/'))).toBe(true);
		expect(system.entries.filter(({ tie }) => tie.startsWith('core-revised/'))).toHaveLength(9);
		expect(charters.map(({ name, values }) => [name, ...['route', 'season', 'tonnage', 'cargo', 'sealed'].map((id) => values.get(id))])).toEqual([
			['Herring run', 'Reedmouth to Gull point', 'Autumn', 40, ['Herring', 'Salt'], true],
			['Bell haul', 'Bellwick to Reedmouth', 'Spring', 12, ['Bells'], false],
			['Lamp round', 'Gull point, round the outer bank, to Bellwick', 'Winter', 8, ['Oil', 'Wicks', 'Salt'], true],
			['Salt loop', 'Reedmouth', 'Summer', 40, ['Salt'], false],
			['Fog passage', 'Bellwick to Gull point', 'Autumn', 12, ['Oil'], true],
		]);
	});

	it('gives every other entry a value for each field, but for one with no charges, one with no flag and one that says nothing of an escort', () => {
		const missing = system.entries.flatMap(({ kind, name, values }) =>
			kind === 'creature' ? [] : (system.kinds.find(({ id }) => id === kind)?.fields ?? []).filter(({ id }) => !values.has(id)).map(({ id }) => [name, id]),
		);
		expect(missing).toEqual([['Moth lantern', 'charges'], ['The lantern run', 'flag'], ['Nine days of fog', 'escorted']]);
	});

	it('is the same files at every run, and none of another fixture', () => {
		expect(fixtureFiles()).toEqual(files);
		const others = [editor, fileType, compendium, imported, fieldChange, safeText].flatMap((one) => Object.keys(one.fixtureFiles()));
		expect(others.length).toBeGreaterThan(20);
		expect(others.filter((path) => path.startsWith(`${FOLDER}/`))).toEqual([]);
	});
});
