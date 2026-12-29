// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { CORE_REVISED, CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { EditorTab, enter, openEditorTab } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { WIDE_FILES } from '../test/wide-compendium';

/*
 * A kind's entries as a table (`docs/features/compendium-editor-layout.md`, **The
 * table**, **Every state**). Which columns fit is the stylesheet's, and is looked at
 * in the harness.
 */

const all = (tab: EditorTab, selector: string): HTMLElement[] => Array.from(tab.el.querySelectorAll<HTMLElement>(`.sheetsmith-compendium-editor-entries ${selector}`));
const names = (tab: EditorTab): (string | null)[] => all(tab, '.sheetsmith-compendium-editor-entry').map((one) => one.textContent);
const headings = (tab: EditorTab): (string | null)[] => all(tab, 'thead th').map((one) => one.textContent);
const line = (tab: EditorTab): string | null | undefined => all(tab, '.sheetsmith-compendium-editor-shows > span')[0]?.textContent;
const none = (tab: EditorTab): (string | null)[] => all(tab, '.sheetsmith-compendium-editor-none :is(p, button)').map((one) => one.textContent);
const cells = (tab: EditorTab, tie: string): (string | null)[] => Array.from(tab.row(tie).closest('tr')?.querySelectorAll('td') ?? []).map((one) => one.textContent);
const under = (tab: EditorTab, tie: string): string[] =>
	Array.from(tab.row(tie).closest('tr')?.querySelectorAll('.sheetsmith-compendium-editor-under span') ?? []).map((one) => one.textContent ?? '');
const search = (tab: EditorTab, words: string): void => enter(tab.el.querySelector<HTMLInputElement>('[type="search"]')!, words);
const menu = (tab: EditorTab, which: string): HTMLSelectElement => {
	const [found] = all(tab, `[data-key="menu ${which}"]`);
	if (found === undefined) throw new Error(`no menu "${which}"`);
	return found as HTMLSelectElement;
};
const press = async (tab: EditorTab, key: string): Promise<void> => {
	const [found] = all(tab, `[data-key="${key}"]`);
	if (found === undefined) throw new Error(`nothing is "${key}"`);
	found.click();
	await settled();
};
const kind = async (tab: EditorTab, id: string): Promise<void> => {
	tab.el.querySelector<HTMLElement>(`[data-key="kind ${id}"]`)?.click();
	await settled();
};

afterEach(() => document.body.replaceChildren());

describe('the columns', () => {
	it('are the name, the fields offered as a filter in the kind\'s order, and the book', async () => {
		const tab = await openEditorTab();
		expect(headings(tab)).toEqual(['Name', 'Level', 'Casting time', 'Paths', 'Book']);
		expect(cells(tab, 'core-revised/lantern-ward')).toEqual(['1', '1 reaction', 'Ash, Tide', 'Core rules, revised']);
		const [table] = all(tab, 'table');
		expect(document.getElementById(table?.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Spells');
		expect(all(tab, 'tbody th[scope="row"] button')).toHaveLength(4);
	});

	it('are said again under the name, the number with what it is a number of', async () => {
		const tab = await openEditorTab();
		expect(under(tab, 'core-revised/lantern-ward')).toEqual(['Level 1', '1 reaction', 'Ash, Tide', 'Core rules, revised']);
	});

	it('are five at most, with the rest under the name at every width', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		expect(headings(tab)).toEqual(['Name', 'Rank', 'Slot', 'Weight', 'Attuned', 'Origin', 'Book']);
		expect(cells(tab, 'core-rules/moth-lantern')).toEqual(['1', 'Hand', '2', 'No', 'Lantern court', 'Core rules']);
		// It has no charges, and says nothing of them.
		const said = under(tab, 'core-rules/moth-lantern');
		expect(said).toEqual(['Rank 1', 'Hand', 'Weight 2', 'Attuned: no', 'Lantern court', 'Light', 'Core rules']);
		const always = all(tab, '.sheetsmith-compendium-editor-under span:not([class])').map((one) => one.textContent);
		expect(always).toContain('Light');
		expect(always).toContain('Charges 7');
	});

	it('say how to have more only where there are none and a field may be changed', async () => {
		const hint = (tab: EditorTab): string | undefined => all(tab, '.sheetsmith-compendium-editor-hint')[0]?.textContent ?? undefined;
		const closed = await openEditorTab({ files: WIDE_FILES });
		await kind(closed, 'rumor');
		expect(headings(closed)).toEqual(['Name', 'Book']);
		expect(hint(closed)).toBeUndefined();
		const open = await openEditorTab({ files: WIDE_FILES, games: ['emberfall'] });
		expect(hint(open)).toBeUndefined();
		await kind(open, 'rumor');
		expect(hint(open)).toBe('To add columns, turn on "Offer as a filter" for a field.Edit fields');
		await press(open, 'mark-fields');
		expect(open.view.getState()).toMatchObject({ shown: { page: 'kind', id: 'rumor' } });
	});
});

describe('sorting', () => {
	const sorted = (tab: EditorTab): string[] => all(tab, '[aria-sort]').map((one) => `${one.textContent} ${one.getAttribute('aria-sort')}`);
	const live = async (tab: EditorTab): Promise<string | null | undefined> => {
		await new Promise((resolve) => window.setTimeout(resolve, 60));
		return tab.el.querySelector('[aria-live]')?.textContent;
	};

	it('goes up at the first press of a heading and down at the next, and says so', async () => {
		const tab = await openEditorTab();
		expect(sorted(tab)).toEqual(['Name ascending']);
		await press(tab, 'sort level');
		expect(sorted(tab)).toEqual(['Level ascending']);
		expect(names(tab)).toEqual(['Cinder lash', 'Lantern ward', 'Tide step', 'Tide step, the long way']);
		expect(await live(tab)).toBe('Sorted by Level, lowest first.');
		const [heading] = all(tab, '[data-key="sort level"]');
		heading?.focus();
		await press(tab, 'sort level');
		expect(sorted(tab)).toEqual(['Level descending']);
		// The two of level 2 go by name still.
		expect(names(tab)).toEqual(['Tide step', 'Tide step, the long way', 'Lantern ward', 'Cinder lash']);
		expect(await live(tab)).toBe('Sorted by Level, highest first.');
		expect(document.activeElement).toBe(all(tab, '[data-key="sort level"]')[0]);
		await press(tab, 'sort /name');
		await press(tab, 'sort /name');
		expect(names(tab)[0]).toBe('Tide step, the long way');
		expect(await live(tab)).toBe('Sorted by Name, Z to A.');
	});

	it('puts who has no value last both ways, and settles a tie by name and then by book', async () => {
		const spell = (id: string, name: string, level?: number) => ({ id, kind: 'spell', name, fields: level === undefined ? {} : { level } });
		const tab = await openEditorTab({
			files: {
				'system.json': EMBERFALL_SYSTEM,
				'b.json': { book: { id: 'b', name: 'B' }, entries: [spell('twin', 'Twin', 3), spell('none', 'Bare'), spell('ten', 'Ten', 10)] },
				'a.json': { book: { id: 'a', name: 'A' }, entries: [spell('twin', 'Twin', 3), spell('calm', 'Calm', 3)] },
			},
		});
		const ties = (): (string | undefined)[] => all(tab, '.sheetsmith-compendium-editor-entry').map((one) => one.dataset.key?.slice('entry '.length));
		await press(tab, 'sort level');
		expect(ties()).toEqual(['a/calm', 'a/twin', 'b/twin', 'b/ten', 'b/none']);
		await press(tab, 'sort level');
		expect(ties()).toEqual(['b/ten', 'a/calm', 'a/twin', 'b/twin', 'b/none']);
	});

	it('is one setting with the menu, which a table with no headings sorts by, and each kind\'s own', async () => {
		const tab = await openEditorTab();
		expect(Array.from(menu(tab, 'sort').options).map(({ text }) => text)).toEqual([
			'Name, A to Z', 'Name, Z to A', 'Level, lowest first', 'Level, highest first', 'Casting time, A to Z', 'Casting time, Z to A', 'Paths, A to Z', 'Paths, Z to A', 'Book, A to Z', 'Book, Z to A',
		]);
		enter(menu(tab, 'sort'), 'desc level');
		expect(sorted(tab)).toEqual(['Level descending']);
		await press(tab, 'sort /book');
		expect(menu(tab, 'sort').value).toBe('asc /book');
		await kind(tab, 'knack');
		expect(sorted(tab)).toEqual(['Name ascending']);
		await kind(tab, 'spell');
		expect(sorted(tab)).toEqual(['Book ascending']);
	});
});

describe('what the line over the rows says of the sort', () => {
	/** The words, and the class by which the stylesheet hides them where the heading is there. */
	const by = (tab: EditorTab): (string | null)[] => {
		const said = all(tab, '.sheetsmith-compendium-editor-shows > span > span > span');
		return said.flatMap((one) => [one.textContent, one.className.replace('sheetsmith-compendium-editor-', '')]);
	};

	it('is the field after the count, only for where it has no heading', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await kind(tab, 'creature');
		expect(by(tab)).toEqual([]);
		await press(tab, 'sort level');
		expect(line(tab)).toBe('400 creatures, by Level');
		expect(by(tab)).toEqual([', by Level', 'under-1']);
		expect(all(tab, '.sheetsmith-compendium-editor-foot span')[0]?.textContent).toBe('Showing 100 of 400');
		await press(tab, 'sort level');
		search(tab, 'heron');
		expect(line(tab)).toBe('40 of 400 creatures match, by Level, highest first');
		await press(tab, 'sort habitat');
		expect(by(tab)).toEqual([', by Habitat', 'under-2']);
		await press(tab, 'sort /book');
		expect(by(tab)).toEqual([', by Book', 'under-book']);
		// The live region and the heading say it already.
		expect(all(tab, '[role="status"]')[0]?.textContent).toBe('40 of 400 creatures match');
		// The name's heading is there at every width.
		await press(tab, 'sort /name');
		await press(tab, 'sort /name');
		expect(by(tab)).toEqual([]);
	});

	it('is there at every width for a field that never is a column', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		enter(menu(tab, 'sort'), 'desc charges');
		expect(by(tab)).toEqual([', by Charges, highest first', '']);
	});

	it('comes before what is hidden, and after what is shown', async () => {
		const tab = await openEditorTab();
		await press(tab, 'sort level');
		expect(line(tab)).toBe('4 spells, by Level · 3 replaced hidden');
		await tab.press('Show replaced entries');
		expect(line(tab)).toBe('7 spells, 3 of them replaced, by Level');
	});
});

it('names the kind in the search, by its placeholder and its name alike', async () => {
	const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'system.json': { ...EMBERFALL_SYSTEM, kinds: [...EMBERFALL_SYSTEM.kinds, { id: 'species', name: 'Species', fields: [] }, { id: 'npc', name: 'NPC', fields: [] }] } } });
	const words = (): (string | null | undefined)[] => ['placeholder', 'aria-label'].map((one) => all(tab, '[type="search"]')[0]?.getAttribute(one));
	expect(words()).toEqual(['Search spells', 'Search spells']);
	await kind(tab, 'species');
	expect(words()).toEqual(['Search species', 'Search species']);
	await kind(tab, 'npc');
	expect(words()).toEqual(['Search NPCs', 'Search NPCs']);
});

it('is sorted by name in another game that has a kind of the same id', async () => {
	const tab = await openEditorTab();
	const { folder } = tab.plugin.compendiums;
	await tab.app.vault.createFolder(`${folder}/Saltmarsh`);
	await tab.app.vault.create(`${folder}/Saltmarsh/system.json`, JSON.stringify({ ...EMBERFALL_SYSTEM, system: { id: 'saltmarsh', name: 'Saltmarsh' } }));
	await tab.app.vault.create(`${folder}/Saltmarsh/core-rules.json`, JSON.stringify(CORE_RULES));
	await settled();
	const sorts = (): (string | null)[] => all(tab, '[aria-sort]').map((one) => one.textContent);
	await press(tab, 'sort level');
	enter(tab.el.querySelector<HTMLSelectElement>('[data-key="games"]')!, 'saltmarsh');
	await settled();
	expect([names(tab).length, sorts()]).toEqual([3, ['Name']]);
	enter(tab.el.querySelector<HTMLSelectElement>('[data-key="games"]')!, 'emberfall');
	await settled();
	expect(sorts()).toEqual(['Level']);
});

describe('what is replaced', () => {
	it('is counted where it is hidden, and shown by either of two controls that are one setting', async () => {
		const tab = await openEditorTab();
		const [box] = all(tab, '[data-key="replaced"]') as HTMLInputElement[];
		expect(line(tab)).toBe('4 spells · 3 replaced hidden');
		await tab.press('Show replaced entries');
		expect(line(tab)).toBe('7 spells, 3 of them replaced');
		expect(box?.checked).toBe(true);
		// Their button is where the one that was pressed stood, and keeps the focus.
		expect(document.activeElement?.textContent).toBe('Hide replaced');
		expect(tab.row('core-rules/tide-step').getAttribute('aria-label')).toBe('Tide step, Replaced');
		expect(under(tab, 'core-rules/tide-step')[0]).toBe('Replaced');
		expect(tab.row('core-revised/tide-step').hasAttribute('aria-label')).toBe(false);
		box?.click();
		expect(line(tab)).toBe('4 spells · 3 replaced hidden');
	});

	it('is of what the search and the menus would show', async () => {
		const tab = await openEditorTab();
		search(tab, 'tide');
		expect(line(tab)).toBe('2 of 4 spells match · 1 replaced hidden');
		search(tab, 'cinder');
		expect(line(tab)).toBe('1 of 4 spells match');
		await tab.press('Clear filters');
		expect(line(tab)).toBe('4 spells · 3 replaced hidden');
		expect(document.activeElement).toBe(all(tab, '[type="search"]')[0]);
	});
});

describe('Filter', () => {
	it('opens the menus, one for each field, and counts what is set once it is closed', async () => {
		const tab = await openEditorTab();
		const [button] = all(tab, '[data-key="filter"]');
		const [menus] = all(tab, '.sheetsmith-compendium-editor-filters');
		expect([button?.textContent, button?.getAttribute('aria-expanded'), menus?.hidden]).toEqual(['Filter', 'false', true]);
		await tab.press('Filter');
		expect([button?.getAttribute('aria-expanded'), menus?.hidden]).toEqual(['true', false]);
		expect(button?.getAttribute('aria-controls')).toBe(menus?.id);
		expect(all(tab, '.sheetsmith-compendium-editor-filter label').map((one) => one.textContent)).toEqual(['Book', 'Level', 'Casting time', 'Paths', 'Sort by']);
		enter(menu(tab, 'paths'), 'Tide');
		enter(menu(tab, 'level'), '2');
		expect(names(tab)).toEqual(['Tide step', 'Tide step, the long way']);
		await tab.press('Filter');
		expect(button?.textContent).toBe('Filter (2)');
	});

	it('lets the fields\' menus go with the kind, and keeps the search and the book', async () => {
		const tab = await openEditorTab();
		search(tab, 'oath');
		enter(menu(tab, 'book'), 'my-table');
		enter(menu(tab, 'level'), '2');
		await kind(tab, 'knack');
		expect(names(tab)).toEqual(['Salt oath']);
		expect(all(tab, '[data-key="filter"]')[0]?.textContent).toBe('Filter (1)');
		await kind(tab, 'spell');
		expect(menu(tab, 'level').value).toBe('');
	});
});

it('writes every count over the rows one way', async () => {
	const entries = Array.from({ length: 1200 }, (_, at) => ({ id: `s${at}`, kind: 'spell', name: `${at < 1000 ? 'Fog' : 'Salt'} ${at}` }));
	const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM, 'many.json': { book: { id: 'many', name: 'Many' }, entries } } });
	search(tab, 'fog');
	expect(all(tab, '.sheetsmith-compendium-editor-shows span')[0]?.textContent).toBe('1,000 of 1,200 spells match');
	expect(all(tab, '.sheetsmith-compendium-editor-foot span')[0]?.textContent).toBe('Showing 100 of 1,000');
});

describe('several hundred entries', () => {
	it('draws a hundred of them, and searches and sorts all', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await kind(tab, 'creature');
		expect(names(tab)).toHaveLength(100);
		expect(all(tab, '.sheetsmith-compendium-editor-foot span')[0]?.textContent).toBe('Showing 100 of 400');
		await press(tab, 'sort level');
		await press(tab, 'sort level');
		expect(names(tab)[0]).toBe('Ashen ibis');
		expect(cells(tab, 'bestiary/ashen-ibis')[0]).toBe('8');
		for (let page = 0; page < 3; page++) await press(tab, 'more');
		expect(names(tab)).toHaveLength(400);
		expect(names(tab).slice(-40).every((name) => name?.includes('jackdaw'))).toBe(true);
		search(tab, 'kelpwound toad');
		expect(none(tab)[0]).toBe('No creatures match.');
		search(tab, 'jackdaw kelpwound');
		expect(line(tab)).toBe('4 of 400 creatures match, by Level, highest first');
	});
});

describe('with no row to show', () => {
	const EMPTY = { book: { id: 'empty', name: 'Empty' }, entries: [] };

	it('says a kind has none, and offers its first and its fields', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await kind(tab, 'vow');
		expect(none(tab)).toEqual(['Emberfall has no vows yet.', 'Write the first vow', 'Edit fields']);
		expect(all(tab, '[role="status"]')[0]?.textContent).toBe('Emberfall has no vows yet.');
		await press(tab, 'write-first');
		expect(tab.view.getState()).toMatchObject({ kind: 'vow', shown: { page: 'draft' } });
	});

	it('says a book has none of the kind', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'empty.json': EMPTY } });
		enter(menu(tab, 'book'), 'empty');
		expect(none(tab)).toEqual(['Empty has no spells yet.', 'New spell', 'Clear filters']);
	});

	it('says all that would be there is replaced, and shows it', async () => {
		const tab = await openEditorTab();
		enter(menu(tab, 'book'), 'core-rules');
		expect(none(tab)).toEqual(['All 3 spells in Core rules are replaced by other entries.', 'Show replaced entries', 'New spell']);
		await press(tab, 'show-replaced');
		expect(names(tab)).toEqual(['Ember lash', 'Lantern ward', 'Tide step']);
		expect(document.activeElement).toBe(tab.row('core-rules/ember-lash'));
		await tab.press('Hide replaced');
		search(tab, 'step');
		expect(none(tab)[0]).toBe('1 spell matches, and it is replaced.');
		search(tab, 't');
		expect(none(tab)[0]).toBe('2 spells match, and all are replaced.');
	});

	it('says so of the only one there is', async () => {
		const [lash] = CORE_RULES.entries;
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM, 'core-rules.json': { ...CORE_RULES, entries: [lash] }, 'core-revised.json': CORE_REVISED } });
		enter(menu(tab, 'book'), 'core-rules');
		expect(none(tab)[0]).toBe('The only spell in Core rules is replaced by another entry.');
	});

	it('says nothing matches, and hands the name over to a new one', async () => {
		const tab = await openEditorTab();
		search(tab, 'Moonrise');
		expect(none(tab)).toEqual(['No spells match.', 'Clear filters', 'New spell']);
		await press(tab, 'new-again');
		expect(tab.control('name').value).toBe('Moonrise');
	});

	it('points to the problems wherever there are any', async () => {
		const tab = await openEditorTab({ files: { ...EMBERFALL_FILES, 'empty.json': EMPTY, 'broken.json': '{' } });
		const missing = 'Something may be missing. See Problems.';
		enter(menu(tab, 'book'), 'core-rules');
		expect(none(tab)).toContain(missing);
		enter(menu(tab, 'book'), 'empty');
		expect(none(tab)).toContain(missing);
		enter(menu(tab, 'book'), '');
		search(tab, 'Moonrise');
		expect(none(tab)).toContain(missing);
		await tab.press('Clear filters');
		expect(all(tab, 'p')).toEqual([]);
	});
});

describe('a row', () => {
	it('says text waits for it, and opens wherever it is pressed', async () => {
		const tab = await openEditorTab();
		await tab.open({ entry: 'my-table/long-tide-step' });
		tab.type('field-range', '45 paces');
		await tab.press('Back to spells');
		expect(tab.row('my-table/long-tide-step').getAttribute('aria-label')).toBe('Tide step, the long way, Not saved');
		expect(under(tab, 'my-table/long-tide-step')[0]).toBe('Not saved');
		tab.row('core-revised/tide-step').closest('tr')?.querySelector<HTMLElement>('td:last-child')?.click();
		await settled();
		expect(tab.view.getState()).toMatchObject({ shown: { page: 'entry', tie: 'core-revised/tide-step' } });
	});

	it('says its value in the file\'s own words', async () => {
		const own = { ...MY_TABLE, entries: [{ id: 'x', kind: 'spell', name: 'X', fields: { level: '2, or 3', paths: ['Tide', 'Salt'] } }] };
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM, 'homebrew/my-table.json': own } });
		expect(cells(tab, 'my-table/x').slice(1)).toEqual(['', 'Tide, Salt', 'My table']);
	});
});
