/*
 * What the pages of the compendium editor share: what they may ask of the editor
 * around them, the question that marks a book, and how an entry's values are
 * said (`docs/features/compendium-entry-editor.md`, **The editor**).
 */

import type { App, Component } from 'obsidian';
import type { CompendiumDrafts, DeletedEntry, EntryDraft } from '../compendium-drafts';
import type { OwnBooks } from '../compendium-own';
import type { CompendiumWriter } from '../compendium-writer';
import type { Compendiums, OpenSystem } from '../compendiums';
import type { JsonObject } from '../parse/compendium-edit';
import { modifierSays } from '../parse/compendium-typed';
import { EntryValue } from '../types';
import { ConfirmModal } from '../ui/confirm-modal';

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
	/** Something with no place in a file yet, by its draft's tag. */
	| { page: 'draft'; tag: string };

/** What a page asks of the editor. */
export interface PageHost extends EditorServices {
	/** Show something else, with focus on it. */
	show: (shown: Shown) => void;
	/** The page shows the same thing under another name, its draft having become an entry. */
	moved: (shown: Shown) => void;
	/** Open a form on something not in a file yet, nothing typed in it. */
	start: (draft: EntryDraft) => void;
	/** The page has nothing more to show: `said` in its place, or the list. */
	leave: (said?: string) => void;
	/**
	 * Put a deleted entry back, and say how it went. `undoing` where it is a
	 * notice's Undo, which has to be offered again if it is refused.
	 */
	putBack: (entry: DeletedEntry, undoing?: boolean) => void;
	/** What stays at the top of the page while it scrolls, just drawn. */
	sticks: (row: HTMLElement) => void;
	/** Say something once to a screen reader. */
	say: (sentence: string) => void;
}

/** A page beside the list. */
export interface Page {
	/** What finds it again. */
	readonly shown: Shown;
	/** Move focus to its title. */
	focus: () => void;
	destroy: () => void;
}

/**
 * Ask once, and mark the book. It writes no file. `onMine` is run where the
 * answer is yes, the book marked by then, and `onClosed` before it, whatever the
 * answer is.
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
		`Mark ${book.name} as yours? Saving an entry then changes its file. If someone else sends you a newer copy of that file, replacing it loses what you changed.`,
		'Mark as mine',
		() => {
			void host.own.mark(opened.system.id, book.id);
			onMine?.();
		},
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

/** A button, its words, and what it does. */
export function drawButton(into: HTMLElement, text: string, press: () => void, cls = ''): HTMLButtonElement {
	const button = into.createEl('button', { text, attr: { type: 'button' } });
	if (cls !== '') button.addClass(cls);
	button.addEventListener('click', press);
	return button;
}
