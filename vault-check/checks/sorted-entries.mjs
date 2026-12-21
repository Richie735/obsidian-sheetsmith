/*
 * Sorted entries, checked in the real app (`docs/features/sorted-entries.md`,
 * § By running it).
 *
 * **The reader's sort lives in `localStorage`, not in a file**, so the runner's
 * hashes cannot put it back. Every check runs inside `keepingSorts`: it reads
 * the two entries the fixtures sort under before it starts, clears them so it
 * starts from the note's order, and puts each back after it ends, `null` where
 * there was none, so a run leaves this device's state as it found it.
 *
 * **A write straight to `localStorage` is read only after a plugin reload.**
 * The sheet view keeps a session copy of each layout's entry and writes it
 * through (D13), so an entry changed under it is not seen by a sheet opened
 * later in the same session. Each put-back, and check 7's planted entry, is
 * followed by `plugin:reload`, which starts a fresh copy.
 *
 * Panel changes go through the panel's own selects, set and changed as the
 * platform reports a choice: a native select's menu cannot be pressed through
 * CDP. Every other press is a real one.
 */

import {
	clickAt,
	closeSheet,
	inComponent,
	LABELS,
	noteBytes,
	noteHash,
	openSheet,
	press,
	ROOT,
	selectAll,
	settle,
	statusOf,
	type,
	until,
	wait,
	waitForWrite,
	WRITE_BOUND_MS,
} from '../drive.mjs';
import { isThemeMuted, LARGE_RATIO, PAGE_HELPERS } from '../contrast.mjs';
import { shotName, withThemeMatrix } from '../theme-matrix.mjs';

/** The note every check opens, as a vault path. */
export const note = 'Characters/Tables.md';

const SECOND = 'Characters/Tables 2.md';
const RECORDS = 'Characters/Records.md';
const TABLE_LAYOUT = 'Sheetsmith layouts/Table variations.sheetsmith';
const RECORD_LAYOUT = 'Sheetsmith layouts/Record variations.sheetsmith';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, SECOND, RECORDS, TABLE_LAYOUT, RECORD_LAYOUT];

/** The two entries the fixtures' sorts live under. */
const KEYS = ['sheetsmith-sort:Table variations', 'sheetsmith-sort:Record variations'];

const GEAR = 'Sorted gear';
const SPELLS = 'Sorted spells';
const GROUPED = 'Grouped spells';

/** Weight, high to low, then Item: check 2's sort, which most checks start from. */
const BY_WEIGHT = [
	{ by: 'Weight', dir: 'desc' },
	{ by: '', dir: 'asc' },
];

const PANEL = "document.querySelector('.sheetsmith-panel')";
const OPEN_BOUND_MS = 10000;
const RELOAD_BOUND_MS = 45000;

/** An expression yielding a component's element on the opened sheet, by its label. */
const component = (label) =>
	`[...${ROOT}.querySelectorAll(${JSON.stringify(LABELS)})].find((el) => el.textContent === ${JSON.stringify(label)})?.parentElement`;

/** An expression yielding a component's sort button. */
const sortButton = (label) => `${component(label)}?.querySelector('.sheetsmith-sort-button')`;

/** A wikilink as it reads, its alias where it has one: `[[Rope\|Hempen rope]]` reads Hempen rope. */
const READS = `(text) => text.replace(/\\[\\[([^\\]|\\\\]+)(?:\\\\?\\|([^\\]]+))?\\]\\]/g, (_, target, alias) => alias ?? target).trim()`;

/** A Table's drawn rows, as their names in drawn order (a blank name reads ''). */
const tableNames = (ctx, label) =>
	inComponent(
		ctx,
		label,
		`const reads = ${READS};
		return [...component.querySelectorAll('tbody tr')]
			.filter((tr) => !tr.hidden && tr.querySelector('th') !== null && tr.querySelector('.sheetsmith-table-empty') === null)
			.map((tr) => reads(tr.querySelector('th input')?.value ?? tr.querySelector('th')?.textContent ?? ''));`,
	);

/** A Record set's drawn records, as their names in drawn order. */
const recordNames = (ctx, label) =>
	inComponent(
		ctx,
		label,
		`const reads = ${READS};
		return [...component.querySelectorAll('.sheetsmith-record')].map((record) =>
			reads(record.querySelector('input[aria-label="Spell"]')?.value ?? record.querySelector('.sheetsmith-record-summary')?.textContent ?? ''),
		);`,
	);

/** A grouped Record set's groups, each its heading and its records' names in drawn order. */
const groupedNames = (ctx, label) =>
	inComponent(
		ctx,
		label,
		`const reads = ${READS};
		return [...component.querySelectorAll('.sheetsmith-record-group')].map((group) => ({
			name: group.querySelector('.sheetsmith-record-group-name')?.textContent ?? '',
			records: [...group.querySelectorAll('.sheetsmith-record')].map((record) =>
				reads(record.querySelector('input[aria-label="Spell"]')?.value ?? record.querySelector('.sheetsmith-record-summary')?.textContent ?? ''),
			),
		}));`,
	);

/** One stored entry as text, or null where there is none. */
const stored = (ctx, key) => ctx.evaluate(`(() => { const v = app.loadLocalStorage(${JSON.stringify(key)}); return v == null ? null : JSON.stringify(v); })()`);

/** Write one entry, `null` deleting it. */
const plant = (ctx, key, value) =>
	ctx.evaluate(`(() => { app.saveLocalStorage(${JSON.stringify(key)}, ${value === null ? 'null' : value}); return true; })()`);

/** Reload the plugin and wait until it has loaded again, so the store reads `localStorage` afresh. */
async function reloadPlugin(ctx) {
	await ctx.command('plugin:reload', { id: 'sheetsmith' });
	await until(() => ctx.evaluate('app.plugins.plugins.sheetsmith?._loaded === true'), RELOAD_BOUND_MS, 'The plugin did not load again after a reload.');
	await wait(1000);
}

/**
 * Run `body` from no sort on either fixture layout, and put both entries back
 * after it, as the header says.
 */
async function keepingSorts(ctx, body) {
	const saved = [];
	for (const key of KEYS) saved.push(await stored(ctx, key));
	ctx.log(`sorts before: ${KEYS.map((key, at) => `${key} = ${saved[at] ?? 'none'}`).join('; ')}`);
	if (saved.some((value) => value !== null)) {
		await closeSheet(ctx);
		for (const key of KEYS) await plant(ctx, key, null);
		await reloadPlugin(ctx);
		await ctx.open();
	}
	try {
		await body();
	} finally {
		await closeSheet(ctx);
		for (const [at, key] of KEYS.entries()) await plant(ctx, key, saved[at]);
		await reloadPlugin(ctx);
		for (const [at, key] of KEYS.entries()) {
			ctx.expect(await stored(ctx, key), saved[at], `${key} is put back as the run found it`);
		}
	}
}

/** Open a component's sort panel with a real press on its button. */
async function openPanel(ctx, label) {
	await clickAt(ctx, sortButton(label), `sort button of "${label}"`);
	await until(() => ctx.evaluate(`${PANEL}?.querySelector('.sheetsmith-sort-actions') != null`), OPEN_BOUND_MS, `The sort panel of "${label}" did not open.`);
}

/** Close the panel with Escape. */
async function closePanel(ctx) {
	await press(ctx, 'Escape');
	await until(() => ctx.evaluate(`${PANEL} === null`), OPEN_BOUND_MS, 'Escape did not close the sort panel.');
}

/** How many lines the open panel draws. */
const lineCount = (ctx) => ctx.evaluate(`${PANEL}?.querySelectorAll('.sheetsmith-sort-line').length ?? 0`);

/** Press one of the panel's actions, **Add sort** or **Clear sort**. */
const pressAction = (ctx, word) =>
	clickAt(ctx, `[...(${PANEL}?.querySelectorAll('.sheetsmith-sort-action') ?? [])].find((el) => el.textContent === ${JSON.stringify(word)})`, `${word} in the sort panel`);

/** Choose a value in one of a line's two selects, as the platform reports a choice. */
const choose = (ctx, line, which, value) =>
	ctx.evaluate(`(() => {
		const row = ${PANEL}?.querySelectorAll('.sheetsmith-sort-line')[${line}];
		const select = row?.querySelectorAll('select')[${which === 'column' ? 0 : 1}];
		if (!select) return false;
		if (select.value === ${JSON.stringify(value)}) return true;
		select.value = ${JSON.stringify(value)};
		select.dispatchEvent(new Event('change', { bubbles: true }));
		return true;
	})()`);

/** Set a line's column and direction, the panel redrawing after each change. */
async function setLine(ctx, line, key) {
	if (!(await choose(ctx, line, 'column', key.by))) throw new Error(`No line ${line + 1} in the sort panel.`);
	await wait(150);
	if (!(await choose(ctx, line, 'direction', key.dir))) throw new Error(`No direction on line ${line + 1}.`);
	await wait(150);
}

/** Sort a component by `keys` through its panel, then close it. */
async function sortBy(ctx, label, keys) {
	await openPanel(ctx, label);
	for (const [line, key] of keys.entries()) {
		if ((await lineCount(ctx)) <= line) {
			await pressAction(ctx, 'Add sort');
			await until(async () => (await lineCount(ctx)) > line, OPEN_BOUND_MS, `Add sort drew no line ${line + 1}.`);
		}
		await setLine(ctx, line, key);
	}
	await closePanel(ctx);
	await wait(300);
}

/** Every fixture's hash, by path. */
const hashes = (ctx) => Object.fromEntries(fixtures.map((path) => [path, noteHash(ctx, path)]));

/** The note's lines, split. */
const linesOf = (bytes) => bytes.toString('utf8').split('\n');

/** The lines in `after` that are not in `before`, and the reverse, as multisets. */
function changed(before, after) {
	const count = (lines) => lines.reduce((map, line) => map.set(line, (map.get(line) ?? 0) + 1), new Map());
	const a = count(before);
	const b = count(after);
	const added = [];
	const removed = [];
	for (const [line, n] of b) for (let i = 0; i < n - (a.get(line) ?? 0); i++) added.push(line);
	for (const [line, n] of a) for (let i = 0; i < n - (b.get(line) ?? 0); i++) removed.push(line);
	return { added, removed };
}

/** A table line's first cell as it reads: the item's name. */
const firstCell = (line) =>
	(line.split(/(?<!\\)\|/)[1] ?? '')
		.replace(/\[\[([^\]|\\]+)(?:\\?\|([^\]]+))?\]\]/g, (_, target, alias) => alias ?? target)
		.trim();

/** An expression yielding the control in the drawn row at `index` matching `selector`. */
const inRow = (label, index, selector) =>
	`[...(${component(label)}?.querySelectorAll('tbody tr') ?? [])].filter((tr) => !tr.hidden && tr.querySelector('th') !== null && tr.querySelector('.sheetsmith-table-empty') === null)[${index}]?.querySelector(${JSON.stringify(selector)})`;

/** The accessible name of whatever has focus, or its class where it has none. */
const focusedName = (ctx) =>
	ctx.evaluate("(() => { const el = document.activeElement; return el?.getAttribute('aria-label') ?? el?.className ?? null; })()");

/**
 * Listen for every sentence a live region on the sheet takes, so "said once"
 * is a count: a mutation whose target is a live region, or a text node in one,
 * records the region's text.
 */
const listen = (ctx) =>
	ctx.evaluate(`(() => {
		window.__sheetsmithSortHeard?.observer.disconnect();
		const heard = [];
		const observer = new MutationObserver((records) => {
			for (const record of records) {
				const at = record.target.nodeType === Node.TEXT_NODE ? record.target.parentElement : record.target;
				const region = at?.closest?.('[aria-live]');
				if (region && region.textContent !== '') heard.push(region.textContent);
			}
		});
		observer.observe(${ROOT}, { subtree: true, childList: true, characterData: true });
		window.__sheetsmithSortHeard = { heard, observer };
		return true;
	})()`);

/** What the listener heard, and stop listening. */
const heard = (ctx) =>
	ctx.evaluate(`(() => {
		const held = window.__sheetsmithSortHeard;
		if (!held) return [];
		held.observer.disconnect();
		delete window.__sheetsmithSortHeard;
		return held.heard;
	})()`);

/** How many times a sentence was heard, counting a run of the same text once. */
function timesSaid(texts, sentence) {
	let times = 0;
	let last = null;
	for (const text of texts) {
		if (text === sentence && last !== sentence) times += 1;
		last = text;
	}
	return times;
}

const untilTrue = (probe, what) => until(probe, WRITE_BOUND_MS, what);

/** Swap the runner's sheet for one on another note. */
async function openOther(ctx, path) {
	await closeSheet(ctx);
	await openSheet(ctx, path);
}

export const checks = [
	{
		name: 'reading writes nothing: sort, change a direction, remove a key and clear',
		async run(ctx) {
			await keepingSorts(ctx, async () => {
				const before = hashes(ctx);
				const unchanged = async (what, path) => {
					await settle(ctx, path);
					ctx.expect(hashes(ctx), before, `${what}: every fixture file is unchanged`);
				};
				for (const [label, path, by] of [
					[GEAR, note, 'Weight'],
					[SPELLS, RECORDS, 'Level'],
				]) {
					if (path !== note) await openOther(ctx, path);
					await sortBy(ctx, label, [{ by, dir: 'desc' }]);
					await unchanged(`${label} sorted`, path);
					await sortBy(ctx, label, [{ by, dir: 'asc' }]);
					await unchanged(`${label} direction changed`, path);
					await sortBy(ctx, label, [{ by, dir: 'asc' }, { by: '', dir: 'asc' }]);
					await openPanel(ctx, label);
					await clickAt(ctx, `${PANEL}?.querySelectorAll('.sheetsmith-sort-remove')[1]`, 'the second line\'s remove');
					await until(async () => (await lineCount(ctx)) === 1, OPEN_BOUND_MS, 'Removing the second key left two lines.');
					await closePanel(ctx);
					await unchanged(`${label} key removed`, path);
					await openPanel(ctx, label);
					await pressAction(ctx, 'Clear sort');
					await until(async () => (await lineCount(ctx)) === 0, OPEN_BOUND_MS, 'Clear sort left a line.');
					await closePanel(ctx);
					await unchanged(`${label} cleared`, path);
				}
			});
		},
	},
	{
		name: 'it lasts: across closing the tab, a plugin reload, and on a second character',
		async run(ctx) {
			await keepingSorts(ctx, async () => {
				await sortBy(ctx, GEAR, BY_WEIGHT);
				const sorted = await tableNames(ctx, GEAR);
				ctx.log(`sorted: ${JSON.stringify(sorted)}`);
				await closeSheet(ctx);
				await ctx.open();
				ctx.expect(await tableNames(ctx, GEAR), sorted, 'reopened, the same order');
				await closeSheet(ctx);
				await reloadPlugin(ctx);
				await ctx.open();
				ctx.expect(await tableNames(ctx, GEAR), sorted, 'after a plugin reload, the same order');
				await openOther(ctx, SECOND);
				// Weight, high to low, then Item: Rations is declared with no
				// Weight, which reads 0 and ties with Chalk.
				ctx.expect(await tableNames(ctx, GEAR), ['Crowbar', 'Lantern', 'Chalk', 'Rations'], 'the second character, in the same sort');
				const entry = JSON.parse((await stored(ctx, KEYS[0])) ?? 'null');
				ctx.expect(entry?.components?.sorted_gear, BY_WEIGHT, 'the entry holds exactly the two keys');
			});
		},
	},
	{
		name: 'each action reaches its row: a Qty, a Worn and a delete on drawn rows',
		async run(ctx) {
			await keepingSorts(ctx, async () => {
				await sortBy(ctx, GEAR, BY_WEIGHT);
				const drawn = await tableNames(ctx, GEAR);
				ctx.log(`drawn: ${JSON.stringify(drawn)}`);

				let before = noteBytes(ctx, note);
				await clickAt(ctx, inRow(GEAR, 0, 'input[aria-label$=" Qty"]'), "the drawn first row's Qty");
				await selectAll(ctx);
				await type(ctx, '7');
				await press(ctx, 'Enter');
				let after = await waitForWrite(ctx, note, before);
				let diff = changed(linesOf(before), linesOf(after));
				ctx.expect(diff.removed.map(firstCell), [drawn[0]], 'the Qty edit changed exactly the first drawn item\'s line');
				ctx.expect(diff.added.map(firstCell), [drawn[0]], 'and wrote that line back');

				await untilTrue(async () => JSON.stringify(await tableNames(ctx, GEAR)) === JSON.stringify(drawn), 'The rows did not redraw in the same order.');
				before = after;
				await clickAt(ctx, inRow(GEAR, 2, '[aria-label$=" Worn"]'), "the drawn third row's Worn");
				after = await waitForWrite(ctx, note, before);
				diff = changed(linesOf(before), linesOf(after));
				ctx.expect(diff.removed.map(firstCell), [drawn[2]], 'the Worn press changed exactly the third drawn item\'s line');

				await untilTrue(async () => JSON.stringify(await tableNames(ctx, GEAR)) === JSON.stringify(drawn), 'The rows did not redraw in the same order.');
				before = after;
				const trash = inRow(GEAR, 1, '.sheetsmith-table-remove-button');
				await clickAt(ctx, trash, "the drawn second row's delete");
				await clickAt(ctx, trash, "the drawn second row's armed delete");
				after = await waitForWrite(ctx, note, before);
				diff = changed(linesOf(before), linesOf(after));
				ctx.expect(diff.added, [], 'the delete added nothing');
				ctx.expect(diff.removed.map(firstCell), [drawn[1]], 'the note lost exactly the second drawn item\'s line');
			});
		},
	},
	{
		name: 'an edit re-sorts and focus follows the row',
		async run(ctx) {
			await keepingSorts(ctx, async () => {
				await sortBy(ctx, GEAR, BY_WEIGHT);
				const before = noteBytes(ctx, note);
				await clickAt(ctx, `${component(GEAR)}?.querySelector('[aria-label="Dagger Weight"]')`, "Dagger's Weight");
				await selectAll(ctx);
				await type(ctx, '20');
				await press(ctx, 'Tab');
				await waitForWrite(ctx, note, before);
				await untilTrue(async () => (await tableNames(ctx, GEAR))[0] === 'Dagger', 'Dagger was not drawn first.');
				await untilTrue(async () => (await focusedName(ctx)) === 'Dagger Bulk', "Focus did not follow to Dagger's Bulk.");
				await untilTrue(async () => (await statusOf(ctx, GEAR)) === 'Moved to row 1 of 8', 'The status region did not read "Moved to row 1 of 8".');
			});
		},
	},
	{
		name: 'a new row is held, and released by the keyboard and by the pointer',
		async run(ctx) {
			await keepingSorts(ctx, async () => {
				await sortBy(ctx, GEAR, BY_WEIGHT);
				const original = noteBytes(ctx, note);
				const last = async () => (await tableNames(ctx, GEAR)).at(-1);
				const add = `${component(GEAR)}?.querySelector('.sheetsmith-table-add-button')`;

				// Keyboard. Two Tabs from the name, past Qty, so 50 is the Weight
				// the sort reads, and a third onto Bulk.
				await clickAt(ctx, add, 'Add row');
				await type(ctx, 'Anvil');
				await press(ctx, 'Tab');
				await press(ctx, 'Tab');
				await type(ctx, '50');
				await press(ctx, 'Tab');
				await untilTrue(async () => (await focusedName(ctx)) === 'Anvil Bulk', "Focus did not reach Anvil's Bulk.");
				ctx.expect(await last(), 'Anvil', 'Anvil is still drawn last while focus is in it');
				for (const step of ['Weight', 'Qty', 'name']) {
					await press(ctx, 'Tab', { shift: true });
					await wait(300);
					ctx.expect(await last(), 'Anvil', `Anvil is still last with focus on its ${step}`);
				}
				const above = await ctx.evaluate(`(() => {
					const rows = [...(${component(GEAR)}?.querySelectorAll('tbody tr') ?? [])].filter((tr) => !tr.hidden && tr.querySelector('th') !== null);
					const row = rows[rows.length - 2];
					const controls = [...(row?.querySelectorAll('input, select, button, [tabindex]:not([tabindex="-1"])') ?? [])].filter((el) => el.getClientRects().length > 0 && !el.disabled);
					return controls.at(-1)?.getAttribute('aria-label') ?? null;
				})()`);
				ctx.log(`the last control of the row above Anvil: ${above}`);
				await listen(ctx);
				await press(ctx, 'Tab', { shift: true });
				await untilTrue(async () => (await tableNames(ctx, GEAR))[0] === 'Anvil', 'Anvil was not drawn first once focus left it.');
				await wait(500);
				ctx.expect(await focusedName(ctx), above, 'focus is on the control Shift+Tab reached');
				ctx.expect(timesSaid(await heard(ctx), 'Moved to row 1 of 9'), 1, 'the status region said "Moved to row 1 of 9" once');

				// Pointer.
				await clickAt(ctx, add, 'Add row');
				await type(ctx, 'Bellows');
				await press(ctx, 'Tab');
				await press(ctx, 'Tab');
				await type(ctx, '30');
				await press(ctx, 'Enter');
				await untilTrue(async () => (await last()) === 'Bellows', 'Bellows was not drawn last.');
				const target = inRow(GEAR, 0, 'input[aria-label$=" Qty"]');
				const pressedName = await ctx.evaluate(`${target}?.getAttribute('aria-label') ?? null`);
				const point = await ctx.evaluate(`(() => {
					const el = ${target};
					if (!el) return null;
					el.scrollIntoView({ block: 'center', inline: 'nearest' });
					const r = el.getBoundingClientRect();
					return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
				})()`);
				if (point === null) throw new Error("No first row's Qty to press.");
				await wait(200);
				await listen(ctx);
				await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
				await ctx.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
				await wait(300);
				ctx.expect(await last(), 'Bellows', 'between the press and the click, Bellows is still last');
				await ctx.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
				await untilTrue(async () => (await tableNames(ctx, GEAR))[1] === 'Bellows', 'Bellows was not drawn second after the click.');
				await wait(500);
				ctx.expect(await focusedName(ctx), pressedName, 'focus is in the Qty pressed');
				ctx.expect(timesSaid(await heard(ctx), 'Moved to row 2 of 10'), 1, 'the status region said "Moved to row 2 of 10" once');

				const diff = changed(linesOf(original), linesOf(noteBytes(ctx, note)));
				ctx.expect(diff.removed, [], 'the note lost no line');
				ctx.expect(diff.added.map(firstCell), ['Anvil', 'Bellows'], 'the note gained exactly the Anvil and Bellows lines');
				const lines = linesOf(noteBytes(ctx, note));
				const at = lines.findIndex((line) => firstCell(line) === 'Anvil');
				ctx.expect(firstCell(lines[at + 1] ?? ''), 'Bellows', 'Bellows follows Anvil');
				ctx.expect(firstCell(lines[at - 1] ?? ''), '', "Anvil follows the table's last row, the blank-named one");
			});
		},
	},
	{
		name: 'records: sorted, grouped and a new record held until focus leaves it',
		async run(ctx) {
			await keepingSorts(ctx, async () => {
				await openOther(ctx, RECORDS);
				await sortBy(ctx, SPELLS, [
					{ by: 'Level', dir: 'asc' },
					{ by: '', dir: 'asc' },
				]);
				ctx.expect(
					await recordNames(ctx, SPELLS),
					['Light', 'Mage Hand', 'Magic Missile', 'Shield', 'Counter', 'Fireball', 'Broken', 'Wish'],
					'Sorted spells by Level, then Name, the two with no Level last',
				);

				const groupsBefore = (await groupedNames(ctx, GROUPED)).map((group) => group.name);
				await sortBy(ctx, GROUPED, [{ by: '', dir: 'asc' }]);
				const groups = await groupedNames(ctx, GROUPED);
				const collator = new Intl.Collator(undefined, { numeric: true });
				ctx.expect(groups.map((group) => group.name), groupsBefore, 'the groups keep their order');
				for (const group of groups) {
					ctx.expect(group.records, [...group.records].sort(collator.compare), `${group.name}'s records are alphabetical`);
				}

				const add = `${component(SPELLS)}?.querySelector('.sheetsmith-record-add')`;
				const before = noteBytes(ctx, RECORDS);
				await clickAt(ctx, add, 'Add spell');
				await type(ctx, 'Aid');
				await press(ctx, 'Enter');
				await waitForWrite(ctx, RECORDS, before);
				await untilTrue(async () => (await recordNames(ctx, SPELLS)).at(-1) === 'Aid', 'Aid was not drawn last.');
				const onAdd = () => ctx.evaluate(`document.activeElement === ${add}`);
				await listen(ctx);
				for (let presses = 0; !(await onAdd()); presses++) {
					if (presses > 25) throw new Error('Tab did not reach Add spell within 25 presses.');
					ctx.expect((await recordNames(ctx, SPELLS)).at(-1), 'Aid', `Aid is still last with focus on ${await focusedName(ctx)}`);
					await press(ctx, 'Tab');
					await wait(200);
				}
				await untilTrue(async () => (await recordNames(ctx, SPELLS))[0] === 'Aid', 'Aid was not drawn first once focus left it.');
				await wait(500);
				ctx.expect(await onAdd(), true, 'focus is still on Add spell');
				ctx.expect(timesSaid(await heard(ctx), 'Moved to record 1 of 9'), 1, 'the status region said "Moved to record 1 of 9" once');
			});
		},
	},
	{
		name: 'a key naming a gone column is ignored, and the entry is never rewritten',
		async run(ctx) {
			await keepingSorts(ctx, async () => {
				const entry = JSON.stringify({
					version: 1,
					components: {
						sorted_gear: [
							{ by: 'Nope', dir: 'asc' },
							{ by: 'Weight', dir: 'desc' },
						],
					},
				});
				await closeSheet(ctx);
				await plant(ctx, KEYS[0], entry);
				await reloadPlugin(ctx);
				await ctx.open();
				// Weight, high to low; ties keep the note's order; `heavy` has no
				// value and goes last.
				ctx.expect(
					await tableNames(ctx, GEAR),
					['Hempen rope', '', 'Dagger', 'dagger', 'Rations', 'Arrows 05', 'Arrows 5', 'Mystery box'],
					'drawn sorted by Weight alone',
				);
				await wait(1000);
				ctx.expect(await stored(ctx, KEYS[0]), entry, 'the entry is byte-identical');
			});
		},
	},
	{
		name: 'shots in the theme matrix, and the muted button read for contrast',
		async run(ctx) {
			await keepingSorts(ctx, async () => {
				await sortBy(ctx, GEAR, BY_WEIGHT);
				await openPanel(ctx, GEAR);
				try {
					await withThemeMatrix(ctx, async (combo) => {
						ctx.log(`shot ${await ctx.shotOf(component(GEAR), shotName('gear-sorted', combo))}`);
						ctx.log(`shot ${await ctx.shotOf(PANEL, shotName('gear-panel', combo))}`);
					});
				} finally {
					await closePanel(ctx);
				}

				await openOther(ctx, RECORDS);
				await sortBy(ctx, SPELLS, [{ by: 'Level', dir: 'asc' }]);
				await withThemeMatrix(ctx, async (combo) => {
					ctx.log(`shot ${await ctx.shotOf(component(SPELLS), shotName('spells-sorted', combo))}`);
				});

				// At rest is unsorted, which is when the button is muted. The glyph is
				// non-text, so it is held to WCAG 1.4.11's 3:1, not to the 4.5:1 text
				// takes (`docs/features/sorted-entries.md` D7).
				await openPanel(ctx, SPELLS);
				await pressAction(ctx, 'Clear sort');
				await closePanel(ctx);
				const button = sortButton(SPELLS);
				const foot = `${component(SPELLS)}?.querySelector('.sheetsmith-record-add')?.parentElement`;
				await ctx.evaluate(`(() => { document.activeElement?.blur?.(); ${button}?.scrollIntoView({ block: 'center' }); return true; })()`);
				await withThemeMatrix(ctx, async (combo) => {
					const ratio = await ctx.evaluate(`(() => {
						${PAGE_HELPERS}
						const el = ${button};
						if (!el) return null;
						const ink = readColour(getComputedStyle(el).color);
						const ground = groundOf(el);
						return ink === null || ground === null ? null : contrastRatio(ink, ground);
					})()`);
					ctx.log(`${combo.name}: the button at rest reads ${ratio}:1`);
					ctx.expect(ratio !== null && ratio >= LARGE_RATIO, true, `${combo.name}: the muted button reads at least ${LARGE_RATIO}:1`);
					// The add label beside it is the theme's own muted on the
					// record set's theme surface, so it is held to that pair and to
					// no floor of ours (`docs/UI.md` §6, owner ruling 2026-12-19):
					// ITS Theme light's 4.23:1 is the theme's, and passes.
					const label = await ctx.evaluate(`(() => {
						${PAGE_HELPERS}
						const el = ${component(SPELLS)}?.querySelector('.sheetsmith-record-add-label');
						return el ? readsThemeMuted(el) : null;
					})()`);
					ctx.log(`${combo.name}: the add label ${JSON.stringify(label)}`);
					ctx.expect(isThemeMuted(label), true, `${combo.name}: the add label reads exactly the theme's muted`);
					ctx.log(`shot ${await ctx.shotOf(foot, shotName('spells-button-rest', combo))}`);
				});
				// Focused from the keyboard, so `:focus-visible` draws: the last
				// input was Escape, which closed the panel.
				await ctx.evaluate(`(() => { ${component(SPELLS)}?.querySelector('.sheetsmith-record-add')?.focus(); return true; })()`);
				await press(ctx, 'Tab');
				await untilTrue(() => ctx.evaluate(`document.activeElement === ${button}`), 'Tab from Add spell did not reach the sort button.');
				await withThemeMatrix(ctx, async (combo) => {
					ctx.log(`shot ${await ctx.shotOf(foot, shotName('spells-button-focused', combo))}`);
				});
			});
		},
	},
];
