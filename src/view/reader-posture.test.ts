import { describe, expect, it } from 'vitest';
import { ReaderPosture } from './reader-posture';

/*
 * The hold a sorted list keeps on a new entry (`docs/features/sorted-entries.md`
 * D11), driven on the posture that holds it. The rest of the class is still
 * tested through its callers (`docs/BACKLOG.md` § Patterns).
 */

describe('ReaderPosture, the held entry', () => {
	it('holds an entry per component id', () => {
		const posture = new ReaderPosture();
		posture.contextFor('gear').onHoldEntry?.('row:8');
		expect(posture.contextFor('gear').heldEntry).toBe('row:8');
		expect(posture.contextFor('spells').heldEntry).toBeUndefined();
		posture.contextFor('gear').onHoldEntry?.(null);
		expect(posture.contextFor('gear').heldEntry).toBeUndefined();
	});

	it('clears the hold with the rest of the posture, so another note on the layout draws no row last', () => {
		const posture = new ReaderPosture();
		posture.contextFor('gear').onHoldEntry?.('row:8');
		posture.contextFor('gear').onToggleGroup?.('1', true);
		posture.clear();
		expect(posture.contextFor('gear').heldEntry).toBeUndefined();
		expect(posture.contextFor('gear').collapsedGroups).toEqual([]);
	});
});

describe('ReaderPosture, the placement notice', () => {
	it('holds a notice per component id, and the sorted-list door hands back the same pairs', () => {
		const posture = new ReaderPosture();
		posture.sortedEntriesFor('gear').onPlacementNotice?.({ key: 'row:3', from: 2 });
		expect(posture.contextFor('gear').placementNotice).toEqual({ key: 'row:3', from: 2 });
		expect(posture.contextFor('spells').placementNotice).toBeUndefined();
		posture.contextFor('gear').onHoldEntry?.('row:8');
		expect(posture.sortedEntriesFor('gear').heldEntry).toBe('row:8');
		posture.contextFor('gear').onPlacementNotice?.(null);
		expect(posture.sortedEntriesFor('gear').placementNotice).toBeUndefined();
	});

	it('clears the notice with the rest of the posture', () => {
		const posture = new ReaderPosture();
		posture.contextFor('gear').onPlacementNotice?.({ said: 'Moved to row 1 of 4' });
		posture.clear();
		expect(posture.contextFor('gear').placementNotice).toBeUndefined();
	});
});

describe('ReaderPosture, the amount control a finger opened', () => {
	it('stands open per component id until it is closed or the posture is cleared', () => {
		const posture = new ReaderPosture();
		posture.contextFor('hp').onAdjusting?.(true);
		expect(posture.contextFor('hp').adjusting).toBe(true);
		expect(posture.contextFor('mana').adjusting).toBe(false);
		posture.contextFor('hp').onAdjusting?.(false);
		expect(posture.contextFor('hp').adjusting).toBe(false);
		posture.contextFor('hp').onAdjusting?.(true);
		posture.clear();
		expect(posture.contextFor('hp').adjusting).toBe(false);
	});
});
