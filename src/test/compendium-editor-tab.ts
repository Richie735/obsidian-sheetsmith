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
import { App, Menu, Notice, TFile } from './obsidian-stub';
import { fakePlugin } from './plugin';
import { openView } from './workspace';

/** What the stylesheet sets on a tab with room for the kinds beside the rest. */
const WIDE = '--sheetsmith-compendium-wide';

export interface EditorTab {
	app: App;
	plugin: SheetsmithPlugin;
	view: CompendiumEditorView;
	/** Everything the tab draws. */
	el: HTMLElement;
	/** The page in place of the entries, or beside the kinds. */
	page: () => HTMLElement;
	/** The first button in sight with these words, or this accessible name. */
	button: (words: string, within?: HTMLElement) => HTMLButtonElement;
	/** Whether there is one, and it is not hidden. */
	has: (words: string, within?: HTMLElement) => boolean;
	press: (words: string, within?: HTMLElement) => Promise<void>;
	/** Choose in the menu of `[...]`: **New game**, **Import**, **Game settings**. With no game there is none, and the first two are buttons. */
	choose: (words: string) => Promise<void>;
	/** Make the tab wide enough for the kinds beside the rest, or not, as the stylesheet would say. */
	width: (wide: boolean) => void;
	/** The button of an entry's row in the table, by its tie. */
	row: (tie: string) => HTMLButtonElement;
	/** A field of the form, by its key: `name`, `field-range`, `modifier-0-amount`. */
	field: (key: string) => HTMLElement;
	control: (key: string) => HTMLTextAreaElement | HTMLSelectElement;
	/** Type over what a field holds, or choose in a menu or, as text, in a modifier's **Changes**. A modifier that is a sentence is opened first. */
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

/** The rows of the app's lists that are open: the window of **Changes**, or what is under a box. */
export const suggested = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('.suggestion-item'));

/** What each says, its parts told apart. */
export const suggestedSaid = (): string[] =>
	suggested().map((one) => (one.childElementCount === 0 ? (one.textContent ?? '') : Array.from(one.children, (part) => part.textContent).join(' | ')));

/** Open the window of a modifier's **Changes**, and search it. */
export function searchChanges({ field }: Pick<EditorTab, 'field'>, at: number, search = ''): HTMLInputElement {
	field(`modifier-${at}-target`).querySelector<HTMLButtonElement>('button')?.click();
	const box = document.querySelector<HTMLInputElement>('.modal > input');
	if (box === null) throw new Error('no window to search');
	if (search !== '') enter(box, search);
	return box;
}

/** Choose what a modifier changes: the name as it is spelled where that is offered, or as typed. */
export function chooseChange(tab: Pick<EditorTab, 'field'>, at: number, spelling: string): void {
	searchChanges(tab, at, spelling);
	const found =
		suggested().find((one) => one.querySelector('code')?.textContent === spelling) ?? suggested().find((one) => one.textContent === `Use "${spelling}" as typed`);
	if (found === undefined) throw new Error(`nothing offers "${spelling}": ${suggestedSaid().join('; ')}`);
	found.click();
}

const modifierRow = ({ page }: Pick<EditorTab, 'page'>, at: number): HTMLElement => {
	const row = page().querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-modifier')[at];
	if (row === undefined) throw new Error(`no modifier ${at + 1}`);
	return row;
};

/** A modifier's button: what opens it or closes it, or **Remove**. */
export const modifierButton = (tab: Pick<EditorTab, 'page'>, at: number, which: 'turn' | 'remove'): HTMLButtonElement => {
	const button = modifierRow(tab, at).querySelector<HTMLButtonElement>(`[data-key="modifier-${at}-${which}"]`);
	if (button === null) throw new Error(`modifier ${at + 1} has no "${which}"`);
	return button;
};

export async function removeModifier(tab: Pick<EditorTab, 'page'>, at: number): Promise<void> {
	modifierButton(tab, at, 'remove').click();
	await settled();
}

/** What a modifier is shown as: its sentence, or the line of what the file will hold while it is open. */
export function modifierSaid(tab: Pick<EditorTab, 'page'>, at: number): string | null {
	const row = modifierRow(tab, at);
	return (row.querySelector('.sheetsmith-compendium-editor-modifier-said') ?? row.querySelector('code'))?.textContent ?? null;
}

/** Whether a tab has room for the kinds beside the rest, as the stylesheet or a test says. */
const isWideNow = (el: HTMLElement): boolean => {
	const root = el.querySelector<HTMLElement>('.sheetsmith-compendium-editor') ?? el;
	return root.win.getComputedStyle(root).getPropertyValue(WIDE).trim() !== '';
};

/**
 * Tick a value of a filter over the table, or untick it, in the list its button opens.
 * `/book` is **Book**. One behind **More** is reached through that, where the tab shows it.
 */
export function tick({ el }: Pick<EditorTab, 'el'>, filter: string, value: string): void {
	const button = el.querySelector<HTMLElement>(`[data-key="filter ${filter}"]`);
	if (button === null) throw new Error(`no filter "${filter}"`);
	const more = button.closest('.sheetsmith-compendium-editor-more-panel') === null ? null : el.querySelector<HTMLElement>('[data-key="more-filters"]');
	if (more?.getAttribute('aria-expanded') === 'false' && isWideNow(el)) more.click();
	if (button.getAttribute('aria-expanded') !== 'true') button.click();
	const labels = Array.from(el.querySelectorAll<HTMLElement>(`#${button.getAttribute('aria-controls') ?? ''} label`));
	const box = labels.find((label) => label.textContent === value)?.querySelector('input');
	if (box == null) throw new Error(`"${filter}" has no "${value}"`);
	box.click();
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

/** Open the menu of where a form is saved, where it is behind **Change** still, and answer it. */
export function bookMenu({ page, control }: Pick<EditorTab, 'page' | 'control'>): HTMLSelectElement {
	page().querySelector<HTMLElement>('[data-key="change-book"]')?.click();
	return control('book') as HTMLSelectElement;
}

/** The rows of what is not saved of the open game, which are there whether or not their line is open. */
export const unsavedRows = ({ el }: Pick<EditorTab, 'el'>): HTMLButtonElement[] =>
	Array.from(el.querySelectorAll<HTMLButtonElement>('[data-key^="unsaved "]'));

/** What a form says of where it is saved. */
export const savesTo = ({ page }: Pick<EditorTab, 'page'>): string | null | undefined =>
	page().querySelector('.sheetsmith-compendium-editor-saves-to-line')?.firstChild?.textContent;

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

/** What a button is called: its accessible name, or the words of it that this width shows. */
function calledOf(one: HTMLElement, wide: boolean): string {
	const label = one.getAttribute('aria-label');
	if (label !== null) return label;
	const hidden = `sheetsmith-compendium-editor-on-${wide ? 'narrow' : 'wide'}`;
	return Array.from(one.childNodes, (node) => (node instanceof HTMLElement && (node.classList.contains(hidden) || node.getAttribute('aria-hidden') === 'true') ? '' : (node.textContent ?? ''))).join('');
}

/** What an element says to who does not see it: all of its text but what is hidden from them, such as an icon. */
export function heard(el: Element): string {
	const copy = el.cloneNode(true) as Element;
	for (const hidden of Array.from(copy.querySelectorAll('[aria-hidden="true"]'))) hidden.remove();
	return copy.textContent ?? '';
}

/** Open the app's menu behind a control, by the control's key, and answer what it offers. A ticked item ends in a tick. */
export async function offers({ el }: Pick<EditorTab, 'el'>, key: string): Promise<readonly string[]> {
	const button = el.querySelector<HTMLElement>(`[data-key="${key}"]`);
	if (button === null) throw new Error(`nothing is "${key}"`);
	button.focus();
	button.click();
	await settled();
	if (Menu.open === null) throw new Error(`"${key}" opened no menu`);
	return Menu.open.items.map(({ dom, checked }) => `${dom.querySelector('.menu-item-title')?.textContent ?? ''}${checked === true ? ' \u2713' : ''}`);
}

/** Choose in that menu. */
export async function pick(tab: Pick<EditorTab, 'el'>, key: string, words: string): Promise<void> {
	await offers(tab, key);
	const item = Menu.open?.items.find(({ dom }) => dom.querySelector('.menu-item-title')?.textContent === words);
	if (item === undefined) throw new Error(`"${key}" offers no "${words}"`);
	item.dom.click();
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
	wide = true,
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
	/** Whether the kinds are beside the rest, or null where a stylesheet is here to say. */
	wide?: boolean | null;
} = {}): Promise<EditorTab> {
	if (files !== null) await writeCompendium(app, files);
	plugin.settings.ownBooks = own;
	plugin.settings.ownGames = games;
	// The one thing of `onload` a tab lives on: a file changed anywhere is told.
	registerCompendiumEvents({ ...plugin, registerEvent: () => undefined } as unknown as SheetsmithPlugin);
	const view = await openView(app, into, CompendiumEditorView, plugin);
	await settled();
	const el = view.contentEl;
	const root = el.querySelector<HTMLElement>('.sheetsmith-compendium-editor') ?? el;
	const width = (on: boolean): void => root.setAttribute('style', on ? `${WIDE}: 1` : '');
	if (wide !== null) {
		width(wide);
		// The table was drawn with no stylesheet to say so. The app tells a tab its size once it is laid out.
		view.onResize();
	}
	const isWide = (): boolean => isWideNow(el);
	/** Whether what the classes and the width leave in sight holds this. */
	const inSight = (one: HTMLElement): boolean => {
		const has = (name: string): boolean => root.classList.contains(`sheetsmith-compendium-editor-${name}`);
		const inside = (name: string): boolean => one.closest(`.sheetsmith-compendium-editor-${name}`) !== null;
		if (inside('entries')) return !has('on-page') && (isWide() || has('on-entries')) && !(isWide() && inside('back'));
		return !inside('side') || isWide() || !(has('on-page') || has('on-entries'));
	};
	const buttons = (words: string, within = el): HTMLButtonElement[] =>
		Array.from(within.querySelectorAll('button')).filter(
			(one) => (calledOf(one, isWide()) === words || one.textContent === words) && inSight(one),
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
	const tab: EditorTab = {
		app,
		plugin,
		view,
		el,
		page: () => el.querySelector<HTMLElement>('.sheetsmith-compendium-editor-beside') ?? el,
		button,
		has: (words, within) => buttons(words, within).some((one) => one.closest('[hidden]') === null),
		press: async (words, within) => {
			button(words, within).focus();
			button(words, within).click();
			await settled();
		},
		choose: async (words) => {
			const more = root.querySelector<HTMLElement>('[data-key="more-options"]');
			if (more === null) {
				button(words).click();
				return settled();
			}
			more.click();
			const item = Menu.open?.items.find(({ dom }) => dom.querySelector('.menu-item-title')?.textContent === words);
			if (item === undefined) throw new Error(`the menu has no "${words}"`);
			item.dom.click();
			await settled();
		},
		width,
		row: (tie) => {
			const found = root.querySelector<HTMLButtonElement>(`[data-key="entry ${tie}"]`);
			if (found === null) throw new Error(`no row of "${tie}"`);
			return found;
		},
		field,
		control,
		type: (key, value) => {
			const modifier = /^modifier-(\d+)-(\w+)$/.exec(key);
			if (modifier !== null && el.querySelector(`[data-field="${key}"]`) === null) modifierButton(tab, Number(modifier[1]), 'turn').click();
			if (modifier?.[2] === 'target') chooseChange(tab, Number(modifier[1]), value);
			else enter(control(key), value);
		},
		open: async (target, back) => {
			await view.show({ ...target, game: 'emberfall' }, back ?? null);
			await settled();
		},
		text: (path) => app.vault.read(file(path)),
		file,
	};
	return tab;
}

/** The same vault and device, with the plugin started again: only what was stored is left. */
export function restarted({ app, plugin: { settings } }: EditorTab): Promise<EditorTab> {
	const plugin = fakePlugin(app);
	plugin.compendiumDrafts = new CompendiumDrafts(deviceStorage(app));
	return openEditorTab({ app, files: null, own: settings.ownBooks, games: settings.ownGames, plugin });
}
