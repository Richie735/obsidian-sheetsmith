/*
 * Which book something new goes into, and the file it will be in: a menu of the
 * user's own books, and a name where it is to be a new one
 * (`docs/features/compendium-entry-editor.md`, **Q5**).
 *
 * Choosing writes nothing. A new book's file is made by the save that puts the
 * first thing in it.
 *
 * **It can mark a book as the user's too** (**Q1**), one choice for each that
 * looks like theirs, since a device that does not have their marks would offer
 * only a new book. Such a choice asks, and is no choice until it is answered.
 */

import { likelyOwn } from '../compendium-own';
import { TEXT } from '../en';
import { tieKey } from '../parse/compendium';
import type { BookName } from '../parse/compendium-edit';
import { drawSelectFace } from '../ui/select-face';
import type { EntrySession } from './compendium-entry-session';
import { FormField } from './compendium-form-field';
import { drawMenu } from './compendium-modifier-form';
import { askMine } from './compendium-page';
import { drawTextBox, holdsBreak } from './compendium-text-field';

export interface BookField {
	/** Mark a new book's name that cannot be used, and answer its field. */
	check: () => FormField | null;
	/** Say which file it will be, as things stand. */
	paint: () => void;
}

export function drawBookField(session: EntrySession, into: HTMLElement): BookField {
	const { host, draft } = session;
	const { system } = session.now.opened;
	const mine = system.books.filter(({ id }) => host.own.has(system.id, id));
	const menu = new FormField(into, 'Book', 'book');
	const making = draft.newBook === true;
	const known = making || mine.some(({ id }) => tieKey(id) === tieKey(draft.book.id)) ? mine : [...mine, draft.book];
	const markable = likelyOwn(system, host.own).filter(({ id }) => !known.some((one) => tieKey(one.id) === tieKey(id)));
	const named = nameApart([...known, ...markable]);
	const shown = making ? '' : tieKey(draft.book.id);
	const options: [string, string][] = [
		...known.map((book): [string, string] => [tieKey(book.id), named(book)]),
		['', 'New book…'],
		...markable.map((book): [string, string] => [MARK + tieKey(book.id), `${TEXT.thisBookIsMine}: ${named(book)}…`]),
	];
	const select = drawMenu(menu, options, shown, (chosen) => {
		const asked = markable.find(({ id }) => MARK + tieKey(id) === chosen);
		if (asked !== undefined) {
			// Nothing is chosen until the question is answered.
			select.value = shown;
			drawSelectFace(select);
			askMine(
				host,
				session.now.opened,
				asked,
				() => into.querySelector<HTMLElement>('[data-field="book"] select')?.focus(),
				() => {
					if (session.closed) return;
					const { id, name, updates } = asked;
					session.goInto({ book: { id, name, ...(updates === undefined ? {} : { updates }) } });
					session.settle(false);
					session.view.draw();
				},
			);
			return;
		}
		const book = mine.find(({ id }) => tieKey(id) === chosen);
		session.goInto(book === undefined ? { newBook: true, book: host.writer.newBook(session.now.opened, 'Homebrew') } : { book });
		session.view.draw();
	});
	if (!making) {
		return {
			check: () => null,
			paint: () => menu.say('hint', `Will be saved in ${host.writer.fileFor(session.now.opened, session.draft.book, session.draft.kind)}`),
		};
	}

	const naming = new FormField(into, 'Name of the new book', 'book-name');
	const { el } = drawTextBox(naming.body, draft.book.name, (name) => {
		naming.fail(null);
		session.goInto({ newBook: true, book: host.writer.newBook(session.now.opened, name) });
		session.view.paint();
	});
	naming.attach(el);
	return {
		check: () => {
			const { name } = session.draft.book;
			if (name.trim() === '') naming.fail('Give the book a name.');
			else if (holdsBreak(name.trim())) naming.fail('Put the name on one line.');
			return naming.failed ? naming : null;
		},
		paint: () => naming.say('hint', newBookSaid(session)),
	};
}

/** What a choice that marks a book starts with. No id holds a space. */
const MARK = 'mark ';

/** What each book is called in a menu: its name, and its id where another there has that name too. */
function nameApart(books: readonly BookName[]): (book: BookName) => string {
	const key = ({ name }: BookName): string => name.trim().toLowerCase();
	return (book) => (books.filter((one) => key(one) === key(book)).length > 1 ? `${book.name} (${book.id})` : book.name);
}

/** The file a new book will be, and why its id is not its name where that is taken. */
function newBookSaid({ host, now: { opened }, draft }: EntrySession): string {
	const { name } = draft.book;
	const book = host.writer.newBook(opened, name);
	const taken = opened.system.books.find((one) => one.name.toLowerCase() === name.trim().toLowerCase());
	const file = host.writer.fileFor(opened, book, draft.kind);
	return `${taken === undefined ? '' : `${opened.system.name} already has a book called ${taken.name}. This one is saved as ${book.id}. `}Will be saved in ${file}`;
}
