/*
 * The way back from what an entry's form replaced or dropped
 * (`docs/features/compendium-entry-editor.md`, **Q7**, **Q9**).
 *
 * **An Undo is pressed from a notice, which outlasts the form that offered it**,
 * so each one waits for any write of the entry, reads what is held of it by then
 * (`compendium-held.ts`), and brings back its own part alone. Where something was
 * typed there since it changes nothing and says why, so neither text takes the
 * other's place.
 */

import { Notice } from 'obsidian';
import { EntryDraft, isSaved } from '../compendium-drafts';
import { EntryHeld, EntryPart, settled, showsStill, withPartBack } from '../parse/compendium-typed';
import { offerUndo } from '../ui/undo-notice';
import type { EntrySession } from './compendium-entry-session';
import { dropSaid, hasMoved, heldNow } from './compendium-held';

/**
 * Offer the way back from a press that replaced one part, which was `before`
 * it. Only that part goes back, over what is held of the entry by then, and only
 * while it still shows what the press left.
 */
export function offerPart(session: EntrySession, sentence: string, part: EntryPart, partWas: string, before: EntryHeld): void {
	const left = session.draft;
	session.host.say(sentence);
	offerUndo(sentence, () => void takeBack(session, part, partWas, before, left));
}

/** Offer the way back from text that was dropped whole. */
export function offerDraft(session: EntrySession, sentence: string, draft: EntryDraft): void {
	session.host.say(sentence);
	offerUndo(sentence, () => void bringBack(session, draft));
}

async function takeBack(session: EntrySession, part: EntryPart, partWas: string, before: EntryHeld, left: EntryDraft): Promise<void> {
	const { host } = session;
	// A new entry being written has an id, and may be another one, once that is over.
	await host.drafts.idle(session.draft.tag);
	// What a form still open shows is only as new as its last reading of the file.
	const held = async (): Promise<EntryDraft | null> =>
		session.closed || session.draft.id !== null ? heldNow(host, left) : session.draft;
	const asked = await held();
	const moved = asked !== null && (await hasMoved(host, asked));
	// Again, since it may be typed in while the file is read.
	const now = await held();
	if (now === null || !showsStill(part, left, now)) {
		refuse(session, `${partWas} changed again since.`);
		return;
	}
	const typed = withPartBack(part, before, now, moved);
	if (typed === null) {
		refuse(session, 'It is saved already, and what was there before is not something the form can set.');
		return;
	}
	const back = { ...now, typed };
	if (session.closed || session.draft.tag !== back.tag) host.drafts.keep(back);
	else {
		session.draft = back;
		host.drafts.keep(back, session);
		session.view.draw();
	}
	// The text put back may be what a save wrote since.
	await dropSaid(host, back);
}

/** Put back text that was dropped, unless something is typed there now. */
async function bringBack(session: EntrySession, draft: EntryDraft): Promise<void> {
	const { host } = session;
	const { drafts } = host;
	await drafts.idle(draft.tag);
	const became = drafts.get(draft.tag) === null ? drafts.becameOf(draft.tag) : null;
	const { tag, book, id } = became ?? draft;
	if (drafts.get(tag) !== null) {
		// The press closed the notice, and nothing else holds what was dropped.
		refuse(
			session,
			`You have typed in ${draft.id === null ? 'it' : session.entryName} since. Save or discard that first.`,
			() => void bringBack(session, draft),
		);
		return;
	}
	const back = became === null ? draft : { ...became, typed: settled(draft.typed, became.base) };
	const opened = await host.compendiums.openAt(back.system);
	if (opened === null || !isSaved(back, opened.system)) drafts.keep(back);
	host.show(id === null ? { page: 'draft', tag } : { page: 'entry', tie: `${book.id}/${id}` });
}

/** Say that an Undo did nothing, and why. `again` offers it once more, where what it holds is nowhere else. */
function refuse({ host }: EntrySession, why: string, again?: () => void): void {
	const said = `Not undone. ${why}`;
	if (again === undefined) new Notice(said);
	else offerUndo(said, again);
	host.say(said);
}
