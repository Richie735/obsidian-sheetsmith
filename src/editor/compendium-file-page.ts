/*
 * The page of a file that somebody selected and that is not used as it is: which
 * one it is, and why (`docs/features/compendium-file-type.md`, **Q2**).
 *
 * It only says. What the file is, `compendium-file-place.ts` found, and the editor
 * asks that again with every change of the files, so once the file can be used the
 * tab shows its game or its book in place of this.
 */

import type { Page, PageHost, Shown } from './compendium-page';
import { drawPageHead } from './compendium-page-head';

export class FilePage implements Page {
	private readonly title: HTMLElement;

	constructor(
		host: PageHost,
		into: HTMLElement,
		readonly shown: Shown & { page: 'file' },
		/** What its page is called: of its path, what tells it from another of its name. */
		private readonly name: string,
		private readonly said: readonly string[],
	) {
		into.empty();
		this.title = drawPageHead(host, into, name).title;
		for (const text of said) into.createEl('p', { cls: 'sheetsmith-compendium-editor-message', text });
	}

	/** Whether this is what would be drawn again. */
	says(path: string, name: string, said: readonly string[]): boolean {
		return this.shown.path === path && this.name === name && this.said.join('\n') === said.join('\n');
	}

	focus(): void {
		this.title.focus();
	}

	destroy(): void {
		// Only sentences.
	}
}
