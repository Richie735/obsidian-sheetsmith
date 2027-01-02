/*
 * The compendium picker as a check drives it, and the two windows a check is run
 * in, the app's own phone emulation among them: what every check that opens the
 * picker needs, held once so they agree about where a row and its box are.
 */

import { atRest } from './at-rest.mjs';
import { clickAt, LABELS, OPEN_BOUND_MS, press, ROOT, selectAll, setMobileEmulation, tapAt, type, until, wait } from './drive.mjs';
import { pressSaid, seenNow, STOP_WATCH, watched } from './press-watch.mjs';

export const PICKER = "document.querySelector('.sheetsmith-compendium-picker-modal')";

/** A part of the open picker, by the end of its class. */
export const part = (name) => `${PICKER}?.querySelector('.sheetsmith-compendium-picker-${name}')`;
export const partsOf = (name) => `[...(${PICKER}?.querySelectorAll('.sheetsmith-compendium-picker-${name}') ?? [])]`;

export const SEARCH = part('search');
export const ADD = part('add');

/** An expression yielding a component's element on the opened sheet, by its label. */
export const component = (label) =>
	`[...${ROOT}.querySelectorAll(${JSON.stringify(LABELS)})].find((el) => el.textContent === ${JSON.stringify(label)})?.parentElement`;

export const pickButton = (label) => `${component(label)}?.querySelector('.sheetsmith-record-pick')`;
export const recordAt = (label, at) => `${component(label)}?.querySelectorAll('.sheetsmith-record')[${at}]`;
export const lastRecord = (label) => `[...(${component(label)}?.querySelectorAll('.sheetsmith-record') ?? [])].at(-1)`;

/** Open the record at `at` in the list called `label`, and return the line saying where it came from. */
export async function sourceOf(ctx, label, at, by = clickAt) {
	const button = `${recordAt(label, at)}?.querySelector('.sheetsmith-record-disclosure')`;
	if ((await ctx.evaluate(`${button}?.getAttribute('aria-expanded')`)) !== 'true') {
		await by(ctx, button, `the arrow of record ${at + 1}`);
	}
	return until(
		() => ctx.evaluate(`${recordAt(label, at)}?.querySelector('.sheetsmith-record-source')?.textContent || null`),
		OPEN_BOUND_MS,
		`Record ${at + 1} did not say where it came from.`,
	);
}

/** A row of the open picker, by its entry's name and, where two share one, its book. */
export const row = (name, book = null) => {
	const held = (what, text) => `el.querySelector('.sheetsmith-compendium-picker-${what}')?.textContent === ${JSON.stringify(text)}`;
	return `${partsOf('row')}.find((el) => ${held('name', name)}${book === null ? '' : ` && ${held('book', book)}`})`;
};
export const boxOf = (name, book) => `${row(name, book)}?.querySelector('input')`;

/** The marks of a row, `el`, that are seen, of those laid out both as they rest and as they are once ticked. */
export const SEEN = `[...el.querySelectorAll('.sheetsmith-compendium-picker-mark')].filter((mark) => getComputedStyle(mark).visibility === 'visible')`;

/** What a mark, `mark`, reads as: its words without the ones a narrow window leaves out. */
export const READS = `[...mark.lastElementChild.childNodes].filter((part) => part.nodeType === 3 || getComputedStyle(part).display !== 'none').map((part) => part.textContent).join('')`;

/** Every row as it reads: the entry's name, and what it is marked with. */
export const rows = (ctx) =>
	ctx.evaluate(`${partsOf('row')}.map((el) => ({
		name: el.querySelector('.sheetsmith-compendium-picker-name').textContent,
		marks: ${SEEN}.map((mark) => ${READS}),
	}))`);

export const namesOf = (found) => found.map(({ name }) => name);

/** Type a search over whatever Search holds, with Search already focused. */
export async function search(ctx, text, expected) {
	await selectAll(ctx);
	await type(ctx, text);
	await until(
		async () => JSON.stringify(namesOf(await rows(ctx))) === JSON.stringify(expected),
		OPEN_BOUND_MS,
		`Searching "${text}" did not leave ${expected.join(', ')}.`,
	);
}

/** Press a row's checkbox and wait until it is chosen, or not: a tap's click comes a moment after the finger lifts. */
export async function tick(ctx, by, name, chosen) {
	await by(ctx, boxOf(name), `the checkbox of ${name}`);
	await until(
		async () => (await ctx.evaluate(`${boxOf(name)}?.checked`)) === chosen,
		OPEN_BOUND_MS,
		`Pressing ${name} did not ${chosen ? 'choose' : 'take back'} it.`,
	);
}

const LISTED = `${PICKER}?.querySelector('.sheetsmith-compendium-picker-row') != null`;

/** Wait until the open picker lists its entries. `also` is asked for in the page once it does. */
export const listed = (ctx, also = 'true') => until(() => ctx.evaluate(`${LISTED} && ${also}`), OPEN_BOUND_MS, 'The picker listed no entries.');

/** Wait until no picker is open. */
export const shut = (ctx) => until(() => ctx.evaluate(`${PICKER} === null`), OPEN_BOUND_MS, 'The picker did not close.');

/**
 * Open a list's picker with a press, `by` a click or a tap, and wait for its rows, and
 * until it is at rest: a phone's slides up from the foot of the screen.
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
	await atRest(ctx, PICKER, 'The picker');
}

/** Press Tab, or Shift+Tab, until `focused` holds. */
export async function tabUntil(ctx, focused, what, { shift = false, most = 120 } = {}) {
	for (let pressed = 0; pressed < most; pressed++) {
		if (await ctx.evaluate(focused)) return;
		await press(ctx, 'Tab', { shift });
	}
	throw new Error(`${what} was not reached in ${most} presses of Tab.`);
}

/**
 * Open a list's picker from the keyboard, from whatever on the sheet has focus above it,
 * and leave what it lists to the caller.
 * **A check by taps does this for the last list of a sheet alone.** The app's floating bar
 * covers the end of a sheet on a phone, that list's **From compendium** with it, which is
 * known and left alone: no finger reaches the button, and nothing here moves the bar or
 * styles the page.
 */
export async function openPickerByKeys(ctx, label) {
	await tabUntil(ctx, `document.activeElement === ${pickButton(label)}`, `From compendium in "${label}"`);
	await press(ctx, 'Enter', { text: '\r' });
}

/** Run `each` in a window emulated at `width` by `height` with a pointer, and give the app its own back. */
export async function onDesktop(ctx, each, { width = 1280, height = 800 } = {}) {
	try {
		await ctx.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
		await wait(500);
		await each();
	} finally {
		await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
		await wait(500);
	}
}

/** Give the emulated phone a screen this wide. */
export async function phoneScreen(ctx, width = 380) {
	await ctx.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 3, mobile: true });
	await wait(500);
}

/**
 * Run `each` on the app's own phone emulation at 380 by 800 with touch on, and put
 * the app back whatever it threw. A check that wants another width asks
 * `phoneScreen` for it inside, since going in and out reloads the app.
 */
export async function onPhone(ctx, each) {
	let failure = null;
	let switched = false;
	try {
		switched = true;
		await setMobileEmulation(ctx, true);
		await ctx.send('Emulation.setTouchEmulationEnabled', { enabled: true });
		await phoneScreen(ctx);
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
