/*
 * The way back from text a form dropped whole
 * (`docs/features/compendium-entry-editor.md`, **Q7**, **Q9**).
 *
 * **An Undo is pressed from a notice, which outlasts the form that offered it**,
 * so it waits for any write of the same thing and reads what is held of it by
 * then. Where something was typed there since it changes nothing and says why, so
 * neither text takes the other's place.
 */

import { Notice } from 'obsidian';
import { Draft, isSaved, typedOver } from '../compendium-drafts';
import { offerUndo } from '../ui/undo-notice';
import type { FormSession } from './compendium-form-session';
import { PageHost, shownOf } from './compendium-page';

/** The parts of a session its notice goes on using once its form is closed. */
type Offering = Pick<FormSession, 'host' | 'called'>;

/** Offer the way back from text that was dropped whole. */
export function offerDraft(session: Offering, sentence: string, draft: Draft): void {
	session.host.say(sentence);
	offerUndo(sentence, () => void bringBack(session, draft));
}

/** Put back text that was dropped, unless something is typed there now. */
async function bringBack(session: Offering, draft: Draft): Promise<void> {
	const { host } = session;
	const { drafts, compendiums } = host;
	const becameNow = (): Draft | null => (drafts.get<Draft>(draft.tag) === null ? drafts.becameOf<Draft>(draft.tag) : null);
	await drafts.idle(draft.tag);
	const became = becameNow();
	const opened = await compendiums.openAt((became ?? draft).system);
	// Written or saved while the file was read, so from the start. Nothing is waited for from here on.
	if (drafts.isWriting(draft.tag) || becameNow() !== became) return bringBack(session, draft);
	if (drafts.get<Draft>((became ?? draft).tag) !== null) {
		// The press closed the notice, and nothing else holds what was dropped.
		refuseUndo(
			host,
			`You have typed in ${draft.id === null ? 'it' : session.called} since. Save or discard that first.`,
			() => void bringBack(session, draft),
		);
		return;
	}
	const back = became === null ? draft : ({ ...became, typed: typedOver(draft, became.base) } as Draft);
	if (opened === null || !isSaved(back, opened.system)) drafts.keep(back);
	host.showAgain(shownOf(back), back.system);
}

/** Say that an Undo did nothing, and why. `again` offers it once more, where what it holds is nowhere else. */
export function refuseUndo(host: PageHost, why: string, again?: () => void): void {
	const said = `Not undone. ${why}`;
	if (again === undefined) new Notice(said);
	else offerUndo(said, again);
	host.say(said);
}
