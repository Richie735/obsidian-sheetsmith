// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { EMBERFALL_FILES, EMBERFALL_LAYOUT } from '../test/compendium-example';
import { COMPENDIUM_FOLDER, countReads, EMBERFALL_PATH, settled, writeCompendium } from '../test/emberfall-vault';
import { choose, control, fixture, Harness, has, open, settle } from '../test/layout-editor-pane';
import { Layout, parseLayout } from '../parse/layout';

/*
 * The layout editor's compendium settings, driven through the pane
 * (`docs/features/compendium.md`, **Config fields** and **Q8**): what is drawn
 * and when, what each control writes, and that every fault is said and clears
 * nothing.
 */

let harness: Harness;

/** The example layout, changed by `edit`. */
function emberfall(edit: (layout: Layout) => void = () => undefined): Layout {
	const layout = parseLayout(JSON.stringify(EMBERFALL_LAYOUT));
	edit(layout);
	return layout;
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
		expect(text()).toContain('Emberfall: It has no system.json, so it is not a compendium.');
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
});
