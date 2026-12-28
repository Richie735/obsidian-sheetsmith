// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { getComponent } from '../components';
import { modifierTargetSource } from '../formula/modifier-targets';
import { formulaContext } from '../formula/resolve';
import { parseCharacter, serialiseCharacter } from '../parse/character';
import { parseLayout } from '../parse/layout';
import { applyPromotedFields, parsePromotedFields } from '../parse/promoted-fields';
import { STOPPED_DEFINITIONS, StoppedSample, stoppedSamples } from '../test/stopped-samples';
import { computeSheet } from './sheet-draw';
import { inPlayDecorations } from './placement-decorations';

/*
 * The mark on a value a stopped modifier would have changed
 * (`docs/features/field-change-conditions.md`, 3 and **F**), on every surface
 * that draws a note mark or an account button, over the sheet the harness
 * photographs.
 */

const REASON = 'its condition reads "Active", and nothing on this sheet is called that';
const WARD_FIX = 'To fix it, correct the condition in Lantern ward\'s modifiers.';
const SHAPE_FIX = 'To fix it, correct the condition in Giant shape\'s modifiers.';

function sheet(extra: StoppedSample[] = [], promotedFields?: unknown) {
	const samples = [...stoppedSamples(), ...extra];
	const layout = parseLayout(
		JSON.stringify({
			name: 'Stopped',
			components: samples.map(({ config }) => config),
			modifiers: STOPPED_DEFINITIONS,
			...(promotedFields === undefined ? {} : { promotedFields }),
		}),
	);
	const text = `---\nsheet-layout: Stopped\n---\n\n${samples.map(({ config, body }) => `## ${config.label}\n\n${body}\n`).join('\n')}`;
	const { prepared, env, modifiers } = computeSheet(parseCharacter(text), layout);
	const drawn = (id: string): HTMLElement => {
		const entry = prepared.find(({ config }) => config.id === id);
		if (entry?.component === undefined) throw new Error(`no component "${id}"`);
		const el = document.body.appendChild(document.createElement('div'));
		entry.component.render(el, entry.config, entry.data, {
			...formulaContext(entry.component, entry.config, entry.data, env),
			onChange: () => undefined,
			modifiers,
		});
		return el;
	};
	return { layout, text, env, modifiers, drawn };
}

const button = (el: HTMLElement, selector: string): HTMLButtonElement => {
	const found = el.querySelectorAll<HTMLButtonElement>(selector);
	expect(found, selector).toHaveLength(1);
	return found[0] as HTMLButtonElement;
};

/** What pressing the mark opens. */
const opened = (mark: HTMLButtonElement): string => {
	mark.click();
	const popovers = document.querySelectorAll('.sheetsmith-popover');
	expect(popovers).toHaveLength(1);
	return popovers[0]?.textContent ?? '';
};

afterEach(() => {
	for (const popover of Array.from(document.querySelectorAll('.sheetsmith-popover'))) popover.remove();
	document.body.replaceChildren();
});

describe('the mark a stopped modifier leaves', () => {
	it.each<[string, string, string, string, string]>([
		['a Card', 'armor_class', '.sheetsmith-note-mark', '1 modifier cannot apply', `Lantern ward — ward +2 (not applied: ${REASON})\n\n${WARD_FIX}`],
		[
			'a Card with an applied one and a note',
			'initiative',
			'.sheetsmith-note-mark',
			'1 modifier cannot apply, 1 note',
			`Ring of readiness — item +3\nLantern ward — ward +2 (not applied: ${REASON})\n\nTotal +3\n\n${WARD_FIX}\n\nNotes\nRing of readiness — "Roll twice, take the higher"`,
		],
		[
			'a Card dropdown',
			'size',
			'.sheetsmith-state-door',
			'Modifiers on Size, 1 cannot apply',
			`Spells · Giant shape — sets to Large (not applied: ${REASON})\n\nNow Medium\n\n${SHAPE_FIX}`,
		],
		['a Card set', 'abilities', ':nth-child(2) > .sheetsmith-note-mark', '1 modifier cannot apply', `Lantern ward — ward +2 (not applied: ${REASON})\n\n${WARD_FIX}`],
		['a Pool ceiling', 'hp', '.sheetsmith-pool-modifier-button', 'Modifiers on HP, 1 cannot apply', `Lantern ward — +5 (not applied: ${REASON})\n\n${WARD_FIX}`],
		[
			'a Pool\'s temporary points',
			'mana',
			'.sheetsmith-pool-modifier-button',
			'Modifiers on Mana, 1 cannot apply',
			`Spells · Lantern ward — grants 5 (not applied: ${REASON})\n\nNow 2\n\n${WARD_FIX}`,
		],
		['a Track run', 'fatigue', '.sheetsmith-track-modifier-button', 'Modifiers on Fatigue, 1 cannot apply', `Giant shape — +2 (not applied: ${REASON})\n\n${SHAPE_FIX}`],
		[
			'a Table cell',
			'skills',
			'td.sheetsmith-table-computed .sheetsmith-note-mark',
			'1 modifier cannot apply',
			`Spells · Lantern ward — +2 (not applied: ${REASON})\n\n${WARD_FIX}`,
		],
		[
			'a Table level ring',
			'skills',
			'.sheetsmith-state-door',
			'Modifiers on Stealth, 1 cannot apply',
			`Spells · Lantern ward — at least Proficient (not applied: ${REASON})\n\nNow Untrained\n\n${WARD_FIX}`,
		],
		[
			'a Table column total',
			'skills',
			'tfoot .sheetsmith-note-mark',
			'1 modifier cannot apply',
			`Spells · Lantern ward — "Doubled in the dark" (not applied: ${REASON})\n\n${WARD_FIX}`,
		],
		[
			'a Roster band head',
			'saves',
			'.sheetsmith-note-mark',
			'1 modifier cannot apply',
			`Giant shape · Bless — ward +1 (not applied: ${REASON})\n\nTo fix it, correct the condition of "Bless" in the layout.`,
		],
		[
			'a Roster ring',
			'saves',
			'.sheetsmith-state-door',
			'Modifiers on Resolve, 1 cannot apply',
			`Spells · Giant shape — sets to Proficient (not applied: ${REASON})\n\nNow Proficient\n\n${SHAPE_FIX}`,
		],
	])('%s', (_name, id, selector, name, account) => {
		const mark = button(sheet().drawn(id), selector);
		expect(mark.tagName).toBe('BUTTON');
		expect(mark.tabIndex).toBe(0);
		expect(mark.getAttribute('data-icon')).toBe('alert-triangle');
		expect(mark.getAttribute('aria-label')).toBe(name);
		expect(opened(mark)).toBe(account);
	});

	/** A record of its own holding these modifiers, beside everything the sheet already has. */
	const holding = (...parts: string[]): StoppedSample => ({
		config: {
			id: 'gear',
			type: 'record-set',
			label: 'Gear',
			position: { col: 1, row: 11, width: 6, height: 3 },
			fields: [{ key: 'Modifiers', type: 'modifier' }],
		} as StoppedSample['config'],
		body: parts.map((part, at) => `### Item ${at + 1}\n\n\`\`\`sheet\nModifiers: ${part}\n\`\`\`\n`).join('\n'),
	});

	/** Everything a value wears because a modifier reached it, whichever surface draws it. */
	const MOVED = [
		'.sheetsmith-modified',
		'.sheetsmith-pool-max-modified',
		'.sheetsmith-pool-temp-granted',
		'.sheetsmith-card-select-chosen',
		'.sheetsmith-level-ring-set',
		'.sheetsmith-track-segment-granted',
		'.sheetsmith-track-segment-blocked',
		'[aria-description]',
	].join(', ');

	it('leaves nothing under or around a value it did not move', () => {
		const { drawn } = sheet();
		for (const id of ['armor_class', 'size', 'abilities', 'hp', 'mana', 'skills', 'saves', 'fatigue']) {
			expect(drawn(id).querySelector(MOVED), id).toBeNull();
		}
	});

	it.each<[string, string, string]>([
		['a Card', 'armor_class', '.sheetsmith-modified'],
		['a Card dropdown', 'size', '.sheetsmith-card-select-chosen'],
		['a Card set', 'abilities', '.sheetsmith-modified'],
		['a Pool ceiling', 'hp', '.sheetsmith-pool-max-modified'],
		['a Pool\'s temporary points', 'mana', '.sheetsmith-pool-temp-granted'],
		['a Table cell', 'skills', '.sheetsmith-modified'],
		['a Table level ring', 'skills', '.sheetsmith-level-ring-set'],
		['a Track run', 'fatigue', '.sheetsmith-track-segment-granted'],
	])('keeps the mark of an applied one beside a stopped one: %s', (_name, id, mark) => {
		const { drawn } = sheet([
			holding(
				[
					'armor_class += 1',
					'size = option: Large',
					'abilities.CON += 1',
					'hp.max += 5',
					'mana.temp >= 5',
					'skills.perception += 1',
					'skills.stealth >= 1 in Training',
					'fatigue.count += 1',
				].join('; '),
			),
		]);
		const el = drawn(id);
		expect(el.querySelector(mark)).not.toBeNull();
		expect(el.querySelector('[data-icon="alert-triangle"]')).not.toBeNull();
	});

	it('still says why once a press has moved the ring', () => {
		const el = sheet().drawn('skills');
		const ring = Array.from(el.querySelectorAll<HTMLElement>('.sheetsmith-level-ring')).at(-1);
		if (ring === undefined) throw new Error('no ring');
		ring.click();
		expect(opened(button(el, '.sheetsmith-state-door'))).toBe(
			`Spells · Lantern ward — at least Proficient (not applied: ${REASON})\n\nNow Proficient\n\n${WARD_FIX}`,
		);
	});

	it('leaves the words out where the value draws none', () => {
		const door = button(
			sheet([holding('fatigue.count += 1 when Active note: Sore feet')]).drawn('fatigue'),
			'.sheetsmith-track-modifier-button',
		);
		const said = opened(door);
		expect(said).toContain(`Item 1 — +1 (not applied: ${REASON})`);
		expect(said).not.toContain('Sore feet');
	});

	it('gives way to a refusal, whose account is the refusal\'s alone', () => {
		const door = button(sheet([holding('size = option: Large', 'size = option: Medium')]).drawn('size'), '.sheetsmith-state-door');
		expect(door.getAttribute('aria-label')).toBe('Modifiers on Size');
		expect(door.getAttribute('data-icon')).toBe('info');
		expect(opened(door)).not.toContain('not applied');
	});

	it.each<[string, Record<string, unknown>, string]>([
		['a lone flag', { count: 1 }, 'inspired = 1'],
		['one of a checklist', { rows: [{ key: 'kind', name: 'Kind', count: 1 }] }, 'inspired.kind = 1'],
	])('marks %s, which draws what the note holds', (_what, shape, change) => {
		const flag = {
			config: { id: 'inspired', type: 'track', label: 'Inspired', position: { col: 1, row: 20, width: 3, height: 1 }, ...shape },
			body: '',
		} as unknown as StoppedSample;
		const el = sheet([flag, holding(`${change} when Active`)]).drawn('inspired');
		const door = button(el, '.sheetsmith-track-modifier-button');
		expect(door.getAttribute('aria-label')).toMatch(/^Modifiers on (Inspired|Kind), 1 cannot apply$/);
		expect(door.getAttribute('data-icon')).toBe('alert-triangle');
		expect(opened(door)).toBe(
			`Item 1 — sets to on (not applied: ${REASON})\n\nNow off\n\nTo fix it, correct the condition in Item 1's modifiers.`,
		);
		expect(el.querySelector(MOVED)).toBeNull();
	});

	it('says which column a Table has given no formula', () => {
		const kit: StoppedSample = {
			config: {
				id: 'kit',
				type: 'table',
				label: 'Kit',
				position: { col: 1, row: 20, width: 6, height: 2 },
				rowHeader: 'Item',
				openRows: true,
				columns: [{ key: 'Worn', type: 'computed' }, { key: 'Effect', type: 'modifier' }],
			} as unknown as StoppedSample['config'],
			body: '| Item | Effect |\n| --- | --- |\n| Ring | fatigue.count += 2 as item when Worn |\n',
		};
		expect(opened(button(sheet([kit]).drawn('fatigue'), '.sheetsmith-track-modifier-button'))).toContain(
			'Ring — item +2 (not applied: its condition reads "Worn", which is a computed column with no formula)',
		);
	});

	it('names one stopped beside several notes', () => {
		const mark = button(
			sheet([holding('armor_class += note: Warm', 'armor_class += note: Dry')]).drawn('armor_class'),
			'.sheetsmith-note-mark',
		);
		expect(mark.getAttribute('aria-label')).toBe('1 modifier cannot apply, 2 notes');
	});

	it('counts and corrects several together', () => {
		const mark = button(
			sheet([holding('armor_class += 1 when Active', 'armor_class += note: Warm', 'armor_class += note: Dry')]).drawn('armor_class'),
			'.sheetsmith-note-mark',
		);
		expect(mark.getAttribute('aria-label')).toBe('2 modifiers cannot apply, 2 notes');
		expect(opened(mark)).toBe(
			`Spells · Lantern ward — ward +2 (not applied: ${REASON})\nGear · Item 1 — +1 (not applied: ${REASON})\n\nTo fix them, correct each condition where it is written.\n\nNotes\nGear · Item 2 — "Warm"\nGear · Item 3 — "Dry"`,
		);
	});

	it('works every value out as if the modifier were not there', () => {
		const { env } = sheet();
		const names = ['armor_class', 'initiative', 'abilities.CON', 'hp.max', 'skills.perception', 'fatigue.count', 'saves.resolve'];
		expect(names.map((name) => [name, env.sheet(name)])).toEqual([
			['armor_class', 10],
			['initiative', 5],
			['abilities.CON', 3],
			['hp.max', 30],
			['skills.perception', 3],
			['fatigue.count', 4],
			['saves.resolve', 3],
		]);
	});

	it('leaves no form tint, which says a number moved', () => {
		const { modifiers } = sheet();
		expect(inPlayDecorations(['armor_class', 'hp.max', 'initiative'], (name) => modifiers.breakdown(name))).toEqual([]);
	});

	it('leaves no mark on a value calculated from a marked one', () => {
		const { drawn, env } = sheet([
			{
				config: {
					id: 'touch',
					type: 'card',
					label: 'Touch',
					position: { col: 1, row: 11, width: 3, height: 1 },
					derived: 'armor_class + mod.self',
				} as StoppedSample['config'],
				body: '',
			},
		]);
		expect(env.sheet('touch')).toBe(10);
		expect(drawn('touch').querySelector('.sheetsmith-note-mark')).toBeNull();
	});

	it('gives a promoted property the number shown', () => {
		const { layout, text, env } = sheet([], [{ property: 'ac', name: 'armor_class' }]);
		const { fields, retired } = parsePromotedFields(
			layout,
			layout.components.map((config) => modifierTargetSource(config, getComponent(config.type))),
		);
		const { note } = applyPromotedFields(parseCharacter(text), { fields, retired }, (name) => env.sheet(name));
		expect(note === 'unchanged' ? null : serialiseCharacter(note)).toContain('\nac: 10\n');
	});

	it('says why on the record that holds it', () => {
		const { drawn } = sheet([holding('armor_class += 1 when Active')]);
		const glyph = button(drawn('gear'), '.sheetsmith-record-modifier');
		expect(glyph.title).toBe(`Armor class — +1\nNot applied: ${REASON}`);
	});
});
