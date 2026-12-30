/*
 * The window that asks for the name of a new book
 * (`docs/features/compendium-editor-layout.md`, **A new book**).
 *
 * **A window and not a page**, since it holds one short name and is not left for
 * anything else with text in it, so nothing of it is ever unsaved. **Save** writes a
 * book with nothing in it, which is the user's, and nothing is written before. **While
 * that is written the window cannot be closed**: the write is not called back, so a
 * **Cancel** then would say that nothing was made where something was.
 */

import { ButtonComponent, Modal, Setting } from 'obsidian';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import type { BookName } from '../parse/compendium-edit';
import { takenSaid } from './compendium-book-field';
import { joinBook } from './compendium-form-requests';
import type { PageHost } from './compendium-page';

type Host = Pick<PageHost, 'app' | 'writer' | 'drafts' | 'say'>;

/** Ask, and make it. `onMade` is run with the book once its file is there, and `onLeft` where the window closed with none made. */
export function askNewBook(host: Host, opened: OpenSystem, onMade: (book: BookName) => void, onLeft: () => void): void {
	new NewBookWindow(host, opened, onMade, onLeft).open();
}

let drawn = 0;

class NewBookWindow extends Modal {
	private name = '';
	private box: HTMLInputElement | null = null;
	private cancel: ButtonComponent | null = null;
	private said!: HTMLElement;
	private wrong!: HTMLElement;
	/** Whether it is being written, which a second press does not do again and no way out stops. */
	private saving = false;
	private made = false;

	constructor(
		private readonly host: Host,
		private readonly opened: OpenSystem,
		private readonly onMade: (book: BookName) => void,
		private readonly onLeft: () => void,
	) {
		super(host.app);
	}

	/** The app focuses the first control after this, which is the box. */
	onOpen(): void {
		const { contentEl, titleEl } = this;
		titleEl.setText(TEXT.newBook);
		const id = `sheetsmith-compendium-new-book-${++drawn}`;
		new Setting(contentEl).setName('Name').addText((text) => {
			const box = text.inputEl;
			this.box = box;
			box.setAttribute('aria-label', 'Name');
			box.setAttribute('aria-describedby', id);
			text.onChange((name) => {
				this.name = name;
				this.fail(null);
				this.paint();
			});
			box.addEventListener('keydown', (event) => {
				if (event.key !== 'Enter' || event.isComposing) return;
				event.preventDefault();
				void this.save();
			});
		});
		const says = contentEl.createDiv({ cls: 'sheetsmith-compendium-new-book-says', attr: { id } });
		this.said = says.createDiv({ attr: { 'aria-live': 'polite' } });
		this.wrong = says.createDiv({ cls: 'sheetsmith-compendium-new-book-wrong', attr: { role: 'alert' } });
		new Setting(contentEl)
			.addButton((button) => (this.cancel = button.setButtonText('Cancel').onClick(() => this.close())))
			.addButton((button) => button.setButtonText('Save').setCta().onClick(() => void this.save()));
	}

	/** What **Cancel**, Escape and a press outside all come to. */
	close(): void {
		if (!this.saving) super.close();
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.made) this.onLeft();
	}

	/** Where it is saved, and under which id where another book has the name. */
	private paint(): void {
		const { said, opened, host: { writer } } = this;
		const name = this.name.trim();
		said.empty();
		if (name === '') return;
		said.createDiv({ text: `Saves to ${writer.fileFor(opened, writer.newBook(opened, name), '')}` });
		const taken = takenSaid({ writer }, opened, name);
		if (taken !== null) said.createDiv({ text: taken });
	}

	private fail(why: string | null): void {
		this.wrong.setText(why ?? '');
		this.box?.setAttribute('aria-invalid', String(why !== null));
	}

	private async save(): Promise<void> {
		const { host, opened: { system }, saving } = this;
		const name = this.name.trim();
		if (saving) return;
		if (name === '') {
			this.fail(TEXT.nameTheBook);
			this.box?.focus();
			return;
		}
		this.busy(true);
		// Whatever came of it, or nothing could close the window any more.
		const outcome = await host.writer.makeBook(system.id, name).finally(() => this.busy(false));
		if (outcome.state === 'saved') {
			host.drafts.savedTo(system.id, outcome.book.id);
			joinBook(host.drafts, system.id, name, outcome.book);
			host.say(`Saved in ${outcome.file}`);
			this.made = true;
			this.close();
			this.onMade(outcome.book);
			return;
		}
		this.fail(`Not saved. ${outcome.said}`);
		this.box?.focus();
	}

	private busy(saving: boolean): void {
		this.saving = saving;
		this.cancel?.setDisabled(saving);
	}
}
