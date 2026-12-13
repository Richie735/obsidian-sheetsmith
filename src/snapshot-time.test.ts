// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { takenStamp } from './parse/snapshot';
import { monthOf, readableTime, snapshotAge } from './snapshot-time';

/*
 * The stored stamp and its reading agree: what the take writes is what the
 * banner and the snapshots modal read back, to the minute.
 */
describe('a snapshot time', () => {
	it('reads a stamp the take wrote as the moment it was written', () => {
		const at = new Date(2026, 11, 7, 14, 32);
		expect(readableTime(takenStamp(at))).toBe(readableTime(at));
		expect(readableTime(at)).toBe('December 7, 2026, 2:32 PM');
	});

	it('shortens the month where it is one line of a list', () => {
		const at = new Date(2026, 11, 7, 14, 32);
		expect(readableTime(takenStamp(at), 'short')).toBe('Dec 7, 2026, 2:32 PM');
	});

	it('reads nothing from a stamp that is not one', () => {
		expect(readableTime('last Tuesday')).toBeNull();
	});
});

describe('the month a snapshot is listed under', () => {
	it('reads the stored stamp, in the locale’s month and year', () => {
		expect(monthOf('2026-12-07T14:32', 0)).toBe('December 2026');
	});

	it('falls back to the file’s creation time where the stamp is missing or does not read', () => {
		const created = new Date(2026, 2, 14, 19, 5).getTime();
		expect(monthOf(null, created)).toBe('March 2026');
		expect(monthOf('last Tuesday', created)).toBe('March 2026');
	});
});

describe('how long ago a snapshot was taken', () => {
	const DAY = 24 * 3600 * 1000;

	it('reads the stored stamp against now, in words', () => {
		expect(snapshotAge(takenStamp(new Date(Date.now() - 21 * DAY)))).toBe('21 days ago');
	});

	it('reads nothing where the stamp is missing or is not one', () => {
		expect(snapshotAge(undefined)).toBeNull();
		expect(snapshotAge('yesterday')).toBeNull();
	});
});
