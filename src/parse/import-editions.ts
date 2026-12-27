/*
 * Which books of a game a new one may be a newer edition of
 * (`docs/features/compendium-import.md`, **A newer edition of a book that is there**).
 *
 * Two editions are two books, and each entry they share would show twice. What
 * says that one is the newer is `updates`, which is by id and kind, so a book is
 * offered where at least half of the new one's entries have both in it. **Their ids
 * alone say which kind they are**, so a file that is an edition of a book starts out
 * in that book's kind, whatever the file is called.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { CompendiumBook, CompendiumSystem, tieKey } from './compendium';

/** A book that qualifies, and how many of the new book's entries it has. */
export interface Edition {
	book: CompendiumBook;
	shared: number;
}

/** Whether following a book's `updates` comes to `id`, by which a new book of that id would close a loop. */
function leadsTo(books: readonly CompendiumBook[], from: CompendiumBook, id: string): boolean {
	const seen = new Set<string>();
	for (let at: CompendiumBook | undefined = from; at !== undefined && !seen.has(tieKey(at.id)); ) {
		const next: string | undefined = at.updates;
		if (next !== undefined && tieKey(next) === tieKey(id)) return true;
		seen.add(tieKey(at.id));
		at = next === undefined ? undefined : books.find((one) => tieKey(one.id) === tieKey(next));
	}
	return false;
}

/** The books a new one with these entries may update, the most shared first and then by name. */
export function editionsOf(
	{ books, places, byTie }: Pick<CompendiumSystem, 'books' | 'places' | 'byTie'>,
	ids: readonly string[],
	kind: string,
	newBook: string,
): readonly Edition[] {
	const wanted = new Set(ids.map(tieKey));
	const shared = new Map<string, number>();
	for (const [key, { book, id }] of places) {
		const entry = byTie.get(key);
		if (entry === undefined || tieKey(entry.kind) !== tieKey(kind) || !wanted.has(tieKey(id))) continue;
		shared.set(tieKey(book), (shared.get(tieKey(book)) ?? 0) + 1);
	}
	return books
		.map((book) => ({ book, shared: shared.get(tieKey(book.id)) ?? 0 }))
		.filter((one) => one.shared > 0 && one.shared * 2 >= ids.length && !leadsTo(books, one.book, newBook))
		.sort((one, other) => other.shared - one.shared || one.book.name.localeCompare(other.book.name) || one.book.id.localeCompare(other.book.id));
}

/** The kind that at least half of these entries are of already, in one book of the game, or null. The most shared one. */
export function kindShared({ places, byTie }: Pick<CompendiumSystem, 'places' | 'byTie'>, ids: readonly string[]): string | null {
	const wanted = new Set(ids.map(tieKey));
	const shared = new Map<string, { kind: string; count: number }>();
	for (const [key, { book, id }] of places) {
		const entry = byTie.get(key);
		if (entry === undefined || !wanted.has(tieKey(id))) continue;
		const at = JSON.stringify([tieKey(book), tieKey(entry.kind)]);
		shared.set(at, { kind: entry.kind, count: (shared.get(at)?.count ?? 0) + 1 });
	}
	const [most] = [...shared.values()].sort((one, other) => other.count - one.count);
	return most !== undefined && most.count * 2 >= ids.length ? most.kind : null;
}
