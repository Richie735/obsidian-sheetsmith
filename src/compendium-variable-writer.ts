/*
 * What a change to a variable of a game comes to
 * (`docs/features/compendium-variables.md`, **Where it is saved**, **A variable's page**).
 *
 * It decides and never writes, as a kind's does (`compendium-kind-writer.ts`): every
 * read and every write is the writer's (`compendium-writer.ts`).
 *
 * **A spelling changes only while no entry uses it**, since no entry is written with
 * it. That is asked again here, of the files as they are at the write. So is whether
 * a file has come to list the spelling a new one is to have.
 */

import type { Compendiums, OpenSystem } from './compendiums';
import {
	bookFor,
	Changed,
	Decided,
	DeleteOutcome,
	Failed,
	fileRefuses,
	Gone,
	inGame,
	isBooks,
	isOf,
	isRefused,
	keepsChanging,
	PutBackOutcome,
	ReadFile,
	Refused,
	refused,
	Target,
	WriterHands,
} from './compendium-write-outcome';
import { CompendiumSystem, fileNow, filesOf } from './parse/compendium';
import {
	addVariables,
	BookName,
	changeVariable,
	CutItem,
	isAsLeft,
	JsonObject,
	newBookOfVariables,
	openBookVariables,
	OpenedVariables,
	openSystemVariables,
	putVariableBack,
	removeVariable,
	spelledSo,
	spellingIn,
	variableIndex,
} from './parse/compendium-edit';
import { sameName } from './parse/compendium-file';
import { unreadInTheWay } from './parse/compendium-id';
import { partsOf, TypedVariable, unfitForVariable, variableDifference, withTypedVariable } from './parse/compendium-typed-variable';
import { usesIn } from './parse/compendium-variable-uses';
import { NAMED, spellingProblem } from './parse/compendium-variables';
import { spellingOf } from './parse/json-spelling';
import { sameJson, Spelling } from './parse/json-splice';
import { firstFew } from './parse/spelled';
import { countOf } from './ui/noun-in-sentence';

/** One file's variable, as every request here names it. */
export interface VariableAddress extends Target {
	/** Its spelling in the file, or null for one that has never been saved. */
	id: string | null;
	/** The file that lists it, by its path inside the game's folder. */
	file: string | null;
}

export interface SaveVariableRequest extends VariableAddress {
	/** What the file said of it when the form was drawn from it. */
	base: JsonObject;
	/** How its numbers were spelled, for where it is written whole. */
	spelled: Spelling | undefined;
	typed: TypedVariable;
	/** It is gone, and the user asked for it to be saved again. */
	again?: boolean;
	/** Spellings that unsaved text is kept under for a variable that left its file. One saved under such a spelling would take that text's place. */
	besides?: readonly string[];
	/** Hear the spelling and the book it is about to be written under, before it is, where its file does not have it so. */
	reserve?: (id: string, book: BookName | null) => void;
}

export interface SavedVariable {
	state: 'saved';
	book: BookName | null;
	id: string;
	file: string;
	entry: JsonObject;
	spelled: Spelling | undefined;
}

export type SaveVariableOutcome = SavedVariable | Changed | Gone | Refused | Failed;

/** A variable to add in one press: its spelling and its name. */
export interface NewVariable {
	id: string;
	name: string;
}

/** Several added at once, and what takes them out again. */
export interface AddedVariables {
	state: 'added';
	/** Null for the game's own file. */
	book: BookName | null;
	file: string;
	added: readonly NewVariable[];
	/** The file's text before and after, or null where the file was made, since none is ever deleted. */
	undo: { was: string; now: string } | null;
}

const openAs = (book: BookName | null): ((whole: string, file: string) => OpenedVariables | { ok: false; said: string }) =>
	book === null ? openSystemVariables : openBookVariables;

/** A variable found in a file that may be written. */
interface Found extends ReadFile<OpenedVariables> {
	open: OpenedVariables;
	at: number;
	raw: JsonObject;
}

/** Why a spelling cannot be given: it is no name a formula reads, or it is listed. Null where it can. */
export function spellingTaken({ variables }: Pick<CompendiumSystem, 'variables'>, id: string): string | null {
	const held = variables.find((one) => one.id === id);
	return spellingProblem(id) ?? (held === undefined ? null : `${held.name} already uses ${id}. Choose another.`);
}

/** Why a spelling cannot be changed any more, or null where no entry uses it. */
export function spellingUsed(system: CompendiumSystem, id: string): string | null {
	const using = usesIn(system).by.get(id) ?? [];
	if (using.length === 0) return null;
	const said = firstFew(using.map(({ name }) => name), NAMED);
	return `${countOf(using.length, 'entry')} now ${using.length === 1 ? 'uses' : 'use'} ${id}: ${said}. Put the spelling back to save.`;
}

/** Why one cannot be saved under a spelling that unsaved text waits under, or null where none does. */
function spellingKept({ besides = [] }: SaveVariableRequest, id: string): string | null {
	return besides.includes(id) ? `Unsaved text for ${id} is waiting, from when a file listed it. Save or discard that first.` : null;
}

export class VariableWriter {
	constructor(
		private readonly compendiums: Compendiums,
		private readonly hands: WriterHands,
	) {}

	/** The file a new variable goes into: the game's own, or of a book the one that lists some already, or else the first. */
	fileFor({ folder, system }: OpenSystem, book: BookName | null): string {
		if (book === null) return system.file;
		const listing = system.listed.find(isBooks(book))?.file;
		return listing ?? filesOf(system, book.id)[0]?.file ?? unreadInTheWay(system, book.id)[0]?.file ?? this.hands.newFile(folder, book);
	}

	/** Write what was typed in one variable, and nothing else in its file. */
	save(request: SaveVariableRequest): Promise<SaveVariableOutcome> {
		return inGame<SaveVariableOutcome>(this.hands, this.compendiums, request, (opened) =>
			request.id === null ? this.decideNew(opened, request) : this.decideSave(opened, request, request.id),
		);
	}

	/** Add several in one write to one file. One that has come to be listed is left out. */
	add(target: Target, asked: readonly NewVariable[]): Promise<AddedVariables | Refused | Failed> {
		return inGame<AddedVariables | Refused | Failed>(this.hands, this.compendiums, target, async (opened) => {
			const added = asked.filter(({ id }) => spellingTaken(opened.system, id) === null);
			if (added.length === 0) return { outcome: refused(asked.length === 1 ? 'It is listed already.' : 'They are listed already.') };
			const book = bookFor(this.hands, opened, target);
			const made = await this.decideAdded(opened, { ...target, book, file: null }, added.map(({ id, name }) => ({ id, name })));
			if ('outcome' in made) return made;
			const done = (file: string, undo: AddedVariables['undo']): AddedVariables => ({ state: 'added', book, file, added, undo });
			return 'create' in made
				? { create: made.create, done: done(made.done.file, null) }
				: { write: made.write, done: done(made.done.file, { was: made.write.from, now: made.write.to }) };
		});
	}

	/** Give a file the text it had before several were added, unless anything in it has changed since. */
	takeBack({ system, book, file, undo }: Pick<AddedVariables, 'book' | 'file' | 'undo'> & { system: string }): Promise<PutBackOutcome> {
		return inGame<PutBackOutcome>(this.hands, this.compendiums, { system, book }, async ({ folder }) => {
			const read = await this.hands.read(folder, file, openAs(book));
			if (read === null || undo === null || read.from !== undo.now) return { outcome: refused(`${file} changed since. Delete the variables one by one.`) };
			return { write: { file: read.file, from: undo.now, to: undo.was }, done: { state: 'back', file } };
		});
	}

	/** Take one out of its file. `before` is handed what was cut, before anything is written. */
	remove(request: VariableAddress & { base: JsonObject }, before: (cut: CutItem, file: string) => void): Promise<DeleteOutcome> {
		return inGame<DeleteOutcome>(this.hands, this.compendiums, request, async (opened) => {
			const id = request.id ?? '';
			const found = await this.find(opened, request, request.base, id);
			if (found === null) return { outcome: goneFrom(opened, request) };
			if (isRefused(found)) return { outcome: found };
			const { open, from, file, at, raw } = found;
			if (!sameJson(raw, request.base)) return { outcome: { state: 'changed', file: open.file, now: raw, spelled: spellingIn(from, 'variables', at) } };
			const gone = removeVariable(open, at);
			if (!gone.ok) return { outcome: refused(gone.said) };
			const twins = spelledSo(open, id) - 1;
			before({ ...gone.cut, ...(twins > 0 ? { twins } : {}) }, open.file);
			return { write: { file, from, to: gone.text }, done: { state: 'deleted', file: open.file } };
		});
	}

	/** Put back what a delete took out, in the file it was in, or in its book where that file is gone. */
	putBack(request: VariableAddress, cut: CutItem): Promise<PutBackOutcome> {
		return inGame<PutBackOutcome>(this.hands, this.compendiums, request, async (opened) => {
			const { folder, system } = opened;
			const { book, file: was } = request;
			const id = request.id ?? '';
			for (const name of new Set([...(was === null ? [] : [was]), this.fileFor(opened, book)])) {
				const read = await this.hands.read(folder, name, openAs(book));
				if (read === null) continue;
				const { open, from, file } = read;
				if (!open.ok) return { outcome: refused(open.said) };
				if (!isOf(open, request)) continue;
				if (spelledSo(open, id) > (cut.twins ?? 0) && !isAsLeft(open, cut)) {
					return { outcome: refused(`${id} was added to ${open.file} since. Delete that one first.`) };
				}
				const back = putVariableBack(open, cut);
				return back.ok ? { write: { file, from, to: back.text }, done: { state: 'back', file: open.file } } : { outcome: refused(back.said) };
			}
			if (book === null) return { outcome: keepsChanging(system.file) };
			if (filesOf(system, book.id).length > 0) return { outcome: keepsChanging(book.name) };
			const { path, inside } = this.hands.againAt(folder, { file: was, book });
			return { create: { path, text: newBookOfVariables(book, [JSON.parse(cut.element) as JsonObject], [spellingOf(cut.element)]) }, done: { state: 'back', file: inside } };
		});
	}

	private async decideSave(opened: OpenSystem, request: SaveVariableRequest, id: string): Promise<Decided<SaveVariableOutcome>> {
		const { base, typed, book, again, reserve } = request;
		const { system } = opened;
		const wanted = partsOf(base, typed).id.trim();
		const stopped = wanted === id ? null : (spellingUsed(system, id) ?? spellingTaken(system, wanted) ?? spellingKept(request, wanted));
		const found = await this.find(opened, request, base, id);
		if (found !== null && isRefused(found)) return { outcome: found };
		if (found === null) {
			if (again !== true) return { outcome: goneFrom(opened, request) };
			if (stopped !== null) return { outcome: refused(stopped) };
			reserve?.(wanted, book);
			return this.decideOne(opened, request, withTypedVariable(base, typed));
		}
		const { open, from, file, at, raw } = found;
		const changed = (): Changed => ({ state: 'changed', file: open.file, now: raw, spelled: spellingIn(from, 'variables', at) });
		if (variableDifference(base, raw) !== null) return { outcome: changed() };
		if (stopped !== null) return { outcome: refused(stopped) };
		const unfit = unfitForVariable(raw, typed);
		if (unfit !== null) return { outcome: refused(`${open.file}: ${unfit}`) };
		const now = withTypedVariable(raw, typed);
		const done = (text: string): SavedVariable => ({ state: 'saved', book, id: wanted, file: open.file, entry: now, spelled: spellingIn(text, 'variables', at) });
		if (sameJson(now, raw)) return { outcome: done(from) };
		if (wanted !== id) reserve?.(wanted, book);
		const made = changeVariable(open, at, now);
		return made.ok ? { write: { file, from, to: made.text }, done: done(made.text) } : { outcome: refused(made.said) };
	}

	private decideNew(opened: OpenSystem, request: SaveVariableRequest): Promise<Decided<SaveVariableOutcome>> {
		const entry = withTypedVariable(request.base, request.typed);
		const id = String(entry.id);
		const stopped = spellingTaken(opened.system, id) ?? spellingKept(request, id);
		if (stopped !== null) return Promise.resolve({ outcome: refused(stopped) });
		const book = bookFor(this.hands, opened, request);
		request.reserve?.(id, book);
		return this.decideOne(opened, { ...request, book }, entry);
	}

	/** Add one, which is what a save says of it. */
	private async decideOne(opened: OpenSystem, request: SaveVariableRequest, entry: JsonObject): Promise<Decided<SaveVariableOutcome>> {
		const made = await this.decideAdded(opened, request, [entry], [request.spelled]);
		if ('outcome' in made) return made;
		const text = 'create' in made ? made.create.text : made.write.to;
		const { file, at } = made.done;
		const done: SavedVariable = { state: 'saved', book: request.book, id: String(entry.id), file, entry, spelled: spellingIn(text, 'variables', at) };
		return 'create' in made ? { create: made.create, done } : { write: made.write, done };
	}

	/** Add variables to the file the game or its book keeps them in, which is made where the book has none. */
	private async decideAdded(
		opened: OpenSystem,
		request: Omit<VariableAddress, 'id'>,
		added: readonly JsonObject[],
		spelled: readonly (Spelling | undefined)[] = [],
	): Promise<Exclude<Decided<{ file: string; at: number }>, { outcome: unknown }> | { outcome: Refused | Failed }> {
		const { folder, system } = opened;
		const { book, file: was, newBook } = request;
		const still = book === null ? undefined : filesOf(system, book.id).find(({ file }) => sameName(file, was))?.file;
		const inside = newBook === true && book !== null ? this.hands.newFile(folder, book) : (still ?? this.fileFor(opened, book));
		const read = newBook === true ? null : await this.hands.read(folder, inside, openAs(book));
		if (read === null) {
			if (book === null) return { outcome: keepsChanging(system.file) };
			if (newBook !== true && system.files.some((one) => one.file === inside)) return { outcome: keepsChanging(inside) };
			const { path, inside: made } = newBook === true ? { path: `${folder}/${inside}`, inside } : this.hands.againAt(folder, { file: was, book });
			return { create: { path, text: newBookOfVariables(book, added, spelled), ...(newBook === true ? { marks: book } : {}) }, done: { file: made, at: 0 } };
		}
		const { open, from, file } = read;
		if (!open.ok) return { outcome: fileRefuses(open.said) };
		if (!isOf(open, request)) return { outcome: keepsChanging(inside) };
		if (added.some(({ id }) => spelledSo(open, String(id)) > 0)) return { outcome: keepsChanging(inside) };
		const made = addVariables(open, added, spelled);
		return made.ok ? { write: { file, from, to: made.text }, done: { file: open.file, at: open.variables.length } } : { outcome: fileRefuses(made.said) };
	}

	/**
	 * One variable: in the file it was read from, and then in its book's others, where
	 * one that says the same is that one moved. Null where it is in none.
	 */
	private async find({ folder, system }: OpenSystem, address: VariableAddress, base: JsonObject, id: string): Promise<Found | Refused | null> {
		const { book, file: was } = address;
		const others = book === null ? [] : system.listed.filter((one) => one.id === id && isBooks(book)(one)).map(({ file }) => file);
		const names = book === null ? [system.file] : [...(was === null ? [] : [was]), ...others];
		for (const name of new Set(names)) {
			const read = await this.hands.read(folder, name, openAs(book));
			if (read === null) continue;
			const { open, from, file } = read;
			if (!open.ok) return fileRefuses(open.said);
			if (!isOf(open, address)) continue;
			const at = variableIndex(open, id);
			const raw = open.variables[at] as JsonObject | undefined;
			if (raw === undefined || (book !== null && !sameName(name, was) && !sameJson(raw, base))) continue;
			return { open, from, file, at, raw };
		}
		return null;
	}
}

function goneFrom({ system }: OpenSystem, { book, file }: VariableAddress): Gone {
	return { state: 'gone', file: book === null ? system.file : file === null ? book.name : (fileNow(system, file) ?? file) };
}
