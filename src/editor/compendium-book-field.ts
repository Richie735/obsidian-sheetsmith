/*
 * Which book something new goes into, and the file it will be in: a menu of the
 * user's own books, and a name where it is to be a new one
 * (`docs/features/compendium-entry-editor.md`, **Q5**).
 *
 * Choosing writes nothing. A new book's file is made by the save that puts the
 * first thing in it.
 */

import { tieKey } from '../parse/compendium';
import type { EntrySession } from './compendium-entry-session';
import { FormField } from './compendium-form-field';
import { drawMenu } from './compendium-modifier-form';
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
	const options: [string, string][] = [
		...mine.map(({ id, name }): [string, string] => [tieKey(id), name]),
		...(!making && !mine.some(({ id }) => tieKey(id) === tieKey(draft.book.id))
			? [[tieKey(draft.book.id), draft.book.name] as [string, string]]
			: []),
		['', 'New book…'],
	];
	drawMenu(menu, options, making ? '' : tieKey(draft.book.id), (chosen) => {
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

/** The file a new book will be, and why its id is not its name where that is taken. */
function newBookSaid({ host, now: { opened }, draft }: EntrySession): string {
	const { name } = draft.book;
	const book = host.writer.newBook(opened, name);
	const taken = opened.system.books.find((one) => one.name.toLowerCase() === name.trim().toLowerCase());
	const file = host.writer.fileFor(opened, book, draft.kind);
	return `${taken === undefined ? '' : `${opened.system.name} already has a book called ${taken.name}. This one is saved as ${book.id}. `}Will be saved in ${file}`;
}
