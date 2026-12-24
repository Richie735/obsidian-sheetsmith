// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pickRecord } from '../components/picked-record';
import { recordSet, RecordSetConfig } from '../components/record-set';
import { applySectionWrites, parseCharacter } from '../parse/character';
import { parseLayout } from '../parse/layout';
import { parseModifierPart } from '../parse/modifier-cell';
import { STARTERS } from '../starters';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_LAYOUT, EMBERFALL_SYSTEM } from '../test/compendium-example';
import { character, sheetOf, trialOf } from '../test/compendium-sheet';
import { openEmberfall, OpenedSheet, settled } from '../test/emberfall-vault';
import { modalIsOpen, openModal } from '../test/modal';
import { Notice } from '../test/obsidian-stub';
import { EntryValue, PickedRecord } from '../types';
import { walkLayout } from './grid-cells';
import { ReaderPosture } from './reader-posture';
import { DrawnSheet } from './sheet-draw';
import { sheetTrial } from './sheet-trial';

/*
 * What a picked modifier does, held against the same modifier typed: every case
 * writes the change into a note, opens that note in the real view, and counts the
 * values drawn as `?`. The rule is one sentence (`docs/features/compendium.md`,
 * **Q7**): a picked modifier is left out exactly when typing it would add one.
 */

/** Every sheet drawn, the live one first: what a view hands out is otherwise out of a test's reach. */
const drawn: DrawnSheet[] = [];

vi.mock('./sheet-draw', async (original) => {
	const real = await original<typeof import('./sheet-draw')>();
	return {
		...real,
		drawSheetGrid: (...args: Parameters<typeof real.drawSheetGrid>) => {
			const sheet = real.drawSheetGrid(...args);
			drawn.push(sheet);
			return sheet;
		},
	};
});

beforeEach(() => {
	drawn.length = 0;
	document.body.replaceChildren();
});

type Loose = Record<string, unknown>;

/** The one list of a layout that holds modifiers, and the note with nothing in it. */
interface Sheet {
	layout: Loose;
	list: string;
	note: string;
}

/** Every value drawn as `?` by the real view opened on this note. */
async function marksOn({ layout }: Sheet, note: string): Promise<number> {
	document.body.replaceChildren();
	const { view } = await openEmberfall(note, { layout });
	return Array.from(view.contentEl.querySelectorAll('*')).filter(
		(el) => el.childElementCount === 0 && el.textContent?.trim() === '?',
	).length;
}

/** The note with this record at the end of the list, as the list itself writes it. */
function holding({ layout, list, note }: Sheet, record: Pick<PickedRecord, 'name' | 'fields' | 'body'>): string {
	const config = walkLayout(parseLayout(JSON.stringify(layout)).components)
		.map((entry) => entry.config)
		.find((one) => one.id === list) as RecordSetConfig;
	return applySectionWrites(note, [
		{
			label: config.label,
			write: (body) => recordSet.write({ records: {}, added: [{ ...record, tie: undefined }] }, body, config),
		},
	]).text;
}

/** The record an entry with this one change becomes, its level given where the list takes one. */
function picked({ layout, list, note }: Sheet, change: string | null, level?: EntryValue): PickedRecord {
	const part = change === null ? null : parseModifierPart(change);
	if (change !== null && part?.kind !== 'typed') throw new Error(`not a change: ${change}`);
	const { readers, list: into } = sheetOf(parseLayout(JSON.stringify(layout)), note, list);
	return pickRecord(
		{ tie: 'a/b', name: 'Tried', values: new Map(level === undefined ? [] : [['level', level]]), modifiers: part?.kind === 'typed' ? [{ effect: part.effect, applies: 'always' }] : [] },
		{ kind: { id: 'spell', name: 'Spell', fields: [] }, names: new Map() },
		into,
		readers,
	);
}

/** Whether typing the change adds a `?`, and whether picking it leaves it out. */
async function compared(
	sheet: Sheet,
	change: string,
	level?: number,
): Promise<{ change: string; breaks: boolean; leftOut: boolean }> {
	const typed = (cell: string): string =>
		holding(sheet, {
			name: 'Tried',
			fields: { ...(level === undefined ? {} : { Level: String(level) }), ...(cell === '' ? {} : { Modifiers: cell }) },
			body: '',
		});
	const breaks = (await marksOn(sheet, typed(change))) > (await marksOn(sheet, typed('')));
	const leftOut = picked(sheet, change, level).fields.Modifiers === undefined;
	return { change, breaks, leftOut };
}

/** A starter with a kind on the list that takes modifiers, and a character with a few numbers. */
function starter(name: string, list: string, abilities: string, speed: string): Sheet {
	const found = STARTERS.find((one) => one.name.includes(name));
	if (found === undefined) throw new Error(`no starter ${name}`);
	return {
		layout: { ...(JSON.parse(JSON.stringify(found.source)) as Loose), compendium: { system: 'emberfall' } },
		list,
		note: `---\nsheet-layout: Emberfall\n---\n${[
			['Passport', 'level: 3'],
			['Speed', speed],
			['Hit points', 'current: 20\nmax: 24\ntemp: 3'],
			[abilities, ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map((one) => `${one}: 3`).join('\n')],
		]
			.map(([label, values]) => `\n## ${label}\n\n\`\`\`sheet\n${values}\n\`\`\`\n`)
			.join('')}`,
	};
}
const FIFTH = starter('5e', 'features', 'Abilities', 'speed: 30');
const SECOND = starter('PF2e', 'feats', 'Attributes', 'value: 25');
const FORGED = starter('Forged', 'abilities', 'Attributes', 'speed: 30');

/** The example layout with two more cards, above everything or below it. */
function twoCards(speed: string, swim: string, where: 'above' | 'below', held = ''): Sheet {
	const layout = JSON.parse(JSON.stringify(EMBERFALL_LAYOUT)) as Loose & {
		components: (Loose & { id: string; position: { row: number } })[];
	};
	const card = layout.components.find(({ id }) => id === 'armor_class');
	const cards = [
		{ id: 'speed', label: 'Speed', derived: speed },
		{ id: 'swim', label: 'Swim', derived: swim },
	].map((one, at) => ({
		...card,
		...one,
		position: { col: 1 + at * 4, row: where === 'above' ? 1 : 30, width: 4, height: 2 },
	}));
	if (where === 'above') for (const each of layout.components) each.position.row += 4;
	layout.components.push(...cards);
	const other = held === '' ? '' : `\n### Held\n\n\`\`\`sheet\nModifiers: ${held}\n\`\`\`\n`;
	return { layout, list: 'spells', note: character(`\n## Spells\n${other}`) };
}

describe('a picked modifier is left out exactly when typing it would add a ?', () => {
	it.each([
		['saves.CHA += hp.temp', true],
		['skills.stealth += hp.temp', true],
		['skills.deception >= skills.acrobatics', true],
		['saves.DEX += speed', false],
		['saves.CON += hp.temp.value', false],
		['armor_class += 1', false],
		['speed += prof', false],
	])('on the 5e starter: %s', async (change, breaks) => {
		expect(await compared(FIFTH, change)).toEqual({ change, breaks, leftOut: breaks });
	});

	it.each([
		['saves.perception += hp.temp', true],
		['skills.stealth += hp.temp', true],
		['skills.stealth >= saves.perception', true],
		['skills.stealth += speed', false],
		['ac += class_dc', false],
	])('on the PF2e starter: %s', async (change, breaks) => {
		expect(await compared(SECOND, change)).toEqual({ change, breaks, leftOut: breaks });
	});

	/*
	 * What each draws turns on which card asks first, so the expected column is
	 * what the view draws today and not a rule: only its agreement is.
	 */
	it('on two cards, wherever they sit and whatever each reads', async () => {
		const wrong: string[] = [];
		let broke = 0;
		let worked = 0;
		for (const where of ['above', 'below'] as const) {
			for (const [speed, swim] of [
				['6', '2 + mod.self'],
				['6 + mod.self', '2 + mod.self'],
				['6 + mod.self', '2 + speed'],
			] as const) {
				for (const change of [
					'swim += mod.speed',
					'speed += mod.swim',
					'speed += swim',
					'armor_class += speed',
					'armor_class += 1 when mod.speed >= 0',
				]) {
					const { breaks, leftOut } = await compared(twoCards(speed, swim, where), change);
					if (breaks) broke++;
					else worked++;
					if (breaks !== leftOut) wrong.push(`${where} | ${speed} | ${swim} | ${change}: breaks ${String(breaks)}`);
				}
			}
		}
		expect(wrong).toEqual([]);
		// Both answers were met, so neither always leaving out nor never would pass.
		expect(broke).toBeGreaterThan(5);
		expect(worked).toBeGreaterThan(5);
	});

	it('does not blame a plain number for a ? another record put there', async () => {
		const sheet = twoCards('6 + mod.self', '2', 'below', 'armor_class += speed');
		expect(await marksOn(sheet, sheet.note)).toBeGreaterThan(0);
		expect(picked(sheet, 'armor_class += 3').fields.Modifiers).toBe('armor_class += 3');
	});

	it('leaves out what breaks one value of a component as it mends another', async () => {
		const sheet = twoCards('0 + mod.self', '2', 'below');
		// Swim is two values of one card set: the first waits for a speed of 1, and the second breaks at it.
		const components = sheet.layout.components as Loose[];
		const at = components.findIndex(({ id }) => id === 'swim');
		components[at] = {
			id: 'swim',
			type: 'table',
			label: 'Swim',
			position: components[at]?.position,
			rows: [{ label: 'Up', values: { from: '0' } }, { label: 'Down', values: { from: '1' } }],
			columns: [{ key: 'Pace', type: 'computed', formula: '12 / (speed - from)' }],
		};
		expect(await marksOn(sheet, sheet.note)).toBe(1);
		const change = 'speed += 1';
		const typed = holding(sheet, { name: 'Tried', fields: { Modifiers: change }, body: '' });
		expect(await marksOn(sheet, typed)).toBe(1);
		expect(picked(sheet, change).fields.Modifiers).toBeUndefined();
		expect(picked(sheet, 'speed += 2').fields.Modifiers).toBe('speed += 2');
	});

	it.each([
		['armor_class += 6 / count(spells)', false],
		['armor_class += 6 / sum(spells, Level)', false],
		['armor_class += 2 when 6 / count(spells) > 1', false],
		['armor_class += 6 / (count(spells) - 1)', true],
	])('counts the record in a list that was empty: %s', async (change, breaks) => {
		const sheet = twoCards('6', '2', 'below');
		expect(await compared(sheet, change, 1)).toEqual({ change, breaks, leftOut: breaks });
	});

	it('reads a computed field of the record with the record on the sheet', async () => {
		const sheet = twoCards('6', 'count(spells)', 'below');
		const spells = (sheet.layout.components as (Loose & { fields: Loose[] })[]).find(({ id }) => id === 'spells');
		spells?.fields.push({ key: 'Share', type: 'computed', formula: '6 / swim' });
		const change = 'armor_class += Share';
		expect(await compared(sheet, change)).toEqual({ change, breaks: false, leftOut: false });
	});

	it('takes a failure only from the draw, since a value asked first can fail where the sheet has it', () => {
		const sheet = twoCards('6 + mod.self', '2 + mod.self', 'above', 'speed += swim');
		const spells = (sheet.layout.components as (Loose & { fields: Loose[] })[]).find(({ id }) => id === 'spells');
		spells?.fields.splice(0, 1, { key: 'Uses', type: 'number', maxSource: 'record', from: 'level' });
		expect(picked(sheet, null, 'speed').fields.Uses).toBe('8 / speed');
	});

	it('sees the ? of a new record that takes the place of one it mends, in a grouped list with no sort', async () => {
		const sheet = twoCards('1 + mod.self', '2', 'below');
		const spells = (sheet.layout.components as (Loose & { fields: Loose[] })[]).find(({ id }) => id === 'spells');
		if (spells === undefined) throw new Error('no spells');
		spells.groupBy = 'Level';
		spells.fields.push({ key: 'Share', type: 'computed', formula: '12 / (speed - Level)' });
		const held = { ...sheet, note: holding(sheet, { name: 'Old', fields: { Level: '1' }, body: '' }) };
		expect(await marksOn(held, held.note)).toBe(1);

		// At Level 0, above Old's group: the new one breaks as Old mends, so the count stays at one.
		const typed = (fields: Record<string, string>): string => holding(held, { name: 'Tried', fields: { Level: '0', ...fields }, body: '' });
		expect(await marksOn(held, typed({}))).toBe(1);
		const { view } = await openEmberfall(typed({ Modifiers: 'speed += -1' }), { layout: held.layout });
		const broken = Array.from(view.contentEl.querySelectorAll('.sheetsmith-record')).map((el) => el.textContent?.includes('?'));
		expect(broken).toEqual([true, false]);

		expect(picked(held, 'speed += -1', 0).said).toEqual([
			'"speed += -1" cannot be worked out here: it would leave Spells with no value, so it was left out.',
		]);
		expect(picked(held, 'speed += 1', 0).fields.Modifiers).toBe('speed += 1');
	});

	it('leaves out a plain number another value would divide by zero over', async () => {
		const change = 'speed += -6';
		const sheet = twoCards('6 + mod.self', '12 / speed', 'below');
		expect(await compared(sheet, change)).toEqual({ change, breaks: true, leftOut: true });
		expect(picked(sheet, change).said).toEqual([
			'"speed += -6" cannot be worked out here: it would leave Swim with no value, so it was left out.',
		]);
	});

	it('names the values that would go, and not the component that holds them', () => {
		const sheet = twoCards('6 + mod.self', '2', 'below');
		const components = sheet.layout.components as Loose[];
		const at = components.findIndex(({ id }) => id === 'swim');
		components[at] = {
			id: 'swim',
			type: 'card-set',
			label: 'Paces',
			position: components[at]?.position,
			entries: ['Walk', 'Run', 'Climb'].map((name, value) => ({ key: name.toUpperCase(), name, value })),
			derived: '12 / (speed - 6 - value)',
		};
		const note = `${sheet.note}\n## Paces\n\n\`\`\`sheet\nWALK: 1\nRUN: 2\nCLIMB: 3\n\`\`\`\n`;
		expect(picked({ ...sheet, note }, 'speed += 2').said).toEqual([
			'"speed += 2" cannot be worked out here: it would leave Paces · Run with no value, so it was left out.',
		]);
	});
});

describe('where the two part, as the spec says', () => {
	it('judges an amount as if its condition held, so one a condition guards is left out', async () => {
		const change = 'armor_class += 10 / abilities.MIG when abilities.MIG > 0';
		const sheet = { ...twoCards('6', '2', 'above'), note: character('\n## Spells\n', 0) };
		expect(await compared(sheet, change)).toEqual({ change, breaks: false, leftOut: true });
	});

	it.each([
		['adds to a tick', 'armour.heavy += 2', FORGED],
		['is not a number of points', 'hp.temp >= true', FIFTH],
		['lands where a ? is drawn already', 'speed += 1 / 0', twoCards('nowhere + mod.self', '2', 'below')],
	])('asks that the change suit the value, where typing it adds no ?: one that %s', async (_what, change, sheet) => {
		expect(await compared(sheet, change)).toEqual({ change, breaks: false, leftOut: true });
	});
});

describe('entries chosen together', () => {
	/** What a test needs of the entries or the layout beyond the changes. */
	interface Stock {
		/** Each entry's compendium fields, in the changes' order. */
		values?: readonly Loose[];
		/** Fields the list has besides its own. */
		fields?: readonly Loose[];
	}

	/** The sheet with one entry per change, or for one with none, named A, B, C: the order they are listed and written in. */
	async function shop(
		changes: readonly (string | null)[],
		applies: string,
		{ values = [], fields = [] }: Stock = {},
	): Promise<Pick<OpenedSheet, 'view' | 'text'>> {
		document.body.replaceChildren();
		const { layout, note } = twoCards('6 + mod.self', '2 + mod.self', 'below');
		const cards = layout.components as Loose[];
		cards.push({ ...cards.at(-1), id: 'climb', label: 'Climb', position: { col: 9, row: 30, width: 4, height: 2 } });
		const entries = changes.map((change, at) => ({
			id: `e${at}`,
			kind: 'spell',
			name: 'ABC'.charAt(at),
			fields: values[at] ?? {},
			modifiers: change === null ? [] : [{ change, applies }],
		}));
		(cards.find(({ id }) => id === 'spells')?.fields as Loose[]).push(...fields);
		return openEmberfall(note, {
			layout: { ...layout, compendium: { system: 'emberfall' } },
			files: { 'system.json': EMBERFALL_SYSTEM, 'core-rules.json': { ...CORE_RULES, entries } },
		});
	}

	/** Open the picker, tick these rows and add them. What the notice said, by line. */
	async function pick({ view }: Pick<OpenedSheet, 'view'>, names: readonly string[]): Promise<readonly string[]> {
		Notice.instances = [];
		view.contentEl.querySelector<HTMLButtonElement>('.sheetsmith-record-pick')?.click();
		await settled();
		for (const row of Array.from(openModal().querySelectorAll('.sheetsmith-compendium-picker-row'))) {
			const name = row.querySelector('.sheetsmith-compendium-picker-name')?.textContent ?? '';
			if (names.includes(name)) row.querySelector('input')?.click();
		}
		openModal().querySelector<HTMLButtonElement>('.sheetsmith-compendium-picker-add')?.click();
		await settled();
		return Array.from(Notice.instances.at(-1)?.messageEl.querySelectorAll('.sheetsmith-picked-notice > div') ?? []).map(
			(line) => line.textContent ?? '',
		);
	}

	/** How many rows of the picker say something is left out, each judged alone on the sheet as it is given. */
	async function marksInRows(sheet: Pick<OpenedSheet, 'view'>): Promise<number> {
		sheet.view.contentEl.querySelector<HTMLButtonElement>('.sheetsmith-record-pick')?.click();
		await settled();
		return openModal().querySelectorAll('.sheetsmith-compendium-picker-mark').length;
	}

	/** Both ways of adding every entry: what the note holds, what was said, and the values drawn as `?`. */
	async function bothWays(...stock: Parameters<typeof shop>) {
		const names = [...'ABC'].slice(0, stock[0].length);
		const after = async (sets: readonly (readonly string[])[]) => {
			const sheet = await shop(...stock);
			const said: string[] = [];
			for (const set of sets) said.push(...(await pick(sheet, set)));
			return { text: sheet.text(), said, marks: sheet.view.contentEl.textContent?.split('?').length };
		};
		return { together: await after([names]), apart: await after(names.map((name) => [name])) };
	}

	it.each([
		[
			'a count of the list',
			[null, 'armor_class += 6 / (2 - count(spells))'],
			{},
			null,
		],
		[
			'a computed field of the first',
			[null, 'armor_class += 2'],
			{ values: [{ level: 2 }, { level: 1 }], fields: [{ key: 'Share', type: 'computed', formula: '12 / (armor_class - 10 - Level)' }] },
			null,
		],
		[
			'a total that only works once the first is there',
			[null, 'armor_class += 6 / (sum(spells, Level) - 1)'],
			{ values: [{ level: 2 }, { level: 1 }] },
			'Modifiers: armor_class += 6 / (sum(spells, Level) - 1)',
		],
		[
			'an amount that reads what the first changes',
			['armor_class += 1', 'speed += 6 / (armor_class - 11)'],
			{},
			null,
		],
		[
			'a maximum that counts the list',
			[null, null],
			{ values: [{}, { casting: 'count(spells) + 1' }], fields: [{ key: 'Uses', type: 'number', maxSource: 'record', from: 'casting' }] },
			'Uses: 3 / count(spells) + 1',
		],
	] as const)('see what the ones before them move, with modifiers or without: %s', async (_what, changes, stock, written) => {
		const { together, apart } = await bothWays(changes, 'always', stock);
		expect(together).toEqual(apart);
		expect(together.marks).toBe(1);
		const last = together.text.slice(together.text.indexOf('### B'));
		if (written === null) expect(last).not.toContain('Modifiers');
		else expect(last).toContain(written);
	});

	const LOOP = ['speed += swim', 'swim += climb', 'climb += speed'];

	it.each([
		['a pair', ['speed += swim', 'swim += speed'], 'always', ['B: "swim += speed"']],
		['the pair the other way round', ['swim += speed', 'speed += swim'], 'always', ['B: "speed += swim"']],
		['three that close a loop', LOOP, 'always', ['C: "climb += speed"']],
		['three from another end', [...LOOP].reverse(), 'always', ['C: "speed += swim"']],
		// Written with the switch off, so nothing the first holds is in effect yet.
		['a pair that waits on the switch', ['speed += swim', 'swim += speed'], 'while on', []],
	] as const)('come to what picking them one after another does: %s', async (_what, changes, applies, short) => {
		const names = [...'ABC'].slice(0, changes.length);
		// Each works alone, so no row says anything is left out.
		expect(await marksInRows(await shop(changes, applies))).toBe(0);
		const together = await shop(changes, applies);
		const said = await pick(together, names);

		const apart = await shop(changes, applies);
		const saidApart: string[] = [];
		for (const name of names) saidApart.push(...(await pick(apart, [name])));

		expect(together.text()).toBe(apart.text());
		expect(said).toEqual(saidApart);
		expect(said).toHaveLength(short.length);
		short.forEach((start, at) => {
			expect(said[at]?.startsWith(`${start} cannot be worked out here: it would leave `)).toBe(true);
			expect(said[at]?.endsWith(' with no value, so it was left out.')).toBe(true);
		});
		expect(together.view.contentEl.textContent).not.toContain('?');
	});

	it('are each judged alone in the row, which a tick does not change', async () => {
		const sheet = await shop(['speed += swim', 'swim += speed'], 'always');
		sheet.view.contentEl.querySelector<HTMLButtonElement>('.sheetsmith-record-pick')?.click();
		await settled();
		const boxes = Array.from(openModal().querySelectorAll<HTMLInputElement>('.sheetsmith-compendium-picker-row input'));
		for (const box of boxes) box.click();
		expect(boxes).toHaveLength(2);
		expect(openModal().querySelectorAll('.sheetsmith-compendium-picker-mark')).toHaveLength(0);
	});

	it.each([
		['one entry', ['speed += swim', 'swim += speed'], ['A']],
		['several with no modifiers', [null, null], ['A', 'B']],
		['one with modifiers ahead of one without', ['swim += speed', null], ['A', 'B']],
	] as const)('cost no draw at Add for %s', async (_what, changes, names) => {
		const sheet = await shop(changes, 'always');
		sheet.view.contentEl.querySelector<HTMLButtonElement>('.sheetsmith-record-pick')?.click();
		await settled();
		for (const row of Array.from(openModal().querySelectorAll('.sheetsmith-compendium-picker-row')).slice(0, names.length)) {
			row.querySelector('input')?.click();
		}
		const before = drawn.length;
		openModal().querySelector<HTMLButtonElement>('.sheetsmith-compendium-picker-add')?.click();
		expect(drawn.length).toBe(before);
		await settled();
		expect(sheet.text()).toContain(`### ${names.at(-1)}`);
	});
});

describe('a trial', () => {
	it('asks the live sheet nothing, so no value it holds changes', async () => {
		const { layout, note } = twoCards('6 + mod.self', '2 + mod.self', 'below', 'armor_class += speed');
		// An entry whose amount is the value the drawn sheet failed on, so asking is what turning it into a record takes.
		const entries = [
			{ id: 'z', kind: 'spell', name: 'Zed', fields: {}, modifiers: [{ change: 'armor += speed', applies: 'always' }] },
		];
		const names = { armor: 'armor_class', speed: 'speed' };
		const { view } = await openEmberfall(note, {
			layout: { ...layout, compendium: { ...(layout.compendium as Loose), names } },
			files: { ...EMBERFALL_FILES, 'core-rules.json': { ...CORE_RULES, entries } },
		});
		const live = drawn[0];
		if (live === undefined) throw new Error('nothing was drawn');
		const asked: string[] = [];
		const listen = <T extends object>(owner: T, key: keyof T & string): void => {
			const real = owner[key] as (...args: unknown[]) => unknown;
			(owner as Loose)[key] = (...args: unknown[]) => {
				asked.push(`${key} ${String(args[0])}`);
				return real.apply(owner, args);
			};
		};
		listen(live.env, 'sheet');
		listen(live.modifiers, 'breakdown');

		view.contentEl.querySelector<HTMLButtonElement>('.sheetsmith-record-pick')?.click();
		await settled();
		expect(modalIsOpen()).toBe(true);
		// The trial was drawn, and drew again for the entries that change values.
		expect(drawn.length).toBeGreaterThan(2);
		expect(asked).toEqual([]);
	});

	it('hands the draw no callback that reaches the reader', () => {
		const called: string[] = [];
		const note = character('\n## Spells\n\n### A\n\nText.\n');
		const posture = new ReaderPosture();
		const contextFor = posture.contextFor.bind(posture);
		posture.contextFor = (id) =>
			Object.fromEntries(
				Object.entries(contextFor(id)).map(([key, value]) => [
					key,
					typeof value === 'function' ? () => called.push(key) : value,
				]),
			);
		const trial = sheetTrial(
			{
				note: parseCharacter(note),
				layout: parseLayout(JSON.stringify(EMBERFALL_LAYOUT)),
				posture,
				context: () => ({ onChange: () => called.push('onChange'), resource: () => (called.push('resource'), '') }),
			},
			'spells',
		);
		trial.stoppedBy({ records: {} }, { records: {} });
		expect(called).toEqual([]);
	});

	/*
	 * A list sorted by a value the change moves: what is out of order on the copy
	 * is the same entry, whose `?` is its own and no fault of the change.
	 */
	const FORMULAS = [
		{ key: 'Worth', type: 'computed', formula: 'Rank * armor_class' },
		{ key: 'Share', type: 'computed', formula: '12 / (Rank - 1)' },
		{ key: 'Left', type: 'computed', formula: '12 / (armor_class * Rank - 50)' },
	];
	const RANKED = [{ key: 'Rank', type: 'number' }, ...FORMULAS];

	/** What each change stops where `list` is sorted by a value it moves, and the order the copy came to. */
	function sortedBy(list: Loose, body: string, names: string): (change: string) => { stopped: readonly string[]; order: string } {
		const layout = JSON.parse(JSON.stringify(EMBERFALL_LAYOUT)) as Loose & { components: Loose[] };
		layout.components.push({ ...list, id: 'ranked', label: 'Ranked', position: { col: 1, row: 20, width: 12, height: 6 } });
		const trial = sheetTrial(
			{
				note: parseCharacter(character(`\n## Ranked\n${body}\n## Spells\n`)),
				layout: parseLayout(JSON.stringify(layout)),
				posture: new ReaderPosture(),
				context: ({ config }) => ({
					onChange: () => undefined,
					...(config.id === 'ranked' ? { sortKeys: [{ by: 'Worth', dir: 'desc' as const }], onSort: () => undefined } : {}),
				}),
			},
			'spells',
		);
		const of = (cell: string) => ({ records: { 0: { name: 'A', fields: { Modifiers: cell }, body: '', error: null } } });
		return (change) => {
			drawn.length = 0;
			const stopped = trial.stoppedBy(of(change), of(''));
			const list = drawn[0]?.grid.querySelector('[data-sheetsmith-component="ranked"]');
			return { stopped, order: Array.from(list?.querySelectorAll<HTMLInputElement>(names) ?? [])
					.map((el) => el.value ?? el.textContent)
					.join() };
		};
	}

	it.each([
		[
			'Record set',
			{ type: 'record-set', fields: RANKED },
			['Ash 1', 'Elm 2', 'Fir 3'].map((one) => `\n### ${one.slice(0, 3)}\n\n\`\`\`sheet\nRank: ${one.slice(4)}\n\`\`\`\n`).join(''),
			'input.sheetsmith-record-name-input',
		],
		[
			'Table',
			{ type: 'table', columns: FORMULAS, rows: ['Ash 1', 'Elm 2', 'Fir 3'].map((one) => ({ label: one.slice(0, 3), values: { Rank: one.slice(4) } })) },
			'',
			'tbody th',
		],
	] as const)('follows a ? by its entry where the change turns a sorted %s round', (_what, list, body, names) => {
		const tried = sortedBy(list, body, names);
		const turned = tried('armor_class += -30');
		expect(turned).toEqual({ stopped: [], order: 'Ash,Elm,Fir' });
		// One that breaks another entry is still seen: Elm divides by 25 * 2 - 50.
		expect(tried('armor_class += 15')).toEqual({ stopped: ['Ranked'], order: 'Fir,Elm,Ash' });
	});

	it('names no value for a ? the record brings itself', () => {
		const layout = JSON.parse(JSON.stringify(EMBERFALL_LAYOUT)) as Loose & { components: (Loose & { id: string; fields: Loose[] })[] };
		layout.components.find(({ id }) => id === 'spells')?.fields.push({ key: 'Worth', type: 'computed', formula: 'Nothing + 1' });
		const trial = trialOf(parseLayout(JSON.stringify(layout)), character('\n## Spells\n'), 'spells');
		const of = (cell: string) => ({
			records: { 0: { name: 'A', fields: { Active: 'yes', Modifiers: cell }, body: '', error: null } },
		});
		expect(trial.stoppedBy(of('armor_class += 1'), of(''))).toEqual([]);
		expect(trial.stoppedBy(of('armor_class += armor_class'), of(''))).toEqual(['Armor class']);
	});
});
