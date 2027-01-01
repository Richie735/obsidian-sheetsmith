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
import { tieKey } from '../parse/compendium';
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
	/** Show the layout editor, as its command does. */
	openLayoutEditor: () => void;
}

/** What is beside the kinds: a page, or none, which is the table of a kind's entries or of a book's. */
export type Shown =
	| { page: 'none' }
	/** **Game settings**, and the heading of it to go to. */
	| { page: 'game'; at?: GamePart }
	/** Every book of the game. One of them has no page here: its table is in the kinds' place. */
	| { page: 'books' }
	| { page: 'entry'; tie: string }
	/** A kind's own page, and what to do on it as it opens. */
	| { page: 'kind'; id: string; at?: KindPart }
	/** The variables of the game, and one of them by its spelling. */
	| { page: 'variables' }
	| { page: 'variable'; id: string }
	/** A file being imported, which the tab holds while it is open. */
	| { page: 'import' }
	/** A file selected in Obsidian that is not used as it is, by its path in the vault. */
	| { page: 'file'; path: string }
	/** Something with no place in a file yet, by its draft's tag. */
	| { page: 'draft'; tag: string };

/** On what holds a page, while that takes the whole width and not the one a form reads well at. */
export const WHOLE = 'sheetsmith-compendium-editor-whole';

/** What **Game settings** may be opened at. */
export type GamePart = 'deleted';
/** What a kind's page may be opened at: a new field, begun there as **Add field** begins one. */
export type KindPart = 'new-field';

/** What finds the row or the button of a thing again: what it opens. */
export function keyOf(shown: Shown): string {
	switch (shown.page) {
		case 'entry':
			return `entry ${tieKey(shown.tie)}`;
		case 'draft':
			return `draft ${shown.tag}`;
		case 'kind':
			return `kind ${tieKey(shown.id)}`;
		case 'variable':
			return `variable ${shown.id}`;
		default:
			return shown.page;
	}
}

/** The control of `into` that has focus, by its key, or null. */
export function focusedKey(into: HTMLElement): string | null {
	const active = into.ownerDocument.activeElement as HTMLElement | null;
	return active !== null && into.contains(active) ? (active.dataset.key ?? null) : null;
}

/** Move focus to what has a key. Answers whether anything has. */
export function focusKey(into: HTMLElement, key: string): boolean {
	const found = into.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
	found?.focus();
	return found !== null;
}

/** The page of what a draft is of. */
export function shownOf(draft: Draft): Shown {
	const { tag, id } = draft;
	if (id === null) return { page: 'draft', tag };
	switch (draft.what) {
		case 'game':
			return { page: 'game' };
		case 'kind':
			return { page: 'kind', id };
		case 'variable':
			return { page: 'variable', id };
		default:
			return { page: 'entry', tie: `${draft.book.id}/${id}` };
	}
}

/** What the way back is called on a tab with room for the kinds beside it, and on one without. */
export interface BackWords {
	wide: string;
	narrow: string;
}

/** What a page asks of the editor. */
export interface PageHost extends EditorServices {
	/** Go where the page was opened from, by place. */
	goBack: () => void;
	/** What that is called. */
	backWords: () => BackWords;
	/** Show something else, with focus on it: of `game`, or of the one that is open. */
	show: (shown: Shown, game?: string) => void;
	/** The same for what an Undo brought back, which goes back to the book that is open only where it is of that book. */
	showAgain: (shown: Shown, game?: string) => void;
	/** The page shows the same thing under another name, its draft having been saved. */
	moved: (shown: Shown, game?: string) => void;
	/** Open a form on something not in a file yet, nothing typed in it. */
	start: (draft: Draft) => void;
	/** Open the form on a new kind of the game, nothing typed in it. */
	addKind: () => void;
	/** A new entry of a kind on its own page, by a name to begin with. */
	write: (kind: string, name: string) => void;
	/** The page has nothing more to show: `said` in its place, or where the way back leads. */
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
	/** An import finished, and the page of what it came to is shown: the kinds beside it are those of the game it went into. */
	importedInto: (game: string) => void;
	/** Show the page of a book of a game, on the entries it has of one kind. */
	showEntries: (game: string, kind: string, book: string) => void;
	/** What stays at the top of the page while it scrolls, just drawn, or nothing. */
	sticks: (row: HTMLElement | null) => void;
	/** Say something once to a screen reader. */
	say: (sentence: string) => void;
}

/** A page beside the kinds. */
export interface Page {
	/** What finds it again. */
	readonly shown: Shown;
	/** Move focus to its title, or to the part of it that was asked for, which it begins where that is a new field. */
	focus: (at?: GamePart | KindPart) => void;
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
		`${TEXT.allowEditing} ${book.name}? Saving an entry, a kind, a field or a variable then changes its file. If someone else sends you a newer copy of that file, replacing it loses what you changed.`,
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
		`${TEXT.allowEditing} ${name}? Saving its name, a kind, a field or a variable then changes its ${file}. If someone else sends you a newer copy of that file, replacing it loses what you changed.`,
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

/** Yes or no where it stands alone under its name: in a column of the table, and on the page of an entry to read. */
export const yesOrNo = (value: boolean): string => (value ? 'Yes' : 'No');

/** An entry's name as its file holds it, or `none` where it holds nothing that is one. */
export function heldName({ name }: JsonObject, none: string): string {
	return typeof name === 'string' || typeof name === 'number' ? String(name) : none;
}

/** An entry's modifiers, one a line, or null where it has none. */
export function saidModifiers(modifiers: readonly unknown[]): string | null {
	return modifiers.length === 0 ? null : modifiers.map(modifierSays).join('\n');
}

/** A title of a page or of the table, which takes focus as it opens. */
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
