// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CORE_RULES, EMBERFALL_FILES } from '../test/compendium-example';
import { chooseFile, EditorTab, enter, heard, openEditorTab, pick, restarted, tick, undo, unsavedRows } from '../test/compendium-editor-tab';
import { EMBERFALL_PATH, settled } from '../test/emberfall-vault';
import { SPELLS, SPELLS_NEXT, textOf } from '../test/import-example';
import { bookOf, gameOf } from '../test/many-books';
import { Notice } from '../test/obsidian-stub';
import { WIDE_FILES } from '../test/wide-compendium';

/*
 * A book that is open: what its table is set to, what goes back to it, and what
 * becomes of it as its files change (`docs/features/compendium-editor-layout.md`,
 * **A book's page**, **Going back, and where focus goes**).
 */

const entries = (tab: EditorTab): HTMLElement => tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries')!;
const names = (tab: EditorTab): (string | null)[] => Array.from(entries(tab).querySelectorAll('.sheetsmith-compendium-editor-entry')).map((one) => one.textContent);
const search = (tab: EditorTab): HTMLInputElement => entries(tab).querySelector<HTMLInputElement>('[type="search"]')!;
const key = (tab: EditorTab, which: string): HTMLElement => {
	const found = entries(tab).querySelector<HTMLElement>(`[data-key="${which}"]`);
	if (found === null) throw new Error(`nothing is "${which}"`);
	return found;
};
const line = (tab: EditorTab): string | null | undefined => entries(tab).querySelector('.sheetsmith-compendium-editor-shows')?.textContent;
const status = (tab: EditorTab): string | null | undefined => entries(tab).querySelector('[role="status"]')?.textContent;
const heading = (tab: EditorTab): string | null | undefined => entries(tab).querySelector('h3')?.textContent;
const tabs = (tab: EditorTab): (string | null)[] => Array.from(entries(tab).querySelectorAll('[role="tab"]')).map((one) => one.getAttribute('aria-label'));
const open = (tab: EditorTab): string | null | undefined => entries(tab).querySelector('[role="tab"][aria-selected="true"]')?.getAttribute('aria-label');
const focused = (): string | null => {
	const at = document.activeElement;
	return at === null ? null : (at.getAttribute('aria-label') ?? heard(at));
};
const page = (tab: EditorTab): string | null | undefined => tab.page().querySelector('h3')?.textContent;
const change = async (tab: EditorTab, path: string, value: unknown): Promise<void> => {
	await tab.app.vault.modify(tab.file(path), JSON.stringify(value));
	await settled();
};
async function toBook(tab: EditorTab, id: string): Promise<void> {
	tab.el.querySelector<HTMLElement>(`.sheetsmith-compendium-editor-side [data-key="book ${id}"]`)?.click();
	await settled();
}
const click = async (one: HTMLElement): Promise<void> => {
	one.focus();
	one.click();
	await settled();
};

const GAME = gameOf(['Spell', 'Relic', 'Vow'], { Core: { spell: 3, relic: 2, vow: 1 }, Songs: { spell: 2 }, Bare: {} });

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('the table of a book', () => {
	it('has no Book column, no Book under a name, no Book filter and no Show', async () => {
		const tab = await openEditorTab();
		await tab.press('Core rules, read-only, 5 entries');
		expect(Array.from(entries(tab).querySelectorAll('thead th'), (one) => heard(one))).toEqual(['Name', 'Level', 'Casting time', 'Paths']);
		expect(entries(tab).querySelector('.sheetsmith-compendium-editor-under-book')).toBeNull();
		expect(Array.from(entries(tab).querySelectorAll('[data-key^="filter "]'), (one) => (one as HTMLElement).dataset.key)).toEqual(['filter level', 'filter casting', 'filter paths']);
		expect(entries(tab).querySelector('[data-key="replaced"], [data-key="show-replaced"]')).toBeNull();
		expect(entries(tab).textContent).not.toMatch(/Hide replaced|Show replaced/);
	});

	it('has every replaced entry, each with what stands in its place in the end', async () => {
		const tab = await openEditorTab();
		await tab.press('Core rules, read-only, 5 entries');
		expect(names(tab)).toEqual(['Ember lash', 'Lantern ward', 'Tide step']);
		expect(tab.row('core-rules/ember-lash').getAttribute('aria-label')).toBe('Ember lash, Replaced by Cinder lash (Core rules, revised)');
		// On the line of the name, by the book alone: the name it is called by has the whole of it.
		expect(tab.row('core-rules/lantern-ward').parentElement?.className).toBe('sheetsmith-compendium-editor-replaced');
		expect(tab.row('core-rules/lantern-ward').nextElementSibling?.textContent).toBe('Replaced by Core rules, revised');
		expect([line(tab), status(tab)]).toEqual(['', '3 spells, all replaced']);
		// The kind still hides them.
		await tab.press('Spells, 4 entries');
		expect(names(tab)).not.toContain('Ember lash');
	});

	it('says nothing over it at rest, and else how it is sorted or what a search left', async () => {
		const tab = await openEditorTab({ files: { ...GAME, 'later.sheetbook': { ...bookOf('Later', {}), entries: [{ id: 'one', kind: 'spell', name: 'One', replaces: 'core/spell-1' }] } }, own: [] });
		await toBook(tab, 'songs');
		expect([line(tab), status(tab)]).toEqual(['', '2 spells']);
		key(tab, 'sort level').click();
		// The sort alone, for where its heading is not in sight.
		expect(entries(tab).querySelector('.sheetsmith-compendium-editor-shows')?.classList.contains('sheetsmith-compendium-editor-shows-sort')).toBe(true);
		await toBook(tab, 'core');
		expect([line(tab), status(tab)]).toEqual(['3 spells, 1 of them replaced, by Level', '3 spells, 1 of them replaced']);
		// All of it for the same widths: the count goes with the sort.
		expect(entries(tab).querySelector('.sheetsmith-compendium-editor-shows')?.classList.contains('sheetsmith-compendium-editor-shows-sort')).toBe(true);
		enter(search(tab), 'spell 1');
		expect(line(tab)).toContain('1 of 3 spells match, 1 of them replaced');
		expect(tab.has('Clear filters')).toBe(true);
	});

	it('names a book once where two of one name replace an entry, and says which entries to who hears it', async () => {
		const over = (id: string, name: string): unknown => ({ ...bookOf('House rules', {}), book: { id, name: 'House rules' }, entries: [{ id: 'one', kind: 'spell', name, replaces: 'core/spell-1' }] });
		const tab = await openEditorTab({ files: { ...GAME, 'a.sheetbook': over('a', 'One'), 'b.sheetbook': over('b', 'Two') }, own: [] });
		await toBook(tab, 'core');
		const row = tab.row('core/spell-1');
		expect(row.nextElementSibling?.textContent).toBe('Replaced by House rules');
		expect(row.getAttribute('aria-label')).toMatch(/^Core spell 1, Replaced by .*\(House rules\)$/);
	});

	it('says Not saved under the name, and what replaces it beside it', async () => {
		const tab = await openEditorTab();
		await tab.plugin.ownBooks.mark('emberfall', 'core-rules');
		await toBook(tab, 'core-rules');
		await tab.open({ entry: 'core-rules/ember-lash' });
		tab.type('name', 'Ember lash, again');
		await toBook(tab, 'core-rules');
		const row = tab.row('core-rules/ember-lash').closest('th');
		expect(row?.querySelector('.sheetsmith-compendium-editor-replaced')?.textContent).toBe('Ember lashReplaced by Core rules, revised');
		expect(Array.from(row?.querySelectorAll('.sheetsmith-compendium-editor-mark') ?? [], (one) => one.textContent)).toEqual(['Not saved']);
		expect(tab.row('core-rules/ember-lash').getAttribute('aria-label')).toBe('Ember lash, Not saved, Replaced by Cinder lash (Core rules, revised)');
	});

	it('is sorted as the kind is, both ways, and by name where that is by Book', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		key(tab, 'sort level').click();
		key(tab, 'sort level').click();
		await toBook(tab, 'core');
		expect(names(tab)).toEqual(['Core spell 3', 'Core spell 2', 'Core spell 1']);
		key(tab, 'sort /name').click();
		await tab.press('Spells, 5 entries');
		expect(names(tab)[0]).toBe('Core spell 1');
		key(tab, 'sort /book').click();
		await toBook(tab, 'core');
		expect(entries(tab).querySelector('[aria-sort]')?.textContent).toContain('Name');
	});

	it('says that nothing matches, with New spell only where the book may be edited', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/core'] });
		const none = (): (string | null)[] => Array.from(entries(tab).querySelectorAll('.sheetsmith-compendium-editor-none :is(p, button)')).map((one) => one.textContent);
		await toBook(tab, 'core');
		enter(search(tab), 'zzz');
		expect(none()).toEqual(['No spells match.', 'Clear filters', 'New spell']);
		await toBook(tab, 'songs');
		enter(search(tab), 'zzz');
		expect(none()).toEqual(['No spells match.', 'Clear filters']);
		await tab.press('Clear filters');
		expect([names(tab).length, document.activeElement === search(tab)]).toEqual([2, true]);
	});
});

describe('what is set in a book', () => {
	it('is not set over a kind, nor the other way, and another book starts with none', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		enter(search(tab), 'songs');
		tick(tab, 'level', '1');
		await toBook(tab, 'core');
		expect([search(tab).value, names(tab).length, key(tab, 'filter').textContent]).toEqual(['', 3, 'Filter']);
		enter(search(tab), 'spell 2');
		await toBook(tab, 'songs');
		expect([search(tab).value, names(tab).length]).toEqual(['', 2]);
		await tab.press('Spells, 5 entries');
		expect([search(tab).value, names(tab), key(tab, 'filter').textContent]).toEqual(['songs', ['Songs spell 2'], 'Filter (1)']);
	});

	it('keeps the search and lets go of the fields\' filters in another tab', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		enter(search(tab), '1');
		tick(tab, 'level', '0');
		await tab.press('Relics, 2 entries', entries(tab));
		expect([search(tab).value, names(tab), key(tab, 'filter').textContent]).toEqual(['1', ['Core relic 1'], 'Filter']);
	});

	it('leaves only what every filter that is set has', async () => {
		const half = { id: 'half', name: 'Half', type: 'text', filter: true };
		const level = { id: 'level', name: 'Level', type: 'number', filter: true };
		const tab = await openEditorTab({
			files: {
				'system.json': { system: { id: 'emberfall', name: 'Emberfall' }, kinds: [{ id: 'spell', name: 'Spell', fields: [level, half] }] },
				'core.json': {
					book: { id: 'core', name: 'Core' },
					entries: ['a', 'b', 'c', 'd'].map((id, at) => ({ id, kind: 'spell', name: id, fields: { level: at % 2, half: at < 2 ? 'First' : 'Second' } })),
				},
			},
			own: [],
		});
		await toBook(tab, 'core');
		tick(tab, 'half', 'First');
		expect(names(tab)).toEqual(['a', 'b']);
		tick(tab, 'level', '1');
		expect(names(tab)).toEqual(['b']);
		tick(tab, 'half', 'First');
		expect(names(tab)).toEqual(['b', 'd']);
	});

	it('stays as the row of the open book is pressed', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		await tab.press('Relics, 2 entries', entries(tab));
		enter(search(tab), '1');
		await toBook(tab, 'core');
		expect([open(tab), search(tab).value]).toEqual(['Relics, 2 entries', '1']);
	});
});

describe('going back to a book', () => {
	it('is to the same tab, row, scroll, sort, search, filters and number of rows', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await toBook(tab, 'bestiary');
		enter(search(tab), 'e');
		await tab.press('Filter');
		for (const level of ['0', '1', '2', '3', '4', '5', '6']) tick(tab, 'level', level);
		key(tab, 'sort level').click();
		key(tab, 'sort level').click();
		key(tab, 'more').click();
		await settled();
		const was = names(tab);
		expect(was).toHaveLength(200);
		const row = entries(tab).querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-entry')[150]!;
		const which = row.dataset.key ?? '';
		entries(tab).scrollTop = 4321;
		await click(row);
		expect(focused()).toBe(row.textContent);
		// An element that is not displayed loses where it stood.
		entries(tab).scrollTop = 0;
		await tab.press('Back to Bestiary');
		expect([names(tab), entries(tab).scrollTop, search(tab).value]).toEqual([was, 4321, 'e']);
		expect(entries(tab).querySelector('[aria-sort]')?.getAttribute('aria-sort')).toBe('descending');
		expect(key(tab, 'filter').getAttribute('aria-expanded')).toBe('true');
		expect(key(tab, 'filter level').textContent).toBe('Level: 0, 1 and 5 more');
		expect(document.activeElement).toBe(key(tab, CSS.escape(which)));
	});

	it('is to the row of the original from a copy made of it, wherever that is saved', async () => {
		const tab = await openEditorTab();
		await tab.press('Core rules, read-only, 5 entries');
		await click(tab.row('core-rules/lantern-ward'));
		await tab.press('Edit a copy');
		expect(tab.control('name').value).toBe('Lantern ward');
		await tab.press('Save');
		await tab.press('Back to Core rules');
		expect(heading(tab)).toBe('Core rules');
		expect(document.activeElement).toBe(tab.row('core-rules/lantern-ward'));
	});

	it('is to what led to it from the kind\'s page and from an import begun there', async () => {
		const bare = gameOf(['Spell'], { Core: { spell: 2 } });
		const system = bare['system.sheetbook'] as { kinds: { fields: object[] }[] };
		const plain = { ...system, kinds: system.kinds.map((kind) => ({ ...kind, fields: [{ id: 'text', name: 'Text', type: 'prose' }] })) };
		const core = { ...bookOf('Core', { spell: 2 }), import: { file: 'core.json', list: [], kind: 'spell', name: ['name'], id: ['id'], fields: [], keys: [['name']] } };
		const tab = await openEditorTab({ files: { 'system.sheetbook': plain, 'core.sheetbook': core }, own: [], games: ['emberfall'] });
		await toBook(tab, 'core');
		await click(key(tab, 'mark-fields'));
		expect(page(tab)).toBe('Spell');
		await tab.press('Back to Core');
		expect([heading(tab), document.activeElement === key(tab, 'mark-fields')]).toEqual(['Core', true]);
		await tab.press('Update from a file');
		await tab.press('Back to Core');
		expect([heading(tab), focused()]).toEqual(['Core', 'Update from a file']);
	});

	it('is from an entry of it opened under Unsaved or by Undo, on the tab of its kind', async () => {
		const tab = await openEditorTab();
		await tab.press('My table, 2 entries');
		await tab.press('Knacks, 1 entry', entries(tab));
		await click(tab.row('my-table/salt-oath'));
		tab.type('field-rank', '3');
		await tab.press('Back to My table');
		await tab.press('Spells, 1 entry', entries(tab));
		const [row] = unsavedRows(tab);
		await click(row!);
		await tab.press('Back to My table');
		expect([open(tab), focused()]).toEqual(['Knacks, 1 entry', 'Salt oath, Not saved']);
		await click(tab.row('my-table/salt-oath'));
		await tab.press('Delete');
		// Its tab went with it, and the last there is took its place.
		expect([open(tab), focused(), tabs(tab)]).toEqual(['Spells, 1 entry', 'Spells, 1 entry', ['Spells, 1 entry']]);
		await undo();
		expect(page(tab)).toBe('Salt oath');
		await tab.press('Back to My table');
		// With what was typed in it, which the Undo has kept.
		expect([open(tab), focused()]).toEqual(['Knacks, 1 entry', 'Salt oath, Not saved']);
	});

	it('is not from an entry of another book, nor from one opened from outside the tab', async () => {
		const tab = await openEditorTab({ own: ['emberfall/my-table', 'emberfall/core-revised'] });
		await tab.press('Core rules, revised, 3 entries');
		await click(tab.row('core-revised/tide-step'));
		tab.type('field-range', '16 paces');
		await tab.press('My table, 2 entries');
		await click(unsavedRows(tab)[0]!);
		await tab.press('Back to spells');
		expect([heading(tab), document.activeElement === tab.row('core-revised/tide-step')]).toEqual(['Spells', true]);
		await tab.press('My table, 2 entries');
		await tab.open({ entry: 'my-table/salt-oath' });
		await tab.press('Back to knacks');
		expect(heading(tab)).toBe('Knacks');
	});

	it('is with the search let go only for an entry it would hide that was begun there', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/songs'] });
		await toBook(tab, 'songs');
		enter(search(tab), 'spell 1');
		await click(tab.row('songs/spell-1'));
		tab.type('name', 'Renamed');
		await tab.press('Save');
		await tab.press('Back to Songs');
		// As in a kind's table: it is gone from what was searched for, and that stays.
		expect([search(tab).value, names(tab)]).toEqual(['spell 1', []]);
	});
});

describe('going back from a new entry', () => {
	it('keeps what the book is searched and filtered for after New spell, and lets go of it for a kind it had none of', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/songs'] });
		await toBook(tab, 'songs');
		enter(search(tab), 'spell 2');
		tick(tab, 'level', '1');
		const set = (): unknown[] => [search(tab).value, key(tab, 'filter level').textContent];
		await tab.press('New spell');
		tab.type('name', 'Low water');
		await tab.press('Save');
		await tab.press('Back to Songs');
		expect([set(), names(tab), open(tab)]).toEqual([['spell 2', 'Level: 1'], ['Songs spell 2'], 'Spells, 3 entries']);
		await pick(tab, 'book-more', 'New vow');
		tab.type('name', 'Low water');
		await tab.press('Save');
		await tab.press('Back to Songs');
		expect([search(tab).value, focused(), open(tab)]).toEqual(['', 'Low water', 'Vows, 1 entry']);
	});
});

describe('an open book', () => {
	it('takes focus to a new tab once, and leaves it where it is as anything else is drawn again', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		await tab.press('Relics, 2 entries', entries(tab));
		tab.row('core/relic-1').focus();
		await change(tab, 'core.sheetbook', bookOf('Core', { spell: 3, vow: 1 }));
		expect(focused()).toBe('Vows, 1 entry');
		search(tab).focus();
		await tab.plugin.ownBooks.mark('emberfall', 'songs');
		await settled();
		expect(document.activeElement).toBe(search(tab));
		tab.row('core/vow-1').focus();
		await change(tab, 'songs.sheetbook', bookOf('Songs', { spell: 1 }));
		expect(document.activeElement).toBe(tab.row('core/vow-1'));
	});

	it('is told on the way back that a tab went, whatever was drawn since', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		await tab.press('Relics, 2 entries', entries(tab));
		await click(tab.row('core/relic-1'));
		await change(tab, 'core.sheetbook', bookOf('Core', { spell: 3, vow: 1 }));
		await change(tab, 'songs.sheetbook', bookOf('Songs', { spell: 1 }));
		await tab.press('Back to Core');
		expect(focused()).toBe('Vows, 1 entry');
	});

	it('takes focus to its sentence on the way back from an entry whose whole book is gone', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		await click(tab.row('core/spell-2'));
		await tab.app.vault.delete(tab.file('core.sheetbook'));
		await settled();
		await tab.press('Back to Core');
		expect(focused()).toBe('Core is no longer in Emberfall.');
	});

	it('is gone where its file says another id, or left the game\'s folder', async () => {
		const gone = (tab: EditorTab): boolean => entries(tab).textContent?.includes('Core is no longer in Emberfall.') === true;
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		await change(tab, 'core.sheetbook', { ...bookOf('Core', { spell: 3 }), book: { id: 'other', name: 'Other' } });
		expect([gone(tab), tab.has('Other, read-only, 3 entries')]).toEqual([true, true]);
		await change(tab, 'core.sheetbook', bookOf('Core', { spell: 3 }));
		expect([heading(tab), open(tab)]).toEqual(['Core', 'Spells, 3 entries']);
		await tab.app.vault.rename(tab.file('core.sheetbook'), 'core.sheetbook');
		await settled();
		expect(gone(tab)).toBe(true);
	});

	it('stays as its file is renamed or moved within the game, and takes a new name', async () => {
		const tab = await openEditorTab();
		await tab.press('Core rules, read-only, 5 entries');
		await tab.press('Knacks, 2 entries', entries(tab));
		await tab.app.vault.rename(tab.file('core-rules.json'), `${EMBERFALL_PATH}/homebrew/other.json`);
		await settled();
		expect([heading(tab), open(tab)]).toEqual(['Core rules', 'Knacks, 2 entries']);
		await change(tab, 'homebrew/other.json', { ...CORE_RULES, book: { id: 'core-rules', name: 'The old rules' } });
		expect([heading(tab), open(tab), tab.has('The old rules, read-only, 5 entries')]).toEqual(['The old rules', 'Knacks, 2 entries', true]);
	});

	it('says it is gone, with the way to the rest, and is there again once its file is', async () => {
		const tab = await openEditorTab();
		await tab.press('Core rules, read-only, 5 entries');
		await tab.press('Knacks, 2 entries', entries(tab));
		tab.row('core-rules/ward-training').focus();
		const held = await tab.text('core-rules.json');
		await tab.app.vault.delete(tab.file('core-rules.json'));
		await settled();
		expect(Array.from(entries(tab).querySelectorAll('.sheetsmith-compendium-editor-none p'), (one) => one.textContent)).toEqual(['Core rules is no longer in Emberfall.']);
		expect(document.activeElement?.textContent).toBe('Core rules is no longer in Emberfall.');
		expect(status(tab)).toBe('Core rules is no longer in Emberfall.');
		await tab.app.vault.create(`${EMBERFALL_PATH}/core-rules.json`, held);
		await settled();
		expect([heading(tab), open(tab)]).toEqual(['Core rules', 'Knacks, 2 entries']);
		await tab.app.vault.delete(tab.file('core-rules.json'));
		await settled();
		await tab.press('See all books');
		expect(page(tab)).toBe('Books');
	});

	it('says that something may be missing where its only file cannot be read', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		await tab.app.vault.modify(tab.file('core.sheetbook'), '{');
		await settled();
		expect(Array.from(entries(tab).querySelectorAll('.sheetsmith-compendium-editor-none p'), (one) => one.textContent)).toEqual(['Core is no longer in Emberfall.', 'Something may be missing. See Problems.']);
	});

	it('opens the tab that took the place of one whose last entry went, or the last, with whoever was in its table on it', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		await tab.press('Relics, 2 entries', entries(tab));
		tab.row('core/relic-1').focus();
		await change(tab, 'core.sheetbook', bookOf('Core', { spell: 3, vow: 1 }));
		expect([open(tab), focused()]).toEqual(['Vows, 1 entry', 'Vows, 1 entry']);
		tab.row('core/vow-1').focus();
		await change(tab, 'core.sheetbook', bookOf('Core', { spell: 3 }));
		expect([open(tab), focused()]).toEqual(['Spells, 3 entries', 'Spells, 3 entries']);
		tab.row('core/spell-1').focus();
		await change(tab, 'core.sheetbook', bookOf('Core', {}));
		expect([tabs(tab), focused(), entries(tab).textContent?.includes('Core has no entries yet.')]).toEqual([[], 'Core', true]);
	});

	it('gains a tab in its place as a file does, with the open one still open', async () => {
		const tab = await openEditorTab({ files: gameOf(['Spell', 'Relic', 'Vow'], { Core: { spell: 1, vow: 1 } }), own: [] });
		await toBook(tab, 'core');
		await tab.press('Vows, 1 entry', entries(tab));
		await change(tab, 'core.sheetbook', bookOf('Core', { spell: 1, relic: 1, vow: 1 }));
		expect([tabs(tab), open(tab)]).toEqual([['Spells, 1 entry', 'Relics, 1 entry', 'Vows, 1 entry'], 'Vows, 1 entry']);
	});

	it('loses the tab and the count of a kind that is deleted', async () => {
		const tab = await openEditorTab({ files: GAME, own: [] });
		await toBook(tab, 'core');
		const system = GAME['system.sheetbook'] as { kinds: { id: string }[] };
		await change(tab, 'system.sheetbook', { ...system, kinds: system.kinds.filter(({ id }) => id !== 'relic') });
		expect([tabs(tab), tab.has('Core, read-only, 4 entries')]).toEqual([['Spells, 3 entries', 'Vows, 1 entry'], true]);
	});

	it('adds nothing for an entry that is not saved, and says of a saved one that it has text waiting', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/songs'] });
		await toBook(tab, 'songs');
		await pick(tab, 'book-more', 'New vow');
		tab.type('name', 'Low water');
		await tab.press('Back to Songs');
		expect([tabs(tab), tab.has('Unsaved, 1') || unsavedRows(tab).length === 1]).toEqual([['Spells, 2 entries'], true]);
		await click(tab.row('songs/spell-1'));
		tab.type('field-level', '7');
		await tab.press('Back to Songs');
		expect(focused()).toBe('Songs spell 1, Not saved');
	});

	it('is on the same tab with its search after an update, and Show the entries has its first row', async () => {
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_FILES['system.json'] }, own: [] });
		await tab.press('Import a book');
		await chooseFile(tab, textOf(SPELLS), 'emberfall-spells.json');
		tab.type('kind', 'spell');
		await settled();
		await tab.press('Import 12 entries');
		await tab.press('Show the entries');
		expect([heading(tab), open(tab), document.activeElement?.classList.contains('sheetsmith-compendium-editor-entry')]).toEqual(['Emberfall spells', 'Spells, 12 entries', true]);
		enter(search(tab), 'a');
		await tab.press('Update from a file');
		await chooseFile(tab, textOf(SPELLS_NEXT), 'emberfall-spells-2.json');
		await tab.press('Update', tab.page());
		await tab.press('Back to Emberfall spells');
		expect([search(tab).value, open(tab)]).toEqual(['a', 'Spells, 13 entries']);
	});

	it('is open with nothing set by Show the entries after an update', async () => {
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_FILES['system.json'] }, own: [] });
		await tab.press('Import a book');
		await chooseFile(tab, textOf(SPELLS), 'emberfall-spells.json');
		tab.type('kind', 'spell');
		await settled();
		await tab.press('Import 12 entries');
		await tab.press('Show the entries');
		enter(search(tab), 'zzz');
		await tab.press('Update from a file');
		await chooseFile(tab, textOf(SPELLS_NEXT), 'emberfall-spells-2.json');
		await tab.press('Update', tab.page());
		await tab.press('Show the entries');
		expect([heading(tab), open(tab), search(tab).value, names(tab).length]).toEqual(['Emberfall spells', 'Spells, 13 entries', '', 13]);
		expect(document.activeElement).toBe(entries(tab).querySelector('.sheetsmith-compendium-editor-entry'));
	});

	it('is there again after a restart with its tab, behind an entry of it too, and on its first where that kind is gone', async () => {
		const tab = await openEditorTab({ files: GAME, own: ['emberfall/core'] });
		await toBook(tab, 'core');
		await tab.press('Vows, 1 entry', entries(tab));
		await click(tab.row('core/vow-1'));
		const state = JSON.parse(JSON.stringify(tab.view.getState())) as Record<string, unknown>;
		expect(state).toMatchObject({ openBook: { id: 'core', kind: 'vow' }, shown: { page: 'entry', tie: 'core/vow-1' } });
		const again = await restarted(tab);
		await again.view.setState(state, { history: false });
		await settled();
		expect(page(again)).toBe('Core vow 1');
		await again.press('Back to Core');
		expect([open(again), document.activeElement === again.row('core/vow-1')]).toEqual(['Vows, 1 entry', true]);

		await change(tab, 'core.sheetbook', bookOf('Core', { spell: 3, relic: 2 }));
		const last = await restarted(tab);
		await last.view.setState({ ...state, shown: { page: 'none' } }, { history: false });
		await settled();
		expect([heading(last), open(last)]).toEqual(['Core', 'Spells, 3 entries']);
		await last.view.setState({ ...state, shown: { page: 'none' }, openBook: { id: 'lost' } }, { history: false });
		await settled();
		expect(entries(last).textContent).toContain('lost is no longer in Emberfall.');
	});
});
