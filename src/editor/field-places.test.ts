// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { getComponent } from '../components';
import { buildSheet } from '../formula/sheet';
import { Layout, parseLayout, serialiseLayout } from '../parse/layout';
import { boundTo, planTrigger } from '../view/reset-plan';
import { NO_PLACES } from '../field-rename-notice';
import { fieldRenameOf } from './field-carry';
import { fieldPlaces, renameFieldPlaces } from './field-places';

/*
 * The six places in a layout that name a list's field by its key
 * (`docs/features/field-change-conditions.md`, 5). Each case compares the file's
 * own bytes, so what a rename leaves alone is held to its last character.
 */

type Loose = Record<string, unknown>;
const at = (row: number) => ({ col: 1, row, width: 6, height: 2 });

/** A list naming **Active** everywhere it can, and everything near it that must stay. */
function layoutOf(edit: (parts: { spells: Loose; gear: Loose; layout: Loose }) => void = () => undefined): Layout {
	const spells: Loose = {
		id: 'spells',
		type: 'record-set',
		label: 'Spells',
		position: at(1),
		groupBy: ' active ',
		fields: [
			{ key: 'Active', type: 'toggle', whileOn: true },
			{ key: 'Level', type: 'number' },
			{ key: 'Range', type: 'text', visibleWhen: 'Active && Level > 0' },
			{ key: 'Cost', type: 'computed', formula: 'if( Active ,Level, Active.value + mod.Active)' },
			{ key: 'Modifiers', type: 'modifier' },
		],
		reset: [
			{ trigger: 'Long rest', column: 'Active', action: 'empty' },
			{ trigger: 'Short rest', column: 'Level', action: 'formula', to: 'if(Active, 1, 0)', where: '!Active' },
		],
	};
	const gear: Loose = {
		id: 'gear',
		type: 'table',
		label: 'Gear',
		position: at(3),
		rowHeader: 'Item',
		openRows: true,
		columns: [{ key: 'Worn', type: 'toggle' }, { key: 'Effect', type: 'modifier' }],
	};
	const layout: Loose = {
		name: 'Places',
		functions: ['lit(a) = Active + a'],
		triggers: ['Long rest', 'Short rest'],
		modifiers: [
			{ name: 'Bless', changes: [{ target: 'armor', amount: 'if(Active, 2, 1)' }, { target: 'armor', amount: '1' }], when: 'Active' },
			{ name: 'Guard', changes: [{ target: 'armor', amount: '1' }], when: 'mod.Active > 0' },
		],
		components: [
			{ id: 'armor', type: 'card', label: 'Armor', position: at(5), derived: '10 + count(spells, Active)' },
			spells,
			gear,
		],
	};
	edit({ spells, gear, layout });
	return parseLayout(JSON.stringify(layout));
}

const HELD = (): Loose => ({ id: 'Active', type: 'card', label: 'Active card', position: at(9), derived: '1' });

/** Rename **Active** in the list, and carry it as the editor does. */
function renamed(layout: Layout, to = 'Raised', from = 'Active') {
	const before = parseLayout(serialiseLayout(layout));
	const list = layout.components.find(({ id }) => id === 'spells') as unknown as { fields: Loose[] };
	const field = list.fields.find(({ key }) => key === from);
	if (field === undefined) throw new Error('no field');
	field.key = to;
	const bare = serialiseLayout(layout);
	const rename = fieldRenameOf(before, layout, { list: 'spells', from, to });
	if (rename === null) throw new Error('no rename');
	const places = renameFieldPlaces(layout, rename);
	return { bare, after: serialiseLayout(layout), places, rename };
}

describe('the six places', () => {
	it('gives each the new name and changes nothing else in the file', () => {
		const { bare, after, places } = renamed(layoutOf());
		let expected = bare;
		for (const [from, to] of [
			['" active "', '"Raised"'],
			['Active && Level', 'Raised && Level'],
			['if( Active ,Level, Active.value + mod.Active)', 'if( Raised ,Level, Active.value + mod.Active)'],
			['"column": "Active"', '"column": "Raised"'],
			['"if(Active, 1, 0)"', '"if(Raised, 1, 0)"'],
			['"!Active"', '"!Raised"'],
			['if(Active, 2, 1)', 'if(Raised, 2, 1)'],
			['"when": "Active"', '"when": "Raised"'],
		] as const) {
			expect(expected.split(from), from).toHaveLength(2);
			expected = expected.replace(from, to);
		}
		expect(after).toBe(expected);
		expect(places).toEqual({ rewritten: 8, shared: { definitions: [], lists: [] }, stuck: [], onSheet: [], already: [] });
		// The sheet's own formula, the function and the other definition keep the old name.
		for (const kept of ['10 + count(spells, Active)', 'lit(a) = Active + a', 'mod.Active > 0']) expect(after).toContain(kept);
	});

	it('gives a Stat block its exclusive key', () => {
		const layout = layoutOf(({ spells }) => {
			spells.type = 'stat-block';
			spells.exclusive = 'ACTIVE';
			delete spells.groupBy;
			spells.fields = [{ key: 'Active', type: 'toggle' }, { key: 'Modifiers', type: 'modifier' }];
			delete spells.reset;
		});
		const { after } = renamed(layout);
		expect(after).toContain('"exclusive": "Raised"');
	});

	it('leaves a reset worked out for the whole sheet', () => {
		const { after } = renamed(
			layoutOf(({ spells }) => (spells.reset = [{ trigger: 'Long rest', action: 'formula', to: 'Active + 1' }])),
		);
		expect(after).toContain('"to": "Active + 1"');
	});

	describe.each(['record-set', 'stat-block'])('the amount a reset of a %s writes', (type) => {
		/** Rest, then what the note holds for the list. */
		const rested = (layoutText: string, note: string): { text: string; failed: string[] } => {
			const layout = parseLayout(layoutText);
			const config = layout.components.find(({ id }) => id === 'spells');
			const component = config === undefined ? undefined : getComponent(config.type);
			if (config === undefined || component === undefined) throw new Error('no list');
			const read = component.read(note, config);
			if (!read.ok) throw new Error(read.error);
			const prepared = [{ config, component, data: read.data, error: null }];
			const { env } = buildSheet(layout, prepared);
			const plan = planTrigger('Long rest', boundTo('Long rest', prepared), env);
			return {
				failed: plan.failed,
				text: plan.edits.reduce((body, edit) => edit.component.write(edit.data, body, edit.config), note),
			};
		};
		const withCap = (more: Loose = {}, to = 'Cap'): Layout =>
			layoutOf(({ spells }) => {
				Object.assign(spells, {
					type,
					fields: [{ key: 'Cap', type: 'number' }, { key: 'Wounds', type: 'number' }],
					reset: [{ trigger: 'Long rest', column: 'Wounds', action: 'formula', to }],
					...more,
				});
				delete spells.groupBy;
			});
		const note = (cap: string) => `### Bear\n\n\`\`\`sheet\n${cap}: 7\nWounds: 2\n\`\`\`\n`;

		it('reads the renamed field, so a rest still writes it', () => {
			const { after, places } = renamed(withCap(), 'Limit', 'Cap');
			expect(after).toContain('"to": "Limit"');
			expect(places.rewritten).toBe(1);
			expect(rested(after, note('Limit'))).toEqual({
				failed: [],
				text: note('Limit').replace('Wounds: 2', 'Wounds: 7'),
			});
		});

		it('reads it where the field it writes is the renamed one', () => {
			const { after } = renamed(
				withCap({ reset: [{ trigger: 'Long rest', column: 'Cap', action: 'formula', to: 'Cap + 1' }] }),
				'Limit',
				'Cap',
			);
			expect(after).toContain('"column": "Limit"');
			expect(after).toContain('"to": "Limit + 1"');
		});
	});

	it('leaves the amount of a Stat block\'s own uses, which no record answers', () => {
		const { after, places } = renamed(
			layoutOf(({ spells }) => {
				Object.assign(spells, {
					type: 'stat-block',
					uses: '3',
					fields: [{ key: 'Active', type: 'toggle' }],
					reset: [{ trigger: 'Long rest', column: 'uses', action: 'formula', to: 'Active + 1' }],
				});
				delete spells.groupBy;
			}),
		);
		expect(after).toContain('"to": "Active + 1"');
		expect(places.rewritten).toBe(2);
	});

	it('leaves a formula that does not parse, and says nothing of it', () => {
		const { after, places } = renamed(
			layoutOf(({ spells }) => ((spells.fields as Loose[])[3] = { key: 'Cost', type: 'computed', formula: 'Active +' })),
		);
		expect(after).toContain('"Active +"');
		expect(places.already).toEqual([]);
	});

	it('names what each place is, for the JSON view', () => {
		const layout = layoutOf();
		const rename = renamed(layoutOf()).rename;
		expect(fieldPlaces(layout, rename).renamed.map(({ place }) => place)).toEqual([
			'Spells (Group by)',
			'Spells (Reset)',
			'Spells (Cost)',
			'Spells (Range)',
			'Spells (Reset)',
			'Spells (Reset)',
			'the modifier "Bless"',
			'the modifier "Bless"',
		]);
	});
});

describe('a definition another list or the sheet answers for', () => {
	const kept = (after: string) => {
		expect(after).toContain('if(Active, 2, 1)');
		expect(after).toContain('"when": "Active"');
	};

	it('stays, and names the lists that have the field', () => {
		const { after, places } = renamed(
			layoutOf(({ gear }) => (gear.columns as Loose[]).push({ key: 'Active', type: 'toggle' })),
		);
		kept(after);
		expect(places.shared).toEqual({ definitions: ['Bless'], lists: ['Gear'] });
		expect(places.onSheet).toEqual([]);
	});

	it('stays where the sheet has a value of the name', () => {
		const { after, places } = renamed(layoutOf(({ layout }) => (layout.components as Loose[]).push(HELD())));
		kept(after);
		expect(places.onSheet).toEqual(['Bless']);
		// The list's own formulas read its field whatever else has the name.
		expect(after).toContain('Raised && Level');
	});
});

describe('a place that already reads the new name', () => {
	const withRaised = (more: Loose[] = [], when = 'Raised') =>
		layoutOf(({ spells, layout }) => {
			(spells.fields as Loose[])[3] = { key: 'Cost', type: 'computed', formula: 'Raised + 1' };
			(layout.modifiers as Loose[]).push({ name: 'Ward', changes: [{ target: 'armor', amount: '1' }], when });
			(layout.components as Loose[]).push(...more);
		});

	it('is silent where nothing else answers to it', () => {
		expect(renamed(withRaised()).places.already).toEqual([]);
	});

	it('is named where the sheet does', () => {
		const { places, after } = renamed(withRaised([{ ...HELD(), id: 'Raised' }]));
		expect(places.already).toEqual(['Spells (Cost)', 'the modifier "Ward"']);
		expect(after).toContain('"Raised + 1"');
	});

	it('is named for a definition where another list has the field, and not for the list\'s own', () => {
		const layout = withRaised();
		const gear = layout.components.find(({ id }) => id === 'gear') as unknown as { columns: Loose[] };
		gear.columns.push({ key: 'Raised', type: 'toggle' });
		expect(renamed(layout).places.already).toEqual(['the modifier "Ward"']);
	});

	it('is left and named where it reads both, whatever else answers', () => {
		const { places, after } = renamed(withRaised([], 'Active && Raised'));
		expect(places.already).toEqual(['the modifier "Ward"']);
		expect(after).toContain('"Active && Raised"');
	});
});

it('names a list\'s resets once, however many read both names', () => {
	const { places } = renamed(
		layoutOf(({ spells }) => {
			const reset = { column: 'Level', action: 'empty', where: 'Active && Raised' };
			spells.reset = [{ ...reset, trigger: 'Long rest' }, { ...reset, trigger: 'Short rest' }];
		}),
	);
	expect(places.already).toEqual(['Spells (Reset)']);
});

describe('a name no formula reads', () => {
	it('moves the keys held by name and leaves every formula', () => {
		const { after, places } = renamed(layoutOf(), 'Is raised');
		expect(after).toContain('"groupBy": "Is raised"');
		expect(after).toContain('"column": "Is raised"');
		expect(after).toContain('Active && Level');
		expect(after).toContain('"when": "Active"');
		expect(places.rewritten).toBe(2);
	});

	it('names each formula it stopped once, and none of the keys that moved', () => {
		expect(renamed(layoutOf(), 'Is raised').places.stuck).toEqual([
			'Spells (Cost)',
			'Spells (Range)',
			'Spells (Reset)',
			'the modifier "Bless"',
		]);
		expect(renamed(layoutOf()).places.stuck).toEqual([]);
	});

	it('leaves out a definition another list still answers', () => {
		const layout = layoutOf(({ gear }) => (gear.columns as Loose[]).push({ key: 'Active', type: 'toggle' }));
		expect(renamed(layout, 'Is raised').places.stuck).toEqual(['Spells (Cost)', 'Spells (Range)', 'Spells (Reset)']);
	});

	it('says nothing once the field has a name the formulas read again', () => {
		const layout = layoutOf();
		renamed(layout, 'Is raised');
		const { places } = renamed(layout, 'Active', 'Is raised');
		expect(places).toEqual({ ...NO_PLACES, rewritten: 2 });
	});
});
