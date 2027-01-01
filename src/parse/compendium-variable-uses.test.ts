import { describe, expect, it } from 'vitest';
import { EMBERFALL_SYSTEM, systemOf } from '../test/compendium-example';
import { CompendiumSystem } from './compendium';
import { unlistedWithout, usesIn } from './compendium-variable-uses';

/** An entry with these changes, each always on unless it says otherwise. */
const entry = (id: string, ...changes: string[]): Record<string, unknown> => ({
	id: id.replace(/ /g, '-'),
	kind: 'spell',
	name: id,
	modifiers: changes.map((change) => ({ change, applies: 'always' })),
});

const game = (listed: readonly string[], entries: readonly unknown[], more: Record<string, unknown> = {}): CompendiumSystem =>
	systemOf({
		'system.sheetbook': { ...EMBERFALL_SYSTEM, variables: listed.map((id) => ({ id })) },
		'core.sheetbook': { book: { id: 'core', name: 'Core' }, entries },
		...more,
	});

const by = (system: CompendiumSystem): Record<string, string[]> =>
	Object.fromEntries([...usesIn(system).by].map(([id, entries]) => [id, entries.map(({ name }) => name)]));
const unlisted = (system: CompendiumSystem): string[] => usesIn(system).unlisted.map(({ id }) => id);

describe('how a use is counted', () => {
	it('takes might.value, mod.might and might for one', () => {
		const system = game(['might', 'armor'], [entry('a', 'might.value += 1'), entry('b', 'armor += mod.might'), entry('c', 'armor += 1 when might >= 3')]);
		expect(by(system)).toEqual({ might: ['a', 'b', 'c'], armor: ['b', 'c'] });
		expect(unlisted(system)).toEqual([]);
		expect(unlisted(game([], [entry('a', 'might.value += mod.might')]))).toEqual(['might']);
	});

	it('counts hp.max under itself, then under hp, and otherwise as not listed', () => {
		const entries = [entry('a', 'hp.max += 5'), entry('b', 'hp.max.value += 5')];
		expect(by(game(['hp', 'hp.max'], entries))).toEqual({ 'hp.max': ['a', 'b'] });
		expect(by(game(['hp'], entries))).toEqual({ hp: ['a', 'b'] });
		expect(unlisted(game(['h'], entries))).toEqual(['hp.max']);
	});

	it('keeps a group and a value of its name apart, and counts each group of several', () => {
		const system = game(['saves', '@saves'], [entry('a', '@saves, @skills += 1'), entry('b', 'saves += 1')]);
		expect(by(system)).toEqual({ '@saves': ['a'], saves: ['b'] });
		expect(unlisted(system)).toEqual(['@skills']);
	});

	it('counts an entry once, and one that is replaced', () => {
		const replaced = entry('old', 'armor += armor_mod when armor.value > 1');
		const system = game(['armor'], [replaced, { ...entry('new', 'armor += 1'), replaces: 'core/old' }]);
		expect(by(system)).toEqual({ armor: ['old', 'new'] });
	});

	it('tells capitals apart, and says which listed one a name is like', () => {
		const { unlisted: found } = usesIn(game(['armor'], [entry('a', 'Armor += 1', 'ward += 1')]));
		expect(found.map(({ id, like }) => [id, like])).toEqual([['Armor', 'armor'], ['ward', null]]);
	});

	it('tells a name that only conditions use, and not one that an amount uses too', () => {
		const { unlisted: found } = usesIn(game([], [entry('a', 'ward += 1 when worn && drawn'), entry('b', 'ward += drawn')]));
		expect(found.map(({ id, condition }) => [id, condition])).toEqual([['ward', false], ['worn', true], ['drawn', false]]);
	});

	it('says why a name cannot be listed', () => {
		const { unlisted: found } = usesIn(game([], [entry('a', 'sum += 1')]));
		expect(found).toEqual([{ id: 'sum', condition: false, like: null, refused: '"sum" already means something in a formula. Choose another, such as sum_value.' }]);
	});

	it('is worked out once for one reading of a game', () => {
		const system = game([], []);
		expect(usesIn(system)).toBe(usesIn(system));
	});
});

it('is worked out once for a reading, for a spelling taken out too', () => {
	const system = game(['ward', 'armor'], [entry('a', 'ward += 1', 'armor += 1')]);
	expect(unlistedWithout(system, 'ward')).toEqual(['ward']);
	expect(unlistedWithout(system, 'ward')).toBe(unlistedWithout(system, 'ward'));
	expect(unlistedWithout(system, 'armor')).toEqual(['armor']);
});

describe('what could not be read', () => {
	it('is each file, entry, modifier and formula that could not be, with its file', () => {
		const system = game(
			[],
			[
				{ ...entry('Nameless', 'a += 1'), name: '' },
				{ ...entry('Kindless', 'a += 1'), kind: 'nothing' },
				{ kind: 'spell', name: 'No modifiers' },
				entry('Cracked charm', 'armor plus 2', 'also wrong'),
				entry('Odd amount', 'armor += (2'),
				entry('Odd condition', 'armor += 2 when (x'),
				entry('Fine', 'armor += 2'),
				entry('Fine', 'armor += 2'),
			],
			{ 'broken.sheetbook': '{ "book": ' },
		);
		expect(usesIn(system).unknown).toEqual([
			{ file: 'broken.sheetbook', entry: null, what: 'file' },
			{ file: 'core.sheetbook', entry: 'Nameless', what: 'entry' },
			{ file: 'core.sheetbook', entry: 'Kindless', what: 'entry' },
			{ file: 'core.sheetbook', entry: 'Cracked charm', what: 'modifier' },
			{ file: 'core.sheetbook', entry: 'Fine', what: 'entry' },
			{ file: 'core.sheetbook', entry: 'Odd amount', what: 'modifier' },
			{ file: 'core.sheetbook', entry: 'Odd condition', what: 'modifier' },
		]);
	});

	it('is a book whose entries are no list, and not one that has none', () => {
		const system = game([], [], {
			'odd.sheetbook': { book: { id: 'odd', name: 'Odd' }, entries: { a: entry('a', 'armor += 1') } },
			'none.sheetbook': { book: { id: 'none', name: 'None' } },
		});
		expect(usesIn(system).unknown).toEqual([{ file: 'odd.sheetbook', entry: null, what: 'file' }]);
	});

	it('is no copy, which is left out on purpose', () => {
		const core = { book: { id: 'core', name: 'Core' }, entries: [entry('a', 'armor += 1')] };
		const system = game([], [entry('a', 'armor += 1')], { 'core 2.sheetbook': core });
		expect(system.copies).toEqual(['core 2.sheetbook']);
		expect(usesIn(system).unknown).toEqual([]);
	});
});
