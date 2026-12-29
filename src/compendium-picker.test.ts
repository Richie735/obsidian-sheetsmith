// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompendiumPicker } from './compendium-picker';
import { CORE_RULES, EMBERFALL_FILES, EMBERFALL_LAYOUT, EMBERFALL_SYSTEM } from './test/compendium-example';
import { character } from './test/compendium-sheet';
import { STRAY_NOTES, STRAY_TEXT, STRAY_TEXT_SAFE } from './test/entry-text-forms';
import { EMBERFALL_LAYOUT_PATH, EMBERFALL_PATH, openEmberfall, OpenedSheet, settled } from './test/emberfall-vault';
import { modalButton, modalIsOpen, openModal, pressModalButton } from './test/modal';
import { MarkdownRenderer, Notice, Scope, TextFileView } from './test/obsidian-stub';
import * as safe from './parse/safe-text';
import { PickRequest } from './types';
import { CompendiumEditorView, VIEW_TYPE_COMPENDIUM_EDITOR } from './view/compendium-editor-view';

/*
 * The picker, opened by its button on a real sheet over a vault holding the
 * invented compendium, and followed to the note's bytes.
 */

let openings: { mock: { contexts: unknown[] } };

/** The picker on screen, for the one chord the app's own scope dispatches. */
const picker = (): CompendiumPicker | null =>
	(openings.mock.contexts.at(-1) as CompendiumPicker | undefined) ?? null;

beforeEach(() => {
	document.body.replaceChildren();
	Notice.messages = [];
	Notice.instances = [];
	openings = vi.spyOn(CompendiumPicker.prototype, 'onOpen');
	// No time passes while a page is drawn, so it is drawn whole but where a case says otherwise.
	vi.spyOn(performance, 'now').mockReturnValue(0);
});

afterEach(() => {
	picker()?.close();
	vi.restoreAllMocks();
});

async function openPicker(
	note = character(),
	options: Parameters<typeof openEmberfall>[1] = {},
	id = 'spells',
): Promise<OpenedSheet> {
	const sheet = await openEmberfall(note, options);
	press(sheet, id);
	await settled();
	return sheet;
}

function press(sheet: OpenedSheet, id = 'spells'): void {
	sheet.section(id).querySelector<HTMLButtonElement>('.sheetsmith-record-pick')?.click();
}

const all = (selector: string): HTMLElement[] => Array.from(openModal().querySelectorAll<HTMLElement>(selector));
const one = (selector: string): HTMLElement => {
	const [first] = all(selector);
	if (first === undefined) throw new Error(`nothing matches ${selector}`);
	return first;
};
const text = (selector: string, into: ParentNode = openModal()): string =>
	into.querySelector(selector)?.textContent ?? '';

/** Every row drawn, as `Name | book and values`. */
const rows = (): string[] =>
	all('.sheetsmith-compendium-picker-row').map((row) => `${text('.sheetsmith-compendium-picker-name', row)} | ${text('.sheetsmith-compendium-picker-detail', row)}`);

function row(name: string, book = ''): HTMLElement {
	const found = all('.sheetsmith-compendium-picker-row').find(
		(each) =>
			text('.sheetsmith-compendium-picker-name', each) === name && text('.sheetsmith-compendium-picker-detail', each).startsWith(book),
	);
	if (found === undefined) throw new Error(`no row for ${name}`);
	return found;
}

/** The lines of a row that are seen: one laid out two ways shows the way the row is in. */
function seen(name: string, book = ''): HTMLElement[] {
	const of = row(name, book);
	const ticked = of.classList.contains('sheetsmith-compendium-picker-ticked');
	const unseen = `sheetsmith-compendium-picker-${ticked ? 'resting' : 'warning'}`;
	return Array.from(of.querySelectorAll<HTMLElement>('.sheetsmith-compendium-picker-mark')).filter(
		(mark) => !mark.classList.contains(unseen),
	);
}
const marks = (name: string, book = ''): string[] => seen(name, book).map((mark) => mark.textContent ?? '');
/** The icon each of them wears, and whether it reads at full contrast. */
const icons = (name: string, book = ''): string[] =>
	seen(name, book).map(
		(mark) =>
			`${mark.querySelector<HTMLElement>('[data-icon]')?.dataset.icon}${mark.classList.contains('sheetsmith-compendium-picker-warns') ? ', warns' : ''}`,
	);
const muted = (name: string, book = ''): boolean =>
	row(name, book).classList.contains('sheetsmith-compendium-picker-here');
const chosen = (): string => text('.sheetsmith-compendium-picker-chosen');
const box = (name: string, book = ''): HTMLInputElement =>
	row(name, book).querySelector<HTMLInputElement>('input') as HTMLInputElement;
const opener = (name: string, book = ''): HTMLButtonElement =>
	row(name, book).querySelector<HTMLButtonElement>('button') as HTMLButtonElement;
const count = (): string => text('.sheetsmith-compendium-picker-count');

function search(value: string): void {
	const field = one('.sheetsmith-compendium-picker-search') as HTMLInputElement;
	field.value = value;
	field.dispatchEvent(new Event('input', { bubbles: true }));
}

function menu(label: string): HTMLSelectElement {
	const found = all('.sheetsmith-compendium-picker-filter').find((each) => text('label', each) === label);
	if (found === undefined) throw new Error(`no filter called ${label}`);
	return found.querySelector('select') as HTMLSelectElement;
}
const options = (label: string): string[] => Array.from(menu(label).options).map((option) => option.text);
function filter(label: string, value: string): void {
	const select = menu(label);
	select.value = value;
	select.dispatchEvent(new Event('change', { bubbles: true }));
}

const toggle = (label: string): HTMLElement | undefined =>
	all('.sheetsmith-compendium-picker-switch').find((each) => each.textContent === label);
const flip = (label: string): void => toggle(label)?.querySelector('input')?.click();

const key = (name: string): void => {
	document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
};

/** The spells of a note, by heading. */
const spells = (note: string): string[] => [...note.matchAll(/^### (.*)$/gm)].map((found) => found[1] ?? '');
const spell = (name: string, tie?: string): string =>
	`\n### ${name}\n\n${tie === undefined ? '' : `\`\`\`sheet\nCompendium entry: ${tie}\n\`\`\`\n\n`}Text.\n`;
const holding = (...held: string[]): string => character(`\n## Spells\n${held.join('')}`);

/** A layout with one of its lists changed. */
const listed = (id: string, more: Record<string, unknown>): unknown => ({
	...EMBERFALL_LAYOUT,
	components: EMBERFALL_LAYOUT.components.map((each) => (each.id === id ? { ...each, ...more } : each)),
});

describe('the list', () => {
	it('names the noun and the compendium, and lists by name with replaced entries left out', async () => {
		await openPicker();
		expect(text('.modal-title')).toBe('Add spells from Emberfall');
		expect(rows()).toEqual([
			'Cinder lash | Core rules, revised · Spark · 1 action · Ash',
			'Lantern ward | Core rules, revised · First · 1 reaction · Ash, Tide',
			'Tide step | Core rules, revised · Second · 1 action · Tide',
			'Tide step, the long way | My table · Second · 1 action · Tide',
		]);
		expect(count()).toBe('4 spells');
	});

	it('says more than one of them as its noun is made plural', async () => {
		const title = async (recordName: string): Promise<string> => {
			document.body.replaceChildren();
			await openPicker(character(), { layout: listed('spells', { recordName }) });
			return text('.modal-title');
		};
		const said: string[] = [];
		for (const noun of ['Species', 'Feats', 'Class', 'Ability', 'Spell', 'NPC']) said.push(await title(noun));
		expect(said).toEqual(['species', 'feats', 'classes', 'abilities', 'spells', 'NPCs'].map((words) => `Add ${words} from Emberfall`));
	});

	it('focuses Search first, before the files are read', async () => {
		const sheet = await openEmberfall(character());
		press(sheet);
		expect(document.activeElement?.className).toContain('sheetsmith-compendium-picker-search');
		expect(text('.sheetsmith-compendium-picker-status')).toBe('Reading the compendium…');
		await settled();
		expect(text('.sheetsmith-compendium-picker-status')).toBe('');
		expect(document.activeElement?.className).toContain('sheetsmith-compendium-picker-search');
	});

	it('shows replaced entries only when asked, each saying what replaced it', async () => {
		await openPicker();
		flip('Show replaced entries');
		expect(rows()).toHaveLength(7);
		expect(marks('Ember lash')).toEqual(['Replaced by Cinder lash (Core rules, revised)']);
		expect(marks('Tide step', 'Core rules ·')).toEqual([
			'Replaced by Tide step (Core rules, revised) and Tide step, the long way (My table)',
		]);
		flip('Show replaced entries');
		expect(rows()).toHaveLength(4);
	});

	it('names three replacements as a series', async () => {
		await openPicker(character(), {
			files: {
				...EMBERFALL_FILES,
				'more.json': {
					book: { id: 'more', name: 'More' },
					entries: [{ id: 'third', kind: 'spell', name: 'Third step', replaces: 'core-rules/tide-step' }],
				},
			},
		});
		flip('Show replaced entries');
		expect(marks('Tide step', 'Core rules ·')).toEqual([
			'Replaced by Third step (More), Tide step (Core rules, revised) and Tide step, the long way (My table)',
		]);
	});

	it('draws no switch for replaced entries where there are none', async () => {
		await openPicker(character(), { files: { 'system.json': EMBERFALL_SYSTEM, 'core-rules.json': CORE_RULES } });
		expect(toggle('Show replaced entries')).toBeUndefined();
	});

	it('searches names by every word, whatever the case and accents', async () => {
		await openPicker(character(), {
			files: {
				...EMBERFALL_FILES,
				'more.json': { book: { id: 'more', name: 'More' }, entries: [{ id: 'e', kind: 'spell', name: 'Éclat of Ash' }] },
			},
		});
		search('ASH eclat');
		expect(rows()).toEqual(['Éclat of Ash | More']);
		search('step long');
		expect(rows().map((each) => each.split(' |')[0])).toEqual(['Tide step, the long way']);
	});

	it('filters by book and by each filter field, in the sheet\'s words and the levels\' order', async () => {
		await openPicker();
		expect(all('.sheetsmith-compendium-picker-filter label').map((label) => label.textContent)).toEqual([
			'Book',
			'Level',
			'Casting time',
			'Paths',
		]);
		expect(options('Level')).toEqual(['All', 'Spark', 'First', 'Second']);
		expect(options('Paths')).toEqual(['All', 'Ash', 'Tide']);
		filter('Level', 'Second');
		expect(rows().map((each) => each.split(' |')[0])).toEqual(['Tide step', 'Tide step, the long way']);
		filter('Book', 'My table');
		expect(rows().map((each) => each.split(' |')[0])).toEqual(['Tide step, the long way']);
		filter('Book', '');
		filter('Level', '');
		filter('Paths', 'Ash');
		expect(rows().map((each) => each.split(' |')[0])).toEqual(['Cinder lash', 'Lantern ward']);
	});

	it('keeps the compendium\'s own words for a field that fills nothing here', async () => {
		await openPicker(character(), { layout: listed('spells', { fields: [{ key: 'Range', type: 'text', from: 'range' }] }) });
		expect(options('Level')).toEqual(['All', '0', '1', '2']);
		expect(rows()[0]).toBe('Cinder lash | Core rules, revised · Level 0 · 1 action · Ash');
	});

	it('names the field of a bare number, and of nothing that reads as words', async () => {
		await openPicker(character(), {}, 'knacks');
		expect(rows()).toContain('Ward training | Core rules · Rank 1');
		expect(options('Rank')).toContain('1');
	});

	it('says when nothing matches, and clears every filter at once', async () => {
		await openPicker();
		filter('Level', 'Spark');
		search('zzz');
		expect(rows()).toEqual([]);
		expect(one('.sheetsmith-compendium-picker-none').hidden).toBe(false);
		expect(text('.sheetsmith-compendium-picker-none span')).toBe('No spells match.');
		pressModalButton('Clear filters');
		expect(rows()).toHaveLength(4);
		expect(menu('Level').value).toBe('');
		expect(one('.sheetsmith-compendium-picker-none').hidden).toBe(true);
	});

	it('never draws more than a page, whatever is typed, in a compendium of 34,000', async () => {
		await openPicker(character(), {
			files: {
				'system.json': EMBERFALL_SYSTEM,
				'big.json': {
					book: { id: 'big', name: 'Big' },
					entries: Array.from({ length: 34000 }, (_, at) => ({
						id: `s${at}`,
						kind: 'spell',
						name: `Spell ${String(at).padStart(5, '0')}`,
						fields: { level: at % 3 },
					})),
				},
			},
		});
		expect(all('.sheetsmith-compendium-picker-row')).toHaveLength(100);
		expect(count()).toBe('Showing 100 of 34,000');
		for (const typed of ['s', 'spell', '1', '']) {
			search(typed);
			expect(all('.sheetsmith-compendium-picker-row')).toHaveLength(100);
		}
		pressModalButton('Show 100 more');
		expect(all('.sheetsmith-compendium-picker-row')).toHaveLength(200);
		expect(document.activeElement).toBe(all('.sheetsmith-compendium-picker-row')[100]?.querySelector('input'));
		search('00012');
		expect(count()).toBe('1 spell');
	}, 30000);
});

describe('what a row says', () => {
	it('counts the records already holding its tie', async () => {
		await openPicker(
			holding(
				spell('One', 'core-revised/lantern-ward'),
				spell('Two', 'my-table/long-tide-step'),
				spell('Three', 'MY-TABLE / long-tide-step'),
			),
		);
		expect(marks('Cinder lash')).toEqual([]);
		expect(marks('Lantern ward')).toEqual(['On the sheet']);
		expect(marks('Tide step, the long way')).toEqual(['On the sheet 2 times']);
	});

	it('names what it replaced where the list holds that instead, and where it holds both', async () => {
		await openPicker(holding(spell('Old', 'core-rules/ember-lash')));
		expect(marks('Cinder lash')).toEqual(['On the sheet as Ember lash (Core rules)']);
		picker()?.close();
		await openPicker(holding(spell('Old', 'core-rules/ember-lash'), spell('New', 'core-revised/cinder-lash')));
		expect(marks('Cinder lash')).toEqual(['On the sheet, and as Ember lash (Core rules)']);
	});

	it('names each entry it replaced that the list holds, through a chain', async () => {
		await openPicker(holding(spell('A', 'core-rules/ember-lash'), spell('B', 'core-revised/cinder-lash')), {
			files: {
				...EMBERFALL_FILES,
				'more.json': {
					book: { id: 'more', name: 'More' },
					entries: [{ id: 'last', kind: 'spell', name: 'Last lash', replaces: 'core-revised/cinder-lash' }],
				},
			},
		});
		expect(marks('Last lash')).toEqual([
			'On the sheet as Cinder lash (Core rules, revised) and Ember lash (Core rules)',
		]);
	});

	it('names an entry of an absent book by its tie', async () => {
		const { 'core-rules.json': _gone, ...files } = EMBERFALL_FILES;
		await openPicker(holding(spell('Old', 'core-rules/ember-lash')), { files });
		expect(marks('Cinder lash')).toEqual(['On the sheet as core-rules/ember-lash']);
	});

	it('says what is wrong with an entry, and how much more there is', async () => {
		await openPicker(character(), { layout: listed('spells', { fields: [{ key: 'Range', type: 'text', from: 'range' }] }) });
		expect(marks('Lantern ward')).toEqual(['1 modifier left out']);
		expect(marks('Cinder lash')).toEqual([]);
		picker()?.close();
		await openPicker(character(), { layout: listed('spells', { fields: [{ key: 'Range', type: 'number', from: 'range' }] }) });
		expect(marks('Lantern ward')).toEqual(['Range left blank and 1 more']);
		opener('Lantern ward').click();
		expect(all('.sheetsmith-compendium-said li')).toHaveLength(2);
	});
});

describe('the preview', () => {
	it('opens one entry at a time, as the record will be written', async () => {
		await openPicker();
		opener('Lantern ward').click();
		await settled();
		const preview = (): HTMLElement => row('Lantern ward').querySelector('.sheetsmith-compendium-picker-preview') as HTMLElement;
		expect(Array.from(preview().querySelectorAll('.sheetsmith-compendium-picker-field')).map((field) => field.textContent)).toEqual([
			'LevelFirst',
			'Casting time1 reaction',
			'RangeSelf',
			'Modifiersarmor_class += 3 as ward when Active',
		]);
		expect(text('.sheetsmith-compendium-picker-prose', preview())).toBe('Warm light flares as a blow lands.\n\n*Ash, Tide*');
		expect(opener('Lantern ward').getAttribute('aria-expanded')).toBe('true');
		opener('Cinder lash').click();
		expect(preview().hidden).toBe(true);
		expect(opener('Lantern ward').getAttribute('aria-expanded')).toBe('false');
		opener('Cinder lash').click();
		expect(opener('Cinder lash').getAttribute('aria-expanded')).toBe('false');
	});

	it('says every sentence for what would be left out, before anything is added', async () => {
		await openPicker(character(), { layout: listed('spells', { fields: [{ key: 'Range', type: 'text', from: 'range' }] }) });
		opener('Lantern ward').click();
		expect(text('.sheetsmith-compendium-said')).toBe(
			'Spells has no modifier field, so "armor_class += 3 as ward" was left out.',
		);
	});

	it('shows the text as written where the app cannot draw it', async () => {
		await openPicker();
		MarkdownRenderer.failNextRender = true;
		opener('Cinder lash').click();
		await settled();
		expect(text('.sheetsmith-compendium-picker-prose')).toContain('A whip of cinders');
	});

	it('follows no link out of the picker', async () => {
		await openPicker();
		opener('Cinder lash').click();
		await settled();
		const link = one('.sheetsmith-compendium-picker-prose').createEl('a', { cls: 'internal-link', href: 'Harbor' });
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		link.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(true);
	});
});

/** The example with one entry whose text and name hold every form that would run or load. */
const STRAYS = { ...EMBERFALL_FILES, 'strays.json': {
	book: { id: 'strays', name: 'Strays' },
	entries: [{ id: 'one', kind: 'spell', name: 'Stray `$= x`', fields: { level: 1, casting: '1 action', range: 'Near', paths: ['Ash'], text: STRAY_TEXT } }],
} };

describe('an entry that would run code or load from the web', () => {
	const STRAY = 'Stray `$= x`';
	const layout = listed('spells', { compendiumBody: '{text}' });

	it('is drawn safe, says what changed, and is written as it was drawn', async () => {
		const rendered = vi.spyOn(MarkdownRenderer, 'render');
		const sheet = await openPicker(character(), { files: STRAYS, layout });
		opener(STRAY).click();
		await settled();
		const drawn = rendered.mock.calls.map(([, markdown]) => markdown);
		expect(drawn).toEqual([STRAY_TEXT_SAFE]);
		expect(all('.sheetsmith-compendium-said li').map((one) => one.textContent)).toEqual(
			// One of its own in the text, and one in the name.
			STRAY_NOTES.map((note) => (note === '1 inline Dataview script will not run.' ? '2 inline Dataview scripts will not run.' : note)),
		);
		expect(all('.sheetsmith-compendium-picker-field').map((field) => field.textContent)[0]).toBe('NameStray `\\$= x`');
		// Nothing is left out, so its row and the notice after it are any other's.
		expect(marks(STRAY)).toEqual([]);
		box(STRAY).click();
		pressModalButton('Add 1 spell');
		await settled();
		expect(sheet.text()).toContain(`\n\n${STRAY_TEXT_SAFE}\n`);
		expect(spells(sheet.text())).toEqual(['Stray `\\$= x`']);
		expect(Notice.messages.join()).not.toMatch(/will not run|shown as|does not show/);
		expect(await sheet.app.vault.read(sheet.app.vault.getFileByPath(`${EMBERFALL_PATH}/strays.json`)!)).toBe(JSON.stringify(STRAYS['strays.json']));
	});

	it('leaves what was typed by hand beside it as it is', async () => {
		const typed = `\n### Mine\n\n${STRAY_TEXT}\n`;
		const sheet = await openPicker(holding(typed), { files: STRAYS, layout });
		box(STRAY).click();
		pressModalButton('Add 1 spell');
		await settled();
		expect(spells(sheet.text())).toEqual(['Mine', 'Stray `\\$= x`']);
		expect(sheet.text().startsWith(holding(typed))).toBe(true);
	});
});

it('converts no more entries of a large compendium than it draws', async () => {
	const entries = Array.from({ length: 1000 }, (_, at) => ({ id: `e${at}`, kind: 'spell', name: `Entry ${at}`, fields: { text: STRAY_TEXT } }));
	const sheet = await openEmberfall(character(), { files: { ...EMBERFALL_FILES, 'many.json': { book: { id: 'many', name: 'Many' }, entries } } });
	const made = vi.spyOn(safe, 'safeText');
	press(sheet);
	await settled();
	expect(count()).toContain('of 1,004');
	expect(made.mock.calls.length).toBeGreaterThan(0);
	expect(made.mock.calls.length).toBeLessThanOrEqual(all('.sheetsmith-compendium-picker-row').length);
});

describe('what a press or a search brings into view', () => {
	/** A scroller 200px tall whose content sits at the offsets given, from its top. */
	const measured = (offsets: (el: Element) => { top: number; bottom: number } | undefined): HTMLElement => {
		const scroller = one('.sheetsmith-compendium-picker-scroller');
		Object.defineProperty(scroller, 'clientHeight', { value: 200, configurable: true });
		vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
			if (this === scroller) return { top: 100, bottom: 300 } as DOMRect;
			const at = offsets(this) ?? { top: 0, bottom: 0 };
			const moved = 100 - scroller.scrollTop;
			return { top: at.top + moved, bottom: at.bottom + moved } as DOMRect;
		});
		return scroller;
	};
	const placed = (name: string, row: number, bottom: number) => (el: Element) =>
		el === opener(name).closest('.sheetsmith-compendium-picker-row')
			? { top: row, bottom }
			: el.classList.contains('sheetsmith-compendium-picker-preview')
				? { top: row + 40, bottom }
				: undefined;

	it.each([
		['by as much as it hangs below', 150, 260, 60],
		['only as far as its own row stays in view', 150, 600, 150],
		['not at all where it is in view', 20, 180, 0],
	])('scrolls a pressed preview %s', async (_what, row, bottom, scrolled) => {
		await openPicker();
		const scroller = measured(placed('Lantern ward', row, bottom));
		opener('Lantern ward').click();
		await settled();
		expect(scroller.scrollTop).toBe(scrolled);
	});

	it('brings a row back that a preview closing above it took out of view', async () => {
		await openPicker();
		const scroller = measured(placed('Lantern ward', 30, 150));
		scroller.scrollTop = 80;
		opener('Lantern ward').click();
		await settled();
		expect(scroller.scrollTop).toBe(30);
	});

	it('brings the results up after a search where the filters take half the room, and not otherwise', async () => {
		await openPicker();
		let list = 134;
		const scroller = measured((el) =>
			el.matches('.sheetsmith-compendium-picker-list, .sheetsmith-compendium-picker-none') ? { top: list, bottom: 999 } : undefined,
		);
		search('lan');
		expect(scroller.scrollTop).toBe(134);
		search('moonrise');
		expect(scroller.scrollTop).toBe(134);
		// A filter is above the list, so changing one goes back to it.
		flip('Show replaced entries');
		expect(scroller.scrollTop).toBe(0);
		list = 90;
		search('lan');
		expect(scroller.scrollTop).toBe(0);
	});
});

describe('a page that takes longer than a frame', () => {
	const drawn = (): HTMLElement[] => all('.sheetsmith-compendium-picker-row');
	/** Every row takes a whole frame. */
	const slowly = (): void => {
		let now = 0;
		vi.spyOn(performance, 'now').mockImplementation(() => (now += 20));
	};

	it('is drawn from the top in turns, each row with its mark, and opens a preview again in place', async () => {
		await openPicker(character(), { layout: listed('spells', { fields: [{ key: 'Range', type: 'number', from: 'range' }] }) });
		flip('Show replaced entries');
		const whole = rows();
		const wrong = (): number => drawn().filter((row) => row.querySelector('.sheetsmith-compendium-picker-warns') !== null).length;
		const attention = wrong();
		expect(attention).toBeGreaterThan(0);
		opener('Lantern ward').click();
		slowly();
		flip('Show replaced entries');
		flip('Show replaced entries');
		expect(rows()).toEqual(whole.slice(0, 1));
		await settled();
		await settled();
		expect(rows()).toEqual(whole);
		expect(wrong()).toBe(attention);
		expect(opener('Lantern ward').getAttribute('aria-expanded')).toBe('true');
		expect(one('.sheetsmith-compendium-picker-list').style.minHeight).toBe('');
	});

	it('gives way to what is typed next', async () => {
		await openPicker();
		slowly();
		search('l');
		expect(drawn()).toHaveLength(1);
		search('tide');
		await settled();
		expect(rows().every((row) => row.startsWith('Tide'))).toBe(true);
	});

	it.each([
		['stops at closing', true],
		['goes on while open', false],
	])('%s', async (_what, closing) => {
		await openPicker();
		// Counted, since what a closed picker went on drawing would be on no page to
		// find: the replaced entries are the ones not converted yet.
		const { request } = (picker() as unknown as { options: { request: PickRequest } }).options;
		const converted = vi.spyOn(request, 'convert');
		slowly();
		flip('Show replaced entries');
		expect(drawn()).toHaveLength(1);
		expect(converted).not.toHaveBeenCalled();
		if (closing) picker()?.close();
		await settled();
		await settled();
		expect(converted.mock.calls.length > 0).toBe(!closing);
	});
});

describe('an entry on the sheet already', () => {
	const LONG = 'Tide step, the long way';
	const on = (name: string, tie: string): string => spell(name, tie);

	it('mutes its name, says so, and can still be chosen', async () => {
		const sheet = await openPicker(holding(on('Mine', 'core-revised/lantern-ward')));
		expect([muted('Lantern ward'), muted('Tide step')]).toEqual([true, false]);
		expect([marks('Lantern ward'), icons('Lantern ward')]).toEqual([['On the sheet'], ['check']]);
		expect(box('Lantern ward').disabled).toBe(false);
		box('Lantern ward').click();
		pressModalButton('Add 1 spell');
		await settled();
		expect(modalIsOpen()).toBe(false);
		expect(spells(sheet.text())).toEqual(['Mine', 'Lantern ward']);
	});

	it.each([
		['once', [on('A', 'core-revised/cinder-lash')], ['On the sheet'], ['On the sheet, adds another'], true],
		[
			'twice',
			[on('A', 'core-revised/cinder-lash'), on('B', 'core-revised/cinder-lash')],
			['On the sheet 2 times'],
			['On the sheet 2 times, adds another'],
			true,
		],
		[
			'as what it replaced',
			[on('A', 'core-rules/ember-lash')],
			['On the sheet as Ember lash (Core rules)'],
			['On the sheet as Ember lash (Core rules)'],
			false,
		],
		[
			'itself and as what it replaced',
			[on('A', 'core-rules/ember-lash'), on('B', 'core-revised/cinder-lash')],
			['On the sheet, and as Ember lash (Core rules)'],
			['On the sheet, and as Ember lash (Core rules), adds another'],
			true,
		],
		['by name', [spell('Cinder lash')], ['Same name on the sheet'], ['Same name on the sheet, adds another'], true],
		[
			'by name and as what it replaced',
			[spell('Cinder lash'), on('A', 'core-rules/ember-lash')],
			['On the sheet as Ember lash (Core rules)', 'Same name on the sheet'],
			['On the sheet as Ember lash (Core rules)', 'Same name on the sheet, adds another'],
			true,
		],
	])('warns once ticked and stops once unticked: %s', async (_how, held, resting, ticked, counts) => {
		await openPicker(holding(...held));
		const icon = icons('Cinder lash');
		expect([marks('Cinder lash'), muted('Cinder lash')]).toEqual([resting, counts]);
		expect(icon.some((one) => one.includes('warns'))).toBe(false);
		box('Cinder lash').click();
		expect([marks('Cinder lash'), muted('Cinder lash')]).toEqual([ticked, counts]);
		expect(icons('Cinder lash')).toEqual(ticked.map(() => 'alert-triangle, warns'));
		expect(chosen()).toBe(counts ? '1 chosen, 1 already on the sheet' : '1 chosen');
		// Drawn again by a search, it still warns.
		search('cinder');
		expect(marks('Cinder lash')).toEqual(ticked);
		box('Cinder lash').click();
		expect([marks('Cinder lash'), icons('Cinder lash')]).toEqual([resting, icon]);
		expect(chosen()).toBe('None chosen');
	});

	it('counts every chosen row that is there, those a search hides included', async () => {
		await openPicker(
			holding(on('A', 'core-revised/lantern-ward'), spell(LONG), on('B', 'core-rules/ember-lash')),
		);
		box('Tide step').click();
		expect(chosen()).toBe('1 chosen');
		box('Lantern ward').click();
		expect(chosen()).toBe('2 chosen, 1 already on the sheet');
		search('long way');
		box(LONG).click();
		expect(chosen()).toBe('3 chosen, 2 already on the sheet');
		search('cinder');
		box('Cinder lash').click();
		expect(chosen()).toBe('4 chosen, 2 already on the sheet');
	});

	it('ignores case in a same name, and says it once for any number of them', async () => {
		await openPicker(holding(spell('CINDER lash'), spell('cinder Lash')));
		expect(marks('Cinder lash')).toEqual(['Same name on the sheet']);
		expect(marks('Lantern ward')).toEqual([]);
	});

	it('ignores the spaces round a name in the note and in the compendium, which reading both takes off', async () => {
		const entries = CORE_RULES.entries.map((entry) => ({ ...entry, name: `  ${entry.name} ` }));
		await openPicker(holding('\n###   Lantern ward   \n\nText.\n'), {
			files: { 'system.json': EMBERFALL_SYSTEM, 'core-rules.json': { ...CORE_RULES, entries } },
		});
		expect(marks('Lantern ward')).toEqual(['Same name on the sheet']);
	});

	it('takes one name in two encodings for the same, and an accent for a difference', async () => {
		const entry = (id: string, name: string) => ({ id, kind: 'spell', name, fields: {} });
		await openPicker(holding(spell('\u00c9clat'), spell('Noel')), {
			files: {
				'system.json': EMBERFALL_SYSTEM,
				// An E and a combining accent, where the note has the one letter.
				'core-rules.json': { ...CORE_RULES, entries: [entry('one', 'E\u0301clat'), entry('two', 'Eclat'), entry('three', 'No\u00ebl')] },
			},
		});
		expect(marks('E\u0301clat')).toEqual(['Same name on the sheet']);
		expect(marks('Eclat')).toEqual([]);
		expect(marks('No\u00ebl')).toEqual([]);
	});

	it('says only that the entry is there where a same name is too', async () => {
		await openPicker(holding(spell('Cinder lash'), on('Mine', 'core-revised/cinder-lash')));
		expect(marks('Cinder lash')).toEqual(['On the sheet']);
	});

	it.each(['core-revised/lantern-ward', 'core-rules/gone'])(
		'takes no record tied to %s for a same name',
		async (tie) => {
			await openPicker(holding(on('Cinder lash', tie)));
			expect([marks('Cinder lash'), muted('Cinder lash')]).toEqual([[], false]);
		},
	);

	it('writes nothing by opening or ticking, and no tie on the record whose name it shares', async () => {
		const before = holding(spell('Cinder lash'));
		const sheet = await openPicker(before);
		box('Cinder lash').click();
		expect(sheet.text()).toBe(before);
		pressModalButton('Add 1 spell');
		await settled();
		expect(sheet.text().startsWith(before)).toBe(true);
	});

	it('says the warning and the count aloud in one message for a tick, by a press or the space bar', async () => {
		await openPicker(holding(on('A', 'core-revised/lantern-ward'), spell('Cinder lash'), on('B', 'core-rules/ember-lash')));
		const live = one('[aria-live]');
		const said: string[] = [];
		const setText = live.setText.bind(live);
		live.setText = (words) => {
			setText(words);
			said.push(live.textContent ?? '');
		};
		box('Lantern ward').click();
		box('Tide step').click();
		opener('Cinder lash').focus();
		key(' ');
		box('Lantern ward').click();
		expect(said).toEqual([
			'On the sheet, adds another. 1 chosen, 1 already on the sheet',
			'2 chosen, 1 already on the sheet',
			'On the sheet as Ember lash (Core rules). Same name on the sheet, adds another. 3 chosen, 2 already on the sheet',
			'2 chosen, 1 already on the sheet',
		]);
		// The bar's own words are not a second live region.
		expect(one('.sheetsmith-compendium-picker-chosen').closest('[aria-live], [role="status"]')).toBeNull();
	});

	/** What a row's checkbox is described by, from the one element that holds it. */
	const described = (name: string): string | null => {
		const id = box(name).getAttribute('aria-describedby');
		return id === null ? null : (document.getElementById(id)?.textContent ?? '');
	};

	it('describes the checkbox by the same words before and after a tick, a stop between two lines', async () => {
		await openPicker(holding(on('A', 'core-rules/ember-lash'), spell('Cinder lash')));
		const words = 'On the sheet as Ember lash (Core rules). Same name on the sheet';
		expect(described('Cinder lash')).toBe(words);
		box('Cinder lash').click();
		expect(described('Cinder lash')).toBe(words);
		expect(described('Lantern ward')).toBeNull();
	});

	it('describes it by what a pick would leave out too, and says each once', async () => {
		const [first] = CORE_RULES.entries;
		const entries = [{ ...first, id: 'ruin', name: 'Ruin', modifiers: [{ change: 'nowhere += luck', applies: 'always' }] }];
		await openPicker(holding(spell('Ruin')), {
			files: { 'system.json': EMBERFALL_SYSTEM, 'core-rules.json': { ...CORE_RULES, entries } },
		});
		const wrong = marks('Ruin').at(-1) ?? '';
		expect(wrong).not.toBe('Same name on the sheet');
		expect(described('Ruin')).toBe(`Same name on the sheet. ${wrong}`);
		// Out of the reading order, and out of the row's own button, which draws the lines.
		const held = document.getElementById(box('Ruin').getAttribute('aria-describedby') ?? '');
		expect(held?.hidden).toBe(true);
		expect(opener('Ruin').contains(held)).toBe(false);
		// Nor is it said again by the tick's own message.
		box('Ruin').click();
		expect(one('[aria-live]').textContent).not.toContain(wrong);
	});
});

describe('choosing', () => {
	it('keeps choices through every filter, and shows them alone when asked', async () => {
		await openPicker();
		/** Whether **Chosen only** is hidden, and whether it is off. */
		const only = (): unknown[] => [toggle('Chosen only')?.hidden, toggle('Chosen only')?.querySelector('input')?.disabled];
		expect(only()).toEqual([false, true]);
		expect((modalButton('Add spells')).disabled).toBe(true);
		box('Lantern ward').click();
		search('cinder');
		box('Cinder lash').click();
		search('');
		expect([box('Lantern ward').checked, box('Cinder lash').checked, box('Tide step').checked]).toEqual([true, true, false]);
		expect(text('.sheetsmith-compendium-picker-chosen')).toBe('2 chosen');
		flip('Chosen only');
		expect(rows()).toHaveLength(2);
		// Unticking moves nothing under the finger, and takes no control away.
		box('Lantern ward').click();
		box('Cinder lash').click();
		expect(rows()).toHaveLength(2);
		expect(only()).toEqual([false, false]);
		flip('Chosen only');
		expect(rows()).toHaveLength(4);
		expect(only()).toEqual([false, true]);
	});

	it('shows a chosen replaced entry among the chosen once replaced ones are hidden again', async () => {
		await openPicker();
		flip('Show replaced entries');
		box('Ember lash').click();
		flip('Show replaced entries');
		flip('Chosen only');
		expect(rows()).toHaveLength(1);
	});

	it('adds everything chosen in one write, in the list\'s order, after what the note holds', async () => {
		const before = holding(spell('Typed'));
		const sheet = await openPicker(before);
		box('Lantern ward').click();
		box('Cinder lash').click();
		const commits = vi.spyOn(sheet.view, 'requestSave');
		pressModalButton('Add 2 spells');
		await settled();
		expect(modalIsOpen()).toBe(false);
		expect(commits).toHaveBeenCalledTimes(1);
		expect(sheet.text().startsWith(before)).toBe(true);
		expect(spells(sheet.text())).toEqual(['Typed', 'Cinder lash', 'Lantern ward']);
		expect(sheet.text()).toContain('Compendium entry: core-revised/cinder-lash\n');
		expect((document.activeElement as HTMLInputElement).value).toBe('Cinder lash');
		expect(Notice.instances).toHaveLength(0);
	});

	it('lists by record what was left out, once it is written', async () => {
		const sheet = await openPicker(character(), {
			layout: listed('spells', { fields: [{ key: 'Range', type: 'text', from: 'range' }] }),
		});
		box('Lantern ward').click();
		box('Cinder lash').click();
		const fragments: string[] = [];
		vi.spyOn(Notice.instances, 'push').mockImplementation(() => 0);
		vi.spyOn(Notice.messages, 'push').mockImplementation(() => 0);
		const made = vi.spyOn(globalThis as unknown as { createFragment: (build: (into: DocumentFragment) => void) => DocumentFragment }, 'createFragment');
		pressModalButton('Add 2 spells');
		await settled();
		for (const result of made.mock.results) {
			fragments.push((result.value as DocumentFragment).textContent ?? '');
		}
		expect(fragments).toEqual([
			'Lantern ward: Spells has no modifier field, so "armor_class += 3 as ward" was left out.',
		]);
		expect(spells(sheet.text())).toEqual(['Cinder lash', 'Lantern ward']);
	});
});

describe('the whole pick', () => {
	it('is made with keys alone', async () => {
		const sheet = await openPicker();
		key('ArrowDown');
		expect(document.activeElement).toBe(box('Cinder lash'));
		// The box takes Space itself, as a press.
		(document.activeElement as HTMLInputElement).click();
		key('ArrowDown');
		expect(document.activeElement).toBe(box('Lantern ward'));
		key('Enter');
		expect(opener('Lantern ward').getAttribute('aria-expanded')).toBe('true');
		opener('Lantern ward').focus();
		key('ArrowDown');
		expect(document.activeElement).toBe(opener('Tide step'));
		key(' ');
		expect(box('Tide step').checked).toBe(true);
		expect(opener('Tide step').getAttribute('aria-expanded')).toBe('false');
		key('ArrowUp');
		key('ArrowUp');
		key('ArrowUp');
		expect(document.activeElement?.className).toContain('sheetsmith-compendium-picker-search');
		expect((picker() as unknown as { scope: Scope }).scope.press(['Mod'], 'Enter')).toBe(true);
		await settled();
		expect(spells(sheet.text())).toEqual(['Cinder lash', 'Tide step']);
	});

	it('is made with presses alone', async () => {
		const sheet = await openPicker();
		opener('Lantern ward').click();
		box('Lantern ward').click();
		pressModalButton('Add 1 spell');
		await settled();
		expect(spells(sheet.text())).toEqual(['Lantern ward']);
	});

	it('writes nothing by the chord where nothing is chosen', async () => {
		const sheet = await openPicker();
		(picker() as unknown as { scope: Scope }).scope.press(['Mod'], 'Enter');
		await settled();
		expect(modalIsOpen()).toBe(true);
		expect(sheet.text()).toBe(character());
	});

	it('listens for no hover and no drag', () => {
		const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'compendium-picker.ts'), 'utf8');
		const heard = [...source.matchAll(/addEventListener\('([a-z]+)'/g)].map((found) => found[1]);
		expect(heard.length).toBeGreaterThan(5);
		expect([...new Set(heard)].sort()).toEqual(['blur', 'change', 'click', 'input', 'keydown']);
	});
});

describe('nothing to list', () => {
	it.each<[string, Parameters<typeof openEmberfall>[1], string]>([
		[
			'the system is missing',
			{ files: {} },
			'No compendium called "emberfall" is in "Sheetsmith compendiums". Put its folder back, or choose another in the layout editor.',
		],
		[
			'the kind is missing',
			{ layout: listed('spells', { compendiumKind: 'charm' }) },
			'Emberfall has no kind called "charm". Choose one it has for this list, in the layout editor.',
		],
		['the kind has no entries', { files: { 'system.json': EMBERFALL_SYSTEM } }, 'Emberfall has no spells yet.'],
	])('says so where %s, and draws no list', async (_what, given, said) => {
		await openPicker(character(), given);
		expect(text('.sheetsmith-compendium-picker-status')).toBe(said);
		expect(all('.sheetsmith-compendium-picker-list, .sheetsmith-compendium-picker-search, .sheetsmith-compendium-picker-bar')).toEqual([]);
		expect(document.activeElement).toBe(one('.sheetsmith-compendium-picker-status'));
	});

	it('names what is wrong with the files above the entries that are good', async () => {
		await openPicker(character(), {
			files: { ...EMBERFALL_FILES, 'broken.json': '{ "book":', 'odd.json': { entries: [] } },
		});
		expect(text('.sheetsmith-compendium-picker-problems summary')).toBe('2 problems in this compendium');
		const lines = all('.sheetsmith-compendium-picker-problems li').map((line) => line.textContent ?? '');
		expect(lines[0]).toMatch(/^broken\.json: It is not valid JSON/);
		expect(lines[1]).toMatch(/^odd\.json: It names no book/);
		expect(rows()).toHaveLength(4);
	});
});

describe('the ways into the compendium editor', () => {
	/** A sheet whose workspace swaps the editor's tab in, as the app does. */
	async function withEditor(note = character(), options: Parameters<typeof openEmberfall>[1] = {}): Promise<OpenedSheet> {
		const sheet = await openEmberfall(note, options);
		sheet.app.workspace.swapsViews = true;
		sheet.app.viewRegistry.viewByType[VIEW_TYPE_COMPENDIUM_EDITOR] = (leaf) =>
			new CompendiumEditorView(leaf as never, sheet.plugin) as never;
		press(sheet);
		await settled();
		return sheet;
	}
	const editor = (sheet: OpenedSheet): CompendiumEditorView | null =>
		sheet.app.workspace
			.getLeavesOfType(VIEW_TYPE_COMPENDIUM_EDITOR)
			.map((leaf) => leaf.view as unknown as CompendiumEditorView)[0] ?? null;
	const click = async (selector: string): Promise<void> => {
		one(selector).click();
		await settled();
	};

	it('opens an entry from its preview, once the picker has closed', async () => {
		const sheet = await withEditor();
		row('Lantern ward').querySelector<HTMLButtonElement>('.sheetsmith-compendium-picker-open')?.click();
		expect(text('.sheetsmith-compendium-picker-edit')).toBe('Open in compendium editor');
		await click('.sheetsmith-compendium-picker-edit');
		expect(modalIsOpen()).toBe(false);
		expect(editor(sheet)?.contentEl.textContent).toContain('core-revised/lantern-ward');
	});

	it('writes a new one from under the list, by the name nothing had', async () => {
		const sheet = await withEditor();
		expect(text('.sheetsmith-compendium-picker-foot .sheetsmith-compendium-picker-write')).toBe('Write a new spell');
		const search = one('.sheetsmith-compendium-picker-search') as HTMLInputElement;
		search.value = 'Moonrise ';
		search.dispatchEvent(new Event('input'));
		await click('.sheetsmith-compendium-picker-write');
		const name = editor(sheet)?.contentEl.querySelector<HTMLTextAreaElement>('[data-field="name"] textarea');
		expect(name?.value).toBe('Moonrise');
	});

	it('names nothing where the search found something', async () => {
		const sheet = await withEditor();
		const search = one('.sheetsmith-compendium-picker-search') as HTMLInputElement;
		search.value = 'Lantern';
		search.dispatchEvent(new Event('input'));
		await click('.sheetsmith-compendium-picker-write');
		expect(editor(sheet)?.contentEl.querySelector<HTMLTextAreaElement>('[data-field="name"] textarea')?.value).toBe('');
	});

	it('offers it where the kind has none', async () => {
		const sheet = await withEditor(character(), { files: { 'system.json': EMBERFALL_SYSTEM } });
		expect(openModal().textContent).toContain('Emberfall has no spells yet.');
		await click('.sheetsmith-compendium-picker-write');
		expect(editor(sheet)).not.toBeNull();
	});

	it('asks where something is chosen, and Cancel keeps the picker and the choices', async () => {
		const sheet = await withEditor();
		for (const name of ['Cinder lash', 'Lantern ward']) row(name).querySelector('input')?.click();
		await click('.sheetsmith-compendium-picker-write');
		const asked = (): HTMLElement | undefined =>
			Array.from(document.querySelectorAll<HTMLElement>('.modal')).find((modal) => modal.textContent?.includes('Open the compendium editor?'));
		const answer = async (words: string): Promise<void> => {
			Array.from(asked()?.querySelectorAll('button') ?? []).find((button) => button.textContent === words)?.click();
			await settled();
		};
		expect(asked()?.textContent).toContain('Open the compendium editor? The 2 spells you chose are not added.');
		await answer('Cancel');
		expect(asked()).toBeUndefined();
		expect(text('.sheetsmith-compendium-picker-chosen')).toBe('2 chosen');
		expect(editor(sheet)).toBeNull();
		row('Cinder lash').querySelector('input')?.click();
		await click('.sheetsmith-compendium-picker-write');
		expect(asked()?.textContent).toContain('The spell you chose is not added.');
		const before = sheet.text();
		await answer('Open editor');
		expect(modalIsOpen()).toBe(false);
		expect(editor(sheet)).not.toBeNull();
		expect(sheet.text()).toBe(before);
	});
});

describe('what changed while the picker was open', () => {
	/** Choose Cinder lash, let `change` happen, then add. */
	async function pickAcross(change: (sheet: OpenedSheet) => Promise<void> | void, note = character()): Promise<OpenedSheet> {
		const sheet = await openPicker(note);
		box('Cinder lash').click();
		await change(sheet);
		await settled();
		pressModalButton('Add 1 spell');
		await settled();
		return sheet;
	}
	const load = (sheet: OpenedSheet, file: unknown): Promise<void> =>
		(sheet.view as unknown as TextFileView).onLoadFile(file as never);

	it('the note\'s text: written after what it holds now', async () => {
		const now = holding(spell('From another pane'));
		const { text: held } = await pickAcross(({ view }) => view.setViewData(now, false));
		expect(held().startsWith(now)).toBe(true);
		expect(spells(held())).toEqual(['From another pane', 'Cinder lash']);
		expect(Notice.messages).toEqual([]);
	});

	it('the note\'s name: written, since the sheet still shows it', async () => {
		const { text: held } = await pickAcross(({ app, file }) => app.vault.rename(file, 'Mira the second.md'));
		expect(spells(held())).toEqual(['Cinder lash']);
		expect(Notice.messages).toEqual([]);
	});

	it('another note in the sheet: nothing written, and a notice', async () => {
		const other = character(`\n## Spells\n${spell('Theirs')}`);
		const { text: held } = await pickAcross(async (sheet) => {
			await load(sheet, await sheet.app.vault.create('Other.md', other));
		});
		expect(held()).toBe(other);
		expect(Notice.messages).toEqual(['No spell was added: that character is no longer open.']);
	});

	it('the sheet closed: nothing written, and a notice', async () => {
		const sheet = await pickAcross(async ({ view, file }) => {
			await (view as unknown as TextFileView).onUnloadFile(file);
			(view as unknown as { file: null }).file = null;
		});
		expect(await sheet.app.vault.read(sheet.file)).toBe(character());
		expect(Notice.messages).toEqual(['No spell was added: that character is no longer open.']);
	});

	const LAYOUT_CHANGED =
		'No spell was added: the layout changed while the picker was open. Open it again to pick from the layout as it is now.';

	it('the layout edited: nothing written, and a notice', async () => {
		const sheet = await pickAcross(async ({ app }) => {
			const layout = app.vault.getFileByPath(EMBERFALL_LAYOUT_PATH);
			await app.vault.modify(layout!, JSON.stringify(listed('spells', { label: 'Charms' })));
		});
		expect(sheet.text()).toBe(character());
		expect(Notice.messages).toEqual([LAYOUT_CHANGED]);
	});

	it('the note names another layout: nothing written, and a notice', async () => {
		const other = character().replace('sheet-layout: Emberfall', 'sheet-layout: Other');
		const { text: held } = await pickAcross(({ view }) => view.setViewData(other, false));
		expect(held()).toBe(other);
		expect(Notice.messages).toEqual([LAYOUT_CHANGED]);
	});

	it('the compendium\'s files: written as the preview showed it', async () => {
		const { text: held } = await pickAcross(async ({ app, plugin }) => {
			const path = `${EMBERFALL_PATH}/core-revised.json`;
			await app.vault.modify(app.vault.getFileByPath(path)!, '{}');
			plugin.compendiums.changed(path);
		});
		expect(held()).toContain('A whip of cinders strikes one foe and clings.');
		expect(Notice.messages).toEqual([]);
	});
});
