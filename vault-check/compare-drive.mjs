/*
 * **Into and out of a snapshot compare on the runner's sheet**, the way a reader
 * does it: the `history` header action, a row of the snapshots window, and
 * **Back to now** (`docs/features/snapshot-compare.md`). Shared by every check
 * that compares, so the row a press lands on, the wait for the window to be
 * gone and the test for "comparing" are one copy
 * (`checks/snapshot-compare.mjs`, `checks/placed-trigger-buttons.mjs`).
 */

import { clickAt, until, wait } from './drive.mjs';

/** The runner's own sheet leaf (`drive.mjs`). */
const SHEET = 'window.__sheetsmithVaultCheck.leaf';
/** The sheet's content root, which carries `sheetsmith-comparing` while it compares. */
const ROOT = `${SHEET}.view.contentEl`;

/** The open snapshots window. */
export const SNAPSHOTS_MODAL = `document.querySelector('.sheetsmith-snapshots-modal')`;
/** The sheet's history header action. */
export const HISTORY = `${SHEET}.view.containerEl.querySelector('.view-header .view-action[data-icon="history"], .view-header .view-action:has(.lucide-history)')`;

/** How long a view may take to open and draw. */
const OPEN_BOUND_MS = 10000;

/** Whether the sheet is comparing. */
export const comparing = (ctx) => ctx.evaluate(`${ROOT}.classList.contains('sheetsmith-comparing')`);

/** Open the window from the history action and press the row labelled `label`, then wait for compare. */
export async function enterCompare(ctx, label = 'Level 5') {
	await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
	await clickAt(ctx, HISTORY, 'the history header action');
	await until(() => ctx.evaluate(`${SNAPSHOTS_MODAL} !== null`), OPEN_BOUND_MS, 'The snapshots window did not open.');
	await clickAt(
		ctx,
		`[...${SNAPSHOTS_MODAL}.querySelectorAll('.sheetsmith-snapshots-open')].find((open) => open.querySelector('.sheetsmith-snapshots-row-label')?.textContent === ${JSON.stringify(label)})`,
		`the ${label} row`,
	);
	await until(() => comparing(ctx), OPEN_BOUND_MS, `Pressing ${label} did not put the sheet into compare.`);
	// **The window is gone, not just closing.** It closes on the press but
	// animates out, and its container lies over the sheet until it has: a hit
	// test at 380px once landed on its `.modal-bg` beside Back to now.
	await until(
		() => ctx.evaluate(`document.querySelector('.modal-container') === null`),
		OPEN_BOUND_MS,
		`The snapshots window was still in the DOM ${OPEN_BOUND_MS / 1000}s after pressing ${label}.`,
	);
	await wait(300);
}

/** Leave by **Back to now** and wait for the live sheet. */
export async function backToNow(ctx) {
	await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-back-line')`, 'Back to now');
	await until(async () => !(await comparing(ctx)), OPEN_BOUND_MS, 'Back to now did not leave compare.');
}
