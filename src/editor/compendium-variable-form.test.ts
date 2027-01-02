// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answer, countWrites, EditorTab, enter, restarted, undo, unsavedRows } from '../test/compendium-editor-tab';
import { variableTag } from '../compendium-drafts';
import { systemOf } from '../test/compendium-example';
import { settled } from '../test/emberfall-vault';
import { bookWith, gameWith, LANTERN, LISTED, mainButtons, pressKey, using, variableRows, variablesTab } from '../test/compendium-variables';
import { Notice } from '../test/obsidian-stub';
import { headingsOf } from './compendium-variables-page';

/* One variable's page (`docs/features/compendium-variables.md`, **A variable's page**). */

const SYSTEM = 'system.sheetbook';
const MINE = 'homebrew/my-lantern.sheetbook';
const said = (tab: EditorTab): string => tab.page().textContent ?? '';
const title = (tab: EditorTab): string | null | undefined => tab.page().querySelector('h3')?.textContent;
const focused = (): string | undefined => (document.activeElement as HTMLElement | null)?.dataset.key;
const line = (tab: EditorTab, key: string, which: string): string | null => {
	const el = tab.field(key).querySelector<HTMLElement>(`.sheetsmith-compendium-editor-${which}`);
	return el === null || el.hidden ? null : el.textContent;
};
const box = (tab: EditorTab, key: string): string => tab.control(key).value;
const hasBox = (tab: EditorTab, key: string): boolean => tab.page().querySelector(`[data-field="${key}"]`) !== null;
const offered = (): string | null | undefined => Notice.instances.at(-1)?.messageEl.textContent;
const row = (tab: EditorTab, name: string): string[] | undefined => variableRows(tab).find(([one]) => one === name);

async function on(id: string, more: Parameters<typeof variablesTab>[0] = {}): Promise<EditorTab> {
	const tab = await variablesTab(more);
	await pressKey(tab, `variable ${id}`);
	return tab;
}

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('a new variable', () => {
	it('is spelled as it is named until its spelling is typed, and is saved in the game\'s own file', async () => {
		const tab = await variablesTab();
		const before = await tab.text(SYSTEM);
		await tab.press('Add variable');
		expect(title(tab)).toBe('New variable');
		tab.type('name', 'Tide height');
		expect(box(tab, 'id')).toBe('tide_height');
		tab.type('id', 'tide');
		tab.type('name', 'Tide');
		tab.type('name', 'Tide level');
		expect(box(tab, 'id')).toBe('tide');
		tab.type('also', 'TL\nLevel of the tide');
		tab.type('heading', 'Sea');
		expect(said(tab)).toContain('Saves to Emberfall (system.sheetbook)');
		await tab.press('Save');
		const added = ',\n\t\t{\n\t\t\t"id": "tide",\n\t\t\t"name": "Tide level",\n\t\t\t"also": ["TL", "Level of the tide"],\n\t\t\t"heading": "Sea"\n\t\t}\n\t],\n\t"note"';
		expect(await tab.text(SYSTEM)).toBe(before.replace(/\n\t\],\n\t"note"/, added));
		expect(title(tab)).toBe('Tide level');
		await tab.press('Back to variables');
		expect(focused()).toBe('variable tide');
		expect(row(tab, 'Tide level')).toEqual(['Tide level', 'tide', 'TL, Level of the tide', 'Not used']);
	});

	it.each([
		['', 'Give it a spelling.'],
		['armor-class', '"armor-class" is not a name a formula can read. Use letters, digits and _, with a dot between parts, such as armor_class or hp.max.'],
		['a;b', '"a;b" is not a name a formula can read. Use letters, digits and _, with a dot between parts, such as armor_class or hp.max.'],
		['sum', '"sum" already means something in a formula. Choose another, such as sum_value.'],
		['mod.tide', 'List tide instead. mod.tide is what modifiers add to it.'],
		['tide.value', 'List tide instead. tide.value counts as tide.'],
		['when', '"when" is a word of the modifier itself. Choose another, such as when_value.'],
		['@', 'Write one group after @, such as @saves.'],
		['@a, @b', 'Write one group after @, such as @saves.'],
		['armor', 'Armor already uses armor. Choose another.'],
	])('is not saved as "%s", which is said as the box is left and on Save', async (spelling, sentence) => {
		const tab = await variablesTab();
		await tab.press('Add variable');
		tab.type('name', 'Tide');
		tab.type('id', 'x');
		tab.type('id', spelling);
		expect(line(tab, 'id', 'error')).toBeNull();
		tab.control('id').blur();
		expect(line(tab, 'id', 'error')).toBe(sentence);
		const writes = countWrites(tab.app);
		await tab.press('Save');
		expect(line(tab, 'id', 'error')).toBe(sentence);
		expect(document.activeElement).toBe(tab.control('id'));
		expect(writes).toEqual([]);
	});

	it('is told of one that differs only in capitals, and is another', async () => {
		const tab = await variablesTab();
		await tab.press('Add variable');
		tab.type('name', 'Greater might');
		tab.type('id', 'Might');
		expect(line(tab, 'id', 'hint')).toBe('might is listed too. Formulas tell capitals apart, so these are two.');
		await tab.press('Save');
		await tab.press('Back to variables');
		expect([row(tab, 'Might')?.[1], row(tab, 'Greater might')?.[1]]).toEqual(['might', 'Might']);
	});

	it('asks for a name, and leads back to what began it once it is discarded', async () => {
		const tab = await variablesTab({ files: { [SYSTEM]: gameWith() } });
		await tab.press('Add the first variable');
		await tab.press('Save');
		expect(line(tab, 'name', 'error')).toBe('Give the variable a name.');
		await tab.press('Discard');
		expect(focused()).toBe('add-first');
		await tab.press('Add variable');
		tab.type('name', 'Tide');
		await tab.press('Discard');
		expect(focused()).toBe('add-variable');
		await undo();
		expect(box(tab, 'name')).toBe('Tide');
	});

	it('waits on the device, is listed, and comes back', async () => {
		const tab = await variablesTab();
		await tab.press('Add variable');
		tab.type('id', 'tide');
		expect(unsavedRows(tab).map((one) => one.textContent)).toEqual(['Unnamed variableNew variable in Emberfall']);
		tab.type('name', 'Tide');
		tab.plugin.compendiumDrafts.flush();
		const again = await restarted(tab);
		expect(unsavedRows(again).map((one) => one.textContent)).toEqual(['TideNew variable in Emberfall']);
		unsavedRows(again)[0]?.click();
		await settled();
		expect([box(again, 'name'), box(again, 'id')]).toEqual(['Tide', 'tide']);
	});
});

describe('the spelling of one that is listed', () => {
	it('is text with who uses it, while an entry does', async () => {
		const tab = await on('armor');
		expect(hasBox(tab, 'id')).toBe(false);
		expect(said(tab)).toContain('In formulasarmor3 entries use this spelling, so it cannot change: Ember ward, Hide coat and Ember ward.');
		document.body.replaceChildren();
		const five = bookWith('core-rules', 'Core rules', ['A', 'B', 'C', 'D', 'E'].map((name) => using(name, 'armor += 1')));
		expect(said(await on('armor', { files: { [SYSTEM]: gameWith(LISTED), 'core-rules.sheetbook': five } }))).toContain('5 entries use this spelling, so it cannot change: A, B, C and 2 more.');
	});

	it('is a box while none does, naming what could not be read, and saves', async () => {
		const tab = await on('echo');
		const unread = 'broken.sheetbook could not be read, so entries in it may use echo. They would not change. A modifier of Cracked charm in core-rules.sheetbook could not be read, so it may use echo. It would not change.';
		expect(line(tab, 'id', 'hint')).toBe(unread);
		expect(line(tab, 'id', 'cost')).toBeNull();
		tab.type('id', 'echoes');
		expect(line(tab, 'id', 'cost')).toBe('A layout that matches echo keeps that line under Names. It does no harm.');
		const before = await tab.text(SYSTEM);
		await tab.press('Save');
		expect(await tab.text(SYSTEM)).toBe(before.replace('"id": "echo"', '"id": "echoes"'));
		expect(tab.view.getState()).toMatchObject({ shown: { page: 'variable', id: 'echoes' } });
		await tab.press('Back to variables');
		expect(focused()).toBe('variable echoes');
	});

	it('is not changed once an entry came to use it, and what was typed stays', async () => {
		const tab = await on('echo');
		tab.type('id', 'echoes');
		await tab.app.vault.modify(tab.file(MINE), JSON.stringify(bookWith('my-lantern', 'My lantern', [using('Tide step', 'echo += 1')])));
		await settled();
		expect(box(tab, 'id')).toBe('echoes');
		const before = await tab.text(SYSTEM);
		await tab.press('Save');
		expect(said(tab)).toContain('Not saved. 1 entry now uses echo: Tide step. Put the spelling back to save.');
		expect(box(tab, 'id')).toBe('echoes');
		expect(await tab.text(SYSTEM)).toBe(before);
	});

	it('is told of text in an entry that is not saved, which locks nothing', async () => {
		const tab = await variablesTab();
		await tab.open({ write: { kind: 'charm', name: 'Tide step' } });
		await tab.press('Add modifier');
		tab.type('modifier-0-target', 'echo');
		tab.type('modifier-0-amount', '1');
		await pressKey({ page: () => tab.el }, 'variables');
		await pressKey(tab, 'variable echo');
		expect(line(tab, 'id', 'hint')).toContain('Unsaved text in Tide step uses echo.');
		expect(hasBox(tab, 'id')).toBe(true);
	});
});

describe('one that is listed', () => {
	it('saves its name and changes no entry', async () => {
		const tab = await on('armor');
		const [before, core] = [await tab.text(SYSTEM), await tab.text('core-rules.sheetbook')];
		tab.type('name', 'Armor class');
		await tab.press('Save');
		expect(await tab.text(SYSTEM)).toBe(before.replace('"name": "Armor"', '"name": "Armor class"'));
		expect(await tab.text('core-rules.sheetbook')).toBe(core);
	});

	it('says Not saved on its row, under Unsaved, and after a restart', async () => {
		const tab = await on('echo');
		tab.type('heading', 'Sound');
		await tab.press('Back to variables');
		expect(tab.button('Echo, Not saved')).toBeTruthy();
		expect(unsavedRows(tab).map((one) => one.textContent)).toEqual(['EchoVariable in Emberfall']);
		tab.plugin.compendiumDrafts.flush();
		const again = await restarted(tab);
		unsavedRows(again)[0]?.click();
		await settled();
		expect(box(again, 'heading')).toBe('Sound');
	});

	it('keeps its unsaved text where it left its file, whatever is typed while another of its spelling is saved', async () => {
		const tab = await on('echo');
		tab.type('heading', 'Sound');
		await tab.app.vault.modify(tab.file(SYSTEM), gameWith(LISTED.filter(({ id }) => id !== 'echo')));
		await settled();
		await tab.press('Back to variables');
		await tab.press('Add variable');
		tab.type('name', 'Echo');
		const { vault } = tab.app;
		const real = vault.process.bind(vault);
		vault.process = async (file, change) => {
			tab.type('heading', 'Other');
			return real(file, change);
		};
		await tab.press('Save');
		vault.process = real;
		expect(tab.plugin.compendiumDrafts.get(variableTag('emberfall', 'echo'))?.typed).toEqual({ heading: 'Sound' });
		expect(said(tab)).toContain('Not saved. Unsaved text for echo is waiting, from when a file listed it. Save or discard that first.');
		unsavedRows(tab).find((one) => one.textContent?.startsWith('Echo'))?.click();
		await settled();
		expect(box(tab, 'heading')).toBe('Sound');
	});

	it.each([
		['its name in the box', (tab: EditorTab) => pressKey(tab, 'add echo')],
		['Add all in the box', (tab: EditorTab) => pressKey(tab, 'add-all')],
		['Add several', async (tab: EditorTab) => {
			await tab.press('Add several');
			enter(document.querySelector<HTMLTextAreaElement>('.modal textarea')!, 'Echo\nKeel');
			await answer('Add 2');
		}],
	])('keeps its unsaved text where it left its file and is listed again by %s', async (_, add) => {
		const users = bookWith('core-rules', 'Core rules', [using('One', 'echo += 1', 'tide += 1')]);
		const tab = await on('echo', { files: { [SYSTEM]: gameWith(LISTED), 'core-rules.sheetbook': bookWith('core-rules', 'Core rules', []) } });
		tab.type('heading', 'Sound');
		tab.type('also', 'Reply');
		const held = (): unknown => tab.plugin.compendiumDrafts.get(variableTag('emberfall', 'echo'));
		const before = structuredClone(held());
		await tab.app.vault.modify(tab.file(SYSTEM), gameWith(LISTED.filter(({ id }) => id !== 'echo')));
		await tab.app.vault.modify(tab.file('core-rules.sheetbook'), JSON.stringify(users));
		await settled();
		await tab.press('Back to variables');
		await add(tab);
		expect(await tab.text(SYSTEM)).toContain('"id": "echo"');
		expect(held()).toEqual(before);
		tab.plugin.compendiumDrafts.flush();
		const again = await restarted(tab);
		unsavedRows(again).find((one) => one.textContent?.startsWith('Echo'))?.click();
		await settled();
		expect([box(again, 'heading'), again.plugin.compendiumDrafts.get(variableTag('emberfall', 'echo'))]).toEqual(['Sound', before]);
	});

	it('is offered the headings in use, each as the table writes it', () => {
		const heads = ['Defense', 'defense', '', 'Abilities', 'DEFENSE'];
		const system = systemOf({ [SYSTEM]: JSON.parse(gameWith(heads.map((heading, at) => ({ id: `v${at}`, heading })))) as unknown });
		expect(headingsOf(system)).toEqual(['Defense', 'Abilities']);
	});

	it('is asked about where its file came to say something else, and either answer is kept', async () => {
		const tab = await on('echo');
		tab.type('heading', 'Sound');
		await tab.app.vault.modify(tab.file(SYSTEM), (await tab.text(SYSTEM)).replace('"Echo"', '"Reply"'));
		await settled();
		expect(said(tab)).toContain('Echo changed in system.sheetbook since you opened it.');
		expect(line(tab, 'name', 'now')).toBe('The file now says Reply. Saving keeps that.');
		await tab.press('Save my changes');
		expect(await tab.text(SYSTEM)).toContain('"name": "Reply"');
		expect(await tab.text(SYSTEM)).toContain('"heading": "Sound"');
	});

	it('says who else goes by its name, which is allowed', async () => {
		const tab = await on('echo');
		tab.type('name', 'Armor');
		expect(line(tab, 'name', 'hint')).toBe('armor is called Armor too. Both are offered.');
		tab.type('also', 'life');
		expect(line(tab, 'also', 'hint')).toBe('One a line. Modifiers can be written by any of these names. Health is also called Life. Both are offered.');
		await tab.press('Save');
		expect(await tab.text(SYSTEM)).toContain('"also": ["life"]');
	});

	it('that is in another file too says so, and can be saved', async () => {
		const tab = await on('might');
		expect(said(tab)).toContain('My lantern lists it too. This one is used.');
		tab.type('name', 'Strength');
		await tab.press('Save');
		expect(await tab.text(SYSTEM)).toContain('"Strength"');
	});
});

describe('one that is locked', () => {
	it('is text to read that names its book, in a game of the user\'s, until that may be edited', async () => {
		const tab = await on('lull');
		const before = await tab.text('core-rules.sheetbook');
		expect(said(tab)).toContain('Read-onlyThis variable comes from Core rules and cannot be changed here.Allow editing');
		expect(said(tab)).toContain('Used byNot used');
		expect([hasBox(tab, 'name'), tab.has('Save', tab.page()), tab.has('Delete', tab.page()), tab.has('Discard', tab.page())]).toEqual([false, false, false, false]);
		await tab.press('Allow editing');
		await answer('Allow editing');
		tab.type('name', 'Hush');
		await tab.press('Save');
		expect(await tab.text('core-rules.sheetbook')).toBe(before.replace('"Lull"', '"Hush"'));
	});

	it('is the game\'s own in a game that may not be edited', async () => {
		const tab = await on('echo', { games: [] });
		expect(said(tab)).toContain('This variable comes from Emberfall and cannot be changed here.');
		await tab.press('Allow editing');
		expect(document.querySelector('.modal')?.textContent).toContain('Allow editing Emberfall? Saving its name, a kind, a field or a variable then changes its system.sheetbook.');
		await answer('Allow editing');
		expect(hasBox(tab, 'name')).toBe(true);
	});
});

describe('deleting one', () => {
	it('says what comes of it, leads to the next row, and is undone and put back with the old bytes', async () => {
		const tab = await on('armor', { files: { ...LANTERN, [SYSTEM]: gameWith(LISTED) } });
		const before = await tab.text(SYSTEM);
		const delete1 = (): string | null | undefined => tab.page().querySelector('.sheetsmith-compendium-editor-delete span')?.textContent;
		expect(delete1()).toBe('3 entries use it. They keep working, and armor is shown as a name that is not listed.');
		await tab.press('Delete');
		expect(offered()).toBe('Deleted Armor from system.sheetbook. Undo');
		expect(focused()).toBe('variable echo');
		expect(tab.has('Add armor as a variable', tab.page())).toBe(true);
		await undo();
		expect(await tab.text(SYSTEM)).toBe(before);
		expect(title(tab)).toBe('Armor');
		await tab.press('Delete');
		const again = await restarted(tab);
		await again.choose('Game settings');
		expect(said(again)).toContain('ArmorVariable, system.sheetbook');
		await again.press('Put back Armor');
		expect(await again.text(SYSTEM)).toBe(before);
	});

	it('leaves the one another book lists in use, and says so', async () => {
		const tab = await on('might');
		const before = await tab.text(SYSTEM);
		expect(said(tab)).toContain('2 entries use it. They keep working, and the one in My lantern is used instead.');
		await tab.press('Delete');
		expect(offered()).toBe('Deleted Might. The one in My lantern is used now. Undo');
		expect(row(tab, 'Brawn')).toEqual(['Brawn', 'might', '', '2 entries']);
		expect(tab.has('Add might as a variable', tab.page())).toBe(false);
		await undo();
		expect(await tab.text(SYSTEM)).toBe(before);
		expect(title(tab)).toBe('Might');
	});

	it('takes only the first of two in one file', async () => {
		const tab = await on('armor');
		const before = await tab.text(SYSTEM);
		expect(said(tab)).toContain('They keep working, and the other one in system.sheetbook is used instead.');
		await tab.press('Delete');
		expect(row(tab, 'Second armor')?.[1]).toBe('armor');
		await undo();
		expect(await tab.text(SYSTEM)).toBe(before);
	});

	it('leads to the main button past the last', async () => {
		const tab = await on('ward', { files: { [SYSTEM]: gameWith([{ id: 'ward', name: 'Ward' }]) } });
		expect(said(tab)).toContain('No entry uses it.');
		await tab.press('Delete');
		expect(await tab.text(SYSTEM)).toBe(gameWith([]));
		expect([focused(), mainButtons(tab)]).toEqual(['add-first', ['Add the first variable']]);
	});
});
