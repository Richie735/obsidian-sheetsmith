/*
 * One entry to read: of a book that is not the user's, or of a file that cannot
 * be written (`docs/features/compendium-entry-editor.md`, **Q1**, **Q8**).
 *
 * Nothing here writes. It offers the two ways on: a version of the user's own,
 * or saying that the book is theirs. The one that is more often right leads, by
 * the folder the book's files are in, and the folder does nothing else.
 */

import { looksOwn, notMarkedSentence } from '../compendium-own';
import { changeNotes, drawInertProse, drawSaid } from '../compendium-prose';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { CompendiumEntry, entryTitle, filesOf, kindIn, nameOnOneLine, replacementsOf, tieKey } from '../parse/compendium';
import { BookName, JsonObject } from '../parse/compendium-edit';
import { modifiersIn, valueOf } from '../parse/compendium-typed';
import type { Spelling } from '../parse/json-splice';
import { safeText } from '../parse/safe-text';
import { series } from '../parse/spelled';
import { copyableName } from './copyable-name';
import { askMine, drawButton, drawTitle, heldName, Page, PageHost, saidModifiers, saidValue, Shown } from './compendium-page';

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

export class EntryPage implements Page {
	private readonly title: HTMLElement;
	readonly shown: Shown;

	constructor(
		host: PageHost,
		into: HTMLElement,
		opened: OpenSystem,
		entry: ReadEntry,
		/** Why a book that is the user's is only to be read, or null where it is not theirs. */
		problem: string | null,
		makeVersion: () => void,
	) {
		const { system } = opened;
		const { tie, book, raw } = entry;
		this.shown = { page: 'entry', tie };
		into.empty();
		const kind = kindIn(system, entry.kind);
		this.title = drawTitle(into, nameOnOneLine(heldName(raw, tie)));

		const message = into.createDiv('sheetsmith-compendium-editor-message');
		message.createDiv({ text: problem ?? notMarkedSentence(book.name) });
		if (problem === null) {
			const buttons = message.createDiv('sheetsmith-compendium-editor-buttons');
			const mine = versionOf(host, opened, tie);
			const version = (): HTMLButtonElement =>
				mine === null
					? drawButton(buttons, TEXT.makeMyVersion, makeVersion)
					: drawButton(buttons, 'Open my version', () => host.show({ page: 'entry', tie: mine.tie }));
			const mark = (): HTMLButtonElement =>
				drawButton(buttons, TEXT.thisBookIsMine, () => askMine(host, opened, book));
			const files = filesOf(system, book.id).map(({ file }) => file);
			const [first] = looksOwn(files) ? [mark(), version()] : [version(), mark()];
			first?.addClass('mod-cta');
		}

		const about = into.createDiv('sheetsmith-compendium-editor-about');
		copyableName(about.createDiv({ text: `${kind?.name ?? entry.kind} in ${book.name}, as ` }), tie);
		const later = replacementsOf(system, tie);
		if (later.length > 0) about.createDiv({ text: `Replaced by ${series(later.map(entryTitle))}` });

		const facts = into.createEl('dl', 'sheetsmith-compendium-editor-facts');
		const fact = (label: string): HTMLElement => {
			const row = facts.createDiv();
			row.createEl('dt', { text: label });
			return row.createEl('dd');
		};
		for (const field of kind?.fields ?? []) {
			const { value } = valueOf(raw, field);
			if (value === undefined) continue;
			if (field.type === 'prose') {
				const safe = safeText(String(value));
				const held = fact(field.name);
				drawSaid(held, changeNotes(safe.changes));
				void drawInertProse(host.app, safe, held.createDiv(), host.owner);
				continue;
			}
			fact(field.name).setText(saidValue(value));
		}
		const modifiers = saidModifiers(modifiersIn(raw));
		if (modifiers !== null) fact('Modifiers').setText(modifiers);
	}

	focus(): void {
		this.title.focus();
	}

	destroy(): void {
		// The markdown it drew belongs to the view, and goes with it.
	}
}
