// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXT } from './en';
import type SheetsmithPlugin from './main';
import { openSnapshots } from './snapshot-modal';
import { SnapshotSource, takeSnapshot } from './snapshots';
import { App, Menu, Notice, setIcon, TFile } from './test/obsidian-stub';
import { pressNoticeLink } from './test/notice';
import { LAYOUT_FOLDER } from './test/plugin';
import { loadPlugin, pressCommand } from './test/plugin-shell';
import { openView, showFile } from './test/workspace';
import { SheetView } from './view/sheet-view';
import { SnapshotView } from './view/snapshot-view';
import { VIEW_TYPE_SNAPSHOT } from './view/snapshot-view-type';

/*
 * The snapshots modal (`docs/features/character-snapshots.md` § The snapshots
 * modal), through the stub's `Modal`: every door to it, its take row, its
 * rows, a delete confirmed and one cancelled, and the modal a snapshot view
 * opens, which has no take row.
 */

const CARD = { id: 'ac', type: 'card', label: 'Armour class', position: { col: 1, row: 1, width: 6, height: 3 } };
const LAYOUT = JSON.stringify({ name: 'L', components: [CARD] });
const CHARACTER = 'Characters/Aramil.md';
const CHARACTER_TEXT = '---\nsheet-layout: L\n---\n\n## Armour class\n```sheet\nvalue: 15\n```\n';

let app: App;
let plugin: SheetsmithPlugin;
let aramil: TFile;

/** A source over the character on disk, as an open sheet with nothing pending is. */
const source = (): SnapshotSource =>
	({
		file: aramil,
		flushSave: async () => undefined,
		getViewData: () => app.vault.rawContent(CHARACTER) as string,
	}) as never;

async function take(label: string, at: Date): Promise<string> {
	const taken = await takeSnapshot(plugin, source(), label, at);
	if (!taken.ok) throw new Error(taken.error);
	return taken.path;
}

/** Three snapshots, taken out of order, so newest first is a sort and not the take order. */
async function three(): Promise<string[]> {
	return [
		await take('Level 3', new Date(2026, 2, 14, 19, 5)),
		await take('End of chapter 12', new Date(2026, 11, 7, 14, 32)),
		await take('Level 4', new Date(2026, 6, 2, 20, 40)),
	];
}

async function sheet(): Promise<SheetView> {
	const view = await openView(app, document.body, SheetView, plugin);
	await showFile(view, CHARACTER);
	await app.workspace.revealLeaf(view.leaf as never);
	return view;
}

const modal = (): HTMLElement | null => document.body.querySelector<HTMLElement>('.sheetsmith-snapshots-modal');
const entry = (): HTMLElement | null => modal()?.querySelector<HTMLElement>('.sheetsmith-snapshots-entry') ?? null;
const field = (): HTMLInputElement => entry()?.querySelector('input') as HTMLInputElement;
const takeButton = (): HTMLButtonElement => entry()?.querySelector('button.mod-cta') as HTMLButtonElement;
const newButton = (): HTMLButtonElement | null =>
	modal()?.querySelector<HTMLButtonElement>('.sheetsmith-snapshots-new') ?? null;
const opens = (): HTMLElement[] => Array.from(modal()?.querySelectorAll<HTMLElement>('.sheetsmith-snapshots-open') ?? []);
const deletes = (): HTMLElement[] =>
	Array.from(modal()?.querySelectorAll<HTMLElement>('.sheetsmith-snapshots-delete') ?? []);
/** Each open button's accessible name, as `aria-labelledby` composes it. */
const names = (): (string | null)[] =>
	opens().map((open) => {
		const ids = open.getAttribute('aria-labelledby');
		if (ids === null) return null;
		return ids
			.split(' ')
			.map((id) => document.getElementById(id)?.textContent ?? '')
			.join(' ');
	});
const months = (): (string | null)[] =>
	Array.from(modal()?.querySelectorAll('.sheetsmith-snapshots-month') ?? []).map((month) => month.textContent);
const count = (): string => modal()?.querySelector('.sheetsmith-snapshots-count')?.textContent ?? '';
const empty = (): HTMLElement | null => modal()?.querySelector<HTMLElement>('.sheetsmith-snapshots-empty') ?? null;
const live = (): string => modal()?.querySelector('[aria-live]')?.textContent ?? '';
const note = (): HTMLElement | null => modal()?.querySelector<HTMLElement>('.sheetsmith-snapshots-note') ?? null;
const settle = (): Promise<unknown> => new Promise((resolve) => window.setTimeout(resolve, 0));
const fromSheet = (focus: 'list' | 'label' = 'list') =>
	openSnapshots(plugin, aramil as never, { from: 'sheet', source: source(), focus });
const snapshotFiles = (): string[] =>
	app.vault
		.getFiles()
		.map((file) => file.path)
		.filter((path) => path.startsWith('Sheetsmith snapshots/'));

function type(value: string): void {
	field().value = value;
	field().dispatchEvent(new Event('input', { bubbles: true }));
}

const enter = (): void => {
	field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
};

/**
 * The shipped stylesheet, adopted rather than attached as an element: what the
 * app loads, over a theme in miniature naming the greys it reads.
 */
function adoptStyles(): void {
	const here = dirname(fileURLToPath(import.meta.url));
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(
		`body { --text-muted: rgb(1, 2, 3); --text-normal: rgb(9, 9, 9); --text-faint: rgb(5, 5, 5); --text-error: rgb(200, 0, 0); --size-4-1: 4px; --input-border-width-focus: 2px; }\n${readFileSync(join(here, '..', 'styles.css'), 'utf8')}`,
	);
	document.adoptedStyleSheets = [sheet];
}

/** The three doors on a sheet that open the modal on the list. */
const DOORS: [string, (view: SheetView) => void][] = [
	[
		'the header action',
		(view) => view.containerEl.querySelector<HTMLElement>(`.view-action[aria-label="${TEXT.snapshots}"]`)?.click(),
	],
	[
		'More options',
		(view) => {
			const menu = new Menu();
			view.onPaneMenu(menu as never, 'more-options');
			menu.items.find((item) => item.dom.textContent === TEXT.snapshots)?.dom.click();
		},
	],
	['the Show snapshots command', () => void pressCommand(plugin, 'show-snapshots')],
];

beforeEach(async () => {
	app = new App();
	document.body.replaceChildren();
	Notice.messages = [];
	Notice.instances = [];
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(`${LAYOUT_FOLDER}/L.json`, LAYOUT);
	await app.vault.createFolder('Characters');
	aramil = await app.vault.create(CHARACTER, CHARACTER_TEXT);
	plugin = await loadPlugin(app);
});

afterEach(() => {
	document.body.replaceChildren();
	vi.restoreAllMocks();
});


describe('the doors to the modal', () => {
	it.each(DOORS)('%s opens it with the entry closed, on the newest row', async (_door, press) => {
		await three();
		const view = await sheet();

		press(view);

		expect(document.body.querySelector('.modal-title')?.textContent).toBe('Snapshots');
		expect(entry()).toBeNull();
		expect(newButton()?.getAttribute('aria-expanded')).toBe('false');
		expect(document.activeElement).toBe(opens()[0]);
	});

	it('Take a snapshot opens it with the entry open, on the label field', async () => {
		await three();
		await sheet();

		pressCommand(plugin, 'take-snapshot');

		expect(entry()).not.toBeNull();
		expect(newButton()?.getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(field());
	});

	it.each([...DOORS, ['the Take a snapshot command', () => void pressCommand(plugin, 'take-snapshot')] as const])(
		'%s, with no snapshots, opens it with the entry open, on the field, and says there are none',
		async (_door, press) => {
			const view = await sheet();

			press(view);

			expect(entry()).not.toBeNull();
			expect(newButton()?.getAttribute('aria-expanded')).toBe('true');
			expect(document.activeElement).toBe(field());
			expect(empty()?.textContent).toBe('No snapshots of Aramil yet.');
			expect(count()).toBe('');
		},
	);

	it('marks every snapshot door with history, and no view draws a camera', async () => {
		const only = await take('Level 3', new Date(2026, 2, 14, 19, 5));
		const view = await sheet();
		// The actions a reader sees: **Reset triggers** is added to every sheet and
		// hidden on this one, whose layout declares no triggers
		// (`docs/features/placed-trigger-buttons.md`).
		const actions = Array.from(view.containerEl.querySelectorAll<HTMLElement>('.view-action'))
			.filter((action) => action.style.display !== 'none')
			.map((action) => action.getAttribute('aria-label'));
		const menu = new Menu();
		view.onPaneMenu(menu as never, 'more-options');
		const snapshot = await openView(app, document.body, SnapshotView, plugin);
		await showFile(snapshot, only);
		const snapshotMenu = new Menu();
		snapshot.onPaneMenu(snapshotMenu as never, 'more-options');
		const iconOf = (items: Menu['items']) =>
			items.find((item) => item.dom.textContent === TEXT.snapshots)?.dom.querySelector('svg')?.classList;

		expect(actions).toEqual([TEXT.snapshots, TEXT.openAsMarkdown]);
		expect(view.containerEl.querySelector(`.view-action[aria-label="${TEXT.snapshots}"] svg.lucide-history`)).not.toBeNull();
		expect(menu.items.map((item) => item.dom.textContent)).toEqual([TEXT.openAsMarkdown, TEXT.snapshots]);
		expect(iconOf(menu.items)?.contains('lucide-history')).toBe(true);
		expect(iconOf(snapshotMenu.items)?.contains('lucide-history')).toBe(true);
		expect(snapshot.getIcon()).toBe('history');
		expect(view.containerEl.querySelector('svg.lucide-camera')).toBeNull();
		expect(snapshot.containerEl.querySelector('svg.lucide-camera')).toBeNull();
		// The double draws no camera either, so a `camera` asked for would show as its name.
		const probe = document.createElement('span');
		setIcon(probe, 'camera');
		expect(probe.querySelector('svg')).toBeNull();
	});
});

describe('the heading and the top bar', () => {
	it('reads Snapshots, names the character under it, and names the dialog by both', async () => {
		await three();
		fromSheet();
		const dialog = modal() as HTMLElement;
		const title = dialog.querySelector('.modal-title') as HTMLElement;
		const character = dialog.querySelector('.sheetsmith-snapshots-character') as HTMLElement;

		expect(title.textContent).toBe('Snapshots');
		expect(character.textContent).toBe('Aramil');
		expect(dialog.getAttribute('aria-labelledby')).toBe(title.id);
		expect(dialog.getAttribute('aria-describedby')).toBe(character.id);
		expect(count()).toBe('3 snapshots');
	});

	it('counts one in the singular', async () => {
		await take('Level 3', new Date(2026, 2, 14, 19, 5));
		fromSheet();

		expect(count()).toBe('1 snapshot');
	});

	it('opens the entry from New snapshot, and a second press only focuses its field, keeping the text', async () => {
		await three();
		fromSheet();
		const button = newButton() as HTMLButtonElement;
		expect(button.classList.contains('mod-cta')).toBe(false);
		expect(button.getAttribute('aria-controls')).not.toBeNull();

		button.click();
		expect(entry()?.id).toBe(button.getAttribute('aria-controls'));
		expect(button.getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(field());
		expect(modal()?.querySelector('.sheetsmith-snapshots-now')?.textContent).toMatch(/^Now · /);
		type('Level 5');
		opens()[0]?.focus();

		button.click();

		expect(modal()?.querySelectorAll('.sheetsmith-snapshots-entry')).toHaveLength(1);
		expect(field().value).toBe('Level 5');
		expect(button.getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(field());
	});
});

describe('the timeline', () => {
	it('groups the rows by month, newest first, each month naming its list', async () => {
		await three();
		await take('Session 40', new Date(2026, 11, 1, 21, 0));
		fromSheet();

		expect(months()).toEqual(['December 2026', 'July 2026', 'March 2026']);
		expect(names()).toEqual([
			'End of chapter 12 Dec 7, 2026, 2:32 PM',
			'Session 40 Dec 1, 2026, 9:00 PM',
			'Level 4 Jul 2, 2026, 8:40 PM',
			'Level 3 Mar 14, 2026, 7:05 PM',
		]);
		const lists = Array.from(modal()?.querySelectorAll('.sheetsmith-snapshots-list') ?? []);
		const headings = Array.from(modal()?.querySelectorAll('.sheetsmith-snapshots-month') ?? []);
		expect(lists.map((list) => list.tagName)).toEqual(['UL', 'UL', 'UL']);
		expect(lists.map((list) => list.getAttribute('aria-labelledby'))).toEqual(headings.map((heading) => heading.id));
		expect(lists.map((list) => list.querySelectorAll('li').length)).toEqual([2, 1, 1]);
	});

	it('names each open button by what it shows, ends it in a hidden chevron, and names each delete by its label', async () => {
		await three();
		fromSheet();

		expect(opens().map((open) => open.textContent)).toEqual([
			'End of chapter 12Dec 7, 2026, 2:32 PM',
			'Level 4Jul 2, 2026, 8:40 PM',
			'Level 3Mar 14, 2026, 7:05 PM',
		]);
		for (const open of opens()) {
			const chevron = open.lastElementChild as HTMLElement;
			expect(chevron.getAttribute('aria-hidden')).toBe('true');
			expect(chevron.querySelector('svg.lucide-chevron-right')).not.toBeNull();
		}
		expect(deletes().map((button) => [button.getAttribute('aria-label'), button.getAttribute('title')])).toEqual([
			['Delete End of chapter 12', 'Delete End of chapter 12'],
			['Delete Level 4', 'Delete Level 4'],
			['Delete Level 3', 'Delete Level 3'],
		]);
		expect(deletes()[0]?.querySelector('svg.lucide-trash-2')).not.toBeNull();
	});

	it('gives the open button no tooltip, since it would only repeat the row', async () => {
		await three();
		fromSheet();

		// The app draws a tooltip for any `aria-label`, so the name is composed
		// from the visible text instead.
		for (const open of opens()) {
			expect(open.getAttribute('title')).toBeNull();
			expect(open.getAttribute('aria-label')).toBeNull();
			expect(open.querySelector('[title], [aria-label]')).toBeNull();
		}
		expect(names()[0]).toBe('End of chapter 12 Dec 7, 2026, 2:32 PM');
	});

	it('paints the time and the delete icon muted by its own rules', async () => {
		await take('Level 5', new Date(2026, 11, 7, 14, 32));
		adoptStyles();
		fromSheet();

		const time = modal()?.querySelector<HTMLElement>('.sheetsmith-snapshots-row-time');
		expect(time).not.toBeNull();
		expect(getComputedStyle(time as HTMLElement).color).toBe('rgb(1, 2, 3)');
		expect(getComputedStyle(deletes()[0] as HTMLElement).color).toBe('rgb(1, 2, 3)');
		// The openable cue at the muted grey: the faint one measured under 3:1.
		const chevron = modal()?.querySelector<HTMLElement>('.sheetsmith-snapshots-chevron');
		expect(getComputedStyle(chevron as HTMLElement).color).toBe('rgb(1, 2, 3)');
		document.adoptedStyleSheets = [];
	});

	it('leaves a focus ring room inside the edges that clip it', async () => {
		await take('Level 5', new Date(2026, 11, 7, 14, 32));
		adoptStyles();
		fromSheet();
		const px = (selector: string, side: string): number =>
			parseFloat(getComputedStyle(modal()?.querySelector(selector) as HTMLElement).getPropertyValue(side));

		// The ring is drawn outside its control, at `--input-border-width-focus`:
		// the last row's lost its bottom to the scrolling timeline, and New
		// snapshot's its end to the content's hidden overflow.
		expect(px('.sheetsmith-snapshots-timeline', 'padding-block-end')).toBeGreaterThanOrEqual(2);
		expect(px('.sheetsmith-snapshots-topbar', 'padding-inline-end')).toBeGreaterThanOrEqual(2);
		document.adoptedStyleSheets = [];
	});

	it('opens a row’s snapshot in a new tab and closes', async () => {
		const [, newest] = await three();
		fromSheet();
		const getLeaf = vi.spyOn(app.workspace, 'getLeaf');

		opens()[0]?.click();
		await settle();

		expect(getLeaf).toHaveBeenCalledWith('tab');
		expect(modal()).toBeNull();
		const leaf = getLeaf.mock.results[0]?.value as { viewStates: unknown[] };
		expect(leaf.viewStates).toEqual([{ type: VIEW_TYPE_SNAPSHOT, state: { file: newest } }]);
	});

	it('orders the focus: New snapshot, the field and Take snapshot while open, then each row’s open and delete', async () => {
		await take('Level 3', new Date(2026, 2, 14, 19, 5));
		await take('Level 4', new Date(2026, 6, 2, 20, 40));
		fromSheet();
		const focusable = () =>
			Array.from(modal()?.querySelectorAll<HTMLElement>('input, button, [tabindex]:not([tabindex="-1"])') ?? []);

		expect(focusable()).toEqual([newButton(), opens()[0], deletes()[0], opens()[1], deletes()[1]]);
		newButton()?.click();
		expect(focusable()).toEqual([newButton(), field(), takeButton(), opens()[0], deletes()[0], opens()[1], deletes()[1]]);
	});
});

describe('the entry', () => {
	it('holds Take snapshot disabled while the label is blank or whitespace, and Enter does nothing', async () => {
		await sheet();
		pressCommand(plugin, 'take-snapshot');

		expect(field().placeholder).toBe('Level 5, or chapter 12');
		expect(entry()?.querySelector(`label[for="${field().id}"]`)?.textContent).toBe('Label');
		expect(takeButton().disabled).toBe(true);
		expect(takeButton().classList.contains('mod-cta')).toBe(true);
		type('   ');
		expect(takeButton().disabled).toBe(true);
		enter();
		await settle();

		expect(modal()).not.toBeNull();
		expect(app.vault.getFolderByPath('Sheetsmith snapshots')).toBeNull();
	});

	it('takes the label as typed on Enter, closes, and says so with Open, opening nothing by itself', async () => {
		await sheet();
		pressCommand(plugin, 'take-snapshot');
		const getLeaf = vi.spyOn(app.workspace, 'getLeaf');
		type(' Level 5 ');
		expect(takeButton().disabled).toBe(false);

		enter();
		await settle();
		await settle();

		expect(modal()).toBeNull();
		expect(Notice.instances.at(-1)?.messageEl.textContent).toBe('Snapshot " Level 5 " taken. Open');
		expect(getLeaf).not.toHaveBeenCalled();
		expect(snapshotFiles()).toHaveLength(1);

		pressNoticeLink();
		await settle();

		expect(getLeaf).toHaveBeenCalledWith('tab');
	});

	describe('while a take is being written', () => {
		/** Hold the vault's `create` open until `release` is called. */
		function holdCreate(): () => void {
			const create = app.vault.create.bind(app.vault);
			let release = (): void => undefined;
			const gate = new Promise<void>((resolve) => {
				release = resolve;
			});
			vi.spyOn(app.vault, 'create').mockImplementation(async (path: string, data: string) => {
				await gate;
				return create(path, data);
			});
			return () => release();
		}

		it('disables Take snapshot, marks the entry busy, and a second press or Enter takes nothing more', async () => {
			await sheet();
			pressCommand(plugin, 'take-snapshot');
			const release = holdCreate();
			type('Level 5');

			takeButton().click();
			await settle();
			expect(takeButton().disabled).toBe(true);
			expect(entry()?.getAttribute('aria-busy')).toBe('true');
			takeButton().click();
			enter();
			release();
			await settle();
			await settle();

			expect(snapshotFiles()).toHaveLength(1);
			expect(modal()).toBeNull();
		});

		it('finishes the write and raises the notice when the modal closes mid-write', async () => {
			const opened = fromSheet('label');
			const release = holdCreate();
			type('Level 5');
			takeButton().click();
			await settle();

			opened.close();
			expect(modal()).toBeNull();
			release();
			await settle();
			await settle();

			expect(snapshotFiles()).toHaveLength(1);
			expect(Notice.instances.at(-1)?.messageEl.textContent).toBe('Snapshot "Level 5" taken. Open');
		});
	});

	it('shows a refusal in the description’s place, keeps the label and the modal, and raises no notice', async () => {
		await sheet();
		pressCommand(plugin, 'take-snapshot');
		const layout = app.vault.getFileByPath(`${LAYOUT_FOLDER}/L.json`);
		if (!(layout instanceof TFile)) throw new Error('no layout');
		await app.vault.delete(layout);
		type('Level 5');
		const description = note()?.textContent;
		// Whatever the sheet said about its layout going is not the take's.
		const before = Notice.instances.length;

		takeButton().click();
		await settle();
		await settle();

		const refusal = `Layout "L" was not found in "${LAYOUT_FOLDER}", so the snapshot would have nothing to read through.`;
		expect(modal()).not.toBeNull();
		expect(note()?.textContent).toBe(refusal);
		expect(note()?.classList.contains('sheetsmith-snapshots-error')).toBe(true);
		expect(field().getAttribute('aria-invalid')).toBe('true');
		expect(field().getAttribute('aria-describedby')).toBe(note()?.id);
		expect(document.activeElement).toBe(field());
		expect(field().value).toBe('Level 5');
		expect(takeButton().disabled).toBe(false);
		expect(live()).toBe(refusal);
		expect(Notice.instances).toHaveLength(before);

		type('Level 5b');

		expect(note()?.textContent).toBe(description);
		expect(note()?.classList.contains('sheetsmith-snapshots-error')).toBe(false);
		expect(field().hasAttribute('aria-invalid')).toBe(false);
	});
});

describe('a row’s delete', () => {
	it('asks the app, then removes the row in place, says so, counts again, and focuses the next older row', async () => {
		await take('Level 3', new Date(2026, 2, 14, 19, 5));
		await take('Level 4', new Date(2026, 2, 20, 20, 40));
		await take('End of chapter 12', new Date(2026, 11, 7, 14, 32));
		fromSheet();
		const kept = opens()[2];

		deletes()[1]?.click();
		await settle();

		expect(app.fileManager.deletionPrompts.map((file) => file.path)).toEqual([
			'Sheetsmith snapshots/Aramil/Aramil - Level 4.md',
		]);
		expect(names()).toEqual(['End of chapter 12 Dec 7, 2026, 2:32 PM', 'Level 3 Mar 14, 2026, 7:05 PM']);
		expect(opens()[1]).toBe(kept);
		expect(live()).toBe('Deleted Level 4.');
		expect(count()).toBe('2 snapshots');
		expect(months()).toEqual(['December 2026', 'March 2026']);
		expect(document.activeElement).toBe(kept);
	});

	it('takes an emptied month’s heading with its last row', async () => {
		await three();
		fromSheet();

		deletes()[1]?.click();
		await settle();

		expect(months()).toEqual(['December 2026', 'March 2026']);
		expect(document.activeElement).toBe(opens()[1]);
	});

	it('focuses the row above where the last row went, then New snapshot where none is left, the entry as it was', async () => {
		await take('Level 3', new Date(2026, 2, 14, 19, 5));
		await take('Level 4', new Date(2026, 6, 2, 20, 40));
		fromSheet();

		deletes()[1]?.click();
		await settle();
		expect(document.activeElement).toBe(opens()[0]);

		deletes()[0]?.click();
		await settle();
		expect(empty()?.textContent).toBe('No snapshots of Aramil yet.');
		expect(count()).toBe('');
		expect(months()).toEqual([]);
		expect(entry()).toBeNull();
		expect(document.activeElement).toBe(newButton());
	});

	it('leaves an open entry open, with its text, through a delete', async () => {
		await take('Level 3', new Date(2026, 2, 14, 19, 5));
		fromSheet();
		newButton()?.click();
		type('Level 5');

		deletes()[0]?.click();
		await settle();

		expect(field().value).toBe('Level 5');
		expect(document.activeElement).toBe(newButton());
	});

	it('keeps the row and returns focus to its delete button when the app’s question is declined', async () => {
		await three();
		fromSheet();
		app.fileManager.confirmsDeletion = false;
		const pressed = deletes()[0];

		pressed?.click();
		await settle();

		expect(opens()).toHaveLength(3);
		expect(live()).toBe('');
		expect(document.activeElement).toBe(pressed);
	});
});

describe('the modal from a snapshot view', () => {
	async function snapshotView(path: string): Promise<SnapshotView> {
		const view = await openView(app, document.body, SnapshotView, plugin);
		await showFile(view, path);
		await app.workspace.revealLeaf(view.leaf as never);
		return view;
	}

	it('has no New snapshot and no entry, names the character, marks the open snapshot, and only closes on it', async () => {
		const [, , middle] = await three();
		await snapshotView(middle as string);
		const getLeaf = vi.spyOn(app.workspace, 'getLeaf');

		pressCommand(plugin, 'show-snapshots');

		expect(newButton()).toBeNull();
		expect(entry()).toBeNull();
		expect(modal()?.querySelector('.sheetsmith-snapshots-character')?.textContent).toBe('Aramil');
		expect(count()).toBe('3 snapshots');
		expect(document.activeElement).toBe(opens()[0]);
		expect(names()).toEqual(['End of chapter 12 Dec 7, 2026, 2:32 PM', 'Level 4 This snapshot', 'Level 3 Mar 14, 2026, 7:05 PM']);
		expect(opens()[1]?.lastElementChild?.getAttribute('aria-hidden')).toBe('true');
		opens()[1]?.click();
		await settle();

		expect(modal()).toBeNull();
		expect(getLeaf).not.toHaveBeenCalled();
	});

	it('opens from More options → Snapshots too', async () => {
		const only = await take('Level 3', new Date(2026, 2, 14, 19, 5));
		const view = await snapshotView(only);
		const menu = new Menu();
		view.onPaneMenu(menu as never, 'more-options');

		menu.items.find((item) => item.dom.textContent === TEXT.snapshots)?.dom.click();

		expect(document.body.querySelector('.modal-title')?.textContent).toBe('Snapshots');
		expect(view.containerEl.querySelector(`.view-action[aria-label="${TEXT.snapshots}"]`)).toBeNull();
	});

	it('offers neither door where its character is gone', async () => {
		const only = await take('Level 3', new Date(2026, 2, 14, 19, 5));
		await app.vault.delete(aramil);
		const view = await snapshotView(only);
		const menu = new Menu();
		view.onPaneMenu(menu as never, 'more-options');

		expect(pressCommand(plugin, 'show-snapshots', true)).toBe(false);
		expect(pressCommand(plugin, 'take-snapshot', true)).toBe(false);
		expect(menu.items.map((item) => item.dom.textContent)).toEqual([TEXT.openAsMarkdown, TEXT.deleteSnapshot]);
	});

	it('focuses the empty sentence once its last row is deleted', async () => {
		const only = await take('Level 3', new Date(2026, 2, 14, 19, 5));
		await snapshotView(only);
		pressCommand(plugin, 'show-snapshots');

		deletes()[0]?.click();
		await settle();

		expect(empty()?.textContent).toBe('No snapshots of Aramil yet.');
		expect(empty()?.getAttribute('tabindex')).toBe('-1');
		expect(document.activeElement).toBe(empty());
	});
});
