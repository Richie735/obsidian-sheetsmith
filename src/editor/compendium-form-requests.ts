/*
 * What a form asks of its file and its draft: a save, a delete, a discard, and
 * what comes of each (`docs/features/compendium-entry-editor.md`, **Q8** to **Q10**).
 *
 * **The form may be closed before what it asked for is over**, so what is typed
 * is read again from the store after every wait, and an answer nobody is there to
 * see is said in a notice.
 */

import { Notice } from 'obsidian';
import { Deleted, Draft, isSaved, newTag, settledIn } from '../compendium-drafts';
import { nameOnOneLine } from '../parse/compendium';
import type { BookName } from '../parse/compendium-edit';
import { isUntouched } from '../parse/compendium-typed';
import { sameJson } from '../parse/json-splice';
import { offerUndo } from '../ui/undo-notice';
import type { Deletes, FormSession, ReadNow, WriteOutcome, Written } from './compendium-form-session';
import { offerDraft } from './compendium-form-undo';
import type { PageHost } from './compendium-page';

/** Write what is typed, which the form has checked. `again` puts back what is gone. */
export async function saveDraft<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S>, again: boolean): Promise<void> {
	const { drafts } = session.host;
	const asked = session.asking();
	session.draft = asked;
	session.refusal = null;
	await drafts.writing(asked.tag, async () => {
		const outcome = await session.write(asked, again, (parts) => {
			session.draft = { ...session.latest, ...parts };
			drafts.keep(session.draft, session);
			drafts.flush();
		});
		await saved(session, asked, outcome);
	}, session);
	session.catchUp();
}

async function saved<D extends Draft, N, F, S extends Written>(
	session: FormSession<D, N, F, S>,
	asked: D,
	outcome: WriteOutcome<S>,
): Promise<void> {
	const { host } = session;
	if (outcome.state === 'saved') {
		// What was typed while it was being written is not in the file yet, in whichever form that was.
		const { typed } = session.latest;
		session.draft = session.became(asked, outcome, typed);
		const { tag, book, system } = session.draft;
		if (!session.untouched) host.drafts.keep(session.draft, session);
		if (tag !== asked.tag) host.drafts.flush();
		if (tag !== asked.tag || session.untouched) host.drafts.becomes(asked.tag, session.draft, session);
		if (book !== null) {
			host.drafts.savedTo(system, book.id);
			if (asked.newBook === true) joinBook(host.drafts, system, asked.book?.name ?? '', book);
		}
		session.question = null;
		session.standing = null;
		session.behind = true;
		host.say(`Saved in ${outcome.file}`);
		if (session.closed) return;
		if (tag !== asked.tag) {
			session.view.draw();
			host.moved(session.shown, system);
		} else if (isUntouched(typed) || session.draft.what !== undefined) session.view.draw();
		else session.view.paint();
		return;
	}
	await settleTyped(session);
	if (outcome.state === 'changed') {
		session.question = {
			ask: 'changed',
			file: outcome.file,
			now: outcome.now,
			spelled: outcome.spelled,
			differs: session.differs(outcome.now) ?? session.nothingDiffers,
		};
	} else if (outcome.state === 'gone') session.question = { ask: 'gone', file: outcome.file };
	else {
		session.refusal = {
			what: 'saved',
			said: `Not saved. ${outcome.said}`,
			...(outcome.state === 'failed' ? { then: 'again' } : outcome.why === 'mark' ? { then: 'mark' } : {}),
			...(outcome.state === 'refused' && outcome.why !== undefined ? { place: true } : {}),
		};
	}
	answer(session, 'Not saved.');
}

/**
 * Once a write did not happen, let go of text the file says already, which was
 * kept while that was not known. The file is asked, since the form's idea of it
 * is from before.
 */
async function settleTyped<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S>): Promise<void> {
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
function answer<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S>, nothing: string): void {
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
export function discardTyped<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S>): void {
	const { host } = session;
	const before = session.draft;
	const sentence = discardedSaid(session);
	const typed = !session.untouched;
	host.drafts.drop(before.tag, session);
	session.draft = { ...before, typed: {} };
	session.refusal = null;
	if (typed) offerDraft(session, sentence, before);
	if (before.id === null || session.question?.ask === 'gone') {
		session.leave();
		return;
	}
	session.question = null;
	session.settle(true);
	session.view.draw();
	session.view.focus();
}

/** The same, onto what the question read of the file, which may be newer than what was read here. */
export function discardOnto<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S>, read: ReadNow): void {
	const before = session.draft;
	const sentence = discardedSaid(session);
	session.refusal = null;
	session.useNow(read);
	session.view.focus();
	offerDraft(session, sentence, before);
}

function discardedSaid({ draft, called, noun }: Pick<FormSession, 'draft' | 'called' | 'noun'>): string {
	const name = nameOnOneLine(draft.typed.name ?? '');
	return `Discarded what you typed in ${draft.id !== null ? called : name === '' ? `a new ${noun}` : name}.`;
}

/** Delete it. What brings it back is kept first, and offered after. */
export async function deleteDraft<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S> & Deletes<D>): Promise<void> {
	const { draft, host } = session;
	if (session.writing || draft.id === null) return;
	await host.drafts.writing(draft.tag, () => deleting(session, draft), session);
	session.catchUp();
}

async function deleting<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S> & Deletes<D>, draft: D): Promise<void> {
	const { host, called } = session;
	const { drafts } = host;
	const tag = newTag();
	// As the files are before it goes.
	const instead = session.deletedSaid?.() ?? null;
	let held: Deleted | null = null;
	/** Keep what brings it back, with what is typed in it now. */
	const keep = (gone: Deleted): void => {
		const { draft: _, ...bare } = gone;
		const { latest } = session;
		const typed = settledIn(latest, latest.base);
		const next = (isUntouched(typed) ? bare : { ...bare, draft: { ...latest, typed } }) as Deleted;
		if (held === null || !sameJson(next, held)) drafts.keepDeleted(next);
		held = next;
	};
	const outcome = await session.cut(draft, (cut, file) => keep(session.deleted(draft, tag, cut, file)));
	if (outcome.state === 'deleted') {
		// Again, since it could be typed in while it went.
		if (held !== null) keep(held);
		drafts.drop(draft.tag, session);
		drafts.settleDeleted(tag);
		const kept = drafts.everyDeleted(draft.system).find((one) => one.tag === tag);
		const stays = drafts.deletedStay ? '' : ' There is no room on this device to keep it, so it can be put back only until Obsidian closes.';
		const said = instead ?? `Deleted ${called} from ${outcome.file}.`;
		if (kept !== undefined) offerUndo(`${said}${stays}`, () => host.putBack(kept, true));
		host.say(said);
		if (!session.closed) session.leave();
		return;
	}
	drafts.dropDeleted(tag);
	await settleTyped(session);
	session.refusal = null;
	if (outcome.state === 'changed') session.question = { ask: 'delete', file: outcome.file, now: outcome.now, spelled: outcome.spelled };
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
 * Everything else unsaved that was to make a new book of this name goes into the one
 * just made, or saving each would make a book of its own.
 */
export function joinBook(drafts: PageHost['drafts'], system: string, name: string, book: BookName): void {
	for (const other of drafts.every(system)) {
		if (other.newBook !== true || other.what === 'game' || other.book?.name.trim() !== name) continue;
		const { newBook: _, ...rest } = other;
		drafts.keep({ ...rest, book });
	}
}
