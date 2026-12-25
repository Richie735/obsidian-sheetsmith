/*
 * A game's own page: its books, which of them are the user's, and what they
 * deleted lately (`docs/features/compendium-entry-editor.md`, **Q1**, **Q10**).
 *
 * It writes no file. A mark is kept with the plugin's settings, and putting an
 * entry back is the editor's.
 */

import type { OpenSystem } from '../compendiums';
import { tieKey } from '../parse/compendium';
import { drawEntryCheck } from '../ui/entry-check';
import { askMine, drawButton, drawTitle, Page, PageHost, Shown } from './compendium-page';

export class GamePage implements Page {
	readonly shown: Shown = { page: 'game' };
	private title!: HTMLElement;

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		private opened: OpenSystem,
	) {
		this.draw();
	}

	refresh(opened: OpenSystem): void {
		this.opened = opened;
		this.draw();
	}

	focus(): void {
		this.title.focus();
	}

	destroy(): void {
		// Nothing outlasts its elements.
	}

	private draw(): void {
		const { host, into, opened } = this;
		const { system } = opened;
		const active = into.ownerDocument.activeElement as HTMLElement | null;
		const had = active !== null && into.contains(active) ? (active.dataset.key ?? '') : null;
		into.empty();
		this.title = drawTitle(into, system.name);

		into.createEl('h4', { text: 'Books' });
		if (system.books.length === 0) into.createEl('p', { text: 'No books yet. Saving an entry makes one.' });
		const books = into.createEl('ul', 'sheetsmith-compendium-editor-books');
		for (const book of system.books) {
			const row = books.createEl('li');
			const text = row.createDiv('sheetsmith-compendium-editor-row-text');
			text.createDiv({ cls: 'sheetsmith-compendium-editor-row-name', text: book.name });
			const files = system.files.filter((file) => tieKey(file.book) === tieKey(book.id));
			for (const { file } of files) text.createDiv({ cls: 'sheetsmith-compendium-editor-row-detail', text: file });
			const { el, box } = drawEntryCheck(row, 'sheetsmith-compendium-editor-switch');
			box.setAttribute('aria-label', `Mine, ${book.name}`);
			box.dataset.key = `mine ${book.id}`;
			box.checked = host.own.has(system.id, book.id);
			el.createSpan({ text: 'Mine' });
			box.addEventListener('change', () => {
				if (!box.checked) {
					void host.own.takeBack(system.id, book.id);
					return;
				}
				// Not until the question is answered.
				box.checked = false;
				askMine(host, opened, book, () => {
					into.querySelector<HTMLElement>(`[data-key="${CSS.escape(`mine ${book.id}`)}"]`)?.focus();
				});
			});
		}

		into.createEl('h4', { text: 'Deleted lately' });
		const deleted = host.drafts.deletedIn(system.id);
		if (deleted.length === 0) into.createEl('p', { cls: 'sheetsmith-compendium-editor-note', text: 'Nothing.' });
		else if (!host.drafts.deletedStay) {
			into.createEl('p', { text: 'There is no room left on this device, so these are kept only until Obsidian closes.' });
		}
		const list = into.createEl('ul', 'sheetsmith-compendium-editor-books');
		for (const entry of deleted) {
			const row = list.createEl('li');
			const text = row.createDiv('sheetsmith-compendium-editor-row-text');
			text.createDiv({ cls: 'sheetsmith-compendium-editor-row-name', text: entry.name });
			text.createDiv({
				cls: 'sheetsmith-compendium-editor-row-detail',
				text: `${entry.book.name}, ${entry.file}${entry.draft === undefined ? '' : ' · With text not saved'}`,
			});
			const back = drawButton(row, 'Put back', () => host.putBack(entry));
			back.setAttribute('aria-label', `Put back ${entry.name}`);
			back.dataset.key = entry.tag;
		}
		if (had === null) return;
		(into.querySelector<HTMLElement>(`[data-key="${CSS.escape(had)}"]`) ?? this.title).focus();
	}
}
