/*
 * A page of the compendium editor that only says something: that an entry is gone,
 * or that a game is (`docs/features/compendium-editor-layout.md`, **Every state**).
 *
 * The way back stands over the sentence, which is what takes focus.
 */

import type { Page, PageHost, Shown } from './compendium-page';
import { drawBareHead } from './compendium-page-head';

export class MessagePage implements Page {
	private readonly el: HTMLElement;

	constructor(host: PageHost, into: HTMLElement, readonly shown: Shown, text: string) {
		into.empty();
		drawBareHead(host, into);
		this.el = into.createEl('p', { cls: 'sheetsmith-compendium-editor-message', text, attr: { tabindex: '-1' } });
	}

	focus(): void {
		this.el.focus();
	}

	destroy(): void {
		// Only a sentence.
	}
}
