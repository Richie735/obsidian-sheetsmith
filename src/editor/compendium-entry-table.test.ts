// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CORE_REVISED, CORE_RULES, EMBERFALL_FILES, EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { countWrites, EditorTab, enter, openEditorTab, tick } from '../test/compendium-editor-tab';
import { settled } from '../test/emberfall-vault';
import { hoverClip, setClip } from '../test/clipped';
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

const book = async (tab: EditorTab, id: string): Promise<void> => {
	tab.el.querySelector<HTMLElement>(`.sheetsmith-compendium-editor-side [data-key="book ${id}"]`)?.click();
	await settled();
};

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});

describe('the columns', () => {
	it('are the name, the fields shown as a column and filter in the kind\'s order, and the book', async () => {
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

	it('have each value whole for who rests on one that is cut, and no other says it twice', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		const row = tab.row('core-rules/salt-compass').closest('tr')!;
		const values = Array.from(row.querySelectorAll('td'));
		expect(values.map((one) => one.textContent)).toEqual(['3', 'Pocket', '0.5', 'Yes', 'A drowned town', 'Core rules']);
		for (const [at, one] of values.entries()) {
			setClip(one, at % 2 === 0 ? 100 : 200, 100);
			hoverClip(one);
		}
		expect(values.map((one) => one.getAttribute('title'))).toEqual([null, 'Pocket', null, 'Yes', null, 'Core rules']);
		// A name and a heading wrap, so there is nothing to show.
		for (const one of [row.querySelector('th')!, tab.row('core-rules/salt-compass'), ...all(tab, 'thead :is(th, button)')]) {
			setClip(one, 200, 100);
			hoverClip(one);
			expect(one.hasAttribute('title')).toBe(false);
		}
	});

	/** A game of one kind with a field for each of these, `Level: number`, with an entry in one book. */
	const ofFields = (...fields: string[]): Record<string, unknown> => ({
		'system.json': { system: { id: 'emberfall', name: 'Emberfall' }, kinds: [{ id: 'boat', name: 'Boat', fields: fields.map((one, at) => ({ id: `f${at}`, name: one.split(': ')[0], type: one.split(': ')[1], filter: true })) }] },
		'a.json': { book: { id: 'a', name: 'A' }, entries: [{ id: 'gull', kind: 'boat', name: 'Gull', fields: {} }] },
	});
	const headsWith = (tab: EditorTab, name: string): (string | null)[] => all(tab, `thead .sheetsmith-compendium-editor-column-${name}`).map((one) => one.textContent);
	const TEXTS = ['One: text', 'Two: text', 'Three: text', 'Four: text'];

	it.each<[string, string[], string[]]>([
		['one of numbers', ['Level: number', ...TEXTS], ['Level']],
		['the first of several', ['One: text', 'Rank: number', 'Level: number', 'Cost: number', 'Two: text'], ['Rank']],
		['the first with a short name', ['Movement: number', 'Level: number', ...TEXTS.slice(1)], ['Level']],
		['one in Cyrillic', ['\u0420\u0430\u043d\u0433: number', ...TEXTS], ['\u0420\u0430\u043d\u0433']],
		['one in Greek', ['\u0392\u03b1\u03b8\u03bc\u03cc: number', ...TEXTS], ['\u0392\u03b1\u03b8\u03bc\u03cc']],
		['none of numbers', [...TEXTS, 'Five: text'], []],
		['only one with a long name', ['Tonnage: number', ...TEXTS], []],
		['one whose five letters are wide', ['\u5341\u5206\u306a\u9577\u3055: number', ...TEXTS], []],
		['one that is no column, being the sixth', [...TEXTS, 'Five: text', 'Level: number'], []],
		['fewer than five', ['Level: number', ...TEXTS.slice(1)], []],
	])('have one that gives the book its width, where there is one to: %s', async (_, fields, gives) => {
		const tab = await openEditorTab({ files: ofFields(...fields) });
		expect([headsWith(tab, 'gives'), headsWith(tab, 'takes')]).toEqual([gives, gives.length === 0 ? [] : ['Book']]);
	});

	it('give nothing in a book, which has no column for it, and the same ones while sorted', async () => {
		const tab = await openEditorTab({ files: ofFields('Level: number', ...TEXTS) });
		all(tab, 'thead button')[1]?.click();
		expect([all(tab, 'thead [aria-sort]').map((one) => one.textContent), headsWith(tab, 'gives')]).toEqual([['Level'], ['Level']]);
		await book(tab, 'a');
		expect(headings(tab)).not.toContain('Book');
		expect([headsWith(tab, 'gives'), headsWith(tab, 'takes')]).toEqual([[], []]);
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
		expect(hint(open)).toBe('To add columns, turn on "Show as a column and filter" for a field.Edit fields');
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

	it('are a button for each field in the kind\'s order, then Book, each with an arrow that is no word', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		expect(filters(tab)).toEqual(['Rank', 'Slot', 'Weight', 'More', 'Attuned', 'Origin', 'Charges', 'Tags', 'Book']);
		// The stylesheet leaves it out in the row of a wide tab. More has its list over the table, and none.
		const arrows = all(tab, '.sheetsmith-compendium-editor-filter-arrow');
		expect(arrows.map((el) => [el.closest<HTMLElement>('button')?.dataset.key, el.getAttribute('aria-hidden'), el.textContent])).toEqual(['rank', 'slot', 'weight', 'attuned', 'origin', 'charges', 'tags', '/book'].map((key) => [`filter ${key}`, 'true', '']));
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

	it('say how many values are ticked in the row of a wide tab, and all of them in their name', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		await kind(tab, 'creature');
		const says = (): unknown[] => [filter(tab, 'level').textContent, filter(tab, 'level').getAttribute('aria-label')];
		expect(says()).toEqual(['Level', null]);
		const said = ['4', '0', '2'].map((level) => {
			tick(tab, 'level', level);
			return says();
		});
		expect(said).toEqual([['Level (1)', 'Level: 4'], ['Level (2)', 'Level: 0, 4'], ['Level (3)', 'Level: 0, 2, 4']]);
		expect(filter(tab, 'level').parentElement?.classList.contains('sheetsmith-compendium-editor-set')).toBe(true);
	});

	it('have room for all their values from the start, as many as the files have now', async () => {
		const tab = await openEditorTab();
		const longest = (): unknown[] => ['level', '/book'].map((key) => filter(tab, key).dataset.longest);
		expect(longest()).toEqual(['Level (3)', 'Book (3)']);
		const [first] = CORE_REVISED.entries;
		await tab.app.vault.modify(tab.file('core-revised.json'), JSON.stringify({ ...CORE_REVISED, entries: [...CORE_REVISED.entries, { ...first, id: 'more', fields: { ...first?.fields, level: 8 } }] }));
		await settled();
		expect(longest()).toEqual(['Level (4)', 'Book (3)']);
		await tab.app.vault.modify(tab.file('core-revised.json'), JSON.stringify(CORE_REVISED));
		await settled();
		expect(longest()).toEqual(['Level (3)', 'Book (3)']);
	});

	it('say in the button on a narrow tab and behind More two values and how many more once its list closes, with yes and no in the file\'s words', async () => {
		const tab = await openEditorTab({ files: WIDE_FILES });
		tick(tab, 'attuned', 'yes');
		expect([filter(tab, 'attuned').textContent, filter(tab, 'attuned').getAttribute('aria-label')]).toEqual(['Attuned (1)', 'Attuned: yes']);
		type('Escape');
		expect([filter(tab, 'attuned').textContent, cells(tab, 'core-rules/salt-compass')[3]]).toEqual(['Attuned: yes', 'Yes']);
		tab.width(false);
		tab.view.onResize();
		await kind(tab, 'creature');
		const said = ['4', '0', '2', '1', '3'].map((level) => {
			tick(tab, 'level', level);
			const open = [filter(tab, 'level').textContent, filter(tab, 'level').getAttribute('aria-label')];
			type('Escape');
			return [...open, filter(tab, 'level').textContent];
		});
		expect(said).toEqual([
			['Level (1)', 'Level: 4', 'Level: 4'],
			['Level (2)', 'Level: 0, 4', 'Level: 0, 4'],
			['Level (3)', 'Level: 0, 2, 4', 'Level: 0, 2 and 1 more'],
			['Level (4)', 'Level: 0, 1, 2, 4', 'Level: 0, 1 and 2 more'],
			['Level (5)', 'Level: 0, 1, 2, 3, 4', 'Level: 0, 1 and 3 more'],
		]);
		expect(filter(tab, 'level').hasAttribute('aria-label')).toBe(false);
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

	it('keep an open list under its button as the tab is resized, which is given no size', async () => {
		const tab = await openEditorTab();
		let at = new DOMRect(10, 0, 40, 30);
		filter(tab, 'level').getBoundingClientRect = () => at;
		filter(tab, 'level').click();
		const laid = (): string[] => {
			const its = all(tab, '.sheetsmith-compendium-editor-options:not([hidden])')[0]?.style;
			return [filter(tab, 'level').getAttribute('style') ?? '', its?.getPropertyValue('--sheetsmith-picker-options-top') ?? 'closed'];
		};
		expect(laid()).toEqual(['', '30px']);
		at = new DOMRect(10, 20, 40, 30);
		tab.view.onResize();
		expect(laid()).toEqual(['', '50px']);
	});

	it.each([
		['the box that was ticked still has it', false],
		['the browser let go of it with the box', true],
	])('close with the focus on Filter where the tab turns narrow and they go behind that, %s', async (_, gone) => {
		const tab = await openEditorTab();
		filter(tab, 'level').click();
		tab.width(false);
		if (gone) {
			const on = document.activeElement as HTMLElement;
			on.getClientRects = () => [] as unknown as DOMRectList;
			on.blur();
		}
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

	it.each([
		['with none open', false],
		['with a list open', true],
	])('change what they say with the tab\'s width and back, %s', async (_, opened) => {
		const tab = await openEditorTab();
		tick(tab, 'level', '0');
		tick(tab, 'level', '2');
		if (!opened) type('Escape');
		const says = (): unknown[] => [filter(tab, 'level').textContent, filter(tab, 'level').getAttribute('aria-label'), filter(tab, 'level').getAttribute('style')];
		const [wide, narrow] = [['Level (2)', 'Level: 0, 2', null], ['Level: 0, 2', null, null]];
		expect(says()).toEqual(wide);
		for (const now of [false, true, false]) {
			tab.width(now);
			tab.view.onResize();
			expect([says(), list(tab)]).toEqual([now ? wide : narrow, []]);
			if (opened) {
				if (!now && all(tab, '[data-key="filter"]')[0]?.getAttribute('aria-expanded') === 'false') await press(tab, 'filter');
				filter(tab, 'level').click();
			}
		}
	});

	describe('in a tab behind another one, which has no width to be asked for', () => {
		const rootOf = (tab: EditorTab): HTMLElement => tab.el.querySelector<HTMLElement>('.sheetsmith-compendium-editor')!;
		/** Not drawn, so the container query of a wide tab does not match either. */
		const hide = (tab: EditorTab): void => {
			tab.width(false);
			rootOf(tab).getClientRects = () => [] as unknown as DOMRectList;
		};
		const show = (tab: EditorTab, wide: boolean): void => {
			Reflect.deleteProperty(rootOf(tab), 'getClientRects');
			tab.width(wide);
			tab.view.onResize();
		};
		const says = (tab: EditorTab): unknown[] => [filter(tab, 'level').textContent, filter(tab, 'level').getAttribute('aria-label')];
		const [WIDE, NARROW] = [['Level (2)', 'Level: 0, 2'], ['Level: 0, 2', null]];
		const set = async (wide: boolean): Promise<EditorTab> => {
			const tab = await openEditorTab({ wide });
			if (!wide) await press(tab, 'filter');
			tick(tab, 'level', '0');
			tick(tab, 'level', '2');
			type('Escape');
			return tab;
		};

		it.each([[true, WIDE, NARROW], [false, NARROW, WIDE]])('say what they did there, wide: %j, through a resize and a change of a file, and turn once it is in sight at the other width', async (wide, said, turned) => {
			const tab = await set(wide);
			hide(tab);
			tab.view.onResize();
			expect(says(tab)).toEqual(said);
			const button = filter(tab, 'level');
			await tab.app.vault.modify(tab.file('core-revised.json'), JSON.stringify(CORE_REVISED, null, 4));
			await tab.app.vault.modify(tab.file('core-rules.json'), JSON.stringify({ ...CORE_RULES, entries: CORE_RULES.entries.slice(1) }));
			await settled();
			expect([filter(tab, 'level') === button, says(tab)]).toEqual([false, said]);
			show(tab, wide);
			expect(says(tab)).toEqual(said);
			hide(tab);
			tab.view.onResize();
			show(tab, !wide);
			expect(says(tab)).toEqual(turned);
		});

		it('leave a list open that was, where it lay', async () => {
			const tab = await set(true);
			filter(tab, 'level').click();
			const at = (): string | undefined => all(tab, '.sheetsmith-compendium-editor-options:not([hidden])')[0]?.getAttribute('style') ?? undefined;
			const was = at();
			filter(tab, 'level').getBoundingClientRect = () => new DOMRect(0, 90, 40, 30);
			hide(tab);
			tab.view.onResize();
			expect([was === undefined, at()]).toEqual([false, was]);
			show(tab, true);
			expect(at()).toContain('120px');
		});

		it('count where they were drawn before it was ever in sight, and say their values once it is, and narrow', async () => {
			const drawn = vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([] as unknown as DOMRectList);
			const tab = await openEditorTab({ wide: false });
			tick(tab, 'level', '2');
			expect(says(tab)).toEqual(['Level (1)', 'Level: 2']);
			drawn.mockRestore();
			tab.view.onResize();
			expect(says(tab)).toEqual(['Level: 2', null]);
		});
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
		expect([filter(tab, 'level').textContent, filter(tab, '/book').textContent]).toEqual(['Level (1)', 'Book (1)']);
		expect(filter(tab, '/book').getAttribute('aria-label')).toBe('Book: My table');
	});

	it('tell two books of one name apart by their ids', async () => {
		const twin = (id: string, name: string) => ({ book: { id, name: 'Twin' }, entries: [{ id: 'x', kind: 'spell', name }] });
		const tab = await openEditorTab({ files: { 'system.json': EMBERFALL_SYSTEM, 'a.json': twin('twin', 'One'), 'b.json': twin('twin-2', 'Two') } });
		filter(tab, '/book').click();
		expect(list(tab)).toEqual(['Book', 'Twin (twin)', 'Twin (twin-2)']);
		tick(tab, '/book', 'Twin (twin-2)');
		expect([names(tab), filter(tab, '/book').getAttribute('aria-label')]).toEqual([['Two'], 'Book: Twin (twin-2)']);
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
		expect([filter(tab, 'level').textContent, filter(tab, '/book').getAttribute('aria-label')]).toEqual(['Level', 'Book: My table']);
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

describe('More', () => {
	/** A game of one kind with fields of these ids, of which the last that are `bare` have no value. */
	const game = (ids: readonly string[], bare = 0): Record<string, unknown> => ({
		'system.json': { system: { id: 'emberfall', name: 'Emberfall' }, kinds: [{ id: 'boat', name: 'Boat', fields: ids.map((id) => ({ id, name: id.toUpperCase(), type: 'text', filter: true })) }] },
		'a.json': {
			book: { id: 'a', name: 'A' },
			entries: [1, 2, 3].map((at) => ({ id: `boat-${at}`, kind: 'boat', name: `Boat ${at}`, fields: Object.fromEntries(ids.slice(0, ids.length - bare).map((id) => [id, `${id}${at}`])) })),
		},
	});
	const FIVE = ['a', 'b', 'c', 'd', 'e'];
	const more = (tab: EditorTab): HTMLButtonElement | null => tab.el.querySelector('[data-key="more-filters"]');
	const panel = (tab: EditorTab): HTMLElement => all(tab, '.sheetsmith-compendium-editor-more-panel')[0]!;
	/** What the panel holds, in its order. */
	const behind = (tab: EditorTab): (string | null | undefined)[] => Array.from(panel(tab).children, (one) => one.querySelector('button, label')?.textContent);
	const row = (tab: EditorTab): (string | null | undefined)[] => Array.from(all(tab, '.sheetsmith-compendium-editor-filters')[0]?.children ?? [], (one) => (one === panel(tab) ? '...' : one.querySelector('button, label')?.textContent));
	const isOpen = (tab: EditorTab): boolean => {
		const says = more(tab)?.getAttribute('aria-expanded') === 'true';
		// All of what says so, or none of it.
		expect([panel(tab).classList.contains('sheetsmith-compendium-editor-more-open'), panel(tab).getAttribute('role'), panel(tab).getAttribute('aria-label')])
			.toEqual(says ? [true, 'group', 'More filters'] : [false, null, null]);
		return says;
	};
	const has = (one: Element | null | undefined): boolean => one !== null && one !== undefined && document.activeElement === one;
	const held = (tab: EditorTab): string | undefined => all(tab, '.sheetsmith-compendium-editor-listing')[0]?.style.getPropertyValue('--sheetsmith-compendium-held');

	/** Each is closed after its test, or a press in the next one would be heard by what it left open. */
	const tabs: EditorTab[] = [];
	const open = async (given: Parameters<typeof openEditorTab>[0]): Promise<EditorTab> => {
		const tab = await openEditorTab(given);
		tabs.push(tab);
		return tab;
	};
	afterEach(async () => {
		for (const tab of tabs.splice(0)) await tab.view.onClose();
	});

	it.each([
		['three fields', FIVE.slice(0, 3), 0, ['A', 'B', 'C', 'Book', 'Sort by'], null],
		['four', FIVE.slice(0, 4), 0, ['A', 'B', 'C', 'More', '...'], ['D', 'Book', 'Sort by']],
		['four that no entry has a value of', FIVE.slice(0, 4), 4, ['A', 'B', 'C', 'More', '...'], ['D', 'Book', 'Sort by']],
		['seven, two of them with no value', [...FIVE, 'f', 'g'], 2, ['A', 'B', 'C', 'More', '...'], ['D', 'E', 'F', 'G', 'Book', 'Sort by']],
	])('holds all but the first three in the kind\'s order, from five on with Book: %s', async (_, ids, bare, inRow, held) => {
		const tab = await open({ files: game(ids, bare) });
		expect(row(tab)).toEqual(inRow);
		expect(more(tab) === null ? null : behind(tab)).toEqual(held);
	});

	it.each([[4, null], [5, ['D', 'E', 'Sort by']]])('takes five fields over a book, which has no Book: %i', async (count, held) => {
		const tab = await open({ files: game(FIVE.slice(0, count)) });
		await book(tab, 'a');
		expect(more(tab) === null ? null : behind(tab)).toEqual(held);
	});

	it('counts its filters that are set, and neither their values, a sort nor what is in the row', async () => {
		const tab = await open({ files: game(FIVE) });
		const says = (): unknown[] => [more(tab)?.textContent, more(tab)?.parentElement?.classList.contains('sheetsmith-compendium-editor-set')];
		expect([says(), more(tab)?.dataset.longest]).toEqual([['More', false], 'More (3)']);
		tick(tab, 'a', 'a1');
		enter(sortMenu(tab), 'desc d');
		expect(says()).toEqual(['More', false]);
		tick(tab, 'd', 'd1');
		tick(tab, 'd', 'd2');
		expect(says()).toEqual(['More (1)', true]);
		tick(tab, '/book', 'A');
		expect(says()).toEqual(['More (2)', true]);
	});

	it('leaves the ones in it saying their values, and those say them on a narrow tab and back as well', async () => {
		const tab = await open({ files: game(FIVE) });
		tick(tab, 'a', 'a1');
		tick(tab, 'd', 'd1');
		tick(tab, 'd', 'd2');
		type('Escape');
		const says = (): unknown => ['a', 'd'].map((id) => [filter(tab, id).textContent, filter(tab, id).getAttribute('aria-label'), filter(tab, id).dataset.longest]);
		const inPanel = ['D: d1, d2', null, 'D (3)'];
		for (const [wide, first] of [[true, ['A (1)', 'A: a1', 'A (3)']], [false, ['A: a1', null, 'A (3)']], [true, ['A (1)', 'A: a1', 'A (3)']]] as const) {
			tab.width(wide);
			tab.view.onResize();
			expect(says()).toEqual([first, inPanel]);
			expect(filter(tab, 'd').getAttribute('style') ?? '').toBe('');
			if (!wide) continue;
			more(tab)?.click();
			filter(tab, 'd').click();
			// Open as the tab turns, which closes it.
			expect(says()).toEqual([first, ['D (2)', 'D: d1, d2', 'D (3)']]);
		}
	});

	it('filters at a tick and stays as it is, and what was ticked is there after an entry, over a kind and over a book', async () => {
		const tab = await open({ files: game(FIVE) });
		for (const ofBook of [false, true]) {
			if (ofBook) await book(tab, 'a');
			tick(tab, 'd', 'd2');
			const box = document.activeElement;
			expect([isOpen(tab), list(tab)[0], (box as HTMLInputElement).type, names(tab), hears(tab)]).toEqual([true, 'D', 'checkbox', ['Boat 2'], '1 of 3 boats match']);
			// Each reads its own field.
			tick(tab, 'b', 'b1');
			expect(names(tab)).toEqual([]);
			tick(tab, 'b', 'b2');
			expect(names(tab)).toEqual(['Boat 2']);
			tab.row('a/boat-2').click();
			await settled();
			expect(isOpen(tab)).toBe(false);
			await tab.press(ofBook ? 'Back to A' : 'Back to boats');
			expect([more(tab)?.textContent, filter(tab, 'd').textContent, names(tab)]).toEqual(['More (1)', 'D: d2', ['Boat 2']]);
		}
	});

	it('is worked by the keyboard, and Escape closes the list and then the panel', async () => {
		const tab = await open({ files: game(FIVE) });
		more(tab)?.focus();
		more(tab)?.click();
		expect([isOpen(tab), has(filter(tab, 'd'))]).toEqual([true, true]);
		filter(tab, 'e').click();
		type('Escape');
		expect([list(tab), isOpen(tab), has(filter(tab, 'e'))]).toEqual([[], true, true]);
		type('Escape');
		expect([isOpen(tab), has(more(tab))]).toEqual([false, true]);
		expect(type('Escape')).toBe(true);
		expect(has(more(tab))).toBe(true);
		// Its button closes it as well.
		more(tab)?.click();
		more(tab)?.click();
		expect([isOpen(tab), has(more(tab))]).toEqual([false, true]);
	});

	it('closes as focus goes past its last control, and keeps a list open that focus left inside it', async () => {
		const tab = await open({ files: game(FIVE) });
		tick(tab, 'd', 'd1');
		sortMenu(tab).focus();
		expect([isOpen(tab), list(tab)[0]]).toEqual([true, 'D']);
		// Back to its button is not out of it, and on from there is.
		more(tab)?.focus();
		expect(isOpen(tab)).toBe(true);
		filter(tab, 'c').focus();
		expect([isOpen(tab), has(filter(tab, 'c'))]).toEqual([false, true]);
		more(tab)?.click();
		sortMenu(tab).focus();
		const clears = tab.button('Clear filters');
		clears.focus();
		expect([isOpen(tab), list(tab), has(clears)]).toEqual([false, [], true]);
	});

	it('closes at a press outside with its list, and holds the table until that press is over', async () => {
		const tab = await open({ files: game(FIVE) });
		tick(tab, 'd', 'd1');
		for (const inside of [sortMenu(tab), panel(tab)]) {
			down(inside);
			expect([isOpen(tab), list(tab)[0]]).toEqual([true, 'D']);
		}
		expect(held(tab)).not.toBe('');
		const [head] = all(tab, 'thead');
		down(head);
		expect([isOpen(tab), list(tab), held(tab) === '']).toEqual([false, [], false]);
		vi.useFakeTimers();
		head?.click();
		vi.runAllTimers();
		vi.useRealTimers();
		expect(held(tab)).toBe('');
	});

	it('is open with no list of the first three, and closes for one of theirs', async () => {
		const tab = await open({ files: game(FIVE) });
		filter(tab, 'a').click();
		down(more(tab)!);
		more(tab)?.click();
		expect([isOpen(tab), list(tab)]).toEqual([true, []]);
		tick(tab, 'd', 'd1');
		down(filter(tab, 'b'));
		filter(tab, 'b').click();
		expect([isOpen(tab), list(tab)[0], held(tab)]).toEqual([false, 'B', '']);
	});

	it('leaves focus on its button as the files change', async () => {
		const tab = await open({ files: game(FIVE) });
		for (const inList of [true, false]) {
			more(tab)?.click();
			if (inList) filter(tab, 'e').click();
			await tab.app.vault.modify(tab.file('a.json'), JSON.stringify(game(FIVE)['a.json'], null, inList ? 1 : 2));
			await settled();
			expect([isOpen(tab), list(tab), has(more(tab))]).toEqual([false, [], true]);
		}
	});

	it('is let go by Clear filters, which leaves focus in the search', async () => {
		const tab = await open({ files: game(FIVE) });
		tick(tab, 'd', 'd1');
		await tab.press('Clear filters');
		expect([isOpen(tab), more(tab)?.textContent, filter(tab, 'd').textContent, names(tab).length, has(all(tab, '[type="search"]')[0])]).toEqual([false, 'More', 'D', 3, true]);
	});

	const onFilter = (tab: EditorTab): boolean => has(all(tab, '[data-key="filter"]')[0]);

	it.each<[string, (tab: EditorTab) => void]>([
		['a list in it', (tab) => { more(tab)?.click(); filter(tab, 'd').click(); }],
		['a button in it', (tab) => more(tab)?.click()],
		['its own button, closed', (tab) => more(tab)?.focus()],
	])('leaves focus on Filter as the tab turns narrow, from %s', async (_, go) => {
		for (const filtering of [false, true]) {
			const tab = await open({ files: game(FIVE) });
			if (filtering) all(tab, '[data-key="filter"]')[0]?.click();
			go(tab);
			tab.width(false);
			tab.view.onResize();
			expect([isOpen(tab), list(tab), onFilter(tab)]).toEqual([false, [], true]);
			document.body.replaceChildren();
		}
	});

	it.each<[string, (tab: EditorTab) => void, string]>([
		['a list of a button in it', (tab) => filter(tab, 'd').click(), 'more-filters'],
		['such a button', (tab) => filter(tab, '/book').focus(), 'more-filters'],
		['Sort by', (tab) => sortMenu(tab).focus(), 'more-filters'],
		['one of the first three', (tab) => filter(tab, 'b').focus(), 'filter b'],
	])('takes focus as the tab turns wide, from %s', async (_, go, to) => {
		const tab = await open({ files: game(FIVE), wide: false });
		await press(tab, 'filter');
		go(tab);
		tab.width(true);
		tab.view.onResize();
		expect([isOpen(tab), list(tab), (document.activeElement as HTMLElement).dataset.key]).toEqual([false, [], to]);
	});

	/** What the browser does once the stylesheet hides what has the focus: it is not drawn, and then nothing has the focus. */
	const dropFocus = (told: boolean): void => {
		const on = document.activeElement as HTMLElement;
		on.getClientRects = () => [] as unknown as DOMRectList;
		const deaf = (event: Event): void => event.stopImmediatePropagation();
		if (!told) window.addEventListener('focusout', deaf, true);
		on.blur();
		window.removeEventListener('focusout', deaf, true);
		expect(document.activeElement).toBe(document.body);
	};

	it.each<[string, boolean, string, string]>([
		['More', true, 'more-filters', 'filter'],
		['one of the first three', true, 'filter b', 'filter'],
		['Sort by', false, 'menu sort', 'more-filters'],
		['a button that goes behind More', false, 'filter d', 'more-filters'],
	])('takes the focus that the browser let go of before the tab said it has another size, from %s', async (_, wide, from, to) => {
		for (const told of [true, false]) {
			const tab = await open({ files: game(FIVE), wide });
			if (!wide) await press(tab, 'filter');
			all(tab, `[data-key="${from}"]`)[0]?.focus();
			tab.width(!wide);
			dropFocus(told);
			tab.view.onResize();
			expect((document.activeElement as HTMLElement).dataset.key).toBe(to);
			document.body.replaceChildren();
		}
	});

	it('takes no focus that was let go of after it was moved as the tab turned', async () => {
		const tab = await open({ files: game(FIVE) });
		more(tab)?.focus();
		tab.width(false);
		dropFocus(true);
		tab.view.onResize();
		expect(onFilter(tab)).toBe(true);
		(document.activeElement as HTMLElement).blur();
		tab.width(true);
		tab.view.onResize();
		expect(document.activeElement).toBe(document.body);
	});

	it.each<[string, (tab: EditorTab) => void]>([
		['the panel', (tab) => more(tab)?.click()],
		['a list', (tab) => filter(tab, 'a').click()],
	])('takes no focus that a press on nothing let go of as it closed %s', async (_, go) => {
		const tab = await open({ files: game(FIVE) });
		go(tab);
		vi.useFakeTimers();
		const [nothing] = all(tab, 'thead');
		down(nothing);
		// It is closed by the press, before the focus leaves.
		dropFocus(true);
		nothing?.click();
		vi.runAllTimers();
		vi.useRealTimers();
		tab.width(false);
		tab.view.onResize();
		expect(document.activeElement).toBe(document.body);
	});

	it('takes no focus that was let go of in sight, by a press on nothing', async () => {
		const tab = await open({ files: game(FIVE) });
		more(tab)?.focus();
		more(tab)!.getClientRects = () => [new DOMRect(0, 0, 60, 30)] as unknown as DOMRectList;
		more(tab)?.blur();
		tab.width(false);
		tab.view.onResize();
		expect(document.activeElement).toBe(document.body);
	});

	it('takes no focus for a list that a press on nothing left open on a narrow tab', async () => {
		const tab = await open({ files: game(FIVE), wide: false });
		await press(tab, 'filter');
		filter(tab, 'd').click();
		const on = document.activeElement as HTMLElement;
		on.getClientRects = () => [new DOMRect(0, 0, 60, 30)] as unknown as DOMRectList;
		down(all(tab, 'thead')[0]);
		on.blur();
		expect([list(tab)[0], document.activeElement === document.body]).toEqual(['D', true]);
		tab.width(true);
		tab.view.onResize();
		expect([list(tab), document.activeElement === document.body]).toEqual([[], true]);
	});

	it('goes with its button as the tab is resized and stays wide', async () => {
		const tab = await open({ files: game(FIVE) });
		let at = new DOMRect(200, 0, 60, 30);
		more(tab)!.getBoundingClientRect = () => at;
		all(tab, '.sheetsmith-compendium-editor-listing')[0]!.getBoundingClientRect = () => new DOMRect(0, 0, 900, 900);
		const laid = (): string[] => ['left', 'top'].map((side) => panel(tab).style.getPropertyValue(`--sheetsmith-picker-options-${side}`));
		more(tab)?.click();
		expect(laid()).toEqual(['200px', '30px']);
		at = new DOMRect(20, 40, 60, 30);
		tab.view.onResize();
		expect([isOpen(tab), laid()]).toEqual([true, ['20px', '70px']]);
	});

	it('is nothing on a narrow tab, where all are as they lay', async () => {
		const tab = await open({ files: game(FIVE), wide: false });
		await press(tab, 'filter');
		tick(tab, 'd', 'd1');
		tick(tab, 'a', 'a1');
		expect([isOpen(tab), list(tab)[0], filters(tab).filter((one) => one !== more(tab)?.textContent)]).toEqual([false, 'A', ['A (1)', 'B', 'C', 'D: d1', 'E', 'Book']]);
		await press(tab, 'filter');
		expect(all(tab, '[data-key="filter"]')[0]?.textContent).toBe('Filter (2)');
		expect(more(tab)?.parentElement?.classList.contains('sheetsmith-compendium-editor-on-wide')).toBe(true);
	});

	it('has Sort by after the filters there, and Show replaced entries last', async () => {
		const replacing = { book: { id: 'z', name: 'Z' }, entries: [{ id: 'boat-9', kind: 'boat', name: 'Boat 9', replaces: 'a/boat-1' }] };
		const tab = await open({ files: { ...game(FIVE), 'z.json': replacing }, wide: false });
		await press(tab, 'filter');
		// **More** is among them, which the stylesheet hides there.
		expect(all(tab, '.sheetsmith-compendium-editor-filters [data-key]').map((el) => el.dataset.key).filter((key) => key !== 'more-filters')).toEqual(['filter a', 'filter b', 'filter c', 'filter d', 'filter e', 'filter /book', 'menu sort', 'replaced']);
	});

	// The panel and a list are two copies of this (`compendium-more-panel.ts`, `compendium-filters.ts`).
	it.each([
		['the panel', (tab: EditorTab) => more(tab)!, (tab: EditorTab) => isOpen(tab)],
		['a list', (tab: EditorTab) => filter(tab, 'a'), (tab: EditorTab) => list(tab).length > 0],
	])('closes at a press outside, waits for its end, and waits no more once it is open again: %s', async (_, buttonOf, opened) => {
		const tab = await open({ files: game(FIVE) });
		const heard = watchListeners();
		const waits = (): boolean => heard.now().includes('window pointerup');
		buttonOf(tab).click();
		expect([opened(tab), waits()]).toEqual([true, false]);
		down(all(tab, 'thead')[0]);
		expect([opened(tab), waits()]).toEqual([false, true]);
		buttonOf(tab).click();
		expect([opened(tab), waits()]).toEqual([true, false]);
		type('Escape');
		expect([opened(tab), heard.now()]).toEqual([false, []]);
	});

	it('leaves nothing listening once it closed, however that was', async () => {
		const tab = await open({ files: game(FIVE) });
		const heard = watchListeners();
		more(tab)?.click();
		filter(tab, 'd').click();
		type('Escape');
		type('Escape');
		expect(heard.now()).toEqual([]);
		more(tab)?.click();
		down(all(tab, 'thead')[0]);
		expect(heard.now()).toContain('window pointerup');
		await tab.app.vault.modify(tab.file('a.json'), JSON.stringify(game(FIVE)['a.json'], null, 1));
		await settled();
		expect(heard.now()).toEqual([]);
		more(tab)?.click();
		filter(tab, 'd').click();
		await tab.view.onClose();
		expect(heard.now()).toEqual([]);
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

	it.each([['the user\'s own', ['emberfall']], ['a read-only', []]])('leads a kind with no fields to its first one, in %s game, and begins no second', async (_, games) => {
		const tab = await openEditorTab({ files: { 'system.json': { ...EMBERFALL_SYSTEM, kinds: [{ id: 'omen', name: 'Omen' }] } }, games });
		const writes = countWrites(tab.app);
		expect(none(tab)).toEqual(['Emberfall has no omens yet.', 'Add field', 'Write the first omen']);
		expect(all(tab, '.sheetsmith-compendium-editor-none .mod-cta').map((one) => one.textContent)).toEqual(['Add field']);
		const boxes = (): HTMLTextAreaElement[] => Array.from(tab.page().querySelectorAll('[data-field^="kind-"][data-field$="-name"] textarea'));
		await tab.press('Add field');
		expect(tab.view.getState()).toMatchObject({ shown: { page: 'kind', id: 'omen' } });
		expect([boxes().length, document.activeElement === boxes()[0], boxes()[0]?.value]).toEqual([1, true, '']);
		enter(boxes()[0]!, 'Sign');
		await tab.press('Back to omens');
		expect(document.activeElement).toBe(all(tab, '[data-key="add-field"]')[0]);
		await tab.press('Add field');
		expect([boxes().length, document.activeElement === boxes()[0], boxes()[0]?.value]).toEqual([1, true, 'Sign']);
		expect(writes).toEqual([]);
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

describe('the main button', () => {
	const EMPTY = { book: { id: 'empty', name: 'Empty' }, entries: [] };
	/** Every one that is drawn over or under the table, by its key: there is never more than one in sight. */
	const main = (tab: EditorTab): (string | undefined)[] => all(tab, '.mod-cta').map((one) => one.dataset.key);
	const change = async (tab: EditorTab, path: string, value: unknown): Promise<void> => {
		await tab.app.vault.modify(tab.file(path), JSON.stringify(value));
		await settled();
	};

	it('is New spell over the entries of a kind, whoever\'s game it is, and Edit fields is plain', async () => {
		for (const games of [['emberfall'], []]) {
			const tab = await openEditorTab({ games });
			expect([main(tab), tab.button('New spell').dataset.key]).toEqual([['new'], 'new']);
			expect(all(tab, '[data-key="edit-fields"]')[0]?.className).toBe('');
		}
	});

	it.each<[string, Parameters<typeof openEditorTab>[0], (tab: EditorTab) => unknown, string[]]>([
		['a kind with no entries', { files: WIDE_FILES }, (tab) => kind(tab, 'vow'), ['write-first']],
		['one with no fields either', { files: { 'system.json': { ...EMBERFALL_SYSTEM, kinds: [{ id: 'omen', name: 'Omen' }] } } }, () => undefined, ['add-field']],
		['a game with no kinds', { files: { 'system.json': { ...EMBERFALL_SYSTEM, kinds: [] } } }, () => undefined, ['add-kind']],
		['no game', { files: null }, () => undefined, ['new-game']],
		['a book with none of the kind', { files: { ...EMBERFALL_FILES, 'empty.json': EMPTY } }, (tab) => tick(tab, '/book', 'Empty'), ['new']],
		['nothing that matches', {}, (tab) => search(tab, 'zzz'), ['new']],
		['only what is replaced', {}, (tab) => tick(tab, '/book', 'Core rules'), ['new']],
		['a problem in a file', { files: { ...EMBERFALL_FILES, 'bad.json': '{' } }, (tab) => search(tab, 'zzz'), ['new']],
		['a book that may be edited', {}, (tab) => book(tab, 'my-table'), ['new']],
		['the same, with nothing that matches', {}, async (tab) => { await book(tab, 'my-table'); search(tab, 'zzz'); }, ['new']],
		['a read-only book', {}, (tab) => book(tab, 'core-rules'), []],
		['the same, with nothing that matches', {}, async (tab) => { await book(tab, 'core-rules'); search(tab, 'zzz'); }, []],
		['an empty book that may be edited', { files: { ...EMBERFALL_FILES, 'empty.json': EMPTY }, own: ['emberfall/empty'] }, (tab) => book(tab, 'empty'), ['new-entry']],
		['an empty one that is read-only', { files: { ...EMBERFALL_FILES, 'empty.json': EMPTY } }, (tab) => book(tab, 'empty'), []],
		['a book that is gone', {}, async (tab) => { await book(tab, 'my-table'); await change(tab, 'homebrew/my-table.json', EMPTY); }, []],
	])('is the page\'s own where that has one, and else New spell where it is offered: %s', async (_, given, go, keys) => {
		const tab = await openEditorTab(given);
		await go(tab);
		await settled();
		expect(main(tab)).toEqual(keys);
	});

	it('goes to the first entry\'s button as the last entry goes and back as one comes, with the focus where it was', async () => {
		const files = { 'system.json': EMBERFALL_SYSTEM, 'my-table.json': MY_TABLE };
		const tab = await openEditorTab({ files });
		const begins = (): HTMLButtonElement => all(tab, '[data-key="new"]')[0] as HTMLButtonElement;
		begins().focus();
		await change(tab, 'my-table.json', { ...MY_TABLE, entries: MY_TABLE.entries.filter((one) => one.kind !== 'spell') });
		expect([main(tab), document.activeElement === begins()]).toEqual([['write-first'], true]);
		await change(tab, 'my-table.json', MY_TABLE);
		expect([main(tab), document.activeElement === begins()]).toEqual([['new'], true]);
	});

	it('follows the search with the same button, which is not drawn anew under who is on it', async () => {
		const tab = await openEditorTab();
		const [begins] = all(tab, '[data-key="new"]');
		begins?.focus();
		search(tab, 'zzz');
		begins?.focus();
		search(tab, '');
		expect([main(tab), all(tab, '[data-key="new"]')[0] === begins]).toEqual([['new'], true]);
	});

	it('follows the tab of a book, and comes and goes as editing is allowed and taken back', async () => {
		const tab = await openEditorTab({ own: [] });
		await book(tab, 'my-table');
		expect(main(tab)).toEqual([]);
		await tab.plugin.ownBooks.mark('emberfall', 'my-table');
		await settled();
		expect([main(tab), all(tab, '.mod-cta')[0]?.textContent]).toEqual([['new'], 'New spell']);
		await press(tab, 'tab knack');
		expect([main(tab), all(tab, '.mod-cta')[0]?.textContent]).toEqual([['new'], 'New knack']);
		await tab.plugin.ownBooks.takeBack('emberfall', 'my-table');
		await settled();
		expect(main(tab)).toEqual([]);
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
