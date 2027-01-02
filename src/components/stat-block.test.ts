// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { statBlock, StatBlockConfig, StatBlockData } from './stat-block';
import { card, CardConfig } from './card';
import { pool, PoolConfig } from './pool';
import { table, TableConfig } from './table';
import { ComponentConfig, ComponentDefinition, ModifierPush, NameLabel, RenderContext } from '../types';
import { buildSheet, ReadComponent } from '../formula/sheet';
import { makeFieldResolver } from '../formula/resolve';
import { nameText } from '../formula/name-label';
import { ModifierTargetSource, publishedEntries } from '../formula/modifier-targets';
import { closeAnchoredPanel } from '../ui/anchored-panel';
import { parseModifierPart } from '../parse/modifier-cell';
import { outcomeView } from '../test/modifier-views';
import { outcomeWords } from './modifier-breakdown';
import { GESTURE_COMMIT } from '../interaction/commit-window';
import { cancel, fingerPass, fingerTap, hold, pressDown } from '../test/pointer';
import { formsSamples } from '../../harness/samples';
import { sampleOf } from '../test/sample';
import { rendersLinks } from '../test/rendered-link';
import { faceOf } from '../test/select-face';

/*
 * Stat block (`docs/features/character-forms.md`): one form at a time over a
 * toggle field, a uses counter in the section's preamble, an action list at the
 * head of each record's prose, and every route into a fence refusing a link.
 */

const config: StatBlockConfig = {
	id: 'forms',
	type: 'stat-block',
	label: 'Wild Shape',
	position: { col: 1, row: 1, width: 6, height: 6 },
	recordName: 'Form',
	fields: [
		{ key: 'Active', type: 'toggle' },
		{ key: 'HP', type: 'number', maxSource: 'record' },
		{ key: 'Speed', type: 'text' },
		{ key: 'Modifiers', type: 'modifier' },
	],
	exclusive: 'Active',
	uses: '2',
	spendOnPick: true,
	zones: [
		{ key: 'vitals' },
		{ key: 'changes' },
		{
			key: 'attacks',
			type: 'table',
			heading: 'Attacks',
			columns: [{ key: 'Attack' }, { key: 'Bonus', type: 'number' }, { key: 'Damage' }],
		},
		{ key: 'traits', type: 'text', heading: 'Traits', collapsed: true },
	],
};

const BODY = [
	'',
	'```sheet',
	'uses: 1',
	'```',
	'',
	'### Brown Bear',
	'```sheet',
	'Active: yes',
	'HP: 22 / 34',
	'Speed: 40 ft., climb 30 ft.',
	'Modifiers: abilities.STR = 4; armour_class = 11; skills.perception >= 3',
	'```',
	'',
	'| Attack | Bonus | Damage |',
	'|---|---|---|',
	'| Bite | 6 | 1d8+4 piercing |',
	'| Claws | 6 | 2d6+4 slashing |',
	'',
	'Keen Smell. The bear has advantage on Wisdom (Perception) checks that rely on smell.',
	'',
	'### Wolf',
	'```sheet',
	'Active: no',
	'HP: 11 / 11',
	'Speed: 40 ft.',
	'Modifiers: abilities.DEX = 2; skills.stealth >= 4',
	'```',
	'',
].join('\n');

const context: RenderContext<StatBlockData> = {
	resolved: {},
	// The uses ceiling is the only formula field the panel reads here.
	resolveField: (field) => (field === 'uses' ? 2 : null),
	onChange: () => undefined,
};

function read(body: string, from: StatBlockConfig = config): StatBlockData {
	const result = statBlock.read(body, from);
	if (!result.ok || result.data === null) throw new Error('expected data');
	return result.data;
}

/** Render, and collect every edit the panel reports. */
function render(
	body: string = BODY,
	overrides: Partial<StatBlockConfig> = {},
	ctx: Partial<RenderContext<StatBlockData>> = {},
) {
	const merged = { ...config, ...overrides };
	const el = document.createElement('div');
	document.body.appendChild(el);
	const edits: StatBlockData[] = [];
	statBlock.render(el, merged, read(body, merged), {
		...context,
		onChange: (data) => edits.push(data),
		...ctx,
	});
	return { el, edits, merged };
}

/** Apply one reported edit to the body, as the view would. */
function applied(edit: StatBlockData, body: string = BODY, from: StatBlockConfig = config): string {
	return statBlock.write(edit, body, from);
}

const picker = (el: HTMLElement) =>
	el.querySelector<HTMLSelectElement>('.sheetsmith-stat-block-select') as HTMLSelectElement;

/** Switch to **Every form**, the face a form is edited on. */
function toLibrary(el: HTMLElement): void {
	el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-switch')?.click();
}

/** Press **Edit <noun>s**, a companion block's way onto its edit face. */
function toEdit(el: HTMLElement): void {
	el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-edit')?.click();
}

function choose(select: HTMLSelectElement, value: string): void {
	select.value = value;
	select.dispatchEvent(new Event('change'));
}

afterEach(() => {
	closeAnchoredPanel();
	document.body.replaceChildren();
});

describe('reading and writing', () => {
	it('round-trips the note byte for byte when nothing changed', () => {
		expect(statBlock.write({ records: {} }, BODY, config)).toBe(BODY);
		const data = read(BODY);
		expect(statBlock.write({ records: {} }, BODY, config)).toBe(BODY);
		expect(data.uses).toBe('1');
	});

	it('reads the action list off the head of the prose, and the prose after it', () => {
		const data = read(BODY);
		expect(data.records[0]?.zones?.attacks).toEqual({
			type: 'table',
			rows: [
				['Bite', '6', '1d8+4 piercing'],
				['Claws', '6', '2d6+4 slashing'],
			],
			after: '',
			notTable: null,
		});
		expect(data.records[0]?.zones?.traits).toEqual({
			type: 'text',
			text: 'Keen Smell. The bear has advantage on Wisdom (Perception) checks that rely on smell.',
			fromLead: true,
		});
	});

	it('reads a table further down the prose as prose', () => {
		const body = BODY.replace(
			'\n| Attack | Bonus | Damage |',
			'\nA line before.\n\n| Attack | Bonus | Damage |',
		);
		const data = read(body);
		expect(data.records[0]?.zones?.attacks).toBeUndefined();
		const traits = data.records[0]?.zones?.traits;
		expect(traits?.type === 'text' ? traits.text : '').toContain('| Bite | 6 |');
	});

	it('inserts the first uses count at the head of the preamble', () => {
		const body = BODY.replace('\n```sheet\nuses: 1\n```\n', '');
		const written = applied({ records: {}, uses: '2' }, body);
		expect(written.startsWith('\n```sheet\nuses: 2\n```\n\n### Brown Bear')).toBe(true);
	});
});

describe('one form at a time', () => {
	it('draws a long form name in a face beside the picker', async () => {
		// `ui/select-face.ts`: the plugin ellipsises the value on every engine.
		// The inactive Wolf renamed long, so choosing it is a real change.
		const long = 'Dire Wolf of the Northern Wastes, the Great Elder';
		const { el } = render(BODY.replace('### Wolf', `### ${long}`));
		const at = Array.from(picker(el).options).find((option) => option.text.includes(long))?.value ?? '';
		expect(faceOf(picker(el))?.textContent).not.toContain(long);
		choose(picker(el), at);
		// The face reads a microtask after the change.
		await Promise.resolve();
		const select = picker(el);
		expect(select.parentElement?.parentElement?.classList.contains('sheetsmith-stat-block-menu')).toBe(true);
		expect(select.options[select.selectedIndex]?.text).toContain(long);
		expect(faceOf(select)?.textContent).toBe(select.options[select.selectedIndex]?.text);
	});

	it('switches in one edit: the chosen on, the previous off, a use spent', () => {
		const { el, edits } = render();
		choose(picker(el), '1');
		expect(edits).toHaveLength(1);
		const written = applied(edits[0] as StatBlockData);
		expect(written).toBe(
			BODY.replace('uses: 1', 'uses: 0')
				.replace('Active: yes', 'Active: no')
				.replace('Active: no\nHP: 11', 'Active: yes\nHP: 11'),
		);
	});

	it('switches and spends nothing at no uses left', () => {
		const body = BODY.replace('uses: 1', 'uses: 0');
		const { el, edits } = render(body);
		choose(picker(el), '1');
		expect(edits).toHaveLength(1);
		expect(edits[0]?.uses).toBeUndefined();
		expect(el.textContent).toContain('Wolf active, no uses left');
	});

	it('turns every form off on None, and on Revert, in one edit each', () => {
		const none = render();
		choose(picker(none.el), '');
		const revert = render();
		revert.el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-revert')?.click();
		for (const { edits } of [none, revert]) {
			expect(edits).toHaveLength(1);
			expect(applied(edits[0] as StatBlockData)).toBe(BODY.replace('Active: yes', 'Active: no'));
		}
	});

	it('draws no Revert while no form is active', () => {
		const { el } = render(BODY.replace('Active: yes', 'Active: no'));
		expect(el.querySelector('.sheetsmith-stat-block-revert')).toBeNull();
		expect(el.textContent).toContain('No form is active. Choosing one spends a use.');
	});

	it('reports two forms on, draws both, and writes nothing on render', () => {
		const body = BODY.replace('Active: no', 'Active: yes');
		const { el, edits } = render(body);
		expect(edits).toHaveLength(0);
		const select = picker(el);
		expect(select.selectedOptions[0]?.textContent).toBe('Brown Bear and Wolf');
		expect(el.textContent).toContain(
			'Brown Bear and Wolf are both active, so both apply. Choose one to keep.',
		);
		expect(el.querySelectorAll('.sheetsmith-stat-block-form')).toHaveLength(2);
		// Choosing writes one on and every other off.
		choose(select, '0');
		expect(applied(edits[0] as StatBlockData, body)).toContain('### Wolf\n```sheet\nActive: no');
	});
});

describe('what the records push and publish', () => {
	const pushes = (body: string, from: StatBlockConfig = config): readonly ModifierPush[] =>
		statBlock.scopeModifiers?.(read(body, from), from)?.(() => null) ?? [];

	it('pushes only the forms that are on, each in play', () => {
		const pushed = pushes(BODY);
		expect(pushed.map((push) => push.part)).toEqual([
			'abilities.STR = 4',
			'armour_class = 11',
			'skills.perception >= 3',
		]);
		expect(pushed.every((push) => push.inPlay === true)).toBe(true);
		expect(pushed.every((push) => push.row.label === 'Brown Bear')).toBe(true);
	});

	it('pushes both forms where two are on', () => {
		const labels = new Set(pushes(BODY.replace('Active: no', 'Active: yes')).map((push) => push.row.label));
		expect([...labels]).toEqual(['Brown Bear', 'Wolf']);
	});

	it('pushes every record, none in play, with no exclusive set', () => {
		const companion = { ...config, exclusive: '' };
		const pushed = pushes(BODY, companion);
		expect(new Set(pushed.map((push) => push.row.label))).toEqual(new Set(['Brown Bear', 'Wolf']));
		expect(pushed.some((push) => push.inPlay === true)).toBe(false);
	});

	it('publishes active only with exclusive set, and uses only with uses set', () => {
		const named = statBlock.scopeValues?.(read(BODY), config).named ?? {};
		expect(named.active?.value).toBe(true);
		expect(named.uses?.compute?.(() => 2)).toBe(1);
		// Names the Stat block builds itself take `src/en.ts`'s words
		// (`docs/features/published-name-labels.md`).
		expect(named.active?.label).toBe('Active');
		expect(named.uses?.label).toBe('Uses left');
		// Marked as the block's own words, so a line holding one is always led.
		expect(named.active?.ownWord).toBe(true);
		expect(named.uses?.ownWord).toBe(true);
		const bare = statBlock.scopeValues?.(read(BODY, { ...config, exclusive: '', uses: '' }), {
			...config,
			exclusive: '',
			uses: '',
		});
		expect(bare).toEqual({});
	});
});

describe('a record whose fence will not read', () => {
	const broken = BODY.replace('Active: no\nHP: 11 / 11', 'Active no\nHP: 11 / 11');

	it('is absent from the picker and listed in Every form with its problem', () => {
		const { el } = render(broken);
		const offered = Array.from(picker(el).options).map((option) => option.textContent);
		expect(offered).toEqual(['None', 'Brown Bear']);
		el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-switch')?.click();
		const rows = el.querySelectorAll('.sheetsmith-stat-block-record');
		expect(rows).toHaveLength(2);
		expect(rows[1]?.querySelector('.sheetsmith-error')?.textContent).toContain('Every other form');
	});

	it('keeps its bytes through a neighbour switching off', () => {
		const { el, edits } = render(broken);
		choose(picker(el), '');
		expect(applied(edits[0] as StatBlockData, broken)).toBe(broken.replace('Active: yes', 'Active: no'));
	});
});

describe('a form at 0', () => {
	it('draws the number alone, with no error colour or sentence, and stays active', () => {
		const body = BODY.replace('HP: 22 / 34', 'HP: 0 / 34');
		const { el, edits } = render(body);
		// The capped vital is on screen at 0, so the absences below are not vacuous.
		const number = el.querySelector('.sheetsmith-stat-block-number');
		expect(number?.querySelector<HTMLInputElement>('.sheetsmith-record-input:not(.sheetsmith-pool-max)')?.value).toBe('0');
		expect(number?.querySelector<HTMLInputElement>('input.sheetsmith-pool-max')?.value).toBe('34');
		expect(el.querySelector('.sheetsmith-stat-block-down')).toBeNull();
		expect(el.querySelector('.sheetsmith-stat-block-down-note')).toBeNull();
		expect(edits).toHaveLength(0);
		expect(read(body).records[0]?.fields?.Active).toBe('yes');
	});

	// A capped field where 0 is the normal state: a Fate NPC's Stress, unhurt.
	it('leaves a Fate NPC\'s Stress of 0 / 1 reading as unhurt', () => {
		const body = ['', '### Thug', '```sheet', 'Active: yes', 'Stress: 0 / 1', '```', ''].join('\n');
		const { el } = render(body, {
			fields: [
				{ key: 'Active', type: 'toggle' },
				{ key: 'Stress', type: 'number', maxSource: 'record' },
			],
			uses: '',
			spendOnPick: false,
			zones: [{ key: 'vitals' }],
		});
		// Stress is drawn as a capped number, 0 over a ceiling of 1, so it took the capped branch.
		const number = el.querySelector('.sheetsmith-stat-block-number');
		expect(number?.querySelector<HTMLInputElement>('.sheetsmith-record-input:not(.sheetsmith-pool-max)')?.value).toBe('0');
		expect(number?.querySelector<HTMLInputElement>('input.sheetsmith-pool-max')?.value).toBe('1');
		expect(el.querySelector('.sheetsmith-stat-block-down')).toBeNull();
		expect(el.querySelector('.sheetsmith-stat-block-down-note')).toBeNull();
	});

	it('leaves a form\'s HP byte-identical across a switch away and back', () => {
		const away = render();
		choose(picker(away.el), '1');
		const switched = applied(away.edits[0] as StatBlockData);
		const back = render(switched);
		choose(picker(back.el), '0');
		const returned = applied(back.edits[0] as StatBlockData, switched);
		expect(returned).toContain('HP: 22 / 34');
		expect(returned).toContain('HP: 11 / 11');
	});
});

describe('the action list', () => {
	it('commits a cell through the table, leaving the prose byte-identical', () => {
		const written = applied({
			records: {},
			zoneEdits: { 0: { zone: 'attacks', table: { rows: { 1: { Bonus: '7' } } } } },
		});
		expect(written).toBe(BODY.replace('| Claws | 6 |', '| Claws | 7 |'));
	});

	it('gives a body with no table a headed block on its first row', () => {
		const written = applied({
			records: {},
			zoneEdits: { 1: { zone: 'attacks', table: { added: [{ Attack: 'Bite', Bonus: '4', Damage: '2d4+2 piercing' }] } } },
		});
		expect(written).toContain(
			'Modifiers: abilities.DEX = 2; skills.stealth >= 4\n```\n\n#### Attacks\n\n| Attack | Bonus | Damage |\n|---|---|---|\n| Bite | 4 | 2d4+2 piercing |\n',
		);
	});

	it('writes a 0.9.0 lead\'s table in place and adds no heading', () => {
		const written = applied({
			records: {},
			zoneEdits: { 0: { zone: 'attacks', table: { added: [{ Attack: 'Swipe' }] } } },
		});
		expect(written).toContain('| Claws | 6 | 2d6+4 slashing |\n| Swipe |  |  |\n');
		expect(written).not.toContain('####');
	});

	it('commits a wrapping cell once on Enter, never as a line break', () => {
		const { el, edits } = render();
		toLibrary(el);
		const damage = el.querySelectorAll<HTMLTextAreaElement>('.sheetsmith-stat-block-table textarea')[2] as HTMLTextAreaElement;
		damage.focus();
		damage.value = '1d8+5 piercing';
		damage.dispatchEvent(new Event('input'));
		const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
		damage.dispatchEvent(enter);
		expect(enter.defaultPrevented).toBe(true);
		damage.blur();
		expect(edits).toHaveLength(1);
		expect(applied(edits[0] as StatBlockData)).toBe(BODY.replace('1d8+4 piercing', '1d8+5 piercing'));
	});

	it('draws a row per action under Every form, each cell a field', () => {
		const { el } = render();
		toLibrary(el);
		const rows = el.querySelectorAll('.sheetsmith-stat-block-table tbody tr');
		expect(rows).toHaveLength(2);
		// The name and one per column, all one wrapping one-line control.
		expect(rows[0]?.querySelectorAll('input')).toHaveLength(0);
		expect(rows[0]?.querySelectorAll('textarea')).toHaveLength(3);
		// A number reads signed in its field, as in its row.
		expect(rows[0]?.querySelectorAll('textarea')[1]?.value).toBe('+6');
	});

	it('hides a column heading that repeats its zone heading, for sight only', () => {
		const heads = (root: HTMLElement): HTMLElement[] =>
			Array.from(root.querySelectorAll<HTMLElement>('.sheetsmith-stat-block-table thead th'));
		const zoned = (heading: string): Partial<StatBlockConfig> => ({
			zones: [
				{
					key: 'attacks',
					type: 'table',
					heading,
					columns: [{ key: 'Attack' }, { key: 'Bonus', type: 'number' }, { key: 'Damage' }],
				},
			],
		});
		// *Attack* under **Attack:**, by the tolerant match: spoken only.
		const { el } = render(BODY, zoned('Attack:'));
		toLibrary(el);
		const [name, bonus] = heads(el);
		expect(name?.querySelector('.sheetsmith-sr-only')?.textContent).toBe('Attack');
		expect(bonus?.querySelector('.sheetsmith-sr-only')).toBeNull();
		// **Attacks** over *Attack* do not match, and the column shows.
		document.body.replaceChildren();
		const shown = render();
		toLibrary(shown.el);
		expect(heads(shown.el)[0]?.querySelector('.sheetsmith-sr-only')).toBeNull();
		expect(heads(shown.el)[0]?.textContent).toBe('Attack');
	});

	it('reads in play as the same table with text cells: the name bold, the bonus signed', () => {
		const { el } = render(BODY.replace('| Bite | 6 |', '| [[Bite (Brown Bear)]] | 6 |'));
		const table = el.querySelector('.sheetsmith-stat-block-table');
		// The sheet's own Table, in its framed box, with a header row.
		expect(table?.classList.contains('sheetsmith-table')).toBe(true);
		expect(table?.parentElement?.classList.contains('sheetsmith-table-box')).toBe(true);
		expect(Array.from(table?.querySelectorAll('thead th') ?? []).map((th) => th.textContent)).toEqual([
			'Attack',
			'Bonus',
			'Damage',
			'',
		]);
		const rows = Array.from(el.querySelectorAll('.sheetsmith-stat-block-table tbody tr'));
		expect(rows).toHaveLength(2);
		expect(rows.every((row) => row.querySelector('input, textarea') === null)).toBe(true);
		expect(Array.from(rows[1]?.children ?? []).map((cell) => cell.textContent)).toEqual([
			'Claws',
			'+6',
			'2d6+4 slashing',
			'',
		]);
		expect(rows[1]?.querySelector('th[scope="row"] strong')?.textContent).toBe('Claws');
		// A link in a cell is still a link.
		expect(rows[0]?.querySelector('strong a')?.textContent).toBe('Bite (Brown Bear)');
		// One column structure on both faces: the same columns.
		const play = Array.from(table?.querySelectorAll('col') ?? []).map((col) => col.className);
		toLibrary(el);
		const edit = Array.from(el.querySelector('.sheetsmith-stat-block-detail .sheetsmith-stat-block-table')?.querySelectorAll('col') ?? []).map(
			(col) => col.className,
		);
		// The delete column too, empty in play, so the widths resolve alike.
		expect(edit).toEqual(play);
		expect(play[play.length - 1]).toBe('sheetsmith-stat-block-col-remove');
	});

	it('leaves the placeholder row Add writes out of In play, and keeps it under Every form', () => {
		const body = BODY.replace(
			'| Claws |',
			'| Attack | | |\n| Multiattack | | |\n| Claws |',
		);
		const { el } = render(body);
		const names = (root: Element): (string | null)[] =>
			Array.from(root.querySelectorAll('.sheetsmith-stat-block-table tbody tr')).map(
				(row) => row.firstElementChild?.textContent ?? null,
			);
		// The scaffold is gone; a named action with no numbers is still an action.
		expect(names(el)).toEqual(['Bite', 'Multiattack', 'Claws']);
		toLibrary(el);
		const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
		expect(detail.querySelectorAll('.sheetsmith-stat-block-table tbody tr')).toHaveLength(4);
	});

	it('draws nothing in play when every row is a placeholder: no heading, no box', () => {
		const body = BODY.replace(/\| Bite[^\n]*\n\| Claws[^\n]*/, '| Attack | | |');
		const { el } = render(body);
		expect(el.querySelector('.sheetsmith-stat-block-table')).toBeNull();
		expect(el.querySelector('.sheetsmith-stat-block-zone-table')).toBeNull();
		expect(el.textContent).not.toContain('None yet');
	});

});

describe('a link typed into the fence', () => {
	const typeInto = (input: HTMLInputElement, text: string) => {
		input.focus();
		input.value = text;
		input.dispatchEvent(new Event('input'));
		input.blur();
	};

	it('is refused in a text field, a number field and a modifier part', () => {
		const { el, edits } = render();
		toLibrary(el);
		const speed = el.querySelector<HTMLInputElement>('.sheetsmith-stat-block-text') as HTMLInputElement;
		typeInto(speed, '[[Fly]]');
		const hp = el.querySelector<HTMLInputElement>(
			'.sheetsmith-stat-block-number > .sheetsmith-record-input',
		) as HTMLInputElement;
		typeInto(hp, '[[Ten]]');
		expect(edits).toHaveLength(0);
		expect(el.textContent).toContain('Obsidian indexes no link inside one');
	});

	it('stamps a vital as holding a field exactly where the text field is drawn', () => {
		// The class stands in for `:has(.sheetsmith-stat-block-text)` (`docs/PATTERNS.md`
		// §5), so it is held to the field on both faces: none in play, one under
		// Every form.
		const agree = (el: HTMLElement) =>
			Array.from(el.querySelectorAll('.sheetsmith-stat-block-vital')).every(
				(vital) =>
					vital.classList.contains('sheetsmith-stat-block-vital-field') ===
					(vital.querySelector('.sheetsmith-stat-block-text') !== null),
			);
		const { el } = render();
		expect(agree(el)).toBe(true);
		toLibrary(el);
		expect(el.querySelector('.sheetsmith-stat-block-vital-field')).not.toBeNull();
		expect(agree(el)).toBe(true);
	});

	it('is written in an action cell, which is plain markdown', () => {
		const { el, edits } = render();
		toLibrary(el);
		const name = el.querySelector<HTMLTextAreaElement>(
			'.sheetsmith-stat-block-action-name textarea',
		) as unknown as HTMLInputElement;
		typeInto(name, '[[Bite (Brown Bear)]]');
		expect(edits).toHaveLength(1);
		expect(applied(edits[0] as StatBlockData)).toContain('| [[Bite (Brown Bear)]] | 6 |');
	});
});

describe('the configuration it refuses', () => {
	const refused = (overrides: Partial<StatBlockConfig>) => {
		const result = statBlock.read(BODY, { ...config, ...overrides });
		return result.ok ? null : result.error;
	};

	it('refuses exclusive naming a key no field declares', () => {
		expect(refused({ exclusive: 'Chosen' })).toContain('which no field declares');
	});

	it('refuses exclusive naming a field that is not a toggle', () => {
		expect(refused({ exclusive: 'HP' })).toContain('Name a toggle field');
	});

	it('refuses exclusive naming a text field', () => {
		expect(refused({ exclusive: 'Speed' })).toContain('a text field');
	});

	it('refuses a field keyed uses', () => {
		expect(
			refused({ fields: [...(config.fields ?? []), { key: 'Uses', type: 'number' }] }),
		).toContain('uses counter');
	});

});

describe('the library', () => {
	it('switches to Every form and lists every record with the active one marked', () => {
		const { el } = render();
		el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-switch')?.click();
		const rows = el.querySelectorAll('.sheetsmith-stat-block-record');
		expect(rows).toHaveLength(2);
		expect(rows[0]?.querySelector('.sheetsmith-stat-block-tag')?.textContent).toBe('Active');
		expect(el.querySelector('.sheetsmith-stat-block-select')).toBeNull();
	});

	it('adds a form named for the record name', () => {
		const { el, edits } = render();
		el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-switch')?.click();
		el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-add')?.click();
		expect(edits[0]?.added).toEqual([{ name: 'Form' }]);
		expect(applied(edits[0] as StatBlockData).endsWith('### Form\n')).toBe(true);
	});
});

describe('the placed scroll cue', () => {
	it('stamps the shared scroll pair on its wrapper and its scroller, on both faces', () => {
		// The cue is styled once on the pair (`sheet.css`, "A placed box that
		// scrolls says more is below"); a face drawn without it has no cue at all.
		const { el } = render();
		const check = () => {
			const scroll = el.querySelector('.sheetsmith-stat-block-scroll');
			expect(scroll?.classList.contains('sheetsmith-placed-scroll')).toBe(true);
			const content = scroll?.querySelector(':scope > .sheetsmith-stat-block-content');
			expect(content?.classList.contains('sheetsmith-placed-scroller')).toBe(true);
		};
		check();
		toLibrary(el);
		check();
	});
});

describe('a rest', () => {
	it('empties the active toggle and fills each HP to its own ceiling', () => {
		const resolve = { resolve: () => null, explain: () => null };
		const data = read(BODY.replace('HP: 11 / 11', 'HP: 3 / 11'));
		const off = statBlock.applyReset?.(data, config, { trigger: 'Long rest', column: 'Active', action: 'empty' }, resolve);
		const full = statBlock.applyReset?.(data, config, { trigger: 'Long rest', column: 'HP', action: 'full' }, resolve);
		if (!off?.ok || !full?.ok) throw new Error('expected both to apply');
		expect(off.data.records[0]?.fields?.Active).toBe('no');
		expect(full.data.records[0]?.fields?.HP).toBe('34 / 34');
		expect(full.data.records[1]?.fields?.HP).toBe('11 / 11');
	});

	it('refuses a binding that names no part', () => {
		const result = statBlock.applyReset?.(read(BODY), config, { trigger: 'Long rest', action: 'full' }, {
			resolve: () => null,
			explain: () => null,
		});
		expect(result?.ok).toBe(false);
	});
});

/** A sheet whose published names take modifiers, which is all the form needs. */
/**
 * What the stub's targets are called, as the walk would carry them: parts, with
 * no `short`, so the list draws every full label. A target missing here is one
 * the layout does not publish, and its outcome carries no `targetName`.
 */
const STUB_NAMES: Readonly<Record<string, NameLabel>> = {
	'abilities.STR': { component: { id: 'abilities', full: 'Abilities' }, entry: { full: 'STR' } },
	'abilities.DEX': { component: { id: 'abilities', full: 'Abilities' }, entry: { full: 'DEX' } },
	'skills.perception': { component: { id: 'skills', full: 'Skills' }, entry: { full: 'Perception' } },
	'speed.walk': { component: { id: 'speed', full: 'Speed' }, entry: { full: 'walk' } },
	'speed.climb': { component: { id: 'speed', full: 'Speed' }, entry: { full: 'climb' } },
	armour_class: { component: { id: 'armour_class', full: 'Armour class' } },
};

/** The `targetName` and full `targetLabel` the sheet would hand a part aimed at this target. */
function stubName(target: string): { targetLabel: string; targetName?: NameLabel } {
	const name = STUB_NAMES[target];
	return name === undefined
		? { targetLabel: target }
		: { targetLabel: nameText(name, 'full', { component: true }), targetName: name };
}

function modifierContext(): NonNullable<RenderContext<StatBlockData>['modifiers']> {
	const target = { name: 'armour_class', label: 'Armour class' };
	return {
		definitions: [],
		targets: [target],
		published: [target],
		bonusTypes: [],
		outcomes: (part: string) => {
			const parsed = parseModifierPart(part);
			if (parsed.kind !== 'typed') return [];
			return [
				outcomeView({
					typed: parsed.effect,
					target: parsed.effect.target,
					...stubName(parsed.effect.target),
					applies: true,
					amount: Number.isFinite(Number(parsed.effect.amount)) ? Number(parsed.effect.amount) : 1,
				}),
			];
		},
		breakdown: () => ({ lines: [], override: null, total: 0 }),
		promote: () => Promise.resolve({ ok: true as const }),
	};
}

describe('a link typed into a modifier part, and into the prose', () => {
	it('declines the part and writes the prose', () => {
		const { el, edits } = render(BODY, {}, { modifiers: modifierContext() });
		const glyph = el.querySelector<HTMLButtonElement>('.sheetsmith-record-modifier') as HTMLButtonElement;
		glyph.click();
		const panel = document.querySelector('.sheetsmith-panel') as HTMLElement;
		panel.querySelector<HTMLButtonElement>('.sheetsmith-panel-line')?.click();
		const amount = Array.from(panel.querySelectorAll('.sheetsmith-panel-field'))
			.find((row) => row.querySelector('.sheetsmith-panel-field-label')?.textContent === 'Amount')
			?.querySelector<HTMLInputElement>('input') as HTMLInputElement;
		amount.value = '[[Four]]';
		amount.dispatchEvent(new Event('input'));
		amount.dispatchEvent(new Event('blur'));
		expect(edits).toHaveLength(0);
		expect(el.textContent).toContain('Obsidian indexes no link inside one');

		const body = el.querySelector<HTMLTextAreaElement>('.sheetsmith-record-body-input') as HTMLTextAreaElement;
		body.focus();
		body.value = 'Keen Smell, as [[Brown Bear]] has.';
		body.dispatchEvent(new Event('input'));
		body.blur();
		expect(edits).toHaveLength(1);
		const written = applied(edits[0] as StatBlockData);
		expect(written).toContain('| Claws | 6 | 2d6+4 slashing |\n\nKeen Smell, as [[Brown Bear]] has.');
	});
});

describe('a use spent only where the press turns a form on', () => {
	it('spends nothing when two are on and the reader keeps one of them', () => {
		const body = BODY.replace('Active: no', 'Active: yes');
		const { el, edits } = render(body);
		choose(picker(el), '0');
		expect(edits).toHaveLength(1);
		expect(edits[0]?.uses).toBeUndefined();
	});
});

describe('the uses counter', () => {
	it('sets the count from a ring press, and clears the ring it stands on', () => {
		const { el, edits } = render();
		const rings = el.querySelectorAll<HTMLElement>('.sheetsmith-stat-block-use');
		expect(rings).toHaveLength(2);
		rings[1]?.click();
		rings[1]?.click();
		expect(edits.map((edit) => edit.uses)).toEqual(['2', '1']);
	});

	it('never clamps a count stored above its ceiling, and an up step does nothing', () => {
		const { el, edits } = render(BODY.replace('uses: 1', 'uses: 3'));
		const run = el.querySelector<HTMLElement>('.sheetsmith-stat-block-uses-run') as HTMLElement;
		run.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
		expect(edits).toHaveLength(0);
		run.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
		expect(edits.map((edit) => edit.uses)).toEqual(['2']);
	});

	it('steps on the arrows from what is on screen, held to the ceiling', () => {
		const { el, edits } = render();
		const run = el.querySelector<HTMLElement>('.sheetsmith-stat-block-uses-run') as HTMLElement;
		const key = (name: string) => run.dispatchEvent(new KeyboardEvent('keydown', { key: name }));
		key('ArrowRight');
		key('ArrowRight');
		key('ArrowLeft');
		key('ArrowLeft');
		// Two up from 1 reaches the ceiling of 2 once; the second is held there.
		expect(edits.map((edit) => edit.uses)).toEqual(['2', '1', '0']);
		expect(run.getAttribute('aria-valuenow')).toBe('0');
	});
});

describe('the HP steppers', () => {
	it('write one value at the end of a run of presses', () => {
		vi.useFakeTimers();
		try {
			const { el, edits } = render();
			const minus = el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-step') as HTMLButtonElement;
			// The keyboard's press, which is one step each (`hold-repeat.ts`).
			for (let at = 0; at < 3; at++) minus.click();
			expect(edits).toHaveLength(0);
			vi.advanceTimersByTime(GESTURE_COMMIT + 10);
			expect(edits).toHaveLength(1);
			expect(applied(edits[0] as StatBlockData)).toContain('HP: 19 / 34');
		} finally {
			vi.useRealTimers();
		}
	});

	// A scroll ends in `pointercancel` and a sidebar swipe in `pointerup`, and
	// neither is a tap.
	for (const [at, name] of ['−', '+'].entries()) {
		for (const end of ['cancel', 'lift'] as const) {
			it(`change nothing under a finger that only passes over ${name}, on a ${end}`, () => {
				vi.useFakeTimers();
				try {
					const { el, edits } = render();
					const step = el.querySelectorAll<HTMLButtonElement>('.sheetsmith-stat-block-step')[at];
					const field = el.querySelector<HTMLInputElement>('.sheetsmith-record-input');
					if (!step || !field) throw new Error('expected the HP field and its steppers');
					const before = field.value;
					expect(before).toBe('22');
					fingerPass(step, end);
					vi.advanceTimersByTime(3000);
					expect({ edits, value: field.value, focused: el.contains(document.activeElement) }).toEqual({
						edits: [],
						value: before,
						focused: false,
					});
				} finally {
					vi.useRealTimers();
				}
			});
		}
	}

	const stepping = (run: (drawn: { edits: unknown[]; field: HTMLInputElement; minus: HTMLButtonElement; plus: HTMLButtonElement }) => void) => {
		vi.useFakeTimers();
		try {
			const { el, edits } = render();
			const [minus, plus] = Array.from(el.querySelectorAll<HTMLButtonElement>('.sheetsmith-stat-block-step'));
			const field = el.querySelector<HTMLInputElement>('.sheetsmith-record-input');
			if (!minus || !plus || !field) throw new Error('expected the HP field and its steppers');
			run({ edits, field, minus, plus });
		} finally {
			vi.useRealTimers();
		}
	};

	it("answer a finger's taps with one write, and keep the focus off the field", () => {
		stepping(({ edits, field, minus, plus }) => {
			for (const button of [plus, plus, minus]) fingerTap(button);
			expect(field.value).toBe('23');
			// The button that began the run keeps it.
			expect(document.activeElement).toBe(plus);
			expect(edits).toHaveLength(0);
			vi.advanceTimersByTime(GESTURE_COMMIT + 10);
			expect(edits).toHaveLength(1);
			expect(applied(edits[0] as StatBlockData)).toContain('HP: 23 / 34');
		});
	});

	it('leave the focus in the field where it is, and write when it leaves the buttons', () => {
		stepping(({ edits, field, plus }) => {
			field.focus();
			fingerTap(plus);
			expect(document.activeElement).toBe(field);
			field.blur();
			fingerTap(plus);
			plus.blur();
			expect(applied(edits[edits.length - 1] as StatBlockData)).toContain('HP: 24 / 34');
		});
	});

	it('repeat under a still finger, and keep what a cancelled hold reached', () => {
		stepping(({ edits, field, plus }) => {
			hold(plus, 1000, { pointerType: 'touch' });
			const reached = field.value;
			expect(Number(reached)).toBeGreaterThan(23);
			cancel(plus, { pointerType: 'touch' });
			vi.advanceTimersByTime(3000);
			expect(edits).toHaveLength(1);
			expect(applied(edits[0] as StatBlockData)).toContain(`HP: ${reached} / 34`);
		});
	});

	it('put a press cancelled before it repeats back to what it was, held at a bound', () => {
		stepping(({ edits, field, plus }) => {
			// A step at the ceiling moves nothing, so stepping back would take one off.
			for (let at = 0; at < 12; at++) fingerTap(plus);
			expect(field.value).toBe('34');
			pressDown(plus, { pointerType: 'mouse' });
			cancel(plus, { pointerType: 'mouse' });
			expect(field.value).toBe('34');
			vi.advanceTimersByTime(3000);
			expect(edits).toHaveLength(1);
			expect(applied(edits[0] as StatBlockData)).toContain('HP: 34 / 34');
		});
	});
});

describe('an open record line', () => {
	it('stamps every summary open exactly while its chevron says so, through each route', () => {
		// `sheetsmith-disclosure-open` stands in for a `:has()` on the chevron's
		// `aria-expanded` (`docs/PATTERNS.md` §5), so every route that moves the
		// one is held to move the other: the first paint, with a companion's first
		// record open by default, a press, and the browser's `beforematch`.
		const { el } = render(BODY, { exclusive: '', uses: '' });
		const records = () => Array.from(el.querySelectorAll<HTMLElement>('.sheetsmith-stat-block-record'));
		const agree = () =>
			records().every((row) => {
				const summary = row.querySelector(':scope > .sheetsmith-record-summary');
				const chevron = summary?.querySelector('.sheetsmith-record-disclosure');
				return (
					summary?.classList.contains('sheetsmith-disclosure-open') ===
					(chevron?.getAttribute('aria-expanded') === 'true')
				);
			});
		expect(records().length).toBeGreaterThan(1);
		const first = () => records()[0] as HTMLElement;
		expect(first().querySelector('.sheetsmith-record-summary')?.classList.contains('sheetsmith-disclosure-open')).toBe(true);
		expect(agree()).toBe(true);
		const chevron = (row: HTMLElement) =>
			row.querySelector<HTMLButtonElement>(':scope > .sheetsmith-record-summary .sheetsmith-record-disclosure') as HTMLButtonElement;
		chevron(records()[1] as HTMLElement).click();
		expect(agree()).toBe(true);
		chevron(first()).click();
		expect(first().querySelector('.sheetsmith-record-summary')?.classList.contains('sheetsmith-disclosure-open')).toBe(false);
		expect(agree()).toBe(true);
		first().querySelector(':scope > .sheetsmith-stat-block-detail')?.dispatchEvent(new Event('beforematch'));
		expect(first().querySelector('.sheetsmith-record-summary')?.classList.contains('sheetsmith-disclosure-open')).toBe(true);
		expect(agree()).toBe(true);
	});
});

describe('a delete in a companion block', () => {
	const companion: Partial<StatBlockConfig> = { exclusive: '', uses: '' };

	it('keeps the record that moves into the first place open', () => {
		// Record 1 opened by the reader; record 0, open by default, is deleted.
		const toggles: [number, boolean][] = [];
		const { el } = render(BODY, companion, {
			openRecords: [0, 1],
			onToggleRecord: (at, open) => toggles.push([at, open]),
		});
		toEdit(el);
		const remove = el.querySelectorAll<HTMLButtonElement>('.sheetsmith-record-remove')[0] as HTMLButtonElement;
		remove.click();
		remove.click();
		// The set held {0: closed-from-default, 1: open}; after the delete the
		// one record left is the old record 1, open, which is position 0's default.
		expect(toggles).toEqual([
			[0, false],
			[1, false],
		]);
	});

	it('moves a zone disclosure up with its record', () => {
		const body = BODY.replace('Active: yes', 'Active: no')
			.replace('Active: no\nHP: 11', 'Active: yes\nHP: 11')
			.concat('\nPack Tactics.\n');
		const disclosures = () =>
			Array.from(document.querySelectorAll<HTMLButtonElement>('.sheetsmith-stat-block-disclosure'));
		const first = render(body);
		disclosures()[0]?.click();
		toLibrary(first.el);
		const remove = first.el.querySelectorAll<HTMLButtonElement>('.sheetsmith-record-remove')[0] as HTMLButtonElement;
		remove.click();
		remove.click();
		document.body.replaceChildren();
		const after = applied(first.edits[first.edits.length - 1] as StatBlockData, body);
		render(after);
		expect(disclosures()[0]?.getAttribute('aria-expanded')).toBe('true');
	});
});

/*
 * A companion block (`docs/features/stat-block-companion-face.md`): no
 * `exclusive`, so every record is listed and applies, read as In play reads it
 * until **Edit** is pressed.
 */
const NPCS: Partial<StatBlockConfig> = {
	id: 'npcs',
	label: 'NPCs',
	recordName: 'NPC',
	exclusive: '',
	uses: '2',
	spendOnPick: false,
	image: true,
	fields: [
		{ key: 'Stress', type: 'number', maxSource: 'record' },
		{ key: 'Mild', type: 'text' },
		{ key: 'Alert', type: 'toggle' },
		{ key: 'Modifiers', type: 'modifier' },
	],
	zones: [
		{ key: 'vitals' },
		{ key: 'changes' },
		{ key: 'notes', type: 'text', heading: 'Notes', collapsed: true },
		{ key: 'skills', type: 'table', heading: 'Skills', columns: [{ key: 'Skill' }, { key: 'Rating', type: 'number' }] },
		{ key: 'stunts', type: 'features', heading: 'Stunts' },
	],
};

/** A Fate mook with only Skills filled, then an NPC with every zone filled. */
const NPC_BODY = [
	'',
	'```sheet',
	'uses: 1',
	'```',
	'',
	'### Thug',
	'```sheet',
	'Stress: 0 / 1',
	'Alert: no',
	'```',
	'',
	'#### Skills',
	'',
	'| Skill | Rating |',
	'|---|---|',
	'| Fight | 1 |',
	'',
	'### Baron Corvan',
	'```sheet',
	'Stress: 1 / 3',
	'Mild: Bruised pride',
	'Alert: yes',
	'```',
	'',
	'![[Corvan.png]]',
	'',
	'#### Notes',
	'',
	'Proud and cornered.',
	'',
	'#### Skills',
	'',
	'| Skill | Rating |',
	'|---|---|',
	'| Rapport | 3 |',
	'',
	'#### Stunts',
	'',
	'**Silver Tongue (1/Session).** He talks his way out.',
	'',
].join('\n');

/** The block as `render` merges it, for `applied`. */
const NPCS_CONFIG: StatBlockConfig = { ...config, ...NPCS };

function npcs(body: string = NPC_BODY, ctx: Partial<RenderContext<StatBlockData>> = {}) {
	return render(body, NPCS, ctx);
}

describe('a companion block', () => {
	const details = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('.sheetsmith-stat-block-detail'));
	const chevrons = (el: HTMLElement) =>
		Array.from(el.querySelectorAll<HTMLButtonElement>('.sheetsmith-record-disclosure'));
	const done = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-done');
	const footWords = (el: HTMLElement) =>
		Array.from(el.querySelectorAll('.sheetsmith-stat-block-foot > button')).map((one) => one.textContent);

	it('opens on its reading face, each name read as text with no field, no delete and no Add while records exist', () => {
		const { el } = npcs();
		const names = Array.from(el.querySelectorAll('.sheetsmith-record-name')).map((one) => one.textContent);
		expect(names).toEqual(['Thug', 'Baron Corvan']);
		expect(el.querySelector('.sheetsmith-record-name-input')).toBeNull();
		expect(el.querySelector('.sheetsmith-record-remove')).toBeNull();
		expect(el.querySelector('.sheetsmith-stat-block-add, .sheetsmith-stat-block-action')).toBeNull();
		expect(el.querySelector('.sheetsmith-stat-block-tag')).toBeNull();
		expect(footWords(el)).toEqual(['Edit NPCs']);
	});

	it('leaves an empty zone of each type out at rest, and draws it with its placeholder behind Edit', () => {
		// The Thug with its Skills table gone too, so every zone it has is empty.
		const bare = NPC_BODY.replace('#### Skills\n\n| Skill | Rating |\n|---|---|\n| Fight | 1 |\n\n', '');
		expect(bare).not.toContain('Fight');
		const { el } = npcs(bare);
		const thug = () => details(el)[0] as HTMLElement;
		expect(thug().querySelector('.sheetsmith-stat-block-zone')).toBeNull();
		expect(thug().textContent).not.toContain('Skills');
		expect(thug().textContent).not.toContain('None yet');
		toEdit(el);
		expect(Array.from(thug().querySelectorAll('.sheetsmith-stat-block-zone .sheetsmith-stat-block-section-heading')).map(
			(one) => one.textContent,
		)).toEqual(['Notes', 'Skills', 'Stunts']);
		expect(thug().querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-zone-text textarea')?.placeholder).toBe('Add text');
		expect(thug().querySelector('.sheetsmith-stat-block-add-action')?.textContent).toBe('Add skill');
		expect(thug().querySelector('.sheetsmith-stat-block-add-entry')?.textContent).toBe('Add entry');
	});

	it('names a table zone\'s Add for its first column, keeping an all-capitals word\'s case', () => {
		const bare = NPC_BODY.replace('#### Skills\n\n| Skill | Rating |\n|---|---|\n| Fight | 1 |\n\n', '');
		const addOf = (first: string) => {
			document.body.replaceChildren();
			const zones = (NPCS.zones ?? []).map((zone) =>
				zone.key === 'skills' ? { ...zone, columns: [{ key: first }, { key: 'Rating', type: 'number' as const }] } : zone,
			);
			const { el } = render(bare, { ...NPCS, zones });
			toEdit(el);
			return details(el)[0]?.querySelector('.sheetsmith-stat-block-add-action')?.textContent;
		};
		expect(addOf('NPC')).toBe('Add NPC');
		expect(addOf('Feature')).toBe('Add feature');
	});

	it('keeps a collapsed text zone closed at rest, and draws it open behind Edit', () => {
		const { el } = npcs(NPC_BODY, { openRecords: [1] });
		const baron = () => details(el)[1] as HTMLElement;
		const disclosure = baron().querySelector('.sheetsmith-stat-block-disclosure');
		expect(disclosure?.getAttribute('aria-expanded')).toBe('false');
		expect(baron().querySelector('.sheetsmith-stat-block-zone-text .sheetsmith-record-body')?.getAttribute('hidden')).toBe(
			'until-found',
		);
		toEdit(el);
		expect(baron().querySelector('.sheetsmith-stat-block-disclosure')).toBeNull();
		expect(baron().querySelector('.sheetsmith-stat-block-zone-text .sheetsmith-record-body')?.hasAttribute('hidden')).toBe(false);
	});

	it('keeps the HP field and steppers, a toggle\'s ring, the prose\'s press and the uses rings live at rest', () => {
		vi.useFakeTimers();
		try {
			const { el, edits } = npcs(NPC_BODY, { openRecords: [1] });
			const thug = details(el)[0] as HTMLElement;
			expect(thug.querySelector('.sheetsmith-stat-block-vital input')).not.toBeNull();
			const plus = thug.querySelectorAll<HTMLButtonElement>('.sheetsmith-stat-block-step')[1] as HTMLButtonElement;
			plus.click();
			vi.advanceTimersByTime(GESTURE_COMMIT + 10);
			expect(applied(edits[0] as StatBlockData, NPC_BODY, NPCS_CONFIG)).toContain(
				'Stress: 1 / 1',
			);
		} finally {
			vi.useRealTimers();
		}
		document.body.replaceChildren();
		const { el, edits } = npcs(NPC_BODY, { openRecords: [1] });
		(details(el)[0]?.querySelector('.sheetsmith-stat-block-ring') as HTMLButtonElement).click();
		expect(applied(edits[0] as StatBlockData, NPC_BODY, NPCS_CONFIG)).toContain('Thug\n```sheet\nStress: 0 / 1\nAlert: yes');
		const prose = details(el)[1]?.querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-zone-text textarea') as HTMLTextAreaElement;
		typeInto(prose, 'Proud, cornered and cruel.');
		expect(applied(edits[1] as StatBlockData, NPC_BODY, NPCS_CONFIG)).toContain('#### Notes\n\nProud, cornered and cruel.\n');
		el.querySelectorAll<HTMLElement>('.sheetsmith-stat-block-use')[1]?.click();
		expect(edits[2]?.uses).toBe('2');
		expect(el.querySelector('.sheetsmith-stat-block-edit')).not.toBeNull();
	});

	it('draws the changes at rest as In play does, the glyph unlabelled', () => {
		const { el } = npcs();
		const thug = () => details(el)[0] as HTMLElement;
		expect(thug().querySelector('.sheetsmith-stat-block-change-glyph button')).not.toBeNull();
		expect(thug().querySelector('.sheetsmith-stat-block-edit-changes')).toBeNull();
		toEdit(el);
		expect(thug().querySelector('.sheetsmith-stat-block-edit-changes')?.textContent).toBe('Edit changes');
	});

	it('draws a closed record\'s vitals on its line at rest, and hides them while it is open', () => {
		const { el } = npcs();
		const lines = Array.from(el.querySelectorAll<HTMLElement>('.sheetsmith-stat-block-summary'));
		expect(lines.map((line) => line.textContent?.startsWith('Stress'))).toEqual([true, true]);
		expect(lines[1]?.textContent).toContain('Stress 1/3');
		expect(lines.map((line) => line.hasAttribute('hidden'))).toEqual([true, false]);
		chevrons(el)[1]?.click();
		expect(lines[1]?.hasAttribute('hidden')).toBe(true);
	});

	it('opens the edit face with Edit <noun>s and leaves it with Done, writing nothing', () => {
		const faces: number[] = [];
		const { el, edits } = npcs(NPC_BODY, { onActivateTab: (at) => faces.push(at) });
		toEdit(el);
		expect(el.querySelectorAll('.sheetsmith-record-name-input')).toHaveLength(2);
		expect(el.querySelectorAll('.sheetsmith-record-remove')).toHaveLength(2);
		expect(footWords(el)).toEqual(['Done', 'Add NPC']);
		expect(done(el)?.getAttribute('aria-label')).toBe('Done editing NPCs');
		done(el)?.click();
		expect(el.querySelector('.sheetsmith-record-name-input')).toBeNull();
		expect(footWords(el)).toEqual(['Edit NPCs']);
		expect(faces).toEqual([1, 0]);
		expect(edits).toHaveLength(0);
	});

	it('reopens on the face context.activeTab holds', () => {
		const { el } = npcs(NPC_BODY, { activeTab: 1 });
		expect(el.querySelectorAll('.sheetsmith-record-name-input')).toHaveLength(2);
		expect(done(el)).not.toBeNull();
	});

	it('moves focus to Done on entry and back to Edit on exit, only where the press held focus', () => {
		const { el } = npcs();
		const edit = el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-edit') as HTMLButtonElement;
		edit.focus();
		edit.click();
		expect(document.activeElement).toBe(done(el));
		done(el)?.click();
		expect(document.activeElement).toBe(el.querySelector('.sheetsmith-stat-block-edit'));

		// A press that focused nothing is given nothing.
		(document.activeElement as HTMLElement).blur();
		el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-edit')?.click();
		expect(document.activeElement).not.toBe(done(el));
		done(el)?.click();
		expect(document.activeElement).not.toBe(el.querySelector('.sheetsmith-stat-block-edit'));
	});

	it('carries open records across both faces through one set', () => {
		const shut = (el: HTMLElement) => details(el).map((one) => one.hasAttribute('hidden'));
		const { el } = npcs(NPC_BODY, { openRecords: [0, 1] });
		expect(shut(el)).toEqual([true, false]);
		toEdit(el);
		expect(shut(el)).toEqual([true, false]);
		// A record opened on one face is open on the other.
		chevrons(el)[0]?.click();
		done(el)?.click();
		expect(shut(el)).toEqual([false, false]);
	});

	it('keeps a zone disclosure\'s state across a trip to the edit face', () => {
		const { el } = npcs(NPC_BODY, { openRecords: [1] });
		const disclosure = () => details(el)[1]?.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-disclosure');
		disclosure()?.click();
		toEdit(el);
		done(el)?.click();
		expect(disclosure()?.getAttribute('aria-expanded')).toBe('true');
		// Closed again, since the disclosures are module state another test reads.
		disclosure()?.click();
		expect(disclosure()?.getAttribute('aria-expanded')).toBe('false');
	});

	it('says No <noun>s yet. with Add <noun> at rest, which adds, opens the edit face and lands in the new name', () => {
		const none = '\n```sheet\nuses: 1\n```\n';
		const faces: number[] = [];
		const { el, edits } = npcs(none, { onActivateTab: (at) => faces.push(at) });
		expect(el.querySelector('.sheetsmith-stat-block-empty')?.textContent).toBe('No NPCs yet.');
		expect(el.querySelector('.sheetsmith-stat-block-foot')?.childElementCount).toBe(0);
		const add = el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-action') as HTMLButtonElement;
		expect(add.textContent).toBe('Add NPC');
		add.click();
		expect(faces).toEqual([1]);
		expect(edits[0]?.added).toEqual([{ name: 'NPC' }]);
		document.body.replaceChildren();
		const after = npcs(applied(edits[0] as StatBlockData, none, NPCS_CONFIG), { activeTab: 1 });
		expect(document.activeElement).toBe(after.el.querySelector('.sheetsmith-record-name-input'));
	});

	it('keeps the landing after Add for the live block where a copy nobody sees is drawn first', () => {
		const none = '\n```sheet\nuses: 1\n```\n';
		const { el, edits } = npcs(none);
		el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-action')?.click();
		document.body.replaceChildren();
		const body = applied(edits[0] as StatBlockData, none, NPCS_CONFIG);
		const copy = npcs(body, { activeTab: 1, unseen: true });
		expect(copy.el.contains(document.activeElement)).toBe(false);
		const after = npcs(body, { activeTab: 1 });
		expect(document.activeElement).toBe(after.el.querySelector('.sheetsmith-record-name-input'));
	});

	it('says No <noun>s yet. with Done and Add behind the press once the last record is deleted', () => {
		const one = NPC_BODY.slice(0, NPC_BODY.indexOf('### Baron Corvan'));
		const first = npcs(one, { activeTab: 1 });
		const remove = first.el.querySelector<HTMLButtonElement>('.sheetsmith-record-remove') as HTMLButtonElement;
		remove.click();
		remove.click();
		document.body.replaceChildren();
		const { el } = npcs(applied(first.edits[0] as StatBlockData, one, NPCS_CONFIG), { activeTab: 1 });
		expect(el.querySelector('.sheetsmith-stat-block-empty')?.textContent).toBe('No NPCs yet.');
		expect(footWords(el)).toEqual(['Done', 'Add NPC']);
		done(el)?.click();
		expect(el.querySelector('.sheetsmith-stat-block-action')?.textContent).toBe('Add NPC');
		expect(footWords(el)).toEqual([]);
	});

	it('moves focus from Done to the empty state\'s Add where no record is left to edit', () => {
		const { el } = npcs('\n```sheet\nuses: 1\n```\n', { activeTab: 1 });
		const leaving = done(el) as HTMLButtonElement;
		leaving.focus();
		leaving.click();
		expect(document.activeElement).toBe(el.querySelector('.sheetsmith-stat-block-action'));
	});

	it('draws the picture on an open record\'s line at rest, after the chevron, and none while closed', () => {
		const resource = (target: string) => (target === 'Corvan.png' ? 'app://corvan.png' : null);
		const { el } = npcs(NPC_BODY, { resource });
		const summary = el.querySelectorAll<HTMLElement>('.sheetsmith-record-summary')[1] as HTMLElement;
		const thumb = summary.querySelector<HTMLElement>('.sheetsmith-stat-block-thumb') as HTMLElement;
		expect(summary.firstElementChild?.classList.contains('sheetsmith-record-disclosure')).toBe(true);
		expect(thumb.nextElementSibling?.classList.contains('sheetsmith-record-name')).toBe(true);
		expect(thumb.querySelector('img')?.getAttribute('src')).toBe('app://corvan.png');
		expect(thumb.hasAttribute('hidden')).toBe(true);
		chevrons(el)[1]?.click();
		expect(thumb.hasAttribute('hidden')).toBe(false);
		chevrons(el)[1]?.click();
		expect(thumb.hasAttribute('hidden')).toBe(true);
		// The Thug holds no picture line, so its line takes no thumbnail.
		expect(el.querySelectorAll('.sheetsmith-stat-block-thumb')).toHaveLength(1);
	});

	it('says a companion\'s picture failure as Set it under Edit <noun>s, in Picture.', () => {
		const { el } = npcs(NPC_BODY, { resource: () => null, openRecords: [1] });
		expect(el.querySelector('.sheetsmith-stat-block-thumb')).toBeNull();
		expect(details(el)[1]?.querySelector('.sheetsmith-stat-block-problem')?.textContent).toBe(
			'No file in this vault is called "Corvan.png". Set it under Edit NPCs, in Picture.',
		);
	});

	it('draws a companion\'s name at title size open or closed, by the stamped class', () => {
		const { el } = npcs();
		const stamped = () =>
			Array.from(el.querySelectorAll('.sheetsmith-record-name')).map((one) =>
				one.classList.contains('sheetsmith-stat-block-name-read') && one.classList.contains('sheetsmith-record-name-plain'),
			);
		expect(stamped()).toEqual([true, true]);
		chevrons(el)[0]?.click();
		chevrons(el)[1]?.click();
		expect(stamped()).toEqual([true, true]);
	});

	it('keeps an all-capitals noun\'s case on Edit and every string beside it, and lowercases any other', () => {
		const { el } = npcs(NPC_BODY, { resource: () => null, openRecords: [1] });
		expect(footWords(el)).toEqual(['Edit NPCs']);
		expect(el.textContent).toContain('Set it under Edit NPCs, in Picture.');
		toEdit(el);
		expect(done(el)?.getAttribute('aria-label')).toBe('Done editing NPCs');
		// And so does every other string beside it, one spelling for all of them.
		expect(footWords(el)).toEqual(['Done', 'Add NPC']);
		document.body.replaceChildren();
		const owl = render(NPC_BODY, { ...NPCS, recordName: 'Familiar' }, { activeTab: 1 });
		expect(done(owl.el)?.getAttribute('aria-label')).toBe('Done editing familiars');
		done(owl.el)?.click();
		expect(footWords(owl.el)).toEqual(['Edit familiars']);
	});

	it('draws a record whose fence will not read with its name, its problem and its prose, read-only at rest', () => {
		const broken = NPC_BODY.replace('Stress: 1 / 3', 'Stress 1 / 3');
		const { el } = npcs(broken, { openRecords: [1] });
		const row = el.querySelectorAll('.sheetsmith-stat-block-record')[1] as HTMLElement;
		expect(row.querySelector('.sheetsmith-stat-block-name-read')?.textContent).toBe('Baron Corvan');
		expect(row.querySelector('.sheetsmith-error')).not.toBeNull();
		const detail = details(el)[1] as HTMLElement;
		expect(detail.textContent).toContain('Proud and cornered.');
		expect(detail.querySelector('textarea, input')).toBeNull();
	});
});

describe('the changes list', () => {
	/** The test context, with each target's label as the sheet publishes it. */
	function labelled(): ReturnType<typeof modifierContext> {
		const modifiers = modifierContext();
		const labels: Record<string, string> = {
			'abilities.STR': 'Abilities · STR',
			'abilities.DEX': 'Abilities · DEX',
			'skills.perception': 'Skills · Perception',
			'speed.walk': 'Speed · walk',
			'speed.climb': 'Speed · climb',
			armour_class: 'Armour class',
		};
		return {
			...modifiers,
			outcomes: (part, row) =>
				modifiers.outcomes(part, row, '', true).map((outcome) => ({
					...outcome,
					targetLabel: labels[outcome.target] ?? outcome.target,
				})),
		};
	}

	const vitals = (root: HTMLElement): (string | null)[] =>
		Array.from(root.querySelectorAll('.sheetsmith-stat-block-vital')).map((one) => one.textContent);
	const lines = (root: HTMLElement): (string | null)[] =>
		Array.from(root.querySelectorAll('.sheetsmith-stat-block-section .sheetsmith-stat-block-change')).map(
			(line) => line.textContent,
		);

	it('draws the same items under Every form, with the glyph labelled', () => {
		const { el } = render(BODY, {}, { modifiers: labelled() });
		toLibrary(el);
		const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
		// Two lines, so each is led by the component it reaches.
		expect(lines(detail)).toEqual(['Abilities: STR sets to 4', 'Skills: Perception at least 3']);
		expect(vitals(detail)).toContain('Armour class11');
		const glyph = detail.querySelector('.sheetsmith-stat-block-edit-changes');
		expect(glyph?.textContent).toBe('Edit changes');
		expect(glyph?.getAttribute('aria-label')).toMatch(/^Edit changes\. /);
	});

	it('draws compact items in play, grouped by the component each reaches', () => {
		const body = BODY.replace(
			'Modifiers: abilities.STR = 4; armour_class = 11; skills.perception >= 3',
			'Modifiers: abilities.STR = 4; abilities.DEX = 0; skills.perception >= 3',
		);
		const { el } = render(body, {}, { modifiers: labelled() });
		expect(lines(el)).toEqual(['Abilities: STR sets to 4 · DEX sets to 0', 'Skills: Perception at least 3']);

		// A part that changes nothing says why in words, not by colour alone.
		const base = labelled();
		const idle = {
			...base,
			outcomes: (part: string, row: Parameters<typeof base.outcomes>[1]) =>
				base.outcomes(part, row, '', true).map((outcome) =>
					outcome.target === 'skills.perception'
						? { ...outcome, applies: false, suppressed: 'already higher' }
						: outcome,
				),
		};
		document.body.replaceChildren();
		const again = render(body, {}, { modifiers: idle });
		const item = again.el.querySelector('.sheetsmith-stat-block-change-idle');
		expect(item?.textContent).toBe('Perception at least 3 (already higher)');
		// The glyph that edits them sits beside the section's heading, its label.
		const head = again.el.querySelector('.sheetsmith-stat-block-section-head');
		expect(head?.textContent).toContain('Modifiers');
		expect(head?.querySelector('.sheetsmith-record-modifier')).not.toBeNull();
	});

	it('reads an `=` on a single number in the vitals strip, not the list', () => {
		const { el } = render(BODY, {}, { modifiers: labelled() });
		// Armour class is set outright, so it is a stat beside HP and Speed.
		const strip = el.querySelector('.sheetsmith-stat-block-vitals') as HTMLElement;
		const set = strip.querySelector('.sheetsmith-stat-block-vital-set');
		expect(set?.querySelector('.sheetsmith-stat-block-vital-label')?.textContent).toBe('Armour class');
		expect(set?.querySelector('.sheetsmith-stat-block-vital-value')?.textContent).toBe('11');
		expect(lines(el).join(' ')).not.toContain('Armour class');
		// An `=` on one entry of a set, and an at-least, stay in the list.
		expect(lines(el)).toEqual(['Abilities: STR sets to 4', 'Skills: Perception at least 3']);
	});

	it('reads a Sets and an At least on a sub-entry unsigned, so neither reads as an add', () => {
		// Walk's own value may be a total (30 under a Walk of 40): a signed `+40`
		// reads as 70, so a set says the word and a floor carries no sign.
		const body = BODY.replace(
			'Modifiers: abilities.STR = 4; armour_class = 11; skills.perception >= 3',
			'Modifiers: speed.walk = 40; speed.climb >= 30',
		);
		const { el } = render(body, {}, { modifiers: labelled() });
		expect(lines(el)).toEqual(['walk sets to 40 · climb at least 30']);
	});

	it('reads an option change as a vital tile in the option\'s label, and keeps a refused one in the list with its reason', () => {
		const SIZE = {
			label: 'Size',
			options: ['Small', 'Medium', 'Large'].map((value) => ({ value, label: value })),
		};
		const ALIGNMENT = { label: 'Alignment', options: [{ value: 'Neutral good', label: 'Neutral good' }] };
		const refusal = '"large" is not an option of Alignment, so this row\'s own modifier chooses nothing. Choose Neutral good.';
		const base = labelled();
		const choosing = {
			...base,
			outcomes: (part: string, row: Parameters<typeof base.outcomes>[1]) => {
				const typed = parseModifierPart(part);
				if (typed.kind !== 'typed' || typed.effect.option === undefined) return base.outcomes(part, row, '', true);
				const size = typed.effect.target === 'size';
				return [
					outcomeView({
						typed: typed.effect,
						target: typed.effect.target,
						targetLabel: size ? 'Size' : 'Alignment',
						applies: size,
						suppressed: size ? null : refusal,
						choice: { shape: size ? SIZE : ALIGNMENT, option: typed.effect.option },
					}),
				];
			},
		};
		const body = BODY.replace(
			'Modifiers: abilities.STR = 4; armour_class = 11; skills.perception >= 3',
			'Modifiers: size = option: Large; alignment = option: large',
		);
		const { el } = render(body, {}, { modifiers: choosing });
		const tile = Array.from(el.querySelectorAll('.sheetsmith-stat-block-vital-set')).find(
			(one) => one.querySelector('.sheetsmith-stat-block-vital-label')?.textContent === 'Size',
		);
		expect(tile?.querySelector('.sheetsmith-stat-block-vital-value')?.textContent).toBe('Large');
		expect(lines(el)).toEqual([`Alignment sets to large (${refusal})`]);
		// The words the list and the row's own popup say for an option change.
		expect(
			outcomeWords(
				outcomeView({
					typed: { target: 'size', operator: 'override', amount: '', option: 'Large' },
					choice: { shape: SIZE, option: 'Large' },
				}),
			),
		).toBe('sets to Large');
	});

	it('says why a set number is not applying, beside it in the strip', () => {
		const base = labelled();
		const idle = {
			...base,
			outcomes: (part: string, row: Parameters<typeof base.outcomes>[1]) =>
				base.outcomes(part, row, '', true).map((outcome) =>
					outcome.target === 'armour_class'
						? { ...outcome, applies: false, condition: false }
						: outcome,
				),
		};
		const { el } = render(BODY, {}, { modifiers: idle });
		const value = el.querySelector('.sheetsmith-stat-block-vital-set .sheetsmith-stat-block-change-idle');
		expect(value?.textContent).toBe('11 (its condition does not hold now)');
	});

	it('keeps the heading and its glyph when every change is in the strip', () => {
		const body = BODY.replace(
			'Modifiers: abilities.STR = 4; armour_class = 11; skills.perception >= 3',
			'Modifiers: armour_class = 11',
		);
		const { el } = render(body, {}, { modifiers: labelled() });
		expect(lines(el)).toEqual([]);
		expect(el.querySelector('.sheetsmith-stat-block-empty')).toBeNull();
		const head = Array.from(el.querySelectorAll('.sheetsmith-stat-block-section-head')).find((one) =>
			one.textContent?.includes('Modifiers'),
		);
		expect(head?.querySelector('.sheetsmith-record-modifier')).not.toBeNull();
	});
});

describe('a form\'s changes named by their labels (docs/features/published-name-labels.md)', () => {
	const SAVES = { id: 'saves', full: 'Saving throws', short: 'Saves' };
	const ABILITIES = { id: 'abilities', full: 'Abilities' };
	/** The walk's parts for each target, the sample's shorts on. */
	const SHORTS: Readonly<Record<string, NameLabel>> = {
		'abilities.STR': { component: ABILITIES, entry: { full: 'Strength', short: 'STR' } },
		'abilities.CON': { component: ABILITIES, entry: { full: 'Constitution', short: 'CON' } },
		'saves.CON': { component: SAVES, entry: { full: 'Constitution', short: 'CON' } },
		'skills.perception': { component: { id: 'skills', full: 'Skills' }, entry: { full: 'Perception' } },
		armour_class: { component: { id: 'armour_class', full: 'Armour class', short: 'AC' } },
		hp: { component: { id: 'hp', full: 'HP' } },
		'hp.max': { component: { id: 'hp', full: 'HP' }, entry: { full: 'Maximum', ownWord: true } },
		'hp.temp': { component: { id: 'hp', full: 'HP' }, entry: { full: 'Temporary', ownWord: true } },
		// Two components sharing one label, told apart by id alone.
		'left.a': { component: { id: 'left', full: 'Gear' }, entry: { full: 'A' } },
		'right.b': { component: { id: 'right', full: 'Gear' }, entry: { full: 'B' } },
	};

	/** Every short taken off, as a layout that declares none reads. */
	function withoutShorts(names: Readonly<Record<string, NameLabel>>): Record<string, NameLabel> {
		return Object.fromEntries(
			Object.entries(names).map(([name, label]) => [
				name,
				{
					component: { id: label.component.id, full: label.component.full },
					...(label.entry === undefined ? {} : { entry: { full: label.entry.full } }),
				},
			]),
		);
	}

	/** A sheet's answer for typed parts, named as the walk names them. */
	function named(names: Readonly<Record<string, NameLabel>>): ReturnType<typeof modifierContext> {
		const base = modifierContext();
		return {
			...base,
			outcomes: (part: string) => {
				const parsed = parseModifierPart(part);
				if (parsed.kind !== 'typed') return [];
				const target = parsed.effect.target;
				const name = names[target];
				return [
					outcomeView({
						typed: parsed.effect,
						target,
						targetLabel: name === undefined ? target : nameText(name, 'full', { component: true }),
						...(name === undefined ? {} : { targetName: name }),
						...(target === 'hp.temp' ? { grant: true as const } : {}),
						applies: true,
						amount: Number(parsed.effect.amount),
					}),
				];
			},
		};
	}

	const formWith = (parts: string): string =>
		BODY.replace('Modifiers: abilities.STR = 4; armour_class = 11; skills.perception >= 3', `Modifiers: ${parts}`);
	const lines = (root: HTMLElement): (string | null)[] =>
		Array.from(root.querySelectorAll('.sheetsmith-stat-block-section .sheetsmith-stat-block-change')).map(
			(line) => line.textContent,
		);
	const BEAR = 'abilities.STR = 4; abilities.CON = 3; armour_class = 11; skills.perception >= 3; saves.CON = 5';

	it('reads the bear in its shorts, each line led by its component, muted', () => {
		const { el } = render(formWith(BEAR), {}, { modifiers: named(SHORTS) });
		const tile = el.querySelector('.sheetsmith-stat-block-vital-set');
		expect(tile?.querySelector('.sheetsmith-stat-block-vital-label')?.textContent).toBe('AC');
		expect(tile?.querySelector('.sheetsmith-stat-block-vital-label')?.getAttribute('title')).toBe('Armour class');
		expect(tile?.querySelector('.sheetsmith-stat-block-vital-value')?.textContent).toBe('11');
		expect(lines(el)).toEqual([
			'Abilities: STR sets to 4 · CON sets to 3',
			'Skills: Perception at least 3',
			'Saves: CON sets to 5',
		]);
		const leads = Array.from(el.querySelectorAll('.sheetsmith-stat-block-change-lead'));
		expect(leads.map((lead) => lead.textContent)).toEqual(['Abilities', 'Skills', 'Saves']);
		// A lead drawn at its short says its full label; one with none adds nothing.
		expect(leads.map((lead) => lead.getAttribute('title'))).toEqual([null, null, 'Saving throws']);
	});

	it('draws exactly the full labels where no short was typed, and no lead where one line is drawn', () => {
		const { el } = render(formWith(BEAR), {}, { modifiers: named(withoutShorts(SHORTS)) });
		const tile = el.querySelector('.sheetsmith-stat-block-vital-set');
		expect(tile?.querySelector('.sheetsmith-stat-block-vital-label')?.textContent).toBe('Armour class');
		expect(tile?.querySelector('.sheetsmith-stat-block-vital-label')?.hasAttribute('title')).toBe(false);
		expect(lines(el)).toContain('Saving throws: Constitution sets to 5');
		expect(lines(el)).toContain('Abilities: Strength sets to 4 · Constitution sets to 3');
		document.body.replaceChildren();
		const one = render(formWith('abilities.STR = 4; abilities.CON = 3'), {}, { modifiers: named(withoutShorts(SHORTS)) });
		expect(lines(one.el)).toEqual(['Strength sets to 4 · Constitution sets to 3']);
		expect(one.el.querySelector('.sheetsmith-stat-block-change-lead')).toBeNull();
	});

	it('titles an item drawn at its short with its full text, and an item with no short with none', () => {
		const { el } = render(formWith(BEAR), {}, { modifiers: named(SHORTS) });
		const items = Array.from(el.querySelectorAll('.sheetsmith-stat-block-change-item'));
		const save = items.find((item) => item.textContent === 'CON sets to 5');
		expect(save?.getAttribute('title')).toBe('Saving throws · Constitution sets to 5');
		const perception = items.find((item) => item.textContent === 'Perception at least 3');
		expect(perception?.hasAttribute('title')).toBe(false);
	});

	it('closes the bear on its short: … · AC 11', () => {
		const { el } = render(formWith(BEAR), {}, { modifiers: named(SHORTS) });
		toLibrary(el);
		expect(el.querySelector('.sheetsmith-stat-block-summary')?.textContent).toBe('HP 22/34 · AC 11');
		document.body.replaceChildren();
		const plain = render(formWith(BEAR), {}, { modifiers: named(withoutShorts(SHORTS)) });
		toLibrary(plain.el);
		expect(plain.el.querySelector('.sheetsmith-stat-block-summary')?.textContent).toBe('HP 22/34 · Armour class 11');
	});

	it('draws the key where a name has no label, from the walk\'s own parts, on every short surface', () => {
		// Parts as the walk builds them for components and entries that carry no
		// text: the component's id and the entry's key are the only names there are.
		const walked: Record<string, NameLabel> = {};
		const sources: ModifierTargetSource[] = [
			{ id: 'abilities', values: { named: { STR: { value: '1' } } } },
			{ id: 'skills', values: { named: { perception: { value: '1' } } } },
			{ id: 'armour_class', values: { self: { value: '1' } } },
		];
		for (const source of sources) {
			for (const { name, parts } of publishedEntries(source)) walked[name] = parts;
		}
		const { el } = render(formWith('abilities.STR = 4; armour_class = 11; skills.perception >= 3'), {}, {
			modifiers: named(walked),
		});
		expect(lines(el)).toEqual(['abilities: STR sets to 4', 'skills: perception at least 3']);
		const tile = el.querySelector('.sheetsmith-stat-block-vital-set .sheetsmith-stat-block-vital-label');
		expect(tile?.textContent).toBe('armour_class');
		expect(tile?.hasAttribute('title')).toBe(false);
		expect(el.querySelector('.sheetsmith-stat-block-change-item[title]')).toBeNull();
		toLibrary(el);
		expect(el.querySelector('.sheetsmith-stat-block-summary')?.textContent).toBe('HP 22/34 · armour_class 11');
	});

	it('tells the ability\'s CON from the save\'s on a brief\'s one line, led as the open list leads them', () => {
		const { el } = render(formWith(BEAR).replace('Active: yes', 'Active: no'), {}, { modifiers: named(SHORTS) });
		const brief = el.querySelector('.sheetsmith-stat-block-brief .sheetsmith-stat-block-brief-changes');
		expect(brief?.textContent).toBe(
			'Abilities: STR sets to 4 · CON sets to 3 · Skills: Perception at least 3 · Saves: CON sets to 5',
		);
	});

	it('draws two components sharing one label on two lines', () => {
		const { el } = render(formWith('left.a += 1; right.b += 2'), {}, { modifiers: named(SHORTS) });
		expect(lines(el)).toEqual(['Gear: A +1', 'Gear: B +2']);
	});

	it('draws a Pool\'s own number and its maximum on two lines, and a grant as a led line like any other', () => {
		const { el } = render(formWith('hp += 5; hp.max += 10; hp.temp >= 10'), {}, { modifiers: named(SHORTS) });
		expect(lines(el)).toEqual(['HP +5', 'HP: Maximum +10 · Temporary grants 10']);
		document.body.replaceChildren();
		const grant = render(formWith('hp.temp >= 10; skills.perception >= 3'), {}, { modifiers: named(SHORTS) });
		expect(lines(grant.el)).toEqual(['HP: Temporary grants 10', 'Skills: Perception at least 3']);
		// Alone on its field too: `Temporary` is the Pool's own word and names no pool.
		document.body.replaceChildren();
		const alone = render(formWith('hp.temp >= 10'), {}, { modifiers: named(SHORTS) });
		expect(lines(alone.el)).toEqual(['HP: Temporary grants 10']);
	});
});

describe('the zones a layout orders', () => {
	const headings = (el: HTMLElement): (string | null)[] => {
		const form = el.querySelector('.sheetsmith-stat-block-form') as HTMLElement;
		return Array.from(form.querySelectorAll('.sheetsmith-stat-block-section-heading')).map((one) => one.textContent);
	};

	it('draws the zones in the layout\'s order, an unlisted vitals and changes first', () => {
		const { el } = render(BODY, {
			zones: [
				{ key: 'lore', type: 'text', heading: 'Lore' },
				{ key: 'attacks', type: 'table', heading: 'Attacks', columns: [{ key: 'Attack' }, { key: 'Bonus' }] },
			],
		});
		expect(headings(el)).toEqual(['Modifiers', 'Lore', 'Attacks']);
		const form = el.querySelector('.sheetsmith-stat-block-form') as HTMLElement;
		expect(form.firstElementChild?.classList.contains('sheetsmith-stat-block-vitals')).toBe(true);
	});

	it('draws a built-in where the list puts it, under its own heading', () => {
		const { el } = render(BODY, {
			zones: [
				{ key: 'traits', type: 'text', heading: 'Traits' },
				{ key: 'vitals', heading: 'Stats' },
				{ key: 'changes', heading: 'Shape' },
			],
		});
		expect(headings(el)).toEqual(['Traits', 'Stats', 'Shape']);
	});

	it('draws the vitals, the changes and a closed Details with no list', () => {
		const { el } = render(BODY, { zones: [] });
		expect(headings(el)).toEqual(['Modifiers', 'Details']);
		const details = el.querySelector<HTMLButtonElement>('.sheetsmith-stat-block-disclosure');
		expect(details?.textContent).toBe('Details');
		expect(details?.getAttribute('aria-expanded')).toBe('false');
	});

	it('draws a text zone open, with no disclosure, where collapsed is off', () => {
		const { el } = render(BODY, {
			zones: [{ key: 'traits', type: 'text', heading: 'Traits' }],
		});
		expect(el.querySelector('.sheetsmith-stat-block-disclosure')).toBeNull();
		expect(el.querySelector('.sheetsmith-stat-block-zone-text .sheetsmith-record-body')?.hasAttribute('hidden')).toBe(false);
	});
});

describe('a closed form in the library', () => {
	it('says its vitals on its line, and drops them while open', () => {
		const { el } = render();
		toLibrary(el);
		const lines = Array.from(el.querySelectorAll<HTMLElement>('.sheetsmith-stat-block-summary'));
		expect(lines.map((line) => line.textContent)).toEqual(['HP 22/34', 'HP 11/11']);
		expect(lines.every((line) => line.hidden)).toBe(false);
		el.querySelector<HTMLButtonElement>('.sheetsmith-record-disclosure')?.click();
		expect(lines[0]?.hidden).toBe(true);
	});
	it('mirrors the tiles: a set number that applies follows the numbers', () => {
		const modifiers = modifierContext();
		const labelled = {
			...modifiers,
			outcomes: (part: string, row: Parameters<typeof modifiers.outcomes>[1]) =>
				modifiers.outcomes(part, row, '', true).map((outcome) => ({
					...outcome,
					targetLabel: outcome.target === 'armour_class' ? 'Armour class' : `Skills · ${outcome.target}`,
				})),
		};
		const { el } = render(BODY, {}, { modifiers: labelled });
		toLibrary(el);
		const first = el.querySelector<HTMLElement>('.sheetsmith-stat-block-summary');
		expect(first?.textContent).toBe('HP 22/34 · Armour class 11');

		// One that is not applying is left to the open form, which can say why.
		document.body.replaceChildren();
		const idle = {
			...labelled,
			outcomes: (part: string, row: Parameters<typeof modifiers.outcomes>[1]) =>
				labelled.outcomes(part, row).map((outcome) =>
					outcome.target === 'armour_class' ? { ...outcome, applies: false } : outcome,
				),
		};
		const again = render(BODY, {}, { modifiers: idle });
		toLibrary(again.el);
		expect(again.el.querySelector('.sheetsmith-stat-block-summary')?.textContent).toBe('HP 22/34');
	});
});

describe('a signed number cell', () => {
	it('writes the note\'s own spelling, and writes nothing for the sign alone', () => {
		const { el, edits } = render();
		toLibrary(el);
		const bonus = el.querySelectorAll<HTMLTextAreaElement>('.sheetsmith-stat-block-table textarea')[1] as HTMLTextAreaElement;
		bonus.focus();
		bonus.blur();
		expect(edits).toHaveLength(0);
		bonus.focus();
		bonus.value = '+7';
		bonus.dispatchEvent(new Event('input'));
		bonus.blur();
		expect(applied(edits[0] as StatBlockData)).toBe(BODY.replace('| Bite | 6 |', '| Bite | 7 |'));
	});
});

/*
 * Zones (`docs/features/stat-block-zones.md`): a body of `####` blocks the
 * layout declares, drawn in its order, with drift kept and drawn.
 */
const ZONED: StatBlockConfig = {
	...config,
	image: true,
	zones: [
		{ key: 'vitals' },
		{ key: 'changes' },
		{
			key: 'attacks',
			type: 'table',
			heading: 'Attacks',
			columns: [{ key: 'Attack' }, { key: 'Bonus', type: 'number' }, { key: 'Damage' }],
		},
		{ key: 'actions', type: 'features', heading: 'Actions' },
		{ key: 'traits', type: 'text', heading: 'Traits', collapsed: true },
	],
};

const BEAR = [
	'',
	'### Brown Bear',
	'```sheet',
	'Active: yes',
	'HP: 22 / 34',
	'```',
	'',
	'![[Brown bear.png]]',
	'',
	'#### Attacks',
	'',
	'| Attack | Bonus | Damage |',
	'|---|---|---|',
	'| Bite | 6 | 1d8+4 piercing |',
	'| [[Claws (Brown Bear)\\|Claws]] | 6 | 2d6+4 slashing |',
	'',
	'#### Actions',
	'',
	'**Multiattack.** Two attacks.',
	'',
	'**Roar (1/Day).** Each creature.',
	'',
	'- On a failure it is frightened.',
	'',
	'#### Reactions',
	'',
	'Not a zone in this layout.',
	'',
	'#### Traits',
	'',
	'***Keen Smell.*** Smell.',
	'',
	'### Mook',
	'```sheet',
	'Active: no',
	'HP: 1 / 1',
	'```',
	'',
].join('\n');

function zoned(body: string = BEAR, over: Partial<StatBlockConfig> = {}, ctx: Partial<RenderContext<StatBlockData>> = {}) {
	return render(body, { ...ZONED, ...over }, ctx);
}

function typeInto(input: HTMLInputElement | HTMLTextAreaElement, text: string): void {
	input.focus();
	input.value = text;
	input.dispatchEvent(new Event('input'));
	input.blur();
}

describe('a body of zones', () => {
	it('round-trips byte for byte when nothing changed', () => {
		expect(statBlock.write({ records: {} }, BEAR, ZONED)).toBe(BEAR);
	});

	it('reads each zone, its features with their usage, and the drift', () => {
		const data = read(BEAR, ZONED);
		const bear = data.records[0];
		const actions = bear?.zones?.actions;
		expect(actions?.type === 'features' ? actions.entries.map((one) => [one.name, one.usage]) : []).toEqual([
			['Multiattack', ''],
			['Roar', '1/Day'],
		]);
		expect(bear?.drift).toEqual([{ kind: 'unmatched', heading: 'Reactions', content: '\nNot a zone in this layout.\n\n' }]);
		expect(bear?.picture).toBe('![[Brown bear.png]]');
	});

	it('draws the zones in play in order, the features as their own markdown, then the drift', () => {
		const { el } = zoned();
		const headings = Array.from(el.querySelectorAll('.sheetsmith-stat-block-form .sheetsmith-stat-block-section-heading')).map(
			(one) => one.textContent,
		);
		expect(headings).toEqual(['Modifiers', 'Attacks', 'Actions', 'Traits', 'Reactions']);
		const entries = el.querySelectorAll('.sheetsmith-stat-block-entry');
		expect(entries).toHaveLength(2);
		expect(entries[1]?.textContent).toContain('Roar (1/Day).');
		expect(el.querySelector('.sheetsmith-stat-block-drift-tag')?.textContent).toBe('Not in this layout');
		expect(el.textContent).toContain('Edit it in markdown view, or add a zone headed "Reactions" to the layout.');
	});

	it('draws an empty zone of each type as nothing in play, and every one under Every form', () => {
		const body = BEAR.replace('Active: yes', 'Active: no').replace('Active: no\nHP: 1', 'Active: yes\nHP: 1');
		const { el } = zoned(body);
		const form = el.querySelector('.sheetsmith-stat-block-form') as HTMLElement;
		expect(form.querySelector('.sheetsmith-stat-block-zone')).toBeNull();
		expect(form.textContent).not.toContain('None yet');
		toLibrary(el);
		el.querySelectorAll<HTMLButtonElement>('.sheetsmith-record-disclosure')[1]?.click();
		const mook = el.querySelectorAll('.sheetsmith-stat-block-detail')[1] as HTMLElement;
		expect(mook.querySelectorAll('.sheetsmith-stat-block-zone')).toHaveLength(3);
		expect(mook.querySelector('.sheetsmith-stat-block-add-action')?.textContent).toBe('Add attack');
		expect(mook.querySelector('.sheetsmith-stat-block-add-entry')?.textContent).toBe('Add entry');
		expect(mook.querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-zone-text textarea')?.placeholder).toBe('Add text');
		// Nothing faint that could pass for a value: the usage field says its name.
		const { detail } = { detail: el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement };
		expect(detail.querySelector<HTMLInputElement>('.sheetsmith-stat-block-entry-usage')?.placeholder).toBe('Usage');
	});

	it('draws a collapsed zone open under Every form', () => {
		const { el } = zoned();
		toLibrary(el);
		const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
		expect(detail.querySelector('.sheetsmith-stat-block-disclosure')).toBeNull();
	});

	it('draws drift read-only on both faces, and a second heading and a lead their own sentences', () => {
		const body = BEAR.replace('#### Reactions', '#### Actions:').replace('\n![[Brown bear.png]]\n', '\nStray lead.\n\n#### Attacks\n\nprose');
		const { el } = zoned(body, { image: false });
		expect(el.textContent).toContain('A second "Actions:" heading in this record. Only the first is read.');
		expect(el.querySelector('.sheetsmith-stat-block-form .sheetsmith-stat-block-drift .sheetsmith-stat-block-panel')).not.toBeNull();
		expect(el.textContent).toContain(
			"No zone reads the text above the first heading. Edit it in markdown view, or move it under a zone's heading.",
		);
		toLibrary(el);
		const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
		const drift = Array.from(detail.querySelectorAll('.sheetsmith-stat-block-drift'));
		expect(drift.length).toBeGreaterThan(0);
		expect(drift.every((one) => one.querySelector('textarea, input') === null)).toBe(true);
		// Plain text under Every form, with no box: only an editable zone wears
		// a field's clothes there. In play it keeps the text zones' box.
		expect(drift.every((one) => one.querySelector('.sheetsmith-stat-block-panel') === null)).toBe(true);
	});

	it('draws a table zone holding prose as its error, with no field, the other zones still editing', () => {
		const body = BEAR.replace(/\| Attack \| Bonus[\s\S]*?slashing \|\n/, 'Just some prose.\n');
		const { el, edits } = zoned(body);
		expect(el.textContent).toContain("Not a table. Edit it in markdown view, or change this zone's type.");
		toLibrary(el);
		const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
		const table = detail.querySelector('.sheetsmith-stat-block-zone-table') as HTMLElement;
		expect(table.querySelector('textarea, .sheetsmith-stat-block-add-action')).toBeNull();
		const name = detail.querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-entry-name') as HTMLTextAreaElement;
		typeInto(name, 'Multi');
		expect(edits).toHaveLength(1);
	});

	it('gives a zone with no content one block on its first edit, placed by layout order', () => {
		const written = statBlock.write(
			{ records: {}, zoneEdits: { 1: { zone: 'actions', features: { added: true } } } },
			BEAR,
			ZONED,
		);
		expect(written).toBe(BEAR.replace('HP: 1 / 1\n```\n', 'HP: 1 / 1\n```\n\n#### Actions\n\n**Entry.** \n'));
	});

	it('writes a name and usage through the bold run, in the note\'s own spelling', () => {
		const { el, edits } = zoned();
		toLibrary(el);
		const usage = el.querySelector<HTMLInputElement>('.sheetsmith-stat-block-entry-usage') as HTMLInputElement;
		typeInto(usage, '2/Day');
		expect(applied(edits[0] as StatBlockData, BEAR, ZONED)).toBe(BEAR.replace('**Multiattack.**', '**Multiattack (2/Day).**'));
		// The usage alone: the edit names no name, so none is written back stale.
		expect(edits[0]?.zoneEdits?.[0]?.features).toEqual({ entry: 0, usage: '2/Day' });
	});

	it('keeps an entry\'s usage when only its name is committed', () => {
		const written = statBlock.write(
			{ records: {}, zoneEdits: { 0: { zone: 'actions', features: { entry: 1, name: 'Bellow' } } } },
			BEAR,
			ZONED,
		);
		expect(written).toBe(BEAR.replace('**Roar (1/Day).**', '**Bellow (1/Day).**'));
	});

	it('adds an entry, and a text edit keeps every other byte', () => {
		const added = statBlock.write({ records: {}, zoneEdits: { 0: { zone: 'actions', features: { added: true } } } }, BEAR, ZONED);
		expect(added).toContain('- On a failure it is frightened.\n\n**Entry.** \n\n#### Reactions');
		const texted = statBlock.write(
			{ records: {}, zoneEdits: { 0: { zone: 'actions', features: { entry: 0, text: 'Three attacks.' } } } },
			BEAR,
			ZONED,
		);
		expect(texted).toBe(BEAR.replace('Two attacks.', 'Three attacks.'));
	});
});

describe('the table zone\'s escaping', () => {
	it('writes a typed pipe escaped, and reads it back plain', () => {
		const written = statBlock.write(
			{ records: {}, zoneEdits: { 0: { zone: 'attacks', table: { rows: { 0: { Damage: 'A | B' } } } } } },
			BEAR,
			ZONED,
		);
		expect(written).toContain('| Bite | 6 | A \\| B |');
		const back = read(written, ZONED).records[0]?.zones?.attacks;
		expect(back?.type === 'table' ? back.rows[0]?.[2] : '').toBe('A | B');
	});

	it('round-trips an aliased wikilink through a table zone', () => {
		const attacks = read(BEAR, ZONED).records[0]?.zones?.attacks;
		expect(attacks?.type === 'table' ? attacks.rows[1]?.[0] : '').toBe('[[Claws (Brown Bear)|Claws]]');
		const { el, edits } = zoned();
		const link = el.querySelectorAll('.sheetsmith-stat-block-table tbody tr')[1]?.querySelector('a');
		expect(link?.textContent).toBe('Claws');
		toLibrary(el);
		const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
		const cells = detail.querySelectorAll<HTMLTextAreaElement>('.sheetsmith-stat-block-table textarea');
		// The aliased name, committed unchanged, writes nothing.
		const name = cells[3] as HTMLTextAreaElement;
		name.focus();
		name.blur();
		expect(edits).toHaveLength(0);
		// A neighbouring cell's commit leaves the link's bytes alone.
		typeInto(cells[4] as HTMLTextAreaElement, '7');
		expect(applied(edits[0] as StatBlockData, BEAR, ZONED)).toBe(
			BEAR.replace('| [[Claws (Brown Bear)\\|Claws]] | 6 |', '| [[Claws (Brown Bear)\\|Claws]] | 7 |'),
		);
	});

	it('draws every row of a five-row table', () => {
		const rows = ['| A | 1 | x |', '| B | 2 | x |', '| C | 3 | x |', '| D | 4 | x |', '| E | 5 | x |'].join('\n');
		const body = BEAR.replace(/\| Bite[^\n]*\n\| \[\[Claws[^\n]*/, rows);
		const { el } = zoned(body);
		expect(el.querySelectorAll('.sheetsmith-stat-block-table tbody tr')).toHaveLength(5);
	});
});

describe('the commit guards', () => {
	const detail = (el: HTMLElement) => {
		toLibrary(el);
		return el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
	};

	it('refuses a text zone line that would start a zone', () => {
		const { el, edits } = zoned();
		const box = detail(el).querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-zone-text textarea') as HTMLTextAreaElement;
		typeInto(box, 'Smell.\n\n#### Actions\n\nmore');
		expect(edits).toHaveLength(0);
		expect(el.textContent).toContain('Not saved. "#### Actions" would start the Actions zone. Use ##### for a heading inside text.');
	});

	it('takes a text zone heading that matches no zone, which reads back as its text', () => {
		const { el, edits } = zoned();
		const box = detail(el).querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-zone-text textarea') as HTMLTextAreaElement;
		typeInto(box, 'Smell.\n\n#### Senses\n\nmore');
		expect(edits).toHaveLength(1);
	});

	it('refuses any heading in a feature\'s text and lead', () => {
		const { el, edits } = zoned();
		const zone = detail(el).querySelector('.sheetsmith-stat-block-zone-features') as HTMLElement;
		const [lead, text] = Array.from(zone.querySelectorAll<HTMLTextAreaElement>('.sheetsmith-record-body-input'));
		typeInto(lead as HTMLTextAreaElement, '#### Senses');
		typeInto(text as HTMLTextAreaElement, 'x\n\n#### Senses');
		expect(edits).toHaveLength(0);
		expect(zone.textContent).toContain('would start a heading this layout has no zone for');
	});

	it('advises a text zone\'s record heading toward ####, which it takes', () => {
		const { el, edits } = zoned();
		const box = detail(el).querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-zone-text textarea') as HTMLTextAreaElement;
		typeInto(box, 'Smell.\n\n### Senses');
		expect(edits).toHaveLength(0);
		expect(el.textContent).toMatch(/Not saved\. "### Senses" would start a new \S+ in this list — use "#### " instead\./);
		typeInto(box, 'Smell.\n\n#### Senses');
		expect(edits).toHaveLength(1);
	});

	it('advises a feature\'s record heading toward #####, which it takes, never ####, which it refuses', () => {
		const { el, edits } = zoned();
		const zone = detail(el).querySelector('.sheetsmith-stat-block-zone-features') as HTMLElement;
		const [lead, text] = Array.from(zone.querySelectorAll<HTMLTextAreaElement>('.sheetsmith-record-body-input'));
		typeInto(lead as HTMLTextAreaElement, '## Senses');
		expect(zone.textContent).toContain('Not saved. "## Senses" would start a new section in this note — use "##### " instead.');
		typeInto(text as HTMLTextAreaElement, 'x\n\n### Senses');
		expect(zone.textContent).toMatch(/Not saved\. "### Senses" would start a new \S+ in this list — use "##### " instead\./);
		expect(zone.textContent).not.toContain('use "#### " instead');
		expect(edits).toHaveLength(0);
		typeInto(text as HTMLTextAreaElement, 'x\n\n##### Senses');
		expect(edits).toHaveLength(1);
	});

	it('refuses a table cell opening with a heading', () => {
		const { el, edits } = zoned();
		const cell = detail(el).querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-table textarea') as HTMLTextAreaElement;
		typeInto(cell, '#### Traits');
		expect(edits).toHaveLength(0);
	});

	it('refuses a ### line in any body text, as before', () => {
		const { el, edits } = zoned();
		const box = detail(el).querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-zone-text textarea') as HTMLTextAreaElement;
		typeInto(box, '### Wolf');
		expect(edits).toHaveLength(0);
	});

	it('refuses a 0.9.0 lead\'s text opening with a lone embed, with Picture on', () => {
		const { el, edits } = render(BODY, { ...ZONED });
		const box = detail(el).querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-zone-text textarea') as HTMLTextAreaElement;
		typeInto(box, '![[Bear.png]]\n\nKeen smell.');
		expect(edits).toHaveLength(0);
		expect(el.textContent).toContain('Not saved. A picture on its own first line is the form\'s picture. Set it under Picture instead.');
	});
});

describe('the record picture', () => {
	const resource = (target: string) => (target === 'Brown bear.png' ? 'app://bear.png' : null);

	it('draws a thumbnail before the name in play, and nothing with no line', () => {
		const { el } = zoned(BEAR, {}, { resource });
		const head = el.querySelector('.sheetsmith-stat-block-play-head') as HTMLElement;
		expect(head.firstElementChild?.classList.contains('sheetsmith-stat-block-thumb')).toBe(true);
		expect(head.querySelector('img')?.getAttribute('src')).toBe('app://bear.png');
		document.body.replaceChildren();
		const none = zoned(BEAR.replace('![[Brown bear.png]]\n\n', ''), {}, { resource });
		expect(none.el.querySelector('.sheetsmith-stat-block-thumb')).toBeNull();
	});

	it('says the painter\'s sentence under the head for a missing file, with no thumbnail', () => {
		const { el } = zoned(BEAR, {}, { resource: () => null });
		expect(el.querySelector('.sheetsmith-stat-block-thumb')).toBeNull();
		expect(el.querySelector('.sheetsmith-stat-block-problem')?.textContent).toBe(
			'No file in this vault is called "Brown bear.png". Set it under Every form, in Picture.',
		);
	});

	it('names each form before its sentence where two are on', () => {
		const two = BEAR.replace('Active: no\nHP: 1', 'Active: yes\nHP: 1').replace('HP: 1 / 1\n```\n', 'HP: 1 / 1\n```\n\n![[Mook.png]]\n');
		const { el } = zoned(two, {}, { resource: () => null });
		expect(Array.from(el.querySelectorAll('.sheetsmith-stat-block-problem')).map((one) => one.textContent)).toEqual([
			'Brown Bear: No file in this vault is called "Brown bear.png". Set it under Every form, in Picture.',
			'Mook: No file in this vault is called "Mook.png". Set it under Every form, in Picture.',
		]);
	});

	it('is prose with Picture off', () => {
		const { el } = zoned(BEAR, { image: false }, { resource });
		expect(el.querySelector('.sheetsmith-stat-block-thumb')).toBeNull();
	});

	it('draws the frame and its field under Every form, refusing a bare path', () => {
		const { el, edits } = zoned(BEAR, {}, { resource });
		toLibrary(el);
		const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
		const field = detail.querySelector<HTMLInputElement>('.sheetsmith-stat-block-picture .sheetsmith-image-input') as HTMLInputElement;
		expect(field.value).toBe('![[Brown bear.png]]');
		typeInto(field, 'Wolf.png');
		expect(edits).toHaveLength(0);
		expect(detail.textContent).toContain('Write the picture as an embed');
		typeInto(field, '');
		expect(applied(edits[0] as StatBlockData, BEAR, ZONED)).toBe(BEAR.replace('![[Brown bear.png]]\n\n', ''));
	});
});

describe('the configuration zones refuse', () => {
	const refused = (zones: unknown[], extra: Record<string, unknown> = {}) => {
		const result = statBlock.read(BEAR, { ...ZONED, zones, ...extra } as StatBlockConfig);
		return result.ok ? null : result.error;
	};
	const table = (over: Record<string, unknown> = {}) => ({ key: 'a', type: 'table', heading: 'A', columns: [{ key: 'X' }], ...over });

	it('reports the keys zones replaced', () => {
		const result = statBlock.read(BEAR, { ...ZONED, actions: [], bodyName: 'Traits' } as unknown as StatBlockConfig);
		expect(result).toEqual({
			ok: false,
			error: "Zones replaced actions and bodyName. Set this stat block's zones, then remove those keys from the layout.",
		});
		for (const key of ['actions', 'actionName', 'bodyName', 'sections']) {
			expect(refused([], { [key]: 'x' })).toBe(`Zones replaced ${key}. Set this stat block's zones, then remove that key from the layout.`);
		}
		const el = document.createElement('div');
		const edits: StatBlockData[] = [];
		statBlock.render(el, { ...ZONED, sections: [] } as unknown as StatBlockConfig, null, {
			...context,
			onChange: (data) => edits.push(data),
		});
		expect(edits).toHaveLength(0);
		expect(el.children).toHaveLength(1);
		expect(el.firstElementChild?.classList.contains('sheetsmith-error')).toBe(true);
	});

	it('refuses a zone with no key', () => expect(refused([{ type: 'text', heading: 'A' }])).toContain('no key'));
	it('refuses a key that is not a name', () => expect(refused([{ key: 'a b', type: 'text', heading: 'A' }])).toContain('not a name'));
	it('refuses two zones with one key', () =>
		expect(refused([{ key: 'a', type: 'text', heading: 'A' }, { key: 'A', type: 'text', heading: 'B' }])).toContain('share the key'));
	it('refuses a built-in given a type', () => expect(refused([{ key: 'vitals', type: 'text' }])).toContain('built in'));
	it('refuses a body zone keyed changes', () =>
		expect(refused([{ key: 'changes', type: 'table', heading: 'Changes', columns: [{ key: 'X' }] }])).toContain('built in'));
	it('refuses a body zone with no heading', () => expect(refused([{ key: 'a', type: 'text' }])).toContain('no heading'));
	it('refuses a heading that normalises to nothing', () => expect(refused([{ key: 'a', type: 'text', heading: '...' }])).toContain('nothing to match'));
	it('refuses two headings that normalise alike', () =>
		expect(refused([{ key: 'a', type: 'text', heading: 'Traits' }, { key: 'b', type: 'text', heading: 'traits:' }])).toContain('cannot tell apart'));
	it('refuses a heading holding a line break', () => expect(refused([{ key: 'a', type: 'text', heading: 'A\nB' }])).toContain('line break'));
	it('refuses a heading holding a wikilink', () => expect(refused([{ key: 'a', type: 'text', heading: '[[Traits]]' }])).toContain('link'));
	it('refuses a type other than the three', () => expect(refused([{ key: 'a', type: 'image', heading: 'A' }])).toContain('image zone'));
	it('refuses a table zone with no columns', () => expect(refused([table({ columns: [] })])).toContain('no columns'));
	it('refuses two columns that normalise alike', () =>
		expect(refused([table({ columns: [{ key: 'X' }, { key: 'x' }] })])).toContain('share the heading'));
	it('refuses a column key holding a pipe', () => expect(refused([table({ columns: [{ key: 'A|B' }] })])).toContain('"|"'));
	it('refuses collapsed on a zone that is not text', () => expect(refused([table({ collapsed: true })])).toContain('only a text zone'));
});

describe('a form below 0', () => {
	it('says the stored value in the error colour, with a true minus sign', () => {
		const below = render(BODY.replace('HP: 22 / 34', 'HP: -3 / 34'));
		expect(below.el.querySelector('.sheetsmith-stat-block-down')).not.toBeNull();
		expect(below.el.querySelector('.sheetsmith-stat-block-down-note')?.textContent).toBe('At −3. Carry any leftover damage over by hand.');
	});
});

/*
 * The guards `stat-block-zones.ts` adds past the spec's first list, each driven
 * through the face that draws it: one refused spelling per case, and a near
 * miss each guard lets through. Through the component rather than in a file of
 * the painter's own, on `picture-frame.ts`'s and `card-face.ts`'s practice: a
 * painter's rules are observable only in the box a component draws them into.
 */
describe('the entry and cell guards', () => {
	const library = (body: string = BEAR) => {
		const drawn = zoned(body);
		toLibrary(drawn.el);
		return { ...drawn, detail: drawn.el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement };
	};
	const features = (detail: HTMLElement) => detail.querySelector('.sheetsmith-stat-block-zone-features') as HTMLElement;

	it('refuses a lead paragraph that opens with a bold name, and takes a stop outside the bold', () => {
		const { detail, edits } = library();
		const lead = features(detail).querySelector<HTMLTextAreaElement>('.sheetsmith-record-body-input') as HTMLTextAreaElement;
		typeInto(lead, '**Pounce.** Leaps.');
		expect(edits).toHaveLength(0);
		expect(features(detail).textContent).toContain('would start a new entry. Add it with Add entry instead.');
		typeInto(lead, '**Pounce**. Leaps.');
		expect(edits).toHaveLength(1);
	});

	it('refuses an entry text paragraph that opens with a bold name, and takes one on the name\'s own line', () => {
		const { detail, edits } = library();
		const text = features(detail).querySelectorAll<HTMLTextAreaElement>('.sheetsmith-record-body-input')[1] as HTMLTextAreaElement;
		typeInto(text, 'Two attacks.\n\n**Pounce.** Leaps.');
		expect(edits).toHaveLength(0);
		typeInto(text, '**Pounce.** is how it opens.');
		expect(edits).toHaveLength(1);
	});

	const name = (detail: HTMLElement) =>
		features(detail).querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-entry-name') as HTMLTextAreaElement;
	const usage = (detail: HTMLElement) =>
		features(detail).querySelector<HTMLInputElement>('.sheetsmith-stat-block-entry-usage') as HTMLInputElement;

	for (const [said, typed, sentence] of [
		['a blank name', '', 'An entry needs a name'],
		['a name over two lines', 'Multi\nattack', 'A name is one line'],
		['a name holding **', 'Multi**attack', 'cannot hold ** or __'],
		['a name holding __', 'Multi__attack', 'cannot hold ** or __'],
		['a name ending in a parenthesis', 'Multiattack (x)', 'reads as its usage'],
	] as const) {
		it(`refuses ${said}`, () => {
			const { detail, edits } = library();
			typeInto(name(detail), typed);
			expect(edits).toHaveLength(0);
			expect(features(detail).textContent).toContain(sentence);
		});
	}

	it('takes a name with a parenthesis inside it', () => {
		const { detail, edits } = library();
		typeInto(name(detail), 'Multiattack (Bear) Form');
		expect(edits).toHaveLength(1);
	});

	for (const [said, typed, sentence] of [
		['a usage holding parentheses', '(1/Day)', 'written inside parentheses already'],
	] as const) {
		it(`refuses ${said}`, () => {
			const { detail, edits } = library();
			typeInto(usage(detail), typed);
			expect(edits).toHaveLength(0);
			expect(features(detail).textContent).toContain(sentence);
		});
	}

	it('refuses a table cell holding a line break, and takes a #### past its start', () => {
		const { detail, edits } = library();
		const cell = detail.querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-table textarea') as HTMLTextAreaElement;
		typeInto(cell, 'Bite\nagain');
		expect(edits).toHaveLength(0);
		expect(detail.textContent).toContain('A table cell is one line.');
		typeInto(cell, 'Bite #### hard');
		expect(edits).toHaveLength(1);
	});

	it('takes a legacy lead opening with an embed that runs into a sentence', () => {
		const { el, edits } = render(BODY, { ...ZONED });
		toLibrary(el);
		const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
		const box = detail.querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-zone-text textarea') as HTMLTextAreaElement;
		typeInto(box, '![[Bear.png]]\nKeen smell.');
		expect(edits).toHaveLength(1);
	});
});

describe('a layout edit to the zones', () => {
	it('draws a removed zone\'s blocks as drift, and writes nothing on render', () => {
		const zones = (ZONED.zones ?? []).filter((zone) => zone.key !== 'actions');
		const { el, edits } = zoned(BEAR, { zones });
		expect(edits).toHaveLength(0);
		const drift = Array.from(el.querySelectorAll('.sheetsmith-stat-block-drift .sheetsmith-stat-block-section-heading')).map(
			(one) => one.textContent,
		);
		expect(drift).toContain('Actions');
		expect(statBlock.write({ records: {} }, BEAR, { ...ZONED, zones })).toBe(BEAR);
	});

	it('draws a table zone\'s columns in the layout\'s new order', () => {
		const zones = (ZONED.zones ?? []).map((zone) =>
			zone.key === 'attacks'
				? { ...zone, columns: [{ key: 'Attack' }, { key: 'Damage' }, { key: 'Bonus', type: 'number' as const }] }
				: zone,
		);
		const { el } = zoned(BEAR, { zones });
		const heads = Array.from(el.querySelectorAll('.sheetsmith-stat-block-table thead th')).map((th) => th.textContent);
		expect(heads).toEqual(['Attack', 'Damage', 'Bonus', '']);
		const first = Array.from(el.querySelectorAll('.sheetsmith-stat-block-table tbody tr')[0]?.children ?? []).map(
			(cell) => cell.textContent,
		);
		expect(first).toEqual(['Bite', '1d8+4 piercing', '+6', '']);
	});
});

describe('the sample of a zoned block', () => {
	it('gives a features entry an emphasis run in its body, under its bold name', () => {
		// The canvas renders an entry as the sheet does, so the sample holds an
		// entry's own marks for an author to see there.
		const body = sampleOf(statBlock, ZONED);
		const entry = read(body, ZONED).records[0]?.zones?.actions;
		const first = entry?.type === 'features' ? entry.entries[0] : undefined;
		expect(first?.name).toBe('Sample');
		expect(first?.source).toMatch(/^\*\*Sample\.\*\* .*\*[^*]+\*/);
	});
});

describe('a features entry with no app to render it', () => {
	it('draws the parsed name bold and run in, with no marks, as a host with no renderer shows it', () => {
		const { el } = zoned(BEAR, {}, { renderMarkdown: undefined });
		const entries = Array.from(el.querySelectorAll('.sheetsmith-stat-block-entry'));
		expect(entries[1]?.querySelector('p > strong')?.textContent).toBe('Roar (1/Day).');
		expect(entries[1]?.textContent).not.toContain('**');
		expect(entries[1]?.textContent).toContain('On a failure it is frightened.');
	});
});

describe("a link the app rendered in a zone's markdown", () => {
	/*
	 * The record body's and Rich text's bug again, on the surfaces that draw
	 * through `drawMarkdown`: the fallback painter wires each anchor it makes,
	 * the app's renderer makes its own, and nothing listened to those, so a
	 * wikilink in a features entry was dead in Obsidian alone.
	 */
	const LINKED = BEAR.replace('| [[Claws (Brown Bear)\\|Claws]] | 6 | 2d6+4 slashing |\n', '| Claws | 6 | 2d6+4 slashing |\n\nAfter the table, [[After note]].\n')
		.replace('#### Actions\n\n', '#### Actions\n\nThe lead, [[Lead note]].\n\n')
		.replace('**Multiattack.** Two attacks.', '**Multiattack.** Two attacks, [[Entry note]].')
		.replace('Not a zone in this layout.', 'Not a zone, [[Drift note]].')
		.replace('***Keen Smell.*** Smell.', '***Keen Smell.*** [[Trait note]].');

	/** The app's renderer, or the same render rejected so the fallback paints. */
	const appRenders = (markdown: string, into: HTMLElement, onFailure: () => void, fail = false): void => {
		if (fail) onFailure();
		else rendersLinks(markdown, into);
	};

	function linked(renderMarkdown: RenderContext['renderMarkdown']) {
		const opened: string[] = [];
		const previewed: string[] = [];
		const { el } = zoned(LINKED, {}, {
			renderMarkdown,
			link: {
				resolves: () => true,
				open: (target) => opened.push(target),
				preview: (target) => previewed.push(target),
			},
		});
		const anchorTo = (target: string) => el.querySelector<HTMLElement>(`a.internal-link[data-href="${target}"]`);
		return { el, opened, previewed, anchorTo };
	}

	const press = (anchor: HTMLElement | null, mod = false): MouseEvent => {
		const event = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: mod, metaKey: mod });
		anchor?.dispatchEvent(event);
		return event;
	};

	const SURFACES: [string, string, string][] = [
		['a features entry', 'Entry note', '.sheetsmith-stat-block-entry:not(.sheetsmith-stat-block-entry-lead)'],
		['the features lead', 'Lead note', '.sheetsmith-stat-block-entry-lead'],
		['the text after a table', 'After note', '.sheetsmith-stat-block-zone-markdown'],
		['a text zone', 'Trait note', '.sheetsmith-stat-block-zone-text'],
		['the drift panel', 'Drift note', '.sheetsmith-stat-block-drift'],
	];

	for (const [surface, target, within] of SURFACES) {
		it(`follows a press and offers the preview on ${surface}`, () => {
			const { el, opened, previewed, anchorTo } = linked(appRenders);
			const anchor = anchorTo(target);
			expect(anchor?.closest(within)).not.toBeNull();
			const event = press(anchor, true);
			expect(opened).toEqual([target]);
			// The target is `data-href`'s, and the browser's own navigation refused.
			expect(event.defaultPrevented).toBe(true);
			anchor?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, ctrlKey: true, metaKey: true }));
			expect(previewed).toEqual([target]);
			el.remove();
		});
	}

	it('answers every press once, whether the app renders or its fallback does', () => {
		for (const renderer of [
			appRenders,
			(markdown: string, into: HTMLElement, onFailure: () => void) => appRenders(markdown, into, onFailure, true),
		]) {
			const { el, opened, previewed } = linked(renderer);
			const anchors = Array.from(el.querySelectorAll<HTMLElement>('.sheetsmith-stat-block-form a.internal-link'));
			expect(anchors.map((one) => one.getAttribute('data-href')).sort()).toEqual(
				['After note', 'Drift note', 'Entry note', 'Lead note', 'Trait note'],
			);
			for (const anchor of anchors) {
				press(anchor);
				anchor.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
			}
			expect(opened.slice().sort()).toEqual(anchors.map((one) => one.getAttribute('data-href')).sort());
			expect(previewed).toHaveLength(anchors.length);
			el.remove();
		}
	});
});

describe('a row or entry named by a link, read aloud', () => {
	const NAMED = BEAR.replace('| Bite | 6 |', '| [[Bite]] | 6 |')
		.replace('**Multiattack.**', '**[[Multiattack (Bear)|Multiattack]].**')
		.replace('**Roar (1/Day).**', '**[[Roar]] (1/Day).**');

	function library(body: string = NAMED) {
		const drawn = zoned(body);
		toLibrary(drawn.el);
		return { ...drawn, detail: drawn.el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement };
	}
	const labels = (root: HTMLElement, selector: string) =>
		Array.from(root.querySelectorAll(selector)).map((one) => one.getAttribute('aria-label'));

	it('names a table row\'s delete and cells by what the sheet draws: an aliased link, a plain link, plain text', () => {
		const { detail } = library();
		expect(labels(detail, '.sheetsmith-stat-block-table .sheetsmith-stat-block-remove')).toEqual(['Delete Bite', 'Delete Claws']);
		const cells = labels(detail, '.sheetsmith-stat-block-table .sheetsmith-stat-block-action-cell textarea');
		expect(cells[0]).toBe('Bite Bonus');
		expect(cells[2]).toBe('Claws Bonus');
		document.body.replaceChildren();
		const plain = library(BEAR);
		expect(labels(plain.detail, '.sheetsmith-stat-block-table .sheetsmith-stat-block-remove')[0]).toBe('Delete Bite');
	});

	it('names an entry\'s delete and usage the same way', () => {
		const { detail } = library();
		expect(labels(detail, '.sheetsmith-stat-block-entry-line .sheetsmith-stat-block-remove')).toEqual([
			'Delete Multiattack',
			'Delete Roar',
		]);
		expect(labels(detail, '.sheetsmith-stat-block-entry-usage')).toEqual(['Multiattack usage', 'Roar usage']);
	});

	it('announces a committed link by its display text', () => {
		const { detail, el } = library(BEAR);
		const name = detail.querySelector<HTMLTextAreaElement>('.sheetsmith-stat-block-table textarea') as HTMLTextAreaElement;
		typeInto(name, '[[Bite (Brown Bear)|Bite]]');
		expect(el.querySelector('[aria-live]')?.textContent).toBe('Attack Bite');
	});
});

describe('the colour a form tints in', () => {
	const TINTED: Partial<StatBlockConfig> = { tint: 'green', tintPerRecord: true };
	/** Brown Bear choosing orange; Wolf choosing nothing. */
	const ORANGE_BEAR = BODY.replace('Modifiers: abilities.STR = 4;', 'Tint: orange\nModifiers: abilities.STR = 4;');
	const pushes = (body: string, over: Partial<StatBlockConfig>): readonly ModifierPush[] => {
		const from = { ...config, ...over };
		return statBlock.scopeModifiers?.(read(body, from), from)?.(() => null) ?? [];
	};
	const tints = (pushed: readonly ModifierPush[]) => [...new Set(pushed.map((push) => push.tint))];

	it("pushes a form's own valid Tint, else the block's, and nothing for the accent", () => {
		expect(tints(pushes(ORANGE_BEAR, TINTED))).toEqual(['orange']);
		expect(tints(pushes(BODY, TINTED))).toEqual(['green']);
		// The switch off: the entry is ignored, and the block's colour taken.
		expect(tints(pushes(ORANGE_BEAR, { tint: 'green' }))).toEqual(['green']);
		// The accent is written as absence, whoever chose it.
		expect(pushes(BODY, {}).every((push) => !('tint' in push))).toBe(true);
		expect(
			pushes(ORANGE_BEAR.replace('Tint: orange', 'Tint: accent'), TINTED).every((push) => !('tint' in push)),
		).toBe(true);
	});

	it('pushes neither inPlay nor tint without exclusive', () => {
		const pushed = pushes(ORANGE_BEAR, { ...TINTED, exclusive: '' });
		expect(pushed.length).toBeGreaterThan(0);
		expect(pushed.some((push) => push.inPlay === true || push.tint !== undefined)).toBe(false);
	});

	it('reads Green as green, and a blank entry as none', () => {
		expect(tints(pushes(ORANGE_BEAR.replace('Tint: orange', 'Tint: Green'), { ...TINTED, tint: 'red' }))).toEqual([
			'green',
		]);
		expect(tints(pushes(ORANGE_BEAR.replace('Tint: orange', 'Tint:'), TINTED))).toEqual(['green']);
	});

	describe('a layout tint outside the list', () => {
		const BROWN: Partial<StatBlockConfig> = { tint: 'brown', tintPerRecord: true };
		const SENTENCE = '"brown" is not a tint color. Choose one under Tint in the layout editor.';

		it('reads, and tints in the accent except where a form chose its own', () => {
			expect(statBlock.read(BODY, { ...config, ...BROWN }).ok).toBe(true);
			expect(pushes(BODY, BROWN).every((push) => push.inPlay === true && !('tint' in push))).toBe(true);
			expect(tints(pushes(ORANGE_BEAR, BROWN))).toEqual(['orange']);
		});

		it('draws the whole block, with one line under the head, a form chosen or not', () => {
			const { el, edits } = render(BODY, BROWN);
			expect(picker(el)).not.toBeNull();
			expect(el.querySelector('.sheetsmith-stat-block-revert')).not.toBeNull();
			expect(el.querySelector('.sheetsmith-stat-block-form')).not.toBeNull();
			const lines = Array.from(el.querySelectorAll('.sheetsmith-stat-block-problem')).map(
				(one) => one.textContent,
			);
			expect(lines).toEqual([SENTENCE]);
			expect(edits).toEqual([]);
			document.body.replaceChildren();

			const none = render(BODY.replace('Active: yes', 'Active: no'), BROWN);
			expect(
				Array.from(none.el.querySelectorAll('.sheetsmith-stat-block-problem')).map((one) => one.textContent),
			).toEqual([SENTENCE]);
			expect(none.edits).toEqual([]);
		});

		it('reports a word the list holds only in another case, as the editor does', () => {
			// One predicate with two copies: this one and the editor select's
			// (`config-panel.test.ts`, the same `Green`), held together by this pair.
			const { el } = render(BODY, { tint: 'Green' });
			expect(
				Array.from(el.querySelectorAll('.sheetsmith-stat-block-problem')).map((one) => one.textContent),
			).toEqual(['"Green" is not a tint color. Choose one under Tint in the layout editor.']);
			expect(tints(pushes(BODY, { tint: 'Green' }))).toEqual([undefined]);
		});

		it('names Default as the accent under Every form', () => {
			const { el } = render(BODY, BROWN);
			toLibrary(el);
			const select = el.querySelector<HTMLSelectElement>('.sheetsmith-stat-block-tint-choice');
			expect(select?.options[0]?.textContent).toBe('Default (accent)');
		});
	});

	it('refuses a field keyed Tint while Tint per record is on, in any case', () => {
		const keyed = (key: string, over: Partial<StatBlockConfig>) => ({
			...config,
			...over,
			fields: [...(config.fields ?? []), { key, type: 'text' as const }],
		});
		const result = statBlock.read(BODY, keyed('tint', TINTED));
		expect(result.ok ? null : result.error).toBe(
			'A field cannot be keyed "tint" while Tint per record is on, because that is where each record\'s tint is kept. Rename the field under Fields, or turn Tint per record off.',
		);
		expect(statBlock.read(BODY, keyed('Tint', { tint: 'green' })).ok).toBe(true);
	});

	describe('the Tint section under Every form', () => {
		const section = (el: HTMLElement) => {
			toLibrary(el);
			const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
			return {
				detail,
				select: detail.querySelector<HTMLSelectElement>('.sheetsmith-stat-block-tint-choice') as HTMLSelectElement,
				swatch: detail.querySelector<HTMLElement>('.sheetsmith-stat-block-tint .sheetsmith-stat-block-tint-swatch'),
			};
		};

		it('sits after Picture and before the zones, naming the block colour as Default', () => {
			const { el } = render(BODY, { ...TINTED, image: true });
			const { detail, select, swatch } = section(el);
			const headings = Array.from(detail.querySelectorAll('.sheetsmith-stat-block-section-heading')).map(
				(one) => one.textContent,
			);
			expect(headings.slice(0, 2)).toEqual(['Picture', 'Tint']);
			expect(select.getAttribute('aria-label')).toBe('Brown Bear tint');
			expect(select.classList.contains('dropdown')).toBe(true);
			expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
				'Default (green)',
				'Accent',
				'Red',
				'Orange',
				'Yellow',
				'Green',
				'Cyan',
				'Blue',
				'Purple',
				'Pink',
			]);
			expect(select.value).toBe('');
			expect(select.hasAttribute('aria-invalid')).toBe(false);
			expect(select.hasAttribute('aria-describedby')).toBe(false);
			expect(swatch?.getAttribute('data-sheetsmith-tint')).toBe('green');
			expect(swatch?.getAttribute('aria-hidden')).toBe('true');
		});

		it('writes Orange, turns the swatch, and Default restores the record byte for byte', () => {
			const { el, edits } = render(BODY, TINTED);
			const { select, swatch } = section(el);
			choose(select, 'orange');
			expect(swatch?.getAttribute('data-sheetsmith-tint')).toBe('orange');
			const from = { ...config, ...TINTED };
			const written = applied(edits[0] as StatBlockData, BODY, from);
			expect(written).toBe(ORANGE_BEAR.replace('Tint: orange\nModifiers: abilities.STR = 4; armour_class = 11; skills.perception >= 3', 'Modifiers: abilities.STR = 4; armour_class = 11; skills.perception >= 3\nTint: orange'));
			document.body.replaceChildren();

			const again = render(written, TINTED);
			const opened = section(again.el);
			expect(opened.select.value).toBe('orange');
			choose(opened.select, '');
			expect(applied(again.edits[0] as StatBlockData, written, from)).toBe(BODY);
		});

		it('restores a CRLF note byte for byte', () => {
			const crlf = BODY.replace(/\n/g, '\r\n');
			const from = { ...config, ...TINTED };
			const set = applied({ records: {}, tints: { 0: 'yellow' } }, crlf, from);
			expect(set).toContain('Tint: yellow');
			expect(applied({ records: {}, tints: { 0: null } }, set, from)).toBe(crlf);
		});

		it('restores a record with no fence byte for byte, the fence it gained going with the tint', () => {
			const from = { ...config, ...TINTED };
			for (const body of [
				'\n### Thug\n\nSome prose.\n',
				'\n### Thug\nSome prose.\n',
				'\n### Thug\n',
				'\n### Thug\n\n### Wolf\n```sheet\nActive: no\n```\n',
			]) {
				const set = applied({ records: {}, tints: { 0: 'yellow' } }, body, from);
				expect(set, body).toContain('```sheet\nTint: yellow\n```');
				expect(applied({ records: {}, tints: { 0: null } }, set, from), body).toBe(body);
			}
		});

		it('keeps a fence that holds anything besides the tint', () => {
			const from = { ...config, ...TINTED };
			const body = '\n### Thug\n```sheet\nActive: no\nTint: red\n```\n';
			expect(applied({ records: {}, tints: { 0: null } }, body, from)).toBe('\n### Thug\n```sheet\nActive: no\n```\n');
		});

		it('is absent with the switch off, and a tint then writes nothing', () => {
			const { el } = render(ORANGE_BEAR, { tint: 'green' });
			toLibrary(el);
			expect(el.querySelector('.sheetsmith-stat-block-tint')).toBeNull();
			expect(applied({ records: {}, tints: { 0: 'yellow' } }, ORANGE_BEAR, { ...config, tint: 'green' })).toBe(
				ORANGE_BEAR,
			);
		});

		it('keeps an entry through an edit to another field, with the switch on or off', () => {
			const hand = ORANGE_BEAR.replace('Tint: orange', 'Tint: Green');
			for (const over of [TINTED, {}]) {
				const from = { ...config, ...over };
				const edited = applied({ records: { 0: { fields: { HP: '20 / 34' } } } }, hand, from);
				expect(edited).toBe(hand.replace('HP: 22 / 34', 'HP: 20 / 34'));
			}
		});
	});

	describe('a form Tint outside the list', () => {
		const BROWN_BEAR = ORANGE_BEAR.replace('Tint: orange', 'Tint: brown');

		it('tints in the block colour and says so under the head', () => {
			expect(tints(pushes(BROWN_BEAR, TINTED))).toEqual(['green']);
			const { el, edits } = render(BROWN_BEAR, TINTED);
			expect(
				Array.from(el.querySelectorAll('.sheetsmith-stat-block-problem')).map((one) => one.textContent),
			).toEqual(['"brown" is not a tint color. Choose one under Every form, in Tint.']);
			expect(edits).toEqual([]);
		});

		it('names the form with two on', () => {
			const two = BROWN_BEAR.replace('Active: no', 'Active: yes');
			const { el } = render(two, TINTED);
			expect(
				Array.from(el.querySelectorAll('.sheetsmith-stat-block-problem')).map((one) => one.textContent),
			).toEqual(['Brown Bear: "brown" is not a tint color. Choose one under Every form, in Tint.']);
		});

		it('holds the word as a disabled, selected first option under Every form, writing nothing', () => {
			const { el, edits } = render(BROWN_BEAR, TINTED);
			toLibrary(el);
			const detail = el.querySelector('.sheetsmith-stat-block-detail') as HTMLElement;
			const select = detail.querySelector<HTMLSelectElement>('.sheetsmith-stat-block-tint-choice') as HTMLSelectElement;
			const first = select.options[0];
			expect(first?.textContent).toBe('"brown" (not a tint color)');
			expect(first?.disabled).toBe(true);
			expect(first?.selected).toBe(true);
			expect(detail.querySelector('.sheetsmith-stat-block-tint')?.textContent).toContain(
				'"brown" is not a tint color. Choose one.',
			);
			expect(select.getAttribute('aria-invalid')).toBe('true');
			const described = el.ownerDocument.getElementById(select.getAttribute('aria-describedby') ?? '');
			expect(described?.textContent).toBe('"brown" is not a tint color. Choose one.');
			expect(edits).toEqual([]);
			choose(select, 'yellow');
			expect(applied(edits[0] as StatBlockData, BROWN_BEAR, { ...config, ...TINTED })).toBe(
				ORANGE_BEAR.replace('Tint: orange', 'Tint: yellow'),
			);
		});
	});

	describe('the colour on the In play head\'s rule', () => {
		const headSwatches = (el: HTMLElement) =>
			el.querySelectorAll(
				'.sheetsmith-stat-block-play-head .sheetsmith-stat-block-tint-swatch, .sheetsmith-stat-block-form-name .sheetsmith-stat-block-tint-swatch',
			);
		const head = (el: HTMLElement) => el.querySelector('.sheetsmith-stat-block-play-head') as HTMLElement;
		const word = (el: Element | null) => el?.getAttribute('data-sheetsmith-tint') ?? null;

		it('draws no swatch in the head or a name row, in any state', () => {
			const two = ORANGE_BEAR.replace('Active: no', 'Active: yes');
			const none = BODY.replace('Active: yes', 'Active: no');
			for (const [body, over] of [
				[ORANGE_BEAR, TINTED],
				[BODY, { tint: 'red' }],
				[BODY, {}],
				[two, TINTED],
				[none, TINTED],
			] as const) {
				expect(headSwatches(render(body, over).el)).toHaveLength(0);
				document.body.replaceChildren();
			}
		});

		it('stamps the one form\'s colour on the head, its own Tint, else the block\'s, else the accent', () => {
			expect(word(head(render(ORANGE_BEAR, TINTED).el))).toBe('orange');
			expect(word(head(render(BODY, TINTED).el))).toBe('green');
			// The accent too, where the layout chose nothing: the boxes tint in it.
			expect(word(head(render(BODY).el))).toBe('accent');
		});

		it('stamps each form row with its own colour with two on, and leaves the head plain', () => {
			const two = ORANGE_BEAR.replace('Active: no', 'Active: yes');
			const { el } = render(two, TINTED);
			expect(word(head(el))).toBeNull();
			expect(Array.from(el.querySelectorAll('.sheetsmith-stat-block-form-name')).map(word)).toEqual([
				'orange',
				'green',
			]);
		});

		it('stamps a form named exactly where its name row is drawn', () => {
			// The class stands in for `:has(> .sheetsmith-stat-block-form-name)`
			// (`docs/PATTERNS.md` §5), so it is held to the row on one form and two.
			const agree = (el: HTMLElement) =>
				Array.from(el.querySelectorAll('.sheetsmith-stat-block-form')).every(
					(form) =>
						form.classList.contains('sheetsmith-stat-block-form-named') ===
						(form.querySelector(':scope > .sheetsmith-stat-block-form-name') !== null),
				);
			const one = render(ORANGE_BEAR, TINTED).el;
			expect(one.querySelector('.sheetsmith-stat-block-form-named')).toBeNull();
			expect(agree(one)).toBe(true);
			document.body.replaceChildren();
			const two = render(ORANGE_BEAR.replace('Active: no', 'Active: yes'), TINTED).el;
			expect(two.querySelectorAll('.sheetsmith-stat-block-form-named')).toHaveLength(2);
			expect(agree(two)).toBe(true);
		});

		it('leaves the head plain with no form on', () => {
			expect(word(head(render(BODY.replace('Active: yes', 'Active: no'), TINTED).el))).toBeNull();
		});

		it('stamps nothing on the uses rings or the picker, which stay the accent', () => {
			const { el } = render(ORANGE_BEAR, TINTED);
			for (const inside of Array.from(head(el).querySelectorAll('*'))) {
				expect(inside.hasAttribute('data-sheetsmith-tint'), inside.className).toBe(false);
			}
		});
	});
});

/*
 * The briefs (`docs/features/stat-block-in-play-polish.md` §4): with no form on,
 * In play offers each readable form as a button whose press is the picker's
 * own write.
 */
describe('the briefs with no form on', () => {
	const NONE = BODY.replace('Active: yes', 'Active: no');
	const briefs = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('.sheetsmith-stat-block-brief'));
	const nameOf = (button: HTMLElement) =>
		button.ownerDocument.getElementById(button.getAttribute('aria-labelledby') ?? '')?.textContent ?? null;

	it('draws one brief per readable form in file order, each its name, its tiles read-only and its changes', () => {
		const { el } = render(NONE);
		const found = briefs(el);
		expect(found.map(nameOf)).toEqual(['Brown Bear', 'Wolf']);
		// Under the head and its sentence, which stay as they were.
		expect(el.textContent).toContain('No form is active. Choosing one spends a use.');
		expect(el.querySelector('.sheetsmith-stat-block-revert')).toBeNull();
		expect(picker(el).value).toBe('');
		const bear = found[0] as HTMLButtonElement;
		// In play's fields as pairs: every field but the picker's toggle and the
		// modifier field, a label over its value, and no tile among them.
		const pairs = Array.from(bear.querySelectorAll('.sheetsmith-stat-block-brief-stats > .sheetsmith-stat-block-brief-stat'));
		expect(pairs.map((pair) => pair.querySelector('.sheetsmith-stat-block-brief-stat-label')?.textContent)).toEqual(['HP', 'Speed']);
		expect(pairs.map((pair) => pair.querySelector('.sheetsmith-stat-block-brief-stat-value')?.textContent)).toEqual([
			'22/34',
			'40 ft., climb 30 ft.',
		]);
		expect(bear.querySelector('.sheetsmith-stat-block-vital, .sheetsmith-component-label')).toBeNull();
		// The ceiling compact and run in, as the closed line says it, not In play's spaced reading.
		const hp = pairs[0]?.querySelector('.sheetsmith-stat-block-brief-stat-value');
		expect(Array.from(hp?.children ?? []).map((one) => [one.className, one.textContent])).toEqual([
			['sheetsmith-stat-block-reading', '22'],
			['sheetsmith-stat-block-brief-ceiling', '/34'],
		]);
		expect(bear.querySelector('.sheetsmith-pool-ceiling')).toBeNull();
		// Described by what the tiles and the changes say, the tiles as words.
		const described = (bear.getAttribute('aria-describedby') ?? '').split(' ').map((id) => el.ownerDocument.getElementById(id)?.textContent);
		expect(described).toEqual([
			'HP 22/34 · Speed 40 ft., climb 30 ft.',
			'abilities.STR = 4 · armour_class = 11 · skills.perception >= 3',
		]);
	});

	it('reads, and edits nothing: no field, no stepper, no ring control, only spans inside the button', () => {
		const flying = NONE.replace('HP: 22 / 34', 'HP: 22 / 34\nFlying: yes');
		const fields = [...(config.fields ?? []), { key: 'Flying', type: 'toggle' as const }];
		const { el, edits } = render(flying, { fields });
		const bear = briefs(el)[0] as HTMLButtonElement;
		expect(bear.querySelectorAll('input, textarea, select, button')).toHaveLength(0);
		expect(bear.querySelector('.sheetsmith-stat-block-step')).toBeNull();
		expect(bear.querySelectorAll('div')).toHaveLength(0);
		// A toggle field is its ring, painted on and hidden, its reading in the words.
		const ring = bear.querySelector<HTMLElement>('.sheetsmith-stat-block-brief-stat.sheetsmith-stat-block-vital-toggle .sheetsmith-level-ring');
		expect(ring?.tagName).toBe('SPAN');
		expect(ring?.getAttribute('aria-hidden')).toBe('true');
		expect(ring?.hasAttribute('aria-pressed')).toBe(false);
		const twin = el.ownerDocument.getElementById((bear.getAttribute('aria-describedby') ?? '').split(' ')[0] ?? '');
		expect(twin?.textContent).toBe('HP 22/34 · Speed 40 ft., climb 30 ft. · Flying on');
		ring?.click();
		expect(edits).toHaveLength(1);
		// The press is the brief's: it chooses the form, and writes no field.
		expect(edits[0]?.records[0]?.fields).toEqual({ Active: 'yes' });
	});

	it('says the changes and the set numbers as In play says them for the same form', () => {
		const modifiers = modifierContext();
		const labelled = {
			...modifiers,
			outcomes: (part: string, row: Parameters<typeof modifiers.outcomes>[1]) =>
				modifiers.outcomes(part, row, '', true).map((outcome) => ({
					...outcome,
					targetLabel: outcome.target === 'armour_class' ? 'Armour class' : `Skills · ${outcome.target}`,
				})),
		};
		const { el } = render(NONE, {}, { modifiers: labelled });
		const bear = briefs(el)[0] as HTMLButtonElement;
		const brief = bear.querySelector('.sheetsmith-stat-block-brief-changes')?.textContent;
		const set = Array.from(bear.querySelectorAll('.sheetsmith-stat-block-vital-set')).map((tile) => tile.textContent);
		document.body.replaceChildren();
		const play = render(BODY, {}, { modifiers: labelled }).el;
		// The open list's lines, leads and all, on one line.
		const said = Array.from(play.querySelectorAll('.sheetsmith-stat-block-change')).map((one) => one.textContent);
		expect(brief).toBe(said.join(' · '));
		expect(brief).not.toBe('');
		expect(set).toEqual(
			Array.from(play.querySelectorAll('.sheetsmith-stat-block-vital-set')).map((tile) => tile.textContent),
		);
		expect(set).toEqual(['Armour class11']);
	});

	it('says what a form changes without In play\'s reasons, since a form that is off applies nothing yet', () => {
		const modifiers = modifierContext();
		const idle = {
			...modifiers,
			outcomes: (part: string, row: Parameters<typeof modifiers.outcomes>[1]) =>
				modifiers.outcomes(part, row, '', true).map((outcome) => ({
					...outcome,
					targetLabel: outcome.target === 'armour_class' ? 'Armour class' : `Skills · ${outcome.target}`,
					applies: false,
					suppressed: 'a higher override applies',
				})),
		};
		const bear = briefs(render(NONE, {}, { modifiers: idle }).el)[0] as HTMLButtonElement;
		expect(bear.querySelector('.sheetsmith-stat-block-brief-changes')?.textContent).not.toContain('(');
		expect(bear.querySelector('.sheetsmith-stat-block-vital-set')?.textContent).toBe('Armour class11');
		expect(bear.querySelector('.sheetsmith-stat-block-change-idle')).toBeNull();
	});

	it('leaves out a field with no value, which In play keeps with its dash', () => {
		const blank = NONE.replace('Speed: 40 ft.\n', 'Speed:\n').replace('HP: 11 / 11', 'HP: / 11');
		const { el } = render(blank);
		const wolf = briefs(el)[1] as HTMLButtonElement;
		expect(
			Array.from(wolf.querySelectorAll('.sheetsmith-stat-block-brief-stat-label')).map((one) => one.textContent),
		).toEqual([]);
		expect(wolf.querySelector('.sheetsmith-stat-block-brief-stats')).toBeNull();
		// The Bear, whose fields hold values, keeps its pairs.
		const bear = briefs(el)[0] as HTMLButtonElement;
		expect(bear.querySelectorAll('.sheetsmith-stat-block-brief-stat')).toHaveLength(2);
		document.body.replaceChildren();
		// In play draws the Wolf's Speed and HP tiles, the dash in the text one.
		const play = render(blank.replace('### Wolf\n```sheet\nActive: no', '### Wolf\n```sheet\nActive: yes')).el;
		const tiles = Array.from(play.querySelectorAll('.sheetsmith-stat-block-vital')).map(
			(tile) => tile.querySelector('.sheetsmith-stat-block-vital-label')?.textContent,
		);
		expect(tiles).toEqual(['HP', 'Speed']);
		expect(play.querySelector('.sheetsmith-stat-block-vital-text .sheetsmith-stat-block-vital-value')?.textContent).toBe('—');
	});

	it('keeps a toggle that is off, which is a value', () => {
		const fields = [...(config.fields ?? []), { key: 'Flying', type: 'toggle' as const }];
		const bear = briefs(render(NONE, { fields }).el)[0] as HTMLButtonElement;
		expect(
			Array.from(bear.querySelectorAll('.sheetsmith-stat-block-brief-stat-label')).map((one) => one.textContent),
		).toEqual(['HP', 'Speed', 'Flying']);
	});

	it('draws no tile row, no changes line and no description for a form that has neither', () => {
		const fields = [
			{ key: 'Active', type: 'toggle' as const },
			{ key: 'Modifiers', type: 'modifier' as const },
		];
		const { el } = render('\n### Lone\n```sheet\nActive: no\n```\n', { fields, uses: '' });
		const [lone] = briefs(el);
		expect(nameOf(lone as HTMLElement)).toBe('Lone');
		expect(lone?.hasAttribute('aria-describedby')).toBe(false);
		expect(lone?.querySelector('.sheetsmith-stat-block-brief-stats')).toBeNull();
		expect(lone?.querySelector('.sheetsmith-stat-block-brief-changes')).toBeNull();
	});

	it('keeps the landing after a choice for the live block where a copy nobody sees is drawn first', () => {
		briefs(render(NONE).el)[0]?.click();
		const copy = render(BODY, {}, { unseen: true });
		expect(copy.el.contains(document.activeElement)).toBe(false);
		const { el } = render(BODY);
		expect(document.activeElement).toBe(el.querySelector('.sheetsmith-stat-block-select'));
	});

	it('switches and spends nothing at no uses left', () => {
		const empty = NONE.replace('uses: 1', 'uses: 0');
		const { el, edits } = render(empty);
		briefs(el)[0]?.click();
		expect(edits).toHaveLength(1);
		expect(edits[0]?.uses).toBeUndefined();
		expect(el.textContent).toContain('Brown Bear active, no uses left');
		document.body.replaceChildren();
	});

	it('is a named list of buttons, named by the form and described by its summary, between the picker and Every form', () => {
		const { el } = render(NONE);
		const list = el.querySelector('.sheetsmith-stat-block-briefs') as HTMLElement;
		expect(list.tagName).toBe('UL');
		expect(list.getAttribute('aria-label')).toBe('Wild Shape: choose a form');
		for (const button of briefs(el)) {
			expect(button.tagName).toBe('BUTTON');
			expect(button.type).toBe('button');
			expect(button.parentElement?.tagName).toBe('LI');
		}
		const stops = Array.from(el.querySelectorAll<HTMLElement>('button, select, [tabindex="0"]'));
		const at = (target: Element | null) => stops.indexOf(target as HTMLElement);
		const every = el.querySelector('.sheetsmith-stat-block-switch');
		const order = [picker(el), ...briefs(el), every].map(at);
		expect(order.every((index) => index >= 0)).toBe(true);
		expect([...order].sort((a, b) => a - b)).toEqual(order);
		// Nothing focusable sits between them.
		expect(order[order.length - 1]! - order[0]!).toBe(order.length - 1);
	});

	it('stamps each brief with its form\'s colour: its own Tint, else the block\'s, else the accent', () => {
		const tinted = { tint: 'green', tintPerRecord: true } as const;
		const own = NONE.replace('Modifiers: abilities.STR = 4;', 'Tint: orange\nModifiers: abilities.STR = 4;');
		const word = (el: HTMLElement) => briefs(el).map((one) => one.getAttribute('data-sheetsmith-tint'));
		expect(word(render(own, tinted).el)).toEqual(['orange', 'green']);
		expect(word(render(NONE).el)).toEqual(['accent', 'accent']);
		// The switch off: the entry is ignored, as the head would ignore it.
		expect(word(render(own, { tint: 'green' }).el)).toEqual(['green', 'green']);
	});

	it('draws a thumbnail where the layout draws pictures and the form holds one, and none where it will not draw', () => {
		const resource = (target: string) => (target === 'Brown bear.png' ? 'app://bear.png' : null);
		const none = BEAR.replace('Active: yes', 'Active: no');
		const { el } = zoned(none, {}, { resource });
		const [bear, mook] = briefs(el);
		expect(bear?.querySelector('.sheetsmith-stat-block-brief-thumb img')?.getAttribute('src')).toBe('app://bear.png');
		expect(bear?.querySelector('img')?.getAttribute('alt')).toBe('');
		expect(mook?.querySelector('.sheetsmith-stat-block-brief-thumb')).toBeNull();
		document.body.replaceChildren();
		// A file the vault does not hold: no thumbnail, and no sentence here.
		const lost = zoned(none, {}, { resource: () => null });
		expect(lost.el.querySelector('.sheetsmith-stat-block-brief-thumb')).toBeNull();
		expect(lost.el.querySelector('.sheetsmith-stat-block-problem')).toBeNull();
		document.body.replaceChildren();
		expect(zoned(none, { image: false }, { resource }).el.querySelector('.sheetsmith-stat-block-brief-thumb')).toBeNull();
	});

	it('leaves out a form whose fence will not read, and draws no list where none reads', () => {
		const broken = NONE.replace('Active: no\nHP: 11 / 11', 'Active no\nHP: 11 / 11');
		const one = render(broken);
		expect(briefs(one.el).map(nameOf)).toEqual(['Brown Bear']);
		document.body.replaceChildren();
		const neither = render(broken.replace('Active: no\nHP: 22 / 34', 'Active no\nHP: 22 / 34'));
		expect(neither.el.querySelector('.sheetsmith-stat-block-briefs')).toBeNull();
	});

	it('draws none while a form is on, with two on, with no forms, or on a companion block', () => {
		expect(briefs(render(BODY).el)).toEqual([]);
		expect(briefs(render(BODY.replace('Active: no', 'Active: yes')).el)).toEqual([]);
		const empty = render('\n```sheet\nuses: 1\n```\n');
		expect(briefs(empty.el)).toEqual([]);
		expect(empty.el.textContent).toContain('No forms yet.');
		expect(empty.el.querySelector('.sheetsmith-stat-block-action')?.textContent).toBe('Add form');
		expect(briefs(render(NONE, { exclusive: '' }).el)).toEqual([]);
	});
});

/*
 * The brief zone (`docs/features/stat-block-brief-zone.md`): a layout names one
 * table zone, and each brief draws its rows in the changes line's place, read
 * by In play's own reading.
 */
describe('the brief zone', () => {
	const SCORED: StatBlockConfig = {
		...config,
		zones: [
			{ key: 'vitals' },
			{ key: 'changes' },
			{
				key: 'attacks',
				type: 'table',
				heading: 'Attacks',
				columns: [{ key: 'Attack' }, { key: 'Bonus', type: 'number' }, { key: 'Damage' }],
			},
			{ key: 'scores', type: 'table', heading: 'Ability Scores', columns: [{ key: 'Str' }, { key: 'Dex' }, { key: 'Con' }] },
			{ key: 'traits', type: 'text', heading: 'Traits', collapsed: true },
		],
		briefZone: 'scores',
	};
	const SCORES = (row: string) => ['#### Ability Scores', '', '| Str | Dex | Con |', '|---|---|---|', row, ''];
	const body = (bear: string[], wolf: string[] = SCORES('| 12 | 15 | 12 |'), on = 'no') =>
		[
			'',
			'### Brown Bear',
			'```sheet',
			`Active: ${on}`,
			'HP: 22 / 34',
			'Speed: 40 ft., climb 30 ft.',
			'Modifiers: abilities.STR = 4; armour_class = 11; skills.perception >= 3',
			'```',
			'',
			...bear,
			'### Wolf',
			'```sheet',
			'Active: no',
			'HP: 11 / 11',
			'Modifiers: abilities.DEX = 2; skills.stealth >= 4',
			'```',
			'',
			...wolf,
		].join('\n');
	const BOTH = body(SCORES('| 19 | 10 | 16 |'));
	const briefs = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('.sheetsmith-stat-block-brief'));
	const texts = (from: Element, selector: string) => Array.from(from.querySelectorAll(selector)).map((one) => one.textContent);
	const described = (button: HTMLElement) =>
		(button.getAttribute('aria-describedby') ?? '')
			.split(' ')
			.map((id) => button.ownerDocument.getElementById(id)?.textContent);

	it('draws the zone in the changes line\'s place, and no changes line', () => {
		const { el } = render(BOTH, SCORED);
		for (const brief of briefs(el)) {
			const zone = brief.querySelector('.sheetsmith-stat-block-brief-zone') as HTMLElement;
			expect(zone).not.toBeNull();
			expect(brief.querySelector('.sheetsmith-stat-block-brief-changes')).toBeNull();
			// After the fields row, in the changes line's slot.
			expect(brief.querySelector('.sheetsmith-stat-block-brief-stats + .sheetsmith-sr-only + .sheetsmith-stat-block-brief-zone')).toBe(zone);
		}
		const bear = briefs(el)[0] as HTMLButtonElement;
		expect(texts(bear, '.sheetsmith-stat-block-brief-zone-label')).toEqual(['Str', 'Dex', 'Con']);
		expect(texts(bear, '.sheetsmith-stat-block-brief-zone-cell')).toEqual(['19', '10', '16']);
		expect(texts(bear, '.sheetsmith-stat-block-brief-zone-name')).toEqual(['19']);
		expect(texts(briefs(el)[1] as HTMLElement, '.sheetsmith-stat-block-brief-zone-cell')).toEqual(['12', '15', '12']);
	});

	it('leaves every brief as it was where the setting is blank or absent', () => {
		const html = (over: Partial<StatBlockConfig>) => {
			const { el } = render(BOTH, { ...SCORED, ...over });
			const list = el.querySelector('.sheetsmith-stat-block-briefs')?.outerHTML;
			document.body.replaceChildren();
			return list;
		};
		const { briefZone: _unused, ...absent } = SCORED;
		void _unused;
		const without = html({ ...absent, briefZone: undefined });
		expect(without).toContain('sheetsmith-stat-block-brief-changes');
		expect(html({ briefZone: '' })).toBe(without);
		expect(html({ briefZone: '   ' })).toBe(without);
		expect(without).not.toContain('brief-zone');
	});

	it('draws In play\'s cells for the same form: the placeholder row out, a number signed, links as their text', () => {
		const attacks = [
			'#### Attacks',
			'',
			'| Attack | Bonus | Damage |',
			'|---|---|---|',
			'| Bite | 6 | 1d8+4 piercing |',
			'| [[Claws (Brown Bear)\\|Claws]] | -1 | 2d6+4 slashing |',
			'| Attack | | |',
			'',
		];
		const over = { ...SCORED, briefZone: 'Attacks ' };
		const brief = briefs(render(body(attacks), over).el)[0] as HTMLButtonElement;
		const said = described(brief).at(-1);
		document.body.replaceChildren();
		const play = render(body(attacks, [], 'yes'), over).el.querySelector('.sheetsmith-stat-block-table') as HTMLElement;
		const playCells = (selector: string) =>
			Array.from(play.querySelectorAll(selector))
				.filter((cell) => !cell.classList.contains('sheetsmith-stat-block-remove-cell'))
				.map((cell) => cell.textContent);
		expect(texts(brief, '.sheetsmith-stat-block-brief-zone-label')).toEqual(playCells('thead th'));
		expect(texts(brief, '.sheetsmith-stat-block-brief-zone-cell')).toEqual(playCells('tbody th, tbody td'));
		expect(texts(brief, '.sheetsmith-stat-block-brief-zone-cell')).toEqual([
			'Bite', '+6', '1d8+4 piercing', 'Claws', '-1', '2d6+4 slashing',
		]);
		// The first cell of each row is bold, as In play's row heading is.
		expect(texts(brief, '.sheetsmith-stat-block-brief-zone-name')).toEqual(texts(play, 'tbody th strong'));
		expect(texts(brief, '.sheetsmith-stat-block-brief-zone-number').slice(1)).toEqual(['+6', '-1']);
		// Only a row after the first is spaced from the row above it.
		expect(texts(brief, '.sheetsmith-stat-block-brief-zone-next')).toEqual(['Claws', '-1', '2d6+4 slashing']);
		// Spans only: nothing interactive inside the button, and no block.
		expect(brief.querySelector('a, input, textarea, select, table, div, p')).toBeNull();
		expect(said).toBe(
			'Attacks: Attack Bite, Bonus +6, Damage 1d8+4 piercing; Attack Claws, Bonus -1, Damage 2d6+4 slashing',
		);
	});

	it('blanks a column label that repeats the zone heading on sight, and still says it', () => {
		const over: Partial<StatBlockConfig> = {
			...SCORED,
			zones: [{ key: 'scores', type: 'table', heading: 'Str', columns: [{ key: 'Str' }, { key: 'Dex' }] }],
		};
		const bear = ['#### Str', '', '| Str | Dex |', '|---|---|', '| 19 | 10 |', ''];
		const brief = briefs(render(body(bear, []), over).el)[0] as HTMLButtonElement;
		expect(texts(brief, '.sheetsmith-stat-block-brief-zone-label')).toEqual(['', 'Dex']);
		expect(described(brief).at(-1)).toBe('Str: Str 19, Dex 10');
	});

	it('is described by the fields\' twin then the zone\'s, which leaves a blank cell out', () => {
		const { el } = render(body(SCORES('| 19 | | 16 |')), SCORED);
		const bear = briefs(el)[0] as HTMLButtonElement;
		const said = described(bear);
		expect(said).toHaveLength(2);
		expect(said[0]).toContain('HP 22/34');
		expect(said[1]).toBe('Ability Scores: Str 19, Con 16');
		expect(bear.querySelector('.sheetsmith-stat-block-brief-zone-said')?.classList.contains('sheetsmith-sr-only')).toBe(true);
		document.body.replaceChildren();
		const two = briefs(render(BOTH, SCORED).el)[0] as HTMLButtonElement;
		expect(described(two)[1]).toBe('Ability Scores: Str 19, Dex 10, Con 16');
	});

	it.each([
		['absent', []],
		['placeholder only', SCORES('| Str | | |')],
		['not a table', ['#### Ability Scores', '', 'The bear is strong.', '']],
	])('keeps the changes line for a form whose zone is %s', (_case, bear) => {
		const { el } = render(body(bear), SCORED);
		const brief = briefs(el)[0] as HTMLButtonElement;
		expect(brief.querySelector('.sheetsmith-stat-block-brief-zone')).toBeNull();
		const changes = brief.querySelector('.sheetsmith-stat-block-brief-changes') as HTMLElement;
		expect(changes).not.toBeNull();
		// Described by the changes line, as without the setting.
		expect(described(brief).at(-1)).toBe(changes.textContent);
		// The Wolf, whose zone holds a row, still draws its zone.
		expect(briefs(el)[1]?.querySelector('.sheetsmith-stat-block-brief-zone')).not.toBeNull();
	});

	it('never aligns or signs the first column as a number, as In play does not', () => {
		const over: Partial<StatBlockConfig> = {
			...SCORED,
			zones: [
				{
					key: 'scores',
					type: 'table',
					heading: 'Ability Scores',
					columns: [{ key: 'Str', type: 'number' }, { key: 'Dex', type: 'number' }],
				},
			],
		};
		const brief = briefs(render(body(['#### Ability Scores', '', '| Str | Dex |', '|---|---|', '| 19 | 10 |', ''], []), over).el)[0] as HTMLButtonElement;
		expect(texts(brief, '.sheetsmith-stat-block-brief-zone-cell')).toEqual(['19', '+10']);
		expect(texts(brief, '.sheetsmith-stat-block-brief-zone-number')).toEqual(['Dex', '+10']);
	});

	it('draws the forms-none sample\'s briefs exactly as before where the setting is blank', () => {
		const sample = formsSamples('none').find((one) => one.config.type === 'stat-block');
		const sampled = sample?.config as StatBlockConfig;
		const list = (over: Partial<StatBlockConfig>) => {
			const { el } = render(sample?.body ?? '', { ...sampled, ...over });
			const html = el.querySelector('.sheetsmith-stat-block-briefs')?.outerHTML;
			document.body.replaceChildren();
			return html;
		};
		const today = list({});
		expect(sampled.briefZone).toBeUndefined();
		expect(today).toContain('sheetsmith-stat-block-brief-changes');
		expect(list({ briefZone: '' })).toBe(today);
		expect(list({ briefZone: '  ' })).toBe(today);
	});

	it('sets the column count as the grid\'s custom property', () => {
		const zone = render(BOTH, SCORED).el.querySelector<HTMLElement>('.sheetsmith-stat-block-brief-zone') as HTMLElement;
		expect(zone.style.getPropertyValue('--sheetsmith-brief-zone-columns')).toBe('3');
	});

	it('writes nothing for a press but the picker\'s own', () => {
		const { el, edits } = render(BOTH, SCORED);
		briefs(el)[1]?.click();
		expect(edits).toHaveLength(1);
		expect(edits[0]?.records).toEqual({ 1: { fields: { Active: 'yes' } } });
	});

	describe('a name no table zone answers', () => {
		const error = (briefZone: string) => {
			const result = statBlock.read(BOTH, { ...SCORED, briefZone });
			return result.ok ? null : result.error;
		};

		it('names no zone', () => {
			expect(error(' score ')).toBe('Brief zone names "score", which no zone declares. Name a table zone\'s key, or clear it.');
		});

		it('names a built-in, listed or not', () => {
			expect(error('Changes')).toBe('Brief zone names "Changes", a built-in zone. Name a table zone\'s key instead.');
			const unlisted = statBlock.read(BOTH, { ...SCORED, zones: SCORED.zones?.slice(2), briefZone: 'vitals' });
			expect(unlisted.ok ? null : unlisted.error).toBe('Brief zone names "vitals", a built-in zone. Name a table zone\'s key instead.');
		});

		it('names a features or a text zone', () => {
			expect(error('traits')).toBe('Brief zone names "traits", a text zone. Name a table zone\'s key instead.');
			const featured = statBlock.read(BOTH, {
				...SCORED,
				zones: [...(SCORED.zones ?? []), { key: 'actions', type: 'features', heading: 'Actions' }],
				briefZone: 'actions',
			});
			expect(featured.ok ? null : featured.error).toBe('Brief zone names "actions", a features zone. Name a table zone\'s key instead.');
		});

		it('accepts a table zone named in another case, trimmed', () => {
			expect(error(' SCORES ')).toBeNull();
			const { el } = render(BOTH, { ...SCORED, briefZone: ' SCORES ' });
			expect(el.querySelectorAll('.sheetsmith-stat-block-brief-zone')).toHaveLength(2);
		});

		it('draws the sentence and nothing else on the block', () => {
			const el = document.createElement('div');
			statBlock.render(el, { ...SCORED, briefZone: 'score' }, null, context);
			expect(el.querySelector('.sheetsmith-error')?.textContent).toContain('which no zone declares');
			expect(el.querySelector('.sheetsmith-stat-block-briefs')).toBeNull();
		});
	});
});

/*
 * **Through a real sheet**, never a stubbed `suppressed`: a form that is off
 * pushes nothing, and what the modifier context then says of its parts is the
 * whole question, which a stub answers for itself.
 */
describe('a form that is off, on a real sheet', () => {
	const at = { col: 1, row: 1, width: 2, height: 1 };
	const armourClass: CardConfig = { id: 'armour_class', type: 'card', label: 'Armor class', position: at, derived: '10 + mod.self', groups: ['defence'] };
	const stealth: CardConfig = { id: 'stealth', type: 'card', label: 'Stealth', position: at, derived: '6 + mod.self', groups: ['odds'] };
	/** Takes no modifiers: its formula never reads `mod.self`. */
	const luck: CardConfig = { id: 'luck', type: 'card', label: 'Luck', position: at, derived: '3', groups: ['odds'] };
	const size: CardConfig = {
		id: 'size',
		type: 'card',
		label: 'Size',
		position: at,
		options: [{ value: 'Medium' }, { value: 'Large' }, { value: 'Huge' }],
	};
	const hp: PoolConfig = { id: 'hp', type: 'pool', label: 'HP', position: at, max: '30', hasTemp: true };
	const skills: TableConfig = {
		id: 'skills',
		type: 'table',
		label: 'Skills',
		position: at,
		rowHeader: 'Skill',
		columns: [
			{ key: 'Training', type: 'level', levels: ['Untrained', 'Proficient', 'Expertise'] },
			{ key: 'Bonus', type: 'computed', formula: 'Training + mod.self', publish: true },
		],
		rows: [{ label: 'Athletics', key: 'athletics' }],
	};
	const gear: TableConfig = {
		id: 'gear',
		type: 'table',
		label: 'Gear',
		position: at,
		rowHeader: 'Item',
		openRows: true,
		columns: [{ key: 'Modifiers', type: 'modifier' }],
	};

	/** What each form is, on or off, and the parts its modifier field holds. */
	type Forms = Readonly<Record<string, { on: boolean; parts: string }>>;

	/** The block over a sheet its forms and a worn item push at. */
	function sheet(forms: Forms, worn = '', overrides: Partial<StatBlockConfig> = {}): HTMLElement {
		const block: StatBlockConfig = { ...config, uses: '', ...overrides };
		const body = [
			'',
			...Object.entries(forms).flatMap(([name, { on, parts }]) => [
				`### ${name}`,
				'```sheet',
				`Active: ${on ? 'yes' : 'no'}`,
				'HP: 11 / 11',
				`Modifiers: ${parts}`,
				'```',
				'',
			]),
		].join('\n');
		const data = read(body, block);
		const placed: readonly [ComponentConfig, ComponentDefinition, string | null][] = [
			[armourClass, card, null],
			[stealth, card, null],
			[luck, card, null],
			[size, card, '```sheet\nvalue: Medium\n```'],
			[hp, pool, '```sheet\ncurrent: 20\n```'],
			[skills, table, '| Skill | Training | Bonus |\n| --- | --- | --- |\n| Athletics | 0 | |'],
			[gear, table, `| Item | Modifiers |\n| --- | --- |\n| Ring | ${worn} |`],
		];
		const prepared: ReadComponent[] = placed.map(([one, component, text]) => {
			const held = text === null ? null : component.read(text, one);
			if (held?.ok === false) throw new Error(held.error);
			return { config: one, component, error: null, data: held?.data ?? null };
		});
		const { env, modifiers } = buildSheet(
			{
				name: 'L',
				components: [...placed.map(([one]) => one), block],
				modifierTypes: ['item'],
				modifiers: [
					{ name: 'Hide', changes: [{ target: 'armour_class', operator: 'override', amount: '13' }, { target: 'stealth', operator: 'upgrade', amount: '9' }] },
					{ name: 'Fur', changes: [{ target: 'armour_class', operator: 'override', amount: '13' }, { target: 'luck', operator: 'override', amount: '7' }] },
				],
				modifierGroups: [
					{ name: 'defence', label: 'Defenses' },
					{ name: 'odds', label: 'Odds' },
				],
			},
			[...prepared, { config: block, component: statBlock, data, error: null }],
		);
		const el = document.createElement('div');
		document.body.appendChild(el);
		statBlock.render(el, block, data, {
			resolved: {},
			resolveField: makeFieldResolver(statBlock, block, data, env),
			onChange: () => undefined,
			modifiers,
		});
		if (block.exclusive !== undefined) toLibrary(el);
		return el;
	}

	const texts = (el: HTMLElement, selector: string) =>
		Array.from(el.querySelectorAll(selector)).map((one) => one.textContent);
	/** The closed line of each form, in file order. */
	const closed = (el: HTMLElement) => texts(el, '.sheetsmith-stat-block-summary');
	/** The set numbers' and options' tiles. */
	const tiles = (el: HTMLElement) => texts(el, '.sheetsmith-stat-block-vital-set');
	/** The changes list's items. */
	const changes = (el: HTMLElement) => texts(el, '.sheetsmith-stat-block-change-item');
	const idle = (el: HTMLElement) => el.querySelectorAll('.sheetsmith-stat-block-change-idle').length;

	it('says the number it sets on its closed line while off, with nothing on and with another form on', () => {
		const wolf = { on: false, parts: 'armour_class = 13' };
		expect(closed(sheet({ Wolf: wolf }))).toEqual(['HP 11/11 · Armor class 13']);
		document.body.replaceChildren();
		const el = sheet({ Bear: { on: true, parts: 'armour_class = 18' }, Wolf: wolf });
		expect(closed(el)).toEqual(['HP 11/11 · Armor class 18', 'HP 11/11 · Armor class 13']);
	});

	it('says what it would change with no reason about another modifier, whatever is active', () => {
		const wolf = { on: false, parts: 'armour_class = 13; stealth >= 4; armour_class += 1 as item' };
		for (const worn of ['', 'armour_class = 18; armour_class += 2 as item; stealth >= 9']) {
			const el = sheet({ Wolf: wolf }, worn);
			expect(tiles(el)).toEqual(['Armor class13']);
			expect(changes(el)).toEqual(['Stealth at least 4', 'Armor class item +1']);
			expect(idle(el)).toBe(0);
			document.body.replaceChildren();
		}
	});

	it('says a level, an option, temporary points and a group\'s change the same way', () => {
		const wolf = {
			on: false,
			parts: 'skills.athletics >= 1 in Training; size = option: Large; hp.temp >= 5; @defence += 1 as item',
		};
		for (const worn of [
			'',
			'skills.athletics >= 2 in Training; size = option: Huge; hp.temp >= 9; armour_class += 2 as item',
			// Each lookup an error, which another row's part caused.
			'skills.athletics >= nowhere in Training; size += option: Huge; hp.temp >= nowhere; armour_class += nowhere',
		]) {
			const el = sheet({ Wolf: wolf }, worn);
			expect(tiles(el)).toEqual(['SizeLarge']);
			expect(closed(el)).toEqual(['HP 11/11 · Size Large']);
			expect(changes(el)).toEqual([
				'Athletics · Training at least Proficient',
				'Temporary grants 5',
				'Defenses item +1',
			]);
			expect(idle(el)).toBe(0);
			document.body.replaceChildren();
		}
	});

	it('keeps every reason that is about the part itself', () => {
		const el = sheet({
			Wolf: { on: false, parts: 'luck = 7; armour_class = 13 when false; stealth >= ; stealth += 0; size = option: Vast; Lost charm' },
		});
		expect(tiles(el)).toEqual([
			'Luck7 (Luck does not take modifiers, so nothing changes. Its own formula has to ask for them, which is a layout edit.)',
			'Armor class13 (its condition does not hold now)',
		]);
		expect(changes(el)).toEqual([
			'Stealth sets a floor (it needs an amount.)',
			'Stealth 0 (it adds nothing)',
			expect.stringMatching(/^Size sets to Vast \(.*Vast.*\)$/),
			'Lost charm',
		]);
		expect(idle(el)).toBe(6);
		expect(closed(el)).toEqual(['HP 11/11']);
	});

	it('leaves a form that is on beaten by a higher override its reason, and off its closed line', () => {
		const el = sheet({ Bear: { on: true, parts: 'armour_class = 13; stealth >= 4' } }, 'armour_class = 18');
		expect(tiles(el)).toEqual(['Armor class13 (a higher override applies)']);
		expect(changes(el)).toEqual(['Stealth at least 4 (already higher)']);
		expect(closed(el)).toEqual(['HP 11/11']);
	});

	it('leaves two forms on by hand each its verdict against the other', () => {
		const el = sheet({
			Bear: { on: true, parts: 'armour_class = 18' },
			Wolf: { on: true, parts: 'armour_class = 13' },
		});
		expect(tiles(el)).toEqual(['Armor class18', 'Armor class13 (a higher override applies)']);
	});

	it('leaves a block with no picker its reasons, since every record pushes', () => {
		const el = sheet(
			{ Hawk: { on: false, parts: 'armour_class = 18' }, Owl: { on: false, parts: 'armour_class = 13' } },
			'',
			{ exclusive: undefined },
		);
		expect(tiles(el)).toEqual(['Armor class18', 'Armor class13 (a higher override applies)']);
	});

	describe('its glyph', () => {
		const glyphOf = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('.sheetsmith-record-modifier') as HTMLButtonElement;
		const iconOf = (el: Element) => el.querySelector<HTMLElement>('[data-icon]')?.dataset.icon;
		/** The glyph's mark, its words and its panel's one line. */
		function said(el: HTMLElement) {
			const glyph = glyphOf(el);
			glyph.click();
			const line = document.querySelector('.sheetsmith-panel-line') as HTMLElement;
			return {
				icon: iconOf(glyph),
				name: glyph.getAttribute('aria-label'),
				title: glyph.title,
				line: line.getAttribute('aria-label'),
				lineIcon: iconOf(line),
				why: document.querySelector('.sheetsmith-panel-why')?.textContent ?? null,
			};
		}

		it.each([
			['a set', 'armour_class = 13', 'Armor class — sets to 13'],
			['a level', 'skills.athletics >= 1 in Training', 'Skills · Athletics · Training — at least Proficient'],
			['an option', 'size = option: Large', 'Size — sets to Large'],
			['temporary points', 'hp.temp >= 5', 'HP · Temporary — grants 5'],
		])('changes nothing and gives no reason, for %s', (_, parts, words) => {
			expect(said(sheet({ Wolf: { on: false, parts } }))).toEqual({
				icon: 'zap-off',
				name: `Edit changes. Wolf Modifiers: ${words}, changes nothing`,
				title: `${words} (changes nothing)`,
				line: `${words}, changes nothing`,
				lineIcon: 'zap-off',
				why: null,
			});
		});

		it('says how far a group\'s change reaches, and that nothing changes now', () => {
			expect(said(sheet({ Wolf: { on: false, parts: '@defence += 1' } }))).toMatchObject({
				icon: 'zap-off',
				title: 'Defenses — +1 (changes nothing)\nReaches 1 value',
				line: 'Defenses — +1, Reaches 1 value, changes nothing',
				why: 'Reaches 1 value',
			});
		});

		it.each([
			[false, 'HP > 5', 'Only while HP > 5', true],
			[false, 'HP > 50', 'Only while HP > 50, which does not hold now', false],
			[true, 'HP > 5', 'Only while HP > 5, which holds now', false],
			[true, 'HP > 50', 'Only while HP > 50, which does not hold now', false],
		])('says a condition holds only where the change it governs is made: on %s, %s', (on, when, line, idle) => {
			const clause = idle ? ' (changes nothing)' : '';
			expect(said(sheet({ Wolf: { on, parts: `armour_class = 13 when ${when}` } }))).toMatchObject({
				icon: on && when === 'HP > 5' ? 'zap' : 'zap-off',
				title: `Armor class — sets to 13${clause}\n${line}`,
				line: `Armor class — sets to 13, ${line}${idle ? ', changes nothing' : ''}`,
				why: line,
			});
			closeAnchoredPanel();
			document.body.replaceChildren();
			expect(said(sheet({ Wolf: { on, parts: `@defence += 1 when ${when}` } })).title).toBe(
				`Defenses — +1${clause}\nReaches 1 value, ${line.replace('Only', 'only')}`,
			);
		});

		it('gives a group\'s member that refuses its own reason, and not the others', () => {
			const parts = '@odds += 1';
			const refusal =
				'Not Luck: Luck does not take modifiers, so nothing changes. Its own formula has to ask for them, which is a layout edit.';
			const off = sheet({ Wolf: { on: false, parts } });
			expect(changes(off)).toEqual(['Odds +1']);
			expect(said(off)).toMatchObject({ icon: 'zap-off', title: `Odds — +1 (changes nothing)\nReaches 1 of 2 values. ${refusal}` });
			closeAnchoredPanel();
			document.body.replaceChildren();
			expect(said(sheet({ Wolf: { on: true, parts } }))).toMatchObject({
				icon: 'zap',
				title: `Odds — +1\nChanges 1 of 2 values. ${refusal}`,
			});
		});

		it('says once that a named modifier changes nothing, however many changes it holds', () => {
			expect(said(sheet({ Wolf: { on: false, parts: 'Hide' } }))).toMatchObject({
				title: 'Armor class — sets to 13 (changes nothing)\nStealth — at least 9 (changes nothing)',
				line: 'Hide · Armor class — sets to 13, Stealth — at least 9, changes nothing',
				lineIcon: 'zap-off',
				why: null,
			});
			closeAnchoredPanel();
			document.body.replaceChildren();
			// One change refused on its own account, so the part still changes nothing.
			const { line } = said(sheet({ Wolf: { on: false, parts: 'Fur' } }));
			expect(line).toMatch(/^Fur · Armor class — sets to 13, Luck — sets to 7, Not applied: Luck does not take modifiers, .+, changes nothing$/);
		});

		it('leaves a form that is on its words, applying, beaten or half beaten', () => {
			const on = (parts: string, worn: string) => {
				closeAnchoredPanel();
				document.body.replaceChildren();
				return said(sheet({ Wolf: { on: true, parts } }, worn));
			};
			expect(on('armour_class = 13', '')).toEqual({
				icon: 'zap',
				name: 'Edit changes. Wolf Modifiers: Armor class — sets to 13',
				title: 'Armor class — sets to 13',
				line: 'Armor class — sets to 13',
				lineIcon: 'zap',
				why: null,
			});
			expect(on('armour_class = 13', 'armour_class = 18')).toEqual({
				icon: 'zap-off',
				name: 'Edit changes. Wolf Modifiers: Armor class — sets to 13, changes nothing',
				title: 'Armor class — sets to 13\nNot applied: a higher override applies',
				line: 'Armor class — sets to 13, Not applied: a higher override applies',
				lineIcon: 'zap-off',
				why: 'Not applied: a higher override applies',
			});
			expect(on('Hide', 'armour_class = 18')).toMatchObject({
				title: 'Armor class — sets to 13 (changes nothing)\nStealth — at least 9',
				line: 'Hide · Armor class — sets to 13, Not applied: a higher override applies, Stealth — at least 9',
				lineIcon: 'zap',
			});
		});

		it('is a bolt again once the form is on', () => {
			expect(said(sheet({ Wolf: { on: true, parts: 'armour_class = 13' } }))).toMatchObject({
				icon: 'zap',
				name: 'Edit changes. Wolf Modifiers: Armor class — sets to 13',
				lineIcon: 'zap',
			});
		});
	});
});
