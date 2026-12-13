/*
 * Whether an Escape spent closing an anchored panel reached anything after it.
 *
 * **One door per caller, one helper for all of them.** The shared panel stops
 * the Escape that closes it (`ui/anchored-panel.ts`), and the owner ruled that
 * every caller's own door is covered, not only the module
 * (`docs/features/snapshot-banner.md`, owner ruling 5). Four test files had
 * each spelled the same listener, dispatch and removal (`table.test.ts`,
 * `track.test.ts`, `record-set.test.ts`, `compare-chrome.test.ts`), which is
 * past `PATTERNS.md` §1's third consumer.
 *
 * **It clears the document first.** A popover left open by an earlier case
 * spends every Escape in capture, so a door test after it passed whether or
 * not the panel stopped the key (§10's vacuous pass, found in
 * `record-set.test.ts`). Closing every popover and panel before `open` runs
 * makes the panel under test the only thing that can spend the key.
 */

import { closeAnchoredPanel, openAnchoredPanelKey } from '../ui/anchored-panel';
import { closePopover } from '../ui/popover';

/** What one Escape did to the panel `open` opened. */
export interface EscapeOutcome {
	/** Whether `open` left an anchored panel open, so the press had one to close. */
	opened: boolean;
	/** Whether the panel was closed after the press. */
	closed: boolean;
	/** Whether a listener on the document or the window heard the key. */
	heard: boolean;
}

/**
 * Close any popover and panel, run `open`, and press Escape where focus then
 * is, bubbling, with a listener on the document and the window. A door that
 * spends its Escape reads `{ opened: true, closed: true, heard: false }`.
 */
export function escapeHeardAfter(open: () => void): EscapeOutcome {
	closePopover();
	closeAnchoredPanel();
	open();
	const opened = openAnchoredPanelKey() !== null;
	let heard = false;
	const listen = (): void => {
		heard = true;
	};
	document.addEventListener('keydown', listen);
	window.addEventListener('keydown', listen);
	try {
		(document.activeElement ?? document.body).dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
		);
	} finally {
		document.removeEventListener('keydown', listen);
		window.removeEventListener('keydown', listen);
	}
	return { opened, closed: openAnchoredPanelKey() === null, heard };
}
