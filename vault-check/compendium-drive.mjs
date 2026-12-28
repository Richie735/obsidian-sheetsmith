/*
 * The compendium picker as a check drives it, and the app's own phone emulation
 * around a check: what `checks/compendium.mjs` and
 * `checks/compendium-entry-editor.mjs` both need, held once so the two agree
 * about where a row and its box are.
 */

import { clickAt, LABELS, OPEN_BOUND_MS, press, ROOT, setMobileEmulation, tapAt, until, wait } from './drive.mjs';
import { pressSaid, seenNow, STOP_WATCH, watched } from './press-watch.mjs';

export const PICKER = "document.querySelector('.sheetsmith-compendium-picker-modal')";
export const SEARCH = `${PICKER}?.querySelector('.sheetsmith-compendium-picker-search')`;
export const ADD = `${PICKER}?.querySelector('.sheetsmith-compendium-picker-add')`;

/** An expression yielding a component's element on the opened sheet, by its label. */
export const component = (label) =>
	`[...${ROOT}.querySelectorAll(${JSON.stringify(LABELS)})].find((el) => el.textContent === ${JSON.stringify(label)})?.parentElement`;

export const pickButton = (label) => `${component(label)}?.querySelector('.sheetsmith-record-pick')`;
export const recordAt = (label, at) => `${component(label)}?.querySelectorAll('.sheetsmith-record')[${at}]`;
export const lastRecord = (label) => `[...(${component(label)}?.querySelectorAll('.sheetsmith-record') ?? [])].at(-1)`;

/** Open the record at `at` in the list called `label`, and return the line saying where it came from. */
export async function sourceOf(ctx, label, at) {
	const button = `${recordAt(label, at)}?.querySelector('.sheetsmith-record-disclosure')`;
	if ((await ctx.evaluate(`${button}?.getAttribute('aria-expanded')`)) !== 'true') {
		await clickAt(ctx, button, `the arrow of record ${at + 1}`);
	}
	return until(
		() => ctx.evaluate(`${recordAt(label, at)}?.querySelector('.sheetsmith-record-source')?.textContent || null`),
		OPEN_BOUND_MS,
		`Record ${at + 1} did not say where it came from.`,
	);
}

/** A row of the open picker, by its entry's name and, where two share one, its book. */
export const row = (name, book = '') =>
	`[...(${PICKER}?.querySelectorAll('.sheetsmith-compendium-picker-row') ?? [])].find((el) =>
		el.querySelector('.sheetsmith-compendium-picker-name')?.textContent === ${JSON.stringify(name)} &&
		el.querySelector('.sheetsmith-compendium-picker-detail')?.textContent.startsWith(${JSON.stringify(book)}))`;
export const boxOf = (name, book) => `${row(name, book)}?.querySelector('input')`;

const LISTED = `${PICKER}?.querySelector('.sheetsmith-compendium-picker-row') != null`;

/** Wait until the open picker lists its entries. `also` is asked for in the page once it does. */
export const listed = (ctx, also = 'true') => until(() => ctx.evaluate(`${LISTED} && ${also}`), OPEN_BOUND_MS, 'The picker listed no entries.');

/** Wait until no picker is open. */
export const shut = (ctx) => until(() => ctx.evaluate(`${PICKER} === null`), OPEN_BOUND_MS, 'The picker did not close.');

/**
 * Open a list's picker with a press, `by` a click or a tap, and wait for its rows.
 * Where none come, the message says what the picker showed, if it was still open,
 * and what became of the press (`press-watch.mjs`).
 */
export async function openPicker(ctx, label, by = clickAt) {
	const button = pickButton(label);
	const control = `From compendium in "${label}"`;
	try {
		await by(ctx, watched(button), control);
	} catch (thrown) {
		await ctx.evaluate(STOP_WATCH).catch(() => undefined);
		throw thrown;
	}
	try {
		await listed(ctx, STOP_WATCH);
	} catch (thrown) {
		let said;
		try {
			said = pressSaid(await ctx.evaluate(seenNow(button, PICKER)), { control, isTap: by === tapAt });
		} catch (failed) {
			ctx.log(`what became of the press on ${control} could not be read: ${failed.message}`);
			throw thrown;
		}
		throw new Error(`${thrown.message} ${said}`, { cause: thrown });
	}
}

/** Press Tab, or Shift+Tab, until `focused` holds. */
export async function tabUntil(ctx, focused, what, { shift = false, most = 120 } = {}) {
	for (let pressed = 0; pressed < most; pressed++) {
		if (await ctx.evaluate(focused)) return;
		await press(ctx, 'Tab', { shift });
	}
	throw new Error(`${what} was not reached in ${most} presses of Tab.`);
}

/** Run `each` on the app's own phone emulation at 380 wide with touch on, and put the app back whatever it threw. */
export async function onPhone(ctx, each) {
	let failure = null;
	let switched = false;
	try {
		switched = true;
		await setMobileEmulation(ctx, true);
		await ctx.send('Emulation.setDeviceMetricsOverride', { width: 380, height: 800, deviceScaleFactor: 3, mobile: true });
		await ctx.send('Emulation.setTouchEmulationEnabled', { enabled: true });
		await wait(500);
		// The reload took the runner's handle on its tab, which `open` adopts again.
		await ctx.open();
		await each();
	} catch (thrown) {
		failure = thrown;
	}
	try {
		// The phone keeps a workspace of its own, so what is left open in it stays there.
		await ctx.evaluate("(() => { app.workspace.getLeavesOfType('sheetsmith-compendium-editor').forEach((leaf) => leaf.detach()); return true; })()").catch(() => undefined);
		await ctx.close().catch(() => undefined);
		await wait(2500);
		await ctx.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => undefined);
		await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
		if (switched) {
			await setMobileEmulation(ctx, false);
			await ctx.open();
		}
	} catch (thrown) {
		if (failure === null) failure = thrown;
		else ctx.log(`and leaving the emulation failed too: ${thrown.message}`);
	}
	if (failure !== null) throw failure;
}
