/*
 * Where a variable that is added goes, and the line that says so with the way to
 * another place (`docs/features/compendium-variables.md`, **Where it is saved**).
 *
 * **One rule for the three ways to add one**: the form, the box of names that are not
 * listed, and **Add several**. In a game of the user's it is the game's own file, and
 * in any other a book of theirs, or a new one.
 */

import { startOf, variableHomesOf } from '../compendium-kind-home';
import { HOMEBREW_BOOK } from '../compendium-own';
import type { OpenSystem } from '../compendiums';
import { tieKey } from '../parse/compendium';
import type { BookName } from '../parse/compendium-edit';
import { BookField, bookKey, drawBookField, savesTo } from './compendium-book-field';
import type { PageHost } from './compendium-page';

type Host = Pick<PageHost, 'app' | 'own' | 'drafts' | 'writer'>;

/** The game's own file, or a book, which may be still to be made. */
export interface AddPlace {
	book: BookName | null;
	newBook?: true;
}

/** Where one goes as things stand: what was chosen, while it still can. */
export function placeToAdd({ own, drafts, writer }: Host, opened: OpenSystem, chosen: AddPlace | null): AddPlace {
	const { system } = opened;
	const homes = variableHomesOf(system, own);
	if (own.hasGame(system.id)) return { book: null };
	if (chosen !== null && chosen.book !== null) {
		const { book, newBook } = chosen;
		if (newBook === true || homes.some((home) => home.book !== null && tieKey(home.book.id) === tieKey(book.id))) return chosen;
	}
	const start = startOf(homes, drafts.lastBook(system.id));
	return start === null ? { newBook: true, book: writer.newBook(opened, HOMEBREW_BOOK) } : { book: start.book };
}

/** The file that is, by its path inside the game's folder. */
export function fileToAdd({ writer }: Pick<PageHost, 'writer'>, opened: OpenSystem, { book, newBook }: AddPlace): string {
	return writer.variables.fileFor(opened, newBook === true && book !== null ? writer.newBook(opened, book.name) : book);
}

export interface PlaceField {
	host: Host;
	opened: OpenSystem;
	place: () => AddPlace;
	/** Whether the menu is open, and that it opened. */
	open: boolean;
	opens: () => void;
	/** Whether what it goes into cannot be changed, so that another has to be chosen. */
	asked: () => boolean;
	/** Another was chosen. `typed` where the name of a new book was, which is to draw nothing again. */
	choose: (place: AddPlace, typed: boolean) => void;
}

/** Say where it goes, with **Change** where there is more than one place it could. */
export function drawAddPlace({ host, opened, place, open, opens, asked, choose }: PlaceField, into: HTMLElement): BookField {
	const { system } = opened;
	const goesTo = (): Parameters<typeof savesTo>[1] => {
		const now = place();
		return { book: now.book, isNew: now.newBook === true, file: fileToAdd(host, opened, now) };
	};
	const { book, newBook } = place();
	if (book === null) {
		const line = into.createDiv('sheetsmith-compendium-editor-saves-to').createDiv('sheetsmith-compendium-editor-saves-to-line');
		const paint = (): void => line.setText(savesTo(system.name, goesTo()));
		paint();
		return { check: () => null, paint };
	}
	const mine = variableHomesOf(system, host.own).flatMap((home) => (home.book === null ? [] : [home.book]));
	// One that lost its mark is still where this would go, and says so.
	const books = newBook === true || mine.some((one) => bookKey(one) === bookKey(book)) ? mine : [...mine, book];
	const field = drawBookField(
		{
			host,
			opened,
			open,
			opens,
			asked,
			places: books.map((one) => ({ key: bookKey(one), book: one })),
			makes: true,
			marks: () => true,
			chosen: newBook === true ? { making: book.name } : { key: bookKey(book) },
			fixed: () => null,
			goesTo,
			choose: (key) => {
				const chosen = books.find((one) => bookKey(one) === key);
				if (chosen !== undefined) choose({ book: chosen }, false);
			},
			make: (made, typed) => choose({ newBook: true, book: made }, typed),
			marked: (marked) => choose({ book: marked }, false),
		},
		into,
	);
	field.paint();
	return field;
}
