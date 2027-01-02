/*
 * One entry to read: of a book that is not the user's, or of a file that cannot
 * be written (`docs/features/compendium-editor-layout.md`, **A read-only entry's page**).
 *
 * Nothing here writes. It offers the two ways on: a copy of the user's own, beside the
 * name, or letting the book be changed, in the menu after that. The folder the book's
 * files are in decides only which sentence **Details** says of it.
 *
 * **What a field is drawn as goes by its type and never by its text**, or it would move
 * from one entry to the next: long text under the rest, and each other one in a column.
 */

import { looksOwn } from '../compendium-own';
import { changeNotes, drawInertProse, drawSaid } from '../compendium-prose';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { CompendiumEntry, entryTitle, filesOf, kindIn, nameOnOneLine, replacementsOf, tieKey } from '../parse/compendium';
import { BookName, JsonObject } from '../parse/compendium-edit';
import { modifiersIn, valueOf } from '../parse/compendium-typed';
import type { Spelling } from '../parse/json-splice';
import { safeText } from '../parse/safe-text';
import { series } from '../parse/spelled';
import type { CompendiumKind } from '../types';
import { drawLocked } from './compendium-book-head';
import { EntryDetails } from './compendium-entry-details';
import { readModifierLines } from './compendium-modifier-line';
import { drawMore } from './compendium-more';
import { askMine, drawButton, drawTitle, focusKey, heldName, Page, PageHost, saidValue, Shown, WHOLE, yesOrNo } from './compendium-page';
import { drawBareHead } from './compendium-page-head';

export interface ReadEntry {
	tie: string;
	book: BookName;
	kind: string;
	raw: JsonObject;
	/** How its file spells its numbers. */
	spelled?: Spelling;
}

/** The user's own version of an entry, where they have one. */
export function versionOf(host: Pick<PageHost, 'own'>, { system }: OpenSystem, tie: string): CompendiumEntry | null {
	return (
		(system.replacedBy.get(tieKey(tie)) ?? []).find((one) => host.own.has(system.id, one.tie.slice(0, one.tie.indexOf('/')))) ?? null
	);
}

/** What finds `[...]` again. */
const MORE = 'entry-more';

export class EntryPage implements Page {
	private readonly title: HTMLElement;
	private readonly details: EntryDetails;
	readonly shown: Shown;

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		private readonly opened: OpenSystem,
		private readonly entry: ReadEntry,
		/** Why a book that may be changed is only to be read, or null where it may not. */
		problem: string | null,
		makeVersion: () => void,
	) {
		const { system } = opened;
		const { tie, book, raw } = entry;
		this.shown = { page: 'entry', tie };
		into.empty();
		into.addClass(WHOLE);
		const kind = kindIn(system, entry.kind);
		const called = kind?.name ?? entry.kind;
		drawBareHead(host, into).addClass('sheetsmith-compendium-editor-way-back');

		const over = into.createDiv('sheetsmith-compendium-editor-over sheetsmith-compendium-editor-over-entry');
		const name = nameOnOneLine(heldName(raw, tie));
		this.title = drawTitle(over, name);
		if (problem === null) this.drawWaysOn(over.createDiv('sheetsmith-compendium-editor-buttons'), name, makeVersion);
		const line = over.createDiv({ cls: 'sheetsmith-compendium-editor-book-line', text: `${called} · ${book.name}` });
		if (problem === null) {
			line.appendText(' · ');
			drawLocked(line);
		}

		if (problem !== null) into.createDiv({ cls: 'sheetsmith-compendium-editor-message', text: problem });
		const later = replacementsOf(system, tie);
		if (later.length > 0) into.createDiv({ cls: 'sheetsmith-compendium-editor-note', text: `Replaced by ${series(later.map(entryTitle))}` });

		const facts = into.createDiv('sheetsmith-compendium-editor-facts');
		this.drawShort(facts, kind);
		this.drawLong(facts, kind);

		this.details = new EntryDetails(into);
		this.details.say({ kind: called, book: book.name, tie, why: problem === null ? this.why : null });
	}

	/** Why it is not changed here, by the folder its book's files are in. */
	private get why(): string {
		const { opened: { system }, entry: { book } } = this;
		return looksOwn(filesOf(system, book.id).map(({ file }) => file))
			? `Allow editing if ${book.name} is your book. If it is not, your own copy of this entry is offered in its place when you pick.`
			: `${book.name} is not changed here, since a newer copy of it would replace what you wrote. Your own copy is offered in its place when you pick.`;
	}

	private drawWaysOn(into: HTMLElement, name: string, makeVersion: () => void): void {
		const { host, opened, entry } = this;
		const mine = versionOf(host, opened, entry.tie);
		const copy =
			mine === null
				? drawButton(into, TEXT.editACopy, makeVersion)
				: drawButton(into, 'Open my copy', () => host.show({ page: 'entry', tie: mine.tie }));
		copy.dataset.key = 'copy';
		drawMore(into, name, MORE, () => [
			{ words: TEXT.allowEditing, press: () => askMine(host, opened, entry.book, () => void focusKey(this.into, MORE)) },
		]);
	}

	/** Its text, numbers, lists and yes or no, side by side. */
	private drawShort(into: HTMLElement, kind: CompendiumKind | null): void {
		const said = (kind?.fields ?? []).flatMap((field) => {
			const { value } = valueOf(this.entry.raw, field);
			return field.type === 'prose' || value === undefined ? [] : [[field.name, typeof value === 'boolean' ? yesOrNo(value) : saidValue(value)] as const];
		});
		if (said.length === 0) return;
		const list = into.createEl('dl', 'sheetsmith-compendium-editor-short');
		for (const [name, value] of said) {
			const row = list.createDiv();
			row.createEl('dt', { text: name });
			row.createEl('dd', { text: value });
		}
	}

	/** Its long texts and its modifiers, one under another, each under its name. */
	private drawLong(into: HTMLElement, kind: CompendiumKind | null): void {
		const { host, entry: { raw } } = this;
		const prose = (kind?.fields ?? []).filter(({ type }) => type === 'prose');
		const under = (name: string, heard = false): HTMLElement => {
			const part = into.createDiv('sheetsmith-compendium-editor-text');
			part.createEl('h4', { text: name, ...(heard ? { cls: 'sheetsmith-sr-only' } : {}) });
			return part;
		};
		for (const field of prose) {
			const { value } = valueOf(raw, field);
			if (value === undefined) continue;
			// The kind's first is what the entry is, so its name is only heard.
			const part = under(field.name, field === prose[0]);
			const safe = safeText(String(value));
			drawSaid(part, changeNotes(safe.changes));
			void drawInertProse(host.app, safe, part.createDiv(), host.owner);
		}
		const modifiers = readModifierLines(modifiersIn(raw), this.opened.system);
		if (modifiers !== null) under('Modifiers').createDiv({ cls: 'sheetsmith-compendium-editor-by-line', text: modifiers });
	}

	/** Take over from the page of the same entry that it is drawn in the place of. */
	follow({ details }: EntryPage): void {
		this.details.follow(details);
	}

	focus(): void {
		this.title.focus();
	}

	destroy(): void {
		// The markdown it drew belongs to the view, and goes with it.
		this.into.removeClass(WHOLE);
	}
}
