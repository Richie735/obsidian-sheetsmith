// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countWrites, EditorTab, undo } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { bookWith, gameWith, LANTERN, LISTED, pressKey, using, variableRows, variablesTab } from '../test/compendium-variables';
import { Notice } from '../test/obsidian-stub';

/*
 * The names entries use that nobody listed (`docs/features/compendium-variables.md`,
 * **The names that are not listed**).
 */

const SYSTEM = 'system.sheetbook';
const box = (tab: EditorTab): HTMLElement | null => tab.page().querySelector('.sheetsmith-compendium-editor-unlisted');
const lines = (tab: EditorTab): (string | null)[] => Array.from(box(tab)?.querySelectorAll('p') ?? [], (one) => one.textContent);
const buttons = (tab: EditorTab): (string | null)[] => Array.from(box(tab)?.querySelectorAll('button') ?? [], (one) => one.getAttribute('aria-label') ?? one.textContent);
const offered = (): string | null | undefined => Notice.instances.at(-1)?.messageEl.textContent;
const focused = (): string | undefined => (document.activeElement as HTMLElement | null)?.dataset.key;
const names = (tab: EditorTab): string[] => variableRows(tab).map(([name]) => name ?? '');
const files = (...changes: string[]) => ({ [SYSTEM]: gameWith(LISTED), 'core-rules.sheetbook': bookWith('core-rules', 'Core rules', [using('One', ...changes)]) });

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('the names that are not listed', () => {
	it('are each a button, those of conditions apart, with one for all of them', async () => {
		const tab = await variablesTab();
		expect(lines(tab)).toEqual([
			'Entries use 4 names that are not listed here.',
			'Armor differs from armor only in capitals. Formulas tell them apart, so this may be a typo.',
			'Used only in conditions, so it may be a field of the record and not a variable:',
		]);
		expect(buttons(tab)).toEqual(['Add all 4', 'Add @skills as a variable', 'Add Armor as a variable', 'Add renown as a variable', 'Add worn as a variable']);
		// It says where they go only where that is not the game's own file.
		expect(box(tab)?.textContent).not.toContain('Saves to');
	});

	it('say it of one, of several conditions, and of nothing', async () => {
		expect(lines(await variablesTab({ files: files('tide += 1') }))).toEqual(['Entries use 1 name that is not listed here.']);
		document.body.replaceChildren();
		expect(lines(await variablesTab({ files: files('hp += 1 when worn and lit') }))[1]).toBe('Used only in conditions, so they may be fields of the record and not variables:');
		document.body.replaceChildren();
		expect(box(await variablesTab({ files: files('hp += 1') }))).toBeNull();
	});

	it('have the word on capitals under the row that has the name, among conditions too', async () => {
		const tab = await variablesTab({ files: files('tide += 1 when Armor') });
		expect(lines(tab).slice(1)).toEqual(['Used only in conditions, so it may be a field of the record and not a variable:', expect.stringMatching(/^Armor differs from armor/)]);
	});

	it('have no button where a name cannot be listed, and say why', async () => {
		const tab = await variablesTab({ files: files('sum += 1', 'tide += 1') });
		expect(lines(tab)).toEqual(['Entries use 1 name that is not listed here.', '"sum" already means something in a formula. Choose another, such as sum_value.']);
		expect(buttons(tab)).toEqual(['Add tide as a variable']);
	});

	it('are added one at a time, with the focus on the next, and then on Add variable', async () => {
		const tab = await variablesTab({ files: files('tide += 1', 'keel += 1') });
		await pressKey(tab, 'add tide');
		expect(offered()).toBe('Added 1 variable to Emberfall. Undo');
		expect(focused()).toBe('add keel');
		await pressKey(tab, 'add keel');
		expect(focused()).toBe('add-variable');
		expect(names(tab).slice(1, 3)).toEqual(['Tide', 'Keel']);
	});

	it('are all added in one write, with the focus on the first row, and Undo gives the old bytes', async () => {
		const tab = await variablesTab();
		const before = await tab.text(SYSTEM);
		const writes = countWrites(tab.app);
		await pressKey(tab, 'add-all');
		expect(writes.filter((one) => one.startsWith('process'))).toHaveLength(1);
		expect(offered()).toBe('Added 4 variables to Emberfall. Undo');
		expect(box(tab)).toBeNull();
		expect(focused()).toBe('variable hp');
		expect(names(tab)).toEqual(expect.arrayContaining(['All skills', 'Armor', 'Renown', 'Worn']));
		await undo();
		expect(await tab.text(SYSTEM)).toBe(before);
		expect(buttons(tab)).toHaveLength(5);
	});

	it('leave the file alone on an Undo that something changed since, and say so', async () => {
		const tab = await variablesTab();
		await pressKey(tab, 'add renown');
		const [notice] = Notice.instances.slice(-1);
		const now = (await tab.text(SYSTEM)).replace('"Health"', '"Life force"');
		await tab.app.vault.modify(tab.file(SYSTEM), now);
		await settled();
		await undo(notice);
		expect(await tab.text(SYSTEM)).toBe(now);
		expect(Notice.messages.at(-1)).toBe('Not undone. system.sheetbook changed since. Delete the variables one by one.');
	});

	it('are twelve until all are asked for, and Add all is of them all', async () => {
		const many = Array.from({ length: 31 }, (_, at) => `v${at} += 1`);
		const tab = await variablesTab({ files: files(...many) });
		expect(buttons(tab)).toHaveLength(14);
		expect([buttons(tab)[0], buttons(tab).at(-1)]).toEqual(['Add all 31', 'Show all 31']);
		await tab.press('Show all 31');
		expect(focused()).toBe('add v12');
		expect(buttons(tab)).toHaveLength(32);
	});

	it('are not of the book that says no list, and stay after a write that is refused', async () => {
		const tab = await variablesTab({ files: { ...LANTERN, [SYSTEM]: gameWith('none') } });
		const before = await tab.text(SYSTEM);
		await pressKey(tab, 'add renown');
		expect(Notice.messages.at(-1)).toBe('Not added. The "variables" of system.sheetbook is not a list. Make it a list, then add this.');
		expect(await tab.text(SYSTEM)).toBe(before);
		expect(focused()).toBe('add renown');
	});
});
