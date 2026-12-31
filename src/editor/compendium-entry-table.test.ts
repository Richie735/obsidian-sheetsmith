// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CORE_REVISED, CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { EditorTab, enter, openEditorTab, tick } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { watchListeners } from '../test/listeners';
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
const sortMenu = (tab: EditorTab): HTMLSelectElement => {
	const [found] = all(tab, '[data-key="menu sort"]');
	if (found === undefined) throw new Error('no Sort by');
	return found as HTMLSelectElement;
};
const filter = (tab: EditorTab, which: string): HTMLButtonElement => {
	const [found] = all(tab, `[data-key="filter ${which}"]`);
	if (found === undefined) throw new Error(`no filter "${which}"`);
	return found as HTMLButtonElement;
};
/** The words of every filter's button, in their order. */
const filters = (tab: EditorTab): (string | null)[] => all(tab, '.sheetsmith-compendium-editor-filter-button').map((one) => one.textContent);
/** The open list, by its name and its boxes, a ticked one with a tick. */
const list = (tab: EditorTab): string[] =>
	all(tab, '.sheetsmith-compendium-editor-options:not([hidden])').flatMap((one) => [
		one.getAttribute('aria-label') ?? '',
		...Array.from(one.querySelectorAll('label'), (label) => `${label.textContent}${label.querySelector('input')?.checked === true ? ' \u2713' : ''}`),
	]);
const hears = (tab: EditorTab): string | null | undefined => all(tab, '[role="status"]')[0]?.textContent;
const down = (on: Element | undefined): boolean | undefined => on?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
const type = (key: string): boolean | undefined => document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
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

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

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
		expect(Array.from(sortMenu(tab).options).map(({ text }) => text)).toEqual([
			'Name, A to Z', 'Name, Z to A', 'Level, lowest first', 'Level, highest first', 'Casting time, A to Z', 'Casting time, Z to A', 'Paths, A to Z', 'Paths, Z to A', 'Book, A to Z', 'Book, Z to A',
		]);
		enter(sortMenu(tab), 'desc level');
		expect(sorted(tab)).toEqual(['Level descending']);
		await press(tab, 'sort /book');
		expect(sortMenu(tab).value).toBe('asc /book');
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
		enter(sortMenu(tab), 'desc charges');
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

	it('stays shown, or hidden, in another kind', async () => {
		const tab = await openEditorTab();
		await tab.press('Show replaced entries');
		await kind(tab, 'knack');
		await kind(tab, 'spell');
		expect(line(tab)).toBe('7 spells, 3 of them replaced');
		await tab.press('Hide replaced');
		await kind(tab, 'knack');
		await kind(tab, 'spell');
		expect(line(tab)).toBe('4 spells · 3 replaced hidden');
	});

	it('is of what the search and the filters would show', async () => {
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

describe('the filters', () => {
	const BOOKS = {
		...EMBERFALL_FILES,
		'blank.json': { book: { id: 'blank', name: 'Blank pages' }, entries: [] },
		'homebrew/other.json': { book: { id: 'other', name: 'Other pages' }, entries: [] },
		'homebrew/songs.json': { book: { id: 'songs', name: 'Songs' }, entries: [] },
	};

	it('are a button for each field in the kind\'s order, then Book, with no arrow', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		expect(filters(tab)).toEqual(['Rank', 'Slot', 'Weight', 'Attuned', 'Origin', 'Charges', 'Tags', 'Book']);
		expect(all(tab, '.sheetsmith-compendium-editor-filter-button :is(svg, [aria-hidden])')).toEqual([]);
		// One with no such field has only its book.
		await kind(tab, 'rumor');
		expect(filters(tab)).toEqual(['Book']);
	});

	it('leave what has any ticked value of one, and matches every one that is set', async () => {
		const tab = await openEditorTab();
		tick(tab, 'level', '0');
		tick(tab, 'level', '2');
		expect(names(tab)).toEqual(['Cinder lash', 'Tide step', 'Tide step, the long way']);
		tick(tab, 'paths', 'Tide');
		expect(names(tab)).toEqual(['Tide step', 'Tide step, the long way']);
		expect(line(tab)).toBe('2 of 4 spells match · 1 replaced hidden');
		tick(tab, '/book', 'My table');
		expect(names(tab)).toEqual(['Tide step, the long way']);
		await press(tab, 'sort level');
		tick(tab, '/book', 'My table');
		await tab.press('Show replaced entries');
		await tab.press('Clear filters');
		// All of them are let go, and the sort and what is replaced stay.
		expect([filters(tab), names(tab).length]).toEqual([['Level', 'Casting time', 'Paths', 'Book'], 7]);
		expect(all(tab, '[aria-sort]')[0]?.textContent).toBe('Level');
		expect(document.activeElement).toBe(all(tab, '[type="search"]')[0]);
	});

	it('leave out an entry with no value once that filter is set', async () => {
		const spell = (id: string, level?: number) => ({ id, kind: 'spell', name: id, fields: level === undefined ? {} : { level } });
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM, 'a.json': { book: { id: 'a', name: 'A' }, entries: [spell('one', 1), spell('bare'), spell('two', 2)] } } });
		filter(tab, 'level').click();
		expect(list(tab)).toEqual(['Level', '1', '2']);
		tick(tab, 'level', '1');
		tick(tab, 'level', '2');
		expect(names(tab)).toEqual(['one', 'two']);
	});

	it('say their values in the button, two of them and how many more, with yes and no in the file\'s words', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		tick(tab, 'attuned', 'yes');
		expect([filter(tab, 'attuned').textContent, cells(tab, 'core-rules/salt-compass')[3]]).toEqual(['Attuned: yes', 'Yes']);
		await kind(tab, 'creature');
		const said = ['4', '0', '2', '1', '3'].map((level) => {
			tick(tab, 'level', level);
			return filter(tab, 'level').textContent;
		});
		expect(said).toEqual(['Level: 4', 'Level: 0, 4', 'Level: 0, 2 and 1 more', 'Level: 0, 1 and 2 more', 'Level: 0, 1 and 3 more']);
		expect(filter(tab, 'level').parentElement?.classList.contains('sheetsmith-compendium-editor-set')).toBe(true);
	});

	it('keep the list open at a tick, with the focus on its box, and say what is left', async () => {
		const tab = await openEditorTab();
		filter(tab, 'level').click();
		const box = document.activeElement as HTMLInputElement;
		expect(box.type).toBe('checkbox');
		box.click();
		expect([document.activeElement === box, list(tab), hears(tab)]).toEqual([true, ['Level', '0 ✓', '1', '2'], '1 of 4 spells match, 1 replaced hidden']);
	});

	it.each([
		['far down the table', 90, 40],
		['where the head over it is still in sight', 30, 30],
	])('take a wide table to its top at a tick, %s, and no further, with nothing let go under the list', async (_, from, to) => {
		const tab = await openEditorTab();
		const scroller = tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries')!;
		const listing = all(tab, '.sheetsmith-compendium-editor-listing')[0]!;
		// A head of 40px over the search, in a tab of 300.
		listing.getBoundingClientRect = () => new DOMRect(0, 40 - scroller.scrollTop, 500, 2000);
		Object.defineProperty(scroller, 'clientHeight', { value: 300 });
		scroller.scrollTop = from;
		tick(tab, 'level', '1');
		expect([scroller.scrollTop, listing.style.getPropertyValue('--sheetsmith-compendium-held')]).toEqual([to, `${260 + to}px`]);
		type('Escape');
		expect(listing.style.getPropertyValue('--sheetsmith-compendium-held')).toBe('');
	});

	it('leave nothing listening on the document or the window once a list closed, a table was drawn again or the tab is gone', async () => {
		const tab = await openEditorTab();
		const heard = watchListeners();
		filter(tab, 'level').click();
		down(all(tab, 'thead')[0]);
		// The press is not over, and what ends it is waited for.
		expect(heard.now()).toContain('window pointerup');
		await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify({ ...CORE_RULES, entries: [] }));
		await settled();
		expect(heard.now()).toEqual([]);
		filter(tab, 'level').click();
		expect(heard.now()).toEqual(['document pointerdown']);
		await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify(CORE_RULES));
		await settled();
		expect(heard.now()).toEqual([]);
		filter(tab, 'level').click();
		down(all(tab, 'thead')[0]);
		await tab.view.onClose();
		expect(heard.now()).toEqual([]);
	});

	it('keep an open list under its button as the tab is resized, which has the size its words ask for in a new width alone', async () => {
		const tab = await openEditorTab();
		const scroller = tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries')!;
		let [width, at] = [900, new DOMRect(10, 0, 40, 30)];
		Object.defineProperty(scroller, 'clientWidth', { get: () => width });
		filter(tab, 'level').getBoundingClientRect = () => at;
		filter(tab, 'level').click();
		const laid = (): string[] => {
			const its = all(tab, '.sheetsmith-compendium-editor-options:not([hidden])')[0]?.style;
			return [filter(tab, 'level').style.getPropertyValue('--sheetsmith-filter-held-width'), its?.getPropertyValue('--sheetsmith-picker-options-top') ?? 'closed'];
		};
		expect(laid()).toEqual(['40px', '30px']);
		// Only its height is another one, and what is over the button.
		at = new DOMRect(10, 20, 70, 30);
		tab.view.onResize();
		expect(laid()).toEqual(['40px', '50px']);
		width = 800;
		tab.view.onResize();
		expect(laid()).toEqual(['70px', '50px']);
	});

	it.each([
		['the box that was ticked still has it', false],
		['the browser let go of it with the box', true],
	])('close with the focus on Filter where the tab turns narrow and they go behind that, %s', async (_, gone) => {
		const tab = await openEditorTab();
		filter(tab, 'level').click();
		if (gone) (document.activeElement as HTMLElement).blur();
		tab.width(false);
		tab.view.onResize();
		// A button that is not displayed takes no focus, though here it would.
		expect([list(tab), document.activeElement === all(tab, '[data-key="filter"]')[0]]).toEqual([[], true]);
	});

	it('close with the focus on the button of the list where that is in sight after, and take it from nobody else', async () => {
		const tab = await openEditorTab({ wide: false });
		await press(tab, 'filter');
		for (const wide of [true, false]) {
			filter(tab, 'level').click();
			tab.width(wide);
			tab.view.onResize();
			expect([list(tab), document.activeElement === filter(tab, 'level')]).toEqual([[], true]);
		}
		tab.width(true);
		await press(tab, 'filter');
		filter(tab, 'level').click();
		const elsewhere = document.body.appendChild(document.createElement('input'));
		// In two steps, since focus that goes straight there closes the list itself.
		(document.activeElement as HTMLElement).blur();
		elsewhere.focus();
		expect(list(tab)).not.toEqual([]);
		tab.width(false);
		tab.view.onResize();
		expect(document.activeElement).toBe(elsewhere);
	});

	it('leave the rows where they stood as an entry is opened over an open list, which pushed them down', async () => {
		const tab = await openEditorTab({ wide: false });
		await kind(tab, 'spell');
		await press(tab, 'filter');
		filter(tab, 'level').click();
		const scroller = tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries')!;
		const [found] = all(tab, '.sheetsmith-compendium-editor-found');
		found!.getBoundingClientRect = () => new DOMRect(0, (list(tab).length > 0 ? 400 : 280) - scroller.scrollTop, 300, 2000);
		scroller.scrollTop = 250;
		const row = tab.row('core-revised/tide-step');
		row.click();
		await settled();
		await tab.press('Back to spells');
		expect([list(tab), scroller.scrollTop]).toEqual([[], 130]);
	});

	it('are worked by the keyboard, one list at a time', async () => {
		const tab = await openEditorTab();
		filter(tab, 'level').focus();
		filter(tab, 'level').click();
		type('ArrowDown');
		expect(document.activeElement?.parentElement?.textContent).toBe('1');
		type('ArrowUp');
		type('ArrowUp');
		expect(document.activeElement?.parentElement?.textContent).toBe('0');
		filter(tab, 'paths').click();
		expect(list(tab)[0]).toBe('Paths');
		expect(filter(tab, 'level').getAttribute('aria-expanded')).toBe('false');
		type('Escape');
		expect([list(tab), document.activeElement === filter(tab, 'paths')]).toEqual([[], true]);
	});

	it('hold a button to its size while its list is open on a wide tab, and on a narrow one never', async () => {
		const tab = await openEditorTab();
		const held = (): boolean => filter(tab, 'level').style.getPropertyValue('--sheetsmith-filter-held-width') !== '';
		const both = [true, false].map((wide) => {
			tab.width(wide);
			filter(tab, 'level').click();
			const open = held();
			filter(tab, 'level').click();
			return [open, held()];
		});
		expect(both).toEqual([[true, false], [false, false]]);
	});

	it('close at a press outside on a wide tab, and stay on a narrow one, where a tick scrolls nothing', async () => {
		const tab = await openEditorTab();
		filter(tab, 'level').click();
		down(all(tab, 'thead')[0]);
		expect(list(tab)).toEqual([]);
		tab.width(false);
		filter(tab, 'level').click();
		down(all(tab, 'thead')[0]);
		expect(list(tab)[0]).toBe('Level');
		const scroller = tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entries')!;
		scroller.scrollTop = 90;
		tick(tab, 'level', '1');
		expect(scroller.scrollTop).toBe(90);
		const listing = all(tab, '.sheetsmith-compendium-editor-listing')[0];
		expect(listing?.style.getPropertyValue('--sheetsmith-compendium-held')).not.toBe('');
		type('Escape');
		expect(listing?.style.getPropertyValue('--sheetsmith-compendium-held')).toBe('');
	});

	it('close with the focus on the button as the files change, and what was ticked stays where it is still held', async () => {
		const tab = await openEditorTab();
		tick(tab, 'level', '0');
		tick(tab, 'level', '1');
		tick(tab, '/book', 'My table');
		tick(tab, 'level', '2');
		const entries = CORE_REVISED.entries.map((entry) => ({ ...entry, fields: { ...entry.fields, level: entry.id === 'lantern-ward' ? 5 : 2 } }));
		document.activeElement?.closest('.sheetsmith-compendium-editor-filter')?.querySelector('input')?.focus();
		await tab.app.vault.modify(tab.file('core-revised.json'), JSON.stringify({ ...CORE_REVISED, entries }));
		await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify({ ...CORE_RULES, entries: [] }));
		await settled();
		expect([list(tab), document.activeElement === filter(tab, 'level')]).toEqual([[], true]);
		expect([filter(tab, 'level').textContent, filter(tab, '/book').textContent]).toEqual(['Level: 2', 'Book: My table']);
	});

	it('tell two books of one name apart by their ids', async () => {
		const twin = (id: string, name: string) => ({ book: { id, name: 'Twin' }, entries: [{ id: 'x', kind: 'spell', name }] });
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM, 'a.json': twin('twin', 'One'), 'b.json': twin('twin-2', 'Two') } });
		filter(tab, '/book').click();
		expect(list(tab)).toEqual(['Book', 'Twin (twin)', 'Twin (twin-2)']);
		tick(tab, '/book', 'Twin (twin-2)');
		expect([names(tab), filter(tab, '/book').textContent]).toEqual([['Two'], 'Book: Twin (twin-2)']);
		tick(tab, '/book', 'Twin (twin)');
		tick(tab, '/book', 'Twin (twin-2)');
		expect(names(tab)).toEqual(['One']);
	});

	it('are behind Filter on a narrow tab, which counts filters and nothing else', async () => {
		const tab = await openEditorTab({ wide: false });
		const [button] = all(tab, '[data-key="filter"]');
		const [behind] = all(tab, '.sheetsmith-compendium-editor-filters');
		const says = (): unknown[] => [button?.textContent, button?.getAttribute('aria-expanded'), behind?.classList.contains('sheetsmith-compendium-editor-filtering')];
		expect(says()).toEqual(['Filter', 'false', false]);
		button?.click();
		expect(says()).toEqual(['Filter', 'true', true]);
		expect(button?.getAttribute('aria-controls')).toBe(behind?.id);
		expect(Array.from(behind?.children ?? [], (one) => one.querySelector('button, label')?.textContent ?? one.textContent)).toEqual(['Level', 'Casting time', 'Paths', 'Book', 'Sort by', 'Show replaced entries']);
		tick(tab, 'paths', 'Tide');
		tick(tab, 'level', '1');
		tick(tab, 'level', '2');
		enter(sortMenu(tab), 'desc level');
		all(tab, '[data-key="replaced"]')[0]?.click();
		button?.click();
		expect([says(), list(tab)]).toEqual([['Filter (2)', 'false', false], []]);
	});

	it('of the fields go with the kind, and the search and the books stay', async () => {
		const tab = await openEditorTab();
		search(tab, 'oath');
		tick(tab, '/book', 'My table');
		tick(tab, 'level', '2');
		await kind(tab, 'knack');
		expect(names(tab)).toEqual(['Salt oath']);
		expect(all(tab, '[data-key="filter"]')[0]?.textContent).toBe('Filter (1)');
		await kind(tab, 'spell');
		expect([filter(tab, 'level').textContent, filter(tab, '/book').textContent]).toEqual(['Level', 'Book: My table']);
	});

	it('name the books that have none of the kind, in the order of the list', async () => {
		const tab = await openEditorTab({ files: BOOKS });
		tick(tab, '/book', 'Songs');
		tick(tab, '/book', 'Blank pages');
		expect(none(tab)[0]).toBe('Blank pages and Songs have no spells yet.');
		tick(tab, '/book', 'Other pages');
		expect(none(tab)[0]).toBe('Blank pages, Other pages and 1 more have no spells yet.');
		tick(tab, '/book', 'Core rules');
		expect(none(tab)[0]).toBe('All 3 spells in Blank pages, Core rules and 2 more are replaced by other entries.');
	});

	it('are taken away with the tab, and hear nothing of it after', async () => {
		const tab = await openEditorTab();
		filter(tab, 'level').click();
		const [button] = [filter(tab, 'level')];
		await tab.view.onClose();
		expect(button.getAttribute('aria-expanded')).toBe('false');
	});
});

describe('Sort by', () => {
	const hides = (tab: EditorTab): string[] => Array.from(all(tab, '.sheetsmith-compendium-editor-sort')[0]?.classList ?? []).slice(1).map((one) => one.replace('sheetsmith-compendium-editor-', ''));

	it('is out of the way on a wide tab from the width that shows the last heading, and never where one has none', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		expect(hides(tab)).toEqual([]);
		await kind(tab, 'creature');
		expect(hides(tab)).toEqual(['sort-2']);
		// Its book alone, which comes with the first.
		await kind(tab, 'rumor');
		expect(hides(tab)).toEqual(['sort-1']);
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
		tick(tab, '/book', 'Empty');
		expect(none(tab)).toEqual(['Empty has no spells yet.', 'New spell', 'Clear filters']);
	});

	it('says all that would be there is replaced, and shows it', async () => {
		const tab = await openEditorTab();
		tick(tab, '/book', 'Core rules');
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
		tick(tab, '/book', 'Core rules');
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
		tick(tab, '/book', 'Core rules');
		expect(none(tab)).toContain(missing);
		tick(tab, '/book', 'Core rules');
		tick(tab, '/book', 'Empty');
		expect(none(tab)).toContain(missing);
		tick(tab, '/book', 'Empty');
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
