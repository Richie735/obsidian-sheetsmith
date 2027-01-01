import { describe, expect, it } from 'vitest';
import { EMBERFALL_FILES, EMBERFALL_SYSTEM, systemOf } from '../test/compendium-example';
import { CompendiumSystem, problemText } from './compendium';
import { nameFrom, spellingFrom, spellingProblem } from './compendium-variables';

const said = (system: CompendiumSystem): string[] => system.problems.map(problemText);
const ids = (system: CompendiumSystem): string[] => system.variables.map(({ id }) => id);

/** The game's own file with these variables, and books by path. */
const game = (variables: unknown, books: Record<string, unknown> = {}): CompendiumSystem =>
	systemOf({ 'system.sheetbook': { ...EMBERFALL_SYSTEM, variables }, ...books });
const book = (id: string, variables: unknown): Record<string, unknown> => ({ book: { id, name: `Book ${id}` }, variables, entries: [] });

const NOT_A_NAME = (text: string): string =>
	`"${text}" is not a name a formula can read. Use letters, digits and _, with a dot between parts, such as armor_class or hp.max.`;

/** Each row of **What a spelling may be** but the first, which a file says in words of its own. */
const REFUSED: readonly (readonly [spelling: string, sentence: string])[] = [
	['armor-class', NOT_A_NAME('armor-class')],
	['cold ward', NOT_A_NAME('cold ward')],
	['2nd', NOT_A_NAME('2nd')],
	['hp.', NOT_A_NAME('hp.')],
	['a;b', NOT_A_NAME('a;b')],
	['a\nb', NOT_A_NAME('a b')],
	['@all-saves', NOT_A_NAME('@all-saves')],
	['sum', '"sum" already means something in a formula. Choose another, such as sum_value.'],
	['floor', '"floor" already means something in a formula. Choose another, such as floor_value.'],
	['true', '"true" already means something in a formula. Choose another, such as true_value.'],
	['self', '"self" already means something in a formula. Choose another, such as self_value.'],
	['mod', '"mod" already means something in a formula. Choose another, such as mod_value.'],
	['mod.might', 'List might instead. mod.might is what modifiers add to it.'],
	['might.value', 'List might instead. might.value counts as might.'],
	['might.value.value', 'List might instead. might.value.value counts as might.'],
	['mod.might.value', 'List might instead. mod.might.value is what modifiers add to it.'],
	['when.value', '"when" is a word of the modifier itself. Choose another, such as when_value.'],
	['as', '"as" is a word of the modifier itself. Choose another, such as as_value.'],
	['in', '"in" is a word of the modifier itself. Choose another, such as in_value.'],
	['to', '"to" is a word of the modifier itself. Choose another, such as to_value.'],
	['when', '"when" is a word of the modifier itself. Choose another, such as when_value.'],
	['@', 'Write one group after @, such as @saves.'],
	['@saves, @skills', 'Write one group after @, such as @saves.'],
	['@saves, might', 'Write one group after @, such as @saves.'],
];

describe('what a spelling may be', () => {
	it.each(REFUSED)('refuses %j, with its sentence', (spelling, sentence) => {
		expect(spellingProblem(spelling)).toBe(sentence);
	});

	it('asks for one where there is none', () => {
		expect(spellingProblem('  ')).toBe('Give it a spelling.');
	});

	it.each(['armor_class', 'hp.max', '_2nd', 'Might', '@saves', '@2nd', 'When', 'stats.sum', 'value'])('allows %j', (spelling) => {
		expect(spellingProblem(spelling)).toBeNull();
	});

	it.each(REFUSED)('leaves %j out of a game that opens all the same', (spelling, sentence) => {
		const system = game([{ id: spelling, name: 'Odd' }, { id: 'ward' }]);
		expect(ids(system)).toEqual(['ward']);
		expect(said(system)).toEqual([`system.sheetbook: Variable 1, Odd, is left out. ${sentence}`]);
	});
});

it('tells to list only what can be listed', () => {
	for (const [, sentence] of REFUSED) {
		const [, told] = /^List (\S+) instead/.exec(sentence) ?? [];
		if (told !== undefined) expect(spellingProblem(told)).toBeNull();
	}
});

describe('a spelling and a name out of each other', () => {
	it.each([
		['Armor class', 'armor_class'],
		['Épée & Bouclier', 'epee_bouclier'],
		['2nd wind', '_2nd_wind'],
		['Sum', 'sum_value'],
		['When', 'when_value'],
		['Self', 'self_value'],
		['光', ''],
		['  ', ''],
	])('spells %j as %j', (name, spelling) => {
		expect(spellingFrom(name)).toBe(spelling);
	});

	it.each([
		['armor_class', 'Armor class'],
		['hp.max', 'Hp max'],
		['@saves', 'All saves'],
		['might_mod', 'Might mod'],
		['_', '_'],
	])('names %j %j', (spelling, name) => {
		expect(nameFrom(spelling)).toBe(name);
	});
});

describe('the list in the files', () => {
	it('is nothing in a game that has none, which reads as before', () => {
		const system = systemOf(EMBERFALL_FILES);
		expect(system.variables).toEqual([]);
		expect(system.noList).toEqual([]);
		expect(said(system)).toEqual([]);
	});

	it('reads each part, with a number as it is spelled and what it does not know', () => {
		const text = `{ "system": { "id": "e", "name": "E" }, "kinds": [], "variables": [{ "id": "armor", "name": "Armor", "also": ["AC", " AC ", ""], "heading": "Defense", "weight": 2.50 }] }`;
		const [armor] = systemOf({ 'system.sheetbook': text }).variables;
		expect(armor).toEqual({
			file: 'system.sheetbook',
			book: null,
			id: 'armor',
			name: 'Armor',
			also: ['AC'],
			heading: 'Defense',
			raw: { id: 'armor', name: 'Armor', also: ['AC', ' AC ', ''], heading: 'Defense', weight: 2.5 },
			spelled: { weight: '2.50' },
		});
	});

	it('tells capitals apart', () => {
		expect(ids(game([{ id: 'Might' }, { id: 'might' }]))).toEqual(['Might', 'might']);
	});

	it('says a list that is none, and reads the rest', () => {
		const system = game({ armor: 1 }, { 'b.sheetbook': book('b', [{ id: 'ward' }]) });
		expect(said(system)).toEqual(['system.sheetbook: Its "variables" is not a list, so it lists none. Make it a list.']);
		expect(system.noList).toEqual(['system.sheetbook']);
		expect(ids(system)).toEqual(['ward']);
		expect(system.kinds.length).toBeGreaterThan(0);
		expect(game([], { 'b.sheetbook': book('b', 'none') }).noList).toEqual(['b.sheetbook']);
	});

	it('leaves out an item that is no object or has no id, and says which', () => {
		const system = game(['armor', { name: 'Ward' }, { id: 7 }, { id: 'hp' }]);
		const fix = 'has no "id", so it is left out. Give it its spelling in formulas, such as "id": "armor_class".';
		expect(ids(system)).toEqual(['hp']);
		expect(said(system)).toEqual([`system.sheetbook: Variable 1 ${fix}`, `system.sheetbook: Variable 2, Ward, ${fix}`, `system.sheetbook: Variable 3 ${fix}`]);
	});

	it('shows the spelling where the name is missing or is not text, and reports only the second', () => {
		const system = game([{ id: 'hp' }, { id: 'armor', name: 5 }]);
		expect(system.variables.map(({ name }) => name)).toEqual(['hp', 'armor']);
		expect(said(system)).toEqual(['system.sheetbook: The "name" of armor is not text, so its spelling is shown. Put it in quotation marks.']);
	});

	it('leaves out other names and a heading of the wrong type, and keeps the variable', () => {
		const system = game([{ id: 'hp', also: 'HP', heading: 3 }, { id: 'ward', also: ['W', 1] }]);
		expect(system.variables.map(({ also, heading }) => [also, heading])).toEqual([[[], ''], [[], '']]);
		expect(said(system)).toEqual([
			'system.sheetbook: The "also" of hp is not a list of texts, so it is left out. Write it as one, such as ["AC"].',
			'system.sheetbook: The "heading" of hp is not text, so it is left out. Put it in quotation marks.',
			'system.sheetbook: The "also" of ward is not a list of texts, so it is left out. Write it as one, such as ["AC"].',
		]);
	});

	it('uses the first of two in one file and reports it once, in the game and in a book', () => {
		const three = [{ id: 'armor_class', name: 'First' }, { id: 'armor_class', name: 'Second' }, { id: 'armor_class', name: 'Third' }];
		const sentence = (file: string): string => `${file}: armor_class is listed twice in ${file}. The first is used. Take the other out.`;
		const own = game(three);
		expect(own.variables.map(({ name }) => name)).toEqual(['First']);
		expect(said(own)).toEqual([sentence('system.sheetbook')]);
		// Though another file is read first.
		const both = game([{ id: 'armor_class', name: 'Own' }], { 'b.sheetbook': book('b', three) });
		expect(both.variables.map(({ name }) => name)).toEqual(['Own']);
		expect(said(both)).toEqual([sentence('b.sheetbook')]);
	});

	it('uses the first of one spelling in two files whole, keeps the other, and reports nothing', () => {
		const ward = (name: string, more = {}): Record<string, unknown> => ({ id: 'ward', name, ...more });
		const cases = [
			game([ward('A')], { 'b.sheetbook': book('b', [ward('B', { also: ['W'], heading: 'H' })]) }),
			game([], { 'b.sheetbook': book('b', [ward('A')]), 'c.sheetbook': book('c', [ward('B', { also: ['W'], heading: 'H' })]) }),
			game([], { 'b.sheetbook': book('b', [ward('A')]), 'b-2.sheetbook': book('b', [ward('B', { also: ['W'], heading: 'H' })]) }),
		];
		for (const system of cases) {
			expect(system.variables.map(({ name, also, heading }) => [name, also, heading])).toEqual([['A', [], '']]);
			expect(system.listed.map(({ name }) => name)).toEqual(['A', 'B']);
			expect(said(system)).toEqual([]);
		}
	});
});
