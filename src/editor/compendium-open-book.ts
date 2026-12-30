/*
 * The book whose page is in the table's place: which tab of it is open, what its
 * table is set to, and what led away from it
 * (`docs/features/compendium-editor-layout.md`, **A book's page**, **Going back, and
 * where focus goes**).
 *
 * **Its settings are its own**, so that opening a book changes nothing that is set
 * over the kinds. Only how each kind is sorted is one setting for both.
 */

import { tieKey } from '../parse/compendium';
import type { CompendiumKind } from '../types';
import { BookFacts, bookOf } from './compendium-book-facts';
import { TableSettings } from './compendium-entry-table';

/** A book's page and its tab, as the tab's state keeps them. */
export interface OpenBookState {
	id: string;
	/** The tab, by its kind's id. Absent until the book was read. */
	kind?: string;
}

const same = (one: string, other: string): boolean => tieKey(one) === tieKey(other);

export class OpenBook {
	/** What its table is set to. Its kind is the open tab. */
	readonly settings: TableSettings;
	/** What it is called, or was where no file names it any more. */
	name: string;
	/** Whether it was opened from the page of all books, which a narrow tab goes back to. */
	fromBooks = false;
	/** The button that began the new entry that is open over it, by its key. */
	began: string | null = null;
	/** The last of its own entries that was open. */
	row: string | null = null;
	/** Whether the open tab gave way to another as the book was last settled, or while a page was over it. */
	went = false;
	/** The kinds it last had a tab for. */
	private tabs: readonly string[] = [];

	constructor(readonly id: string, sorts: TableSettings['sorts'], kind: string | null = null) {
		this.name = id;
		this.settings = new TableSettings(sorts);
		this.settings.toKind(kind);
	}

	get state(): OpenBookState {
		const { id, settings: { kind } } = this;
		return kind === null ? { id } : { id, kind };
	}

	/** Whether a tie is of an entry in it. */
	holds(tie: string): boolean {
		return bookOf(tie) === tieKey(this.id);
	}

	/** Go to a tab. */
	toTab(kind: string): void {
		this.settings.toKind(kind);
		this.went = false;
	}

	/** Nothing is open over it, or is about to be from its own page. */
	rest(): void {
		this.began = null;
		this.row = null;
		this.went = false;
	}

	/**
	 * Settle the open tab on what the book has now, and answer its kind, or null
	 * where it has no entry. Where the open one is gone it is the one that took its
	 * place, or the last. `under` says that a page is over the book, whose way back is
	 * still to be told that a tab went: otherwise what is drawn now is told, and no
	 * later one.
	 */
	settle({ book, held }: BookFacts, under: boolean): CompendiumKind | null {
		const { settings, tabs } = this;
		if (!under) this.went = false;
		this.name = book.name;
		const kinds = held.map(({ kind }) => kind);
		const find = (id: string | null): CompendiumKind | undefined => (id === null ? undefined : kinds.find((kind) => same(kind.id, id)));
		this.tabs = kinds.map(({ id }) => id);
		const open = find(settings.kind);
		if (open !== undefined) return open;
		const at = tabs.findIndex((id) => settings.kind !== null && same(id, settings.kind));
		if (at !== -1) this.went = true;
		const next = at === -1 ? kinds[0] : (tabs.slice(at + 1).map(find).find((one) => one !== undefined) ?? kinds.at(-1));
		settings.toKind(next?.id ?? null);
		return next ?? null;
	}
}

/** The keys of the three buttons over a book's table that a new entry begins with. */
export const NEW = 'new';
export const NEW_ENTRY = 'new-entry';
export const BOOK_MORE = 'book-more';

/** Which of them begins an entry of this kind, as the book is now. */
export function beginsWith({ held }: Pick<BookFacts, 'held'>, kind: string): string {
	if (held.length === 0) return NEW_ENTRY;
	return held.some((one) => same(one.kind.id, kind)) ? NEW : BOOK_MORE;
}

/** What finds a tab, a book's row on the left and its row on the page of all books. */
export const tabKey = (kind: string): string => `tab ${tieKey(kind)}`;
export const bookRowKey = (book: string): string => `book ${tieKey(book)}`;
