/*
 * **Details**, the last of what an entry's page or its form says: why it is read-only,
 * where that is so, and its id to copy (`docs/features/compendium-editor-layout.md`,
 * **A read-only entry's page**).
 *
 * It is closed as a page opens. **Whoever draws the same page again hands it over**, open
 * or not, since a file that changes elsewhere must not close what is being read.
 */

import { copyableName } from './copyable-name';

/** What it holds. */
export interface EntryIs {
	/** The name of its kind, or the id where the game has no such kind. */
	kind: string;
	book: string;
	tie: string;
	/** Why it is read-only, or null where that is not so. */
	why: string | null;
}

export class EntryDetails {
	private readonly el: HTMLDetailsElement;
	private readonly body: HTMLElement;
	private said = '';

	/** `before` is the one it is drawn in the place of. */
	constructor(into: HTMLElement, before: EntryDetails | null = null) {
		this.el = into.createEl('details', 'sheetsmith-compendium-editor-details');
		this.el.createEl('summary', { text: 'Details', attr: { 'data-key': 'details' } });
		this.body = this.el.createDiv('sheetsmith-compendium-editor-about');
		if (before !== null) this.follow(before);
	}

	/** Be open where the one before was. */
	follow({ el }: EntryDetails): void {
		this.el.open = el.open;
	}

	/** Say it, and leave alone what says it already. */
	say(is: EntryIs): void {
		const { kind, book, tie, why } = is;
		const now = JSON.stringify(is);
		if (now === this.said) return;
		this.said = now;
		const { body } = this;
		const had = body.contains(body.ownerDocument.activeElement);
		body.empty();
		if (why !== null) body.createDiv({ text: why });
		const id = copyableName(body.createDiv({ text: `${kind} in ${book}, as ` }), tie);
		id.dataset.key = 'entry-id';
		if (had) id.focus();
	}
}
