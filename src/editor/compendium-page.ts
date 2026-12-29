/*
 * What the pages of the compendium editor share: what they may ask of the editor
 * around them, the question that lets a book be changed, and how an entry's values
 * are said (`docs/features/compendium-entry-editor.md`, **The editor**).
 */

import type { App, Component } from 'obsidian';
import type { CompendiumDrafts, Deleted, Draft } from '../compendium-drafts';
import type { OwnBooks } from '../compendium-own';
import type { CompendiumWriter } from '../compendium-writer';
import type { Compendiums, OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import type { JsonObject } from '../parse/compendium-edit';
import { modifierSays } from '../parse/compendium-typed';
import { EntryValue } from '../types';
import { ConfirmModal } from '../ui/confirm-modal';
import type { ImportStart } from './compendium-import-session';

/** The parts of the plugin the editor works through. */
export interface EditorServices {
	app: App;
	compendiums: Compendiums;
	writer: CompendiumWriter;
	drafts: CompendiumDrafts;
	own: OwnBooks;
	/** What a drawn markdown belongs to. */
	owner: Component;
}

/** What is beside the list. */
export type Shown =
	| { page: 'none' }
	| { page: 'game' }
	| { page: 'entry'; tie: string }
	| { page: 'kind'; id: string }
	/** A file being imported, which the tab holds while it is open. */
	| { page: 'import' }
	/** A file selected in Obsidian that is not used as it is, by its path in the vault. */
	| { page: 'file'; path: string }
	/** Something with no place in a file yet, by its draft's tag. */
	| { page: 'draft'; tag: string };

/** The page of what a draft is of. */
export function shownOf(draft: Draft): Shown {
	const { tag, id } = draft;
	if (id === null) return { page: 'draft', tag };
	if (draft.what === 'game') return { page: 'game' };
	return draft.what === 'kind' ? { page: 'kind', id } : { page: 'entry', tie: `${draft.book.id}/${id}` };
}

/** What a page asks of the editor. */
export interface PageHost extends EditorServices {
	/** Show something else, with focus on it: of `game`, or of the one that is open. */
	show: (shown: Shown, game?: string) => void;
	/** The page shows the same thing under another name, its draft having been saved. */
	moved: (shown: Shown, game?: string) => void;
	/** Open a form on something not in a file yet, nothing typed in it. */
	start: (draft: Draft) => void;
	/** Open the form on a new kind of the game, nothing typed in it. */
	addKind: () => void;
	/** The page has nothing more to show: `said` in its place, or the list. */
	leave: (said?: string) => void;
	/**
	 * Put something deleted back, and say how it went. `undoing` where it is a
	 * notice's Undo, which has to be offered again if it is refused.
	 */
	putBack: (gone: Deleted, undoing?: boolean) => void;
	/** Import a file: what was begun already, or something else from its start. */
	startImport: (start?: ImportStart) => void;
	/** Give up what is being imported. */
	dropImport: () => void;
	/** Show the list, on the entries of one kind in one book of a game. */
	showEntries: (game: string, kind: string, book: string) => void;
	/** What stays at the top of the page while it scrolls, just drawn, or nothing. */
	sticks: (row: HTMLElement | null) => void;
	/** Say something once to a screen reader. */
	say: (sentence: string) => void;
}

/** A page beside the list. */
export interface Page {
	/** What finds it again. */
	readonly shown: Shown;
	/** Move focus to its title. */
	focus: () => void;
	/** Save what is typed in it, where it is a form. */
	save?: () => Promise<void>;
	destroy: () => void;
}

/**
 * Ask once, and let the book be changed from here on. It writes no file. `onMine`
 * is run where the answer is yes, the book marked by then, and `onClosed` before
 * it, whatever the answer is.
 */
export function askMine(
	host: Pick<PageHost, 'app' | 'own'>,
	opened: OpenSystem,
	book: { id: string; name: string },
	onClosed?: () => void,
	onMine?: () => void,
): void {
	new ConfirmModal(
		host.app,
		`${TEXT.allowEditing} ${book.name}? Saving an entry then changes its file. If someone else sends you a newer copy of that file, replacing it loses what you changed.`,
		TEXT.allowEditing,
		() => {
			void host.own.mark(opened.system.id, book.id);
			onMine?.();
		},
		[],
		onClosed,
	).open();
}

/** The same of a game, whose own file may then be changed. */
export function askGameMine(host: Pick<PageHost, 'app' | 'own'>, { system: { id, name, file } }: OpenSystem, onClosed?: () => void): void {
	new ConfirmModal(
		host.app,
		`${TEXT.allowEditing} ${name}? Saving its name, a kind or a field then changes its ${file}. If someone else sends you a newer copy of that file, replacing it loses what you changed.`,
		TEXT.allowEditing,
		() => void host.own.markGame(id),
		[],
		onClosed,
	).open();
}

/** A value in a sentence or on a line. */
export function saidValue(value: EntryValue): string {
	if (typeof value === 'boolean') return value ? 'yes' : 'no';
	return typeof value === 'object' ? value.join(', ') : String(value);
}

/** An entry's name as its file holds it, or `none` where it holds nothing that is one. */
export function heldName({ name }: JsonObject, none: string): string {
	return typeof name === 'string' || typeof name === 'number' ? String(name) : none;
}

/** An entry's modifiers, one a line, or null where it has none. */
export function saidModifiers(modifiers: readonly unknown[]): string | null {
	return modifiers.length === 0 ? null : modifiers.map(modifierSays).join('\n');
}

/** A page's title, which takes focus as it opens. */
export function drawTitle(into: HTMLElement, text: string): HTMLElement {
	return into.createEl('h3', { cls: 'sheetsmith-compendium-editor-title', text, attr: { tabindex: '-1' } });
}

/** A button, its words, what it does, and its classes. */
export function drawButton(into: HTMLElement, text: string, press: () => void, cls = ''): HTMLButtonElement {
	const button = into.createEl('button', { text, ...(cls === '' ? {} : { cls }), attr: { type: 'button' } });
	button.addEventListener('click', press);
	return button;
}

let deletes = 0;

/** The button that deletes, and beside it what that costs, which the form says and the button is described by. */
export function drawDelete(into: HTMLElement, press: () => void): HTMLButtonElement {
	const button = drawButton(into, 'Delete', press, 'mod-warning');
	button.setAttribute('aria-describedby', into.createSpan({ attr: { id: `sheetsmith-compendium-delete-${++deletes}` } }).id);
	return button;
}
