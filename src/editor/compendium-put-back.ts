/*
 * Something deleted here goes back into its file, with the text that was not saved
 * when it went (`docs/features/compendium-entry-editor.md`, **Q9**, **Q10**).
 *
 * Asked for by a notice's **Undo** or by **Put back** on the game's page, and
 * perhaps long after. One thing holds one unsaved text, so where other text waits
 * for it by now nothing is written, and neither text takes the other's place.
 */

import { Notice } from 'obsidian';
import { Deleted, Draft, isSaved, placeOf, settledIn, tagOfDeleted } from '../compendium-drafts';
import type { PutBackOutcome } from '../compendium-write-outcome';
import type { JsonObject } from '../parse/compendium-edit';
import { isUntouched, sameTyped } from '../parse/compendium-typed';
import { offerUndo } from '../ui/undo-notice';
import type { PageHost } from './compendium-page';

type Host = Pick<PageHost, 'drafts' | 'writer' | 'compendiums' | 'say' | 'putBack'>;

/** Put it back and say how it went. Answers what it says where it is back, and null where it is not. */
export async function putBackDeleted(host: Host, asked: Deleted, undoing: boolean): Promise<string | null> {
	const { drafts, compendiums } = host;
	// A notice may hold it as it was before another way back was pressed.
	const gone = drafts.everyDeleted(asked.system).find(({ tag }) => tag === asked.tag) ?? asked;
	if (typedSince(host, gone)) {
		refuseBack(host, gone, undoing);
		return null;
	}
	// Back already, unless it was deleted once more since.
	const there = gone.back === true ? await fileOf(host, gone) : null;
	const outcome: PutBackOutcome = there === null ? await write(host, gone) : { state: 'back', file: there };
	if (outcome.state !== 'back') {
		const said = `Not put back. ${outcome.said}`;
		new Notice(said);
		host.say(said);
		return null;
	}
	// Text put back for it while it was gone may be what it says, now that it is there.
	const waiting = drafts.get<Draft>(tagOfDeleted(gone));
	const opened = waiting === null ? null : await compendiums.openAt(gone.system).catch(() => null);
	if (waiting !== null && opened !== null && isSaved(waiting, opened.system)) drafts.drop(waiting.tag, host);
	// Typed or brought back while it went: it is there, and the text kept with it waits its turn.
	const left: Deleted = { ...gone, file: outcome.file, back: true };
	if (typedSince(host, left)) {
		drafts.isBack(left);
		refuseBack(host, left, undoing);
		return null;
	}
	// Its unsaved text first, so a copy too many is the worst an ending here leaves.
	const { draft } = gone;
	if (draft !== undefined && drafts.get<Draft>(draft.tag) === null) {
		drafts.keep(draft);
		drafts.flush();
	}
	drafts.dropDeleted(gone.tag);
	return `Put back ${gone.name} in ${outcome.file}.`;
}

function write({ writer }: Host, gone: Deleted): Promise<PutBackOutcome> {
	switch (gone.what) {
		case 'kind':
			return writer.kinds.putBack(gone, gone.cut);
		case 'variable':
			return writer.variables.putBack(gone, gone.cut);
		default:
			return writer.putBack(gone, gone.cut);
	}
}

/** The file it is in now, or null where it is in none. */
async function fileOf({ compendiums }: Host, gone: Deleted): Promise<string | null> {
	const opened = await compendiums.openAt(gone.system).catch(() => null);
	return opened === null ? null : (placeOf(draftOf(gone), opened.system)?.file ?? null);
}

/** It as a draft with nothing typed, which is how what is in the files is asked about. */
function draftOf(gone: Deleted): Draft {
	const { system, file, id, kind, cut } = gone;
	const bare = { tag: tagOfDeleted(gone), system, file, id, base: JSON.parse(cut.element) as JsonObject, typed: {} };
	return gone.what === undefined ? { kind, book: gone.book, ...bare } : { what: gone.what, book: gone.book, ...bare };
}

/** One thing holds one unsaved text, and neither of these is anywhere else. */
function refuseBack(host: Host, gone: Deleted, undoing: boolean): void {
	const said = `${undoing ? 'Not undone' : 'Not put back'}. You have typed in ${gone.name} since. Save or discard that first.`;
	if (undoing) offerUndo(said, () => host.putBack(gone, true));
	else new Notice(said);
	host.say(said);
}

/** Whether other text waits for it than what was kept with it, and says more than it does. */
function typedSince({ drafts }: Host, gone: Deleted): boolean {
	const { draft, back, cut } = gone;
	const waiting = drafts.get<Draft>(tagOfDeleted(gone));
	if (waiting === null || draft === undefined || sameTyped(waiting.typed, draft.typed)) return false;
	// Once it is back its file says for itself, and anything that waits is a change.
	return back === true || !isUntouched(settledIn(waiting, JSON.parse(cut.element) as JsonObject));
}
