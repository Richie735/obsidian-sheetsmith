/*
 * What is held of one entry while its form is open, kept in step with the store
 * and with the file (`docs/features/compendium-entry-editor.md`, **Q8**, **Q9**).
 *
 * **It holds what was typed and nothing else**, as a draft: what the entry said
 * when typing began, and the parts typed since. Every key stroke goes to the
 * store, which keeps it on the device, so closing the form at any moment loses
 * nothing and asks nothing.
 *
 * **The file may change under it.** With nothing typed it follows. With something
 * typed it goes on being the user's: a change to another part is taken in, and
 * one to the same entry becomes a question.
 *
 * **It outlasts its form**: a save or a delete may be on its way when the form
 * closes, and an Undo may be pressed late. Another form may be open on the same
 * entry by then. So whatever comes after a wait reads what the store holds at that
 * moment (`latest`), and never what this one held when it asked.
 */

import type { EntryDraft } from '../compendium-drafts';
import { isSaved } from '../compendium-drafts';
import { notMarkedSentence } from '../compendium-own';
import type { OpenSystem } from '../compendiums';
import { EntryPlace, kindGone, kindIn, leftOut, leftOutIn, nameOnOneLine } from '../parse/compendium';
import type { JsonObject } from '../parse/compendium-edit';
import {
	comparedFields,
	differenceOf,
	EntryDifference,
	isUntouched,
	rawField,
	settled,
	TypedEntry,
	TypedValue,
	withTyped,
} from '../parse/compendium-typed';
import { sameJson } from '../parse/json-splice';
import { CompendiumKind, KindField } from '../types';
import { nounInSentence } from '../ui/noun-in-sentence';
import type { PageHost, Shown } from './compendium-page';

/** What the vault and the settings say of an entry, each time either changes. */
export interface EntryStanding {
	opened: OpenSystem;
	/** Where it is, or null where it is nowhere: new, gone, or its file cannot be read. */
	place: EntryPlace | null;
	/** Why its file cannot be written. */
	problem: string | null;
}

/** What is asked before a save or a delete goes on. */
export type Question =
	| { ask: 'changed'; file: string; now: JsonObject; differs: EntryDifference }
	| { ask: 'delete'; file: string; now: JsonObject }
	| { ask: 'gone'; file: string };

export interface Refusal {
	/** What did not happen. Absent where nothing was asked for. */
	what?: 'saved' | 'deleted';
	/** The whole of it: that nothing was saved, why, and the fix. */
	said: string;
	then?: 'mark' | 'again';
}

/** The form over a session, as far as what happens to the entry reaches it. */
export interface EntryView {
	/** Draw all of it again. */
	draw: () => void;
	/** Say again what is said, and touch no box. */
	paint: () => void;
	/** Say again how the entry stands. */
	paintState: () => void;
	/** Bring the question or the reason a press was answered with to whoever pressed. */
	answer: () => void;
	/** Move focus to the title. */
	focus: () => void;
}

export class EntrySession {
	question: Question | null = null;
	/** Why the last save or delete went nowhere. */
	refusal: Refusal | null = null;
	/** Why no save can go anywhere as things are: the reason alone, since there may be nothing to save. */
	standing: Refusal | null = null;
	/** What was read of the file may be older than what is held, so it settles nothing until it is read again. */
	behind = false;
	/** The form is gone, and nothing drawn is seen. */
	closed = false;
	/** What the boxes were last drawn from, besides what is held. */
	private drewFrom: unknown;
	private readonly unlisten: () => void;

	constructor(
		readonly host: PageHost,
		readonly view: EntryView,
		/** What the entry said when it was last in step with its file, where that was, and what is typed. */
		public draft: EntryDraft,
		public now: EntryStanding,
	) {
		this.unlisten = host.drafts.onChange((tag, by) => {
			if (tag !== this.draft.tag) return;
			if (by === host.drafts) view.paintState();
			else if (by !== this) this.takeOver();
		});
		this.settle(true);
		this.drewFrom = this.drawsFrom();
	}

	close(): void {
		this.closed = true;
		this.unlisten();
	}

	get shown(): Shown {
		const { tag, id, book } = this.draft;
		return id === null ? { page: 'draft', tag } : { page: 'entry', tie: `${book.id}/${id}` };
	}

	/** Whether there is anything to lose here. */
	get untouched(): boolean {
		return isUntouched(this.draft.typed);
	}

	/** What is typed in this entry now, by whichever form is on it. */
	get latest(): EntryDraft {
		return this.host.drafts.get(this.draft.tag) ?? { ...this.draft, typed: {} };
	}

	/** Whether this entry is being written, by this form or by another on it. */
	get writing(): boolean {
		return this.host.drafts.isWriting(this.draft.tag);
	}

	get kind(): CompendiumKind | null {
		return kindIn(this.now.opened.system, this.draft.kind);
	}

	get kindNoun(): string {
		return nounInSentence(this.kind?.name ?? 'entry');
	}

	/** The name its file has, as a sentence uses it. */
	get entryName(): string {
		const { name } = this.draft.base;
		return typeof name === 'string' && name.trim() !== '' ? nameOnOneLine(name) : 'This entry';
	}

	/** The name as it is in the box, typed or not. */
	get nameHeld(): string {
		const { typed, base } = this.draft;
		return typed.name ?? (typeof base.name === 'string' ? base.name : '');
	}

	/** What a field holds now, typed or not. Undefined where it is empty. */
	current(field: KindField): unknown {
		return rawField(this.withField(field), field.id);
	}

	/** The entry with what was typed in one field. */
	withField({ id }: KindField): JsonObject {
		const { typed, base } = this.draft;
		const held = typed.fields?.[id];
		return withTyped(base, held === undefined ? {} : { fields: { [id]: held } });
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
			this.view.draw();
			this.host.moved(this.shown);
			return;
		}
		if (!sameJson({ ...before, pending: null }, { ...this.draft, pending: null })) {
			this.settle(true);
			this.view.draw();
		}
		this.catchUp();
	}

	/** Read the file again where what was read of it is old, which `refresh` ends. */
	catchUp(): void {
		if (this.behind && !this.closed && !this.writing) this.host.moved(this.shown);
	}

	/** Something under the compendium folder changed, or a mark did. */
	refresh(now: EntryStanding): void {
		if (this.writing) {
			this.behind = true;
			return;
		}
		this.behind = false;
		this.now = now;
		const asked = this.question;
		const moved = this.settle(false);
		const from = this.drawsFrom();
		const redraw = moved || !sameJson(from, this.drewFrom);
		this.drewFrom = from;
		if (redraw) this.view.draw();
		else this.view.paint();
		if (this.question !== null && asked === null) this.host.say(this.questionSaid(this.question));
	}

	/** What a box or a menu here is drawn from: the kind, the books, and which of those are the user's. */
	private drawsFrom(): unknown {
		const { id: system, books } = this.now.opened.system;
		return [this.kind, books, books.filter(({ id }) => this.host.own.has(system, id)).map(({ id }) => id)];
	}

	/**
	 * Bring what is held in step with the file, or work out what has to be asked.
	 * Answers whether a box shows something that is no longer so.
	 */
	settle(first: boolean): boolean {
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
	type(part: TypedEntry): void {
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
		this.view.paint();
	}

	typeField(id: string, value: TypedValue): void {
		this.type({ fields: { ...this.draft.typed.fields, [id]: value } });
	}

	/** A new entry is to go into another book. The book alone is not worth keeping: it is stored only once something is typed. */
	goInto(choice: Pick<EntryDraft, 'book' | 'newBook'>): void {
		const { newBook: _, ...rest } = this.draft;
		this.draft = { ...rest, ...choice };
		if (!this.untouched) this.host.drafts.keep(this.draft, this);
	}

	/** Hold what was typed over the entry as its file has it now. */
	typedOver(now: JsonObject): void {
		const { draft } = this;
		this.draft = { ...draft, base: now, typed: settled(draft.typed, now), kind: typeof now.kind === 'string' ? now.kind : draft.kind };
		this.host.drafts.keep(this.draft, this);
		this.question = null;
		this.view.draw();
	}

	/** Hold the entry as its file has it now, and nothing typed. */
	useNow(now: JsonObject): void {
		const { draft } = this;
		this.host.drafts.drop(draft.tag, this);
		this.draft = { ...draft, base: now, typed: {}, kind: typeof now.kind === 'string' ? now.kind : draft.kind };
		this.question = null;
		this.view.draw();
	}

	questionSaid(question: Question): string {
		return question.ask === 'gone'
			? `${this.entryName} is no longer in ${question.file}.`
			: `${this.entryName} changed in ${question.file} since you opened it.`;
	}

	/** What waits above the form, for the head to say: it stays in view, and that may not be. */
	get waits(): string | null {
		const { question } = this;
		if (question !== null) return `Not ${question.ask === 'delete' ? 'deleted' : 'saved'}, a question needs your answer`;
		const what = this.refusal?.what ?? (this.standing !== null && !this.untouched ? 'saved' : null);
		return what === null ? null : `Not ${what}, the reason is at the top of the form`;
	}
}
