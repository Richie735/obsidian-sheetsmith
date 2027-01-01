/*
 * What a request to write a compendium file comes to, and what deciding one is
 * given to work with (`docs/features/compendium-entry-editor.md`, **Writing one thing**).
 *
 * Its own module because four decide: an entry's change is the writer's own
 * (`compendium-writer.ts`), a kind's or a game's is `compendium-kind-writer.ts`'s,
 * a variable's `compendium-variable-writer.ts`'s and an import's
 * `compendium-import-writer.ts`'s, which the writer hands its reads and writes to.
 */

import type { TFile } from 'obsidian';
import { readOnlySentence } from './compendium-own';
import type { Compendiums, OpenSystem } from './compendiums';
import { messageOf } from './error-message';
import { CompendiumSystem, tieKey } from './parse/compendium';
import { BookName, gameOf, JsonObject, OpenedFile, Refusal } from './parse/compendium-edit';
import type { Spelling } from './parse/json-splice';

/** `why` is there where another file is a way on: this one is not the user's, or cannot be written as it is. */
export type Refused = { state: 'refused'; said: string; why?: 'mark' | 'file' };
/** The write itself did not happen. Asking again may work. */
export type Failed = { state: 'failed'; said: string };
/** `spelled` is how the file spells the numbers of `now`. */
export type Changed = { state: 'changed'; file: string; now: JsonObject; spelled: Spelling | undefined };
export type Gone = { state: 'gone'; file: string };
export type DeleteOutcome = { state: 'deleted'; file: string } | Changed | Gone | Refused | Failed;
export type PutBackOutcome = { state: 'back'; file: string } | Refused | Failed;

/** A change worked out and ready to be written, or an outcome that needs no write. */
export type Decided<T> =
	| { write: { file: TFile; from: string; to: string }; done: T }
	| { create: NewFile; done: T }
	| { outcome: T };

/** A file to make. `marks` is a book, or a whole game, to mark as the user's with it. */
export interface NewFile {
	path: string;
	text: string;
	marks?: BookName | 'game';
	/** A book whose old mark, of one that had its id, goes with it. */
	unmarks?: BookName;
}

/** A file as it is now: its exact text, and what that is opened as. */
export interface ReadFile<O> {
	file: TFile;
	from: string;
	open: O | Refusal;
}

/** Which file a change is for: a book's, or the game's own. */
export interface Target {
	system: string;
	/** Null for the game's own file. */
	book: BookName | null;
	/** The book does not exist yet. */
	newBook?: boolean;
}

/** What deciding a change needs of the vault, and the one way to have it written. */
/** A game by its id, and the folder it was in. */
export interface GameAddress {
	system: string;
	folder: string;
}

export interface WriterHands {
	/** Decide a change on the files as they are now, and write it, if what it goes into is the user's. */
	inFile: <T extends { state: string }>(
		target: Target,
		decide: (opened: OpenSystem) => Promise<Decided<T>>,
		current?: (opened: OpenSystem) => boolean,
	) => Promise<T | Refused | Failed>;
	/** The exact text of the file that a path means and what `open` makes of it, or null where there is no such file. */
	read: <O extends OpenedFile>(folder: string, inside: string, open: (whole: string, file: string) => O | Refusal) => Promise<ReadFile<O> | null>;
	/** Make a file, and mark what it makes. False where another has come to have its name, and then nothing is made. */
	create: (system: string, made: NewFile) => Promise<boolean>;
	/** Write a file that still reads `from`, is still used and is still in that game's folder, or answer that it moved on. Asks for no mark, so whoever calls it has its own permission. */
	replace: (game: GameAddress, file: TFile, from: string, to: string) => Promise<'unmarked' | 'moved' | null>;
	/** Where a book whose files are gone is made again. */
	againAt: (folder: string, at: { file: string | null; book: BookName }) => { path: string; inside: string };
	newBook: (opened: Pick<OpenSystem, 'folder'> & { system: Pick<CompendiumSystem, 'books' | 'unread'> }, name: string, id?: string) => BookName;
	/** The books of a folder no game is in yet, by its files. */
	booksIn: (folder: string) => Promise<Pick<CompendiumSystem, 'books' | 'unread'>>;
	/** `home` is the folder inside the game's, the homebrew one unless told. */
	newFile: (folder: string, book: BookName, home?: string) => string;
}

/** Decide a change that depends on what every other file declares and lists, so on nothing having changed since. */
export function inGame<T extends { state: string }>(
	{ inFile }: Pick<WriterHands, 'inFile'>,
	compendiums: Compendiums,
	{ system, book, newBook }: Target,
	decide: (opened: OpenSystem) => Promise<Decided<T>>,
): Promise<T | Refused | Failed> {
	return inFile<T>({ system, book, ...(newBook === true ? { newBook } : {}) }, decide, (opened) => compendiums.isCurrent(opened));
}

/** The book something goes into: a new one's id afresh with each read, since a book may have come with it meanwhile. */
export function bookFor({ newBook: make }: Pick<WriterHands, 'newBook'>, opened: OpenSystem, { book, newBook }: Target): BookName | null {
	return newBook === true && book !== null ? make(opened, book.name) : book;
}

/** Whether an open file is the book's, or the game's own: another game's may have taken its place. */
export function isOf(open: OpenedFile & { book: string | null }, { system, book }: Pick<Target, 'system' | 'book'>): boolean {
	return open.book === null ? book === null && tieKey(gameOf(open) ?? '') === tieKey(system) : book !== null && tieKey(open.book) === tieKey(book.id);
}

/** Whether what a file declares or lists is a book's. */
export const isBooks = ({ id }: BookName) => ({ book }: { book: string | null }): boolean => book !== null && tieKey(book) === tieKey(id);

/** Whether looking for a thing in the files ended in a reason and not in the thing. */
export const isRefused = (found: object): found is Refused => 'state' in found;

/** Whether an error says that there is no such file. */
export const isMissing = (error: unknown): boolean => messageOf(error).startsWith('ENOENT');

/** Why a file could not be used, without the path on the disk that the app ends such a reason with. */
export const reasonOf = (error: unknown): string => messageOf(error).replace(/,? \w+ '[^']*'$/, '');

export const refused = (said: string): Refused => ({ state: 'refused', said });

/** The same of a file that cannot take what was to go into it. */
export const fileRefuses = (said: string): Refused => ({ ...refused(said), why: 'file' });

export const keepsChanging = (file: string): Failed => ({ state: 'failed', said: `${file} keeps changing. Try again in a moment.` });

/** Why a save in what is not the user's goes nowhere. */
export const notMarked = (name: string): Refused => ({ state: 'refused', said: readOnlySentence(name), why: 'mark' });

/** What went wrong with a write itself. */
export function couldNotWrite(file: string, error: unknown): Failed {
	return { state: 'failed', said: `${file} could not be written: ${reasonOf(error)}` };
}
