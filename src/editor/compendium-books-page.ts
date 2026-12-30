/*
 * The page of all books of a game: a row for each, with its files, what it holds,
 * what its own replace and whether it may be edited
 * (`docs/features/compendium-editor-layout.md`, **The page of all books**).
 *
 * **It is a real table, and each cell is drawn once.** Where four columns do not fit
 * the stylesheet stands the cells under the name, and a changed `display` drops what
 * an element is to a screen reader, so every part says its own role.
 *
 * **A row only says what a book is.** What changes one, **Update from a file** and
 * **Allow editing**, is on the book's own page, a press away (`compendium-book-head.ts`),
 * and so is the file that one was imported from.
 */

import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { onRowArrows } from '../interaction/row-keys';
import { filesOf } from '../parse/compendium';
import { countOf } from '../ui/noun-in-sentence';
import { BookFacts, factsOfBooks, holdsSaid, replacesSaid } from './compendium-book-facts';
import { drawLocked } from './compendium-book-head';
import { askNewBook } from './compendium-new-book';
import { bookRowKey } from './compendium-open-book';
import { drawButton, focusedKey, focusKey, Page, PageHost, Shown } from './compendium-page';
import { drawPageHead } from './compendium-page-head';

const COLUMNS = ['Name', 'Holds', 'Replaces', 'Editing'] as const;

/** What the page of all books leads to. */
export interface BooksLeadTo {
	open: (book: string) => void;
	/** The page of a book that was just made. */
	made: (book: string) => void;
}

export class BooksPage implements Page {
	readonly shown: Shown = { page: 'books' };
	private readonly title: HTMLElement;
	private readonly body: HTMLElement;

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		private opened: OpenSystem,
		private readonly to: BooksLeadTo,
	) {
		into.empty();
		// As wide as a table of entries, and not held to a form's width.
		into.addClass(WHOLE);
		const page = into.createDiv('sheetsmith-compendium-editor-books-page');
		const { title } = drawPageHead(host, page, TEXT.books);
		title.dataset.key = 'title';
		this.title = title;
		// Not in the head, so a phone keeps only the way back and the title in sight.
		const buttons = page.createDiv('sheetsmith-compendium-editor-buttons');
		drawButton(buttons, TEXT.newBook, () => askNewBook(host, this.opened, ({ id }) => to.made(id), () => void focusKey(page, 'new-book'))).dataset.key = 'new-book';
		drawButton(buttons, TEXT.importBook, () => host.startImport(), 'mod-cta').dataset.key = 'import-book';
		this.body = page.createDiv('sheetsmith-compendium-editor-books-body');
		this.draw();
	}

	/** Draw it again on the files as they are, with whoever was on a control there still on it. */
	refresh(opened: OpenSystem): void {
		const { body } = this;
		const had = focusedKey(body);
		this.opened = opened;
		body.empty();
		this.draw();
		if (had !== null && !focusKey(body, had)) this.focus();
	}

	focus(): void {
		this.title.focus();
	}

	destroy(): void {
		this.into.removeClass(WHOLE);
	}

	private draw(): void {
		const { body, opened } = this;
		const { system } = opened;
		const books = factsOfBooks(system);
		if (books.length > 0) body.createEl('p', { cls: 'sheetsmith-compendium-editor-note', text: `${countOf(books.length, 'book')} in ${system.name}` });
		if (books.length === 0) {
			body.createEl('p', { text: 'No books yet. Saving an entry makes one too.' });
			return;
		}
		const table = body.createDiv('sheetsmith-compendium-editor-all-books').createEl('table', { cls: 'sheetsmith-compendium-editor-table', attr: { role: 'table', 'aria-label': TEXT.books } });
		const heads = table.createEl('thead', { attr: { role: 'rowgroup' } }).createEl('tr', { attr: { role: 'row' } });
		for (const text of COLUMNS) heads.createEl('th', { text, attr: { scope: 'col', role: 'columnheader' } });
		const rows = table.createEl('tbody', { attr: { role: 'rowgroup' } });
		for (const facts of books) this.drawRow(rows, facts);
		onRowArrows(rows, '.sheetsmith-compendium-editor-entry');
	}

	private drawRow(into: HTMLElement, facts: BookFacts): void {
		const { host, opened: { system }, to } = this;
		const { book } = facts;
		const row = into.createEl('tr', { attr: { role: 'row' } });
		row.addEventListener('click', () => to.open(book.id));

		const name = row.createEl('th', { attr: { scope: 'row', role: 'rowheader' } });
		name.createEl('button', { cls: 'sheetsmith-compendium-editor-entry', text: book.name, attr: { type: 'button', 'data-key': bookRowKey(book.id) } });
		for (const { file: text } of filesOf(system, book.id)) name.createDiv({ cls: 'sheetsmith-compendium-editor-row-detail', text });

		drawItems(row.createEl('td', { attr: { role: 'cell' } }), holdsSaid(facts));

		const its = replacesSaid(system, book.id);
		// Under a heading that says it, or in words where there is none.
		const replaces = row.createEl('td', { attr: { role: 'cell' } });
		if (its.length === 0) {
			replaces.addClass(IN_COLUMNS);
			replaces.setText('Nothing');
		} else {
			replaces.createSpan({ cls: IN_ONE, text: 'Replaces ' });
			drawItems(replaces, its);
		}

		const editing = row.createEl('td', { attr: { role: 'cell' } });
		if (!host.own.has(system.id, book.id)) drawLocked(editing);
		else {
			editing.createSpan({ cls: IN_COLUMNS, text: 'Allowed' });
			editing.createSpan({ cls: IN_ONE, text: 'Editing allowed' });
		}
	}
}

/** Draw items on a line, each kept whole where it fits, with the dot after it held to it. */
function drawItems(into: HTMLElement, items: readonly string[]): void {
	items.forEach((text, at) => {
		if (at > 0) into.createSpan({ cls: 'sheetsmith-compendium-editor-item-gap', text: ' ' });
		// The inner one keeps the dot on the last line, and the outer one's first line is what a row lines up by.
		const item = into.createSpan('sheetsmith-compendium-editor-item').createSpan({ text });
		if (at < items.length - 1) item.createSpan({ cls: 'sheetsmith-compendium-editor-item-dot', text: ' ·' });
	});
}

const WHOLE = 'sheetsmith-compendium-editor-whole';
/** What is said only under its column's heading, and what says it where there is none. */
const IN_COLUMNS = 'sheetsmith-compendium-editor-in-columns';
const IN_ONE = 'sheetsmith-compendium-editor-in-one';
