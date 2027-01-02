// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answer, countWrites, enter, modifierButton, modifierSaid, searchChanges, suggested, suggestedSaid, undo } from '../test/compendium-editor-tab';
import { changes, chosen, LANTERN_MINE, line, typing, ward } from '../test/compendium-modifiers';
import { gameWith, LISTED } from '../test/compendium-variables';
import { settled } from '../test/emberfall-vault';
import { Notice, Platform } from '../test/obsidian-stub';

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

const windowBox = (at: number): HTMLInputElement => document.querySelectorAll<HTMLInputElement>('.sheetsmith-compendium-add-variable input')[at] as HTMLInputElement;

describe('a variable added from a modifier', () => {
	it('is saved by itself, and leaves what is typed in the entry as it is', async () => {
		const tab = await ward(['armor += 1', 'hp += 1']);
		const [mine, game] = [await tab.text(LANTERN_MINE), await tab.text('system.sheetbook')];
		tab.type('name', 'Ember wall');
		modifierButton(tab, 0, 'turn').click();
		modifierButton(tab, 1, 'turn').click();
		const other = tab.control('modifier-1-amount');
		typing(tab, 'modifier-0-amount', '1 + dex');
		expect(suggestedSaid()).toEqual(['Add "dex" as a variable']);
		suggested()[0]?.click();
		expect([windowBox(0).value, windowBox(1).value]).toEqual(['Dex', 'dex']);
		expect([0, 1].map((at) => windowBox(at).closest('.sheetsmith-compendium-editor-spelling') !== null)).toEqual([false, true]);
		enter(windowBox(0), 'Dexterity');
		expect(windowBox(1).value).toBe('dex');
		await answer('Add');
		expect(document.querySelector('.modal')).toBeNull();
		expect(document.activeElement).toBe(tab.control('modifier-0-amount'));
		expect(tab.control('modifier-0-amount').value).toBe('1 + dex');
		expect(await tab.text(LANTERN_MINE)).toBe(mine);
		expect(await tab.text('system.sheetbook')).toContain('"id": "dex"');
		expect(tab.control('name').value).toBe('Ember wall');
		expect(line(tab, 'modifier-0-amount', 'hint')).toBeNull();
		// Nothing was drawn again, and the other one offers it.
		expect(tab.control('modifier-1-amount')).toBe(other);
		typing(tab, 'modifier-1-amount', 'dexter');
		suggested()[0]?.click();
		expect(tab.control('modifier-1-amount').value).toBe('dex');
		await undo();
		expect(await tab.text('system.sheetbook')).toBe(game);
		expect(tab.control('modifier-0-amount').value).toBe('1 + dex');
		expect(line(tab, 'modifier-0-amount', 'hint')).toContain('"dex" is not one of Emberfall\'s variables.');
		await tab.press('Save');
		expect(await tab.text(LANTERN_MINE)).toContain('armor += 1 + dex');
	});

	it('takes its spelling from a name of several words, and is chosen', async () => {
		const tab = await ward([]);
		await tab.press('Add modifier');
		searchChanges(tab, 0, 'Carry weight');
		suggested()[0]?.click();
		expect([windowBox(0).value, windowBox(1).value]).toEqual(['Carry weight', 'carry_weight']);
		enter(windowBox(0), 'Carried weight');
		expect(windowBox(1).value).toBe('carried_weight');
		await answer('Add');
		expect(chosen(tab)).toEqual(['Carried weight', 'carried_weight']);
		expect(document.activeElement).toBe(changes(tab));
	});

	it('changes nothing by Cancel, and goes back to the field', async () => {
		const tab = await ward(['armor += 1']);
		const writes = countWrites(tab.app);
		modifierButton(tab, 0, 'turn').click();
		typing(tab, 'modifier-0-when', 'worn');
		suggested().at(-1)?.click();
		await answer('Cancel');
		expect(document.activeElement).toBe(tab.control('modifier-0-when'));
		expect(tab.control('modifier-0-when').value).toBe('worn');
		searchChanges(tab, 0, 'tide');
		suggested()[0]?.click();
		await answer('Cancel');
		expect(document.activeElement).toBe(changes(tab));
		expect(chosen(tab)).toEqual(['Armor', 'armor']);
		expect(writes).toEqual([]);
	});

	it('keeps the window open where it is refused, and says why', async () => {
		const tab = await ward(['armor += 1']);
		const mine = await tab.text(LANTERN_MINE);
		modifierButton(tab, 0, 'turn').click();
		typing(tab, 'modifier-0-amount', 'dex');
		suggested().at(-1)?.click();
		const says = (): string | null | undefined => document.querySelector('.modal [role="alert"]')?.textContent;
		enter(windowBox(0), ' ');
		await answer('Add');
		expect(says()).toBe('Give the variable a name.');
		enter(windowBox(0), 'Dexterity');
		enter(windowBox(1), 'armor');
		await answer('Add');
		expect(says()).toContain('armor');
		expect(document.activeElement).toBe(windowBox(1));
		enter(windowBox(1), 'dex');
		const real = tab.app.vault.process.bind(tab.app.vault);
		tab.app.vault.process = () => Promise.reject(new Error('full'));
		await answer('Add');
		expect(says()).toContain('Not added.');
		expect(tab.control('modifier-0-amount').value).toBe('dex');
		expect(await tab.text(LANTERN_MINE)).toBe(mine);
		tab.app.vault.process = real;
		await answer('Add');
		expect(document.querySelector('.modal')).toBeNull();
		expect(tab.control('modifier-0-amount').value).toBe('dex');
		expect(await tab.text(LANTERN_MINE)).toBe(mine);
	});

	it('goes into the file the entry is in, and asks nothing of the entry', async () => {
		const tab = await ward(['armor += 1'], gameWith(LISTED), { games: [] });
		tab.type('name', 'Ember wall');
		modifierButton(tab, 0, 'turn').click();
		typing(tab, 'modifier-0-amount', 'dex');
		suggested().at(-1)?.click();
		await answer('Add');
		expect(await tab.text(LANTERN_MINE)).toContain('"dex"');
		expect([tab.control('name').value, tab.control('modifier-0-amount').value]).toEqual(['Ember wall', 'dex']);
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-message')).toBeNull();
		await tab.press('Save');
		const held = JSON.parse(await tab.text(LANTERN_MINE)) as { variables: unknown[]; entries: { name: string; modifiers: unknown[] }[] };
		expect(held.variables).toEqual([{ id: 'dex', name: 'Dex' }]);
		expect(held.entries[0]).toMatchObject({ name: 'Ember wall', modifiers: [{ change: 'armor += dex', applies: 'always' }] });
	});

	it('makes one book, which an unsaved entry that was to make it goes into', async () => {
		const tab = await ward(['armor += 1'], gameWith(LISTED), { own: [], games: [] });
		await tab.open({ write: { kind: 'charm', name: 'Tide step' } });
		await tab.press('Add modifier');
		tab.type('modifier-0-target', 'armor');
		typing(tab, 'modifier-0-amount', 'dex');
		suggested().at(-1)?.click();
		await answer('Add');
		expect(document.activeElement).toBe(tab.control('modifier-0-amount'));
		expect(tab.control('modifier-0-amount').value).toBe('dex');
		await tab.press('Save');
		const books = tab.app.vault.getFiles().map(({ path }) => path).filter((path) => path.includes('homebrew/') && !path.endsWith('my-lantern.sheetbook'));
		expect(books).toHaveLength(1);
		const held = JSON.parse(await tab.text(books[0]?.split('/').slice(-2).join('/') ?? '')) as { variables: unknown[]; entries: unknown[] };
		expect([held.variables, held.entries].map((one) => one.length)).toEqual([1, 1]);
	});

	it('is put in no other modifier where the file changed meanwhile', async () => {
		const tab = await ward(['armor += 1', 'hp += 2']);
		modifierButton(tab, 0, 'turn').click();
		searchChanges(tab, 0, 'tide');
		suggested()[0]?.click();
		await tab.app.vault.modify(tab.file(LANTERN_MINE), (await tab.text(LANTERN_MINE)).replace('{"change":"armor += 1","applies":"always"},', ''));
		await settled();
		await answer('Add');
		expect(await tab.text('system.sheetbook')).toContain('"id": "tide"');
		expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual([]);
		expect(modifierSaid(tab, 0)).toBe('Adds 2 to Health');
		expect(Notice.messages).toContain('The modifier changed or was closed meanwhile, so nothing was put in it.');
	});

	it('is put in no other formula that said the same', async () => {
		const tab = await ward(['armor += dex', 'armor += dex']);
		modifierButton(tab, 0, 'turn').click();
		typing(tab, 'modifier-0-amount', 'dex');
		suggested().at(-1)?.click();
		await tab.app.vault.modify(tab.file(LANTERN_MINE), (await tab.text(LANTERN_MINE)).replace('armor += dex', 'armor += 2 + dex'));
		await settled();
		enter(windowBox(1), 'dexterity');
		await answer('Add');
		expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual([]);
		expect(tab.control('modifier-0-amount').value).toBe('2 + dex');
		expect(document.activeElement).toBe(tab.control('modifier-0-amount'));
		expect(Notice.messages).toContain('The modifier changed or was closed meanwhile, so nothing was put in it.');
	});

	it('follows its modifier to another place in the list', async () => {
		const tab = await ward(['armor += 1', 'hp += 2']);
		modifierButton(tab, 0, 'turn').click();
		typing(tab, 'modifier-0-amount', '1');
		searchChanges(tab, 0, 'tide');
		suggested()[0]?.click();
		await tab.app.vault.modify(tab.file(LANTERN_MINE), (await tab.text(LANTERN_MINE)).replace('"modifiers":[', '"modifiers":[{"change":"echo += 3","applies":"always"},'));
		await settled();
		await answer('Add');
		expect([modifierSaid(tab, 0), modifierSaid(tab, 1)]).toEqual(['Adds 3 to Echo', 'tide += 1']);
		expect(document.activeElement).toBe(changes(tab, 1));
	});
});

describe('the window of a variable on a phone', () => {
	beforeEach(() => void (Platform.isMobile = true));
	afterEach(() => void (Platform.isMobile = false));
	const later = (): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, 5));

	it('leaves nothing of the entry with focus behind it, from Amount or from Changes', async () => {
		const tab = await ward(['armor += 1']);
		modifierButton(tab, 0, 'turn').click();
		typing(tab, 'modifier-0-amount', 'dex');
		suggested().at(-1)?.click();
		await later();
		expect(document.activeElement).toBe(document.body);
		await answer('Cancel');
		await later();
		expect(document.activeElement).toBe(tab.control('modifier-0-amount'));

		searchChanges(tab, 0, 'tide');
		suggested()[0]?.click();
		await later();
		expect(document.querySelector('.sheetsmith-compendium-add-variable')).not.toBeNull();
		expect(document.activeElement).toBe(document.body);
		await answer('Cancel');
		await later();
		expect(document.activeElement).toBe(changes(tab));
	});
});
