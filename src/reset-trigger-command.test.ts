// @vitest-environment happy-dom
/*
 * The **Start a reset trigger** command (`docs/features/reset-triggers-command.md`
 * § Acceptance criteria, Command): where the palette offers it, the chooser it
 * opens, and that a choice there is the header menu's own press, with its one
 * confirmation and its one write.
 *
 * Driven through the plugin's own `onload`, so the command is the one
 * `commands.ts` registers, asked through its `checkCallback` with the view the
 * workspace's active one. A file of its own rather than a case in
 * `commands.test.ts`, which stands up a layout editor pane for every case; the
 * snapshot commands are held beside their modal for the same reason
 * (`snapshot-modal.test.ts`). The chooser's rows are `trigger-chooser.test.ts`'s.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXT } from './en';
import type SheetsmithPlugin from './main';
import { takeSnapshot } from './snapshots';
import { App, MarkdownView, Notice, TFile } from './test/obsidian-stub';
import { LAYOUT_FOLDER } from './test/plugin';
import { commandOf, loadPlugin, pressCommand } from './test/plugin-shell';
import { note, settle } from './test/sheet-on-note';
import { openView, showFile } from './test/workspace';
import { LayoutEditorView } from './view/layout-editor-view';
import { SheetView } from './view/sheet-view';
import { SnapshotView } from './view/snapshot-view';
import { TriggerModal } from './view/trigger-chooser';

const at = (row: number) => ({ col: 1, row, width: 3, height: 1 });

const POOL = {
	id: 'hp',
	type: 'pool',
	label: 'Hit points',
	position: at(1),
	max: 10,
	reset: [{ trigger: 'Long rest', action: 'full' }],
};

const TRACK = {
	id: 'stress',
	type: 'track',
	label: 'Stress',
	position: at(2),
	count: 9,
	reset: [{ trigger: 'Short rest', action: 'empty' }],
};

const TRIGGERS = ['Long rest', 'Short rest', 'Unbound'];
const LAYOUT = { name: 'L', components: [POOL, TRACK], triggers: TRIGGERS };
/**
 * `.sheetsmith`, not `.json`: with the real plugin loaded, a `.json` layout
 * raises the conversion offer's notice (`layout-conversion.ts`), which a case
 * counting notices would read as its own.
 */
const LAYOUT_PATH = `${LAYOUT_FOLDER}/L.sheetsmith`;
const CHARACTER = 'Characters/Ilse.md';
const NOTE = note(['Hit points', '```sheet\ncurrent: 4\n```\n'], ['Stress', '```sheet\nvalue: 5\n```\n']);

const ID = 'start-reset-trigger';

let app: App;
let plugin: SheetsmithPlugin;

const offered = (): boolean => pressCommand(plugin, ID, true) === true;

const modals = () => document.body.querySelectorAll('.modal-container');
const apply = () => document.body.querySelector<HTMLButtonElement>('.modal-container .mod-warning')!;
const confirmationText = () => document.body.querySelector('.modal-container')?.textContent ?? '';

function fileAt(path: string): TFile {
	const file = app.vault.getFileByPath(path);
	if (!(file instanceof TFile)) throw new Error(`no file at "${path}"`);
	return file;
}

/** A view of `type` on `path`, made the active one as the app makes a leaf active. */
async function active<T extends { leaf: unknown; getViewType(): string }>(
	type: new (leaf: never, plugin: SheetsmithPlugin) => T,
	path: string,
): Promise<T> {
	const view = await openView(app, document.body, type, plugin);
	await showFile(view, path);
	await settle();
	await app.workspace.revealLeaf(view.leaf as never);
	return view;
}

const sheet = (): Promise<SheetView> => active(SheetView, CHARACTER);

/** Run the command, and hand back the chooser it opened. */
function run(): TriggerModal {
	const opened = vi.spyOn(TriggerModal.prototype, 'open');
	pressCommand(plugin, ID);
	const modal = opened.mock.contexts[0] as TriggerModal | undefined;
	opened.mockRestore();
	if (modal === undefined) throw new Error('the command opened no chooser');
	return modal;
}

/** Choose `name` as the app does: the chooser closes, then hears the choice. */
function choose(modal: TriggerModal, name: string): void {
	modal.close();
	modal.onChooseSuggestion(name);
}

/** Rewrite the layout file and re-render, as a save in the layout editor does. */
async function rewriteLayout(view: SheetView, text: string): Promise<void> {
	await app.vault.modify(fileAt(LAYOUT_PATH), text);
	view.refresh();
	await settle();
}

beforeEach(async () => {
	app = new App();
	document.body.replaceChildren();
	Notice.messages = [];
	Notice.instances = [];
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(LAYOUT_PATH, JSON.stringify(LAYOUT));
	await app.vault.createFolder('Characters');
	await app.vault.create(CHARACTER, NOTE);
	plugin = await loadPlugin(app);
});

afterEach(() => {
	document.body.replaceChildren();
});

describe('the Start a reset trigger command', () => {
	it('is registered under its shared name, with no default hotkey', () => {
		const command = commandOf(plugin, ID);
		expect(command.name).toBe(TEXT.startResetTrigger);
		expect(command.name).toBe('Start a reset trigger');
		expect((command as { hotkeys?: unknown }).hotkeys).toBeUndefined();
	});

	it('is offered on a live sheet whose layout declares triggers', async () => {
		await sheet();
		expect(offered()).toBe(true);
	});

	it('is not offered with no active view, a markdown view or the layout editor', async () => {
		expect(offered()).toBe(false);
		const markdown = await openView(app, document.body, MarkdownView);
		await showFile(markdown, CHARACTER);
		await app.workspace.revealLeaf(markdown.leaf);
		expect(offered()).toBe(false);
		await active(LayoutEditorView, LAYOUT_PATH);
		expect(offered()).toBe(false);
	});

	it('is not offered on a layout declaring none, and is once an edit declares one', async () => {
		const view = await sheet();
		await rewriteLayout(view, JSON.stringify({ ...LAYOUT, triggers: [] }));
		expect(offered()).toBe(false);
		await rewriteLayout(view, JSON.stringify(LAYOUT));
		expect(offered()).toBe(true);
	});

	it('is not offered while the layout is unparseable or missing', async () => {
		const view = await sheet();
		await rewriteLayout(view, '{ not json');
		expect(offered()).toBe(false);
		await rewriteLayout(view, JSON.stringify(LAYOUT));
		expect(offered()).toBe(true);
		await app.vault.delete(fileAt(LAYOUT_PATH));
		view.refresh();
		await settle();
		expect(offered()).toBe(false);
	});

	it('is not offered on a snapshot, nor while a sheet compares, and is again on Back to now', async () => {
		const source = { file: fileAt(CHARACTER), flushSave: async () => undefined, getViewData: () => NOTE };
		const taken = await takeSnapshot(plugin, source as never, 'Before the job', new Date(2026, 11, 16, 19, 0));
		if (!taken.ok) throw new Error(taken.error);

		await active(SnapshotView, taken.path);
		expect(offered()).toBe(false);

		const view = await sheet();
		expect(offered()).toBe(true);
		view.openSnapshots('list');
		const row = Array.from(document.body.querySelectorAll<HTMLElement>('.sheetsmith-snapshots-open')).find((open) =>
			open.textContent?.includes('Before the job'),
		);
		if (row === undefined) throw new Error('no snapshot row');
		row.click();
		await settle();
		expect(view.contentEl.classList.contains('sheetsmith-comparing')).toBe(true);
		expect(offered()).toBe(false);
		view.contentEl.querySelector<HTMLElement>('.sheetsmith-compare-back-line')!.click();
		await settle();
		expect(view.contentEl.classList.contains('sheetsmith-comparing')).toBe(false);
		expect(offered()).toBe(true);
	});

	it('opens a chooser listing the declared triggers in order', async () => {
		await sheet();
		const modal = run();
		expect(document.body.contains(modal.containerEl)).toBe(true);
		expect(modal.getSuggestions('')).toEqual(TRIGGERS);
	});
});

describe('choosing from the command’s chooser', () => {
	it('confirms what it resets and writes what the header menu writes', async () => {
		const view = await sheet();
		choose(run(), 'Long rest');
		expect(confirmationText()).toContain('Hit points');
		expect(confirmationText()).not.toContain('Stress');
		apply().click();
		await settle();
		const text = view.getViewData();
		// `placed-trigger-flow.test.ts`'s pin for the same press from the menu.
		expect(text).toContain('## Hit points\n```sheet\ncurrent: 10\n```');
		expect(text).toContain('## Stress\n```sheet\nvalue: 5\n```');
		expect(text).toBe(NOTE.replace('current: 4', 'current: 10'));
	});

	it('opens one confirmation however often one is chosen while one is open', async () => {
		await sheet();
		choose(run(), 'Long rest');
		expect(modals()).toHaveLength(1);
		choose(run(), 'Long rest');
		choose(run(), 'Short rest');
		expect(modals()).toHaveLength(1);
	});

	it('writes once and offers one undo when Apply is pressed twice in one task', async () => {
		const view = await sheet();
		const writes = vi.spyOn(view as unknown as { applyEdits: () => void }, 'applyEdits');
		choose(run(), 'Long rest');
		const button = apply();
		button.click();
		button.click();
		await settle();
		expect(writes).toHaveBeenCalledTimes(1);
		expect(view.getViewData()).toContain('current: 10');
		expect(Notice.instances).toHaveLength(1);
	});

	it('says why an unbound trigger does nothing, and opens no confirmation and writes nothing', async () => {
		const view = await sheet();
		const before = view.getViewData();
		const writes = vi.spyOn(view as unknown as { applyEdits: () => void }, 'applyEdits');
		choose(run(), 'Unbound');
		await settle();
		expect(Notice.messages).toEqual(['Nothing on this sheet resets on Unbound.']);
		expect(modals()).toHaveLength(0);
		expect(writes).not.toHaveBeenCalled();
		expect(view.getViewData()).toBe(before);
	});
});
