/*
 * One entry of a book that is the user's, as a form
 * (`docs/features/compendium-entry-editor.md`, **The editor**, **Q5** to **Q10**).
 *
 * **It holds what was typed and nothing else**, as a draft: what the entry said
 * when typing began, and the parts typed since. Every key stroke goes to the
 * store, which keeps it on the device, so closing this at any moment loses
 * nothing and asks nothing.
 *
 * **The file may change under it.** With nothing typed the form follows. With
 * something typed it goes on being the user's: a change to another part is taken
 * in, and one to the same entry is asked about here, never in a window over what
 * was typed. The boxes are drawn again only where what they show is no longer so,
 * since redrawing one takes the caret and the undo out from under whoever types.
 *
 * **It may be closed before what it asked for is over**: a save or a delete on its
 * way, or an Undo pressed late. Another form may be open on the same entry by
 * then. So whatever comes after a wait reads what the store and the file hold at
 * that moment (`latest`, `compendium-held.ts`), and never what this one held when
 * it asked. A failure is then said in a notice.
 */

import { Component, debounce, Notice } from 'obsidian';
import { DeletedEntry, EntryDraft, entryTag, isSaved, newTag } from '../compendium-drafts';
import { notMarkedSentence } from '../compendium-own';
import { drawInertProse } from '../compendium-prose';
import { SaveOutcome } from '../compendium-writer';
import type { OpenSystem } from '../compendiums';
import { EntryPlace, entryTitle, kindGone, kindIn, leftOut, leftOutIn, nameOnOneLine, parseTie, tieKey } from '../parse/compendium';
import { ENTRY_KEYS, isJsonObject, JsonObject } from '../parse/compendium-edit';
import { gameNames } from '../parse/compendium-modifier';
import {
	canWrite,
	comparedFields,
	differenceOf,
	emptyValue,
	EntryDifference,
	EntryHeld,
	EntryPart,
	isUntouched,
	modifierJson,
	modifiersIn,
	rawField,
	sameModifiers,
	settled,
	showsStill,
	TypedEntry,
	typedFrom,
	TypedValue,
	untouchedModifiers,
	valueOf,
	withPartBack,
	withTyped,
} from '../parse/compendium-typed';
import { sameJson } from '../parse/json-splice';
import { series } from '../parse/spelled';
import { CompendiumKind, KindField } from '../types';
import { nounInSentence } from '../ui/noun-in-sentence';
import { offerUndo } from '../ui/undo-notice';
import { TEXT } from '../en';
import { copyableName } from './copyable-name';
import { FormField, LineContent } from './compendium-form-field';
import { BREAK_SAID, drawMenu, ModifierForm } from './compendium-modifier-form';
import { dropSaid, hasMoved, heldNow } from './compendium-held';
import { askMine, drawButton, drawTitle, heldName, Page, PageHost, saidModifiers, saidValue, Shown } from './compendium-page';
import { drawListBox, drawTextBox, holdsBreak } from './compendium-text-field';

/** What the vault and the settings say of an entry, each time either changes. */
export interface EntryStanding {
	opened: OpenSystem;
	/** Where it is, or null where it is nowhere: new, gone, or its file cannot be read. */
	place: EntryPlace | null;
	/** Why its file cannot be written. */
	problem: string | null;
}

/** What is asked before a save or a delete goes on. */
type Question =
	| { ask: 'changed'; file: string; now: JsonObject; differs: EntryDifference }
	| { ask: 'delete'; file: string; now: JsonObject }
	| { ask: 'gone'; file: string };

interface Refusal {
	/** What did not happen. Absent where nothing was asked for. */
	what?: 'saved' | 'deleted';
	/** The whole of it: that nothing was saved, why, and the fix. */
	said: string;
	then?: 'mark' | 'again';
}

/** What each type is, in a sentence. */
const TYPE_SAID: Readonly<Record<KindField['type'], string>> = {
	text: 'text',
	number: 'a number',
	toggle: 'yes or no',
	list: 'a list of texts',
	prose: 'text',
};

let drawn = 0;

export class EntryForm implements Page {
	private readonly id = `sheetsmith-compendium-form-${++drawn}`;
	private question: Question | null = null;
	/** Why the last save or delete went nowhere. */
	private refusal: Refusal | null = null;
	/** Why no save can go anywhere as things are: the reason alone, since there may be nothing to save. */
	private standing: Refusal | null = null;
	/** Why the device does not have what is typed, as it was last said. */
	private lost: string | null = null;
	/** What was read of the file may be older than what is held, so it settles nothing until it is read again. */
	private behind = false;
	private closed = false;

	private head!: HTMLElement;
	private title!: HTMLElement;
	private state!: HTMLElement;
	private messages!: HTMLElement;
	private deleteFoot: HTMLElement | null = null;
	private about!: HTMLElement;
	private discardButton!: HTMLButtonElement;
	private saveButton!: HTMLButtonElement;
	private name: FormField | null = null;
	private book: FormField | null = null;
	private readonly fields = new Map<string, FormField>();
	private modifiersField: FormField | null = null;
	private modifierForm: ModifierForm | null = null;
	private leftover!: HTMLElement;
	/** Every field's check, in the form's order. Each marks what is wrong and answers it. */
	private checks: (() => FormField | null)[] = [];
	private previews = new Map<string, Component>();
	private readonly unlisten: () => void;

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		private draft: EntryDraft,
		private now: EntryStanding,
	) {
		this.unlisten = host.drafts.onChange((tag, by) => {
			if (tag !== this.draft.tag) return;
			if (by === host.drafts) this.paintState();
			else if (by !== this) this.takeOver();
		});
		this.settle(true);
		this.draw();
	}

	get shown(): Shown {
		const { tag, id, book } = this.draft;
		return id === null ? { page: 'draft', tag } : { page: 'entry', tie: `${book.id}/${id}` };
	}

	get tag(): string {
		return this.draft.tag;
	}

	/** Whether there is anything to lose here. */
	get untouched(): boolean {
		return isUntouched(this.draft.typed);
	}

	/** What the entry said when it was last in step with its file, and where that was. */
	get held(): EntryDraft {
		return this.draft;
	}

	focus(): void {
		this.title.focus();
	}

	destroy(): void {
		this.closed = true;
		this.unlisten();
		this.closePreviews();
	}

	/** What is typed in this entry now, by whichever form is on it. */
	private get latest(): EntryDraft {
		return this.host.drafts.get(this.draft.tag) ?? { ...this.draft, typed: {} };
	}

	/** Whether this entry is being written, by this form or by another on it. */
	private get writing(): boolean {
		return this.host.drafts.isWriting(this.draft.tag);
	}

	/** Another form typed in this entry, saved it or dropped it, or what it was writing is over. */
	private takeOver(): void {
		const { drafts } = this.host;
		const before = this.draft;
		const became = drafts.get(before.tag) === null ? drafts.becameOf(before.tag) : null;
		this.draft = became === null ? this.latest : (drafts.get(became.tag) ?? became);
		if (became !== null || !sameJson(before.base, this.draft.base)) {
			// It is in its file now, which this has yet to read: what is asked comes of that.
			this.question = null;
			this.refusal = null;
			this.behind = true;
			this.draw();
			this.host.moved(this.shown);
			return;
		}
		if (!sameJson({ ...before, pending: null }, { ...this.draft, pending: null })) {
			this.settle(true);
			this.draw();
		}
		this.catchUp();
	}

	/** Read the file again where what was read of it is old, which `refresh` ends. */
	private catchUp(): void {
		if (this.behind && !this.closed && !this.writing) this.host.moved(this.shown);
	}

	/** Something under the compendium folder changed, or a mark did. */
	refresh(now: EntryStanding): void {
		if (this.writing) {
			this.behind = true;
			return;
		}
		this.behind = false;
		const before = this.now;
		this.now = now;
		const asked = this.question;
		const moved = this.settle(false);
		const { kind } = this;
		const was = kindIn(before.opened.system, this.draft.kind);
		const redraw = moved || !sameJson(kind, was) || !sameJson(before.opened.system.books, now.opened.system.books);
		if (redraw) this.draw();
		else this.paint();
		if (this.question !== null && asked === null) this.host.say(this.questionSaid(this.question));
	}

	private get kind(): CompendiumKind | null {
		return kindIn(this.now.opened.system, this.draft.kind);
	}

	private get entryName(): string {
		const { name } = this.draft.base;
		return typeof name === 'string' && name.trim() !== '' ? nameOnOneLine(name) : 'This entry';
	}

	/**
	 * Bring what is held in step with the file, or work out what has to be asked.
	 * Answers whether a box shows something that is no longer so.
	 */
	private settle(first: boolean): boolean {
		const { host, draft } = this;
		const { opened, place, problem } = this.now;
		const { kind } = this;
		this.standing = null;
		if (draft.newBook !== true && !host.own.has(opened.system.id, draft.book.id)) {
			this.standing = { said: notMarkedSentence(draft.book.name), then: 'mark' };
		} else if (problem !== null) this.standing = { said: problem };
		else if (kind === null) this.standing = { said: kindGone(opened.system, draft.kind) };
		// The file is about to say something else, or does already, so what was read of it settles nothing.
		if (draft.id === null || this.writing || this.behind) return false;
		if (place === null) {
			const out = leftOutIn(opened.system, draft.book.id, draft.id);
			if (out !== null) this.standing ??= { said: leftOut(out, draft.id) };
			const gone = problem === null && kind !== null && out === null;
			this.question = gone && !this.untouched ? { ask: 'gone', file: draft.file ?? draft.book.name } : null;
			return false;
		}
		const raw = place.raw;
		if (!this.untouched && isSaved(draft, opened.system)) {
			host.drafts.drop(draft.tag, this);
			this.draft = { ...draft, base: raw, file: place.file, typed: {} };
			this.question = null;
			return true;
		}
		const differs = differenceOf(draft.base, raw, comparedFields(kind, draft.typed));
		if (differs !== null && !this.untouched) {
			this.question = { ask: 'changed', file: place.file, now: raw, differs };
			return false;
		}
		this.question = null;
		this.draft = { ...draft, base: raw, file: place.file, kind: differs?.kind === true ? String(raw.kind) : draft.kind };
		return differs !== null && !first;
	}

	/**
	 * One part was typed. What the entry says already takes the part back to
	 * untouched, but only while the file says it too. Where that says something else,
	 * is about to, or has the entry no more, the old text is a change like any other.
	 */
	private type(part: TypedEntry): void {
		const all = { ...this.draft.typed, ...part };
		const changed = this.question === null || this.question.ask === 'gone' ? null : this.question.now;
		if (changed !== null && !this.writing && isUntouched(settled(all, changed))) {
			// The file came to say all of it, so there is nothing left to ask.
			this.useNow(changed);
			return;
		}
		const typed = this.writing || changed !== null || this.question?.ask === 'gone' ? all : settled(all, this.draft.base);
		this.draft = { ...this.draft, typed };
		this.host.drafts.keep(this.draft, this);
		this.refusal = null;
		this.paint();
	}

	private typeField(id: string, value: TypedValue): void {
		this.type({ fields: { ...this.draft.typed.fields, [id]: value } });
	}

	/* --- Drawing ---------------------------------------------------------- */

	/** Draw all of it again, with whoever was typing still where they were. */
	private draw(): void {
		const { into } = this;
		const active = into.ownerDocument.activeElement as HTMLElement | null;
		const had = active !== null && into.contains(active) ? active : null;
		const field = had?.closest<HTMLElement>('[data-field]') ?? null;
		const key = field?.dataset.field ?? null;
		// Which of its kind in the field, since a list may have a box for each item.
		const at = had === null || field === null ? 0 : Array.from(field.querySelectorAll(had.tagName)).indexOf(had);
		const caret = had !== null && had.instanceOf(HTMLTextAreaElement) ? had.selectionStart : null;
		const onSave = had !== null && had === this.saveButton;

		this.closePreviews();
		into.empty();
		this.fields.clear();
		this.checks = [];
		this.name = this.book = this.modifiersField = null;
		this.modifierForm = null;
		const { kind } = this;

		const head = into.createDiv('sheetsmith-compendium-editor-head');
		this.head = head;
		const heading = head.createDiv('sheetsmith-compendium-editor-heading');
		this.title = drawTitle(heading, '');
		this.state = heading.createDiv('sheetsmith-compendium-editor-state');
		const actions = head.createDiv('sheetsmith-compendium-editor-actions');
		this.discardButton = drawButton(actions, 'Discard', () => this.discard());
		this.saveButton = drawButton(actions, 'Save', () => void this.save(), 'mod-cta');
		this.messages = into.createDiv('sheetsmith-compendium-editor-messages');

		this.drawName(kind);
		if (this.draft.id === null) this.drawBook();
		this.about = into.createDiv('sheetsmith-compendium-editor-about');
		for (const field of kind?.fields ?? []) this.drawField(field);
		this.drawModifiers();
		this.leftover = into.createDiv('sheetsmith-compendium-editor-note');
		if (this.draft.id !== null) this.drawDelete();
		this.paint();
		this.host.sticks(head);

		if (had === null) return;
		if (onSave) this.saveButton.focus();
		else {
			const now = key === null ? null : into.querySelector<HTMLElement>(`[data-field="${CSS.escape(key)}"]`);
			const again = now?.querySelectorAll<HTMLElement>(had.tagName)[at] ?? now?.querySelector<HTMLElement>('textarea, select');
			(again ?? this.title).focus();
			if (caret !== null && again?.instanceOf(HTMLTextAreaElement) === true) again.setSelectionRange(caret, caret);
		}
	}

	private drawName(kind: CompendiumKind | null): void {
		const field = new FormField(this.into, 'Name', 'name');
		this.name = field;
		const { base, typed } = this.draft;
		const { el, set } = drawTextBox(field.body, typed.name ?? (typeof base.name === 'string' ? base.name : ''), (name) => {
			field.fail(null);
			this.type({ name });
		});
		field.attach(el);
		this.checks.push(() => {
			const name = this.draft.typed.name ?? (typeof base.name === 'string' ? base.name : '');
			if (name.trim() === '') field.fail(`Give the ${kind === null ? 'entry' : nounInSentence(kind.name)} a name.`);
			else if (this.draft.typed.name !== undefined && holdsBreak(name.trim())) field.fail('Put the name on one line.');
			return field.failed ? field : null;
		});
		this.oneLine = () => {
			const name = nameOnOneLine(el.value);
			set(name);
			field.fail(null);
			this.type({ name });
			field.focus();
		};
	}

	private oneLine: () => void = () => undefined;

	/** Which book a new entry goes into, and the file it will be in. */
	private drawBook(): void {
		const { system } = this.now.opened;
		const mine = system.books.filter(({ id }) => this.host.own.has(system.id, id));
		const field = new FormField(this.into, 'Book', 'book');
		const making = this.draft.newBook === true;
		const options: [string, string][] = [
			...mine.map(({ id, name }): [string, string] => [tieKey(id), name]),
			...(!making && !mine.some(({ id }) => tieKey(id) === tieKey(this.draft.book.id))
				? [[tieKey(this.draft.book.id), this.draft.book.name] as [string, string]]
				: []),
			['', 'New book…'],
		];
		drawMenu(field, options, making ? '' : tieKey(this.draft.book.id), (chosen) => {
			const book = mine.find(({ id }) => tieKey(id) === chosen);
			const { newBook: _, ...rest } = this.draft;
			this.draft = book === undefined
				? { ...rest, newBook: true, book: this.host.writer.newBook(this.now.opened, 'Homebrew') }
				: { ...rest, book };
			this.keepBook();
			this.draw();
		});
		this.book = field;
		if (!making) return;
		const naming = new FormField(this.into, 'Name of the new book', 'book-name');
		this.book = naming;
		const { el } = drawTextBox(naming.body, this.draft.book.name, (name) => {
			naming.fail(null);
			this.draft = { ...this.draft, book: this.host.writer.newBook(this.now.opened, name) };
			this.keepBook();
			this.paint();
		});
		naming.attach(el);
		this.checks.push(() => {
			const { name } = this.draft.book;
			if (name.trim() === '') naming.fail('Give the book a name.');
			else if (holdsBreak(name.trim())) naming.fail('Put the name on one line.');
			return naming.failed ? naming : null;
		});
	}

	/** A book alone is not worth keeping: the draft is stored only once something is typed. */
	private keepBook(): void {
		if (!this.untouched) this.host.drafts.keep(this.draft, this);
	}

	private drawField(field: KindField): void {
		const made = new FormField(this.into, field.name, `field-${field.id}`);
		this.fields.set(field.id, made);
		const { typed, base } = this.draft;
		const read = valueOf(base, field);
		const held = typed.fields?.[field.id];
		const value =
			held !== undefined && held.type === field.type
				? held
				: read.value === undefined
					? emptyValue(field.type)
					: typedFrom(field.type, read.value);
		const type = (next: TypedValue): void => {
			made.fail(null);
			this.typeField(field.id, next);
		};
		const text = (part: { type: 'text' | 'prose' | 'number'; value: string }, lines = false): HTMLTextAreaElement => {
			const paint = (said: string): void => {
				if (!lines) made.say('break', holdsBreak(said) ? BREAK_SAID : null);
			};
			const { el } = drawTextBox(made.body, part.value, (now) => {
				paint(now);
				type({ ...part, value: now });
			}, { lines });
			made.attach(el);
			paint(part.value);
			return el;
		};
		switch (value.type) {
			case 'text':
				text(value);
				return;
			case 'prose':
				text(value, true);
				made.el.addClass('sheetsmith-compendium-editor-long');
				this.drawPreview(made, field);
				return;
			case 'number': {
				const box = text(value);
				// Not a number pad: a phone's has no minus, and a value may be negative.
				box.setAttribute('inputmode', 'text');
				const check = (): FormField | null => {
					const now = this.draft.typed.fields?.[field.id];
					if (now !== undefined && !canWrite(now)) made.fail(`${field.name} is a number, such as 2 or 1.5. Correct it, or leave it empty.`);
					return made.failed ? made : null;
				};
				box.addEventListener('blur', check);
				this.checks.push(check);
				return;
			}
			case 'toggle':
				drawMenu(
					made,
					[['', 'Not set'], ['yes', 'Yes'], ['no', 'No']],
					value.value === null ? '' : value.value ? 'yes' : 'no',
					(chosen) => type({ type: 'toggle', value: chosen === '' ? null : chosen === 'yes' }),
				);
				return;
			case 'list': {
				const { el, boxed } = drawListBox(made.body, value.value, field.name, (items) => type({ type: 'list', value: items }));
				made.attach(el);
				made.say('break', boxed ? 'An item here holds a line break, so each item has a box of its own.' : null);
				if (!boxed) made.say('hint', 'One a line.');
			}
		}
	}

	/** Long text as a sheet draws it, under its box, following what is typed. */
	private drawPreview(made: FormField, field: KindField): void {
		const { host } = this;
		const shown = made.el.createDiv({ cls: 'sheetsmith-compendium-editor-preview', attr: { hidden: '' } });
		const render = (): void => {
			this.previews.get(field.id)?.unload();
			const owner = new Component();
			owner.load();
			this.previews.set(field.id, owner);
			shown.empty();
			const now = this.current(field);
			void drawInertProse(host.app, typeof now === 'string' ? now : '', shown.createDiv(), owner);
		};
		const later = debounce(render, 300, true);
		const button = made.beside('Preview', () => {
			shown.hidden = !shown.hidden;
			button.setAttribute('aria-pressed', String(!shown.hidden));
			if (!shown.hidden) render();
		});
		button.setAttribute('aria-pressed', 'false');
		button.setAttribute('aria-label', `Preview ${field.name}`);
		made.body.addEventListener('input', () => {
			if (!shown.hidden) later();
		});
	}

	private closePreviews(): void {
		for (const owner of this.previews.values()) owner.unload();
		this.previews.clear();
	}

	private drawModifiers(): void {
		const { opened } = this.now;
		const { draft } = this;
		const section = this.into.createDiv('sheetsmith-compendium-editor-section');
		section.createEl('h4', { text: 'Modifiers' });
		const { modifiers } = draft.base;
		if (modifiers !== undefined && !Array.isArray(modifiers)) {
			section.createEl('p', {
				cls: 'sheetsmith-compendium-editor-note',
				text: 'The file holds "modifiers" that is not a list, so none are shown. Make it a list in a text editor.',
			});
			return;
		}
		this.modifierForm = new ModifierForm(section, {
			app: this.host.app,
			game: opened.system.name,
			names: gameNames(opened.system, draft.id === null ? null : `${draft.book.id}/${draft.id}`),
			modifiers: draft.typed.modifiers ?? untouchedModifiers(draft.base),
			onModifiers: (now) => this.type({ modifiers: now }),
			onRemoved: (said, before) =>
				this.offerBack(said, 'modifiers', 'The modifiers were', { ...this.draft, typed: { ...this.draft.typed, modifiers: before } }),
		});
		this.checks.push(() => this.modifierForm?.check() ?? null);
		// What is said of all of them at once, under the last.
		const said = new FormField(section, 'Modifiers', 'modifiers');
		said.el.addClass('sheetsmith-compendium-editor-unlabeled');
		said.instead = () => this.modifierForm?.focus();
		this.modifiersField = said;
	}

	private drawDelete(): void {
		const foot = this.into.createDiv('sheetsmith-compendium-editor-delete');
		this.deleteFoot = foot;
		drawButton(foot, 'Delete', () => void this.remove(), 'mod-warning');
		foot.createSpan();
	}

	/* --- What is said, repainted without touching a box -------------------- */

	private paint(): void {
		this.paintState();
		this.paintMessages();
		this.paintDelete();
		this.paintName();
		this.paintBook();
		this.paintAbout();
		this.paintNotes();
		this.paintLeftover();
	}

	private paintDelete(): void {
		const { deleteFoot: foot } = this;
		if (foot === null) return;
		// Gone from its file, so there is nothing left to delete.
		foot.toggleAttribute('hidden', this.question?.ask === 'gone');
		const original = this.original();
		const alone = original?.entry != null && this.otherVersions(original.tie).length === 0;
		foot.querySelector('span')?.setText(
			`Characters who picked it keep it.${alone && original?.entry != null ? ` ${entryTitle(original.entry)} is offered again.` : ''}`,
		);
	}

	/** Every other entry replacing the same one. */
	private otherVersions(tie: string): readonly { tie: string; name: string; book: string }[] {
		const { draft } = this;
		const self = draft.id === null ? null : tieKey(`${draft.book.id}/${draft.id}`);
		return (this.now.opened.system.replacedBy.get(tieKey(tie)) ?? []).filter((other) => tieKey(other.tie) !== self);
	}

	private get kindNoun(): string {
		return nounInSentence(this.kind?.name ?? 'entry');
	}

	private paintState(): void {
		const { draft } = this;
		const name = nameOnOneLine(draft.typed.name ?? (typeof draft.base.name === 'string' ? draft.base.name : ''));
		this.title.setText(name === '' ? (draft.id === null ? `New ${this.kindNoun}` : 'No name') : name);
		const lost = this.host.drafts.problemOf(draft.tag);
		const fresh = draft.id === null;
		const asks = this.asks();
		this.state.setText(
			lost ?? asks ?? (!this.untouched
				? 'Not saved, kept on this device'
				: fresh
					? 'Not saved yet'
					: `Saved in ${draft.file ?? draft.book.name}`),
		);
		this.state.toggleClass('sheetsmith-compendium-editor-warns', lost !== null || asks !== null);
		// Once, and not at every key typed after it.
		if (lost !== null && lost !== this.lost) this.host.say(lost);
		this.lost = lost;
		this.discardButton.hidden = !fresh && this.untouched;
	}

	/** What waits above the form, for the head to say: it stays in view, and that may not be. */
	private asks(): string | null {
		const { question } = this;
		if (question !== null) return `Not ${question.ask === 'delete' ? 'deleted' : 'saved'}, a question needs your answer`;
		const what = this.refusal?.what ?? (this.standing !== null && !this.untouched ? 'saved' : null);
		return what === null ? null : `Not ${what}, the reason is at the top of the form`;
	}

	/**
	 * Bring what a press was answered with to whoever pressed. It is above the form,
	 * which may be scrolled far down. **Focus is what says it**, and not the live
	 * region too, or a screen reader reads one sentence twice. Where the form is
	 * closed a notice does, and the region.
	 */
	private answer(sentence: string): void {
		if (this.closed) {
			new Notice(sentence);
			this.host.say(sentence);
			return;
		}
		this.paint();
		// What it said before is not said here, and would be read as if it were.
		this.host.say('');
		// The head may be a line taller now, and the answer is brought clear of it.
		this.host.sticks(this.head);
		const answer = this.messages.querySelector<HTMLElement>('.sheetsmith-compendium-editor-message');
		answer?.focus({ preventScroll: true });
		answer?.scrollIntoView({ block: 'nearest' });
	}

	private questionSaid(question: Question): string {
		return question.ask === 'gone'
			? `${this.entryName} is no longer in ${question.file}.`
			: `${this.entryName} changed in ${question.file} since you opened it.`;
	}

	private paintMessages(): void {
		const { messages, question } = this;
		const had = messages.contains(messages.ownerDocument.activeElement);
		messages.empty();
		const box = (said: string, buttons: readonly (readonly [string, () => void])[]): void => {
			// A group named by what it says, since focus on it is what reads that out.
			const id = `${this.id}-message-${messages.childElementCount}`;
			const el = messages.createDiv({
				cls: 'sheetsmith-compendium-editor-message',
				attr: { tabindex: '-1', role: 'group', 'aria-labelledby': id },
			});
			el.createDiv({ text: said, attr: { id } });
			if (buttons.length === 0) return;
			const row = el.createDiv('sheetsmith-compendium-editor-buttons');
			for (const [words, press] of buttons) drawButton(row, words, press);
		};
		if (question?.ask === 'changed') {
			box(this.questionSaid(question), [
				['Save my changes', () => this.saveOver(question.now)],
				['Discard my changes', () => this.discardOnto(question.now)],
			]);
		} else if (question?.ask === 'delete') {
			box(this.questionSaid(question), [
				['Delete it anyway', () => {
					this.draft = { ...this.draft, base: question.now };
					void this.remove();
				}],
				['Keep it', () => {
					this.question = null;
					this.settle(false);
					this.draw();
				}],
			]);
		} else if (question?.ask === 'gone') {
			box(this.questionSaid(question), [
				['Save it again', () => void this.save(true)],
				['Discard', () => this.discard()],
			]);
		}
		const { standing } = this;
		const refusal =
			this.refusal ??
			(standing === null || (this.untouched && this.draft.id !== null) ? standing : { ...standing, said: `Not saved. ${standing.said}` });
		if (refusal !== null) {
			box(refusal.said, [
				...(refusal.then === 'mark' ? [[TEXT.thisBookIsMine, () => askMine(this.host, this.now.opened, this.draft.book)] as const] : []),
				...(refusal.then === 'again' ? [['Try again', () => void this.save()] as const] : []),
			]);
		}
		if (had) (messages.querySelector<HTMLElement>('.sheetsmith-compendium-editor-message') ?? this.title).focus();
	}

	private paintName(): void {
		const { name: field, draft } = this;
		if (field === null) return;
		const name = draft.typed.name ?? (typeof draft.base.name === 'string' ? draft.base.name : '');
		const one = nameOnOneLine(name);
		field.say(
			'break',
			holdsBreak(name.trim())
				? { text: `A name is one line. It is read as "${one}".`, button: { text: 'Put it on one line', press: () => this.oneLine() } }
				: null,
		);
		const { system } = this.now.opened;
		const self = draft.id === null ? null : tieKey(`${draft.book.id}/${draft.id}`);
		const twin = system.entries.some(
			({ tie, name: other, kind }) =>
				tieKey(tie) !== self &&
				tieKey(tie.slice(0, tie.indexOf('/'))) === tieKey(draft.book.id) &&
				tieKey(kind) === tieKey(draft.kind) &&
				one !== '' &&
				other.toLowerCase() === one.toLowerCase(),
		);
		field.say('hint', twin && draft.newBook !== true ? `${draft.book.name} already has a ${this.kindNoun} called ${one}.` : null);
		const { question } = this;
		field.say(
			'now',
			question?.ask === 'changed' && question.differs.name
				? unlessTyped({ text: `The file now says ${heldName(question.now, 'nothing')}` }, draft.typed.name)
				: null,
		);
	}

	private paintBook(): void {
		const { book: field, draft } = this;
		if (field === null) return;
		const { opened } = this.now;
		if (draft.newBook !== true) {
			field.say('hint', `Will be saved in ${this.host.writer.fileFor(opened, draft.book, draft.kind)}`);
			return;
		}
		const { name } = draft.book;
		const book = this.host.writer.newBook(opened, name);
		const taken = opened.system.books.find((one) => one.name.toLowerCase() === name.trim().toLowerCase());
		const file = this.host.writer.fileFor(opened, book, draft.kind);
		field.say(
			'hint',
			`${taken === undefined ? '' : `${opened.system.name} already has a book called ${taken.name}. This one is saved as ${book.id}. `}Will be saved in ${file}`,
		);
	}

	/** The entry this one replaces, as things stand. */
	private original(): { tie: string; place: EntryPlace | null; entry: ReturnType<typeof entryOf> } | null {
		const { base, typed } = this.draft;
		const tie = typeof base.replaces === 'string' && typed.stopReplacing !== true ? parseTie(base.replaces) : null;
		if (tie === null) return null;
		const { system } = this.now.opened;
		return { tie, place: system.places.get(tieKey(tie)) ?? null, entry: entryOf(this.now.opened, tie) };
	}

	/** What it is, what its id is, what it replaces, and what it holds that no field shows. */
	private paintAbout(): void {
		const { about, draft, kind } = this;
		const { system } = this.now.opened;
		const had = about.contains(about.ownerDocument.activeElement);
		about.empty();
		const line = (text: string): HTMLElement => about.createDiv({ text });
		if (draft.id !== null) {
			copyableName(line(`${kind?.name ?? draft.kind} in ${draft.book.name}, as `), `${draft.book.id}/${draft.id}`);
		}
		if (draft.typed.stopReplacing === true) line(`Once saved, it no longer replaces ${String(draft.base.replaces)}.`);
		const original = this.original();
		if (original !== null) {
			const { tie, entry } = original;
			const [bookId = ''] = tie.split('/');
			const book = system.books.find(({ id }) => tieKey(id) === tieKey(bookId));
			if (entry !== null) {
				line(`Replaces ${entryTitle(entry)}`);
				for (const other of this.otherVersions(tie)) line(`${entryTitle(other)} also replaces ${entryTitle(entry)}.`);
			} else if (book !== undefined) {
				const gone = line(`${tie} is not in ${book.name} any more. `);
				drawButton(gone, 'Stop replacing it', () => {
					const before = this.draft;
					this.type({ stopReplacing: true });
					this.offerBack(`It no longer replaces ${tie}.`, 'replaces', 'What it replaces was', before);
				});
			}
		}
		const { fields } = draft.base;
		const known = new Set(kind?.fields.map(({ id }) => id));
		const more = [
			...(isJsonObject(fields) ? Object.keys(fields).filter((id) => !known.has(id)) : []),
			...Object.keys(draft.base).filter((key) => !ENTRY_KEYS.includes(key)),
		];
		if (more.length > 0) {
			line(`This entry also holds ${series(more)}, which no field shows. Saving keeps ${more.length === 1 ? 'it' : 'them'}.`);
		}
		if (had) (about.querySelector<HTMLElement>('button, [tabindex]') ?? this.title).focus();
	}

	/** What a field holds now, typed or not. Undefined where it is empty. */
	private current(field: KindField): unknown {
		return rawField(this.withField(field), field.id);
	}

	/** The entry with what was typed in one field. */
	private withField({ id }: KindField): JsonObject {
		const { typed, base } = this.draft;
		const held = typed.fields?.[id];
		return withTyped(base, held === undefined ? {} : { fields: { [id]: held } });
	}

	/** What the original says and what the file now says, under each field. */
	private paintNotes(): void {
		const { question, draft, kind } = this;
		const original = this.original();
		const book = original?.entry?.book ?? '';
		const file = question?.ask === 'changed' ? question : null;
		for (const field of kind?.fields ?? []) {
			const made = this.fields.get(field.id);
			if (made === undefined) continue;
			made.say('original', original?.place == null ? null : this.originalSays(field, original.place.raw, book));
			const wrong = draft.typed.fields?.[field.id] === undefined && valueOf(draft.base, field).wrong === true;
			made.say(
				'now',
				file?.differs.fields.includes(field.id) === true
					? unlessTyped(said('The file now says', field, file.now), draft.typed.fields?.[field.id])
					: wrong
						? `The file holds ${JSON.stringify(rawField(draft.base, field.id))} here, which is not ${TYPE_SAID[field.type]}. It stays in the file until this is filled in.`
						: null,
			);
		}
		if (this.modifiersField === null) return;
		const held = (draft.typed.modifiers ?? untouchedModifiers(draft.base)).map(modifierJson);
		const theirs = original?.place == null ? null : modifiersIn(original.place.raw);
		this.modifiersField.say(
			'original',
			theirs === null || sameModifiers(held, theirs) ? null : modifiersSay(book, theirs, `${book} has no modifiers`, {
				text: 'Use these',
				name: `Use these modifiers of ${book}`,
				press: () => {
					const before = this.draft;
					const had = this.modifiersField?.el.contains(this.into.ownerDocument.activeElement) === true;
					this.type({ modifiers: theirs.map((was) => ({ was })) });
					this.draw();
					// Those there before are gone, and there may be none.
					if (had) this.modifierForm?.focus();
					this.offerBack(`The modifiers are now those of ${book}.`, 'modifiers', 'The modifiers were', before);
				},
			}),
		);
		this.modifiersField.say(
			'now',
			file?.differs.modifiers === true
				? unlessTyped(modifiersSay('The file now', modifiersIn(file.now), 'The file now has no modifiers'), draft.typed.modifiers)
				: null,
		);
	}

	private originalSays(field: KindField, raw: JsonObject, book: string): LineContent | null {
		const theirs = valueOf(raw, field);
		if (theirs.wrong === true) return null;
		// Both as they are read, so space the reader drops is no difference.
		const mine = valueOf(this.withField(field), field);
		if (mine.wrong !== true && sameJson(mine.value ?? null, theirs.value ?? null)) return null;
		return {
			...said(`${book} says`, field, raw),
			button: {
				text: 'Use this',
				name: `Use this ${field.name} of ${book}`,
				press: () => {
					const before = this.draft;
					this.typeField(field.id, theirs.value === undefined ? emptyValue(field.type) : typedFrom(field.type, theirs.value));
					this.draw();
					this.offerBack(`${field.name} is now that of ${book}.`, field, `${field.name} was`, before);
				},
			},
		};
	}

	/** Text typed in a field the kind no longer has, or has as another type. */
	private paintLeftover(): void {
		const { leftover, draft, kind, question } = this;
		leftover.empty();
		const quote = (text: string): void => void leftover.createDiv({ cls: 'sheetsmith-compendium-editor-quoted', text });
		for (const [id, typed] of Object.entries(draft.typed.fields ?? {})) {
			if (kind?.fields.some((field) => field.id === id && field.type === typed.type) === true) continue;
			const { value } = typed;
			const text = value === null ? 'nothing' : typeof value === 'object' ? value.join(', ') : typeof value === 'boolean' ? saidValue(value) : value;
			leftover.createDiv({ text: `You typed this in "${id}", which has no field here now. Saving keeps it in the file.` });
			quote(text);
			if (question?.ask !== 'changed' || !question.differs.fields.includes(id)) continue;
			const now = rawField(question.now, id);
			const short = typeof now !== 'string' || !holdsBreak(now);
			const said = now === undefined ? 'nothing' : typeof now === 'string' ? now : JSON.stringify(now);
			leftover.createDiv({ text: short ? `The file now says ${said}` : 'The file now says' });
			if (!short) quote(said);
		}
	}

	/* --- What the buttons do ----------------------------------------------- */

	/**
	 * Offer the way back from a press that replaced one part, which was `before`
	 * it. A notice outlasts the page it came from, so it may be pressed late: only
	 * that part goes back, over what is held of the entry by then, and only while it
	 * still shows what the press left.
	 */
	private offerBack(sentence: string, part: EntryPart, partWas: string, before: EntryHeld): void {
		const left = this.draft;
		this.host.say(sentence);
		offerUndo(sentence, () => void this.takeBack(part, partWas, before, left));
	}

	private async takeBack(part: EntryPart, partWas: string, before: EntryHeld, left: EntryDraft): Promise<void> {
		const { host } = this;
		// A new entry being written has an id, and may be another one, once that is over.
		await host.drafts.idle(this.draft.tag);
		// What a form still open shows is only as new as its last reading of the file.
		const held = async (): Promise<EntryDraft | null> =>
			this.closed || this.draft.id !== null ? heldNow(host, left) : this.draft;
		const asked = await held();
		const moved = asked !== null && (await hasMoved(host, asked));
		// Again, since it may be typed in while the file is read.
		const now = await held();
		if (now === null || !showsStill(part, left, now)) {
			this.refuseUndo(`${partWas} changed again since.`);
			return;
		}
		const typed = withPartBack(part, before, now, moved);
		if (typed === null) {
			this.refuseUndo('It is saved already, and what was there before is not something the form can set.');
			return;
		}
		const back = { ...now, typed };
		if (this.closed || this.draft.tag !== back.tag) host.drafts.keep(back);
		else {
			this.draft = back;
			host.drafts.keep(back, this);
			this.draw();
		}
		// The text put back may be what a save wrote since.
		await dropSaid(host, back);
	}

	/** Say that an Undo did nothing, and why. `again` offers it once more, where what it holds is nowhere else. */
	private refuseUndo(why: string, again?: () => void): void {
		const said = `Not undone. ${why}`;
		if (again === undefined) new Notice(said);
		else offerUndo(said, again);
		this.host.say(said);
	}

	/** Save, or say what stands in the way. `again` puts back an entry that is gone. */
	async save(again = false): Promise<void> {
		if (this.writing) return;
		let wrong: FormField | null = null;
		for (const check of this.checks) {
			const found = check();
			wrong ??= found;
		}
		if (wrong !== null) {
			wrong.focus();
			return;
		}
		if (this.untouched && this.draft.id !== null && this.standing === null) {
			this.host.say('Nothing has changed, so there is nothing to save.');
			return;
		}
		const { opened } = this.now;
		const asked = this.draft.newBook === true
			? { ...this.draft, book: this.host.writer.newBook(opened, this.draft.book.name.trim()) }
			: this.draft;
		this.draft = asked;
		this.refusal = null;
		const { drafts, writer } = this.host;
		await drafts.writing(asked.tag, async () => {
			const outcome = await writer.save({
				...asked,
				again,
				// Unsaved text for an entry that left the file is kept by its id, and one taking that would take its place.
				besides: drafts
					.of(asked.system)
					.flatMap(({ tag, book, id }) => (id !== null && tag !== asked.tag && tieKey(book.id) === tieKey(asked.book.id) ? [id] : [])),
				reserve: (id, book) => {
					this.draft = { ...this.latest, book, pending: id };
					drafts.keep(this.draft, this);
					drafts.flush();
				},
			});
			await this.saved(asked, outcome);
		}, this);
		this.catchUp();
	}

	/**
	 * Once a write did not happen, let go of text the file says already, which was
	 * kept while that was not known. The file is asked, since this form's idea of it
	 * is from before.
	 */
	private async settleTyped(): Promise<void> {
		const { drafts, compendiums } = this.host;
		const opened = await compendiums.openAt(this.draft.system).catch(() => null);
		const { latest } = this;
		if (opened !== null && latest.id !== null && !isUntouched(latest.typed) && isSaved(latest, opened.system)) {
			drafts.drop(latest.tag, this);
			this.behind = true;
		}
		this.draft = this.latest;
	}

	private async saved(asked: EntryDraft, outcome: SaveOutcome): Promise<void> {
		const { host } = this;
		if (outcome.state === 'saved') {
			const { book, id, file, entry } = outcome;
			const tag = entryTag(asked.system, book.id, id);
			// What was typed while it was being written is not in the file yet, in whichever form that was.
			const { typed } = this.latest;
			this.draft = { tag, system: asked.system, kind: asked.kind, book, file, id, base: entry, typed: settled(typed, entry) };
			if (!this.untouched) host.drafts.keep(this.draft, this);
			if (tag !== asked.tag) host.drafts.flush();
			if (tag !== asked.tag || this.untouched) host.drafts.becomes(asked.tag, this.draft, this);
			host.drafts.savedTo(asked.system, book.id);
			if (asked.newBook === true) joinBook(host, asked, book);
			this.question = null;
			this.standing = null;
			this.behind = true;
			host.say(`Saved in ${file}`);
			if (this.closed) return;
			if (tag !== asked.tag) {
				this.draw();
				host.moved(this.shown);
			} else if (isUntouched(typed)) this.draw();
			else this.paint();
			return;
		}
		await this.settleTyped();
		if (outcome.state === 'changed') {
			this.question = {
				ask: 'changed',
				file: outcome.file,
				now: outcome.now,
				differs: differenceOf(this.draft.base, outcome.now, comparedFields(this.kind, this.draft.typed)) ?? NOTHING_DIFFERS,
			};
		} else if (outcome.state === 'gone') this.question = { ask: 'gone', file: outcome.file };
		else {
			this.refusal = {
				what: 'saved',
				said: `Not saved. ${outcome.said}`,
				...(outcome.state === 'failed' ? { then: 'again' } : outcome.why === 'mark' ? { then: 'mark' } : {}),
			};
		}
		this.answer(this.refusal?.said ?? `Not saved. ${this.question === null ? '' : this.questionSaid(this.question)}`);
	}

	/** Write what was typed over the entry as its file has it now. */
	private saveOver(now: JsonObject): void {
		const { draft } = this;
		const typed = settled(draft.typed, now);
		this.draft = { ...draft, base: now, typed, kind: typeof now.kind === 'string' ? now.kind : draft.kind };
		this.host.drafts.keep(this.draft, this);
		this.question = null;
		this.draw();
		if (!isUntouched(typed)) void this.save();
	}

	/** Hold the entry as its file has it now, and nothing typed. */
	private useNow(now: JsonObject): void {
		const { draft } = this;
		this.host.drafts.drop(draft.tag, this);
		this.draft = { ...draft, base: now, typed: {}, kind: typeof now.kind === 'string' ? now.kind : draft.kind };
		this.question = null;
		this.draw();
	}

	/** What **Discard** does, onto the entry as the question read it, which may be newer than what was read here. */
	private discardOnto(now: JsonObject): void {
		const before = this.draft;
		const sentence = this.discardedSaid();
		this.refusal = null;
		this.useNow(now);
		this.title.focus();
		this.offerDraft(sentence, before);
	}

	private discardedSaid(): string {
		const { draft } = this;
		const name = nameOnOneLine(draft.typed.name ?? '');
		return `Discarded what you typed in ${draft.id !== null ? this.entryName : name === '' ? `a new ${this.kindNoun}` : name}.`;
	}

	private offerDraft(sentence: string, draft: EntryDraft): void {
		this.host.say(sentence);
		offerUndo(sentence, () => void this.bringBack(draft));
	}

	/** Put back text that was dropped, unless something is typed there now. */
	private async bringBack(draft: EntryDraft): Promise<void> {
		const { host } = this;
		const { drafts } = host;
		await drafts.idle(draft.tag);
		const became = drafts.get(draft.tag) === null ? drafts.becameOf(draft.tag) : null;
		const { tag, book, id } = became ?? draft;
		if (drafts.get(tag) !== null) {
			// The press closed the notice, and nothing else holds what was dropped.
			this.refuseUndo(
				`You have typed in ${draft.id === null ? 'it' : this.entryName} since. Save or discard that first.`,
				() => void this.bringBack(draft),
			);
			return;
		}
		const back = became === null ? draft : { ...became, typed: settled(draft.typed, became.base) };
		const opened = await host.compendiums.openAt(back.system);
		if (opened === null || !isSaved(back, opened.system)) drafts.keep(back);
		host.show(id === null ? { page: 'draft', tag } : { page: 'entry', tie: `${book.id}/${id}` });
	}

	discard(): void {
		const before = this.draft;
		const sentence = this.discardedSaid();
		const typed = !this.untouched;
		this.host.drafts.drop(before.tag, this);
		this.draft = { ...before, typed: {} };
		this.refusal = null;
		if (typed) this.offerDraft(sentence, before);
		if (before.id === null || this.question?.ask === 'gone') {
			this.host.leave();
			return;
		}
		this.question = null;
		this.settle(true);
		this.draw();
		this.title.focus();
	}

	/** Delete the entry. What brings it back is kept first, and offered after. */
	async remove(): Promise<void> {
		const { host, draft } = this;
		const { drafts } = host;
		if (this.writing || draft.id === null) return;
		await drafts.writing(draft.tag, () => this.removing(draft, draft.id ?? ''), this);
		this.catchUp();
	}

	private async removing(draft: EntryDraft, id: string): Promise<void> {
		const { host } = this;
		const { drafts } = host;
		const { system, kind, book } = draft;
		const name = this.entryName;
		const tag = newTag();
		let held: DeletedEntry | null = null;
		/** Keep what brings it back, with what is typed in it now. */
		const keep = (gone: DeletedEntry): void => {
			const { draft: _, ...bare } = gone;
			const { latest } = this;
			const typed = settled(latest.typed, latest.base);
			const next: DeletedEntry = isUntouched(typed) ? bare : { ...bare, draft: { ...latest, typed } };
			if (held === null || !sameJson(next, held)) drafts.keepDeleted(next);
			held = next;
		};
		const outcome = await host.writer.remove({ ...draft }, (cut, file) => keep({ tag, system, kind, book, file, id, name, cut }));
		if (outcome.state === 'deleted') {
			// Again, since it could be typed in while it went.
			if (held !== null) keep(held);
			drafts.drop(draft.tag, this);
			drafts.settleDeleted(tag);
			const kept = drafts.deletedIn(system).find((one) => one.tag === tag);
			const stays = drafts.deletedStay ? '' : ' There is no room on this device to keep it, so it can be put back only until Obsidian closes.';
			if (kept !== undefined) offerUndo(`Deleted ${name} from ${outcome.file}.${stays}`, () => host.putBack(kept, true));
			host.say(`Deleted ${name} from ${outcome.file}.`);
			if (!this.closed) host.leave();
			return;
		}
		drafts.dropDeleted(tag);
		await this.settleTyped();
		this.refusal = null;
		if (outcome.state === 'changed') this.question = { ask: 'delete', file: outcome.file, now: outcome.now };
		else if (outcome.state === 'gone') this.question = { ask: 'gone', file: outcome.file };
		else {
			this.refusal = {
				what: 'deleted',
				said: `Not deleted. ${outcome.said}`,
				...(outcome.state === 'refused' && outcome.why === 'mark' ? { then: 'mark' } : {}),
			};
		}
		if (this.question?.ask === 'gone' && this.untouched && !this.closed) {
			host.leave(this.questionSaid(this.question));
			return;
		}
		this.answer(this.refusal?.said ?? `Not deleted. ${this.question === null ? '' : this.questionSaid(this.question)}`);
	}
}

const NOTHING_DIFFERS: EntryDifference = { name: false, kind: false, replaces: false, fields: [], modifiers: false };

function entryOf({ system }: OpenSystem, tie: string): { name: string; book: string } | null {
	return system.byTie.get(tieKey(tie)) ?? null;
}

/** What somebody else's entry says in a field: on the line, or under it where it is long. */
function said(who: string, field: KindField, raw: JsonObject): LineContent {
	const { value } = valueOf(raw, field);
	if (value === undefined) return { text: who.endsWith('says') ? `${who} nothing` : who };
	const text = saidValue(value);
	return field.type === 'prose' || holdsBreak(text) ? { text: who, quoted: text } : { text: `${who} ${text}` };
}

/**
 * What the file now says of a part, and that a save keeps it where nothing was
 * typed there. Where something was, a save writes that instead.
 */
function unlessTyped(line: LineContent, typed: unknown): LineContent {
	if (typed !== undefined) return line;
	const kept = 'Saving keeps that.';
	if (line.quoted !== undefined) return { ...line, after: kept };
	return { ...line, text: `${line.text}${/[.!?…]$/u.test(line.text) ? '' : '.'} ${kept}` };
}

/** What somebody else's modifiers are, one a line where there are several. */
function modifiersSay(
	who: string,
	modifiers: readonly unknown[],
	none: string,
	button?: LineContent['button'],
): LineContent {
	const text = saidModifiers(modifiers);
	const more = button === undefined ? {} : { button };
	if (text === null) return { text: none, ...more };
	return modifiers.length === 1 && !holdsBreak(text) ? { text: `${who} says ${text}`, ...more } : { text: `${who} says`, quoted: text, ...more };
}

/**
 * Every other unsaved entry that was to make the same new book goes into the one
 * just made, or saving each would make a book of its own.
 */
function joinBook(host: PageHost, asked: EntryDraft, book: EntryDraft['book']): void {
	for (const other of host.drafts.of(asked.system)) {
		if (other.newBook !== true || other.book.name.trim() !== asked.book.name) continue;
		const { newBook: _, ...rest } = other;
		host.drafts.keep({ ...rest, book });
	}
}
