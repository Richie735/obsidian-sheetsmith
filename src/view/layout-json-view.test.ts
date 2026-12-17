// @vitest-environment happy-dom
import { forceLinting } from '@codemirror/lint';
import { EditorView } from '@codemirror/view';
import { describe, expect, it, vi } from 'vitest';
import { LayoutJsonView } from './layout-json-view';
import { LayoutEditorView } from './layout-editor-view';
import { SheetView } from './sheet-view';
import { JsonEditor } from '../editor/json-editor';
import type SheetsmithPlugin from '../main';
import { Layout, serialiseLayout } from '../parse/layout';
import { App, Notice, TextFileView } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';
import { loadPlugin, pressCommand } from '../test/plugin-shell';
import { lastNotice } from '../test/notice';
import { openView, showFile } from '../test/workspace';

/*
 * The JSON view (`docs/features/layout-json-view.md`), driven through the
 * plugin's own `onload`, so the view is the one `main.ts` registers and the
 * toggle is the command `commands.ts` registers. The stub's leaf swaps views
 * for these cases (`Workspace.swapsViews`), as the app does, so a toggle goes
 * through the same unload and load a real one does.
 *
 * The draft's own cases — the status, Discard, a failed write, the adoption
 * its carry says — are `editor/json-editor.test.ts`'s, driven without a view.
 */

const LAYOUT_PATH = `${LAYOUT_FOLDER}/JSON view.sheetsmith`;
const NOTE_PATH = 'Characters/JSON view.md';

const pos = (row: number) => ({ col: 1, row, width: 2, height: 1 });

function layout(): Layout {
	return {
		name: 'JSON view',
		columns: 6,
		components: [
			{ id: 'hp', type: 'card', label: 'HP', position: pos(1) },
			{ id: 'wounds', type: 'pool', label: 'Wounds', position: pos(2), max: 'hp' },
			{
				id: 'skills',
				type: 'table',
				label: 'Skills',
				position: pos(3),
				columns: [
					{ key: 'Name' },
					{ key: 'Training', type: 'level', levels: ['None', 'Proficient', 'Expert'] },
				],
			},
		],
	} as Layout;
}

const NOTE =
	'---\nsheet-layout: JSON view\n---\n\n## HP\n\n```sheet\nvalue: 12\n```\n\n## Skills\n\n| Name | Training |\n| --- | --- |\n| Arcana | Expert |\n';

async function tick(): Promise<void> {
	await new Promise((resolve) => window.setTimeout(resolve, 0));
}

interface Opened {
	app: App;
	plugin: SheetsmithPlugin;
	pane: LayoutEditorView;
	read: (path?: string) => Promise<string>;
}

/** A vault with the fixture, the plugin loaded, and the layout editor on it. */
async function opened(options: { sheet?: boolean; path?: string } = {}): Promise<
	Opened & { sheet: SheetView | null }
> {
	const app = new App();
	app.workspace.swapsViews = true;
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.createFolder('Characters');
	const path = options.path ?? LAYOUT_PATH;
	await app.vault.create(path, serialiseLayout(layout()));
	const note = await app.vault.create(NOTE_PATH, NOTE);
	const plugin = await loadPlugin(app);
	let sheet: SheetView | null = null;
	if (options.sheet === true) {
		sheet = await openView(app, document.body, SheetView, plugin);
		await (sheet as unknown as TextFileView).onLoadFile(note);
		await tick();
	}
	const pane = await openView(app, document.body, LayoutEditorView, plugin);
	await showFile(pane, path);
	await app.workspace.revealLeaf(pane.leaf as never);
	Notice.messages = [];
	Notice.instances = [];
	return {
		app,
		plugin,
		pane,
		sheet,
		read: async (at = path) => app.vault.read(app.vault.getFileByPath(at)!),
	};
}

/** Press **Toggle JSON editing**, and let the swap and the load settle. */
async function toggle(plugin: SheetsmithPlugin): Promise<void> {
	pressCommand(plugin, 'toggle-layout-json');
	await tick();
	await tick();
}

/** The view in the pane's leaf, as the JSON view. */
function jsonView(pane: LayoutEditorView): LayoutJsonView {
	const view = (pane.leaf as unknown as { view: unknown }).view;
	if (!(view instanceof LayoutJsonView)) throw new Error('the leaf is not the JSON view');
	return view;
}

function draftOf(view: LayoutJsonView): JsonEditor {
	const editor = view.editor;
	if (editor === null) throw new Error('the JSON view holds no draft');
	return editor;
}

/** Replace the whole draft, as typing would. */
function type(view: LayoutJsonView, text: string): void {
	const editor = draftOf(view).editorView;
	editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: text } });
}

/** The fixture with the Card relabelled, on its unchanged id. */
function relabelled(): string {
	const changed = layout();
	changed.components[0] = { ...changed.components[0]!, label: 'Hit points' };
	return serialiseLayout(changed);
}

function statusOf(view: LayoutJsonView): string | null {
	return view.contentEl.querySelector('.sheetsmith-json-status')?.textContent ?? null;
}

function messageOf(view: LayoutJsonView): string | null {
	const el = view.contentEl.querySelector<HTMLElement>('.sheetsmith-json-message');
	return el === null || el.hidden ? null : el.textContent;
}

/** Count the writes to one path from here on. */
function countWrites(app: App, path: string): { count: number; texts: string[] } {
	const seen = { count: 0, texts: [] as string[] };
	const modify = app.vault.modify.bind(app.vault);
	app.vault.modify = async (file, content) => {
		if (file.path === path) {
			seen.count += 1;
			seen.texts.push(content);
		}
		return modify(file, content);
	};
	return seen;
}

describe('the JSON view: applying', () => {
	it('writes the text exactly as typed, in one write, and refreshes an open sheet once', async () => {
		const { app, plugin, pane, sheet, read } = await opened({ sheet: true });
		await toggle(plugin);
		const view = jsonView(pane);
		const refresh = vi.spyOn(sheet!, 'refresh');
		const writes = countWrites(app, LAYOUT_PATH);
		// Hand formatting, which Apply keeps: two spaces rather than tabs.
		const typed = JSON.stringify({ ...layout(), columns: 4 }, null, 2);
		type(view, typed);
		expect(statusOf(view)).toBe('Not applied');

		await draftOf(view).apply();
		await tick();

		expect(await read()).toBe(typed);
		expect(writes.count).toBe(1);
		expect(refresh).toHaveBeenCalledTimes(1);
		expect(statusOf(view)).toBe('Applied');
		// Its own write coming back through `modify` changed nothing.
		expect(draftOf(view).text).toBe(typed);
		expect(Notice.messages).toEqual([]);
	});

	it('writes nothing for a text that does not parse, and puts the caret on the error', async () => {
		const { app, plugin, pane, read } = await opened();
		const before = await read();
		await toggle(plugin);
		const view = jsonView(pane);
		const writes = countWrites(app, LAYOUT_PATH);
		const broken = before.replace('"columns": 6,', '"columns": 6');
		type(view, broken);

		await draftOf(view).apply();

		expect(writes.count).toBe(0);
		expect(await read()).toBe(before);
		// The comma is missing at the end of line 3, and that is where the
		// message, and the caret, put the author: just after the `6`.
		expect(messageOf(view)).toMatch(/^Line 3: /);
		const editor = draftOf(view).editorView;
		expect(editor.hasFocus).toBe(true);
		const caret = editor.state.selection.main.head;
		expect(caret).toBe(broken.indexOf('"columns": 6') + '"columns": 6'.length);
	});

	it('writes nothing where the file changed since the draft began, and reloads with the copy', async () => {
		const { app, plugin, pane, read } = await opened();
		await toggle(plugin);
		const view = jsonView(pane);
		type(view, relabelled());
		// A write whose `modify` has not reached the view yet.
		const outside = serialiseLayout({ ...layout(), columns: 8 });
		const trigger = vi.spyOn(app.vault, 'trigger').mockImplementationOnce(() => undefined);
		await app.vault.modify(app.vault.getFileByPath(LAYOUT_PATH)!, outside);
		trigger.mockRestore();
		const writes = countWrites(app, LAYOUT_PATH);

		await draftOf(view).apply();
		await tick();

		expect(writes.texts.filter((text) => text !== outside)).toEqual([]);
		expect(await read()).toBe(outside);
		expect(draftOf(view).text).toBe(outside);
		expect(lastNotice()).toBe(
			'"JSON view" changed on disk, so the JSON view reloaded it. Text not applied here was dropped. Copy layout',
		);
	});

	it('reloads silently on a foreign write with a clean draft, and with the notice with a dirty one', async () => {
		const { app, plugin, pane } = await opened();
		await toggle(plugin);
		const view = jsonView(pane);
		const file = app.vault.getFileByPath(LAYOUT_PATH)!;

		const first = serialiseLayout({ ...layout(), columns: 8 });
		await app.vault.modify(file, first);
		await tick();
		expect(draftOf(view).text).toBe(first);
		expect(Notice.instances).toEqual([]);

		type(view, relabelled());
		const second = serialiseLayout({ ...layout(), columns: 10 });
		await app.vault.modify(file, second);
		await tick();
		expect(draftOf(view).text).toBe(second);
		expect(lastNotice()).toBe(
			'"JSON view" changed on disk, so the JSON view reloaded it. Text not applied here was dropped. Copy layout',
		);
		// One transaction kept in history: Mod+Z brings the draft back.
		const editor = draftOf(view).editorView;
		const { undo } = await import('@codemirror/commands');
		undo(editor);
		expect(draftOf(view).text).toBe(relabelled());
	});

	it('migrates a relabelled section, flushing sheets first and reloading after, with one notice', async () => {
		const { plugin, pane, sheet, read } = await opened({ sheet: true });
		await toggle(plugin);
		const view = jsonView(pane);
		const order: string[] = [];
		vi.spyOn(sheet!, 'flushSave').mockImplementation(async () => {
			order.push('flush');
		});
		vi.spyOn(sheet!, 'reload').mockImplementation(async () => {
			order.push('reload');
		});
		type(view, relabelled());

		await draftOf(view).apply();
		await tick();

		const note = await read(NOTE_PATH);
		expect(note).toBe(NOTE.replace('## HP\n', '## Hit points\n'));
		expect(order[0]).toBe('flush');
		expect(order.at(-1)).toBe('reload');
		expect(Notice.messages).toHaveLength(1);
		expect(Notice.messages[0]).toContain('"Hit points"');
		expect(view.contentEl.querySelector<HTMLElement>('.sheetsmith-json-report')?.hidden).toBe(true);
	});

	it('leaves a note holding both labels to the collision, once, as the visual editor does', async () => {
		const { app, plugin, pane, read } = await opened();
		const both = NOTE.replace('## Skills', '## Hit points\n\n```sheet\nvalue: 18\n```\n\n## Skills');
		await app.vault.modify(app.vault.getFileByPath(NOTE_PATH)!, both);
		await toggle(plugin);
		const view = jsonView(pane);
		type(view, relabelled());

		await draftOf(view).apply();
		await tick();

		// The same note through the visual editor is `layout-editor.test.ts`'s
		// 'leaves a note holding both labels to the migration's collision
		// clause': one notice, the collision, no adoption sentence.
		expect(await read(NOTE_PATH)).toBe(both);
		expect(Notice.messages).toHaveLength(1);
		expect(Notice.messages[0]).toContain('Nothing was renamed');
		expect(Notice.messages[0]).not.toContain('this component now shows');
	});

	it('names a formula still reading a removed id, and migrates nothing in notes', async () => {
		const { plugin, pane, read } = await opened();
		await toggle(plugin);
		const view = jsonView(pane);
		const changed = layout();
		changed.components[0] = { ...changed.components[0]!, id: 'hit_points' };
		type(view, serialiseLayout(changed));

		await draftOf(view).apply();
		await tick();

		expect(await read(NOTE_PATH)).toBe(NOTE);
		expect(Notice.messages).toEqual([]);
		const report = view.contentEl.querySelector('.sheetsmith-json-report')?.textContent;
		expect(report).toContain('Applied. These formulas read ids this layout no longer has:');
		expect(report).toContain('Wounds (Max formula) reads "hp"');
	});

	it('migrates nothing from a file outside the folder', async () => {
		const outside = 'Elsewhere/JSON view.sheetsmith';
		const { app, plugin, pane, read } = await opened({ path: outside });
		await app.vault.createFolder('Elsewhere').catch(() => undefined);
		await toggle(plugin);
		const view = jsonView(pane);
		type(view, relabelled());

		await draftOf(view).apply();
		await tick();

		expect(await read(outside)).toBe(relabelled());
		expect(await read(NOTE_PATH)).toBe(NOTE);
		expect(Notice.messages).toEqual([]);
	});

	it('joins a rename and a level reorder into one notice, with the reorder counting notes', async () => {
		const { plugin, pane } = await opened();
		await toggle(plugin);
		const view = jsonView(pane);
		const changed = layout();
		changed.components[0] = { ...changed.components[0]!, label: 'Hit points' };
		changed.components[2] = {
			...changed.components[2]!,
			columns: [
				{ key: 'Name' },
				{ key: 'Training', type: 'level', levels: ['None', 'Expert', 'Proficient'] },
			],
		} as Layout['components'][number];
		type(view, serialiseLayout(changed));

		await draftOf(view).apply();
		await tick();

		expect(Notice.messages).toHaveLength(1);
		const [said] = Notice.messages;
		expect(said).toContain('"Hit points"');
		expect(said).toContain('"Expert" was 2 and is now 1');
		expect(said).toContain('1 character note');
	});

	it('opens CodeMirror\'s search panel from **Search**', async () => {
		const { plugin, pane } = await opened();
		await toggle(plugin);
		const view = jsonView(pane);
		const search = view.contentEl.querySelector<HTMLButtonElement>(
			'button[aria-label="Search and replace"]',
		);
		search!.click();
		expect(view.contentEl.querySelector('.cm-search')).not.toBeNull();
	});

	it('words the search panel in sentence case, from en.ts', async () => {
		const { plugin, pane } = await opened();
		await toggle(plugin);
		const view = jsonView(pane);
		draftOf(view).openSearch();
		const panel = view.contentEl.querySelector<HTMLElement>('.cm-search')!;
		const buttons = Array.from(panel.querySelectorAll<HTMLElement>('button.cm-button'), (b) => b.textContent);
		expect(buttons).toEqual(['Next', 'Previous', 'All', 'Replace', 'Replace all']);
		const labels = Array.from(panel.querySelectorAll<HTMLElement>('label'), (l) => l.textContent);
		expect(labels).toEqual(['Match case', 'Regular expression', 'Whole word']);
		const fields = Array.from(panel.querySelectorAll<HTMLInputElement>('input.cm-textfield'), (f) =>
			f.getAttribute('placeholder'),
		);
		expect(fields).toEqual(['Find', 'Replace']);
		expect(panel.querySelector('[name="close"]')?.getAttribute('aria-label')).toBe('Close');
	});

	it('follows the app into its dark theme and back, on a theme change', async () => {
		const { app, plugin, pane } = await opened();
		await toggle(plugin);
		const editor = draftOf(jsonView(pane)).editorView;
		expect(editor.state.facet(EditorView.darkTheme)).toBe(false);
		app.switchTheme(true);
		try {
			expect(editor.state.facet(EditorView.darkTheme)).toBe(true);
		} finally {
			app.switchTheme(false);
		}
		expect(editor.state.facet(EditorView.darkTheme)).toBe(false);
	});

	it('applies on Mod+S through its own scope, and through the command only while dirty', async () => {
		const { plugin, pane, read } = await opened();
		await toggle(plugin);
		const view = jsonView(pane);
		await plugin.app.workspace.revealLeaf(pane.leaf);
		expect(pressCommand(plugin, 'apply-layout-json', true)).toBe(false);
		type(view, relabelled());
		expect(pressCommand(plugin, 'apply-layout-json', true)).toBe(true);

		(view.scope as unknown as { press(m: string[], k: string): boolean }).press(['Mod'], 's');
		await tick();
		await tick();

		expect(await read()).toBe(relabelled());
	});
});

describe('the JSON view: leaving with text not applied', () => {
	it('keeps a dirty draft on leaving with the kept notice, and gives it back on the same bytes', async () => {
		const { app, plugin, pane } = await opened();
		const other = `${LAYOUT_FOLDER}/Other.sheetsmith`;
		await app.vault.create(other, serialiseLayout({ ...layout(), name: 'Other' }));
		await toggle(plugin);
		const view = jsonView(pane);
		type(view, relabelled());

		await showFile(view, other);
		expect(lastNotice()).toBe(
			'"JSON view" is not saved. Its changes are kept until Obsidian closes; open it again to get them back. Copy layout',
		);
		expect(plugin.unsavedLayouts.peek(LAYOUT_PATH)).toMatchObject({
			source: 'json',
			reason: 'draft',
			text: relabelled(),
		});

		await showFile(view, LAYOUT_PATH);
		expect(draftOf(view).text).toBe(relabelled());
		expect(draftOf(view).dirty).toBe(true);
	});

	it('keeps a draft across a toggle with no notice, and the layout editor says it is there', async () => {
		const { plugin, pane } = await opened();
		await toggle(plugin);
		type(jsonView(pane), relabelled());
		Notice.instances = [];

		await toggle(plugin);

		expect(Notice.instances).toEqual([]);
		const visual = (pane.leaf as unknown as { view: unknown }).view as LayoutEditorView;
		expect(visual).toBeInstanceOf(LayoutEditorView);
		const block = visual.contentEl.querySelector('.sheetsmith-editor-unsaved');
		expect(block?.textContent).toContain(
			'"JSON view" has JSON edits not applied. Open it as JSON to apply or discard them.',
		);
		// Peeked, never taken: the store still holds it for the JSON view.
		expect(plugin.unsavedLayouts.peek(LAYOUT_PATH)?.source).toBe('json');

		block?.querySelector<HTMLButtonElement>('[data-sheetsmith-focus="edit-as-json"]')?.click();
		await tick();
		await tick();
		expect(draftOf(jsonView(pane)).text).toBe(relabelled());
	});

	it('drops a kept draft with the changed-while-closed notice where the file moved on', async () => {
		const { app, plugin, pane } = await opened();
		await toggle(plugin);
		type(jsonView(pane), relabelled());
		await toggle(plugin);
		const outside = serialiseLayout({ ...layout(), columns: 8 });
		await app.vault.modify(app.vault.getFileByPath(LAYOUT_PATH)!, outside);
		await tick();

		await toggle(plugin);

		expect(draftOf(jsonView(pane)).text).toBe(outside);
		expect(lastNotice()).toBe(
			'"JSON view" changed on disk while it was closed, so the changes not saved to it were dropped. Copy layout',
		);
	});

	it('opens on the layout editor\'s unsaveable layout when toggled from it, dirty', async () => {
		const { app, plugin, pane, read } = await opened();
		const base = await read();
		const held = relabelled();
		// Kept the way the layout editor keeps a layout it could not save.
		const other = `${LAYOUT_FOLDER}/Other.sheetsmith`;
		await app.vault.create(other, serialiseLayout({ ...layout(), name: 'Other' }));
		await showFile(pane, other);
		plugin.unsavedLayouts.keep(LAYOUT_PATH, {
			source: 'pane',
			reason: 'invalid',
			message: 'Nope.',
			base,
			text: held,
		});
		await showFile(pane, LAYOUT_PATH);
		Notice.instances = [];

		await toggle(plugin);

		const draft = draftOf(jsonView(pane));
		expect(draft.text).toBe(held);
		expect(draft.dirty).toBe(true);
		expect(Notice.instances).toEqual([]);
	});

	it('drops a dirty draft with the deleted notice when its file is deleted', async () => {
		const { app, plugin, pane } = await opened();
		await toggle(plugin);
		const view = jsonView(pane);
		type(view, relabelled());

		await app.vault.delete(app.vault.getFileByPath(LAYOUT_PATH)!);
		await tick();

		expect(lastNotice()).toBe(
			'"JSON view" was deleted, so the changes not saved to it were dropped. Copy layout',
		);
		expect(plugin.unsavedLayouts.peek(LAYOUT_PATH)).toBeUndefined();
		expect(view.contentEl.textContent).toBe('No layout is open.');
	});
});

describe('the JSON view: a file that does not open as a layout', () => {
	it('opens a broken file with its error placed and the repair line, and applies the fix', async () => {
		const { app, pane, read } = await opened();
		const fixed = serialiseLayout(layout());
		const broken = fixed.replace('"columns": 6,', '"columns": 6');
		await app.vault.modify(app.vault.getFileByPath(LAYOUT_PATH)!, broken);
		await tick();
		await tick();
		const repair = pane.contentEl.querySelector<HTMLButtonElement>(
			'[data-sheetsmith-focus="edit-as-json"]',
		);
		expect(repair?.textContent).toBe('Edit as JSON');

		repair!.click();
		await tick();
		await tick();
		const view = jsonView(pane);
		expect(statusOf(view)).toBe('Does not parse');
		expect(messageOf(view)).toMatch(/^Line 3: /);
		// The engine's own position is not said again after the line.
		expect(messageOf(view)).not.toMatch(/position|column/);
		// The line holding the problem has its number marked, in place of a
		// lint column of its own. Forced, since the linter waits for rest.
		forceLinting(draftOf(view).editorView);
		await tick();
		const marked = view.contentEl.querySelector('.cm-lineNumbers .sheetsmith-json-line-error');
		expect(marked?.textContent).toBe('3');
		// And the underline sits on the `6` the comma should follow, on line 3.
		const underlined = view.contentEl.querySelector('.cm-lintRange-error');
		expect(underlined?.textContent).toBe('6');
		expect(view.contentEl.querySelector('.cm-gutter-lint')).toBeNull();
		const note = view.contentEl.querySelector<HTMLElement>('.sheetsmith-json-repair');
		expect(note?.hidden).toBe(false);

		type(view, fixed);
		await draftOf(view).apply();
		await tick();
		expect(await read()).toBe(fixed);
		expect(note?.hidden).toBe(true);
	});
});
