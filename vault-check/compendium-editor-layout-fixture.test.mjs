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
		expect(system.books.map(({ name }) => name).sort()).toEqual(['Bestiary', 'Blank pages', 'Core rules', 'Core rules, revised', 'My table']);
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
		]);
		expect(Object.fromEntries(countsOf(system))).toEqual({ spell: 4, species: 3, feats: 4, rumor: 4, relic: 5, creature: 400, vow: 0 });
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

	it('gives every other entry a value for each filter field, but for one with no charges', () => {
		const missing = system.entries.flatMap(({ kind, name, values }) =>
			kind === 'creature' ? [] : (system.kinds.find(({ id }) => id === kind)?.fields ?? []).filter(({ id }) => !values.has(id)).map(({ id }) => [name, id]),
		);
		expect(missing).toEqual([['Moth lantern', 'charges']]);
	});

	it('is the same files at every run, and none of another fixture', () => {
		expect(fixtureFiles()).toEqual(files);
		const others = [editor, fileType, compendium, imported, fieldChange, safeText].flatMap((one) => Object.keys(one.fixtureFiles()));
		expect(others.length).toBeGreaterThan(20);
		expect(others.filter((path) => path.startsWith(`${FOLDER}/`))).toEqual([]);
	});
});
