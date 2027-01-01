/*
 * What is held of one variable while its form is open
 * (`docs/features/compendium-variables.md`, **A variable's page**): what every form
 * holds (`compendium-form-session.ts`), of a variable.
 *
 * **It is found by its spelling**, so one saved under another spelling is another page
 * from then on. That can happen only while no entry uses it, which the write asks again.
 */

import { begunFrom, Deleted, placeOf, VariableDraft, variableTag } from '../compendium-drafts';
import { readOnlySentence } from '../compendium-own';
import type { SavedVariable, SaveVariableOutcome } from '../compendium-variable-writer';
import type { DeleteOutcome } from '../compendium-write-outcome';
import type { OpenSystem } from '../compendiums';
import { CompendiumSystem, fileNow, filesOf, tieKey } from '../parse/compendium';
import { bookName, CutItem, JsonObject } from '../parse/compendium-edit';
import { partsOf, settledVariable, TypedVariable, variableDifference, VariablePart, VariableParts } from '../parse/compendium-typed-variable';
import type { VariablePlace } from '../parse/compendium-variables';
import { sameJson } from '../parse/json-splice';
import { Deletes, FormSession, Placed, ReadNow, Refusal } from './compendium-form-session';
import type { PageHost } from './compendium-page';
import { AddPlace, fileToAdd, placeToAdd } from './compendium-variable-place';
import { alsoListedSaid, deletedSaid, entriesUsing } from './compendium-variable-said';

/** What the vault and the settings say of a variable, each time either changes. */
export interface VariableStanding {
	opened: OpenSystem;
	/** Why the file it goes into cannot be written. */
	problem: string | null;
}

/** Where the form on a new one starts. */
export function newVariableDraft(host: Pick<PageHost, 'app' | 'own' | 'drafts' | 'writer'>, opened: OpenSystem, tag: string, chosen: AddPlace | null): VariableDraft {
	return { what: 'variable', tag, system: opened.system.id, ...placeToAdd(host, opened, chosen), file: null, id: null, base: {}, typed: {} };
}

/** One that is listed, as its file has it and nothing typed. */
export function variableDraftOf({ id: system, books }: CompendiumSystem, { id, book, file, raw, spelled }: VariablePlace): VariableDraft {
	const named = book === null ? null : bookName(books.find((one) => tieKey(one.id) === tieKey(book)) ?? { id: book, name: book });
	return { what: 'variable', tag: variableTag(system, id), system, book: named, file, id, base: raw, ...(spelled === undefined ? {} : { spelled }), typed: {} };
}

/** The file a draft of a variable would be saved in as things stand. */
export function fileOfVariable(host: Pick<PageHost, 'writer'>, opened: OpenSystem, { book, newBook, file }: VariableDraft): string {
	const { system, folder } = opened;
	if (book === null || newBook === true || file === null) return fileToAdd(host, opened, { book, ...(newBook === true ? { newBook } : {}) });
	const its = filesOf(system, book.id);
	const now = fileNow({ ...system, files: its }, file);
	if (now !== null) return now;
	return its.length === 0 ? host.writer.againAt(folder, { file, book }).inside : fileToAdd(host, opened, { book });
}

export class VariableSession extends FormSession<VariableDraft, VariableStanding, readonly VariablePart[], SavedVariable> implements Deletes<VariableDraft> {
	get system(): CompendiumSystem {
		return this.now.opened.system;
	}

	get noun(): string {
		return 'variable';
	}

	/** What the boxes hold: what is typed over what the file says. */
	get parts(): VariableParts {
		return partsOf(this.draft.base, this.draft.typed);
	}

	get called(): string {
		return partsOf(this.draft.base, {}).name || 'This variable';
	}

	get nameHeld(): string {
		return this.parts.name;
	}

	/** Where it is, or in another file of the same book where that one says the same: it was moved. */
	get place(): Placed | null {
		const { draft, system } = this;
		const there = placeOf(draft, system);
		if (there !== null || draft.book === null) return there;
		const moved = placeOf({ ...draft, file: null }, system);
		return moved !== null && sameJson(moved.raw, draft.base) ? moved : null;
	}

	get file(): string {
		return fileOfVariable(this.host, this.now.opened, this.draft);
	}

	/** The spelling it has in its file, and where that is, for what is said of it. Null for a new one. */
	get own(): { id: string; file: string; book: string | null } | null {
		const { draft: { id, book } } = this;
		return id === null ? null : { id, file: this.file, book: book?.id ?? null };
	}

	/** Whether the file it is in may be changed here. */
	get mine(): boolean {
		const { draft: { book, newBook }, host: { own }, system: { id } } = this;
		return book === null ? own.hasGame(id) : newBook === true || own.has(id, book.id);
	}

	/** Whether it is only to be read: its file is not the user's, and nothing is typed that would be out of sight. */
	get locked(): boolean {
		return this.draft.id !== null && !this.mine && this.untouched;
	}

	/** Whether its spelling is text and no box. One typed before an entry used it stays a box, to be put back. */
	get spellingStays(): boolean {
		const { draft: { id, typed }, system } = this;
		return id !== null && typed.id === undefined && entriesUsing(system, id).length > 0;
	}

	/** What is marked, who uses it and who else lists it. */
	protected drawsFrom(): unknown {
		const { system, host, draft: { id }, own } = this;
		return [
			system.books,
			host.own.booksOf(system).map((book) => book.id),
			host.own.hasGame(system.id),
			id === null ? [] : entriesUsing(system, id).map(({ tie }) => tie),
			own === null ? null : alsoListedSaid(system, own),
		];
	}

	protected stands(): Refusal | null {
		const { draft: { book, id }, system, now, mine } = this;
		// Another place is a way on only for one that is in none yet.
		const place = id === null ? { place: true as const } : {};
		if (!mine) return { said: readOnlySentence(book?.name ?? system.name), then: 'mark', ...place };
		return now.problem === null ? null : { said: now.problem, ...place };
	}

	protected isGone(): boolean {
		return this.now.problem === null;
	}

	settle(first: boolean): boolean {
		const moved = this.stayHome();
		return super.settle(first) || moved;
	}

	/** A new one goes where the marks say as they are now, where it can no longer go where it was to. */
	private stayHome(): boolean {
		const { draft, host, now: { opened } } = this;
		if (draft.id !== null || this.writing || this.behind) return false;
		const held: AddPlace = { book: draft.book, ...(draft.newBook === true ? { newBook: true } : {}) };
		const next = placeToAdd(host, opened, held);
		if (sameJson(next, held)) return false;
		this.goTo(next);
		return true;
	}

	/** It is to go into another place. Whether that can be written is yet to be read. */
	goTo(place: AddPlace): void {
		this.now = { ...this.now, problem: null };
		this.goInto(place);
		this.host.moved(this.shown);
	}

	differs(now: JsonObject): readonly VariablePart[] | null {
		return variableDifference(this.draft.base, now);
	}

	get nothingDiffers(): readonly VariablePart[] {
		return [];
	}

	protected inStep({ now, spelled }: ReadNow, file: string): VariableDraft {
		return { ...begunFrom(this.draft, now, spelled), file };
	}

	asking(): VariableDraft {
		const { draft, host, now } = this;
		return draft.newBook === true && draft.book !== null ? { ...draft, book: host.writer.newBook(now.opened, draft.book.name.trim()) } : draft;
	}

	write(asked: VariableDraft, again: boolean, reserve: (parts: Partial<VariableDraft>) => void): Promise<SaveVariableOutcome> {
		const { drafts, writer } = this.host;
		return writer.variables.save({
			...asked,
			spelled: asked.spelled,
			again,
			besides: drafts.every(asked.system).flatMap(({ what, tag, id }) => (what === 'variable' && id !== null && tag !== asked.tag ? [id] : [])),
			reserve: (id, book) => reserve({ book, pending: id }),
		});
	}

	became({ system }: VariableDraft, { book, id, file, entry, spelled }: SavedVariable, typed: TypedVariable): VariableDraft {
		return {
			what: 'variable',
			tag: variableTag(system, id),
			system,
			book,
			file,
			id,
			base: entry,
			...(spelled === undefined ? {} : { spelled }),
			typed: settledVariable(typed, entry),
		};
	}

	cut(draft: VariableDraft, before: (cut: CutItem, file: string) => void): Promise<DeleteOutcome> {
		return this.host.writer.variables.remove({ ...draft }, before);
	}

	deleted({ system, book, id }: VariableDraft, tag: string, cut: CutItem, file: string): Deleted {
		return { what: 'variable', tag, system, kind: '', book, file, id: id ?? '', name: this.called, cut };
	}

	deletedSaid(): string | null {
		const { own, system, called } = this;
		return own === null ? null : deletedSaid(system, own, called);
	}

	leave(): void {
		this.host.leave();
	}
}
