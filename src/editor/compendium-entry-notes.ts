/*
 * What an entry's form says about its values: what the entry it replaces says
 * now, what its file came to say, and what it holds that no field shows
 * (`docs/features/compendium-entry-editor.md`, **Q7**, **Q8**). **It is in two places**:
 * what changes what is offered is over the fields, and what is good to know after them.
 *
 * All of it is worked out from what is held each time it is said, so none of it is
 * stored and none goes out of date. A press beside a line is the form's to answer
 * (`NotePresses`).
 */

import type { OpenSystem } from '../compendiums';
import { EntryPlace, entryTitle, KindPlace, nameOnOneLine, parseTie, placesOf, tieKey } from '../parse/compendium';
import { ENTRY_KEYS, isJsonObject, JsonObject } from '../parse/compendium-edit';
import {
	emptyValue,
	fieldSpelling,
	modifierJson,
	modifiersIn,
	rawField,
	sameModifiers,
	Source,
	typedFrom,
	TypedModifier,
	TypedValue,
	untouchedModifiers,
	valueOf,
} from '../parse/compendium-typed';
import { sameJson } from '../parse/json-splice';
import { series } from '../parse/spelled';
import { KindField } from '../types';
import { typeOfValue } from '../parse/compendium-typed-kind';
import { TYPE_SAID } from './compendium-kind-costs';
import type { EntrySession } from './compendium-entry-session';
import { bookOf } from './compendium-book-facts';
import { unlessTyped } from './compendium-form-answers';
import { FormField, LineContent } from './compendium-form-field';
import { drawButton, heldName, saidModifiers, saidValue } from './compendium-page';
import { holdsBreak } from './compendium-text-field';

/** What the buttons beside these lines ask of the form. */
export interface NotePresses {
	stopReplacing: (tie: string) => void;
	/** Take a field's value from the original. */
	useField: (field: KindField, value: TypedValue, book: string) => void;
	useModifiers: (theirs: readonly TypedModifier[], book: string) => void;
}

/** What each type is, of a value that was one and is kept as another. */
const SAID = { ...TYPE_SAID, list: 'a list' } as const;

interface Original {
	tie: string;
	place: EntryPlace | null;
	entry: ReturnType<typeof entryOf>;
}

function entryOf({ system }: OpenSystem, tie: string): { name: string; book: string } | null {
	return system.byTie.get(tieKey(tie)) ?? null;
}

/** The entry this one replaces, as things stand. */
function originalOf({ draft: { base, typed }, now: { opened } }: EntrySession): Original | null {
	const tie = typeof base.replaces === 'string' && typed.stopReplacing !== true ? parseTie(base.replaces) : null;
	return tie === null ? null : { tie, place: opened.system.places.get(tieKey(tie)) ?? null, entry: entryOf(opened, tie) };
}

/** Every other entry replacing the same one. */
function otherVersions({ draft, now }: EntrySession, tie: string): readonly { tie: string; name: string; book: string }[] {
	const self = draft.id === null ? null : tieKey(`${draft.book.id}/${draft.id}`);
	return (now.opened.system.replacedBy.get(tieKey(tie)) ?? []).filter((other) => tieKey(other.tie) !== self);
}

/**
 * What whoever is sent this entry's book needs besides it: another book, where
 * that alone declares its kind, or a field it fills in.
 */
function neededWith(session: EntrySession): readonly string[] {
	const { draft, kind, system } = session;
	if (kind === null) return [];
	const places = placesOf(system, kind.id);
	const own = tieKey(draft.book.id);
	/** The books that declare it, where neither the game nor this entry's book does. */
	const from = (declaring: readonly KindPlace[]): string | null => {
		const [first] = declaring;
		return first === undefined || declaring.some(({ book }) => book === null || (draft.newBook !== true && tieKey(book) === own)) ? null : first.book;
	};
	const by = new Map<string, string[]>();
	const add = (book: string | null, name: string): void => {
		if (book !== null) by.set(book, [...(by.get(book) ?? []), name]);
	};
	add(from(places), kind.name);
	for (const field of kind.fields) {
		const book = from(places.filter(({ fields }) => fields.some(({ id }) => id === field.id)));
		// The kind's own book is named already.
		if (session.current(field) !== undefined && (book === null || !by.has(book) || by.get(book)?.[0] !== kind.name)) add(book, field.name);
	}
	const sent = draft.book.name.trim() === '' ? 'this book' : draft.book.name;
	return [...by].map(([book, names]) => {
		const name = system.books.find(({ id }) => tieKey(id) === tieKey(book))?.name ?? book;
		return `${series(names)} ${names.length === 1 ? 'is' : 'are'} declared in ${name}. Anyone you send ${sent} to needs ${name} too.`;
	});
}

/** What a delete leaves behind. */
export function deletingSaid(session: EntrySession): string {
	const original = originalOf(session);
	const alone = original?.entry != null && otherVersions(session, original.tie).length === 0;
	return `Characters who picked it keep it.${alone && original?.entry != null ? ` ${entryTitle(original.entry)} is offered again.` : ''}`;
}

export function sayOfName(session: EntrySession, field: FormField): void {
	const { draft, question } = session;
	const one = nameOnOneLine(session.nameHeld);
	const { system } = session.now.opened;
	const self = draft.id === null ? null : tieKey(`${draft.book.id}/${draft.id}`);
	const twin = system.entries.some(
		({ tie, name: other, kind }) =>
			tieKey(tie) !== self &&
			bookOf(tie) === tieKey(draft.book.id) &&
			tieKey(kind) === tieKey(draft.kind) &&
			one !== '' &&
			other.toLowerCase() === one.toLowerCase(),
	);
	field.say('hint', twin && draft.newBook !== true ? `${draft.book.name} already has a ${session.noun} called ${one}.` : null);
	field.say(
		'now',
		question?.ask === 'changed' && question.differs.name
			? unlessTyped({ text: `The file now says ${heldName(question.now, 'nothing')}` }, draft.typed.name)
			: null,
	);
}

/** What it replaces, which changes what the picker offers. `title` takes focus where nothing here can. */
export function paintReplaces(session: EntrySession, about: HTMLElement, title: HTMLElement, { stopReplacing }: Pick<NotePresses, 'stopReplacing'>): void {
	const { draft } = session;
	const { system } = session.now.opened;
	const had = about.contains(about.ownerDocument.activeElement);
	about.empty();
	const line = (text: string): HTMLElement => about.createDiv({ text });
	if (draft.typed.stopReplacing === true) line(`Once saved, it no longer replaces ${String(draft.base.replaces)}.`);
	const original = originalOf(session);
	if (original !== null) {
		const { tie, entry } = original;
		const [bookId = ''] = tie.split('/');
		const book = system.books.find(({ id }) => tieKey(id) === tieKey(bookId));
		if (entry !== null) {
			line(`Replaces ${entryTitle(entry)}`);
			for (const other of otherVersions(session, tie)) line(`${entryTitle(other)} also replaces ${entryTitle(entry)}.`);
		} else if (book !== undefined) {
			const gone = line(`${tie} is not in ${book.name} any more. `);
			drawButton(gone, 'Stop replacing it', () => stopReplacing(tie));
		}
	}
	if (had) (about.querySelector('button') ?? title).focus();
}

/** What is only good to know: what another person needs besides its book, and what it holds that no field shows. */
export function paintNotes(session: EntrySession, notes: HTMLElement): void {
	const { draft, kind } = session;
	notes.empty();
	const line = (text: string): void => void notes.createDiv({ text });
	for (const said of neededWith(session)) line(said);
	const { fields } = draft.base;
	const known = new Set(kind?.fields.map(({ id }) => id));
	const more = [
		...(isJsonObject(fields) ? Object.keys(fields).filter((id) => !known.has(id)) : []),
		...Object.keys(draft.base).filter((key) => !ENTRY_KEYS.includes(key)),
	];
	if (more.length > 0) {
		line(`This entry also holds ${series(more)}, which no field shows. Saving keeps ${more.length === 1 ? 'it' : 'them'}.`);
	}
}

/** What the original says and what the file now says, under each field. */
export function sayOfFields(session: EntrySession, fields: ReadonlyMap<string, FormField>, presses: Pick<NotePresses, 'useField'>): void {
	const { question, draft, kind } = session;
	const original = originalOf(session);
	const file = question?.ask === 'changed' ? question : null;
	for (const field of kind?.fields ?? []) {
		const made = fields.get(field.id);
		if (made === undefined) continue;
		made.say('original', original?.place == null ? null : originalSays(session, field, original.place, original.entry?.book ?? '', presses));
		const wrong = draft.typed.fields?.[field.id] === undefined && valueOf(draft.base, field).wrong === true;
		const kept = session.convertedIn(field);
		made.say(
			'now',
			file?.differs.fields.includes(field.id) === true
				? unlessTyped(said('The file now says', field, file.now), draft.typed.fields?.[field.id])
				: kept !== null
					? `Was ${SAID[typeOfValue(rawField(draft.base, field.id))]}. Save to keep it as ${SAID[field.type]}.`
				: wrong
					? `The file holds ${JSON.stringify(rawField(draft.base, field.id))} here, which is not ${TYPE_SAID[field.type]}. It stays in the file until this is filled in.`
					: null,
		);
	}
}

function originalSays(session: EntrySession, field: KindField, { raw, spelled }: Source, book: string, { useField }: Pick<NotePresses, 'useField'>): LineContent | null {
	const theirs = valueOf(raw, field);
	if (theirs.wrong === true) return null;
	// Both as they are read, so space the reader drops is no difference.
	const mine = valueOf(session.withField(field), field);
	if (mine.wrong !== true && sameJson(mine.value ?? null, theirs.value ?? null)) return null;
	const value = theirs.value === undefined ? emptyValue(field.type) : typedFrom(field.type, theirs.value, fieldSpelling(spelled, field.id));
	return {
		...said(`${book} says`, field, raw),
		button: { text: 'Use this', name: `Use this ${field.name} of ${book}`, press: () => useField(field, value, book) },
	};
}

/** The same two of the modifiers, as one field. */
export function sayOfModifiers(session: EntrySession, field: FormField, { useModifiers }: Pick<NotePresses, 'useModifiers'>): void {
	const { question, draft } = session;
	const original = originalOf(session);
	const book = original?.entry?.book ?? '';
	const held = (draft.typed.modifiers ?? untouchedModifiers(draft.base)).map(modifierJson);
	const place = original?.place ?? null;
	const theirs = place === null ? [] : modifiersIn(place.raw);
	field.say(
		'original',
		place === null || sameModifiers(held, theirs) ? null : modifiersSay(book, theirs, `${book} has no modifiers`, {
			text: 'Use these',
			name: `Use these modifiers of ${book}`,
			press: () => useModifiers(untouchedModifiers(place.raw, place.spelled), book),
		}),
	);
	field.say(
		'now',
		question?.ask === 'changed' && question.differs.modifiers
			? unlessTyped(modifiersSay('The file now', modifiersIn(question.now), 'The file now has no modifiers'), draft.typed.modifiers)
			: null,
	);
}

/** Text typed in a field the kind no longer has. One it has as another type says so itself (`compendium-value-field.ts`). */
export function paintLeftover({ draft, kind, question }: EntrySession, leftover: HTMLElement): void {
	leftover.empty();
	const quote = (text: string): void => void leftover.createDiv({ cls: 'sheetsmith-compendium-editor-quoted', text });
	for (const [id, typed] of Object.entries(draft.typed.fields ?? {})) {
		if (kind?.fields.some((field) => field.id === id) === true) continue;
		const { value } = typed;
		const text = value === null ? 'nothing' : typeof value === 'object' ? value.join(', ') : typeof value === 'boolean' ? saidValue(value) : value;
		leftover.createDiv({ text: `You typed this in "${id}", which has no field here now. Saving keeps it in the file.` });
		quote(text);
		if (question?.ask !== 'changed' || !question.differs.fields.includes(id)) continue;
		const now = rawField(question.now, id);
		const short = typeof now !== 'string' || !holdsBreak(now);
		const inFile = now === undefined ? 'nothing' : typeof now === 'string' ? now : JSON.stringify(now);
		leftover.createDiv({ text: short ? `The file now says ${inFile}` : 'The file now says' });
		if (!short) quote(inFile);
	}
}

/** What somebody else's entry says in a field: on the line, or under it where it is long. */
function said(who: string, field: KindField, raw: JsonObject): LineContent {
	const { value } = valueOf(raw, field);
	if (value === undefined) return { text: who.endsWith('says') ? `${who} nothing` : who };
	const text = saidValue(value);
	return field.type === 'prose' || holdsBreak(text) ? { text: who, quoted: text } : { text: `${who} ${text}` };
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
