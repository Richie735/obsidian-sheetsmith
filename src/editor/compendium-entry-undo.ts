/*
 * The way back from one part an entry's form replaced
 * (`docs/features/compendium-entry-editor.md`, **Q7**). Text dropped whole is
 * `compendium-form-undo.ts`'s.
 *
 * **An Undo is pressed from a notice, which outlasts the form that offered it**,
 * so each one waits for any write of the entry, reads what is held of it by then
 * (`compendium-held.ts`), and brings back its own part alone. Where something was
 * typed there since it changes nothing and says why, so neither text takes the
 * other's place. What was there before may be nowhere else, so it is offered again.
 */

import type { EntryDraft } from '../compendium-drafts';
import { EntryHeld, EntryPart, showsStill, withPartBack } from '../parse/compendium-typed';
import { offerUndo } from '../ui/undo-notice';
import type { EntrySession } from './compendium-entry-session';
import { refuseUndo } from './compendium-form-undo';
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

async function takeBack(session: EntrySession, part: EntryPart, partWas: string, before: EntryHeld, left: EntryDraft): Promise<void> {
	const { host } = session;
	const refuse = (why: string): void => refuseUndo(host, why, () => void takeBack(session, part, partWas, before, left));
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
		refuse(`${partWas} changed again since.`);
		return;
	}
	const typed = withPartBack(part, before, now, moved);
	if (typed === null) {
		refuse('It is saved already, and what was there before is not something the form can set.');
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
