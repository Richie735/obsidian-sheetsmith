/*
 * A button that opens a list of commands in the compendium editor: `[...]` beside the
 * name of a book or of an entry, and **New entry** of a book with nothing in it
 * (`docs/features/compendium-editor-layout.md`).
 *
 * **It opens the app's own `Menu`**, as one of the files that
 * `components/isolation.test.ts` lets: each command is a title and a press, with nothing
 * to fill in. What the commands are is whoever draws the button's to say, and is asked at
 * each press.
 */

import { Menu, setIcon } from 'obsidian';
import { showMenuFrom } from '../ui/menu-under-button';

export interface Command {
	words: string;
	press: () => void;
	icon?: string;
	/** Whether what it switches is on. Left out where it switches nothing. */
	ticked?: boolean;
	/** Whether a line is over it. */
	ruled?: boolean;
}

/** Have a button open these. */
export function opensCommands(button: HTMLElement, commands: () => readonly Command[]): void {
	button.setAttribute('aria-haspopup', 'menu');
	button.addEventListener('click', (event) => {
		const menu = new Menu();
		for (const { words, press, icon, ticked, ruled } of commands()) {
			if (ruled === true) menu.addSeparator();
			menu.addItem((item) => {
				item.setTitle(words).onClick(press);
				if (icon !== undefined) item.setIcon(icon);
				if (ticked !== undefined) item.setChecked(ticked);
			});
		}
		showMenuFrom(menu, event, button);
	});
}

/** `[...]`, at the end of the buttons of what has this name. The key finds it again after a redraw. */
export function drawMore(into: HTMLElement, name: string, key: string, commands: () => readonly Command[]): void {
	const more = into.createEl('button', {
		cls: 'clickable-icon sheetsmith-compendium-editor-more',
		attr: { type: 'button', 'aria-label': `More options for ${name}`, 'data-key': key },
	});
	setIcon(more, 'ellipsis');
	opensCommands(more, commands);
}
