/*
 * The compendium editor's tab open on a vault holding the invented compendium,
 * and the few presses its tests and its harness views make: a field typed in, a
 * button pressed by its words, a file read back.
 */

import { CompendiumDrafts, deviceStorage } from '../compendium-drafts';
import type { EditorTarget } from '../editor/compendium-editor';
import { registerCompendiumEvents } from '../compendiums';
import type SheetsmithPlugin from '../main';
import { BackTo, CompendiumEditorView } from '../view/compendium-editor-view';
import { EMBERFALL_FILES } from './compendium-example';
import { EMBERFALL_PATH, settled, writeCompendium } from './emberfall-vault';
import { pressNoticeLink } from './notice';
import { App, Notice, TFile } from './obsidian-stub';
import { fakePlugin } from './plugin';
import { openView } from './workspace';

export interface EditorTab {
	app: App;
	plugin: SheetsmithPlugin;
	view: CompendiumEditorView;
	/** Everything the tab draws. */
	el: HTMLElement;
	/** The page beside the list. */
	page: () => HTMLElement;
	/** The one button with these words, or this accessible name. */
	button: (words: string, within?: HTMLElement) => HTMLButtonElement;
	/** Whether there is one. */
	has: (words: string, within?: HTMLElement) => boolean;
	press: (words: string, within?: HTMLElement) => Promise<void>;
	/** A field of the form, by its key: `name`, `field-range`, `modifier-0-amount`. */
	field: (key: string) => HTMLElement;
	control: (key: string) => HTMLTextAreaElement | HTMLSelectElement;
	/** Type over what a field holds, or choose in a menu. */
	type: (key: string, value: string) => void;
	open: (target: Omit<EditorTarget, 'game'>, back?: BackTo) => Promise<void>;
	/** A compendium file's text, by its path in the game's folder. */
	text: (path: string) => Promise<string>;
	file: (path: string) => TFile;
}

/** Type into a box or choose in a menu, as a person does. */
export function enter(control: HTMLTextAreaElement | HTMLSelectElement | HTMLInputElement, value: string): void {
	control.focus();
	control.value = value;
	control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}

/**
 * Choose a file in an import, as the device's picker hands one over. **Its bytes are
 * here already**: the browser reads a real one on a clock of its own, which a shot on
 * virtual time does not wait for.
 */
export async function chooseFile({ el }: Pick<EditorTab, 'el'>, text: string, name: string): Promise<void> {
	const input = el.querySelector<HTMLInputElement>('input[type="file"]');
	if (input === null) throw new Error('no file input');
	const bytes = new TextEncoder().encode(text);
	const file = { name, size: bytes.length, arrayBuffer: () => Promise.resolve(bytes.buffer) };
	Object.defineProperty(input, 'files', { configurable: true, value: [file] });
	input.dispatchEvent(new Event('change'));
	await settled();
}

/** Press a notice's action, the last one's unless told: **Undo**. */
export async function undo(notice = Notice.instances.at(-1)): Promise<void> {
	pressNoticeLink(notice);
	await settled();
}

/** Press a button of the open modal, by its words. */
export async function answer(words: string): Promise<void> {
	const found = Array.from(document.querySelectorAll<HTMLButtonElement>('.modal button')).find((one) => one.textContent === words);
	if (found === undefined) throw new Error(`no modal offers "${words}"`);
	found.click();
	await settled();
}

/** Every write the vault is asked for from now on, as `member path`. */
export function countWrites(app: App): readonly string[] {
	const writes: string[] = [];
	const vault = app.vault as unknown as Record<string, (...args: unknown[]) => unknown>;
	for (const member of ['create', 'createBinary', 'createFolder', 'modify', 'modifyBinary', 'process', 'append', 'delete', 'trash', 'rename', 'copy']) {
		const real = vault[member];
		if (typeof real !== 'function') continue;
		vault[member] = (...args) => {
			const [on] = args;
			writes.push(`${member} ${typeof on === 'string' ? on : String((on as { path?: unknown }).path)}`);
			return real.apply(app.vault, args);
		};
	}
	return writes;
}

/** Hold every read of the game from now on, until what this answers is run. */
export function heldReads({ plugin: { compendiums } }: EditorTab): () => Promise<void> {
	const real = compendiums.openAt.bind(compendiums);
	let go = (): void => undefined;
	const gate = new Promise<void>((resolve) => (go = resolve));
	compendiums.openAt = async (id) => {
		const opened = await real(id);
		await gate;
		return opened;
	};
	return async () => {
		compendiums.openAt = real;
		go();
		await settled();
	};
}

export async function openEditorTab({
	app = new App(),
	files = EMBERFALL_FILES,
	own = ['emberfall/my-table'],
	games = [],
	into = document.body,
	plugin = fakePlugin(app),
}: {
	/** A vault made already. Its files are its own. */
	app?: App;
	files?: Readonly<Record<string, unknown>> | null;
	/** The books that are the user's, as the settings hold them. */
	own?: readonly string[];
	/** The games that are, the same way. */
	games?: readonly string[];
	into?: HTMLElement;
	plugin?: SheetsmithPlugin;
} = {}): Promise<EditorTab> {
	if (files !== null) await writeCompendium(app, files);
	plugin.settings.ownBooks = own;
	plugin.settings.ownGames = games;
	// The one thing of `onload` a tab lives on: a file changed anywhere is told.
	registerCompendiumEvents({ ...plugin, registerEvent: () => undefined } as unknown as SheetsmithPlugin);
	const view = await openView(app, into, CompendiumEditorView, plugin);
	await settled();
	const el = view.contentEl;
	const buttons = (words: string, within = el): HTMLButtonElement[] =>
		Array.from(within.querySelectorAll('button')).filter(
			(one) => one.getAttribute('aria-label') === words || (one.textContent ?? '') === words,
		);
	const button = (words: string, within = el): HTMLButtonElement => {
		const [found] = buttons(words, within);
		if (found === undefined) throw new Error(`no button "${words}"`);
		return found;
	};
	const field = (key: string): HTMLElement => {
		const found = el.querySelector<HTMLElement>(`[data-field="${key}"]`);
		if (found === null) throw new Error(`no field "${key}"`);
		return found;
	};
	const control = (key: string): HTMLTextAreaElement | HTMLSelectElement => {
		const found = field(key).querySelector<HTMLTextAreaElement | HTMLSelectElement>('textarea, select');
		if (found === null) throw new Error(`no control in "${key}"`);
		return found;
	};
	const file = (path: string): TFile => {
		const found = app.vault.getFileByPath(`${EMBERFALL_PATH}/${path}`);
		if (found === null) throw new Error(`no file "${path}"`);
		return found;
	};
	return {
		app,
		plugin,
		view,
		el,
		page: () => el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-beside') ?? el,
		button,
		has: (words, within) => buttons(words, within).length > 0,
		press: async (words, within) => {
			button(words, within).focus();
			button(words, within).click();
			await settled();
		},
		field,
		control,
		type: (key, value) => enter(control(key), value),
		open: async (target, back) => {
			await view.show({ ...target, game: 'emberfall' }, back ?? null);
			await settled();
		},
		text: (path) => app.vault.read(file(path)),
		file,
	};
}

/** The same vault and device, with the plugin started again: only what was stored is left. */
export function restarted({ app, plugin: { settings } }: EditorTab): Promise<EditorTab> {
	const plugin = fakePlugin(app);
	plugin.compendiumDrafts = new CompendiumDrafts(deviceStorage(app));
	return openEditorTab({ app, files: null, own: settings.ownBooks, games: settings.ownGames, plugin });
}
