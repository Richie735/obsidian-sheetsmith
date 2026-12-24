/*
 * Picking from a compendium, checked in the real app
 * (`docs/features/compendium.md`, **Held by `npm run vault:check`**).
 *
 * The fixture is not in a clone's vault until it is built, which
 *
 *     node vault-check/compendium-fixture.mjs
 *
 * does from the feature doc's recipe, over nothing already there. It holds the
 * documented Emberfall compendium and one broken file beside it, a layout with a
 * third Record set that has no switch and no modifier field, and a character
 * holding five spells: one typed by hand, and four tied to entries, one of
 * which no longer exists and one of which sits above its record's last field.
 *
 * Each check starts from the fixture as built, whatever has been tried on the
 * vault's copy since, and stages what it needs by picking, as a reader would.
 * The runner puts the vault's own copy back after each.
 */

import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { CORE_RULES, fixtureFiles, LAYOUT, NOTE, TWO_PICKS } from '../compendium-fixture.mjs';
import {
	choose,
	clickAt,
	closeEditor,
	EDITOR_ROOT,
	installFixture,
	LABELS,
	noteBytes,
	OPEN_BOUND_MS,
	openEditor,
	press,
	ROOT,
	selectAll,
	setMobileEmulation,
	settle,
	tapAt,
	type,
	until,
	wait,
	waitForWrite,
} from '../drive.mjs';
import { shotName, withThemeMatrix } from '../theme-matrix.mjs';

/** The note every check opens, as a vault path. */
export const note = NOTE;

/** Every fixture file as the recipe builds it, by its vault path. */
const BUILT = fixtureFiles();

/** The vault files these checks may change, as vault paths. */
export const fixtures = Object.keys(BUILT);

/** Put the vault's copy of each file that is no longer as built back to it. */
async function asBuilt(ctx) {
	// A file the runner put back a moment ago reaches the app through its watcher.
	await until(
		() => ctx.evaluate(`${JSON.stringify(fixtures)}.every((path) => app.vault.getFileByPath(path) !== null)`),
		OPEN_BOUND_MS,
		'The app does not have every fixture file; build the fixture as the header says.',
	);
	for (const [path, text] of Object.entries(BUILT)) {
		if (noteBytes(ctx, path).equals(Buffer.from(text))) continue;
		ctx.log(`${path} was changed since the fixture was built; this check reads it as built`);
		await installFixture(ctx, path, text);
	}
}

const SPELLS = 'Spells';
const KNACKS = 'Knacks';
const LOOSE = 'Loose spells';

/** The records the note starts with, by their place in Spells. */
const TIED = { ember: 1, gone: 2, tide: 3 };

const PICKER = "document.querySelector('.sheetsmith-compendium-picker-modal')";
const SEARCH = `${PICKER}?.querySelector('.sheetsmith-compendium-picker-search')`;
const ADD = `${PICKER}?.querySelector('.sheetsmith-compendium-picker-add')`;

/** An expression yielding a component's element on the opened sheet, by its label. */
const component = (label) =>
	`[...${ROOT}.querySelectorAll(${JSON.stringify(LABELS)})].find((el) => el.textContent === ${JSON.stringify(label)})?.parentElement`;

const pickButton = (label) => `${component(label)}?.querySelector('.sheetsmith-record-pick')`;
const recordAt = (label, at) => `${component(label)}?.querySelectorAll('.sheetsmith-record')[${at}]`;
const lastRecord = (label) => `[...(${component(label)}?.querySelectorAll('.sheetsmith-record') ?? [])].at(-1)`;

/** A row of the open picker, by its entry's name and, where two share one, its book. */
const row = (name, book = '') =>
	`[...(${PICKER}?.querySelectorAll('.sheetsmith-compendium-picker-row') ?? [])].find((el) =>
		el.querySelector('.sheetsmith-compendium-picker-name')?.textContent === ${JSON.stringify(name)} &&
		el.querySelector('.sheetsmith-compendium-picker-detail')?.textContent.startsWith(${JSON.stringify(book)}))`;
const boxOf = (name, book) => `${row(name, book)}?.querySelector('input')`;

/** The lines of a row that are seen, of those laid out both as they rest and as they warn. */
const SEEN = `[...el.querySelectorAll('.sheetsmith-compendium-picker-mark')].filter((mark) => getComputedStyle(mark).visibility === 'visible')`;

/** Every row as it reads: the entry's name, and what it is marked with. */
const rows = (ctx) =>
	ctx.evaluate(`[...(${PICKER}?.querySelectorAll('.sheetsmith-compendium-picker-row') ?? [])].map((el) => ({
		name: el.querySelector('.sheetsmith-compendium-picker-name').textContent,
		marks: ${SEEN}.map((mark) => mark.textContent),
	}))`);

const namesOf = (found) => found.map(({ name }) => name);

/** Wait until the open picker lists its entries. */
const listed = (ctx) => until(async () => (await rows(ctx)).length > 0, OPEN_BOUND_MS, 'The picker listed no entries.');

/** Wait until no picker is open. */
const shut = (ctx) => until(() => ctx.evaluate(`${PICKER} === null`), OPEN_BOUND_MS, 'The picker did not close.');

/** Open a list's picker with a press, `by` a click or a tap, and wait for its rows. */
async function openPicker(ctx, label, by = clickAt) {
	await by(ctx, pickButton(label), `From compendium in "${label}"`);
	await listed(ctx);
}

/** Type a search over whatever Search holds, with Search already focused. */
async function search(ctx, text, expected) {
	await selectAll(ctx);
	await type(ctx, text);
	await until(
		async () => JSON.stringify(namesOf(await rows(ctx))) === JSON.stringify(expected),
		OPEN_BOUND_MS,
		`Searching "${text}" did not leave ${expected.join(', ')}.`,
	);
}

/** Pick entries by name from a list in one go, and return the note's bytes once written. */
async function pick(ctx, label, ...names) {
	const before = noteBytes(ctx, note);
	await openPicker(ctx, label);
	for (const name of names) await clickAt(ctx, boxOf(name), `the checkbox of ${name}`);
	await clickAt(ctx, ADD, 'the Add button');
	await shut(ctx);
	return waitForWrite(ctx, note, before);
}

/** The two picks are the only change, at the end, with every byte before them as it was. */
function expectTwoPicks(ctx, before, after) {
	ctx.expect(after.subarray(0, before.length).equals(before), true, 'the bytes before the new records are unchanged');
	ctx.expect(after.subarray(before.length).toString('utf8'), TWO_PICKS, 'the note gained exactly the two records');
}

/** The Armor class card's number. */
const armorClass = (ctx) =>
	ctx.evaluate(`Number(${component('Armor class')}?.querySelector('.sheetsmith-card-derived')?.textContent.replace(/[^\\d-]/g, ''))`);

const armorClassIs = (ctx, value, what) =>
	until(async () => (await armorClass(ctx)) === value, OPEN_BOUND_MS, `Armor class did not come to ${value}: ${what}.`);

/** Open a record of Spells and return the line saying where it came from. */
async function sourceOf(ctx, at) {
	const button = `${recordAt(SPELLS, at)}?.querySelector('.sheetsmith-record-disclosure')`;
	if ((await ctx.evaluate(`${button}?.getAttribute('aria-expanded')`)) !== 'true') {
		await clickAt(ctx, button, `the arrow of record ${at + 1}`);
	}
	return until(
		() => ctx.evaluate(`${recordAt(SPELLS, at)}?.querySelector('.sheetsmith-record-source')?.textContent || null`),
		OPEN_BOUND_MS,
		`Record ${at + 1} did not say where it came from.`,
	);
}

/** What the picker says is wrong with the files: its count, and each line. */
const problems = (ctx) =>
	ctx.evaluate(`(() => {
		const found = ${PICKER}?.querySelector('.sheetsmith-compendium-picker-problems');
		if (!found) return null;
		return { count: found.querySelector('summary').textContent, lines: [...found.querySelectorAll('li')].map((el) => el.textContent) };
	})()`);

/** Every notice on screen. */
const notices = (ctx) => ctx.evaluate(`[...document.querySelectorAll('.notice')].map((el) => el.textContent)`);

/** Press Tab, or Shift+Tab, until `focused` holds. */
async function tabUntil(ctx, focused, what, { shift = false, most = 120 } = {}) {
	for (let pressed = 0; pressed < most; pressed++) {
		if (await ctx.evaluate(focused)) return;
		await press(ctx, 'Tab', { shift });
	}
	throw new Error(`${what} was not reached in ${most} presses of Tab.`);
}

/** A row as a tick could change it: its lines, their icons, its height, and the bar's words. */
const rowNow = (ctx, name) =>
	ctx.evaluate(`((el) => ({
		marks: ${SEEN}.map((mark) => mark.textContent),
		icons: ${SEEN}.map((mark) => mark.querySelector('svg')?.getAttribute('class') ?? ''),
		height: el.getBoundingClientRect().height,
		bar: ${PICKER}.querySelector('.sheetsmith-compendium-picker-chosen').textContent,
	}))(${row(name)})`);

/** Press a row's checkbox and wait until it is chosen, or not: a tap's click comes a moment after the finger lifts. */
async function tick(ctx, by, name, chosen) {
	await by(ctx, boxOf(name), `the checkbox of ${name}`);
	await until(
		async () => (await ctx.evaluate(`${boxOf(name)}?.checked`)) === chosen,
		OPEN_BOUND_MS,
		`Pressing ${name} did not ${chosen ? 'choose' : 'take back'} it.`,
	);
}

/** Add a record to a list by hand and name it, and return the note's bytes once written. */
async function typeRecord(ctx, label, name) {
	const before = noteBytes(ctx, note);
	await clickAt(ctx, `${component(label)}?.querySelector('.sheetsmith-record-add:not(.sheetsmith-record-pick)')`, `the Add button of "${label}"`);
	await waitForWrite(ctx, note, before);
	const added = noteBytes(ctx, note);
	await clickAt(ctx, `${lastRecord(label)}?.querySelector('.sheetsmith-record-name-input')`, 'the name of the record added by hand');
	await selectAll(ctx);
	await type(ctx, name);
	await press(ctx, 'Enter');
	await waitForWrite(ctx, note, added);
	return settle(ctx, note);
}

/** The line of a row that says it is on the sheet, itself or by name. */
const ON_THE_SHEET = /^(On the sheet( \d+ times)?(, and as .+)?|Same name on the sheet)$/;

/**
 * Tick each of these rows in the open picker and then untick it. Each must turn
 * its line into a warning and be counted, and keep its height.
 */
async function tickedWarns(ctx, by, names, shot) {
	const rest = [];
	for (const [at, name] of names.entries()) {
		const before = await rowNow(ctx, name);
		rest.push(before);
		const line = before.marks.findIndex((said) => ON_THE_SHEET.test(said));
		ctx.expect(line >= 0, true, `${name} says it is on the sheet (${before.marks.join('; ')})`);
		await tick(ctx, by, name, true);
		const after = await rowNow(ctx, name);
		ctx.expect(after.marks[line], `${before.marks[line]}, adds another`, `ticking ${name} warns`);
		ctx.expect(after.icons[line] !== before.icons[line] && after.icons[line].includes('triangle'), true, `with the warning icon (${after.icons[line]})`);
		ctx.expect(after.height, before.height, `the row of ${name} keeps its height`);
		ctx.expect(after.bar, `${at + 1} chosen, ${at + 1} already on the sheet`, 'the bar counts it');
	}
	const beside = await ctx.evaluate(`(() => {
		const words = ${PICKER}.querySelector('.sheetsmith-compendium-picker-chosen').getBoundingClientRect();
		const button = ${ADD}.getBoundingClientRect();
		return words.right <= button.left && words.top < button.bottom && button.top < words.bottom && button.right <= innerWidth;
	})()`);
	ctx.expect(beside, true, 'the count is beside the button');
	ctx.log(`shot: ${await ctx.shotOf(PICKER, shot)}`);
	for (const [at, name] of names.entries()) {
		await tick(ctx, by, name, false);
		const { marks, icons, height } = await rowNow(ctx, name);
		const { bar: _bar, ...asBefore } = rest[at];
		ctx.expect({ marks, icons, height }, asBefore, `unticking ${name} puts its line back`);
	}
}

/** Run `each` on the app's own phone emulation at 380 wide with touch on, and put the app back whatever it threw. */
async function onPhone(ctx, each) {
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

const steps = [
	{
		name: 'two entries picked by searching land as exactly two records',
		async run(ctx) {
			const before = noteBytes(ctx, note);
			await openPicker(ctx, SPELLS);
			await clickAt(ctx, SEARCH, 'Search');
			await search(ctx, 'lash', ['Cinder lash']);
			await clickAt(ctx, boxOf('Cinder lash'), 'the checkbox of Cinder lash');
			await clickAt(ctx, SEARCH, 'Search');
			await search(ctx, 'lantern', ['Lantern ward']);
			await clickAt(ctx, boxOf('Lantern ward'), 'the checkbox of Lantern ward');
			ctx.expect(await ctx.evaluate(`${ADD}.textContent`), 'Add 2 spells', 'the button counts both, though a search hides one');
			await clickAt(ctx, ADD, 'the Add button');
			await shut(ctx);
			expectTwoPicks(ctx, before, await waitForWrite(ctx, note, before));
		},
	},
	{
		name: 'a picked modifier follows its switch',
		async run(ctx) {
			await armorClassIs(ctx, 10, 'nothing is on yet');
			await pick(ctx, SPELLS, 'Lantern ward');
			await armorClassIs(ctx, 10, 'the picked ward is off');
			const toggle = `${lastRecord(SPELLS)}?.querySelector('.sheetsmith-record-field-toggle button')`;
			await clickAt(ctx, toggle, 'Active on the picked ward');
			await armorClassIs(ctx, 13, 'the ward is on');
			await clickAt(ctx, toggle, 'Active on the picked ward');
			await armorClassIs(ctx, 10, 'the ward is off again');
		},
	},
	{
		name: 'renaming the switch asks first, and Cancel writes nothing',
		async run(ctx) {
			const before = noteBytes(ctx, LAYOUT);
			await openEditor(ctx, LAYOUT);
			try {
				await choose(ctx, SPELLS);
				const key = `${EDITOR_ROOT}.querySelector('[data-sheetsmith-focus="spells-col-3-key"]')`;
				ctx.expect(await ctx.evaluate(`${key}?.value`), 'Active', 'the fourth field is the switch');
				await clickAt(ctx, key, 'the key of Active');
				await selectAll(ctx);
				await type(ctx, 'Raised');
				await press(ctx, 'Tab');
				const asked = await until(
					() => ctx.evaluate(`document.querySelector('.modal')?.textContent ?? null`),
					OPEN_BOUND_MS,
					'Renaming the switch asked nothing.',
				);
				ctx.log(asked);
				ctx.expect(asked.includes('Rename "Active" to "Raised"? It turns picked modifiers on'), true, 'the question says what renaming does');
				ctx.log(`shot: ${await ctx.shotOf("document.querySelector('.modal')", 'question')}`);
				const cancel = `[...document.querySelectorAll('.modal button')].find((el) => el.textContent === 'Cancel')`;
				await clickAt(ctx, cancel, 'Cancel');
				ctx.expect((await settle(ctx, LAYOUT)).equals(before), true, 'the layout file is byte-identical');
				ctx.expect(await ctx.evaluate(`${key}?.value`), 'Active', 'the field reads Active again');
			} finally {
				await closeEditor(ctx);
			}
		},
	},
	{
		name: 'one entry picked three times makes three records that are edited alone',
		async run(ctx) {
			for (let time = 0; time < 3; time++) await pick(ctx, KNACKS, 'Ward training');
			const before = noteBytes(ctx, note);
			const parts = before.toString('utf8').split(/(?=^### Ward training$)/m);
			ctx.expect(parts.length, 4, 'the note holds three records named Ward training');
			const name = `${recordAt(KNACKS, 1)}?.querySelector('.sheetsmith-record-name-input')`;
			await clickAt(ctx, name, 'the second name');
			await selectAll(ctx);
			await type(ctx, 'Ward training (heavy wards)');
			await press(ctx, 'Enter');
			const after = (await waitForWrite(ctx, note, before)).toString('utf8');
			const [head, first, second, third] = parts;
			ctx.expect(
				after,
				head + first + second.replace('### Ward training\n', '### Ward training (heavy wards)\n') + third,
				'only the second record changed, and only its name',
			);
			await openPicker(ctx, KNACKS);
			const training = (await rows(ctx)).find((one) => one.name === 'Ward training');
			ctx.expect(training?.marks, ['On the sheet 3 times'], 'the picker counts all three');
			await press(ctx, 'Escape');
			await shut(ctx);
		},
	},
	{
		name: 'ticking an entry on the sheet already warns and moves no row',
		async run(ctx) {
			await pick(ctx, LOOSE, 'Lantern ward');
			await typeRecord(ctx, LOOSE, 'CINDER LASH');
			// For the phone half, in a list whose button no floating bar of the app's
			// covers, where Long shadow is tied to the other entry already.
			const before = await typeRecord(ctx, SPELLS, 'LANTERN WARD');
			const SAME_NAME = ['Same name on the sheet'];
			const marksOf = async (name) => (await rowNow(ctx, name)).marks.filter((said) => ON_THE_SHEET.test(said));

			await openPicker(ctx, LOOSE);
			ctx.expect(await marksOf('Cinder lash'), SAME_NAME, 'Cinder lash is marked by its name alone');
			await tickedWarns(ctx, clickAt, ['Lantern ward', 'Cinder lash'], 'again');
			await press(ctx, 'Escape');
			await shut(ctx);
			ctx.expect((await settle(ctx, note)).equals(before), true, 'opening and ticking left the note byte-identical');

			await onPhone(ctx, async () => {
				await openPicker(ctx, SPELLS, tapAt);
				ctx.expect(await marksOf('Lantern ward'), SAME_NAME, 'Lantern ward is marked by its name alone');
				await tickedWarns(ctx, tapAt, ['Tide step, the long way', 'Lantern ward'], 'again-phone');
				await press(ctx, 'Escape');
				await shut(ctx);
				ctx.expect((await settle(ctx, note)).equals(before), true, 'the note is byte-identical on a phone too');
			});
		},
	},
	{
		name: 'the same pick with the keyboard alone',
		async run(ctx) {
			const before = noteBytes(ctx, note);
			// The reader starts on the sheet's first field; everything after is a key.
			await ctx.evaluate(`(() => { ${ROOT}.querySelector('input')?.focus(); return true; })()`);
			await tabUntil(ctx, `document.activeElement === ${pickButton(SPELLS)}`, 'From compendium');
			await press(ctx, 'Space');
			await listed(ctx);
			const inSearch = `document.activeElement === ${SEARCH}`;
			ctx.expect(await ctx.evaluate(inSearch), true, 'the picker opens with Search focused');
			await search(ctx, 'lash', ['Cinder lash']);
			await press(ctx, 'ArrowDown');
			await press(ctx, 'Space');
			ctx.expect(await ctx.evaluate(`${boxOf('Cinder lash')}?.checked`), true, 'Space chooses the row the down arrow reached');
			await tabUntil(ctx, inSearch, 'Search', { shift: true });
			await search(ctx, 'lantern', ['Lantern ward']);
			await press(ctx, 'ArrowDown');
			await press(ctx, 'Space');
			await press(ctx, 'Enter', { mod: true });
			await shut(ctx);
			expectTwoPicks(ctx, before, await waitForWrite(ctx, note, before));
			await until(
				() => ctx.evaluate(`${component(SPELLS)}?.contains(document.activeElement)`),
				OPEN_BOUND_MS,
				'Focus did not land back in the list.',
			);
		},
	},
	{
		name: 'the same pick on a phone by tapping',
		async run(ctx) {
			await onPhone(ctx, async () => {
				const before = noteBytes(ctx, note);
				await openPicker(ctx, SPELLS, tapAt);
				const small = await ctx.evaluate(`[...${PICKER}.querySelectorAll(
					'.sheetsmith-compendium-picker-check, .sheetsmith-compendium-picker-open, .sheetsmith-compendium-picker-add, .sheetsmith-compendium-picker-search, select'
				)].filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.className)`);
				ctx.expect(small, [], 'every control is at least 44px tall under a finger');
				await tapAt(ctx, SEARCH, 'Search');
				await search(ctx, 'lash', ['Cinder lash']);
				await tapAt(ctx, boxOf('Cinder lash'), 'the checkbox of Cinder lash');
				await tapAt(ctx, SEARCH, 'Search');
				await search(ctx, 'lantern', ['Lantern ward']);
				await tapAt(ctx, boxOf('Lantern ward'), 'the checkbox of Lantern ward');
				const bar = await ctx.evaluate(`(() => { const r = ${ADD}.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`);
				ctx.expect(bar, true, 'the Add button is in view');
				ctx.log(`shot: ${await ctx.shotOf(PICKER, 'picker')}`);
				await tapAt(ctx, ADD, 'the Add button');
				await shut(ctx);
				expectTwoPicks(ctx, before, await waitForWrite(ctx, note, before));
			});
		},
	},
	{
		name: 'a book taken away while the sheet is open leaves its records whole',
		async run(ctx) {
			const before = noteBytes(ctx, note);
			await openPicker(ctx, SPELLS);
			const found = await problems(ctx);
			await press(ctx, 'Escape');
			await shut(ctx);

			// Off the disk, as a sync or a file manager takes it; the runner puts it back.
			rmSync(join(ctx.vault, CORE_RULES));
			await until(
				() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(CORE_RULES)}) === null`),
				OPEN_BOUND_MS,
				'The app did not notice the book was gone.',
			);

			const keeps = 'This spell keeps everything it holds.';
			const missing = (tie) => `From core-rules/${tie}, which is not in the Emberfall compendium.`;
			ctx.expect(
				await sourceOf(ctx, TIED.ember),
				`${missing('ember-lash')} Cinder lash (Core rules, revised) replaced it. ${keeps}`,
				'the record says what replaced its entry',
			);
			ctx.expect(
				await sourceOf(ctx, TIED.tide),
				`${missing('tide-step')} Tide step (Core rules, revised) and Tide step, the long way (My table) replaced it. ${keeps}`,
				'the record names both entries that replaced its own',
			);
			ctx.expect(await sourceOf(ctx, TIED.gone), `${missing('gone')} ${keeps}`, 'an entry nothing replaced is only missing');
			await openPicker(ctx, SPELLS);
			ctx.expect(await problems(ctx), found, 'the picker reports no new problem');
			await press(ctx, 'Escape');
			await shut(ctx);
			ctx.expect((await settle(ctx, note)).equals(before), true, 'the note is byte-identical');
		},
	},
	{
		name: 'a broken file is named, the good entries are offered, and the marks are right',
		async run(ctx) {
			await openPicker(ctx, SPELLS);
			const found = await problems(ctx);
			ctx.expect(found?.count, '1 problem in this compendium', 'the broken file is the one problem');
			ctx.expect(found?.lines[0]?.startsWith('broken.json: '), true, `the problem names its file (${found?.lines[0]})`);
			const offered = await rows(ctx);
			ctx.expect(namesOf(offered), ['Cinder lash', 'Lantern ward', 'Tide step', 'Tide step, the long way'], 'every good entry is offered');
			ctx.expect(offered[0].marks, ['On the sheet as Ember lash (Core rules)'], 'Cinder lash is on the sheet as what it replaced');
			await clickAt(ctx, `[...${PICKER}.querySelectorAll('.sheetsmith-compendium-picker-switch')].find((el) => el.textContent === 'Show replaced entries')?.querySelector('input')`, 'Show replaced entries');
			const old = await until(async () => (await rows(ctx)).find(({ name }) => name === 'Ember lash'), OPEN_BOUND_MS, 'The replaced entry was not shown.');
			ctx.expect(old.marks.includes('On the sheet'), true, `the spell typed by hand is not counted (${old.marks.join('; ')})`);
			await press(ctx, 'Escape');
			await shut(ctx);
		},
	},
	{
		name: 'a modifier the list cannot hold is said, and one that always applies does',
		async run(ctx) {
			await pick(ctx, LOOSE, 'Lantern ward');
			const said = await until(
				async () => (await notices(ctx)).find((text) => text.includes(LOOSE)),
				OPEN_BOUND_MS,
				'Nothing said the modifier was left out.',
			);
			ctx.log(said);
			ctx.expect(said.includes(`${LOOSE} has no modifier field, so`), true, 'the notice says why');
			await armorClassIs(ctx, 10, 'the left-out modifier changes nothing');
			// Might is 6, and the oath adds half of it.
			await pick(ctx, KNACKS, 'Salt oath');
			await armorClassIs(ctx, 13, 'Salt oath applies while it is there');
		},
	},
	{
		name: 'the picker and an opened record in the four themes',
		async run(ctx) {
			await openPicker(ctx, SPELLS);
			await clickAt(ctx, boxOf('Cinder lash'), 'the checkbox of Cinder lash');
			await clickAt(ctx, boxOf('Tide step', 'Core rules, revised'), 'the checkbox of Tide step');
			await clickAt(ctx, `${row('Lantern ward')}?.querySelector('button')`, 'the row of Lantern ward');
			await wait(300);
			await withThemeMatrix(ctx, async (combo) => {
				ctx.log(`shot: ${await ctx.shotOf(PICKER, shotName('picker', combo))}`);
			});
			await press(ctx, 'Escape');
			await shut(ctx);
			await sourceOf(ctx, TIED.ember);
			await withThemeMatrix(ctx, async (combo) => {
				ctx.log(`shot: ${await ctx.shotOf(component(SPELLS), shotName('record', combo), { scroll: true })}`);
			});
		},
	},
];

export const checks = steps.map(({ name, run }) => ({
	name,
	async run(ctx) {
		await asBuilt(ctx);
		await run(ctx);
	},
}));
