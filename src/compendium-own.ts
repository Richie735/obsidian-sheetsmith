/*
 * Which compendium books and which games are the user's own
 * (`docs/features/compendium-entry-editor.md`, **Q1**, **Whose `system.json` it is**).
 *
 * **The user says so, or the editor made it.** Nothing in a file can tell a
 * hand-written book from a downloaded one, so a book nobody marked is read and
 * never written, and a game's `system.json` the same. The mark is kept with the
 * plugin's settings and not in the file: whose a book is depends on who is asking,
 * and a mark in the file would travel with shared homebrew.
 *
 * A book is kept as `system/book` and a game as `system`, compared as a tie is.
 */

import { CompendiumBook, CompendiumSystem, filesOf, tieKey } from './parse/compendium';

/** One list of the settings as this reads and writes it. */
export interface OwnSetting {
	held: () => readonly string[];
	keep: (own: readonly string[]) => Promise<void>;
}

export class OwnBooks {
	private readonly listeners = new Set<() => void>();

	constructor(
		private readonly books: OwnSetting,
		private readonly games: OwnSetting,
	) {}

	has(system: string, book: string): boolean {
		return holds(this.books, `${system}/${book}`);
	}

	mark(system: string, book: string): Promise<void> {
		return this.add(this.books, `${system}/${book}`);
	}

	/** Take the mark back. The book's files are not touched. */
	takeBack(system: string, book: string): Promise<void> {
		return this.drop(this.books, `${system}/${book}`);
	}

	/** The same three of a game, whose mark is for its `system.json` alone. */
	hasGame(system: string): boolean {
		return holds(this.games, system);
	}

	markGame(system: string): Promise<void> {
		return this.add(this.games, system);
	}

	takeBackGame(system: string): Promise<void> {
		return this.drop(this.games, system);
	}

	private async add(setting: OwnSetting, one: string): Promise<void> {
		if (!holds(setting, one)) await this.keep(setting, [...setting.held(), one]);
	}

	private async drop(setting: OwnSetting, gone: string): Promise<void> {
		await this.keep(setting, setting.held().filter((one) => tieKey(one) !== tieKey(gone)));
	}

	/** The books of a game that are the user's. */
	booksOf({ id, books }: Pick<CompendiumSystem, 'id' | 'books'>): readonly CompendiumBook[] {
		return books.filter((book) => this.has(id, book.id));
	}

	/** Hear that a mark was made or taken back. Returns the way to stop. */
	onChange(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => void this.listeners.delete(listener);
	}

	private async keep(setting: OwnSetting, own: readonly string[]): Promise<void> {
		const kept = setting.keep(own);
		for (const listener of [...this.listeners]) listener();
		await kept;
	}
}

const holds = (setting: OwnSetting, own: string): boolean => setting.held().some((one) => tieKey(one) === tieKey(own));

/** Why a book is read and not written, or a game's own file. */
export function notMarkedSentence(name: string): string {
	return `${name} is not marked as yours, so it is not changed.`;
}

/** The folder new homebrew goes into, and the name that says a book may be the user's. */
export const HOMEBREW_FOLDER = 'homebrew';

/** The folder an import's books go into. None of them looks like the user's own there, since a second import replaces what it holds. */
export const IMPORTED_FOLDER = 'imported';

/** What a new book is called until the user names it. Everything unsaved under one name goes into one book. */
export const HOMEBREW_BOOK = 'Homebrew';

/**
 * Whether **This book is mine** leads for a book in these files: every one of
 * them sits in a folder named `homebrew`, in any case, inside the game's folder.
 * A hint for which button comes first and which books a menu offers to mark, since
 * plugin settings may not reach every device. It marks nothing.
 */
export function looksOwn(files: readonly string[]): boolean {
	return (
		files.length > 0 &&
		files.every((file) => file.split('/').slice(0, -1).some((folder) => folder.toLowerCase() === HOMEBREW_FOLDER))
	);
}

/** The books not marked as the user's that look like theirs, which a menu of their books offers to mark. */
export function likelyOwn(
	{ id: system, books, files }: Pick<CompendiumSystem, 'id' | 'books' | 'files'>,
	own: Pick<OwnBooks, 'has'>,
): readonly CompendiumBook[] {
	return books.filter(
		({ id }) => !own.has(system, id) && looksOwn(filesOf({ files }, id).map(({ file }) => file)),
	);
}
