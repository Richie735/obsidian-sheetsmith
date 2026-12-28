import { describe, expect, it, vi } from 'vitest';
import { levelReorderNotice } from './level-reorder';
import { ApplyPlan, ApplyRefusal, planApply } from './json-apply';
import { lineAt } from '../parse/json-position';

/** Set by the one case that needs a serialisation the parser refuses. */
const breaking = { serialise: false };

vi.mock('../parse/layout', async (original) => {
	const real = await original<typeof import('../parse/layout')>();
	return {
		...real,
		// `serialiseChecked` is the check `validateLayoutText` calls; breaking it
		// throws what a serialisation the parser refuses would.
		serialiseChecked: (layout: Parameters<typeof real.serialiseChecked>[0]) =>
			breaking.serialise ? real.parseLayout('{"name": ') : real.serialiseChecked(layout),
	};
});

const pos = { col: 1, row: 1, width: 1, height: 1 };

function layout(components: Record<string, unknown>[]): string {
	return JSON.stringify({ name: 'Test', columns: 6, components }, null, '\t');
}

function plan(text: string, base: string | null): ApplyPlan {
	const result = planApply(text, base);
	if (!result.ok) throw new Error(`refused: ${result.message}`);
	return result;
}

function refusal(text: string, base: string | null): ApplyRefusal {
	const result = planApply(text, base);
	if (result.ok) throw new Error('applied');
	return result;
}

const hp = { id: 'hp', type: 'card', label: 'HP', position: pos };
const pool = { id: 'wounds', type: 'pool', label: 'Wounds', position: pos, max: 'hp' };

describe('planApply: what may be applied', () => {
	it('refuses text JSON.parse refuses, placing it by the scanner', () => {
		const text = '{\n\t"name": "Test"\n\t"components": []\n}';
		const result = refusal(text, null);
		expect(result.message).toMatch(/^Layout file is not valid JSON: /);
		// The comma is missing at the end of line 2, so line 2 is named, though
		// the engine only notices it on line 3's key.
		expect(lineAt(text, result.offset ?? -1)).toBe(2);
		expect(result.message).not.toMatch(/position/);
	});

	it('places a missing comma by the scanner where the engine names no position, as on iOS', () => {
		const text = '{\n\t"name": "Test"\n\t"components": []\n}';
		const parse = vi.spyOn(JSON, 'parse').mockImplementationOnce(() => {
			throw new SyntaxError("JSON Parse error: Expected '}'");
		});
		try {
			const result = refusal(text, null);
			expect(result.message).toBe("Layout file is not valid JSON: JSON Parse error: Expected '}'");
			expect(result.offset).toBe(text.indexOf('"Test"') + '"Test"'.length);
			expect(lineAt(text, result.offset ?? -1)).toBe(2);
		} finally {
			parse.mockRestore();
		}
	});

	it('refuses text parseLayout refuses, placing it on its component', () => {
		const text = layout([hp, { id: 'x', type: 'card', label: 'HP', position: pos }]);
		const result = refusal(text, null);
		expect(result.message).toBe(
			'Duplicate component label "HP". Labels key note sections, so they must be unique.',
		);
		expect(lineAt(text, result.offset ?? -1)).toBe(lineAt(text, text.indexOf('{', text.indexOf('['))));
	});

	it('refuses a text whose own serialisation would not parse again', () => {
		breaking.serialise = true;
		try {
			const result = refusal(layout([hp]), null);
			expect(result.offset).toBeNull();
		} finally {
			breaking.serialise = false;
		}
	});
});

describe('planApply: renames', () => {
	it('gives one label intent for a relabel on the same id', () => {
		const result = plan(layout([{ ...hp, label: 'Hit points' }, pool]), layout([hp, pool]));
		expect(result.intents).toEqual([{ kind: 'label', from: 'HP', to: 'Hit points' }]);
		expect(result.newLabels).toEqual(['Hit points']);
		expect(result.dangling).toEqual([]);
	});

	it('gives no intent for an id change, and names each formula still reading the old id', () => {
		const result = plan(layout([{ ...hp, id: 'hit_points' }, pool]), layout([hp, pool]));
		expect(result.intents).toEqual([]);
		expect(result.dangling).toEqual([{ site: 'Wounds (Max formula)', id: 'hp' }]);
	});

	it('pairs nothing when the label and the id change together, and names the old id', () => {
		const result = plan(
			layout([{ ...hp, id: 'hit_points', label: 'Hit points' }, pool]),
			layout([hp, pool]),
		);
		expect(result.intents).toEqual([]);
		expect(result.dangling).toEqual([{ site: 'Wounds (Max formula)', id: 'hp' }]);
	});

	it('reads a hyphenated id on both sides as the same id', () => {
		const card = { ...hp, id: 'hit-points' };
		const result = plan(layout([{ ...card, label: 'Hit points' }]), layout([card]));
		expect(result.intents).toEqual([{ kind: 'label', from: 'HP', to: 'Hit points' }]);
		expect(result.dangling).toEqual([]);
	});

	it("gives a Card's key change its intent, a blank key read as its fallback", () => {
		const keyed = { ...hp, key: 'current' };
		expect(plan(layout([{ ...keyed, key: 'now' }]), layout([keyed])).intents).toEqual([
			{ kind: 'key', label: 'HP', from: 'current', to: 'now', perRecord: false },
		]);
		expect(plan(layout([keyed]), layout([hp])).intents).toEqual([
			{ kind: 'key', label: 'HP', from: 'value', to: 'current', perRecord: false },
		]);
	});

	it('gives a list entry renamed in place its intent, with perRecord from the declaration', () => {
		const spells = {
			id: 'spells',
			type: 'record-set',
			label: 'Spells',
			position: pos,
			fields: [{ key: 'Uses', type: 'number' }, { key: 'Notes' }],
		};
		const renamed = { ...spells, fields: [{ key: 'Charges', type: 'number' }, { key: 'Notes' }] };
		expect(plan(layout([renamed]), layout([spells])).intents).toEqual([
			expect.objectContaining({ kind: 'key', label: 'Spells', from: 'Uses', to: 'Charges', perRecord: true }),
		]);
	});

	it('infers nothing from a list reordered or grown', () => {
		const set = {
			id: 'abilities',
			type: 'card-set',
			label: 'Abilities',
			position: pos,
			entries: [{ key: 'STR' }, { key: 'DEX' }],
		};
		const reordered = { ...set, entries: [{ key: 'DEX' }, { key: 'STR' }] };
		const grown = { ...set, entries: [{ key: 'CON' }, { key: 'STR' }, { key: 'DEX' }] };
		expect(plan(layout([reordered]), layout([set])).intents).toEqual([]);
		expect(plan(layout([grown]), layout([set])).intents).toEqual([]);
	});

	it("gives a Stat block zone's heading change under the same key its intent", () => {
		const block = {
			id: 'forms',
			type: 'stat-block',
			label: 'Forms',
			position: pos,
			zones: [{ key: 'actions', heading: 'Actions' }],
		};
		const renamed = { ...block, zones: [{ key: 'actions', heading: 'Attacks' }] };
		expect(plan(layout([renamed]), layout([block])).intents).toEqual([
			{ kind: 'heading', label: 'Forms', from: 'Actions', to: 'Attacks' },
		]);
	});

	it('orders a chain so it migrates, and refuses a swap', () => {
		const a = { id: 'a', type: 'card', label: 'A', position: pos };
		const b = { id: 'b', type: 'card', label: 'B', position: pos };
		const chain = plan(layout([{ ...a, label: 'B' }, { ...b, label: 'C' }]), layout([a, b]));
		expect(chain.intents).toEqual([
			{ kind: 'label', from: 'B', to: 'C' },
			{ kind: 'label', from: 'A', to: 'B' },
		]);
		const swap = refusal(layout([{ ...a, label: 'B' }, { ...b, label: 'A' }]), layout([a, b]));
		expect(swap.message).toBe(
			'Not applied, because "A" and "B" swap labels, and character notes cannot be migrated across a swap. Rename one to a label neither holds, apply, then rename it again.',
		);
	});

	it('runs label intents before key intents, which name the new label', () => {
		const keyed = { ...hp, key: 'current' };
		expect(
			plan(layout([{ ...keyed, key: 'now', label: 'Hit points' }]), layout([keyed])).intents,
		).toEqual([
			{ kind: 'label', from: 'HP', to: 'Hit points' },
			{ kind: 'key', label: 'Hit points', from: 'current', to: 'now', perRecord: false },
		]);
	});

	it('gives no intent for a type change on one id', () => {
		const result = plan(
			layout([{ ...hp, type: 'pool', label: 'Hit points' }]),
			layout([hp]),
		);
		expect(result.intents).toEqual([]);
	});

	it('does not list a formula reading a name that was never an id', () => {
		const reader = { ...pool, max: 'nonesuch + hp' };
		const result = plan(layout([reader]), layout([hp, reader]));
		expect(result.dangling).toEqual([{ site: 'Wounds (Max formula)', id: 'hp' }]);
	});

	it('compares nothing where the bytes being replaced do not parse', () => {
		const result = plan(layout([{ ...hp, label: 'Hit points' }, pool]), '{"name": ');
		expect(result).toMatchObject({ repair: true, intents: [], dangling: [], newLabels: [], reorders: [] });
	});
});

describe('planApply: level lists', () => {
	it("gives a Table level column's reorder the visual editor's sentence", () => {
		const table = {
			id: 'skills',
			type: 'table',
			label: 'Skills',
			position: pos,
			columns: [{ key: 'Training', type: 'level', levels: ['None', 'Proficient', 'Expert'] }],
		};
		const after = { ...table, columns: [{ key: 'Training', type: 'level', levels: ['None', 'Expert', 'Proficient'] }] };
		const [reorder] = plan(layout([after]), layout([table])).reorders;
		expect(reorder?.label).toBe('Skills');
		expect(reorder?.sentence(2)).toBe(
			levelReorderNotice(
				'Training',
				{ levels: ['None', 'Proficient', 'Expert'] },
				{ levels: ['None', 'Expert', 'Proficient'] },
				[],
				{ triggers: [], where: false, to: false },
				{ label: 'Skills', notes: 2 },
			),
		);
		expect(reorder?.sentence(2)).not.toBeNull();
	});

	it("gives a Track's shortened names the visual editor's sentence", () => {
		const track = { id: 'exhaustion', type: 'track', label: 'Exhaustion', position: pos, levels: ['Fine', 'Tired', 'Spent'] };
		const after = { ...track, levels: ['Fine', 'Tired'] };
		const [reorder] = plan(layout([after]), layout([track])).reorders;
		expect(reorder?.sentence(1)).toBe(
			levelReorderNotice(
				'Exhaustion',
				{ levels: ['Fine', 'Tired', 'Spent'] },
				{ levels: ['Fine', 'Tired'] },
				[],
				{ triggers: [], where: false, to: false },
				{ label: 'Exhaustion', notes: 1 },
			),
		);
	});

	it('says nothing for a level renamed in place', () => {
		const track = { id: 'exhaustion', type: 'track', label: 'Exhaustion', position: pos, levels: ['Fine', 'Tired'] };
		const after = { ...track, levels: ['Fine', 'Weary'] };
		expect(plan(layout([after]), layout([track])).reorders).toEqual([]);
	});
});

describe('planApply: the field that turns picked modifiers on', () => {
	const list = (fields: Record<string, unknown>[]) => ({
		id: 'spells',
		type: 'record-set',
		label: 'Spells',
		position: pos,
		fields,
	});
	const active = { key: 'Active', type: 'toggle', whileOn: true };
	const before = layout([list([{ key: 'Level', type: 'number' }, active])]);

	it.each<[string, Record<string, unknown>[], string]>([
		[
			'renamed to a name no modifier can read',
			[{ key: 'Level', type: 'number' }, { ...active, key: 'Is lit' }],
			'"Active" was renamed to "Is lit". It turns',
		],
		['removed', [{ key: 'Level', type: 'number' }], 'The field "Active" was removed. It turns'],
		[
			'made a number',
			[{ key: 'Level', type: 'number' }, { ...active, type: 'number' }],
			'"Active" was made a number field. It turns',
		],
	])('says what it did to records already picked where it is %s', (_name, fields, said) => {
		const { switches } = plan(layout([list(fields)]), before);
		expect(switches).toHaveLength(1);
		expect(switches[0]?.startsWith(said)).toBe(true);
	});

	it('says nothing of any other change', () => {
		for (const fields of [
			[{ key: 'Level', type: 'number' }, { ...active, whileOn: undefined }],
			[{ key: 'Rank', type: 'number' }, active],
			[{ key: 'Level', type: 'number' }, { ...active, key: 'Lit' }],
			[active, { key: 'Level', type: 'text' }],
		]) {
			expect(plan(layout([list(fields)]), before).switches).toEqual([]);
		}
	});
});
