/*
 * What is held of one entry while its form is open
 * (`docs/features/compendium-entry-editor.md`, **Q8**, **Q9**): what every form
 * holds (`compendium-form-session.ts`), of an entry.
 */

import { begunFrom, Deleted, EntryDraft, entryTag, settledIn } from '../compendium-drafts';
import { readOnlySentence } from '../compendium-own';
import type { DeleteOutcome } from '../compendium-write-outcome';
import type { SaveOutcome, Saved } from '../compendium-writer';
import type { OpenSystem } from '../compendiums';
import { CompendiumSystem, EntryPlace, kindGone, kindIn, leftOut, leftOutIn, nameOnOneLine, tieKey } from '../parse/compendium';
import type { CutItem, JsonObject } from '../parse/compendium-edit';
import {
	comparedFields,
	conversionsOf,
	copiedFrom,
	differenceOf,
	EntryDifference,
	rawField,
	typedAs,
	TypedEntry,
	TypedValue,
	withoutNone,
	withTyped,
} from '../parse/compendium-typed';
import { sameJson } from '../parse/json-splice';
import { CompendiumKind, KindField } from '../types';
import { nounInSentence } from '../ui/noun-in-sentence';
import { Deletes, FormSession, ReadNow, Refusal } from './compendium-form-session';

/** What the vault and the settings say of an entry, each time either changes. */
export interface EntryStanding {
	opened: OpenSystem;
	/** Where it is, or null where it is nowhere: new, gone, or its file cannot be read. */
	place: EntryPlace | null;
	/** Why its file cannot be written. */
	problem: string | null;
}

export class EntrySession extends FormSession<EntryDraft, EntryStanding, EntryDifference, Saved> implements Deletes<EntryDraft> {
	get system(): CompendiumSystem {
		return this.now.opened.system;
	}

	get place(): EntryPlace | null {
		return this.now.place;
	}

	get kind(): CompendiumKind | null {
		return kindIn(this.system, this.draft.kind);
	}

	get noun(): string {
		return nounInSentence(this.kind?.name ?? 'entry');
	}

	get called(): string {
		const { name } = this.draft.base;
		return typeof name === 'string' && name.trim() !== '' ? nameOnOneLine(name) : 'This entry';
	}

	get nameHeld(): string {
		const { typed, base } = this.draft;
		return typed.name ?? (typeof base.name === 'string' ? base.name : '');
	}

	/** What a field holds now, typed or not. Undefined where it is empty. */
	current(field: KindField): unknown {
		return rawField(this.withField(field), field.id);
	}

	/**
	 * What a field's value is as the type it has now, where the file has it as
	 * another and nothing is lost by it. Only while nothing is typed there. No store
	 * holds it, since opening an entry is no change of the user's.
	 */
	convertedIn(field: KindField): TypedValue | null {
		return conversionsOf(this.draft, [field], this.source)[field.id] ?? null;
	}

	/** The same of every field, by its id. */
	private get conversions(): Readonly<Record<string, TypedValue>> {
		return conversionsOf(this.draft, this.kind?.fields ?? [], this.source);
	}

	/** Where its values are written: its own place, or that of the entry a new version is a copy of. */
	private get source(): EntryPlace | null {
		return this.draft.id === null ? copiedFrom(this.draft.base, this.system) : this.place;
	}

	get changes(): boolean {
		return !this.untouched || Object.keys(this.conversions).length > 0;
	}

	/** The entry with what was typed in one field. */
	withField(field: KindField): JsonObject {
		const { id } = field;
		const { typed, base } = this.draft;
		const held = typed.fields?.[id] ?? this.convertedIn(field);
		return withTyped(base, held === null ? {} : { fields: { [id]: held } });
	}

	typeField(id: string, value: TypedValue): void {
		this.type({ fields: { ...this.draft.typed.fields, [id]: value } });
	}

	/** Let go of what was typed in one field. */
	untype(id: string): void {
		const { [id]: _, ...fields } = this.draft.typed.fields ?? {};
		this.draft = { ...this.draft, typed: withoutNone({ ...this.draft.typed, fields }) };
		this.host.drafts.keep(this.draft, this);
	}

	/**
	 * Hold what was typed in a field as what it would be in the type that field has
	 * now, for its box to show. The next key would take its place otherwise.
	 */
	follow(): void {
		const { typed } = this.draft;
		if (this.writing || typed.fields === undefined) return;
		const fields = Object.fromEntries(
			Object.entries(typed.fields).map(([id, value]) => {
				const field = this.kind?.fields.find((one) => one.id === id);
				return [id, field === undefined ? value : typedAs(field, value)];
			}),
		);
		if (sameJson(fields, typed.fields)) return;
		this.draft = { ...this.draft, typed: { ...typed, fields } };
		this.host.drafts.keep(this.draft, this);
	}

	/** The kind, the books, and which of those are the user's. */
	protected drawsFrom(): unknown {
		return [this.kind, this.system.books, this.host.own.booksOf(this.system)];
	}

	protected stands(): Refusal | null {
		const { host, draft, system, now } = this;
		if (draft.newBook !== true && !host.own.has(system.id, draft.book.id)) {
			return { said: readOnlySentence(draft.book.name), then: 'mark', place: true };
		}
		if (now.problem !== null) return { said: now.problem, place: true };
		return this.kind === null ? { said: kindGone(system, draft.kind) } : null;
	}

	protected isGone(): boolean {
		const { draft, system, now } = this;
		const out = leftOutIn(system, draft.book.id, draft.id ?? '');
		if (out !== null) this.standing ??= { said: leftOut(out, draft.id ?? '') };
		return now.problem === null && this.kind !== null && out === null;
	}

	differs(now: JsonObject): EntryDifference | null {
		return differenceOf(this.draft.base, now, comparedFields(this.kind, this.draft.typed));
	}

	get nothingDiffers(): EntryDifference {
		return { name: false, kind: false, replaces: false, fields: [], modifiers: false };
	}

	protected inStep({ now, spelled }: ReadNow, file: string, differs: EntryDifference | null): EntryDraft {
		const { draft } = this;
		return { ...begunFrom(draft, now, spelled), file, kind: differs?.kind === false || typeof now.kind !== 'string' ? draft.kind : now.kind };
	}

	asking(): EntryDraft {
		const { draft, host, now, conversions } = this;
		const { typed } = draft;
		const asked = Object.keys(conversions).length === 0 ? draft : { ...draft, typed: { ...typed, fields: { ...conversions, ...typed.fields } } };
		return draft.newBook === true ? { ...asked, book: host.writer.newBook(now.opened, draft.book.name.trim()) } : asked;
	}

	write(asked: EntryDraft, again: boolean, reserve: (parts: Partial<EntryDraft>) => void): Promise<SaveOutcome> {
		const { drafts, writer } = this.host;
		return writer.save({
			...asked,
			spelled: asked.spelled,
			again,
			// Unsaved text for an entry that left the file is kept by its id, and one taking that would take its place.
			besides: drafts
				.of(asked.system)
				.flatMap(({ tag, book, id }) => (id !== null && tag !== asked.tag && tieKey(book.id) === tieKey(asked.book.id) ? [id] : [])),
			reserve: (id, book) => reserve({ book, pending: id }),
		});
	}

	became({ system, kind }: EntryDraft, { book, id, file, entry, spelled }: Saved, typed: TypedEntry): EntryDraft {
		const now: EntryDraft = { tag: entryTag(system, book.id, id), system, kind, book, file, id, base: entry, spelled, typed };
		return { ...now, typed: settledIn(now, entry) };
	}

	cut(draft: EntryDraft, before: (cut: CutItem, file: string) => void): Promise<DeleteOutcome> {
		return this.host.writer.remove({ ...draft }, before);
	}

	deleted({ system, kind, book, id }: EntryDraft, tag: string, cut: CutItem, file: string): Deleted {
		return { tag, system, kind, book, file, id: id ?? '', name: this.called, cut };
	}

	leave(): void {
		this.host.leave();
	}
}
