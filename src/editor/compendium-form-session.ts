/*
 * What is held of one thing while its form is open, kept in step with the store
 * and with the file (`docs/features/compendium-entry-editor.md`, **Q8**, **Q9**).
 *
 * **It holds what was typed and nothing else**, as a draft: what the file said
 * when typing began, and the parts typed since. Every key stroke goes to the
 * store, which keeps it on the device, so closing the form at any moment loses
 * nothing and asks nothing.
 *
 * **The file may change under it.** With nothing typed it follows. With something
 * typed it goes on being the user's: a change to another part is taken in, and
 * one to the same thing becomes a question.
 *
 * **It outlasts its form**: a save or a delete may be on its way when the form
 * closes, and an Undo may be pressed late. Another form may be open on the same
 * thing by then. So whatever comes after a wait reads what the store holds at that
 * moment (`latest`), and never what this one held when it asked.
 *
 * Four things have such a form: an entry (`compendium-entry-session.ts`), a kind
 * (`compendium-kind-session.ts`), a variable (`compendium-variable-session.ts`) and a
 * game's name (`compendium-game-session.ts`).
 * What each is and says is its own. The order of all this is here once, since
 * every fault found in it was one of order.
 */

import { begunFrom, Deleted, Draft, isSaved, placeOf, settledIn, typedOver } from '../compendium-drafts';
import type { Changed, DeleteOutcome, Failed, Gone, Refused } from '../compendium-write-outcome';
import { CompendiumSystem, fileNow } from '../parse/compendium';
import type { CutItem, JsonObject } from '../parse/compendium-edit';
import { isUntouched } from '../parse/compendium-typed';
import { sameJson, Spelling } from '../parse/json-splice';
import { PageHost, Shown, shownOf } from './compendium-page';

/** Where a thing is in the files, and what its file says of it. */
export interface Placed {
	file: string;
	raw: JsonObject;
	/** How that file spells its numbers. */
	spelled?: Spelling;
}

/** What was read of a thing's file as a press was answered. */
export type ReadNow = Pick<Changed, 'now' | 'spelled'>;

/** What is asked before a save or a delete goes on. `F` is what differs, as its form says it. */
export type Question<F> =
	| ({ ask: 'changed'; file: string; differs: F } & ReadNow)
	| ({ ask: 'delete'; file: string } & ReadNow)
	| { ask: 'gone'; file: string };

export interface Refusal {
	/** What did not happen. Absent where nothing was asked for. */
	what?: 'saved' | 'deleted';
	/** The whole of it: that nothing was saved, why, and the fix. */
	said: string;
	then?: 'mark' | 'again';
	/** It is of where the thing goes, so another place is a way on. */
	place?: true;
}

/** The form over a session, as far as what happens to the thing reaches it. */
export interface FormView {
	/** Draw all of it again. */
	draw: () => void;
	/** Say again what is said, and touch no box. */
	paint: () => void;
	/** Say again how it stands. */
	paintState: () => void;
	/** Bring the question or the reason a press was answered with to whoever pressed. */
	answer: () => void;
	/** Move focus to the title. */
	focus: () => void;
}

/** What a write came to, `T` of it saved. */
export type WriteOutcome<T> = T | Changed | Gone | Refused | Failed;

/** What every save that happened says. */
export interface Written {
	state: 'saved';
	file: string;
}

/** What a session has besides where its thing can be deleted here, which a game cannot. */
export interface Deletes<D extends Draft> {
	/** Take it out of its file. */
	cut: (draft: D, before: (cut: CutItem, file: string) => void) => Promise<DeleteOutcome>;
	/** What brings it back. */
	deleted: (draft: D, tag: string, cut: CutItem, file: string) => Deleted;
	/** What is said once it is gone, where that is more than from which file. */
	deletedSaid?: () => string | null;
}

/**
 * Those that extend it have no fields of their own: the constructor asks them how
 * things stand, before any of theirs would be set.
 */
export abstract class FormSession<D extends Draft = Draft, N = unknown, F = unknown, S extends Written = Written> {
	question: Question<F> | null = null;
	/** Why the last save or delete went nowhere. */
	refusal: Refusal | null = null;
	/** Why no save can go anywhere as things are: the reason alone, since there may be nothing to save. */
	standing: Refusal | null = null;
	/** What a press that had nothing to do was answered with, for the head to say until how it stands is no longer `over`. */
	told: { said: string; over: string } | null = null;
	/** What was read of the file may be older than what is held, so it settles nothing until it is read again. */
	behind = false;
	/** The form is gone, and nothing drawn is seen. */
	closed = false;
	/** What the boxes were last drawn from, besides what is held. */
	private drewFrom: unknown;
	private readonly unlisten: () => void;

	constructor(
		readonly host: PageHost,
		readonly view: FormView,
		/** What the file said when it was last in step with this, where that was, and what is typed. */
		public draft: D,
		public now: N,
	) {
		this.unlisten = host.drafts.onChange((tag, by) => {
			if (tag !== this.draft.tag) return;
			if (by === host.drafts) view.paintState();
			else if (by !== this) this.takeOver();
		});
		this.settle(true);
		this.drewFrom = this.drawsFrom();
	}

	/* --- What each of them is -------------------------------------------------- */

	/** The game it is of, as last read, or null for a game that is not there yet. */
	abstract get system(): CompendiumSystem | null;
	/** The name its file has, as a sentence starts with it. */
	abstract get called(): string;
	/** The name as it is in the box, typed or not. */
	abstract get nameHeld(): string;
	/** What it is, as a sentence uses it: *spell*, *kind*. */
	abstract get noun(): string;
	/** What a box or a menu is drawn from besides what is held. */
	protected abstract drawsFrom(): unknown;
	/** Why nothing can be saved as things are, or null. */
	protected abstract stands(): Refusal | null;
	/** Whether something that is nowhere in the files is gone from them, and not only out of reach. */
	protected abstract isGone(): boolean;
	/** What the file says differently from what typing began on, as far as the form shows it. */
	abstract differs(now: JsonObject): F | null;
	/** The same where it says the same: a press still has to be answered. */
	abstract readonly nothingDiffers: F;
	/** What is held, over what its file says now. */
	protected abstract inStep(read: ReadNow, file: string, differs: F | null): D;
	/** Write what `asked` holds. `reserve` hears what a new one is about to be. */
	abstract write(asked: D, again: boolean, reserve: (parts: Partial<D>) => void): Promise<WriteOutcome<S>>;
	/** What it is once it was saved, `typed` having been typed by then. */
	abstract became(asked: D, saved: S, typed: D['typed']): D;
	/** Go where there is something to see, this having nothing more. */
	abstract leave(): void;

	/* --- What is held ----------------------------------------------------------- */

	close(): void {
		this.closed = true;
		this.unlisten();
	}

	get shown(): Shown {
		return shownOf(this.draft);
	}

	/** Whether there is anything to lose here. */
	get untouched(): boolean {
		return isUntouched(this.draft.typed);
	}

	/** Whether a save would write anything. */
	get changes(): boolean {
		return !this.untouched;
	}

	/** Whether there is nothing to save: a thing as its file has it, or a new one that is still empty. A copy is not. */
	get idle(): boolean {
		return !this.changes && (this.draft.id !== null || Object.keys(this.draft.base).length === 0);
	}

	/** What is typed in this now, by whichever form is on it. */
	get latest(): D {
		return this.host.drafts.get<D>(this.draft.tag) ?? { ...this.draft, typed: {} };
	}

	/** Whether this is being written, by this form or by another on it. */
	get writing(): boolean {
		return this.host.drafts.isWriting(this.draft.tag);
	}

	/** Where it is in the files as last read. */
	get place(): Placed | null {
		const { system } = this;
		return system === null ? null : placeOf(this.draft, system);
	}

	/** What it was in, as that is called now. */
	private get wasIn(): string {
		const { system, draft: { file, book } } = this;
		if (file === null) return book?.name ?? '';
		return (system === null ? null : fileNow(system, file)) ?? file;
	}

	/** What a save starts from. */
	asking(): D {
		return this.draft;
	}

	/** Another form typed in this, saved it or dropped it, or what it was writing is over. */
	private takeOver(): void {
		const { drafts } = this.host;
		const before = this.draft;
		const became = drafts.get(before.tag) === null ? drafts.becameOf<D>(before.tag) : null;
		this.draft = became === null ? this.latest : (drafts.get<D>(became.tag) ?? became);
		if (became !== null || !sameJson(before.base, this.draft.base)) {
			// It is in its file now, which this has yet to read: what is asked comes of that.
			this.question = null;
			this.refusal = null;
			this.behind = true;
			this.view.draw();
			this.host.moved(this.shown, this.draft.system);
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
	refresh(now: N): void {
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

	/**
	 * Bring what is held in step with the file, or work out what has to be asked.
	 * Answers whether a box shows something that is no longer so.
	 */
	settle(first: boolean): boolean {
		const { host, draft, system } = this;
		this.standing = this.stands();
		// The file is about to say something else, or does already, so what was read of it settles nothing.
		if (draft.id === null || this.writing || this.behind) return false;
		const { place } = this;
		if (place === null) {
			const gone = this.isGone();
			this.question = gone && !this.untouched ? { ask: 'gone', file: this.wasIn } : null;
			return false;
		}
		const { raw, file, spelled } = place;
		if (!this.untouched && system !== null && isSaved(draft, system)) {
			host.drafts.drop(draft.tag, this);
			this.draft = { ...begunFrom(draft, raw, spelled), file, typed: {} };
			this.question = null;
			return true;
		}
		const differs = this.differs(raw);
		if (differs !== null && !this.untouched) {
			this.question = { ask: 'changed', file, now: raw, spelled, differs };
			return false;
		}
		this.question = null;
		this.draft = this.inStep({ now: raw, spelled }, file, differs);
		return differs !== null && !first;
	}

	/**
	 * One part was typed. What the file says already takes the part back to
	 * untouched, but only while the file says it too. Where that says something else,
	 * is about to, or has the thing no more, the old text is a change like any other.
	 */
	type(part: D['typed']): void {
		const all: D = { ...this.draft, typed: { ...this.draft.typed, ...part } };
		const changed = this.question === null || this.question.ask === 'gone' ? null : this.question;
		if (changed !== null && !this.writing && isUntouched(settledIn(all, changed.now))) {
			// The file came to say all of it, so there is nothing left to ask.
			this.useNow(changed);
			return;
		}
		const keeps = this.writing || changed !== null || this.question?.ask === 'gone';
		this.draft = keeps ? all : { ...all, typed: settledIn(all, all.base) };
		this.host.drafts.keep(this.draft, this);
		this.refusal = null;
		this.view.paint();
	}

	/** Something new is to go into another book. The book alone is not worth keeping: it is stored only once something is typed. */
	goInto(choice: Pick<D, 'book' | 'newBook'>): void {
		const { newBook: _, ...rest } = this.draft;
		this.draft = { ...rest, ...choice } as D;
		this.leavePlace();
		this.standing = this.stands();
		if (!this.untouched) this.host.drafts.keep(this.draft, this);
	}

	/** It goes somewhere else now, so why it could not go where it was to is said no more. */
	protected leavePlace(): void {
		if (this.refusal?.place === true) this.refusal = null;
	}

	/** Hold what was typed over the thing as its file has it now. */
	typedOver(read: ReadNow): void {
		this.draft = { ...this.inStep(read, this.draft.file ?? '', null), file: this.draft.file, typed: typedOver(this.draft, read.now) };
		this.host.drafts.keep(this.draft, this);
		this.question = null;
		this.view.draw();
	}

	/** Hold it as its file has it now, and nothing typed. */
	useNow(read: ReadNow): void {
		this.host.drafts.drop(this.draft.tag, this);
		this.draft = { ...this.inStep(read, this.draft.file ?? '', null), file: this.draft.file, typed: {} };
		this.question = null;
		this.view.draw();
	}

	questionSaid(question: Question<F>): string {
		return question.ask === 'gone'
			? `${this.called} is no longer in ${question.file}.`
			: `${this.called} changed in ${question.file} since you opened it.`;
	}

	/** Whether another place to save it is a way on from what waits, so that the menu of those is to be open. */
	get asksPlace(): boolean {
		return (this.refusal ?? this.standing)?.place === true;
	}

	/** What waits above the form, for the head to say: it stays in view, and that may not be. */
	get waits(): string | null {
		const { question } = this;
		if (question !== null) return `Not ${question.ask === 'delete' ? 'deleted' : 'saved'}, a question needs your answer`;
		const what = this.refusal?.what ?? (this.standing !== null && !this.untouched ? 'saved' : null);
		return what === null ? null : `Not ${what}, the reason is at the top of the form`;
	}
}
