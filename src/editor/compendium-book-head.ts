/*
 * What is over a book's table: its name, a line of what it is, what can be done
 * with it, and a tab for each kind it has an entry of
 * (`docs/features/compendium-editor-layout.md`, **A book's page**).
 *
 * **It opens the app's own `Menu`**, as one of the files that
 * `components/isolation.test.ts` lets: a list of commands, each a title and a press
 * with nothing to fill in. One list of the kinds the book has no tab for fills both
 * `[...]` and **New entry**, so an empty book offers what it offers later.
 *
 * The tabs have the roles and the keys of the sheet's own (`components/tab-set.ts`,
 * `interaction/tab-keys.ts`) and classes of the editor's, since the sheet's are scoped to a
 * sheet.
 */

import { Menu, setIcon } from 'obsidian';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { bookName } from '../parse/compendium-edit';
import type { CompendiumKind } from '../types';
import { showMenuFrom } from '../ui/menu-under-button';
import { grouped, nounInSentence, pluralOf } from '../ui/noun-in-sentence';
import { onTabArrows } from '../interaction/tab-keys';
import { BookFacts, countSaid, kindSaid } from './compendium-book-facts';
import { importedOf } from './compendium-import-session';
import { BOOK_MORE, NEW_ENTRY, tabKey } from './compendium-open-book';
import { askMine, drawButton, drawTitle, focusKey, PageHost } from './compendium-page';

export interface BookHeadHost extends Pick<PageHost, 'app' | 'own' | 'startImport' | 'write'> {
	/** Show a tab of the open book, with focus on it. */
	toTab: (kind: string) => void;
}

/** What it is drawn from. */
export interface BookSays {
	opened: OpenSystem;
	facts: BookFacts;
	/** The kind of the open tab, or null where the book has no entry. */
	tab: CompendiumKind | null;
}

/** `New spell`. */
export const newSaid = ({ name }: CompendiumKind): string => `New ${nounInSentence(name)}`;

/** A lock, and the words it stands for. */
export function drawLocked(into: HTMLElement): void {
	const el = into.createSpan('sheetsmith-compendium-editor-locked');
	const icon = el.createSpan({ cls: 'sheetsmith-compendium-editor-line-icon', attr: { 'aria-hidden': 'true' } });
	setIcon(icon, 'lock');
	el.createSpan({ text: TEXT.readOnly });
}

/** Its name and what is under it, but for the tabs. `drawNew` puts the button of the open tab's kind among the others. */
export function drawBookHead(into: HTMLElement, host: BookHeadHost, { opened, facts }: BookSays, drawNew: (buttons: HTMLElement) => void): void {
	const { book } = facts;
	const { system } = opened;
	const own = host.own.has(system.id, book.id);
	const top = into.createDiv('sheetsmith-compendium-editor-over sheetsmith-compendium-editor-over-book');
	const text = top.createDiv('sheetsmith-compendium-editor-over-text');
	drawTitle(text, book.name).dataset.key = 'title';
	const imported = importedOf(opened).find((one) => one.book === book);
	const line = text.createDiv('sheetsmith-compendium-editor-book-line');
	if (!own) {
		drawLocked(line);
		line.appendText(' · ');
	}
	line.appendText([...(imported !== undefined && imported.key.file !== '' ? [`from ${imported.key.file}`] : []), countSaid(facts)].join(' · '));

	const buttons = top.createDiv('sheetsmith-compendium-editor-buttons');
	if (imported !== undefined) drawButton(buttons, TEXT.updateFromFile, () => host.startImport({ game: system.id, book: bookName(book) })).dataset.key = 'update';
	drawNew(buttons);
	const more = buttons.createEl('button', {
		cls: 'clickable-icon',
		attr: { type: 'button', 'aria-label': `More options for ${book.name}`, 'aria-haspopup': 'menu', 'data-key': BOOK_MORE },
	});
	setIcon(more, 'ellipsis');
	more.addEventListener('click', (event) => openMore(host, { opened, facts }, own, into, event, more));
}

function openMore(host: BookHeadHost, { opened, facts }: Pick<BookSays, 'opened' | 'facts'>, own: boolean, into: HTMLElement, event: MouseEvent, button: HTMLElement): void {
	const { system } = opened;
	const { book, without } = facts;
	const menu = new Menu();
	if (own && without.length > 0) {
		addNewOf(menu, host, without);
		menu.addSeparator();
	}
	const back = (): void => void focusKey(into, BOOK_MORE);
	menu.addItem((item) =>
		item
			.setTitle(TEXT.allowEditing)
			.setChecked(own)
			.onClick(() => {
				if (!own) {
					askMine(host, opened, book, back);
					return;
				}
				void host.own.takeBack(system.id, book.id);
				back();
			}),
	);
	showMenuFrom(menu, event, button);
}

/** A new entry of each kind the book has no tab for. */
function addNewOf(menu: Menu, host: BookHeadHost, kinds: readonly CompendiumKind[]): void {
	for (const kind of kinds) menu.addItem((item) => item.setTitle(newSaid(kind)).setIcon('plus').onClick(() => host.write(kind.id, '')));
}

/** The one button of an empty book: the kind's own in a game of one, and else a menu of them all. */
export function drawNewEntry(into: HTMLElement, host: BookHeadHost, { without }: BookFacts): void {
	const [only] = without;
	if (only !== undefined && without.length === 1) {
		drawButton(into, newSaid(only), () => host.write(only.id, ''), 'mod-cta').dataset.key = NEW_ENTRY;
		return;
	}
	const button = into.createEl('button', { cls: 'mod-cta', text: 'New entry', attr: { type: 'button', 'aria-haspopup': 'menu', 'data-key': NEW_ENTRY } });
	button.addEventListener('click', (event) => {
		const menu = new Menu();
		addNewOf(menu, host, without);
		showMenuFrom(menu, event, button);
	});
}

/** The tabs, and the panel under them that holds what the open one shows. */
export function drawTabs(into: HTMLElement, host: BookHeadHost, { facts: { book, held }, tab }: BookSays, id: string): HTMLElement {
	const strip = into.createDiv({ cls: 'sheetsmith-compendium-editor-tabs', attr: { role: 'tablist', 'aria-label': `Kinds in ${book.name}` } });
	const panel = `${id}-panel`;
	held.forEach(({ kind, count }, at) => {
		const open = kind.id === tab?.id;
		const button = drawButton(strip, '', () => host.toTab(kind.id), 'sheetsmith-compendium-editor-tab');
		button.id = `${id}-tab-${at}`;
		button.setAttribute('role', 'tab');
		button.setAttribute('aria-selected', String(open));
		button.setAttribute('aria-controls', panel);
		button.setAttribute('aria-label', kindSaid(kind, count));
		button.dataset.key = tabKey(kind.id);
		button.createSpan({ text: pluralOf(kind.name) });
		button.createSpan({ cls: 'sheetsmith-compendium-editor-count', text: grouped(count) });
		onTabArrows(button, at, held.length, (next) => {
			const to = held[next];
			if (to !== undefined) host.toTab(to.kind.id);
		});
	});
	const open = held.findIndex(({ kind }) => kind.id === tab?.id);
	return into.createDiv({ attr: { role: 'tabpanel', id: panel, 'aria-labelledby': `${id}-tab-${open}` } });
}
