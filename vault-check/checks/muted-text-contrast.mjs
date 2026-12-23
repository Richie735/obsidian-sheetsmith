/*
 * Muted text read against whose pair it is, checked in the real app in the
 * four combinations of the theme matrix (`docs/features/muted-text-contrast.md`,
 * `docs/UI.md` §1 and §6, owner ruling 2026-12-19).
 *
 * **Two halves of one ruling, read by one sweep** (`muted-contrast.mjs`):
 *
 * - on a ground Sheetsmith composed (a hover fill, the record group band, a
 *   form tint, a compare tint, an arming tint, the stat-block actions header,
 *   the tag fill under a group chip's glyph), muted text reads at least 4.5:1,
 *   3:1 where it is large or a glyph, lowered only to what the theme's muted
 *   reads on the theme's own layers beneath where that pair is lower;
 * - on a theme surface, muted text reads exactly the theme's muted, as its
 *   root captured it (`--sheetsmith-theme-muted`), so a composed surface's
 *   raised muted that leaks onto a theme surface nested inside it fails.
 *
 * **Every state is reached with a real pointer or a real press**: a hover is
 * the pointer resting on the element (`hoverAt`), so the box under it hovers
 * too, as it does for a reader; a press is a real press held down
 * (`holdAt`) and let go off every control (`releaseAway`); a Track row is armed by **Remove** and its
 * first line, and a Table row by its delete glyph once, each stood down with
 * Escape. Nothing here writes, and the runner's hashes prove it.
 *
 * **Every state names the rows of the spec's surface table it reads** in its
 * log lines (`#1`, `#11`; `row 1` for the theme's own pair), so every composed
 * surface in the table can be read off the log. **No state passes empty**:
 * each must read muted text, and each hover or press must read muted text on a
 * composed ground under the pointer.
 *
 * **What no fixture draws is computed, and its log says so**: a stray group
 * chip is a drawn chip cloned with the stray class, the **Reset triggers**
 * menu's unbound item is a stand-in built from Obsidian's menu classes and the
 * plugin's, the snapshots window's "now" line a stand-in in the window's
 * classes, and **Revert** a clone of the compare's view-only one without that
 * mark, hovered, each read with the real stylesheet and removed.
 *
 * The fixtures, read and never written, each recorded in its own feature doc:
 *
 * - `Characters/Mira.md` on `Compare variations.sheetsmith`, with its two
 *   snapshots: a snapshots window row hovered, the compare mode control,
 *   a Changes list row hovered, changed boxes, a changed box hovered, the struck records under the
 *   Features tab, and under **Clean** the Level 5 snapshot's *Bear* tint and
 *   that box hovered (`docs/features/snapshot-compare.md`); its Forms brief,
 *   hovered.
 * - `Characters/Records.md` on `Record variations.sheetsmith`: the group band,
 *   a group heading hovered, a record summary hovered, and a record armed by
 *   its delete glyph and stood down with Escape.
 * - `Characters/Harness populated.md` on `Harness populated.sheetsmith`: a
 *   hovered card and Pool, a card pressed and held, a hovered note field in a hovered card, a hovered
 *   ceiling and Temp, a hovered table row and its modifier glyph, a hovered
 *   Track row name, an armed Table row, a line of the **Remove** picker
 *   hovered, and an armed Track row (*Hit dice*).
 * - `Characters/Thorne - Character Sheet.md` on `5e Druid.sheetsmith`, its
 *   *Wild Shape* tab shown: the *Beast Forms* briefs hovered, and under **Every form** a form opened, whose
 *   *Ability Scores* table zone draws the stat-block actions header.
 * - The layout editor on `Compare variations.sheetsmith`: a published name's
 *   chips at rest and hovered, a hovered tree row, and the component picker's
 *   active and hovered lines; and on `Starter 5e.sheetsmith` with *Saving
 *   throws* chosen, whose `groups` names *save*, the group chips.
 * - ITS Theme 1.4.22 in `.obsidian/themes/ITS Theme/`, not active: the matrix
 *   applies it without selecting it.
 */

import { choose, clickAt, closeEditor, closeSheet, EDITOR_ROOT, holdAt, hoverAt, OPEN_BOUND_MS, openEditor, openSheet, pointerAway, press, releaseAway, ROOT, tabOf, until, wait } from '../drive.mjs';
import { backToNow, enterCompare, HISTORY, SNAPSHOTS_MODAL } from '../compare-drive.mjs';
import { LARGE_RATIO, PAGE_HELPERS } from '../contrast.mjs';
import { leaks, lowestBySurface, MUTED_READER, shortfalls } from '../muted-contrast.mjs';
import { shotName, withThemeMatrix } from '../theme-matrix.mjs';

/** The note the runner opens before each check, as a vault path. */
export const note = 'Characters/Mira.md';

const COMPARE_LAYOUT = 'Sheetsmith layouts/Compare variations.sheetsmith';
const LEVEL_5 = 'Sheetsmith snapshots/Mira/Mira - Level 5.md';
const SESSION_12 = 'Sheetsmith snapshots/Mira/Mira - Session 12.md';
const RECORDS = 'Characters/Records.md';
const RECORD_LAYOUT = 'Sheetsmith layouts/Record variations.sheetsmith';
const POPULATED = 'Characters/Harness populated.md';
const POPULATED_LAYOUT = 'Sheetsmith layouts/Harness populated.sheetsmith';
const THORNE = 'Characters/Thorne - Character Sheet.md';
const DRUID_LAYOUT = 'Sheetsmith layouts/5e Druid.sheetsmith';
const GROUP_LAYOUT = 'Sheetsmith layouts/Starter 5e.sheetsmith';
/** The component on it whose configuration names a group, so its form draws chips. */
const CHIPPED = 'Saving throws';

/** Every vault file these checks open, as vault paths. None is written. */
export const fixtures = [note, COMPARE_LAYOUT, LEVEL_5, SESSION_12, RECORDS, RECORD_LAYOUT, POPULATED, POPULATED_LAYOUT, THORNE, DRUID_LAYOUT, GROUP_LAYOUT];

/** The layout editor a check opened (`drive.mjs`'s `openEditor`). */
const PANE = EDITOR_ROOT;
/** The anchored panel, which hangs off the body. */
const PANEL = "document.querySelector('.sheetsmith-panel')";

/** The first drawn element under `scope` matching `selector`, as an expression. */
const first = (scope, selector, index = 0) =>
	`[...(${scope}?.querySelectorAll(${JSON.stringify(selector)}) ?? [])].filter((el) => el.getClientRects().length > 0)[${index}]`;

/**
 * Every muted reading under the element `scopeExpr` yields, and how many of
 * them are on a composed ground under the element `hoverExpr` yields, where
 * one is given; null where there is no scope.
 */
const readingsIn = (ctx, scopeExpr, hoverExpr = null) =>
	ctx.evaluate(`(() => {
		${PAGE_HELPERS}
		${MUTED_READER}
		const scope = ${scopeExpr};
		if (!scope) return null;
		const hovered = ${hoverExpr ?? 'null'};
		return {
			readings: mutedReadings(scope),
			hovered: hovered ? mutedReadings(hovered).filter((one) => one.kind === 'composed').length : null,
		};
	})()`);

/**
 * **What a state's log lines are called**: the combination, the state, and
 * the rows of the spec's surface table it reads (`docs/features/
 * muted-text-contrast.md`), so every composed surface in the table can be read
 * off the log. `row 1` is the ruling's row 1, the theme's own pair.
 */
const rowsOf = (rows) => rows.map((row) => (typeof row === 'number' ? `#${row}` : row)).join(', ');
const whereOf = (combo, state) => `${combo.name} ${state.name} (${rowsOf(state.rows)})`;

/**
 * **One state, read in every combination**: `hover`, an expression for the
 * element the pointer rests on, put back each combination since a theme switch
 * may redraw under it; `press`, an element pressed and held there instead
 * (`holdAt`), let go off every control after the shots, so the state counts
 * what `scope` holds as under the pointer; `scope`, what is read; `rows`, the surface table's rows
 * it reads; `shot`, what is photographed and as what, each entry
 * `[expression, name, { pad, hide }]`. Each combination's readings go to
 * `take`, with how many of them the hovered element holds on a composed ground.
 *
 * **The first shot's element is centred before anything is hovered or
 * photographed**, so a stuck bar at the pane's top (compare's) or the status
 * bar at its foot never lies over it; `hoverAt` then centres the hovered
 * element, which sits inside it. `pad` widens the clip for what hangs off the
 * box, a form's tag; `hide` names an element hidden only while the shot is
 * taken, the confirm panel over an armed row, so the row it covers is what is
 * photographed. The readings are taken first, with it shown. A hovered or
 * pressed state is photographed whole and cropped (`screenshotElement`'s
 * `whole`): a clipped capture loses the hover before it paints.
 */
async function readState(ctx, state, take, { shots }) {
	const centre = (expr) => ctx.evaluate(`(() => { (${expr})?.scrollIntoView({ block: 'center', inline: 'nearest' }); return true; })()`);
	await withThemeMatrix(ctx, async (combo) => {
		if (shots && state.shot) {
			await centre(state.shot[0][0]);
			await wait(150);
		}
		if (state.hover) {
			await pointerAway(ctx);
			await hoverAt(ctx, state.hover, state.name);
			await wait(250);
		}
		if (state.press) {
			await pointerAway(ctx);
			await holdAt(ctx, state.press, state.name);
			await wait(250);
		}
		try {
			await readAndShoot(combo);
		} finally {
			if (state.press) await releaseAway(ctx);
		}
	});
	if (state.hover) await pointerAway(ctx);

	async function readAndShoot(combo) {
		const read = await readingsIn(ctx, state.scope, state.hover ?? (state.press ? state.scope : null));
		if (read === null) throw new Error(`${state.name}: nothing to read (${state.scope}).`);
		take(whereOf(combo, state), read.readings, { hovered: read.hovered });
		if (shots && state.shot) {
			for (const [expr, base, { pad = 0, hide = null } = {}] of state.shot) {
				if (!state.hover && !state.press) await centre(expr);
				if (hide) await ctx.evaluate(`(() => { const el = ${hide}; if (el) el.style.visibility = 'hidden'; return true; })()`);
				let file;
				try {
					file = await ctx.shotOf(expr, shotName(base, combo), { pad, whole: Boolean(state.hover || state.press) });
				} finally {
					if (hide) await ctx.evaluate(`(() => { const el = ${hide}; if (el) el.style.removeProperty('visibility'); return true; })()`);
				}
				ctx.log(file === null ? `no ${base} to photograph` : `shot ${file}`);
			}
		}
	}
}

/** The cell holding the first drawn element matching `selector` on the opened sheet. */
const cellOf = (selector) => `${first(ROOT, selector)}?.closest('.sheetsmith-cell')`;

/**
 * **Every state the sweep reads**, fixture by fixture, each opening what it
 * needs and putting it away. `shots` is false for the theme-surface half,
 * which reads the same states and photographs nothing new.
 */
async function sweep(ctx, take, { shots }) {
	const read = (state) => readState(ctx, state, take, { shots });

	// Mira's snapshots window, a row under the pointer: outside every view.
	await clickAt(ctx, HISTORY, 'the history header action');
	await until(() => ctx.evaluate(`${SNAPSHOTS_MODAL} !== null`), OPEN_BOUND_MS, 'The snapshots window did not open.');
	try {
		const row = first(SNAPSHOTS_MODAL, '.sheetsmith-snapshots-row');
		await read({ name: 'a snapshots window row, hovered', rows: [14], hover: row, scope: SNAPSHOTS_MODAL, shot: [[row, 'snapshots-row-hovered']] });
	} finally {
		await pointerAway(ctx);
		await press(ctx, 'Escape');
	}
	await until(() => ctx.evaluate(`document.querySelector('.modal-container') === null`), OPEN_BOUND_MS, 'Escape did not close the snapshots window.');

	// Mira's compare: Marked with the Features tab shown, then Clean.
	await enterCompare(ctx, 'Level 5');
	await clickAt(ctx, tabOf('Features'), 'the Features tab');
	await wait(400);
	await pointerAway(ctx);
	const modes = `${ROOT}.querySelector('.sheetsmith-compare-modes')`;
	await read({
		name: 'compare, marked',
		rows: [1, 11, 'row 1'],
		scope: ROOT,
		shot: [
			[modes, 'compare-modes'],
			[`${first(ROOT, '.sheetsmith-grid .sheetsmith-compare-changed')}?.closest('.sheetsmith-cell')`, 'compare-changed-box', { pad: 16 }],
		],
	});
	// The Changes list, a row under the pointer: the anchored panel, outside the view.
	await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-changes')`, 'Changes');
	await until(() => ctx.evaluate(`${PANEL}?.querySelector('.sheetsmith-compare-list-row') != null`), OPEN_BOUND_MS, 'The Changes list did not open.');
	try {
		await read({ name: 'a Changes list row, hovered', rows: [14], hover: `${PANEL}?.querySelector('.sheetsmith-compare-list-row')`, scope: PANEL, shot: [[PANEL, 'compare-list-row-hovered']] });
	} finally {
		await pointerAway(ctx);
		await press(ctx, 'Escape');
	}
	await until(() => ctx.evaluate(`${PANEL} === null`), OPEN_BOUND_MS, 'Escape did not close the Changes list.');
	// A changed box under the pointer: the hover fill over the tint, two layers.
	const changedBox = first(ROOT, '.sheetsmith-grid .sheetsmith-compare-changed:is(.sheetsmith-card-editable, .sheetsmith-pool)');
	await read({ name: 'a changed box, hovered', rows: [13], hover: changedBox, scope: changedBox, shot: [[`${changedBox}?.closest('.sheetsmith-cell')`, 'tinted-box-hovered', { pad: 16 }]] });
	await clickAt(ctx, `[...${ROOT}.querySelectorAll('.sheetsmith-compare-mode-radio')].find((radio) => !radio.checked)?.closest('label')`, 'the other mode');
	await wait(400);
	await pointerAway(ctx);
	await read({ name: 'compare, clean', rows: [1, 11], scope: ROOT, shot: [[cellOf('.sheetsmith-in-play:not(tr)'), 'form-tinted-card', { pad: 16 }]] });
	// A box in play under the pointer, under Clean: the hover fill over the form's tint.
	const inPlayBox = first(ROOT, '.sheetsmith-grid .sheetsmith-in-play:is(.sheetsmith-card-editable, .sheetsmith-pool)');
	await read({ name: 'a box in play, hovered', rows: [13], hover: inPlayBox, scope: inPlayBox, shot: [[`${inPlayBox}?.closest('.sheetsmith-cell')`, 'in-play-box-hovered', { pad: 16 }]] });
	await backToNow(ctx);
	await read({ name: 'a Forms brief, hovered', rows: [2], hover: first(ROOT, '.sheetsmith-stat-block-brief'), scope: cellOf('.sheetsmith-stat-block-brief') });

	// Records: the band at rest, a heading hovered, a summary hovered.
	await closeSheet(ctx);
	await openSheet(ctx, RECORDS);
	const heading = first(ROOT, '.sheetsmith-record-group-heading');
	const group = `${heading}?.closest('.sheetsmith-record-group')`;
	await read({ name: 'record groups at rest', rows: [5], scope: ROOT, shot: [[group, 'group-band']] });
	await read({ name: 'a group heading, hovered', rows: [6], hover: heading, scope: group, shot: [[group, 'group-heading-hovered']] });
	const summary = first(ROOT, '.sheetsmith-record-summary');
	const record = `${summary}?.closest('.sheetsmith-record')`;
	await read({ name: 'a record summary, hovered', rows: [2], hover: summary, scope: record, shot: [[record, 'record-summary-hovered']] });
	// A record armed by its delete glyph once, stood down with Escape.
	await clickAt(ctx, first(ROOT, '.sheetsmith-record-remove'), 'a record delete glyph');
	await until(() => ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-record-arming') !== null`), OPEN_BOUND_MS, 'The delete glyph did not arm its record.');
	await pointerAway(ctx);
	try {
		const armedRecord = `${ROOT}.querySelector('.sheetsmith-record-arming')`;
		await read({ name: 'an armed record', rows: [9], scope: armedRecord, shot: [[armedRecord, 'record-armed']] });
	} finally {
		await press(ctx, 'Escape');
	}
	await until(() => ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-record-arming') === null`), OPEN_BOUND_MS, 'Escape did not stand the record down.');

	// The populated sheet: hovers and both arming states.
	await closeSheet(ctx);
	await openSheet(ctx, POPULATED);
	const card = first(ROOT, '.sheetsmith-card-editable');
	await read({ name: 'a card, hovered', rows: [1], hover: card, scope: card, shot: [[card, 'card-hovered']] });
	// The same card pressed and held: a second hover layer over the hover. The
	// press goes down on its label, which forwards nothing on a press, and is
	// let go off every control, so no field takes focus.
	await read({ name: 'a card, pressed', rows: [15], press: `${card}?.querySelector('.sheetsmith-card-label')`, scope: card, shot: [[card, 'card-pressed']] });
	const pool = first(ROOT, '.sheetsmith-pool');
	await read({ name: 'a Pool, hovered', rows: [1], hover: pool, scope: pool });
	const noteField = first(ROOT, '.sheetsmith-card-note-input');
	const noteCard = `${noteField}?.closest('.sheetsmith-card')`;
	await read({ name: 'a note field in its card, hovered', rows: [3], hover: noteField, scope: noteCard, shot: [[noteCard, 'note-field-hovered']] });
	const ceiling = first(ROOT, '.sheetsmith-pool-max-input');
	await read({ name: 'a ceiling in its Pool, hovered', rows: [3], hover: ceiling, scope: `${ceiling}?.closest('.sheetsmith-pool')` });
	const temp = first(ROOT, '.sheetsmith-pool-temp');
	await read({ name: 'a Temp field in its Pool, hovered', rows: [3], hover: temp, scope: `${temp}?.closest('.sheetsmith-pool')` });
	const modifier = first(ROOT, '.sheetsmith-table-modifier-button');
	await read({ name: "a table row's modifier glyph, hovered", rows: [2, 4], hover: modifier, scope: `${modifier}?.closest('tr')` });
	const rowName = first(ROOT, '.sheetsmith-track-row-name-input');
	await read({ name: 'a Track row name, hovered', rows: [1], hover: rowName, scope: `${rowName}?.closest('.sheetsmith-cell')` });
	// Armed on a row carrying a modifier glyph: arming turns the delete glyph to
	// error, so a row of values and toggles alone would have no muted ink left.
	const remove = `[...(${ROOT}?.querySelectorAll('.sheetsmith-table tbody tr') ?? [])].find((tr) => tr.getClientRects().length > 0 && tr.querySelector('.sheetsmith-table-modifier-button') !== null && tr.querySelector('.sheetsmith-table-remove-button') !== null)?.querySelector('.sheetsmith-table-remove-button')`;
	await clickAt(ctx, remove, 'the delete glyph of a table row with a modifier glyph');
	await until(() => ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-table-row-arming') !== null`), OPEN_BOUND_MS, 'The delete glyph did not arm its row.');
	await pointerAway(ctx);
	try {
		await read({ name: 'an armed table row', rows: [9], scope: `${ROOT}.querySelector('.sheetsmith-table-row-arming')` });
	} finally {
		await press(ctx, 'Escape');
	}
	await until(() => ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-table-row-arming') === null`), OPEN_BOUND_MS, 'Escape did not stand the table row down.');
	await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-track-action-button[aria-label="Remove from Hit dice"]')`, 'Remove from Hit dice');
	await until(() => ctx.evaluate(`${PANEL}?.querySelector('.sheetsmith-panel-line') != null`), OPEN_BOUND_MS, 'The Remove picker did not open.');
	// A panel line under the pointer: the anchored panel hangs off the body.
	const line = `${PANEL}?.querySelector('.sheetsmith-panel-line')`;
	await read({ name: 'a Remove line, hovered', rows: [14], hover: line, scope: PANEL, shot: [[PANEL, 'panel-line-hovered']] });
	await clickAt(ctx, `${PANEL}.querySelector('.sheetsmith-panel-line')`, 'the first Remove line');
	await until(() => ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-track-row-arming') !== null`), OPEN_BOUND_MS, 'The Remove line did not arm its row.');
	await pointerAway(ctx);
	try {
		const armed = `${ROOT}.querySelector('.sheetsmith-track-row-arming')?.closest('.sheetsmith-cell')`;
		await read({ name: 'an armed Track row', rows: [9], scope: armed, shot: [[armed, 'track-row-armed', { hide: PANEL }]] });
		await read({ name: "an armed Track row's panel", rows: [10], scope: PANEL });
	} finally {
		await press(ctx, 'Escape');
	}

	// Thorne: a brief hovered, then Every form with a form opened.
	await closeSheet(ctx);
	await openSheet(ctx, THORNE);
	await clickAt(ctx, tabOf('Wild Shape'), 'the Wild Shape tab');
	await wait(400);
	const brief = first(ROOT, '.sheetsmith-stat-block-brief');
	await read({ name: 'a Beast Forms brief, hovered', rows: [2], hover: brief, scope: brief });
	await clickAt(ctx, first(ROOT, '.sheetsmith-stat-block-switch'), 'Every form');
	await until(() => ctx.evaluate(`${first(ROOT, '.sheetsmith-stat-block .sheetsmith-record-disclosure')} != null`), OPEN_BOUND_MS, 'Every form drew no form to open.');
	await clickAt(ctx, first(ROOT, '.sheetsmith-stat-block .sheetsmith-record-disclosure'), 'the first form');
	await until(() => ctx.evaluate(`${first(ROOT, '.sheetsmith-stat-block-table thead th')} != null`), OPEN_BOUND_MS, 'The opened form drew no actions header.');
	await pointerAway(ctx);
	const header = first(ROOT, '.sheetsmith-stat-block-table');
	await ctx.evaluate(`(() => { ${header}?.scrollIntoView({ block: 'center' }); return true; })()`);
	await read({ name: 'the stat-block actions header', rows: [8], scope: `${header}?.closest('.sheetsmith-stat-block')`, shot: [[header, 'stat-block-actions-header']] });
	await closeSheet(ctx);

	// The layout editor on Mira's layout: chips, a tree row, the picker.
	await openEditor(ctx, COMPARE_LAYOUT);
	try {
		await choose(ctx, 'Forms');
		const chip = first(PANE, '.sheetsmith-copyable');
		const chipRow = `${chip}?.closest('.setting-item')`;
		await read({ name: 'published-name chips at rest', rows: [1], scope: PANE, shot: [[chipRow, 'published-chip']] });
		await read({ name: 'a published-name chip, hovered', rows: [7], hover: chip, scope: chipRow, shot: [[chipRow, 'published-chip-hovered']] });
		const treeRow = first(PANE, ".sheetsmith-tree-row:not(:has([aria-current='true']))");
		await read({ name: 'a tree row, hovered', rows: [1], hover: treeRow, scope: treeRow, shot: [[treeRow, 'tree-row-hovered']] });
		await clickAt(ctx, `${PANE}.querySelector('[data-sheetsmith-focus="picker-toggle"]')`, 'Choose');
		await until(() => ctx.evaluate(`${first(PANE, '.sheetsmith-picker-option')} != null`), OPEN_BOUND_MS, 'The component picker did not open.');
		await clickAt(ctx, first(PANE, '.sheetsmith-picker-option'), 'the first picker line');
		await pointerAway(ctx);
		const picker = `${PANE}.querySelector('.sheetsmith-picker')`;
		await read({ name: "the picker's active line", rows: [1], scope: picker, shot: [[`${PANE}.querySelector('.sheetsmith-picker-option.is-active')`, 'picker-active']] });
		await read({ name: 'a picker line, hovered', rows: [1], hover: first(PANE, '.sheetsmith-picker-option:not(.is-active)'), scope: picker });
		await clickAt(ctx, `${PANE}.querySelector('[data-sheetsmith-focus="picker-toggle"]')`, 'Choose, to close');
	} finally {
		await closeEditor(ctx);
	}

	// The layout editor on the group layout: the chips.
	await openEditor(ctx, GROUP_LAYOUT);
	try {
		await choose(ctx, CHIPPED);
		// The chips that hold a remove glyph, by content: the first row of chips
		// can be an inherited one alone, which draws none.
		const chips = `${first(PANE, '.sheetsmith-group-chip-remove')}?.closest('.sheetsmith-group-chips')`;
		await read({ name: 'group chips', rows: [12], scope: chips, shot: [[chips, 'group-chips']] });
	} finally {
		await closeEditor(ctx);
	}
}

/**
 * A collector: every state's readings by where they were taken, with how many
 * the hovered element held on a composed ground (null for a state at rest),
 * for the check's own assertions.
 */
function collector() {
	const all = [];
	return { all, take: (where, readings, { hovered = null } = {}) => all.push({ where, readings, hovered }) };
}

/**
 * The stand-ins for what no fixture draws: built, read and removed in one
 * expression each, inside the root (or the body) the real element hangs from.
 */
const STAND_INS = [
	{
		name: "the Reset triggers menu's unbound item, selected and not",
		rows: [14, 'row 1'],
		build: `(() => {
			const menu = document.createElement('div');
			menu.className = 'menu';
			menu.style.cssText = 'left: 0; top: 0;';
			const scroll = menu.appendChild(document.createElement('div'));
			scroll.className = 'menu-scroll';
			for (const selected of [true, false]) {
				const item = scroll.appendChild(document.createElement('div'));
				item.className = 'menu-item' + (selected ? ' selected' : '');
				const title = item.appendChild(document.createElement('div'));
				title.className = 'menu-item-title';
				title.appendChild(Object.assign(document.createElement('span'), { className: 'sheetsmith-trigger-name', textContent: 'Long rest' }));
				title.appendChild(Object.assign(document.createElement('span'), { className: 'sheetsmith-trigger-reason', textContent: 'Nothing on this sheet resets on it' }));
			}
			document.body.appendChild(menu);
			return menu;
		})()`,
	},
	{
		name: "the snapshots window's now line",
		rows: ['row 1'],
		build: `(() => {
			const modal = document.createElement('div');
			modal.className = 'modal sheetsmith-snapshots-modal';
			modal.style.cssText = 'position: fixed; left: 0; top: 0;';
			modal.appendChild(Object.assign(document.createElement('div'), { className: 'sheetsmith-snapshots-now', textContent: 'Now: 19 December 2026, 17:00' }));
			modal.appendChild(Object.assign(document.createElement('div'), { className: 'sheetsmith-snapshots-note', textContent: 'A snapshot keeps the values, not the layout.' }));
			document.body.appendChild(modal);
			return modal;
		})()`,
	},
];

export const checks = [
	{
		name: 'muted text on a surface Sheetsmith composed reads no lower than on the theme surface beneath it, and 4.5:1 where that clears',
		async run(ctx) {
			const { all, take } = collector();
			await sweep(ctx, take, { shots: true });
			const short = [];
			for (const { where, readings } of all) {
				for (const line of lowestBySurface(readings)) ctx.log(`${where}: ${line}`);
				const approximate = readings.filter((one) => one.approximate).length;
				if (approximate > 0) ctx.log(`${where}: ${approximate} readings under a scroll shadow set aside, approximate`);
				short.push(...shortfalls(readings, where));
			}
			// §10: a state that read nothing, or a hover or press that read nothing
			// under the pointer, would pass the bar by having nothing to hold to it.
			ctx.expect(all.filter(({ readings }) => readings.length === 0).map(({ where }) => where), [], 'every state reads muted text');
			ctx.expect(all.filter(({ hovered }) => hovered === 0).map(({ where }) => where), [], 'every hover or press state reads muted text on a composed ground under the pointer');
			ctx.expect(short, [], 'muted text on every composed ground reads at least its bar');
		},
	},
	{
		name: "muted text on a theme surface reads exactly the theme's muted",
		async run(ctx) {
			const { all, take } = collector();
			await sweep(ctx, take, { shots: false });
			const leaked = [];
			for (const { where, readings } of all) {
				const theme = readings.filter((one) => one.kind === 'theme');
				const lowest = theme.reduce((low, one) => (low === null || one.ratio < low.ratio ? one : low), null);
				ctx.log(`${where}: ${theme.length} on a theme surface${lowest ? `, lowest ${lowest.ratio}:1 (${lowest.where} on ${lowest.ground})` : ''}`);
				leaked.push(...leaks(readings, where), ...readings.filter((one) => one.kind === 'unreadable').map((one) => `${where}: ${one.where} unreadable: ${one.why}`));
			}
			ctx.expect(leaked, [], "every muted text on a theme surface is the theme's muted");
		},
	},
	{
		name: "the composed grounds no fixture draws clear the bar, computed from the theme's variables",
		async run(ctx) {
			ctx.log('COMPUTED: what follows is read off stand-ins built with the real stylesheet, not off anything the plugin drew.');
			const problems = [];
			// #2's revert glyph: no live note holds a form in play, and the one a
			// compare draws is view-only, so exempt. A clone of it without the
			// view-only mark, beside it, under a real pointer.
			await enterCompare(ctx, 'Level 5');
			try {
				const clone = `document.querySelector('[data-sheetsmith-stand-in]')`;
				const built = await ctx.evaluate(`(() => {
					const revert = ${first(ROOT, '.sheetsmith-stat-block-revert')};
					if (!revert) return false;
					const stand = revert.cloneNode(true);
					stand.removeAttribute('aria-disabled');
					stand.setAttribute('data-sheetsmith-stand-in', '');
					revert.after(stand);
					return true;
				})()`);
				if (!built) throw new Error('No Revert in the compare to clone.');
				await withThemeMatrix(ctx, async (combo) => {
					await pointerAway(ctx);
					await hoverAt(ctx, clone, 'the Revert stand-in');
					await wait(250);
					const readings = await ctx.evaluate(`(() => {
						${PAGE_HELPERS}
						${MUTED_READER}
						return mutedReadings(${clone});
					})()`);
					const where = `${combo.name} Revert, hovered (#2, computed)`;
					for (const one of readings) ctx.log(`${where}: ${one.kind} ${one.where} "${one.text}" ${one.ratio}:1, bar ${one.bar}`);
					ctx.expect(readings.some((one) => one.kind === 'composed'), true, `${where}: the revert glyph is read on its hover fill`);
					problems.push(...shortfalls(readings, where), ...leaks(readings, where));
				});
			} finally {
				await pointerAway(ctx);
				await ctx.evaluate(`(() => { document.querySelector('[data-sheetsmith-stand-in]')?.remove(); return true; })()`);
				await backToNow(ctx);
			}
			await closeSheet(ctx);
			// A stray chip: a drawn chip cloned and marked stray, beside the original.
			await openEditor(ctx, GROUP_LAYOUT);
			try {
				await choose(ctx, CHIPPED);
				await withThemeMatrix(ctx, async (combo) => {
					const readings = await ctx.evaluate(`(() => {
						${PAGE_HELPERS}
						${MUTED_READER}
						const chip = ${first(PANE, '.sheetsmith-group-chip:not(.sheetsmith-group-chip-inherited)')};
						if (!chip) return null;
						const stray = chip.cloneNode(true);
						stray.classList.add('sheetsmith-group-chip-stray');
						chip.after(stray);
						try { return mutedReadings(stray); } finally { stray.remove(); }
					})()`);
					if (readings === null) throw new Error('No group chip to clone as a stray one.');
					const where = `${combo.name} a stray group chip (#12, computed)`;
					for (const one of readings) {
						ctx.log(`${where}: ${one.where} "${one.text}" ${one.ratio}:1, bar ${one.bar}${one.deferred ? ', deferred to its BACKLOG row, held to nothing' : ''}`);
					}
					problems.push(...shortfalls(readings, where), ...leaks(readings, where));
				});
			} finally {
				await closeEditor(ctx);
			}
			for (const stand of STAND_INS) {
				await withThemeMatrix(ctx, async (combo) => {
					const readings = await ctx.evaluate(`(() => {
						${PAGE_HELPERS}
						${MUTED_READER}
						const built = ${stand.build};
						try { return mutedReadings(built); } finally { built.remove(); }
					})()`);
					const where = `${combo.name} ${stand.name} (${rowsOf(stand.rows)}, computed)`;
					for (const one of readings) ctx.log(`${where}: ${one.kind} ${one.where} "${one.text}" ${one.ratio}:1${one.kind === 'composed' ? `, bar ${one.bar}` : ', the theme\'s pair'}`);
					ctx.expect(readings.length > 0, true, `${where}: the stand-in's muted text is read`);
					problems.push(...shortfalls(readings, where), ...leaks(readings, where));
				});
			}
			ctx.expect(problems, [], 'every computed ground clears its bar, and theme surfaces read the theme\'s muted');
		},
	},
	{
		name: "the group chip's remove glyph reads 3:1 on the tag fill, at rest and hovered",
		async run(ctx) {
			await closeSheet(ctx);
			await openEditor(ctx, GROUP_LAYOUT);
			try {
				await choose(ctx, CHIPPED);
				const button = first(PANE, '.sheetsmith-group-chip-remove');
				const glyphs = `(() => {
					${PAGE_HELPERS}
					return [...${PANE}.querySelectorAll('.sheetsmith-group-chip-remove svg')].filter((svg) => svg.getClientRects().length > 0).map((svg) => {
						const ink = inkOf(svg);
						const ground = groundOf(svg);
						return { name: svg.closest('button')?.getAttribute('aria-label'), ratio: ink === null || ground === null ? null : contrastRatio(ink, ground) };
					});
				})()`;
				for (const hovered of [false, true]) {
					await withThemeMatrix(ctx, async (combo) => {
						await pointerAway(ctx);
						if (hovered) await hoverAt(ctx, button, 'a chip remove glyph');
						await wait(250);
						const readings = await ctx.evaluate(glyphs);
						const read = hovered ? readings.slice(0, 1) : readings;
						const where = `${combo.name} ${hovered ? 'hovered' : 'at rest'} (#12)`;
						ctx.log(`${where}: ${read.map((one) => `${one.name} ${one.ratio}:1`).join('; ')}`);
						ctx.expect(read.length > 0, true, `${where}: a chip remove glyph is drawn`);
						ctx.expect(read.filter((one) => one.ratio === null || one.ratio < LARGE_RATIO), [], `${where}: every chip remove glyph reads at least ${LARGE_RATIO}:1`);
						if (hovered) ctx.log(`shot ${await ctx.shotOf(`${button}?.closest('.sheetsmith-group-chips')`, shotName('group-chip-remove-hovered', combo), { whole: true })}`);
					});
				}
				await pointerAway(ctx);
			} finally {
				await closeEditor(ctx);
			}
		},
	},
];
