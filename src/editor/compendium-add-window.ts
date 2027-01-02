/*
 * What the two windows that list variables share: **Add several** and the small one of
 * a modifier (`docs/features/compendium-variables.md`, **Where it is saved**).
 *
 * Nothing is written before **Add**, which is one write, and the window cannot be
 * closed while that is on its way.
 */

import { ButtonComponent, Modal, Setting } from 'obsidian';
import type { NewVariable } from '../compendium-variable-writer';
import type { OpenSystem } from '../compendiums';
import type { BookName } from '../parse/compendium-edit';
import { addVariables } from './compendium-add-variables';
import type { BookField } from './compendium-book-field';
import type { PageHost } from './compendium-page';
import { AddPlace, drawAddPlace } from './compendium-variable-place';

export abstract class AddWindow extends Modal {
	private placeEl!: HTMLElement;
	private placeField: BookField | null = null;
	private cancel: ButtonComponent | null = null;
	private choosing = false;
	private added = false;
	/** While a write is on its way, when **Add** does nothing more. */
	protected saving = false;

	constructor(
		protected readonly host: PageHost,
		protected readonly opened: OpenSystem,
		/** Run where the window closed with none added. */
		private readonly onLeft: () => void,
	) {
		super(host.app);
	}

	/** Where what is added goes. */
	protected abstract place(): AddPlace;
	protected abstract choose(place: AddPlace): void;
	/** Say what is wrong, or that nothing is. */
	protected abstract fail(why: string | null): void;
	/** The same of a write that was refused, with focus where to go on from. */
	protected abstract refuse(why: string): void;
	protected abstract save(): Promise<void>;

	/** What **Cancel**, Escape and a press outside all come to. */
	close(): void {
		if (!this.saving) super.close();
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.added) this.onLeft();
	}

	/** Where it goes, what is wrong and the two buttons, which every one of them ends with. Answers the line of what is wrong, and **Add**. */
	protected drawEnd(wrongId: string): { wrong: HTMLElement; add: ButtonComponent } {
		const { contentEl } = this;
		this.placeEl = contentEl.createDiv();
		const wrong = contentEl.createDiv({ cls: 'sheetsmith-compendium-several-wrong', attr: { role: 'alert', id: wrongId } });
		let add!: ButtonComponent;
		new Setting(contentEl)
			.addButton((button) => (this.cancel = button.setButtonText('Cancel').onClick(() => this.close())))
			.addButton((button) => (add = button.setButtonText('Add').setCta().onClick(() => void this.save())));
		this.drawPlace();
		return { wrong, add };
	}

	private drawPlace(): void {
		const { placeEl, host, opened } = this;
		placeEl.empty();
		this.placeField = drawAddPlace(
			{
				host,
				opened,
				place: () => this.place(),
				open: this.choosing,
				opens: () => (this.choosing = true),
				asked: () => false,
				choose: (place, typed) => {
					this.choose(place);
					this.fail(null);
					if (typed) this.placeField?.paint();
					else {
						this.drawPlace();
						placeEl.querySelector<HTMLElement>('select')?.focus();
					}
				},
			},
			placeEl,
		);
	}

	/** Write them, and close. `onAdded` is run with the book they are in, null being the game's own file. */
	protected async write(names: readonly NewVariable[], onAdded: (book: BookName | null) => void): Promise<void> {
		const unnamed = this.placeField?.check() ?? null;
		if (unnamed !== null) {
			unnamed.focus();
			return;
		}
		this.busy(true);
		// Whatever came of it, or nothing could close the window any more.
		const outcome = await addVariables(this.host, this.opened, this.place(), names).finally(() => this.busy(false));
		if ('said' in outcome) {
			this.refuse(outcome.said);
			return;
		}
		this.added = true;
		this.close();
		onAdded(outcome.book);
	}

	private busy(saving: boolean): void {
		this.saving = saving;
		this.cancel?.setDisabled(saving);
	}
}
