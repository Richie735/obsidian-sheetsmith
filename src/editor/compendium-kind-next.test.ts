// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getComponent } from '../components';
import { answer, countWrites, EditorTab, enter, openEditorTab } from '../test/compendium-editor-tab';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { WIDE_FILES } from '../test/wide-compendium';
import { VIEW_TYPE_LAYOUT_EDITOR } from '../view/layout-view-types';

/*
 * What a saved kind leads to (`docs/features/compendium-editor-layout.md`, **A
 * kind's page**), and what its page says of a field that goes.
 */

const next = (tab: EditorTab): string | null | undefined => tab.page().querySelector('.sheetsmith-compendium-editor-next')?.textContent;

afterEach(() => document.body.replaceChildren());

describe('a kind with no entries', () => {
	it('offers its first entry and a list on a sheet, above its fields', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await tab.open({ kind: 'vow' });
		expect(next(tab)).toBe(
			'Write the first vowUse it in a layoutTo pick vows on a sheet, choose Emberfall under Compendium in the layout editor. Then choose Vow under "Pick from compendium" on a Record set.',
		);
		const fields = Array.from(tab.page().querySelectorAll('h4')).find((one) => one.textContent === 'Fields');
		expect(tab.button('Write the first vow').compareDocumentPosition(fields!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		await tab.press('Write the first vow');
		expect(tab.view.getState()).toMatchObject({ kind: 'vow', shown: { page: 'draft' } });
	});

	it('offers them as soon as it is saved, and none while it is not or once it has one', async () => {
		const tab = await openEditorTab({ games: ['emberfall'] });
		await tab.press('Add kind');
		tab.type('name', 'Omen');
		expect(next(tab)).toBeUndefined();
		await tab.press('Save');
		expect(next(tab)).toContain('Write the first omen');
		await tab.open({ kind: 'spell' });
		expect(next(tab)).toBeUndefined();
	});

	it('offers them after its fields where it has none, until one is saved', async () => {
		const tab = await openEditorTab({ files: { 'system.json': { ...EMBERFALL_SYSTEM, kinds: [{ id: 'omen', name: 'Omen' }] } }, games: ['emberfall'] });
		await tab.open({ kind: 'omen' });
		/** The buttons that begin something, in the order they are read. */
		const order = (): (string | null)[] => Array.from(tab.page().querySelectorAll('button')).map((one) => one.textContent).filter((words) => words === 'Add field' || words === 'Write the first omen');
		expect(order()).toEqual(['Add field', 'Write the first omen']);
		expect(tab.page().textContent).toContain('No fields yet. An entry of this kind has only a name.');
		await tab.press('Add field');
		enter(tab.page().querySelector<HTMLTextAreaElement>('[data-field^="kind-"] textarea')!, 'Sign');
		// Nothing moves while it is typed.
		expect(order()).toEqual(['Add field', 'Write the first omen']);
		await tab.press('Save');
		expect(order()).toEqual(['Write the first omen', 'Add field']);
	});

	it('opens the layout editor and writes nothing', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		const writes = countWrites(tab.app);
		const asked = vi.spyOn(tab.app.workspace, 'getLeaf');
		await tab.open({ kind: 'vow' });
		await tab.press('Use it in a layout');
		expect(asked).toHaveBeenCalledWith('tab');
		expect(tab.app.workspace.leaves.at(-1)?.viewStates.at(-1)).toMatchObject({ type: VIEW_TYPE_LAYOUT_EDITOR });
		expect(writes).toEqual([]);
	});
});

it('names the setting of a Record set by the label it has in the layout editor', async () => {
	const setting = getComponent('record-set')?.configFields.find(({ kind }) => kind === 'compendium-kind');
	const tab = await openEditorTab({ files: WIDE_FILES });
	await tab.open({ kind: 'vow' });
	expect(setting?.label).toBeTruthy();
	expect(next(tab)).toContain(`"${setting?.label}" on a Record set.`);
});

describe('a field that is removed', () => {
	const PART = { id: 'spell', fields: [{ id: 'mishap', name: 'Mishap', type: 'prose' }] };

	it('is named under the title until it is saved, and again where the draft comes back', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'homebrew/my-table.json': { ...MY_TABLE, kinds: [PART] } } });
		const going = (): string | null | undefined => tab.page().querySelector('.sheetsmith-compendium-editor-going')?.textContent;
		await tab.open({ kind: 'spell' });
		expect(going()).toBe('');
		await tab.press('Remove Mishap');
		expect(going()).toBe('Removed once you save: Mishap.');
		await tab.press('Back to spells');
		await tab.open({ kind: 'spell' });
		expect(going()).toBe('Removed once you save: Mishap.');
		await tab.press('Save');
		expect(going()).toBe('');
	});
});

describe('a new kind in a game that is read-only', () => {
	const SAID = 'Emberfall cannot be changed here. What you add is saved in a book of yours.';

	it('stays the user\'s own once it is saved, and says at its end why it is not in the game', async () => {
		const tab = await openEditorTab({ files: EMBERFALL_FILES });
		const has = (words: string): number => (tab.page().textContent ?? '').split(words).length - 1;
		await tab.press('Add kind');
		tab.type('name', 'Vessel');
		await tab.press('Save');
		// It can all be changed, so nothing under the title says that it cannot.
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-read-only')).toBeNull();
		expect(has('ead-only')).toBe(0);
		expect(tab.control('name').value).toBe('Vessel');
		tab.button('Add field');
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-saves-to-game')?.textContent).toBe(`${SAID}Allow editing`);
		expect([has(SAID), has('Allow editing')]).toEqual([1, 1]);
		const allow = tab.button('Allow editing');
		expect(allow.compareDocumentPosition(tab.button('Delete')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(tab.button('Add field').compareDocumentPosition(allow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		// The question gives the focus back to the button it came from.
		await tab.press('Allow editing');
		await answer('Allow editing');
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-saves-to-game')).toBeNull();
	});

	it('says that its fields are read-only where another book has one of them', async () => {
		const tab = await openEditorTab({
			files: { ...EMBERFALL_FILES, 'homebrew/my-table.json': { ...MY_TABLE, kinds: [{ id: 'vessel', name: 'Vessel' }] }, 'core-rules.json': { ...CORE_RULES, kinds: [{ id: 'vessel', fields: [{ id: 'crew', name: 'Crew', type: 'number' }] }] } },
			own: ['emberfall/my-table'],
		});
		await tab.open({ kind: 'vessel' });
		const [block, ...more] = Array.from(tab.page().querySelectorAll('.sheetsmith-compendium-editor-read-only'));
		expect(block?.textContent).toMatch(/^Fields are read-onlyFields from .* cannot be changed here\./);
		expect(more).toEqual([]);
		expect(tab.page().querySelector('.sheetsmith-compendium-editor-saves-to-game')).toBeNull();
	});
});

it('says once where the fields of a game that is read-only come from', async () => {
	const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'system.json': EMBERFALL_SYSTEM } });
	await tab.open({ kind: 'spell' });
	const text = tab.page().textContent ?? '';
	expect(text.split('Fields from Emberfall cannot be changed here.')).toHaveLength(2);
	expect(text.split('Fields are read-only')).toHaveLength(2);
	expect(Array.from(tab.page().querySelectorAll('.sheetsmith-compendium-editor-fixed-fields li')).map((one) => one.textContent)[0]).toBe('Level · Number · Column and filter');
});
