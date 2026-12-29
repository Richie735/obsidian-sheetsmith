/*
 * Where something is saved, at the end of its form: the book and the file in one
 * line, and behind **Change** a menu of the user's own books, with a name where it
 * is to be a new one (`docs/features/compendium-entry-editor.md`, **Q5**,
 * `docs/features/compendium-editor-layout.md`, **A new entry, and Save**).
 *
 * Choosing writes nothing. A new book's file is made by the save that puts the
 * first thing in it.
 *
 * **It can let a book be changed too** (**Q1**), one choice for each that looks
 * like the user's, since a device that does not have their marks would offer only
 * a new book. Such a choice asks, and is no choice until it is answered.
 *
 * An entry's menu and a kind's are the same one. What there is to choose, and what
 * comes of it, is whoever draws it's to say (`BookMenu`).
 */

import { HOMEBREW_BOOK, likelyOwn } from '../compendium-own';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { nameOnOneLine, tieKey } from '../parse/compendium';
import { BookName, bookName } from '../parse/compendium-edit';
import { drawSelectFace } from '../ui/select-face';
import { FormField } from './compendium-form-field';
import { drawMenu } from './compendium-modifier-form';
import { drawNameBox } from './compendium-name-box';
import { holdsBreak } from './compendium-text-field';
import { askMine, drawButton, PageHost } from './compendium-page';

export interface BookField {
	/** Mark a new book's name that cannot be used, and answer its field, opened where it was not. */
	check: () => FormField | null;
	/** Say where it will be saved, as things stand, with the menu open where another place is what is asked for. */
	paint: () => void;
}

/** One place that is there to choose. */
export interface BookPlace {
	key: string;
	/** Null for the game's own file. */
	book: BookName | null;
	/** Said instead of the book's name. */
	text?: string;
	/** Said after it, where one book has two places. */
	file?: string;
}

export interface BookMenu {
	host: Pick<PageHost, 'app' | 'own' | 'writer'>;
	opened: OpenSystem;
	/** Whether the menu is open. It opens for good, so whoever draws it keeps that over a redraw. */
	open: boolean;
	opens: () => void;
	places: readonly BookPlace[];
	/** Whether a book may be made for it. */
	makes: boolean;
	/** Which of the books that look like the user's are worth marking for it. */
	marks: (book: BookName) => boolean;
	/** The key of the place chosen, or the name of a new book. */
	chosen: { key: string } | { making: string };
	/** Whether what it is to go into cannot be changed now, so another may have to be chosen. */
	asked: () => boolean;
	/** Why another cannot be chosen now, or null. */
	fixed: () => string | null;
	/** The book it will be saved in, or null for the game's own file, and that file. */
	goesTo: () => { book: BookName | null; isNew: boolean; file: string };
	/** One of `places` was chosen. */
	choose: (key: string) => void;
	/** A book is to be made, by `book`. `typed` where its name was typed, which draws nothing again. */
	make: (book: BookName, typed: boolean) => void;
	/** A book was marked as the user's, and it is to go into that one. Not run where the form closed meanwhile. */
	marked: (book: BookName) => void;
}

/** The key of a book with one place. */
export const bookKey = ({ id }: Pick<BookName, 'id'>): string => tieKey(id);

/** `Saves to My table (homebrew/my-table.sheetbook)`, or to the game's own file. */
export function savesTo(game: string, { book, isNew, file }: ReturnType<BookMenu['goesTo']>): string {
	const name = book === null ? game : nameOnOneLine(book.name);
	return `Saves to ${[...(isNew ? ['a new book'] : []), ...(name === '' ? [] : [name])].join(', ')} (${file})`;
}

export function drawBookField(menuOf: BookMenu, into: HTMLElement): BookField {
	const el = into.createDiv('sheetsmith-compendium-editor-saves-to');
	const line = el.createDiv('sheetsmith-compendium-editor-saves-to-line');
	const said = line.createSpan();
	let menu: BookField | null = null;
	const open = (): BookField => {
		const change = line.querySelector('button');
		const had = change !== null && change === el.ownerDocument.activeElement;
		change?.remove();
		menuOf.opens();
		menu ??= drawBookMenu(menuOf, el);
		menu.paint();
		if (had) el.querySelector<HTMLElement>('select')?.focus();
		return menu;
	};
	const paint = (): void => {
		said.setText(savesTo(menuOf.opened.system.name, menuOf.goesTo()));
		if (menu !== null) menu.paint();
		else if (menuOf.asked()) open();
	};
	if (menuOf.open) open();
	else {
		drawButton(line, 'Change', () => {
			open();
			el.querySelector<HTMLElement>('select')?.focus();
		}).dataset.key = 'change-book';
	}
	return {
		// A name that cannot be used is asked for where it is typed, which is behind **Change**.
		check: () => {
			if (menu !== null) return menu.check();
			if (!('making' in menuOf.chosen)) return null;
			const name = menuOf.chosen.making.trim();
			if (name !== '' && !holdsBreak(name)) return null;
			return open().check();
		},
		paint,
	};
}

/** The menu, and the name of a new book under it. */
function drawBookMenu(menuOf: BookMenu, into: HTMLElement): BookField {
	const { host, opened, places, chosen } = menuOf;
	const { system } = opened;
	const menu = new FormField(into, 'Book', 'book');
	const known = places.flatMap(({ book }) => (book === null ? [] : [book]));
	const markable = likelyOwn(system, host.own).filter((book) => menuOf.marks(book) && !known.some((one) => bookKey(one) === bookKey(book)));
	const distinct = [...new Map([...known, ...markable].map((book) => [bookKey(book), book])).values()];
	const named = nameApart(distinct);
	const shown = 'key' in chosen ? chosen.key : '';
	const options: [string, string][] = [
		...places.map(({ key, book, text, file }): [string, string] => [
			key,
			`${text ?? (book === null ? '' : named(book))}${file === undefined ? '' : ` (${file})`}`,
		]),
		...(menuOf.makes ? [['', 'New book…'] as [string, string]] : []),
		...markable.map((book): [string, string] => [MARK + tieKey(book.id), `${TEXT.allowEditing} ${named(book)}…`]),
	];
	const select = drawMenu(menu, options, shown, (now) => {
		const asked = markable.find(({ id }) => MARK + tieKey(id) === now);
		if (asked !== undefined) {
			// Nothing is chosen until the question is answered.
			select.value = shown;
			drawSelectFace(select);
			askMine(
				host,
				opened,
				asked,
				() => into.querySelector<HTMLElement>('[data-field="book"] select')?.focus(),
				() => menuOf.marked(bookName(asked)),
			);
			return;
		}
		if (now === '') menuOf.make(host.writer.newBook(opened, HOMEBREW_BOOK), false);
		else menuOf.choose(now);
	});
	const paintMenu = (): void => {
		const fixed = menuOf.fixed();
		select.disabled = fixed !== null;
		menu.say('break', fixed);
	};
	if ('key' in chosen) {
		return {
			check: () => null,
			paint: paintMenu,
		};
	}

	let { making } = chosen;
	const { field: naming, check } = drawNameBox(into, {
		label: 'Name of the new book',
		key: 'book-name',
		name: () => making,
		typed: () => true,
		none: 'Give the book a name.',
		onName: (name) => {
			making = name;
			menuOf.make(host.writer.newBook(opened, name), true);
		},
	});
	return {
		check,
		paint: () => {
			paintMenu();
			naming.say('hint', takenSaid(menuOf, making));
		},
	};
}

/** What a choice that marks a book starts with. No id holds a space. */
const MARK = 'mark ';

/** What each book is called in a menu: its name, and its id where another there has that name too. */
function nameApart(books: readonly BookName[]): (book: BookName) => string {
	const key = ({ name }: BookName): string => name.trim().toLowerCase();
	return (book) => (books.filter((one) => key(one) === key(book)).length > 1 ? `${book.name} (${book.id})` : book.name);
}

/** Why a new book's id is not its name, where that is taken. */
function takenSaid({ host, opened }: BookMenu, name: string): string | null {
	const { system } = opened;
	const taken = system.books.find((one) => one.name.toLowerCase() === name.trim().toLowerCase());
	return taken === undefined
		? null
		: `${system.name} already has a book called ${taken.name}. This one is saved as ${host.writer.newBook(opened, name).id}.`;
}
