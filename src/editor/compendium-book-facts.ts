/*
 * What a book comes to: how many entries it has of each kind, how many of those are
 * replaced, what its own replace, and which books the left side lists
 * (`docs/features/compendium-editor-layout.md`, **The left side**, **What a count
 * counts**).
 *
 * **Every place that says a number of a book asks here**, so that its row, its page,
 * its tabs and the page of all books cannot differ. A book's count is of every
 * entry in it, replaced ones too, which a kind's own count leaves out.
 *
 * It imports nothing from `obsidian`.
 */

import { CompendiumBook, CompendiumSystem, isReplaced, tieKey } from '../parse/compendium';
import type { BookName } from '../parse/compendium-edit';
import type { CompendiumKind } from '../types';
import { countOf, grouped, pluralOf } from '../ui/noun-in-sentence';
import { entriesOf } from './compendium-import-said';

/** What a book has of one kind. */
export interface HeldKind {
	kind: CompendiumKind;
	count: number;
}

export interface BookFacts {
	book: CompendiumBook;
	/** Each kind it has an entry of, in the game's order. */
	held: readonly HeldKind[];
	/** Each it has none of, the same way. */
	without: readonly CompendiumKind[];
	/** Every entry in it. */
	count: number;
	/** How many of them something else replaces. */
	replaced: number;
}

/** A tie's book, as ties are compared. */
export const bookOf = (tie: string): string => tieKey(tie.slice(0, tie.indexOf('/')));

/** Every book of a game, in the order its files are read. */
export function factsOfBooks(system: CompendiumSystem): readonly BookFacts[] {
	const counts = new Map<string, Map<string, number>>();
	const gone = new Map<string, number>();
	for (const { tie, kind } of system.entries) {
		const book = bookOf(tie);
		const kinds = counts.get(book) ?? new Map<string, number>();
		kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
		counts.set(book, kinds);
		if (isReplaced(system, tie)) gone.set(book, (gone.get(book) ?? 0) + 1);
	}
	return system.books.map((book) => {
		const its = counts.get(tieKey(book.id));
		const held = system.kinds.flatMap((kind) => {
			const count = its?.get(kind.id);
			return count === undefined ? [] : [{ kind, count }];
		});
		return {
			book,
			held,
			without: system.kinds.filter(({ id }) => its?.has(id) !== true),
			count: held.reduce((sum, one) => sum + one.count, 0),
			replaced: gone.get(tieKey(book.id)) ?? 0,
		};
	});
}

/** One of them by its id, or null where no file names it. */
export function factsOfBook(system: CompendiumSystem, id: string): BookFacts | null {
	return factsOfBooks(system).find(({ book }) => tieKey(book.id) === tieKey(id)) ?? null;
}

/** How many entries the book's own replace themselves, each once, by the book those are in. Not one whose book the game does not have. */
export function replacedBy(system: CompendiumSystem, id: string): readonly { book: CompendiumBook; count: number }[] {
	const gone = new Set<string>();
	for (const [tie, old] of system.replaces) if (bookOf(tie) === tieKey(id)) for (const one of old) if (system.byTie.has(tieKey(one))) gone.add(tieKey(one));
	return system.books.flatMap((book) => {
		const count = [...gone].filter((tie) => bookOf(tie) === tieKey(book.id)).length;
		return count === 0 ? [] : [{ book, count }];
	});
}

/** How many books are listed under the kinds. The rest are on the page of all of them. */
export const LISTED = 6;

/** The books that are listed: the first ones, and in the last place the open one where it is none of those. */
export function listedBooks(books: readonly BookFacts[], open: string | null): readonly BookFacts[] {
	const first = books.slice(0, LISTED);
	const its = open === null ? undefined : books.find(({ book }) => tieKey(book.id) === tieKey(open));
	return its === undefined || first.includes(its) ? first : [...first.slice(0, LISTED - 1), its];
}

/** What each book is called among others: its name, and its id where another there has that name too. */
export function nameApart(books: readonly BookName[]): (book: BookName) => string {
	const key = ({ name }: BookName): string => name.trim().toLowerCase();
	return (book) => (books.filter((one) => key(one) === key(book)).length > 1 ? `${book.name} (${book.id})` : book.name);
}

/** That all of so many are replaced, after their count. */
export const allReplacedSaid = (count: number): string => (count === 1 ? ', replaced' : ', all replaced');

/** What it holds, a kind at a time: `3 spells`, `2 knacks`. Replaced ones too, which its own page tells apart. */
export function holdsSaid({ held }: BookFacts): readonly string[] {
	return held.length === 0 ? ['No entries yet'] : held.map(({ kind, count }) => countOf(count, kind.name));
}

/** What its own replace, a book at a time: `1 in Core rules`, `1 in Gull relics`. */
export function replacesSaid(system: CompendiumSystem, id: string): readonly string[] {
	return replacedBy(system, id).map(({ book, count }) => `${grouped(count)} in ${book.name}`);
}

/** Every entry of it: `9 entries`, or `2 entries, all replaced`. */
export function countSaid({ count, replaced }: BookFacts): string {
	return `${entriesOf(count)}${count > 0 && replaced === count ? allReplacedSaid(count) : ''}`;
}

/** What a tab is called to who does not see it: `Spells, 3 entries`. A kind's row is called the same. */
export const kindSaid = ({ name }: Pick<CompendiumKind, 'name'>, count: number): string => `${pluralOf(name)}, ${entriesOf(count)}`;
