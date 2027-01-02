/*
 * The small window that lists one variable from a modifier
 * (`docs/features/compendium-variables.md`, **The modifier form**).
 *
 * **It is saved at once and by itself**, whatever file the entry is in, and the
 * entry's own text is not touched.
 */

import { Setting } from 'obsidian';
import { spellingTaken } from '../compendium-variable-writer';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { nameOnOneLine } from '../parse/compendium';
import { nameFrom, spellingFrom, spellingProblem } from '../parse/compendium-variables';
import { AddWindow } from './compendium-add-window';
import type { PageHost } from './compendium-page';
import { AddPlace, placeToAdd } from './compendium-variable-place';

/** Ask, and list it. `onAdded` is run with its spelling once it is, and `onLeft` where the window closed without. */
export function askVariable(host: PageHost, opened: OpenSystem, typed: string, onAdded: (id: string) => void, onLeft: () => void): void {
	new VariableWindow(host, opened, typed, onAdded, onLeft).open();
}

let drawn = 0;

class VariableWindow extends AddWindow {
	private name: string;
	private id: string;
	/** Whether the spelling still goes with the name, which it does until one is typed. */
	private follows: boolean;
	private goesTo: AddPlace;
	private nameBox!: HTMLInputElement;
	private idBox!: HTMLInputElement;
	private wrong!: HTMLElement;

	constructor(
		host: PageHost,
		opened: OpenSystem,
		typed: string,
		private readonly onAdded: (id: string) => void,
		onLeft: () => void,
	) {
		super(host, opened, onLeft);
		// What can be a spelling was typed as one, and anything else as a name.
		this.follows = spellingProblem(typed) !== null;
		this.name = this.follows ? nameOnOneLine(typed) : nameFrom(typed);
		this.id = this.follows ? spellingFrom(typed) : typed;
		this.goesTo = placeToAdd(host, opened, null);
	}

	/**
	 * The app takes focus from the entry before this. After it, it focuses the first
	 * control, the name's box, only where there is a physical keyboard. On a phone
	 * nothing has focus until a box is tapped, so no keyboard covers the window.
	 */
	onOpen(): void {
		const { contentEl, titleEl } = this;
		titleEl.setText('Add a variable');
		contentEl.addClass('sheetsmith-compendium-several', 'sheetsmith-compendium-add-variable');
		const wrong = `sheetsmith-compendium-variable-${++drawn}`;
		const box = (label: string, value: string, onTyped: (value: string) => void): HTMLInputElement => {
			let made!: HTMLInputElement;
			new Setting(contentEl).setName(label).addText((text) => {
				made = text.inputEl;
				made.setAttribute('aria-label', label);
				made.setAttribute('aria-describedby', wrong);
				text.setValue(value).onChange((now) => {
					onTyped(now);
					this.fail(null);
				});
				made.addEventListener('keydown', (event) => {
					if (event.key !== 'Enter' || event.isComposing) return;
					event.preventDefault();
					void this.save();
				});
			});
			return made;
		};
		this.nameBox = box('Name', this.name, (name) => {
			this.name = name;
			if (!this.follows) return;
			this.id = this.idBox.value = spellingFrom(name);
		});
		this.idBox = box(TEXT.inFormulas, this.id, (id) => {
			this.id = id;
			this.follows = false;
		});
		// On what holds it, since the app gives a box the font of what is around it.
		this.idBox.parentElement?.addClass('sheetsmith-compendium-editor-spelling');
		this.idBox.setAttribute('spellcheck', 'false');
		this.idBox.setAttribute('autocapitalize', 'off');
		this.wrong = this.drawEnd(wrong).wrong;
	}

	protected place(): AddPlace {
		return this.goesTo;
	}

	protected choose(place: AddPlace): void {
		this.goesTo = place;
	}

	protected refuse(why: string): void {
		this.fail(why, this.idBox);
	}

	/** Say what is wrong, and which box it is in, or that nothing is. */
	protected fail(why: string | null, box: HTMLInputElement | null = null): void {
		this.wrong.setText(why ?? '');
		for (const one of [this.nameBox, this.idBox]) one.setAttribute('aria-invalid', String(one === box));
		box?.focus();
	}

	protected async save(): Promise<void> {
		if (this.saving) return;
		const name = nameOnOneLine(this.name);
		const id = this.id.trim();
		if (name === '') return this.fail(TEXT.nameTheVariable, this.nameBox);
		const taken = spellingTaken(this.opened.system, id);
		if (taken !== null) return this.fail(taken, this.idBox);
		await this.write([{ id, name }], () => this.onAdded(id));
	}
}
