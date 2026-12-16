/*
 * Reset triggers in the sheet's header, checked in the real app
 * (`docs/features/placed-trigger-buttons.md`, § Vault check).
 *
 * The fixture, so a clone can rebuild it:
 *
 * - `Sheetsmith layouts/Trigger buttons variations.sheetsmith`, twelve columns,
 *   `triggers: ["Long rest", "Clear stress", "Downtime", "Unbound"]`:
 *   - `hp`, Pool **Hit points**, `1,1,4,1`, max 10, reset *Long rest* `full`.
 *   - `stress`, Track **Stress**, count 9, `5,1,4,1`, reset *Clear stress*
 *     `empty`.
 *   - `healing`, Track **Healing clock**, count 4, `9,1,4,1`, reset *Downtime*
 *     `empty`.
 *   - `pages`, Tab set **Pages**, `1,2,12,3`. Its first tab is `tab_main`, Group
 *     **Main** (`1,1,12,3`), holding `notes_xp`, Track **Playbook XP**, count 8,
 *     `1,1,6,1`, no binding. Its second tab is `tab_downtime`, Group
 *     **Downtime** (`1,1,12,3`), holding `coin`, Track **Coin**, count 4,
 *     `1,1,6,1`, reset *Downtime* `empty`.
 *   - *Unbound* is declared and nothing binds to it.
 * - `Sheetsmith layouts/No triggers.sheetsmith`, twelve columns, no `triggers`
 *   key, one Pool `hp` **Hit points**, max 10, `1,1,4,1`.
 * - `Characters/Ilse.md`: `sheet-layout: Trigger buttons variations`, Hit points
 *   `current: 4`, Stress 5, Healing clock 3, Coin 2, Playbook XP 6, each a fenced
 *   section in that order.
 * - `Characters/Ilse plain.md`: `sheet-layout: No triggers`, Hit points
 *   `current: 4`.
 *
 * **Every press is a real one** (`drive.mjs` `clickAt`), the action and the
 * menu's items included. Two are dispatched, on purpose: the second choice of
 * **Clear stress** while its confirmation is open, which the modal's overlay
 * stands over so no pointer can reach it, and the two clicks on **Apply** in one
 * task, the double tap no pointer reliably reproduces. The note on disk says how
 * many writes each made.
 *
 * **Shots**, through `ctx.shotOf`: the pane with the menu open under the
 * flame, the open menu, and the **Unbound** item alone, in every combination of
 * the theme matrix (`theme-matrix.mjs`); and in default light and dark, the
 * action's keyboard focus, the menu with **Unbound** selected from the
 * keyboard, and the notice choosing it raises. The harness
 * has no view header, so these are the menu's only pictures. The check reads
 * the native-menus setting and never writes it.
 */

import { PAGE_HELPERS } from '../contrast.mjs';
import { clickAt, inComponent, noteBytes, press, settle, until, wait, WRITE_BOUND_MS } from '../drive.mjs';
import { combinations, shotName, THEMES, withThemeMatrix } from '../theme-matrix.mjs';
import { backToNow, enterCompare, SNAPSHOTS_MODAL } from '../compare-drive.mjs';
import { sha256 } from '../vault-guard.mjs';

const NAME = 'Ilse';
/** The note the runner opens, as a vault path. */
export const note = `Characters/${NAME}.md`;
const LAYOUT = 'Sheetsmith layouts/Trigger buttons variations.sheetsmith';
const PLAIN = `Characters/${NAME} plain.md`;
const PLAIN_LAYOUT = 'Sheetsmith layouts/No triggers.sheetsmith';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, LAYOUT, PLAIN, PLAIN_LAYOUT];

const SNAPSHOT_LABEL = 'Before the job';
const SNAPSHOT = `Sheetsmith snapshots/${NAME}/${NAME} - ${SNAPSHOT_LABEL}.md`;

/** The snapshot the compare and snapshot-note checks each take, removed by the runner after each. */
export const created = [SNAPSHOT, `.trash/${NAME} - ${SNAPSHOT_LABEL}.md`];

/** The runner's own sheet leaf (`drive.mjs`). */
const SHEET = 'window.__sheetsmithVaultCheck.leaf';
const ROOT = `${SHEET}.view.containerEl`;
/** Where a check keeps a leaf it opened itself. */
const HANDLE = 'window.__sheetsmithTriggerCheck';
const OPEN_BOUND_MS = 10000;

const TRIGGERS = ['Long rest', 'Clear stress', 'Downtime', 'Unbound'];
const REASON = 'Nothing on this sheet resets on Unbound.';
/** The trigger list's description, as `editor/trigger-list-field.ts` writes it. */
const DESCRIPTION =
	'The named events this layout resets on, one per line. A sheet lists them, in this order, under Reset triggers in its header. A component binds to one in its own settings above.';

/** The **Reset triggers** action in the header of the view whose root `root` yields. */
const actionIn = (root) =>
	`${root}.querySelector('.view-header .view-action:has(svg.lucide-flame-kindling), .view-header .view-action[aria-label="Reset triggers"]')`;
const ACTION = actionIn(ROOT);

/** Whether the action is drawn in the view whose root `root` yields: present, and not `display: none`. */
const actionShown = (ctx, root = ROOT) =>
	ctx.evaluate(`(() => { const a = ${actionIn(root)}; return a !== null && getComputedStyle(a).display !== 'none'; })()`);

/** The app's open menu holding the trigger reason: this one, never another the app left. */
const MENU = `[...document.querySelectorAll('.menu')].find((menu) => menu.querySelector('.sheetsmith-trigger-reason') !== null)`;
const itemOf = (name) =>
	`[...(${MENU}?.querySelectorAll('.menu-item') ?? [])].find((item) => (item.querySelector('.sheetsmith-trigger-name')?.textContent ?? item.querySelector('.menu-item-title')?.textContent) === ${JSON.stringify(name)})`;

const MODAL = `document.querySelector('.modal-container')`;
const APPLY = `${MODAL}?.querySelector('.mod-warning')`;
const UNDO = `[...document.querySelectorAll('.notice')].filter((el) => el.textContent.includes('applied.'))`;

const modals = (ctx) => ctx.evaluate(`document.querySelectorAll('.modal-container').length`);

/** Press the action, for real, and wait for its menu. */
async function openMenu(ctx) {
	await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
	await clickAt(ctx, ACTION, 'Reset triggers');
	await until(() => ctx.evaluate(`${MENU} !== undefined`), OPEN_BOUND_MS, 'Reset triggers opened no menu in the document.');
	await wait(200);
}

/** Close the menu if it is still open, by Escape, as a reader would. */
async function closeMenu(ctx) {
	if (await ctx.evaluate(`${MENU} === undefined`)) return;
	await press(ctx, 'Escape');
	await until(() => ctx.evaluate(`${MENU} === undefined`), OPEN_BOUND_MS, 'Escape did not close the menu.');
}

/** Open the menu and choose `name` from it, both for real, then wait for the confirmation. */
async function choose(ctx, name) {
	await openMenu(ctx);
	await clickAt(ctx, itemOf(name), `the menu's ${name}`);
	return confirmation(ctx);
}

/** The open confirmation's text, once one is open. */
const confirmation = (ctx) =>
	until(() => ctx.evaluate(`${MODAL}?.textContent ?? null`), OPEN_BOUND_MS, 'No confirmation opened.');

/** A fenced value in the note on disk, by section label and key. */
function stored(ctx, label, key) {
	const text = noteBytes(ctx, note).toString('utf8');
	const section = text.split(`## ${label}\n`)[1]?.split('\n## ')[0] ?? '';
	return section.match(new RegExp(`^${key}: (.*)$`, 'm'))?.[1] ?? null;
}

/** Press **Apply**, and wait for the note on disk to change. */
async function apply(ctx) {
	const before = noteBytes(ctx, note);
	await clickAt(ctx, APPLY, 'Apply');
	await until(() => !noteBytes(ctx, note).equals(before), WRITE_BOUND_MS, 'Apply wrote nothing.');
}

/** Open a file in a tab of its own, kept at `HANDLE`, and wait for `type`. */
async function openOwn(ctx, path, type) {
	await ctx.evaluate(`(async () => {
		const leaf = app.workspace.getLeaf('tab');
		await leaf.openFile(app.vault.getFileByPath(${JSON.stringify(path)}));
		${HANDLE} = { leaf };
	})()`);
	await until(
		() => ctx.evaluate(`${HANDLE}.leaf.view.getViewType() === ${JSON.stringify(type)} && ${HANDLE}.leaf.view.containerEl.querySelector('.view-header') !== null`),
		OPEN_BOUND_MS,
		`${path} did not open as ${type}.`,
	);
	await wait(500);
}

/**
 * Take *Before the job* of the runner's sheet through the snapshots window, as
 * a reader does, and wait for the take to close the window. Each check that needs the snapshot
 * takes its own, since the runner removes it after every check.
 */
async function takeSnapshot(ctx) {
	await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
	await ctx.evaluate(`${SHEET}.view.openSnapshots('list')`);
	await clickAt(ctx, `${SNAPSHOTS_MODAL}?.querySelector('.sheetsmith-snapshots-new')`, 'New snapshot');
	await until(
		() => ctx.evaluate(`document.activeElement === ${SNAPSHOTS_MODAL}?.querySelector('.sheetsmith-snapshots-entry input')`),
		OPEN_BOUND_MS,
		'New snapshot did not focus the label field.',
	);
	await ctx.send('Input.insertText', { text: SNAPSHOT_LABEL });
	await press(ctx, 'Enter');
	await until(
		() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(SNAPSHOT)}) !== null`),
		WRITE_BOUND_MS,
		'The snapshot was not written.',
	);
	// A take closes the window under its notice (`character-snapshots.mjs`
	// `tookNotice`), so wait for it to be gone before anything presses again.
	await until(() => ctx.evaluate(`document.querySelector('.modal-container') === null`), OPEN_BOUND_MS, 'The snapshots window did not close after the take.');
}

const closeOwn = (ctx) => ctx.evaluate(`${HANDLE}?.leaf?.detach(); delete ${HANDLE};`);

/**
 * The menu's unbound name and reason against the surface under them, off
 * computed styles: their colours, `--text-muted` as the item resolves it, and
 * each ratio on the item's ground.
 */
const unboundReading = (ctx) =>
	ctx.evaluate(`(() => {
		${PAGE_HELPERS}
		const item = ${itemOf('Unbound')};
		if (!item) return null;
		const name = item.querySelector('.sheetsmith-trigger-name');
		const reason = item.querySelector('.sheetsmith-trigger-reason');
		const probe = document.createElement('span');
		probe.style.color = 'var(--text-muted)';
		item.appendChild(probe);
		const muted = getComputedStyle(probe).color;
		probe.remove();
		const ratio = (el) => {
			const ground = groundOf(el);
			const fore = readColour(getComputedStyle(el).color);
			return ground === null || fore === null ? null : contrastRatio(fore, ground);
		};
		return {
			muted,
			name: getComputedStyle(name).color,
			reason: getComputedStyle(reason).color,
			nameSize: getComputedStyle(name).fontSize,
			reasonSize: getComputedStyle(reason).fontSize,
			nameRatio: ratio(name),
			reasonRatio: ratio(reason),
		};
	})()`);

/**
 * Where the menu opened against the action: its top under the icon's foot, and
 * its right edge at the icon's (`sheet-view.ts` `openTriggerMenu`, the app's
 * More options placement). A pixel either way for the app's rounding.
 */
const placement = (ctx) =>
	ctx.evaluate(`(() => {
		const a = ${ACTION}.getBoundingClientRect();
		const m = ${MENU}.getBoundingClientRect();
		const r = (n) => Math.round(n * 10) / 10;
		return { action: { left: r(a.left), right: r(a.right), bottom: r(a.bottom) }, menu: { left: r(m.left), right: r(m.right), top: r(m.top) }, under: m.top >= a.bottom - 1, endsAtIcon: Math.abs(m.right - a.right) <= 1.5 };
	})()`);

/**
 * Enter as a keyboard sends it, with its `\r` text. `drive.mjs`'s `press`
 * sends the key alone, which a field's keydown handler answers but a button
 * does not: measured in 1.15.1, a focused button took the keydown and fired no
 * click until the event carried its text.
 */
async function enterWithText(ctx) {
	const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key, text: '\r', unmodifiedText: '\r' });
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
}

/** Shift+Tab, the one chord a step here needs, sent as `press` sends a key. */
async function shiftTab(ctx) {
	const key = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 };
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key });
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
}

export const checks = [
	{
		name: 'no bar; Reset triggers is the first visible header action, and drawn',
		async run(ctx) {
			ctx.expect(await ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-triggers, .sheetsmith-trigger') === null`), true, 'no bar above the grid');
			// Every action in the header with whether it is drawn, for the log: the
			// core Bookmarks plugin adds one ahead of ours, and the app's own CSS
			// hides it outside a browser view
			// (`.workspace-leaf-content:not([data-type=browser]) .view-action.mod-bookmark`),
			// so "first" is the first a reader sees.
			const actions = await ctx.evaluate(`[...${ROOT}.querySelectorAll('.view-header .view-actions .view-action')].map((a) => ({ label: a.getAttribute('aria-label'), shown: getComputedStyle(a).display !== 'none' && a.getBoundingClientRect().width > 0 }))`);
			ctx.log(`actions: ${JSON.stringify(actions)}`);
			const first = await ctx.evaluate(`(() => {
				const first = [...${ROOT}.querySelectorAll('.view-header .view-actions .view-action')].find((a) => getComputedStyle(a).display !== 'none' && a.getBoundingClientRect().width > 0);
				const svg = first?.querySelector('svg.lucide-flame-kindling');
				const box = svg?.getBoundingClientRect();
				return first ? { label: first.getAttribute('aria-label'), popup: first.getAttribute('aria-haspopup'), icon: svg != null, drawn: box ? box.width > 0 && box.height > 0 : false } : null;
			})()`);
			// Keys in the order the CDP reply carries them, since `expect` compares JSON.
			ctx.expect(first, { drawn: true, icon: true, label: 'Reset triggers', popup: 'menu' }, 'the first visible action is the drawn flame-kindling, named Reset triggers');
			ctx.log(`header: ${await ctx.shotOf(`${ROOT}.querySelector('.view-header')`, 'header')}`);
			const after = await settle(ctx, ctx.note);
			ctx.expect(after.equals(ctx.original), true, 'opening the sheet writes nothing');
		},
	},
	{
		name: 'the menu lists every trigger flush, Unbound muted and selectable with its reason; shot in every theme',
		async run(ctx) {
			try {
				await openMenu(ctx);
				const placed = await placement(ctx);
				ctx.log(`placement: ${JSON.stringify(placed)}`);
				ctx.expect(placed.under && placed.endsAtIcon, true, `the menu opens under the icon and ends at its right edge (${JSON.stringify(placed)})`);
				const read = await ctx.evaluate(`(() => {
					const menu = ${MENU};
					const items = [...menu.querySelectorAll('.menu-item')];
					return {
						noIcon: menu.classList.contains('mod-no-icon'),
						names: items.map((item) => item.querySelector('.sheetsmith-trigger-name')?.textContent ?? item.querySelector('.menu-item-title')?.textContent),
						disabled: items.map((item) => item.classList.contains('is-disabled')),
						iconWidths: items.map((item) => Math.round(item.querySelector('.menu-item-icon')?.getBoundingClientRect().width ?? 0)),
						reason: menu.querySelector('.sheetsmith-trigger-reason')?.textContent ?? null,
					};
				})()`);
				ctx.expect(read.names, TRIGGERS, 'the four triggers, in the layout’s order');
				// Selectable, every one: the app's menu skips a disabled item from the
				// keyboard (the owner's ruling at the land stop).
				ctx.expect(read.disabled, [false, false, false, false], 'no item is disabled, Unbound included');
				ctx.expect(read.noIcon, true, 'the menu carries mod-no-icon');
				ctx.expect(read.iconWidths.every((width) => width === 0), true, `no icon slot (${JSON.stringify(read.iconWidths)})`);
				ctx.expect(read.reason, REASON, 'the reason under Unbound');
				await withThemeMatrix(ctx, async (combo) => {
					if (await ctx.evaluate(`${MENU} === undefined`)) await openMenu(ctx);
					// The pane whole, header and the menu hanging under the flame, as
					// a reader sees it: the menu is fixed over the leaf, so a capture
					// of the leaf's box holds it.
					const context = await ctx.shotOf(`${SHEET}.view.containerEl`, shotName('menu-in-context', combo));
					const menu = await ctx.shotOf(MENU, shotName('menu', combo));
					const item = await ctx.shotOf(itemOf('Unbound'), shotName('unbound', combo));
					if (context === null || menu === null || item === null) throw new Error(`No menu to photograph in ${combo.name}.`);
					ctx.log(`shot ${context}`);
					ctx.log(`shot ${menu}`);
					ctx.log(`shot ${item}`);
					const reading = await unboundReading(ctx);
					ctx.log(`${combo.name} Unbound: ${JSON.stringify(reading)}`);
					ctx.expect([reading.name, reading.reason], [reading.muted, reading.muted], `${combo.name}: the name and the reason are both --text-muted`);
					ctx.expect(parseFloat(reading.reasonSize) < parseFloat(reading.nameSize), true, `${combo.name}: the reason is smaller than the name`);
					// The bar is the default theme's (§ Seen); a community theme's
					// `--text-muted` is logged, its own business (`docs/BACKLOG.md`).
					if (combo.theme === 'default') {
						ctx.expect((reading.nameRatio ?? 0) >= 4.5 && (reading.reasonRatio ?? 0) >= 4.5, true, `${combo.name}: both read at 4.5:1 or better (${reading.nameRatio}, ${reading.reasonRatio})`);
					}
				});
			} finally {
				await closeMenu(ctx);
			}
		},
	},
	{
		name: 'from the keyboard: the action takes a visible focus, Enter opens the menu, the arrows walk it',
		async run(ctx) {
			// A real keyboard focus, so `:focus-visible` is the browser's own
			// verdict: Snapshots focused, then Shift+Tab back onto the flame, the
			// action before it.
			const keyboardFocus = async () => {
				await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
				await ctx.evaluate(`${ROOT}.querySelector('.view-header .view-action[aria-label="Snapshots"]').focus()`);
				await shiftTab(ctx);
				await wait(200);
			};
			await keyboardFocus();
			const focus = await ctx.evaluate(`(() => {
				const a = ${ACTION};
				const s = getComputedStyle(a);
				return { focused: document.activeElement === a, focusVisible: a.matches(':focus-visible'), outline: s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor, boxShadow: s.boxShadow, background: s.backgroundColor };
			})()`);
			ctx.log(`focus: ${JSON.stringify(focus)}`);
			ctx.expect(focus.focused, true, 'Shift+Tab from Snapshots lands on Reset triggers');
			// Default light and dark: the focus ring is the app's, not this plugin's.
			await withThemeMatrix(ctx, async (combo) => {
				await keyboardFocus();
				ctx.log(`${combo.name} focus-visible: ${await ctx.evaluate(`${ACTION}.matches(':focus-visible')`)}`);
				ctx.log(`shot ${await ctx.shotOf(`${ROOT}.querySelector('.view-header .view-actions')`, shotName('focus', combo))}`);
			}, { combos: combinations([THEMES[0]]) });
			try {
				await keyboardFocus();
				await enterWithText(ctx);
				await until(() => ctx.evaluate(`${MENU} !== undefined`), OPEN_BOUND_MS, 'Enter on the action opened no menu.');
				await wait(200);
				const placed = await placement(ctx);
				ctx.log(`keyboard placement: ${JSON.stringify(placed)}`);
				ctx.expect(placed.under && placed.endsAtIcon, true, `from the keyboard too, the menu opens under the icon (${JSON.stringify(placed)})`);
				// Walk it: which item the app's menu selects after each ArrowDown.
				const walk = [];
				for (let step = 0; step < 6; step++) {
					await press(ctx, 'ArrowDown');
					await wait(120);
					walk.push(
						await ctx.evaluate(`(() => {
							const item = ${MENU}?.querySelector('.menu-item.selected');
							return item ? (item.querySelector('.sheetsmith-trigger-name')?.textContent ?? item.textContent) : null;
						})()`),
					);
				}
				const reached = walk.includes('Unbound');
				ctx.log(`ArrowDown walk: ${JSON.stringify(walk)}; Unbound reached: ${reached}`);
				ctx.expect(walk.slice(0, 4), TRIGGERS, 'the arrows walk every trigger in order, Unbound included');
				const named = await ctx.evaluate(`(() => {
					const menu = ${MENU};
					return { menuRole: menu?.getAttribute('role'), itemRoles: [...(menu?.querySelectorAll('.menu-item') ?? [])].map((i) => i.getAttribute('role') + '/' + i.getAttribute('aria-disabled')), active: document.activeElement?.className ?? null };
				})()`);
				ctx.log(`roles: ${JSON.stringify(named)}`);
				await closeMenu(ctx);
				// Unbound selected from the keyboard, in the pane, default light and
				// dark: opened and walked afresh in each, since a theme switch may
				// close a menu.
				await withThemeMatrix(ctx, async (combo) => {
					await closeMenu(ctx);
					await keyboardFocus();
					await enterWithText(ctx);
					await until(() => ctx.evaluate(`${MENU} !== undefined`), OPEN_BOUND_MS, 'Enter on the action opened no menu.');
					await wait(200);
					for (let step = 0; step < 4; step++) {
						await press(ctx, 'ArrowDown');
						await wait(120);
					}
					ctx.expect(await ctx.evaluate(`${itemOf('Unbound')}?.classList.contains('selected') ?? false`), true, `${combo.name}: four ArrowDowns select Unbound`);
					ctx.log(`shot ${await ctx.shotOf(`${SHEET}.view.containerEl`, shotName('unbound-selected', combo))}`);
				}, { combos: combinations([THEMES[0]]) });
			} finally {
				await closeMenu(ctx);
			}
		},
	},
	{
		name: 'choosing Unbound says why in a notice, and changes nothing',
		async run(ctx) {
			const NOTICE = `[...document.querySelectorAll('.notice')].filter((el) => el.textContent.includes(${JSON.stringify(REASON)})).at(-1)`;
			const rect = () => ctx.evaluate(`(() => { const r = ${NOTICE}?.getBoundingClientRect(); return r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(',') : null; })()`);
			await withThemeMatrix(ctx, async (combo) => {
				// A notice left from the last combination is dismissed and gone
				// first: a press hides one, and it animates out.
				await ctx.evaluate(`[...document.querySelectorAll('.notice')].forEach((el) => el.click())`);
				await until(() => ctx.evaluate(`document.querySelectorAll('.notice').length === 0`), OPEN_BOUND_MS, 'An earlier notice did not go.');
				await openMenu(ctx);
				await clickAt(ctx, itemOf('Unbound'), "the menu's Unbound");
				await until(() => ctx.evaluate(`${NOTICE} !== undefined`), OPEN_BOUND_MS, 'Choosing Unbound raised no notice.');
				// The notice slides in: shoot once its box holds still.
				let last = null;
				await until(async () => {
					const now = await rect();
					const still = now !== null && now === last;
					last = now;
					if (!still) await wait(150);
					return still;
				}, OPEN_BOUND_MS, 'The notice never held still.');
				ctx.expect(await ctx.evaluate(`${NOTICE}.textContent.trim()`), REASON, `${combo.name}: the notice reads the reason`);
				ctx.expect(await ctx.evaluate(`document.querySelector('.modal-container') === null`), true, `${combo.name}: no confirmation opened`);
				ctx.log(`shot ${await ctx.shotOf(NOTICE, shotName('notice', combo))}`);
			}, { combos: combinations([THEMES[0]]) });
			const after = await settle(ctx, ctx.note);
			ctx.expect(sha256(after), sha256(ctx.original), 'the note’s text hash is unchanged');
		},
	},
	{
		name: 'the menu is drawn by Obsidian, not the operating system',
		async run(ctx) {
			const setting = await ctx.evaluate(`({ value: app.vault.getConfig('nativeMenus') ?? null, mac: document.body.classList.contains('mod-macos') })`);
			// `null` follows the platform: native on macOS, as the app's own
			// `updateUseNativeMenu()` reads it. Read, never written.
			const native = setting.value ?? setting.mac;
			ctx.log(`nativeMenus: ${JSON.stringify(setting.value)}, macOS: ${setting.mac}, native in effect: ${native}`);
			try {
				await openMenu(ctx);
				if (native) {
					ctx.expect(await ctx.evaluate(`${MENU} !== undefined`), true, 'with native menus in effect, the menu is a .menu in the document holding the reason');
				} else {
					ctx.log('Native menus are not in effect here, so this step proved nothing about setUseNativeMenu(false).');
				}
			} finally {
				await closeMenu(ctx);
			}
		},
	},
	{
		name: 'Long rest: asks, applies and undoes',
		async run(ctx) {
			const asked = await choose(ctx, 'Long rest');
			ctx.expect(asked.includes('Hit points'), true, `the confirmation lists Hit points (${asked})`);
			ctx.log(`confirmation: ${await ctx.shotOf(`${MODAL}?.querySelector('.modal')`, 'confirmation')}`);
			await apply(ctx);
			ctx.expect(stored(ctx, 'Hit points', 'current'), '10', 'Hit points reads 10');
			await clickAt(ctx, `${UNDO}.at(-1)?.querySelector('a.sheetsmith-notice-action')`, 'Undo');
			await until(() => noteBytes(ctx, note).equals(ctx.original), WRITE_BOUND_MS, 'Undo did not put the note back.');
			ctx.expect(stored(ctx, 'Hit points', 'current'), '4', 'Hit points reads 4 again');
		},
	},
	{
		name: 'Downtime, with Main showing: resets Healing clock and Coin on the unopened tab',
		async run(ctx) {
			const tab = (name) =>
				`[...${ROOT}.querySelectorAll('.sheetsmith-tabset-tab')].find((tab) => tab.textContent.trim() === ${JSON.stringify(name)})`;
			ctx.expect(await ctx.evaluate(`${tab('Main')}?.getAttribute('aria-selected')`), 'true', 'Main is the tab showing');
			const asked = await choose(ctx, 'Downtime');
			ctx.expect(asked.includes('Healing clock') && asked.includes('Coin'), true, `the confirmation lists Healing clock and Coin (${asked})`);
			await apply(ctx);
			ctx.expect([stored(ctx, 'Healing clock', 'value'), stored(ctx, 'Coin', 'value')], ['0', '0'], 'both read 0 on disk');
			await clickAt(ctx, tab('Downtime'), 'the Downtime tab');
			await until(() => ctx.evaluate(`${tab('Downtime')}?.getAttribute('aria-selected') === 'true'`), OPEN_BOUND_MS, 'The Downtime tab did not open.');
			const shown = await until(
				() => inComponent(ctx, 'Coin', `return component?.closest('[inert]') === null ? component.querySelector('[aria-valuenow]')?.getAttribute('aria-valuenow') ?? null : null;`),
				OPEN_BOUND_MS,
				'Coin did not show on the Downtime tab.',
			);
			ctx.expect(shown, '0', 'Coin reads 0 on its tab');
		},
	},
	{
		name: 'Clear stress chosen twice opens one confirmation; Apply twice writes once',
		async run(ctx) {
			await openMenu(ctx);
			// Kept before the press, since choosing it hides the menu and detaches it.
			await ctx.evaluate(`${HANDLE} = { item: ${itemOf('Clear stress')} }`);
			try {
				await clickAt(ctx, itemOf('Clear stress'), "the menu's Clear stress");
				const asked = await confirmation(ctx);
				ctx.expect(asked.includes('Stress'), true, `the confirmation lists Stress (${asked})`);
				// Again, dispatched: the modal's overlay stands over the header.
				await ctx.evaluate(`${HANDLE}.item.click()`);
				await wait(300);
				ctx.expect(await modals(ctx), 1, 'one modal');
			} finally {
				await ctx.evaluate(`delete ${HANDLE}`);
			}
			const before = noteBytes(ctx, note);
			const notices = await ctx.evaluate(`${UNDO}.length`);
			await ctx.evaluate(`(() => { const b = ${APPLY}; b.click(); b.click(); })()`);
			await until(() => !noteBytes(ctx, note).equals(before), WRITE_BOUND_MS, 'Apply wrote nothing.');
			const first = noteBytes(ctx, note);
			const later = await settle(ctx, note);
			ctx.expect(later.equals(first), true, 'the note changed once and not again');
			ctx.expect(stored(ctx, 'Stress', 'value'), '0', 'Stress reads 0');
			ctx.expect((await ctx.evaluate(`${UNDO}.length`)) - notices, 1, 'one Undo notice');
		},
	},
	{
		name: 'More options lists no trigger',
		async run(ctx) {
			await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
			// The recorder `character-snapshots.mjs`'s `paneMenu` drives: a callable
			// proxy answering every builder call, so the app's base items and the
			// plugin's are both read, and nothing is drawn or clicked.
			const titles = await ctx.evaluate(`(() => {
				const items = [];
				const chain = (record) => {
					const self = new Proxy(function () {}, {
						get: (_target, name) => (...args) => {
							record?.(name, args);
							return self;
						},
					});
					return self;
				};
				const menu = chain((name, args) => {
					if (name !== 'addItem') return;
					const item = { title: null };
					items.push(item);
					args[0](chain((call, given) => {
						if (call === 'setTitle') item.title = typeof given[0] === 'string' ? given[0] : given[0]?.textContent ?? null;
					}));
				});
				${SHEET}.view.onPaneMenu(menu, 'more-options');
				return items.map((item) => item.title);
			})()`);
			ctx.log(`More options: ${JSON.stringify(titles)}`);
			const named = titles.filter((title) => [...TRIGGERS, 'Reset triggers'].some((name) => (title ?? '').includes(name)));
			ctx.expect(named, [], 'no trigger entry and no Reset triggers label');
		},
	},
	{
		name: 'compare hides the action and Back to now shows it',
		async run(ctx) {
			await takeSnapshot(ctx);
			await enterCompare(ctx, SNAPSHOT_LABEL);
			ctx.expect(await actionShown(ctx), false, 'comparing, the action is hidden');
			ctx.log(`compare header: ${await ctx.shotOf(`${ROOT}.querySelector('.view-header')`, 'compare-header')}`);
			await backToNow(ctx);
			await until(() => actionShown(ctx), OPEN_BOUND_MS, 'Back to now did not show the action again.');
			ctx.expect(await actionShown(ctx), true, 'back to now, the action is shown');
		},
	},
	{
		name: 'the snapshot note has no Reset triggers action',
		async run(ctx) {
			await takeSnapshot(ctx);
			await openOwn(ctx, SNAPSHOT, 'sheetsmith-snapshot');
			try {
				ctx.expect(await ctx.evaluate(`${actionIn(`${HANDLE}.leaf.view.containerEl`)} === null`), true, 'the snapshot view has no Reset triggers action');
			} finally {
				await closeOwn(ctx);
			}
		},
	},
	{
		name: 'a layout declaring no triggers draws no action',
		async run(ctx) {
			await openOwn(ctx, PLAIN, 'sheetsmith-sheet');
			try {
				ctx.expect(await actionShown(ctx, `${HANDLE}.leaf.view.containerEl`), false, 'Ilse plain shows no Reset triggers action');
			} finally {
				await closeOwn(ctx);
			}
		},
	},
	{
		name: 'the layout editor says where a sheet lists the triggers',
		async run(ctx) {
			const original = noteBytes(ctx, LAYOUT);
			await openOwn(ctx, LAYOUT, 'sheetsmith-layout-editor');
			try {
				const root = `${HANDLE}.leaf.view.containerEl`;
				const list = `${root}.querySelector('.sheetsmith-trigger-list')`;
				if (await ctx.evaluate(`${list} === null`)) {
					await clickAt(ctx, `${root}.querySelector('[data-sheetsmith-focus="edit-::sheet::"]')`, 'the Layout row');
				}
				const text = await until(() => ctx.evaluate(`${list}?.textContent ?? null`), OPEN_BOUND_MS, 'The trigger list did not draw.');
				ctx.expect(text.includes(DESCRIPTION), true, 'the trigger list’s description');
			} finally {
				await closeOwn(ctx);
			}
			const layout = await settle(ctx, LAYOUT);
			ctx.expect(layout.equals(original), true, 'opening the layout writes nothing to it');
		},
	},
];
