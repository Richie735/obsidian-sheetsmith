/*
 * The games to try variables on, without the app: that they are what the recipe says
 * and that the plugin reads them as the checks expect. That writing one lands on nothing
 * is `compendium-fixture.test.mjs`'s.
 */

import { describe, expect, it } from 'vitest';

import { usesIn } from '../src/parse/compendium-variable-uses';
import { parseLayout } from '../src/parse/layout';
import { systemOf } from '../src/test/compendium-example';
import * as books from './compendium-books-fixture.mjs';
import * as editor from './compendium-editor-fixture.mjs';
import * as layout from './compendium-editor-layout-fixture.mjs';
import { fixtureFiles, HARBOR, LANTERN, LAYOUT, NOTE, ORCHARD, SKERRY } from './compendium-variables-fixture.mjs';

const files = fixtureFiles();
const gameOf = ({ folder }) => systemOf(Object.fromEntries(Object.entries(files).filter(([path]) => path.startsWith(`${folder}/`)).map(([path, held]) => [path.slice(folder.length + 1), held])));
const used = (system) => system.variables.map(({ id, name }) => [name, id, (usesIn(system).by.get(id) ?? []).map((entry) => entry.name)]);

describe('the games to try variables on', () => {
	it('are Lanternreach, with the uses of its table', () => {
		const system = gameOf(LANTERN);
		expect([system.id, system.name]).toEqual([LANTERN.id, LANTERN.name]);
		expect(used(system)).toEqual([
			['Health', 'hp', ['Stone draught']],
			['Armor', 'armor', ['Ember ward', 'Hide coat', 'Ember ward']],
			['Echo', 'echo', []],
			['Might', 'might', ['Hide coat', 'Ox belt']],
			['All saves', '@saves', ['Bell of calm']],
			['Lull', 'lull', []],
		]);
		expect(usesIn(system).unlisted.map(({ id, condition, like }) => [id, condition, like])).toEqual([
			['worn', true, null],
			['@skills', false, null],
			['Armor', false, 'armor'],
			['renown', false, null],
		]);
	});

	it('say what is wrong with Lanternreach, and not that a second file lists might', () => {
		const said = gameOf(LANTERN).problems.map((one) => `${one.file}: ${one.said}`).sort();
		expect(said).toHaveLength(4);
		expect(said[0]).toContain('broken.sheetbook');
		expect(said[1]).toContain('core-rules.sheetbook');
		expect(said.slice(2).join(' ')).toContain('armor is listed twice in system.sheetbook. The first is used. Take the other out.');
		expect(said.slice(2).join(' ')).toContain('"cold ward" is not a name a formula can read.');
		expect(said.join()).not.toContain('Brawn');
	});

	it('are one with no list and three names, one that may not be edited, and one with nothing', () => {
		const harbor = gameOf(HARBOR);
		expect([harbor.variables, usesIn(harbor).unlisted.map(({ id }) => id), harbor.problems]).toEqual([[], ['tide', 'keel', '@crew'], []]);
		const orchard = gameOf(ORCHARD);
		expect([orchard.variables.map(({ id }) => id), usesIn(orchard).unlisted.map(({ id }) => id), orchard.problems]).toEqual([['bloom', 'root'], ['sap'], []]);
		const skerry = gameOf(SKERRY);
		expect([skerry.variables, skerry.entries, skerry.problems, skerry.kinds.length]).toEqual([[], [], [], 1]);
	});

	it('hold what no form shows, once each', () => {
		const held = files[`${LANTERN.folder}/system.sheetbook`];
		expect([held.split('"weight": 2.50').length, held.split('"lamplighters"').length]).toEqual([2, 2]);
	});

	it('have a layout for Lanternreach, named by the note', () => {
		const held = parseLayout(files[LAYOUT]);
		expect(held.compendium).toEqual({ system: LANTERN.id, names: { armor: 'armor_total', might: 'abilities.MIGHT' } });
		expect(held.components.map(({ id }) => id)).toEqual(['abilities', 'armor_total', 'health', 'charms']);
		expect(files[NOTE].startsWith(`---\nsheet-layout: ${held.name}\n---\n`)).toBe(true);
	});

	it('are the same files at every run, and none of another fixture', () => {
		expect(fixtureFiles()).toEqual(files);
		const others = [books, editor, layout].flatMap((one) => Object.keys(one.fixtureFiles()));
		expect(others.filter((path) => path in files || [LANTERN, HARBOR, ORCHARD, SKERRY].some(({ folder }) => path.startsWith(`${folder}/`)))).toEqual([]);
	});
});
