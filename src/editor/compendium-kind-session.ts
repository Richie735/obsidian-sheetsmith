/*
 * What is held of one kind while its form is open
 * (`docs/features/compendium-entry-editor.md`, **Whose `system.json` it is**,
 * **Q2**): what every form holds (`compendium-form-session.ts`), of a kind.
 *
 * **It is of one file's part of the kind**, the one **Add to** names. Which that is
 * may change under it, when a book or the game is marked or a mark is taken back.
 * What is only being added goes along, since it is in no file yet. A change to
 * what the file holds is a change to that file, so it stays with it, and says why
 * nothing can be saved there.
 */

import { begunFrom, Deleted, KindDraft, kindTag, placeOf } from '../compendium-drafts';
import { homesOf, KindHome, sameHome, startOf } from '../compendium-kind-home';
import type { SavedKind, SaveKindOutcome } from '../compendium-kind-writer';
import { HOMEBREW_BOOK, notMarkedSentence } from '../compendium-own';
import type { DeleteOutcome } from '../compendium-write-outcome';
import type { OpenSystem } from '../compendiums';
import { CompendiumSystem, fileNow, filesOf, kindGone, kindIn, placesOf, tieKey } from '../parse/compendium';
import type { CutItem, JsonObject } from '../parse/compendium-edit';
import { AddedField, changesHeld, declares, KindDifference, partChanged, settledKind, TypedField, typedAfterSave, TypedKind, typedOnto } from '../parse/compendium-typed-kind';
import { sameJson } from '../parse/json-splice';
import { CompendiumKind } from '../types';
import { Deletes, FormSession, FormView, Placed, ReadNow, Refusal } from './compendium-form-session';
import type { PageHost } from './compendium-page';

/** What the vault and the settings say of a kind, each time either changes. */
export interface KindStanding {
	opened: OpenSystem;
	/** Why the file it goes into cannot be written. */
	problem: string | null;
}

export interface KindView extends FormView {
	/** Hear the id each added field got, by its tag. */
	named: (ids: ReadonlyMap<string, string>) => void;
}

/** Where a kind's form starts, `id` null for a new one: nothing typed, and what the file it starts on says. */
export function kindDraftOf(host: Pick<PageHost, 'own' | 'drafts' | 'writer'>, opened: OpenSystem, tag: string, id: string | null): KindDraft {
	const { system } = opened;
	const start = startOf(homesOf(system, host.own, id), host.drafts.lastBook(system.id));
	const bare = { what: 'kind', tag, system: system.id, id, base: {}, typed: {} } as const;
	if (start === null) return { ...bare, newBook: true, book: host.writer.newBook(opened, HOMEBREW_BOOK), file: null };
	const draft: KindDraft = { ...bare, ...start };
	const place = placeOf(draft, system);
	return { ...begunFrom(draft, place?.raw ?? {}, place?.spelled), file: place?.file ?? null };
}

/** The file a draft of a kind would be saved in as things stand. */
export function fileOfKind({ writer }: Pick<PageHost, 'writer'>, opened: OpenSystem, { book, newBook, file, id }: KindDraft): string {
	const { system } = opened;
	if (book === null) return system.file;
	// Among the book's own files: another book's may have come to have the name.
	const its = filesOf(system, book.id);
	const now = file === null ? null : fileNow({ ...system, files: its }, file);
	if (now !== null) return now;
	// A book with no file left is made again, under the name it had where that is free.
	if (file !== null && its.length === 0) return writer.againAt(opened.folder, { file, book }).inside;
	return writer.kinds.fileFor(opened, newBook === true ? writer.newBook(opened, book.name) : book, id);
}

export class KindSession extends FormSession<KindDraft, KindStanding, KindDifference, SavedKind> implements Deletes<KindDraft> {
	declare readonly view: KindView;

	get system(): CompendiumSystem {
		return this.now.opened.system;
	}

	/** The kind as every file together makes it, or null where none declares it. */
	get kind(): CompendiumKind | null {
		const { id } = this.draft;
		return id === null ? null : kindIn(this.system, id);
	}

	get noun(): string {
		return 'kind';
	}

	get called(): string {
		const { base, id } = this.draft;
		return this.kind?.name ?? (typeof base.name === 'string' ? base.name : (id ?? 'This kind'));
	}

	get nameHeld(): string {
		const { typed, base } = this.draft;
		return typed.name ?? this.kind?.name ?? (typeof base.name === 'string' ? base.name : '');
	}

	/** Its part in the chosen file, or in another of the same book where that one says the same: it was moved. */
	get place(): Placed | null {
		const { draft, system } = this;
		const there = placeOf(draft, system);
		if (there !== null || draft.book === null) return there;
		const moved = placeOf({ ...draft, file: null }, system);
		return moved !== null && sameJson(moved.raw, draft.base) ? moved : null;
	}

	/** The places it could go, besides a new book. */
	get homes(): readonly KindHome[] {
		return homesOf(this.system, this.host.own, this.draft.id);
	}

	/** The file it would be saved in as things stand. */
	get file(): string {
		return fileOfKind(this.host, this.now.opened, this.draft);
	}

	/** Whether something the chosen file holds already was changed, which keeps the choice where it is. */
	get changesHeld(): boolean {
		return changesHeld(this.draft.typed, this.draft.base);
	}

	/** Every file's part of the kind, the books, and what is marked. */
	protected drawsFrom(): unknown {
		const { system, host, draft } = this;
		return [
			draft.id === null ? null : placesOf(system, draft.id),
			system.books,
			host.own.booksOf(system),
			host.own.hasGame(system.id),
		];
	}

	protected stands(): Refusal | null {
		const { host, draft, system, now } = this;
		if (draft.book === null) {
			if (!host.own.hasGame(system.id)) return { said: notMarkedSentence(system.name), then: 'mark' };
		} else if (draft.newBook !== true && !host.own.has(system.id, draft.book.id)) {
			return { said: notMarkedSentence(draft.book.name), then: 'mark' };
		}
		if (now.problem !== null) return { said: now.problem };
		// Its book was to add to what the game had. A part that went itself is asked about.
		return draft.id !== null && this.kind === null && !declares(draft.base) ? { said: kindGone(system, this.called) } : null;
	}

	protected isGone(): boolean {
		return this.now.problem === null && declares(this.draft.base);
	}

	settle(first: boolean): boolean {
		const moved = this.stayHome();
		return super.settle(first) || moved;
	}

	/**
	 * Go where the kind goes as the marks and the files stand, where it can no
	 * longer go where it was to. Answers whether it moved.
	 */
	private stayHome(): boolean {
		const { draft, homes, untouched, host } = this;
		if (this.writing || this.behind || this.changesHeld) return false;
		const own = host.own.hasGame(this.system.id);
		const held: KindHome = { book: draft.book, file: draft.file };
		const inBook = homes.filter(({ book }) => book !== null && draft.book !== null && tieKey(book.id) === tieKey(draft.book.id));
		// Its own book came to declare it, which is a change to its file like any other, and may have to be asked about.
		if (!declares(draft.base) && inBook.length > 0) return false;
		const stays =
			draft.newBook === true || draft.book === null
				? (draft.newBook === true ? !own : homes.some(({ book }) => book === null))
				: homes.some((home) => sameHome(home, held)) ||
					// Text for a file that lost its part is asked about, and one whose book lost its mark says so.
					(!untouched && (declares(draft.base) || (!own && inBook.length === 0)));
		if (stays) return false;
		const next = inBook[0] ?? startOf(homes, host.drafts.lastBook(this.system.id));
		if (next === null) {
			if (!untouched) return false;
			this.move({ newBook: true, book: host.writer.newBook(this.now.opened, HOMEBREW_BOOK), file: null });
		} else this.move(next);
		return true;
	}

	/**
	 * Hold it as what goes into another place: only what is being added goes along.
	 * **All of it, whatever that place has already.** A field it has under the same
	 * name is said beside the box, and taking the two for one would leave nothing to
	 * bring back when another place is chosen.
	 */
	move(to: KindHome & { newBook?: true }): void {
		const { newBook: _, ...rest } = this.draft;
		const next: KindDraft = { ...rest, ...to, base: {} };
		const place = placeOf(next, this.system);
		const base = place?.raw ?? {};
		this.draft = { ...begunFrom(next, base, place?.spelled), file: place?.file ?? null, typed: settledKind(this.draft.typed, base) };
		this.host.drafts.keep(this.draft, this);
		// Whether that file can be written is yet to be read.
		this.now = { ...this.now, problem: null };
		this.host.moved(this.shown);
	}

	differs(now: JsonObject): KindDifference | null {
		return partChanged(this.draft, now);
	}

	get nothingDiffers(): KindDifference {
		return { name: false, fields: [] };
	}

	protected inStep({ now, spelled }: ReadNow, file: string): KindDraft {
		const { draft } = this;
		return { ...begunFrom(draft, now, spelled), file, typed: typedOnto(draft.typed, draft.base, now) };
	}

	typeField(id: string, part: TypedField): void {
		const { fields } = this.draft.typed;
		this.type({ fields: { ...fields, [id]: { ...fields?.[id], ...part } } });
	}

	typeAdded(tag: string, part: Partial<AddedField>): void {
		this.type({ added: (this.draft.typed.added ?? []).map((one) => (one.tag === tag ? { ...one, ...part } : one)) });
	}

	asking(): KindDraft {
		const { draft, host, now } = this;
		return draft.newBook === true && draft.book !== null
			? { ...draft, book: host.writer.newBook(now.opened, draft.book.name.trim()) }
			: draft;
	}

	async write(asked: KindDraft, again: boolean, reserve: (parts: Partial<KindDraft>) => void): Promise<SaveKindOutcome> {
		const { drafts, writer } = this.host;
		const outcome = await writer.kinds.save({
			...asked,
			spelled: asked.spelled,
			again,
			besides: drafts.every(asked.system).flatMap(({ what, tag, id }) => (what === 'kind' && id !== null && tag !== asked.tag ? [id] : [])),
			reserve: (id, book) => reserve({ book, pending: id }),
		});
		if (outcome.state === 'saved') this.view.named(outcome.ids);
		return outcome;
	}

	became(asked: KindDraft, { book, id, file, entry, spelled, ids }: SavedKind, typed: TypedKind): KindDraft {
		const { system } = asked;
		return {
			what: 'kind',
			tag: kindTag(system, id),
			system,
			book,
			file,
			id,
			base: entry,
			spelled,
			typed: typedAfterSave(asked.typed, typed, ids, entry),
		};
	}

	cut(draft: KindDraft, before: (cut: CutItem, file: string) => void): Promise<DeleteOutcome> {
		return this.host.writer.kinds.remove({ ...draft }, before);
	}

	deleted({ system, book, id }: KindDraft, tag: string, cut: CutItem, file: string): Deleted {
		return { what: 'kind', tag, system, kind: id ?? '', book, file, id: id ?? '', name: this.called, cut };
	}

	/** To the game's page, which lists its kinds and what was deleted. */
	leave(): void {
		this.host.show({ page: 'game' });
	}
}
