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
 * The layout editor's half, what choosing a kind fills, is
 * `docs/features/compendium-editor-layout.md`'s, on that layout with **Loose
 * spells** naming no kind yet.
 *
 * **A second fixture** holds a compendium of hundreds of entries, and its own
 * character and layout, from the same recipe:
 *
 *     node vault-check/compendium-scale-fixture.mjs
 *
 * The checks that open it, and the pictures of the picker over both, are
 * `compendium-scale-checks.mjs`'s, run after these.
 *
 * Each check starts from the fixture as built, whatever has been tried on the
 * vault's copy since, and stages what it needs by picking, as a reader would.
 * The runner puts the vault's own copy back after each.
 */

import { rmSync } from 'node:fs';
import { join } from 'node:path';

import {
	ADD,
	boxOf,
	component,
	lastRecord,
	listed,
	namesOf,
	onPhone,
	openPicker,
	part,
	PICKER,
	pickButton,
	recordAt,
	row,
	rows,
	search,
	SEARCH,
	READS,
	SEEN,
	shut,
	sourceOf,
	tabUntil,
	tick,
} from '../compendium-drive.mjs';
import { button as buttonIn, choose as chooseIn, keyed, opened as pageOpened } from '../compendium-editor-drive.mjs';
import { FINGER, lowBoxes, px } from '../boxes.mjs';
import { staged } from '../compendium-editor-state.mjs';
import * as fixture from '../compendium-fixture.mjs';
import { fixtureFiles, inVault, LAYOUT, NOTE, record, TWO_PICKS } from '../compendium-fixture.mjs';
import { scaleChecks } from '../compendium-scale-checks.mjs';
import { fixtureFiles as scaleFiles } from '../compendium-scale-fixture.mjs';
import {
	choose,
	clickAt,
	closeEditor,
	EDITOR_ROOT,
	installFixture,
	noteBytes,
	OPEN_BOUND_MS,
	openEditor,
	press,
	ROOT,
	selectAll,
	settle,
	tapAt,
	type,
	until,
	waitForWrite,
	writtenOnce,
} from '../drive.mjs';
import { shotName, TWO_THEMES, withThemeMatrix } from '../theme-matrix.mjs';

/** The note every check opens, as a vault path. */
export const note = NOTE;

/** Every file of both fixtures as the recipe builds it, by its vault path. */
const BUILT = Object.fromEntries(Object.entries({ ...fixtureFiles(), ...scaleFiles() }).map(([path, text]) => [inVault(path), text]));
const CORE_RULES = inVault(fixture.CORE_RULES);

/** The vault files these checks may change, as vault paths. */
export const fixtures = Object.keys(BUILT);

/** Put the vault's copy of each file that is no longer as built back to it. */
async function asBuilt(ctx) {
	// A file the runner put back a moment ago reaches the app through its watcher.
	await until(
		() => ctx.evaluate(`${JSON.stringify(fixtures)}.every((path) => app.vault.getFileByPath(path) !== null)`),
		OPEN_BOUND_MS,
		'The app does not have every fixture file; build both fixtures as the header says.',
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

/** Pick entries by name from a list in one go, and return the note's bytes once written. */
async function pick(ctx, label, ...names) {
	const before = noteBytes(ctx, note);
	await openPicker(ctx, label);
	for (const name of names) await clickAt(ctx, boxOf(name), `the checkbox of ${name}`);
	await clickAt(ctx, ADD, 'the Add button');
	await shut(ctx);
	return writtenOnce(ctx, note, before);
}

/** What opens the entry of the record at `at` in Spells, on the line saying where it came from. */
const sourceButton = (at) => `${recordAt(SPELLS, at)}?.querySelector('.sheetsmith-record-source-open')`;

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

/** What the picker says is wrong with the files: its count, and each line. */
const problems = (ctx) =>
	ctx.evaluate(`(() => {
		const found = ${PICKER}?.querySelector('.sheetsmith-compendium-picker-problems');
		if (!found) return null;
		return { count: found.querySelector('summary').textContent, lines: [...found.querySelectorAll('li')].map((el) => el.textContent) };
	})()`);

/** Every notice on screen. */
const notices = (ctx) => ctx.evaluate(`[...document.querySelectorAll('.notice')].map((el) => el.textContent)`);

/** A row as a tick could change it: its lines, their icons, its height, and the bar's words. */
const rowNow = (ctx, name) =>
	ctx.evaluate(`((el) => ({
		marks: ${SEEN}.map((mark) => ${READS}),
		icons: ${SEEN}.map((mark) => mark.querySelector('svg')?.getAttribute('class') ?? ''),
		height: el.getBoundingClientRect().height,
		bar: ${PICKER}.querySelector('.sheetsmith-compendium-picker-chosen').textContent,
	}))(${row(name)})`);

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

/** The label of a row that is on the sheet, itself or by name, whose words are fewer in a narrow window. */
const ON_THE_SHEET = /^(On the sheet( \d+ times)?|Same name( on the sheet)?)$/;

/**
 * Tick each of these rows in the open picker and then untick it. Each must turn
 * its label into what it adds and be counted, and keep its height.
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
		ctx.expect(after.marks[line], 'Adds another', `ticking ${name} warns`);
		ctx.expect(after.icons[line] !== before.icons[line] && after.icons[line].includes('plus'), true, `with an icon of its own (${after.icons[line]})`);
		ctx.expect(after.height, before.height, `the row of ${name} keeps its height`);
		ctx.expect(after.bar, `${at + 1} chosen, ${at + 1} already on the sheet`, 'the bar counts it');
	}
	// Beside the buttons where there is room, and on a line of its own over them on a phone.
	const clear = await ctx.evaluate(`(() => {
		const words = ${part('chosen')}.getBoundingClientRect();
		const review = ${part('review')}.getBoundingClientRect();
		const add = ${ADD}.getBoundingClientRect();
		return (words.right <= review.left || words.bottom <= review.top) && review.right <= add.left && add.right <= innerWidth;
	})()`);
	ctx.expect(clear, true, 'the count and the two buttons are clear of each other');
	const said = await ctx.evaluate(`${part('names')}.textContent`);
	ctx.expect(names.every((name) => said.includes(name)), true, `the names of what is chosen follow the count (${said})`);
	ctx.log(`shot: ${await ctx.shotOf(PICKER, shot)}`);
	for (const [at, name] of names.entries()) {
		await tick(ctx, by, name, false);
		const { marks, icons, height } = await rowNow(ctx, name);
		const { bar: _bar, ...asBefore } = rest[at];
		ctx.expect({ marks, icons, height }, asBefore, `unticking ${name} puts its line back`);
	}
}

/** The fixture's layout with **Loose spells** naming no kind, and two fields a spell has and one it has not. */
function withoutKind() {
	const layout = JSON.parse(BUILT[LAYOUT]);
	const list = layout.components.find(({ label }) => label === LOOSE);
	delete list.compendiumKind;
	list.fields = [
		{ key: 'Level', type: 'level', levels: ['Spark', 'First', 'Second'] },
		{ key: 'casting_time', type: 'text' },
		{ key: 'Prepared', type: 'toggle' },
	];
	return `${JSON.stringify(layout, null, '\t')}\n`;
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
			expectTwoPicks(ctx, before, await writtenOnce(ctx, note, before));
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
		name: 'renaming the switch to a name no modifier can read asks first, and Cancel writes nothing',
		async run(ctx) {
			const before = noteBytes(ctx, LAYOUT);
			await openEditor(ctx, LAYOUT);
			try {
				await choose(ctx, SPELLS);
				const key = `${EDITOR_ROOT}.querySelector('[data-sheetsmith-focus="spells-col-3-key"]')`;
				ctx.expect(await ctx.evaluate(`${key}?.value`), 'Active', 'the fourth field is the switch');
				await clickAt(ctx, key, 'the key of Active');
				await selectAll(ctx);
				// A name one can read is carried into the modifiers, and asks nothing (`docs/features/field-change-conditions.md`).
				await type(ctx, 'Is raised');
				await press(ctx, 'Tab');
				const asked = await until(
					() => ctx.evaluate(`document.querySelector('.modal')?.textContent ?? null`),
					OPEN_BOUND_MS,
					'Renaming the switch asked nothing.',
				);
				ctx.log(asked);
				ctx.expect(asked.includes('Rename "Active" to "Is raised"? It turns picked modifiers on, and no modifier can read a name like that.'), true, 'the question says what renaming does');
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
		name: 'choosing a kind fills the fields that match, and a pick writes both',
		async run(ctx) {
			await installFixture(ctx, LAYOUT, withoutKind());
			const before = noteBytes(ctx, LAYOUT);
			await openEditor(ctx, LAYOUT);
			try {
				await choose(ctx, LOOSE);
				const menu = `${EDITOR_ROOT}.querySelector('[data-sheetsmith-focus="cfg-loose_spells-compendiumKind"]')`;
				await until(() => ctx.evaluate(`[...(${menu}?.options ?? [])].some((el) => el.textContent === 'Spell')`), OPEN_BOUND_MS, 'The menu did not offer Spell.');
				ctx.expect((await settle(ctx, LAYOUT)).equals(before), true, 'opening the layout wrote nothing');
				await chooseIn(ctx, menu, 'Spell');
				const list = JSON.parse((await writtenOnce(ctx, LAYOUT, before)).toString('utf8')).components.find(({ label }) => label === LOOSE);
				ctx.expect(list.compendiumKind, 'spell', 'the list names the kind');
				ctx.expect(list.fields.map(({ from }) => from ?? null), ['level', 'casting', null], 'the same write filled the two that match');
				const report = `${menu}?.closest('.setting-item')?.nextElementSibling`;
				ctx.expect(
					await until(() => ctx.evaluate(`${report}?.textContent || null`), OPEN_BOUND_MS, 'Nothing said what was not matched.'),
					'Not filled: Prepared. Spell also has Range and Paths, which no field here takes.',
					'the line under the menu says what was not matched',
				);
				await withThemeMatrix(ctx, async (combo) => {
					ctx.log(`shot: ${await ctx.shotOf(`${report}`, shotName('kind-filled', combo), { scroll: true })}`);
				});
			} finally {
				await closeEditor(ctx);
			}
			const held = noteBytes(ctx, note);
			const after = await pick(ctx, LOOSE, 'Lantern ward');
			ctx.expect(after.subarray(0, held.length).equals(held), true, 'the bytes before the new record are unchanged');
			ctx.expect(
				after.subarray(held.length).toString('utf8'),
				`\n## ${LOOSE}\n\n${record(
					'Lantern ward',
					['Level: 1', 'casting_time: 1 reaction', 'Compendium entry: core-revised/lantern-ward'],
					'Warm light flares as a blow lands.',
				)}`,
				'the note gained the record, with both values',
			);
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
			const after = (await writtenOnce(ctx, note, before)).toString('utf8');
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
			const marksOf = async (name) => (await rowNow(ctx, name)).marks.filter((said) => ON_THE_SHEET.test(said));

			await openPicker(ctx, LOOSE);
			ctx.expect(await marksOf('Cinder lash'), ['Same name on the sheet'], 'Cinder lash is marked by its name alone');
			await tickedWarns(ctx, clickAt, ['Lantern ward', 'Cinder lash'], 'again');
			await press(ctx, 'Escape');
			await shut(ctx);
			ctx.expect((await settle(ctx, note)).equals(before), true, 'opening and ticking left the note byte-identical');

			await onPhone(ctx, async () => {
				await openPicker(ctx, SPELLS, tapAt);
				ctx.expect(await marksOf('Lantern ward'), ['Same name'], 'Lantern ward is marked by its name alone');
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
			expectTwoPicks(ctx, before, await writtenOnce(ctx, note, before));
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
				// Those that are drawn, since the filters are folded away until they are asked for.
				const small = () =>
					ctx.evaluate(lowBoxes(`[...${PICKER}.querySelectorAll(
						'.modal-content button, .sheetsmith-compendium-picker-check, .sheetsmith-compendium-picker-switch, .sheetsmith-compendium-picker-option, .sheetsmith-compendium-picker-search, summary'
					)].filter((el) => el.getClientRects().length > 0)`));
				ctx.expect(await small(), [], 'every control is at least 44px tall under a finger');
				await tapAt(ctx, part('filter-toggle'), 'Filter');
				await tapAt(ctx, part('filter-button'), 'the first filter');
				await until(() => ctx.evaluate(`${part('option')}?.getClientRects().length > 0`), OPEN_BOUND_MS, 'The checkboxes did not open.');
				ctx.expect(await small(), [], 'and so is every control of the filters');
				await tapAt(ctx, part('back'), 'the way back to the list');
				await until(() => ctx.evaluate(`${part('row')}?.getClientRects().length > 0`), OPEN_BOUND_MS, 'The list did not come back.');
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
				expectTwoPicks(ctx, before, await writtenOnce(ctx, note, before));
			});
		},
	},
	{
		name: "the line of a picked record opens its entry, by mouse and by keyboard, and the way back is to that line",
		async run(ctx) {
			// The editor's own tabs and unsaved text are set aside, and put back after it.
			await staged(ctx, [], async () => {
				const before = noteBytes(ctx, note);
				const back = `Back to ${note.split('/').at(-1).replace('.md', '')}`;
				const isBack = (at) => until(() => ctx.evaluate(`document.activeElement === ${sourceButton(at)}`), OPEN_BOUND_MS, `The way back did not lead to the line of record ${at + 1}.`);

				ctx.log(await sourceOf(ctx, SPELLS, TIED.ember));
				ctx.log(`shot: ${await ctx.shotOf(recordAt(SPELLS, TIED.ember), 'line', { scroll: true })}`);
				await clickAt(ctx, sourceButton(TIED.ember), 'the line of Ember lash');
				await pageOpened(ctx, 'Ember lash');
				await clickAt(ctx, buttonIn(back), back);
				await isBack(TIED.ember);

				await sourceOf(ctx, SPELLS, TIED.tide);
				await ctx.evaluate(`(() => { ${recordAt(SPELLS, TIED.tide)}.querySelector('.sheetsmith-record-disclosure').focus(); return true; })()`);
				await tabUntil(ctx, `document.activeElement === ${sourceButton(TIED.tide)}`, 'the line of Tide step');
				await press(ctx, 'Enter', { text: '\r' });
				await pageOpened(ctx, 'Tide step');
				ctx.expect(await ctx.evaluate(`${keyed('back')} !== undefined`), true, 'the page has its own way back too, to the table');
				await tabUntil(ctx, `document.activeElement === ${buttonIn(back)}`, back, { shift: true });
				await press(ctx, 'Space');
				await isBack(TIED.tide);
				// Reached by a key, so it has its ring.
				await withThemeMatrix(ctx, async (combo) => {
					ctx.log(`shot: ${await ctx.shotOf(recordAt(SPELLS, TIED.tide), shotName('focused', combo), { scroll: true })}`);
				}, { combos: TWO_THEMES });
				ctx.expect((await settle(ctx, note)).equals(before), true, 'the note is byte-identical');
			});
		},
	},
	{
		name: 'on a phone: the line of a picked record, which is a button, and that of an entry that is gone, which is text',
		async run(ctx) {
			await onPhone(ctx, async () => {
				const before = noteBytes(ctx, note);
				for (const [what, at, opens] of [['found', TIED.ember, true], ['gone', TIED.gone, false]]) {
					ctx.log(await sourceOf(ctx, SPELLS, at, tapAt));
					await withThemeMatrix(ctx, async (combo) => {
						ctx.log(`shot: ${await ctx.shotOf(recordAt(SPELLS, at), shotName(what, combo), { scroll: true })}`);
					}, { combos: TWO_THEMES });
					const high = await ctx.evaluate(`((el) => (el?.offsetParent == null ? null : el.getBoundingClientRect().height))(${sourceButton(at)})`);
					ctx.expect(opens ? px(high) >= FINGER : high === null, true, `the line of an entry that is ${what} ${opens ? 'is a button at least 44px high' : 'is text'}: ${high}`);
				}
				ctx.expect((await settle(ctx, note)).equals(before), true, 'the note is byte-identical');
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
				await sourceOf(ctx, SPELLS, TIED.ember),
				`${missing('ember-lash')} Cinder lash (Core rules, revised) replaced it. ${keeps}`,
				'the record says what replaced its entry',
			);
			ctx.expect(
				await sourceOf(ctx, SPELLS, TIED.tide),
				`${missing('tide-step')} Tide step (Core rules, revised) and Tide step, the long way (My table) replaced it. ${keeps}`,
				'the record names both entries that replaced its own',
			);
			ctx.expect(await sourceOf(ctx, SPELLS, TIED.gone), `${missing('gone')} ${keeps}`, 'an entry nothing replaced is only missing');
			ctx.expect(
				await ctx.evaluate(`[${[TIED.ember, TIED.tide, TIED.gone].map(sourceButton).join(', ')}].map((el) => el?.offsetParent == null)`),
				[true, true, true],
				'each of the three lines is text, with nothing to press',
			);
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
			ctx.expect(said.includes(`Left out, since ${LOOSE} has no modifier field.`), true, 'the notice says why');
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
			await until(() => ctx.evaluate(`(${part('prose')}?.textContent ?? '').trim() !== ''`), OPEN_BOUND_MS, 'The preview did not draw.');
			await withThemeMatrix(ctx, async (combo) => {
				ctx.log(`shot: ${await ctx.shotOf(PICKER, shotName('picker', combo))}`);
			});
			await press(ctx, 'Escape');
			await shut(ctx);
			await sourceOf(ctx, SPELLS, TIED.ember);
			await withThemeMatrix(ctx, async (combo) => {
				ctx.log(`shot: ${await ctx.shotOf(component(SPELLS), shotName('record', combo), { scroll: true })}`);
			});
		},
	},
];

export const checks = [...steps, ...scaleChecks].map(({ name, run }) => ({
	name,
	async run(ctx) {
		await asBuilt(ctx);
		await run(ctx);
	},
}));
