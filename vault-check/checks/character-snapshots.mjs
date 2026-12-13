/*
 * Character snapshots, checked in the real app
 * (`docs/features/character-snapshots.md` § Acceptance criteria, Vault check).
 *
 * **The runner opens the character, as a sheet**; each check opens a snapshot
 * in a tab of its own through the app's `open`, which the plugin's auto-open
 * lands in the snapshot view, and closes it again. Every press is a real one
 * (`Input.dispatchMouseEvent`, `Input.insertText`), read back from the app's
 * DOM or from the file on disk, but for **More options**, which macOS draws as
 * a native menu (`paneMenu` says how that door is driven instead). The modal is
 * photographed, with two rows, in the light and the dark theme, by the
 * header-action check through `ctx.shotOf`, since `ctx.shot` finds only a
 * component on the runner's own sheet: those are the evidence for how the
 * window looks, and the harness's are a development aid.
 *
 * **What a run creates, and how it goes.** Every take is undone before the
 * next check starts, since the runner puts the vault back after each one, so
 * no check leans on another's snapshot. *Level 4 again*, from the `history`
 * header action, is taken by the header-action check and again by the
 * Delete snapshot check, which deletes it through its own view's **Delete
 * snapshot**; *Chapter 12*, from **More options → Snapshots**, is deleted from
 * its row in the modal. Both deletions are the app's own, which on this vault's default
 * (**Deleted files → Move to system trash**) leave the vault. Each snapshot and
 * the `.trash/` copy a vault set to **Move to Obsidian trash** would keep are
 * declared in `created`, so the runner deletes them by exact path before
 * verifying, and anything else added is still a failure. The
 * rename check renames the character and back through `fileManager.renameFile`,
 * the call the file explorer's rename makes; its renamed path is declared too,
 * for a run interrupted between the two.
 *
 * The fixture, so a clone can rebuild it:
 *
 * - `Sheetsmith layouts/Snapshot variations.sheetsmith`: a Card `level`
 *   labelled *Level*, a Card `con` labelled *Constitution*, a Pool `hp`
 *   labelled *Hit points* whose max is `level * 6 + con`, `level` promoted to
 *   the property `level`, and a Tab set *Pages* with two tabs: a Group *Gear*
 *   holding a Rich text *Notes*, and a Record set *Features* (recordName
 *   *Feature*, one `Uses` number field whose ceiling the record holds).
 * - `Sunblade.md` at the vault root: any note. Already in the vault; the spec
 *   named `Items/Sunblade.md`, and a second Sunblade would make every other
 *   fixture's `[[Sunblade]]` ambiguous.
 * - `Characters/Corwin.md`: `sheet-layout: Snapshot variations` and
 *   `level: 4` in its frontmatter (the promoted field, so opening it writes
 *   nothing), Level 4, Constitution 2, Hit points `current: 20`, two feature
 *   records (*Second wind* `Uses: 1 / 1`, *Action surge* `Uses: 0 / 1`), and
 *   Notes holding `[[Sunblade]]` and `[[../Sunblade|relative]]`. The relative
 *   one resolves from `Characters/` whatever the link format, and names nothing
 *   from `Sheetsmith snapshots/Corwin/`, so it is the one the take respells.
 * - `Sheetsmith snapshots/Corwin/Corwin - Level 3.md`: the same character
 *   at Level 3 and Hit points 17, taken 2026-11-02T19:30, whose frozen layout
 *   holds the max as `level * 5 + con`: its max reads 17, where the live
 *   formula would give 20.
 * - `Sheetsmith snapshots/Corwin/Corwin - Level 4.md`: the character as
 *   it is, under the current layout, taken 2026-11-30T20:15: max 26.
 * - `Party.base`, already in the vault, filtering `file.inFolder("Characters")`.
 *   Read, never changed.
 *
 * Both snapshots hold their Notes as the take writes them on shortest links,
 * `[[../Sunblade|relative]]` respelled `[[Sunblade|relative]]`.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { noteBytes, setMobileEmulation, settle, until, wait, WRITE_BOUND_MS } from '../drive.mjs';

/** The note the runner opens, as a vault path. */
/** The character's name, so the window reads *Snapshots / Corwin*. */
const NAME = 'Corwin';
export const note = `Characters/${NAME}.md`;

const LAYOUT = 'Sheetsmith layouts/Snapshot variations.sheetsmith';
const FOLDER = `Sheetsmith snapshots/${NAME}`;
const LEVEL_3 = `${FOLDER}/${NAME} - Level 3.md`;
const LEVEL_4 = `${FOLDER}/${NAME} - Level 4.md`;
const TAKEN_LABEL = 'Level 4 again';
const TAKEN = `${FOLDER}/${NAME} - ${TAKEN_LABEL}.md`;
const CHAPTER_LABEL = 'Chapter 12';
const CHAPTER = `${FOLDER}/${NAME} - ${CHAPTER_LABEL}.md`;
const RENAMED = `Characters/${NAME} renamed.md`;
const BASE = 'Party.base';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, LAYOUT, LEVEL_3, LEVEL_4, BASE];

/**
 * The paths these checks may create, which the runner deletes by exact path
 * before it verifies: the two snapshots the takes write, where a vault on
 * Obsidian's own trash would keep each once deleted, and the character's
 * renamed path.
 */
export const created = [
	TAKEN,
	`.trash/${NAME} - ${TAKEN_LABEL}.md`,
	CHAPTER,
	`.trash/${NAME} - ${CHAPTER_LABEL}.md`,
	RENAMED,
];

/** The sentence a blocked press says, written at its site in `view/snapshot-view.ts`. */
const READ_ONLY_SENTENCE = 'This is a snapshot, so nothing on it changes.';

/** Where the checks keep the leaves they opened, beside the runner's own handle. */
const HANDLE = 'window.__sheetsmithSnapshotCheck';
/** The runner's own sheet leaf (`drive.mjs`). */
const SHEET = 'window.__sheetsmithVaultCheck.leaf';

/** How long a view may take to open and draw. */
const OPEN_BOUND_MS = 10000;

/**
 * A real left click at the centre of the element an expression yields.
 *
 * **Pressed only once it has stopped moving, and only where it is the
 * element on top.** A modal scales in and a notice slides in, so a rect read
 * mid-animation puts the press beside its target; and a press on a modal's
 * backdrop closes that modal, which reads afterwards as a door that never
 * opened. Two reads 50ms apart must agree, and the point must hit the
 * element or something inside it; what covers it otherwise is the diagnosis.
 */
async function clickAt(ctx, elementExpr, what) {
	let rect = null;
	try {
		rect = await until(
			() =>
				ctx.evaluate(`new Promise((resolve) => {
					const el = ${elementExpr};
					if (!el) return resolve({ missing: true });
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
						resolve({ x, y });
					}, 50);
				})`).then((seen) => {
					// Every notice put away is said, with what was being pressed;
					// the runner's own lines say which check it was.
					if (seen?.removed !== undefined) ctx.log(`notice removed over ${what}: ${JSON.stringify(seen.removed)}`);
					return seen === null || seen.covered ? ((rect = seen), null) : seen;
				}),
			OPEN_BOUND_MS,
			'',
		);
	} catch {
		if (rect?.covered) throw new Error(`${what} is covered by ${rect.covered} for ${OPEN_BOUND_MS}ms.`);
		if (await ctx.evaluate('document.hidden')) throw new Error(`${what} did not settle: the Obsidian window is hidden, so nothing draws.`);
		throw new Error(`${what} did not settle.`);
	}
	if (rect.missing) throw new Error(`No ${what}.`);
	const { x, y } = rect;
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
	await ctx.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}

/** Press Enter, as the keyboard does. */
async function enter(ctx) {
	const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key });
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
}

/**
 * Select the entry titled `title` from a leaf's **More options**: the door a
 * phone has, since a header action may not fit there.
 *
 * **Through the view's own `onPaneMenu`, never a click on the button.** On
 * macOS the app's default (`nativeMenus`, unset) draws that menu as an OS menu,
 * which has no DOM to find an entry in: measured in 1.15.1, the button gains
 * `has-active-menu` and the document holds no `.menu-item` at all. So the
 * menu is built the way the button builds it, into a recorder that keeps each
 * item's title and click, and the matching item's click is the one the entry
 * would have run. What this gives up is the press on the button itself, which
 * is the app's and not the plugin's.
 */
async function paneMenu(ctx, leafExpr, title) {
	await ctx.evaluate(`app.workspace.setActiveLeaf(${leafExpr}, { focus: true })`);
	const titles = await ctx.evaluate(`(() => {
		const items = [];
		// A callable proxy answers every builder call with itself, so whatever the
		// app's base menu and the plugin's entries chain, the recorder keeps up.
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
			const item = { title: null, click: null };
			items.push(item);
			args[0](chain((call, given) => {
				if (call === 'setTitle') item.title = typeof given[0] === 'string' ? given[0] : given[0]?.textContent ?? null;
				if (call === 'onClick') item.click = given[0];
			}));
		});
		${leafExpr}.view.onPaneMenu(menu, 'more-options');
		const found = items.find((item) => item.title === ${JSON.stringify(title)});
		if (!found) return items.map((item) => item.title);
		found.click(new MouseEvent('click'));
		return null;
	})()`);
	if (titles !== null) throw new Error(`More options offered no ${title}: ${JSON.stringify(titles)}.`);
}

/**
 * Double-click the centre of the element `expr` yields, as the mouse does.
 *
 * **Why a double-click and not an arrow.** Measured in the app: Chromium moves
 * no caret and extends no selection in a `readonly` text input by arrow key,
 * Shift or not, even on a bare field outside the plugin, so a check of the
 * caret would test Chromium. A double-click is what selects such a field.
 */
async function doubleClick(ctx, expr) {
	const { x, y } = await ctx.evaluate(`(() => { const b = (${expr}).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
	for (const [type, clickCount] of [['mousePressed', 1], ['mouseReleased', 1], ['mousePressed', 2], ['mouseReleased', 2]]) {
		await ctx.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount });
	}
}

/**
 * Copy whatever has focus with a real Cmd+C and return what reached the
 * clipboard, putting the owner's clipboard text back straight after, as
 * `paste` does. A sentinel goes on first, so a copy that did nothing reads as
 * the sentinel and not as whatever was there.
 */
async function copied(ctx) {
	await ctx.evaluate(`(() => {
		const { clipboard } = require('electron');
		window.__sheetsmithVaultCheckClipboard = clipboard.readText();
		clipboard.writeText('sheetsmith vault-check sentinel');
		return true;
	})()`);
	try {
		const c = { key: 'c', code: 'KeyC', windowsVirtualKeyCode: 67, modifiers: 4 };
		await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...c, commands: ['copy'] });
		await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...c });
		return await ctx.evaluate(`require('electron').clipboard.readText()`);
	} finally {
		await ctx.evaluate(`(() => {
			require('electron').clipboard.writeText(window.__sheetsmithVaultCheckClipboard ?? '');
			delete window.__sheetsmithVaultCheckClipboard;
			return true;
		})()`);
	}
}

/** Press Escape, as the keyboard does. */
async function escape(ctx) {
	const key = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 };
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key });
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
}

/** Open a vault file in a new tab, and wait until it is a snapshot view that has drawn. */
async function openSnapshot(ctx, path) {
	await ctx.command('open', { path, newtab: true });
	await until(
		() =>
			ctx.evaluate(`(() => {
				const leaf = app.workspace.getMostRecentLeaf();
				if (leaf?.view?.file?.path !== ${JSON.stringify(path)}) return null;
				if (leaf.view.getViewType() !== 'sheetsmith-snapshot') return null;
				if (leaf.view.contentEl.querySelector('.sheetsmith-snapshot-banner') === null) return null;
				${HANDLE} = { leaf };
				return true;
			})()`),
		OPEN_BOUND_MS,
		`${path} did not open in the snapshot view.`,
	);
}

/**
 * Take back the snapshot leaf a reload of the app restored, under a new id and
 * with the window's handle gone, rather than open a second beside it; open one
 * where none was restored. For mobile emulation, which reloads the app.
 */
async function adoptSnapshot(ctx, path) {
	const adopted = await ctx.evaluate(`(async () => {
		let found = null;
		app.workspace.iterateAllLeaves((leaf) => {
			const state = leaf.getViewState();
			if (found === null && state?.type === 'sheetsmith-snapshot' && state?.state?.file === ${JSON.stringify(path)}) found = leaf;
		});
		if (found === null) return false;
		await found.loadIfDeferred?.();
		app.workspace.setActiveLeaf(found, { focus: true });
		${HANDLE} = { leaf: found };
		return true;
	})()`);
	if (!adopted) {
		await openSnapshot(ctx, path);
		return;
	}
	await until(
		() => ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-snapshot-banner') !== null`),
		OPEN_BOUND_MS,
		`The restored ${path} did not draw its banner.`,
	);
}

/** Close the leaf `openSnapshot` opened, if it is still open. */
const closeSnapshot = (ctx) =>
	ctx.evaluate(`(() => {
		${HANDLE}?.leaf?.detach();
		delete ${HANDLE};
		return true;
	})()`);

/** An expression yielding the snapshot leaf's root. */
const ROOT = `${HANDLE}.leaf.view.contentEl`;

/** What the snapshot's banner says, and its live region. */
const banner = (ctx) =>
	ctx.evaluate(`(() => {
		const root = ${ROOT};
		return {
			label: root.querySelector('.sheetsmith-snapshot-label')?.textContent ?? null,
			chip: root.querySelector('.sheetsmith-snapshot-chip-words')?.textContent ?? null,
			meta: root.querySelector('.sheetsmith-snapshot-meta')?.textContent ?? null,
			live: root.querySelector('.sheetsmith-snapshot-banner [aria-live]')?.textContent ?? null,
		};
	})()`);

/**
 * Run `each(theme)` under the light theme and then the dark one, by the body's
 * class, which writes nothing, and put the theme back (as `shootModal` does).
 */
async function withThemes(ctx, each) {
	const was = await ctx.evaluate(`document.body.hasClass('theme-dark') ? 'theme-dark' : 'theme-light'`);
	try {
		for (const theme of ['light', 'dark']) {
			await ctx.evaluate(`(() => { document.body.removeClass('theme-light', 'theme-dark'); document.body.addClass('theme-${theme}'); return true; })()`);
			await wait(300);
			await each(theme);
		}
	} finally {
		await ctx.evaluate(`(() => { document.body.removeClass('theme-light', 'theme-dark'); document.body.addClass(${JSON.stringify(was)}); return true; })()`);
	}
}

/** The Hit points pool's ceiling as drawn. */
const drawnMax = (ctx) => ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-pool-max')?.textContent ?? null`);

/** The open snapshots modal, as an expression. */
const MODAL = `document.querySelector('.sheetsmith-snapshots-modal')`;

/** The labels of the open snapshots modal's rows, or null where none is open. */
const listed = (ctx) =>
	ctx.evaluate(`(() => {
		const modal = ${MODAL};
		if (modal === null) return null;
		return [...modal.querySelectorAll('.sheetsmith-snapshots-row-label')].map((el) => el.textContent);
	})()`);

/** An expression yielding the open modal's row labelled `label`. */
const rowOf = (label) =>
	`[...${MODAL}.querySelectorAll('.sheetsmith-snapshots-row')].find((row) => row.querySelector('.sheetsmith-snapshots-row-label')?.textContent === ${JSON.stringify(label)})`;

/**
 * Open the snapshots modal on the runner's sheet and wait for `want` rows:
 * through the `history` header action where `door` is `'action'`, through
 * **More options → Snapshots** where it is `'menu'`.
 */
/**
 * Wait until the app agrees with the disk about every path a check may create:
 * one the runner removed between checks is gone from the vault and from the
 * metadata cache, and one on disk is in the vault. The runner deletes on disk,
 * and the app's watcher reports it about 100ms later; a list opened in between
 * is built with the stale file in it (measured: run 6, check 7 listed three).
 */
async function vaultAgrees(ctx) {
	const want = created.map((path) => [path, existsSync(join(ctx.vault, path))]);
	let last = [];
	try {
		await until(
			async () => {
				last = await ctx.evaluate(`${JSON.stringify(want)}.filter(([path, present]) => {
					const held = app.vault.getAbstractFileByPath(path) !== null;
					const cached = app.metadataCache.getCache(path) != null;
					return present ? !held : held || cached;
				}).map(([path]) => path)`);
				return last.length === 0;
			},
			WRITE_BOUND_MS,
			'',
		);
	} catch {
		throw new Error(`The app still disagrees with the disk about ${JSON.stringify(last)} after ${WRITE_BOUND_MS}ms.`);
	}
}

async function openModal(ctx, want, door = 'action') {
	await vaultAgrees(ctx);
	if (door === 'menu') {
		await paneMenu(ctx, SHEET, 'Snapshots');
	} else {
		await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
		await clickAt(
			ctx,
			`${SHEET}.view.containerEl.querySelector('.view-header .view-action[aria-label="Snapshots"]')`,
			'the Snapshots header action',
		);
	}
	let last = null;
	try {
		return await until(
			async () => {
				last = await listed(ctx);
				return last !== null && last.length === want ? last : null;
			},
			OPEN_BOUND_MS,
			'',
		);
	} catch {
		// What it did list, or that it never opened, is the diagnosis.
		const seen = last === null ? 'no modal open' : `it listed ${JSON.stringify(last)}`;
		throw new Error(`The snapshots modal did not list ${want}: ${seen}.`);
	}
}

/**
 * Take a snapshot labelled `label` through the modal on the runner's sheet:
 * open it through `door`, select **New snapshot**, type the label and press
 * Enter. Returns the notice's **Open** link.
 */
async function takeThroughModal(ctx, label, want, door = 'action') {
	await openModal(ctx, want, door);
	await typeLabel(ctx, label);
	await enter(ctx);
	return tookNotice(ctx, label);
}

/** How many modals the app has open, the snapshots modal or any over it. */
const openModals = (ctx) => ctx.evaluate(`document.querySelectorAll('.modal-container').length`);

/**
 * Close the modal with Escape, as a reader does: the modal's own scope answers
 * it. One press per modal still open, so a confirmation left over the list is
 * closed first and the list after it; what stays open is the diagnosis.
 */
async function closeModal(ctx) {
	for (let press = 0; press < 3 && (await openModals(ctx)) > 0; press++) {
		await escape(ctx);
		await wait(300);
	}
	const left = await ctx.evaluate(`[...document.querySelectorAll('.modal-container')].map((el) => el.querySelector('.modal')?.className ?? el.className)`);
	if (left.length > 0) {
		const focus = await ctx.evaluate(`(() => { const el = document.activeElement; return el ? el.tagName.toLowerCase() + '.' + String(el.className) : null; })()`);
		throw new Error(`Escape left ${JSON.stringify(left)} open, focus on ${focus}.`);
	}
}

/**
 * Run `body`, then `after`, without letting a failure in `after` hide the one
 * in `body`: the first failure is the diagnosis, the second is appended.
 */
async function thenAlways(body, after) {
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

/**
 * Photograph the open modal in both themes, `modal-light` and `modal-dark`, and
 * leave the theme as the owner set it.
 *
 * **By the body's theme class, never the appearance setting.** The app's
 * palette keys on `theme-light` and `theme-dark` on `body`, so swapping the
 * class repaints the window and writes nothing; `vault.setConfig('theme', …)`
 * would rewrite `.obsidian/appearance.json`, which is the owner's and part of
 * what the restore checks. The class the window had is put back in `finally`,
 * whatever failed.
 */
async function shootModal(ctx) {
	const was = await ctx.evaluate(`document.body.hasClass('theme-dark') ? 'theme-dark' : 'theme-light'`);
	try {
		for (const theme of ['light', 'dark']) {
			await ctx.evaluate(`(() => { document.body.removeClass('theme-light', 'theme-dark'); document.body.addClass('theme-${theme}'); return true; })()`);
			await wait(300);
			const file = await ctx.shotOf(MODAL, `modal-${theme}`);
			if (file === null) throw new Error(`No snapshots modal to photograph in the ${theme} theme.`);
			ctx.log(`shot ${file}`);
			// What a dimmed row would differ in, read for each row as drawn.
			const rows = await ctx.evaluate(`[...${MODAL}.querySelectorAll('.sheetsmith-snapshots-row')].map((row) => {
				const label = row.querySelector('.sheetsmith-snapshots-row-label');
				const open = row.querySelector('.sheetsmith-snapshots-open');
				return label.textContent + ': colour ' + getComputedStyle(label).color + ', opacity ' + getComputedStyle(row).opacity + '/' + getComputedStyle(open).opacity + ', fill ' + getComputedStyle(open).backgroundColor + ', height ' + open.getBoundingClientRect().height;
			})`);
			for (const row of rows) ctx.log(`${theme} ${row}`);
		}
	} finally {
		await ctx.evaluate(`(() => { document.body.removeClass('theme-light', 'theme-dark'); document.body.addClass(${JSON.stringify(was)}); return true; })()`);
	}
}

/** Wait until the index has read `path` as one of the character's snapshots. */
const indexed = (ctx, path) =>
	until(() => linkBack(ctx, path), WRITE_BOUND_MS, `${path} was not indexed as a snapshot.`);

/**
 * Select **New snapshot**, which opens the entry and focuses its field, then
 * type `label` into it.
 */
async function typeLabel(ctx, label) {
	await clickAt(ctx, `${MODAL}.querySelector('.sheetsmith-snapshots-new')`, 'New snapshot');
	await until(
		() => ctx.evaluate(`document.activeElement === ${MODAL}.querySelector('.sheetsmith-snapshots-entry input')`),
		OPEN_BOUND_MS,
		'New snapshot did not focus the label field.',
	);
	ctx.expect(
		await ctx.evaluate(`${MODAL}.querySelector('.sheetsmith-snapshots-new').getAttribute('aria-expanded')`),
		'true',
		'New snapshot says the entry is open',
	);
	await ctx.send('Input.insertText', { text: label });
}

/** Wait for the take's notice, and the modal closed under it; returns its Open link. */
async function tookNotice(ctx, label) {
	const link = `[...document.querySelectorAll('.notice')].find((el) => el.textContent.startsWith(${JSON.stringify(`Snapshot "${label}" taken.`)}))?.querySelector('a.sheetsmith-notice-action')`;
	await until(() => ctx.evaluate(`${link} != null`), WRITE_BOUND_MS, `No notice said "${label}" was taken.`);
	// **Pressed only once it has stopped moving.** A notice slides in from
	// `translateX(350px)` and moves up as one above it goes, so a press at a
	// rect read mid-slide lands beside it: measured in 1.15.1, on a header
	// action under the notice's corner. Two reads 50ms apart must agree.
	await until(
		() =>
			ctx.evaluate(`new Promise((resolve) => {
				const el = ${link};
				const a = el?.getBoundingClientRect();
				setTimeout(() => {
					const b = el?.getBoundingClientRect();
					resolve(!!a && !!b && a.x === b.x && a.y === b.y && b.y >= 0);
				}, 50);
			})`),
		OPEN_BOUND_MS,
		`The notice for "${label}" did not settle.`,
	);
	ctx.expect((await listed(ctx)) === null, true, 'the modal closed on the take');
	return link;
}

/**
 * Select the app's deletion confirmation's **Delete**.
 *
 * **The button, by `mod-destructive`.** In 1.15.1 `promptForDeletion` builds
 * its accept button with `setDestructive()`, which marks it `mod-destructive`,
 * not `mod-warning`; `mod-warning` is only on the warning paragraphs (a
 * permanent delete, a backlink), so a selector on it alone found nothing on a
 * vault that moves to the system trash. `mod-warning` stays for an older app.
 */
async function confirmDeletion(ctx) {
	const confirm = `[...document.querySelectorAll('.modal-container button.mod-destructive, .modal-container button.mod-warning')].at(-1)`;
	await until(() => ctx.evaluate(`${confirm} != null`), OPEN_BOUND_MS, 'No deletion confirmation opened.');
	await clickAt(ctx, confirm, 'the confirmation');
}

/** Every link and embed in a file, resolved from that file: the paths they name. */
const resolvedLinks = (ctx, path) =>
	ctx.evaluate(`(() => {
		const file = app.vault.getFileByPath(${JSON.stringify(path)});
		const cache = file && app.metadataCache.getFileCache(file);
		if (!cache) return null;
		return [...(cache.links ?? []), ...(cache.embeds ?? [])].map((entry) => ({
			original: entry.original,
			to: app.metadataCache.getFirstLinkpathDest(entry.link.split('#')[0], file.path)?.path ?? null,
		}));
	})()`);

/** The `sheet-snapshot` property of a snapshot, as the index reads it. */
const linkBack = (ctx, path) =>
	ctx.evaluate(`(() => {
		const file = app.vault.getFileByPath(${JSON.stringify(path)});
		return (file && app.metadataCache.getFileCache(file)?.frontmatter?.['sheet-snapshot']) ?? null;
	})()`);

export const checks = [
	{
		name: 'an old snapshot opens read-only and reads the layout it froze',
		async run(ctx) {
			try {
				await openSnapshot(ctx, LEVEL_3);
				const said = await banner(ctx);
				ctx.expect(said.label, 'Level 3', 'the banner label');
				// The chip says Read-only; the date line is the date, then whose,
				// the character's link last (`docs/features/snapshot-banner.md`).
				ctx.expect(/^Snapshot · .+ · Read-only$/.test(said.chip ?? ''), true, `the chip says Snapshot, its age and Read-only (${said.chip})`);
				ctx.expect(said.meta?.startsWith('November 2, 2026'), true, `the banner opens on the date (${said.meta})`);
				ctx.expect(said.meta?.includes('Read-only'), false, `the date line does not say Read-only (${said.meta})`);
				ctx.expect(/^November 2, 2026, [^·]+ · Snapshot of /.test(said.meta ?? ''), true, `the date line reads the date · Snapshot of (${said.meta})`);
				ctx.expect(said.meta?.endsWith(`Snapshot of ${NAME}`), true, `the banner ends on the character (${said.meta})`);
				ctx.expect(await drawnMax(ctx), '17', 'the max under the frozen formula, level * 5 + con');
				ctx.expect(
					await ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-triggers, .sheetsmith-trigger') === null`),
					true,
					'no trigger bar',
				);
			} finally {
				await closeSnapshot(ctx);
			}
		},
	},
	{
		name: "the snapshot view's banner is a panel: at rest and scrolled at 1280 and on a narrow desktop, in both themes and under forced colors",
		async run(ctx) {
			// Shots for the design review (`docs/features/snapshot-banner.md`
			// § Vault check), with what they show read back: the panel's edge
			// on all four sides, and not sticky, so scrolled it is gone.
			const at = async (width, name) => {
				await ctx.send('Emulation.setDeviceMetricsOverride', { width, height: 700, deviceScaleFactor: 0, mobile: false });
				await wait(500);
				await ctx.evaluate(`(() => { ${ROOT}.scrollTop = 0; return true; })()`);
				await wait(200);
				const read = await ctx.evaluate(`(() => {
					const banner = ${ROOT}.querySelector('.sheetsmith-snapshot-banner');
					const s = getComputedStyle(banner);
					return {
						sides: [s.borderTopStyle, s.borderRightStyle, s.borderBottomStyle, s.borderLeftStyle],
						position: s.position,
						chipFirst: banner.firstElementChild?.classList.contains('sheetsmith-snapshot-chip') ?? false,
					};
				})()`);
				ctx.log(`${name}: ${JSON.stringify(read)}`);
				ctx.expect(JSON.stringify(read.sides), JSON.stringify(['solid', 'solid', 'solid', 'solid']), `${name}: the panel has its edge on all four sides`);
				ctx.expect(read.position === 'sticky', false, `${name}: the banner is not sticky`);
				ctx.expect(read.chipFirst, true, `${name}: the chip leads the panel`);
				await withThemes(ctx, async (theme) => {
					ctx.log(`shot ${await ctx.shotOf(ROOT, `snapshot-banner-${name}-${theme}`)}`);
				});
				await ctx.evaluate(`(() => { const root = ${ROOT}; root.scrollTop = root.scrollHeight; return true; })()`);
				await wait(300);
				await withThemes(ctx, async (theme) => {
					ctx.log(`shot ${await ctx.shotOf(ROOT, `snapshot-banner-${name}-scrolled-${theme}`)}`);
				});
			};
			try {
				await openSnapshot(ctx, LEVEL_3);
				await at(1280, '1280');
				// A narrow desktop sheet, by its container, as the compare check sets it.
				const inner = () =>
					ctx.evaluate(`(() => { const root = ${ROOT}; const s = getComputedStyle(root); return Math.round(root.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)); })()`);
				const wide = await inner();
				await at(520 + (1280 - wide), 'narrow');
				const narrow = await inner();
				ctx.log(`the sheet container: ${wide}px at 1280, ${narrow}px on the narrow desktop`);
				ctx.expect(narrow >= 500 && narrow <= 560, true, `the narrow desktop sheet measures 500 to 560px (${narrow})`);
				await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 700, deviceScaleFactor: 0, mobile: false });
				await ctx.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
				await wait(400);
				await ctx.evaluate(`(() => { ${ROOT}.scrollTop = 0; return true; })()`);
				const forced = await ctx.evaluate(`(() => {
					const probe = document.body.createDiv();
					probe.style.color = 'CanvasText';
					const canvasText = getComputedStyle(probe).color;
					probe.remove();
					const banner = getComputedStyle(${ROOT}.querySelector('.sheetsmith-snapshot-banner'));
					const chip = getComputedStyle(${ROOT}.querySelector('.sheetsmith-snapshot-chip'));
					return { forced: matchMedia('(forced-colors: active)').matches, canvasText, banner: banner.borderTopColor, chip: chip.borderTopColor, bannerStyle: banner.borderTopStyle, chipStyle: chip.borderTopStyle };
				})()`);
				ctx.log(`forced colors: ${JSON.stringify(forced)}`);
				ctx.expect(forced.forced, true, 'forced colors is emulated');
				ctx.expect(forced.bannerStyle === 'solid' && forced.banner === forced.canvasText, true, "the panel's edge is drawn in CanvasText");
				ctx.expect(forced.chipStyle === 'solid' && forced.chip === forced.canvasText, true, "the chip's edge is drawn in CanvasText");
				ctx.log(`shot ${await ctx.shotOf(ROOT, 'snapshot-banner-forced-colors')}`);
			} finally {
				await ctx.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => undefined);
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await wait(400);
				await closeSnapshot(ctx);
			}
		},
	},
	{
		name: "the snapshot view's banner at 380px under mobile emulation, at rest and scrolled, in both themes",
		async run(ctx) {
			// **Under the app's own emulation, not the viewport alone**: 380px
			// without Obsidian's mobile layout is a page Obsidian never draws on
			// a phone (owner, 2026-12-10, in the compare check's phone step).
			const reachable = await ctx.evaluate(`typeof app.emulateMobile === 'function'`);
			if (!reachable) throw new Error('app.emulateMobile is not reachable on this app, so the phone width cannot be shot.');
			let switched = false;
			let failure = null;
			try {
				switched = true;
				await setMobileEmulation(ctx, true);
				await ctx.send('Emulation.setDeviceMetricsOverride', { width: 380, height: 800, deviceScaleFactor: 3, mobile: true });
				await wait(500);
				// The reload dropped the runner's handle and this one's: adopt the
				// restored tabs rather than open second ones.
				if (!(await ctx.evaluate(`window.__sheetsmithVaultCheck !== undefined`))) await ctx.open();
				await adoptSnapshot(ctx, LEVEL_3);
				await ctx.evaluate(`(() => { ${ROOT}.scrollTop = 0; return true; })()`);
				await wait(300);
				const read = await ctx.evaluate(`(() => {
					const banner = ${ROOT}.querySelector('.sheetsmith-snapshot-banner');
					const s = getComputedStyle(banner);
					return {
						mobile: app.isMobile === true,
						sides: [s.borderTopStyle, s.borderRightStyle, s.borderBottomStyle, s.borderLeftStyle],
						position: s.position,
						chipFirst: banner.firstElementChild?.classList.contains('sheetsmith-snapshot-chip') ?? false,
					};
				})()`);
				ctx.log(`380: ${JSON.stringify(read)}`);
				ctx.expect(read.mobile, true, '380: the app is in its mobile layout');
				ctx.expect(JSON.stringify(read.sides), JSON.stringify(['solid', 'solid', 'solid', 'solid']), '380: the panel has its edge on all four sides');
				ctx.expect(read.position === 'sticky', false, '380: the banner is not sticky');
				ctx.expect(read.chipFirst, true, '380: the chip leads the panel');
				await withThemes(ctx, async (theme) => {
					ctx.log(`shot ${await ctx.shotOf(ROOT, `snapshot-banner-380-${theme}`)}`);
				});
				await ctx.evaluate(`(() => { const root = ${ROOT}; root.scrollTop = root.scrollHeight; return true; })()`);
				await wait(300);
				await withThemes(ctx, async (theme) => {
					ctx.log(`shot ${await ctx.shotOf(ROOT, `snapshot-banner-380-scrolled-${theme}`)}`);
				});
			} catch (thrown) {
				failure = thrown;
			}
			// Always back out of the emulation, shot or not, and close the
			// snapshot the reload restored, so the next check starts clean.
			try {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				if (switched) {
					await setMobileEmulation(ctx, false);
					await ctx.open();
					await adoptSnapshot(ctx, LEVEL_3);
				}
				await closeSnapshot(ctx);
			} catch (thrown) {
				if (failure === null) failure = thrown;
				else ctx.log(`and leaving the emulation failed too: ${thrown.message}`);
			}
			if (failure !== null) throw failure;
		},
	},
	{
		name: 'a snapshot draws no stepper, draws at full strength, selects and copies a value, and a typed digit and Enter change nothing, and say why',
		async run(ctx) {
			const before = noteBytes(ctx, LEVEL_3);
			try {
				await openSnapshot(ctx, LEVEL_3);
				const cell = (label) =>
					`[...${ROOT}.querySelectorAll('.sheetsmith-component-label')].find((el) => el.textContent === ${JSON.stringify(label)})?.parentElement`;
				// The steppers only write, so a snapshot keeps their space and draws
				// nothing there, and no reader can reach them.
				ctx.expect(
					await ctx.evaluate(`(() => {
						const steps = [...${cell('Hit points')}.querySelectorAll('.sheetsmith-pool-step')];
						return steps.length > 0 && steps.every((el) => getComputedStyle(el).visibility === 'hidden' && el.closest('[inert]') !== null);
					})()`),
					true,
					'the Hit points steppers are not drawn',
				);
				// The field is read-only, not disabled: it takes focus, so a value
				// cut off at its edge can still be scrolled and copied.
				await clickAt(ctx, `${cell('Level')}?.querySelector('input')`, 'Level field');
				ctx.expect(
					await ctx.evaluate(`document.activeElement === ${cell('Level')}?.querySelector('input')`),
					true,
					'the Level field takes focus',
				);
				const field = `${cell('Level')}?.querySelector('input')`;

				// Drawn at full strength: the app's `.5` for a disabled field does not
				// reach a read-only one. Its cursor is reported, not asserted.
				const fieldStyle = await ctx.evaluate(`(() => { const s = getComputedStyle(${field}); return { opacity: s.opacity, cursor: s.cursor }; })()`);
				ctx.log(`Level field: opacity ${fieldStyle.opacity}, cursor ${fieldStyle.cursor}`);
				ctx.expect(fieldStyle.opacity, '1', 'the Level field is drawn at full strength');
				// **A blocked button, as the rules paint one there.** This fixture
				// draws no button the freeze blocks (its steppers and its add and
				// remove are write-only, its tabs and disclosures view-only), so one
				// is placed in the grid for the read and taken out again: what is
				// measured is the app's dim against the plugin's lift, in the app.
				const buttonStyle = await ctx.evaluate(`(() => {
					const grid = ${ROOT}.querySelector('.sheetsmith-grid');
					const button = grid.createEl('button', { text: 'probe', attr: { 'aria-disabled': 'true' } });
					const s = getComputedStyle(button);
					const read = { opacity: s.opacity, cursor: s.cursor };
					button.remove();
					return read;
				})()`);
				ctx.log(`blocked button: opacity ${buttonStyle.opacity}, cursor ${buttonStyle.cursor}`);
				ctx.expect(buttonStyle.opacity, '1', 'a blocked button is drawn at full strength');
				ctx.expect(buttonStyle.cursor, 'not-allowed', 'a blocked button keeps the not-allowed cursor');

				// Its whole value can be selected and copied: a real double-click and
				// a real Cmd+C. Not the caret by arrow key, which Chromium does not move
				// in any read-only field (`doubleClick`).
				await doubleClick(ctx, field);
				const selected = await ctx.evaluate(`(() => { const el = ${field}; return [el.selectionStart, el.selectionEnd, el.value.length]; })()`);
				ctx.log(`after a double-click: selection [${selected[0]},${selected[1]}] of ${selected[2]}`);
				ctx.expect([selected[0], selected[1]], [0, selected[2]], 'a double-click selects the whole value');
				const clip = await copied(ctx);
				ctx.log(`Cmd+C copied ${JSON.stringify(clip)}`);
				ctx.expect(clip, '3', 'Cmd+C copies the value');

				await ctx.send('Input.insertText', { text: '9' });
				await enter(ctx);
				ctx.expect(await ctx.evaluate(`${field}?.value ?? null`), '3', 'the Level field still holds 3');
				ctx.expect((await banner(ctx)).live, READ_ONLY_SENTENCE, 'the live region says why');
				const after = await settle(ctx, LEVEL_3);
				ctx.expect(after.equals(before), true, 'the snapshot file is byte-identical');
			} finally {
				await closeSnapshot(ctx);
			}
		},
	},
	{
		name: 'a snapshot shows its second tab and opens a record, writing nothing',
		async run(ctx) {
			const before = noteBytes(ctx, LEVEL_3);
			try {
				await openSnapshot(ctx, LEVEL_3);
				const tab = (name) =>
					`[...${ROOT}.querySelectorAll('[role="tab"]')].find((el) => el.textContent === ${JSON.stringify(name)})`;
				await clickAt(ctx, tab('Features'), 'Features tab');
				ctx.expect(await ctx.evaluate(`${tab('Features')}?.getAttribute('aria-selected')`), 'true', 'the Features tab shows');
				const disclosure = `${ROOT}.querySelector('.sheetsmith-record-disclosure')`;
				await clickAt(ctx, disclosure, 'record disclosure');
				ctx.expect(await ctx.evaluate(`${disclosure}?.getAttribute('aria-expanded')`), 'true', 'the first record opened');
				ctx.expect((await banner(ctx)).live, '', 'a view-only press says nothing');
				const after = await settle(ctx, LEVEL_3);
				ctx.expect(after.equals(before), true, 'the snapshot file is byte-identical');
			} finally {
				await closeSnapshot(ctx);
			}
		},
	},
	{
		// **Measured in the app, not in a gate.** No gate drives a browser over
		// the harness (docs:shot drives one over the docs site, whose examples
		// draw no snapshot), and happy-dom lays nothing out, so the real layout
		// of the same data drawn both ways is read here: the live sheet, and
		// *Level 4*, which holds the character as it is under the same layout.
		name: 'a write-only control keeps its space: the Pool and a record measure the same on the sheet and on its snapshot',
		async run(ctx) {
			const box = (rootExpr) => `(() => {
				const root = ${rootExpr};
				const rect = (el) => {
					if (!el) return null;
					const r = el.getBoundingClientRect();
					return { width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 };
				};
				const label = [...root.querySelectorAll('.sheetsmith-component-label')].find((el) => el.textContent === 'Hit points');
				const pool = label?.closest('.sheetsmith-cell') ?? null;
				const panel = [...root.querySelectorAll('.sheetsmith-tabset-panel')].find((el) => !el.classList.contains('sheetsmith-tabset-panel-hidden'));
				const summary = panel?.querySelector('.sheetsmith-record-summary') ?? null;
				return {
					pool: rect(pool),
					poolControls: rect(pool?.querySelector('.sheetsmith-pool-controls')),
					record: rect(summary),
					records: rect(summary?.closest('.sheetsmith-cell')),
				};
			})()`;
			const features = (rootExpr) =>
				`[...${rootExpr}.querySelectorAll('[role="tab"]')].find((el) => el.textContent === 'Features')`;
			const sheetRoot = `${SHEET}.view.contentEl`;
			try {
				await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
				await clickAt(ctx, features(sheetRoot), 'the sheet’s Features tab');
				await wait(300);
				const live = await ctx.evaluate(box(sheetRoot));

				await openSnapshot(ctx, LEVEL_4);
				await clickAt(ctx, features(ROOT), 'the snapshot’s Features tab');
				await wait(300);
				const frozen = await ctx.evaluate(box(ROOT));

				ctx.log(`sheet    ${JSON.stringify(live)}`);
				ctx.log(`snapshot ${JSON.stringify(frozen)}`);
				for (const part of ['pool', 'poolControls', 'record', 'records']) {
					ctx.expect(live[part] !== null && live[part].height > 0, true, `the sheet draws its ${part}`);
					ctx.expect(frozen[part], live[part], `the ${part} box measures the same on the snapshot`);
				}
				ctx.expect(
					await ctx.evaluate(`getComputedStyle(${ROOT}.querySelector('.sheetsmith-pool-controls')).visibility`),
					'hidden',
					'the snapshot draws nothing in the Pool controls’ space',
				);
			} finally {
				await closeSnapshot(ctx);
			}
		},
	},
	{
		name: 'the banner link opens the character as a sheet',
		async run(ctx) {
			try {
				await openSnapshot(ctx, LEVEL_3);
				await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-snapshot-meta a.internal-link')`, 'banner link');
				await until(
					() =>
						ctx.evaluate(`(() => {
							const leaf = app.workspace.getMostRecentLeaf();
							return leaf?.view?.file?.path === ${JSON.stringify(note)} && leaf.view.getViewType() === 'sheetsmith-sheet';
						})()`),
					OPEN_BOUND_MS,
					'The banner link did not open the character as a sheet.',
				);
				// The link opened in the snapshot's own tab, as a link does.
				await ctx.evaluate(`(() => {
					const leaf = app.workspace.getMostRecentLeaf();
					if (leaf !== ${SHEET}) leaf.detach();
					delete ${HANDLE};
					return true;
				})()`);
			} finally {
				await closeSnapshot(ctx);
			}
		},
	},
	{
		name: 'the header action lists the snapshots, takes one on Enter, and Open opens it with its links respelled',
		async run(ctx) {
			const character = noteBytes(ctx, note);
			await thenAlways(async () => {
				ctx.expect(await openModal(ctx, 2), ['Level 4', 'Level 3'], 'the history action lists two, newest first');
				ctx.expect(
					await ctx.evaluate(`[...${MODAL}.querySelectorAll('.sheetsmith-snapshots-month')].map((el) => el.textContent)`),
					['November 2026'],
					'both under their month’s heading',
				);
				// The window as the app draws it, two rows, in both themes: the
				// evidence for how a row looks, which the harness is not.
				await shootModal(ctx);
				ctx.expect(
					await ctx.evaluate(`document.activeElement === ${MODAL}.querySelector('.sheetsmith-snapshots-open')`),
					true,
					'the newest row is focused',
				);
				await typeLabel(ctx, TAKEN_LABEL);
				const leaves = await ctx.evaluate(`app.workspace.getLeavesOfType('sheetsmith-snapshot').length`);
				await enter(ctx);
				const link = await tookNotice(ctx, TAKEN_LABEL);
				ctx.expect(noteBytes(ctx, TAKEN).length > 0, true, 'the snapshot was written');
				ctx.expect(
					await ctx.evaluate(`app.workspace.getLeavesOfType('sheetsmith-snapshot').length`),
					leaves,
					'no tab opened by itself',
				);
				ctx.expect(noteBytes(ctx, note).equals(character), true, 'the character is byte-identical');

				// **Open**, which opens it in a new tab.
				await clickAt(ctx, link, 'notice Open');
				await until(
					() =>
						ctx.evaluate(`(() => {
							const leaf = app.workspace.getMostRecentLeaf();
							if (leaf?.view?.file?.path !== ${JSON.stringify(TAKEN)}) return null;
							if (leaf.view.getViewType() !== 'sheetsmith-snapshot') return null;
							${HANDLE} = { leaf };
							return true;
						})()`),
					OPEN_BOUND_MS,
					'Open did not open the new snapshot in the snapshot view.',
				);
				ctx.expect((await banner(ctx)).label, TAKEN_LABEL, 'the new snapshot’s label');
				ctx.expect(await ctx.evaluate(`${HANDLE}.leaf.view.getIcon()`), 'history', 'the snapshot tab’s icon is history');

				const text = noteBytes(ctx, TAKEN).toString('utf8');
				ctx.expect(text.includes('[[Sunblade|relative]]'), true, 'the relative link is respelled from the snapshot folder');
				ctx.expect(text.includes('[[../Sunblade|relative]]'), false, 'the relative spelling is gone');
				const links = await until(() => resolvedLinks(ctx, TAKEN), WRITE_BOUND_MS, 'The new snapshot was not indexed.');
				ctx.expect(
					links.filter((entry) => entry.original.includes('Sunblade')).map((entry) => entry.to),
					['Sunblade.md', 'Sunblade.md'],
					'both Notes links resolve to Sunblade.md from the snapshot',
				);
			}, async () => {
				await closeSnapshot(ctx);
				await closeModal(ctx);
			});
		},
	},
	{
		// The runner puts the vault back after every check, so this one starts
		// from the fixture's two snapshots and takes its own.
		name: 'More options → Snapshots takes one through New snapshot and its button, lists three, and deletes a row in place',
		async run(ctx) {
			const character = noteBytes(ctx, note);
			await thenAlways(async () => {
				ctx.expect(await openModal(ctx, 2, 'menu'), ['Level 4', 'Level 3'], 'More options → Snapshots lists two');
				await typeLabel(ctx, CHAPTER_LABEL);
				await clickAt(ctx, `${MODAL}.querySelector('.sheetsmith-snapshots-entry button.mod-cta')`, 'Take snapshot');
				await tookNotice(ctx, CHAPTER_LABEL);
				ctx.expect(noteBytes(ctx, CHAPTER).length > 0, true, 'the snapshot was written');
				ctx.expect(noteBytes(ctx, note).equals(character), true, 'the character is byte-identical');
				// A reader reopening the list is slower than the index reading the
				// new file; the check is not, so it waits for what a reader would see.
				await indexed(ctx, CHAPTER);

				ctx.expect(
					await openModal(ctx, 3, 'menu'),
					[CHAPTER_LABEL, 'Level 4', 'Level 3'],
					'More options → Snapshots lists three, newest first',
				);
				// The row after it in the timeline, across a month's edge.
				const next = await ctx.evaluate(`(() => {
					const rows = [...${MODAL}.querySelectorAll('.sheetsmith-snapshots-row')];
					const at = rows.indexOf(${rowOf(CHAPTER_LABEL)});
					return rows[at + 1]?.querySelector('.sheetsmith-snapshots-row-label')?.textContent ?? null;
				})()`);
				// Its tooltip names the label, since the app's confirmation shows only
				// the file name.
				ctx.expect(
					await ctx.evaluate(`${rowOf(CHAPTER_LABEL)}?.querySelector('.sheetsmith-snapshots-delete')?.getAttribute('title') ?? null`),
					`Delete ${CHAPTER_LABEL}`,
					'the delete button’s tooltip',
				);
				await clickAt(ctx, `${rowOf(CHAPTER_LABEL)}?.querySelector('.sheetsmith-snapshots-delete')`, `${CHAPTER_LABEL}'s delete`);
				await confirmDeletion(ctx);
				await until(
					() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(CHAPTER)}) === null`),
					WRITE_BOUND_MS,
					'The snapshot was not deleted.',
				);
				const after = await until(
					async () => {
						const now = await listed(ctx);
						return now !== null && now.length === 2 ? now : null;
					},
					OPEN_BOUND_MS,
					'The deleted row is still listed.',
				);
				ctx.expect(after, ['Level 4', 'Level 3'], 'the row is gone in place, the modal still open');
				ctx.expect(
					await ctx.evaluate(`document.activeElement?.closest('.sheetsmith-snapshots-row')?.querySelector('.sheetsmith-snapshots-row-label')?.textContent ?? null`),
					next,
					'focus is on the next row',
				);
			}, () => closeModal(ctx));
		},
	},
	{
		// Self-contained for the same reason: it takes the snapshot it deletes.
		name: 'a snapshot taken and opened from its notice is deleted from its own view, its tab closes, and the Base lists the character once',
		async run(ctx) {
			await thenAlways(async () => {
				const link = await takeThroughModal(ctx, TAKEN_LABEL, 2);
				await clickAt(ctx, link, 'notice Open');
				await until(
					() =>
						ctx.evaluate(`(() => {
							const leaf = app.workspace.getMostRecentLeaf();
							if (leaf?.view?.file?.path !== ${JSON.stringify(TAKEN)}) return null;
							if (leaf.view.getViewType() !== 'sheetsmith-snapshot') return null;
							${HANDLE} = { leaf };
							return true;
						})()`),
					OPEN_BOUND_MS,
					'Open did not open the new snapshot in the snapshot view.',
				);
				await paneMenu(ctx, `${HANDLE}.leaf`, 'Delete snapshot');
				await confirmDeletion(ctx);
				await until(
					() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(TAKEN)}) === null`),
					WRITE_BOUND_MS,
					'The snapshot was not deleted.',
				);
				await until(
					() => ctx.evaluate(`!app.workspace.getLeavesOfType('sheetsmith-snapshot').includes(${HANDLE}.leaf)`),
					OPEN_BOUND_MS,
					'The deleted snapshot’s tab did not close.',
				);
				ctx.expect(await openModal(ctx, 2), ['Level 4', 'Level 3'], 'the modal no longer lists it');
				await closeModal(ctx);

				// The party Base lists the character once and no snapshot: its
				// rows' name cells, read as the leaf texts the table draws.
				await ctx.command('open', { path: BASE, newtab: true });
				const base = await until(
					() =>
						ctx.evaluate(`(() => {
							const leaf = app.workspace.getMostRecentLeaf();
							if (leaf?.view?.file?.path !== ${JSON.stringify(BASE)}) return null;
							window.__sheetsmithSnapshotBase = leaf;
							const cells = [...leaf.view.containerEl.querySelectorAll('*')]
								.filter((el) => el.childElementCount === 0)
								.map((el) => el.textContent.trim());
							const named = cells.filter((text) => text === ${JSON.stringify(NAME)}).length;
							if (named === 0) return null;
							return { named, snapshots: cells.filter((text) => text.startsWith(${JSON.stringify(`${NAME} - `)})).length };
						})()`),
					OPEN_BOUND_MS,
					`Party.base did not draw a row for ${NAME}.`,
				);
				ctx.expect(base, { named: 1, snapshots: 0 }, `Party.base lists ${NAME} once and no snapshot`);
			}, async () => {
				await ctx.evaluate(`(() => { window.__sheetsmithSnapshotBase?.detach(); delete window.__sheetsmithSnapshotBase; return true; })()`);
				await closeSnapshot(ctx);
				await closeModal(ctx);
			});
		},
	},
	{
		name: 'renaming the character carries both snapshots’ link back, and the list still finds them',
		async run(ctx) {
			let renamed = false;
			try {
				await ctx.evaluate(`app.fileManager.renameFile(app.vault.getFileByPath(${JSON.stringify(note)}), ${JSON.stringify(RENAMED)})`);
				renamed = true;
				for (const path of [LEVEL_3, LEVEL_4]) {
					const back = await until(
						async () => {
							const now = await linkBack(ctx, path);
							return now === `[[${NAME} renamed]]` ? now : null;
						},
						WRITE_BOUND_MS,
						`${path}'s sheet-snapshot did not follow the rename (Settings → Files and links → Automatically update internal links).`,
					);
					ctx.expect(back, `[[${NAME} renamed]]`, `${path} links to the renamed character`);
				}
				ctx.expect(await openModal(ctx, 2), ['Level 4', 'Level 3'], 'the history action on the renamed character still lists them');
				await closeModal(ctx);
			} finally {
				if (renamed) {
					await ctx.evaluate(`app.fileManager.renameFile(app.vault.getFileByPath(${JSON.stringify(RENAMED)}), ${JSON.stringify(note)})`);
					await until(
						() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(note)}) !== null`),
						WRITE_BOUND_MS,
						'The character was not renamed back.',
					);
					await wait(1000);
				}
			}
		},
	},
];
