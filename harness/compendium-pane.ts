/*
 * Renders picking from a compendium outside Obsidian
 * (`docs/features/compendium.md`, **Held by the harness**).
 *
 * The genuine `SheetView`, picker and `LayoutEditorView` over a stub vault
 * holding the feature doc's invented compendium (`src/test/compendium-example.ts`),
 * after `snapshot-pane.ts`. Every state is reached the way a reader reaches it: a
 * record opened by its disclosure, the picker by its button, an entry by its own
 * press, a file taken out of the vault, a key retyped.
 */

import { App } from '../src/test/obsidian-stub';
import {
	EMBERFALL_FILES,
	EMBERFALL_LAYOUT,
	EMBERFALL_SYSTEM,
} from '../src/test/compendium-example';
import { character } from '../src/test/compendium-sheet';
import { STRAY_TEXT } from '../src/test/entry-text-forms';
import { openEmberfall, settled, writeCompendium } from '../src/test/emberfall-vault';
import { fakePlugin, LAYOUT_FOLDER } from '../src/test/plugin';
import { openView, showFile } from '../src/test/workspace';
import { LayoutEditorView } from '../src/view/layout-editor-view';

/**
 * Each state the pane stages.
 *
 * The picker: `picker` (every mark, two chosen), `focused` (the same, with the
 * keyboard on the first row's ticked box), `preview` (Lantern ward open,
 * with its modifier and a value its field cannot hold), `several` (a row with more
 * than one thing wrong, and a level this list does not fill, so a bare number), `safe`
 * (an entry open whose name and text hold something for every note), `again`
 * (each way an entry can be on the sheet already, as it rests and once ticked), `empty` (a search nothing answers), `nothing`
 * (a kind no book holds), `problems` (a broken file, a good one beside it) and
 * `missing` (the system's folder gone).
 *
 * The sheet: `sheet` (the foot, and a record open on each source line a present
 * system gives) and `sheet-missing` (the line where the system is gone).
 *
 * The layout editor: `layout` and `layout-problems` (the **Compendium** section
 * as it should be, and with each report), `list`, `list-problems`, `list-kind`
 * and `list-no-system` (a Record set's fields), `list-fill` (a kind just chosen,
 * with a field nothing matches and one whose type does not fit), `list-added` (one
 * the kind could fill, added since), and `switch` (the question a rename asks).
 * `list` is a finished one, with nothing under its menu.
 */
export const COMPENDIUM_STATES = [
	'picker',
	'focused',
	'preview',
	'several',
	'safe',
	'again',
	'empty',
	'nothing',
	'problems',
	'missing',
	'sheet',
	'sheet-missing',
	'layout',
	'layout-problems',
	'list',
	'list-problems',
	'list-kind',
	'list-no-system',
	'list-fill',
	'list-added',
	'switch',
] as const;
export type CompendiumState = (typeof COMPENDIUM_STATES)[number];

type Loose = Record<string, unknown>;
type Files = Readonly<Record<string, unknown>>;

/** A record as the note holds one that was picked. */
function record(name: string, tie: string, lines: string, body: string): string {
	return `\n### ${name}\n\n\`\`\`sheet\n${lines}Compendium entry: ${tie}\n\`\`\`\n\n${body}\n`;
}

const EMBER_LASH = record(
	'Ember lash',
	'core-rules/ember-lash',
	'Level: 0\nCasting time: 1 action\nRange: Near\n',
	'A whip of sparks strikes one foe you can see.\n\n*Ash*',
);
const TIDE_STEP = record(
	'Tide step',
	'core-rules/tide-step',
	'Level: 2\nCasting time: 1 action\nRange: 10 paces\n',
	'You step into water and out of other water nearby.',
);
const LANTERN_WARD = record(
	'Lantern ward',
	'core-revised/lantern-ward',
	'Level: 1\nCasting time: 1 reaction\nRange: Self\nActive: yes\nModifiers: armor_class += 3 as ward when Active\n',
	'Warm light flares as a blow lands.\n\n*Ash, Tide*',
);
const LOST = record('Hollow bell', 'old-songs/hollow-bell', 'Level: 1\n', 'A note only you can hear.');

/** One typed by hand, so with no tie. */
const typed = (name: string): string => `\n### ${name}\n\nAs the table plays it.\n`;
const again = (name: string, tie: string): string => record(name, tie, 'Level: 1\n', 'As the book has it.');

/** A book beside the example's, so every way of being on the sheet has a row at rest and one ticked. */
const NIGHT_BOOK = {
	book: { id: 'night', name: 'Night songs' },
	entries: ['Ash door', 'Bright hook', 'Dusk bell', 'Echo knot'].map((name) => ({
		id: name.toLowerCase().replace(' ', '-'),
		kind: 'spell',
		name,
		fields: { level: 1, casting: '1 action', range: 'Near', paths: ['Ash'], text: 'A song for the dark.' },
	})),
};
/** A stranger's book, with an entry that would run code and load from the web. */
const STRAYS = {
	book: { id: 'strays', name: 'Driftwood' },
	entries: [
		{
			id: 'drift-lore',
			kind: 'spell',
			name: 'Drift lore <% x %>',
			fields: { level: 1, casting: '1 action', range: 'Near', paths: ['Tide'], text: STRAY_TEXT },
		},
	],
};
const AGAIN = [
	again('Ash door', 'night/ash-door'),
	EMBER_LASH,
	typed('Dusk bell'),
	typed('echo knot'),
	LANTERN_WARD,
	LANTERN_WARD,
	TIDE_STEP,
	typed('Tide step'),
	again('Tide step, the long way', 'my-table/long-tide-step'),
];
const AGAIN_TICKED = ['Cinder lash', 'Echo knot', 'Lantern ward', 'Tide step, the long way'];

const spells = (...held: string[]): string => character(`\n## Spells\n${held.join('')}`);

/** The example layout, with one of its lists changed. */
function layout(change: (spells: Loose & { fields: Loose[] }, whole: Loose) => void = () => undefined): Loose {
	const copy = JSON.parse(JSON.stringify(EMBERFALL_LAYOUT)) as Loose & { components: Loose[] };
	const list = copy.components.find(({ id }) => id === 'spells') as Loose & { fields: Loose[] };
	change(list, copy);
	return copy;
}

const field = (list: { fields: Loose[] }, key: string): Loose =>
	list.fields.find((one) => one.key === key) ?? {};

/** The files with some taken out. */
function without(...paths: string[]): Files {
	return Object.fromEntries(Object.entries(EMBERFALL_FILES).filter(([path]) => !paths.includes(path)));
}

/** A `system.json` with two of a spell's fields gone, and a kind no book fills. */
const CHANGED_SYSTEM = {
	...EMBERFALL_SYSTEM,
	kinds: EMBERFALL_SYSTEM.kinds.map((kind) => ({
		...kind,
		fields: kind.fields.filter(({ id }) => id !== 'casting' && id !== 'stronger'),
	})),
};
const WITH_CHARMS = {
	...EMBERFALL_SYSTEM,
	kinds: [...EMBERFALL_SYSTEM.kinds, { id: 'charm', name: 'Charm', fields: [] }],
};

/** A row of the open picker, by its entry's name and the book it is in. */
function row(name: string, book = ''): HTMLElement | undefined {
	return Array.from(document.querySelectorAll<HTMLElement>('.sheetsmith-compendium-picker-row')).find(
		(one) =>
			one.querySelector('.sheetsmith-compendium-picker-name')?.textContent === name &&
			(one.querySelector('.sheetsmith-compendium-picker-detail')?.textContent ?? '').startsWith(book),
	);
}

function typeInto(field: HTMLInputElement | null, value: string, event: string): void {
	if (field === null) return;
	field.focus({ preventScroll: true });
	field.value = value;
	field.dispatchEvent(new Event(event, { bubbles: true }));
}

async function stagePicker(into: HTMLElement, state: CompendiumState): Promise<void> {
	const held = state === 'again' ? spells(...AGAIN) : spells(EMBER_LASH, LANTERN_WARD);
	const marked = state === 'picker' || state === 'focused';
	const { section } = await openEmberfall(held, {
		into,
		layout: layout((list) => {
			// A number cannot hold "Self", so the preview has a value left out to say.
			if (state === 'preview' || state === 'several') field(list, 'Range').type = 'number';
			if (state === 'several') delete field(list, 'Level').from;
			if (state === 'nothing') list.compendiumKind = 'charm';
			// No switch, so the modifier that needs one is left out and said.
			if (marked || state === 'several') delete field(list, 'Active').whileOn;
		}),
		files:
			state === 'problems'
				? { ...EMBERFALL_FILES, 'broken.json': '{ "book":' }
				: state === 'missing'
					? {}
					: state === 'nothing'
						? { ...EMBERFALL_FILES, 'system.json': WITH_CHARMS }
						: state === 'again'
							? { ...EMBERFALL_FILES, 'night.json': NIGHT_BOOK }
							: state === 'safe'
								? { ...EMBERFALL_FILES, 'strays.json': STRAYS }
								: EMBERFALL_FILES,
	});
	section('spells').querySelector<HTMLButtonElement>('.sheetsmith-record-pick')?.click();
	await settled();
	if (marked) {
		for (const label of Array.from(document.querySelectorAll<HTMLElement>('.sheetsmith-compendium-picker-switch'))) {
			if (label.textContent === 'Show replaced entries') label.querySelector('input')?.click();
		}
		row('Cinder lash')?.querySelector('input')?.click();
		row('Tide step', 'Core rules, revised')?.querySelector('input')?.click();
	}
	if (state === 'again') {
		for (const name of AGAIN_TICKED) row(name)?.querySelector('input')?.click();
		const list = document.querySelector<HTMLElement>('.sheetsmith-compendium-picker-list');
		const scroller = list?.closest<HTMLElement>('.sheetsmith-compendium-picker-scroller');
		if (list && scroller) scroller.scrollTop += list.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
	}
	if (state === 'focused') {
		const search = document.querySelector<HTMLElement>('.sheetsmith-compendium-picker-search');
		search?.focus({ preventScroll: true });
		search?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
	}
	if (state === 'preview' || state === 'safe') {
		const ward = row(state === 'safe' ? 'Drift lore <% x %>' : 'Lantern ward');
		ward?.querySelector('button')?.click();
		// By the list's own scroller: `scrollIntoView` would move the page as well.
		const scroller = document.querySelector<HTMLElement>('.sheetsmith-compendium-picker-scroller');
		if (ward && scroller) scroller.scrollTop += ward.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
	}
	if (state === 'problems') document.querySelector<HTMLElement>('.modal summary')?.click();
	if (state === 'empty') {
		typeInto(document.querySelector('.sheetsmith-compendium-picker-search'), 'moonrise', 'input');
	}
	await settled();
}

async function stageSheet(into: HTMLElement, state: CompendiumState): Promise<void> {
	const { section } = await openEmberfall(spells(EMBER_LASH, LANTERN_WARD, TIDE_STEP, LOST), {
		into,
		// Taller than the example's and with nothing under it, so a shot holds every
		// record opened and the foot.
		layout: layout((list, whole) => {
			list.position = { col: 1, row: 3, width: 12, height: 17 };
			whole.components = (whole.components as Loose[]).filter(({ id }) => id !== 'knacks');
		}),
		files: state === 'sheet-missing' ? {} : without('core-rules.json'),
	});
	const list = section('spells');
	const closed = Array.from(list.querySelectorAll<HTMLButtonElement>('.sheetsmith-record-disclosure'));
	for (const press of state === 'sheet-missing' ? closed.slice(0, 1) : closed) press.click();
	await settled();
}

async function stageEditor(into: HTMLElement, state: CompendiumState): Promise<void> {
	const shown = layout((list, whole) => {
		if (state === 'layout-problems') whole.compendium = { system: 'emberfall', names: { might: 'abilities.MIG', luck: 5 } };
		if (state === 'list-problems') {
			Object.assign(field(list, 'Range'), { type: 'number', whileOn: true });
			list.fields = [
				...list.fields.filter(({ key }) => key !== 'Modifiers'),
				{ key: 'Raised', type: 'toggle', whileOn: true },
			];
		}
		if (state === 'list-kind') list.compendiumKind = 'charm';
		if (state === 'list-no-system') delete whole.compendium;
		if (state === 'list-fill') {
			delete list.compendiumKind;
			for (const one of list.fields) delete one.from;
			field(list, 'Range').type = 'number';
			list.fields.push({ key: 'Prepared', type: 'toggle' });
			// Without the paths, which are left over only while the text does not name them.
			list.compendiumBody = '{text}\n\n**Stronger casts.** {stronger}';
		}
		if (state === 'list-added') list.fields.push({ key: 'Paths', type: 'text' });
	});
	const app = new App();
	const path = `${LAYOUT_FOLDER}/Emberfall.sheetsmith`;
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(path, JSON.stringify(shown));
	await writeCompendium(
		app,
		state === 'list-problems' ? { ...EMBERFALL_FILES, 'system.json': CHANGED_SYSTEM } : EMBERFALL_FILES,
	);
	if (state === 'layout-problems') await app.vault.createFolder('Sheetsmith compendiums/Old songs');
	if (state === 'layout-problems') await app.vault.create('Sheetsmith compendiums/Old songs/songs.json', '{}');
	const pane = await openView(app, into, LayoutEditorView, fakePlugin(app));
	await showFile(pane, path);
	await settled();
	const control = <T extends HTMLElement>(token: string): T | null =>
		pane.contentEl.querySelector<T>(`[data-sheetsmith-focus="${token}"]`);
	if (state === 'layout' || state === 'layout-problems') return;
	control('edit-spells')?.click();
	await settled();
	if (state === 'list-fill') {
		const menu = control<HTMLSelectElement>('cfg-spells-compendiumKind');
		if (menu) menu.value = 'spell';
		menu?.dispatchEvent(new Event('change'));
		await settled();
	}
	if (state.startsWith('list')) {
		// The list scrolls in its own box, so it is moved to what the state is about,
		// once the page has drawn the pane it is in: a detached box has no scroll.
		const key = control(state === 'list' ? 'spells-col-3-key' : state === 'list-added' ? 'spells-col-5-key' : 'spells-col-1-key');
		window.requestAnimationFrame(() =>
			window.requestAnimationFrame(() => {
				const row = key?.closest<HTMLElement>('.sheetsmith-list-entry');
				const box = row?.closest<HTMLElement>('.sheetsmith-list-scroll');
				if (row && box) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top;
			}),
		);
	}
	if (state === 'switch') {
		typeInto(control<HTMLInputElement>('spells-col-3-key'), 'Is raised', 'change');
		await settled();
	}
}

export async function renderCompendiumPane(container: HTMLElement, state: CompendiumState): Promise<void> {
	if (state === 'sheet' || state === 'sheet-missing') await stageSheet(container, state);
	else if (['picker', 'focused', 'preview', 'several', 'safe', 'again', 'empty', 'nothing', 'problems', 'missing'].includes(state)) {
		await stagePicker(container, state);
	} else await stageEditor(container, state);
}
