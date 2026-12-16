// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type SheetsmithPlugin from '../main';
import { takeSnapshot } from '../snapshots';
import { App, MarkdownView, TFile, WorkspaceLeaf } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';
import { loadPlugin } from '../test/plugin-shell';
import { triggerActionShown } from '../test/sheet-on-note';
import { openView, showFile } from '../test/workspace';
import { closeAnchoredPanel } from '../ui/anchored-panel';
import { SheetView } from './sheet-view';
import { VIEW_TYPE_SNAPSHOT } from './snapshot-view-type';

/*
 * A sheet comparing with one of its snapshots (`docs/features/snapshot-compare.md`
 * § Entering compare, § Read-only, and the save guard, § Leaving compare),
 * driven through the snapshots window on a snapshot the take itself wrote,
 * under a layout that changed after it was taken.
 */

const AT = (row: number) => ({ col: 1, row, width: 6, height: 3 });
const FROZEN = {
	name: 'L',
	triggers: ['Long rest'],
	promotedFields: [{ name: 'level', property: 'level' }],
	components: [
		{ id: 'level', type: 'card', label: 'Level', position: AT(1) },
		{ id: 'prof', type: 'card', label: 'Proficiency bonus', derived: '2 + floor((level - 1) / 4)', position: AT(4) },
		{ id: 'speed', type: 'card', label: 'Speed', position: AT(7) },
		{ id: 'hp', type: 'pool', label: 'Hit points', max: 'level * 8', position: AT(10) },
		{ id: 'armor', type: 'card', label: 'Armor class', derived: '10 + level', position: AT(13) },
		{
			id: 'pages',
			type: 'tab-set',
			label: 'Pages',
			position: AT(16),
			children: [
				{ id: 'notes', type: 'rich-text', label: 'Notes', position: AT(1) },
				{
					id: 'features',
					type: 'record-set',
					label: 'Features',
					position: AT(1),
					fields: [{ key: 'Uses', type: 'number' }],
				},
			],
		},
		// Sums the Record set: a struck record must change no number.
		{ id: 'uses', type: 'card', label: 'Total uses', derived: 'sum(features, Uses)', position: AT(19) },
		{ id: 'slots', type: 'track', label: 'Conditions', rows: [{ key: 'Concentrating', count: 1 }], position: AT(22) },
	],
};
/** A component of the frozen layout, by its place. */
function frozenAt(at: number): (typeof FROZEN.components)[number] {
	const found = FROZEN.components[at];
	if (found === undefined) throw new Error(`no component at ${at}`);
	return found;
}
/** Today's: Inspiration added, Speed removed, Armor class's formula changed, functions added. */
const TODAY = {
	...FROZEN,
	functions: ['half(x) = floor(x / 2)'],
	components: [
		frozenAt(0),
		frozenAt(1),
		{ id: 'inspiration', type: 'card', label: 'Inspiration', position: AT(7) },
		frozenAt(3),
		{ id: 'armor', type: 'card', label: 'Armor class', derived: '12 + level', position: AT(13) },
		frozenAt(5),
		frozenAt(6),
		frozenAt(7),
	],
};
const CHARACTER = 'Characters/Mira.md';

function characterText(level: string, features: string[], hp = '30'): string {
	return [
		'---',
		'sheet-layout: L',
		// The promoted property already what the live sheet would write.
		`level: ${level}`,
		'---',
		'',
		'## Level',
		'```sheet',
		`value: ${level}`,
		'```',
		'',
		'## Speed',
		'```sheet',
		'value: 30',
		'```',
		'',
		'## Hit points',
		'```sheet',
		`current: ${hp}`,
		'```',
		'',
		'## Notes',
		'Carries a rope.',
		'',
		'## Features',
		'',
		...features.flatMap((name) => [`### ${name}`, '```sheet', 'Uses: 1', '```', '']),
	].join('\n');
}

const THEN = characterText('5', ['Second wind', 'Tough'], '30');
const NOW = characterText('7', ['Second wind', 'Indomitable'], '52');

let app: App;
let plugin: SheetsmithPlugin;
let snapshotPath: string;

/** The grid element, whose identity says whether a redraw happened. */
const gridOf = (view: SheetView): Element | null => view.contentEl.querySelector('.sheetsmith-grid');

const settle = async (): Promise<void> => {
	for (let i = 0; i < 4; i++) await new Promise((resolve) => window.setTimeout(resolve, 0));
};

function fileAt(path: string): TFile {
	const file = app.vault.getFileByPath(path);
	if (!(file instanceof TFile)) throw new Error(`no file at "${path}"`);
	return file;
}

beforeEach(async () => {
	app = new App();
	document.body.replaceChildren();
	await app.vault.createFolder(LAYOUT_FOLDER);
	const layout = await app.vault.create(`${LAYOUT_FOLDER}/L.json`, JSON.stringify(FROZEN));
	await app.vault.createFolder('Characters');
	const file = await app.vault.create(CHARACTER, THEN);
	plugin = await loadPlugin(app);
	const source = { file, flushSave: async () => undefined, getViewData: () => THEN };
	const taken = await takeSnapshot(plugin, source as never, 'Level 5', new Date(2026, 10, 20, 19, 0));
	if (!taken.ok) throw new Error(taken.error);
	snapshotPath = taken.path;
	await app.vault.modify(layout, JSON.stringify(TODAY));
	await app.vault.modify(file, NOW);
});

afterEach(() => {
	closeAnchoredPanel();
	document.body.replaceChildren();
});

async function sheet(): Promise<SheetView> {
	const view = await openView(app, document.body, SheetView, plugin);
	await showFile(view, CHARACTER);
	await settle();
	return view;
}

const root = (view: SheetView): HTMLElement => view.contentEl;
const history = (view: SheetView): HTMLElement =>
	view.containerEl.querySelector<HTMLElement>('.view-action[data-icon="history"]') as HTMLElement;
const modal = (): HTMLElement | null => document.body.querySelector<HTMLElement>('.sheetsmith-snapshots-modal');
const cell = (view: SheetView, id: string): HTMLElement | null =>
	root(view).querySelector<HTMLElement>(`[data-sheetsmith-component="${id}"]`);
const live = (view: SheetView): string =>
	root(view).querySelector('.sheetsmith-snapshot-banner [aria-live]')?.textContent ?? '';

/** Esc through the view's scope, as the app's keymap would press it. */
const escape = (view: SheetView): boolean =>
	(view.scope as unknown as { press(modifiers: string[], key: string): boolean }).press([], 'Escape');

const shown = (view: SheetView): string =>
	root(view).querySelector('.sheetsmith-compare-changes-count')?.textContent ?? '';

/** Choose a mode, as the platform reports a radio chosen. */
function choose(view: SheetView, mode: 'Marked' | 'Clean'): HTMLInputElement {
	const radio = Array.from(root(view).querySelectorAll<HTMLInputElement>('.sheetsmith-compare-mode-radio')).find(
		(one) => one.closest('label')?.querySelector('.sheetsmith-compare-mode-word')?.textContent === mode,
	);
	if (radio === undefined) throw new Error(`expected a ${mode} mode`);
	radio.checked = true;
	radio.dispatchEvent(new Event('change'));
	return radio;
}

/** Open the window from the sheet and press the row labelled `label`. */
async function compare(view: SheetView, label = 'Level 5'): Promise<void> {
	view.openSnapshots('list');
	const row = Array.from(modal()?.querySelectorAll<HTMLElement>('.sheetsmith-snapshots-open') ?? []).find((open) =>
		open.textContent?.includes(label),
	);
	if (row === undefined) throw new Error(`no row "${label}"`);
	row.click();
	await settle();
}

describe('entering compare', () => {
	it('enters from a window row, and draws the banner, the marks and the accent history icon', async () => {
		const view = await sheet();
		await compare(view);

		expect(modal()).toBeNull();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(true);
		expect(root(view).querySelector('.sheetsmith-snapshot-label')?.textContent).toBe('Level 5');
		// The date alone: the chip and the panel say what it is.
		expect(root(view).querySelector('.sheetsmith-snapshot-meta')?.textContent).not.toContain('·');
		expect(root(view).querySelector('.sheetsmith-snapshot-chip-words')?.textContent).toMatch(/^Snapshot · .+ ago$/);
		// The layout declares *Long rest*, so the action was on screen before.
		expect(triggerActionShown(view)).toBe(false);
		// Two siblings before the grid, each a direct child of the view's content.
		const children = Array.from(root(view).children).map((child) => child.className.split(' ')[0]);
		expect(children.slice(0, 3)).toEqual(['sheetsmith-snapshot-banner', 'sheetsmith-compare-controls', 'sheetsmith-grid']);
		// Level, Hit points, and the struck and faint records: four places.
		expect(shown(view)).toBe('4 changes');
		expect(live(view)).toBe('Comparing with Level 5: 4 changes.');
		const tag = cell(view, 'level')?.querySelector<HTMLElement>('.sheetsmith-compare-mark');
		expect(tag?.textContent).toBe('Now 7');
		expect(tag?.getAttribute('aria-label')).toBe('Level: now 7');
		expect(cell(view, 'level')?.querySelector('input')?.value).toBe('5');
		expect(history(view).classList.contains('is-active')).toBe(true);
		expect(history(view).getAttribute('aria-label')).toBe('Back to now');
	});

	it('draws a derived number the frozen layout computes, unmarked', async () => {
		const view = await sheet();
		await compare(view);

		// The old formula over the old level, never today's over it.
		expect(cell(view, 'armor')?.textContent).toContain('15');
		expect(cell(view, 'armor')?.querySelector('.sheetsmith-compare-mark')).toBeNull();
		expect(cell(view, 'prof')?.querySelector('.sheetsmith-compare-changed')).toBeNull();
	});

	it("sums a Record set over the snapshot's records alone, so a struck record changes no number", async () => {
		const view = await sheet();
		await compare(view);
		// Second wind and Tough then; Indomitable is drawn struck beside them.
		expect(cell(view, 'features')?.querySelectorAll('.sheetsmith-compare-struck')).toHaveLength(1);
		expect(cell(view, 'uses')?.querySelector('[data-sheetsmith-published]')?.textContent).toBe('+2');
	});

	it('refuses a snapshot whose copy of its layout does not parse, in its sentence', async () => {
		const text = app.vault.rawContent(snapshotPath) ?? '';
		await app.vault.modify(fileAt(snapshotPath), text.replace(/```sheetsmith-layout\n[\s\S]*\n```\n$/, '```sheetsmith-layout\n{ not json\n```\n'));
		const view = await sheet();
		await compare(view);

		expect(modal()?.querySelector('.sheetsmith-snapshots-row-error')?.textContent).toBe(
			"This snapshot's copy of its layout does not parse, so it cannot be compared. Open it to read its sections.",
		);
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(false);
	});

	it('draws a component added since as a placeholder, and names the rest in the strip', async () => {
		const view = await sheet();
		await compare(view);

		expect(cell(view, 'inspiration')?.textContent).toContain('Added since this snapshot');
		expect(cell(view, 'inspiration')?.querySelector('.sheetsmith-compare-layout-added')).not.toBeNull();
		root(view).querySelector<HTMLElement>('.sheetsmith-compare-changes')?.click();
		const lines = Array.from(document.querySelectorAll('.sheetsmith-compare-list-layout li')).map((li) => li.textContent);
		expect(lines).toEqual(['Armor class: formula changed', 'Speed: removed', 'Functions changed']);
		closeAnchoredPanel();
	});

	it('offers the note itself as a secondary row action', async () => {
		const view = await sheet();
		view.openSnapshots('list');
		const getLeaf = vi.spyOn(app.workspace, 'getLeaf');
		const action = modal()?.querySelector<HTMLElement>('.sheetsmith-snapshots-open-note');
		expect(action?.getAttribute('aria-label')).toBe('Open Level 5');
		action?.click();
		await settle();

		expect(modal()).toBeNull();
		expect(getLeaf).toHaveBeenCalledWith('tab');
		const leaf = getLeaf.mock.results[0]?.value as { viewStates: unknown[] };
		expect(leaf.viewStates).toEqual([{ type: VIEW_TYPE_SNAPSHOT, state: { file: snapshotPath } }]);
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(false);
	});

	it('refuses an unreadable snapshot under its row, and keeps the window open', async () => {
		const text = app.vault.rawContent(snapshotPath) ?? '';
		await app.vault.modify(fileAt(snapshotPath), text.replace(/```sheetsmith-layout[\s\S]*$/, ''));
		const view = await sheet();
		await compare(view);

		expect(modal()).not.toBeNull();
		expect(modal()?.querySelector('.sheetsmith-snapshots-row-error')?.textContent).toBe(
			'This snapshot holds no copy of its layout, so it cannot be compared.',
		);
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(false);
	});

	it('marks the compared row as Comparing, and closes on it without changing anything', async () => {
		const view = await sheet();
		await compare(view);
		view.openSnapshots('list');
		expect(modal()?.querySelector('.sheetsmith-snapshots-row-time')?.textContent).toBe('Comparing');
		modal()?.querySelector<HTMLElement>('.sheetsmith-snapshots-open')?.click();
		await settle();

		expect(modal()).toBeNull();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(true);
	});
});

describe('read-only, and the save guard', () => {
	it('freezes the grid alone, and writes nothing through any door', async () => {
		const view = await sheet();
		await compare(view);
		const save = vi.spyOn(view, 'requestSave');

		const input = cell(view, 'level')?.querySelector('input') as HTMLInputElement;
		expect(input.readOnly).toBe(true);
		input.value = '9';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
		input.dispatchEvent(new FocusEvent('blur'));
		await view.save();
		await settle();

		expect(save).not.toHaveBeenCalled();
		expect(app.vault.rawContent(CHARACTER)).toBe(NOW);
		expect(live(view)).toBe(
			'Comparing with a snapshot, so nothing on the sheet changes. Select Back to now to edit.',
		);
		// The chrome is not frozen.
		for (const button of Array.from(root(view).querySelectorAll('.sheetsmith-compare-controls button, .sheetsmith-compare-controls input'))) {
			if (button.classList.contains('sheetsmith-compare-step')) continue;
			expect(button.getAttribute('aria-disabled')).toBeNull();
		}

		await view.leaveCompare('view');
		expect(view.getViewData()).toBe(NOW);
		expect(app.vault.rawContent(CHARACTER)).toBe(NOW);
	});

	it('leaves a stepper press, a ring press and a paste unsaved', async () => {
		const view = await sheet();
		await compare(view);
		const save = vi.spyOn(view, 'requestSave');

		const stepper = cell(view, 'hp')?.querySelector<HTMLElement>('.sheetsmith-pool-step');
		expect(stepper).not.toBeNull();
		stepper?.click();
		const ring = cell(view, 'slots')?.querySelector<HTMLElement>('.sheetsmith-level-ring');
		expect(ring).not.toBeNull();
		ring?.click();
		const input = cell(view, 'level')?.querySelector('input') as HTMLInputElement;
		const paste = new Event('paste', { bubbles: true, cancelable: true });
		input.dispatchEvent(paste);
		input.dispatchEvent(new FocusEvent('blur'));
		await settle();

		expect(save).not.toHaveBeenCalled();
		expect(app.vault.rawContent(CHARACTER)).toBe(NOW);
		await view.leaveCompare('view');
		expect(view.getViewData()).toBe(NOW);
	});

	it("makes write-only controls inert, and leaves tags, tabs and disclosures pressable", async () => {
		const view = await sheet();
		await compare(view);

		Array.from(root(view).querySelectorAll<HTMLElement>('.sheetsmith-tabset-tab'))
			.find((one) => one.textContent?.includes('Features'))
			?.click();
		// The Pool's steppers are write-only: inert, out of the tab order.
		expect(cell(view, 'hp')?.querySelector('.sheetsmith-pool-step')?.closest('[inert]')).not.toBeNull();
		const tag = cell(view, 'level')?.querySelector('.sheetsmith-compare-mark');
		const tab = root(view).querySelector('.sheetsmith-tabset-tab');
		const disclosure = cell(view, 'features')?.querySelector('.sheetsmith-record-disclosure');
		for (const exempt of [tag, tab, disclosure]) {
			expect(exempt).not.toBeNull();
			expect(exempt?.getAttribute('aria-disabled')).toBeNull();
			expect(exempt?.closest('[inert]')).toBeNull();
		}
	});

	it("keeps a Record set's group toggle usable: it collapses and expands, writing nothing", async () => {
		// A snapshot taken under a layout whose Record set groups by a text field.
		const grouped = JSON.parse(JSON.stringify(TODAY)) as typeof TODAY;
		const pages = grouped.components.find((one) => one.id === 'pages') as { children: Record<string, unknown>[] };
		const features = pages.children.find((one) => one.id === 'features');
		if (features === undefined) throw new Error('no features');
		features.groupBy = 'Kind';
		features.fields = [{ key: 'Kind', type: 'text' }, { key: 'Uses', type: 'number' }];
		await app.vault.modify(fileAt(`${LAYOUT_FOLDER}/L.json`), JSON.stringify(grouped));
		// The take reads the note on disk, so the grouped text is there for it,
		// and NOW goes back after.
		const text = NOW.replace(/Uses: 1/g, 'Kind: Fighter\nUses: 1');
		await app.vault.modify(fileAt(CHARACTER), text);
		const source = { file: fileAt(CHARACTER), flushSave: async () => undefined, getViewData: () => text };
		const taken = await takeSnapshot(plugin, source as never, 'Grouped', new Date(2026, 11, 2, 19, 0));
		if (!taken.ok) throw new Error(taken.error);
		await app.vault.modify(fileAt(CHARACTER), NOW);

		const view = await sheet();
		await compare(view, 'Grouped');
		const save = vi.spyOn(view, 'requestSave');
		Array.from(root(view).querySelectorAll<HTMLElement>('.sheetsmith-tabset-tab'))
			.find((one) => one.textContent?.includes('Features'))
			?.click();
		const toggle = cell(view, 'features')?.querySelector<HTMLElement>('.sheetsmith-record-group-toggle');
		const body = cell(view, 'features')?.querySelector<HTMLElement>('.sheetsmith-record-group-body');
		expect(toggle).not.toBeNull();
		expect(toggle?.getAttribute('aria-disabled')).toBeNull();
		expect(toggle?.closest('[inert]')).toBeNull();
		expect(body?.hasAttribute('hidden')).toBe(false);

		toggle?.click();
		expect(body?.hasAttribute('hidden')).toBe(true);
		expect(toggle?.getAttribute('aria-expanded')).toBe('false');
		toggle?.click();
		expect(body?.hasAttribute('hidden')).toBe(false);
		await settle();

		expect(save).not.toHaveBeenCalled();
		expect(app.vault.rawContent(CHARACTER)).toBe(NOW);
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(true);
	});

	it('writes no promoted property while comparing', async () => {
		const view = await sheet();
		await compare(view);
		// Level 8 now, under a frontmatter still saying 7: the live sheet would
		// write the property, and a compare must not.
		const changed = NOW.replace('value: 7', 'value: 8');
		view.setViewData(changed, false);
		await settle();

		expect(view.getViewData()).toBe(changed);
		expect(view.getViewData()).toContain('level: 7');
	});

	it('redraws against a new now when the note changes from outside, and writes nothing', async () => {
		const view = await sheet();
		await compare(view);
		const changed = NOW.replace('value: 7', 'value: 8');
		view.setViewData(changed, false);
		await settle();

		expect(cell(view, 'level')?.querySelector('.sheetsmith-compare-mark')?.textContent).toBe('Now 8');
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(true);
	});

	it('leaves when the snapshot is deleted, and keeps comparing when it is renamed', async () => {
		const view = await sheet();
		await compare(view);
		await app.vault.rename(fileAt(snapshotPath), snapshotPath.replace('Level 5', 'Level five'));
		await settle();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(true);

		await app.vault.delete(fileAt(snapshotPath.replace('Level 5', 'Level five')));
		await settle();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(false);
		expect(view.containerEl.textContent).toContain('The snapshot was deleted, so the sheet is back to now.');
	});

	it('redraws when the snapshot is edited, and leaves, saying why, when the edit leaves it unreadable', async () => {
		const view = await sheet();
		await compare(view);
		const before = gridOf(view);
		const text = app.vault.rawContent(snapshotPath) ?? '';
		// A hand edit that keeps the tail (one trailing newline, the fence last).
		await app.vault.modify(fileAt(snapshotPath), text.replace('sheet-snapshot-label: Level 5', 'sheet-snapshot-label: Level five'));
		await settle();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(true);
		expect(gridOf(view)).not.toBe(before);
		expect(root(view).querySelector('.sheetsmith-snapshot-label')?.textContent).toBe('Level five');

		await app.vault.modify(fileAt(snapshotPath), '# Not a snapshot any more\n');
		await settle();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(false);
		expect(view.comparedSnapshot()).toBeNull();
		expect(view.containerEl.textContent).toContain(
			'This snapshot holds no copy of its layout, so it cannot be compared. The sheet is back to now.',
		);
	});

	it("ignores a snapshot's modify, delete and rename when not comparing, and another file's while comparing", async () => {
		const view = await sheet();
		const live = gridOf(view);
		await app.vault.modify(fileAt(snapshotPath), (app.vault.rawContent(snapshotPath) ?? '') + '\n');
		await app.vault.rename(fileAt(snapshotPath), snapshotPath.replace('Level 5', 'Level five'));
		await app.vault.delete(fileAt(snapshotPath.replace('Level 5', 'Level five')));
		await settle();
		expect(gridOf(view)).toBe(live);
		expect(view.containerEl.textContent).not.toContain('back to now');

		const file = fileAt(CHARACTER);
		const source = { file, flushSave: async () => undefined, getViewData: () => NOW };
		const other = await takeSnapshot(plugin, source as never, 'Session 12', new Date(2026, 11, 1, 19, 0));
		if (!other.ok) throw new Error(other.error);
		await compare(view, 'Session 12');
		const comparing = gridOf(view);
		const kept = await app.vault.create('Elsewhere.md', 'x');
		await app.vault.modify(kept, 'y');
		await app.vault.rename(kept, 'Elsewhere 2.md');
		await app.vault.delete(fileAt('Elsewhere 2.md'));
		await settle();
		expect(gridOf(view)).toBe(comparing);
		expect(view.comparedSnapshot()).not.toBeNull();
	});

	it('redraws the compare when the layout is saved', async () => {
		const view = await sheet();
		await compare(view);
		const renamed = { ...TODAY, components: TODAY.components.map((one) => (one.id === 'prof' ? { ...one, label: 'Prof' } : one)) };
		await app.vault.modify(fileAt(`${LAYOUT_FOLDER}/L.json`), JSON.stringify(renamed));
		view.refresh();
		await settle();

		expect(cell(view, 'prof')?.textContent).toContain('Prof');
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(true);
	});
});

describe('leaving compare', () => {
	it('leaves by Back to now, the history icon and Esc, and keeps no compare in its state', async () => {
		const view = await sheet();
		expect(triggerActionShown(view)).toBe(true);
		await compare(view);
		expect(triggerActionShown(view)).toBe(false);
		expect(JSON.stringify(view.getState())).not.toContain('ompar');
		root(view).querySelector<HTMLElement>('.sheetsmith-compare-back')?.click();
		await settle();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(false);
		// **Reset triggers** comes back with the live sheet.
		expect(triggerActionShown(view)).toBe(true);
		expect(cell(view, 'level')?.querySelector('input')?.value).toBe('7');

		await compare(view);
		history(view).click();
		await settle();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(false);
		expect(history(view).classList.contains('is-active')).toBe(false);
		expect(history(view).getAttribute('aria-label')).toBe('Snapshots');
		expect(document.activeElement).toBe(history(view));

		await compare(view);
		expect(escape(view)).toBe(true);
		await settle();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(false);
		expect(app.vault.rawContent(CHARACTER)).toBe(NOW);
	});

	it('leaves when the note is switched to Markdown', async () => {
		app.workspace.swapsViews = true;
		app.viewRegistry.viewByType.markdown = (leaf: WorkspaceLeaf) => new MarkdownView(leaf);
		const view = await sheet();
		await compare(view);
		view.openAsMarkdown();
		await settle();

		expect(view.comparedSnapshot()).toBeNull();
		expect(app.vault.rawContent(CHARACTER)).toBe(NOW);
	});

	it('leaves when the leaf moves to another file', async () => {
		const view = await sheet();
		await compare(view);
		view.clear();
		expect(view.comparedSnapshot()).toBeNull();
	});

	it('closes a popover with Esc and stays in compare', async () => {
		const view = await sheet();
		await compare(view);
		cell(view, 'level')?.querySelector<HTMLElement>('.sheetsmith-compare-mark')?.click();
		expect(document.body.querySelector('.sheetsmith-popover')?.textContent).toBe('Now: 7');
		// The view's own Esc stands aside while the popover is up.
		escape(view);
		await settle();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(true);
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(document.body.querySelector('.sheetsmith-popover')).toBeNull();
		expect(root(view).classList.contains('sheetsmith-comparing')).toBe(true);
	});

	it('keeps its own posture: a record opened while comparing is closed after Back to now', async () => {
		const view = await sheet();
		await compare(view);
		const tab = Array.from(root(view).querySelectorAll<HTMLElement>('.sheetsmith-tabset-tab')).find((one) =>
			one.textContent?.includes('Features'),
		);
		tab?.click();
		cell(view, 'features')?.querySelector<HTMLElement>('.sheetsmith-record-disclosure')?.click();
		expect(cell(view, 'features')?.querySelector('.sheetsmith-record-body:not([hidden])')).not.toBeNull();
		await view.leaveCompare('view');

		expect(cell(view, 'features')?.querySelector('.sheetsmith-record-body:not([hidden])')).toBeNull();
	});

	it("opens the sheet's own records again after leaving, none shifted by a struck one", async () => {
		const view = await sheet();
		const features = (): HTMLElement | null => cell(view, 'features');
		const openTab = (): void =>
			Array.from(root(view).querySelectorAll<HTMLElement>('.sheetsmith-tabset-tab'))
				.find((one) => one.textContent?.includes('Features'))
				?.click();
		openTab();
		// Indomitable, the second record now, open before entering.
		features()?.querySelectorAll<HTMLElement>('.sheetsmith-record-disclosure')[1]?.click();
		const openNames = (): string[] =>
			Array.from(features()?.querySelectorAll<HTMLElement>('.sheetsmith-record-body:not([hidden])') ?? []).map(
				(body) => {
					const name = body.parentElement?.querySelector('.sheetsmith-record-name');
					return name?.querySelector('input')?.value ?? name?.textContent ?? '';
				},
			);
		expect(openNames()).toEqual(['Indomitable']);

		await compare(view);
		await view.leaveCompare('view');
		openTab();

		expect(openNames()).toEqual(['Indomitable']);
	});
});

describe('the marks on the sheet', () => {
	it('strikes a record only now has, and tags one deleted since Now removed', async () => {
		const view = await sheet();
		await compare(view);
		const struck = cell(view, 'features')?.querySelector<HTMLElement>('.sheetsmith-compare-struck');
		const removed = cell(view, 'features')?.querySelector<HTMLElement>('.sheetsmith-compare-removed');
		expect(struck?.querySelector('[data-sheetsmith-compare-name]')?.textContent).toContain('Not in this snapshot');
		expect(struck?.querySelector('.sheetsmith-record-disclosure')?.textContent).not.toContain('Not in this snapshot');
		// Inside the record's own row, at its end, never on a bottom edge.
		const tag = removed?.querySelector('.sheetsmith-record-summary > .sheetsmith-compare-mark');
		expect(tag?.textContent).toBe('Now removed');
		expect(tag?.classList.contains('sheetsmith-compare-mark-row')).toBe(true);
		expect(removed?.querySelector(':scope > .sheetsmith-compare-mark')).toBeNull();
		expect(tag?.getAttribute('aria-label')).toMatch(/: now removed$/);
		expect(removed?.classList.contains('sheetsmith-compare-changed')).toBe(false);
		// No key: the Changes list says each one's kind in words.
		expect(root(view).querySelector('.sheetsmith-compare-key')).toBeNull();
		root(view).querySelector<HTMLElement>('.sheetsmith-compare-changes')?.click();
		const details = Array.from(document.querySelectorAll('.sheetsmith-compare-list-detail')).map((el) => el.textContent);
		expect(details).toContain('Not in this snapshot');
		expect(details).toContain('Now removed');
		closeAnchoredPanel();
	});

	it("opens a derived number's current value on a press, without the read-only sentence", async () => {
		const view = await sheet();
		await compare(view);
		const derived = cell(view, 'prof')?.querySelector<HTMLElement>('[data-sheetsmith-published]');
		derived?.click();

		expect(document.body.querySelector('.sheetsmith-popover')?.textContent).toBe('Now: +3');
		expect(live(view)).not.toContain('nothing on the sheet changes');
	});

	it('steps through the places, opening the tab that holds one, and wraps', async () => {
		const view = await sheet();
		await compare(view);
		const next = root(view).querySelector<HTMLElement>('[aria-label="Next change"]');
		next?.click();
		expect(shown(view)).toBe('1 of 4');
		// Said politely through the banner's live region, not only drawn.
		expect(live(view)).toBe('Change 1 of 4');
		expect(document.activeElement?.closest('[data-sheetsmith-component="level"]')).not.toBeNull();
		next?.click();
		next?.click();
		// The third place is a record in the Features tab, which opens.
		const panel = document.activeElement?.closest('[role="tabpanel"]');
		expect(panel?.hasAttribute('inert')).toBe(false);
		next?.click();
		next?.click();
		expect(shown(view)).toBe('1 of 4');
	});

	it("picks the compare tags' text again on a theme change and on each flip of the mode", async () => {
		const view = await sheet();
		await compare(view);
		const read = vi.spyOn(window, 'getComputedStyle');
		const tagReads = (): number =>
			read.mock.calls.filter(([el]) => el.classList?.contains('sheetsmith-compare-mark')).length;

		app.switchTheme(true);
		const afterTheme = tagReads();
		expect(afterTheme).toBeGreaterThan(0);
		choose(view, 'Clean');
		const afterHide = tagReads();
		expect(afterHide).toBeGreaterThan(afterTheme);
		choose(view, 'Marked');
		expect(tagReads()).toBeGreaterThan(afterHide);
		read.mockRestore();
	});

	it('hides the marks with one class, and shows them again, with no redraw', async () => {
		const view = await sheet();
		await compare(view);
		const grid = root(view).querySelector('.sheetsmith-grid');
		const clean = choose(view, 'Clean');
		expect(root(view).classList.contains('sheetsmith-marks-hidden')).toBe(true);
		expect(clean.checked).toBe(true);
		// The count keeps its words; the region says what the flip did.
		expect(shown(view)).toBe('4 changes');
		expect(live(view)).toBe('Marks hidden');
		expect(root(view).querySelector('[aria-label="Next change"]')?.getAttribute('aria-disabled')).toBe('true');
		choose(view, 'Marked');
		expect(root(view).classList.contains('sheetsmith-marks-hidden')).toBe(false);
		expect(root(view).querySelector('.sheetsmith-grid')).toBe(grid);
	});
});

describe('no differences', () => {
	it('reads No changes as plain text against a snapshot of now, with the stepping disabled and no list', async () => {
		const file = fileAt(CHARACTER);
		const source = { file, flushSave: async () => undefined, getViewData: () => NOW };
		const taken = await takeSnapshot(plugin, source as never, 'Session 12', new Date(2026, 11, 1, 19, 0));
		if (!taken.ok) throw new Error(taken.error);
		const view = await sheet();
		await compare(view, 'Session 12');

		const plain = root(view).querySelector<HTMLElement>('.sheetsmith-compare-changes-plain');
		expect(plain?.hidden).toBe(false);
		expect(plain?.textContent).toBe('No changes');
		expect(root(view).querySelector<HTMLElement>('.sheetsmith-compare-changes:not(.sheetsmith-compare-changes-reserve)')?.hidden).toBe(true);
		expect(root(view).querySelector('.sheetsmith-compare-key')).toBeNull();
		expect(root(view).querySelector('[aria-label="Previous change"]')?.getAttribute('aria-disabled')).toBe('true');
	});
});
