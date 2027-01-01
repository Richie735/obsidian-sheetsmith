/*
 * What a compendium's files say: one file's text to a book, its entries and
 * what is wrong with it, and a folder's worth of files to one system
 * (`docs/features/compendium.md`, **The files**).
 *
 * **Two steps, because one is cached and the other is not.** `readBook` depends
 * on the file's text alone, so a file that did not change is never parsed twice;
 * `assembleSystem` puts together the kinds the game's own file and the books declare,
 * checks every entry against them and works out what replaces what, which any one file changing can alter.
 *
 * **A problem stays as small as it can**: a broken file loses that file, a
 * broken entry that entry, a wrong value that value. Every loss is a
 * `CompendiumProblem` naming the file, the entry and the fix, and never a throw,
 * since the author of the file is rarely the one reading the message.
 *
 * It is also where an id is read, and so where a **tie** is: `book/entry`, as an
 * entry has one, as `replaces` names one and as a picked record's line in the
 * note stores one. Those three have to spell and match it alike.
 *
 * Ids and field names come out of a file somebody else wrote, so they are held
 * in a `Map` or read by own property: a field called `constructor` finds nothing
 * inherited.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { CopySide, inBookOrder, isMostly, isNumberedCopy, isRenamedCopy, isSystemCopy, MANY_SHARED, sameName, SYSTEM_FILE, withoutEnding } from './compendium-file';
import { entryIdsIn, namesBook } from './compendium-unread';
import { NO_LIST, readVariables, usedVariables, VariablePlace } from './compendium-variables';
import { lineAt, syntaxErrorOffset } from './json-position';
import { spellingOf } from './json-spelling';
import { Spelling, spellingAt } from './json-splice';
import { holdsSeparator, parseModifierPart } from './modifier-cell';
import { nameOnOneLine, oneLine } from './name-line';
import { openFenceAtEnd } from './open-fence';
import { plainMath } from './safe-math';
import { tieKey } from './tie-key';
import {
	CompendiumKind,
	EntryModifier,
	EntryValue,
	KindField,
	KindFieldType,
} from '../types';

export { nameOnOneLine, tieKey };

export const KIND_FIELD_TYPES = ['text', 'number', 'toggle', 'list', 'prose'] as const satisfies readonly KindFieldType[];

/** What a game's own file declares, or, in a system read whole, that and what its books add. */
export interface SystemDeclaration {
	/** That file, by its path inside the system's folder, under whichever ending it has. */
	file: string;
	id: string;
	name: string;
	kinds: readonly CompendiumKind[];
	/** What each file says of a kind, in the order they are read. `kinds` is what they come to. */
	declared: readonly KindPlace[];
	/** Every variable each file lists, in the order they are read, those of a spelling listed before included. */
	listed: readonly VariablePlace[];
	/** The files whose "variables" is no list. */
	noList: readonly string[];
	/** The "system" of its file as parsed: its name as it is written, and what nothing here reads. */
	raw: Readonly<Record<string, unknown>>;
}

/** One kind as one file declares it, which may be all of it or a part. */
export interface KindPlace {
	/** The file, by its path inside the system's folder. */
	file: string;
	/** Its book's id, or null for the game's own file. */
	book: string | null;
	id: string;
	/** Nothing where this file gives it none. */
	name: string;
	/** Those that can be used. */
	fields: readonly KindField[];
	/** The kind as parsed, with everything in it that no form shows. */
	raw: Readonly<Record<string, unknown>>;
	/** How its file spells its numbers. Absent where that is how their values print. */
	spelled?: Spelling;
}

/** One fault, as small as it could be kept. */
export interface CompendiumProblem {
	/** The file, by its path inside the system's folder. */
	file: string;
	/** The entry, as a reader finds it: its name, or its place in the file. */
	entry?: string;
	/** What is wrong and how to fix it. */
	said: string;
}

/** Something of an entry file that could not be read, so nothing tells which names it uses. */
export interface UnreadPart {
	file: string;
	/** The entry's name, or what else a reader finds it by. Null where none of the file's could be read. */
	entry: string | null;
	/** Every entry of the file was left out, or all of this one, or one of its modifiers. */
	what: 'file' | 'entry' | 'modifier';
}

/** One entry of a book. */
export interface CompendiumEntry {
	/** `book/entry`, the entry's whole identity. */
	tie: string;
	/** The book's name, or its id where no file names it. */
	book: string;
	kind: string;
	name: string;
	/** By field id. A field the entry says nothing for is absent. */
	values: ReadonlyMap<string, EntryValue>;
	modifiers: readonly EntryModifier[];
}

/** One book, over every file that names it. */
export interface CompendiumBook {
	id: string;
	name: string;
	/** The book this one revises, by id. */
	updates?: string;
}

/** Where an entry is written, and what its file says of it. */
export interface EntryPlace {
	/** Its file, by its path inside the system's folder. */
	file: string;
	/** The id of its book, and its own, as the file spells them. */
	book: string;
	id: string;
	/** The entry as parsed, with everything in it that no field shows. */
	raw: Readonly<Record<string, unknown>>;
	/** How its file spells its numbers. Absent where that is how their values print. */
	spelled?: Spelling;
}

/** One entry file that names a book. */
export interface EntryFile {
	file: string;
	book: string;
	/** Every id written in it, those of entries left out included. */
	ids: readonly string[];
	/** The kind of each entry in it, as written. */
	kinds: readonly string[];
	/** What it holds under `import`, as parsed, which `import-key.ts` reads. Absent where it has none. */
	imported?: unknown;
}

/** One system, read whole. */
export interface CompendiumSystem extends SystemDeclaration {
	books: readonly CompendiumBook[];
	/** Every file that names a book and is used, in the order they are read (`inBookOrder`). */
	files: readonly EntryFile[];
	/** Every file left out as a copy of another. Never read as its book's, and never written. */
	copies: readonly string[];
	/** Every other one, whose entries come back once it is fixed. */
	unread: readonly UnreadFile[];
	/** What of the files that can be read could not be. A file and a copy are in the two lists over this. */
	unreadParts: readonly UnreadPart[];
	/** The variables that are used: the first of each spelling, in the order they are read. */
	variables: readonly VariablePlace[];
	/** Where each usable entry is written, by `tieKey`. */
	places: ReadonlyMap<string, EntryPlace>;
	/** Every usable entry, by file path and then by its place in the file. */
	entries: readonly CompendiumEntry[];
	problems: readonly CompendiumProblem[];
	/** Entries by `tieKey`. */
	byTie: ReadonlyMap<string, CompendiumEntry>;
	/** What replaces each entry directly, by the old entry's `tieKey`. */
	replacedBy: ReadonlyMap<string, readonly CompendiumEntry[]>;
	/** The ties each entry replaces directly, by the new entry's `tieKey`. */
	replaces: ReadonlyMap<string, readonly string[]>;
}

/** The fence key a picked record holds its tie under. */
export const TIE_KEY = 'Compendium entry';

/**
 * A legal id: letters, digits, `-` and `_` in any alphabet, starting with a
 * letter or a digit. Combining marks follow a letter, since some alphabets spell
 * a letter with one.
 */
const ID = String.raw`[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]*`;
const WHOLE_ID = new RegExp(`^${ID}$`, 'u');
const TIE = new RegExp(String.raw`^(${ID})\s*/\s*(${ID})$`, 'u');

/** Whether `text` may name a system, a kind, a field, a book or an entry. */
export function isCompendiumId(text: string): boolean {
	return WHOLE_ID.test(text);
}

/**
 * A tie as `book/entry` with its spacing dropped, or null where the text is not
 * one: a line holding anything else is no tie.
 */
export function parseTie(text: string): string | null {
	const found = TIE.exec(text.trim());
	return found === null ? null : `${found[1]}/${found[2]}`;
}

/** Whether a fence key is the tie's, whatever its case and spacing. */
export function isTieKey(key: string): boolean {
	return key.trim().replace(/\s+/g, ' ').toLowerCase() === TIE_KEY.toLowerCase();
}

/** The tie a record's fence entries hold, wherever its line sits, or null. */
export function tieOf(fields: Readonly<Record<string, string>>): string | null {
	const key = Object.keys(fields).find(isTieKey);
	return key === undefined ? null : parseTie(fields[key] ?? '');
}

/** The kind a system declares under `id`, or null where it declares none. */
export function kindIn(system: Pick<CompendiumSystem, 'kinds'>, id: string): CompendiumKind | null {
	return system.kinds.find((kind) => tieKey(kind.id) === tieKey(id)) ?? null;
}

/** What each file says of a kind, in the order they are read. */
export function placesOf({ declared }: Pick<CompendiumSystem, 'declared'>, kind: string): readonly KindPlace[] {
	return declared.filter(({ id }) => tieKey(id) === tieKey(kind));
}

/** Every file of a book, the one named for its id first and the others by path. */
export function filesOf({ files }: Pick<CompendiumSystem, 'files'>, book: string): readonly EntryFile[] {
	return files.filter((one) => tieKey(one.book) === tieKey(book));
}

/** The file that has the name of a path kept from before, as it is called now, or null where the game has none. */
export function fileNow({ file, files, unread }: Pick<CompendiumSystem, 'file' | 'files' | 'unread'>, kept: string): string | null {
	return [{ file }, ...files, ...unread].find((one) => sameName(one.file, kept))?.file ?? null;
}

/** A problem as one line: the file, the entry, then what is wrong and the fix. */
export function problemText(problem: CompendiumProblem): string {
	const where =
		problem.entry === undefined ? problem.file : `${problem.file}, ${problem.entry}`;
	return `${where}: ${problem.said}`;
}

/** An entry with its book, as every sentence names one. */
export function entryTitle(entry: Pick<CompendiumEntry, 'name' | 'book'>): string {
	return `${entry.name} (${entry.book})`;
}

/** Why a layout's compendium opens nothing: no folder declares its id. */
export function missingSystem(id: string, folder: string, where?: string): string {
	return `No compendium called "${id}" is in "${folder}". Put its folder back, or choose another${where === undefined ? '' : ` ${where}`}.`;
}

/** Why a list picks nothing: its system declares no kind with this id. */
export function missingKind(system: Pick<SystemDeclaration, 'name'>, kind: string, where?: string): string {
	return `${system.name} has no kind called "${kind}". Choose one it has${where === undefined ? '' : ` ${where}`}.`;
}

/** Why an entry cannot be saved: the kind it is of was taken out of the system. */
export function kindGone(system: Pick<SystemDeclaration, 'name' | 'file'>, kind: string): string {
	return `${system.name} has no kind called "${kind}" any more. Put it back in ${system.file} or in a book, then try again.`;
}

/**
 * Why an entry that is in its file is not in the game. What the reader requires
 * of one is `entryIndex`'s, and the id is not in question, being what found it.
 */
export function leftOut(file: string, id: string): string {
	return `"${id}" is in ${file}, but the game leaves it out. Give it a name, and a kind the game has, in a text editor.`;
}

/** The file holding an entry the reader left out, or null where no file of its book has the id. */
export function leftOutIn(
	{ files, places }: Pick<CompendiumSystem, 'files' | 'places'>,
	book: string,
	id: string,
): string | null {
	if (places.has(tieKey(`${book}/${id}`))) return null;
	const file = filesOf({ files }, book).find(({ ids }) => ids.some((held) => tieKey(held) === tieKey(id)));
	return file?.file ?? null;
}

/** A parsed JSON object, read by own property only. */
class Fields {
	constructor(private readonly held: object) {}

	get(key: string): unknown {
		return Object.hasOwn(this.held, key)
			? (this.held as Record<string, unknown>)[key]
			: undefined;
	}

	/** A trimmed string, or `''` where there is none. */
	text(key: string): string {
		const value = this.get(key);
		return typeof value === 'string' ? value.trim() : '';
	}

	keys(): string[] {
		return Object.keys(this.held);
	}
}

function fieldsOf(value: unknown): Fields | null {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? new Fields(value)
		: null;
}

/** What some editors put in front of a file's text. The app hides it from a read, but not from one straight after a write. */
export const BYTE_ORDER_MARK = '\ufeff';

export const withoutMark = (whole: string): string => (whole.startsWith(BYTE_ORDER_MARK) ? whole.slice(1) : whole);

/** The text as a JSON object, or what stops it being one. */
function readObject(whole: string): Fields | string {
	const text = withoutMark(whole);
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		const offset = syntaxErrorOffset(text);
		const where = offset === null ? '' : ` at line ${lineAt(text, offset)}`;
		return `It is not valid JSON${where}. Fix it there, and what it holds is read again.`;
	}
	return fieldsOf(parsed) ?? 'It holds a list or a value. Put its contents inside { and }.';
}

const ID_RULE =
	'Use letters, digits, - and _, starting with a letter or a digit.';

/** A game's own file, or the one reason its system is not listed. */
export type SystemRead =
	| { ok: true; system: SystemDeclaration; problems: readonly CompendiumProblem[] }
	| { ok: false; problem: CompendiumProblem };

/** Read a game's own file. A broken kind or field loses only itself. */
export function readSystem(text: string, file: string): SystemRead {
	const refuse = (said: string): SystemRead => ({ ok: false, problem: { file, said } });
	const root = readObject(text);
	if (typeof root === 'string') return refuse(root);
	const named = fieldsOf(root.get('system'));
	const id = named?.text('id') ?? '';
	if (!isCompendiumId(id)) {
		return refuse(
			`It names no system. Give it "system": { "id": "…", "name": "…" }. ${ID_RULE}`,
		);
	}
	const rawKinds = root.get('kinds');
	if (!Array.isArray(rawKinds)) {
		return refuse('It declares no kinds. Add a "kinds" list, with one for each kind of entry.');
	}

	const problems: CompendiumProblem[] = [];
	// Named by its place in the system's folder, as a book is, and not by `file`, which may say the folder.
	const own = file.slice(file.lastIndexOf('/') + 1);
	const spelled = spellingOf(withoutMark(text));
	const report = (said: string): void => void problems.push({ file, said });
	const declared = readKinds(rawKinds as unknown[], spellingAt(spelled, 'kinds'), own, null, report);
	return {
		ok: true,
		system: {
			file: own,
			id,
			name: oneLine(named?.text('name') ?? '').name || id,
			kinds: mergeKinds(declared),
			declared,
			...listedIn(root, spelled, own, null, report),
			raw: root.get('system') as Record<string, unknown>,
		},
		problems,
	};
}

/** The variables a file lists. One whose list is no list lists none, and is still read for the rest. */
function listedIn(root: Fields, spelled: Spelling | undefined, file: string, book: string | null, report: (said: string) => void): Pick<SystemDeclaration, 'listed' | 'noList'> {
	const raw = root.get('variables');
	if (raw === undefined) return { listed: [], noList: [] };
	if (!Array.isArray(raw)) {
		report(NO_LIST);
		return { listed: [], noList: [file] };
	}
	return { listed: readVariables(raw as unknown[], spellingAt(spelled, 'variables'), file, book, report), noList: [] };
}

/** One file's `kinds`. A broken kind or field loses only itself. */
function readKinds(raw: readonly unknown[], spelled: Spelling | undefined, file: string, book: string | null, report: (said: string) => void): KindPlace[] {
	const kinds: KindPlace[] = [];
	raw.forEach((one, at) => {
		const kind = fieldsOf(one);
		const id = kind?.text('id') ?? '';
		if (kind === null || !isCompendiumId(id)) {
			report(`Kind ${at + 1} has no id that can be used, so it is left out. ${ID_RULE}`);
			return;
		}
		if (kinds.some((other) => tieKey(other.id) === tieKey(id))) {
			report(`Two kinds have the id "${id}". The first is used. Rename the other.`);
			return;
		}
		const name = oneLine(kind.text('name')).name;
		const rawFields = kind.get('fields');
		if (rawFields !== undefined && !Array.isArray(rawFields)) {
			report(`${name || id} holds "fields" that is not a list, so it has none. Make it a list.`);
		}
		const fields: KindField[] = [];
		(Array.isArray(rawFields) ? (rawFields as unknown[]) : []).forEach((rawField, index) => {
			const field = fieldsOf(rawField);
			const fieldId = field?.text('id') ?? '';
			if (field === null || !isCompendiumId(fieldId)) {
				report(
					`Field ${index + 1} of ${name || id} has no id that can be used, so it is left out. ${ID_RULE}`,
				);
				return;
			}
			if (fields.some((other) => other.id === fieldId)) {
				report(
					`${name || id} has two fields with the id "${fieldId}". The first is used. Rename the other.`,
				);
				return;
			}
			const type = KIND_FIELD_TYPES.find((held) => held === field.get('type'));
			if (type === undefined) {
				report(
					`The field "${fieldId}" of ${name || id} has no type that can be read, so it is left out. Use text, number, toggle, list or prose.`,
				);
				return;
			}
			fields.push({
				id: fieldId,
				name: oneLine(field.text('name')).name || fieldId,
				type,
				filter: field.get('filter') === true,
			});
		});
		const own = spellingAt(spelled, at);
		kinds.push({ file, book, id, name, fields, raw: one as Record<string, unknown>, ...(own === undefined ? {} : { spelled: own }) });
	});
	return kinds;
}

/**
 * The game's kinds out of what every file declares, its own file first and then
 * books as they are read. A kind declared again adds its fields after the ones there are.
 * Of a field declared twice the first is used, which is said only where the two
 * disagree on what it holds.
 */
function mergeKinds(
	declared: readonly KindPlace[],
	report: (file: string, said: string) => void = () => undefined,
): readonly CompendiumKind[] {
	const kinds = new Map<string, { id: string; name: string; fields: KindField[] }>();
	for (const { file, id, name, fields } of declared) {
		const key = tieKey(id);
		const kind = kinds.get(key) ?? { id, name: '', fields: [] };
		kinds.set(key, kind);
		if (kind.name === '') kind.name = name;
		for (const field of fields) {
			const first = kind.fields.find((one) => one.id === field.id);
			if (first === undefined) kind.fields.push(field);
			else if (first.type !== field.type) {
				report(file, `${kind.name || kind.id} already has a field called "${field.id}", as ${first.type}. That one is used, so remove yours.`);
			}
		}
	}
	return [...kinds.values()].map(({ id, name, fields }) => ({ id, name: name || id, fields }));
}

/** A file that is no book as it stands: what it holds is known only from its text. */
export interface UnreadFile {
	file: string;
	/** Nothing where the file could not be opened either. */
	text: string;
}

/** One entry file, read as far as its own text allows. */
export type BookFile =
	| {
			ok: true;
			file: string;
			book: { id: string; name: string; updates: string };
			/** The entries as parsed: which are usable depends on the system's kinds. */
			entries: readonly unknown[];
			/** How their numbers are spelled, where any is not as its value prints. */
			spelled?: Spelling;
			/** It holds something under `entries` that is no list, so nothing tells what is in it. */
			noEntries?: true;
			/** The kinds it declares, which add to the system's. */
			declared: readonly KindPlace[];
			/** The variables it lists, and itself where that is no list. */
			listed: readonly VariablePlace[];
			noList: readonly string[];
			/** What it holds under `import`, which nothing here reads. */
			imported?: unknown;
			problems: readonly CompendiumProblem[];
	  }
	| UnreadFile & {
			ok: false;
			/** It is about a game and no book: a copy of the game's own file, which is never read for one. */
			game?: true;
			problems: readonly CompendiumProblem[];
	  };

/** Read one entry file's text. `file` is its path inside the system's folder. */
export function readBook(text: string, file: string): BookFile {
	const refuse = (said: string): BookFile => ({ ok: false, file, text, ...(isSystemCopy(file) ? { game: true } : {}), problems: [{ file, said }] });
	const root = readObject(text);
	if (typeof root === 'string') return refuse(root);
	// Which file is the game's is not known here, so what is wrong is said by `assembleSystem`.
	if (root.get('book') === undefined && fieldsOf(root.get('system')) !== null) return { ok: false, file, text, game: true, problems: [] };
	const book = fieldsOf(root.get('book'));
	const id = book?.text('id') ?? '';
	if (book === null || !isCompendiumId(id)) {
		return refuse(
			`It names no book, so it is left out. Give it "book": { "id": "…", "name": "…" }. ${ID_RULE}`,
		);
	}
	const problems: CompendiumProblem[] = [];
	let updates = book.text('updates');
	if (book.get('updates') !== undefined && !isCompendiumId(updates)) {
		problems.push({
			file,
			said: 'Its "updates" is not a book\'s id, so it updates nothing. Write the id of the book it revises.',
		});
		updates = '';
	}
	const entries = root.get('entries');
	if (!Array.isArray(entries)) {
		problems.push({ file, said: 'It holds no entries. Add an "entries" list.' });
	}
	const kinds = root.get('kinds');
	if (kinds !== undefined && !Array.isArray(kinds)) {
		problems.push({ file, said: 'Its "kinds" is not a list, so it adds none. Make it a list.' });
	}
	const spelled = spellingOf(withoutMark(text));
	const ofEntries = spellingAt(spelled, 'entries');
	const report = (said: string): void => void problems.push({ file, said });
	return {
		ok: true,
		file,
		book: { id, name: oneLine(book.text('name')).name, updates },
		entries: Array.isArray(entries) ? (entries as unknown[]) : [],
		...(ofEntries === undefined ? {} : { spelled: ofEntries }),
		...(entries === undefined || Array.isArray(entries) ? {} : { noEntries: true as const }),
		declared: Array.isArray(kinds)
			? readKinds(kinds as unknown[], spellingAt(spelled, 'kinds'), file, id, report)
			: [],
		...listedIn(root, spelled, file, id, report),
		...(root.get('import') === undefined ? {} : { imported: root.get('import') }),
		problems,
	};
}

/**
 * Which of a file's entries the reader uses under `id`, or -1: the first that has
 * it, a name and a kind the system declares. A change goes to this one.
 */
export function entryIndex(
	entries: readonly unknown[],
	id: string,
	kinds: readonly CompendiumKind[],
): number {
	return entries.findIndex((raw) => {
		const entry = fieldsOf(raw);
		return (
			entry !== null &&
			tieKey(entry.text('id')) === tieKey(id) &&
			entry.text('name') !== '' &&
			kindIn({ kinds }, entry.text('kind')) !== null
		);
	});
}

/** What a value of each type has to be, as a problem says it. */
export const TYPE_RULE: Readonly<Record<KindFieldType, string>> = {
	text: 'text in quotation marks',
	number: 'a number with no quotation marks',
	toggle: 'true or false',
	list: 'a list of texts, such as ["One", "Two"]',
	prose: 'text in quotation marks',
};

/** A value of its field's type, null where it holds nothing, or undefined where it is wrong. */
export function typedEntryValue(raw: unknown, type: KindFieldType): EntryValue | null | undefined {
	switch (type) {
		case 'number':
			return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
		case 'toggle':
			return typeof raw === 'boolean' ? raw : undefined;
		case 'list': {
			if (!Array.isArray(raw)) return undefined;
			const items = raw as unknown[];
			if (!items.every((item): item is string => typeof item === 'string')) return undefined;
			const said = items.map((item) => item.trim()).filter((item) => item !== '');
			return said.length === 0 ? null : said;
		}
		default:
			if (typeof raw !== 'string') return undefined;
			return raw.trim() === '' ? null : raw;
	}
}

/** Read an entry's modifiers. One that cannot be read loses only itself. */
export function readModifiers(
	raw: unknown,
	report: (said: string) => void,
): EntryModifier[] {
	if (raw === undefined) return [];
	if (!Array.isArray(raw)) {
		report('Its "modifiers" is not a list, so it has none. Make it a list.');
		return [];
	}
	const modifiers: EntryModifier[] = [];
	(raw as unknown[]).forEach((one, at) => {
		const modifier = fieldsOf(one);
		const change = modifier?.text('change') ?? '';
		if (modifier === null || change === '') {
			report(
				`Modifier ${at + 1} has no "change", so it is left out. Write one, such as "armor += 2".`,
			);
			return;
		}
		if (holdsSeparator(change)) {
			report(
				`The modifier "${change}" holds a ;, so it is left out. Write each change as a modifier of its own.`,
			);
			return;
		}
		const part = parseModifierPart(change);
		if (part.kind !== 'typed') {
			report(
				`The modifier "${change}" names no value and operator, so it is left out. Write it as "armor += 2".`,
			);
			return;
		}
		const applies = modifier.get('applies');
		if (applies !== 'always' && applies !== 'while on') {
			report(
				`The modifier "${change}" does not say when it applies, so it is left out. Add "applies": "always" or "applies": "while on".`,
			);
			return;
		}
		modifiers.push({ effect: part.effect, applies });
	});
	return modifiers;
}

/** An entry with what working out its replacements still needs. */
interface PlacedEntry {
	entry: CompendiumEntry;
	/** The entry's own id and its book's, folded. */
	id: string;
	book: string;
	replaces: string;
	report: (said: string) => void;
}

/** The books over every file, the first that is read deciding where two disagree. */
function mergeBooks(
	files: readonly (BookFile & { ok: true })[],
	problems: CompendiumProblem[],
): Map<string, CompendiumBook> {
	const merged = new Map<
		string,
		{ id: string; name: string; named: string; updates: string; updated: string }
	>();
	for (const { file, book } of files) {
		const key = tieKey(book.id);
		const held = merged.get(key);
		if (held === undefined) {
			merged.set(key, {
				id: book.id,
				name: book.name,
				named: file,
				updates: book.updates,
				updated: file,
			});
			continue;
		}
		if (held.name === '') {
			held.name = book.name;
			held.named = file;
		} else if (book.name !== '' && book.name !== held.name) {
			problems.push({
				file,
				said: `It calls the book "${book.id}" "${book.name}", where ${held.named} calls it "${held.name}". The second is used. Make the two agree.`,
			});
		}
		if (held.updates === '') {
			held.updates = book.updates;
			held.updated = file;
		} else if (book.updates !== '' && tieKey(book.updates) !== tieKey(held.updates)) {
			problems.push({
				file,
				said: `It says "${book.id}" updates "${book.updates}", where ${held.updated} says "${held.updates}". The second is used. Make the two agree.`,
			});
		}
	}

	const books = new Map<string, CompendiumBook>();
	for (const [key, held] of merged) {
		if (held.name === '') {
			problems.push({
				file: held.named,
				said: `The book "${held.id}" has no name, so its id is shown. Add a "name" to it.`,
			});
		}
		// A book that updates itself, directly or around a loop, updates nothing.
		const seen = new Set([key]);
		let next = tieKey(held.updates);
		while (next !== '' && !seen.has(next)) {
			seen.add(next);
			next = tieKey(merged.get(next)?.updates ?? '');
		}
		const loops = next === key;
		if (loops) {
			problems.push({
				file: held.updated,
				said: `The book "${held.id}" updates itself by way of "${held.updates}", so that is ignored. Remove "updates" from the older book.`,
			});
			held.updates = '';
		}
		books.set(key, {
			id: held.id,
			name: held.name === '' ? held.id : held.name,
			...(held.updates === '' ? {} : { updates: held.updates }),
		});
	}
	return books;
}

/** The file that a copy is one of, and what tells it: its name, what it holds, or either of them where that file cannot be read. */
interface CopiedFrom {
	file: string;
	by: 'number' | 'entries' | 'broken';
}

const sideOf = ({ file, book, entries }: BookFile & { ok: true }): CopySide => ({
	file,
	book: book.id,
	ids: entries.flatMap((raw) => fieldsOf(raw)?.text('id') || []),
	count: entries.length,
});

/**
 * Which of a game's files, in the order they are read, are copies of another of
 * them. A copy of a copy is one of the file that is used. **Where that one cannot be
 * read, its copy is left out all the same**: what was saved there would be gone from
 * the game once the other was fixed. What such a file holds is told by the ids in its
 * text.
 *
 * What a file holds is compared with the files that are used and no others. Entries
 * moved into a new part of a book are in an old copy of it still, and are used.
 */
function copiesAmong(files: readonly BookFile[]): ReadonlyMap<string, CopiedFrom> {
	const copies = new Map<string, CopiedFrom>();
	const before: CopySide[] = [];
	/** The files that cannot be read and name a book, with their ids. Kept by book, since each asks for its whole text. */
	const unread = new Map<string, readonly CopySide[]>();
	const unreadOf = (book: string): readonly CopySide[] => {
		const key = tieKey(book);
		const its = unread.get(key) ?? files.flatMap((one): CopySide[] => {
			if (one.ok || one.game === true || !namesBook(one, book)) return [];
			const ids = [...entryIdsIn(one.text, book)];
			return [{ file: one.file, book, ids, count: ids.length }];
		});
		unread.set(key, its);
		return its;
	};
	for (const file of files) {
		if (!file.ok) continue;
		const side = sideOf(file);
		const numbered = before.find((one) => isNumberedCopy(side, one))?.file;
		const broken = unreadOf(side.book).find((one) => isNumberedCopy(side, one) || isRenamedCopy(side, one));
		const renamed = before.find((one) => !copies.has(one.file) && isRenamedCopy(side, one))?.file;
		if (numbered !== undefined) {
			const from = copies.get(numbered);
			copies.set(file.file, from?.by === 'broken' ? from : { file: from?.file ?? numbered, by: 'number' });
		} else if (broken !== undefined) {
			copies.set(file.file, { file: broken.file, by: 'broken' });
		} else if (renamed !== undefined) {
			copies.set(file.file, { file: renamed, by: 'entries' });
		}
		before.push(side);
	}
	return copies;
}

/** Why a copy is left out. One told by its name alone may be a part of the book, so it says how that is read. */
function copySaid(copy: string, { file, by }: CopiedFrom): string {
	if (by === 'broken') return `It may be a copy of ${file}, which cannot be read, so it is not used or changed. Fix that file, or delete it to use this one.`;
	const said = `It looks like a copy of ${file}, so it is not used or changed. Keep it as a backup, or delete it. To use it instead, delete the other file.`;
	if (by === 'entries') return said;
	const which = / \d+$/.test(withoutEnding(copy)) ? 'it' : 'its folder';
	return `${said} If it is another part of the book, give ${which} a name without the number at the end.`;
}

/** An entry left out because its id is taken, and the file that has it. */
interface Repeated {
	problem: CompendiumProblem;
	id: string;
	first: string;
}

/**
 * One line in place of the many a file gives that holds another one over again.
 * Anything less is a slip in one entry or two, and each of those is named.
 */
function gatherRepeated(problems: CompendiumProblem[], file: string, count: number, repeated: readonly Repeated[]): void {
	for (const first of new Set(repeated.map((one) => one.first))) {
		const its = repeated.filter((one) => one.first === first);
		if (first === file || new Set(its.map(({ id }) => id)).size < MANY_SHARED || !isMostly(its.length, count)) continue;
		const said = `${its.length} of its ${count} entries are already in ${first}, which is used, so these are left out. If one of the two is a copy, delete it or move it out of the game's folder. If not, give these entries ids of their own.`;
		const gathered = new Set(its.map(({ problem }) => problem));
		const at = problems.findIndex((one) => gathered.has(one));
		const kept = problems.slice(at).filter((one) => !gathered.has(one));
		problems.splice(at, problems.length - at, { file, said }, ...kept);
	}
}

/**
 * One system out of its declaration and every entry file its folder's names mean.
 *
 * `declared` is what reading the game's own file reported, and which files were left
 * out for another of their name, carried so the picker names every fault in one list.
 */
export function assembleSystem(
	system: SystemDeclaration,
	read: readonly BookFile[],
	declared: readonly CompendiumProblem[] = [],
): CompendiumSystem {
	const every = inBookOrder(read, ({ file }) => file, (one) => (one.ok ? one.book.id : null));
	const copies = copiesAmong(every);
	const files = every.filter(({ file }) => !copies.has(file));
	const problems: CompendiumProblem[] = [
		...declared,
		...every.flatMap((one): readonly CompendiumProblem[] => {
			const { file } = one;
			const from = copies.get(file);
			if (from !== undefined) return [{ file, said: copySaid(file, from) }];
			if (one.ok || one.game !== true || one.problems.length > 0) return one.problems;
			return [{ file, said: `It describes a game, and only ${system.file} does that in this folder, so it is not used. If it is a copy, keep it as a backup, or delete it. If it is another game, put it in a folder of its own and name it ${SYSTEM_FILE}.` }];
		}),
	];
	const good = files.filter((file): file is BookFile & { ok: true } => file.ok);
	const books = mergeBooks(good, problems);
	const everyKind = [...system.declared, ...good.flatMap((file) => file.declared)];
	const merged = mergeKinds(everyKind, (file, said) => void problems.push({ file, said }));
	const kinds = new Map(merged.map((kind) => [tieKey(kind.id), kind]));

	const placed: PlacedEntry[] = [];
	const byTie = new Map<string, CompendiumEntry>();
	const places = new Map<string, EntryPlace>();
	const unreadParts: UnreadPart[] = [];
	/** Undeclared fields, once a file and kind rather than once an entry. */
	const undeclared = new Set<string>();
	for (const { file, book, entries, spelled, noEntries } of good) {
		if (noEntries === true) unreadParts.push({ file, entry: null, what: 'file' });
		const bookKey = tieKey(book.id);
		const repeated: Repeated[] = [];
		entries.forEach((raw, at) => {
			const fields = fieldsOf(raw);
			const id = fields?.text('id') ?? '';
			const { name, broken } = oneLine(fields?.text('name') ?? '');
			const entry = name !== '' ? `"${name}"` : id !== '' ? `"${id}"` : `entry ${at + 1}`;
			const report = (said: string): void => void problems.push({ file, entry, said });
			const lose = (what: UnreadPart['what']): void => void unreadParts.push({ file, entry: name || id || `Entry ${at + 1}`, what });
			// One with no modifiers uses no name, whatever stopped it being read.
			const leaveOut = (said: string): void => {
				report(said);
				if (fields === null || fields.get('modifiers') !== undefined) lose('entry');
			};
			if (fields === null) {
				leaveOut('It is not an entry, so it is left out. Put its contents inside { and }.');
				return;
			}
			if (!isCompendiumId(id)) {
				leaveOut(
					id === ''
						? `It has no id, so it is left out. Add an "id". ${ID_RULE}`
						: `The id "${id}" cannot be used, so it is left out. ${ID_RULE}`,
				);
				return;
			}
			if (name === '') {
				leaveOut('It has no name, so it is left out. Add a "name".');
				return;
			}
			const kindId = fields.text('kind');
			const kind = kinds.get(tieKey(kindId));
			if (kind === undefined) {
				leaveOut(
					kindId === ''
						? 'It has no kind, so it is left out. Add a "kind" the game has.'
						: `${system.name} has no kind called "${kindId}", so it is left out. Use a kind it has, or add the file that declares this one.`,
				);
				return;
			}
			const tie = `${book.id}/${id}`;
			const first = places.get(tieKey(tie));
			if (first !== undefined) {
				const problem = { file, entry, said: `The id "${tie}" is already used in ${first.file}, so this one is left out. Give it an id of its own.` };
				problems.push(problem);
				if (fields.get('modifiers') !== undefined) lose('entry');
				repeated.push({ problem, id: tieKey(id), first: first.file });
				return;
			}
			if (broken) report('Its name holds a line break, which is read as a space. Put it on one line.');

			const values = new Map<string, EntryValue>();
			const rawValues = fieldsOf(fields.get('fields'));
			if (rawValues === null && fields.get('fields') !== undefined) {
				report('Its "fields" is not a set of named values, so it has none. Put them inside { and }.');
			}
			for (const key of rawValues?.keys() ?? []) {
				const field = kind.fields.find((one) => one.id === key);
				if (field === undefined) {
					const once = JSON.stringify([file, kind.id, key]);
					if (undeclared.has(once)) continue;
					undeclared.add(once);
					report(
						`${kind.name} has no field called "${key}", so it is not shown. Use a field it has, or add the file that declares this one.`,
					);
					continue;
				}
				const value = typedEntryValue(rawValues?.get(key), field.type);
				if (value === undefined) {
					report(`${field.name} is not ${TYPE_RULE[field.type]}, so it is left out. Correct it.`);
					continue;
				}
				if (value === null) continue;
				// As a pick reads it, with math left open made text, which would hide the block. But a pick
				// rewrites tags first, so with one of those this may name a block wrongly, or miss one.
				if (field.type === 'prose' && openFenceAtEnd(plainMath(String(value).replace(/\r\n?/g, '\n'))) !== null) {
					report(
						`${field.name} opens a code block and never closes it. A pick closes it. Close it here to choose where.`,
					);
				}
				values.set(key, value);
			}

			const replaces = fields.text('replaces');
			const made: CompendiumEntry = {
				tie,
				book: books.get(bookKey)?.name ?? book.id,
				kind: kind.id,
				name,
				values,
				modifiers: readModifiers(fields.get('modifiers'), (said) => {
					report(said);
					lose('modifier');
				}),
			};
			if (fields.get('replaces') !== undefined && parseTie(replaces) === null) {
				report(
					'Its "replaces" does not name an entry, so it replaces nothing. Write the other entry\'s book and id, such as "core-rules/ember-lash".',
				);
			}
			byTie.set(tieKey(tie), made);
			const own = spellingAt(spelled, at);
			places.set(tieKey(tie), {
				file,
				book: book.id,
				id,
				raw: raw as Record<string, unknown>,
				...(own === undefined ? {} : { spelled: own }),
			});
			placed.push({
				entry: made,
				id: tieKey(id),
				book: bookKey,
				replaces: parseTie(replaces) ?? '',
				report,
			});
		});
		gatherRepeated(problems, file, entries.length, repeated);
	}

	const listed = [...system.listed, ...good.flatMap((file) => file.listed)];
	return {
		...system,
		kinds: merged,
		listed,
		noList: [...system.noList, ...good.flatMap((file) => file.noList)],
		variables: usedVariables(listed),
		unreadParts,
		declared: everyKind,
		books: [...books.values()],
		files: good.map(({ file, book, entries, imported }) => ({
			file,
			book: book.id,
			ids: entries.flatMap((raw) => fieldsOf(raw)?.text('id') || []),
			kinds: entries.flatMap((raw) => fieldsOf(raw)?.text('kind') || []),
			...(imported === undefined ? {} : { imported }),
		})),
		copies: [...copies.keys()],
		unread: files.flatMap((one) => (one.ok || one.game === true ? [] : [{ file: one.file, text: one.text }])),
		places,
		entries: placed.map(({ entry }) => entry),
		byTie,
		...linkReplacements(placed, books, byTie),
		problems,
	};
}

/**
 * What replaces what, from `replaces` and from a book that updates another.
 *
 * **A link to an absent book is kept**, so a record tied to the old entry can
 * still say what replaced it. A link that would close a loop is reported and
 * dropped, which is why every walk below ends.
 */
function linkReplacements(
	placed: readonly PlacedEntry[],
	books: ReadonlyMap<string, CompendiumBook>,
	byTie: ReadonlyMap<string, CompendiumEntry>,
): Pick<CompendiumSystem, 'replacedBy' | 'replaces'> {
	const replacedBy = new Map<string, CompendiumEntry[]>();
	const replaces = new Map<string, string[]>();

	/** Whether following replacements from `from` reaches `to`. */
	const reaches = (from: string, to: string): boolean => {
		const seen = new Set<string>();
		const waiting = [from];
		for (let at = waiting.pop(); at !== undefined; at = waiting.pop()) {
			if (at === to) return true;
			if (seen.has(at)) continue;
			seen.add(at);
			for (const next of replacedBy.get(at) ?? []) waiting.push(tieKey(next.tie));
		}
		return false;
	};
	const link = (one: PlacedEntry, old: string): void => {
		const from = tieKey(old);
		const to = tieKey(one.entry.tie);
		const already = replaces.get(to) ?? [];
		if (already.some((tie) => tieKey(tie) === from)) return;
		if (reaches(to, from)) {
			one.report(
				`It replaces "${old}", which already comes after it, so that is ignored. Remove "replaces" from the older entry.`,
			);
			return;
		}
		replacedBy.set(from, [...(replacedBy.get(from) ?? []), one.entry]);
		replaces.set(to, [...already, byTie.get(from)?.tie ?? old]);
	};

	for (const one of placed) {
		if (one.replaces !== '') {
			const old = byTie.get(tieKey(one.replaces));
			const book = one.replaces.slice(0, one.replaces.indexOf('/'));
			if (old !== undefined && old.kind !== one.entry.kind) {
				one.report(
					`It replaces "${one.replaces}", which is another kind of entry, so that is ignored. Name one of the same kind.`,
				);
			} else {
				if (old === undefined && books.has(tieKey(book))) {
					one.report(
						`It replaces "${one.replaces}", which that book does not have. Correct the id, or remove "replaces".`,
					);
				}
				link(one, one.replaces);
			}
		}
		/*
		 * The older entry is the nearest one up the chain of updated books, so a
		 * third printing revises an entry the second left alone. Where the chain
		 * reaches a book that is not here, the link is to that book's.
		 */
		let older = books.get(one.book)?.updates;
		while (older !== undefined) {
			const book = books.get(tieKey(older));
			const tie = `${older}/${one.entry.tie.slice(one.entry.tie.indexOf('/') + 1)}`;
			const old = byTie.get(tieKey(tie));
			if (book === undefined || old !== undefined) {
				if (old === undefined || old.kind === one.entry.kind) link(one, tie);
				break;
			}
			older = book.updates;
		}
	}
	return { replacedBy, replaces };
}

/** Whether the picker keeps this entry behind **Show replaced entries**. */
export function isReplaced(system: CompendiumSystem, tie: string): boolean {
	return (system.replacedBy.get(tieKey(tie)) ?? []).length > 0;
}

/** By name, and then by book, which is the order a sentence names entries in. */
export function byNameThenBook(left: CompendiumEntry, right: CompendiumEntry): number {
	return left.name.localeCompare(right.name) || left.book.localeCompare(right.book);
}

/**
 * What stands in place of an entry now: the last entry of every branch that
 * replaced it, each once. Empty where nothing did, and answered for an entry
 * whose book is not here.
 */
export function replacementsOf(
	system: CompendiumSystem,
	tie: string,
): readonly CompendiumEntry[] {
	const found = new Set<CompendiumEntry>();
	const seen = new Set<string>();
	const waiting = [...(system.replacedBy.get(tieKey(tie)) ?? [])];
	for (let entry = waiting.pop(); entry !== undefined; entry = waiting.pop()) {
		const key = tieKey(entry.tie);
		if (seen.has(key)) continue;
		seen.add(key);
		const next = system.replacedBy.get(key) ?? [];
		if (next.length === 0) found.add(entry);
		waiting.push(...next);
	}
	return [...found].sort(byNameThenBook);
}

/** Every tie this entry replaced, directly or through a chain, each once. */
export function replacedTies(system: CompendiumSystem, tie: string): readonly string[] {
	const found = new Map<string, string>();
	const waiting = [...(system.replaces.get(tieKey(tie)) ?? [])];
	for (let old = waiting.shift(); old !== undefined; old = waiting.shift()) {
		const key = tieKey(old);
		if (found.has(key)) continue;
		found.set(key, old);
		waiting.push(...(system.replaces.get(key) ?? []));
	}
	return [...found.values()];
}

/** The entry a tie names, or null where it is gone. */
export function entryFor(system: CompendiumSystem, tie: string): CompendiumEntry | null {
	return system.byTie.get(tieKey(tie)) ?? null;
}
