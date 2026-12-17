/*
 * How a snapshot's time reads on screen, in the app's locale through its
 * bundled moment: in full on the snapshot's own banner, `December 7, 2026,
 * 2:32 PM` (`LL, LT`), and shortened where it is one line of many, the
 * snapshots modal's entry and rows, `Dec 7, 2026, 2:32 PM` (`ll, LT`)
 * (`docs/features/character-snapshots.md`).
 *
 * One module for both, so the moment a reader took a snapshot at is the moment
 * they find it under, and both read the stored stamp the same way.
 */

import { moment } from 'obsidian';
import { TAKEN_FORMAT } from './parse/snapshot';

/** How much of the date is spelled: in full, or with the month shortened. */
export type TimeLength = 'long' | 'short';

/** A time for a reader, from a `Date` or a stored stamp; null where the stamp does not read. */
export function readableTime(taken: Date | string, length: TimeLength = 'long'): string | null {
	const at = taken instanceof Date ? moment(taken) : moment(taken, TAKEN_FORMAT, true);
	return at.isValid() ? at.format(length === 'long' ? 'LL, LT' : 'll, LT') : null;
}

/**
 * The month a snapshot is listed under in the snapshots modal, `December 2026`
 * (`MMMM YYYY`): from its stored stamp, or from the file's creation time where
 * the stamp is missing or does not read, which is the list's own fallback.
 */
export function monthOf(taken: string | null, created: number): string {
	const stamped = taken === null ? null : moment(taken, TAKEN_FORMAT, true);
	const at = stamped?.isValid() ? stamped : moment(new Date(created));
	return at.format('MMMM YYYY');
}

/**
 * How long ago a snapshot was taken, `21 days ago`, in the app's locale
 * through moment's `fromNow()`, read at each draw: the banner's chip
 * (`docs/features/snapshot-banner.md` § The chip). Null where the stamp is
 * missing or does not read, and the chip then says *Snapshot* alone.
 */
export function snapshotAge(taken: string | undefined): string | null {
	if (taken === undefined) return null;
	const at = moment(taken, TAKEN_FORMAT, true);
	return at.isValid() ? at.fromNow() : null;
}
