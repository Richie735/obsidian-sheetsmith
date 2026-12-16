// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TEXT } from '../en';
import type SheetsmithPlugin from '../main';
import { NO_FROZEN_LAYOUT } from '../parse/snapshot';
import { takeSnapshot } from '../snapshots';
import { readableTime } from '../snapshot-time';
import { appRenderedLink } from '../test/rendered-link';
import { App, MarkdownView, TFile } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';
import { triggerAction } from '../test/sheet-on-note';
import { loadPlugin, pressCommand } from '../test/plugin-shell';
import { openView, showFile } from '../test/workspace';
import { openAsSheet } from './open-as-sheet';
import { SheetView } from './sheet-view';
import { SnapshotView } from './snapshot-view';
import { VIEW_TYPE_SNAPSHOT } from './snapshot-view-type';

/*
 * The snapshot view (`docs/features/character-snapshots.md` § The snapshot
 * view, § Read-only), driven on a snapshot the take itself wrote: its banner,
 * its grid drawn through the frozen layout, what it lets through and what it
 * refuses, and the doors that route to it.
 */

const AT = (row: number) => ({ col: 1, row, width: 6, height: 3 });
const LAYOUT = {
	name: 'L',
	triggers: ['Long rest'],
	components: [
		{ id: 'level', type: 'card', label: 'Level', position: AT(1) },
		{ id: 'hp', type: 'pool', label: 'Hit points', max: 'level * 5', position: AT(4) },
		{ id: 'dice', type: 'track', label: 'Hit dice', count: 3, position: AT(7) },
		{ id: 'gear', type: 'table', label: 'Inventory', columns: [{ key: 'Qty', type: 'number' }], position: AT(10) },
		{
			id: 'pages',
			type: 'tab-set',
			label: 'Pages',
			position: AT(13),
			children: [
				{ id: 'notes', type: 'rich-text', label: 'Notes', position: AT(1) },
				{
					id: 'features',
					type: 'record-set',
					label: 'Features',
					position: AT(1),
					fields: [{ key: 'Uses', type: 'number', maxSource: 'record' }],
				},
			],
		},
	],
};
const CHARACTER = 'Characters/Aramil.md';
const CHARACTER_TEXT = [
	'---',
	'sheet-layout: L',
	'---',
	'',
	'## Level',
	'```sheet',
	'value: 3',
	'```',
	'',
	'## Notes',
	'Carries [[Sunblade]].',
	'',
	'## Features',
	'',
	'### Rage',
	'```sheet',
	'Uses: 1 / 2',
	'```',
	'',
].join('\n');

let app: App;

/** The file at `path`, or a failure naming the path. */
function fileAt(path: string): TFile {
	const file = app.vault.getFileByPath(path);
	if (!(file instanceof TFile)) throw new Error(`no file at "${path}"`);
	return file;
}
let plugin: SheetsmithPlugin;
let snapshotPath: string;

const settle = (): Promise<unknown> => new Promise((resolve) => window.setTimeout(resolve, 0));

async function snapshotOn(path = snapshotPath): Promise<SnapshotView> {
	const parent = document.createElement('div');
	document.body.appendChild(parent);
	const view = await openView(app, parent, SnapshotView, plugin);
	await showFile(view, path);
	await settle();
	return view;
}

const root = (view: SnapshotView): HTMLElement => view.contentEl;
const live = (view: SnapshotView): string =>
	root(view).querySelector('.sheetsmith-snapshot-banner [aria-live]')?.textContent ?? '';

beforeEach(async () => {
	app = new App();
	document.body.replaceChildren();
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(`${LAYOUT_FOLDER}/L.json`, JSON.stringify(LAYOUT));
	await app.vault.createFolder('Characters');
	await app.vault.createFolder('Items');
	await app.vault.create('Items/Sunblade.md', 'A blade.\n');
	const file = await app.vault.create(CHARACTER, CHARACTER_TEXT);
	plugin = await loadPlugin(app);
	const source = {
		file,
		flushSave: async () => undefined,
		getViewData: () => app.vault.rawContent(CHARACTER) as string,
	};
	const taken = await takeSnapshot(plugin, source as never, 'Level 3', new Date(2026, 11, 7, 14, 32));
	if (!taken.ok) throw new Error(taken.error);
	snapshotPath = taken.path;
});

afterEach(() => {
	document.body.replaceChildren();
});

describe('what the snapshot view draws', () => {
	it('heads the banner with the plain label, never a switch, though the character has other snapshots', async () => {
		const source = {
			file: fileAt(CHARACTER),
			flushSave: async () => undefined,
			getViewData: () => app.vault.rawContent(CHARACTER) as string,
		};
		const other = await takeSnapshot(plugin, source as never, 'Session 12', new Date(2026, 11, 8, 20, 0));
		if (!other.ok) throw new Error(other.error);
		const view = await snapshotOn();

		const heading = root(view).querySelector('.sheetsmith-snapshot-heading');
		expect(heading?.querySelector('.sheetsmith-snapshot-label')?.textContent).toBe('Level 3');
		expect(heading?.querySelector('select, .sheetsmith-snapshot-switch')).toBeNull();
	});

	it('draws the banner over the grid, and no Reset triggers action', async () => {
		const view = await snapshotOn();

		const banner = root(view).querySelector('.sheetsmith-snapshot-banner');
		expect(banner?.querySelector('.sheetsmith-snapshot-label')?.textContent).toBe('Level 3');
		expect(banner?.querySelector('.sheetsmith-snapshot-meta a.internal-link')?.getAttribute('data-href')).toBe(
			'Aramil',
		);
		expect(banner?.querySelector('.sheetsmith-snapshot-meta')?.textContent).toBe(
			`${readableTime(new Date(2026, 11, 7, 14, 32)) ?? ''} · Snapshot of Aramil`,
		);
		// *Read-only* is the chip's, not the meta's.
		expect(banner?.querySelector('.sheetsmith-snapshot-chip')?.textContent).toMatch(/· Read-only$/);
		expect(banner?.querySelector('.sheetsmith-snapshot-meta')?.textContent).not.toContain('not found');
		// Each separator ends the part before it, so a wrap never starts a line with one.
		expect(
			Array.from(banner?.querySelectorAll('.sheetsmith-snapshot-meta-part') ?? []).map((part) => part.textContent),
		).toEqual([`${readableTime(new Date(2026, 11, 7, 14, 32)) ?? ''} ·`, 'Snapshot of Aramil']);
		expect(root(view).firstElementChild).toBe(banner);
		expect(root(view).querySelector('.sheetsmith-grid')).not.toBeNull();
		// Never added: the snapshot view has a constructor of its own.
		expect(triggerAction(view)).toBeNull();
	});

	it('reads its frozen layout, not the live one', async () => {
		const layout = fileAt(`${LAYOUT_FOLDER}/L.json`);
		const changed = JSON.parse(JSON.stringify(LAYOUT)) as typeof LAYOUT;
		(changed.components[1] as { max: string }).max = 'level * 6';
		await app.vault.modify(layout, JSON.stringify(changed));

		const view = await snapshotOn();

		expect(root(view).querySelector('.sheetsmith-pool-max')?.textContent).toBe('15');
	});

	it('orders the chip, then the banner label, then the date, then the character', async () => {
		const view = await snapshotOn();
		const banner = root(view).querySelector('.sheetsmith-snapshot-banner');
		const label = banner?.querySelector('.sheetsmith-snapshot-label');
		const meta = banner?.querySelector('.sheetsmith-snapshot-meta');
		const chip = banner?.querySelector('.sheetsmith-snapshot-chip');

		expect(chip?.compareDocumentPosition(label as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		// The label before the muted line, in document order.
		expect(label?.compareDocumentPosition(meta as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
		const text = meta?.textContent ?? '';
		const at = (part: string): number => text.indexOf(part);
		const date = readableTime(new Date(2026, 11, 7, 14, 32)) ?? '';
		expect(at(date)).toBe(0);
		expect(at(date)).toBeLessThan(at('Snapshot of'));
		expect(text).not.toContain('Read-only');
		// The link closes the line.
		expect(meta?.lastElementChild?.querySelector('a.internal-link')).not.toBeNull();
	});

	it('leaves the date out where the snapshot carries no time, and keeps the order', async () => {
		const text = app.vault.rawContent(snapshotPath) ?? '';
		const untimed = text.replace(/^sheet-snapshot-taken:.*\n/m, '');
		expect(untimed).not.toBe(text);
		await app.vault.modify(fileAt(snapshotPath), untimed);

		const view = await snapshotOn();
		const banner = root(view).querySelector('.sheetsmith-snapshot-banner');

		expect(banner?.querySelector('.sheetsmith-snapshot-label')?.textContent).toBe('Level 3');
		expect(banner?.querySelector('.sheetsmith-snapshot-meta')?.textContent).toBe('Snapshot of Aramil');
		expect(banner?.querySelector('.sheetsmith-snapshot-meta a.internal-link')).not.toBeNull();
		// No age without a time: the chip says what it is and no more.
		expect(banner?.querySelector('.sheetsmith-snapshot-chip')?.textContent).toMatch(/Snapshot · Read-only$/);
	});

	it('reads the date alone where the snapshot names no character', async () => {
		const text = app.vault.rawContent(snapshotPath) ?? '';
		const orphan = text.replace(/^sheet-snapshot: .*$/m, 'sheet-snapshot: ""');
		expect(orphan).not.toBe(text);
		await app.vault.modify(fileAt(snapshotPath), orphan);

		const view = await snapshotOn();
		const banner = root(view).querySelector('.sheetsmith-snapshot-banner');

		expect(banner?.querySelector('.sheetsmith-snapshot-meta')?.textContent).toBe(
			`${readableTime(new Date(2026, 11, 7, 14, 32)) ?? ''}`,
		);
	});

	it('says where its character is not found, and still draws', async () => {
		await app.vault.delete(fileAt(CHARACTER));

		const view = await snapshotOn();

		expect(root(view).querySelector('.sheetsmith-snapshot-meta')?.textContent).toContain(
			'Snapshot of Aramil (note not found)',
		);
		expect(root(view).querySelector('.sheetsmith-grid')).not.toBeNull();
	});

	it('draws the banner and the reader’s sentence where the tail is gone', async () => {
		const file = fileAt(snapshotPath);
		const text = app.vault.rawContent(snapshotPath) ?? '';
		await app.vault.modify(file, text.slice(0, text.indexOf('## Layout as it stood')));

		const view = await snapshotOn();

		expect(root(view).querySelector('.sheetsmith-snapshot-banner')).not.toBeNull();
		expect(root(view).querySelector('.sheetsmith-error')?.textContent).toBe(
			`${NO_FROZEN_LAYOUT} ${TEXT.openAsMarkdown} shows its sections as text.`,
		);
		expect(root(view).querySelector('.sheetsmith-grid')).toBeNull();
	});

	it('draws the banner and says so where its copy of the layout does not parse', async () => {
		const file = fileAt(snapshotPath);
		const text = app.vault.rawContent(snapshotPath) ?? '';
		await app.vault.modify(file, text.replace('"name":"L"', '"name":7'));

		const view = await snapshotOn();

		expect(root(view).querySelector('.sheetsmith-error')?.textContent).toMatch(
			/^This snapshot's copy of its layout does not parse: .*\. Open as Markdown to read its sections, or to undo the edit to its copy of the layout\.$/,
		);
	});
});

describe('a snapshot is read-only', () => {
	it('freezes every field, takes out every write-only control, and marks every other button', async () => {
		const view = await snapshotOn();
		const fields = Array.from(root(view).querySelectorAll('input, select, textarea'));
		expect(fields.length).toBeGreaterThan(0);
		for (const field of fields) {
			const frozen = (field as HTMLInputElement).readOnly || (field as HTMLInputElement).disabled;
			expect(frozen).toBe(true);
		}
		const buttons = Array.from(root(view).querySelectorAll('button, [role="button"]'));
		for (const button of buttons) {
			const viewOnly = button.closest('[data-sheetsmith-view-only]') !== null;
			const writeOnly = button.closest('[data-sheetsmith-write-only]');
			if (writeOnly !== null) {
				expect(writeOnly.hasAttribute('inert')).toBe(true);
				expect(button.hasAttribute('aria-disabled')).toBe(false);
			} else {
				expect(button.getAttribute('aria-disabled')).toBe(viewOnly ? null : 'true');
			}
		}
	});

	it('changes nothing under a press on a blocked control, and says why once', async () => {
		const view = await snapshotOn();
		const before = root(view).querySelector('.sheetsmith-grid')?.innerHTML;
		const text = app.vault.rawContent(snapshotPath);
		// Blocked and taken out alike: an `inert` control reaches no reader, but a
		// synthetic event still does, and the freeze stops it as well.
		const blocked = Array.from(root(view).querySelectorAll<HTMLElement>('.sheetsmith-grid button')).filter(
			(button) =>
				button.getAttribute('aria-disabled') === 'true' || button.closest('[data-sheetsmith-write-only]') !== null,
		);
		expect(blocked.length).toBeGreaterThan(2);

		for (const button of blocked) {
			button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
			button.click();
			button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		}
		await settle();

		expect(root(view).querySelector('.sheetsmith-grid')?.innerHTML).toBe(before);
		expect(document.body.querySelector('.sheetsmith-anchored-panel, .sheetsmith-popover')).toBeNull();
		expect(app.vault.rawContent(snapshotPath)).toBe(text);
		expect(live(view)).toBe('This is a snapshot, so nothing on it changes.');
	});

	it('shows its second tab and opens a record, writing nothing and saying nothing', async () => {
		const view = await snapshotOn();
		const text = app.vault.rawContent(snapshotPath);
		const tabs = Array.from(root(view).querySelectorAll<HTMLElement>('[role="tab"]'));
		expect(tabs.map((tab) => tab.textContent)).toEqual(['Notes', 'Features']);

		tabs[1]?.click();
		expect(tabs[1]?.getAttribute('aria-selected')).toBe('true');
		tabs[1]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
		expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
		tabs[1]?.click();

		const disclosure = root(view).querySelector<HTMLButtonElement>('button[aria-expanded]');
		const was = disclosure?.getAttribute('aria-expanded');
		disclosure?.click();
		expect(disclosure?.getAttribute('aria-expanded')).not.toBe(was);
		disclosure?.click();
		expect(disclosure?.getAttribute('aria-expanded')).toBe(was);

		await settle();
		expect(app.vault.rawContent(snapshotPath)).toBe(text);
		expect(live(view)).toBe('');
	});

	it('lets a link through', async () => {
		const view = await snapshotOn();
		const cell = root(view).querySelector<HTMLElement>('.sheetsmith-grid .sheetsmith-cell');
		if (!cell) throw new Error('no cell');
		const link = appRenderedLink(cell, 'Items/Sunblade');
		const event = new MouseEvent('click', { bubbles: true, cancelable: true });
		link?.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
	});
});

describe('the doors to a snapshot', () => {
	it('auto-opens a snapshot in the snapshot view, never the sheet', async () => {
		const leaf = app.workspace.getLeaf(true);
		await leaf.open(new MarkdownView(leaf as never) as never);
		await leaf.setViewState({ type: 'markdown', state: { file: snapshotPath } });
		app.workspace.trigger('layout-change');
		await settle();

		expect(leaf.viewStates.at(-1)).toEqual({ type: VIEW_TYPE_SNAPSHOT, state: { file: snapshotPath } });
	});

	it('opens a snapshot’s markdown as the snapshot view through Open as sheet', async () => {
		plugin.markdownOverrides.add(snapshotPath);
		const view = await openView(app, document.body, MarkdownView);
		await showFile(view, snapshotPath);
		const leaf = view.leaf;
		leaf.viewStates.length = 0;

		openAsSheet(plugin, view as never);

		expect(leaf.viewStates).toEqual([{ type: VIEW_TYPE_SNAPSHOT, state: { file: snapshotPath } }]);
		expect(plugin.markdownOverrides.has(snapshotPath)).toBe(false);
	});

	it('opens a note carrying both keys as a sheet', async () => {
		const both = await app.vault.create(
			'Characters/Both.md',
			'---\nsheet-layout: L\nsheet-snapshot: "[[Aramil]]"\n---\n',
		);
		plugin.markdownOverrides.add(both.path);
		const view = await openView(app, document.body, MarkdownView);
		await showFile(view, both.path);
		const leaf = view.leaf;
		leaf.viewStates.length = 0;

		openAsSheet(plugin, view as never);

		expect(leaf.viewStates).toEqual([{ type: 'sheetsmith-sheet', state: { file: both.path } }]);
	});
});

describe('the snapshot commands', () => {
	async function activate(view: object): Promise<void> {
		await app.workspace.revealLeaf((view as { leaf: never }).leaf);
	}

	it('offers both on a sheet', async () => {
		const view = await openView(app, document.body, SheetView, plugin);
		await showFile(view, CHARACTER);
		await activate(view);

		expect(pressCommand(plugin, 'take-snapshot', true)).toBe(true);
		expect(pressCommand(plugin, 'show-snapshots', true)).toBe(true);
	});

	it('offers only Show snapshots on a snapshot', async () => {
		const view = await snapshotOn();
		await activate(view);

		expect(pressCommand(plugin, 'take-snapshot', true)).toBe(false);
		expect(pressCommand(plugin, 'show-snapshots', true)).toBe(true);
	});

	it('offers neither elsewhere', async () => {
		const view = await openView(app, document.body, MarkdownView);
		await showFile(view, CHARACTER);
		await activate(view);

		expect(pressCommand(plugin, 'take-snapshot', true)).toBe(false);
		expect(pressCommand(plugin, 'show-snapshots', true)).toBe(false);
	});
});
