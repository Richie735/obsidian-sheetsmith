/*
 * What an entry's form asks of its file and its draft: a save, a delete, a
 * discard, and what comes of each
 * (`docs/features/compendium-entry-editor.md`, **Q8** to **Q10**).
 *
 * **The form may be closed before what it asked for is over**, so what is typed
 * is read again from the store after every wait, and an answer nobody is there to
 * see is said in a notice.
 */

import { Notice } from 'obsidian';
import { DeletedEntry, EntryDraft, entryTag, isSaved, newTag } from '../compendium-drafts';
import type { SaveOutcome } from '../compendium-writer';
import { nameOnOneLine, tieKey } from '../parse/compendium';
import type { JsonObject } from '../parse/compendium-edit';
import { comparedFields, differenceOf, EntryDifference, isUntouched, settled } from '../parse/compendium-typed';
import { sameJson } from '../parse/json-splice';
import { offerUndo } from '../ui/undo-notice';
import type { EntrySession } from './compendium-entry-session';
import { offerDraft } from './compendium-entry-undo';
import type { PageHost } from './compendium-page';

const NOTHING_DIFFERS: EntryDifference = { name: false, kind: false, replaces: false, fields: [], modifiers: false };

/** Write what is typed, which the form has checked. `again` puts back an entry that is gone. */
export async function saveEntry(session: EntrySession, again: boolean): Promise<void> {
	const { drafts, writer } = session.host;
	const { opened } = session.now;
	const asked = session.draft.newBook === true
		? { ...session.draft, book: writer.newBook(opened, session.draft.book.name.trim()) }
		: session.draft;
	session.draft = asked;
	session.refusal = null;
	await drafts.writing(asked.tag, async () => {
		const outcome = await writer.save({
			...asked,
			again,
			// Unsaved text for an entry that left the file is kept by its id, and one taking that would take its place.
			besides: drafts
				.of(asked.system)
				.flatMap(({ tag, book, id }) => (id !== null && tag !== asked.tag && tieKey(book.id) === tieKey(asked.book.id) ? [id] : [])),
			reserve: (id, book) => {
				session.draft = { ...session.latest, book, pending: id };
				drafts.keep(session.draft, session);
				drafts.flush();
			},
		});
		await saved(session, asked, outcome);
	}, session);
	session.catchUp();
}

async function saved(session: EntrySession, asked: EntryDraft, outcome: SaveOutcome): Promise<void> {
	const { host } = session;
	if (outcome.state === 'saved') {
		const { book, id, file, entry } = outcome;
		const tag = entryTag(asked.system, book.id, id);
		// What was typed while it was being written is not in the file yet, in whichever form that was.
		const { typed } = session.latest;
		session.draft = { tag, system: asked.system, kind: asked.kind, book, file, id, base: entry, typed: settled(typed, entry) };
		if (!session.untouched) host.drafts.keep(session.draft, session);
		if (tag !== asked.tag) host.drafts.flush();
		if (tag !== asked.tag || session.untouched) host.drafts.becomes(asked.tag, session.draft, session);
		host.drafts.savedTo(asked.system, book.id);
		if (asked.newBook === true) joinBook(host, asked, book);
		session.question = null;
		session.standing = null;
		session.behind = true;
		host.say(`Saved in ${file}`);
		if (session.closed) return;
		if (tag !== asked.tag) {
			session.view.draw();
			host.moved(session.shown);
		} else if (isUntouched(typed)) session.view.draw();
		else session.view.paint();
		return;
	}
	await settleTyped(session);
	if (outcome.state === 'changed') {
		session.question = {
			ask: 'changed',
			file: outcome.file,
			now: outcome.now,
			differs: differenceOf(session.draft.base, outcome.now, comparedFields(session.kind, session.draft.typed)) ?? NOTHING_DIFFERS,
		};
	} else if (outcome.state === 'gone') session.question = { ask: 'gone', file: outcome.file };
	else {
		session.refusal = {
			what: 'saved',
			said: `Not saved. ${outcome.said}`,
			...(outcome.state === 'failed' ? { then: 'again' } : outcome.why === 'mark' ? { then: 'mark' } : {}),
		};
	}
	answer(session, 'Not saved.');
}

/**
 * Once a write did not happen, let go of text the file says already, which was
 * kept while that was not known. The file is asked, since the form's idea of it
 * is from before.
 */
async function settleTyped(session: EntrySession): Promise<void> {
	const { drafts, compendiums } = session.host;
	const opened = await compendiums.openAt(session.draft.system).catch(() => null);
	const { latest } = session;
	if (opened !== null && latest.id !== null && !isUntouched(latest.typed) && isSaved(latest, opened.system)) {
		drafts.drop(latest.tag, session);
		session.behind = true;
	}
	session.draft = session.latest;
}

/** Show why a press came to nothing, or say it where the form is closed. */
function answer(session: EntrySession, nothing: string): void {
	if (!session.closed) {
		session.view.answer();
		return;
	}
	const { host, refusal, question } = session;
	const sentence = refusal?.said ?? `${nothing} ${question === null ? '' : session.questionSaid(question)}`;
	new Notice(sentence);
	host.say(sentence);
}

/** Drop what is typed, and offer it back. */
export function discardTyped(session: EntrySession): void {
	const { host } = session;
	const before = session.draft;
	const sentence = discardedSaid(session);
	const typed = !session.untouched;
	host.drafts.drop(before.tag, session);
	session.draft = { ...before, typed: {} };
	session.refusal = null;
	if (typed) offerDraft(session, sentence, before);
	if (before.id === null || session.question?.ask === 'gone') {
		host.leave();
		return;
	}
	session.question = null;
	session.settle(true);
	session.view.draw();
	session.view.focus();
}

/** The same, onto the entry as the question read it, which may be newer than what was read here. */
export function discardOnto(session: EntrySession, now: JsonObject): void {
	const before = session.draft;
	const sentence = discardedSaid(session);
	session.refusal = null;
	session.useNow(now);
	session.view.focus();
	offerDraft(session, sentence, before);
}

function discardedSaid({ draft, entryName, kindNoun }: EntrySession): string {
	const name = nameOnOneLine(draft.typed.name ?? '');
	return `Discarded what you typed in ${draft.id !== null ? entryName : name === '' ? `a new ${kindNoun}` : name}.`;
}

/** Delete the entry. What brings it back is kept first, and offered after. */
export async function deleteEntry(session: EntrySession): Promise<void> {
	const { draft, host } = session;
	const { id } = draft;
	if (session.writing || id === null) return;
	await host.drafts.writing(draft.tag, () => deleting(session, draft, id), session);
	session.catchUp();
}

async function deleting(session: EntrySession, draft: EntryDraft, id: string): Promise<void> {
	const { host } = session;
	const { drafts } = host;
	const { system, kind, book } = draft;
	const name = session.entryName;
	const tag = newTag();
	let held: DeletedEntry | null = null;
	/** Keep what brings it back, with what is typed in it now. */
	const keep = (gone: DeletedEntry): void => {
		const { draft: _, ...bare } = gone;
		const { latest } = session;
		const typed = settled(latest.typed, latest.base);
		const next: DeletedEntry = isUntouched(typed) ? bare : { ...bare, draft: { ...latest, typed } };
		if (held === null || !sameJson(next, held)) drafts.keepDeleted(next);
		held = next;
	};
	const outcome = await host.writer.remove({ ...draft }, (cut, file) => keep({ tag, system, kind, book, file, id, name, cut }));
	if (outcome.state === 'deleted') {
		// Again, since it could be typed in while it went.
		if (held !== null) keep(held);
		drafts.drop(draft.tag, session);
		drafts.settleDeleted(tag);
		const kept = drafts.deletedIn(system).find((one) => one.tag === tag);
		const stays = drafts.deletedStay ? '' : ' There is no room on this device to keep it, so it can be put back only until Obsidian closes.';
		if (kept !== undefined) offerUndo(`Deleted ${name} from ${outcome.file}.${stays}`, () => host.putBack(kept, true));
		host.say(`Deleted ${name} from ${outcome.file}.`);
		if (!session.closed) host.leave();
		return;
	}
	drafts.dropDeleted(tag);
	await settleTyped(session);
	session.refusal = null;
	if (outcome.state === 'changed') session.question = { ask: 'delete', file: outcome.file, now: outcome.now };
	else if (outcome.state === 'gone') session.question = { ask: 'gone', file: outcome.file };
	else {
		session.refusal = {
			what: 'deleted',
			said: `Not deleted. ${outcome.said}`,
			...(outcome.state === 'refused' && outcome.why === 'mark' ? { then: 'mark' } : {}),
		};
	}
	if (session.question?.ask === 'gone' && session.untouched && !session.closed) {
		host.leave(session.questionSaid(session.question));
		return;
	}
	answer(session, 'Not deleted.');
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
