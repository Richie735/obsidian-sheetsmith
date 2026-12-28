// @vitest-environment happy-dom
import { undo } from '@codemirror/commands';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JsonEditor, JsonEditorHost } from './json-editor';
import { Layout, serialiseLayout } from '../parse/layout';
import { App, Notice, TFile } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';

/*
 * The JSON view's draft (`docs/features/layout-json-view.md` §4, §7), driven
 * without a view: built into a bare element over a stub vault, with a host
 * that counts what it is asked. What the view adds — the toggle, Mod+S, the
 * vault events, a kept draft — is `view/layout-json-view.test.ts`'s, which also
 * drives Apply's rename migration and refusals through the whole plugin.
 */

const LAYOUT_PATH = `${LAYOUT_FOLDER}/Draft.sheetsmith`;
const NOTE_PATH = 'Characters/Draft.md';

const pos = (row: number) => ({ col: 1, row, width: 2, height: 1 });

function layout(): Layout {
	return {
		name: 'Draft',
		columns: 6,
		components: [{ id: 'hp', type: 'card', label: 'HP', position: pos(1) }],
	};
}

const NOTE = '---\nsheet-layout: Draft\n---\n\n## HP\n\n```sheet\nvalue: 12\n```\n';

let parent: HTMLElement;
let editor: JsonEditor | null = null;

beforeEach(() => {
	parent = document.body.createDiv();
	Notice.messages = [];
});

afterEach(() => {
	editor?.destroy();
	editor = null;
	parent.remove();
});

/** A vault holding the layout and one note on it, and a draft of the layout. */
async function drafted(note: string = NOTE): Promise<{ app: App; draft: JsonEditor; file: TFile }> {
	const app = new App();
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.createFolder('Characters');
	const file = await app.vault.create(LAYOUT_PATH, serialiseLayout(layout()));
	await app.vault.create(NOTE_PATH, note);
	const host: JsonEditorHost = {
		app: app as never,
		folder: LAYOUT_FOLDER,
		file: file as never,
		changedOnDisk: () => undefined,
		refreshSheets: () => undefined,
		flushSheets: async () => undefined,
		reloadSheets: async () => undefined,
	};
	editor = new JsonEditor(host, parent, serialiseLayout(layout()));
	return { app, draft: editor, file };
}

function type(draft: JsonEditor, text: string): void {
	const view = draft.editorView;
	view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
}

function relabelled(): string {
	const changed = layout();
	changed.components[0] = { ...changed.components[0]!, label: 'Hit points' };
	return serialiseLayout(changed);
}

const status = (): string | null => parent.querySelector('.sheetsmith-json-status')?.textContent ?? null;

function message(): string | null {
	const el = parent.querySelector<HTMLElement>('.sheetsmith-json-message');
	return el === null || el.hidden ? null : el.textContent;
}

function discardButton(): HTMLButtonElement | undefined {
	return Array.from(parent.querySelectorAll<HTMLButtonElement>('button')).find(
		(button) => button.textContent === 'Discard',
	);
}

describe('the JSON draft', () => {
	/** **Apply**, the bar's last button. */
	const applyButton = (): HTMLButtonElement =>
		Array.from(parent.querySelectorAll<HTMLButtonElement>('.sheetsmith-json-actions button')).at(-1)!;

	/** Whether Apply reads as something to press: enabled, and the accent button. */
	const offered = (): { disabled: boolean; cta: boolean } => ({
		disabled: applyButton().disabled,
		cta: applyButton().classList.contains('mod-cta'),
	});

	it('draws Apply as a plain, disabled button whenever the text is the file\'s, and the accent one once it differs', async () => {
		const { draft } = await drafted();
		// What the owner saw: "No changes", and Apply drawn as the accent
		// button. The app paints a disabled button at 0.7 opacity only, so an
		// accent one still read as pressable while doing nothing.
		expect(status()).toBe('No changes');
		expect(offered()).toEqual({ disabled: true, cta: false });

		type(draft, relabelled());
		expect(offered()).toEqual({ disabled: false, cta: true });

		draft.discard();
		expect(offered()).toEqual({ disabled: true, cta: false });

		type(draft, relabelled());
		await draft.apply();
		expect(status()).toBe('Applied');
		expect(offered()).toEqual({ disabled: true, cta: false });

		type(draft, serialiseLayout(layout()));
		draft.takeDisk(serialiseLayout(layout()));
		expect(offered()).toEqual({ disabled: true, cta: false });
	});

	it('reads No changes clean and Not applied dirty, and Discard takes the text back as one undoable step', async () => {
		const { draft } = await drafted();
		expect(status()).toBe('No changes');
		expect(discardButton()?.hidden).toBe(true);

		type(draft, relabelled());
		expect(status()).toBe('Not applied');
		expect(discardButton()?.hidden).toBe(false);

		discardButton()!.click();
		expect(draft.text).toBe(draft.baseText);
		expect(status()).toBe('No changes');
		expect(discardButton()?.hidden).toBe(true);

		undo(draft.editorView);
		expect(draft.text).toBe(relabelled());
	});

	it("says the file could not be written, with the vault's reason, and keeps the draft", async () => {
		const { app, draft, file } = await drafted();
		const before = await app.vault.read(file);
		app.vault.process = () => Promise.reject(new Error('disk full'));
		type(draft, relabelled());

		await draft.apply();

		expect(message()).toBe('Not applied, because the file could not be written: disk full.');
		expect(status()).toBe('Not applied');
		expect(draft.text).toBe(relabelled());
		expect(await app.vault.read(file)).toBe(before);
	});

	it('reads Applied after an Apply lands, and No changes again after a foreign write', async () => {
		const { draft } = await drafted();
		type(draft, relabelled());
		await draft.apply();
		expect(status()).toBe('Applied');

		draft.takeDisk(serialiseLayout(layout()));
		expect(status()).toBe('No changes');
	});

	it('names a kept section a new component lands on, in the one notice', async () => {
		const { draft } = await drafted(`${NOTE}\n## Inventory\n\nRope, 50 ft.\n`);
		const added = layout();
		added.components.push({ id: 'inventory', type: 'card', label: 'Inventory', position: pos(2) });
		type(draft, serialiseLayout(added));

		await draft.apply();

		expect(Notice.messages).toEqual([
			'1 character note already has a section called "Inventory", and this component now shows it. Rename the component if that section belongs to something else.',
		]);
	});

	it('says what a changed switch did to records already picked, in the notice Apply raises', async () => {
		const app = new App();
		await app.vault.createFolder(LAYOUT_FOLDER);
		const list = (key: string): string =>
			serialiseLayout({
				name: 'Draft',
				columns: 6,
				components: [
					{
						id: 'spells',
						type: 'record-set',
						label: 'Spells',
						position: pos(1),
						fields: [{ key, type: 'toggle', whileOn: true }],
					} as never,
				],
			});
		const file = await app.vault.create(LAYOUT_PATH, list('Active'));
		editor = new JsonEditor(
			{
				app: app as never,
				folder: LAYOUT_FOLDER,
				file: file as never,
				changedOnDisk: () => undefined,
				refreshSheets: () => undefined,
				flushSheets: async () => undefined,
				reloadSheets: async () => undefined,
			},
			parent,
			list('Active'),
		);
		type(editor, list('Is lit'));
		await editor.apply();
		expect(Notice.messages).toHaveLength(1);
		expect(Notice.messages[0]).toContain('"Active" was renamed to "Is lit". It turns picked modifiers on');
	});
});
