// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EMBERFALL_FILES, MY_TABLE } from '../test/compendium-example';
import { EditorTab, modifierButton, modifierSaid, openEditorTab, removeModifier, undo } from '../test/compendium-editor-tab';
import { changes, LANTERN_MINE, line, ward } from '../test/compendium-modifiers';
import { settled } from '../test/emberfall-vault';
import { gameWith, variablesTab } from '../test/compendium-variables';
import { Notice } from '../test/obsidian-stub';

type Loose = Record<string, unknown>;

const MINE = 'homebrew/my-table.json';

/** The user's Salt oath, holding these modifiers. Lantern ward and its revision use `armor` and *ward*. */
async function oath(modifiers: readonly unknown[]): Promise<EditorTab> {
	const tab = await openEditorTab({
		files: {
			...EMBERFALL_FILES,
			[MINE]: { ...MY_TABLE, entries: [{ id: 'salt-oath', kind: 'knack', name: 'Salt oath', fields: { rank: 2 }, modifiers }] },
		},
	});
	await tab.open({ entry: 'my-table/salt-oath' });
	return tab;
}

const saved = async (tab: EditorTab): Promise<unknown> =>
	(JSON.parse(await tab.text(MINE)) as { entries: Loose[] }).entries[0]?.modifiers;

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('a modifier\'s fields', () => {
	it('say whose names they are', async () => {
		const tab = await oath([]);
		expect(tab.page().textContent).toContain("Use the game's variables. Each layout matches them to its own values under Compendium, Names, in the layout editor.");
	});

	it('write one change', async () => {
		const tab = await oath([]);
		await tab.press('Add modifier');
		expect(document.activeElement).toBe(changes(tab));
		expect(changes(tab).textContent).toBe('Choose a variable');
		tab.type('modifier-0-target', 'armor');
		tab.type('modifier-0-amount', 'might + 1');
		tab.type('modifier-0-bonusType', 'ward');
		tab.type('modifier-0-when', 'might > 3');
		tab.type('modifier-0-applies', 'while on');
		expect(line(tab, 'modifier-0-applies', 'hint')).toBe('Only while the record is switched on. The layout says which field does that.');
		const shown = tab.page().querySelector('.sheetsmith-compendium-editor-modifier code')?.textContent;
		await tab.press('Save');
		expect(await saved(tab)).toEqual([{ change: shown, applies: 'while on' }]);
		expect(shown).toBe('armor += might + 1 as ward when might > 3');
	});

	it.each([['override', 'armor = 2'], ['add', 'armor += 2']])('write how: %s', async (operator, change) => {
		const tab = await oath([{ change: 'armor >= 2', applies: 'always' }]);
		modifierButton(tab, 0, 'turn').click();
		expect(Array.from(tab.control('modifier-0-operator').querySelectorAll('option')).map((one) => one.textContent)).toEqual([
			'Adds to',
			'Sets',
			'At least',
		]);
		tab.type('modifier-0-operator', operator);
		await tab.press('Save');
		expect(await saved(tab)).toEqual([{ change, applies: 'always' }]);
	});

	it.each<[string, Readonly<Record<string, string>>, string, string]>([
		['no amount', { amount: '' }, 'amount', 'Give an amount, such as 2.'],
		['an amount that does not parse', { amount: 'might +' }, 'amount', 'Expected a value in formula.'],
		['a condition that does not parse', { when: 'might >' }, 'when', 'Expected a value in formula.'],
		['the value it changes', { amount: 'armor + 1' }, 'amount', 'This reads armor, the value it changes, so it can never be worked out. Write it without armor.'],
		['mod.self', { amount: 'mod.self' }, 'amount', 'mod.self means nothing in a modifier, which changes a value and is not one. Remove it.'],
		['a semicolon', { amount: '2; luck += 1' }, 'amount', 'A change cannot hold a semicolon. Write each change as a modifier of its own.'],
	])('stop a save at the field: %s', async (_, typed, part, said) => {
		const tab = await oath([{ change: 'armor += 2', applies: 'always' }]);
		const before = await tab.text(MINE);
		modifierButton(tab, 0, 'turn').click();
		for (const [key, value] of Object.entries(typed)) tab.type(`modifier-0-${key}`, value);
		await tab.press('Save');
		expect(line(tab, `modifier-0-${part}`, 'error')).toBe(said);
		expect(document.activeElement).toBe(tab.control(`modifier-0-${part}`));
		expect(await tab.text(MINE)).toBe(before);
	});

	it('stop a save where no variable is chosen', async () => {
		const tab = await oath([]);
		await tab.press('Add modifier');
		tab.type('modifier-0-amount', '2');
		await tab.press('Save');
		expect(line(tab, 'modifier-0-target', 'error')).toBe('Name the value this changes, such as armor.');
		expect(document.activeElement).toBe(changes(tab));
		expect(changes(tab).getAttribute('aria-invalid')).toBe('true');
	});

	it('only say a name no other modifier uses, and a function of a layout\'s own', async () => {
		const tab = await oath([{ change: 'armor += 2', applies: 'always' }]);
		tab.type('modifier-0-target', 'armour');
		expect(line(tab, 'modifier-0-target', 'hint')).toBe('No other Emberfall modifier uses "armour". They use armor.');
		tab.type('modifier-0-amount', 'half(2)');
		expect(line(tab, 'modifier-0-amount', 'hint')).toBe(
			'"half" is not one of Sheetsmith\'s own functions. It works only on a layout that defines it.',
		);
		await tab.press('Save');
		expect(await saved(tab)).toEqual([{ change: 'armour += half(2)', applies: 'always' }]);
	});
});

it('says a name is none of the game\'s variables, at its field, and still saves', async () => {
	const tab = await variablesTab();
	await tab.open({ entry: 'my-lantern/ember-ward' });
	modifierButton(tab, 0, 'turn').click();
	expect(line(tab, 'modifier-0-target', 'hint')).toBeNull();
	tab.type('modifier-0-target', 'Armor');
	expect(line(tab, 'modifier-0-target', 'hint')).toBe('"Armor" is not one of Emberfall\'s variables, but armor is. Formulas tell capitals apart.');
	tab.type('modifier-0-when', 'worn');
	expect(line(tab, 'modifier-0-when', 'hint')).toBe(
		'"worn" is not one of Emberfall\'s variables. Check the spelling, or add it under Variables. It may also be a field of the record.',
	);
	await tab.press('Save');
	expect(await tab.text('homebrew/my-lantern.sheetbook')).toContain('"Armor += 2 when worn"');
});

describe('a modifier the fields do not show whole', () => {
	const others = [
		{ change: 'armor += 2 note: wet', applies: 'always', page: 3 },
		{ change: 'level(perception) = 2', applies: 'always' },
		{ change: 'armor plus two', applies: 'always' },
		'armor += 1',
	];

	it('is one line of text, says what is wrong, and is kept as it is while another is edited', async () => {
		const tab = await oath([...others, { change: 'armor += 1', applies: 'always' }]);
		const before = await tab.text(MINE);
		expect(modifierSaid(tab, 0)).toBe('Adds 2 to "armor" and notes "wet"');
		for (const at of [1, 2, 3]) expect(modifierButton(tab, at, 'turn').hidden).toBe(true);
		modifierButton(tab, 0, 'turn').click();
		expect(tab.control('modifier-0-change').value).toBe('armor += 2 note: wet');
		expect(line(tab, 'modifier-2-change', 'now')).not.toBeNull();
		expect(line(tab, 'modifier-2-change', 'error')).toBeNull();
		tab.type('modifier-4-amount', '3');
		await tab.press('Save');
		expect(await tab.text(MINE)).toBe(before.replace('{"change":"armor += 1","applies":"always"}', '{"change":"armor += 3","applies":"always"}'));
	});

	it('is checked once it is edited', async () => {
		const tab = await oath([others[0]]);
		tab.type('modifier-0-change', 'armor +=');
		await tab.press('Save');
		expect(line(tab, 'modifier-0-change', 'error')).not.toBeNull();
		tab.type('modifier-0-change', 'armor += 4 note: wet');
		await tab.press('Save');
		expect(await saved(tab)).toEqual([{ change: 'armor += 4 note: wet', applies: 'always', page: 3 }]);
	});
});

it('removes one with a way back', async () => {
	const both = [{ change: 'armor += 1', applies: 'always' }, { change: 'might += 1', applies: 'always' }];
	const tab = await oath(both);
	await removeModifier(tab, 0);
	expect(document.activeElement).toBe(modifierButton(tab, 0, 'turn'));
	expect(modifierSaid(tab, 0)).toBe('Adds 1 to "might"');
	await undo();
	expect(modifierSaid(tab, 0)).toBe('Adds 1 to "armor"');
	await removeModifier(tab, 1);
	await tab.press('Save');
	expect(await saved(tab)).toEqual(both.slice(0, 1));
});

describe('a finished modifier', () => {
	it('is a sentence until Edit, and again after Done', async () => {
		const tab = await ward(['@saves += 1', 'renown += 1']);
		const before = await tab.text(LANTERN_MINE);
		expect([0, 1].map((at) => modifierSaid(tab, at))).toEqual(['Adds 1 to All saves', 'Adds 1 to "renown"']);
		expect(modifierButton(tab, 0, 'turn').getAttribute('aria-label')).toBe('Edit, adds 1 to All saves');
		expect(modifierButton(tab, 0, 'remove').getAttribute('aria-label')).toBe('Remove, adds 1 to All saves');
		modifierButton(tab, 0, 'turn').click();
		expect(document.activeElement).toBe(changes(tab));
		expect(modifierButton(tab, 0, 'turn').getAttribute('aria-label')).toBe('Done, adds 1 to All saves');
		modifierButton(tab, 0, 'turn').click();
		expect(document.activeElement).toBe(modifierButton(tab, 0, 'turn'));
		expect(modifierButton(tab, 0, 'turn').textContent).toBe('Edit');
		expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual([]);
		tab.type('name', 'Ember wall');
		await tab.press('Save');
		expect(await tab.text(LANTERN_MINE)).toBe(before.replace('"name":"Ember ward"', '"name":"Ember wall"'));
	});

	it('says its hint under the sentence', async () => {
		const tab = await ward(['armor += 1']);
		tab.type('modifier-0-target', 'armour');
		modifierButton(tab, 0, 'turn').click();
		expect(modifierSaid(tab, 0)).toBe('Adds 1 to "armour"');
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-modifier .sheetsmith-compendium-editor-hint')?.textContent).toContain('"armour" is not one of');
	});

	it('stays open by itself, through a save, until the entry is opened again', async () => {
		const tab = await ward([]);
		await tab.press('Add modifier');
		const done = (): boolean => !modifierButton(tab, 0, 'turn').hidden;
		expect(done()).toBe(false);
		tab.type('modifier-0-target', 'armor');
		expect(done()).toBe(false);
		tab.type('modifier-0-amount', '2');
		expect(done()).toBe(true);
		tab.type('modifier-0-amount', '2 +');
		expect(done()).toBe(false);
		tab.type('modifier-0-amount', '2 + might');
		await tab.press('Save');
		expect(tab.control('modifier-0-amount').value).toBe('2 + might');
		await tab.open({ entry: 'core-rules/tall-tale' });
		await tab.open({ entry: 'my-lantern/ember-ward' });
		expect(modifierSaid(tab, 0)).toBe('Adds 2 + might to Armor');
	});

	it('has its formulas in the code font, and says what may be left empty', async () => {
		const tab = await ward([]);
		await tab.press('Add modifier');
		const parts = ['amount', 'bonusType', 'when'].map((part) => [
			tab.field(`modifier-0-${part}`).querySelector('label')?.textContent,
			tab.control(`modifier-0-${part}`).closest('.sheetsmith-compendium-editor-spelling') !== null,
		]);
		expect(parts).toEqual([['Amount', true], ['Bonus type (optional)', false], ['Only when (optional)', true]]);
	});

	it('is never one that is wrong, which opens by itself and is no error until it is changed', async () => {
		const tab = await ward(['armor += might +', 'armor plus 2']);
		for (const at of [0, 1]) expect(modifierButton(tab, at, 'turn').hidden).toBe(true);
		expect(line(tab, 'modifier-0-amount', 'now')).toBe('Expected a value in formula.');
		expect(line(tab, 'modifier-0-amount', 'error')).toBeNull();
		tab.type('name', 'Ember wall');
		await tab.press('Save');
		expect(await tab.text(LANTERN_MINE)).toContain('"name":"Ember wall"');
	});

	it('stays open once it is put right, whatever is drawn again', async () => {
		const tab = await ward(['armor += might +', 'hp += 1']);
		tab.type('modifier-0-amount', 'might');
		await tab.press('Add modifier');
		expect(tab.control('modifier-0-amount').value).toBe('might');
		await removeModifier(tab, 2);
		await removeModifier(tab, 1);
		expect(modifierButton(tab, 0, 'turn').textContent).toBe('Done');
	});

	it('is a sentence with no buttons where the entry is only to be read', async () => {
		const tab = await ward([]);
		await tab.open({ entry: 'core-rules/tall-tale' });
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-by-line')?.textContent).toBe('Adds 1 to "renown"');
		expect(tab.has('Edit, adds 1 to "renown"')).toBe(false);
	});

	it('takes the new name of its variable as the game\'s file comes to say it', async () => {
		const tab = await ward(['armor += 1']);
		const row = tab.page().querySelector('.sheetsmith-compendium-editor-modifier');
		await tab.app.vault.modify(tab.file('system.sheetbook'), gameWith([{ id: 'armor', name: 'Guard' }]));
		await settled();
		expect(modifierSaid(tab, 0)).toBe('Adds 1 to Guard');
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-modifier')).toBe(row);
	});
});
