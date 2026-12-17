/*
 * Renders the plugin's real snapshot view outside Obsidian
 * (`docs/features/character-snapshots.md` § Acceptance criteria, Harness).
 *
 * The genuine `SnapshotView` in a genuine stub leaf, after `json-pane.ts`, on a
 * snapshot **the take itself wrote**: the sheet's sections become a character
 * note, `takeSnapshot` copies it and its layout into a snapshot note, and the
 * view opens that. So what is photographed is the banner, the grid through the
 * frozen layout and the freeze, against the real `styles.css`, and never a
 * hand-made snapshot that could drift from what the take writes.
 *
 * Every state is reached the way a reader reaches it: a tab pressed, a record's
 * disclosure pressed, the layout edited after the take, the character deleted,
 * the snapshot's tail cut in its markdown. The snapshots modal is the real
 * `SnapshotsModal` through the stub's `Modal`, on a character whose snapshots
 * the take wrote. Its delete confirmation is the app's `promptForDeletion`,
 * which the stub answers without drawing, so the harness draws **a stand-in**
 * of the app's dialog over it, and the shot's name says it is one.
 */

import { App, setIcon, TFile } from '../src/test/obsidian-stub';
import { openView, showFile } from '../src/test/workspace';
import { Layout, serialiseLayout } from '../src/parse/layout';
import { fakePlugin, LAYOUT_FOLDER } from '../src/test/plugin';
import type SheetsmithPlugin from '../src/main';
import { takeSnapshot } from '../src/snapshots';
import { SnapshotsModal } from '../src/snapshot-modal';
import { Modal } from '../src/test/obsidian-stub';
import { SheetView } from '../src/view/sheet-view';
import { SnapshotView } from '../src/view/snapshot-view';

/** Which state of the view to stage. */
export interface SnapshotPaneView {
	/**
	 * `populated`: the harness sheet, snapshotted. `tab`: its first Tab set on
	 * its second tab. `record`: its first record opened. `old`: a small sheet
	 * snapshotted at Level 3, its layout's max formula then changed, drawn
	 * beside the live sheet. `unresolved`: the character deleted after the take.
	 * `no-tail`: the frozen layout's block cut away. `bad-layout`: the block's
	 * layout made unparseable. `header`: the live sheet with its header actions,
	 * under a stand-in tab strip naming it and its snapshot, each by its view's
	 * own `getIcon()`.
	 */
	state?: 'populated' | 'tab' | 'record' | 'old' | 'unresolved' | 'no-tail' | 'bad-layout' | 'header';
	/**
	 * The snapshots modal (direction C). From a sheet: `empty`; `one`; `many`
	 * (eight across three months); `long` (a 100-character label among three);
	 * `focus` (three, the second row's open button focused, for a pointer to
	 * rest on the first); `create` (three, the entry opened by **New snapshot**,
	 * its field blank); `writing` (a label typed and **Take snapshot** pressed,
	 * the vault's write held open); `error` (the take refused, its layout gone);
	 * `deleted` (three, the middle one deleted); `deleted-last` (one, deleted);
	 * `delete` (three, and the app's confirmation over it, drawn as a stand-in).
	 * And `from-snapshot`: three, opened from the middle one's snapshot view.
	 */
	modal?: SnapshotModalState;
}

/** Each state of the snapshots modal the pane stages (`SnapshotPaneView.modal`). */
export const SNAPSHOT_MODAL_STATES = [
	'empty',
	'one',
	'many',
	'long',
	'focus',
	'create',
	'writing',
	'error',
	'deleted',
	'deleted-last',
	'delete',
	'from-snapshot',
] as const;
export type SnapshotModalState = (typeof SNAPSHOT_MODAL_STATES)[number];

/** The sheet the pane snapshots: the harness's layout and its section bodies. */
export interface SnapshotSheet {
	layout: Layout;
	sections: readonly (readonly [label: string, body: string | null])[];
}

const CHARACTER = 'Characters/Aramil.md';
const TAKEN = new Date(2026, 11, 7, 14, 32);
const settle = (): Promise<unknown> => new Promise((resolve) => window.setTimeout(resolve, 0));

/** A character note on `layout` holding `sections`, as the sheet would save it. */
function characterText(layoutName: string, sections: SnapshotSheet['sections']): string {
	const body = sections
		.filter(([, held]) => held !== null)
		.map(([label, held]) => `## ${label}\n${held ?? ''}`)
		.join('\n');
	return `---\nsheet-layout: ${layoutName}\n---\n\n${body}`;
}

/**
 * The before-and-after of a layout edit: Level, Constitution and Hit points,
 * whose max was `level * 5 + con` when the snapshot was taken and is
 * `level * 6 + con` now. At Level 3 and Constitution 2 that is 17 against 20.
 */
function maxFormulaLayout(max: string): Layout {
	return {
		name: 'Snapshot variations',
		columns: 6,
		components: [
			{ id: 'level', type: 'card', label: 'Level', position: { col: 1, row: 1, width: 2, height: 1 } },
			{ id: 'con', type: 'card', label: 'Constitution', position: { col: 3, row: 1, width: 2, height: 1 } },
			{
				id: 'hp',
				type: 'pool',
				label: 'Hit points',
				max,
				position: { col: 1, row: 2, width: 4, height: 1 },
			} as Layout['components'][number],
		],
	};
}

const OLD_SECTIONS: SnapshotSheet['sections'] = [
	['Level', '```sheet\nvalue: 3\n```\n'],
	['Constitution', '```sheet\nvalue: 2\n```\n'],
	['Hit points', '```sheet\ncurrent: 17\n```\n'],
];

/** A vault holding the layout and the character, and the plugin over it. */
async function vaultWith(layout: Layout, text: string): Promise<{ app: App; plugin: SheetsmithPlugin; file: TFile }> {
	const app = new App();
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(`${LAYOUT_FOLDER}/${layout.name}.sheetsmith`, serialiseLayout(layout));
	await app.vault.createFolder('Characters');
	const file = await app.vault.create(CHARACTER, text);
	return { app, plugin: fakePlugin(app), file };
}

/** Take a snapshot of `file` as an open sheet with nothing pending would. */
async function take(app: App, plugin: SheetsmithPlugin, file: TFile, label: string, at = TAKEN): Promise<string> {
	const source = {
		file,
		flushSave: async () => undefined,
		getViewData: () => app.vault.rawContent(file.path) ?? '',
	};
	const taken = await takeSnapshot(plugin, source as never, label, at);
	if (!taken.ok) throw new Error(taken.error);
	return taken.path;
}

async function rewrite(app: App, path: string, change: (text: string) => string): Promise<void> {
	const file = app.vault.getFileByPath(path);
	if (!(file instanceof TFile)) return;
	await app.vault.modify(file, change(app.vault.rawContent(path) ?? ''));
}

/**
 * A stand-in for the app's delete confirmation, drawn as the app draws it:
 * title, sentence, then **Delete** as a warning and **Cancel**. The stub's
 * `promptForDeletion` answers without drawing anything, so this is the only
 * picture of it the harness can take, and it is named a stand-in in its shot.
 */
function drawDeletionStandIn(app: App, name: string): void {
	const dialog = new Modal(app);
	dialog.open();
	dialog.titleEl.setText('Delete file');
	dialog.contentEl.createEl('p', {
		text: `Are you sure you want to delete "${name}"? It will be moved to your system trash.`,
	});
	const buttons = dialog.modalEl.createDiv('modal-button-container');
	buttons.createEl('button', { cls: 'mod-warning', text: 'Delete' });
	buttons.createEl('button', { cls: 'mod-cancel', text: 'Cancel' });
}

/** Eight snapshots across three months, as a long campaign's would read. */
const MANY: readonly (readonly [string, Date])[] = [
	['Session 1', new Date(2026, 9, 3, 19, 0)],
	['Level 2', new Date(2026, 9, 17, 21, 15)],
	['Session 5', new Date(2026, 9, 31, 20, 5)],
	['Level 3', new Date(2026, 10, 14, 19, 40)],
	['Session 8', new Date(2026, 10, 21, 20, 30)],
	['Before the heist', new Date(2026, 10, 28, 18, 55)],
	['Level 4', new Date(2026, 11, 5, 21, 10)],
	['End of chapter 12', TAKEN],
];

/** A hundred characters, the filename part's limit. */
const LONG_LABEL =
	'After the long night at the Sunless Citadel, before the party split up to chase the dragon cult east';

/** Stage one state of the snapshots modal over `file`, the way a reader reaches it. */
async function stageModal(
	app: App,
	plugin: SheetsmithPlugin,
	file: TFile,
	layoutName: string,
	state: SnapshotModalState,
): Promise<void> {
	const paths: string[] = [];
	if (state === 'many') {
		for (const [label, at] of MANY) paths.push(await take(app, plugin, file, label, at));
	} else if (state === 'one' || state === 'deleted-last') {
		paths.push(await take(app, plugin, file, 'Level 4', new Date(2026, 11, 5, 21, 10)));
	} else if (state !== 'empty') {
		paths.push(await take(app, plugin, file, 'Level 3', new Date(2026, 2, 14, 19, 5)));
		paths.push(await take(app, plugin, file, state === 'long' ? LONG_LABEL : 'Level 4', new Date(2026, 6, 2, 20, 40)));
		paths.push(await take(app, plugin, file, 'End of chapter 12', TAKEN));
	}
	const modal = document.body;
	const query = <T extends HTMLElement>(selector: string): T | null =>
		modal.querySelector<T>(`.sheetsmith-snapshots-modal ${selector}`);

	if (state === 'from-snapshot') {
		const current = app.vault.getFileByPath(paths[1] ?? '');
		if (current) new SnapshotsModal(plugin, file as never, { from: 'snapshot', current: current as never }).open();
		return;
	}
	const source = {
		file,
		flushSave: async () => undefined,
		getViewData: () => app.vault.rawContent(file.path) ?? '',
	};
	const focus = state === 'writing' || state === 'error' ? 'label' : 'list';
	new SnapshotsModal(plugin, file as never, { from: 'sheet', source: source as never, focus }).open();

	const typeLabel = (label: string): void => {
		const input = query<HTMLInputElement>('.sheetsmith-snapshots-entry input');
		if (!input) return;
		input.value = label;
		input.dispatchEvent(new Event('input', { bubbles: true }));
	};
	if (state === 'focus') {
		modal.querySelectorAll<HTMLElement>('.sheetsmith-snapshots-modal .sheetsmith-snapshots-open')[1]?.focus();
	}
	if (state === 'create') query<HTMLButtonElement>('.sheetsmith-snapshots-new')?.click();
	if (state === 'writing') {
		// The write held open, so the shot catches the entry mid-take.
		app.vault.create = () => new Promise(() => undefined);
		typeLabel('Level 5');
		query<HTMLButtonElement>('.sheetsmith-snapshots-entry button.mod-cta')?.click();
		await settle();
	}
	if (state === 'error') {
		const layoutFile = app.vault.getFileByPath(`${LAYOUT_FOLDER}/${layoutName}.sheetsmith`);
		if (layoutFile) await app.fileManager.trashFile(layoutFile);
		typeLabel('Level 5');
		query<HTMLButtonElement>('.sheetsmith-snapshots-entry button.mod-cta')?.click();
		await settle();
		await settle();
	}
	if (state === 'deleted' || state === 'deleted-last') {
		const rows = modal.querySelectorAll<HTMLElement>('.sheetsmith-snapshots-modal .sheetsmith-snapshots-delete');
		rows[state === 'deleted' ? 1 : 0]?.click();
		await settle();
	}
	if (state === 'delete') drawDeletionStandIn(app, 'Aramil - End of chapter 12.md');
}

/**
 * The live sheet, its header carrying **Snapshots** and **Open as Markdown**,
 * under a stand-in strip of two tabs: the sheet's and its snapshot's, each
 * drawing the icon its view's `getIcon()` names. The snapshot view is opened
 * for real, off-screen, only so its icon is its own answer and not a copy.
 */
async function drawHeaderPair(app: App, plugin: SheetsmithPlugin, container: HTMLElement, path: string): Promise<void> {
	const strip = container.createDiv('harness-tab-strip');
	const sheetColumn = container.createDiv('harness-snapshot-column');
	const live = await openView(app, sheetColumn, SheetView, plugin);
	await showFile(live, CHARACTER);
	const hidden = createDiv();
	const snapshot = await openView(app, hidden, SnapshotView, plugin);
	await showFile(snapshot, path);
	await settle();
	for (const [view, active] of [
		[live, true],
		[snapshot, false],
	] as const) {
		const tab = strip.createDiv({ cls: `harness-tab${active ? ' is-active' : ''}` });
		setIcon(tab.createSpan(), view.getIcon());
		tab.createSpan({ text: view.getDisplayText() });
	}
}

export async function renderSnapshotPane(
	container: HTMLElement,
	sheet: SnapshotSheet,
	view: SnapshotPaneView = {},
): Promise<void> {
	const state = view.state ?? 'populated';
	const old = state === 'old';
	const layout = old ? maxFormulaLayout('level * 5 + con') : sheet.layout;
	const { app, plugin, file } = await vaultWith(
		layout,
		characterText(layout.name, old ? OLD_SECTIONS : sheet.sections),
	);

	if (view.modal !== undefined) {
		await stageModal(app, plugin, file, layout.name, view.modal);
		return;
	}

	const path = await take(app, plugin, file, old ? 'Level 3' : 'Level 5');
	if (old) {
		await rewrite(app, `${LAYOUT_FOLDER}/${layout.name}.sheetsmith`, () =>
			serialiseLayout(maxFormulaLayout('level * 6 + con')),
		);
	}
	if (state === 'unresolved') await app.fileManager.trashFile(file);
	if (state === 'no-tail') {
		await rewrite(app, path, (text) => text.slice(0, text.indexOf('## Layout as it stood')));
	}
	if (state === 'bad-layout') {
		await rewrite(app, path, (text) => text.replace(/"name": "[^"]*"/, '"name": 7'));
	}

	if (state === 'header') {
		await drawHeaderPair(app, plugin, container, path);
		return;
	}

	const snapshotColumn = old ? container.createDiv('harness-snapshot-column') : container;
	const snapshot = await openView(app, snapshotColumn, SnapshotView, plugin);
	await showFile(snapshot, path);
	await settle();

	if (state === 'tab') {
		snapshot.contentEl.querySelectorAll<HTMLElement>('[role="tab"]')[1]?.click();
	}
	if (state === 'record') {
		snapshot.contentEl.querySelector<HTMLButtonElement>('.sheetsmith-record-disclosure')?.click();
	}
	if (old) {
		// The live sheet beside it, on the layout as it now stands.
		container.classList.add('harness-snapshot-pair');
		const sheetColumn = container.createDiv('harness-snapshot-column');
		const live = await openView(app, sheetColumn, SheetView, plugin);
		await showFile(live, CHARACTER);
		await settle();
	}
}
