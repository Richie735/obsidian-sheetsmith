/*
 * The head of every page of the compendium editor: the way back, and the title
 * (`docs/features/compendium-editor-layout.md`, **A new entry, and Save**).
 *
 * It stays at the top while the page scrolls, so the way back is never a scroll
 * away, and it tells the editor so, which keeps what has focus clear of it.
 *
 * **The way back is called one thing on a wide tab and another on a narrow one**,
 * where the kinds are a screen of their own. The button holds both and the
 * stylesheet shows one, so a tab made narrower draws nothing again.
 */

import { setIcon } from 'obsidian';
import { BackWords, drawTitle, PageHost } from './compendium-page';

/** Say on a way back where it leads. */
export function sayBack(button: HTMLElement, { wide, narrow }: BackWords): void {
	button.querySelectorAll('.sheetsmith-compendium-editor-back-words').forEach((one) => one.remove());
	if (wide === narrow) {
		button.createSpan({ cls: 'sheetsmith-compendium-editor-back-words', text: wide });
		return;
	}
	button.createSpan({ cls: 'sheetsmith-compendium-editor-back-words sheetsmith-compendium-editor-on-wide', text: wide });
	button.createSpan({ cls: 'sheetsmith-compendium-editor-back-words sheetsmith-compendium-editor-on-narrow', text: narrow });
}

/** A way back: an arrow, and on a wide tab its words beside it. */
export function drawBack(into: HTMLElement, words: BackWords, press: () => void): HTMLButtonElement {
	const button = into.createEl('button', { cls: 'sheetsmith-compendium-editor-back', attr: { type: 'button', 'data-key': 'back' } });
	const arrow = button.createSpan({ attr: { 'aria-hidden': 'true' } });
	setIcon(arrow, 'chevron-left');
	sayBack(button, words);
	button.addEventListener('click', press);
	return button;
}

/** Draw the head, and answer it and its title. */
export function drawPageHead(host: Pick<PageHost, 'sticks' | 'goBack' | 'backWords'>, into: HTMLElement, text: string): { head: HTMLElement; title: HTMLElement } {
	const head = drawBareHead(host, into);
	return { head, title: drawTitle(head, text) };
}

/** The way back alone, over a page that is only a sentence. */
export function drawBareHead(host: Pick<PageHost, 'sticks' | 'goBack' | 'backWords'>, into: HTMLElement): HTMLElement {
	const head = into.createDiv('sheetsmith-compendium-editor-head');
	drawBack(head, host.backWords(), () => host.goBack());
	host.sticks(head);
	return head;
}
