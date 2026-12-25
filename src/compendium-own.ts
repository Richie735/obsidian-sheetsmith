/*
 * Which compendium books are the user's own
 * (`docs/features/compendium-entry-editor.md`, **Q1**).
 *
 * **The user says so, or the editor made the book.** Nothing in a file can tell a
 * hand-written book from a downloaded one, so a book nobody marked is read and
 * never written. The mark is kept with the plugin's settings and not in the file:
 * whose a book is depends on who is asking, and a mark in the file would travel
 * with shared homebrew.
 *
 * Kept as `system/book`, compared as a tie is.
 */

import { CompendiumBook, CompendiumSystem, tieKey } from './parse/compendium';

/** The settings as this reads and writes them. */
export interface OwnBooksSetting {
	held: () => readonly string[];
	keep: (books: readonly string[]) => Promise<void>;
}

export class OwnBooks {
	private readonly listeners = new Set<() => void>();

	constructor(private readonly setting: OwnBooksSetting) {}

	has(system: string, book: string): boolean {
		return this.setting.held().some((one) => tieKey(one) === tieKey(`${system}/${book}`));
	}

	async mark(system: string, book: string): Promise<void> {
		if (this.has(system, book)) return;
		await this.keep([...this.setting.held(), `${system}/${book}`]);
	}

	/** Take the mark back. The book's files are not touched. */
	async takeBack(system: string, book: string): Promise<void> {
		const gone = tieKey(`${system}/${book}`);
		await this.keep(this.setting.held().filter((one) => tieKey(one) !== gone));
	}

	/** Hear that a mark was made or taken back. Returns the way to stop. */
	onChange(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => void this.listeners.delete(listener);
	}

	private async keep(books: readonly string[]): Promise<void> {
		const kept = this.setting.keep(books);
		for (const listener of [...this.listeners]) listener();
		await kept;
	}
}

/** Why a book is read and not written. */
export function notMarkedSentence(book: string): string {
	return `${book} is not marked as yours, so it is not changed.`;
}

/** The folder new homebrew goes into, and the name that says a book may be the user's. */
export const HOMEBREW_FOLDER = 'homebrew';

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
		({ id }) => !own.has(system, id) && looksOwn(files.filter((one) => tieKey(one.book) === tieKey(id)).map(({ file }) => file)),
	);
}
