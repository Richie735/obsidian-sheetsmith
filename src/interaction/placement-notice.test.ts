// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { PlacementNotice } from '../types';
import { armMove, movedSentence, noticeSentence, sayCarried, sayPlacement } from './placement-notice';

/*
 * The notice a sorted list carries across one rebuild
 * (`docs/features/sorted-entries.md` D10, D11), on its own: the Table and
 * Record set suites drive it through their commits and releases.
 */

const tick = () => new Promise<void>((done) => window.setTimeout(done, 0));

/** A posture pair over one slot, as the view's holds it. */
function pair(start?: PlacementNotice) {
	const slot: { notice: PlacementNotice | undefined } = { notice: start };
	return {
		slot,
		get placementNotice() {
			return slot.notice;
		},
		onPlacementNotice: (notice: PlacementNotice | null) => {
			slot.notice = notice ?? undefined;
		},
	};
}

describe('placement notices', () => {
	it('words a place counted from one', () => {
		expect(movedSentence('row', 2, 9)).toBe('Moved to row 3 of 9');
		expect(movedSentence('record', 0, 4)).toBe('Moved to record 1 of 4');
	});

	it('leaves a move for the next render at a commit', () => {
		const held = pair();
		armMove(held, 'row:3', 2);
		expect(held.slot.notice).toEqual({ key: 'row:3', from: 2 });
	});

	it("says a release now where no write is coming, and leaves it for the rebuild where one is", () => {
		const status = document.createElement('div');
		const now = pair({ key: 'row:1', from: 0 });
		sayPlacement(now, status, 'Moved to row 1 of 5', false);
		expect(status.textContent).toBe('Moved to row 1 of 5');
		expect(now.slot.notice).toBeUndefined();
		const coming = pair();
		const other = document.createElement('div');
		sayPlacement(coming, other, 'Moved to row 1 of 5', true);
		expect(other.textContent).toBe('');
		expect(coming.slot.notice).toEqual({ said: 'Moved to row 1 of 5' });
	});

	it('says where a move went, and nothing where it stayed or is gone', () => {
		const at = (key: string): number => ['row:2', 'row:0', 'row:1'].indexOf(key);
		expect(noticeSentence({ key: 'row:1', from: 0 }, 'row', 3, at)).toBe('Moved to row 3 of 3');
		expect(noticeSentence({ key: 'row:2', from: 0 }, 'row', 3, at)).toBeNull();
		expect(noticeSentence({ key: 'row:9', from: 0 }, 'row', 3, at)).toBeNull();
		expect(noticeSentence({ said: 'Moved to row 1 of 3' }, 'row', 3, at)).toBe('Moved to row 1 of 3');
	});

	it('takes the notice at a render whatever it does, and says it one task later where sorted', async () => {
		const status = document.body.createDiv();
		const sorted = pair({ said: 'Moved to row 1 of 3' });
		sayCarried(sorted, status, true, 'row', 3, () => -1);
		expect(sorted.slot.notice).toBeUndefined();
		expect(status.textContent).toBe('');
		await tick();
		expect(status.textContent).toBe('Moved to row 1 of 3');

		const quiet = document.body.createDiv();
		const unsorted = pair({ said: 'Moved to row 1 of 3' });
		sayCarried(unsorted, quiet, false, 'row', 3, () => -1);
		expect(unsorted.slot.notice).toBeUndefined();
		await tick();
		expect(quiet.textContent).toBe('');
	});

	it('leaves the slot alone where nothing was carried', () => {
		const onPlacementNotice = vi.fn();
		sayCarried({ onPlacementNotice }, document.createElement('div'), true, 'row', 3, () => -1);
		expect(onPlacementNotice).not.toHaveBeenCalled();
	});
});
