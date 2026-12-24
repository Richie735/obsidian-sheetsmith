import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
	compendiumNames,
	compendiumSystem,
	idProblem,
	idTaken,
	LayoutParseError,
	mayHoldChildren,
	parseLayout,
	serialiseChecked,
	serialiseLayout,
	usableId,
} from './layout';
import { componentsInside, everyLevelPlaced, walkComponents } from './layout-walk';
import { readSnapshot, serialiseSnapshot } from './snapshot';
import { ComponentConfig } from '../types';

const VALID = JSON.stringify({
	name: 'DnD 5e Caster',
	columns: 6,
	components: [
		{
			id: 'dex',
			type: 'card',
			label: 'DEX',
			position: { col: 1, row: 1, width: 1, height: 1 },
			derived: 'mod(dex)',
		},
	],
});

describe('serialiseChecked', () => {
	it('is the serialisation where it opens again', () => {
		const layout = parseLayout(JSON.stringify({ name: 'L', components: [] }));
		expect(serialiseChecked(layout)).toBe(serialiseLayout(layout));
	});

	it('throws the error the text would raise on its next read', () => {
		const layout = parseLayout(JSON.stringify({ name: 'L', components: [] }));
		const broken = { ...layout, columns: 0 };
		expect(() => serialiseChecked(broken)).toThrow(LayoutParseError);
	});
});

describe('parseLayout: triggers', () => {
	const withTriggers = (triggers: unknown) =>
		JSON.stringify({ name: 'L', triggers, components: [] });

	it('keeps the trigger list as written, and round-trips it', () => {
		const layout = parseLayout(withTriggers(['Short rest', 'Long rest']));
		expect(layout.triggers).toEqual(['Short rest', 'Long rest']);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});

	it('leaves the key absent where the layout declares none', () => {
		// An absent key has to stay absent through a round trip, or every
		// hand-authored layout grows one it never asked for on first save.
		const layout = parseLayout(JSON.stringify({ name: 'L', components: [] }));
		expect('triggers' in layout).toBe(false);
		expect(serialiseLayout(layout)).not.toContain('triggers');
	});

	it('refuses a triggers key that is not a list of strings', () => {
		// The shape is the file format's business, as with functions and
		// columns; what the names say is reported in the editor instead.
		expect(() => parseLayout(withTriggers('Long rest'))).toThrow(LayoutParseError);
		expect(() => parseLayout(withTriggers([1, 2]))).toThrow(LayoutParseError);
		expect(() => parseLayout(withTriggers({}))).toThrow(LayoutParseError);
	});

	it('accepts names it will later report as unusable', () => {
		// A blank or repeated name is contents. It parses, and parseTriggers
		// is what says it cannot be used.
		expect(parseLayout(withTriggers(['', 'Long rest', 'Long rest'])).triggers).toEqual(
			['', 'Long rest', 'Long rest'],
		);
	});
});

describe('parseLayout: modifier types', () => {
	const withTypes = (modifierTypes: unknown) =>
		JSON.stringify({ name: 'L', modifierTypes, components: [] });

	it('keeps the list as written, and round-trips it', () => {
		const layout = parseLayout(withTypes(['item', 'status']));
		expect(layout.modifierTypes).toEqual(['item', 'status']);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});

	it('leaves the key absent where the layout declares none', () => {
		const layout = parseLayout(JSON.stringify({ name: 'L', components: [] }));
		expect('modifierTypes' in layout).toBe(false);
		expect(serialiseLayout(layout)).not.toContain('modifierTypes');
	});

	it('refuses a key that is not a list of strings', () => {
		// The same split the triggers and the function library follow: the shape
		// refuses the file, and what the names say is reported in the editor.
		expect(() => parseLayout(withTypes('item'))).toThrow(LayoutParseError);
		expect(() => parseLayout(withTypes([1]))).toThrow(LayoutParseError);
		expect(() => parseLayout(withTypes({}))).toThrow(LayoutParseError);
	});

	it('accepts names it will later report as unusable', () => {
		expect(parseLayout(withTypes(['', 'item', 'item'])).modifierTypes).toEqual([
			'',
			'item',
			'item',
		]);
	});
});

describe('parseLayout: modifier definitions', () => {
	const withModifiers = (modifiers: unknown) =>
		JSON.stringify({ name: 'L', modifiers, components: [] });

	it('keeps every key a definition carries, in order, through a round trip', () => {
		/*
		 * **Not byte identity, which this was named for and never asserted.**
		 * Constraint 3 reaches a character note and not a layout file, and
		 * `serialiseLayout` pretty-prints — measured: `serialiseLayout(parseLayout(
		 * src)) === src` is false for the compact source below, so the old name was
		 * describing a claim the assertion could not make. Byte identity over a
		 * layout carrying `modifiers` is the fixture's, in
		 * `view/vault-fixture.test.ts`, where the file is already in the
		 * serialiser's own formatting.
		 *
		 * What is worth proving here is what a round trip can prove: every key a
		 * definition carries survives, in the order the file wrote them, and a key
		 * this version does not understand survives with them (below). A definition
		 * that lost its `when` on the first save would take a condition off every
		 * character on the layout.
		 */
		const source = withModifiers([
			{
				name: 'Belt of Giant Strength',
				target: 'abilities.STR',
				amount: '2',
				bonusType: 'item',
			},
			{
				name: 'Plate armour',
				target: 'armour_class',
				operator: 'override',
				amount: '18',
			},
			{
				name: 'Cloak of Elvenkind',
				target: 'armour_class',
				amount: '1',
				when: 'Worn',
			},
		]);
		const layout = parseLayout(source);
		expect(layout.modifiers).toHaveLength(3);
		expect(layout.modifiers?.[1]?.operator).toBe('override');
		expect(layout.modifiers?.[2]?.when).toBe('Worn');
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
		// Key order too, which `toEqual` says nothing about and which decides what
		// a reader of the file sees after their first save.
		expect(Object.keys(layout.modifiers?.[0] ?? {})).toEqual([
			'name',
			'target',
			'amount',
			'bonusType',
		]);
		// And the word the old name claimed, measured rather than assumed.
		expect(serialiseLayout(layout)).not.toBe(source);
	});

	it('leaves the key absent where the layout declares none', () => {
		// `parse/layout.ts`'s recorded trap, a fourth time: a layout that never
		// wanted definitions must not grow the key on first save.
		const layout = parseLayout(JSON.stringify({ name: 'L', components: [] }));
		expect('modifiers' in layout).toBe(false);
		expect(serialiseLayout(layout)).not.toContain('modifiers');
	});

	it('refuses a key that is not an array of objects', () => {
		// The same split the triggers, the function library and the bonus types
		// follow: the shape refuses the file, and what each definition says is
		// reported in the editor.
		expect(() => parseLayout(withModifiers('Belt'))).toThrow(LayoutParseError);
		expect(() => parseLayout(withModifiers(['Belt']))).toThrow(LayoutParseError);
		expect(() => parseLayout(withModifiers([1]))).toThrow(LayoutParseError);
		expect(() => parseLayout(withModifiers([null]))).toThrow(LayoutParseError);
		expect(() => parseLayout(withModifiers([[]]))).toThrow(LayoutParseError);
		expect(() => parseLayout(withModifiers({}))).toThrow(LayoutParseError);
	});

	it('accepts definitions it will later report as unusable', () => {
		// Contents are the editor's business, so a blank name and a name declared
		// twice both survive the parse and the round trip.
		const layout = parseLayout(
			withModifiers([{ name: '' }, { name: 'Ring' }, { name: 'Ring' }]),
		);
		expect(layout.modifiers).toHaveLength(3);
	});

	it('preserves a key this version does not understand', () => {
		// The same promise `parseComponent` makes: a promoted field survives a
		// round trip rather than being stripped from somebody's file.
		const layout = parseLayout(
			withModifiers([{ name: 'Ring', target: 'ac', amount: '1', priority: 5 }]),
		);
		expect(serialiseLayout(layout)).toContain('"priority": 5');
	});
});

describe('parseLayout: the compendium', () => {
	const withCompendium = (compendium: unknown) =>
		JSON.stringify({ name: 'L', compendium, components: [] });

	it('keeps it through a round trip, whatever it says and in its order', () => {
		for (const compendium of [
			{ system: 'emberfall', names: { might: 'abilities.MIG', armor: 'armor_class' } },
			{ names: ['armor'], system: 5, later: true },
			{},
		]) {
			const text = serialiseLayout(parseLayout(withCompendium(compendium)));
			expect(JSON.stringify(parseLayout(text).compendium)).toBe(JSON.stringify(compendium));
			expect(serialiseLayout(parseLayout(text))).toBe(text);
		}
	});

	it('leaves the key absent where the layout names none', () => {
		const layout = parseLayout(JSON.stringify({ name: 'L', components: [] }));
		expect('compendium' in layout).toBe(false);
		expect(compendiumSystem(layout)).toBe('');
		expect([...compendiumNames(layout)]).toEqual([]);
	});

	it('refuses one that is not an object, naming the key', () => {
		for (const compendium of ['emberfall', ['emberfall'], 1, null]) {
			expect(() => parseLayout(withCompendium(compendium))).toThrow(
				'"compendium" must be an object naming the system this layout picks from.',
			);
		}
	});

	it('reads only what is a name, and no more of it', () => {
		const layout = parseLayout(
			withCompendium({ system: ' emberfall ', names: { armor: 'armor_class', might: 5, grace: ' ' } }),
		);
		expect(compendiumSystem(layout)).toBe('emberfall');
		expect([...compendiumNames(layout)]).toEqual([['armor', 'armor_class']]);
		expect(compendiumSystem(parseLayout(withCompendium({ system: 5 })))).toBe('');
	});
});

describe('parseLayout: promoted fields', () => {
	const withPromoted = (promotedFields: unknown) =>
		JSON.stringify({ name: 'L', promotedFields, components: [] });

	it('keeps every row through a round trip, in order', () => {
		const layout = parseLayout(
			withPromoted([
				{ name: 'level', property: 'level' },
				{ name: 'hp.max', property: 'hp_max' },
			]),
		);
		expect(layout.promotedFields).toEqual([
			{ name: 'level', property: 'level' },
			{ name: 'hp.max', property: 'hp_max' },
		]);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});

	it('leaves the key absent where the layout declares none', () => {
		// `parse/layout.ts`'s recorded trap, a fifth time — and here it is also
		// the off-by-default promise: a layout with no key does no frontmatter
		// work at all, so it must not grow one on first save.
		const layout = parseLayout(JSON.stringify({ name: 'L', components: [] }));
		expect('promotedFields' in layout).toBe(false);
		expect(serialiseLayout(layout)).not.toContain('promotedFields');
	});

	it('refuses a key that is not an array of objects', () => {
		// `modifiers`' own terms: the shape refuses the file, because a row that
		// is not an object has no `name` or `property` to read off.
		expect(() => parseLayout(withPromoted('level'))).toThrow(LayoutParseError);
		expect(() => parseLayout(withPromoted(['level']))).toThrow(LayoutParseError);
		expect(() => parseLayout(withPromoted([1]))).toThrow(LayoutParseError);
		expect(() => parseLayout(withPromoted([null]))).toThrow(LayoutParseError);
		expect(() => parseLayout(withPromoted([[]]))).toThrow(LayoutParseError);
		expect(() => parseLayout(withPromoted({}))).toThrow(LayoutParseError);
	});

	it('names the key and the shape in the refusal', () => {
		expect(() => parseLayout(withPromoted('level'))).toThrow(
			'"promotedFields" must be an array of objects, one promoted field per entry.',
		);
	});

	it('accepts rows it will later report as unusable', () => {
		// Contents are the editor's business: a row with no property and one
		// pointing at a name the layout does not publish both survive the parse.
		const layout = parseLayout(
			withPromoted([{ name: 'level' }, { name: 'gone', property: 'gone' }]),
		);
		expect(layout.promotedFields).toHaveLength(2);
	});

	it('preserves a member this version does not understand', () => {
		const layout = parseLayout(
			withPromoted([{ name: 'level', property: 'level', format: 'roman' }]),
		);
		expect(serialiseLayout(layout)).toContain('"format": "roman"');
	});
});

describe('parseLayout: reset bindings', () => {
	const withReset = (reset: unknown) =>
		JSON.stringify({
			name: 'L',
			components: [
				{
					id: 'hp',
					type: 'card',
					label: 'HP',
					position: { col: 1, row: 1, width: 1, height: 1 },
					reset,
				},
			],
		});

	const resetOf = (reset: unknown) =>
		parseLayout(withReset(reset)).components[0]?.reset;

	it('accepts a binding with each action, as a one-element list', () => {
		// A single binding may be written on its own; it normalises to a list so
		// nothing downstream has to ask which form the author used.
		expect(resetOf({ trigger: 'Long rest', action: 'full' })).toEqual([
			{ trigger: 'Long rest', action: 'full' },
		]);
		expect(resetOf({ trigger: 'Downtime', action: 'empty' })).toEqual([
			{ trigger: 'Downtime', action: 'empty' },
		]);
		expect(
			resetOf({ trigger: 'Long rest', action: 'formula', to: 'mod(con)' }),
		).toEqual([{ trigger: 'Long rest', action: 'formula', to: 'mod(con)' }]);
	});

	it('accepts several bindings, each with its own action', () => {
		// The case the single binding could not express: in 5e everything a
		// short rest restores is restored by a long rest too, and the two need
		// not restore it to the same thing.
		expect(
			resetOf([
				{ trigger: 'Short rest', action: 'formula', to: '1' },
				{ trigger: 'Long rest', action: 'full' },
			]),
		).toEqual([
			{ trigger: 'Short rest', action: 'formula', to: '1' },
			{ trigger: 'Long rest', action: 'full' },
		]);
	});

	it('refuses two bindings on one trigger', () => {
		// The button would apply both in file order and the second would win,
		// which is not a reading anyone intended.
		expect(() =>
			parseLayout(
				withReset([
					{ trigger: 'Long rest', action: 'full' },
					{ trigger: 'Long rest', action: 'empty' },
				]),
			),
		).toThrow(LayoutParseError);
	});

	it('carries the column a binding names, and refuses one that is not a string', () => {
		// Whether `reset` is a binding at all is the file format's business;
		// whether "Active" names a column of anything is contents, reported in
		// the editor while every sheet goes on rendering.
		expect(
			resetOf({ trigger: 'Long rest', column: 'Active', action: 'empty' }),
		).toEqual([{ trigger: 'Long rest', column: 'Active', action: 'empty' }]);
		expect(() =>
			parseLayout(withReset({ trigger: 'Long rest', column: 3, action: 'empty' })),
		).toThrow(LayoutParseError);
	});

	it('refuses a blank column', () => {
		// A blank column names nothing, and reading it as absence would collide
		// with the binding that deliberately names none — in the duplicate check
		// below, where the two would then be one key.
		expect(() =>
			parseLayout(withReset({ trigger: 'Long rest', column: '   ', action: 'empty' })),
		).toThrow(LayoutParseError);
	});

	it('accepts one trigger reaching two columns', () => {
		// The pair is what identifies a binding: a long rest that clears
		// Conditions and refills Uses on one table is one trigger and two
		// columns, which is the case the old rule could not express.
		expect(
			resetOf([
				{ trigger: 'Long rest', column: 'Active', action: 'empty' },
				{ trigger: 'Long rest', column: 'Uses', action: 'full' },
			]),
		).toEqual([
			{ trigger: 'Long rest', column: 'Active', action: 'empty' },
			{ trigger: 'Long rest', column: 'Uses', action: 'full' },
		]);
	});

	it('refuses two bindings on one trigger-and-column pair', () => {
		expect(() =>
			parseLayout(
				withReset([
					{ trigger: 'Long rest', column: 'Active', action: 'empty' },
					{ trigger: 'Long rest', column: 'Active', action: 'full' },
				]),
			),
		).toThrow(LayoutParseError);
	});

	it('names the column in that refusal, and does not where there is none', () => {
		// The two refusals are about different things and the author has to be
		// able to tell which: one component bound twice, against one column
		// bound twice.
		expect(() =>
			parseLayout(
				withReset([
					{ trigger: 'Long rest', column: 'Active', action: 'empty' },
					{ trigger: 'Long rest', column: 'Active', action: 'full' },
				]),
			),
		).toThrow(/binds "Active" to "Long rest" more than once/);
		expect(() =>
			parseLayout(
				withReset([
					{ trigger: 'Long rest', action: 'empty' },
					{ trigger: 'Long rest', action: 'full' },
				]),
			),
		).toThrow(/binds to "Long rest" more than once/);
	});

	it('accepts a binding that names a column beside one that names none', () => {
		// Not a duplicate: the pair differs, so both apply and the parser has
		// nothing to say about which column either names.
		expect(
			resetOf([
				{ trigger: 'Long rest', action: 'empty' },
				{ trigger: 'Long rest', column: 'Active', action: 'empty' },
			]),
		).toHaveLength(2);
	});

	it('round-trips a column through serialiseLayout', () => {
		const layout = parseLayout(
			withReset([
				{ trigger: 'Long rest', column: 'Active', action: 'empty' },
				{ trigger: 'Long rest', column: 'Uses', action: 'full' },
			]),
		);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});

	/*
	 * `where` (`docs/features/record-set-reset-scope.md`): its shape is the file
	 * format's, its text is contents, and it is not half of a binding's identity.
	 */
	it('carries a condition a binding holds', () => {
		expect(
			resetOf({ trigger: 'Short rest', action: 'full', where: 'Recharges == 1' }),
		).toEqual([{ trigger: 'Short rest', where: 'Recharges == 1', action: 'full' }]);
	});

	it('refuses a condition that is not a string, naming the key', () => {
		// Whether this component can check a condition at all is contents, and
		// left to the press; a number where text belongs is the file's shape.
		for (const where of [1, true, { is: 'Recharges == 1' }]) {
			expect(() =>
				parseLayout(withReset({ trigger: 'Short rest', action: 'full', where })),
			).toThrow(/"where" must be a string\./);
		}
	});

	it('carries a blank condition, which reads as absent at the press', () => {
		// Unlike a blank `column`, which would collide with the binding naming
		// none: an absent `where` is the ordinary binding, so a blank one is too.
		expect(
			resetOf({ trigger: 'Short rest', action: 'full', where: '  ' }),
		).toEqual([{ trigger: 'Short rest', where: '  ', action: 'full' }]);
	});

	it('parses a binding without a condition to exactly the object it always did', () => {
		expect(resetOf({ trigger: 'Short rest', action: 'full' })).toEqual([
			{ trigger: 'Short rest', action: 'full' },
		]);
		expect(
			Object.keys(resetOf({ trigger: 'Short rest', action: 'full' })?.[0] ?? {}),
		).toEqual(['trigger', 'action']);
	});

	it('round-trips a layout carrying a condition byte for byte', () => {
		// Carried between `column` and `action` in the object it rebuilds, so an
		// editor-written layout reads back as the text it was written as.
		const written = serialiseLayout(
			parseLayout(
				withReset([
					{ trigger: 'Short rest', action: 'full', where: 'Recharges == 1' },
					{ trigger: 'Long rest', column: 'Uses', action: 'empty', where: 'x' },
				]),
			),
		);
		expect(written).toContain('"where": "Recharges == 1"');
		expect(serialiseLayout(parseLayout(written))).toBe(written);
	});

	it('still refuses two bindings on one trigger whatever their conditions say', () => {
		// Overlap depends on the data, so no check on the file can tell a pair
		// that is safe from one that is not; `bindingKey` stays trigger and column.
		expect(() =>
			parseLayout(
				withReset([
					{ trigger: 'Short rest', action: 'full', where: 'Recharges == 1' },
					{ trigger: 'Short rest', action: 'empty', where: 'Recharges == 2' },
				]),
			),
		).toThrow(/binds to "Short rest" more than once/);
	});

	/*
	 * A binding naming the field it writes
	 * (`docs/features/record-set-reset-field-targeting.md`, Part 5): the parser is
	 * unchanged. Naming a field makes its refusal per field, and the one pair its
	 * key cannot see — Every field beside a field — is refused where the
	 * component's declaration can be read, never here.
	 */
	describe('on a component whose parts are fields', () => {
		const typed = (type: string, reset: unknown) =>
			JSON.stringify(
				{
					name: 'L',
					components: [
						{
							id: 'rest_features',
							type,
							label: 'Rest features',
							position: { col: 1, row: 1, width: 6, height: 3 },
							reset,
						},
					],
				},
				null,
				'\t',
			);

		it('refuses one field twice on one trigger, whatever the conditions say', () => {
			for (const [first, second] of [
				[undefined, undefined],
				['Recharges == 1', undefined],
				['Recharges == 1', 'Recharges == 4'],
			] as const) {
				expect(() =>
					parseLayout(
						typed('record-set', [
							{ trigger: 'Short rest', column: 'Uses', action: 'full', ...(first ? { where: first } : {}) },
							{
								trigger: 'Short rest',
								column: 'Uses',
								action: 'formula',
								to: 'Uses + 1',
								...(second ? { where: second } : {}),
							},
						]),
					),
				).toThrow(/binds "Uses" to "Short rest" more than once/);
			}
		});

		it('carries two fields on one trigger', () => {
			expect(
				parseLayout(
					typed('record-set', [
						{ trigger: 'Long rest', column: 'Used', action: 'empty' },
						{ trigger: 'Long rest', column: 'Uses', action: 'full' },
					]),
				).components[0]?.reset,
			).toHaveLength(2);
		});

		it('carries a binding naming no field beside one naming a field, on a Record set and a Table alike', () => {
			for (const type of ['record-set', 'table']) {
				expect(
					parseLayout(
						typed(type, [
							{ trigger: 'Short rest', action: 'full' },
							{ trigger: 'Short rest', column: 'Uses', action: 'full' },
						]),
					).components[0]?.reset,
				).toHaveLength(2);
			}
		});

		it('round-trips a field-naming Record set binding byte for byte', () => {
			const text = typed('record-set', [
				{
					trigger: 'Short rest',
					column: 'Uses',
					where: 'Recharges == 1 || Recharges == 4',
					action: 'formula',
					to: 'Uses + 1',
				},
			]);
			const written = serialiseLayout(parseLayout(text));
			expect(written).toContain('"column": "Uses"');
			expect(serialiseLayout(parseLayout(written))).toBe(written);
		});
	});

	it('refuses a bad binding anywhere in the list', () => {
		expect(() =>
			parseLayout(
				withReset([
					{ trigger: 'Short rest', action: 'full' },
					{ trigger: 'Long rest' },
				]),
			),
		).toThrow(LayoutParseError);
	});

	it('round-trips a list of bindings', () => {
		const layout = parseLayout(
			withReset([
				{ trigger: 'Short rest', action: 'empty' },
				{ trigger: 'Long rest', action: 'full' },
			]),
		);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});

	it('leaves a component without a reset alone', () => {
		expect(parseLayout(VALID).components[0]?.reset).toBeUndefined();
	});

	it('refuses the pre-split shape rather than migrating it', () => {
		// `{ trigger, to: "max" }` from before the action was split out. No
		// file in the wild carries it, so naming it beats blessing it.
		expect(() => parseLayout(withReset({ trigger: 'Long rest', to: 'max' }))).toThrow(
			LayoutParseError,
		);
	});

	it('refuses a binding whose action it does not know', () => {
		expect(() =>
			parseLayout(withReset({ trigger: 'Long rest', action: 'max' })),
		).toThrow(LayoutParseError);
	});

	it('refuses a formula action with nothing to evaluate', () => {
		expect(() =>
			parseLayout(withReset({ trigger: 'Long rest', action: 'formula' })),
		).toThrow(LayoutParseError);
		expect(() =>
			parseLayout(withReset({ trigger: 'Long rest', action: 'formula', to: '  ' })),
		).toThrow(LayoutParseError);
	});

	it('refuses a binding with no trigger to bind to', () => {
		expect(() => parseLayout(withReset({ action: 'full' }))).toThrow(
			LayoutParseError,
		);
		expect(() => parseLayout(withReset('Long rest'))).toThrow(LayoutParseError);
	});

	it('keeps an expression left beside another action', () => {
		// Switching the action in the editor and back must not throw away what
		// was typed; it simply does not run.
		expect(
			resetOf({ trigger: 'Long rest', action: 'full', to: 'mod(con)' }),
		).toEqual([{ trigger: 'Long rest', action: 'full', to: 'mod(con)' }]);
	});

	it('round-trips a binding through serialiseLayout', () => {
		const layout = parseLayout(
			withReset({ trigger: 'Long rest', action: 'formula', to: 'mod(con)' }),
		);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});
});

describe('parseLayout: component ids', () => {
	const withId = (id: string) =>
		JSON.stringify({
			name: 'L',
			components: [
				{
					id,
					type: 'card',
					label: 'A',
					position: { col: 1, row: 1, width: 1, height: 1 },
				},
			],
		});

	const idsOf = (source: string) =>
		parseLayout(source).components.map((component) => component.id);

	it('migrates an id no formula could reference, rather than failing', () => {
		// "armour-class" tokenizes as armour minus class. The editor emitted
		// exactly this shape, so rejecting it would blank the sheet over a
		// name nothing could have been pointing at.
		expect(idsOf(withId('armour-class'))).toEqual(['armour_class']);
		expect(idsOf(withId('has space'))).toEqual(['has_space']);
		expect(idsOf(withId('a.b'))).toEqual(['a_b']);
		// A leading digit is not a name either.
		expect(idsOf(withId('2nd-wind'))).toEqual(['_2nd_wind']);
	});

	it('leaves usable ids exactly as written', () => {
		for (const id of ['abilities', 'armour_class', '_private', 'ac2']) {
			expect(idsOf(withId(id))).toEqual([id]);
		}
	});

	it('does not migrate one id onto another', () => {
		const source = JSON.stringify({
			name: 'L',
			components: ['armour_class', 'armour-class', 'armour.class'].map(
				(id, i) => ({
					id,
					type: 'card',
					label: `A${i}`,
					position: { col: 1, row: i + 1, width: 1, height: 1 },
				}),
			),
		});
		expect(idsOf(source)).toEqual([
			'armour_class',
			'armour_class_2',
			'armour_class_3',
		]);
	});

	it('migrates the reserved modifier namespace off a component', () => {
		/*
		 * `mod` is the modifier namespace (SPEC §5). `buildSheetScope` registers
		 * `${id}` and `${id}.${name}` into the same flat table the slots go into,
		 * so a component called `mod` would register `mod.DEX` beside
		 * `mod.armour_class` and one name would mean two things.
		 *
		 * Rewritten rather than refused, on the hyphen's own argument, and safe
		 * three times over: a note is keyed by label and not by id, so no
		 * character data moves; a formula that said `mod` was already ambiguous
		 * between a component and a library function; and nothing is released.
		 */
		expect(idsOf(withId('mod'))).toEqual(['mod_2']);
		// And the label is untouched, which is the whole of why the rewrite is
		// safe: a note's sections are keyed by label, so no stored value moves.
		expect(
			parseLayout(withId('mod')).components.map((one) => one.label),
		).toEqual(['A']);
	});

	it('leaves a name merely starting with the namespace alone', () => {
		// Only the exact spelling collides: `mod` plus a dot is the namespace, and
		// `modifier` is an ordinary name.
		expect(idsOf(withId('modifier'))).toEqual(['modifier']);
		expect(idsOf(withId('mod_bonus'))).toEqual(['mod_bonus']);
	});

	it('migrates the reserved self keyword off a component, on the same argument', () => {
		/*
		 * `self` is a Roster's own rows in an aggregate's first argument
		 * (SPEC §5): `sum(self, …)` inside a component's own formula has to mean
		 * that component's own rows, whichever component the layout happens to
		 * have called `self` — the same collision `mod` is reserved against, one
		 * segment over.
		 */
		expect(idsOf(withId('self'))).toEqual(['self_2']);
		expect(
			parseLayout(withId('self')).components.map((one) => one.label),
		).toEqual(['A']);
	});

	it('leaves a name merely starting with self alone', () => {
		expect(idsOf(withId('selfish'))).toEqual(['selfish']);
		expect(idsOf(withId('self_report'))).toEqual(['self_report']);
	});

	it('still reports two components genuinely sharing an id', () => {
		// Renaming these apart would hide an authoring error.
		const source = JSON.stringify({
			name: 'L',
			components: [1, 2].map((i) => ({
				id: 'abilities',
				type: 'card',
				label: `A${i}`,
				position: { col: 1, row: i, width: 1, height: 1 },
			})),
		});
		expect(() => parseLayout(source)).toThrow(LayoutParseError);
	});
});

describe('parseLayout', () => {
	it('parses a valid layout', () => {
		const layout = parseLayout(VALID);
		expect(layout.name).toBe('DnD 5e Caster');
		expect(layout.columns).toBe(6);
		expect(layout.components).toHaveLength(1);
	});

	it('carries component-specific config fields through', () => {
		const component = parseLayout(VALID).components[0] as unknown as Record<
			string,
			unknown
		>;
		expect(component.derived).toBe('mod(dex)');
	});

	it('rejects invalid JSON with a clear message', () => {
		expect(() => parseLayout('{nope')).toThrow(LayoutParseError);
	});

	it('rejects a component missing its id', () => {
		const bad = JSON.stringify({
			name: 'L',
			components: [
				{ type: 'card', label: 'DEX', position: { col: 1, row: 1, width: 1, height: 1 } },
			],
		});
		expect(() => parseLayout(bad)).toThrow(/id/);
	});

	it('refuses a short label that is not a string, naming the key, and keeps one that is', () => {
		// `docs/features/published-name-labels.md`: the walk reads it off every
		// publishing component, so a value no surface can draw is the parser's.
		const layout = (short: unknown): string =>
			JSON.stringify({
				name: 'L',
				components: [
					{ id: 'ac', type: 'card', label: 'Armor class', short, position: { col: 1, row: 1, width: 1, height: 1 } },
				],
			});
		expect(() => parseLayout(layout(3))).toThrow(
			'Component 1 ("Armor class") needs its "short" to be a string, or no "short" at all.',
		);
		expect(parseLayout(layout('AC')).components[0]?.short).toBe('AC');
		// Blank is absent to every reader, not a fault in the file.
		expect(() => parseLayout(layout('  '))).not.toThrow();
	});

	it('writes no short label a file did not hold, and keeps every one it did', () => {
		// Nothing writes a `short` the file did not hold (published-name-labels).
		expect(serialiseLayout(parseLayout(VALID))).not.toContain('"short"');
		const source = readFileSync('src/starters/5e.json', 'utf8');
		const once = serialiseLayout(parseLayout(source));
		expect(serialiseLayout(parseLayout(once))).toBe(once);
		expect(once.match(/"short"/g)?.length).toBe(source.match(/"short"/g)?.length);
	});

	it('rejects a malformed position', () => {
		const bad = JSON.stringify({
			name: 'L',
			components: [
				{ id: 'a', type: 'card', label: 'A', position: { col: 0, row: 1, width: 1, height: 1 } },
			],
		});
		expect(() => parseLayout(bad)).toThrow(/col/);
	});

	it('round-trips through serialiseLayout', () => {
		const layout = parseLayout(VALID);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});

	it('preserves top-level keys it does not understand', () => {
		const source = JSON.stringify({
			name: 'L',
			// Deliberately a key this version will never understand.
			// `resetTriggers` used to stand here, too close to the `triggers`
			// the parser is about to read; had the two been confused this would
			// have gone on passing while testing nothing.
			theme: 'parchment',
			promoted: ['hp'],
			components: [],
		});
		const layout = parseLayout(source);
		expect(layout.theme).toEqual('parchment');
		expect(layout.promoted).toEqual(['hp']);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});

	it('keeps the function library as written, and round-trips it', () => {
		const functions = [
			'mod(score) = floor((score - 10) / 2)',
			'prof = ceil(level / 4) + 1',
		];
		const layout = parseLayout(
			JSON.stringify({ name: 'L', functions, components: [] }),
		);
		expect(layout.functions).toEqual(functions);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});

	it('accepts a definition it cannot read, leaving that to the library', () => {
		// A typo in one function must not stop the layout loading, or every
		// sheet using it goes blank over a missing bracket.
		expect(() =>
			parseLayout(
				JSON.stringify({ name: 'L', functions: ['mod(score ='], components: [] }),
			),
		).not.toThrow();
	});

	it('rejects a function library that is not an array of strings', () => {
		// Deliberate, and the opposite call from the test above: what a line
		// says is the library's business and a bad one is reported, but what
		// shape the key is refuses loudly, as "columns" and "components"
		// already do. A layout is a plain file in the vault, the message names
		// the key and the shape it wants, and the sheet shows that message
		// rather than pretending to render — so the failure is diagnosable and
		// fixable, which a silently ignored key would not be.
		//
		// A map of name to body is not a supported spelling. It reads like one
		// because an earlier comment listed "a hand-authored function library"
		// among the keys this version did not understand and passed through
		// verbatim; SPEC §5 now defines the key, so it is validated.
		expect(() =>
			parseLayout(
				JSON.stringify({
					name: 'L',
					functions: { mod: 'floor((score - 10) / 2)' },
					components: [],
				}),
			),
		).toThrow(LayoutParseError);
		expect(() =>
			parseLayout(
				JSON.stringify({ name: 'L', functions: [42], components: [] }),
			),
		).toThrow(/array of strings/);
	});

	it('trims id, type, and label so they match trimmed note sections', () => {
		const layout = parseLayout(
			JSON.stringify({
				name: ' L ',
				components: [
					{
						id: ' str ',
						type: ' card ',
						label: ' Str ',
						position: { col: 1, row: 1, width: 1, height: 1 },
					},
				],
			}),
		);
		expect(layout.name).toBe('L');
		expect(layout.components[0]).toMatchObject({
			id: 'str',
			type: 'card',
			label: 'Str',
		});
	});

	it('rejects a label containing a line break', () => {
		const bad = JSON.stringify({
			name: 'L',
			components: [
				{
					id: 'a',
					type: 'card',
					label: 'St\nr',
					position: { col: 1, row: 1, width: 1, height: 1 },
				},
			],
		});
		expect(() => parseLayout(bad)).toThrow(/line break/);
	});

	it('rejects duplicate ids and duplicate labels', () => {
		const position = { col: 1, row: 1, width: 1, height: 1 };
		const dupId = JSON.stringify({
			name: 'L',
			components: [
				{ id: 'a', type: 'card', label: 'A', position },
				{ id: 'a', type: 'card', label: 'B', position },
			],
		});
		expect(() => parseLayout(dupId)).toThrow(/id/);
		const dupLabel = JSON.stringify({
			name: 'L',
			components: [
				{ id: 'a', type: 'card', label: 'A', position },
				{ id: 'b', type: 'card', label: 'A', position },
			],
		});
		expect(() => parseLayout(dupLabel)).toThrow(/label/i);
	});
});

describe('parseLayout: buffer clears', () => {
	const withReset = (reset: unknown) =>
		JSON.stringify({
			name: 'L',
			components: [
				{
					id: 'hp',
					type: 'pool',
					label: 'HP',
					position: { col: 1, row: 1, width: 1, height: 1 },
					reset,
				},
			],
		});
	const resetOf = (reset: unknown) =>
		parseLayout(withReset(reset)).components[0]?.reset;

	it('accepts an action and a buffer clear together', () => {
		// 5e: a long rest restores hit points and clears temporary ones.
		expect(
			resetOf({ trigger: 'Long rest', action: 'full', buffer: 'clear' }),
		).toEqual([{ trigger: 'Long rest', action: 'full', buffer: 'clear' }]);
	});

	it('accepts a buffer clear on its own, with no action', () => {
		// 4e: the end of an encounter clears temporary hit points and touches
		// nothing else. The layout had no way to say this before.
		expect(resetOf({ trigger: 'End of encounter', buffer: 'clear' })).toEqual([
			{ trigger: 'End of encounter', buffer: 'clear' },
		]);
	});

	it('refuses a binding that would do nothing at all', () => {
		expect(() => parseLayout(withReset({ trigger: 'Long rest' }))).toThrow(
			LayoutParseError,
		);
	});

	it('refuses a buffer value it does not know', () => {
		expect(() =>
			parseLayout(withReset({ trigger: 'Long rest', buffer: 'reset' })),
		).toThrow(LayoutParseError);
	});

	it('round-trips a buffer-only binding', () => {
		const layout = parseLayout(withReset({ trigger: 'Downtime', buffer: 'clear' }));
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});
});

/*
 * Components inside components (SPEC §4.2, §13).
 *
 * `children` is shared config the parser acts on, so the depth bound, the
 * flattened uniqueness checks and the ordered walk are all this file's
 * business — a refusal raised anywhere later would arrive after the parser had
 * already accepted and walked the depth it was refusing.
 */
describe('parseLayout: components inside components', () => {
	const at = (row: number, col = 1, width = 2) => ({
		col,
		row,
		width,
		height: 1,
	});

	/** A layout of one Group holding whatever it is given. */
	const withChildren = (children: unknown) =>
		JSON.stringify({
			name: 'L',
			components: [
				{
					id: 'outer',
					type: 'group',
					label: 'Outer',
					position: at(1),
					children,
				},
			],
		});

	it('keeps a hand-written empty children list through a round trip', () => {
		// The editor drops an emptied container's `children` key at the edit
		// (`editor/reparent.ts`), not here: normalising it at serialise time
		// would rewrite a file nobody edited.
		const source = serialiseLayout(parseLayout(withChildren([])));
		expect(serialiseLayout(parseLayout(source))).toBe(source);
		expect(parseLayout(source).components[0]?.children).toEqual([]);
	});

	const leaf = (id: string, row = 1) => ({
		id,
		type: 'card',
		label: id.toUpperCase(),
		position: at(row),
	});

	it('parses a child exactly as it parses a top-level component', () => {
		const layout = parseLayout(withChildren([leaf('str')]));
		expect(layout.components[0]?.children).toEqual([
			{ id: 'str', type: 'card', label: 'STR', position: at(1) },
		]);
	});

	it('holds a child to the same checks a top-level component gets', () => {
		// Position, the line-break rule on a label, and the reset shape: all of
		// them run over a child because the same function parses it.
		expect(() =>
			parseLayout(withChildren([{ ...leaf('str'), position: { col: 0, row: 1, width: 1, height: 1 } }])),
		).toThrow(/col/);
		expect(() =>
			parseLayout(withChildren([{ ...leaf('str'), label: 'S\ntr' }])),
		).toThrow(/line break/);
		expect(() =>
			parseLayout(withChildren([{ ...leaf('str'), reset: { trigger: 'Long rest' } }])),
		).toThrow(LayoutParseError);
	});

	it('names the container in a message about one of its children', () => {
		// "Component 1" of a list the author cannot see is not an address. The
		// message has to read as a path, or a broken child inside a group of six
		// is a hunt.
		expect(() =>
			parseLayout(withChildren([{ ...leaf('str'), position: undefined }])),
		).toThrow(/Outer.*component 1/s);
	});

	it('accepts a container inside a container', () => {
		// §13's motivating arrangement: an outer Group of Groups, each holding a
		// card and a table. The deepest legal component is three levels down.
		const layout = parseLayout(
			withChildren([
				{
					id: 'inner',
					type: 'group',
					label: 'Inner',
					position: at(1),
					children: [leaf('str')],
				},
			]),
		);
		expect(layout.components[0]?.children?.[0]?.children?.[0]?.id).toBe('str');
	});

	it('refuses a third container, naming the component and the rule', () => {
		const source = withChildren([
			{
				id: 'inner',
				type: 'group',
				label: 'Inner',
				position: at(1),
				children: [{ ...leaf('deep'), children: [leaf('str')] }],
			},
		]);
		expect(() => parseLayout(source)).toThrow(LayoutParseError);
		expect(() => parseLayout(source)).toThrow(/"DEEP"/);
		expect(() => parseLayout(source)).toThrow(/one level deep/);
		expect(() => parseLayout(source)).toThrow(/Move these components up a level\.$/);
	});

	it('refuses an empty list there too, naming the key rather than components it lacks', () => {
		// Still refused, since the rule is the key and not what it holds; but
		// "move these components up" named a fix with nothing to act on.
		const source = withChildren([
			{
				id: 'inner',
				type: 'group',
				label: 'Inner',
				position: at(1),
				children: [{ ...leaf('deep'), children: [] }],
			},
		]);
		expect(() => parseLayout(source)).toThrow(
			'Component 1 ("Outer") component 1 ("Inner") component 1 ("DEEP") cannot have a "children" list: it already sits inside 2 containers, and a container may hold containers only one level deep. Remove its empty "children" list.',
		);
	});

	it('refuses it whatever type the component is', () => {
		// Structural rather than type-aware, which is what keeps src/parse/ free
		// of any import from src/components/ and makes the rule hold for a
		// container type nobody has written yet.
		const source = withChildren([
			{
				id: 'inner',
				type: 'tab-set-nobody-has-written',
				label: 'Inner',
				position: at(1),
				children: [{ ...leaf('deep'), type: 'pool', children: [leaf('str')] }],
			},
		]);
		expect(() => parseLayout(source)).toThrow(/one level deep/);
	});

	it('counts containers, not tab sets, so a nested one turns on its tabs', () => {
		/*
		 * The pair the depth rule actually draws, and it is easy to state wrongly:
		 * this feature's own acceptance criteria said "a Tab set inside a Tab set is
		 * refused", which contradicted the scope bullet governing it and the code
		 * both. The rule counts *containers* — so the question is never whether the
		 * outer thing is a tab set, it is whether the tabs are containers too.
		 *
		 * Typed as tab sets deliberately, even though this file may not import the
		 * registry: the depth check is structural, so these are only strings to it,
		 * and naming them is what makes the case legible to a reader who arrives
		 * from the criterion.
		 */
		const nested = (tab: unknown) =>
			withChildren([
				{
					id: 'inner',
					type: 'tab-set',
					label: 'Inner',
					position: at(1),
					children: [tab],
				},
			]);

		// Tabs that are cards: the inner tab set is an ordinary second-level
		// container and there is no third.
		const cards = parseLayout(nested(leaf('str')));
		expect(
			cards.components[0]?.children?.[0]?.children?.[0]?.id,
		).toBe('str');

		// Tabs that are containers: those tabs are the third container.
		expect(() =>
			parseLayout(nested({ ...leaf('grp'), type: 'group', children: [leaf('str')] })),
		).toThrow(/one level deep/);
	});

	it('refuses a children key that is not a list', () => {
		expect(() => parseLayout(withChildren({}))).toThrow(/"children"/);
		expect(() => parseLayout(withChildren('str'))).toThrow(/"children"/);
	});

	it('leaves the key absent where a component has none', () => {
		// Every layout in the fixtures and the vault renders exactly as it did,
		// which is what an absent key has to mean.
		const layout = parseLayout(VALID);
		expect('children' in (layout.components[0] ?? {})).toBe(false);
		expect(serialiseLayout(layout)).not.toContain('children');
	});

	it('round-trips a nested layout', () => {
		const layout = parseLayout(
			withChildren([
				{
					id: 'inner',
					type: 'group',
					label: 'Inner',
					position: at(1),
					children: [leaf('str')],
				},
			]),
		);
		expect(parseLayout(serialiseLayout(layout))).toEqual(layout);
	});

	it('preserves unknown keys on a child, as it does on a top-level component', () => {
		const layout = parseLayout(
			withChildren([{ ...leaf('str'), derived: 'mod(str)' }]),
		);
		const child = layout.components[0]?.children?.[0] as unknown as Record<
			string,
			unknown
		>;
		expect(child.derived).toBe('mod(str)');
	});

	it('refuses a child colliding with a component in another container', () => {
		// Labels key note sections in a flat note, so containment scopes
		// neither a label nor an id: this is the same collision it always was.
		const collide = (key: 'id' | 'label') =>
			JSON.stringify({
				name: 'L',
				components: [
					{
						id: 'left',
						type: 'group',
						label: 'Left',
						position: at(1),
						children: [{ ...leaf('str'), [key]: key === 'id' ? 'shared' : 'Shared' }],
					},
					{
						id: 'right',
						type: 'group',
						label: 'Right',
						position: at(2),
						children: [{ ...leaf('dex', 2), [key]: key === 'id' ? 'shared' : 'Shared' }],
					},
				],
			});
		expect(() => parseLayout(collide('id'))).toThrow(/Duplicate component id/);
		expect(() => parseLayout(collide('label'))).toThrow(
			/Labels key note sections/,
		);
	});

	it('migrates a nested id against the whole flattened set', () => {
		// Not against its siblings: the id is what a formula writes, and a
		// formula does not know what a name is nested inside.
		const layout = parseLayout(
			JSON.stringify({
				name: 'L',
				components: [
					{ id: 'armour_class', type: 'card', label: 'A', position: at(1) },
					{
						id: 'outer',
						type: 'group',
						label: 'Outer',
						position: at(2),
						children: [
							{ id: 'armour-class', type: 'card', label: 'B', position: at(1) },
						],
					},
				],
			}),
		);
		expect(layout.components[1]?.children?.[0]?.id).toBe('armour_class_2');
	});
});

describe('walkComponents', () => {
	const block = (
		id: string,
		row: number,
		col: number,
		children?: ComponentConfig[],
	): ComponentConfig => ({
		id,
		type: children ? 'group' : 'card',
		label: id,
		position: { col, row, width: 1, height: 1 },
		...(children ? { children } : {}),
	});

	/*
	 * File order and grid order deliberately disagree at both levels, because
	 * that is the only shape where "grid reading order" and "the order somebody
	 * happened to type them" are distinguishable.
	 */
	const LAYOUT = [
		block('last', 3, 1),
		block('group', 2, 1, [block('inner_second', 1, 2), block('inner_first', 1, 1)]),
		block('first', 1, 1),
	];

	it('reads each level in grid order, children where their container sits', () => {
		expect(walkComponents(LAYOUT, everyLevelPlaced).map((entry) => entry.config.id)).toEqual([
			'first',
			'group',
			'inner_first',
			'inner_second',
			'last',
		]);
	});

	it('reports depth, parent, and the list a component lives in', () => {
		const inner = walkComponents(LAYOUT, everyLevelPlaced)[2];
		expect(inner?.depth).toBe(1);
		expect(inner?.parent?.id).toBe('group');
		expect(inner?.siblings).toBe(LAYOUT[1]?.children);
	});

	it('does not reorder the layout it was given', () => {
		// A render must not rewrite its own input, and the editor removes
		// through `siblings` by identity.
		walkComponents(LAYOUT, everyLevelPlaced);
		expect(LAYOUT.map((config) => config.id)).toEqual([
			'last',
			'group',
			'first',
		]);
	});

	it('reads the same order descending as it does flattened', () => {
		// The claim the sheet rests on, and it is not a restatement: the trigger
		// loop and the read-every-section pass iterate the flat walk, while the
		// grid draws by descending one level at a time through
		// `componentsInside`. If those two orders ever differ, the sheet renders
		// its cards in an order the name table and the tab order do not have —
		// and the flat walk is the one nothing draws, so nothing would show it.
		const walk = walkComponents(LAYOUT, everyLevelPlaced);
		const descend = (parent: ComponentConfig | null): string[] =>
			componentsInside(walk, parent).flatMap((config) => [
				config.id,
				...descend(config),
			]);
		expect(descend(null)).toEqual(walk.map((entry) => entry.config.id));
	});

	it('groups each level by its own container', () => {
		// Vacuity guard on the test above: a `componentsInside` that returned
		// everything at every level would still flatten to the same sequence for
		// a one-container layout read depth first.
		expect(componentsInside(walkComponents(LAYOUT, everyLevelPlaced), null).map((c) => c.id)).toEqual(
			['first', 'group', 'last'],
		);
		const group = LAYOUT[1] as ComponentConfig;
		expect(
			componentsInside(walkComponents(LAYOUT, everyLevelPlaced), group).map((c) => c.id),
		).toEqual(['inner_first', 'inner_second']);
	});

	it('keeps the file\'s order on a level whose children have no placement', () => {
		// A Tab set's tabs, told apart by the caller's predicate because this
		// file cannot ask the registry. The tabs' stored rows sort `inner_second`
		// first, and the strip draws the file's order, so the walk must too — and
		// only at that level: the top level is still read by position.
		const unplacedInside = (parent: ComponentConfig | null): boolean =>
			parent?.id !== 'group';
		const walk = walkComponents(LAYOUT, unplacedInside);
		expect(walk.map((entry) => entry.config.id)).toEqual([
			'first',
			'group',
			'inner_second',
			'inner_first',
			'last',
		]);
	});

	it('imports nothing from src/components to decide any of it', () => {
		// The depth check is structural rather than type-aware, which is what
		// keeps this file pure: five callers share this order, and one of them is
		// the layout editor, which does know the registry. The rule holds for a
		// container type nobody has written yet.
		const source = readFileSync(new URL('./layout.ts', import.meta.url), 'utf8');
		const imports = [...source.matchAll(/^import .*?from '([^']+)';$/gm)].map(
			(match) => match[1],
		);
		expect(imports.length).toBeGreaterThan(0);
		expect(imports.filter((path) => path?.includes('components'))).toEqual([]);
	});

	it('gives the same order for a layout that has been through the parser', () => {
		// The five callers all walk a parsed layout, so the order has to survive
		// parsing — which normalises shared config and could reorder `children`
		// without anything else noticing.
		const parsed = parseLayout(JSON.stringify({ name: 'L', components: LAYOUT }));
		expect(walkComponents(parsed.components, everyLevelPlaced).map((entry) => entry.config.id)).toEqual(
			walkComponents(LAYOUT, everyLevelPlaced).map((entry) => entry.config.id),
		);
	});
});

describe('mayHoldChildren', () => {
	it('permits two containers and no more', () => {
		// Exported so the layout editor offers a destination exactly where the
		// parser would accept one. The comparison lives once.
		expect(mayHoldChildren(0)).toBe(true);
		expect(mayHoldChildren(1)).toBe(true);
		expect(mayHoldChildren(2)).toBe(false);
	});
});

describe('parseLayout: a Record set with its field names shown', () => {
	const withHeadings = (extra: Record<string, unknown>) =>
		JSON.stringify({
			name: 'L',
			components: [
				{
					id: 'traits',
					type: 'record-set',
					label: 'Traits',
					position: { col: 1, row: 1, width: 7, height: 3 },
					fields: [{ key: 'Uses', type: 'number', hideHeading: true }],
					...extra,
				},
			],
		});

	it('keeps `fieldHeadings: true` through a round trip, byte for byte', () => {
		const once = serialiseLayout(parseLayout(withHeadings({ fieldHeadings: true })));
		expect(once).toContain('"fieldHeadings": true');
		expect(serialiseLayout(parseLayout(once))).toBe(once);
		// A field's own `hideHeading` rides along, ignored and kept.
		expect(once).toContain('"hideHeading": true');
	});

	it('reads a layout without the key as off, and does not grow one', () => {
		const layout = parseLayout(withHeadings({}));
		expect(layout.components[0]).not.toHaveProperty('fieldHeadings');
		expect(serialiseLayout(layout)).not.toContain('fieldHeadings');
	});

	it('keeps a hand-written `false` as written rather than rewriting the file', () => {
		// The editor omits a value matching the default when *it* writes; a
		// hand-edited `false` is the author's own spelling and survives.
		const once = serialiseLayout(parseLayout(withHeadings({ fieldHeadings: false })));
		expect(once).toContain('"fieldHeadings": false');
		expect(serialiseLayout(parseLayout(once))).toBe(once);
	});
});

describe('parseLayout: a Record set holding a text field as its group key', () => {
	/*
	 * `docs/features/free-text-group-key.md`. A text field is stored as no `type`
	 * (the editor's default is left out), or as a hand-written `"type": "text"`
	 * the editor never rewrites; a layout holding both, beside the `groupBy`
	 * naming one, must come back byte for byte or an author's own file is
	 * reformatted on every save.
	 */
	it('round-trips a typeless field, a hand-written text type and a groupBy byte for byte', () => {
		const layout = {
			name: 'Homebrew',
			components: [
				{
					id: 'features',
					type: 'record-set',
					label: 'Features',
					position: { col: 1, row: 1, width: 6, height: 3 },
					groupBy: 'Class',
					fields: [
						{ key: 'Class' },
						{ key: 'Subclass', type: 'text' },
						{ key: 'Uses', type: 'number', max: 3 },
					],
				},
			],
		};
		const text = JSON.stringify(layout, null, '\t') + '\n';
		const written = serialiseLayout(parseLayout(text));
		const again = serialiseLayout(parseLayout(written));
		expect(again).toBe(written);
		expect(written).toContain('"groupBy": "Class"');
		expect(written).toContain('"type": "text"');
		// The typeless field gained no type on the way through.
		const fields = (
			parseLayout(written).components[0] as unknown as {
				fields: { key: string; type?: string }[];
			}
		).fields;
		expect(fields[0]).toEqual({ key: 'Class' });
		expect(fields[1]).toEqual({ key: 'Subclass', type: 'text' });
	});
});

describe('idProblem: the id rule the parser and the Id field share', () => {
	const leaf = (id: string, label = id): ComponentConfig => ({
		id,
		type: 'card',
		label,
		position: { col: 1, row: 1, width: 1, height: 1 },
	});
	const nested = (): ComponentConfig[] => [
		{
			id: 'group',
			type: 'group',
			label: 'Group',
			position: { col: 1, row: 1, width: 4, height: 2 },
			children: [leaf('inner', 'Inner')],
		},
		leaf('outer', 'Outer'),
	];

	it('names each rule the field refuses', () => {
		const components = nested();
		const outer = components[1] ?? null;
		expect(idProblem(components, '', outer)).toBe('blank');
		expect(idProblem(components, 'armour-class', outer)).toBe('name');
		expect(idProblem(components, '2nd', outer)).toBe('name');
		expect(idProblem(components, 'mod', outer)).toBe('reserved');
		expect(idProblem(components, 'self', outer)).toBe('reserved');
		expect(idProblem(components, 'inner', outer)).toBe('taken');
		expect(idProblem(components, 'outer', outer)).toBeNull();
		expect(idProblem(components, 'fresh', outer)).toBeNull();
	});

	it('refuses in the parser what it refuses in the field', () => {
		// The parser migrates an id no formula could read rather than refusing
		// the file, which is its answer to the same rule.
		for (const id of ['armour-class', '2nd', 'mod', 'self']) {
			const parsed = parseLayout(
				JSON.stringify({ name: 'L', components: [leaf(id, 'One')] }),
			);
			const migrated = parsed.components[0]?.id ?? '';
			expect(migrated).not.toBe(id);
			expect(usableId(migrated)).toBe(true);
			expect(usableId(id)).toBe(false);
		}
		// And a duplicate at any depth refuses the file, as the field refuses it.
		const components = nested();
		const outer = components[1] as ComponentConfig;
		outer.id = 'inner';
		expect(idTaken(components, 'inner', outer)).toBe(true);
		expect(() =>
			parseLayout(JSON.stringify({ name: 'L', components })),
		).toThrow(/Duplicate component id "inner"/);
	});
});

describe('parseLayout: where a refusal is', () => {
	const pos = { col: 1, row: 1, width: 1, height: 1 };
	const refusal = (source: unknown): LayoutParseError => {
		try {
			parseLayout(JSON.stringify(source));
		} catch (error) {
			if (error instanceof LayoutParseError) return error;
			throw error;
		}
		throw new Error('parsed');
	};

	it('names the component a refusal inside it came from', () => {
		const error = refusal({
			name: 'X',
			components: [
				{ id: 'a', type: 'card', label: 'A', position: pos },
				{ id: 'b', type: 'card', label: 'B', position: { col: 1 } },
			],
		});
		expect(error.message).toBe('Component 2 ("B") position needs a positive integer "row".');
		expect(error.path).toEqual(['components', 1]);
	});

	it('names a nested component through its container', () => {
		const error = refusal({
			name: 'X',
			components: [
				{
					id: 'g',
					type: 'group',
					label: 'G',
					position: pos,
					children: [
						{ id: 'a', type: 'card', label: 'A', position: pos },
						{ id: 'b', type: 'card', position: pos },
					],
				},
			],
		});
		expect(error.message).toBe('Component 1 ("G") component 2 needs a non-empty "label" string.');
		expect(error.path).toEqual(['components', 0, 'children', 1]);
	});

	it('names the second of two components sharing a label, wherever it sits', () => {
		const error = refusal({
			name: 'X',
			components: [
				{ id: 'a', type: 'card', label: 'HP', position: pos },
				{
					id: 'g',
					type: 'group',
					label: 'G',
					position: pos,
					children: [{ id: 'b', type: 'card', label: 'HP', position: pos }],
				},
			],
		});
		expect(error.message).toBe(
			'Duplicate component label "HP". Labels key note sections, so they must be unique.',
		);
		expect(error.path).toEqual(['components', 0]);
	});

	it('names a top-level key, and carries no path for text that is not JSON', () => {
		expect(refusal({ name: 'X', columns: 0, components: [] }).path).toEqual(['columns']);
		let error: unknown;
		try {
			parseLayout('{"name": ');
		} catch (caught) {
			error = caught;
		}
		expect(error).toBeInstanceOf(LayoutParseError);
		expect((error as LayoutParseError).path).toBeUndefined();
	});
});

/*
 * **Every layout format this plugin has accepted, it still reads** (SPEC §3,
 * `docs/features/character-snapshots.md` § The parser reads every format it
 * has accepted). A snapshot freezes its layout's bytes and is never migrated,
 * so each snapshot fixture here is a layout written by a released version, held
 * as it was. A later change to `parseLayout` that refuses one has to upgrade
 * the old shape in memory instead. Add a fixture when the format changes;
 * never edit one.
 */
describe('a frozen layout from an earlier version', () => {
	it.each(['Records - Frozen at 0.13.0.md'])('still parses: %s', (name) => {
		const text = readFileSync(`src/test/fixtures/snapshots/${name}`, 'utf8');
		const read = readSnapshot(text);
		if (!read.ok) throw new Error(read.error);
		expect(() => parseLayout(read.parts.layoutText)).not.toThrow();
		expect(serialiseSnapshot(read.parts)).toBe(text);
	});
});
