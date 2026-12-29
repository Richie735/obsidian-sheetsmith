/*
 * What a form of the compendium editor has around its fields: a page's head with
 * **Save** and **Discard** in it, and what waits for an answer above the first field
 * (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * **A redraw keeps whoever was typing where they were.** Drawing a box again takes
 * the caret out from under them, so the field, the box in it and the caret are
 * found again after.
 *
 * It knows nothing of what the form is about.
 */

import { drawButton, PageHost } from './compendium-page';
import { drawPageHead } from './compendium-page-head';

let drawn = 0;

/** A question or a reason, and the ways on from it. */
export interface FormMessage {
	said: string;
	buttons: readonly (readonly [words: string, press: () => void])[];
}

/** What the head says. */
export interface FormHead {
	title: string;
	/** How what the form holds stands. */
	state: string;
	/** Whether that needs the user's attention. */
	warns: boolean;
	/** Why the device does not have what is typed, or null where it does. It takes the state's place. */
	lost: string | null;
	/** Whether there is anything to discard. */
	discards: boolean;
	/** Whether there is nothing to save. **Save** is muted then, and still answers a press. */
	idle?: boolean;
}

export class FormFrame {
	private readonly id = `sheetsmith-compendium-form-${++drawn}`;
	private head!: HTMLElement;
	/** Where focus goes that has nowhere better to be. */
	title!: HTMLElement;
	private state!: HTMLElement;
	private messages!: HTMLElement;
	private discardButton!: HTMLButtonElement;
	private saveButton!: HTMLButtonElement;
	/** Why the device does not have what is typed, as it was last said. */
	private lost: string | null = null;

	constructor(
		private readonly host: Pick<PageHost, 'sticks' | 'say' | 'goBack' | 'backWords'>,
		private readonly into: HTMLElement,
		private readonly press: { discard: () => void; save: () => void },
		private readonly words: { discard: string; save: string } = { discard: 'Discard', save: 'Save' },
	) {}

	/**
	 * Draw all of it again, `body` filling it under the head, with whoever was typing
	 * still where they were. What is no field is found by its `data-key`.
	 */
	redraw(body: () => void): void {
		const { into } = this;
		const active = into.ownerDocument.activeElement as HTMLElement | null;
		const had = active !== null && into.contains(active) ? active : null;
		const field = had?.closest<HTMLElement>('[data-field]') ?? null;
		const key = field?.dataset.field ?? null;
		// Which of its kind in the field, since a list may have a box for each item.
		const at = had === null || field === null ? 0 : Array.from(field.querySelectorAll(had.tagName)).indexOf(had);
		const caret = had !== null && had.instanceOf(HTMLTextAreaElement) ? had.selectionStart : null;
		const onMessage = had !== null && had.classList.contains('sheetsmith-compendium-editor-message');
		const onSave = had !== null && had === this.saveButton;
		const own = had?.dataset.key ?? null;

		into.empty();
		const { head, title } = drawPageHead(this.host, into, '');
		head.addClass('sheetsmith-compendium-editor-saves');
		this.head = head;
		this.title = title;
		this.state = head.createDiv('sheetsmith-compendium-editor-state');
		this.discardButton = drawButton(head, this.words.discard, this.press.discard, 'sheetsmith-compendium-editor-discard');
		this.saveButton = drawButton(head, this.words.save, this.press.save, 'mod-cta sheetsmith-compendium-editor-save');
		this.messages = into.createDiv('sheetsmith-compendium-editor-messages');
		body();
		this.host.sticks(head);

		if (had === null) return;
		if (onSave) this.saveButton.focus();
		else if (onMessage) (this.firstMessage ?? this.title).focus();
		else if (own !== null) (into.querySelector<HTMLElement>(`[data-key="${CSS.escape(own)}"]`) ?? this.title).focus();
		else {
			const now = key === null ? null : into.querySelector<HTMLElement>(`[data-field="${CSS.escape(key)}"]`);
			const again = now?.querySelectorAll<HTMLElement>(had.tagName)[at] ?? now?.querySelector<HTMLElement>('textarea, select');
			(again ?? this.title).focus();
			if (caret !== null && again?.instanceOf(HTMLTextAreaElement) === true) again.setSelectionRange(caret, caret);
		}
	}

	paintHead({ title, state, warns, lost, discards, idle = false }: FormHead): void {
		this.title.setText(title);
		this.state.setText(lost ?? state);
		this.state.hidden = (lost ?? state) === '';
		this.state.toggleClass('sheetsmith-compendium-editor-warns', lost !== null || warns);
		// Once, and not at every key typed after it.
		if (lost !== null && lost !== this.lost) this.host.say(lost);
		this.lost = lost;
		this.discardButton.hidden = !discards;
		// Not `disabled`, which would drop the focus of whoever has just saved.
		if (idle) this.saveButton.setAttribute('aria-disabled', 'true');
		else this.saveButton.removeAttribute('aria-disabled');
		this.closeUp();
	}

	/** Say what the head lacks, for the stylesheet to keep no room for it. */
	private closeUp(): void {
		const { head, state, discardButton, saveButton } = this;
		head.toggleClass('sheetsmith-compendium-editor-no-save', saveButton.hidden);
		// **Discard** has the place of **Save** then.
		head.toggleClass('sheetsmith-compendium-editor-one-line', state.hidden && (discardButton.hidden || saveButton.hidden));
	}

	/** What the main button says it does, or null where there is nothing for it to do. */
	nameSave(words: string | null): void {
		const { saveButton } = this;
		const had = saveButton.ownerDocument.activeElement === saveButton;
		saveButton.hidden = words === null;
		if (words !== null) saveButton.setText(words);
		else if (had) this.title.focus();
		this.closeUp();
	}

	/** Whether there is anything here that can be saved. Without it the head is a title. */
	showSaving(can: boolean): void {
		this.saveButton.hidden = !can;
		if (!can) this.state.hidden = this.discardButton.hidden = true;
		this.closeUp();
	}

	paintMessages(said: readonly FormMessage[]): void {
		const { messages } = this;
		const had = messages.contains(messages.ownerDocument.activeElement);
		messages.empty();
		said.forEach(({ said: text, buttons }, at) => {
			// A group named by what it says, since focus on it is what reads that out.
			const id = `${this.id}-message-${at}`;
			const el = messages.createDiv({
				cls: 'sheetsmith-compendium-editor-message',
				attr: { tabindex: '-1', role: 'group', 'aria-labelledby': id },
			});
			el.createDiv({ text, attr: { id } });
			if (buttons.length === 0) return;
			const row = el.createDiv('sheetsmith-compendium-editor-buttons');
			for (const [words, press] of buttons) drawButton(row, words, press);
		});
		if (had) (this.firstMessage ?? this.title).focus();
	}

	/**
	 * Bring what a press was answered with to whoever pressed. It is above the form,
	 * which may be scrolled far down. **Focus is what says it**, and not the live
	 * region too, or a screen reader reads one sentence twice.
	 */
	showAnswer(): void {
		// What it said before is not said here, and would be read as if it were.
		this.host.say('');
		// The head may be a line taller now, and the answer is brought clear of it.
		this.host.sticks(this.head);
		const answer = this.firstMessage;
		answer?.focus({ preventScroll: true });
		answer?.scrollIntoView({ block: 'nearest' });
	}

	private get firstMessage(): HTMLElement | null {
		return this.messages.querySelector<HTMLElement>('.sheetsmith-compendium-editor-message');
	}
}
