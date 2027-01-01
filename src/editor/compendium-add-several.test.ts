// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answer, countWrites, EditorTab, enter, undo } from '../test/compendium-editor-tab';
import { COMPENDIUM_FOLDER, settled } from '../test/emberfall-vault';
import { gameWith, LISTED, pressKey, variableRows, variablesTab } from '../test/compendium-variables';
import { Notice } from '../test/obsidian-stub';
import { readSeveral } from './compendium-add-several';

/* Several variables at once (`docs/features/compendium-variables.md`, **Add several**). */

const SYSTEM = 'system.sheetbook';
const modal = (): HTMLElement | null => document.querySelector('.modal');
const box = (): HTMLTextAreaElement => modal()!.querySelector('textarea')!;
const open = async (): Promise<EditorTab> => {
	const tab = await variablesTab({ files: { [SYSTEM]: gameWith(LISTED) } });
	await tab.press('Add several');
	return tab;
};
const offered = (): string | null | undefined => Notice.instances.at(-1)?.messageEl.textContent;
const lines = (): (string | null)[] => Array.from(modal()!.querySelectorAll('li'), (one) => one.textContent);
const focused = (): string | undefined => (document.activeElement as HTMLElement | null)?.dataset.key;

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('several names, one a line', () => {
	it('come to a spelling each, or to why they do not', () => {
		expect(readSeveral('Armor class\nMight\n\n\u5149\n armor  class \n2nd wind', new Set(['might']))).toEqual([
			{ name: 'Armor class', id: 'armor_class' },
			{ name: 'Might', why: 'Already listed' },
			{ name: '', why: '' },
			{ name: '\u5149', why: 'Needs a spelling. Add it on its own.' },
			{ name: 'armor  class', why: 'Same as armor_class above' },
			{ name: '2nd wind', id: '_2nd_wind' },
		]);
	});

	it('are added in one write, with one Undo that gives the old bytes', async () => {
		const tab = await open();
		const before = await tab.text(SYSTEM);
		expect(modal()?.textContent).toContain('Saves to Emberfall (system.sheetbook)');
		enter(box(), 'Tide\nMight\nWard');
		expect(lines()).toEqual(['Tide: tide', 'Might: Already listed', 'Ward: ward']);
		const writes = countWrites(tab.app);
		await answer('Add 2');
		expect(writes.filter((one) => one.startsWith('process'))).toHaveLength(1);
		expect(modal()).toBeNull();
		expect(offered()).toBe('Added 2 variables to Emberfall. Undo');
		expect(focused()).toBe('variable hp');
		expect(variableRows(tab).map(([name]) => name).slice(1, 3)).toEqual(['Tide', 'Ward']);
		await undo();
		expect(await tab.text(SYSTEM)).toBe(before);
	});

	it('are still there after Cancel, and gone once they are added', async () => {
		const tab = await open();
		enter(box(), 'Tide');
		await answer('Cancel');
		expect(focused()).toBe('add-several');
		await tab.press('Add several');
		expect(box().value).toBe('Tide');
		await answer('Add 1');
		await tab.press('Add several');
		expect(box().value).toBe('');
	});

	it('are still there after another game was open, which has its own', async () => {
		const tab = await open();
		await tab.app.vault.createFolder(`${COMPENDIUM_FOLDER}/Saltmarsh`);
		await tab.app.vault.create(`${COMPENDIUM_FOLDER}/Saltmarsh/${SYSTEM}`, JSON.stringify({ system: { id: 'saltmarsh', name: 'Saltmarsh' }, kinds: [], variables: [] }));
		await settled();
		const to = async (game: string): Promise<void> => {
			enter(tab.el.querySelector<HTMLSelectElement>('[data-key="games"]')!, game);
			await settled();
			await pressKey({ page: () => tab.el }, 'variables');
			await tab.press('Add several');
		};
		enter(box(), 'Tide');
		await answer('Cancel');
		await to('saltmarsh');
		expect(box().value).toBe('');
		enter(box(), 'Marsh');
		await answer('Cancel');
		await to('emberfall');
		expect(box().value).toBe('Tide');
		await answer('Cancel');
		await to('saltmarsh');
		expect(box().value).toBe('Marsh');
	});

	it('can be gone to by keys only while a line of them is cut', async () => {
		await open();
		const list = modal()!.querySelector('ul')!;
		let wide = 400;
		Object.defineProperties(list, { clientWidth: { get: () => 200 }, scrollWidth: { get: () => wide } });
		enter(box(), 'The depth of the water in the outer harbor');
		expect(list.getAttribute('tabindex')).toBe('0');
		wide = 200;
		enter(box(), 'Depth');
		expect(list.hasAttribute('tabindex')).toBe(false);
	});

	it('are asked for where there is nothing to add', async () => {
		const tab = await open();
		const writes = countWrites(tab.app);
		await answer('Add');
		expect(modal()?.querySelector('[role="alert"]')?.textContent).toBe('Write a name first.');
		enter(box(), 'Might');
		await answer('Add');
		expect(modal()?.querySelector('[role="alert"]')?.textContent).toBe('None of these can be added here.');
		expect(writes).toEqual([]);
	});
});
