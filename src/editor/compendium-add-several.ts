/*
 * The window that lists several variables from their names, one a line
 * (`docs/features/compendium-variables.md`, **Add several**).
 *
 * **What is typed outlasts the window** while the tab is open, so a slip on Escape
 * loses nothing, and is on no device. Nothing is written before **Add**, which is one
 * write, and the window cannot be closed while that is on its way.
 *
 * The spellings stand beside the box, a line for a line. Where there is no room for
 * both they are under it, each after the name it is of.
 */

import { ButtonComponent, Modal, Setting } from 'obsidian';
import type { NewVariable } from '../compendium-variable-writer';
import type { OpenSystem } from '../compendiums';
import { nameOnOneLine } from '../parse/compendium';
import { spellingFrom } from '../parse/compendium-variables';
import { addVariables } from './compendium-add-variables';
import type { BookField } from './compendium-book-field';
import type { PageHost } from './compendium-page';
import { AddPlace, drawAddPlace } from './compendium-variable-place';

/** What the tab keeps of it. */
export interface SeveralHeld {
	several: string;
	/** Where one that is added goes, as was chosen last. */
	place: () => AddPlace;
	choose: (place: AddPlace) => void;
}

/** One line of the box: what it would list, or why it lists nothing. A line with nothing on it says nothing. */
export type SeveralLine = { name: string; id: string } | { name: string; why: string };

/** What each line comes to in a game that lists `listed`. */
export function readSeveral(text: string, listed: { has: (id: string) => boolean }): readonly SeveralLine[] {
	const before = new Set<string>();
	return text.split('\n').map((line): SeveralLine => {
		const name = nameOnOneLine(line);
		if (name === '') return { name, why: '' };
		const id = spellingFrom(name);
		if (id === '') return { name, why: 'Needs a spelling. Add it on its own.' };
		if (listed.has(id)) return { name, why: 'Already listed' };
		if (before.has(id)) return { name, why: `Same as ${id} above` };
		before.add(id);
		return { name, id };
	});
}

/** Ask, and list them. `onAdded` is run once they are, and `onLeft` where the window closed with none. */
export function askSeveral(host: PageHost, opened: OpenSystem, held: SeveralHeld, onAdded: () => void, onLeft: () => void): void {
	new SeveralWindow(host, opened, held, onAdded, onLeft).open();
}

let drawn = 0;

class SeveralWindow extends Modal {
	private box!: HTMLTextAreaElement;
	private lines!: HTMLElement;
	private placeEl!: HTMLElement;
	private wrong!: HTMLElement;
	private add!: ButtonComponent;
	private cancel: ButtonComponent | null = null;
	private place: BookField | null = null;
	private choosing = false;
	private saving = false;
	private added = false;

	constructor(
		private readonly host: PageHost,
		private readonly opened: OpenSystem,
		private readonly held: SeveralHeld,
		private readonly onAdded: () => void,
		private readonly onLeft: () => void,
	) {
		super(host.app);
	}

	onOpen(): void {
		const { contentEl, titleEl, held } = this;
		titleEl.setText('Add several variables');
		contentEl.addClass('sheetsmith-compendium-several');
		const id = `sheetsmith-compendium-several-${++drawn}`;
		contentEl.createEl('label', { text: 'One name a line.', attr: { for: id } });
		const both = contentEl.createDiv('sheetsmith-compendium-several-both').createDiv('sheetsmith-compendium-several-columns');
		this.box = both.createEl('textarea', { attr: { id, rows: '6', wrap: 'off', spellcheck: 'false', 'aria-describedby': `${id}-wrong` } });
		this.box.value = held.several;
		this.lines = both.createEl('ul', { cls: 'sheetsmith-compendium-several-lines', attr: { 'aria-label': 'What each line adds' } });
		this.box.addEventListener('input', () => {
			held.several = this.box.value;
			this.fail(null);
			this.paint();
		});
		// Side by side, a line of one is the line of the other.
		this.box.addEventListener('scroll', () => (this.lines.scrollTop = this.box.scrollTop));
		this.placeEl = contentEl.createDiv();
		this.wrong = contentEl.createDiv({ cls: 'sheetsmith-compendium-several-wrong', attr: { role: 'alert', id: `${id}-wrong` } });
		new Setting(contentEl)
			.addButton((button) => (this.cancel = button.setButtonText('Cancel').onClick(() => this.close())))
			.addButton((button) => (this.add = button.setButtonText('Add').setCta().onClick(() => void this.save())));
		this.drawPlace();
		this.paint();
		this.box.focus();
	}

	/** What **Cancel**, Escape and a press outside all come to. */
	close(): void {
		if (!this.saving) super.close();
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.added) this.onLeft();
	}

	private read(): readonly SeveralLine[] {
		const { opened, held } = this;
		return readSeveral(held.several, new Set(opened.system.variables.map(({ id }) => id)));
	}

	private get fresh(): readonly NewVariable[] {
		return this.read().flatMap((line) => ('id' in line ? [{ id: line.id, name: line.name }] : []));
	}

	private drawPlace(): void {
		const { placeEl, host, opened, held } = this;
		placeEl.empty();
		this.place = drawAddPlace(
			{
				host,
				opened,
				place: held.place,
				open: this.choosing,
				opens: () => (this.choosing = true),
				asked: () => false,
				choose: (place, typed) => {
					held.choose(place);
					this.fail(null);
					if (typed) this.place?.paint();
					else {
						this.drawPlace();
						placeEl.querySelector<HTMLElement>('select')?.focus();
					}
				},
			},
			placeEl,
		);
	}

	private paint(): void {
		const { lines, add } = this;
		lines.empty();
		for (const line of this.read()) {
			const row = lines.createEl('li');
			if (line.name === '') continue;
			row.createSpan({ cls: 'sheetsmith-compendium-several-name', text: `${line.name}: ` });
			if ('id' in line) row.createEl('code', { text: line.id });
			else row.createSpan({ cls: 'sheetsmith-compendium-several-why', text: line.why });
		}
		const { length } = this.fresh;
		add.setButtonText(length === 0 ? 'Add' : `Add ${length}`);
		lines.scrollTop = this.box.scrollTop;
		// A Tab stop only where a line is cut, for the arrow keys to bring the rest of it in sight.
		if (lines.scrollWidth > lines.clientWidth) lines.setAttribute('tabindex', '0');
		else lines.removeAttribute('tabindex');
	}

	private fail(why: string | null): void {
		this.wrong.setText(why ?? '');
		this.box.setAttribute('aria-invalid', String(why !== null));
	}

	private async save(): Promise<void> {
		const { host, opened, held, saving, fresh } = this;
		if (saving) return;
		if (fresh.length === 0) {
			this.fail(held.several.trim() === '' ? 'Write a name first.' : 'None of these can be added here.');
			this.box.focus();
			return;
		}
		const unnamed = this.place?.check() ?? null;
		if (unnamed !== null) {
			unnamed.focus();
			return;
		}
		this.busy(true);
		// Whatever came of it, or nothing could close the window any more.
		const outcome = await addVariables(host, opened, held.place(), fresh).finally(() => this.busy(false));
		if ('said' in outcome) {
			this.fail(`Not added. ${outcome.said}`);
			this.box.focus();
			return;
		}
		if (outcome.book !== null) held.choose({ book: outcome.book });
		held.several = '';
		this.added = true;
		this.close();
		this.onAdded();
	}

	private busy(saving: boolean): void {
		this.saving = saving;
		this.cancel?.setDisabled(saving);
	}
}
