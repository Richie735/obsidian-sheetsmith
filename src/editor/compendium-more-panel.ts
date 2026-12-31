/*
 * **More**, beside the compendium editor's first filters on a wide tab, and the panel it
 * opens over the table with the rest of them
 * (`docs/features/compendium-editor-layout.md`, **More**). What is in the panel is
 * drawn there by `compendium-table-filters.ts`, which also decides when there is one.
 *
 * **A narrow tab has neither.** The stylesheet hides the button there and lays what is
 * in the panel in place, after the filters before it, so the panel has a role and a
 * name only while it is open.
 *
 * It closes as an open list does: at a press or a focus outside, with what that needs
 * kept still let go once the press is over.
 */

import { CompendiumFiltersHost, countWords, layUnder } from '../compendium-filters';
import { hearPresses, onPressEnd } from '../interaction/press-outside';
import { drawButton } from './compendium-page';

const OPEN = 'sheetsmith-compendium-editor-more-open';

export interface MorePanelHost extends Pick<CompendiumFiltersHost, 'around' | 'within' | 'across'> {
	/** Tells these ids from another table's. */
	id: string;
	/** How many filters are behind it. */
	most: number;
	/** Close the list that is open, wherever it is: one of the two is open at a time, and none stays in a closed panel. */
	closeList: () => void;
	/** It opened, or closed with whatever closed it answered. */
	toggled: () => void;
}

const wordsOf = (count: number): string => countWords('More', count);

export class MorePanel {
	/** What it holds is drawn into this. */
	readonly el: HTMLElement;
	readonly button: HTMLButtonElement;
	private readonly holder: HTMLElement;
	private readonly words: HTMLElement;
	private open = false;
	/** Stops hearing the presses that may close it. */
	private stopHearing: (() => void) | null = null;
	/** Stops waiting for the press that closed it to end. */
	private stopWaiting: (() => void) | null = null;

	constructor(private readonly host: MorePanelHost) {
		const { around, id, most } = host;
		this.holder = around.createDiv('sheetsmith-compendium-editor-filter sheetsmith-compendium-editor-on-wide');
		this.button = drawButton(this.holder, '', () => {
			if (this.open) this.close(true);
			else this.show();
		}, 'sheetsmith-compendium-editor-filter-button');
		this.button.dataset.key = 'more-filters';
		// As wide as it can come to be, so no tick in the panel moves what is beside it.
		this.button.dataset.longest = wordsOf(most);
		this.button.setAttribute('aria-expanded', 'false');
		this.button.setAttribute('aria-controls', `${id}-more`);
		this.words = this.button.createSpan();
		this.el = around.createDiv({ cls: 'sheetsmith-compendium-editor-more-panel', attr: { id: `${id}-more` } });
		around.addEventListener('focusout', ({ target, relatedTarget: to }) => {
			if (this.open && to !== null && this.contains(target) && !this.contains(to)) this.close();
		});
		this.say(0);
	}

	/** Whether it is open. */
	get opened(): boolean {
		return this.open;
	}

	/** Whether what is under it has to stay as it is: it is open, or the press that closed it is not over. */
	get holds(): boolean {
		return this.open || this.stopWaiting !== null;
	}

	/** Whether something is in it, or is its button. */
	contains(on: EventTarget | null): boolean {
		return this.button.contains(on as Node | null) || this.el.contains(on as Node | null);
	}

	/** Put it after whatever was drawn beside it since. */
	putLast(): void {
		this.host.around.append(this.holder, this.el);
	}

	/** Say how many of its filters are set. */
	say(count: number): void {
		this.words.setText(wordsOf(count));
		this.holder.toggleClass('sheetsmith-compendium-editor-set', count > 0);
	}

	/** Its button may be somewhere else now. */
	lay(): void {
		if (this.open) layUnder(this.el, this.button, this.host);
	}

	/** Close it and the list in it, and with `back` put the reader on its button. */
	close(back = false): void {
		if (!this.holds) return;
		this.putAway(back);
		this.letGo();
	}

	private show(): void {
		const { el, button, host } = this;
		// The press that closed it last may still be waited for, and would let go of what this holds.
		this.close();
		host.closeList();
		this.open = true;
		el.addClass(OPEN);
		el.setAttribute('role', 'group');
		el.setAttribute('aria-label', 'More filters');
		// A press between its buttons keeps the focus in it, for the keys that come next.
		el.tabIndex = -1;
		button.setAttribute('aria-expanded', 'true');
		this.lay();
		this.stopHearing = hearPresses(host.around, this.onPress);
		host.toggled();
		el.querySelector('button')?.focus();
	}

	private putAway(back: boolean): void {
		if (!this.open) return;
		const { el, button, host } = this;
		this.stopHearing?.();
		this.stopHearing = null;
		// Before it goes, since focus in it would go with it.
		if (back) button.focus();
		host.closeList();
		this.open = false;
		el.removeClass(OPEN);
		for (const name of ['role', 'aria-label', 'tabindex']) el.removeAttribute(name);
		button.setAttribute('aria-expanded', 'false');
	}

	private letGo(): void {
		this.stopWaiting?.();
		this.stopWaiting = null;
		this.host.toggled();
	}

	/** One on its own button is that button's to answer. */
	private readonly onPress = ({ target }: Event): void => {
		if (this.contains(target)) return;
		// Told before it closes, so that nothing it holds is let go under the press.
		this.stopWaiting = onPressEnd(this.host.around.win, target as Node, () => this.letGo());
		this.putAway(false);
	};
}
