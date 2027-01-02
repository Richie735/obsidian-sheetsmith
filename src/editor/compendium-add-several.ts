/*
 * The window that lists several variables from their names, one a line
 * (`docs/features/compendium-variables.md`, **Add several**).
 *
 * **What is typed outlasts the window** while the tab is open, so a slip on Escape
 * loses nothing, and is on no device.
 *
 * The spellings stand beside the box, a line for a line. Where there is no room for
 * both they are under it, each after the name it is of.
 */

import type { ButtonComponent } from 'obsidian';
import type { NewVariable } from '../compendium-variable-writer';
import type { OpenSystem } from '../compendiums';
import { nameOnOneLine } from '../parse/compendium';
import { spellingFrom } from '../parse/compendium-variables';
import { AddWindow } from './compendium-add-window';
import type { PageHost } from './compendium-page';
import type { AddPlace } from './compendium-variable-place';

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

class SeveralWindow extends AddWindow {
	private box!: HTMLTextAreaElement;
	private lines!: HTMLElement;
	private wrong!: HTMLElement;
	private add!: ButtonComponent;

	constructor(
		host: PageHost,
		opened: OpenSystem,
		private readonly held: SeveralHeld,
		private readonly onAdded: () => void,
		onLeft: () => void,
	) {
		super(host, opened, onLeft);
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
		({ wrong: this.wrong, add: this.add } = this.drawEnd(`${id}-wrong`));
		this.paint();
		this.box.focus();
	}

	private read(): readonly SeveralLine[] {
		const { opened, held } = this;
		return readSeveral(held.several, new Set(opened.system.variables.map(({ id }) => id)));
	}

	private get fresh(): readonly NewVariable[] {
		return this.read().flatMap((line) => ('id' in line ? [{ id: line.id, name: line.name }] : []));
	}

	protected place(): AddPlace {
		return this.held.place();
	}

	protected choose(place: AddPlace): void {
		this.held.choose(place);
	}

	private paint(): void {
		const { lines, add } = this;
		lines.empty();
		for (const line of this.read()) {
			const row = lines.createEl('li');
			if (line.name === '') continue;
			row.createSpan({ cls: 'sheetsmith-compendium-several-name', text: `${line.name}: ` });
			if ('id' in line) row.createEl('code', { cls: 'sheetsmith-compendium-editor-spelling', text: line.id });
			else row.createSpan({ cls: 'sheetsmith-compendium-several-why', text: line.why });
		}
		const { length } = this.fresh;
		add.setButtonText(length === 0 ? 'Add' : `Add ${length}`);
		lines.scrollTop = this.box.scrollTop;
		// A Tab stop only where a line is cut, for the arrow keys to bring the rest of it in sight.
		if (lines.scrollWidth > lines.clientWidth) lines.setAttribute('tabindex', '0');
		else lines.removeAttribute('tabindex');
	}

	protected refuse(why: string): void {
		this.fail(why);
		this.box.focus();
	}

	protected fail(why: string | null): void {
		this.wrong.setText(why ?? '');
		this.box.setAttribute('aria-invalid', String(why !== null));
	}

	protected async save(): Promise<void> {
		const { held, saving, fresh } = this;
		if (saving) return;
		if (fresh.length === 0) {
			this.fail(held.several.trim() === '' ? 'Write a name first.' : 'None of these can be added here.');
			this.box.focus();
			return;
		}
		await this.write(fresh, (book) => {
			if (book !== null) held.choose({ book });
			held.several = '';
			this.onAdded();
		});
	}
}
