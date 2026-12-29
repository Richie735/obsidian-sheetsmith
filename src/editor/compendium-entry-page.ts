/*
 * One entry to read: of a book that is not the user's, or of a file that cannot
 * be written (`docs/features/compendium-entry-editor.md`, **Q1**, **Q8**).
 *
 * Nothing here writes. It offers the two ways on: a copy of the user's own, or
 * letting the book be changed. The one that is more often right leads and is what
 * the sentence is about, by the folder the book's files are in, and the folder does
 * nothing else.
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
import { copyableName } from './copyable-name';
import { askMine, heldName, Page, PageHost, saidModifiers, saidValue, Shown } from './compendium-page';
import { drawPageHead } from './compendium-page-head';
import { drawReadOnly, ReadOnlyWay } from './compendium-read-only';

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
		/** Why a book that may be changed is only to be read, or null where it may not. */
		problem: string | null,
		makeVersion: () => void,
	) {
		const { system } = opened;
		const { tie, book, raw } = entry;
		this.shown = { page: 'entry', tie };
		into.empty();
		const kind = kindIn(system, entry.kind);
		this.title = drawPageHead(host, into, nameOnOneLine(heldName(raw, tie))).title;

		if (problem !== null) into.createDiv({ cls: 'sheetsmith-compendium-editor-message', text: problem });
		else {
			const mine = versionOf(host, opened, tie);
			const copy: ReadOnlyWay =
				mine === null
					? { words: TEXT.editACopy, key: 'copy', press: makeVersion }
					: { words: 'Open my copy', key: 'copy', press: () => host.show({ page: 'entry', tie: mine.tie }) };
			const allow: ReadOnlyWay = { words: TEXT.allowEditing, key: 'allow', press: () => askMine(host, opened, book) };
			const homebrew = looksOwn(filesOf(system, book.id).map(({ file }) => file));
			const [first, second] = homebrew ? [allow, copy] : [copy, allow];
			drawReadOnly(
				into,
				homebrew
					? `Allow editing if ${book.name} is your book. If it is not, your own copy of this entry is offered in its place when you pick.`
					: `${book.name} is not changed here, since a newer copy of it would replace what you wrote. Your own copy is offered in its place when you pick.`,
				[{ ...first, leads: true }, second],
			);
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
