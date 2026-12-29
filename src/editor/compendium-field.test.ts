// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import {
	EMBERFALL_FILES,
	EMBERFALL_LAYOUT,
	EMBERFALL_SYSTEM,
} from '../test/compendium-example';
import { COMPENDIUM_FOLDER, countReads, EMBERFALL_PATH, settled, writeCompendium } from '../test/emberfall-vault';
import { choose, control, fixture, Harness, has, open, settle, undo } from '../test/layout-editor-pane';
import { Layout, parseLayout } from '../parse/layout';

/*
 * The layout editor's compendium settings, driven through the pane
 * (`docs/features/compendium.md`, **Config fields** and **Q8**): what is drawn
 * and when, what each control writes, and that every fault is said and clears
 * nothing.
 */

type Loose = Record<string, unknown>;

let harness: Harness;

/** The example layout, changed by `edit`. */
function emberfall(edit: (layout: Layout, spells: Loose & { fields: Loose[] }) => void = () => undefined): Layout {
	const layout = parseLayout(JSON.stringify(EMBERFALL_LAYOUT));
	const spells = layout.components.find(({ id }) => id === 'spells') as unknown as Loose & { fields: Loose[] };
	edit(layout, spells);
	return layout;
}

/** The field of the example's Spells list with this key. */
function fieldOf(list: { fields: Loose[] }, key: string): Loose {
	const found = list.fields.find((field) => field.key === key);
	if (found === undefined) throw new Error(`no field "${key}"`);
	return found;
}

async function opened(
	layout: Layout,
	files: Readonly<Record<string, unknown>> = EMBERFALL_FILES,
	/** The component whose form is shown, or the layout's own settings. */
	form?: string,
): Promise<{ reads: readonly string[] }> {
	let reads: readonly string[] = [];
	harness = await open(layout, async (app) => {
		await writeCompendium(app, files);
		reads = countReads(app);
	});
	if (form !== undefined) control(harness, `edit-${form}`).click();
	await settled();
	return { reads };
}

const text = (): string => harness.container.textContent ?? '';

const options = (token: string): string[] =>
	Array.from(control<HTMLSelectElement>(harness, token).options).map((option) => option.text);

/** The stored bytes, which a report must never change. */
async function unchanged(layout: Layout): Promise<void> {
	expect(await harness.stored()).toEqual(layout);
}

describe('the layout section', () => {
	it('offers each system in the folder, and writes the one chosen', async () => {
		await opened(fixture());
		expect(options('compendium-system')).toEqual(['None', 'Emberfall']);
		expect(has(harness, 'compendium-names')).toBe(false);

		choose(control(harness, 'compendium-system'), 'emberfall');
		await settle(harness.pane);
		expect((await harness.stored()).compendium).toEqual({ system: 'emberfall' });
		expect(has(harness, 'compendium-names')).toBe(true);

		choose(control(harness, 'compendium-system'), '');
		await settle(harness.pane);
		expect(await harness.stored()).not.toHaveProperty('compendium');
	});

	it('reads each system.json for a layout that names none, and nothing else', async () => {
		const { reads } = await opened(fixture());
		expect(reads).toEqual(['Emberfall/system.json']);
		control(harness, 'edit-armour').click();
		await settled();
		expect(reads).toEqual(['Emberfall/system.json']);
	});

	it('says where a compendium goes while there is none', async () => {
		harness = await open(fixture());
		await settled();
		expect(text()).toContain(`No compendium is in "${COMPENDIUM_FOLDER}" yet.`);
	});

	it('names a folder that is not a compendium', async () => {
		const { 'system.json': _, ...books } = EMBERFALL_FILES;
		await opened(fixture(), books);
		expect(text()).toContain('Emberfall: It has no system.sheetbook or system.json, so it is not a compendium.');
	});

	it('says nothing of a copy of a game, and still says what else is wrong', async () => {
		harness = await open(fixture(), async (app) => {
			await writeCompendium(app, EMBERFALL_FILES);
			for (const [name, value] of [['Emberfall 1', EMBERFALL_SYSTEM], ['Emberfall at sea', EMBERFALL_SYSTEM], ['Bad', '{']] as const) {
				await app.vault.createFolder(`${COMPENDIUM_FOLDER}/${name}`);
				await app.vault.create(`${COMPENDIUM_FOLDER}/${name}/system.sheetbook`, JSON.stringify(value));
			}
		});
		await settled();
		expect(options('compendium-system')).toEqual(['None', 'Emberfall']);
		expect(text()).not.toContain('Emberfall 1');
		expect(text()).toContain('so the folder Emberfall at sea is left out');
		expect(text()).toContain('Bad/system.sheetbook: ');
	});

	it('keeps a system that is not there, marked, and says how to put it back', async () => {
		const layout = emberfall((one) => (one.compendium = { ...one.compendium, system: 'other' }));
		await opened(layout);
		const menu = control<HTMLSelectElement>(harness, 'compendium-system');
		expect(menu.value).toBe('other');
		expect(menu.selectedOptions[0]?.text).toBe('other (not found)');
		expect(text()).toContain(
			'No compendium called "other" is in "Sheetsmith compendiums". Put its folder back, or choose another.',
		);
		await unchanged(layout);
	});

	it('follows the folder without a rebuild', async () => {
		const layout = emberfall();
		await opened(layout);
		const menu = control<HTMLSelectElement>(harness, 'compendium-system');
		expect(text()).not.toContain('No compendium called');
		const file = harness.app.vault.getFileByPath(`${EMBERFALL_PATH}/system.json`);
		if (file === null) throw new Error('no system');
		await harness.app.vault.delete(file);
		harness.plugin.compendiums.changed(`${EMBERFALL_PATH}/system.json`);
		await settled();
		expect(control(harness, 'compendium-system')).toBe(menu);
		expect(text()).toContain('No compendium called "emberfall"');
	});
});

describe('the names', () => {
	const area = (): HTMLTextAreaElement => control(harness, 'compendium-names');
	const write = async (value: string): Promise<void> => {
		area().value = value;
		area().dispatchEvent(new Event('change'));
		await settle(harness.pane);
	};

	it('are lines, and written back as pairs', async () => {
		await opened(emberfall());
		expect(area().value).toBe('armor = armor_class\nmight = abilities.MIG');
		await write('armor = armor_class\nmight = abilities.MIG\nstats.grace=abilities.MIG');
		expect((await harness.stored()).compendium?.names).toEqual({
			armor: 'armor_class',
			might: 'abilities.MIG',
			'stats.grace': 'abilities.MIG',
		});
		await write('');
		expect((await harness.stored()).compendium).toEqual({ system: 'emberfall' });
	});

	it('are read back when the pane lets go of them with no change event', async () => {
		await opened(emberfall());
		area().value = 'armor = armor_class';
		await settle(harness.pane);
		expect((await harness.stored()).compendium?.names).toEqual({ armor: 'armor_class' });
	});

	it('say what is wrong with a line, and leave it to be fixed', async () => {
		await opened(emberfall());
		await write('armor = armor_class\narmor = abilities.MIG\nmight\nluck = 5');
		expect(text()).toContain('"armor" is already matched above, so this line is not used.');
		expect(text()).toContain("Write the compendium's name, an equals sign, then this layout's.");
		expect(text()).toContain('Each side is one name a formula could read');
		expect(area().value).toContain('armor = abilities.MIG');
		expect((await harness.stored()).compendium?.names).toMatchObject({ armor: 'armor_class' });
	});

	it('report a name the compendium uses and this layout has no value for', async () => {
		const layout = emberfall((one) => (one.compendium = { system: 'emberfall', names: { might: 'abilities.MIG' } }));
		await opened(layout);
		expect(text()).toContain(
			'Emberfall\'s modifiers use "armor", which this layout has no value for. Match it to one under Names.',
		);
		expect(text()).not.toContain('use "might"');
		await unchanged(layout);
		await write('armor = armor_class\nmight = abilities.MIG');
		expect(text()).not.toContain('has no value for');
	});

	it('count only the kinds this layout picks', async () => {
		// Only a knack reads `might`, and this layout picks spells alone.
		const layout = emberfall((one) => {
			one.compendium = { system: 'emberfall', names: { armor: 'armor_class' } };
			one.components = one.components.filter(({ id }) => id !== 'knacks');
		});
		await opened(layout);
		expect(text()).not.toContain('has no value for');
	});

	it.each([
		['a list', ['armor']],
		['a value that is no name', { armor: 5 }],
	])('hold %s without changing it', async (_name, names) => {
		const layout = emberfall((one) => (one.compendium = { system: 'emberfall', names }));
		await opened(layout);
		expect(harness.container.querySelectorAll('.sheetsmith-field-problem').length).toBeGreaterThan(0);
		await harness.redraw();
		await settle(harness.pane);
		await unchanged(layout);
	});
});

describe('a list that picks', () => {
	const FIELD = 'spells-col-Casting time-from';

	it('has none of the fields where the layout names no system and the list no kind', async () => {
		const layout = emberfall((one, spells) => {
			delete one.compendium;
			delete spells.compendiumKind;
			delete spells.compendiumBody;
			for (const field of spells.fields) {
				delete field.from;
				delete field.whileOn;
			}
		});
		const { reads } = await opened(layout, EMBERFALL_FILES, 'spells');
		for (const token of ['cfg-spells-compendiumKind', 'cfg-spells-compendiumBody', FIELD, 'spells-col-Active-whileon']) {
			expect(has(harness, token)).toBe(false);
		}
		// The pane opened on the Layout panel, which lists the systems.
		expect(reads).toEqual(['Emberfall/system.json']);
	});

	it('offers a kind first, and the rest once it has one', async () => {
		const layout = emberfall((_one, spells) => {
			delete spells.compendiumKind;
			delete spells.compendiumBody;
			for (const field of spells.fields) {
				delete field.from;
				delete field.whileOn;
			}
		});
		await opened(layout, EMBERFALL_FILES, 'spells');
		expect(options('cfg-spells-compendiumKind')).toEqual(['None', 'Spell', 'Knack']);
		expect(has(harness, 'cfg-spells-compendiumBody')).toBe(false);
		expect(has(harness, FIELD)).toBe(false);

		choose(control(harness, 'cfg-spells-compendiumKind'), 'spell');
		await settle(harness.pane);
		await settled();
		expect((await harness.stored()).components.find(({ id }) => id === 'spells')).toMatchObject({
			compendiumKind: 'spell',
		});
		expect(options(FIELD)).toEqual(['None', 'Level', 'Casting time', 'Range', 'Paths', 'Text', 'Stronger casts']);
		expect(has(harness, 'cfg-spells-compendiumBody')).toBe(true);
		expect(has(harness, 'spells-col-Active-whileon')).toBe(true);
		expect(control(harness, 'spells-col-Active-whileon').title).toBe(
			'A picked modifier that says "while on" applies only while this is on. Ticking it here clears it on any other field.',
		);
		expect(has(harness, 'spells-col-Range-whileon')).toBe(false);
		expect(has(harness, 'spells-col-Modifiers-from')).toBe(false);
	});

	it('writes what fills a field, and shows it on a real entry', async () => {
		await opened(emberfall(), EMBERFALL_FILES, 'spells');
		expect(text()).toContain('Cinder lash: 0 becomes Spark.');
		choose(control(harness, FIELD), 'range');
		await settle(harness.pane);
		const spells = (await harness.stored()).components.find(({ id }) => id === 'spells') as unknown as { fields: Loose[] };
		expect(fieldOf(spells, 'Casting time').from).toBe('range');
		choose(control(harness, FIELD), '');
		await settle(harness.pane);
		const after = (await harness.stored()).components.find(({ id }) => id === 'spells') as unknown as { fields: Loose[] };
		expect(fieldOf(after, 'Casting time')).not.toHaveProperty('from');
	});

	it('takes the switch off one field as it is ticked on another', async () => {
		const layout = emberfall((_one, spells) => spells.fields.push({ key: 'Raised', type: 'toggle' }));
		await opened(layout, EMBERFALL_FILES, 'spells');
		const box = control<HTMLInputElement>(harness, 'spells-col-Raised-whileon');
		box.checked = true;
		box.dispatchEvent(new Event('change'));
		await settle(harness.pane);
		const spells = (await harness.stored()).components.find(({ id }) => id === 'spells') as unknown as { fields: Loose[] };
		expect(fieldOf(spells, 'Raised').whileOn).toBe(true);
		expect(fieldOf(spells, 'Active')).not.toHaveProperty('whileOn');
	});

	it('writes a record\'s text on leaving the field, and when the pane lets go of it', async () => {
		await opened(emberfall(), EMBERFALL_FILES, 'spells');
		const body = async () =>
			((await harness.stored()).components.find(({ id }) => id === 'spells') as unknown as Loose).compendiumBody;
		const area = (): HTMLTextAreaElement => control(harness, 'cfg-spells-compendiumBody');
		area().value = '{text}\n';
		area().dispatchEvent(new Event('change'));
		await settle(harness.pane);
		expect(await body()).toBe('{text}\n');
		area().value = '{paths}';
		await settle(harness.pane);
		expect(await body()).toBe('{paths}');
		area().value = '  ';
		area().dispatchEvent(new Event('change'));
		await settle(harness.pane);
		expect(await body()).toBeUndefined();
	});
});

/*
 * What choosing a kind fills (`docs/features/compendium-editor-layout.md`, **The
 * layout: choosing a kind fills the fields**). Which field takes which is
 * `compendium-match.test.ts`'s.
 */
describe('choosing a kind', () => {
	const KIND = 'cfg-spells-compendiumKind';

	/** Spells with these fields, and no kind or what is given. */
	const listing = (fields: Loose[], compendiumKind?: string): Layout =>
		emberfall((_layout, spells) => {
			delete spells.compendiumBody;
			if (compendiumKind === undefined) delete spells.compendiumKind;
			else spells.compendiumKind = compendiumKind;
			spells.fields = fields;
		});
	const stored = async (): Promise<Loose & { fields: Loose[] }> =>
		(await harness.stored()).components.find(({ id }) => id === 'spells') as unknown as Loose & { fields: Loose[] };
	const pick = async (kind: string): Promise<void> => {
		choose(control(harness, KIND), kind);
		await settle(harness.pane);
		await settled();
	};
	/** The report under the menu, a line each. */
	const unmatched = (): string[] => {
		const report = control(harness, KIND).closest('.setting-item')?.nextElementSibling;
		expect(report?.getAttribute('role')).toBe('status');
		return Array.from(report?.children ?? []).map((line) => line.textContent ?? '');
	};

	it('fills the fields that match in the write that stores it, and one undo takes all of it back', async () => {
		await opened(listing([{ key: 'Level', type: 'level' }, { key: 'Range', type: 'text' }]), EMBERFALL_FILES, 'spells');
		const before = await harness.raw();
		await pick('spell');
		expect(await stored()).toMatchObject({
			compendiumKind: 'spell',
			fields: [{ key: 'Level', type: 'level', from: 'level' }, { key: 'Range', type: 'text', from: 'range' }],
		});
		expect(control<HTMLSelectElement>(harness, 'spells-col-Range-from').value).toBe('range');
		await undo(harness);
		expect(await harness.raw()).toBe(before);
	});

	it('never changes what is set: on a kind, on another, and on None', async () => {
		await opened(listing([{ key: 'Level', type: 'number', from: 'gone' }, { key: 'Rank', type: 'number' }]), EMBERFALL_FILES, 'spells');
		await pick('spell');
		expect((await stored()).fields).toEqual([{ key: 'Level', type: 'number', from: 'gone' }, { key: 'Rank', type: 'number' }]);
		expect(text()).toContain('Spell has no field called "gone", so Level stays blank.');
		await pick('knack');
		const filled = [{ key: 'Level', type: 'number', from: 'gone' }, { key: 'Rank', type: 'number', from: 'rank' }];
		expect((await stored()).fields).toEqual(filled);
		await pick('spell');
		expect((await stored()).fields).toEqual(filled);
		await pick('');
		expect(await stored()).not.toHaveProperty('compendiumKind');
		expect((await stored()).fields).toEqual(filled);
	});

	it('says what was not matched, until it is filled by hand', async () => {
		await opened(
			listing([
				{ key: 'Level', type: 'level' },
				{ key: 'Casting time', type: 'text' },
				{ key: 'Range', type: 'number' },
				{ key: 'Prepared', type: 'toggle' },
				{ key: 'Notes', type: 'text' },
			]),
			EMBERFALL_FILES,
			'spells',
		);
		expect(unmatched()).toEqual([]);
		await pick('spell');
		const range = 'Range is not filled, since Spell holds text there and this field is a number.';
		expect(unmatched()).toEqual(['Not filled: Prepared and Notes. Spell also has Paths, which no field here takes.', range]);
		expect(harness.container.querySelectorAll('.sheetsmith-field-problem')).toHaveLength(0);

		choose(control(harness, 'spells-col-Notes-from'), 'paths');
		await settle(harness.pane);
		await settled();
		expect(unmatched()).toEqual(['Not filled: Prepared.', range]);
		choose(control(harness, 'spells-col-Range-from'), 'range');
		await settle(harness.pane);
		await settled();
		expect(unmatched()).toEqual(['Not filled: Prepared.']);
		await pick('');
		expect(unmatched()).toEqual([]);
	});

	it('calls a field by its new name as soon as it has one', async () => {
		await opened(listing([{ key: 'Prepared', type: 'toggle' }], 'knack'), EMBERFALL_FILES, 'spells');
		expect(unmatched()).toEqual(['Not filled: Prepared. Knack also has Rank, which no field here takes.']);
		const name = control<HTMLInputElement>(harness, 'spells-col-Prepared-name');
		name.value = 'Ready';
		name.dispatchEvent(new Event('change', { bubbles: true }));
		expect(unmatched()).toEqual(['Not filled: Ready. Knack also has Rank, which no field here takes.']);
	});

	/** The sentences the menu is described by, or null where it is by none. */
	const described = (): string | null => {
		const id = control(harness, KIND).getAttribute('aria-describedby');
		if (id === null) return null;
		const report = harness.container.querySelector(`#${id}`);
		if (report === null) throw new Error(`the menu names "${id}", which is not there`);
		return report.textContent;
	};

	it('is heard with the menu, which has the focus again, while there is something to say', async () => {
		await opened(listing([{ key: 'Rank', type: 'number' }, { key: 'Prepared', type: 'toggle' }]), EMBERFALL_FILES, 'spells');
		expect(described()).toBeNull();
		control(harness, KIND).focus();
		await pick('knack');
		expect(document.activeElement).toBe(control(harness, KIND));
		expect(described()).toBe('Not filled: Prepared.');

		// The kind goes from the file under the open form: an error, and nothing to compare.
		const file = harness.app.vault.getFileByPath(`${EMBERFALL_PATH}/system.json`);
		if (file === null) throw new Error('no system');
		const whole = await harness.app.vault.read(file);
		const write = async (value: string): Promise<void> => {
			await harness.app.vault.modify(file, value);
			harness.plugin.compendiums.changed(`${EMBERFALL_PATH}/system.json`);
			await settled();
		};
		const spellOnly = { ...EMBERFALL_SYSTEM, kinds: EMBERFALL_SYSTEM.kinds.filter(({ id }) => id !== 'knack') };
		await write(JSON.stringify(spellOnly));
		expect(text()).toContain('Emberfall has no kind called "knack". Choose one it has.');
		expect(described()).toBeNull();
		await write(whole);
		expect(text()).not.toContain('has no kind called');
		expect(described()).toBe('Not filled: Prepared.');
	});

	it('is described by nothing once all of it is matched', async () => {
		await opened(listing([{ key: 'Rank', type: 'number' }]), EMBERFALL_FILES, 'spells');
		await pick('knack');
		expect(unmatched()).toEqual([]);
		expect(described()).toBeNull();
	});

	it('is nothing at all over the example, which is a finished list', async () => {
		await opened(emberfall(), EMBERFALL_FILES, 'spells');
		expect(options(KIND)).toContain('Spell');
		expect(unmatched()).toEqual([]);
		expect(described()).toBeNull();
	});

	it('follows the text of a picked record, however it is read back', async () => {
		await opened(emberfall(), EMBERFALL_FILES, 'spells');
		const area = control<HTMLTextAreaElement>(harness, 'cfg-spells-compendiumBody');
		const paths = 'Spell also has Paths, which no field here takes.';
		area.value = '{text}';
		area.dispatchEvent(new Event('change', { bubbles: true }));
		expect(unmatched()).toEqual([paths]);
		expect(described()).toBe(paths);
		area.value = '{text} {paths}';
		area.dispatchEvent(new Event('change', { bubbles: true }));
		expect(unmatched()).toEqual([]);
		expect(described()).toBeNull();
		// Read back by the pane, with no event from the field and no rebuild.
		area.value = '';
		harness.pane.flush();
		expect(control(harness, 'cfg-spells-compendiumBody')).toBe(area);
		expect(unmatched()).toEqual([paths]);
		expect(described()).toBe(paths);
	});

	it('says where to fill a field added later, until it is filled there', async () => {
		await opened(emberfall((_layout, spells) => spells.fields.push({ key: 'Paths', type: 'text' })), EMBERFALL_FILES, 'spells');
		expect(unmatched()).toEqual(['Paths can be filled from Spell, under "Filled from".']);
		choose(control(harness, 'spells-col-Paths-from'), 'paths');
		await settle(harness.pane);
		await settled();
		expect(unmatched()).toEqual([]);
	});

	it('is left alone by an edit that changes none of it', async () => {
		await opened(listing([{ key: 'Prepared', type: 'toggle' }, { key: 'Uses', type: 'number' }], 'knack'), EMBERFALL_FILES, 'spells');
		const report = control(harness, KIND).closest('.setting-item')?.nextElementSibling;
		if (report == null) throw new Error('no report');
		const lines = Array.from(report.children);
		expect(lines).not.toHaveLength(0);
		for (const [token, value] of [['cfg-spells-recordName', 'Charm'], ['cfg-spells-compendiumBody', '{text}'], ['spells-col-Uses-min', '1']] as const) {
			const field = control<HTMLInputElement>(harness, token);
			field.value = value;
			field.dispatchEvent(new Event('change', { bubbles: true }));
			// The same elements, so a live region has nothing to say.
			expect(report.isConnected, token).toBe(true);
			expect(Array.from(report.children), token).toEqual(lines);
			expect(report.firstElementChild, token).toBe(lines[0]);
		}
		await settle(harness.pane);
		expect(await stored()).toMatchObject({ recordName: 'Charm', compendiumBody: '{text}' });
	});

	it('is what fills: opening a layout with fields that would match writes nothing', async () => {
		const layout = listing([{ key: 'Level', type: 'level' }, { key: 'Range', type: 'text' }], 'spell');
		await opened(layout, EMBERFALL_FILES, 'spells');
		const before = await harness.raw();
		expect(unmatched()).toEqual([
			'Level and Range can be filled from Spell, under "Filled from".',
			'Spell also has Casting time and Paths, which no field here takes.',
		]);
		await harness.redraw();
		await settle(harness.pane);
		await settled();
		expect(await harness.raw()).toBe(before);
		await unchanged(layout);
	});
});

describe('what is missing', () => {
	const without = (kind: string, field: string): Readonly<Record<string, unknown>> => ({
		...EMBERFALL_FILES,
		'system.json': {
			...EMBERFALL_SYSTEM,
			kinds: EMBERFALL_SYSTEM.kinds.map((one) =>
				one.id === kind ? { ...one, fields: one.fields.filter(({ id }) => id !== field) } : one,
			),
		},
	});

	it.each<[string, (layout: Layout, spells: Loose & { fields: Loose[] }) => void, Readonly<Record<string, unknown>>, string]>([
		[
			'the system',
			(layout) => (layout.compendium = { ...layout.compendium, system: 'other' }),
			EMBERFALL_FILES,
			'No compendium called "other" is in "Sheetsmith compendiums". Put its folder back, or choose another.',
		],
		[
			'the kind',
			(_layout, spells) => (spells.compendiumKind = 'charm'),
			EMBERFALL_FILES,
			'Emberfall has no kind called "charm". Choose one it has.',
		],
		[
			'a mapped field',
			() => undefined,
			without('spell', 'casting'),
			'Spell has no field called "casting", so Casting time stays blank. Choose another, or clear it.',
		],
		[
			'a template field',
			() => undefined,
			without('spell', 'stronger'),
			'This text names "{stronger}", which Spell does not have, so that line is never written. Correct the name, or take the line out.',
		],
		[
			'one switch of two',
			(_layout, spells) => spells.fields.push({ key: 'Raised', type: 'toggle', whileOn: true }),
			EMBERFALL_FILES,
			'Active and Raised both turn picked modifiers on. Only Active is used, so untick Raised.',
		],
		[
			'a switch that is a toggle',
			(_layout, spells) => (fieldOf(spells, 'Active').type = 'number'),
			EMBERFALL_FILES,
			'Active turns picked modifiers on, but it is not a toggle. Make it one again, or tick another field.',
		],
		[
			'a switch a formula can read',
			(_layout, spells) => (fieldOf(spells, 'Active').key = 'In use'),
			EMBERFALL_FILES,
			'No formula can read "In use", so a picked modifier that applies while on is left out.',
		],
		[
			'the system\'s name, while the list still names a kind',
			(layout) => delete layout.compendium,
			EMBERFALL_FILES,
			'This layout names no compendium, so "From compendium" is not drawn. Choose one under Layout, or clear this.',
		],
		[
			'a modifier field',
			(_layout, spells) => (spells.fields = spells.fields.filter(({ key }) => key !== 'Modifiers')),
			EMBERFALL_FILES,
			'1 spell carries modifiers, and this list has no modifier field.',
		],
		[
			'a switch',
			(_layout, spells) => delete fieldOf(spells, 'Active').whileOn,
			EMBERFALL_FILES,
			'1 spell carries modifiers that apply while on, and this list has no field that turns them on. Add a toggle and tick "Turns picked modifiers on" to keep them.',
		],
	])('%s is said and clears nothing', async (_name, edit, files, said) => {
		const layout = emberfall(edit);
		await opened(layout, files, 'spells');
		expect(text()).toContain(said);
		await harness.redraw();
		await settled();
		expect(text()).toContain(said);
		await unchanged(layout);
	});

	it('says none of it over the example as it stands', async () => {
		await opened(emberfall(), EMBERFALL_FILES, 'spells');
		expect(harness.container.querySelectorAll('.sheetsmith-field-error, .sheetsmith-field-problem')).toHaveLength(0);
	});

	it('lets a kind be cleared where the layout names no system, and the fields go with it', async () => {
		await opened(emberfall((layout) => delete layout.compendium), EMBERFALL_FILES, 'spells');
		expect(has(harness, 'spells-col-Active-whileon')).toBe(true);
		choose(control(harness, 'cfg-spells-compendiumKind'), '');
		await settle(harness.pane);
		expect((await harness.stored()).components.find(({ id }) => id === 'spells')).not.toHaveProperty('compendiumKind');
		expect(has(harness, 'cfg-spells-compendiumKind')).toBe(false);
		expect(has(harness, 'spells-col-Active-whileon')).toBe(false);
	});
});

describe('changing the switch in the pane', () => {
	beforeEach(async () => opened(emberfall(), EMBERFALL_FILES, 'spells'));

	const pressed = async (label: string): Promise<void> => {
		const button = Array.from(document.querySelectorAll<HTMLButtonElement>('.modal button')).find(
			(one) => one.textContent === label,
		);
		if (button === undefined) throw new Error(`no button "${label}"`);
		button.click();
		await settle(harness.pane);
	};

	it('asks, and Cancel leaves the file and the key as they were', async () => {
		const before = await harness.raw();
		const key = control<HTMLInputElement>(harness, 'spells-col-3-key');
		key.value = 'Is raised';
		key.dispatchEvent(new Event('change'));
		await settle(harness.pane);
		await pressed('Cancel');
		expect(await harness.raw()).toBe(before);
		expect(control<HTMLInputElement>(harness, 'spells-col-3-key').value).toBe('Active');
	});

	it('renames on the button, as one step back', async () => {
		const key = control<HTMLInputElement>(harness, 'spells-col-3-key');
		key.value = 'Is raised';
		key.dispatchEvent(new Event('change'));
		await pressed('Rename');
		const spells = (await harness.stored()).components.find(({ id }) => id === 'spells') as unknown as { fields: Loose[] };
		expect(fieldOf(spells, 'Is raised').whileOn).toBe(true);
	});

	it('does not ask before a name a modifier can read', async () => {
		const key = control<HTMLInputElement>(harness, 'spells-col-3-key');
		key.value = 'Raised';
		key.dispatchEvent(new Event('change'));
		await settle(harness.pane);
		expect(document.querySelector('.modal')).toBeNull();
		const spells = (await harness.stored()).components.find(({ id }) => id === 'spells') as unknown as { fields: Loose[] };
		expect(fieldOf(spells, 'Raised').whileOn).toBe(true);
	});
});

/*
 * The two ways into the compendium editor (`docs/features/compendium-entry-editor.md`,
 * **Q3**). What the pane asks for is caught here; that a tab opens on it is
 * `layout-editor-view.test.ts`'s.
 */
describe('the ways into the compendium editor', () => {
	/** What the pane asks to open from now on. */
	function asked(): unknown[] {
		const targets: unknown[] = [];
		harness.pane.openCompendium = (target) => void targets.push(target);
		return targets;
	}

	const button = (token: string): HTMLButtonElement => control<HTMLButtonElement>(harness, token);

	it('opens the layout\'s game, and changes nothing in the layout', async () => {
		const layout = emberfall();
		await opened(layout);
		const targets = asked();
		expect(button('compendium-edit').textContent).toBe('Edit compendium');
		button('compendium-edit').click();
		expect(targets).toEqual([{ game: 'emberfall' }]);
		await unchanged(layout);
	});

	it('opens the editor where it was left, for a layout that names no game yet', async () => {
		await opened(fixture());
		const targets = asked();
		expect(button('compendium-edit').textContent).toBe('Edit compendium');
		button('compendium-edit').click();
		expect(targets).toEqual([null]);
	});

	it('offers a new game where the folder holds none, and the game once it is there', async () => {
		harness = await open(fixture());
		await settled();
		const targets = asked();
		expect(button('compendium-edit').textContent).toBe('New game');
		button('compendium-edit').click();
		expect(targets).toEqual([{ game: null }]);
		await writeCompendium(harness.app);
		harness.plugin.compendiums.changed(`${EMBERFALL_PATH}/system.json`);
		await settled();
		expect(button('compendium-edit').textContent).toBe('Edit compendium');
	});

	it('offers neither for a game that is not there, whose folder may still be on its way', async () => {
		await opened(emberfall((one) => (one.compendium = { ...one.compendium, system: 'other' })));
		expect(button('compendium-edit').hidden).toBe(true);
	});

	it('opens the kind a list picks', async () => {
		const layout = emberfall();
		await opened(layout, EMBERFALL_FILES, 'spells');
		const targets = asked();
		expect(button('cfg-spells-compendiumKind-edit').textContent).toBe('Edit this kind');
		button('cfg-spells-compendiumKind-edit').click();
		expect(targets).toEqual([{ game: 'emberfall', kind: 'spell' }]);
		await unchanged(layout);
	});

	it('offers no kind where none is chosen, or the game has it no longer', async () => {
		await opened(emberfall((_layout, spells) => delete spells.compendiumKind), EMBERFALL_FILES, 'spells');
		expect(button('cfg-spells-compendiumKind-edit').hidden).toBe(true);
		await opened(emberfall((_layout, spells) => (spells.compendiumKind = 'rite')), EMBERFALL_FILES, 'spells');
		expect(button('cfg-spells-compendiumKind-edit').hidden).toBe(true);
	});
});
