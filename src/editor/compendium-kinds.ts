/*
 * The compendium editor's left side under the game: its variables, its kinds with how many entries
 * each has, **Add kind**, its books the same way, **Import a book**, and a line each
 * for what is not saved and what is wrong with its files
 * (`docs/features/compendium-editor-layout.md`, **The left side**).
 *
 * **A kind's count is of the saved entries nothing replaces, in the whole game**,
 * and a book's is of all it holds (`compendium-book-facts.ts`). No search, filter or
 * **Show** changes either, so each says what is there and not what the table happens
 * to show.
 *
 * **Only the kinds scroll**, so that **Add kind** and the lines under it stay in
 * sight under any number of them. The stylesheet does that, from how many there are.
 */

import { setIcon } from 'obsidian';
import type { CompendiumDrafts, Draft } from '../compendium-drafts';
import type { OwnBooks } from '../compendium-own';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { CompendiumSystem, isReplaced, problemText, tieKey } from '../parse/compendium';
import { grouped, pluralOf } from '../ui/noun-in-sentence';
import { BookFacts, factsOfBooks, kindSaid, LISTED, listedBooks, nameApart } from './compendium-book-facts';
import { entriesOf } from './compendium-import-said';
import { bookRowKey } from './compendium-open-book';
import { drawButton, focusedKey, focusKey, keyOf, Shown } from './compendium-page';
import { drawLost, drawUnsaved, unsavedSaid } from './compendium-unsaved';

export interface KindsHost {
	drafts: CompendiumDrafts;
	own: Pick<OwnBooks, 'has'>;
	openKind: (id: string) => void;
	addKind: () => void;
	openBook: (id: string) => void;
	/** Show every book. */
	books: () => void;
	/** Show the game's variables, and whether their page or one of them is what is shown. */
	variables: () => void;
	onVariables: () => boolean;
	importBook: () => void;
	open: (shown: Shown) => void;
	/** The kind whose table, entry or page is shown, by its id. */
	kind: () => string | null;
	/** The book that is open, by its id, and whether what is shown is its page or was opened from it. */
	book: () => string | null;
	onBook: () => boolean;
	shown: () => Shown;
}

/** What is drawn of a game, or of one that is not there. */
export interface KindsSays {
	opened: OpenSystem | null;
	/** Why there is no game, and what is wrong with the files. The table says both on a wide tab. */
	gone: string | null;
	wrong: readonly string[];
	/** What is not saved of the game. */
	drafts: readonly Draft[];
}

/** How many saved entries nothing replaces each kind has, by its id. */
export function countsOf(system: CompendiumSystem): ReadonlyMap<string, number> {
	const counts = new Map<string, number>(system.kinds.map(({ id }) => [id, 0]));
	for (const { kind, tie } of system.entries) if (!isReplaced(system, tie)) counts.set(kind, (counts.get(kind) ?? 0) + 1);
	return counts;
}

/** Why a game with no kinds shows none, and what to do. */
export const noKindsSaid = (game: string): string => `${game} has no kinds yet. Add one, such as a spell or an item, to write entries.`;

/** Say why there is no game, with what is wrong with the files. */
export function drawGone(into: HTMLElement, gone: string, wrong: readonly string[]): void {
	into.createEl('p', { text: gone });
	if (wrong.length === 0) return;
	const list = into.createEl('ul', 'sheetsmith-compendium-editor-wrongs');
	for (const text of wrong) list.createEl('li', { text });
}

export class Kinds {
	private says: KindsSays = { opened: null, gone: null, wrong: [], drafts: [] };
	private counts: ReadonlyMap<string, number> = new Map();
	private books: readonly BookFacts[] = [];
	/** What was drawn last, so that nothing is drawn again that says the same. */
	private drew = '';
	/** The disclosures that are open. */
	private readonly unfolded = { unsaved: false, problems: false };

	constructor(
		private readonly host: KindsHost,
		private readonly into: HTMLElement,
	) {}

	/** Draw it for a game, or with nothing under the games. */
	draw(says: KindsSays): void {
		this.says = says;
		this.counts = says.opened === null ? new Map() : countsOf(says.opened.system);
		this.books = says.opened === null ? [] : factsOfBooks(says.opened.system);
		this.paint();
	}

	/** Only what a draft or the page changes. */
	repaint(drafts: readonly Draft[]): void {
		this.says = { ...this.says, drafts };
		this.paint();
	}

	/** Focus a kind's row, or the first of them, or with none the way to add one. */
	focus(kind: string | null): void {
		const { into } = this;
		if (kind !== null && focusKey(into, keyOf({ page: 'kind', id: kind }))) return;
		const first = into.querySelector<HTMLElement>('.sheetsmith-compendium-editor-kinds button');
		if (first !== null) first.focus();
		else if (!focusKey(into, 'add-kind')) into.querySelector<HTMLElement>('button')?.focus();
	}

	/** Focus what has a key, where it is here. */
	focusKey(key: string): boolean {
		return focusKey(this.into, key);
	}

	private get problems(): readonly string[] {
		const { opened, wrong } = this.says;
		return opened === null ? [] : [...opened.system.problems.map(problemText), ...wrong];
	}

	private paint(): void {
		const { into, says: { opened, gone, wrong, drafts }, host, counts } = this;
		const current = [host.kind(), host.book(), host.onBook(), host.onVariables(), keyOf(host.shown())];
		const now = JSON.stringify([
			opened === null ? null : [opened.system.name, opened.system.variables.length, opened.system.kinds.map(({ id, name }) => [id, name, counts.get(id)]), this.books.map(({ book, count }) => [book.id, book.name, count, host.own.has(opened.system.id, book.id)])],
			gone, wrong, unsavedSaid(drafts, opened), host.drafts.lost, this.problems, current,
		]);
		if (now === this.drew) return;
		this.drew = now;
		const had = focusedKey(into);
		const at = into.querySelector('.sheetsmith-compendium-editor-kinds')?.scrollTop ?? 0;
		into.empty();
		if (gone !== null) drawGone(into.createDiv('sheetsmith-compendium-editor-on-narrow'), gone, wrong);
		if (opened !== null) {
			this.drawVariables(opened.system);
			this.drawKinds(opened.system);
			this.drawBooks(opened.system);
		}
		const kinds = into.querySelector('.sheetsmith-compendium-editor-kinds');
		if (kinds !== null) kinds.scrollTop = at;
		const lines = into.createDiv('sheetsmith-compendium-editor-lines');
		if (drafts.length > 0) {
			const details = this.drawFold(lines, 'unsaved', 'Unsaved', drafts.length);
			drawUnsaved(details, drafts, opened, 'Unsaved', (shown) => host.open(shown));
			details.querySelector(`[data-key="${CSS.escape(`unsaved ${keyOf(host.shown())}`)}"]`)?.setAttribute('aria-current', 'true');
		}
		drawLost(lines, host.drafts);
		const { problems } = this;
		if (problems.length > 0) {
			const details = this.drawFold(lines, 'problems', TEXT.compendiumProblems, problems.length);
			const list = details.createEl('ul', 'sheetsmith-compendium-editor-wrongs');
			for (const text of problems) list.createEl('li', { text });
		}
		if (had !== null && !focusKey(into, had)) this.focus(host.kind());
	}

	/** The one row that is no kind's and no book's, over both, so that it is there in a game with none. */
	private drawVariables({ variables: { length } }: CompendiumSystem): void {
		const { into, host } = this;
		const row = this.drawLine(into, TEXT.variables, length, () => host.variables());
		row.addClass('sheetsmith-compendium-editor-variables-row');
		row.setAttribute('aria-label', `${TEXT.variables}, ${grouped(length)}`);
		row.dataset.key = keyOf({ page: 'variables' });
		if (host.onVariables()) row.setAttribute('aria-current', 'true');
	}

	private drawKinds({ name: game, kinds }: CompendiumSystem): void {
		const { into, host, counts } = this;
		into.createEl('h4', { text: 'Kinds' });
		if (kinds.length === 0) into.createEl('p', { cls: 'sheetsmith-compendium-editor-on-narrow', text: noKindsSaid(game) });
		// The two classes that say more is under its foot (`docs/UI.md` §9).
		const box = into.createDiv('sheetsmith-compendium-editor-kinds-box sheetsmith-placed-scroll');
		const list = box.createEl('ul', { cls: 'sheetsmith-compendium-editor-rows sheetsmith-compendium-editor-kinds sheetsmith-placed-scroller', attr: { 'aria-label': 'Kinds' } });
		// How many rows are always to be in sight, for the stylesheet: beside the rest, and on a screen of their own.
		box.style.setProperty('--sheetsmith-compendium-kinds', String(Math.min(kinds.length, 3)));
		box.style.setProperty('--sheetsmith-compendium-kinds-narrow', String(Math.min(kinds.length, 8)));
		for (const { id, name } of kinds) {
			const count = counts.get(id) ?? 0;
			const row = this.drawLine(list.createEl('li'), pluralOf(name), count, () => host.openKind(id));
			row.setAttribute('aria-label', kindSaid({ name }, count));
			row.dataset.key = keyOf({ page: 'kind', id });
			if (host.kind() !== null && tieKey(host.kind() ?? '') === tieKey(id)) row.setAttribute('aria-current', 'true');
		}
		this.drawCommand(TEXT.addKind, () => host.addKind()).dataset.key = 'add-kind';
	}

	/** The heading that opens the page of all books, a row for each that is listed, and **Import a book**. */
	private drawBooks({ id: system, books: all }: CompendiumSystem): void {
		const { into, host, books } = this;
		// A heading as **Kinds** is, to who moves by headings and to a theme that draws them.
		const title = into.createEl('h4', 'sheetsmith-compendium-editor-books-title');
		const heading = drawButton(title, '', () => host.books(), 'sheetsmith-compendium-editor-line-row sheetsmith-compendium-editor-books-heading');
		const more = books.length > LISTED ? ` ${grouped(books.length)}` : '';
		heading.setAttribute('aria-label', `${TEXT.books}, see all${more}`);
		heading.dataset.key = 'books';
		heading.createSpan({ text: TEXT.books });
		// Its arrow is the stylesheet's, as the plus sign of a command is.
		heading.createSpan({ cls: 'sheetsmith-compendium-editor-see-all', text: `See all${more}` });
		if (host.shown().page === 'books') heading.setAttribute('aria-current', 'true');
		if (books.length > 0) {
			const list = into.createEl('ul', { cls: 'sheetsmith-compendium-editor-rows', attr: { 'aria-label': TEXT.books } });
			const called = nameApart(all);
			const open = host.book();
			for (const { book, count } of listedBooks(books, open)) {
				const name = called(book);
				const locked = !host.own.has(system, book.id);
				const row = this.drawLine(list.createEl('li'), name, count, () => host.openBook(book.id));
				if (locked) {
					const lock = row.createSpan({ cls: 'sheetsmith-compendium-editor-line-icon sheetsmith-compendium-editor-line-lock', attr: { 'aria-hidden': 'true' } });
					setIcon(lock, 'lock');
					row.querySelector('.sheetsmith-compendium-editor-count')?.before(lock);
				}
				row.setAttribute('aria-label', [name, ...(locked ? ['read-only'] : []), entriesOf(count)].join(', '));
				row.dataset.key = bookRowKey(book.id);
				if (host.onBook() && open !== null && tieKey(open) === tieKey(book.id)) row.setAttribute('aria-current', 'true');
			}
		}
		this.drawCommand(TEXT.importBook, () => host.importBook()).dataset.key = 'import-book';
	}

	/** A row that adds one to the list over it. Its plus sign is the stylesheet's, a letter among the names over it. */
	private drawCommand(text: string, press: () => void): HTMLButtonElement {
		return drawButton(this.into, text, press, 'sheetsmith-compendium-editor-line-row sheetsmith-compendium-editor-line-command');
	}

	/** A row of a name and a count. */
	private drawLine(into: HTMLElement, name: string, count: number, press: () => void): HTMLButtonElement {
		const row = drawButton(into, '', press, 'sheetsmith-compendium-editor-line-row');
		row.createSpan({ text: name });
		row.createSpan({ cls: 'sheetsmith-compendium-editor-count', text: grouped(count) });
		return row;
	}

	/** The same as a line that opens in place, and stays as it was left. */
	private drawFold(into: HTMLElement, which: 'unsaved' | 'problems', name: string, count: number): HTMLElement {
		const details = into.createEl('details', 'sheetsmith-compendium-editor-fold');
		details.open = this.unfolded[which];
		details.addEventListener('toggle', () => (this.unfolded[which] = details.open));
		const summary = details.createEl('summary', { cls: 'sheetsmith-compendium-editor-line-row', attr: { 'aria-label': `${name}, ${count}`, 'data-key': which } });
		summary.createSpan({ text: name });
		summary.createSpan({ cls: 'sheetsmith-compendium-editor-count', text: grouped(count) });
		return details;
	}
}
