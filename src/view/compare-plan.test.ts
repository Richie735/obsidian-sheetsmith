/*
 * The compare plan (`docs/features/snapshot-compare.md` § What the sheet draws):
 * today's layout draws, the frozen layout computes, and components match by id.
 */
import { describe, expect, it } from 'vitest';
import { parseCharacter } from '../parse/character';
import { Layout } from '../parse/layout';
import { ComponentConfig } from '../types';
import { planCompare, readComparable, sameSection, settingsChanged } from './compare-plan';

const ADDED = 'Added since this snapshot';

function card(id: string, label: string, extra: Record<string, unknown> = {}): ComponentConfig {
	return { id, type: 'card', label, position: { col: 1, row: 1, width: 3, height: 2 }, ...extra };
}

function layout(components: ComponentConfig[], extra: Partial<Layout> = {}): Layout {
	return { name: 'Test', components, ...extra };
}

function body(sections: Record<string, string>): ReturnType<typeof parseCharacter> {
	const text = Object.entries(sections)
		.map(([label, value]) => `## ${label}\n\n\`\`\`sheet\nvalue: ${value}\n\`\`\`\n`)
		.join('\n');
	return parseCharacter(`---\nsheet-layout: Test\n---\n${text}`);
}

describe('the compare plan', () => {
	it('marks a stored value that changed, and nothing that did not', () => {
		const today = layout([card('ac', 'AC'), card('speed', 'Speed')]);
		const plan = planCompare(
			{ today, frozen: today, then: body({ AC: '15', Speed: '30' }), now: body({ AC: '17', Speed: '30' }) },
			ADDED,
		);
		expect(plan.compared).toEqual([
			{ id: 'ac', label: 'AC', marks: [{ part: null, kind: 'changed', now: '17' }] },
			{ id: 'speed', label: 'Speed', marks: [] },
		]);
		expect(plan.strip).toEqual([]);
	});

	it("draws a matched component with the frozen config at today's position and label", () => {
		const frozen = layout([card('ac', 'Armor', { derived: 'value + 1' })]);
		const today = layout([card('ac', 'AC', { derived: 'value + 2', position: { col: 5, row: 2, width: 2, height: 2 } })]);
		const plan = planCompare(
			{ today, frozen, then: body({ Armor: '15' }), now: body({ AC: '15' }) },
			ADDED,
		);
		const [drawn] = plan.drawn;
		expect(drawn?.config).toMatchObject({ label: 'AC', derived: 'value + 1', position: { col: 5, row: 2 } });
		expect(drawn?.data).toMatchObject({ value: '15' });
		expect(plan.compared[0]?.marks).toEqual([]);
		expect(plan.strip).toEqual(['AC: formula changed']);
	});

	it('draws a placeholder for a leaf added since, and lists a removed one under its frozen label', () => {
		const frozen = layout([card('ac', 'AC'), card('luck', 'Luck')]);
		const today = layout([card('ac', 'AC'), card('speed', 'Speed')]);
		const plan = planCompare(
			{ today, frozen, then: body({ AC: '15', Luck: '3' }), now: body({ AC: '15', Speed: '30' }) },
			ADDED,
		);
		expect(plan.drawn[1]).toMatchObject({ placeholder: ADDED, config: { id: 'speed' } });
		expect(plan.compared.map((entry) => entry.id)).toEqual(['ac']);
		expect(plan.strip).toEqual(['Luck: removed']);
	});

	it("rebuilds a container with its children, never touching today's layout", () => {
		const child = card('ac', 'AC');
		const added = card('speed', 'Speed');
		const group = { id: 'g', type: 'group', label: 'Defense', children: [child, added] } as ComponentConfig;
		const today = layout([group]);
		const frozen = layout([card('ac', 'AC', { derived: 'value' })]);
		const plan = planCompare({ today, frozen, then: body({ AC: '15' }), now: body({ AC: '15' }) }, ADDED);
		const [rebuilt] = plan.components;
		expect(rebuilt).not.toBe(group);
		expect(rebuilt?.children?.[0]).toMatchObject({ derived: 'value' });
		expect(rebuilt?.children?.[1]).toBe(added);
		expect(group.children?.[0]).toBe(child);
		// Every config the tree holds has its entry, by identity.
		expect(plan.drawn.map((entry) => entry.config)).toEqual([rebuilt, rebuilt?.children?.[0], added]);
	});

	it('finds a component renamed since under its old label, and reads no snapshot label', () => {
		const frozen = layout([card('ac', 'Armor')]);
		const today = layout([card('ac', 'AC')]);
		const plan = planCompare({ today, frozen, then: body({ Armor: '15' }), now: body({ AC: '16' }) }, ADDED);
		expect(plan.compared).toEqual([{ id: 'ac', label: 'AC', marks: [{ part: null, kind: 'changed', now: '16' }] }]);
	});

	it('reads one id under another type as removed and added', () => {
		const frozen = layout([card('notes', 'Notes')]);
		const notes = { id: 'notes', type: 'rich-text', label: 'Notes', position: { col: 1, row: 1, width: 6, height: 3 } } as ComponentConfig;
		const plan = planCompare({ today: layout([notes]), frozen, then: body({ Notes: 'x' }), now: body({}) }, ADDED);
		expect(plan.drawn[0]).toMatchObject({ placeholder: ADDED });
		expect(plan.strip).toEqual(['Notes: removed']);
	});

	it('names settings changed on a component without compare, never on one with it', () => {
		const track = (rows: string[]): ComponentConfig =>
			({ id: 'slots', type: 'track', label: 'Slots', position: { col: 1, row: 1, width: 6, height: 2 }, rows: rows.map((name) => ({ name, count: 2 })) }) as unknown as ComponentConfig;
		const plan = planCompare(
			{ today: layout([track(['1st', '2nd', '3rd'])]), frozen: layout([track(['1st', '2nd'])]), then: body({}), now: body({}) },
			ADDED,
		);
		expect(plan.strip).toEqual(['Slots: settings changed, shown as they were']);
		const moved = planCompare(
			{ today: layout([card('ac', 'AC', { position: { col: 3, row: 1, width: 3, height: 2 } })]), frozen: layout([card('ac', 'AC', { notePlaceholder: 'x' })]), then: body({}), now: body({}) },
			ADDED,
		);
		expect(moved.strip).toEqual([]);
	});

	it('names the functions and the modifier definitions when they changed', () => {
		const frozen = layout([card('ac', 'AC')], { functions: ['a(x) = x'] });
		const today = layout([card('ac', 'AC')], { functions: ['a(x) = x + 1'], modifiers: [] });
		const plan = planCompare({ today, frozen, then: body({ AC: '1' }), now: body({ AC: '1' }) }, ADDED);
		expect(plan.strip).toEqual(['Functions changed']);
		const modifiers = planCompare(
			{
				today: layout([card('ac', 'AC')], { modifiers: [] }),
				frozen: layout([card('ac', 'AC')], { modifiers: [{ name: 'bless' }] as Layout['modifiers'] }),
				then: body({ AC: '1' }),
				now: body({ AC: '1' }),
			},
			ADDED,
		);
		expect(modifiers.strip).toEqual(['Modifier definitions changed']);
	});

	it('says a component that cannot be read now cannot be compared, and still draws the snapshot', () => {
		// Today's config refuses its own key, so today's note cannot be read.
		const today = layout([card('ac', 'AC', { key: 'note' })]);
		const frozen = layout([card('ac', 'AC')]);
		const plan = planCompare({ today, frozen, then: body({ AC: '15' }), now: body({ AC: '17' }) }, ADDED);
		expect(plan.drawn[0]?.data).toMatchObject({ value: '15' });
		expect(plan.compared[0]?.marks).toEqual([]);
		expect(plan.strip).toEqual(['AC: cannot be compared now']);
	});

	it("compares a component without compare by its section's text", () => {
		const notes = { id: 'notes', type: 'rich-text', label: 'Notes', position: { col: 1, row: 1, width: 6, height: 3 } } as ComponentConfig;
		const today = layout([notes]);
		const text = (prose: string): ReturnType<typeof parseCharacter> =>
			parseCharacter(`---\nsheet-layout: Test\n---\n## Notes\n\n${prose}\n`);
		const same = planCompare({ today, frozen: today, then: text('Hello'), now: text('Hello  ') }, ADDED);
		expect(same.compared[0]?.marks).toEqual([]);
		const moved = planCompare({ today, frozen: today, then: text('Hello'), now: text('Bye') }, ADDED);
		expect(moved.compared[0]?.marks).toEqual([{ part: null, kind: 'changed', now: null }]);
	});
});

describe('what the plan never reads', () => {
	it('gives the identical plan for the same snapshot under another label', () => {
		const frozen = layout([card('level', 'Level'), card('prof', 'Proficiency bonus', { derived: '2 + floor((level - 1) / 4)' })]);
		const snapshot = (label: string): string =>
			[
				'---',
				'sheet-snapshot: "[[Mira]]"',
				`sheet-snapshot-label: ${label}`,
				'sheet-snapshot-taken: 2026-11-20T19:00',
				'---',
				'',
				'## Level',
				'',
				'```sheet',
				'value: 5',
				'```',
				'',
				'## Layout as it stood',
				'',
				'```sheetsmith-layout',
				JSON.stringify(frozen),
				'```',
				'',
			].join('\n');
		const planOf = (label: string) => {
			const read = readComparable(snapshot(label));
			if (!read.ok) throw new Error(read.error);
			return planCompare({ today: frozen, frozen: read.frozen, then: read.then, now: body({ Level: '7' }) }, ADDED);
		};
		const level5 = planOf('Level 5');
		expect(level5.compared[0]?.marks).toEqual([{ part: null, kind: 'changed', now: '7' }]);
		expect(planOf('Session 12')).toEqual(level5);
	});

	it('marks one box for one level change, however many derived numbers it moves', () => {
		const derived = Array.from({ length: 10 }, (_, at) => card(`d${at}`, `Derived ${at}`, { derived: `level + ${at}` }));
		const today = layout([card('level', 'Level'), ...derived]);
		const plan = planCompare({ today, frozen: today, then: body({ Level: '5' }), now: body({ Level: '7' }) }, ADDED);
		const marked = plan.compared.filter((entry) => entry.marks.length > 0);
		expect(plan.compared).toHaveLength(11);
		expect(marked.map((entry) => entry.id)).toEqual(['level']);
	});
});

describe('section text', () => {
	it('reads line endings and trailing whitespace as no difference', () => {
		expect(sameSection('a  \r\nb\n\n', 'a\nb')).toBe(true);
		expect(sameSection('a', 'b')).toBe(false);
		expect(sameSection(undefined, undefined)).toBe(true);
		expect(sameSection('a', undefined)).toBe(false);
	});
});

describe('settings changed', () => {
	const component = { formulaFields: ['derived', 'rows.*.formula'] };
	it('sets aside shared keys and formula fields, and ignores key order', () => {
		const frozen = { id: 'a', type: 'x', label: 'A', derived: '1', rows: [{ formula: 'x', name: 'n' }], tone: 'a' } as unknown as ComponentConfig;
		const today = { tone: 'a', id: 'a', type: 'x', label: 'B', derived: '2', rows: [{ name: 'n', formula: 'y' }] } as unknown as ComponentConfig;
		expect(settingsChanged(component, frozen, today)).toBe(false);
		expect(settingsChanged(component, frozen, { ...today, tone: 'b' } as ComponentConfig)).toBe(true);
	});
});
