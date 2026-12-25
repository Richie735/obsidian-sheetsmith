/*
 * What is held of an entry now, whatever a form was told when it was open
 * (`docs/features/compendium-entry-editor.md`, **Q5**, **Q7**).
 *
 * An Undo is pressed from a notice, which outlasts the form that offered it. By
 * then the entry may have been typed in, saved, discarded or deleted from another
 * form. The store has what is typed, and where nothing is, the file has the entry.
 */

import { begunFrom, EntryDraft, isSaved } from '../compendium-drafts';
import { tieKey } from '../parse/compendium';
import { isUntouched } from '../parse/compendium-typed';
import { sameJson } from '../parse/json-splice';
import type { PageHost } from './compendium-page';

/**
 * What is held now of the entry `from` was a draft of, once nothing is being
 * written of it. Null where it was new and was dropped, so there is no entry.
 */
export async function heldNow(host: Pick<PageHost, 'drafts' | 'compendiums'>, from: EntryDraft): Promise<EntryDraft | null> {
	const { drafts, compendiums } = host;
	await drafts.idle(from.tag);
	const typed = drafts.get(from.tag);
	if (typed !== null) return typed;
	const last: EntryDraft = drafts.becameOf(from.tag) ?? from;
	// Nothing was typed in it, so there was nothing to drop either.
	if (last.id === null) return isUntouched(from.typed) ? from : null;
	const opened = await compendiums.openAt(last.system);
	const place = opened?.system.places.get(tieKey(`${last.book.id}/${last.id}`));
	// Typed in or written while the file was read: from the start, on that.
	if (drafts.isWriting(last.tag)) return heldNow(host, last);
	return (
		drafts.get<EntryDraft>(last.tag) ??
		(place === undefined ? { ...last, typed: {} } : { ...begunFrom(last, place.raw, place.spelled), file: place.file, typed: {} })
	);
}

/** Whether the file says something else than a draft began from, or no longer has its entry. */
export async function hasMoved({ compendiums }: Pick<PageHost, 'compendiums'>, { system, book, id, base }: EntryDraft): Promise<boolean> {
	if (id === null) return false;
	const opened = await compendiums.openAt(system).catch(() => null);
	const place = opened?.system.places.get(tieKey(`${book.id}/${id}`));
	return place === undefined || !sameJson(place.raw, base);
}

/** Let go of the draft `tag` holds where its file says all of it already, so it would change nothing. */
export async function dropSaid({ drafts, compendiums }: Pick<PageHost, 'drafts' | 'compendiums'>, { tag, system }: EntryDraft): Promise<void> {
	const opened = await compendiums.openAt(system).catch(() => null);
	const held = drafts.get(tag);
	if (opened !== null && held !== null && !drafts.isWriting(tag) && isSaved(held, opened.system)) drafts.drop(tag);
}
