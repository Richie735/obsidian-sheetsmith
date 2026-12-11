import { describe, expect, it } from 'vitest';
import { pairRecords } from './record-pairing';

/*
 * The `###` format's reading across time (`docs/features/snapshot-compare.md`
 * § Records): by name heading, duplicates in order, and where a record only
 * now has is drawn.
 */

describe('pairing records by name heading', () => {
	it('pairs by name, whatever the positions', () => {
		const pairing = pairRecords(['Rage', 'Tough', 'Dash'], ['Dash', 'Rage']);
		expect(pairing.thenToNow).toEqual([1, null, 0]);
		expect(pairing.nowToThen).toEqual([2, 0]);
	});

	it('pairs duplicate names in order, the first with the first', () => {
		const pairing = pairRecords(['Maneuver', 'Maneuver'], ['Maneuver', 'Maneuver', 'Maneuver']);
		expect(pairing.thenToNow).toEqual([0, 1]);
		expect(pairing.nowToThen).toEqual([0, 1, null]);
	});

	it('reads a renamed record as one removed and one added', () => {
		const pairing = pairRecords(['Shield'], ['Shield of faith']);
		expect(pairing.thenToNow).toEqual([null]);
		expect(pairing.nowToThen).toEqual([null]);
		expect(pairing.order).toEqual([
			{ from: 'now', at: 0 },
			{ from: 'then', at: 0 },
		]);
	});

	it('keeps the snapshot order and puts a new record after its nearest drawn predecessor', () => {
		const then = ['Second wind', 'Action surge', 'Extra attack', 'Tough', 'Maneuver'];
		const now = ['Second wind', 'Action surge', 'Extra attack', 'Maneuver', 'Maneuver', 'Indomitable'];
		const { order } = pairRecords(then, now);
		expect(order).toEqual([
			{ from: 'then', at: 0 },
			{ from: 'then', at: 1 },
			{ from: 'then', at: 2 },
			{ from: 'then', at: 3 },
			{ from: 'then', at: 4 },
			{ from: 'now', at: 4 },
			{ from: 'now', at: 5 },
		]);
	});

	it('puts a new first record first', () => {
		expect(pairRecords(['Rage'], ['Dash', 'Rage']).order).toEqual([
			{ from: 'now', at: 0 },
			{ from: 'then', at: 0 },
		]);
	});

	it('ignores the spaces around a heading and nothing else', () => {
		expect(pairRecords([' Rage '], ['Rage', 'rage']).nowToThen).toEqual([0, null]);
	});
});
