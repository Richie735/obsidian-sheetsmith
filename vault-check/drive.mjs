/*
 * Driving a sheet in the real Obsidian with real input: opening a note as a
 * sheet, finding a control, clicking, typing, pressing keys, pasting, waiting
 * for the note on disk, resizing the pane, and photographing a component.
 *
 * **Each technique is one function, so a check never spells out raw CDP.** Every
 * one of them was proved by hand against the app before it was written down
 * here, and the reasons a function does what it does are the things the hand
 * run found.
 *
 * `ctx` is the run's context: `{ send, evaluate, command, vault }`, where `send`
 * and `evaluate` are raw CDP through the CLI's `dev:cdp` (`obsidian-cli.mjs`),
 * `command` runs an Obsidian CLI command, and `vault` is the vault's path on
 * disk. Nothing here knows a feature: a check passes in the labels and names.
 *
 * **Input goes through `Input.*`, never through a DOM method.** A `.click()` or
 * an assigned `.value` skips the capture listeners and the gesture code the app
 * runs on a real press, which is the whole of what a check is for.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { notAtRest, restExpr } from './at-rest.mjs';
import { expectBytes } from './expectation.mjs';
import { adoptableLeaf } from './leaves.mjs';
import { nothingToPicture, unseen } from './pictured.mjs';
import { cropPng } from './png-crop.mjs';
import { sha256 } from './vault-guard.mjs';

/**
 * How long a commit may take to reach the note on disk. The hand run saw writes
 * land 1 to 3s after the commit, through the view's save debounce; 8s is that
 * with room for a loaded machine.
 */
export const WRITE_BOUND_MS = 8000;

/**
 * How long "nothing was written" is waited out. Longer than the slowest write
 * the hand run saw (3s), so a write that was coming has arrived before the note
 * is compared.
 */
export const SETTLE_MS = 4000;

/**
 * How long a sheet may take to open and draw its components, and the bound a
 * check waits on a view, a menu or a modal to open. Exported so a check reads
 * this one number; the older private copies are a `docs/BACKLOG.md` row.
 */
export const OPEN_BOUND_MS = 10000;

/** How often a poll looks again. */
const POLL_MS = 100;

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The page-side handle on the leaf a run opened. Kept on `window` because each
 * evaluate is a separate call, and removed when the leaf is closed.
 */
const HANDLE = 'window.__sheetsmithVaultCheck';

/** An expression yielding the opened sheet's root element. */
export const ROOT = `${HANDLE}.leaf.view.containerEl`;

/**
 * Every class a component's own name is drawn in, so a component can be found
 * by its label. Two ranks: `.sheetsmith-component-label` (`docs/UI.md` §9),
 * and the heavier one a Table and a Card set share by design
 * (`.sheetsmith-table-label`, `.sheetsmith-card-set-label`, `sheet.css`). A
 * component drawing its name in a third class is not found until it is added.
 */
export const LABELS = '.sheetsmith-component-label, .sheetsmith-table-label, .sheetsmith-card-set-label';

/**
 * An expression yielding a component's element, found by its label. Scoped to
 * the opened leaf, because the owner may have the same note open in another tab
 * and a control found there would be the wrong one.
 */
const componentExpr = (label) =>
	`[...${ROOT}.querySelectorAll(${JSON.stringify(LABELS)})].find((el) => el.textContent === ${JSON.stringify(label)})?.parentElement`;

/**
 * An expression yielding one control inside a component, by its accessible
 * name. Scoping to the component is required: "Bless Duration" exists in three
 * components of the Records note.
 */
const controlExpr = (label, name) =>
	`${componentExpr(label)}?.querySelector(${JSON.stringify(`[aria-label="${name}"]`)})`;

/**
 * Poll `probe` until it returns something other than null or false, or throw
 * `what` after `bound` ms, which may be asked for only then. Exported so a check waiting on the app (a rebuild
 * drawn, a row shown) polls on the same terms as everything here.
 */
export async function until(probe, bound, what) {
	const start = Date.now();
	for (;;) {
		const value = await probe();
		if (value !== null && value !== undefined && value !== false) return value;
		if (Date.now() - start > bound) throw new Error(typeof what === 'function' ? what() : what);
		await wait(POLL_MS);
	}
}

/**
 * Run `body`, then `after`, without letting a failure in `after` hide the one
 * in `body`: the first failure is the diagnosis, the second is appended.
 */
export async function thenAlways(body, after) {
	let failure = null;
	try {
		await body();
	} catch (error) {
		failure = error;
	}
	try {
		await after();
	} catch (error) {
		if (failure === null) throw error;
		failure.message += ` (Then, closing: ${error.message})`;
	}
	if (failure !== null) throw failure;
}

/** Run `body` with a media feature emulated, once the page says it is on, and end it whatever it threw. */
const withMedia = (ctx, name, value, body) =>
	thenAlways(
		async () => {
			await ctx.send('Emulation.setEmulatedMedia', { features: [{ name, value }] });
			await until(() => ctx.evaluate(`matchMedia('(${name}: ${value})').matches`), OPEN_BOUND_MS, `${name}: ${value} did not come on.`);
			await body();
		},
		() => ctx.send('Emulation.setEmulatedMedia', { features: [] }),
	);
export const inForcedColors = (ctx, body) => withMedia(ctx, 'forced-colors', 'active', body);
export const inMoreContrast = (ctx, body) => withMedia(ctx, 'prefers-contrast', 'more', body);

/**
 * Open a vault note as a sheet in a new tab, and wait for it to draw.
 *
 * Opens with the CLI's `open … newtab`, which leaves the owner's own tabs as
 * they are. The plugin's auto-open usually turns the leaf into a sheet; where it
 * is still markdown after a moment, `sheetsmith:open-as-sheet` does. Resolves
 * once the leaf is a sheet on that file and has drawn at least one component.
 */
export async function openSheet(ctx, path, baseline = null) {
	/*
	 * **Reuse before opening.** A reload of the app (mobile emulation) drops
	 * the window's handle and restores the runner's tab under a new id, so a
	 * fresh `newtab` would leave two. Where the runner passes the leaves open at
	 * its start, a sheet on this file beyond their count is the run's own and is
	 * adopted (`leaves.mjs` `adoptableLeaf`). Without a baseline it opens, as
	 * before.
	 */
	const own = baseline === null ? null : adoptableLeaf(baseline, await listLeaves(ctx), path);
	const adopted =
		own !== null &&
		(await ctx.evaluate(`(async () => {
			let found = null;
			app.workspace.iterateAllLeaves((leaf) => {
				if (leaf.id === ${JSON.stringify(own.id)}) found = leaf;
			});
			if (found === null) return false;
			await found.loadIfDeferred?.();
			app.workspace.setActiveLeaf(found, { focus: true });
			${HANDLE} = { leaf: found };
			return true;
		})()`));
	if (!adopted) await ctx.command('open', { path, newtab: true });
	const leafState = `(() => {
		const leaf = ${adopted ? `${HANDLE}.leaf` : 'app.workspace.getMostRecentLeaf()'};
		if (leaf?.view?.file?.path !== ${JSON.stringify(path)}) return null;
		${HANDLE} = { leaf };
		return leaf.view.getViewType();
	})()`;
	let type = await until(() => ctx.evaluate(leafState), OPEN_BOUND_MS, `${path} did not open.`);
	if (type === 'markdown') {
		await wait(1500);
		type = await ctx.evaluate(`${HANDLE}.leaf.view.getViewType()`);
		if (type === 'markdown') await ctx.command('command', { id: 'sheetsmith:open-as-sheet' });
	}
	await until(
		() =>
			ctx.evaluate(`(() => {
				const leaf = ${HANDLE}.leaf;
				if (leaf.view.getViewType() !== 'sheetsmith-sheet') return null;
				// Every component is drawn into a grid cell, whatever its label.
				return leaf.view.containerEl.querySelectorAll('.sheetsmith-cell').length > 0;
			})()`),
		OPEN_BOUND_MS,
		`${path} did not open as a sheet with its components drawn.`,
	);
}

/** Close the leaf `openSheet` opened, if it is still open. */
export async function closeSheet(ctx) {
	await ctx.evaluate(`(() => {
		const handle = ${HANDLE};
		if (handle === undefined) return;
		handle.leaf.detach();
		delete ${HANDLE};
	})()`);
}

/**
 * The page-side handle on the layout editor leaf `openEditor` opened, kept on
 * `window` for the same reason as the sheet's, and removed by `closeEditor`.
 */
const EDITOR_HANDLE = 'window.__sheetsmithVaultCheckEditor';

/** An expression yielding the opened layout editor's root element. */
export const EDITOR_ROOT = `${EDITOR_HANDLE}.leaf.view.containerEl`;

/**
 * Open a layout file in the layout editor and wait for its tree: in a tab of its
 * own, or with `beside` in a split next to the runner's sheet, for a check that
 * reads both while it changes one.
 */
export async function openEditor(ctx, path, { beside = false } = {}) {
	if (beside) {
		const opened = await ctx.evaluate(`(async () => {
			const file = app.vault.getFileByPath(${JSON.stringify(path)});
			const sheet = ${HANDLE}?.leaf;
			if (file === null || sheet === undefined) return false;
			const leaf = app.workspace.createLeafBySplit(sheet, 'vertical');
			${EDITOR_HANDLE} = { leaf };
			await leaf.openFile(file);
			return true;
		})()`);
		if (!opened) throw new Error(`${path} or the runner's sheet is missing.`);
	} else await ctx.command('open', { path, newtab: true });
	await until(
		() =>
			ctx.evaluate(`(() => {
				const leaf = ${beside ? `${EDITOR_HANDLE}.leaf` : 'app.workspace.getMostRecentLeaf()'};
				if (leaf?.view?.file?.path !== ${JSON.stringify(path)}) return null;
				if (leaf.view.getViewType() !== 'sheetsmith-layout-editor') return null;
				${EDITOR_HANDLE} = { leaf };
				return leaf.view.containerEl.querySelector('.sheetsmith-tree-name') !== null;
			})()`),
		OPEN_BOUND_MS,
		`${path} did not open in the layout editor.`,
	);
}

/** Run a command of the layout editor's, with the opened editor's leaf active. */
export async function editorCommand(ctx, id) {
	await ctx.evaluate(`(() => { app.workspace.setActiveLeaf(${EDITOR_HANDLE}.leaf, { focus: true }); return true; })()`);
	await ctx.command('command', { id });
}

/** Close the leaf `openEditor` opened, if it is still open. */
export const closeEditor = (ctx) =>
	ctx.evaluate(`(() => {
		${EDITOR_HANDLE}?.leaf.detach();
		delete ${EDITOR_HANDLE};
		return true;
	})()`);

/** Choose a component in the opened editor's tree by its name, with a real press, and wait for its form. */
export async function choose(ctx, name) {
	const button = `[...${EDITOR_ROOT}.querySelectorAll('.sheetsmith-tree-name')].find((el) => el.textContent === ${JSON.stringify(name)})`;
	await clickAt(ctx, button, `tree row "${name}"`);
	await until(
		() => ctx.evaluate(`${button}?.getAttribute('aria-current') === 'true'`),
		OPEN_BOUND_MS,
		`Choosing "${name}" in the tree did not select it.`,
	);
	await wait(300);
}

/**
 * The Tab set tab named `name` under the element `scope` yields, the opened
 * sheet's by default, as an expression. A check that opened its sheet its own
 * way passes its own root.
 */
export const tabOf = (name, scope = ROOT) =>
	`[...${scope}.querySelectorAll('.sheetsmith-tabset-tab')].find((tab) => tab.textContent.trim() === ${JSON.stringify(name)})`;

/**
 * Every leaf in the workspace as `{ id, type, file }`, read off its view
 * state so a tab not yet loaded (a deferred view after a reload) reads as
 * what it is. `leaves.mjs` decides which of them a run watches.
 */
export const listLeaves = (ctx) =>
	ctx.evaluate(`(() => {
		const out = [];
		app.workspace.iterateAllLeaves((leaf) => {
			const state = leaf.getViewState();
			out.push({ id: leaf.id ?? null, type: state?.type ?? null, file: state?.state?.file ?? null });
		});
		return out;
	})()`);

/** Detach the leaves with these ids, where they are still open. */
export const detachLeaves = (ctx, ids) =>
	ctx.evaluate(`(() => {
		const ids = ${JSON.stringify(ids)};
		const found = [];
		app.workspace.iterateAllLeaves((leaf) => {
			if (ids.includes(leaf.id)) found.push(leaf);
		});
		for (const leaf of found) leaf.detach();
		return found.length;
	})()`);

/** Whether a leaf `openSheet` opened is still open, for the runner's cleanup. */
export const hasOpenSheet = (ctx) => ctx.evaluate(`${HANDLE} !== undefined`);

/** Throw unless a component with this label is drawn on the opened sheet. */
export async function requireComponent(ctx, label) {
	const found = await ctx.evaluate(`${componentExpr(label)} !== undefined`);
	if (!found) throw new Error(`No component labelled "${label}" on the sheet.`);
}

/**
 * Scroll an element into the middle of the pane and return its rect, so a click
 * at its centre lands on it. `elementExpr` is an expression yielding the element
 * or nothing; `what` names it in the error when there is nothing.
 */
async function rectOf(ctx, elementExpr, what) {
	const rect = await ctx.evaluate(`(() => {
		const el = ${elementExpr};
		if (!el) return null;
		el.scrollIntoView({ block: 'center', inline: 'nearest' });
		const r = el.getBoundingClientRect();
		return { x: r.x, y: r.y, width: r.width, height: r.height };
	})()`);
	if (rect === null) throw new Error(`No ${what}.`);
	return rect;
}

/** A real left click at the centre of a rect: moved, pressed, released. */
async function clickRect(ctx, rect) {
	const x = rect.x + rect.width / 2;
	const y = rect.y + rect.height / 2;
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
	await ctx.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

/** How long `clickAt` waits for its target to settle and come out on top. */
export const CLICK_BOUND_MS = 10000;

/**
 * A real left click at the centre of the element an expression yields: the
 * one every check presses with where a reader would.
 *
 * **Pressed only once it has stopped moving, and only where it is the
 * element on top.** A modal scales in and a notice slides in, so a rect read
 * mid-animation puts the press beside its target; and a press on a modal's
 * backdrop closes that modal, which reads afterwards as a door that never
 * opened. Two reads 50ms apart must agree, and the point must hit the
 * element or something inside it; what covers it otherwise is the diagnosis.
 * On a phone the app holds a window or a menu off its place from before it slides
 * in until it is there, still or not, so nothing in one is pressed until that is over.
 * `mod` holds the app's Mod down with it, and `button` is `right` for a menu.
 */
export async function clickAt(ctx, elementExpr, what, { bound = CLICK_BOUND_MS, button = 'left', mod = false } = {}) {
	const { x, y } = await settledPoint(ctx, elementExpr, what, bound);
	const held = mod ? { modifiers: MOD } : {};
	await pressed(ctx, what, async () => {
		await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, ...held });
		await ctx.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: 1, ...held });
		await ctx.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: 1, ...held });
	});
}

/**
 * **A finger's tap** at the centre of an element, found as `clickAt` finds it.
 * The browser turns it into the click a phone would send, which it does only
 * while touch is emulated (`Emulation.setTouchEmulationEnabled`), so a check
 * turns that on for as long as it taps. `held` keeps the finger down and still
 * for at least that many milliseconds, for a control that repeats.
 */
export async function tapAt(ctx, elementExpr, what, { bound = CLICK_BOUND_MS, held = 0 } = {}) {
	const { x, y } = await settledPoint(ctx, elementExpr, what, bound);
	await pressed(ctx, what, async () => {
		await ctx.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
		if (held > 0) await wait(held);
		await ctx.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	});
}

/**
 * **A run of taps on one element, each on a clock of its own**: `times` of them,
 * one starting every `every` ms and staying down for `down`. For a press that has
 * to be down at a moment the plugin is counting to, which taps sent one after
 * another cannot aim at, since each call takes the time its process takes: here
 * that delay moves every touch alike. Answers how long after each tap ended the
 * next went down and ended, in ms as the page heard them, so a check can say
 * that the moment it is about was met.
 */
export async function tapsAt(ctx, elementExpr, what, { times, every, down, bound = CLICK_BOUND_MS }) {
	const { x, y } = await settledPoint(ctx, elementExpr, what, bound);
	await ctx.evaluate(`(() => {
		const heard = (window.__sheetsmithVaultCheckTaps = { down: [], up: [] });
		const stop = new AbortController();
		heard.stop = () => stop.abort();
		for (const [type, list] of [['pointerdown', heard.down], ['pointerup', heard.up]]) window.addEventListener(type, () => list.push(performance.now()), { capture: true, signal: stop.signal });
		return true;
	})()`);
	await pressed(ctx, what, async () => {
		const start = Date.now();
		const sent = [];
		for (let tap = 0; tap < times; tap++) {
			for (const [after, type, touchPoints] of [[0, 'touchStart', [{ x, y }]], [down, 'touchEnd', []]]) {
				await wait(Math.max(0, start + tap * every + after - Date.now()));
				sent.push(ctx.send('Input.dispatchTouchEvent', { type, touchPoints }));
			}
		}
		await Promise.all(sent);
	});
	const heard = await ctx.evaluate(`(() => {
		const { down, up, stop } = window.__sheetsmithVaultCheckTaps;
		stop();
		delete window.__sheetsmithVaultCheckTaps;
		return { down, up };
	})()`);
	return heard.down.slice(1).map((at, tap) => ({ from: Math.round(at - heard.up[tap]), to: Math.round(heard.up[tap + 1] - heard.up[tap]) }));
}

/** How fast a passing finger goes, in px a second: an ordinary flick's, and quick enough to be a swipe to the app. */
const PASS_SPEED = 800;

/**
 * A finger that goes down on an element, found as `tapAt` finds it, and passes
 * over it by `x` and `y` px. Touch is emulated for it, as for a tap.
 *
 * **One call for the whole of it, not one per move.** Each call is a process of
 * its own (`obsidian-cli.mjs`), and the app gives a swipe up once 200ms pass
 * without 5px of movement, so moves sent one by one could be slow enough to be
 * no swipe at all. The browser makes the touches itself here, and a scroll it
 * takes, or the app cancels, goes as it does under a real finger.
 *
 * `stops` has the finger come to rest before it lifts, where it otherwise lifts while
 * it still moves. The app reads the speed it lifts at: a swipe that stopped has none.
 */
async function passAt(ctx, elementExpr, what, { x: xDistance, y: yDistance }, { bound, stops }) {
	const { x, y } = await settledPoint(ctx, elementExpr, what, bound);
	await pressed(ctx, what, () =>
		ctx.send('Input.synthesizeScrollGesture', { x, y, xDistance, yDistance, speed: PASS_SPEED, preventFling: stops, gestureSourceType: 'touch' }),
	);
}

/**
 * **A scroll that starts on an element**: the finger goes up by `distance` px, which takes
 * the sheet down. It stops before it lifts, so the sheet goes no further than the finger.
 */
export const scrollAt = (ctx, elementExpr, what, { distance = 150, bound = CLICK_BOUND_MS } = {}) =>
	passAt(ctx, elementExpr, what, { x: 0, y: -distance }, { bound, stops: true });

/**
 * **A swipe that starts on an element**, to the right. On a phone one that still moves as
 * it lifts opens the app's left sidebar. One that `stops` first opens it only from past
 * half the sidebar's width.
 */
export const swipeAt = (ctx, elementExpr, what, { distance = 120, stops = false, bound = CLICK_BOUND_MS } = {}) =>
	passAt(ctx, elementExpr, what, { x: distance, y: 0 }, { bound, stops });

/**
 * **A real pointer resting on an element**, at the centre of its rect, found
 * as `clickAt` finds it: scrolled into view, stopped moving and on top. The
 * browser then hovers it and every ancestor, as it does for a reader's pointer,
 * so a rule on a hovered box and one on a hovered field inside it both apply.
 */
export async function hoverAt(ctx, elementExpr, what, { bound = CLICK_BOUND_MS } = {}) {
	const { x, y } = await settledPoint(ctx, elementExpr, what, bound);
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
}

/** Move the pointer off every control, to the window's top corner, so nothing is hovered. */
export const pointerAway = (ctx) => ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });

/**
 * **A real press held down** on an element, found as `clickAt` finds it, so
 * the browser draws it and every ancestor `:active` as it does under a
 * reader's finger. Nothing is released: `releaseAway` lets go off every
 * control, so no click lands and nothing the press would open opens.
 */
export async function holdAt(ctx, elementExpr, what, { bound = CLICK_BOUND_MS } = {}) {
	const { x, y } = await settledPoint(ctx, elementExpr, what, bound);
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
	await ctx.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
}

/** Let a `holdAt` press go at the window's top corner, where no click lands on anything it pressed. */
export async function releaseAway(ctx) {
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2, button: 'left', buttons: 1 });
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 2, y: 2, button: 'left', clickCount: 1 });
}

/** What the page heard since the pointer was last placed, for a press the app gave no answer to. */
const HEARD = 'window.__sheetsmithVaultCheckHeard';

/** Listen in the page for the press that comes next. It only listens, and stops by itself. */
function hearNext() {
	window.__sheetsmithVaultCheckHeard?.stop();
	const said = [];
	const stop = new AbortController();
	for (const type of ['touchstart', 'mousedown', 'click']) {
		window.addEventListener(type, ({ target }) => said.push(`${type} on ${[target.nodeName.toLowerCase(), ...(target.classList ?? [])].join('.')}`), { capture: true, passive: true, signal: stop.signal });
	}
	window.__sheetsmithVaultCheckHeard = { said, stop: () => stop.abort() };
	setTimeout(() => stop.abort(), 60000);
}

/** Send a press, and where the app does not answer say in the error what the page heard of it. */
async function pressed(ctx, what, send) {
	try {
		await send();
	} catch (error) {
		const said = await ctx.evaluate(`${HEARD}?.said ?? null`).catch(() => null);
		error.message += `. It was the press on ${what}, of which the page ${said === null ? 'cannot say what it heard' : `heard ${said.join(', ') || 'nothing'}`}.`;
		throw error;
	}
}

/** Where `clickAt` and `hoverAt` put the pointer: the settled, uncovered centre of the element. */
async function settledPoint(ctx, elementExpr, what, bound) {
	let rect = null;
	try {
		rect = await until(
			() =>
				ctx.evaluate(`new Promise((resolve) => {
					const el = ${elementExpr};
					if (!el) return resolve({ missing: true });
					const slides = window.app?.isMobile === true && /^translateY\\((?!0(px)?\\))/.test(el.closest('.modal, .menu')?.style.transform ?? '');
					if (slides) return resolve(null);
					el.scrollIntoView({ block: 'center', inline: 'nearest' });
					const a = el.getBoundingClientRect();
					// A timer, not a frame: a hidden window draws no frames, and a
					// probe waiting on one never answers.
					setTimeout(() => {
						const b = el.getBoundingClientRect();
						if (a.x !== b.x || a.y !== b.y || a.width !== b.width || b.width === 0) return resolve(null);
						const x = b.x + b.width / 2;
						const y = b.y + b.height / 2;
						const top = document.elementFromPoint(x, y);
						// **A notice over the target is put away, as a reader would
						// close it.** An earlier check's notice stays up to 12s and
						// sits over the header actions; the next poll presses again.
						const notice = top?.closest('.notice');
						if (notice && !notice.contains(el)) {
							const text = notice.textContent;
							notice.remove();
							return resolve({ covered: 'div.notice (removed, retrying)', removed: text });
						}
						if (top !== el && !el.contains(top)) {
							const name = top ? top.tagName.toLowerCase() + (top.className ? '.' + String(top.className).trim().split(/\\s+/).join('.') : '') : 'nothing';
							return resolve({ covered: name });
						}
						(${hearNext})();
						resolve({ x, y });
					}, 50);
				})`).then((seen) => {
					// Every notice put away is said, with what was being pressed;
					// the runner's own lines say which check it was.
					if (seen?.removed !== undefined) ctx.log(`notice removed over ${what}: ${JSON.stringify(seen.removed)}`);
					return seen === null || seen.covered ? ((rect = seen), null) : seen;
				}),
			bound,
			'',
		);
	} catch {
		if (rect?.covered) throw new Error(`${what} is covered by ${rect.covered} for ${bound}ms.`);
		await ctx.drawing?.require();
		throw new Error(`${what} did not settle.`);
	}
	if (rect.missing) throw new Error(`No ${what}.`);
	return rect;
}

/**
 * Focus a control in place with a real click at the centre of its rect: a
 * pointer press, which is what a reader does and what the app's own capture
 * listeners see. The control is found by its accessible name in the component.
 */
export async function click(ctx, label, name) {
	await clickRect(ctx, await rectOf(ctx, controlExpr(label, name), `control "${name}" in "${label}"`));
}

/**
 * Click the first element in a component that matches a CSS selector and, where
 * `text` is given, whose text is exactly that: for a control with no accessible
 * name of its own, such as a group heading's toggle.
 */
export async function clickMatching(ctx, label, selector, text = null) {
	const find = `[...(${componentExpr(label)}?.querySelectorAll(${JSON.stringify(selector)}) ?? [])]
		.find((el) => ${text === null ? 'true' : `el.textContent === ${JSON.stringify(text)}`})`;
	await clickRect(ctx, await rectOf(ctx, find, `"${selector}"${text === null ? '' : ` reading "${text}"`} in "${label}"`));
}

/** Select the whole of the focused text field, as Cmd+A would. */
export async function selectAll(ctx) {
	await ctx.evaluate('document.activeElement?.select?.()');
}

/** Type text into whatever has focus, as an input method commits it. */
export async function type(ctx, text) {
	await ctx.send('Input.insertText', { text });
}

const KEYS = {
	Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 },
	Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
	Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
	Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
	Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 },
	ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
	ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
	ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
	ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
	p: { key: 'p', code: 'KeyP', windowsVirtualKeyCode: 80 },
};

/**
 * CDP's modifier bit for the app's Mod: Meta on macOS, Control elsewhere, read
 * off the runner's own platform. That is right only because the runner attaches
 * to an Obsidian on this machine; a remote app on another platform would get
 * the wrong chord.
 */
// Assumes Obsidian runs on the same machine as the runner.
const MOD = process.platform === 'darwin' ? 4 : 2;

/** CDP's modifier bit for Shift. */
const SHIFT = 8;

/**
 * Press and release one key: Enter, Escape, Tab, Space, an arrow, or a letter a chord
 * needs. `mod` holds the app's Mod down with it, for a chord such as Mod+P, and
 * `shift` holds Shift, for Shift+Tab; without either the events are exactly the
 * bare key's. `text` is the character the key types: `'\r'` for an Enter that
 * presses a focused button, which the browser does only for a key carrying it.
 */
export async function press(ctx, name, { mod = false, shift = false, text } = {}) {
	const bare = KEYS[name];
	if (bare === undefined) throw new Error(`No key "${name}"; want one of ${Object.keys(KEYS).join(', ')}.`);
	const modifiers = (mod ? MOD : 0) | (shift ? SHIFT : 0);
	const key = modifiers === 0 ? bare : { ...bare, modifiers };
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key, ...(text === undefined ? {} : { text }) });
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
}

/**
 * What the runner says, once, about the owner's clipboard. Only text is kept: a
 * format-by-format save (`availableFormats` and `readBuffer`) does not work in
 * Electron on macOS, where `availableFormats` names MIME types that
 * `readBuffer` reads back as empty, and a combined `write` dropped an image and
 * rewrote HTML. So the honest promise is the text alone.
 */
export const CLIPBOARD_NOTE = 'Clipboard: only text is kept across a run; an image or rich text on it is lost.';

/**
 * Paste text into whatever has focus with a real Cmd+V, and put the owner's
 * clipboard text back straight after. The paste runs while the key event is
 * dispatched, so the clipboard can be restored as soon as the call returns.
 */
export async function paste(ctx, text) {
	await ctx.evaluate(`(() => {
		const { clipboard } = require('electron');
		window.__sheetsmithVaultCheckClipboard = clipboard.readText();
		clipboard.writeText(${JSON.stringify(text)});
	})()`);
	try {
		const v = { key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 4 };
		await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...v, commands: ['paste'] });
		await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...v });
	} finally {
		await ctx.evaluate(`(() => {
			require('electron').clipboard.writeText(window.__sheetsmithVaultCheckClipboard ?? '');
			delete window.__sheetsmithVaultCheckClipboard;
		})()`);
	}
}

/** The current value of a control. */
export const valueOf = (ctx, label, name) => ctx.evaluate(`${controlExpr(label, name)}?.value ?? null`);

/** The text of a component's live status region, where its announcements go. */
export const statusOf = (ctx, label) =>
	ctx.evaluate(`${componentExpr(label)}?.querySelector('[aria-live]')?.textContent ?? null`);

/** The accessible name of whatever has focus, or null. */
export const focusedName = (ctx) => ctx.evaluate("document.activeElement?.getAttribute('aria-label') ?? null");

/** Whether the focused element sits inside the component. */
export const focusIn = (ctx, label) =>
	ctx.evaluate(`${componentExpr(label)}?.contains(document.activeElement) ?? false`);

/** Every element's text in a component, for a check looking for a sentence. */
export const textsIn = (ctx, label, selector = '*') =>
	ctx.evaluate(
		`[...(${componentExpr(label)}?.querySelectorAll(${JSON.stringify(selector)}) ?? [])].map((el) => el.textContent)`,
	);

/** Run an expression with `component` bound to the labelled component. */
export const inComponent = (ctx, label, body) =>
	ctx.evaluate(`((component) => { ${body} })(${componentExpr(label)})`);

/** Run an expression with `root` bound to the opened sheet's root element. */
export const inSheet = (ctx, body) => ctx.evaluate(`((root) => { ${body} })(${ROOT})`);

/** The items of Obsidian's suggestion popup, or null when none is open. */
export const suggestions = (ctx) =>
	ctx.evaluate(`(() => {
		const open = [...document.querySelectorAll('.suggestion-container')].filter((el) => el.isShown());
		if (open.length === 0) return null;
		return open.flatMap((el) => [...el.querySelectorAll('.suggestion-item')].map((item) => item.textContent));
	})()`);

/** The bytes of a vault note on disk. */
export const noteBytes = (ctx, path) => readFileSync(join(ctx.vault, path));

/** The sha256 of a vault note on disk. */
export const noteHash = (ctx, path) => sha256(noteBytes(ctx, path));

/**
 * Wait until the note's bytes differ from `before`, and return them once they
 * are whole. Throws after `WRITE_BOUND_MS` with nothing written, or with the file
 * emptied and never filled, which is said as what it is.
 *
 * **The app empties a file before it writes it** (`fs.writeFile`), so a look in
 * between reads no bytes. On an idle machine that lasts a tenth of a
 * millisecond; with every core busy, one look in seven landed there, and a check
 * then failed on a file that was right. So an empty file is one on its way, and
 * what is there has to be there again at the next look.
 *
 * Two looks are a tenth of a second apart, so a wrong write put right after them,
 * or a second one, is not seen. Where a check says "those bytes and no others",
 * or counts, it asks `writtenOnce`.
 */
export async function waitForWrite(ctx, path, before, bound = WRITE_BOUND_MS) {
	let last = null;
	let empty = false;
	return until(
		() => {
			const now = noteBytes(ctx, path);
			empty = now.length === 0;
			if (now.length === 0 || now.equals(before)) {
				last = null;
				return null;
			}
			const whole = last !== null && now.equals(last);
			last = now;
			return whole ? now : null;
		},
		bound,
		() => (empty ? `${path} was emptied, and nothing was in it after ${bound / 1000}s.` : `Nothing was written to ${path} within ${bound / 1000}s.`),
	);
}

/**
 * Wait for a write, then wait out `SETTLE_MS`, and return the bytes where they
 * are still those of the first. Throws where the file was written again.
 */
export async function writtenOnce(ctx, path, before, { bound, after = SETTLE_MS } = {}) {
	const first = await waitForWrite(ctx, path, before, bound);
	await wait(after);
	expectBytes(noteBytes(ctx, path), first, `${path} was written again after the first time`);
	return first;
}

/**
 * Wait out `SETTLE_MS` and return the note's bytes, for "nothing was written":
 * a write that was coming has had its time.
 */
export async function settle(ctx, path) {
	await wait(SETTLE_MS);
	return noteBytes(ctx, path);
}

/**
 * Write `bytes` over the fixture file at `path` through the app, wait until the
 * disk holds them, then reopen the runner's sheet so it draws from what was
 * written. For a check that must read a fixture as built, not whatever the
 * vault's copy last held: a layout that is a bundled starter under a scratch
 * name, or a character somebody has since tried things on. The runner puts the
 * file back after the check.
 */
export async function installFixture(ctx, path, bytes) {
	const done = await ctx.evaluate(`(async () => {
		const file = app.vault.getFileByPath(${JSON.stringify(path)});
		if (file === null) return false;
		await app.vault.modify(file, ${JSON.stringify(bytes)});
		return true;
	})()`);
	if (!done) throw new Error(`${path} is not in the vault; rebuild the fixture from the check's header.`);
	await until(
		() => noteBytes(ctx, path).toString('utf8') === bytes,
		WRITE_BOUND_MS,
		`${path} did not come to hold the bytes the check installs.`,
	);
	await ctx.close();
	await ctx.open();
	await wait(500);
}

/** The left sidebar's size and whether it is collapsed, to put back later. */
export const paneState = (ctx) =>
	ctx.evaluate(`({ size: app.workspace.leftSplit.size, collapsed: app.workspace.leftSplit.collapsed })`);

/** Put the left sidebar back as `paneState` found it. */
export async function restorePane(ctx, state) {
	await ctx.evaluate(`(async () => {
		const split = app.workspace.leftSplit;
		split.setSize(${Number(state.size)});
		if (${state.collapsed === true} && !split.collapsed) split.collapse();
		if (${state.collapsed !== true} && split.collapsed) split.expand();
	})()`);
}

/** The page-side helper that sets the sidebar and measures a component, in one frame pair. */
const measureAt = (label) => `
	const split = app.workspace.leftSplit;
	const original = split.size;
	const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
	const widthOf = () => ${componentExpr(label)}.getBoundingClientRect().width;
	// Obsidian collapses a sidebar that leaves the main area too little room,
	// so a size past that point is unreachable rather than measurable: it is
	// reported as null and the sidebar is opened again at its old size.
	const at = async (size) => {
		split.setSize(size);
		await frames();
		if (split.collapsed) {
			split.setSize(original);
			split.expand();
			await frames();
			return null;
		}
		return widthOf();
	};`;

/**
 * Find the left sidebar sizes that put a component's width on either side of a
 * threshold: the narrowest reachable width at or above `atLeast`, and the widest
 * reachable width at or below `atMost`.
 *
 * Widening the sidebar narrows the main area, so a component's width falls as
 * the sidebar's size rises. The search walks the size up in steps until the
 * width falls below each bound, then bisects the step to the pixel. Resolves to
 * `{ over: { size, width }, under: { size, width } }`, or throws a sentence
 * naming the bound that could not be reached in this window.
 */
export async function findPaneSizes(ctx, label, { atLeast, atMost }) {
	const found = await ctx.evaluate(`(async () => {
		${measureAt(label)}
		const STEP = 64;
		// The last size whose width still passes \`keep\`, by stepping then bisecting.
		const last = async (from, keep) => {
			let good = from;
			let bad = null;
			for (let size = from + STEP; size < 4000; size += STEP) {
				const width = await at(size);
				if (width === null || !keep(width)) { bad = size; break; }
				good = size;
			}
			if (bad === null) return good;
			while (bad - good > 1) {
				const mid = Math.floor((good + bad) / 2);
				const width = await at(mid);
				if (width !== null && keep(width)) good = mid; else bad = mid;
			}
			return good;
		};
		const start = 0;
		const first = await at(start);
		if (first === null || first < ${Number(atLeast)}) {
			split.setSize(original);
			return { error: 'At the narrowest sidebar the component is ' + first + 'px, under ${Number(atLeast)}px.' };
		}
		const overSize = await last(start, (width) => width >= ${Number(atLeast)});
		const overWidth = await at(overSize);
		const underSize = (await last(overSize, (width) => width > ${Number(atMost)})) + 1;
		const underWidth = await at(underSize);
		split.setSize(original);
		await frames();
		if (underWidth === null || underWidth > ${Number(atMost)}) {
			return { error: 'No sidebar size this window allows puts the component at ${Number(atMost)}px or under.' };
		}
		return { over: { size: overSize, width: overWidth }, under: { size: underSize, width: underWidth } };
	})()`);
	if (found.error) throw new Error(found.error);
	return found;
}

/**
 * Set the left sidebar to a size and return the component's width there, after
 * two frames so the plugin's own `ResizeObserver` passes have run.
 */
export async function setPaneSize(ctx, label, size) {
	return ctx.evaluate(`(async () => {
		${measureAt(label)}
		const width = await at(${Number(size)});
		await new Promise((resolve) => setTimeout(resolve, 150));
		await frames();
		return width;
	})()`);
}

/**
 * Size the window by emulation so a box on the sheet measures `target` px wide,
 * and return the width it measures at the end. `widthExpr` is a page
 * expression yielding that box's width, since checks size different boxes: the
 * view's content box, which the phone query reads, or the sheet's top grid.
 *
 * **The sheet is the target, not the window**: the sidebars beside the sheet
 * are fixed widths, so each pass moves the window by what the box is still off,
 * and a pass that lands within `slack` ends it. More than one pass because the
 * first reading is taken at the window as it was. The caller clears the
 * emulation in a `finally` (`Emulation.clearDeviceMetricsOverride`).
 *
 * Two older checks still spell their own one-pass copy (`docs/BACKLOG.md`).
 */
export async function sizeSheet(ctx, target, widthExpr, { from = 1600, height = 1000, passes = 3, slack = 2 } = {}) {
	const measure = async () => Math.round(Number(await ctx.evaluate(widthExpr)) || 0);
	let width = from;
	const emulate = () => ctx.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
	await emulate();
	for (let pass = 0; pass < passes; pass++) {
		await wait(500);
		const measured = await measure();
		if (Math.abs(measured - target) <= slack) return measured;
		width += target - measured;
		await emulate();
	}
	await wait(500);
	return measure();
}

/** What a failed picture is called, by the file it was for. */
const toBePictured = (file) => `What is to be pictured in ${file.split('/').at(-1)}`;

/**
 * Photograph one component: `Page.captureScreenshot` clipped to its rect, after
 * scrolling it into view, written as a PNG to `file`.
 *
 * A capture through the protocol renders a fresh frame. `dev:screenshot`
 * returned a stale one while another app was in front, which is why this never
 * uses it (`docs/features/vault-check.md`, Pilot results).
 */
export async function screenshot(ctx, label, file) {
	const shot = await screenshotElement(ctx, componentExpr(label), file, { scroll: true });
	if (shot === null) throw new Error(`No component labelled "${label}" to photograph.`);
	return shot;
}

/**
 * Photograph a marked frame whole, with what hangs off it, clear of the app's
 * chrome. `elementExpr` is the frame; `parts` are expressions for what must be
 * in the shot too (its tag, every record), each named for the result.
 *
 * - **Scrolled into the real scroller's visible area**: the nearest ancestor
 *   that scrolls is moved so the union's top sits `margin` below its visible
 *   top. `scrollIntoView` centred it in the pane, which still put a tall
 *   frame's foot under the status bar.
 * - **The status bar is hidden for the capture and put back**, in a `finally`,
 *   since it floats over the pane's foot whatever is scrolled.
 * - **Clipped to the union expanded by `margin`**, inside the window. A frame with
 *   nothing to see fails, saying where it was (`pictured.mjs`).
 *
 * Returns the file and, per part, whether its rect lies inside the clip and
 * is not cut off by a box that clips it (a placed box scrolls its records), so
 * the check can assert the shot shows what it is named for. Measured before
 * the capture.
 */
export async function frameShot(ctx, elementExpr, file, parts = {}, { margin = 12 } = {}) {
	const names = Object.keys(parts);
	const frame = await ctx.evaluate(`(() => {
		const el = ${elementExpr};
		if (!el) return null;
		const parts = [${names.map((name) => parts[name]).join(', ')}];
		const all = [el, ...parts.filter(Boolean)];
		const union = () => {
			const rects = all.map((one) => one.getBoundingClientRect());
			return {
				top: Math.min(...rects.map((r) => r.top)),
				left: Math.min(...rects.map((r) => r.left)),
				bottom: Math.max(...rects.map((r) => r.bottom)),
				right: Math.max(...rects.map((r) => r.right)),
			};
		};
		let scroller = null;
		for (let at = el.parentElement; at && scroller === null; at = at.parentElement) {
			if (/(auto|scroll)/.test(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight + 1) scroller = at;
		}
		if (scroller !== null) {
			const visibleTop = scroller.getBoundingClientRect().top + scroller.clientTop;
			scroller.scrollTop += union().top - (visibleTop + ${margin});
		}
		const bar = document.querySelector('.status-bar');
		if (bar) {
			window.__sheetsmithStatusBar = bar.style.getPropertyValue('visibility');
			bar.style.setProperty('visibility', 'hidden');
		}
		const u = union();
		const x = Math.max(0, u.left - ${margin});
		const y = Math.max(0, u.top - ${margin});
		const clip = { x, y, width: Math.min(innerWidth, u.right + ${margin}) - x, height: Math.min(innerHeight, u.bottom + ${margin}) - y, scale: 1 };
		// Inside the clip, and not cut off by a box between it and the frame's cell.
		const shown = (one) => {
			if (!one) return false;
			const r = one.getBoundingClientRect();
			if (r.top < clip.y - 0.5 || r.left < clip.x - 0.5 || r.bottom > clip.y + clip.height + 0.5 || r.right > clip.x + clip.width + 0.5) return false;
			for (let at = one.parentElement; at && at !== document.body; at = at.parentElement) {
				if (getComputedStyle(at).overflowY === 'visible' && getComputedStyle(at).overflowX === 'visible') continue;
				const box = at.getBoundingClientRect();
				if (r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5) return false;
				if (at === scroller) break;
			}
			return true;
		};
		return { clip, inside: parts.map(shown), nothing: (${unseen})(el, clip) };
	})()`);
	if (frame === null) return null;
	try {
		if (frame.nothing !== null) throw nothingToPicture(toBePictured(file), frame.nothing);
		await wait(150);
		const { data } = await ctx.send('Page.captureScreenshot', { format: 'png', clip: frame.clip });
		writeFileSync(file, Buffer.from(data, 'base64'));
	} finally {
		await ctx.evaluate(`(() => {
			const bar = document.querySelector('.status-bar');
			if (bar) {
				const was = window.__sheetsmithStatusBar ?? '';
				if (was === '') bar.style.removeProperty('visibility');
				else bar.style.setProperty('visibility', was);
			}
			delete window.__sheetsmithStatusBar;
			return true;
		})()`);
	}
	return { file, clip: frame.clip, inside: Object.fromEntries(names.map((name, at) => [name, frame.inside[at]])) };
}

/**
 * Photograph whatever element `elementExpr` yields, clipped to its rect, as a
 * PNG at `file`; null where the expression yields nothing. For what is not a
 * component on the runner's sheet: a modal, which the app draws over the
 * workspace and which `screenshot`'s label lookup cannot find. `scroll` centres
 * it first, which a component wants and a modal, fixed over the window, does
 * not. **One with no size, or none of it inside the window, fails** and says where it
 * was (`pictured.mjs`). **It is pictured once it is at rest** (`at-rest.mjs`), with whatever is over the
 * page: a clip read while a window slides in holds its top edge alone. `pad` widens the clip by that many pixels each side, for what hangs off
 * the element's box: a form's tag straddling a card's bottom edge.
 *
 * `whole` captures the whole viewport and crops it here (`png-crop.mjs`), for a
 * state under the pointer: a clipped capture moves the hover off the element
 * before it paints, so a hovered row with no transition was photographed at
 * rest, while a whole capture leaves it hovered (measured in the app).
 */
export async function screenshotElement(ctx, elementExpr, file, { scroll = false, pad = 0, whole = false } = {}) {
	const clip = await ctx.evaluate(`(async () => {
		if (!(${elementExpr})) return null;
		// Centred rather than nearest: at the pane's bottom edge the status bar
		// sits over the component and would be photographed with it.
		if (${scroll}) (${elementExpr}).scrollIntoView({ block: 'center' });
		const rest = await ${restExpr(elementExpr)};
		if (rest.moving !== null) return { rest };
		const el = ${elementExpr};
		const r = el.getBoundingClientRect();
		const x = Math.max(0, r.x - ${pad});
		const y = Math.max(0, r.y - ${pad});
		const right = Math.min(innerWidth, r.right + ${pad});
		const bottom = Math.min(innerHeight, r.bottom + ${pad});
		const clip = { x, y, width: right - x, height: bottom - y, scale: 1, ratio: devicePixelRatio };
		const nothing = (${unseen})(el, clip);
		return nothing === null ? clip : { nothing };
	})()`);
	if (clip === null) return null;
	if (clip.rest !== undefined) throw notAtRest(toBePictured(file), clip.rest);
	if (clip.nothing !== undefined) throw nothingToPicture(toBePictured(file), clip.nothing);
	const { ratio, ...rect } = clip;
	if (!whole) {
		const { data } = await ctx.send('Page.captureScreenshot', { format: 'png', clip: rect });
		writeFileSync(file, Buffer.from(data, 'base64'));
		return file;
	}
	const { data } = await ctx.send('Page.captureScreenshot', { format: 'png' });
	const scaled = { x: rect.x * ratio, y: rect.y * ratio, width: rect.width * ratio, height: rect.height * ratio };
	writeFileSync(file, cropPng(Buffer.from(data, 'base64'), scaled));
	return file;
}

/** How long the app may take to come back from a reload into or out of mobile emulation. */
export const RELOAD_BOUND_MS = 45000;

/** How long the page has to answer before it loads again. */
const ANSWERED_MS = 50;

/** The plugin, as a page expression. */
export const PLUGIN = 'app.plugins.plugins.sheetsmith';

/** Load the plugin again, and wait until it has, so that it reads what the device keeps afresh. */
export async function reloadPlugin(ctx) {
	await ctx.command('plugin:reload', { id: 'sheetsmith' });
	await until(() => ctx.evaluate(`${PLUGIN}?._loaded === true`), RELOAD_BOUND_MS, 'The plugin did not load again after a reload.');
	await ctx.drawing?.require();
	await wait(1000);
}

/**
 * Run an expression that loads the app afresh, and wait until it answers again:
 * `{ took }` in ms, or `{ last }`, what it last said, where it did not in time.
 * The run is told, through `ctx.reloaded`, which keeps the page drawing out of view.
 *
 * **The page answers first and loads again a moment later.** The answer goes out through
 * that same page, so one asked for in the call itself could be lost with it.
 *
 * While it loads, the CLI's `dev:cdp` is not registered, so every call fails with
 * *Command "dev:cdp" not found*. A marker on `window` tells the reload from the
 * moment before it: the wait ends once `dev:cdp` answers, the marker is gone, the
 * workspace's layout is ready and Sheetsmith is loaded.
 */
async function loadedAgain(ctx, ask) {
	await ctx.evaluate(`(() => { window.__sheetsmithBeforeReload = true; setTimeout(() => { ${ask}; }, ${ANSWERED_MS}); return true; })()`);
	const started = Date.now();
	let last = 'no answer yet';
	let took = null;
	while (took === null && Date.now() - started < RELOAD_BOUND_MS) {
		await wait(500);
		try {
			const state = await ctx.evaluate(`({
				reloaded: window.__sheetsmithBeforeReload === undefined,
				ready: app.workspace?.layoutReady === true && app.plugins?.plugins?.sheetsmith !== undefined,
				mobile: app.isMobile === true,
			})`);
			last = JSON.stringify(state);
			if (state.reloaded && state.ready) took = Date.now() - started;
		} catch (thrown) {
			last = thrown.message;
		}
	}
	if (took === null) return { last };
	await ctx.reloaded?.();
	return { took };
}

/** Restart the app by its own command, once it has had time to save which tabs are open. */
export async function restartApp(ctx) {
	await wait(3000);
	const { took, last } = await loadedAgain(ctx, "app.commands.executeCommandById('app:reload')");
	if (took === undefined) throw new Error(`The app did not answer again within ${RELOAD_BOUND_MS / 1000}s of a restart (last: ${last}).`);
	ctx.log(`restarted: the app answered again after ${took}ms`);
}

/**
 * Switch the app's mobile emulation and wait until it answers again. Shared by
 * the compare check's phone step and the snapshot view's 380 shot, which an
 * owner ruling holds to the app's own emulation (2026-12-10).
 *
 * **`app.emulateMobile` reloads the app.** Should it ever switch without
 * reloading, the wait still ends at the bound if the app is already in the
 * wanted mode, and says so; otherwise it fails with what it last saw.
 */
export async function setMobileEmulation(ctx, on) {
	const { took, last } = await loadedAgain(ctx, `app.emulateMobile(${on})`);
	if (took !== undefined) {
		ctx.log(`mobile emulation ${on ? 'on' : 'off'}: the app answered again after ${took}ms`);
		return;
	}
	const settled = await ctx
		.evaluate(`app.workspace?.layoutReady === true && app.plugins?.plugins?.sheetsmith !== undefined && app.isMobile === ${on}`)
		.catch(() => false);
	if (settled) {
		ctx.log(`mobile emulation ${on ? 'on' : 'off'}: no reload seen in ${RELOAD_BOUND_MS}ms, and the app is in the wanted mode`);
		return;
	}
	throw new Error(
		`Switching mobile emulation ${on ? 'on' : 'off'}: the app did not answer dev:cdp with Sheetsmith loaded within ${RELOAD_BOUND_MS / 1000}s (last: ${last}).`,
	);
}

/** How long a modal may take to go once it is told to. */
const MODAL_BOUND_MS = 1500;

/**
 * **Leave nothing of a check on the screen for the next one**: no emulated
 * phone or touch, and no modal, which would cover every control behind it.
 * `mobile` is the mode the app was in when the run started. The runner calls it
 * after a check that failed and at the end of the run, so no check needs a way
 * out for each line that can throw.
 *
 * It waits for the app to answer first, since a check can fail in the middle of
 * a reload. A modal is closed with Escape, twice where the first went to a menu
 * or a suggestion list over it, and by its own close button if that fails.
 */
export async function clearStage(ctx, { mobile }) {
	const app = await until(
		() => ctx.evaluate('({ mobile: app.isMobile === true })').catch(() => null),
		RELOAD_BOUND_MS,
		'The app did not answer.',
	);
	await ctx.send('Emulation.setTouchEmulationEnabled', { enabled: false });
	await ctx.send('Emulation.clearDeviceMetricsOverride', {});
	if (app.mobile !== mobile) await setMobileEmulation(ctx, mobile);

	const MODALS = "document.querySelectorAll('.modal-container')";
	const count = () => ctx.evaluate(`${MODALS}.length`);
	const close = () => clickAt(ctx, `[...${MODALS}].at(-1)?.querySelector('.modal-close-button')`, 'close button of the open modal');
	const escape = () => press(ctx, 'Escape');
	for (let open = await count(); open > 0; open = await count()) {
		let gone = false;
		for (const attempt of [escape, escape, close]) {
			await attempt();
			gone = await until(async () => (await count()) < open, MODAL_BOUND_MS, 'still open').catch(() => false);
			if (gone) break;
		}
		if (!gone) throw new Error('A modal the check left open did not close.');
	}
}
