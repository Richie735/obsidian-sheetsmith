/*
 * What an import came to, and the ways on from it
 * (`docs/features/compendium-import.md`, **Q11**, **The page**).
 *
 * It says what was left out and why, since a file of three hundred entries is not
 * checked by reading it, and what to delete to take a new book back, since the
 * plugin deletes no file. **Undo** is here and only here: the text it puts back is
 * held in memory, and goes with the page, which is said beside it.
 */

import { finishedSaid } from './compendium-import-said';
import type { ImportSession } from './compendium-import-session';
import { drawButton, PageHost } from './compendium-page';
import { drawPageHead } from './compendium-page-head';

let drawn = 0;

/** Draw it, and answer its title. */
export function drawImportDone(into: HTMLElement, host: PageHost, session: ImportSession): HTMLElement {
	const { finished, chosen } = session;
	into.empty();
	if (finished === null) return drawPageHead(host, into, '').title;
	const { title, what, next } = finishedSaid(finished, host.compendiums.folder);
	const heading = drawPageHead(host, into, title).title;
	const { plan: { book, kind }, system } = finished;
	const buttons = into.createDiv('sheetsmith-compendium-editor-buttons');
	drawButton(buttons, 'Show the entries', () => host.showEntries(system, kind.id, book.id), 'mod-cta');
	const said = into.createDiv();
	const list = (words: readonly string[], cls = ''): void => {
		const part = said.createDiv(cls);
		for (const text of words) part.createEl('p', { cls: 'sheetsmith-compendium-import-text', text });
	};
	let lasts: HTMLElement | null = null;
	if (finished.undo !== null) {
		const undo = drawButton(buttons, 'Undo', () => void takeBack());
		lasts = buttons.createSpan({ cls: 'sheetsmith-compendium-import-lasts', text: 'Undo works only until you leave this page.', attr: { id: `sheetsmith-compendium-undo-${++drawn}` } });
		undo.setAttribute('aria-describedby', lasts.id);
		const takeBack = async (): Promise<void> => {
			undo.disabled = true;
			const why = await session.undo();
			heading.setText(why === null ? `${book.name} is as it was` : `${book.name} was not put back`);
			said.empty();
			list([why ?? 'The update was undone. Kinds and fields it added to the game stay, and change nothing by themselves.']);
			heading.focus();
			undo.remove();
			lasts?.remove();
		};
	}
	if (finished.several && chosen !== null) {
		drawButton(buttons, 'Import another list', () => host.startImport({ game: system, file: chosen }));
	}
	// After every button, whichever they are.
	if (lasts !== null) buttons.append(lasts);
	list(what);
	list(next, 'sheetsmith-compendium-import-next');
	return heading;
}
