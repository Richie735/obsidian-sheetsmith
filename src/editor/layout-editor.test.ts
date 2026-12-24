// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHEET_DESTINATION } from './layout-editor';
import { PANEL_TITLE_ROW_CLASS } from './config-panel';
import { LayoutEditorView } from '../view/layout-editor-view';
import { Layout, parseLayout, serialiseLayout } from '../parse/layout';
import { renderGrid, walkLayout } from '../view/grid-cells';
import { modalButton, modalIsOpen, openModal, pressModalButton } from '../test/modal';
import { encodeComponentCopy, layoutFingerprint } from '../parse/component-clipboard';
import { CardConfig } from '../components/card';
import { cardSet, CardSetConfig } from '../components/card-set';
import { App, MarkdownRenderer, Notice, Platform, WorkspaceLeaf } from '../test/obsidian-stub';
import { fakePlugin, LAYOUT_FOLDER } from '../test/plugin';
import { pressDown, release } from '../test/pointer';
import { openView, showFile } from '../test/workspace';
import { ComponentConfig, GridPosition } from '../types';
import { getComponent, listComponentTypes, paletteEntries } from '../components';
import {
	fixture,
	Harness,
	tick,
	settle,
	open,
	control,
	has,
	openPicker,
	pick,
	type,
	choose,
	toggle,
	checkbox,
	openRowMenu,
	menuItem,
	pressMenu,
	removeRow,
	writes,
	labels,
	nested,
	deep,
	pressAdd,
	chooseDestination,
	furnished,
	treeRow,
	schematic,
	sheetGrid,
	at,
	dragTo,
	reads,
	position,
	unevenSchematic,
	undo,
	redo,
	panelHeading,
	holdUnsaved,
} from '../test/layout-editor-pane';
import { lastNotice, pressNoticeLink } from '../test/notice';

/*
 * The layout editor, driven through its own DOM.
 *
 * This is the surface where every layout is authored, and it had no coverage
 * at all: it was unreachable while the obsidian stub carried only `Platform`
 * and `setIcon`, and by the time the stub grew `Setting`, the builders, an
 * in-memory vault and `Modal`, nothing came back to write the tests.
 *
 * **Driven through the pane it lives in**, not by calling `render` directly.
 * The editor asks its host for the two pieces of posture the pane owns — which
 * layout is open, and what is selected — so a test supplying its own host would
 * be testing the editor against a second answer to those, and the pane's own is
 * the one that ships.
 *
 * Everything below goes through the rendered controls rather than calling a
 * method, because almost the whole module is private — a test reaching past that
 * would be asserting on an implementation the editor is free to change. The
 * editor gives every control a `data-sheetsmith-focus` token so it can restore
 * focus across its own rebuilds; that token is a stable address, and these tests
 * use it as one.
 *
 * What is checked here is the editor's contract with the *file*: which edit
 * lands as which key, what is left out, and what is never touched. How it
 * looks is `docs/UI.md`'s business and the harness's.
 *
 * **The harness is `src/test/layout-editor-pane.ts`**, and four regions cut out
 * of this editor keep their cases beside them now, each opening the same real
 * pane through it: `tree.test.ts`, `schematic-gestures.test.ts`,
 * `layout-file-row.test.ts` and `config-panel.test.ts`. Whole blocks moved and
 * not one assertion changed; each file's header names what it took.
 *
 * **What stayed is what makes one claim about more than one region, or about
 * this module itself**, since splitting such a block means rewriting it, which
 * is the one thing a movement may not do:
 *
 * - `the tree`: a row and its schematic block are one selection seen twice,
 *   and the order it asserts starts with the picker's rows.
 * - `the component list`: `draws both the container and what it holds, live`
 *   asserts the canvas's overlays beside the rows the tree lists.
 * - `a selection the layout cannot honour` and `the layout is not written for
 *   having been looked at`: the selection is the pane's, and looking is every
 *   region's.
 * - `removing from the tree` and `copying and pasting a component from the
 *   tree`: the tree is the route in, but the undo guard is this module's
 *   `persistUndoable`, and the clipboard is `copyComponent` and `pasteFrom`.
 * - `nudging a block`: `stops where the drag stops` holds the arrow keys, the
 *   drag and the panel's typed position to one bound on purpose, and the
 *   typed-position message is the panel's.
 * - `a control that redraws the pane`: restoring focus and replaying field
 *   errors across a rebuild is the editor's job, not the panel's. It holds
 *   `keeps an inline error on a field the rebuild draws again`, the third of
 *   the cases added after the panel moved out.
 * - `a layout file the editor cannot read` and `a vault with no layouts in it`:
 *   the render's rule about the **Layout file** row, stated where it draws it.
 * - Every block about the picker, a container, a list or field module drawn in
 *   the panel, undo, sample values, suggestions, the rename migration and the
 *   promoted fields: the subject is not one of the four regions alone.
 */

let harness: Harness;

/** Every line the picker is showing, by value, in the order it shows them. */
function pickerLines(harness: Harness): string[] {
	openPicker(harness);
	return Array.from(
		harness.container.querySelectorAll<HTMLElement>('[data-sheetsmith-choice]'),
	).map((option) => option.dataset.sheetsmithChoice ?? '');
}

/**
 * The type word a component list row shows under its label: "Card",
 * "Dropdown", "Computed". The one spelling of that query, which three cases had
 * written three ways.
 */
function rowName(harness: Harness, label: string): string | null | undefined {
	return Array.from(harness.container.querySelectorAll('.setting-item'))
		.find((item) => item.querySelector('.setting-item-name')?.textContent === label)
		?.querySelector('.setting-item-description')?.textContent;
}

/**
 * Whose grid each container schematic draws, in the order they are stacked.
 *
 * The sheet's own schematic carries no id and is not in this list, so what comes
 * back is the containers: where the selection sits, then what it holds.
 */
function grids(harness: Harness): string[] {
	return Array.from(
		harness.container.querySelectorAll('[data-sheetsmith-grid]'),
	).map((el) => (el as HTMLElement).dataset.sheetsmithGrid ?? '');
}

describe('opening a layout', () => {
	beforeEach(async () => {
		harness = await open();
	});

	it('lists every component in the layout', () => {
		expect(labels(harness)).toContain('Armour class');
		expect(labels(harness)).toContain('Hit points');
	});

	it('gives the preview a cell for each component', () => {
		expect(has(harness, 'preview-armour')).toBe(true);
		expect(has(harness, 'preview-hit_points')).toBe(true);
	});

	it('does not write the file for having been opened', async () => {
		// The claim is that opening a form is not an edit, and that is a claim
		// about writes rather than about bytes; `writes` carries the argument.
		const wrote = writes(harness);
		await settle(harness.pane);
		expect(wrote()).toBe(0);
	});

	it("keeps a hand-formatted layout's bytes until an edit changes the layout", async () => {
		// A JSON view's Apply writes the author's own text, so the next visual
		// write must not reformat it for nothing (`docs/features/layout-json-view.md`,
		// § Data and file model). Two-space indent, keys out of the canonical
		// order, and a position spelled height first.
		const app = new App();
		await app.vault.createFolder(LAYOUT_FOLDER);
		const path = `${LAYOUT_FOLDER}/Hand.sheetsmith`;
		const hand = [
			'{',
			'  "components": [',
			'    { "position": { "height": 1, "width": 2, "row": 1, "col": 1 }, "label": "Armour class", "type": "card", "id": "armour" },',
			'    { "type": "pool", "id": "hit_points", "label": "Hit points", "position": { "col": 3, "row": 1, "width": 4, "height": 1 } }',
			'  ],',
			'  "name": "Hand"',
			'}',
		].join('\n');
		await app.vault.create(path, hand);
		const pane = await openView(app, document.body, LayoutEditorView, fakePlugin(app));
		await showFile(pane, path);
		const local: Harness = { ...harness, container: pane.contentEl, pane, app, path };
		const wrote = writes(local);
		for (const id of ['armour', 'hit_points']) {
			control(local, `edit-${id}`).click();
			await settle(pane);
		}
		// A commit that leaves the layout as it was: the blank key cleared again.
		control(local, 'edit-armour').click();
		await settle(pane);
		type(control<HTMLInputElement>(local, 'cfg-armour-key'), '');
		await settle(pane);
		expect(wrote()).toBe(0);
		const file = app.vault.getFileByPath(path);
		if (file === null) throw new Error('gone');
		expect(await app.vault.read(file)).toBe(hand);

		type(control<HTMLInputElement>(local, 'cfg-armour-key'), 'AC');
		await settle(pane);
		expect(wrote()).toBe(1);
		const written = await app.vault.read(file);
		expect(written).toBe(serialiseLayout(parseLayout(written)));
		expect(parseLayout(written).components[0]).toMatchObject({ id: 'armour', key: 'AC' });
	});

	it('restores the file exactly when an edit is undone', async () => {
		// Constraint 3 is about character notes, but a layout that comes back
		// spelled differently after a change and its reversal is the same
		// broken promise: the file is the user's, and the editor is not
		// entitled to reformat it in passing.
		const before = await harness.raw();

		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
		await settle(harness.pane);
		expect(await harness.raw()).not.toBe(before);

		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), '');
		await settle(harness.pane);
		expect(await harness.raw()).toBe(before);
	});
});

describe('adding and removing a component', () => {
	beforeEach(async () => {
		harness = await open();
	});

	it('appends the chosen type and opens it for editing', async () => {
		pick(harness, 'track');
		pressAdd(harness);
		await settle(harness.pane);

		const components = (await harness.stored()).components;
		expect(components).toHaveLength(3);
		expect(components[2]?.type).toBe('track');
		// Opened, so the author lands in the form rather than having to find
		// the row they just created.
		expect(has(harness, `cfg-${components[2]?.id}-count`)).toBe(true);
	});

	it('offers every type, with each entry indented under the type it prefills', () => {
		// The vocabulary is still the whole catalog: an author who wants a plain
		// Track has to be able to ask for one, and an entry is a starting point
		// they then edit rather than a variant with capabilities of its own.
		const lines = pickerLines(harness);
		for (const type of listComponentTypes()) expect(lines).toContain(type);
		const checkbox = harness.container.querySelector<HTMLElement>(
			'[data-sheetsmith-choice="track:0"]',
		);
		expect(checkbox?.querySelector('.sheetsmith-picker-name')?.textContent).toBe(
			'Checkbox',
		);
		// Indented by a class of its own rather than by figure spaces, and in the
		// group its type heads, directly under it.
		expect(checkbox?.classList.contains('sheetsmith-picker-entry')).toBe(true);
		expect(lines.indexOf('track:0')).toBe(lines.indexOf('track') + 1);
		const group = checkbox?.closest('[role="group"]');
		expect(group?.querySelector('[data-sheetsmith-choice="track"]')).not.toBeNull();
	});

	it('runs each type, then every prefill of it, then the next type', () => {
		/*
		 * The list's whole structure in one assertion, written as the rule rather
		 * than against the catalog of the day. The shape is what the line *value*
		 * scheme rests on: `paletteEntries` returns a list and the value is
		 * `type:index`, so a second entry is a second line rather than one
		 * displacing the other.
		 *
		 * Expected from `paletteEntries` — the registry — and not from
		 * `pickerCatalog`, which is the thing under test.
		 */
		expect(pickerLines(harness)).toEqual(
			listComponentTypes().flatMap((type) => [
				type,
				...paletteEntries(type).map((_entry, index) => `${type}:${index}`),
			]),
		);
	});

	it('adds one entry twice under names the layout parser accepts', async () => {
		/*
		 * The entry's name is also the label the component starts with, so two
		 * Inventories are two components asking for one label — and labels key
		 * note sections globally, which `parseLayout` refuses a duplicate of. The
		 * answer is the one the editor already had for two of anything:
		 * `uniqueLabel` suffixes the second and the id is derived from the label
		 * it settled on, so the second is "Inventory 2" and `inventory_2`. That is
		 * acceptable rather than merely tolerated — a second inventory is a real
		 * layout, and the suffix is the author's cue to rename it.
		 */
		pick(harness, 'table:0');
		pressAdd(harness);
		await settle(harness.pane);
		pick(harness, 'table:0');
		pressAdd(harness);
		await settle(harness.pane);

		// Through the parser, which is what would have thrown.
		const components = (await harness.stored()).components;
		expect(components.map((c) => c.label)).toContain('Inventory');
		expect(components.map((c) => c.label)).toContain('Inventory 2');
		expect(new Set(components.map((c) => c.id)).size).toBe(components.length);
	});

	it('writes the config of the entry its index names, for each entry on a type', async () => {
		/*
		 * The index in the option value is the only thing telling two entries on
		 * one type apart, so this walks every entry a type has rather than
		 * naming one — the first draft asserted that `table:1` is Features, which
		 * holds only until an entry is inserted above it and then fails while
		 * pointing at another entry's columns, which is not what broke.
		 *
		 * Expected from the registry, as the menu-run check above is, so what is
		 * compared is the component the editor wrote against the entry it was
		 * asked for.
		 */
		// **Whichever type offers two, asked of the registry rather than named.**
		// Table had two entries and has one since Features moved to Record set, so
		// a spelled-out type is a case that goes red for a reason unrelated to what
		// it tests. What the subject needs is only that some type offers more than
		// one, which is what the disambiguation is about.
		const type = listComponentTypes().find(
			(candidate) => paletteEntries(candidate).length > 1,
		);
		expect(type, 'no type offers two palette entries').toBeDefined();
		const entries = paletteEntries(type ?? '');
		// A loop over one entry would pass without exercising the disambiguation
		// at all, which is the whole subject here.
		expect(entries.length).toBeGreaterThan(1);

		for (const [index, entry] of entries.entries()) {
			pick(harness, `${type ?? ''}:${index}`);
			pressAdd(harness);
			await settle(harness.pane);

			const components = (await harness.stored()).components;
			const added = components[
				components.length - 1
			] as unknown as Record<string, unknown>;
			expect(added.type).toBe(type);
			// The entry's own name, so an author who chose Spellbook has a
			// component called Spellbook until they rename it.
			expect(added.label).toBe(entry.name);
			for (const [key, value] of Object.entries(entry.config)) {
				expect(added[key], `${entry.name} wrote ${key}`).toEqual(value);
			}
		}
	});

	it('writes the entry\'s config, its name and an ordinary component', async () => {
		pick(harness, 'track:0');
		pressAdd(harness);
		await settle(harness.pane);

		const components = (await harness.stored()).components;
		const added = components[components.length - 1];
		// A layout stores the component an entry produced and never the entry:
		// there is no palette key in the file, and the author edits this like
		// anything else.
		expect(added).toMatchObject({
			type: 'track',
			label: 'Checkbox',
			count: 1,
		});
		expect(added).not.toHaveProperty('palette');
		// And the form it opens is Track's own.
		expect(has(harness, `cfg-${added?.id ?? ''}-count`)).toBe(true);
	});

	it('gives every line its own sentence, a type\'s and an entry\'s alike', () => {
		/*
		 * SPEC §13's warning is that a menu nobody can read is worse than the type
		 * list it replaced. A bare type used to say nothing at all; it now has a
		 * description of its own, and an entry keeps its own.
		 */
		const sentence = (value: string): string =>
			harness.container.querySelector(
				`[data-sheetsmith-choice="${value}"] .sheetsmith-picker-description`,
			)?.textContent ?? '';
		openPicker(harness);
		expect(sentence('track:0')).toBe(paletteEntries('track')[0]?.description);
		expect(sentence('pool')).toBe(getComponent('pool')?.description);
		// An option is named by its name and described by its sentence.
		const option = harness.container.querySelector<HTMLElement>(
			'[data-sheetsmith-choice="pool"]',
		);
		const describedBy = option?.getAttribute('aria-describedby') ?? '';
		expect(harness.container.querySelector(`#${describedBy}`)?.textContent).toBe(
			getComponent('pool')?.description,
		);
		const labelledBy = option?.getAttribute('aria-labelledby') ?? '';
		expect(harness.container.querySelector(`#${labelledBy}`)?.textContent).toBe('Pool');
	});

	it('names an entry against the whole sheet, as a type is named', async () => {
		pick(harness, 'track:0');
		pressAdd(harness);
		await settle(harness.pane);
		pick(harness, 'track:0');
		pressAdd(harness);
		await settle(harness.pane);

		const labelled = (await harness.stored()).components.map((c) => c.label);
		expect(labelled).toContain('Checkbox');
		expect(labelled).toContain('Checkbox 2');
	});

	it('removes from the row menu with no confirmation to take', async () => {
		// The confirmation moved to after the fact (`docs/features/layout-editor-tree.md`
		// §5): a notice saying what went, with an undo. So nothing is open to take.
		removeRow(harness, 'armour');
		expect(document.body.querySelector('.modal-container')).toBeNull();
		await settle(harness.pane);
		expect((await harness.stored()).components.map((c) => c.id)).toEqual([
			'hit_points',
		]);
	});
});

describe('a layout file the editor cannot read', () => {
	it('reports it rather than throwing', async () => {
		const app = new App();
		await app.vault.createFolder(LAYOUT_FOLDER);
		await app.vault.create(`${LAYOUT_FOLDER}/Broken.sheetsmith`, '{ not json');

		const pane = await openView(app, document.body, LayoutEditorView, fakePlugin(app));
		await showFile(pane, `${LAYOUT_FOLDER}/Broken.sheetsmith`);

		const error = pane.contentEl.querySelector('.sheetsmith-error');
		expect(error?.textContent).toContain('cannot be edited');
		// Named, because the pane opens on whatever file was clicked.
		expect(error?.textContent).toContain('"Broken"');
		// The picker survives, because it is how an author leaves a layout they
		// cannot edit — the message goes where the tree would be, under it.
		expect(
			pane.contentEl.querySelector('[data-sheetsmith-focus="layout-picker"]'),
		).not.toBeNull();
		// And no panel, so the two-column rule reserves no track: a grid column
		// the template declares is 620px wide whether or not anything is in it,
		// and one line of error text beside 620px of empty pane is the state this
		// pane was designed to stop inheriting from the settings tab.
		expect(
			pane.contentEl.querySelector('.sheetsmith-editor-panel'),
		).toBeNull();
	});

	it('offers Edit as JSON under the cannot-be-edited sentence, which switches the leaf', async () => {
		const app = new App();
		await app.vault.createFolder(LAYOUT_FOLDER);
		const path = `${LAYOUT_FOLDER}/Broken.sheetsmith`;
		await app.vault.create(path, '{ not json');

		const pane = await openView(app, document.body, LayoutEditorView, fakePlugin(app));
		await showFile(pane, path);

		const error = pane.contentEl.querySelector('.sheetsmith-error');
		const button = error?.querySelector<HTMLButtonElement>(
			'button[data-sheetsmith-focus="edit-as-json"]',
		);
		expect(button?.textContent).toBe('Edit as JSON');
		// An ordinary button: a recovery, not the pane's call to action.
		expect(button?.classList.contains('mod-cta')).toBe(false);
		button!.click();
		await tick();
		const leaf = pane.leaf as unknown as WorkspaceLeaf;
		expect(leaf.viewStates.at(-1)).toEqual({
			type: 'sheetsmith-layout-json',
			state: { file: path },
		});
	});

	it('offers no Edit as JSON where the file cannot be read at all', async () => {
		const app = new App();
		await app.vault.createFolder(LAYOUT_FOLDER);
		const path = `${LAYOUT_FOLDER}/Locked.sheetsmith`;
		await app.vault.create(path, serialiseLayout(fixture()));
		const read = app.vault.read.bind(app.vault);
		app.vault.read = async (file) => {
			if (file.path === path) throw new Error('permission denied');
			return read(file);
		};

		const pane = await openView(app, document.body, LayoutEditorView, fakePlugin(app));
		await showFile(pane, path);

		const error = pane.contentEl.querySelector('.sheetsmith-error');
		expect(error?.textContent).toBe('"Locked" cannot be read: permission denied');
		expect(error?.querySelector('button')).toBeNull();
	});
});

/*
 * Components inside components (SPEC §4.2).
 *
 * Nesting is where the prior art says the pain is, so the interim editor gets
 * the smallest thing that is honestly authorable: one level of disclosure in the
 * list, a destination on the add row, a schematic per open container, and a
 * removal that moves children out rather than deleting them. What is checked
 * here is the editor's contract with the file — which edit lands where, and what
 * survives a removal.
 */

/** The "Add component" row's destination dropdown, or nothing if absent. */
function destinations(harness: Harness): string[] | null {
	openPicker(harness);
	const select = harness.container.querySelector(
		'[data-sheetsmith-focus="add-destination"]',
	);
	if (!select) return null;
	return Array.from((select as HTMLSelectElement).options).map(
		(option) => option.text,
	);
}

/** The picker's active line's value, read off the search field's own ARIA. */
function activeLine(harness: Harness): string {
	const id = control(harness, 'picker-search').getAttribute('aria-activedescendant');
	const option = id === null ? null : harness.container.querySelector<HTMLElement>(`#${id}`);
	return option?.dataset.sheetsmithChoice ?? '';
}

/** A key pressed on a picker control. */
function key(harness: Harness, token: string, name: string): void {
	control(harness, token).dispatchEvent(
		new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
	);
}

/** Type into the picker's search field. */
function search(harness: Harness, query: string): void {
	const field = control<HTMLInputElement>(harness, 'picker-search');
	field.value = query;
	field.dispatchEvent(new Event('input'));
}

describe('the component picker', () => {
	beforeEach(async () => {
		harness = await open();
	});

	it('opens from Choose, which says what it controls, onto the search field with Card active', () => {
		const toggle = control(harness, 'picker-toggle');
		expect(toggle.textContent).toBe('Choose');
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		expect(has(harness, 'picker-search')).toBe(false);
		toggle.click();
		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		expect(toggle.textContent).toBe('Done');
		const region = harness.container.querySelector(
			`#${toggle.getAttribute('aria-controls') ?? ''}`,
		);
		expect(region?.contains(control(harness, 'picker-search'))).toBe(true);
		expect(document.activeElement).toBe(control(harness, 'picker-search'));
		expect(activeLine(harness)).toBe(listComponentTypes()[0]);
		expect(activeLine(harness)).toBe('card');
	});

	it('moves the active line across groups with the arrows, stopping at both ends', () => {
		openPicker(harness);
		const lines = pickerLines(harness);
		key(harness, 'picker-search', 'ArrowUp');
		expect(activeLine(harness)).toBe(lines[0]);
		key(harness, 'picker-search', 'ArrowDown');
		expect(activeLine(harness)).toBe(lines[1]);
		key(harness, 'picker-search', 'ArrowDown');
		// Out of Card's group and into Card set's.
		expect(activeLine(harness)).toBe(lines[2]);
		for (let press = 0; press < lines.length + 2; press++) {
			key(harness, 'picker-search', 'ArrowDown');
		}
		expect(activeLine(harness)).toBe(lines.at(-1));
		// The list answers the same keys, and names the same line.
		key(harness, 'picker-list', 'ArrowUp');
		expect(activeLine(harness)).toBe(lines.at(-2));
		expect(control(harness, 'picker-list').getAttribute('aria-activedescendant')).toBe(
			control(harness, 'picker-search').getAttribute('aria-activedescendant'),
		);
	});

	it('adds the active line on Enter, and keeps focus in the search field', async () => {
		openPicker(harness);
		key(harness, 'picker-search', 'ArrowDown');
		key(harness, 'picker-search', 'Enter');
		await settle(harness.pane);
		const added = (await harness.stored()).components.at(-1);
		expect(added).toMatchObject({ type: 'card', label: 'Dropdown' });
		// The redraw rebuilt the field; focus is on the new one, so a second
		// Enter adds a second.
		expect(document.activeElement).toBe(control(harness, 'picker-search'));
	});

	it('adds on Enter from the list, and keeps focus on the list', async () => {
		pick(harness, 'pool');
		expect(document.activeElement).toBe(control(harness, 'picker-list'));
		key(harness, 'picker-list', 'Enter');
		await settle(harness.pane);
		expect((await harness.stored()).components.at(-1)).toMatchObject({ type: 'pool' });
		expect(document.activeElement).toBe(control(harness, 'picker-list'));
	});

	it('scrolls the field and the active line into view on opening, and never on Add', async () => {
		/*
		 * In a short pane the picker opens below the fold, and a focused field
		 * under the pinned bar is focus nobody can see (WCAG 2.4.11). Opening and
		 * moving the active line scroll; an insert's redraw must not, or the
		 * pane's own scroll restore would be undone by the picker.
		 */
		const scrolled: string[] = [];
		const spy = vi
			.spyOn(HTMLElement.prototype, 'scrollIntoView')
			.mockImplementation(function (this: HTMLElement) {
				scrolled.push(this.dataset.sheetsmithFocus ?? this.dataset.sheetsmithChoice ?? '');
			});
		try {
			openPicker(harness);
			expect(scrolled).toEqual(['card', 'picker-search']);
			key(harness, 'picker-search', 'ArrowDown');
			expect(scrolled.at(-1)).toBe('card:0');
			scrolled.length = 0;
			pressAdd(harness);
			await settle(harness.pane);
			expect(scrolled).toEqual([]);
		} finally {
			spy.mockRestore();
		}
	});

	it('leaves the outline scrolled where it was after Add', async () => {
		/*
		 * The picker holds no scroll of its own: it lives in the outline column,
		 * and the pane restores that column's scroll across every redraw
		 * (`layout-editor-view.ts` `redraw`). So "scroll kept" is that restore,
		 * reached through an insert — which also selects the new component, and
		 * nothing on that path moves the view: `ensureSelectionVisible` only
		 * switches Tab set tabs, and focus comes back with `preventScroll`.
		 * Happy-dom does not clamp `scrollTop` to a layout, which is what lets a
		 * number stand for a position here.
		 */
		pick(harness, 'pool');
		const outline = harness.container.querySelector<HTMLElement>(
			'.sheetsmith-editor-outline',
		);
		if (!outline) throw new Error('no outline');
		outline.scrollTop = 300;
		pressAdd(harness);
		await settle(harness.pane);
		const redrawn = harness.container.querySelector<HTMLElement>(
			'.sheetsmith-editor-outline',
		);
		expect(redrawn).not.toBe(outline);
		expect(redrawn?.scrollTop).toBe(300);
	});

	it('activates a line on a press and inserts nothing', async () => {
		const wrote = writes(harness);
		pick(harness, 'pool');
		await settle(harness.pane);
		expect(activeLine(harness)).toBe('pool');
		expect(document.activeElement).toBe(control(harness, 'picker-list'));
		expect(wrote()).toBe(0);
		expect((await harness.stored()).components).toHaveLength(2);
	});

	it('draws exactly one preview, inert and hidden from assistive tech', () => {
		for (const value of ['card', 'track', 'table:0']) {
			pick(harness, value);
			const previews = harness.container.querySelectorAll('.sheetsmith-picker-preview');
			expect(previews).toHaveLength(1);
			const preview = previews[0] as HTMLElement;
			expect(preview.hasAttribute('inert')).toBe(true);
			expect(preview.getAttribute('aria-hidden')).toBe('true');
			expect(preview.closest(`[data-sheetsmith-choice="${value}"]`)).not.toBeNull();
		}
	});

	it('labels an example for the bare types that draw one and for no other line', () => {
		const examples = ['card-set', 'roster', 'stat-block', 'table', 'track', 'group', 'tab-set'];
		for (const value of pickerLines(harness)) {
			pick(harness, value);
			const option = harness.container.querySelector(
				`[data-sheetsmith-choice="${value}"]`,
			);
			const tagged = option?.querySelector('.sheetsmith-picker-example') !== null;
			const said = (option?.querySelector('.sheetsmith-picker-description')?.textContent ?? '')
				.includes('The preview is an example. It is added empty.');
			expect(tagged, `${value} tag`).toBe(examples.includes(value));
			expect(said, `${value} sentence`).toBe(examples.includes(value));
		}
	});

	it('draws a bare Track from its example, never from Checkbox', () => {
		pick(harness, 'track');
		const preview = harness.container.querySelector('.sheetsmith-picker-preview');
		// Five segments, and not Checkbox's one ring.
		expect(preview?.querySelectorAll('.sheetsmith-track-segment')).toHaveLength(5);
		expect(preview?.querySelector('.sheetsmith-level-ring')).toBeNull();
		pick(harness, 'track:0');
		const checkbox = harness.container.querySelector('.sheetsmith-picker-preview');
		expect(checkbox?.querySelector('.sheetsmith-level-ring')).not.toBeNull();
	});

	it('draws a container with two placeholder children', () => {
		pick(harness, 'tab-set');
		const preview = harness.container.querySelector('.sheetsmith-picker-preview');
		expect(preview?.textContent).toContain('Component 1');
		expect(preview?.textContent).toContain('Component 2');
		pick(harness, 'group');
		const group = harness.container.querySelector('.sheetsmith-picker-preview');
		expect(group?.querySelectorAll('.sheetsmith-subgrid .sheetsmith-cell')).toHaveLength(2);
	});

	it("draws a Rich text preview through the app's renderer, and a second preview ends the first's render", async () => {
		// Before the render lands, so the next line's repaint begins a pass that
		// ends this one: its render must land nowhere.
		pick(harness, 'rich-text');
		const first = harness.container.querySelector('.sheetsmith-picker-preview .sheetsmith-rich-text-rendered');
		expect(first).not.toBeNull();
		pick(harness, 'card');
		await new Promise((resolve) => window.setTimeout(resolve, 0));
		expect(first?.childNodes).toHaveLength(0);

		pick(harness, 'rich-text');
		await new Promise((resolve) => window.setTimeout(resolve, 0));
		const rendered = harness.container.querySelector('.sheetsmith-picker-preview .sheetsmith-rich-text-rendered');
		// The stub renderer's one paragraph holding the whole source, which the
		// fallback, splitting paragraphs, never draws.
		const paragraphs = rendered?.querySelectorAll('p') ?? [];
		expect(paragraphs).toHaveLength(1);
		expect(paragraphs[0]?.textContent).toContain('**paragraph**');
	});

	it('inserts a bare type empty, never with its example', async () => {
		pick(harness, 'track');
		pressAdd(harness);
		await settle(harness.pane);
		const added = (await harness.stored()).components.at(-1) as unknown as Record<
			string,
			unknown
		>;
		expect(Object.keys(added).sort()).toEqual(['id', 'label', 'position', 'type']);
	});

	/*
	 * The example tag's sentence says a bare type "is added empty", and empty is
	 * not broken: a Track once arrived drawing a configuration error after its
	 * preview showed a working run (`docs/features/component-picker.md`
	 * § Amendment). Walked off the registry, so the next type is held to it
	 * without being named here.
	 */
	it('inserts every bare type without a configuration error', async () => {
		const canvasErrors = () =>
			harness.container.querySelectorAll('.sheetsmith-editor-canvas .sheetsmith-error');
		const cells = () =>
			harness.container.querySelectorAll('.sheetsmith-editor-canvas .sheetsmith-cell')
				.length;
		expect(canvasErrors()).toHaveLength(0);
		const types = listComponentTypes();
		expect(types.length).toBeGreaterThan(2);
		for (const type of types) {
			const before = cells();
			pick(harness, type);
			pressAdd(harness);
			await settle(harness.pane);
			// The insert really reached the canvas, so a clean canvas means
			// something.
			expect(cells(), `${type} drawn`).toBe(before + 1);
			expect(
				Array.from(canvasErrors()).map((error) => error.textContent),
				type,
			).toEqual([]);
		}
	});

	it('stays open after Add, keeping the query, the line and the report', async () => {
		openPicker(harness);
		search(harness, 'box');
		pick(harness, 'track:0');
		pressAdd(harness);
		await settle(harness.pane);

		expect(control(harness, 'picker-toggle').getAttribute('aria-expanded')).toBe('true');
		expect(control<HTMLInputElement>(harness, 'picker-search').value).toBe('box');
		expect(activeLine(harness)).toBe('track:0');
		const status = harness.container.querySelector('.sheetsmith-picker-status');
		expect(status?.getAttribute('role')).toBe('status');
		expect(status?.textContent).toBe('Added Checkbox on the sheet');
		// Focus is back on the control that added.
		expect(document.activeElement).toBe(control(harness, 'picker-add'));

		pressAdd(harness);
		await settle(harness.pane);
		const labels = (await harness.stored()).components.map((c) => c.label);
		expect(labels).toEqual(expect.arrayContaining(['Checkbox', 'Checkbox 2']));
		expect(
			harness.container.querySelector('.sheetsmith-picker-status')?.textContent,
		).toBe('Added Checkbox 2 on the sheet');
	});

	it('clears a query on Escape, then closes and hands focus back to Choose', () => {
		openPicker(harness);
		search(harness, 'box');
		key(harness, 'picker-search', 'Escape');
		expect(control<HTMLInputElement>(harness, 'picker-search').value).toBe('');
		expect(pickerLines(harness).length).toBeGreaterThan(2);
		key(harness, 'picker-search', 'Escape');
		expect(has(harness, 'picker-search')).toBe(false);
		expect(document.activeElement).toBe(control(harness, 'picker-toggle'));
	});

	it('closes on Done', () => {
		openPicker(harness);
		control(harness, 'picker-toggle').click();
		expect(has(harness, 'picker-search')).toBe(false);
		expect(control(harness, 'picker-toggle').textContent).toBe('Choose');
	});

	it('says what does work when a query finds nothing, and cannot add', () => {
		openPicker(harness);
		search(harness, 'stress');
		expect(pickerLines(harness)).toEqual([]);
		expect(harness.container.querySelector('.sheetsmith-picker-empty')?.textContent).toBe(
			'Nothing matches "stress". Search by shape: number, boxes, list, table, picture, text.',
		);
		expect(control<HTMLButtonElement>(harness, 'picker-add').disabled).toBe(true);
	});

	it('survives an undo and a panel edit while open', async () => {
		pick(harness, 'pool');
		pressAdd(harness);
		await settle(harness.pane);
		expect(await undo(harness)).toBe(true);
		expect(activeLine(harness)).toBe('pool');

		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
		await settle(harness.pane);
		expect(control(harness, 'picker-toggle').getAttribute('aria-expanded')).toBe('true');
		expect(activeLine(harness)).toBe('pool');
	});

	it('closes when the pane opens another layout', async () => {
		openPicker(harness);
		await harness.app.vault.create(
			`${LAYOUT_FOLDER}/Second sheet.sheetsmith`,
			serialiseLayout({ name: 'Second sheet', columns: 12, components: [], triggers: [] }),
		);
		await harness.redraw();
		expect(control(harness, 'picker-toggle').getAttribute('aria-expanded')).toBe('true');
		choose(
			control<HTMLSelectElement>(harness, 'layout-picker'),
			`${LAYOUT_FOLDER}/Second sheet.sheetsmith`,
		);
		await settle(harness.pane);
		expect(control(harness, 'picker-toggle').getAttribute('aria-expanded')).toBe('false');
		expect(has(harness, 'picker-search')).toBe(false);
	});
});

describe('the component picker on a layout with a container', () => {
	beforeEach(async () => {
		harness = await open(nested());
	});

	it('keeps the destination across inserts and reports where each went', async () => {
		pick(harness, 'card');
		chooseDestination(harness, 'defences');
		pressAdd(harness);
		await settle(harness.pane);
		expect(
			harness.container.querySelector('.sheetsmith-picker-status')?.textContent,
		).toBe('Added Card in Defences');
		expect(control<HTMLSelectElement>(harness, 'add-destination').value).toBe('defences');

		pressAdd(harness);
		await settle(harness.pane);
		expect((await harness.stored()).components[0]?.children).toHaveLength(3);
	});

	it('draws no destination on a layout without a container', async () => {
		harness = await open();
		openPicker(harness);
		expect(has(harness, 'add-destination')).toBe(false);
	});
});

describe('the component list', () => {
	beforeEach(async () => {
		harness = await open(nested());
	});

	it('lists the children of a container beneath it, inside a group named for it', () => {
		// The same depth-first walk the sheet reads in, so what the list shows in
		// order is what the sheet reflows and tabs through in order: a child sits
		// between its container and the container's next neighbour.
		const rows = labels(harness);
		expect(rows.indexOf('Armour class')).toBe(rows.indexOf('Defences') + 1);
		expect(rows.indexOf('Hit points')).toBe(rows.indexOf('Armour class') + 1);
		// Nested in the DOM the way the layout nests, rather than indented by a
		// class on the row: the wrapper is what carries the step and the guide.
		const row = control(harness, 'edit-armour').closest('.setting-item');
		const wrapper = row?.parentElement;
		expect(wrapper?.classList.contains('sheetsmith-tree-children')).toBe(true);
		expect(wrapper?.getAttribute('role')).toBe('group');
		expect(wrapper?.getAttribute('aria-label')).toBe('Inside Defences');
		expect(row?.classList.contains('sheetsmith-row-child')).toBe(false);
		// Hit points is back at the top level, outside the wrapper.
		expect(
			control(harness, 'edit-hit_points').closest('.sheetsmith-tree-children'),
		).toBeNull();
	});

	it('orders the list by the walk the sheet reads in, not by file order', async () => {
		// One exported function, and this is the caller that could most easily
		// have had its own copy: the list used to iterate `layout.components` and
		// index into it. A layout whose file order and grid order disagree is the
		// only shape where the two are distinguishable.
		const scrambled = nested();
		scrambled.components.reverse();
		harness = await open(scrambled);

		const walked = walkLayout((await harness.stored()).components);
		expect(walked.map((entry) => entry.config.label)).toEqual([
			'Defences',
			'Armour class',
			'Hit points',
		]);
		const shown = labels(harness);
		const positions = walked.map((entry) => shown.indexOf(entry.config.label));
		expect(positions).not.toContain(-1);
		expect([...positions].sort((a, b) => a - b)).toEqual(positions);
	});

	it('gives a child its own name and menu', () => {
		expect(has(harness, 'edit-armour')).toBe(true);
		expect(has(harness, 'tree-menu-armour')).toBe(true);
	});

	it('draws both the container and what it holds, live', () => {
		// The canvas draws every grid-placing container's own grid in the same
		// pass, whatever is selected (`docs/features/grid-canvas.md` §4) — so a
		// nested component's overlay always exists, unlike the interim
		// schematic which drew a container as one block with nothing reachable
		// inside it.
		expect(has(harness, 'preview-defences')).toBe(true);
		expect(has(harness, 'preview-armour')).toBe(true);
	});
});

describe('adding a component into a container', () => {
	beforeEach(async () => {
		harness = await open(nested());
	});

	it('offers the sheet and every container that may still take one', () => {
		expect(destinations(harness)).toEqual(['On the sheet', 'In Defences']);
	});

	it('puts the new component in the chosen container', async () => {
		pick(harness, 'card');
		chooseDestination(harness, 'defences',
		);
		pressAdd(harness);
		await settle(harness.pane);

		const stored = await harness.stored();
		expect(stored.components).toHaveLength(2);
		expect(stored.components[0]?.children).toHaveLength(2);
		// Never wider than the grid it lands on: a child spanning past its
		// container's last column would open an implicit column.
		expect(stored.components[0]?.children?.[1]?.position).toMatchObject({
			col: 1,
			row: 2,
			width: 2,
		});
	});

	it('leaves it on the sheet where no container was chosen', async () => {
		pick(harness, 'card');
		pressAdd(harness);
		await settle(harness.pane);
		expect((await harness.stored()).components).toHaveLength(3);
	});

	it('names the new component against the whole sheet, not one level', async () => {
		// A label keys a note section and an id is what a formula writes, and
		// containment scopes neither — so a child may not take a name a
		// component in another container already has.
		pick(harness, 'pool');
		chooseDestination(harness, 'defences');
		pressAdd(harness);
		await settle(harness.pane);

		const added = (await harness.stored()).components[0]?.children?.[1];
		expect(added?.label).not.toBe('Hit points');
		expect(added?.id).not.toBe('hit_points');
	});

	it('puts a palette entry in a container, prefilled and named against the sheet', async () => {
		/*
		 * The composition none of the tests above reach: an entry, a container
		 * destination, and a name already taken somewhere else on the sheet. The
		 * three interact — the label comes from the entry rather than from the
		 * type, the position comes from the container rather than from the sheet,
		 * and uniqueness is checked against every component rather than against
		 * this container's children.
		 */
		pick(harness, 'track:0');
		pressAdd(harness);
		await settle(harness.pane);

		pick(harness, 'track:0');
		chooseDestination(harness, 'defences');
		pressAdd(harness);
		await settle(harness.pane);

		const stored = await harness.stored();
		const onSheet = stored.components.find((c) => c.label === 'Checkbox');
		const inside = stored.components[0]?.children?.at(-1);
		expect(onSheet).toBeDefined();
		// Containment scopes neither a label nor an id, so the child takes the
		// next name rather than the one its sibling outside already has.
		expect(inside?.label).toBe('Checkbox 2');
		expect(inside?.id).not.toBe(onSheet?.id);
		// Prefilled, on the child's own placement rather than the sheet's.
		expect(inside).toMatchObject({ type: 'track', count: 1 });
		expect(inside?.position.col).toBe(1);
	});

	it('offers no container that is already two deep', async () => {
		// The parser refuses a third container, so the editor must not be able to
		// walk into it. A Group inside a Group is still a destination for a card;
		// a component inside *that* is not a destination at all.
		pick(harness, 'group');
		chooseDestination(harness, 'defences');
		pressAdd(harness);
		await settle(harness.pane);

		const inner = (await harness.stored()).components[0]?.children?.[1];
		expect(inner?.type).toBe('group');
		// The inner group is offered; nothing below it can be, because it has no
		// children to be a container of yet — and once it has, it is two deep.
		expect(destinations(harness)).toEqual([
			'On the sheet',
			'In Defences',
			`\u2007\u2007In ${inner?.label ?? ''}`,
		]);

		pick(harness, 'group');
		chooseDestination(harness, inner?.id ?? '',
		);
		pressAdd(harness);
		await settle(harness.pane);

		// Three containers deep is where it stops being offered.
		const deepest = (await harness.stored()).components[0]?.children?.[1]
			?.children?.[0];
		expect(deepest?.type).toBe('group');
		expect(destinations(harness)).not.toContain(
			`\u2007\u2007\u2007\u2007In ${deepest?.label ?? ''}`,
		);
	});

	it('offers no destination at all where the layout has no container', async () => {
		// A dropdown naming the sheet and nothing else says a layout has
		// containers when it has none.
		harness = await open();
		expect(destinations(harness)).toBeNull();
	});
});

describe('removing a container', () => {
	beforeEach(async () => {
		harness = await open(nested());
	});

	it('says what happened to the components inside it, after the fact', async () => {
		Notice.instances = [];
		removeRow(harness, 'defences');
		await settle(harness.pane);
		expect(Notice.instances.at(-1)?.messageEl.textContent).toBe(
			'Removed "Defences". The component inside it moved to the bottom of the sheet. Undo',
		);
	});

	it('keeps its children, at the top level', async () => {
		// A component config is not character data, but losing six components'
		// formulas to one click is the same failure in miniature — and the modal
		// only ever promised that the notes survived.
		removeRow(harness, 'defences');
		await settle(harness.pane);

		const stored = await harness.stored();
		expect(stored.components.map((c) => c.id)).toEqual(['hit_points', 'armour']);
		const moved = stored.components[1];
		expect(moved?.children).toBeUndefined();
		// At the bottom of the sheet, where a newly added component goes, so
		// nothing arrives overlapping.
		expect(moved?.position).toMatchObject({ col: 1, row: 2, width: 3 });
	});

	it('removes a child without touching its container', async () => {
		removeRow(harness, 'armour');
		await settle(harness.pane);

		const stored = await harness.stored();
		expect(stored.components.map((c) => c.id)).toEqual([
			'defences',
			'hit_points',
		]);
		expect(stored.components[0]?.children).toBeUndefined();
	});

	it('stacks two promoted children without overlapping each other or a sibling', async () => {
		// `nextFreeRow` is recomputed against `layout.components` fresh on each
		// iteration of the promotion loop, so it already sees the previous
		// child once pushed — this is the case that would show it if it did not.
		harness = await open(containerWithTwoChildren());
		removeRow(harness, 'defences');
		await settle(harness.pane);

		const stored = await harness.stored();
		const armour = stored.components.find((c) => c.id === 'armour');
		const shield = stored.components.find((c) => c.id === 'shield');
		const hitPoints = stored.components.find((c) => c.id === 'hit_points');
		expect(armour?.position).toEqual({ col: 1, row: 2, width: 3, height: 1 });
		expect(shield?.position).toEqual({ col: 1, row: 3, width: 3, height: 1 });
		// Untouched: it was never a held child.
		expect(hitPoints?.position).toEqual({ col: 7, row: 1, width: 4, height: 1 });
	});

	it('promotes a container holding a container, keeping the grandchild subtree intact', async () => {
		harness = await open(deep());
		removeRow(harness, 'defences');
		await settle(harness.pane);

		const stored = await harness.stored();
		expect(stored.components.map((c) => c.id)).toEqual(['spellbook', 'melee']);
		const melee = stored.components.find((c) => c.id === 'melee');
		expect(melee?.position).toEqual({ col: 1, row: 2, width: 4, height: 1 });
		// Untouched: its own children are still relative to its own subgrid,
		// which does not depend on where `melee` itself now sits.
		expect(melee?.children).toEqual([
			{
				id: 'armour',
				type: 'card',
				label: 'Armour class',
				position: { col: 1, row: 1, width: 2, height: 1 },
			},
		]);
	});

	it('gives a promoted tab the size it was actually drawn at, not its own stale one', async () => {
		/*
		 * A container that is itself a tab is never sized by its own stored
		 * width/height while nested — `innerPlacement` (`view/grid-cells.ts`)
		 * draws it at the tab set's own placement instead, so its own numbers
		 * are free to go stale exactly as `staleTab()` above demonstrates for
		 * rendering. Removing the tab set promotes each tab as a direct held
		 * child, and until this was fixed the promotion copied that stale
		 * width/height straight onto a now-independent top-level container:
		 * `combat` came out 4x2 while its own child `strike` was placed at
		 * row 4, landing `strike` entirely outside its own container's box —
		 * and directly on top of `spells`, promoted right after it. Constraint
		 * 4 is not about `strike`'s section text here, but the same failure in
		 * miniature: character data surviving into a placement that overlaps
		 * another component is not "kept".
		 */
		harness = await open(staleTabSheet());
		removeRow(harness, 'pages');
		await settle(harness.pane);

		const stored = await harness.stored();
		const combat = stored.components.find((c) => c.id === 'combat');
		const spells = stored.components.find((c) => c.id === 'spells');
		const strike = combat?.children?.find((c) => c.id === 'strike');
		// The tab set's own real size (8x5), not the stale stored one (4x2).
		expect(combat?.position).toEqual({ col: 1, row: 2, width: 8, height: 5 });
		expect(strike?.position).toEqual({ col: 1, row: 4, width: 2, height: 1 });
		// `strike`'s row is relative to `combat`'s own subgrid, so it has to
		// fit inside `combat`'s own declared height in that same local space —
		// which the stale 4x2 did not, and the real 8x5 does.
		const strikeBottom = (strike?.position.row ?? 0) + (strike?.position.height ?? 0) - 1;
		expect(strikeBottom).toBeLessThanOrEqual(combat?.position.height ?? 0);
		// `spells` starts only after `combat`'s real (not stale) height.
		expect(spells?.position.row).toBe(7);
	});
});

function staleTabSheet(): Layout {
	return {
		name: 'Stale tab sheet',
		columns: 12,
		components: [
			{
				id: 'pages',
				type: 'tab-set',
				label: 'Pages',
				position: { col: 1, row: 1, width: 8, height: 5 },
				children: [
					{
						id: 'combat',
						type: 'group',
						label: 'Combat',
						// Stale: what the add row wrote when the tab set was smaller.
						position: { col: 1, row: 1, width: 4, height: 2 },
						children: [
							{
								id: 'strike',
								type: 'card',
								label: 'Strike bonus',
								// Placed using the tab set's real, current size (8x5),
								// which `innerPlacement` supplies while nested.
								position: { col: 1, row: 4, width: 2, height: 1 },
							},
						],
					},
					{
						id: 'spells',
						type: 'group',
						label: 'Spells',
						position: { col: 1, row: 1, width: 8, height: 5 },
					},
				],
			},
			{
				id: 'other',
				type: 'card',
				label: 'Other',
				position: { col: 9, row: 1, width: 2, height: 1 },
			},
		],
		triggers: [],
	};
}

function containerWithTwoChildren(): Layout {
	return {
		name: 'Two children sheet',
		columns: 12,
		components: [
			{
				id: 'defences',
				type: 'group',
				label: 'Defences',
				position: { col: 1, row: 1, width: 6, height: 2 },
				children: [
					{
						id: 'armour',
						type: 'card',
						label: 'Armour class',
						position: { col: 1, row: 1, width: 3, height: 1 },
					},
					{
						id: 'shield',
						type: 'card',
						label: 'Shield',
						position: { col: 4, row: 1, width: 3, height: 1 },
					},
				],
			},
			{
				id: 'hit_points',
				type: 'pool',
				label: 'Hit points',
				position: { col: 7, row: 1, width: 4, height: 1 },
			},
		],
		triggers: ['Long rest'],
	};
}

describe('a container that may hold nothing', () => {
	/*
	 * The add row and the form have to give one answer. The add row withholds a
	 * container two levels deep as a destination, correctly; the form was still
	 * offering that same container a grid to fill and a sentence saying it holds
	 * components on it — which is also how the empty `children` of the finding
	 * above got written onto one.
	 */
	beforeEach(async () => {
		harness = await open(deep());
		pick(harness, 'group');
		chooseDestination(harness, 'melee');
		pressAdd(harness);
		await settle(harness.pane);
	});

	it('is not offered a grid to put components on', async () => {
		const inner = (await harness.stored()).components[0]?.children?.[0]
			?.children?.[1];
		expect(inner?.type).toBe('group');
		// A grid of its own is what it does not get, whatever else the canvas
		// is showing — `melee`'s own grid is drawn either way, because it has a
		// position and four editable numbers with no grid to read them against
		// is worse than no mark at all.
		expect(grids(harness)).toContain('melee');
		expect(grids(harness)).not.toContain(inner?.id);
	});

	it('says why, rather than saying nothing', () => {
		// The author picked this type deliberately, so silence reads as a
		// container that simply does not work.
		expect(harness.container.textContent).toContain(
			'sits inside two containers, so it can hold nothing',
		);
	});

	it('still offers a grid to a container that may hold one', async () => {
		// The other side of the same rule: `melee` is one level in, so it takes
		// children and gets its own grid — live and always drawn now, not
		// gated behind selecting it.
		expect(grids(harness)).toContain('melee');
		expect(grids(harness)).toContain('defences');
	});

	it('draws the grid a nested component sits on, and marks its block', async () => {
		/*
		 * The panel offers `col`, `row`, `width` and `height` for anything with a
		 * placement, wherever it sits. Those four numbers address one grid, and
		 * the canvas draws every such grid at once, so the grid a selected card
		 * sits on is always already on screen — closing the UI §12 row the
		 * grid canvas spec names.
		 */
		control(harness, 'edit-armour').click();
		await settle(harness.pane);

		expect(grids(harness)).toContain('melee');
		expect(has(harness, 'pos-armour-col')).toBe(true);
		expect(
			control(harness, 'preview-armour').classList.contains(
				'sheetsmith-preview-editing',
			),
		).toBe(true);
	});
});

describe('drawing a container form is not an edit', () => {
	it('does not write a children key for a container that holds nothing', async () => {
		// A schematic reads the list; it must not create one. `??=` here wrote
		// `children: []` into the config for having drawn a form, which is the
		// editor touching a key nothing had put anything in (PATTERNS §7).
		//
		// Asserted after an unrelated edit, because drawing a form persists
		// nothing on its own: the mutation sat in memory until the next save
		// carried it, which is exactly what made it invisible.
		harness = await open(deep());
		control(harness, 'edit-spellbook').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-spellbook'), 'Spells');
		await settle(harness.pane);

		expect((await harness.stored()).components[1]?.label).toBe('Spells');
		expect(await harness.raw()).not.toContain('"children": []');
	});

	it('keeps saving after a container two deep has been opened', async () => {
		// The bite, driven rather than described. A component two containers
		// deep may hold nothing, so a `children: []` written onto one is a
		// layout `parseLayout` refuses — and `persist` validates before it
		// writes, so the file stays intact while every later save is silently
		// refused and the author loses edits to a message about a depth rule
		// they never broke.
		harness = await open(deep());
		pick(harness, 'group');
		chooseDestination(harness, 'melee');
		pressAdd(harness);
		await settle(harness.pane);

		const added = (await harness.stored()).components[0]?.children?.[0]
			?.children?.[1];
		expect(added?.type).toBe('group');
		// Its form is open, which is what used to create the key.
		expect(has(harness, `label-${added?.id ?? ''}`)).toBe(true);

		type(control<HTMLInputElement>(harness, `label-${added?.id ?? ''}`), 'Renamed');
		await settle(harness.pane);
		expect(
			(await harness.stored()).components[0]?.children?.[0]?.children?.[1]
				?.label,
		).toBe('Renamed');
	});
});

describe('the form of an open container', () => {
	beforeEach(async () => {
		harness = await open(nested());
		control(harness, 'edit-defences').click();
		await settle(harness.pane);
	});

	it('offers the container its own settings and nothing it does not have', () => {
		// A group has one setting. This asserted a withdrawal until the collapse
		// went (SPEC §13): `Hide the heading` was offered only while
		// `Collapsible` was off, and with no collapse there is no combination to
		// withdraw. Kept, pointing the other way, because the failure it now
		// catches is the one that matters — a form that offered a container the
		// fields of the component it used to be.
		expect(labels(harness)).toContain('Hide the heading');
		expect(labels(harness)).not.toContain('Collapsible');
		expect(labels(harness)).not.toContain('Start collapsed');
	});

	it('draws a grid for the children, on the container\'s own grid, live', () => {
		// Found by id rather than by counting how many grids are on screen —
		// the canvas draws every container's grid at once now, not only a
		// selected one.
		const defencesGrid = harness.container.querySelector<HTMLElement>(
			'[data-sheetsmith-grid="defences"]',
		);
		// Six columns, which is the container's width rather than the layout's.
		expect(defencesGrid?.style.getPropertyValue('--sheetsmith-columns')).toBe(
			'6',
		);
		expect(defencesGrid?.querySelector('.sheetsmith-cell')).not.toBeNull();
	});
});

/** A layout whose container shows one child at a time, which is a Tab set. */
function tabbed(): Layout {
	return {
		name: 'Tabbed sheet',
		columns: 12,
		components: [
			{
				id: 'pages',
				type: 'tab-set',
				label: 'Pages',
				position: { col: 1, row: 1, width: 6, height: 3 },
				children: [
					// Every tab at the same position, which is the ordinary case and
					// the whole reason a grid cannot edit these.
					{
						id: 'combat',
						type: 'card',
						label: 'Combat',
						position: { col: 1, row: 1, width: 6, height: 3 },
					},
					{
						id: 'spells',
						type: 'table',
						label: 'Spells',
						position: { col: 1, row: 1, width: 6, height: 3 },
					},
					{
						id: 'rest',
						type: 'group',
						label: 'Rest',
						position: { col: 1, row: 1, width: 6, height: 3 },
					},
				],
			},
		],
		triggers: [],
	};
}

describe('a container that shows one child at a time', () => {
	/*
	 * The editor half of Tab set, and it is the half that was broken first: every
	 * tab sits at the same position, so the grid schematic drew all three on top
	 * of one another and `findOverlaps` reported each as overlapping the others.
	 * A grid could not have edited the one thing there is to edit either, because
	 * the order of a strip is not a rectangle.
	 */
	let harness: Harness;

	beforeEach(async () => {
		harness = await open(tabbed());
		control(harness, 'edit-pages').click();
		await settle(harness.pane);
	});

	it('draws no schematic for it, and lists its tabs in order instead', async () => {
		// A tab has no placement, so there is nothing to drag it onto — where
		// an open Group gets its own grid, the tab set gets none.
		expect(grids(harness)).not.toContain('pages');
		expect(labels(harness)).toContain('1. Combat');
		expect(labels(harness)).toContain('2. Spells');
		expect(labels(harness)).toContain('3. Rest');
	});

	it('offers no position fields on a tab', async () => {
		// None of the four is read for a tab, and a field that edits a number
		// nothing reads is worse than no field.
		control(harness, 'edit-spells').click();
		await settle(harness.pane);
		expect(has(harness, 'pos-spells-col')).toBe(false);
		expect(has(harness, 'pos-spells-row')).toBe(false);
		expect(has(harness, 'pos-spells-width')).toBe(false);
		expect(has(harness, 'pos-spells-height')).toBe(false);
		// And still offers everything a component's form is for.
		expect(has(harness, 'label-spells')).toBe(true);
	});

	it('still offers position fields on a child that is placed', async () => {
		// The vacuity guard on the test above: if the fields had simply stopped
		// rendering everywhere, both would pass and neither would mean anything.
		const grouped = await open(nested());
		control(grouped, 'edit-armour').click();
		await settle(grouped.pane);
		expect(has(grouped, 'pos-armour-col')).toBe(true);
	});

	it('reorders the tabs, and that is what the strip order is', async () => {
		control(harness, 'tab-down-combat').click();
		await settle(harness.pane);
		const stored = await harness.stored();
		expect(stored.components[0]?.children?.map((tab) => tab.id)).toEqual([
			'spells',
			'combat',
			'rest',
		]);
	});

	it('will not move the first tab earlier or the last later', async () => {
		// The outcome, not the styling: the arrows are disabled, and `moveItem`
		// refuses an out-of-range move besides, so pressing them anyway has to
		// leave the order alone. Disabled is the app's own spelling for an extra
		// button, which the stub now models: `is-disabled`, out of the tab order.
		const first = control<HTMLElement>(harness, 'tab-up-combat');
		const last = control<HTMLElement>(harness, 'tab-down-rest');
		for (const end of [first, last]) {
			expect(end.classList.contains('is-disabled')).toBe(true);
			expect(end.hasAttribute('tabindex')).toBe(false);
		}
		first.click();
		last.click();
		await settle(harness.pane);
		expect(
			(await harness.stored()).components[0]?.children?.map((tab) => tab.id),
		).toEqual(['combat', 'spells', 'rest']);
	});

	it('announces its arrows as buttons, and as disabled exactly at the ends', () => {
		// The app's extra button is a div with no role and sets no
		// `aria-disabled` (`docs/features/disabled-controls.md`).
		const arrows = Array.from(
			harness.container.querySelectorAll<HTMLElement>('[data-sheetsmith-focus^="tab-"]'),
		).filter((el) => /^tab-(up|down)-/.test(el.dataset.sheetsmithFocus ?? ''));
		expect(arrows).toHaveLength(6);
		const ends = ['tab-up-combat', 'tab-down-rest'];
		for (const arrow of arrows) {
			expect(arrow.getAttribute('role')).toBe('button');
			const atEnd = ends.includes(arrow.dataset.sheetsmithFocus ?? '');
			expect(arrow.getAttribute('aria-disabled')).toBe(atEnd ? 'true' : null);
		}
	});

	it('hands focus to the other arrow when a focused arrow lands a tab at an end', async () => {
		const earlier = control<HTMLElement>(harness, 'tab-up-spells');
		earlier.focus();
		earlier.click();
		await settle(harness.pane);
		expect(
			(await harness.stored()).components[0]?.children?.map((tab) => tab.id),
		).toEqual(['spells', 'combat', 'rest']);
		expect((document.activeElement as HTMLElement | null)?.dataset.sheetsmithFocus).toBe(
			'tab-down-spells',
		);

		const later = control<HTMLElement>(harness, 'tab-down-combat');
		later.focus();
		later.click();
		await settle(harness.pane);
		expect(
			(await harness.stored()).components[0]?.children?.map((tab) => tab.id),
		).toEqual(['spells', 'rest', 'combat']);
		expect((document.activeElement as HTMLElement | null)?.dataset.sheetsmithFocus).toBe(
			'tab-up-combat',
		);
	});

	it('hands no focus off for a press on an arrow that does not hold it', async () => {
		// A touch tap need not focus what it presses (WebKit does not), and the
		// handoff moves focus only as the outcome of where the reader stood.
		// Both directions, so each handler's own focus check is driven.
		const focusedToken = () =>
			(document.activeElement as HTMLElement | null)?.dataset.sheetsmithFocus;
		(document.activeElement as HTMLElement | null)?.blur();
		control<HTMLElement>(harness, 'tab-up-spells').click();
		await settle(harness.pane);
		expect(
			(await harness.stored()).components[0]?.children?.map((tab) => tab.id),
		).toEqual(['spells', 'combat', 'rest']);
		expect(focusedToken()).toBeUndefined();

		(document.activeElement as HTMLElement | null)?.blur();
		control<HTMLElement>(harness, 'tab-down-combat').click();
		await settle(harness.pane);
		expect(
			(await harness.stored()).components[0]?.children?.map((tab) => tab.id),
		).toEqual(['spells', 'rest', 'combat']);
		expect(focusedToken()).toBeUndefined();
	});

	it('leaves focus on the arrow pressed when a tab lands mid-list', async () => {
		const later = control<HTMLElement>(harness, 'tab-down-combat');
		later.focus();
		later.click();
		await settle(harness.pane);
		expect(
			(await harness.stored()).components[0]?.children?.map((tab) => tab.id),
		).toEqual(['spells', 'combat', 'rest']);
		expect((document.activeElement as HTMLElement | null)?.dataset.sheetsmithFocus).toBe(
			'tab-down-combat',
		);
	});

	it('gives a tab it adds the container\'s own size rather than a free row', async () => {
		// The numbers are not read, but they are in the file: `row: 4` on a tab
		// would tell a hand-editor it sits somewhere. The box it actually fills is
		// the honest thing to write.
		chooseDestination(harness, 'pages');
		pressAdd(harness);
		await settle(harness.pane);
		const added = (await harness.stored()).components[0]?.children?.[3];
		expect(added?.position).toEqual({ col: 1, row: 1, width: 6, height: 3 });
	});
});

describe('a container that is itself a tab', () => {
	/*
	 * The one place a container's own four numbers are read by nothing: a Group
	 * that is a tab fills the tab set's panel, so the tab set's placement is the
	 * box its children sit on.
	 *
	 * This is a regression fixture rather than an ordinary one. The editor used to
	 * draw this schematic from the Group's own stored width — the number the add
	 * row copies off the parent at creation and nothing keeps in step — so
	 * resizing the tab set afterwards left the sheet laying the children out on
	 * the new width while the editor drew them, described them and clamped every
	 * drag to the old one. The stored width here is deliberately the stale value.
	 */
	function staleTab(): Layout {
		return {
			name: 'Resized sheet',
			columns: 12,
			components: [
				{
					id: 'pages',
					type: 'tab-set',
					label: 'Pages',
					// Widened since the tab was added.
					position: { col: 1, row: 1, width: 6, height: 3 },
					children: [
						{
							id: 'combat',
							type: 'group',
							label: 'Combat',
							// What the add row wrote when the set was 4 wide.
							position: { col: 1, row: 1, width: 4, height: 3 },
							children: [
								{
									id: 'strike',
									type: 'card',
									label: 'Strike bonus',
									position: { col: 1, row: 1, width: 2, height: 1 },
								},
							],
						},
					],
				},
			],
			triggers: [],
		};
	}

	it('draws its grid at the tab set\'s width, not its own stale one', async () => {
		const harness = await open(staleTab());
		const combatGrid = harness.container.querySelector<HTMLElement>(
			'[data-sheetsmith-grid="combat"]',
		);
		// Six, the tab set's. Four would be the Group's own stored width, which is
		// what the sheet ignores and what this used to draw.
		expect(combatGrid?.style.getPropertyValue('--sheetsmith-columns')).toBe(
			'6',
		);
	});

	it('draws the declared rows, so the preview shows the box not the content', async () => {
		// The premise of a tab set is that its box is its placement — and the
		// canvas is the same real `openSubgrid` the sheet itself opens, so an
		// author sees the same box on both. The box arrives as a min-height
		// floor rather than a row template, so the rows themselves stay
		// content-sized like the sheet's own (see `openSubgrid`). Three rows
		// here rather than four, because the stale fixture's tab set is what
		// governs — `innerPlacement` again, the same function the columns come
		// from.
		const harness = await open(staleTab());
		const combatGrid = harness.container.querySelector<HTMLElement>(
			'[data-sheetsmith-grid="combat"]',
		);
		expect(combatGrid?.style.minHeight).toBe(
			'calc(3 * var(--sheetsmith-grid-row))',
		);
	});

	it('leaves the sheet\'s own schematic to grow, as the sheet does', async () => {
		// Not an omission: the top-level grid carries no declared height, so the
		// sheet grows down as components are added. A floor here would preview a
		// box the sheet does not have — the opposite of the bug above, and the
		// reason `rows` is optional rather than always set.
		const harness = await open(staleTab());
		const sheet = harness.container.querySelector(
			'.sheetsmith-editor-canvas .sheetsmith-grid',
		) as HTMLElement;
		expect(sheet.style.minHeight).toBe('');
	});

	it('agrees with the sheet, which is the divergence that mattered', async () => {
		// Both drawings through one function: the canvas's own grid for this
		// container and the subgrid `renderGrid` opens for the same component —
		// which on the canvas is now literally the same call, since the canvas
		// draws through `renderGrid` directly rather than a copy of it.
		// Asserted against each other rather than against 6 twice, so a change
		// to either side has to move both.
		const layout = staleTab();
		const harness = await open(layout);
		const drawn = harness.container
			.querySelector<HTMLElement>('[data-sheetsmith-grid="combat"]')
			?.style.getPropertyValue('--sheetsmith-columns');

		const stage = document.createElement('div');
		document.body.appendChild(stage);
		const walk = walkLayout(layout.components);
		renderGrid(
			stage,
			walk,
			walk.map(({ config }) => ({
				config,
				component: getComponent(config.type),
				data: null,
				error: null,
			})),
			() => ({
				resolved: {},
				resolveField: () => null,
				onChange: () => undefined,
			}),
		);
		const sheet = stage.querySelector<HTMLElement>('.sheetsmith-grid');
		// Vacuity guard: two empty strings would compare equal and this test would
		// pass on a schematic that had stopped setting the property at all.
		expect(drawn).not.toBe('');
		expect(sheet?.style.getPropertyValue('--sheetsmith-columns')).toBe(drawn);
		stage.remove();
	});
});

describe('overlap inside a tab, and never across tabs', () => {
	/*
	 * `findOverlaps` runs per schematic over one list, so which blocks can be
	 * reported as overlapping each other is decided entirely by which list a
	 * schematic draws. That makes "never across tabs" true by construction rather
	 * than by a check: tabs share one position by definition, and no schematic
	 * ever draws them, so there is nothing to compare.
	 *
	 * What is left to assert is the other half — that a tab's own children are
	 * still compared with each other, on the container tab's own schematic. This
	 * feature's criterion named the tab set's schematic as the driver, which the
	 * editor deliberately does not create; corrected, and driven here.
	 */
	function overlappingTabs(): Layout {
		const fill = { col: 1, row: 1, width: 6, height: 2 };
		return {
			name: 'Overlapping sheet',
			columns: 12,
			components: [
				{
					id: 'pages',
					type: 'tab-set',
					label: 'Pages',
					position: { col: 1, row: 1, width: 6, height: 2 },
					children: [
						{
							id: 'combat',
							type: 'group',
							label: 'Combat',
							position: fill,
							children: [
								// Two blocks on one cell of the Combat tab's own grid.
								{
									id: 'one',
									type: 'card',
									label: 'One',
									position: { col: 1, row: 1, width: 3, height: 1 },
								},
								{
									id: 'two',
									type: 'card',
									label: 'Two',
									position: { col: 1, row: 1, width: 3, height: 1 },
								},
							],
						},
						{
							// Same position as Combat's children, but on another tab's
							// grid entirely: it must never be implicated.
							id: 'spells',
							type: 'group',
							label: 'Spells',
							position: fill,
							children: [
								{
									id: 'three',
									type: 'card',
									label: 'Three',
									position: { col: 1, row: 1, width: 3, height: 1 },
								},
							],
						},
					],
				},
			],
			triggers: [],
		};
	}

	/** The label an overlay's own `describeCell` aria-label leads with. */
	function overlayLabel(el: Element): string | undefined {
		return el.getAttribute('aria-label')?.split(':')[0];
	}

	it('marks the two blocks sharing a cell inside the open tab', async () => {
		const harness = await open(overlappingTabs());

		// Combat's own grid, always drawn now rather than gated behind
		// selecting it — the tab set itself contributes none.
		const combatGrid = harness.container.querySelector(
			'[data-sheetsmith-grid="combat"]',
		);
		const marked = Array.from(
			combatGrid?.querySelectorAll('.sheetsmith-preview-overlap') ?? [],
		).map(overlayLabel);
		expect(marked.sort()).toEqual(['One', 'Two']);
	});

	it('draws one cell per component, in the order the list holds them', async () => {
		/*
		 * The invariant `markOverlaps` rests on, and the reason it is worth an
		 * assertion of its own.
		 *
		 * The two cases either side of this one check the marks as `wireLevel`
		 * paints them, and there the mark is set inside the same loop that
		 * wires the cell, so it cannot land on the wrong one. The *repaint* is
		 * the hazard: `markOverlaps` maps `schematic.el`'s direct children onto
		 * `schematic.components` **by index**, and `renderGrid` keys by
		 * identity for exactly the reason that breaks — a list indexed against
		 * another breaks silently the moment either side grows a filter, which
		 * is how those two diverged once already.
		 */
		const layout = overlappingTabs();
		const harness = await open(layout);

		// Scoped to one level's *direct* cells, since combat's own grid is now
		// genuinely nested inside the top grid's own DOM (live rendering,
		// unlike the interim schematic's separate, sibling elements).
		const cellsIn = (grid: Element): (string | undefined)[] =>
			Array.from(grid.children).map((cell) =>
				overlayLabel(cell.querySelector(':scope > .sheetsmith-canvas-overlay')!),
			);

		const tabs = layout.components[0]?.children ?? [];
		const combat = tabs.find((tab) => tab.id === 'combat')?.children ?? [];
		expect(combat.length).toBeGreaterThan(1);

		const topGrid = harness.container.querySelector(
			'.sheetsmith-editor-canvas .sheetsmith-grid',
		) as Element;
		const combatGrid = harness.container.querySelector(
			'[data-sheetsmith-grid="combat"]',
		) as Element;
		expect(cellsIn(topGrid)).toEqual(
			layout.components.map((component) => component.label),
		);
		expect(cellsIn(combatGrid)).toEqual(combat.map((child) => child.label));
	});

	it('never marks a block on another tab, whatever position it shares', async () => {
		const harness = await open(overlappingTabs());
		// "Three" sits at the same coordinates as both of the above and is on no
		// grid that draws them, so it is marked nowhere.
		const all = Array.from(
			harness.container.querySelectorAll('.sheetsmith-preview-overlap'),
		).map(overlayLabel);
		expect(all).not.toContain('Three');
		// And the tabs themselves, which share one position, are never compared:
		// no grid draws them, so neither can be marked.
		expect(all).not.toContain('Combat');
		expect(all).not.toContain('Spells');
		// Vacuity guard: One and Two are still marked, so this is not passing
		// because nothing was found at all.
		expect(all.sort()).toEqual(['One', 'Two']);
	});
});

/*
 * The two-column list field, under two vocabularies.
 *
 * A Card set's entries are a key and a full name; a Card's options are a value
 * and a label, and they could not be spelled `key` and `name` because a Card
 * already has a `key` (SPEC §13). So the field takes its two property names and
 * its two headings from the field spec, and what is checked here is that both
 * callers get their own words out of one editor.
 */
/** A stored component read as the Card it was written as. */
function isCard(config: ComponentConfig): config is CardConfig {
	return config.type === 'card';
}

function twoLists(): Layout {
	return {
		name: 'Two lists',
		columns: 12,
		components: [
			{
				id: 'race',
				type: 'card',
				label: 'Race',
				options: [{ value: 'Elf', label: 'Elf' }, { value: 'Dwarf' }],
				position: { col: 1, row: 1, width: 2, height: 1 },
			},
			{
				id: 'abilities',
				type: 'card-set',
				label: 'Abilities',
				entries: [{ key: 'STR', name: 'Strength' }],
				position: { col: 3, row: 1, width: 4, height: 1 },
			},
			// The three list fields with nothing in them, which is where an
			// empty list has to stay out of the file: a Card that is still a
			// field, a Card set with no entries, a Track with no rows.
			{
				id: 'level',
				type: 'card',
				label: 'Level',
				position: { col: 7, row: 1, width: 2, height: 1 },
			},
			{
				id: 'bare_set',
				type: 'card-set',
				label: 'Bare set',
				position: { col: 9, row: 1, width: 2, height: 1 },
			},
			{
				id: 'bare_track',
				type: 'track',
				label: 'Bare track',
				position: { col: 11, row: 1, width: 2, height: 1 },
			},
		] as unknown as Layout['components'],
		triggers: [],
	};
}

describe('a list field naming its own columns', () => {
	beforeEach(async () => {
		harness = await open(twoLists());
	});

	/** The headings over the open form's list, in order. */
	function headings(): string[] {
		return Array.from(
			harness.container.querySelectorAll('.sheetsmith-entry-columns > span'),
		).map((el) => el.textContent ?? '');
	}

	/** Every accessible name in the open form's list rows. */
	function names(): string[] {
		return Array.from(
			harness.container.querySelectorAll('.sheetsmith-entry-row input'),
		).map((el) => el.getAttribute('aria-label') ?? '');
	}

	async function openForm(token: string): Promise<void> {
		control(harness, token).click();
		await settle(harness.pane);
	}

	it('heads a card\'s options Value and Label', async () => {
		await openForm('edit-race');
		expect(headings()).toEqual(['Value', 'Label']);
		expect(names()).toEqual(['Value', 'Label', 'Value', 'Label']);
	});

	it('hands a touch arrow\'s focus to the other arrow through the pane\'s own redraw', async () => {
		// The one list-field handoff driven through the real pane, so the
		// precedence `list-fields.test.ts` re-spells — an explicit request over
		// the focused control's own token — is held where it lives
		// (`docs/features/disabled-controls.md`). The arrows draw on mobile only.
		Platform.isMobile = true;
		try {
			await openForm('edit-race');
			const up = harness.container.querySelector<HTMLButtonElement>(
				'button[aria-label="Move Dwarf up"]',
			);
			if (up === null) throw new Error('no touch arrow for Dwarf');
			up.focus();
			up.click();
			await settle(harness.pane);
			const race = (await harness.stored()).components[0];
			if (race === undefined || !isCard(race)) throw new Error('Race is not a Card');
			expect(race.options?.map((option) => option.value)).toEqual(['Dwarf', 'Elf']);
			const focused = harness.container.ownerDocument.activeElement;
			expect(focused?.getAttribute('aria-label')).toBe('Move Dwarf down');
		} finally {
			Platform.isMobile = false;
		}
	});

	it('leaves a card set\'s entries exactly as they were', async () => {
		await openForm('edit-abilities');
		expect(headings()).toEqual(['Key', 'Full name']);
		expect(names()).toEqual(['Key', 'Full name']);
	});

	it('calls a card with options a Dropdown, and a card without one a Card', () => {
		/*
		 * An author picks **Dropdown** off the add menu and the row under it
		 * used to say "Card", which is the menu and the list disagreeing about
		 * the thing that was just added. The component answers — the editor
		 * asking whether a config has options would be this module knowing what
		 * a Card is.
		 */
		expect(rowName(harness, 'Race')).toBe('Dropdown');
		expect(rowName(harness, 'Level')).toBe('Card');
		// Nothing about the type changed, so a set is still a set.
		expect(rowName(harness, 'Abilities')).toBe('Card set');
	});

	it('goes back to calling it a Card when the last option is removed', async () => {
		// Derived from the config every time, never stored: a layout keeps the
		// component an entry produced and never the entry (SPEC §13).
		control(harness, 'edit-race').click();
		await settle(harness.pane);
		for (const remove of Array.from(
			harness.container.querySelectorAll<HTMLButtonElement>(
				'.sheetsmith-entry-row button[aria-label="Remove Elf"], ' +
					'.sheetsmith-entry-row button[aria-label="Remove Dwarf"]',
			),
		).reverse()) {
			remove.click();
			await settle(harness.pane);
		}

		expect(rowName(harness, 'Race')).toBe('Card');
	});

	it('gives a list whose first column holds a word the width for it', async () => {
		/*
		 * The class is the whole contract between this module and the
		 * stylesheet, and nothing else would report its loss: the list still
		 * renders, still round-trips, and quietly clips "The Dagger Isles" in a
		 * track sized for `STR` while an empty Label box takes five times the
		 * width (docs/PATTERNS.md §10).
		 */
		const wide = () =>
			harness.container
				.querySelector('.sheetsmith-entry-list')
				?.classList.contains('sheetsmith-entry-wide-first');
		await openForm('edit-race');
		expect(wide()).toBe(true);
		// Card set's key really is an abbreviation, so its geometry is the one
		// the field was built with and must not move.
		await openForm('edit-abilities');
		expect(wide()).toBe(false);
	});

	it('says "Attribute" nowhere, in either list', async () => {
		// The one place the "Abilities" mistake was still live: `attributes`
		// became `entries` in the config (SPEC §13) and these two labels kept
		// the word, where only a screen reader would ever meet it.
		for (const token of ['edit-race', 'edit-abilities']) {
			await openForm(token);
			expect(names().join(' ')).not.toContain('Attribute');
		}
	});

	it('writes an edit under the property name its column carries', async () => {
		await openForm('edit-race');
		const row = harness.container.querySelectorAll('.sheetsmith-entry-row')[1];
		const value = row?.querySelector('input[aria-label="Value"]');
		type(value as HTMLInputElement, 'Half-elf');
		await settle(harness.pane);

		const stored = (await harness.stored()).components[0] as unknown as {
			options: { value: string; label?: string }[];
		};
		// The list the layout holds, not a `key` beside it: one word meaning two
		// things on one component is the defect this spelling exists to avoid.
		expect(stored.options).toEqual([
			{ value: 'Elf', label: 'Elf' },
			{ value: 'Half-elf' },
		]);
	});

	it('names the column in the error for a cleared cell', async () => {
		await openForm('edit-race');
		const value = harness.container.querySelector('input[aria-label="Value"]');
		type(value as HTMLInputElement, '');
		await settle(harness.pane);
		/*
		 * The column's own word, and only that: "A key is required" over a
		 * column headed Value points at nothing on screen. Deliberately not the
		 * whole sentence — `list-fields.test.ts` owns the wording, and spelling
		 * it in both files means a copy change has to find both. What this case
		 * is for is that the *component's* heading reached the message, which is
		 * the half only a pane can show.
		 */
		expect(
			harness.container.querySelector('.sheetsmith-field-error')?.textContent,
		).toContain('A value is required');
		// And the list is unchanged: a refused edit writes nothing.
		const stored = (await harness.stored()).components[0] as unknown as {
			options: { value: string }[];
		};
		expect(stored.options[0]?.value).toBe('Elf');
	});

	it('writes no empty list into a layout for having shown the form', async () => {
		/*
		 * A list is a key an author has to ask for. Materialising the array on
		 * render put `options: []`, `entries: []` or `rows: []` into the file
		 * for every component whose form was merely opened, which is the editor
		 * reformatting what it was only asked to show.
		 *
		 * All three kinds, not only the Card this feature added the field to:
		 * the write predates it on the other two, and a test driving one would
		 * go on passing while either of the others came back.
		 *
		 * **The edit is what makes this a test.** Opening a form mutates the
		 * layout in memory and persists nothing, so asserting the bytes straight
		 * after an open passes whether or not the array was materialised — the
		 * first draft did exactly that, and restoring the line it forbids left it
		 * green. The empty list reaches the file on the *next* write, whatever
		 * that write was for, which is how it was found in the first place: by
		 * the undo round-trip above, three tests away from the cause.
		 */
		for (const id of ['level', 'bare_set', 'bare_track']) {
			await openForm(`edit-${id}`);
			type(control<HTMLInputElement>(harness, `label-${id}`), `${id} renamed`);
			await settle(harness.pane);

			const written = (await harness.stored()).components.find(
				(component) => component.id === id,
			) as unknown as Record<string, unknown>;
			expect(written?.label, id).toBe(`${id} renamed`);
			// The rename is the only thing the file gained.
			for (const list of ['options', 'entries', 'rows']) {
				expect(Object.keys(written ?? {}), `${id} wrote ${list}`).not.toContain(
					list,
				);
			}
		}
	});
});

describe('the Dropdown entry on Card', () => {
	beforeEach(async () => {
		harness = await open();
	});

	it('sits indented under Card in the picker', () => {
		const lines = pickerLines(harness);
		const dropdown = harness.container.querySelector<HTMLElement>(
			'[data-sheetsmith-choice="card:0"]',
		);
		expect(dropdown?.querySelector('.sheetsmith-picker-name')?.textContent).toBe(
			'Dropdown',
		);
		expect(dropdown?.classList.contains('sheetsmith-picker-entry')).toBe(true);
		expect(lines.indexOf('card:0')).toBe(lines.indexOf('card') + 1);
	});

	it('adds a card carrying two options, labelled Dropdown', async () => {
		pick(harness, 'card:0');
		pressAdd(harness);
		await settle(harness.pane);

		const components = (await harness.stored()).components;
		const added = components[components.length - 1];
		expect(added).toMatchObject({
			type: 'card',
			label: 'Dropdown',
			options: [{ value: 'First choice' }, { value: 'Second choice' }],
		});
		// Declaring options is the only thing that makes the card a dropdown,
		// so an entry that prefilled none would have produced a text card.
		expect(added).not.toHaveProperty('input');
	});
});

describe('the Computed entry on Card', () => {
	beforeEach(async () => {
		harness = await open();
	});

	it('sits under Card after Dropdown in the picker', () => {
		const lines = pickerLines(harness);
		expect(
			harness.container
				.querySelector('[data-sheetsmith-choice="card:1"] .sheetsmith-picker-name')
				?.textContent,
		).toBe('Computed');
		expect(lines.indexOf('card:1')).toBe(lines.indexOf('card:0') + 1);
	});

	it('adds a card holding exactly the prefill, labelled Computed, and names its row so', async () => {
		pick(harness, 'card:1');
		pressAdd(harness);
		await settle(harness.pane);

		const added = (await harness.stored()).components.at(-1) as unknown as Record<
			string,
			unknown
		>;
		const { id: _id, position: _position, ...rest } = added;
		expect(rest).toEqual({
			type: 'card',
			label: 'Computed',
			derived: '0',
			hideValue: true,
			hideNote: true,
			signed: false,
		});
		expect(rowName(harness, 'Computed')).toBe('Computed');
	});

	it('goes back to calling it a Card when its Derived field is cleared', async () => {
		// Clearing the formula deletes the key, which brings the value back on
		// the card — so the name follows what the card now draws.
		pick(harness, 'card:1');
		pressAdd(harness);
		await settle(harness.pane);
		const id = String((await harness.stored()).components.at(-1)?.id);

		control(harness, `edit-${id}`).click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, `cfg-${id}-derived`), '');
		await settle(harness.pane);

		expect((await harness.stored()).components.at(-1)).not.toHaveProperty('derived');
		expect(rowName(harness, 'Computed')).toBe('Card');
	});

	it('calls it Computed again once a formula is typed back into Derived', async () => {
		// The non-blank commit's route: Hide value is still ticked, so writing a
		// derived hides the value again and the name has to follow.
		pick(harness, 'card:1');
		pressAdd(harness);
		await settle(harness.pane);
		const id = String((await harness.stored()).components.at(-1)?.id);

		control(harness, `edit-${id}`).click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, `cfg-${id}-derived`), '');
		await settle(harness.pane);
		expect(rowName(harness, 'Computed')).toBe('Card');

		type(control<HTMLInputElement>(harness, `cfg-${id}-derived`), '10 + 2');
		await settle(harness.pane);
		expect((await harness.stored()).components.at(-1)).toMatchObject({
			derived: '10 + 2',
			hideValue: true,
		});
		expect(rowName(harness, 'Computed')).toBe('Computed');
	});

	it('goes back to calling it a Card when Hide value is unticked', async () => {
		// The checkbox's route, which redraws on no dependent field of its own:
		// the name moving is what asks for the redraw.
		pick(harness, 'card:1');
		pressAdd(harness);
		await settle(harness.pane);
		const id = String((await harness.stored()).components.at(-1)?.id);

		control(harness, `edit-${id}`).click();
		await settle(harness.pane);
		toggle(checkbox(harness, 'Hide value'), false);
		await settle(harness.pane);

		expect(rowName(harness, 'Computed')).toBe('Card');
	});
});

/*
 * The pane's two regions, and the one selection that decides what is in them.
 *
 * The tree is everything the layout holds, with the layout itself as its first
 * row; the panel is the settings of whichever one is selected. What is checked
 * below is that the two agree — a row and its schematic block are one selection
 * seen twice — and that nothing about *looking* at a layout writes to it, which
 * is the claim the whole editor rests on and the one a bigger surface makes
 * easier to break.
 */

describe('the tree', () => {
	beforeEach(async () => {
		harness = await open(furnished());
	});

	it('puts the layout itself first, then everything in it', () => {
		// The reading order the sheet uses, with one row in front of it. The
		// layout's row is what makes this one selection rather than two: there is
		// no second kind of panel and no mode switch, because selecting the
		// layout is an ordinary selection.
		expect(labels(harness).slice(0, 7)).toEqual([
			// The picker, then the tree. Named apart on purpose: this one chooses
			// which layout is open and the next configures the one that is.
			'Layout file',
			// The pane's own chrome rather than the tree: it governs the canvas
			// below it and writes nothing (`docs/features/preview-sample-values.md`
			// §3), so it sits between the picker and the layout's own row.
			'Sample values',
			// Above the tree it adds into, not below it: a long component list
			// otherwise buries the one row that can grow it.
			'Add component',
			'Layout',
			'Defences',
			'Armour class',
			'Abilities',
		]);
	});

	it('starts on the layout, so nothing nobody chose is open', () => {
		expect(
			treeRow(harness, `edit-${SHEET_DESTINATION}`).classList.contains(
				'sheetsmith-preview-editing',
			),
		).toBe(true);
	});

	it('marks the row and the block for one selection, not two', async () => {
		// Two paints of one piece of state. They were one thing when the form sat
		// under its own row and the block was the only other way in; with the
		// form in a panel, a row and a block that disagreed would leave nothing
		// on screen saying which component the panel belongs to.
		control(harness, 'edit-abilities').click();
		await settle(harness.pane);

		expect(
			treeRow(harness, 'edit-abilities').classList.contains(
				'sheetsmith-preview-editing',
			),
		).toBe(true);
		expect(
			control(harness, 'preview-abilities').classList.contains(
				'sheetsmith-preview-editing',
			),
		).toBe(true);
	});

	it('selects from the schematic block exactly as from the row', async () => {
		control(harness, 'preview-abilities').click();
		await settle(harness.pane);

		expect(
			treeRow(harness, 'edit-abilities').classList.contains(
				'sheetsmith-preview-editing',
			),
		).toBe(true);
		expect(has(harness, 'cfg-abilities-direction')).toBe(true);
	});

	it('selects from anywhere on the row, not only the name', async () => {
		// The whole card is the hit target (docs/PATTERNS.md §6) — a press on
		// its description line, well away from the name button, still opens
		// the component.
		const description = treeRow(harness, 'edit-abilities').querySelector(
			'.setting-item-description',
		);
		if (!description) throw new Error('row has no description to press');
		description.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		await settle(harness.pane);

		// A rebuild replaces the row, so it is re-read rather than reused
		// (the same staleness `writes`' own comment warns against).
		expect(
			treeRow(harness, 'edit-abilities').classList.contains(
				'sheetsmith-preview-editing',
			),
		).toBe(true);
		expect(has(harness, 'cfg-abilities-direction')).toBe(true);
	});

	it('does not select a row for a press on its own icon buttons', async () => {
		// Real controls own their own presses (PATTERNS §6): opening the menu on
		// `Abilities`, a row that is not selected, and collapsing `Defences` must
		// not also select either as a side effect of the click bubbling to the row.
		expect(has(harness, 'cfg-abilities-direction')).toBe(false);
		openRowMenu(harness, 'abilities');
		await settle(harness.pane);
		expect(has(harness, 'cfg-abilities-direction')).toBe(false);
		document.body.querySelector('.menu')?.remove();
		control(harness, 'tree-disclosure-defences').click();
		await settle(harness.pane);

		expect(has(harness, 'cfg-abilities-direction')).toBe(false);
		expect(
			treeRow(harness, `edit-${SHEET_DESTINATION}`).classList.contains(
				'sheetsmith-preview-editing',
			),
		).toBe(true);
	});

	it('keeps the selection when the selected row is pressed again', async () => {
		// Deselecting to nowhere would leave the panel empty, and nothing is the
		// wrong thing to configure. The `Layout` row is the way back out.
		control(harness, 'edit-abilities').click();
		await settle(harness.pane);
		control(harness, 'edit-abilities').click();
		await settle(harness.pane);

		expect(has(harness, 'cfg-abilities-direction')).toBe(true);
	});

	it('puts nothing between a container and the rows of what it holds', async () => {
		// docs/UI.md §12's open-container row, as an assertion. The form used to
		// go directly under the row it belonged to, which put around 500px of it
		// between a container and its own children.
		control(harness, 'edit-defences').click();
		await settle(harness.pane);

		// The wrapper follows the row directly, and its first row is the child.
		const container = treeRow(harness, 'edit-defences');
		const child = treeRow(harness, 'edit-armour');
		expect(container.nextElementSibling).toBe(child.parentElement);
		expect(child.parentElement?.firstElementChild).toBe(child);
	});
});

describe('a selection made far from the panel', () => {
	/*
	 * `docs/features/layout-editor-narrow-regime.md` §4. A stacked pane puts the
	 * panel under the canvas and the tree, 30,000px down at 380, so a press that
	 * selects brings it to the reader and offers the way back.
	 *
	 * Geometry is staged, since happy-dom lays nothing out: the pane's own
	 * element is made the leaf's scroller, 600px tall from the top of the
	 * window with 12px of top padding, and the panel is put wherever the case
	 * needs it, less however far the scroller has scrolled. The title row and
	 * its button are the panel's first 44px, as they are at 380 under the phone's
	 * CSS. `covered` is how much of the scroller's top something else answers a
	 * press on, which is what the phone's floating chrome does; `scrollIntoView`
	 * is recorded rather than run, and the reveal must never call it.
	 */
	let panelTop = 30000;
	let covered = 0;
	let scrolled: string[] = [];
	const probedAt: number[] = [];
	const restore: (() => void)[] = [];
	const cover = document.createElement('div');

	/** Where the title row sits in the leaf now, in the staged geometry. */
	const rowTop = (): number => panelTop - harness.container.scrollTop;

	beforeEach(async () => {
		harness = await open(furnished());
		panelTop = 30000;
		covered = 0;
		scrolled = [];
		probedAt.length = 0;
		harness.container.setCssStyles({ overflowY: 'auto', paddingTop: '12px' });
		const rect = vi
			.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
			.mockImplementation(function (this: HTMLElement) {
				const box = (top: number, bottom: number, left = 0, right = 0) =>
					({ top, bottom, left, right, width: right - left, height: bottom - top, x: left, y: top }) as DOMRect;
				if (this === harness.container) return box(0, 600, 0, 380);
				if (this.closest('.sheetsmith-editor-panel') === null) return box(0, 0);
				if (this.classList.contains('sheetsmith-editor-panel')) return box(rowTop(), rowTop() + 2400, 0, 380);
				if (this.closest(`.${PANEL_TITLE_ROW_CLASS}`) !== null) {
					const back = this.classList.contains('sheetsmith-panel-back');
					return box(rowTop(), rowTop() + 44, back ? 200 : 0, back ? 360 : 380);
				}
				return box(rowTop() + 44, rowTop() + 88, 0, 380);
			});
		const scroll = vi
			.spyOn(HTMLElement.prototype, 'scrollIntoView')
			.mockImplementation(function (this: HTMLElement) {
				scrolled.push(this.dataset.sheetsmithFocus ?? '');
			});
		// The button answers only inside its own staged box, so a probe off its
		// centre line, or below or beside it, is a probe that reaches the row.
		const hit = vi
			.spyOn(document, 'elementFromPoint')
			.mockImplementation((x, y) => {
				probedAt.push(x);
				if (y < covered) return cover;
				const inside = x >= 200 && x < 360 && y >= rowTop() && y < rowTop() + 44;
				return inside
					? control(harness, 'panel-back')
					: harness.container.querySelector(`.${PANEL_TITLE_ROW_CLASS}`);
			});
		restore.push(() => rect.mockRestore(), () => scroll.mockRestore(), () => hit.mockRestore());
	});

	afterEach(() => {
		for (const undo of restore.splice(0)) undo();
	});

	it('brings an off-screen panel title to the top on a tree press, and focuses it', async () => {
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		expect(panelHeading(harness)).toBe('Armour class');
		// The whole row at the scroller's content edge, not its name at the
		// scroller's own edge with the button's top 12px above it.
		expect(rowTop()).toBe(12);
		expect(scrolled).toEqual([]);
		expect(document.activeElement).toBe(control(harness, 'panel-title'));
	});

	it('lands the title row below whatever answers a press on the leaf\'s top', async () => {
		// The iPhone's measurement: the button answered only its bottom 10px of
		// 44 once the jump put it at the top. Whatever covers that band, the
		// row goes below it, so a press anywhere on the button reaches it.
		covered = 34;
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		expect(rowTop()).toBe(34);
		// Down **Back to the selection**'s centre line, 200 to 360 staged.
		expect(new Set(probedAt)).toEqual(new Set([280]));
		const back = control(harness, 'panel-back');
		for (let y = rowTop(); y < rowTop() + 44; y += 2) {
			expect(document.elementFromPoint(280, y)).toBe(back);
		}
	});

	it('does the same for a press on a canvas block, after the block takes focus', async () => {
		// The block's own press puts the keyboard on it as its last act, so the
		// reveal has to come after that or the block takes focus back.
		const block = control(harness, 'preview-armour');
		pressDown(block, { cancelable: true });
		release(block);
		block.click();
		await settle(harness.pane);
		expect(rowTop()).toBe(12);
		expect(document.activeElement).toBe(control(harness, 'panel-title'));
	});

	it('returns to the press\'s source on Back to the selection', async () => {
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		control(harness, 'panel-back').click();
		await settle(harness.pane);
		expect(scrolled.at(-1)).toBe('edit-armour');
		expect(document.activeElement).toBe(control(harness, 'edit-armour'));

		const block = control(harness, 'preview-defences');
		block.click();
		await settle(harness.pane);
		control(harness, 'panel-back').click();
		await settle(harness.pane);
		expect(scrolled.at(-1)).toBe('preview-defences');
		expect(document.activeElement).toBe(control(harness, 'preview-defences'));
	});

	it('returns to the selection\'s own row once something else selected it', async () => {
		// Pressed on the canvas, then selected by folding its container, which is
		// not a press: the block is still drawn, and going back to it would be
		// going back to a component the panel no longer shows.
		harness = await open(deep());
		control(harness, 'preview-armour').click();
		await settle(harness.pane);
		control(harness, 'tree-disclosure-defences').click();
		await settle(harness.pane);
		expect(panelHeading(harness)).toBe('Defences');
		expect(has(harness, 'preview-armour')).toBe(true);
		control(harness, 'panel-back').click();
		await settle(harness.pane);
		expect(document.activeElement).toBe(control(harness, 'edit-defences'));
	});

	it('falls back to the layout\'s row when the pressed component is removed', async () => {
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		removeRow(harness, 'armour');
		await settle(harness.pane);
		control(harness, 'panel-back').click();
		await settle(harness.pane);
		expect(document.activeElement).toBe(control(harness, `edit-${SHEET_DESTINATION}`));
	});

	it('falls back to the selection\'s tree row when the source is gone', async () => {
		// Nothing pressed yet, so there is no source to return to.
		control(harness, 'panel-back').click();
		await settle(harness.pane);
		expect(document.activeElement).toBe(control(harness, `edit-${SHEET_DESTINATION}`));
	});

	it('scrolls nothing where the panel is already in sight, as it is beside the tree', async () => {
		panelTop = 40;
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		expect(panelHeading(harness)).toBe('Armour class');
		expect(harness.container.scrollTop).toBe(0);
		expect(scrolled).toEqual([]);
		expect(document.activeElement).toBe(control(harness, 'edit-armour'));
	});

	it('scrolls nothing for a selection that is not a press', async () => {
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		scrolled.length = 0;
		const after = harness.container.scrollTop;
		// A removal selects the layout's own row, and is not a press on it.
		removeRow(harness, 'armour');
		await settle(harness.pane);
		expect(panelHeading(harness)).toBe('Layout');
		expect(harness.container.scrollTop).toBe(after);
		expect(scrolled).toEqual([]);
	});

	it('scrolls nothing for a press on what is already selected', async () => {
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		scrolled.length = 0;
		const after = harness.container.scrollTop;
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		expect(harness.container.scrollTop).toBe(after);
		expect(scrolled).toEqual([]);
	});
});

describe('removing from the tree', () => {
	beforeEach(() => {
		Notice.instances = [];
		Notice.messages = [];
	});


	it('names a leaf and says its section stays', async () => {
		harness = await open();
		removeRow(harness, 'armour');
		await settle(harness.pane);
		expect(lastNotice()).toBe(
			'Removed "Armour class". Character notes keep its section. Undo',
		);
	});

	it('counts what a container held, and says nothing about a section it never had', async () => {
		harness = await open(containerWithTwoChildren());
		removeRow(harness, 'defences');
		await settle(harness.pane);
		expect(lastNotice()).toBe(
			'Removed "Defences". The 2 components inside it moved to the bottom of the sheet. Undo',
		);

		harness = await open(deep());
		removeRow(harness, 'spellbook');
		await settle(harness.pane);
		expect(lastNotice()).toBe('Removed "Spellbook". Undo');
	});

	it('puts the pre-removal bytes back from the notice', async () => {
		harness = await open(nested());
		const before = await harness.raw();
		removeRow(harness, 'defences');
		await settle(harness.pane);
		expect(await harness.raw()).not.toBe(before);

		pressNoticeLink();
		await settle(harness.pane);
		expect(await harness.raw()).toBe(before);
		expect(Notice.instances.at(-1)?.hidden).toBe(true);
	});

	it('refuses a stale undo after an intervening edit, and writes nothing', async () => {
		harness = await open(nested());
		removeRow(harness, 'armour');
		await settle(harness.pane);
		const undo = Notice.instances.at(-1);
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-hit_points'), 'Health');
		await settle(harness.pane);
		const edited = await harness.raw();
		const wrote = writes(harness);

		pressNoticeLink(undo);
		await settle(harness.pane);
		expect(await harness.raw()).toBe(edited);
		expect(wrote()).toBe(0);
		expect(Notice.messages).toContain(
			'Sheetsmith did not undo: this layout has changed since.',
		);
	});

	it('lands the selection and the focus on the layout\'s own row', async () => {
		harness = await open(nested());
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		removeRow(harness, 'armour');
		await settle(harness.pane);
		expect(panelHeading(harness)).toBe('Layout');
		expect(document.activeElement).toBe(control(harness, `edit-${SHEET_DESTINATION}`));
	});
});

describe('a selection the layout cannot honour', () => {
	it('falls back to the layout, never to the first component', async () => {
		// Landing an author in a form nobody chose is the failure the reset
		// binding's dropdown already guards against for the same reason.
		harness = await open(furnished());
		control(harness, 'edit-abilities').click();
		await settle(harness.pane);

		treeRow(harness, 'edit-abilities');
		removeRow(harness, 'abilities');
		await settle(harness.pane);

		expect(
			treeRow(harness, `edit-${SHEET_DESTINATION}`).classList.contains(
				'sheetsmith-preview-editing',
			),
		).toBe(true);
		expect(has(harness, 'layout-columns')).toBe(true);
	});
});

describe('the layout is not written for having been looked at', () => {
	it('leaves the file byte-identical after selecting every component in turn', async () => {
		/*
		 * The stronger form of the two guards above, and the one that covers the
		 * traps by construction rather than by naming them. `children: []` on a
		 * container, `options: []` on a card, `columns: 12` on a layout that
		 * omitted the key: each is a key a form materialised for having been
		 * drawn, and each was found late because the write lands on the *next*
		 * save rather than at the moment of the draw.
		 *
		 * Containers included, which is the half that matters: a `children: []`
		 * written onto a component two containers deep is a layout `parseLayout`
		 * refuses, so `persist` would refuse every later save and the author
		 * would lose edits to a message about a depth rule they never broke.
		 */
		harness = await open(furnished());
		const before = await harness.raw();

		const ids = walkLayout(furnished().components).map(
			(entry) => entry.config.id,
		);
		// The walk found something to select, or this passes by selecting nothing.
		expect(ids.length).toBeGreaterThan(2);
		for (const id of [SHEET_DESTINATION, ...ids, SHEET_DESTINATION]) {
			control(harness, `edit-${id}`).click();
			await settle(harness.pane);
		}

		expect(await harness.raw()).toBe(before);
	});
});

/*
 * The editor's half of item modifiers (SPEC §5, §7).
 *
 * Two things it can say that the sheet cannot: which values this layout takes a
 * modifier for, and — where that set is empty — that the layout's modifiers do
 * nothing at all. Both are computed from the layout alone, so neither needs a
 * character in hand. The sheet's half is at the row, because an open row's
 * target is character data in a file the layout has never opened.
 */
describe('a layout with modifier definitions', () => {
	/**
	 * A magic-items table whose rows enrol, and an armour class that reads its
	 * slot.
	 *
	 * `modifiers` is a parameter because the interesting states are the
	 * definitions' — a target that reads no modifier, a bonus type nothing
	 * declares — and the columns are now a fixed one-line thing.
	 */
	function modifying(
		derived: string,
		modifiers: readonly unknown[] = [
			{ name: 'Ring of Protection', target: 'armour', amount: '1', bonusType: 'item' },
		],
		columns: readonly unknown[] = [{ key: 'Effect', type: 'modifier' }],
	): Layout {
		return {
			name: 'Modifier sheet',
			columns: 12,
			components: [
				{
					id: 'armour',
					type: 'card',
					label: 'Armour class',
					position: { col: 1, row: 1, width: 2, height: 1 },
					derived,
				} as ComponentConfig,
				{
					id: 'items',
					type: 'table',
					label: 'Magic items',
					position: { col: 3, row: 1, width: 6, height: 2 },
					openRows: true,
					columns,
				} as unknown as ComponentConfig,
			],
			modifierTypes: ['item'],
			// Absent rather than empty where a case declares none, which is what a
			// layout that never wanted definitions actually holds.
			...(modifiers.length > 0 ? { modifiers } : {}),
		} as unknown as Layout;
	}

	/** The panel's text, for the statements this pane can make. */
	const said = (): string =>
		harness.container.querySelector('.sheetsmith-editor-panel')?.textContent ??
		'';

	/*
	 * **What is here is what needs the pane.** The field's own cases — the report,
	 * the count, the empty state, the two write rules, the stray lines and the
	 * refusals — moved to `modifier-definitions-field.test.ts` when
	 * `docs/PATTERNS.md` §11 settled that a module with its own entry point and its
	 * own reportable output earns a file. What stays is the seam: that the Layout
	 * panel draws the field at all, that a *real* layout's accepting set reaches the
	 * picker, that a redraw survives, and that an edit reaches the file on disk.
	 * Keeping both copies would be the duplication §1 forbids.
	 */

	async function openLayoutPanel(layout: Layout) {
		harness = await open(layout);
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
	}

	it('counts the layout\'s modifiers under the columns of a table that has one', async () => {
		// The note the columns list gains: how many a modifier cell will offer. The
		// target picker moved to the Layout panel, where a target is chosen once.
		// A count rather than the names, which grew with the layout and restated
		// the Modifiers list one panel away.
		harness = await open(modifying('10 + mod.self'));
		control(harness, 'edit-items').click();
		await settle(harness.pane);
		expect(said()).toContain('This layout names 1 of them');
		expect(said()).not.toContain('Ring of Protection.');
	});

	it('says nothing at all on a component with no modifier column', async () => {
		harness = await open(modifying('10 + mod.self'));
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		expect(said()).not.toContain('This layout names');
	});

	it('says no error on a modifier column where the layout names none', async () => {
		/*
		 * **The one report this wave retires rather than adds.** It said a table with
		 * a modifier column on a layout declaring no definitions had cells nobody
		 * could fill, which was true while a cell could only *name* one. A row can
		 * now type its own effect, so that layout is ordinary and the error would be
		 * false — and the note still says how the cell works, counting zero.
		 */
		harness = await open(modifying('10 + mod.self', []));
		control(harness, 'edit-items').click();
		await settle(harness.pane);
		const error = harness.container.querySelector(
			'.sheetsmith-entry-list .sheetsmith-field-error',
		);
		expect(error).toBeNull();
		expect(said()).toContain('This layout names 0 of them');
	});

	it('draws the Modifiers list in the Layout panel, beside the bonus types', async () => {
		// The category SPEC §2 already names as the layout's own: a system's
		// vocabulary, shared by every component using it.
		await openLayoutPanel(modifying('10 + mod.self'));
		expect(said()).toContain('Modifiers');
		expect(control(harness, 'modifier-0-name')).toBeDefined();
	});

	it('offers the accepting targets to the Changes picker, and nothing else', async () => {
		/*
		 * Foundry's own Active Effects article tells users to press F12 and run a
		 * console script to enumerate attribute keys. This is the answer to that,
		 * moved from the sheet to the one place a target is chosen — and it is the
		 * *accepting* set rather than every published name, which is what keeps it
		 * short enough to read.
		 */
		await openLayoutPanel(modifying('10 + mod.self'));
		const picker = control<HTMLSelectElement>(harness, 'modifier-Ring of Protection-0-target');
		expect(Array.from(picker.options).map((one) => one.value)).toEqual([
			'',
			'armour',
		]);
		expect(picker.value).toBe('armour');
	});

	it('is not fooled by a mod.self inside an if', async () => {
		// The language's `if` is lazy, so an observed set would report this as
		// accepting nothing on a character whose item is stowed.
		await openLayoutPanel(modifying('if(worn, 10 + mod.self, 10)'));
		const picker = control<HTMLSelectElement>(harness, 'modifier-Ring of Protection-0-target');
		expect(Array.from(picker.options).map((one) => one.value)).toContain('armour');
	});




	it('offers Adds to and Sets, and hides the bonus type on Sets', async () => {
		/*
		 * An override is not contested by type, so the control goes rather than
		 * standing there meaning nothing — the same call **Publish per row** makes
		 * in the columns list, and the redraw is what carries it.
		 */
		await openLayoutPanel(modifying('10 + mod.self'));
		const operator = control<HTMLSelectElement>(
			harness,
			'modifier-Ring of Protection-0-operator',
		);
		expect(Array.from(operator.options).map((one) => one.textContent)).toEqual([
			'Adds to',
			'Sets',
			'At least',
		]);
		expect(has(harness, 'modifier-Ring of Protection-0-bonus-type')).toBe(true);
		choose(operator, 'override');
		await settle(harness.pane);
		expect(has(harness, 'modifier-Ring of Protection-0-bonus-type')).toBe(false);
		// And the layout says so, with the default left out of the file.
		expect((await harness.stored()).modifiers?.[0]?.operator).toBe('override');
	});

	it('takes the phase and the bonus type away on At least, as on Sets', async () => {
		// An at least floors the published number, which is the result phase by
		// construction, and the highest wins whatever either is called.
		await openLayoutPanel(modifying('10 + mod.self'));
		choose(
			control<HTMLSelectElement>(harness, 'modifier-Ring of Protection-0-operator'),
			'upgrade',
		);
		await settle(harness.pane);
		expect(has(harness, 'modifier-Ring of Protection-0-bonus-type')).toBe(false);
		expect((await harness.stored()).modifiers?.[0]?.operator).toBe('upgrade');
	});


	it('reports a definition typed against a type the layout does not declare', async () => {
		/*
		 * The shipped check with its input moved: `parse/modifier-types.ts` reads
		 * the definitions where it used to walk every component's columns. It lives
		 * there rather than in a component's own `configError`, which is handed a
		 * config and never the layout — and a definition is not a component's at
		 * all now.
		 */
		await openLayoutPanel(
			modifying('10 + mod.self', [
				{
					name: 'Ring of Protection',
					target: 'armour',
					amount: '1',
					bonusType: 'circumstance',
				},
			]),
		);
		const said =
			harness.container.querySelector('#sheetsmith-modifier-type-problems')
				?.textContent ?? '';
		expect(said).toContain('circumstance');
		expect(said).toContain('does not declare');
	});

	it('adds a modifier, and does not write the key until one is added', async () => {
		// `parse/layout.ts`'s recorded trap: a layout that never wanted definitions
		// must not grow the key from a pane that was merely opened.
		await openLayoutPanel(modifying('10 + mod.self', []));
		expect((await harness.stored()).modifiers).toBeUndefined();
		expect(said()).toContain('No modifiers yet.');
		const add = Array.from(
			harness.container.querySelectorAll<HTMLButtonElement>('button'),
		).find((one) => one.textContent === 'Add modifier');
		add?.click();
		await settle(harness.pane);
		expect((await harness.stored()).modifiers?.[0]?.name).toBe('New modifier');
	});



	it('writes the amount and the condition, and omits a blank condition', async () => {
		await openLayoutPanel(modifying('10 + mod.self'));
		type(control<HTMLInputElement>(harness, 'modifier-Ring of Protection-0-amount'), '2');
		await settle(harness.pane);
		expect((await harness.stored()).modifiers?.[0]?.amount).toBe('2');
		type(control<HTMLInputElement>(harness, 'modifier-Ring of Protection-when'), 'Worn');
		await settle(harness.pane);
		expect((await harness.stored()).modifiers?.[0]?.when).toBe('Worn');
		type(control<HTMLInputElement>(harness, 'modifier-Ring of Protection-when'), '  ');
		await settle(harness.pane);
		expect((await harness.stored()).modifiers?.[0]).not.toHaveProperty('when');
	});

});

/*
 * The schematic's arrow keys, which move and resize a block from the keyboard.
 *
 * **The only gesture block left here**; dragging a block and the grid drawn
 * behind a drag are `schematic-gestures.test.ts`'s, beside the module that
 * drives them. This one stays because it makes one claim about two regions on
 * purpose: `stops where the drag stops` holds the arrows, the drag and the
 * panel's typed position to one bound — the typed number is the one route that
 * shares no argument list with the other three — and `says why a typed position
 * came back lower than what was typed` is the panel's field alone. Splitting the
 * block would mean rewriting it, which a movement may not do. Its fixtures and
 * the grid measurement are `src/test/layout-editor-pane.ts`'s, shared with that
 * file.
 */

/**
 * Press a key on a block, re-querying the cell every time.
 *
 * `nudge` redraws the schematic, so the element that took the last key is
 * detached by the time the next one is pressed. A test holding one reference
 * would be typing into a block that is no longer on screen.
 *
 * Hands the event back, and always `cancelable`, because whether the block
 * consumed the key is half of what there is to assert: a key the schematic does
 * not answer has to reach the browser.
 *
 * The third `pressKey` in the repository, after Card's and Track's, and
 * `src/test/pointer.ts`'s header carries the argument for why three of these and
 * one pointer press is the right split — read it there rather than trusting a
 * restatement here. What is local to this one: it addresses a block by focus
 * token, which is this module's own convention, and it hands the event back.
 *
 * **The re-query is a workaround, and it hides something.** Sending every key to
 * a freshly resolved cell hand-delivers a run a keyboard could not: in the app
 * the second key of a run reaches the block only because `drawSchematics`
 * restores focus across the redraw it just caused. So the cases built on this
 * helper drive the arithmetic and not the thing that lets a run happen at all,
 * which is §10's `hold-repeat` failure — a caller that never exercises the path
 * it depends on. `keeps the block focused across its own redraw` presses a run
 * the way a keyboard does and holds that path; nothing else here does.
 */
function pressKey(
	harness: Harness,
	id: string,
	key: string,
	shift = false,
): KeyboardEvent {
	const event = new KeyboardEvent('keydown', {
		key,
		shiftKey: shift,
		cancelable: true,
	});
	control(harness, `preview-${id}`).dispatchEvent(event);
	return event;
}

describe('nudging a block', () => {
	it('writes the panel\'s four position fields without rebuilding the pane', async () => {
		/*
		 * Holding an arrow key is the one rapid-fire gesture here, and a teardown
		 * per repeat is the latency cliff `nudge` was written to avoid. The write
		 * is debounced; this is the other half of that, and with the form in a
		 * panel rather than under the row it is a different element being written
		 * into.
		 */
		harness = await open(furnished());
		control(harness, 'edit-abilities').click();
		await settle(harness.pane);

		const panel = harness.container.querySelector('.sheetsmith-editor-panel');
		const col = control<HTMLInputElement>(harness, 'pos-abilities-col');
		expect(col.value).toBe('7');

		control(harness, 'preview-abilities').dispatchEvent(
			new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
		);

		expect(col.value).toBe('6');
		// The same node, not merely a node with the same value: a rebuild would
		// have replaced both the panel and the field inside it.
		expect(harness.container.querySelector('.sheetsmith-editor-panel')).toBe(
			panel,
		);
		expect(control(harness, 'pos-abilities-col')).toBe(col);
	});

	it('moves the block with each of the four arrows, and never above row 1', async () => {
		/*
		 * All four deltas and the row floor in one run, because they are one
		 * table: a missing entry is a key the block ignores, and the floor is the
		 * `Math.max(1, …)` under it. Read off the block's own label rather than
		 * the file, so what a reader hears is held to the same numbers.
		 *
		 * `unevenSchematic()`, the spec's canonical keyboard-nudge proof:
		 * `right` never leaves columns 5-7, clear of `tall`/`short` at 9-10, so
		 * every number below is unchanged from `schematic()`'s own `right`.
		 */
		harness = await open(unevenSchematic());
		expect(reads(harness, 'right')).toBe('Right: column 5, row 2, 2×1');

		pressKey(harness, 'right', 'ArrowRight');
		expect(reads(harness, 'right')).toBe('Right: column 6, row 2, 2×1');
		pressKey(harness, 'right', 'ArrowLeft');
		expect(reads(harness, 'right')).toBe('Right: column 5, row 2, 2×1');
		pressKey(harness, 'right', 'ArrowDown');
		expect(reads(harness, 'right')).toBe('Right: column 5, row 3, 2×1');
		pressKey(harness, 'right', 'ArrowUp');
		pressKey(harness, 'right', 'ArrowUp');
		expect(reads(harness, 'right')).toBe('Right: column 5, row 1, 2×1');
		// Already at the top, so this one has nowhere to go and must not write a
		// row 0 the sheet's grid has no cell for.
		pressKey(harness, 'right', 'ArrowUp');
		expect(reads(harness, 'right')).toBe('Right: column 5, row 1, 2×1');

		await settle(harness.pane);
		expect(await position(harness, 'right')).toEqual({
			col: 5,
			row: 1,
			width: 2,
			height: 1,
		});
	});

	it('resizes with shift held, and never below one row', async () => {
		// The same table read the other way: shift writes the other pair of
		// numbers, and `height` has the same floor `row` does.
		//
		// `unevenSchematic()`, the spec's canonical keyboard-resize proof —
		// `right` grows only as far as row 3, column 7, clear of `tall`/`short`.
		harness = await open(unevenSchematic());

		pressKey(harness, 'right', 'ArrowRight', true);
		expect(reads(harness, 'right')).toBe('Right: column 5, row 2, 3×1');
		pressKey(harness, 'right', 'ArrowDown', true);
		expect(reads(harness, 'right')).toBe('Right: column 5, row 2, 3×2');
		pressKey(harness, 'right', 'ArrowLeft', true);
		pressKey(harness, 'right', 'ArrowUp', true);
		expect(reads(harness, 'right')).toBe('Right: column 5, row 2, 2×1');
		// A block one row tall cannot shrink further; a zero-height block is one
		// the grid cannot place.
		pressKey(harness, 'right', 'ArrowUp', true);
		expect(reads(harness, 'right')).toBe('Right: column 5, row 2, 2×1');

		await settle(harness.pane);
		expect(await position(harness, 'right')).toEqual({
			col: 5,
			row: 2,
			width: 2,
			height: 1,
		});
	});

	it('stops where the drag stops, moving and growing alike', async () => {
		/*
		 * The failure `preview-grid.test.ts` says it exists to catch, driven
		 * through the gestures rather than through the function they share. That
		 * file can only hold the arithmetic half — `lastColumn` returning these
		 * numbers for these arguments — and not that the callers pass it the same
		 * ones. The arguments are the part that has already differed: `nudge`
		 * spells the moving pair `(columns, position.width, position.col)` and the
		 * drag spells it `(metrics.columns, width, start.col)`, in two places
		 * nothing keeps in step, and each gesture spells the growing pair a third
		 * and fourth time.
		 *
		 * A fresh layout per run, deliberately. `lastColumn`'s floor lets a block
		 * already past the edge stay there, so a second gesture on a block the
		 * first has walked out to the bound would agree for the wrong reason.
		 */
		const pushed = async (
			run: (fresh: Harness) => void,
		): Promise<GridPosition> => {
			const fresh = await open(schematic());
			sheetGrid(fresh);
			run(fresh);
			await settle(fresh.pane);
			return position(fresh, 'left');
		};

		const byArrows = await pushed((fresh) => {
			for (let i = 0; i < 20; i++) pressKey(fresh, 'left', 'ArrowRight');
		});
		const byDrag = await pushed((fresh) => {
			const cell = control(fresh, 'preview-left');
			pressDown(cell, at(1, 1));
			dragTo(cell, 20, 1);
			release(cell);
		});
		const byShiftArrows = await pushed((fresh) => {
			for (let i = 0; i < 20; i++) pressKey(fresh, 'left', 'ArrowRight', true);
		});
		const byCorner = await pushed((fresh) => {
			const cell = control(fresh, 'preview-left');
			// Unguarded, which `pointer.ts` allows only where something after the
			// gesture would notice a selector that missed: a handle that is not
			// there presses nothing, and the width below stays at 2.
			pressDown(cell.querySelector('.sheetsmith-preview-resize'), {
				bubbles: true,
				...at(2, 1),
			});
			dragTo(cell, 20, 1);
			release(cell);
		});
		// The panel's own numeral, a fourth way to move the same block and the
		// one gesture that types a number rather than counting a delta from it —
		// which is exactly why it went unguarded once: nothing here shares an
		// argument list with `nudge` or `beginDrag` for a test to catch drifting.
		const byField = await pushed((fresh) => {
			control(fresh, 'edit-left').click();
			type(control<HTMLInputElement>(fresh, 'pos-left-col'), '50');
		});

		// Real numbers, not merely equal ones. A 2-wide block pushed right ends
		// flush at column 12, so its `col` stops at 11; grown from column 1 the
		// same edge is a width of 12.
		expect(byArrows.col).toBe(11);
		expect(byDrag.col).toBe(byArrows.col);
		expect(byField.col).toBe(byArrows.col);
		expect(byShiftArrows.width).toBe(12);
		expect(byCorner.width).toBe(byShiftArrows.width);
	});

	it('says why a typed position came back lower than what was typed', async () => {
		// A drag or an arrow key stops at the edge and the stopping is itself
		// the feedback; a typed number has none, so the field says why it did
		// not keep what was typed.
		const message = (input: HTMLElement): string =>
			input.parentElement?.querySelector('.sheetsmith-field-error')
				?.textContent ?? '';

		harness = await open(schematic());
		control(harness, 'edit-left').click();
		const input = control<HTMLInputElement>(harness, 'pos-left-col');

		type(input, '50');
		expect(input.value).toBe('11');
		expect(message(input)).toBe(
			'Held to 12 columns. Raise "Grid columns" in the layout\'s own settings to place this further out.',
		);

		// Back inside the grid, the message clears — this is a boundary, not a
		// standing error on the field.
		type(input, '3');
		expect(input.value).toBe('3');
		expect(message(input)).toBe('');
	});

	it('keeps the block focused across its own redraw, so a run of keys lands', async () => {
		/*
		 * `nudge` redraws the schematic under the block that just took the key, so
		 * every other case here re-queries the cell between presses. This is the
		 * one that does not: focus lands on the block once, and every key after
		 * that goes to whatever holds focus — which is a run only if
		 * `drawSchematics` put the focus back on the block it redrew out from
		 * under.
		 *
		 * Distinct from the panel's restore below, which is the same idea at a
		 * different scope: that one is `pendingFocus` across a whole pane rebuild,
		 * keyed on a control the author was standing in. This is the schematic's
		 * own, which no rebuild of the pane is involved in.
		 */
		/** Whatever holds focus, refusing to carry on once it is the body. */
		const focused = (): HTMLElement => {
			const active = document.activeElement;
			if (!active || active === document.body) {
				throw new Error('focus was dropped to the body');
			}
			return active as HTMLElement;
		};

		/** Three keys, each sent to whatever holds focus rather than to a cell. */
		const run = (into: Harness, id: string): void => {
			control(into, `preview-${id}`).focus();
			for (let i = 0; i < 3; i++) {
				const before = focused();
				before.dispatchEvent(
					new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }),
				);
				// A different element every time — `drawSchematic` empties the grid
				// in place — so the focus followed the block by its token rather
				// than staying on a node no longer in the document.
				expect(focused()).not.toBe(before);
				expect(focused()).toBe(control(into, `preview-${id}`));
			}
		};

		harness = await open(schematic());
		run(harness, 'right');
		await settle(harness.pane);
		// All three keys landed on the block, which is what the focus was for.
		expect(await position(harness, 'right')).toEqual({
			col: 8,
			row: 2,
			width: 2,
			height: 1,
		});

		// And on a container's own schematic, which is what the restore is scoped
		// for: it searches the grid the block came out of, and a child is not in
		// the sheet's.
		const nested = await open(furnished());
		control(nested, 'edit-defences').click();
		await settle(nested.pane);
		run(nested, 'armour');
		await settle(nested.pane);
		const stored = (await nested.stored()).components.find(
			(component) => component.id === 'defences',
		);
		expect(stored?.children?.[0]?.position.col).toBe(4);
	});

	it('leaves a key it does not answer to the browser', async () => {
		// Four keys and nothing else, which is what lets Tab out of the schematic
		// and Enter through to the click that selects. Both halves are the claim:
		// the block does not move, and the key is not consumed.
		harness = await open(schematic());
		const before = reads(harness, 'right');

		for (const key of ['Tab', 'Enter', 'Home', 'PageDown']) {
			expect(pressKey(harness, 'right', key).defaultPrevented).toBe(false);
			expect(reads(harness, 'right')).toBe(before);
		}
		// And an arrow is consumed, or the schematic would scroll under the block
		// it just moved.
		expect(pressKey(harness, 'right', 'ArrowRight').defaultPrevented).toBe(true);
	});

	it('writes once for a run of arrows, however many were pressed', async () => {
		// The other half of what `nudge` avoids a rebuild for. Holding an arrow
		// key is the one rapid-fire gesture in the editor, and a write per repeat
		// is a file rewritten as fast as the key repeats.
		harness = await open(schematic());
		const wrote = writes(harness);

		pressKey(harness, 'right', 'ArrowRight');
		pressKey(harness, 'right', 'ArrowRight');
		pressKey(harness, 'right', 'ArrowDown');
		pressKey(harness, 'right', 'ArrowDown');
		expect(wrote()).toBe(0);

		await settle(harness.pane);
		expect(wrote()).toBe(1);
		expect(await position(harness, 'right')).toEqual({
			col: 7,
			row: 4,
			width: 2,
			height: 1,
		});
	});
});

describe('a control that redraws the pane', () => {
	/*
	 * Focus across the rebuild, which is the editor's own job rather than the
	 * pane's: the focus token is this module's convention, so restoring across a
	 * teardown this module asked for is too. The pane owns the scroll, which is
	 * the half it can see.
	 *
	 * Both of these lived in `settings.test.ts` while the tab held the editor and
	 * did the restoring. Moved rather than rewritten — what they check did not
	 * change, only which module owes it.
	 */
	beforeEach(async () => {
		harness = await open(furnished());
	});

	it('keeps focus across the redraw when it is a dropdown', async () => {
		// The kind that has always redrawn, so it holds the mechanism the
		// checkbox below depends on: if this one breaks the fault is the restore,
		// not the checkbox's token.
		control(harness, 'edit-abilities').click();
		await settle(harness.pane);

		const select = control<HTMLSelectElement>(
			harness,
			'cfg-abilities-direction',
		);
		select.focus();
		choose(select, 'vertical');
		await settle(harness.pane);

		expect(document.activeElement).toBe(
			control(harness, 'cfg-abilities-direction'),
		);
	});

	it('gives a checkbox the token the redraw would need', async () => {
		// **This holds the precondition, not the behaviour, and the difference is
		// worth stating.** A boolean that decides another field's visibility
		// redraws the pane, and a control the editor cannot address by token is a
		// control focus falls off — landing the author on the body with the form
		// rebuilt around them. `Collapsible` was the only such boolean on any
		// component, and it went with the group's collapse (SPEC §13); the two
		// `visibleWhen`s left are both keyed on selects, which the test above
		// drives. So there is nothing to press here that redraws, and asserting
		// the token is on the checkbox is what is left: it is the one thing that
		// makes the redraw survivable, and it fails the moment the boolean
		// control stops carrying one.
		//
		// When a component next gains a boolean that controls visibility, this
		// goes back to driving it — press, redraw, assert focus — which is the
		// standing row in docs/PATTERNS.md §11.
		control(harness, 'edit-defences').click();
		await settle(harness.pane);

		// On the `.checkbox-container`, which is the element the app gives focus
		// to and the one the token has to address. This asserted on the input
		// while the stub made the input *be* that container — describing the
		// stub rather than the app, and passing while the app lost focus.
		const input = checkbox(harness, 'Hide the heading');
		const toggle = input.parentElement as HTMLElement;
		expect(toggle.classList.contains('checkbox-container')).toBe(true);
		expect(toggle.dataset.sheetsmithFocus).toBeTruthy();
		expect(control(harness, toggle.dataset.sheetsmithFocus ?? '')).toBe(toggle);
	});

	it('keeps an inline error on a field the rebuild draws again', async () => {
		/*
		 * The other half of surviving a redraw, and the half focus does not
		 * cover: an error is drawn into DOM the rebuild tears down, so it lives in
		 * a map keyed by focus token and is replayed afterwards. Correcting one
		 * field must not silently clear the message on another, and a message
		 * about a control that has gone is worse than none — which is why the
		 * replay also forgets what it cannot find.
		 *
		 * **Added after the panel moved out, not during.** The map is now the one
		 * member of `ConfigPanelHost` that is not a command, precisely because it
		 * outlives the panel that writes into it; handing the panel a map of its
		 * own left every case green, which made the decision §11 left open
		 * unfalsifiable either way.
		 */
		control(harness, 'edit-abilities').click();
		await settle(harness.pane);

		const input = control<HTMLInputElement>(harness, 'pos-abilities-col');
		type(input, '0');
		expect(input.classList.contains('sheetsmith-input-invalid')).toBe(true);

		// A control on the same form that redraws the pane, so the field comes
		// back under the same token rather than going away.
		choose(control<HTMLSelectElement>(harness, 'cfg-abilities-direction'), 'vertical');
		await settle(harness.pane);

		const redrawn = control<HTMLInputElement>(harness, 'pos-abilities-col');
		expect(redrawn).not.toBe(input);
		expect(redrawn.classList.contains('sheetsmith-input-invalid')).toBe(true);
		expect(redrawn.parentElement?.textContent).toContain(
			'Whole number, 1 or more.',
		);
	});
});

describe('a vault with no layouts in it', () => {
	/** The pane in the one state with no tree and no panel to draw. */
	async function vacantPane(): Promise<LayoutEditorView> {
		const app = new App();
		return openView(app, document.body, LayoutEditorView, fakePlugin(app));
	}

	it('offers one sentence and a way to create one, and nothing else', async () => {
		// The first thing a new user sees, and the state the settings tab drew as
		// a row: one line in the top-left corner of an empty rectangle. Centred
		// here, with no tree and no panel — asserted as the absence of both,
		// because a grid drawn around a single sentence is what this replaced.
		const pane = await vacantPane();

		const vacant = pane.contentEl.querySelector('.sheetsmith-editor-vacant');
		expect(vacant?.textContent).toContain('No layouts yet.');
		// The row's own words. One gesture, so one name for it, and the CTA is
		// kept here because here it is the only thing on screen — where on the
		// row it is one control among four and takes no accent.
		const cta = vacant?.querySelector('button');
		expect(cta?.textContent).toBe('New layout');
		expect(cta?.classList.contains('mod-cta')).toBe(true);
		expect(pane.contentEl.querySelector('.sheetsmith-editor-panel')).toBeNull();
		expect(pane.contentEl.querySelector('.setting-item')).toBeNull();
	});

	it('offers the same modal, with a blank grid and a paste and no third source', async () => {
		/*
		 * **The cold-start gap this closes.** A reader with no layouts is the
		 * most likely person to be holding one somebody sent them, and until now
		 * they had to make a layout they did not want, or run a starter command,
		 * before the control that accepts theirs existed at all
		 * (`docs/features/starting-a-new-layout.md`).
		 *
		 * **An existing layout is absent here by construction rather than by
		 * agreement**: `hasLayouts` is false *because* this branch was reached.
		 */
		const pane = await vacantPane();
		const cta = pane.contentEl.querySelector(
			'.sheetsmith-editor-vacant button',
		) as HTMLButtonElement;
		cta.click();
		await tick();

		const modal = openModal();
		expect(modal.querySelector('.modal-title')?.textContent).toBe(
			'New layout',
		);
		const source = modal.querySelector('select') as HTMLSelectElement;
		expect(
			Array.from(source.options).map((option) => option.textContent),
		).toEqual(['A blank grid', 'Pasted JSON']);

		// Closed rather than left standing: a modal in `document.body` outlives
		// this case, and the next one to look for one would find this.
		pressModalButton('Cancel');
	});
});

/*
 * `docs/features/preview-sample-values.md` §3: the row above the canvas that
 * fills it or empties it. Driven through the rendered control, like everything
 * else here, and asserted against the *file* as well as the canvas — the whole
 * claim of this row is that it changes what is drawn and nothing that is
 * stored.
 */
describe('the sample values row', () => {
	/** The value in the armour card's own input on the canvas, if it has one. */
	function drawnValue(): string {
		const cell = control(harness, 'preview-armour').parentElement;
		return (
			cell?.querySelector<HTMLInputElement>('.sheetsmith-card-input')?.value ?? ''
		);
	}

	beforeEach(async () => {
		harness = await open();
	});

	it('opens on, so a pane that has just opened shows a filled canvas', () => {
		// An empty canvas is the state that hides what a preview exists to
		// reveal, and a feature defaulted off is one most authors never see.
		expect(checkbox(harness, 'Sample values').checked).toBe(true);
		expect(drawnValue()).not.toBe('');
	});

	it('empties the canvas when it is turned off, and fills it again', () => {
		toggle(checkbox(harness, 'Sample values'), false);
		expect(drawnValue()).toBe('');
		toggle(checkbox(harness, 'Sample values'), true);
		expect(drawnValue()).not.toBe('');
	});

	it('writes nothing and pushes no undo step, however often it is toggled', async () => {
		/*
		 * **Measured across a real edit, not from an empty stack.** Asserting that
		 * `undo` answers false after two toggles says only that the stack is
		 * empty, which it was before them — it cannot tell a toggle that pushed
		 * nothing from one that pushed a step something else popped, and it says
		 * nothing at all about a toggle *consuming* a step. With one edit
		 * underneath, both directions are visible: one undo has to reach past the
		 * toggles to the edit, and then there has to be nothing left under it.
		 */
		const before = await harness.raw();
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
		await settle(harness.pane);
		const edited = await harness.raw();
		expect(edited).not.toBe(before);

		const wrote = writes(harness);
		toggle(checkbox(harness, 'Sample values'), false);
		toggle(checkbox(harness, 'Sample values'), true);
		await settle(harness.pane);
		expect(wrote()).toBe(0);
		expect(await harness.raw()).toBe(edited);

		// Straight past the toggles to the edit: a toggle that had pushed a step
		// would be undone here instead, leaving the edit in the file.
		expect(await undo(harness)).toBe(true);
		expect(await harness.raw()).toBe(before);
		// And nothing under it, so neither toggle pushed a step the edit hid.
		expect(harness.pane.undo()).toBe(false);
	});

	it('keeps the selection and the open form exactly as they were', async () => {
		// It redraws the canvas and nothing else, so the panel it sits beside is
		// not rebuilt at all — the fields keep their values and their focus.
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
		await settle(harness.pane);

		toggle(checkbox(harness, 'Sample values'), false);

		expect(panelHeading(harness)).toBe('Armour class');
		expect(control<HTMLInputElement>(harness, 'cfg-armour-key').value).toBe('AC');
		expect(
			treeRow(harness, 'edit-armour').classList.contains(
				'sheetsmith-preview-editing',
			),
		).toBe(true);
	});

	it('carries a focus token, on the element the app gives focus to', () => {
		// On the container `addToggle` builds rather than on the input inside it,
		// which is both where every boolean in the pane carries one and the
		// element the app actually focuses.
		expect(has(harness, 'sample-values')).toBe(true);
		expect(
			control(harness, 'sample-values').querySelector('input[type="checkbox"]'),
		).toBe(checkbox(harness, 'Sample values'));
	});

	it('gets focus back when the pane is redrawn for some other reason', async () => {
		/*
		 * The behaviour, not the precondition. The sibling case at "gives a
		 * checkbox the token the redraw would need" can only assert the token,
		 * because no boolean on a component redraws the pane any more — this one
		 * has no such excuse: it sits beside a tree whose every row redraws, so an
		 * author standing on this control while anything else rebuilds the pane is
		 * an ordinary Tuesday, and a token that did not survive it would land them
		 * on the body.
		 */
		// Something to take back: an undo rebuilds the whole pane and moves no
		// focus of its own.
		type(control<HTMLInputElement>(harness, 'layout-columns'), '10');
		await settle(harness.pane);
		const row = control(harness, 'sample-values');
		row.focus();
		expect(document.activeElement).toBe(row);

		// So the toggle's own element is gone by the time this resolves, and what
		// comes back is a fresh one carrying the same token. Neither press can
		// stand in for this any more: a press on a tree row puts focus on that
		// row's name, and a press on a canvas block puts it on the block, which is
		// the point of pressing either.
		expect(await undo(harness)).toBe(true);
		await settle(harness.pane);

		expect(document.activeElement).toBe(control(harness, 'sample-values'));
		expect(document.activeElement).not.toBe(row);
	});
});

/*
 * `docs/features/editor-undo.md`: every mutation the pane makes is one step on
 * an undo stack, because `persist()` is the one place every one of them
 * already funnels through. What is driven below is every mutation kind the
 * feature's acceptance criteria name, plus the stack's own cross-cutting
 * rules — the depth cap has its own unit test beside `undo-stack.ts`, on
 * `docs/PATTERNS.md` §10: it is far cheaper to prove by pushing 101 strings
 * onto the module directly than by driving 101 edits through this pane.
 *
 * Undo is driven through `LayoutEditorView.undo`/`.redo` rather than through
 * the commands in `commands.ts`: those are a `checkCallback` gating an
 * `App.workspace.getActiveViewOfType` lookup and a `Notice`, which
 * `commands.test.ts` drives, and the pane's own methods are what they call.
 */

/** A button anywhere in the pane, found by its exact text. */
function button(harness: Harness, text: string): HTMLButtonElement {
	const found = Array.from(harness.container.querySelectorAll('button')).find(
		(el) => el.textContent === text,
	);
	if (!found) throw new Error(`no button "${text}"`);
	return found;
}

/** A Table with one computed column carrying a formula, and one row. */
function withComputedColumn(): Layout {
	return {
		name: 'Table sheet',
		columns: 12,
		components: [
			{
				id: 'skills',
				type: 'table',
				label: 'Skills',
				columns: [
					{
						key: 'total',
						name: 'Total',
						type: 'computed',
						formula: 'ability + 2',
					},
				],
				rows: [{ label: 'Acrobatics' }],
				position: { col: 1, row: 1, width: 6, height: 3 },
			},
		] as unknown as Layout['components'],
		triggers: [],
	};
}

describe('undo and redo', () => {
	describe('one step per mutation kind', () => {
		it('undoes a field commit', async () => {
			harness = await open();
			const before = await harness.raw();
			control(harness, 'edit-armour').click();
			await settle(harness.pane);
			type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
			await settle(harness.pane);
			expect(await harness.raw()).not.toBe(before);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a rename', async () => {
			harness = await open();
			const before = await harness.raw();
			control(harness, 'edit-armour').click();
			await settle(harness.pane);
			type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
			await settle(harness.pane);
			expect(await harness.raw()).not.toBe(before);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		/*
		 * A zone re-key or removal carries into Brief zone in the same write
		 * (`docs/features/stat-block-brief-zone.md`, `types.ts` `keyReferences`),
		 * so one undo takes both back together.
		 */
		const briefed = (): Layout =>
			({
				name: 'Brief zone sheet',
				columns: 12,
				components: [
					{
						id: 'forms',
						type: 'stat-block',
						label: 'Wild Shape',
						position: { col: 1, row: 1, width: 6, height: 4 },
						fields: [{ key: 'Active', type: 'toggle' }],
						exclusive: 'Active',
						zones: [
							{ key: 'vitals' },
							{ key: 'scores', type: 'table', heading: 'Ability Scores', columns: [{ key: 'Str' }] },
						],
						briefZone: 'scores',
					},
				],
				triggers: [],
			}) as unknown as Layout;
		const forms = async () => (await harness.stored()).components[0] as unknown as Record<string, unknown>;

		it('undoes a zone re-key and the Brief zone it carried into, in one step', async () => {
			harness = await open(briefed());
			const before = await harness.raw();
			control(harness, 'edit-forms').click();
			await settle(harness.pane);
			type(control<HTMLInputElement>(harness, 'forms-zone-1-key'), 'abilities');
			await settle(harness.pane);
			expect(await forms()).toMatchObject({ briefZone: 'abilities', zones: [{ key: 'vitals' }, { key: 'abilities' }] });

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes removing the zone Brief zone names, and Brief zone with it, in one step', async () => {
			harness = await open(briefed());
			const before = await harness.raw();
			control(harness, 'edit-forms').click();
			await settle(harness.pane);
			control(harness, 'forms-zone-scores-remove').click();
			(document.body.querySelector('.modal-container .mod-warning') as HTMLButtonElement).click();
			await settle(harness.pane);
			const removed = await forms();
			expect(removed.zones).toEqual([{ key: 'vitals' }]);
			expect('briefZone' in removed).toBe(false);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('removes once when its Remove is confirmed twice in one task, as one step', async () => {
			// The confirmation's once-guard (`ui/confirm-modal.ts`,
			// `docs/features/placed-trigger-buttons.md`): the drop is a splice
			// at an index, so a second run would take the zone after it too.
			const three = briefed();
			const forms0 = three.components[0] as unknown as { zones: unknown[] };
			forms0.zones = [...forms0.zones, { key: 'notes' }];
			harness = await open(three);
			const before = await harness.raw();
			control(harness, 'edit-forms').click();
			await settle(harness.pane);
			control(harness, 'forms-zone-scores-remove').click();
			const remove = document.body.querySelector('.modal-container .mod-warning') as HTMLButtonElement;
			remove.click();
			remove.click();
			await settle(harness.pane);
			expect(document.body.querySelector('.modal-container')).toBeNull();
			expect((await forms()).zones).toEqual([{ key: 'vitals' }, { key: 'notes' }]);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes adding a component', async () => {
			harness = await open();
			const before = await harness.raw();
			pick(harness, 'track:0');
			pressAdd(harness);
			await settle(harness.pane);
			expect((await harness.stored()).components).toHaveLength(3);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes removing a component whose children move to the sheet', async () => {
			harness = await open(nested());
			const before = await harness.raw();
			removeRow(harness, 'defences');
			await settle(harness.pane);
			expect((await harness.stored()).components.map((c) => c.id)).toEqual([
				'hit_points',
				'armour',
			]);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a drag to release', async () => {
			harness = await open(schematic());
			const before = await harness.raw();
			sheetGrid(harness);
			const cell = control(harness, 'preview-left');
			pressDown(cell, at(1, 1));
			dragTo(cell, 4, 3);
			release(cell);
			await settle(harness.pane);
			expect(await harness.raw()).not.toBe(before);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a resize to release', async () => {
			harness = await open(schematic());
			const before = await harness.raw();
			control(harness, 'edit-left').click();
			await settle(harness.pane);
			sheetGrid(harness);
			const cell = control(harness, 'preview-left');
			const handle = cell.querySelector('.sheetsmith-preview-resize');
			if (!handle) throw new Error('no resize handle');
			pressDown(handle, { bubbles: true, ...at(2, 1) });
			dragTo(cell, 4, 2);
			release(cell);
			await settle(harness.pane);
			expect(await harness.raw()).not.toBe(before);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a whole debounced run of nudges as one step', async () => {
			harness = await open(schematic());
			const before = await harness.raw();
			pressKey(harness, 'right', 'ArrowRight');
			pressKey(harness, 'right', 'ArrowRight');
			pressKey(harness, 'right', 'ArrowDown');
			await settle(harness.pane);
			expect(await harness.raw()).not.toBe(before);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a list entry being added', async () => {
			harness = await open(twoLists());
			control(harness, 'edit-abilities').click();
			await settle(harness.pane);
			const before = await harness.raw();
			button(harness, 'Add entry').click();
			await settle(harness.pane);
			expect(
				(await harness.stored()).components.find((c) => c.id === 'abilities'),
			).toMatchObject({
				entries: [{ key: 'STR', name: 'Strength' }, { key: 'New entry' }],
			});

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a list entry being removed, which confirms nothing today', async () => {
			harness = await open(twoLists());
			control(harness, 'edit-abilities').click();
			await settle(harness.pane);
			const before = await harness.raw();

			control(harness, 'attr-abilities-STR-remove').click();
			await settle(harness.pane);
			expect(document.body.querySelector('.modal-container')).toBeNull();
			expect(
				(await harness.stored()).components.find((c) => c.id === 'abilities'),
			).toMatchObject({ entries: [] });

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a list reorder', async () => {
			harness = await open(twoLists());
			control(harness, 'edit-abilities').click();
			await settle(harness.pane);
			// A second entry to reorder the first one against.
			button(harness, 'Add entry').click();
			await settle(harness.pane);
			const before = await harness.raw();

			control(harness, 'attr-abilities-STR-handle').dispatchEvent(
				new KeyboardEvent('keydown', { key: 'ArrowDown' }),
			);
			await settle(harness.pane);
			expect(await harness.raw()).not.toBe(before);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a reset binding being added', async () => {
			harness = await open();
			control(harness, 'edit-hit_points').click();
			await settle(harness.pane);
			const before = await harness.raw();
			button(harness, 'Add reset').click();
			await settle(harness.pane);
			expect(await harness.raw()).not.toBe(before);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a reset binding being removed, which confirms nothing today', async () => {
			harness = await open();
			control(harness, 'edit-hit_points').click();
			await settle(harness.pane);
			button(harness, 'Add reset').click();
			await settle(harness.pane);
			const before = await harness.raw();

			const remove = harness.container.querySelector(
				'[aria-label="Remove this reset"]',
			);
			if (!remove) throw new Error('no remove-reset button');
			(remove as HTMLButtonElement).click();
			await settle(harness.pane);
			expect(document.body.querySelector('.modal-container')).toBeNull();
			expect(await harness.raw()).not.toBe(before);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});

		it('undoes a column-type change away from computed, which confirms nothing today', async () => {
			harness = await open(withComputedColumn());
			control(harness, 'edit-skills').click();
			await settle(harness.pane);
			const before = await harness.raw();

			choose(
				control<HTMLSelectElement>(harness, 'skills-col-total-type'),
				'number',
			);
			await settle(harness.pane);
			expect(document.body.querySelector('.modal-container')).toBeNull();
			expect(await harness.raw()).not.toBe(before);

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(before);
		});
	});

	describe('redo', () => {
		it('restores what undo took back, until the next author edit clears it', async () => {
			harness = await open();
			const original = await harness.raw();
			control(harness, 'edit-armour').click();
			await settle(harness.pane);
			type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
			await settle(harness.pane);
			const edited = await harness.raw();

			expect(await undo(harness)).toBe(true);
			expect(await harness.raw()).toBe(original);
			expect(await redo(harness)).toBe(true);
			expect(await harness.raw()).toBe(edited);

			// Undo again so there is something to lose, then make a fresh edit —
			// which is an author-triggered `persist()` at its default, and that
			// clears whatever redo could have replayed.
			expect(await undo(harness)).toBe(true);
			type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'CA');
			await settle(harness.pane);
			expect(await redo(harness)).toBe(false);
		});

		it('reports nothing to redo where nothing has been undone', async () => {
			harness = await open();
			expect(await redo(harness)).toBe(false);
		});
	});

	describe('scoped per open layout', () => {
		it('clears both stacks when the pane switches to a different layout', async () => {
			harness = await open();
			control(harness, 'edit-armour').click();
			await settle(harness.pane);
			type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
			await settle(harness.pane);

			await harness.app.vault.create(
				`${LAYOUT_FOLDER}/Second sheet.sheetsmith`,
				serialiseLayout({
					name: 'Second sheet',
					columns: 12,
					components: [],
					triggers: [],
				}),
			);
			await harness.redraw();

			choose(
				control<HTMLSelectElement>(harness, 'layout-picker'),
				`${LAYOUT_FOLDER}/Second sheet.sheetsmith`,
			);
			await settle(harness.pane);

			expect(await undo(harness)).toBe(false);
		});

		it('does not share a stack between two panes open on different layouts', async () => {
			const a = await open(fixture());
			const b = await open({
				name: 'Other sheet',
				columns: 12,
				components: [],
				triggers: [],
			});

			control(a, 'edit-armour').click();
			await settle(a.pane);
			type(control<HTMLInputElement>(a, 'cfg-armour-key'), 'AC');
			await settle(a.pane);

			expect(await undo(b)).toBe(false);
			expect(await undo(a)).toBe(true);
		});
	});

	describe('the stale-selection fallback', () => {
		it('falls back to the Layout row when undo removes what was selected', async () => {
			harness = await open();
			pick(harness, 'track:0');
			pressAdd(harness);
			await settle(harness.pane);
			// Opened for editing, per "appends the chosen type and opens it".
			expect(panelHeading(harness)).not.toBe('Layout');

			expect(await undo(harness)).toBe(true);
			expect(panelHeading(harness)).toBe('Layout');
		});

		it('falls back to the Layout row when redo removes what was selected', async () => {
			harness = await open();
			control(harness, 'edit-armour').click();
			await settle(harness.pane);
			removeRow(harness, 'armour');
			await settle(harness.pane);
			// Already the ordinary fallback `render` has always had: the
			// removal itself dropped the selection it held.
			expect(panelHeading(harness)).toBe('Layout');

			expect(await undo(harness)).toBe(true);
			// Armour is back. Select it again before replaying the removal,
			// so redo is the thing that makes the selection stale rather than
			// it having been stale all along.
			control(harness, 'edit-armour').click();
			await settle(harness.pane);
			expect(panelHeading(harness)).toBe('Armour class');

			expect(await redo(harness)).toBe(true);
			expect(panelHeading(harness)).toBe('Layout');
		});
	});
});

/*
 * Formula name suggestions (`docs/features/formula-name-suggestions.md`).
 *
 * The wiring half: which inputs are bound, what each one offers, and that a
 * rebuild of the pane takes any open list down with it. What a candidate list
 * holds is `formula/vocabulary.test.ts`, and how one input behaves is
 * `formula-suggest.test.ts`; here the claim is that every field the design names
 * is actually one of them.
 */
describe('formula fields suggest the names the layout publishes', () => {
	/** A layout holding one of every field the design's §1 table names. */
	function suggestFixture(): Layout {
		return {
			name: 'Suggest sheet',
			columns: 12,
			components: [
				{
					id: 'armour_class',
					type: 'card',
					label: 'Armour class',
					derived: '10',
					effective: 'value',
					position: { col: 1, row: 1, width: 2, height: 1 },
				} as unknown as ComponentConfig,
				{
					id: 'abilities',
					type: 'card-set',
					label: 'Abilities',
					derived: 'mod(value)',
					effective: 'value',
					entries: [{ key: 'STR', name: 'Strength' }],
					position: { col: 3, row: 1, width: 4, height: 1 },
				} as unknown as ComponentConfig,
				{
					id: 'hit_points',
					type: 'pool',
					label: 'Hit points',
					max: 'level',
					reset: [{ trigger: 'Long rest', action: 'formula', to: 'level' }],
					position: { col: 7, row: 1, width: 3, height: 1 },
				} as unknown as ComponentConfig,
				{
					id: 'identity',
					type: 'passport',
					label: 'Identity',
					nameKey: '',
					fields: [{ key: 'Race', name: 'Ancestry' }],
					position: { col: 1, row: 5, width: 6, height: 2 },
					// `nameKey` commits through `config-panel.ts`'s own text-field
					// branch and declares `whenBlank: 'name'`, so naming it for the
					// first time is a migration off that default — Card's case on a
					// second component. `fields` reaches the shared entries editor.
				} as ComponentConfig,
				{
					id: 'gear',
					type: 'table',
					label: 'Gear',
					rowHeader: 'Item',
					columns: [{ key: 'Qty', type: 'number' }],
					position: { col: 7, row: 5, width: 6, height: 2 },
					// Out of scope end to end: a column key is a markdown-table
					// header, not a fence entry, so renaming it must migrate
					// nothing and say nothing.
				} as ComponentConfig,
				{
					id: 'slots',
					type: 'track',
					label: 'Spell slots',
					rows: [{ key: 'L1', name: '1st', count: '2' }],
					position: { col: 10, row: 1, width: 3, height: 1 },
				} as unknown as ComponentConfig,
				{
					id: 'inventory',
					type: 'table',
					label: 'Inventory',
					rows: [{ label: 'Sword', values: { ability: 'abilities.STR' } }],
					columns: [
						{ key: 'Weight', type: 'number', total: true },
						{ key: 'Total', type: 'computed', formula: 'Weight' },
					],
					position: { col: 1, row: 2, width: 6, height: 2 },
				} as unknown as ComponentConfig,
				{
					id: 'traits',
					type: 'record-set',
					label: 'Traits',
					fields: [
						{ key: 'uses', type: 'number' },
						{ key: 'left', type: 'computed', formula: 'uses' },
					],
					position: { col: 7, row: 2, width: 6, height: 2 },
				} as unknown as ComponentConfig,
			],
			functions: ['mod(score) = floor((score - 10) / 2)'],
			triggers: ['Long rest'],
		};
	}

	/** Open a component's form and let the panel draw. */
	async function form(harness: Harness, id: string): Promise<void> {
		control(harness, `edit-${id}`).click();
		await tick();
	}

	/**
	 * Type into a field, without committing.
	 *
	 * Focused first, because the app gates every query on
	 * `textInputEl.isActiveElement()`: an unfocused field is a path Obsidian
	 * refuses outright, so a case driving one would prove nothing about the pane.
	 */
	function typing(input: HTMLInputElement, text: string): void {
		input.focus();
		input.value = text;
		input.setSelectionRange(text.length, text.length);
		input.dispatchEvent(new Event('input'));
	}

	function popupNames(): string[] {
		return Array.from(
			document.body.querySelectorAll('.suggestion-container .suggestion-item code'),
		).map((code) => code.textContent ?? '');
	}

	it('binds every formula field the design names', async () => {
		const harness = await open(suggestFixture());
		// Component id, then the token of each of its formula fields.
		const bound: [string, string[]][] = [
			['armour_class', ['cfg-armour_class-derived', 'cfg-armour_class-effective']],
			['abilities', ['cfg-abilities-derived', 'cfg-abilities-effective']],
			// The pool's own maximum, and the expression its reset restores.
			['hit_points', ['cfg-hit_points-max', 'reset-to-hit_points-0']],
			// The track's own **Segments** field on the panel, and a row's own
			// count in the entry list — two of the six §1 names, and the only
			// component that draws one of each.
			['slots', ['cfg-slots-count', 'attr-slots-L1-count']],
			// A computed column's formula, and a row value cell beside it.
			['inventory', ['inventory-col-Total-formula', 'inventory-row-0-ability']],
			// A record field is a `columns`-kind list, so it is the same cell.
			['traits', ['traits-col-left-formula']],
		];
		for (const [id, tokens] of bound) {
			await form(harness, id);
			for (const token of tokens) {
				expect(
					control(harness, token).getAttribute('aria-autocomplete'),
					token,
				).toBe('list');
			}
		}
	});

	it('leaves a field that holds no expression unbound', async () => {
		const harness = await open(suggestFixture());
		await form(harness, 'armour_class');
		// The label is a name in the note, not a name in the language.
		expect(
			control(harness, 'label-armour_class').getAttribute('aria-autocomplete'),
		).toBeNull();
	});

	it('offers a table its own column keys on a computed cell', async () => {
		const harness = await open(suggestFixture());
		await form(harness, 'inventory');
		typing(control<HTMLInputElement>(harness, 'inventory-col-Total-formula'), 'W');
		expect(popupNames()[0]).toBe('Weight');
	});

	it('withholds the computed column whose value the cell is', async () => {
		// A self-reference: `table.ts`'s `rowScope` resolves a computed column
		// against the stored layer alone, so completing `Total` here would write
		// a formula that cannot resolve.
		const harness = await open(suggestFixture());
		await form(harness, 'inventory');
		typing(control<HTMLInputElement>(harness, 'inventory-col-Total-formula'), 'T');
		expect(popupNames()).not.toContain('Total');
	});

	it('offers no other component column keys on a field of the sheet', async () => {
		const harness = await open(suggestFixture());
		await form(harness, 'hit_points');
		typing(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), 'W');
		expect(popupNames()).not.toContain('Weight');
		// Not a vacuous pass: a popup that never opened contains nothing at all,
		// which is the same assertion for the wrong reason.
		typing(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), 'abil');
		expect(popupNames()).toEqual(['abilities']);
	});

	it('takes an open list down with the render that replaces its field', async () => {
		// An input removed while its popup is open fires no `blur`, so a redraw
		// driven from the keyboard would otherwise orphan the list.
		const harness = await open(suggestFixture());
		await form(harness, 'armour_class');
		typing(control<HTMLInputElement>(harness, 'cfg-armour_class-derived'), 'abil');
		expect(popupNames()).toEqual(['abilities']);
		await harness.redraw();
		expect(document.body.querySelector('.suggestion-container')).toBeNull();
	});
});

/*
 * The vault-wide rename migration (`docs/features/component-rename-
 * migration.md`), reached the way it ships: a Label field's commit and a
 * Card set entry's commit, both through this pane's own controls, both
 * landing on a real character note in the same `App`.
 *
 * `parse/character.test.ts`, `parse/fenced.test.ts` and
 * `component-rename-migration.test.ts` already hold the not-present,
 * collision and byte-identical cases for the two `parse/` primitives and the
 * vault scan around them. What is worth asserting here is what only this
 * seam owns: that the editor's own commit — a blur on a rendered field —
 * actually reaches `persist()` with a rename intent and the migration runs
 * after the layout file's own write, on a note this test can read back.
 */
describe('the component rename migration', () => {
	/** `fixture()` plus a Card set whose entries address a fence key. */
	function renameFixture(): Layout {
		return {
			name: 'Test sheet',
			columns: 12,
			components: [
				{
					id: 'armour',
					type: 'card',
					label: 'Armour class',
					position: { col: 1, row: 1, width: 2, height: 1 },
				},
				{
					id: 'hit_points',
					type: 'pool',
					label: 'Hit points',
					position: { col: 3, row: 1, width: 4, height: 1 },
				},
				{
					id: 'abilities',
					type: 'card-set',
					label: 'Abilities',
					entries: [{ key: 'DEX', name: 'Dexterity' }],
					position: { col: 1, row: 2, width: 12, height: 1 },
					// `entries` is a Card set's own config, not a member of the
					// shared `ComponentConfig` every fixture in this file is typed
					// against — the same assertion `furnished()` writes for the
					// identical literal.
				} as ComponentConfig,
				{
					id: 'spells',
					type: 'record-set',
					label: 'Spells',
					recordName: 'Spell',
					fields: [{ key: 'Level', type: 'number' }],
					position: { col: 1, row: 3, width: 6, height: 2 },
					// A Record set's `fields` is the shared *columns* editor, so its
					// key commits through a different function from the entries
					// editor above — and it is the one component whose section holds
					// one fence per record, which is the only `perRecord` intent
					// this feature builds.
				} as ComponentConfig,
				{
					id: 'identity',
					type: 'passport',
					label: 'Identity',
					nameKey: '',
					fields: [{ key: 'Race', name: 'Ancestry' }],
					position: { col: 1, row: 5, width: 6, height: 2 },
					// `nameKey` commits through `config-panel.ts`'s own text-field
					// branch and declares `whenBlank: 'name'`, so naming it for the
					// first time is a migration off that default — Card's case on a
					// second component. `fields` reaches the shared entries editor.
				} as ComponentConfig,
				{
					id: 'gear',
					type: 'table',
					label: 'Gear',
					rowHeader: 'Item',
					columns: [{ key: 'Qty', type: 'number' }],
					position: { col: 7, row: 5, width: 6, height: 2 },
					// Out of scope end to end: a column key is a markdown-table
					// header, not a fence entry, so renaming it must migrate
					// nothing and say nothing.
				} as ComponentConfig,
				{
					id: 'slots',
					type: 'track',
					label: 'Spell slots',
					rows: [{ key: 'L1', name: 'First' }],
					position: { col: 7, row: 3, width: 6, height: 2 },
					// Track's `rows` reaches the shared entries editor under its own
					// `track-rows` kind, which is a third route into the same
					// migration and the one with no commit-path case of its own.
				} as ComponentConfig,
			],
			functions: ['mod(score) = floor((score - 10) / 2)'],
			triggers: ['Long rest'],
		};
	}

	const CHARACTER =
		'---\nsheet-layout: Test sheet\n---\n\n## Armour class\n```sheet\nvalue: 14\n```\n\n## Abilities\n```sheet\nDEX: 16\n```\n\n## Spells\n\n### Fireball\n```sheet\nLevel: 3\n```\n\n### Shield\n```sheet\nLevel: 1\n```\n\n## Spell slots\n```sheet\nL1: 2\n```\n\n## Identity\n```sheet\nname: Aramil\nRace: Elf\n```\n\n## Gear\n\n| Item | Qty |\n|---|---|\n| Rope | 1 |\n';

	beforeEach(async () => {
		harness = await open(renameFixture());
		Notice.messages = [];
	});

	it('migrates a renamed label into every character note for this layout, and reports it', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);
		// A note for a different layout, correctly left alone.
		await harness.app.vault.create(
			'Thora.md',
			'---\nsheet-layout: Other sheet\n---\n\n## Armour class\n```sheet\nvalue: 9\n```\n',
		);

		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER.replace('## Armour class', '## Defence'),
		);
		expect(
			await harness.app.vault.read(harness.app.vault.getFileByPath('Thora.md')!),
		).toBe('---\nsheet-layout: Other sheet\n---\n\n## Armour class\n```sheet\nvalue: 9\n```\n');
		expect(Notice.messages).toEqual([
			'Renamed "Armour class" to "Defence" in 1 character note.',
		]);
	});

	/*
	 * The rename-refusal gate (`editor/rename-refusal.ts`) at its two list
	 * callers, a column key and an entry key, while the pane holds a layout it
	 * could not write: the key goes back, the field says why, and no note is
	 * scanned (`docs/features/unsaveable-layout.md` §2).
	 */
	for (const [id, token, stored] of [
		['spells', 'spells-col-0-key', 'Level'],
		['abilities', 'attr-abilities-0-key', 'DEX'],
	] as const) {
		it(`refuses a renamed key at "${token}" while the layout is not saved`, async () => {
			await harness.app.vault.create('Aramil.md', CHARACTER);
			control(harness, `edit-${SHEET_DESTINATION}`).click();
			await settle(harness.pane);
			refuseWrites(harness);
			// Into the state through an edit that renames nothing.
			type(control<HTMLInputElement>(harness, 'layout-columns'), '10');
			await settle(harness.pane);
			expect(harness.container.querySelector('.sheetsmith-editor-unsaved')).not.toBeNull();
			const scans = vi.spyOn(harness.app.vault, 'process');

			control(harness, `edit-${id}`).click();
			await settle(harness.pane);
			const key = control<HTMLInputElement>(harness, token);
			expect(key.value).toBe(stored);
			type(key, 'Renamed');
			await settle(harness.pane);

			expect(key.value).toBe(stored);
			expect(key.parentElement?.querySelector('.sheetsmith-field-error')?.textContent).toBe(
				'Not renamed, because this layout is not saved yet and its character notes cannot be migrated until this layout saves.',
			);
			expect(scans).not.toHaveBeenCalled();
			expect(
				await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!),
			).toBe(CHARACTER);
		});
	}

	it('migrates a renamed entry key inside a Card set’s own fence, and reports it', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);

		control(harness, 'edit-abilities').click();
		await settle(harness.pane);
		type(
			control<HTMLInputElement>(harness, 'attr-abilities-0-key'),
			'Dexterity',
		);
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER.replace('DEX: 16', 'Dexterity: 16'),
		);
		expect(Notice.messages).toEqual([
			'Renamed "DEX" to "Dexterity" in 1 character note.',
		]);
	});

	/*
	 * The two remaining routes into the migration, each driven through the
	 * control that ships rather than through the module.
	 *
	 * `component-rename-migration.test.ts` covers both shapes at the module
	 * level, so what these add is the half only this seam owns: that the
	 * *editor's* own commit reaches `persist()` with the right intent from these
	 * two fields too. They were the last two of the feature's key surfaces with
	 * no case at this level, and the spec review counted that as a criterion met
	 * in a weaker form than it is written.
	 */
	it('migrates a renamed Record set field key in every record of every note', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);

		control(harness, 'edit-spells').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'spells-col-0-key'), 'Spell level');
		await settle(harness.pane);

		// Both records, which is what makes this component's intent its own:
		// one section holding one fence per `### ` record.
		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER.split('Level: 3').join('Spell level: 3').split('Level: 1').join('Spell level: 1'),
		);
		expect(Notice.messages).toEqual([
			'Renamed "Level" to "Spell level" in 1 character note.',
		]);
	});

	it('migrates a renamed Track row key, which reaches the same migration', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);

		control(harness, 'edit-slots').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'attr-slots-0-key'), 'Level 1');
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER.replace('L1: 2', 'Level 1: 2'),
		);
		expect(Notice.messages).toEqual([
			'Renamed "L1" to "Level 1" in 1 character note.',
		]);
	});

	/*
	 * The last two key surfaces with no case at this level, both on Passport, and
	 * both pre-specified by the spec review rather than chosen here.
	 */
	it('migrates a Passport name key named for the first time, off its default', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);

		control(harness, 'edit-identity').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'cfg-identity-nameKey'), 'Character');
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER.replace('name: Aramil', 'Character: Aramil'),
		);
		expect(Notice.messages).toEqual([
			'Renamed "name" to "Character" in 1 character note.',
		]);
	});

	it('migrates a renamed Passport field key through the shared entries editor', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);

		control(harness, 'edit-identity').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'attr-identity-0-key'), 'Ancestry');
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER.replace('Race: Elf', 'Ancestry: Elf'),
		);
		expect(Notice.messages).toEqual([
			'Renamed "Race" to "Ancestry" in 1 character note.',
		]);
	});

	it('migrates nothing when a Table column’s key is renamed', async () => {
		// Criterion 6 asked for this directly rather than by absence of a hook: a
		// column key is a markdown-table header, so the fence primitive has
		// nothing to operate on and the whole feature must pass it over.
		await harness.app.vault.create('Aramil.md', CHARACTER);

		control(harness, 'edit-gear').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'gear-col-0-key'), 'Count');
		await settle(harness.pane);

		// Vacuity guard: the rename did land in the layout, so a green below is
		// not a commit that never happened.
		expect(await harness.raw()).toContain('Count');
		expect(Notice.messages).toEqual([]);
		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER,
		);
	});

	it('touches no note, and says nothing, when the layout write rejects', async () => {
		/*
		 * Criterion 9's own words: "a layout write that fails leaves every
		 * character note untouched and triggers no migration attempt". A write
		 * that *rejects* rather than one that hangs, which is the difference
		 * between proving the guard and proving only that nothing happened yet.
		 */
		await harness.app.vault.create('Aramil.md', CHARACTER);
		const scans = vi.spyOn(harness.app.vault, 'process');
		vi.spyOn(harness.app.vault, 'modify').mockRejectedValue(
			new Error('disk full'),
		);

		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);

		// No candidate was even opened, and the author is told the layout did not
		// save rather than being told nothing at all — which is what writing this
		// case found: the write was unwrapped, so the rejection reached no one
		// and surfaced as an unhandled rejection in the run.
		expect(scans).not.toHaveBeenCalled();
		expect(Notice.messages).toEqual([
			'Sheetsmith could not save this layout: disk full',
		]);
		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER,
		);
	});

	it('fires no Notice, and touches no note, where nothing matches', async () => {
		await harness.app.vault.create(
			'Aramil.md',
			'---\nsheet-layout: Other sheet\n---\n\n## Armour class\n```sheet\nvalue: 9\n```\n',
		);
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);

		expect(Notice.messages).toEqual([]);
		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			'---\nsheet-layout: Other sheet\n---\n\n## Armour class\n```sheet\nvalue: 9\n```\n',
		);
	});

	/*
	 * A Card that never set a key stores under the component's own default,
	 * `value`, so naming the key for the first time is a rename off that
	 * default and not the arrival of a name from nowhere. The same in reverse:
	 * clearing the field puts the note back on `value`.
	 *
	 * `renameFixture()`'s `armour` card declares no `key`, and `CHARACTER`
	 * holds `value: 14` under it, which is the state every character on a
	 * freshly drafted layout is in.
	 */
	it('migrates off a key’s own default when the field is named for the first time', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);

		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER.replace('value: 14', 'AC: 14'),
		);
		expect(Notice.messages).toEqual([
			'Renamed "value" to "AC" in 1 character note.',
		]);
	});

	it('migrates back onto the default when the key field is cleared', async () => {
		await harness.app.vault.create(
			'Aramil.md',
			CHARACTER.replace('value: 14', 'AC: 14'),
		);
		// The layout has to be holding the explicit key for clearing it to be a
		// rename, so this commits one and then clears it.
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
		await settle(harness.pane);
		Notice.messages = [];

		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), '');
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER,
		);
		expect(Notice.messages).toEqual([
			'Renamed "AC" to "value" in 1 character note.',
		]);
	});

	/*
	 * A key holding a colon cannot be stored: the fence splits a line at the
	 * first one, so `Armor: class: 14` reads back as `Armor` holding
	 * `class: 14` and nothing can ever find `Armor: class` again. Before the
	 * migration existed that was a config error on one component with every
	 * note untouched; with it, a committed key is written into every character
	 * note, so the commit is where it has to be refused.
	 */
	it('refuses a colon in a Card’s key, writing no note and no layout', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		const input = control<HTMLInputElement>(harness, 'cfg-armour-key');
		type(input, 'Armor: class');
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER,
		);
		expect(Notice.messages).toEqual([]);
		expect(await harness.raw()).not.toContain('Armor: class');
		expect(
			input.parentElement?.querySelector('.sheetsmith-field-error')
				?.textContent,
		).toBe(
			'A key cannot contain a colon or a line break, because the sheet block separates key from value with a colon, so this one was left empty.',
		);
	});

	it('refuses a colon in a Card set entry’s key the same way', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);
		control(harness, 'edit-abilities').click();
		await settle(harness.pane);
		const input = control<HTMLInputElement>(harness, 'attr-abilities-0-key');
		type(input, 'DEX: mod');
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER,
		);
		expect(Notice.messages).toEqual([]);
		expect(await harness.raw()).not.toContain('DEX: mod');
	});

	/*
	 * The owner's own sequence, which shipped broken: a character note living
	 * beside the folder new characters are written to.
	 *
	 * `characterFolder` is a *creation destination* — "New characters are
	 * written here" — and the migration used to narrow its vault scan by it.
	 * On a vault whose characters sit in `Characters/` while the setting names
	 * `Characters/new`, every one of them was invisible: the rename reported
	 * nothing, wrote nothing, and the note then rendered empty under a heading
	 * the layout no longer named. Driven through the pane rather than the
	 * module, because the editor's call site is what passed the folder.
	 */
	it('migrates a note beside the folder new characters are written to', async () => {
		harness.plugin.settings.characterFolder = 'Characters/new';
		await harness.app.vault.createFolder('Characters');
		await harness.app.vault.create('Characters/Aramil.md', CHARACTER);

		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Armor Classs');
		await settle(harness.pane);

		expect(
			await harness.app.vault.read(
				harness.app.vault.getFileByPath('Characters/Aramil.md')!,
			),
		).toBe(CHARACTER.replace('## Armour class', '## Armor Classs'));
		expect(Notice.messages).toEqual([
			'Renamed "Armour class" to "Armor Classs" in 1 character note.',
		]);
	});

	it('writes the layout before it touches a single character note', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);
		const order: string[] = [];
		vi.spyOn(harness.app.vault, 'modify').mockImplementation(() => {
			order.push('layout');
			return Promise.resolve();
		});
		const process = harness.app.vault.process.bind(harness.app.vault);
		vi.spyOn(harness.app.vault, 'process').mockImplementation((file, fn) => {
			order.push('note');
			return process(file, fn);
		});

		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);

		// The first two writes, in order: the layout file, then the note. The
		// redraw the commit triggers persists the layout again afterwards,
		// carrying no rename of its own, which is why this reads the head of
		// the sequence rather than the whole of it.
		expect(order.slice(0, 2)).toEqual(['layout', 'note']);
	});

	it('touches no note while the layout write has not resolved', async () => {
		await harness.app.vault.create('Aramil.md', CHARACTER);
		// A layout write that never resolves stands in for one that fails: both
		// leave the `await` in `persist` unfinished, which is the whole of what
		// keeps the migration from running. Its own `modify` is bypassed, so
		// the layout file below is deliberately still the old spelling too.
		vi.spyOn(harness.app.vault, 'modify').mockImplementation(
			() => new Promise<void>(() => undefined),
		);
		const spy = vi.spyOn(harness.app.vault, 'process');

		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);

		expect(spy).not.toHaveBeenCalled();
		expect(Notice.messages).toEqual([]);
		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			CHARACTER,
		);
	});

	/*
	 * Roster's three `key`-shaped fields, one in scope and two out. Its
	 * `stats[].key` names a fence entry and migrates; `columns[].key` is a
	 * markdown-table header and `rows[].key` is a formula-facing publish name,
	 * and neither addresses anything a character note stores under that name.
	 *
	 * The note below baits both. Its fence holds entries spelled exactly like
	 * the column key and exactly like the row's publish key — which is not how
	 * a Roster stores either — so a careless wiring pass reaching those two
	 * fields, both also called `key` and both on the same component as a field
	 * that does migrate, would rename one of those entries and fire a Notice.
	 * That is what the feature doc asks be verified directly rather than
	 * inferred from the absence of a hook.
	 */
	function rosterFixture(): Layout {
		return {
			name: 'Test sheet',
			columns: 12,
			components: [
				{
					id: 'skills',
					type: 'roster',
					label: 'Skills',
					rowHeader: 'Skill',
					stats: [{ key: 'STR', name: 'Strength' }],
					rows: [{ label: 'Athletics', stat: 'STR', key: 'athletics' }],
					columns: [
						{
							key: 'Training',
							type: 'computed',
							formula: 'stat',
							publish: true,
						},
					],
					position: { col: 1, row: 1, width: 12, height: 2 },
				} as unknown as ComponentConfig,
			],
			functions: [],
			triggers: [],
		};
	}

	const ROSTER_CHARACTER = [
		'---',
		'sheet-layout: Test sheet',
		'---',
		'',
		'## Skills',
		'```sheet',
		'STR: 16',
		'Training: 1',
		'athletics: 2',
		'```',
		'',
		'| Skill | Training |',
		'|---|---|',
		'| Athletics | 1 |',
		'',
	].join('\n');

	it('migrates a Roster stat’s key, which is the one of its three that a note stores', async () => {
		harness = await open(rosterFixture());
		Notice.messages = [];
		await harness.app.vault.create('Aramil.md', ROSTER_CHARACTER);

		control(harness, 'edit-skills').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'attr-skills-0-key'), 'Strength');
		await settle(harness.pane);

		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			ROSTER_CHARACTER.replace('STR: 16', 'Strength: 16'),
		);
		expect(Notice.messages).toEqual([
			'Renamed "STR" to "Strength" in 1 character note.',
		]);
	});

	it('migrates nothing when a Roster column’s key is renamed', async () => {
		harness = await open(rosterFixture());
		Notice.messages = [];
		await harness.app.vault.create('Aramil.md', ROSTER_CHARACTER);

		control(harness, 'edit-skills').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'skills-col-0-key'), 'Practice');
		await settle(harness.pane);

		// Vacuity guard: the rename itself did land in the layout, so this is
		// not passing because the commit never happened.
		expect(await harness.raw()).toContain('Practice');
		expect(Notice.messages).toEqual([]);
		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			ROSTER_CHARACTER,
		);
	});

	it('migrates nothing when a Roster row’s publish key is renamed', async () => {
		harness = await open(rosterFixture());
		Notice.messages = [];
		await harness.app.vault.create('Aramil.md', ROSTER_CHARACTER);

		control(harness, 'edit-skills').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'skills-row-0-key'), 'acrobatics');
		await settle(harness.pane);

		expect(await harness.raw()).toContain('acrobatics');
		expect(Notice.messages).toEqual([]);
		expect(await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!)).toBe(
			ROSTER_CHARACTER,
		);
	});
});

/*
 * The Layout panel's promoted fields (SPEC §9), at the seam only the pane has.
 *
 * **What is here is what needs the pane.** The field's own cases — the picker's
 * options, the two error surfaces, the empty state, the count, the confirmation
 * and the two write rules — are `promoted-fields-field.test.ts`'s, under
 * `docs/PATTERNS.md` §10's rule about a module with its own entry point and its
 * own reportable output. What stays is that the panel draws the field at all,
 * that a *real* layout's published set reaches the picker, and that an edit
 * reaches the file on disk.
 */
describe('a layout with promoted fields', () => {
	let harness: Harness;

	/**
	 * An armour class and a pool, with whatever the case lists.
	 *
	 * **`promoting` beside `modifying` above**, which is what keeps the
	 * inflection unambiguous in this file: that one builds a layout with modifier
	 * definitions, this one a layout with promoted fields, and the two senses of
	 * the word have a helper each rather than sharing a name. The spec's rule
	 * forbids the bare `promote`, `promoted`, `promotion` and `promoteFlow`;
	 * neither of these is one.
	 */
	function promoting(promotedFields?: readonly unknown[]): Layout {
		return {
			name: 'Promoting sheet',
			columns: 12,
			components: [
				{
					id: 'armour_class',
					type: 'card',
					label: 'Armour class',
					position: { col: 1, row: 1, width: 2, height: 1 },
				} as ComponentConfig,
				{
					id: 'hp',
					type: 'pool',
					label: 'Hit points',
					position: { col: 3, row: 1, width: 2, height: 1 },
					max: '10',
				} as unknown as ComponentConfig,
			],
			// Absent rather than empty where a case promotes nothing, which is
			// what a layout that never wanted the key actually holds — and what
			// the sheet's own pass is gated on.
			...(promotedFields ? { promotedFields } : {}),
		} as unknown as Layout;
	}

	async function openLayoutPanel(layout: Layout) {
		harness = await open(layout);
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
	}

	const said = (): string =>
		harness.container.querySelector('.sheetsmith-editor-panel')?.textContent ??
		'';

	it('draws the list in the Layout panel, after the modifiers', async () => {
		// Last because it reads *from* everything above it: a promoted value may
		// be a formula calling the library and a number a modifier changed.
		await openLayoutPanel(promoting([{ name: 'armour_class', property: 'ac' }]));
		expect(said()).toContain('Promoted fields');
		expect(said().indexOf('Modifiers')).toBeLessThan(
			said().indexOf('Promoted fields'),
		);
		expect(has(harness, 'promoted-field-0-value')).toBe(true);
	});

	it('offers a real layout’s published names to the Value picker', async () => {
		/*
		 * Through the same assembly the sheet's own write reads, which is what
		 * stops the picker offering a name no render could resolve — and what
		 * `promotableNames` exists for: every published name plus the suffix
		 * forms each one answers to.
		 */
		await openLayoutPanel(promoting([{ name: 'armour_class', property: 'ac' }]));
		const picker = control<HTMLSelectElement>(harness, 'promoted-field-0-value');
		expect(Array.from(picker.options).map((one) => one.value)).toEqual([
			'',
			'armour_class',
			'armour_class.value',
			'hp',
			'hp.value',
			'hp.max',
			'hp.max.value',
		]);
		expect(picker.value).toBe('armour_class');
	});

	it('writes a chosen value and a typed property to the file', async () => {
		await openLayoutPanel(promoting([{}]));
		choose(control<HTMLSelectElement>(harness, 'promoted-field-0-value'), 'hp.max');
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'promoted-field-0-property'), 'hp_max');
		await settle(harness.pane);
		expect((await harness.stored()).promotedFields).toEqual([
			{ name: 'hp.max', property: 'hp_max' },
		]);
	});

	it('does not write the key into a layout that was only opened', async () => {
		// The off-by-default promise reaching the file: a pane that merely drew
		// the field must not make every character note's render read frontmatter.
		await openLayoutPanel(promoting());
		expect('promotedFields' in (await harness.stored())).toBe(false);
	});

	it('keeps an inline refusal across the rebuild a commit causes', async () => {
		// The pane's own errors map is what carries it, which is the half no
		// field-level case can drive.
		await openLayoutPanel(promoting([{ name: 'armour_class', property: 'ac' }]));
		type(control<HTMLInputElement>(harness, 'promoted-field-0-property'), 'sheet-layout');
		await settle(harness.pane);
		expect(said()).toContain("is this plugin's own property");
		expect((await harness.stored()).promotedFields).toEqual([
			{ name: 'armour_class', property: 'ac' },
		]);
	});
});

describe('copying and pasting a component from the tree', () => {
	/** What the fake clipboard was handed, in order. */
	let written: string[];
	/** What `readText` does: resolve with this, reject, or not exist at all. */
	let reading: { text: string } | 'reject' | 'absent';
	/** How many times `readText` was asked, for the claim that a menu makes no read. */
	let reads: number;
	let refuseWrite: boolean;

	/**
	 * A clipboard the test owns, shadowing happy-dom's prototype getter; the
	 * pane reads it off its own window, which under happy-dom is this one.
	 */
	beforeEach(() => {
		written = [];
		reading = 'absent';
		reads = 0;
		refuseWrite = false;
		const clipboard: Record<string, unknown> = {
			writeText: async (text: string): Promise<void> => {
				if (refuseWrite) throw new Error('The user said no.');
				written.push(text);
			},
		};
		Object.defineProperty(clipboard, 'readText', {
			enumerable: true,
			get: () =>
				reading === 'absent'
					? undefined
					: async (): Promise<string> => {
							reads++;
							if (reading === 'reject') throw new Error('Not allowed.');
							return (reading as { text: string }).text;
						},
		});
		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
		Notice.messages = [];
		Notice.instances = [];
		for (const el of Array.from(document.body.querySelectorAll('.modal-container'))) {
			el.remove();
		}
	});

	afterEach(() => {
		delete (navigator as unknown as { clipboard?: unknown }).clipboard;
	});


	/** Let a clipboard read, the paste it feeds and the write it makes settle. */
	async function landed(from: Harness): Promise<void> {
		await tick();
		await settle(from.pane);
		await tick();
	}

	/** The refusal line under a tree row, or null. */
	function refusal(from: Harness, id: string): string | null {
		return treeRow(from, `edit-${id}`).querySelector('.sheetsmith-field-error')?.textContent ?? null;
	}

	/** Copy a row from its menu, and hand back what the clipboard now holds. */
	async function copyRow(from: Harness, id: string): Promise<string> {
		pressMenu(from, id, 'Copy');
		await tick();
		const text = written.at(-1);
		if (text === undefined) throw new Error('nothing was copied');
		return text;
	}

	/** A `copy` or `paste` event on the document, as Mod+C and Mod+V send one. */
	function clipboardEvent(type: 'copy' | 'paste', text?: string): Event {
		const event = new Event(type, { bubbles: true, cancelable: true });
		Object.defineProperty(event, 'clipboardData', {
			value: { getData: (kind: string) => (kind === 'text/plain' ? (text ?? '') : '') },
		});
		document.body.dispatchEvent(event);
		return event;
	}

	/** A layout with a group of two cards, one reading the other. */
	function sheet(): Layout {
		return {
			name: 'Paste sheet',
			columns: 12,
			components: [
				{
					id: 'level',
					type: 'card',
					label: 'Level',
					position: { col: 1, row: 1, width: 2, height: 1 },
				},
				{
					id: 'defences',
					type: 'group',
					label: 'Defences',
					position: { col: 3, row: 1, width: 6, height: 2 },
					children: [
						{
							id: 'armour',
							type: 'card',
							label: 'Armour class',
							position: { col: 1, row: 1, width: 3, height: 1 },
							derived: '10 + level',
						},
						{
							id: 'ward',
							type: 'card',
							label: 'Ward',
							position: { col: 4, row: 1, width: 3, height: 1 },
							derived: 'armour + 1',
						},
					],
				},
				{
					id: 'abilities',
					type: 'card-set',
					label: 'Abilities',
					position: { col: 1, row: 3, width: 6, height: 1 },
					entries: [{ key: 'STR' }, { key: 'DEX' }],
				},
				{
					id: 'saves',
					type: 'card-set',
					label: 'Saves',
					position: { col: 7, row: 3, width: 6, height: 1 },
					entries: [{ key: 'STR' }, { key: 'DEX' }, { key: 'CON' }],
				},
				{
					id: 'hit_points',
					type: 'pool',
					label: 'Hit points',
					position: { col: 1, row: 4, width: 4, height: 1 },
					max: '10',
				},
			] as unknown as Layout['components'],
			triggers: ['Long rest'],
		};
	}

	it('offers the three items, never disabled, and opening the menu reads nothing', async () => {
		harness = await open(sheet());
		reading = { text: 'anything' };
		openRowMenu(harness, 'level');
		for (const title of ['Copy', 'Paste', 'Paste configuration']) {
			expect(menuItem(title).classList.contains('is-disabled'), title).toBe(false);
		}
		expect(reads).toBe(0);
	});

	it('copies the wrapper, names the component, and says nothing about the vault or the folder', async () => {
		harness = await open(sheet());
		const text = await copyRow(harness, 'defences');
		const wrapper = JSON.parse(text) as Record<string, unknown>;
		expect(wrapper.sheetsmith).toBe('component');
		expect(wrapper.version).toBe(1);
		expect(wrapper.from).toEqual({
			layout: 'Paste sheet',
			fingerprint: layoutFingerprint('Test vault', `${LAYOUT_FOLDER}/Paste sheet.sheetsmith`),
		});
		expect((wrapper.component as ComponentConfig).children).toHaveLength(2);
		expect(wrapper.context).toEqual({ functions: {}, definitions: [] });
		expect(Notice.messages).toEqual(['Copied "Defences" to the clipboard.']);
		expect(text).not.toContain('Test vault');
		expect(text).not.toContain(LAYOUT_FOLDER);
	});

	it('says so when the clipboard refuses a copy, and writes nothing to the layout', async () => {
		harness = await open(sheet());
		refuseWrite = true;
		const wrote = writes(harness);
		pressMenu(harness, 'level', 'Copy');
		await landed(harness);
		expect(Notice.messages).toEqual(['Could not copy to the clipboard.']);
		expect(wrote()).toBe(0);
	});

	it('pastes a group into its own layout as a working copy, selected and focused', async () => {
		harness = await open(sheet());
		reading = { text: await copyRow(harness, 'defences') };
		pressMenu(harness, 'defences', 'Paste');
		await landed(harness);

		const stored = await harness.stored();
		const copy = stored.components.find((one) => one.id === 'defences_2');
		expect(copy?.label).toBe('Defences 2');
		expect(
			copy?.children?.map((one) => [
				one.id,
				one.label,
				(one as unknown as Record<string, unknown>).derived,
			]),
		).toEqual([
			['armour_2', 'Armour class 2', '10 + level'],
			['ward_2', 'Ward 2', 'armour_2 + 1'],
		]);
		// Spliced after its row in the file, and placed at the foot of the grid.
		expect(stored.components.map((one) => one.id).slice(0, 3)).toEqual([
			'level',
			'defences',
			'defences_2',
		]);
		expect(copy?.position).toEqual({ col: 1, row: 5, width: 6, height: 2 });
		expect(panelHeading(harness)).toContain('Defences 2');
		expect(document.activeElement).toBe(control(harness, 'edit-defences_2'));
		expect(treeRow(harness, 'edit-defences_2').classList.contains('sheetsmith-flash')).toBe(true);
		// Within one layout, one sentence and nothing to check.
		expect(lastNotice()).toBe('Pasted "Defences 2" with the 2 components inside it. Undo');
	});

	it('is one undo step, from the notice or the pane, and a stale undo is refused', async () => {
		harness = await open(sheet());
		const before = await harness.raw();
		reading = { text: await copyRow(harness, 'level') };
		pressMenu(harness, 'level', 'Paste');
		await landed(harness);
		expect(await harness.raw()).not.toBe(before);
		pressNoticeLink();
		await landed(harness);
		expect(await harness.raw()).toBe(before);

		pressMenu(harness, 'level', 'Paste');
		await landed(harness);
		const undoOffer = Notice.instances.at(-1);
		expect(await undo(harness)).toBe(true);
		await settle(harness.pane);
		expect(await harness.raw()).toBe(before);

		pressMenu(harness, 'level', 'Paste');
		await landed(harness);
		const stale = Notice.instances.at(-1);
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-hit_points'), 'Health');
		await settle(harness.pane);
		const edited = await harness.raw();
		pressNoticeLink(stale);
		await settle(harness.pane);
		expect(await harness.raw()).toBe(edited);
		expect(Notice.messages).toContain('Sheetsmith did not undo: this layout has changed since.');
		expect(undoOffer).not.toBe(stale);
	});

	it('names what to check when the copy came from another layout', async () => {
		harness = await open(sheet());
		const copy = encodeComponentCopy({
			from: { layout: '5e 2014', fingerprint: 'elsewhere' },
			component: {
				id: 'hit_dice',
				type: 'track',
				label: 'Hit dice',
				position: { col: 1, row: 1, width: 4, height: 1 },
				count: 'level + mod(con) + prof',
				reset: [{ trigger: 'long rest', action: 'formula', to: 'floor(level / 2)' }],
			} as unknown as ComponentConfig,
			context: { functions: { mod: 'mod(score) = floor((score - 10) / 2)' }, definitions: [] },
		});
		reading = { text: copy };
		pressMenu(harness, 'level', 'Paste');
		await landed(harness);
		const stored = await harness.stored();
		expect(stored.components.some((one) => one.id === 'hit_dice')).toBe(true);
		expect(lastNotice()).toBe(
			'Pasted "Hit dice" from "5e 2014". Check what these mean here: the "long rest" reset, mod(), level, con, prof. Undo',
		);
	});

	it('reads a copy from the same file renamed as one from another layout', async () => {
		harness = await open(sheet());
		reading = { text: await copyRow(harness, 'level') };
		const file = harness.app.vault.getFileByPath(`${LAYOUT_FOLDER}/Paste sheet.sheetsmith`);
		if (!file) throw new Error('no layout file');
		await harness.app.fileManager.renameFile(file, `${LAYOUT_FOLDER}/Renamed sheet.sheetsmith`);
		await tick();
		pressMenu(harness, 'level', 'Paste');
		await landed(harness);
		// Cross-layout, so it says where it came from; the names are still right.
		expect(lastNotice()).toBe('Pasted "Level 2" from "Paste sheet". Undo');
	});

	it('refuses what is not a copied component under the row, and writes nothing', async () => {
		harness = await open(sheet());
		const before = await harness.raw();
		const wrote = writes(harness);
		for (const [text, sentence] of [
			['', "The clipboard holds no Sheetsmith component. Copy one from a row's menu first."],
			[
				'{"sheetsmith": "component", "version": 9}',
				'This component was copied from a newer version of Sheetsmith. Update the plugin to paste it.',
			],
			[
				'{"sheetsmith": "component", "version": 1, "component": {"id": "x", "type": "card", "label": "X"}}',
				'The copied component cannot be pasted: Component 1 ("X") needs a "position" object.',
			],
		] as const) {
			reading = { text };
			pressMenu(harness, 'level', 'Paste');
			await landed(harness);
			expect(refusal(harness, 'level')).toBe(sentence);
		}
		expect(await harness.raw()).toBe(before);
		expect(wrote()).toBe(0);
	});

	it('refuses a paste over a layout that does not save, naming the fix, and throws nothing', async () => {
		harness = await open(sheet());
		// An unsaved duplicate label. The **Label** field refuses one now, so the
		// pane reaches it the one way left: a kept layout put back on reopening
		// (`docs/features/unsaveable-layout.md` §4).
		await holdUnsaved(
			harness,
			(layout) => {
				const level = layout.components.find((c) => c.id === 'level');
				if (level) level.label = 'Ward';
			},
			{
				reason: 'invalid',
				message:
					'Duplicate component label "Ward". Labels key note sections, so they must be unique.',
			},
		);
		const before = await harness.raw();
		reading = {
			text: encodeComponentCopy({
				from: { layout: 'Elsewhere', fingerprint: 'x' },
				component: { id: 'speed', type: 'card', label: 'Speed', position: { col: 1, row: 1, width: 2, height: 1 } },
				context: { functions: {}, definitions: [] },
			}),
		};
		pressMenu(harness, 'hit_points', 'Paste');
		await landed(harness);
		expect(refusal(harness, 'hit_points')).toBe(
			'Nothing was pasted, because this layout does not save as it stands. Fix this first: Duplicate component label "Ward". Labels key note sections, so they must be unique.',
		);
		expect(await harness.raw()).toBe(before);
	});

	it('writes a pending edit only once a paste is accepted, and never for a refused one', async () => {
		harness = await open(sheet());
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
		// Typed and not yet committed: the library commits on change, not input.
		const library = control<HTMLTextAreaElement>(harness, 'function-library');
		library.value = 'half(x) = x / 2';
		library.dispatchEvent(new Event('input'));
		const wrote = writes(harness);

		reading = { text: '' };
		pressMenu(harness, 'level', 'Paste');
		await tick();
		await tick();
		expect(refusal(harness, 'level')).toBe(
			"The clipboard holds no Sheetsmith component. Copy one from a row's menu first.",
		);
		expect(wrote()).toBe(0);

		reading = {
			text: encodeComponentCopy({
				from: { layout: 'Elsewhere', fingerprint: 'x' },
				component: { id: 'speed', type: 'card', label: 'Speed', position: { col: 1, row: 1, width: 2, height: 1 } },
				context: { functions: {}, definitions: [] },
			}),
		};
		pressMenu(harness, 'level', 'Paste');
		await landed(harness);
		const stored = await harness.stored();
		expect(stored.functions).toEqual(['half(x) = x / 2']);
		expect(stored.components.some((one) => one.id === 'speed')).toBe(true);
	});

	it('refuses a paste canReparent refuses, in its words, and pushes no undo step', async () => {
		harness = await open(sheet());
		const before = await harness.raw();
		// A group holding a group with children cannot sit inside Defences.
		reading = {
			text: encodeComponentCopy({
				from: { layout: 'Elsewhere', fingerprint: 'x' },
				component: {
					id: 'outer',
					type: 'group',
					label: 'Outer',
					position: { col: 1, row: 1, width: 4, height: 2 },
					children: [
						{
							id: 'inner',
							type: 'group',
							label: 'Inner',
							position: { col: 1, row: 1, width: 4, height: 1 },
							children: [
								{ id: 'leaf', type: 'card', label: 'Leaf', position: { col: 1, row: 1, width: 1, height: 1 } },
							],
						},
					],
				},
				context: { functions: {}, definitions: [] },
			}),
		};
		pressMenu(harness, 'armour', 'Paste');
		await landed(harness);
		expect(refusal(harness, 'armour')).toBe(
			'"Outer" holds "Inner", which holds components, and moving "Outer" here would put "Inner" inside two containers, where it could hold nothing. Move the components out of "Inner" first.',
		);
		expect(await harness.raw()).toBe(before);
		expect(await undo(harness)).toBe(false);
	});

	it('opens the paste box where the clipboard cannot be read, and pastes through it', async () => {
		for (const state of ['absent', 'reject'] as const) {
			harness = await open(sheet());
			const text = await copyRow(harness, 'level');
			reading = state;
			pressMenu(harness, 'level', 'Paste');
			await landed(harness);
			const box = openModal();
			expect(box.querySelector('.modal-title')?.textContent).toBe('Paste a component');
			const area = box.querySelector('textarea') as HTMLTextAreaElement;
			expect(Number(area.rows)).toBe(6);
			expect(modalButton('Paste').disabled).toBe(true);

			// A refusal stays in the box, under the textarea, with the text kept.
			area.value = 'not a component';
			area.dispatchEvent(new Event('input'));
			pressModalButton('Paste');
			expect(box.querySelector('.sheetsmith-field-error')?.textContent).toBe(
				"The clipboard holds no Sheetsmith component. Copy one from a row's menu first.",
			);
			expect(area.value).toBe('not a component');

			area.value = text;
			area.dispatchEvent(new Event('input'));
			pressModalButton('Paste');
			await landed(harness);
			expect(modalIsOpen()).toBe(false);
			expect((await harness.stored()).components.some((one) => one.id === 'level_2')).toBe(true);
			for (const el of Array.from(document.body.querySelectorAll('.modal-container'))) {
				el.remove();
			}
		}
	});

	it('copies and pastes with Mod+C and Mod+V on a clicked name, and only there', async () => {
		harness = await open(sheet());
		const other = await open(fixture());
		// `openView` replaces what the body holds, so the first pane is put back
		// beside the second: two panes on one document, as in a split.
		const first = harness.container.closest('.workspace-leaf');
		if (first) document.body.prepend(first);
		const otherBefore = await other.raw();

		// Clicked, not focused by hand: the owner's probe found the click was
		// what left focus on the body, where neither event could find a row.
		control(harness, 'edit-level').click();
		await settle(harness.pane);
		const copied = clipboardEvent('copy');
		await tick();
		expect(copied.defaultPrevented).toBe(true);
		const text = written.at(-1) ?? '';
		expect(JSON.parse(text)).toMatchObject({ sheetsmith: 'component' });

		const pasted = clipboardEvent('paste', text);
		await landed(harness);
		expect(pasted.defaultPrevented).toBe(true);
		expect((await harness.stored()).components.some((one) => one.id === 'level_2')).toBe(true);
		// The event's own text, with no read of the clipboard and so no box.
		expect(reads).toBe(0);
		expect(await other.raw()).toBe(otherBefore);

		// Elsewhere in the pane, and on the layout's own row, the browser keeps it.
		const count = (await harness.stored()).components.length;
		for (const token of ['tree-menu-level', `edit-${SHEET_DESTINATION}`]) {
			control(harness, token).focus();
			expect(clipboardEvent('paste', text).defaultPrevented, token).toBe(false);
			expect(clipboardEvent('copy').defaultPrevented, token).toBe(false);
		}
		await landed(harness);
		expect((await harness.stored()).components).toHaveLength(count);
		expect(control(harness, `edit-${SHEET_DESTINATION}`).hasAttribute('aria-keyshortcuts')).toBe(false);
		expect(control(harness, 'edit-level').getAttribute('aria-keyshortcuts')).toContain(
			'Control+C Control+V',
		);
	});

	it('refuses a configuration of another type, naming both, and one already held', async () => {
		harness = await open(sheet());
		reading = { text: await copyRow(harness, 'hit_points') };
		pressMenu(harness, 'level', 'Paste configuration');
		await landed(harness);
		expect(refusal(harness, 'level')).toBe(
			'The clipboard holds a Pool, and "Level" is a Card. Paste configuration only goes onto a component of the same type.',
		);

		reading = { text: await copyRow(harness, 'level') };
		pressMenu(harness, 'level', 'Paste configuration');
		await landed(harness);
		expect(refusal(harness, 'level')).toBe('"Level" already has this configuration.');
	});

	it('names the entry keys a configuration takes away, and Undo brings their values back', async () => {
		harness = await open(sheet());
		reading = { text: await copyRow(harness, 'abilities') };
		pressMenu(harness, 'saves', 'Paste configuration');
		await landed(harness);
		expect(lastNotice()).toBe(
			'Pasted the configuration of "Abilities" onto "Saves". Character notes keep any values stored under "CON", which no longer show. Undo brings them back. Undo',
		);
		// Marked where it landed, as a paste is (§6 step 5, §4 step 8).
		expect(treeRow(harness, 'edit-saves').classList.contains('sheetsmith-flash')).toBe(true);

		/** What a real Card set draws for a note holding all three values. */
		const drawn = async (): Promise<string[]> => {
			const config = (await harness.stored()).components.find(
				(one) => one.id === 'saves',
			) as CardSetConfig;
			const read = cardSet.read('\n```sheet\nSTR: 8\nDEX: 14\nCON: 12\n```\n', config);
			if (!read.ok || read.data === null) throw new Error('no data');
			const el = document.createElement('div');
			cardSet.render(el, config, read.data, {
				resolved: {},
				resolveField: () => null,
				onChange: () => undefined,
			});
			return Array.from(el.querySelectorAll('.sheetsmith-card-input'), (node) => (node as HTMLInputElement).value);
		};
		expect(await drawn()).toEqual(['8', '14']);
		pressNoticeLink();
		await landed(harness);
		expect(await drawn()).toEqual(['8', '14', '12']);
	});

	/*
	 * A paste landing on a label character notes kept a section under
	 * (`docs/features/new-component-adopts-retained-section.md` §2.2): the
	 * sentence goes inside the paste's own notice, after what was pasted and
	 * before what to check, and **Undo** there still undoes the paste.
	 */
	describe('onto a label notes kept a section under', () => {
		/** A copy from another layout of a Card called Portrait, reading `prof`. */
		function portrait(): string {
			return encodeComponentCopy({
				from: { layout: 'Image variations', fingerprint: 'elsewhere' },
				component: {
					id: 'portrait',
					type: 'card',
					label: 'Portrait',
					position: { col: 1, row: 1, width: 2, height: 1 },
					derived: 'prof',
				} as unknown as ComponentConfig,
				context: { functions: {}, definitions: [] },
			});
		}

		it('says so inside the paste’s own notice, and Undo still undoes the paste', async () => {
			harness = await open(sheet());
			await harness.app.vault.create(
				'Aramil.md',
				'---\nsheet-layout: Paste sheet\n---\n\n## Portrait\n![[a.png]]\n',
			);
			const before = await harness.raw();
			reading = { text: portrait() };
			pressMenu(harness, 'level', 'Paste');
			await landed(harness);
			expect(lastNotice()).toBe(
				'Pasted "Portrait" from "Image variations". 1 character note already has a section called "Portrait", and the pasted component now shows it. Rename it if that section belongs to something else. Check what these mean here: prof. Undo',
			);
			pressNoticeLink();
			await landed(harness);
			expect(await harness.raw()).toBe(before);
			// The note is the note it was: nothing here writes one.
			expect(
				await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!),
			).toBe('---\nsheet-layout: Paste sheet\n---\n\n## Portrait\n![[a.png]]\n');
		});

		it('names each label a pasted container brings, and counts notes rather than sections', async () => {
			harness = await open(sheet());
			const text = await copyRow(harness, 'defences');
			await harness.app.vault.create(
				'Aramil.md',
				'---\nsheet-layout: Paste sheet\n---\n\n## Armour class 2\n```sheet\nvalue: 14\n```\n\n## Ward 2\n```sheet\nvalue: 1\n```\n\n## Defences 2\n```sheet\nvalue: 1\n```\n',
			);
			await harness.app.vault.create(
				'Thora.md',
				'---\nsheet-layout: Paste sheet\n---\n\n## Ward 2\n```sheet\nvalue: 2\n```\n',
			);
			reading = { text };
			pressMenu(harness, 'defences', 'Paste');
			await landed(harness);
			// The group has no section, so its own kept one is not named.
			expect(lastNotice()).toBe(
				'Pasted "Defences 2" with the 2 components inside it. 2 character notes already have sections called "Armour class 2" and "Ward 2", and the pasted components now show them. Rename any whose section belongs to something else. Undo',
			);
		});

		it('says nothing about a kept section when the layout write fails', async () => {
			harness = await open(sheet());
			await harness.app.vault.create(
				'Aramil.md',
				'---\nsheet-layout: Paste sheet\n---\n\n## Portrait\n![[a.png]]\n',
			);
			const modify = harness.app.vault.modify.bind(harness.app.vault);
			harness.app.vault.modify = async (file, content) => {
				if (file.path.startsWith(LAYOUT_FOLDER)) throw new Error('disk full');
				return modify(file, content);
			};
			reading = { text: portrait() };
			pressMenu(harness, 'level', 'Paste');
			await landed(harness);
			expect(Notice.messages.some((message) => message.includes('already'))).toBe(false);
			expect(
				Notice.instances.some((notice) =>
					(notice.messageEl.textContent ?? '').includes('already'),
				),
			).toBe(false);
		});

		it('writes no character note', async () => {
			harness = await open(sheet());
			await harness.app.vault.create(
				'Aramil.md',
				'---\nsheet-layout: Paste sheet\n---\n\n## Portrait\n![[a.png]]\n',
			);
			const notes: string[] = [];
			const modify = harness.app.vault.modify.bind(harness.app.vault);
			harness.app.vault.modify = async (file, content) => {
				if (file.path.endsWith('.md')) notes.push(file.path);
				return modify(file, content);
			};
			const process = vi.spyOn(harness.app.vault, 'process');
			reading = { text: portrait() };
			pressMenu(harness, 'level', 'Paste');
			await landed(harness);
			expect(notes).toEqual([]);
			expect(process).not.toHaveBeenCalled();
		});
	});
});

/*
 * An insert or a label commit landing on a label character notes kept a section
 * under (`docs/features/new-component-adopts-retained-section.md` §2). The
 * module's own cases — blank sections, other layouts, an undecidable name, an
 * unreadable note — are `section-adoption.test.ts`'s; these are that the
 * editor's own gestures reach it, at the right moment and behind the right gates.
 */
describe('a component landing on a section notes kept', () => {
	const ADOPTED =
		'1 character note already has a section called "Card", and this component now shows it. Rename the component if that section belongs to something else.';

	/** A note on the fixture layout holding each section given. */
	async function character(path: string, ...sections: readonly [string, string][]): Promise<void> {
		await harness.app.vault.create(
			path,
			[
				'---',
				'sheet-layout: Test sheet',
				'---',
				'',
				...sections.map(([label, body]) => `## ${label}\n${body}`),
			].join('\n'),
		);
	}

	/** Insert a bare component of this type from the picker, and let it land. */
	async function insert(value: string): Promise<void> {
		pick(harness, value);
		pressAdd(harness);
		await settle(harness.pane);
		await tick();
	}

	beforeEach(async () => {
		harness = await open();
		Notice.messages = [];
	});

	it('says so when an inserted component’s label heads a kept section in one note', async () => {
		await character('Aramil.md', ['Card', '```sheet\nvalue: 5\n```\n']);
		await insert('card');
		expect(Notice.messages).toEqual([ADOPTED]);
	});

	it('counts several notes in one notice', async () => {
		for (const name of ['Aramil', 'Thora', 'Kell']) {
			await character(`${name}.md`, ['Card', '```sheet\nvalue: 5\n```\n']);
		}
		await insert('card');
		expect(Notice.messages).toEqual([
			'3 character notes already have a section called "Card", and this component now shows them. Rename the component if those sections belong to something else.',
		]);
	});

	it('says nothing where the kept section is blank, or where no note holds one', async () => {
		await character('Aramil.md', ['Track', '\n\n']);
		await insert('track');
		await insert('card');
		expect(Notice.messages).toEqual([]);
	});

	it('says nothing for an inserted container, whatever the notes hold', async () => {
		await character('Aramil.md', ['Group', '```sheet\nvalue: 5\n```\n']);
		await insert('group');
		expect(Notice.messages).toEqual([]);
	});

	it('says nothing when the layout write fails, since nothing was adopted', async () => {
		await character('Aramil.md', ['Card', '```sheet\nvalue: 5\n```\n']);
		const modify = harness.app.vault.modify.bind(harness.app.vault);
		harness.app.vault.modify = async (file, content) => {
			if (file.path.startsWith(LAYOUT_FOLDER)) throw new Error('disk full');
			return modify(file, content);
		};
		await insert('card');
		expect(Notice.messages.filter((message) => message.includes('already'))).toEqual([]);
	});

	it('writes no character note on an insert', async () => {
		await character('Aramil.md', ['Card', '```sheet\nvalue: 5\n```\n']);
		const notes: string[] = [];
		const modify = harness.app.vault.modify.bind(harness.app.vault);
		harness.app.vault.modify = async (file, content) => {
			if (file.path.endsWith('.md')) notes.push(file.path);
			return modify(file, content);
		};
		await insert('card');
		expect(Notice.messages).toEqual([ADOPTED]);
		expect(notes).toEqual([]);
	});

	it('puts the migration’s sentence and the adoption’s in one notice on a label commit', async () => {
		// One note migrates; the other already holds the new label and not the old.
		await character('Aramil.md', ['Armour class', '```sheet\nvalue: 14\n```\n']);
		await character('Thora.md', ['Defence', '```sheet\nvalue: 18\n```\n']);
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);
		expect(Notice.messages).toEqual([
			'Renamed "Armour class" to "Defence" in 1 character note. 1 character note already has a section called "Defence", and this component now shows it. Rename the component if that section belongs to something else.',
		]);
	});

	it('says nothing about a kept section when a label commit’s layout write fails', async () => {
		await character('Thora.md', ['Defence', '```sheet\nvalue: 18\n```\n']);
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		const modify = harness.app.vault.modify.bind(harness.app.vault);
		harness.app.vault.modify = async (file, content) => {
			if (file.path.startsWith(LAYOUT_FOLDER)) throw new Error('disk full');
			return modify(file, content);
		};
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);
		expect(Notice.messages).toEqual(['Sheetsmith could not save this layout: disk full']);
	});

	it('leaves a note holding both labels to the migration’s collision clause', async () => {
		await character(
			'Aramil.md',
			['Armour class', '```sheet\nvalue: 14\n```\n'],
			['Defence', '```sheet\nvalue: 18\n```\n'],
		);
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);
		expect(Notice.messages).toHaveLength(1);
		expect(Notice.messages[0]).not.toContain('this component now shows');
		expect(Notice.messages[0]).toContain('Nothing was renamed');
	});

	it('says only the adoption where the migration has nothing to say', async () => {
		await character('Thora.md', ['Defence', '```sheet\nvalue: 18\n```\n']);
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);
		expect(Notice.messages).toEqual([
			'1 character note already has a section called "Defence", and this component now shows it. Rename the component if that section belongs to something else.',
		]);
	});
});

/*
 * A commit to a level list, reported with the notes it rereads
 * (`docs/features/level-list-reorder-report.md`). The sentence's own cases are
 * `level-reorder.test.ts`'s and the scan's are `section-adoption.test.ts`'s;
 * these are that each of the four commit sites reaches the pane's report, that
 * the count is of sections, and that the gates and the undo hold. The flush
 * needs a sheet open beside the pane, so it is `view/layout-editor-view.test.ts`'s.
 */
describe('a level list reordered', () => {
	function levels(): Layout {
		return {
			name: 'Level sheet',
			columns: 12,
			components: [
				{
					id: 'skills',
					type: 'table',
					label: 'Skills',
					position: { col: 1, row: 1, width: 6, height: 2 },
					columns: [
						{ key: 'Skill' },
						{ key: 'Proficiency', type: 'level', levels: ['Untrained', 'Proficient', 'Expertise'] },
						{ key: 'Tier', type: 'level', max: 3 },
					],
					// Stated, since drawing the form writes an empty list where
					// none is held, and the undo cases compare whole bytes.
					rows: [],
				},
				{
					id: 'abilities',
					type: 'roster',
					label: 'Abilities',
					position: { col: 7, row: 1, width: 6, height: 2 },
					columns: [
						{ key: 'Training', type: 'level', levels: ['Untrained', 'Proficient', 'Expertise'] },
					],
				},
				{
					id: 'spells',
					type: 'record-set',
					label: 'Spells',
					position: { col: 1, row: 3, width: 6, height: 2 },
					fields: [
						{ key: 'Recharges', type: 'level', levels: ['None', 'Short rest', 'Long rest'] },
					],
				},
				{
					id: 'corruption',
					type: 'track',
					label: 'Corruption',
					position: { col: 7, row: 3, width: 4, height: 1 },
					levels: ['Clear', 'Touched', 'Marked', 'Lost'],
				},
				{
					id: 'bound',
					type: 'track',
					label: 'Bound',
					position: { col: 11, row: 3, width: 2, height: 1 },
					count: 1,
					levels: ['Unbound', 'Bound:'],
				},
				{
					id: 'stress',
					type: 'track',
					label: 'Stress',
					position: { col: 7, row: 4, width: 4, height: 1 },
					count: 4,
				},
			] as unknown as ComponentConfig[],
		};
	}

	/** A note on this layout holding each section given. */
	async function character(
		path: string,
		sections: readonly [string, string][],
		layoutName = 'Level sheet',
	): Promise<void> {
		await harness.app.vault.create(
			path,
			[
				'---',
				`sheet-layout: ${layoutName}`,
				'---',
				'',
				...sections.map(([label, body]) => `## ${label}\n${body}`),
			].join('\n'),
		);
	}

	/** Every section the fixture's notes use, with something in it. */
	const HELD: [string, string][] = [
		['Skills', '| Skill | Proficiency |\n| --- | --- |\n| Arcana | 2 |\n'],
		['Abilities', '| Stat | Training |\n| --- | --- |\n| Strength | 1 |\n'],
		['Spells', '```sheet\n- name: Shield\n  Recharges: 1\n```\n'],
		['Corruption', '```sheet\nvalue: 2\n```\n'],
		['Bound', '```sheet\nvalue: yes\n```\n'],
		['Stress', '```sheet\nvalue: 1\n```\n'],
	];

	/** Select a component and let the panel draw its form. */
	async function edit(id: string): Promise<void> {
		control(harness, `edit-${id}`).click();
		await settle(harness.pane);
	}

	/** An input the panel draws, by its accessible name. */
	function named(name: string): HTMLInputElement {
		const input = harness.container.querySelector<HTMLInputElement>(
			`input[aria-label="${name}"]`,
		);
		if (!input) throw new Error(`no input named "${name}"`);
		return input;
	}

	/** Commit a value to a field, and let the write, the scan and the notice land. */
	async function commit(input: HTMLInputElement, value: string): Promise<void> {
		type(input, value);
		await settle(harness.pane);
		await tick();
		await tick();
	}

	/** Every notice raised, as its reader reads it. */
	function said(): string[] {
		return Notice.instances.map((notice) => notice.messageEl.textContent ?? '');
	}


	const SKILLS_MOVED =
		'"Proficiency" levels moved: "Proficient" was 1 and is now 2; "Expertise" was 2 and is now 1.';

	beforeEach(async () => {
		harness = await open(levels());
		Notice.messages = [];
		Notice.instances = [];
	});

	it('counts the notes holding a Table’s section when its level names are reordered', async () => {
		await character('Aramil.md', HELD);
		await character('Thora.md', HELD);
		await edit('skills');
		await commit(named('Proficiency level names'), 'Untrained, Expertise, Proficient');
		expect(said()).toEqual([
			`${SKILLS_MOVED} 2 notes on this layout hold a section for Skills, and any Proficiency level they store is now read against the new list. Undo`,
		]);
	});

	it('reaches a Roster’s and a Record set’s level names too', async () => {
		await character('Aramil.md', HELD);
		await edit('abilities');
		await commit(named('Training level names'), 'Untrained, Expertise, Proficient');
		await edit('spells');
		await commit(named('Recharges level names'), 'None, Long rest, Short rest');
		expect(said()).toEqual([
			'"Training" levels moved: "Proficient" was 1 and is now 2; "Expertise" was 2 and is now 1. 1 note on this layout holds a section for Abilities, and any Training level it stores is now read against the new list. Undo',
			'"Recharges" levels moved: "Short rest" was 1 and is now 2; "Long rest" was 2 and is now 1. 1 note on this layout holds a section for Spells, and any Recharges level it stores is now read against the new list. Undo',
		]);
	});

	it('reports a lowered level count, and one cleared from 3', async () => {
		await character('Aramil.md', HELD);
		await edit('skills');
		await commit(named('Tier highest level'), '2');
		await commit(named('Tier highest level'), '3');
		await commit(named('Tier highest level'), '');
		expect(said()).toEqual([
			'"Tier" levels shortened: the highest is now 2, where it was 3. 1 note on this layout holds a section for Skills, and any Tier level it stores is now read against the new list. Undo',
			'"Tier" levels shortened: the highest is now 1, where it was 3. 1 note on this layout holds a section for Skills, and any Tier level it stores is now read against the new list. Undo',
		]);
	});

	it('reports a reorder of a Track’s level names, and a flag Track’s swapped pair', async () => {
		await character('Aramil.md', HELD);
		await edit('corruption');
		await commit(control<HTMLInputElement>(harness, 'cfg-corruption-levels'), 'Clear, Marked, Touched, Lost');
		await edit('bound');
		await commit(control<HTMLInputElement>(harness, 'cfg-bound-levels'), 'Bound:, Unbound');
		expect(said()).toEqual([
			'"Corruption" levels moved: "Touched" was 1 and is now 2; "Marked" was 2 and is now 1. 1 note on this layout holds a section for Corruption, and any Corruption level it stores is now read against the new list. Undo',
			'"Bound" levels moved: "Unbound" was 0 and is now 1; "Bound" was 1 and is now 0. 1 note on this layout holds a section for Bound, and any Bound level it stores is now read against the new list. Undo',
		]);
	});

	it('says nothing for a Track’s names cleared, or a Track named for the first time', async () => {
		await character('Aramil.md', HELD);
		await edit('corruption');
		await commit(control<HTMLInputElement>(harness, 'cfg-corruption-levels'), '');
		await edit('stress');
		await commit(control<HTMLInputElement>(harness, 'cfg-stress-levels'), 'Calm, Tense');
		expect(said()).toEqual([]);
		// Both still wrote, which is what makes the silence mean something.
		const stored = await harness.stored();
		const levelsOf = (id: string) =>
			(stored.components.find((c) => c.id === id) as { levels?: string[] } | undefined)?.levels;
		expect(levelsOf('corruption')).toBeUndefined();
		expect(levelsOf('stress')).toEqual(['Calm', 'Tense']);
	});

	it('counts sections, not fields: a held section without the level counts, a blank one and another layout’s do not', async () => {
		await character('Aramil.md', [['Skills', '| Skill |\n| --- |\n| Arcana |\n']]);
		await character('Thora.md', [['Skills', '\n\n']]);
		await character('Kell.md', HELD, 'Other sheet');
		await edit('skills');
		await commit(named('Proficiency level names'), 'Untrained, Expertise, Proficient');
		expect(said()).toEqual([
			`${SKILLS_MOVED} 1 note on this layout holds a section for Skills, and any Proficiency level it stores is now read against the new list. Undo`,
		]);
	});

	it('says nothing where no condition or reset reads the list and no note uses the layout', async () => {
		await edit('skills');
		await commit(named('Proficiency level names'), 'Untrained, Expertise, Proficient');
		expect(said()).toEqual([]);
		expect(Notice.messages).toEqual([]);
	});

	it('counts nothing and offers no undo when the layout write fails', async () => {
		await character('Aramil.md', HELD);
		const modify = harness.app.vault.modify.bind(harness.app.vault);
		harness.app.vault.modify = async (file, content) => {
			if (file.path.startsWith(LAYOUT_FOLDER)) throw new Error('disk full');
			return modify(file, content);
		};
		await edit('skills');
		await commit(named('Proficiency level names'), 'Untrained, Expertise, Proficient');
		expect(said().some((text) => text.includes('on this layout'))).toBe(false);
		expect(said().some((text) => text.includes('Undo'))).toBe(false);
	});

	it('counts nothing in a file its name does not resolve to, and still says what a condition reads', async () => {
		const outside = levels();
		const spells = outside.components[2] as unknown as { fields: Record<string, unknown>[] };
		spells.fields.push({ key: 'Uses', type: 'number', visibleWhen: 'Recharges > 1' });
		const app = new App();
		await app.vault.createFolder(LAYOUT_FOLDER);
		await app.vault.create('Elsewhere/Level sheet.sheetsmith', serialiseLayout(outside));
		const pane = await openView(app, document.body, LayoutEditorView, fakePlugin(app));
		await showFile(pane, 'Elsewhere/Level sheet.sheetsmith');
		await app.vault.create(
			'Aramil.md',
			'---\nsheet-layout: Level sheet\n---\n\n## Spells\n```sheet\n- name: Shield\n  Recharges: 1\n```\n',
		);
		Notice.instances = [];
		(pane.contentEl.querySelector('[data-sheetsmith-focus="edit-spells"]') as HTMLElement).click();
		pane.flush();
		await tick();
		const names = pane.contentEl.querySelector<HTMLInputElement>(
			'input[aria-label="Recharges level names"]',
		) as HTMLInputElement;
		type(names, 'None, Long rest, Short rest');
		pane.flush();
		await tick();
		await tick();
		expect(said()).toEqual([
			'"Recharges" levels moved: "Short rest" was 1 and is now 2; "Long rest" was 2 and is now 1. The condition on "Uses" reads Recharges by position, so it now means something else. Check it under Shown when. Undo',
		]);
	});

	it('puts the previous layout bytes back from the notice, at a level column and at a Track', async () => {
		await character('Aramil.md', HELD);
		const before = await harness.raw();
		await edit('skills');
		await commit(named('Proficiency level names'), 'Untrained, Expertise, Proficient');
		expect(await harness.raw()).not.toBe(before);
		pressNoticeLink();
		await settle(harness.pane);
		expect(await harness.raw()).toBe(before);

		await edit('corruption');
		await commit(control<HTMLInputElement>(harness, 'cfg-corruption-levels'), 'Clear, Marked, Touched, Lost');
		expect(await harness.raw()).not.toBe(before);
		pressNoticeLink();
		await settle(harness.pane);
		expect(await harness.raw()).toBe(before);
	});

	it('refuses a stale undo after a second commit, at a level column and at a Track', async () => {
		await character('Aramil.md', HELD);
		for (const [id, input, value] of [
			['skills', () => named('Proficiency level names'), 'Untrained, Expertise, Proficient'],
			['corruption', () => control<HTMLInputElement>(harness, 'cfg-corruption-levels'), 'Clear, Marked, Touched, Lost'],
		] as const) {
			await edit(id);
			await commit(input(), value);
			const offer = Notice.instances.at(-1);
			// Any later commit: the component's row, which touches no note.
			type(control<HTMLInputElement>(harness, `pos-${id}-row`), '9');
			await settle(harness.pane);
			const edited = await harness.raw();
			Notice.messages = [];
			pressNoticeLink(offer);
			await settle(harness.pane);
			expect(await harness.raw()).toBe(edited);
			expect(Notice.messages).toEqual([
				'Sheetsmith did not undo: this layout has changed since.',
			]);
		}
	});

	it('writes no character note', async () => {
		await character('Aramil.md', HELD);
		const note = harness.app.vault.getFileByPath('Aramil.md');
		const bytes = await harness.app.vault.read(note!);
		const notes: string[] = [];
		const modify = harness.app.vault.modify.bind(harness.app.vault);
		harness.app.vault.modify = async (file, content) => {
			if (file.path.endsWith('.md')) notes.push(file.path);
			return modify(file, content);
		};
		const process = vi.spyOn(harness.app.vault, 'process');
		await edit('skills');
		await commit(named('Proficiency level names'), 'Untrained, Expertise, Proficient');
		await edit('bound');
		await commit(control<HTMLInputElement>(harness, 'cfg-bound-levels'), 'Bound:, Unbound');
		expect(said()).toHaveLength(2);
		expect(notes).toEqual([]);
		expect(process).not.toHaveBeenCalled();
		expect(await harness.app.vault.read(note!)).toBe(bytes);
	});
});

/*
 * A layout the pane holds and cannot write (`docs/features/unsaveable-layout.md`).
 *
 * These three began as the reproductions that found the loss: leaving the file
 * forgot a held layout and both undo stacks with no word, an outside write
 * dropped one without the notice a pending edit got, and a refused write was
 * lost the same way. Leaving now keeps the layout by path, reopening puts it
 * back where the file still holds the bytes it was kept against, and every path
 * that cannot keep it says so and offers the copy.
 */
const HOME = `${LAYOUT_FOLDER}/Test sheet.sheetsmith`;
const OTHER = `${LAYOUT_FOLDER}/Other sheet.sheetsmith`;

/** A second layout to leave for, told apart from the first by its pool's label. */
function otherSheet(): Layout {
	const layout = { ...fixture(), name: 'Other sheet' };
	layout.components = layout.components.map((c) =>
		c.id === 'hit_points' ? { ...c, label: 'Other points' } : c,
	);
	return layout;
}

/**
 * The vault's `modify`, made to refuse writes to the open layout while
 * `refusing` is set, with the message `message`. `calls` counts every attempt
 * at that file, refused or not; `hold` makes the next attempt wait on a promise
 * the case settles, for the orderings a leave can meet.
 */
interface Refusal {
	refusing: boolean;
	message: string;
	calls: number;
	hold: (() => { resolve: () => void; reject: (message: string) => void }) | null;
	pending: { resolve: () => void; reject: (message: string) => void } | null;
}

function refuseWrites(from: Harness, path = HOME): Refusal {
	const modify = from.app.vault.modify.bind(from.app.vault);
	const state: Refusal = {
		refusing: true,
		message: 'disk full',
		calls: 0,
		hold: null,
		pending: null,
	};
	from.app.vault.modify = async (file, content) => {
		if (file.path !== path) return modify(file, content);
		state.calls++;
		if (state.hold !== null) {
			state.hold = null;
			await new Promise<void>((resolve, reject) => {
				state.pending = {
					resolve: () => resolve(),
					reject: (message) => reject(new Error(message)),
				};
			});
			state.pending = null;
			return modify(file, content);
		}
		if (state.refusing) throw new Error(state.message);
		return modify(file, content);
	};
	return state;
}

/** Make the next write to the open layout wait until the case settles it. */
function holdNextWrite(refusal: Refusal): void {
	refusal.hold = () => refusal.pending!;
}


/** The standing block's text, or null where the pane draws none. */
function unsavedBlock(from: Harness): string | null {
	return (
		from.container.querySelector('.sheetsmith-editor-unsaved')?.textContent ?? null
	);
}

/** The parser's own sentence for a layout, or null where it parses. */
function refusalOf(layout: Layout): string | null {
	try {
		parseLayout(serialiseLayout(layout));
		return null;
	} catch (error) {
		return error instanceof Error ? error.message : String(error);
	}
}

/** Commit a new label on the selected Pool, through its own field. */
async function relabel(from: Harness, label: string): Promise<void> {
	type(control<HTMLInputElement>(from, 'label-hit_points'), label);
	await settle(from.pane);
}

/** A clipboard the case owns, as `layout-file-row.test.ts` installs one. */
let copied: string[] = [];
function ownClipboard(): void {
	copied = [];
	Object.defineProperty(navigator, 'clipboard', {
		configurable: true,
		value: {
			writeText: async (text: string): Promise<void> => {
				copied.push(text);
			},
		},
	});
}

describe('a JSON draft kept for the layout', () => {
	/** Keep a JSON view's draft of the open file against `base`, and reopen it. */
	async function keepDraft(base: string): Promise<void> {
		await harness.app.vault.create(OTHER, serialiseLayout(otherSheet()));
		await showFile(harness.pane, OTHER);
		harness.plugin.unsavedLayouts.keep(harness.path, {
			source: 'json',
			reason: 'draft',
			message: '',
			base,
			text: '{ "name": "Test sheet", ',
		});
		await showFile(harness.pane, harness.path);
	}

	it('says the draft is there on matching bytes, and does not restore it', async () => {
		harness = await open();
		const before = await harness.raw();
		await keepDraft(before);

		expect(unsavedBlock(harness)).toBe(
			'"Test sheet" has JSON edits not applied. Open it as JSON to apply or discard them.Edit as JSON',
		);
		// A working pane's notice, not a failure: the slot's class, never red.
		const block = harness.container.querySelector('.sheetsmith-editor-unsaved');
		expect(block?.classList.contains('sheetsmith-error')).toBe(false);
		// The pane drew the file, and the store still holds the draft for the
		// JSON view: its text does not parse, so it is never the pane's to take.
		expect(harness.container.querySelector('.sheetsmith-editor-panel')).not.toBeNull();
		expect(harness.plugin.unsavedLayouts.peek(harness.path)?.source).toBe('json');
		expect(await harness.raw()).toBe(before);
	});

	it('draws nothing for a draft kept against other bytes, and drops the block once an edit moves the file', async () => {
		harness = await open();
		await keepDraft('{"name":"Elsewhere"}');
		expect(unsavedBlock(harness)).toBeNull();

		await harness.app.vault.delete(harness.app.vault.getFileByPath(OTHER)!);
		harness.plugin.unsavedLayouts.take(harness.path);
		await keepDraft(await harness.raw());
		expect(unsavedBlock(harness)).not.toBeNull();
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		await relabel(harness, 'Health');
		await settle(harness.pane);
		expect(unsavedBlock(harness)).toBeNull();
	});
});

describe('leaving a layout the pane could not save', () => {
	beforeEach(async () => {
		const layout = fixture();
		const pool = layout.components.find((c) => c.id === 'hit_points')!;
		pool.reset = [{ trigger: 'Long rest', action: 'full' }];
		harness = await open(layout);
		await harness.app.vault.create(OTHER, serialiseLayout(otherSheet()));
		Notice.messages = [];
		Notice.instances = [];
		ownClipboard();
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
	});

	afterEach(() => {
		delete (navigator as unknown as { clipboard?: unknown }).clipboard;
	});

	/** Come back to the first layout and select its Pool again. */
	async function comeBack(): Promise<void> {
		await showFile(harness.pane, HOME);
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
	}

	it('keeps a layout it could not write across leaving and coming back', async () => {
		const before = await harness.raw();
		const refusal = refuseWrites(harness);
		await relabel(harness, 'Health');
		expect(Notice.messages).toEqual(['Sheetsmith could not save this layout: disk full']);

		// Still refusing as the file is left, which is when the flush writes; the
		// vault recovers before the author comes back.
		await showFile(harness.pane, OTHER);
		expect(lastNotice()).toBe(
			'"Test sheet" is not saved. Its changes are kept until Obsidian closes; open it again to get them back. Copy layout',
		);
		refusal.refusing = false;
		const attempts = refusal.calls;
		await comeBack();

		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Health');
		expect(unsavedBlock(harness)).toBe(
			'Changes to "Test sheet" are not saved, because the file could not be written: disk full. They are kept here, and every edit tries again.Try again',
		);
		// Opening a file never writes: the author retries.
		expect(refusal.calls).toBe(attempts);
		expect(await harness.raw()).toBe(before);
	});

	it('puts back a kept layout that does not save, standing state and all', async () => {
		/*
		 * **Set to a formula** no longer reaches this state (§1), so it is seeded
		 * the way a leave would have kept it: the store holds the changed layout
		 * against the file's own bytes, and reopening puts it back.
		 */
		const changed = (layout: Layout): void => {
			const pool = layout.components.find((c) => c.id === 'hit_points')!;
			pool.label = 'Health';
			pool.reset = [{ trigger: 'Long rest', action: 'formula' }];
		};
		const probe = parseLayout(await harness.raw());
		changed(probe);
		const message = refusalOf(probe)!;
		expect(message).toBe(
			'Component 2 ("Health") "reset" action "formula" needs a "to" expression.',
		);
		const before = await harness.raw();
		await holdUnsaved(harness, changed, { reason: 'invalid', message });
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);

		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Health');
		expect(control<HTMLSelectElement>(harness, 'reset-action-hit_points-0').value).toBe(
			'formula',
		);
		expect(unsavedBlock(harness)).toBe(
			`Changes to "Test sheet" are not saved, because this layout does not save as it stands. Fix this and the next edit saves them: ${message}`,
		);
		expect(await harness.raw()).toBe(before);
		expect(harness.plugin.unsavedLayouts.peek(HOME)).toBeUndefined();
	});

	it('takes the disk and offers a copy when an outside write drops an unsaved layout', async () => {
		const modify = harness.app.vault.modify.bind(harness.app.vault);
		refuseWrites(harness);
		await relabel(harness, 'Health');
		Notice.messages = [];
		Notice.instances = [];

		// Somebody else writes the file: another pane, a promotion, a hand edit.
		const outside = serialiseLayout({ ...fixture(), columns: 6 });
		await modify(harness.app.vault.getFileByPath(HOME)!, outside);
		await tick();
		await tick();

		// The disk wins.
		expect(await harness.raw()).toBe(outside);
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
		expect(control<HTMLInputElement>(harness, 'layout-columns').value).toBe('6');
		expect(unsavedBlock(harness)).toBeNull();
		// The existing sentence, word for word, now carrying the copy.
		expect(lastNotice()).toBe(
			'"Test sheet" changed on disk, so the layout editor reloaded it. An edit not yet saved here was dropped. Copy layout',
		);
		pressNoticeLink();
		await tick();
		expect(copied).toHaveLength(1);
		expect(parseLayout(copied[0]!).components[1]?.label).toBe('Health');
		expect(Notice.messages.at(-1)).toBe('Copied "Test sheet" to the clipboard.');
	});

	it('drops a kept layout whose file was written in the meantime', async () => {
		const refusal = refuseWrites(harness);
		await relabel(harness, 'Health');
		await showFile(harness.pane, OTHER);
		const kept = harness.plugin.unsavedLayouts.peek(HOME)!.text;
		// Written elsewhere while it was closed.
		const elsewhere = serialiseLayout({ ...fixture(), columns: 8 });
		refusal.refusing = false;
		await harness.app.vault.modify(harness.app.vault.getFileByPath(HOME)!, elsewhere);
		Notice.instances = [];
		await comeBack();

		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Hit points');
		expect(unsavedBlock(harness)).toBeNull();
		expect(lastNotice()).toBe(
			'"Test sheet" changed on disk while it was closed, so the changes not saved to it were dropped. Copy layout',
		);
		pressNoticeLink();
		await tick();
		expect(copied).toEqual([kept]);
		expect(harness.plugin.unsavedLayouts.peek(HOME)).toBeUndefined();
	});

	it('keeps the layout when the pane closes, when the dropdown switches, and on New layout', async () => {
		const kept =
			'"Test sheet" is not saved. Its changes are kept until Obsidian closes; open it again to get them back. Copy layout';
		refuseWrites(harness);

		// The dropdown.
		await relabel(harness, 'Health');
		Notice.instances = [];
		choose(control<HTMLSelectElement>(harness, 'layout-picker'), OTHER);
		await tick();
		await tick();
		expect(harness.pane.file?.path).toBe(OTHER);
		expect(lastNotice()).toBe(kept);
		expect(harness.plugin.unsavedLayouts.peek(HOME)).toBeDefined();

		// New layout, from the file the kept layout came back into.
		await comeBack();
		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Health');
		Notice.instances = [];
		const row = control(harness, 'layout-picker').closest('.setting-item');
		const button = Array.from(row?.querySelectorAll('button') ?? []).find(
			(el) => el.textContent === 'New layout',
		);
		button!.click();
		await tick();
		const modal = openModal();
		const name = modal.querySelector('input[type="text"]') as HTMLInputElement;
		name.value = 'Fresh sheet';
		name.dispatchEvent(new Event('input'));
		pressModalButton('Create');
		await tick();
		await tick();
		expect(harness.pane.file?.path).toBe(`${LAYOUT_FOLDER}/Fresh sheet.sheetsmith`);
		expect(Notice.instances.map((n) => n.messageEl.textContent)).toContain(kept);
		expect(harness.plugin.unsavedLayouts.peek(HOME)).toBeDefined();

		// Closing the pane.
		await comeBack();
		Notice.instances = [];
		harness.pane.leaf.detach();
		await tick();
		await tick();
		expect(lastNotice()).toBe(kept);
		expect(harness.plugin.unsavedLayouts.peek(HOME)?.text).toContain('"Health"');
	});

	it('says the layout went, with the copy, when the file is deleted under the pane', async () => {
		refuseWrites(harness);
		await relabel(harness, 'Health');
		Notice.instances = [];
		await harness.app.vault.delete(harness.app.vault.getFileByPath(HOME)!);
		await tick();
		await tick();
		expect(lastNotice()).toBe(
			'"Test sheet" was deleted, so the changes not saved to it were dropped. Copy layout',
		);
		expect(harness.plugin.unsavedLayouts.peek(HOME)).toBeUndefined();
		pressNoticeLink();
		await tick();
		expect(parseLayout(copied[0]!).components[1]?.label).toBe('Health');
	});
});

describe('a layout the pane could not save', () => {
	beforeEach(async () => {
		harness = await open();
		await harness.app.vault.create(OTHER, serialiseLayout(otherSheet()));
		Notice.messages = [];
		Notice.instances = [];
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
	});

	it('draws the write block with Try again, and Try again saves once the vault recovers', async () => {
		const refusal = refuseWrites(harness);
		await relabel(harness, 'Health');
		expect(unsavedBlock(harness)).toBe(
			'Changes to "Test sheet" are not saved, because the file could not be written: disk full. They are kept here, and every edit tries again.Try again',
		);
		const retry = control<HTMLButtonElement>(harness, 'unsaved-retry');
		// A recovery rather than the pane's primary action.
		expect(retry.classList.contains('mod-cta')).toBe(false);

		// Still refusing: the block is drawn again and focus goes back to it.
		refusal.message = 'read-only file';
		retry.click();
		await tick();
		expect(unsavedBlock(harness)).toContain('could not be written: read-only file.');
		expect(document.activeElement?.getAttribute('data-sheetsmith-focus')).toBe(
			'unsaved-retry',
		);

		refusal.refusing = false;
		Notice.messages = [];
		control<HTMLButtonElement>(harness, 'unsaved-retry').click();
		await tick();
		expect(unsavedBlock(harness)).toBeNull();
		expect((await harness.stored()).components[1]?.label).toBe('Health');
		expect(Notice.messages).toEqual(['"Test sheet" is saved.']);
		expect(document.activeElement?.getAttribute('data-sheetsmith-focus')).toBe(
			'layout-picker',
		);
		// One undo step for the held edits, back to the bytes before them.
		await undo(harness);
		expect((await harness.stored()).components[1]?.label).toBe('Hit points');
	});

	it('keeps onDisk at the bytes the file holds after a refused write', async () => {
		const modify = harness.app.vault.modify.bind(harness.app.vault);
		const actual = await harness.raw();
		refuseWrites(harness);
		await relabel(harness, 'Health');
		const unwritten = serialiseLayout({
			...fixture(),
			components: fixture().components.map((c) =>
				c.id === 'hit_points' ? { ...c, label: 'Health' } : c,
			),
		});
		Notice.instances = [];

		// The file's own bytes coming back are recognised as the pane's: no reload.
		await modify(harness.app.vault.getFileByPath(HOME)!, actual);
		await tick();
		await tick();
		expect(Notice.instances).toEqual([]);
		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Health');

		// The text that was never written is not: another writer landing exactly
		// those bytes is somebody else's write, and the pane takes it.
		await modify(harness.app.vault.getFileByPath(HOME)!, unwritten);
		await tick();
		await tick();
		expect(lastNotice()).toContain('changed on disk, so the layout editor reloaded it.');
	});

	/*
	 * **Two writes out at once.** A commit does not wait for the one before it,
	 * so a slow vault can hold two; the file's bytes, the undo stack and
	 * `holds()` have to come out as the file actually is whichever lands.
	 */
	it('keeps onDisk at the actual bytes when two overlapping writes both reject', async () => {
		const modify = harness.app.vault.modify.bind(harness.app.vault);
		const actual = await harness.raw();
		const refusal = refuseWrites(harness);
		holdNextWrite(refusal);
		const max = (value: string) =>
			type(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), value);
		max('20');
		await tick();
		max('21');
		await tick();
		expect(refusal.pending).not.toBeNull();
		refusal.pending!.reject('disk full');
		await tick();
		await tick();
		expect(refusal.calls).toBe(2);
		expect(await harness.raw()).toBe(actual);
		Notice.instances = [];

		// The file's own bytes are the pane's: no reload.
		await modify(harness.app.vault.getFileByPath(HOME)!, actual);
		await tick();
		await tick();
		expect(Notice.instances).toEqual([]);
		// Neither unwritten text is: another writer landing the first one is
		// somebody else's write.
		const first = parseLayout(actual);
		(first.components[1] as ComponentConfig & { max?: string }).max = '20';
		await modify(harness.app.vault.getFileByPath(HOME)!, serialiseLayout(first));
		await tick();
		await tick();
		expect(lastNotice()).toContain('changed on disk, so the layout editor reloaded it.');
	});

	it('leaves no undo step for a rejected write that a later one overtook', async () => {
		const original = await harness.raw();
		const refusal = refuseWrites(harness);
		holdNextWrite(refusal);
		const max = (value: string) =>
			type(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), value);
		max('20');
		await tick();
		max('21');
		await tick();
		refusal.refusing = false;
		refusal.pending!.reject('disk full');
		await tick();
		await tick();
		expect(unsavedBlock(harness)).toBeNull();
		const landed = parseLayout(await harness.raw()).components[1] as ComponentConfig & {
			max?: string;
		};
		expect(landed.max).toBe('21');

		// One undo is the one write that landed: back to the file as it was,
		// never to the "20" that no file ever held.
		expect(await undo(harness)).toBe(true);
		expect(await harness.raw()).toBe(original);
		expect(await undo(harness)).toBe(false);
	});

	/*
	 * **An undo pressed while a write is out.** A step is pushed when its write
	 * lands, so the undo waits for it; otherwise it would pop the step before
	 * the one being written and lose that edit from both stacks.
	 */
	const maxOf = async (from: Harness): Promise<string | undefined> =>
		(parseLayout(await from.raw()).components[1] as ComponentConfig & { max?: string }).max;

	it('undoes the edit whose write is still in flight', async () => {
		const original = await harness.raw();
		const refusal = refuseWrites(harness);
		refusal.refusing = false;
		type(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), '20');
		await settle(harness.pane);
		holdNextWrite(refusal);
		type(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), '21');
		await tick();
		expect(refusal.pending).not.toBeNull();

		const undoing = harness.pane.undo();
		refusal.pending!.resolve();
		expect(await undoing).toBe(true);
		await tick();
		await settle(harness.pane);

		// The "21" that was in flight is what came back out, and the "20"
		// before it is still one undo away.
		expect(await maxOf(harness)).toBe('20');
		await undo(harness);
		await settle(harness.pane);
		expect(await harness.raw()).toBe(original);
		expect(await redo(harness)).toBe(true);
		await settle(harness.pane);
		expect(await maxOf(harness)).toBe('20');
	});

	it('leaves the file and the pane agreeing when an undo out of the unsaved state meets a later write', async () => {
		const original = await harness.raw();
		const refusal = refuseWrites(harness);
		type(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), '20');
		await settle(harness.pane);
		expect(unsavedBlock(harness)).not.toBeNull();
		refusal.refusing = false;
		holdNextWrite(refusal);
		type(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), '21');
		await tick();
		expect(refusal.pending).not.toBeNull();

		const undoing = harness.pane.undo();
		refusal.pending!.resolve();
		expect(await undoing).toBe(true);
		await tick();
		await settle(harness.pane);

		// The write landed "21" and ended the unsaved state, so the undo took
		// that step back: file and pane both hold the original.
		expect(await harness.raw()).toBe(original);
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		expect(control<HTMLInputElement>(harness, 'cfg-hit_points-max').value).toBe('');
		expect(unsavedBlock(harness)).toBeNull();
	});

	it('runs a notice\'s Undo pressed while the edit\'s write is in flight', async () => {
		const original = await harness.raw();
		const refusal = refuseWrites(harness);
		refusal.refusing = false;
		holdNextWrite(refusal);
		Notice.instances = [];
		removeRow(harness, 'armour');
		await tick();
		expect(refusal.pending).not.toBeNull();

		pressNoticeLink();
		refusal.pending!.resolve();
		await tick();
		await tick();
		await settle(harness.pane);

		expect(await harness.raw()).toBe(original);
		expect(Notice.messages).not.toContain(
			'Sheetsmith did not undo: this layout has changed since.',
		);
	});

	it('takes back the undo step a refused write pushed', async () => {
		const original = await harness.raw();
		await relabel(harness, 'Health');
		const saved = await harness.raw();
		const refusal = refuseWrites(harness);
		await relabel(harness, 'Vigour');

		// Out of the unsaved state: back to the last saved bytes, written by nobody.
		const attempts = refusal.calls;
		await undo(harness);
		expect(refusal.calls).toBe(attempts);
		expect(unsavedBlock(harness)).toBeNull();
		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Health');
		expect(await harness.raw()).toBe(saved);

		// The next undo is the saved edit's, not a step the refused attempt left.
		refusal.refusing = false;
		await undo(harness);
		expect(await harness.raw()).toBe(original);
	});

	it('says a refusal once per reason', async () => {
		const refusal = refuseWrites(harness);
		// Edits that rename nothing, since a rename is refused at its field
		// while the block is up.
		const max = (value: string) => {
			type(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), value);
			return settle(harness.pane);
		};
		await max('20');
		await max('21');
		expect(Notice.messages).toEqual(['Sheetsmith could not save this layout: disk full']);
		refusal.message = 'read-only file';
		await max('22');
		expect(Notice.messages).toEqual([
			'Sheetsmith could not save this layout: disk full',
			'Sheetsmith could not save this layout: read-only file',
		]);
	});

	it('undoes to the last save in one step, and redoes every held edit', async () => {
		const original = await harness.raw();
		await relabel(harness, 'Health');
		const saved = await harness.raw();
		const refusal = refuseWrites(harness);
		await relabel(harness, 'Vigour');
		type(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), '20');
		await settle(harness.pane);

		await undo(harness);
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		expect(unsavedBlock(harness)).toBeNull();
		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Health');
		expect(await harness.raw()).toBe(saved);

		Notice.messages = [];
		expect(await redo(harness)).toBe(true);
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Vigour');
		expect(control<HTMLInputElement>(harness, 'cfg-hit_points-max').value).toBe('20');
		// The state begins again, so it says so again.
		expect(Notice.messages).toEqual(['Sheetsmith could not save this layout: disk full']);
		expect(unsavedBlock(harness)).not.toBeNull();

		await undo(harness);
		refusal.refusing = false;
		await undo(harness);
		expect(await harness.raw()).toBe(original);
	});

	it('refuses a rename while the block is up, and lifts it on the save that ends it', async () => {
		await harness.app.vault.create(
			'Aramil.md',
			'---\nsheet-layout: Test sheet\n---\n\n## Hit points\n```sheet\ncurrent: 5\n```\n',
		);
		const refusal = refuseWrites(harness);
		const scans = vi.spyOn(harness.app.vault, 'process');
		// Into the state through an edit that renames nothing.
		type(control<HTMLInputElement>(harness, 'cfg-hit_points-max'), '20');
		await settle(harness.pane);
		expect(unsavedBlock(harness)).not.toBeNull();

		const label = control<HTMLInputElement>(harness, 'label-hit_points');
		type(label, 'Health');
		await settle(harness.pane);
		expect(label.value).toBe('Hit points');
		expect(
			label.parentElement?.querySelector('.sheetsmith-field-error')?.textContent,
		).toBe(
			'Not renamed, because this layout is not saved yet and its character notes cannot be migrated until this layout saves.',
		);
		expect(scans).not.toHaveBeenCalled();

		refusal.refusing = false;
		control<HTMLButtonElement>(harness, 'unsaved-retry').click();
		await tick();
		expect(unsavedBlock(harness)).toBeNull();
		// The same field, with no rebuild in between.
		expect(label.isConnected).toBe(true);
		type(label, 'Health');
		await tick();
		await tick();
		expect(scans).toHaveBeenCalled();
		expect(
			await harness.app.vault.read(harness.app.vault.getFileByPath('Aramil.md')!),
		).toContain('## Health');
	});

	/*
	 * **The async release race.** `release` now waits for a write before it
	 * decides what the file being left keeps, so these are the three orderings
	 * that could land one file's state on another's. Each holds a write open
	 * with a promise the case settles, so the order is the case's and not a
	 * timer's.
	 */
	it('keeps the layout under the path being left when a leave meets its own flush in flight', async () => {
		const refusal = refuseWrites(harness);
		refusal.refusing = false;
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
		// Typed and not committed, so the leave's flush is what writes it.
		const library = control<HTMLTextAreaElement>(harness, 'function-library');
		library.value = 'half(x) = x / 2';
		library.dispatchEvent(new Event('input'));
		holdNextWrite(refusal);

		const leaving = showFile(harness.pane, OTHER);
		await tick();
		await tick();
		expect(refusal.pending).not.toBeNull();
		// Nothing of the next file is drawn while the write is out.
		expect(harness.container.textContent).not.toContain('Other points');
		refusal.pending!.reject('disk full');
		await leaving;
		await tick();

		expect(harness.plugin.unsavedLayouts.peek(HOME)?.text).toContain('half(x) = x / 2');
		expect(harness.plugin.unsavedLayouts.peek(OTHER)).toBeUndefined();
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Other points');
		expect(unsavedBlock(harness)).toBeNull();
		expect(await undo(harness)).toBe(false);
	});

	it('keeps the layout under the path being left when a leave meets Try again in flight', async () => {
		const refusal = refuseWrites(harness);
		await relabel(harness, 'Health');
		holdNextWrite(refusal);
		control<HTMLButtonElement>(harness, 'unsaved-retry').click();
		await tick();
		expect(refusal.pending).not.toBeNull();

		const leaving = showFile(harness.pane, OTHER);
		await tick();
		expect(harness.container.textContent).not.toContain('Other points');
		refusal.pending!.reject('disk full');
		await leaving;
		await tick();

		expect(harness.plugin.unsavedLayouts.peek(HOME)?.text).toContain('"Health"');
		expect(harness.plugin.unsavedLayouts.peek(OTHER)).toBeUndefined();
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		expect(control<HTMLInputElement>(harness, 'label-hit_points').value).toBe('Other points');
		expect(unsavedBlock(harness)).toBeNull();
		expect(await undo(harness)).toBe(false);
	});

	it('writes once and keeps nothing when Try again lands after the leave began', async () => {
		const refusal = refuseWrites(harness);
		await relabel(harness, 'Health');
		refusal.refusing = false;
		holdNextWrite(refusal);
		const before = refusal.calls;
		control<HTMLButtonElement>(harness, 'unsaved-retry').click();
		await tick();

		const leaving = showFile(harness.pane, OTHER);
		await tick();
		refusal.pending!.resolve();
		await leaving;
		await tick();

		expect(harness.plugin.unsavedLayouts.peek(HOME)).toBeUndefined();
		expect((await harness.stored()).components[1]?.label).toBe('Health');
		// Coming back writes nothing either: there is nothing kept to put back.
		await showFile(harness.pane, HOME);
		await settle(harness.pane);
		expect(refusal.calls).toBe(before + 1);
		expect(unsavedBlock(harness)).toBeNull();
	});
});

describe('Set to a formula, before its expression', () => {
	beforeEach(async () => {
		const layout = fixture();
		const pool = layout.components.find((c) => c.id === 'hit_points')!;
		pool.reset = [{ trigger: 'Long rest', action: 'full' }];
		harness = await open(layout);
		Notice.messages = [];
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
	});

	it('writes nothing, says nothing, and asks for the expression where it is typed', async () => {
		const before = await harness.raw();
		const wrote = writes(harness);
		choose(control<HTMLSelectElement>(harness, 'reset-action-hit_points-0'), 'formula');
		await settle(harness.pane);

		expect(wrote()).toBe(0);
		expect(await harness.raw()).toBe(before);
		expect(Notice.messages).toEqual([]);
		expect(control<HTMLSelectElement>(harness, 'reset-action-hit_points-0').value).toBe(
			'formula',
		);
		const to = control<HTMLInputElement>(harness, 'reset-to-hit_points-0');
		expect(to.value).toBe('');
		expect(to.parentElement?.querySelector('.sheetsmith-field-error')?.textContent).toBe(
			'A formula reset needs an expression.',
		);
		expect(document.activeElement).toBe(to);
		expect(unsavedBlock(harness)).toBeNull();
	});

	it('writes the action and its expression together, as one undo step', async () => {
		const before = await harness.raw();
		choose(control<HTMLSelectElement>(harness, 'reset-action-hit_points-0'), 'formula');
		await settle(harness.pane);
		const wrote = writes(harness);
		type(control<HTMLInputElement>(harness, 'reset-to-hit_points-0'), 'level * 2');
		await settle(harness.pane);

		expect(wrote()).toBe(1);
		expect((await harness.stored()).components[1]?.reset).toEqual([
			{ trigger: 'Long rest', action: 'formula', to: 'level * 2' },
		]);
		await undo(harness);
		expect(await harness.raw()).toBe(before);
	});

	it('writes another action chosen instead', async () => {
		choose(control<HTMLSelectElement>(harness, 'reset-action-hit_points-0'), 'formula');
		await settle(harness.pane);
		choose(control<HTMLSelectElement>(harness, 'reset-action-hit_points-0'), 'empty');
		await settle(harness.pane);
		expect((await harness.stored()).components[1]?.reset).toEqual([
			{ trigger: 'Long rest', action: 'empty' },
		]);
		expect(has(harness, 'reset-to-hit_points-0')).toBe(false);
	});

	it('writes at once on a binding that kept its expression', async () => {
		harness = await open({
			...fixture(),
			components: fixture().components.map((c) =>
				c.id === 'hit_points'
					? { ...c, reset: [{ trigger: 'Long rest', action: 'full', to: 'level' }] }
					: c,
			),
		});
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		choose(control<HTMLSelectElement>(harness, 'reset-action-hit_points-0'), 'formula');
		await settle(harness.pane);
		expect((await harness.stored()).components[1]?.reset).toEqual([
			{ trigger: 'Long rest', action: 'formula', to: 'level' },
		]);
	});
});

/*
 * Renaming a component's id from its **ID** row
 * (`docs/features/component-id-rename.md`). What a rename rewrites, and what it
 * refuses, is `id-rename.test.ts`'s over layouts built there; which notes it
 * names is `id-rename-report.test.ts`'s. What is here is the half only the pane
 * owns: the row, the one write and its one undo step, the posture that has to
 * follow the id across the commit, an undo and a redo, the notice, and the
 * label staying a separate thing.
 */
describe('renaming a component id', () => {
	/** The spec's vault fixture, as one layout. */
	function idRenames(): Layout {
		return {
			name: 'Id renames',
			columns: 12,
			components: [
				{
					id: 'id_renames',
					type: 'group',
					label: 'Id renames group',
					position: { col: 1, row: 1, width: 12, height: 4 },
					children: [
						{
							id: 'level',
							type: 'card',
							label: 'Level',
							position: { col: 1, row: 1, width: 2, height: 1 },
						},
						{
							id: 'prof',
							type: 'card',
							label: 'Proficiency',
							position: { col: 3, row: 1, width: 2, height: 1 },
							derived: 'ceil(level / 4) + 1',
						} as ComponentConfig,
						{
							id: 'pool',
							type: 'pool',
							label: 'HP',
							position: { col: 5, row: 1, width: 2, height: 1 },
							max: 'level * 8 + mod.pool',
						} as ComponentConfig,
						{
							id: 'inventory',
							type: 'table',
							label: 'Inventory',
							position: { col: 1, row: 2, width: 6, height: 2 },
							rowHeader: 'Item',
							openRows: true,
							columns: [
								{ key: 'Weight', type: 'number' },
								{ key: 'Qty', type: 'number' },
								{ key: 'Effect', type: 'modifier' },
								{ key: 'Burden', type: 'computed', formula: 'Weight * Qty + level' },
							],
						} as ComponentConfig,
					],
				},
			],
			functions: ['tier(x) = x + level', 'scale(prof) = prof * 2', 'bulk = sum(inventory, Qty * prof)'],
			modifiers: [
				{ name: 'Ring of vigour', target: 'pool', amount: 'prof', when: 'level >= 3' },
			],
			promotedFields: [{ name: 'pool', property: 'hp' }],
		};
	}

	const CHARACTER =
		'---\nsheet-layout: Id renames\n---\n\n## Inventory\n\n| Item | Weight | Qty | Effect |\n|---|---|---|---|\n| Amulet | 1 | 1 | pool += 2 when level >= 5 |\n| Charm | 1 | 1 | Ring of vigour |\n';

	/** Select a component and commit a new id in its own field, with focus in it. */
	async function renameId(from: Harness, id: string, to: string): Promise<HTMLInputElement> {
		control(from, `edit-${id}`).click();
		await settle(from.pane);
		const field = control<HTMLInputElement>(from, `id-${id}`);
		field.focus();
		type(field, to);
		await settle(from.pane);
		await tick();
		return field;
	}

	/** The focus token of whatever has focus in the pane. */
	function focused(from: Harness): string | undefined {
		const active = from.container.ownerDocument.activeElement;
		return active instanceof HTMLElement ? active.dataset.sheetsmithFocus : undefined;
	}

	beforeEach(async () => {
		harness = await open(idRenames());
		Notice.messages = [];
		Notice.instances = [];
	});

	it('draws the id as the first row of the form, described by what it publishes', async () => {
		control(harness, 'edit-pool').click();
		await settle(harness.pane);
		const field = control<HTMLInputElement>(harness, 'id-pool');
		expect(field.value).toBe('pool');
		expect(field.spellcheck).toBe(false);
		const row = field.closest('.setting-item');
		expect(row?.querySelector('.setting-item-name')?.textContent).toBe('ID');
		// Name, description, field, as Label's and Key's rows read: the
		// description is in the info column, which comes before the control.
		const info = row?.querySelector('.setting-item-info');
		const description = info?.querySelector('.setting-item-description');
		expect(description?.classList.contains('sheetsmith-component-reference')).toBe(true);
		expect(row?.querySelector('.setting-item-control')?.contains(field)).toBe(true);
		const position = info?.compareDocumentPosition(field) ?? 0;
		expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		const text = description?.textContent ?? '';
		expect(text).toContain('Formulas read this component as');
		expect(text.endsWith('Renaming the ID updates every formula in this layout that reads it.')).toBe(true);
		// Above Label: the id is what the inventory names.
		const form = harness.container.querySelector('.sheetsmith-editor-panel');
		const rows = Array.from(form?.querySelectorAll('.setting-item-name') ?? []).map(
			(el) => el.textContent,
		);
		expect(rows.indexOf('ID')).toBeLessThan(rows.indexOf('Label'));
		expect(rows.indexOf('ID')).toBeGreaterThanOrEqual(0);
	});

	it('says only that formulas cannot read a component that publishes nothing', async () => {
		control(harness, 'edit-id_renames').click();
		await settle(harness.pane);
		const field = control<HTMLInputElement>(harness, 'id-id_renames');
		expect(
			field.closest('.setting-item')?.querySelector('.setting-item-description')?.textContent,
		).toBe('Formulas cannot read this component.');
	});

	it('renames the component and every place that reads it, in one write, and says so', async () => {
		const count = writes(harness);
		await renameId(harness, 'pool', 'hp');

		const stored = await harness.stored();
		const group = stored.components[0]?.children ?? [];
		expect(group.find((config) => config.label === 'HP')?.id).toBe('hp');
		expect((group.find((config) => config.label === 'HP') as unknown as { max: string }).max).toBe(
			'level * 8 + mod.hp',
		);
		expect(stored.modifiers?.[0]?.target).toBe('hp');
		expect(stored.promotedFields?.[0]?.name).toBe('hp');
		expect(count()).toBe(1);
		expect(lastNotice()).toBe(
			'Renamed "pool" to "hp" and updated the 3 places that read it. Undo',
		);
	});

	it('carries the compendium names with it, and takes them back in the same step', async () => {
		harness = await open({
			...idRenames(),
			compendium: { system: 'emberfall', names: { vigour: 'pool' } },
		});
		const before = await harness.raw();
		await renameId(harness, 'pool', 'hp');
		expect((await harness.stored()).compendium?.names).toEqual({ vigour: 'hp' });
		expect(await undo(harness)).toBe(true);
		await tick();
		expect(await harness.raw()).toBe(before);
	});

	it('keeps the component selected and focus on its id, through an undo and a redo', async () => {
		const before = await harness.raw();
		await renameId(harness, 'pool', 'hp');
		expect(harness.pane.selection).toBe('hp');
		expect(focused(harness)).toBe('id-hp');
		expect(control<HTMLInputElement>(harness, 'id-hp').value).toBe('hp');

		expect(await undo(harness)).toBe(true);
		await tick();
		expect(await harness.raw()).toBe(before);
		expect(harness.pane.selection).toBe('pool');
		expect(focused(harness)).toBe('id-pool');

		expect(await redo(harness)).toBe(true);
		await tick();
		expect(harness.pane.selection).toBe('hp');
		expect(focused(harness)).toBe('id-hp');
		expect((await harness.stored()).modifiers?.[0]?.target).toBe('hp');
	});

	it('undoes from the notice, under the old id', async () => {
		const before = await harness.raw();
		await renameId(harness, 'pool', 'hp');
		pressNoticeLink();
		await tick();
		await tick();
		expect(await harness.raw()).toBe(before);
		expect(harness.pane.selection).toBe('pool');
	});

	it('keeps a collapsed container collapsed and selected, and after undo', async () => {
		control(harness, 'tree-disclosure-id_renames').click();
		await settle(harness.pane);
		expect(harness.pane.collapsed.has('id_renames')).toBe(true);

		await renameId(harness, 'id_renames', 'ids');
		expect(harness.pane.selection).toBe('ids');
		expect([...harness.pane.collapsed]).toEqual(['ids']);

		expect(focused(harness)).toBe('id-ids');

		await undo(harness);
		await tick();
		expect(harness.pane.selection).toBe('id_renames');
		expect([...harness.pane.collapsed]).toEqual(['id_renames']);
		expect(focused(harness)).toBe('id-id_renames');

		await redo(harness);
		await tick();
		expect(harness.pane.selection).toBe('ids');
		expect([...harness.pane.collapsed]).toEqual(['ids']);
		expect(focused(harness)).toBe('id-ids');
	});

	it('refuses an id the rename cannot make, puts the old one back, and writes nothing', async () => {
		const count = writes(harness);
		const field = await renameId(harness, 'level', 'x');
		const shown = control<HTMLInputElement>(harness, 'id-level');
		expect(shown.value).toBe('level');
		expect(shown.parentElement?.querySelector('.sheetsmith-field-error')?.textContent).toBe(
			'"x" is a parameter of tier(), which reads "level", so that read would stop reaching this component.',
		);
		expect(field.value).toBe('level');
		expect(count()).toBe(0);
		expect(Notice.instances).toEqual([]);
	});

	for (const [to, sentence] of [
		['', 'An id is required.'],
		['armour-class', 'An id is letters, digits and underscores, and does not start with a digit.'],
		['mod', '"mod" is where modifier slots live, so a component cannot use it.'],
		['self', '"self" means a roster\'s own rows, so a component cannot use it.'],
		['true', '"true" is a value, so formulas reading it would never reach this component.'],
		['prof', '"prof" is already another component\'s id.'],
		[
			'Qty',
			'Inventory reads "Qty" as one of its own names, so its formula reading "level" would stop reaching this component.',
		],
	] as const) {
		it(`shows its own sentence for "${to}" under the field`, async () => {
			await renameId(harness, 'level', to);
			const shown = control<HTMLInputElement>(harness, 'id-level');
			expect(shown.value).toBe('level');
			expect(shown.parentElement?.querySelector('.sheetsmith-field-error')?.textContent).toBe(
				sentence,
			);
			expect((await harness.stored()).components[0]?.children?.[0]?.id).toBe('level');
		});
	}

	it('refuses a zero-parameter function some formula reads bare, and writes nothing', async () => {
		const layout = idRenames();
		layout.components.push({
			id: 'carried',
			type: 'card',
			label: 'Carried',
			position: { col: 1, row: 6, width: 2, height: 1 },
			derived: 'bulk + 1',
		} as ComponentConfig);
		harness = await open(layout);
		const count = writes(harness);
		await renameId(harness, 'level', 'bulk');
		const shown = control<HTMLInputElement>(harness, 'id-level');
		expect(shown.value).toBe('level');
		expect(shown.parentElement?.querySelector('.sheetsmith-field-error')?.textContent).toBe(
			'"bulk" is a function this layout defines, so every formula reading it would read this component instead.',
		);
		expect(count()).toBe(0);
	});

	it('refuses at a per-row argument, naming the aggregate and where it is', async () => {
		await renameId(harness, 'prof', 'Qty');
		expect(
			control(harness, 'id-prof').parentElement?.querySelector('.sheetsmith-field-error')
				?.textContent,
		).toBe(
			'"Qty" is also a column on Inventory, and sum(inventory, …) in bulk reads it from each row, so this rename cannot tell which one it means. Rename that column first, or the component to something else.',
		);
	});

	it('refuses while the layout is not saved, through the rename gate', async () => {
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
		refuseWrites(harness, harness.path);
		type(control<HTMLInputElement>(harness, 'layout-columns'), '10');
		await settle(harness.pane);
		await renameId(harness, 'pool', 'hp');
		expect(
			control(harness, 'id-pool').parentElement?.querySelector('.sheetsmith-field-error')
				?.textContent,
		).toBe(
			'Not renamed, because this layout is not saved yet and its character notes cannot be migrated until this layout saves.',
		);
	});

	it('names a rule the id breaks before the unsaved gate', async () => {
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
		refuseWrites(harness, harness.path);
		type(control<HTMLInputElement>(harness, 'layout-columns'), '10');
		await settle(harness.pane);
		await renameId(harness, 'pool', 'prof');
		expect(
			control(harness, 'id-pool').parentElement?.querySelector('.sheetsmith-field-error')
				?.textContent,
		).toBe('"prof" is already another component\'s id.');
	});

	it('names the notes whose modifier cells still read the old id, and writes none of them', async () => {
		await harness.app.vault.create('Characters/Id renames.md', CHARACTER);
		await harness.app.vault.create(
			'Characters/Plain.md',
			'---\nsheet-layout: Id renames\n---\n\n## Inventory\n\n| Item | Weight | Qty | Effect |\n|---|---|---|---|\n| Rope | 1 | 1 | Ring of vigour |\n',
		);
		const process = vi.spyOn(harness.app.vault, 'process');
		const modified: string[] = [];
		const modify = harness.app.vault.modify.bind(harness.app.vault);
		harness.app.vault.modify = async (file, content) => {
			modified.push(file.path);
			return modify(file, content);
		};

		await renameId(harness, 'pool', 'hp');
		expect(lastNotice()).toBe(
			'Renamed "pool" to "hp" and updated the 3 places that read it. 1 character note still reads "pool" in modifier cells: Id renames. Change those by hand. Undo',
		);
		expect(process).not.toHaveBeenCalled();
		expect(modified).toEqual([harness.path]);
		expect(
			await harness.app.vault.read(harness.app.vault.getFileByPath('Characters/Id renames.md')!),
		).toBe(CHARACTER);
	});

	it('says nothing for a rename nothing reads', async () => {
		await renameId(harness, 'id_renames', 'ids');
		expect(Notice.instances).toEqual([]);
		expect((await harness.stored()).components[0]?.id).toBe('ids');
	});

	it('leaves the label and every note heading alone, and a label commit leaves the id alone', async () => {
		await harness.app.vault.create('Characters/Id renames.md', CHARACTER);
		await renameId(harness, 'inventory', 'bag');
		const bag = (await harness.stored()).components[0]?.children?.find((c) => c.id === 'bag');
		expect(bag?.label).toBe('Inventory');
		expect(
			await harness.app.vault.read(harness.app.vault.getFileByPath('Characters/Id renames.md')!),
		).toBe(CHARACTER);

		Notice.instances = [];
		Notice.messages = [];
		type(control<HTMLInputElement>(harness, 'label-bag'), 'Pack');
		await settle(harness.pane);
		await tick();
		const pack = (await harness.stored()).components[0]?.children?.find((c) => c.label === 'Pack');
		expect(pack?.id).toBe('bag');
		// The label's own migration speaks, and nothing about ids does.
		expect(Notice.messages.join(' ')).not.toContain('"bag"');
		const labelRow = control(harness, 'label-bag').closest('.setting-item');
		expect(labelRow?.textContent?.toLowerCase()).not.toContain(' id');
	});
});

/*
 * The pane's own wiring of the canvas's markdown pass
 * (`docs/features/canvas-renders-markdown.md`, Question 1): the open layout
 * file's path and the plugin's own vault, through `view/link-resolution.ts`.
 * `canvas.test.ts` drives the pass against a fake host that resolves nothing,
 * so this is the one case where the production answer is asked.
 */
describe('prose on the pane\'s canvas', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('renders against the open layout file, and resolves its links against the vault', async () => {
		// A renderer drawing two anchors whatever it is handed, as the app draws a
		// wikilink: one to a note the vault holds, one to a note nobody wrote.
		const render = vi
			.spyOn(MarkdownRenderer, 'render')
			.mockImplementation(async (_app, _markdown, into) => {
				await Promise.resolve();
				const p = into.createEl('p');
				for (const target of ['Sample note', 'Nobody wrote this']) {
					p.createEl('a', { cls: 'internal-link', text: target, attr: { href: target, 'data-href': target } });
				}
			});
		const layout = fixture();
		layout.components.push({
			id: 'backstory',
			type: 'rich-text',
			label: 'Backstory',
			position: { col: 1, row: 20, width: 6, height: 3 },
		});
		harness = await open(layout);
		await harness.app.vault.create('Sample note.md', '');
		await harness.redraw();
		await tick();

		const anchors = Array.from(
			harness.container.querySelectorAll<HTMLElement>(
				'.sheetsmith-editor-canvas .sheetsmith-rich-text-rendered a.internal-link',
			),
		);
		const unresolved = (target: string) =>
			anchors.find((anchor) => anchor.dataset.href === target)?.classList.contains('is-unresolved');
		expect(anchors.length).toBeGreaterThan(1);
		expect(unresolved('Sample note')).toBe(false);
		expect(unresolved('Nobody wrote this')).toBe(true);
		expect(render).toHaveBeenCalled();
		for (const call of render.mock.calls) expect(call[3]).toBe(harness.path);
	});
});

/*
 * The Modifiers report naming what the notes on this layout use and the layout
 * does not declare (`docs/features/undeclared-modifier-report.md`). Which names
 * a scan collects is `undeclared-modifier-report.test.ts`'s, and where the lines
 * sit in the report is `modifier-definitions-field.test.ts`'s. What is here is
 * the half only the pane owns: when a scan runs, the flush before it, the cached
 * result a rename and an undo read, a late result refilling the report and
 * nothing else, and the report's live region staying one node.
 */
describe('names the notes use and the layout does not declare', () => {
	const NAME = 'Undeclared';

	function undeclared(): Layout {
		return {
			name: NAME,
			columns: 12,
			components: [
				{
					id: 'ac',
					type: 'card',
					label: 'Armour class',
					position: { col: 1, row: 1, width: 2, height: 1 },
					derived: '10 + mod.self',
				} as ComponentConfig,
				{
					id: 'features',
					type: 'record-set',
					label: 'Features',
					position: { col: 1, row: 2, width: 6, height: 3 },
					recordName: 'Feature',
					fields: [{ key: 'Modifiers', type: 'modifier' }],
				} as ComponentConfig,
			],
			modifiers: [
				{ name: 'Alert', target: 'ac', amount: '1' },
				{ name: 'Bark Skin', target: 'ac', amount: '2' },
			],
		};
	}

	/** A note on the layout whose Features hold these records and their parts. */
	function note(entries: [string, string][], layout = NAME): string {
		const body = entries
			.map(([name, parts]) => `### ${name}\n\`\`\`sheet\nModifiers: ${parts}\n\`\`\`\n`)
			.join('\n');
		return `---\nsheet-layout: ${layout}\n---\n\n## Features\n\n${body}`;
	}

	/** The two fixture notes the spec's vault check uses, as one vault. */
	async function notes(app: App): Promise<void> {
		await app.vault.create(
			'Characters/Undeclared modifiers.md',
			note([
				['War Caster', 'War Caster'],
				['Alert', 'Alert'],
			]),
		);
		await app.vault.create(
			'Characters/Undeclared modifiers 2.md',
			note([['Gifts', 'War Caster; Bless; ac += 1']]),
		);
	}

	/**
	 * Hold every read of a note until `release`, so a case can look at the pane
	 * with a scan in flight. The layout file's own read is never held.
	 */
	function holdNoteReads(app: App): { release: () => void; reads: string[] } {
		let open: () => void = () => undefined;
		let gate = new Promise<void>((resolve) => {
			open = resolve;
		});
		const reads: string[] = [];
		const read = app.vault.read.bind(app.vault);
		app.vault.read = async (file) => {
			if (file.path.endsWith('.md')) {
				reads.push(file.path);
				await gate;
			}
			return read(file);
		};
		return {
			reads,
			release: () => {
				open();
				gate = Promise.resolve();
			},
		};
	}

	const report = (from: Harness): HTMLElement =>
		from.container.querySelector('.sheetsmith-list-modifiers ~ .sheetsmith-field-problems') as HTMLElement;

	/**
	 * The report's undeclared lines, leaving the definitions' own problems out:
	 * each one's sentence, without the `From character notes` locator before it.
	 */
	const lines = (from: Harness): string[] =>
		Array.from(report(from).querySelectorAll('.sheetsmith-field-problem'))
			.filter((one) => one.firstElementChild?.textContent === 'From character notes')
			.map((one) => one.lastElementChild?.textContent ?? '');

	const opening = (line: string): string => line.slice(0, line.indexOf(' is not'));

	/** The pane's own live region, beside the content every redraw empties (§6). */
	const live = (from: Harness): HTMLElement =>
		from.pane.containerEl.querySelector('.sheetsmith-editor-live') as HTMLElement;

	/** Every node taken out of the pane from now on, to prove the region never is. */
	function watchRemovals(from: Harness): { removed: Node[]; stop: () => void } {
		const removed: Node[] = [];
		const observer = new MutationObserver((records) => {
			for (const record of records) removed.push(...Array.from(record.removedNodes));
		});
		observer.observe(from.pane.containerEl, { childList: true, subtree: true });
		return { removed, stop: () => observer.disconnect() };
	}

	/** Whether `region`, or anything holding it, was taken out of the document. */
	const takenOut = (removed: Node[], region: Node): boolean =>
		removed.some((node) => node === region || node.contains(region));

	async function showLayout(from: Harness): Promise<void> {
		control(from, `edit-${SHEET_DESTINATION}`).click();
		await settle(from.pane);
	}

	async function renameDefinition(from: Harness, index: number, to: string): Promise<void> {
		const field = control<HTMLInputElement>(from, `modifier-${index}-name`);
		field.focus();
		type(field, to);
		await settle(from.pane);
		await tick();
	}

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('names the undeclared names once the scan at open lands, and says them once in the pane\'s region', async () => {
		let held: ReturnType<typeof holdNoteReads> | null = null;
		harness = await open(undeclared(), async (app) => {
			await notes(app);
			held = holdNoteReads(app);
		});
		const say = vi.spyOn(harness.pane, 'say');
		await showLayout(harness);
		const region = live(harness);
		const watch = watchRemovals(harness);
		expect(region.getAttribute('aria-live')).toBe('polite');
		expect(lines(harness)).toEqual([]);
		expect(report(harness).textContent).toBe('2 modifiers defined.');
		// The first paint sets what the report is compared against, and says nothing.
		expect(say.mock.calls.filter(([text]) => text !== '')).toEqual([]);

		(held as unknown as ReturnType<typeof holdNoteReads>).release();
		await tick();
		await tick();
		expect(lines(harness)).toEqual([
			'"Bless" is not a modifier this layout declares, and 1\u00a0character\u00a0note names it in modifier cells: Undeclared modifiers 2. Add a modifier with that name, or change that note by hand.',
			'"War Caster" is not a modifier this layout declares, and 2\u00a0character\u00a0notes name it in modifier cells: Undeclared modifiers 2, Undeclared modifiers. Add a modifier with that name, or change those notes by hand.',
		]);
		// Vault-path order, `idRenameMessage`'s rule: a space sorts before the dot.
		expect(report(harness).lastElementChild?.textContent).toBe('2 modifiers defined.');
		expect(live(harness)).toBe(region);
		// Only the rows that are new: the count line was there at first paint.
		expect(region.textContent).toBe(lines(harness).join(' '));

		// A redraw for any reason keeps the region where it is and says nothing again.
		say.mockClear();
		await harness.redraw();
		expect(lines(harness)).toHaveLength(2);
		expect(say).not.toHaveBeenCalled();
		expect(takenOut(watch.removed, region)).toBe(false);
		expect(region.isConnected).toBe(true);
		watch.stop();
	});

	it('draws a renamed name\'s line from the cached result on the next paint, and undo takes it away', async () => {
		harness = await open(undeclared(), notes);
		await showLayout(harness);
		await tick();
		const region = live(harness);
		expect(lines(harness).map(opening)).toEqual(['"Bless"', '"War Caster"']);

		// The rescan is held, so what the paint shows is the cached result.
		const say = vi.spyOn(harness.pane, 'say');
		const held = holdNoteReads(harness.app);
		await renameDefinition(harness, 0, 'Alertness');
		expect(lines(harness).map(opening)).toEqual(['"Alert"', '"Bless"', '"War Caster"']);
		expect(lines(harness)[0]).toContain('1\u00a0character\u00a0note names it in modifier cells: Undeclared modifiers.');
		// Said at the paint that drew it, in the region that was already there.
		expect(say).toHaveBeenCalledTimes(1);
		// The one new row, not the report again.
		expect(say.mock.calls[0]?.[0]).toBe(lines(harness)[0]);
		expect(region.textContent).toBe(say.mock.calls[0]?.[0]);
		held.release();
		await tick();
		await tick();
		expect(lines(harness).map(opening)).toEqual(['"Alert"', '"Bless"', '"War Caster"']);
		// The rescan found the same, so nothing more is said.
		expect(say).toHaveBeenCalledTimes(1);

		await undo(harness);
		expect(lines(harness).map(opening)).toEqual(['"Bless"', '"War Caster"']);
		// Only a row went, so the count line acknowledges it.
		expect(say).toHaveBeenCalledTimes(2);
		expect(say.mock.calls[1]?.[0]).toBe('2 modifiers defined.');
		expect(live(harness)).toBe(region);
	});

	it('flushes the open sheets and reads the notes again after a rename or a removal, never after an add', async () => {
		harness = await open(undeclared(), notes);
		await showLayout(harness);
		await tick();
		const order: string[] = [];
		const flush = vi.spyOn(harness.pane, 'flushSheets').mockImplementation(async () => {
			order.push('flush');
		});
		const read = harness.app.vault.read.bind(harness.app.vault);
		harness.app.vault.read = async (file) => {
			if (file.path.endsWith('.md')) order.push(`read ${file.basename}`);
			return read(file);
		};

		const add = Array.from(harness.container.querySelectorAll('button')).find(
			(one) => one.textContent === 'Add modifier',
		) as HTMLButtonElement;
		add.click();
		await settle(harness.pane);
		await tick();
		expect(flush).not.toHaveBeenCalled();
		expect(order).toEqual([]);

		// A name typed on a sheet a moment before is in the flush, then the read.
		harness.app.vault.read = async (file) => {
			if (file.path.endsWith('.md')) order.push(`read ${file.basename}`);
			return read(file);
		};
		flush.mockImplementation(async () => {
			order.push('flush');
			const typed = harness.app.vault.getFileByPath('Characters/Undeclared modifiers.md')!;
			await harness.app.vault.modify(
				typed,
				note([
					['War Caster', 'War Caster; Inspired'],
					['Alert', 'Alert'],
				]),
			);
		});
		await renameDefinition(harness, 1, 'Barkskin');
		await tick();
		expect(order[0]).toBe('flush');
		expect(order.slice(1).sort()).toEqual(['read Undeclared modifiers', 'read Undeclared modifiers 2']);
		expect(lines(harness).map(opening)).toEqual(['"Bless"', '"Inspired"', '"War Caster"']);

		order.length = 0;
		control<HTMLButtonElement>(harness, 'modifier-Alert-remove').click();
		// It carries an amount, so the removal asks first.
		pressModalButton('Remove');
		await settle(harness.pane);
		await tick();
		await tick();
		expect(order[0]).toBe('flush');
		expect(order).toContain('read Undeclared modifiers');
		expect(lines(harness).map(opening)).toEqual(['"Alert"', '"Bless"', '"Inspired"', '"War Caster"']);
	});

	it('refills only the report when a scan lands while a Name field holds typed text', async () => {
		let held: ReturnType<typeof holdNoteReads> | null = null;
		harness = await open(undeclared(), async (app) => {
			await notes(app);
			held = holdNoteReads(app);
		});
		await showLayout(harness);
		const field = control<HTMLInputElement>(harness, 'modifier-0-name');
		field.focus();
		field.value = 'Alertn';
		const list = harness.container.querySelector('.sheetsmith-list-modifiers');

		(held as unknown as ReturnType<typeof holdNoteReads>).release();
		await tick();
		await tick();
		expect(lines(harness)).toHaveLength(2);
		expect(harness.container.ownerDocument.activeElement).toBe(field);
		expect(field.value).toBe('Alertn');
		expect(harness.container.querySelector('.sheetsmith-list-modifiers')).toBe(list);
	});

	it('drops a result for a file the pane no longer shows', async () => {
		let held: ReturnType<typeof holdNoteReads> | null = null;
		harness = await open(undeclared(), async (app) => {
			await notes(app);
			await app.vault.create(
				`${LAYOUT_FOLDER}/Other.sheetsmith`,
				serialiseLayout({ ...undeclared(), name: 'Other' }),
			);
			held = holdNoteReads(app);
		});
		await showLayout(harness);
		await showFile(harness.pane, `${LAYOUT_FOLDER}/Other.sheetsmith`);
		await showLayout(harness);
		(held as unknown as ReturnType<typeof holdNoteReads>).release();
		await tick();
		await tick();
		// Other's own notes are none, and Undeclared's result never lands here.
		expect(lines(harness)).toEqual([]);
		expect(report(harness).textContent).toBe('2 modifiers defined.');
	});

	it('never reads the notes of a file that is not its name\'s layout', async () => {
		harness = await open(undeclared(), notes);
		await harness.app.vault.create(
			`Elsewhere/${NAME}.sheetsmith`,
			serialiseLayout({ ...undeclared(), modifiers: [] }),
		);
		const read = vi.spyOn(harness.app.vault, 'read');
		await showFile(harness.pane, `Elsewhere/${NAME}.sheetsmith`);
		await showLayout(harness);
		await tick();
		expect(read.mock.calls.map(([file]) => file.path).filter((path) => path.endsWith('.md'))).toEqual([]);
		expect(lines(harness)).toEqual([]);
	});

	it('keeps the pane\'s region in the document across a rescan, a rename\'s redraw and a component\'s form', async () => {
		harness = await open(undeclared(), notes);
		await showLayout(harness);
		await tick();
		const region = live(harness);
		const watch = watchRemovals(harness);
		await renameDefinition(harness, 0, 'Alertness');
		await tick();
		expect(lines(harness).map(opening)).toEqual(['"Alert"', '"Bless"', '"War Caster"']);
		control(harness, 'edit-ac').click();
		await settle(harness.pane);
		await showLayout(harness);
		expect(live(harness)).toBe(region);
		expect(region.isConnected).toBe(true);
		expect(takenOut(watch.removed, region)).toBe(false);
		// The report itself is rebuilt with every redraw, which is why it is not the region.
		expect(watch.removed.length).toBeGreaterThan(0);
		watch.stop();
	});

	it('draws no lines once a whole scan throws, at open and on a rescan', async () => {
		harness = await open(undeclared(), notes);
		await showLayout(harness);
		await tick();
		expect(lines(harness)).toHaveLength(2);

		// A rescan that throws takes the lines away rather than leaving stale ones.
		const flush = vi.spyOn(harness.pane, 'flushSheets').mockRejectedValue(new Error('no vault'));
		await renameDefinition(harness, 0, 'Alertness');
		await tick();
		await tick();
		expect(flush).toHaveBeenCalled();
		expect(lines(harness)).toEqual([]);
		expect(report(harness).textContent).toBe('2 modifiers defined.');
	});

	it('draws no lines where the scan at open throws', async () => {
		harness = await open(undeclared(), async (app) => {
			await notes(app);
			// Not a note that will not read, which is counted and reported, but
			// the walk itself failing.
			app.vault.getMarkdownFiles = () => {
				throw new Error('no vault');
			};
		});
		await showLayout(harness);
		await tick();
		await tick();
		expect(lines(harness)).toEqual([]);
		expect(report(harness).textContent).toBe('2 modifiers defined.');
	});
});
