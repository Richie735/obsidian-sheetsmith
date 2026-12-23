/*
 * Snapshot compare, checked in the real app
 * (`docs/features/snapshot-compare.md` § Acceptance criteria, Vault check,
 * § What to press).
 *
 * **The runner opens Mira as a sheet**; each check enters compare through the
 * `history` header action and a row of the window it opens, presses what it
 * presses with real input (`Input.dispatchMouseEvent`, `Input.dispatchKeyEvent`),
 * and reads the answer back from the app's DOM or the file on disk. **More
 * options** is driven through the view's own `onPaneMenu`, since macOS draws it
 * as a native menu (`character-snapshots.mjs`, `paneMenu`). Compare has no
 * outside-render shots (§ No harness compare), so the shots here are the
 * design review's evidence.
 *
 * **The banner as a panel** (`docs/features/snapshot-banner.md` § Vault
 * check): the chip and the date alone, the footer's Changes, Previous, Next,
 * Marked | Clean and Back to now, the Changes list (its rows, a row's step,
 * its layout section and Escape), Back to now in the stuck line, no state
 * moving the sheet, a narrow desktop sheet measured by its container, the
 * stuck footer's paint, the panel's contrast, and forced colors. Its shots are
 * the design review's: at rest, stuck, the list open, Clean and each mode
 * focused at 1280; at rest and stuck on a narrow desktop; at rest, stuck, the
 * list open, Clean and a long label at 380; Session 12 at rest at both; and
 * forced colors at 1280 and 380.
 *
 * **The panel's three rows** (the same spec's § Owner amendment, 2026-12-13,
 * which retires the 2026-12-12 one row and two): the name and chip, the date
 * under the name, and the controls line, whose count and arrows sit at its
 * start and modes and Back to now at its end. The chip's top-right corner is
 * the panel's content box's; the line is one row at 1280 with the left
 * sidebar open and on a 700px sheet, 44px at rest and stuck at every width,
 * and stuck a card of its own on a strip of the page, nothing of the sheet
 * showing beside it or through its corners; a step and Clean move nothing.
 * Shots: at rest and stuck at 1280 with the sidebar open, and on a 700px
 * sheet.
 *
 * **Switching snapshots** (`docs/features/snapshot-switcher.md` § Vault check)
 * has two steps of its own and re-measures the phone step, where the heading
 * line now holds the switch. **The banner's switch is not pressed with real
 * input, and that is a gap**: on macOS a `<select>`'s list is a native menu,
 * which CDP cannot press, and a real click would open it and block the run. So
 * the select is focused through `evaluate` and its value set directly with a
 * dispatched `change`, as **More options** is driven through `onPaneMenu`.
 * Whether the native menu opens and lists what the select holds is left to
 * the design review's eye and the land stop's phone. While comparing, the
 * `history` action is **Back to now**, so the window-switch step opens the
 * window from **More options → Snapshots** instead.
 *
 * **The whole heading opens the switch** (§ Amendment of the same spec): the
 * banner step hit-tests the date line, the name and the chevron with
 * `elementFromPoint`, since a real press would open that native menu; it
 * measures the one ring, the block's box at rest, hovered and focused, and the
 * select under forced colors. The phone step presses **Back to now** for real,
 * last, to show the stretched select does not reach it.
 *
 * **What a run changes, and how it goes back.** Nothing a compare does writes.
 * The checks that write do so deliberately and on their own, each named by
 * what it is about: the outside change writes Mira's Level through
 * `vault.modify`; the phone step and the narrow desktop step write a long label
 * into the Level 5 snapshot; the deleted-snapshot step trashes it through
 * `fileManager.trashFile`; the layout save renames *Inventory* in today's
 * layout; and the live Pool step makes Hit points' `max` read `mod.self` in
 * today's layout and puts Bear in play on Mira's note with a typed push at
 * `hp.max`, so a live form tag lands on a Pool. The
 * runner restores every fixture after each check, and the `.trash/` copy a vault
 * set to **Move to Obsidian trash** would keep is declared in `created`.
 *
 * The fixture, so a clone can rebuild it (the spec's § The vault fixture holds
 * the full list):
 *
 * - `Sheetsmith layouts/Compare variations.sheetsmith`, today's layout: Card
 *   `level` *Level*; Card set `abilities` *Abilities* (STR, DEX, CON, WIS; WIS
 *   added since); Card `prof` *Proficiency bonus* `2 + floor((level - 1) / 4)`;
 *   Card set `saves` *Saving throws* (STR 0, DEX 0, CON 1 stored,
 *   derived `value * prof + level`, so level-fed); Card
 *   `armour_class` *Armor class* `12 + floor((abilities.DEX - 10) / 2)`; Card
 *   `initiative` *Initiative* `floor((abilities.DEX - 10) / 2) + level +
 *   mod.self`; Stat block `shapes` *Forms*, exclusive, record *Bear*
 *   (`initiative += 2`, `tint: green`); Pool `hp` *Hit points*; Card
 *   `inspiration` *Inspiration* (added since); Tab set `book` with *Gear* (Table
 *   `inventory` *Inventory*, `Qty` and `Weight`, open rows) and *Features*
 *   (Record set `features` *Class features*, a `Uses` number field); Rich text
 *   `notes` *Notes*; Track `slots` *Spell slots* (rows 1st, 2nd, 3rd; 3rd added
 *   since); `functions: ['mod(x) = floor((x - 10) / 2)']`.
 * - `Characters/Mira.md`: Level 7, STR 10 DEX 16 CON 14 WIS 12, Hit points 52,
 *   Inspiration 1, no form in play, slots 4/3/2, Inventory Rope 2 Rations 5,
 *   features *Second wind* (body edited since), *Action surge*, *Extra attack*,
 *   *Maneuver*, *Maneuver*, *Indomitable*, Notes `[[Sunblade]]`.
 * - `Sheetsmith snapshots/Mira/Mira - Level 5.md`, *Level 5*, taken
 *   2026-11-20T19:00: Level 5, STR 10 DEX 14 CON 14, Hit points 30, *Bear* in
 *   play, slots 4/2, Rope 1 Rations 5, features *Second wind* (old body),
 *   *Action surge*, *Extra attack*, *Tough*, *Maneuver*, Notes a Card fence
 *   `value: Buy rope`. Its frozen layout: no `inspiration`, no WIS, slots 1st
 *   and 2nd only, a Card `speed` *Speed* (removed since), `armour_class`
 *   `10 + floor((abilities.DEX - 10) / 2)`, `notes` a Card, and `mod(x)` spelt
 *   `floor(x / 2) - 5`.
 * - `Sheetsmith snapshots/Mira/Mira - Session 12.md`, *Session 12*, taken
 *   2026-12-08T20:00: today's layout over Mira's current body, so **No
 *   differences**. Its stamp matters to the switch steps: it puts Session 12 in
 *   *December 2026* and Level 5 in *November 2026*, the two groups the list
 *   assertion reads.
 * - `Sunblade.md` at the vault root, already in the vault.
 */

import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { clickAt, noteBytes, paneState, restorePane, setMobileEmulation, settle, tabOf, until, wait, WRITE_BOUND_MS } from '../drive.mjs';
import { dropdownsIn, isThemeMuted, PAGE_HELPERS, readColour, shortfalls } from '../contrast.mjs';
import { shotName, withThemeMatrix } from '../theme-matrix.mjs';
import { sha256 } from '../vault-guard.mjs';
import { backToNow, comparing, enterCompare, HISTORY, SNAPSHOTS_MODAL } from '../compare-drive.mjs';

/** The character's name, from which every path is derived. */
const NAME = 'Mira';
export const note = `Characters/${NAME}.md`;

const LAYOUT = 'Sheetsmith layouts/Compare variations.sheetsmith';
const FOLDER = `Sheetsmith snapshots/${NAME}`;
const LEVEL_5 = `${FOLDER}/${NAME} - Level 5.md`;
const SESSION_12 = `${FOLDER}/${NAME} - Session 12.md`;

/** A snapshot label no phone fits beside Back to now, written for the phone step alone. */
const LONG_LABEL = 'Level 5, the night before the siege of the old mill, after a long rest at the inn';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, LAYOUT, LEVEL_5, SESSION_12];

/** Where a vault on Obsidian's own trash keeps the snapshot step 12 deletes. */
export const created = [`.trash/${NAME} - Level 5.md`];

/** The sentence a blocked press says, written at its site in `view/sheet-view.ts`. */
const BLOCKED = 'Comparing with a snapshot, so nothing on the sheet changes. Select Back to now to edit.';

/** The runner's own sheet leaf (`drive.mjs`). */
const SHEET = 'window.__sheetsmithVaultCheck.leaf';
/** The sheet's content element, which compare draws its chrome into. */
const ROOT = `${SHEET}.view.contentEl`;
/**
 * Hit points' compare tag, read where it is drawn: inside the Pool's frame, at
 * its bottom inline end above the bar, and over none of the label, the value,
 * the bar or anything else the Pool draws that is seen (§ The marks). Its frame
 * is the component's declaration, `inside`, which both tag passes read.
 */
async function poolTagReading(ctx, where) {
	const pool = await ctx.evaluate(`(() => {
		const cell = ${cellOf('Hit points')};
		const frame = cell?.querySelector('.sheetsmith-pool');
		const tag = frame?.querySelector(':scope > .sheetsmith-compare-mark');
		if (!frame || !tag) return null;
		const f = frame.getBoundingClientRect();
		const t = tag.getBoundingClientRect();
		const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
		// Drawn and seen: not hidden, and not a screen reader's 1px words.
		const seen = (el) => {
			if (getComputedStyle(el).visibility === 'hidden' || el.closest('.sheetsmith-sr-only')) return false;
			const r = el.getBoundingClientRect();
			return r.width > 1 && r.height > 1;
		};
		const named = { label: '.sheetsmith-pool-label', value: '.sheetsmith-pool-current', track: '.sheetsmith-pool-track' };
		const over = {};
		for (const [name, selector] of Object.entries(named)) {
			const el = frame.querySelector(selector);
			over[name] = el === null ? null : hit(t, el.getBoundingClientRect());
		}
		// Anything else drawn and seen, in the Pool or out of it, the tag's own aside.
		const others = [...${ROOT}.querySelectorAll('.sheetsmith-grid *')]
			.filter((el) => el !== tag && !tag.contains(el) && !el.contains(tag) && el !== frame && el.children.length === 0 && seen(el) && hit(t, el.getBoundingClientRect()))
			.map((el) => el.className || el.tagName);
		const rtl = getComputedStyle(frame).direction === 'rtl';
		return {
			text: tag.textContent,
			inside: t.left >= f.left - 0.5 && t.right <= f.right + 0.5 && t.top >= f.top - 0.5 && t.bottom <= f.bottom + 0.5,
			lowerHalf: t.top > f.top + f.height / 2,
			end: Math.round((rtl ? t.left - f.left : f.right - t.right) * 10) / 10,
			over,
			others,
			width: Math.round(f.width),
			rects: { frame: [Math.round(f.left), Math.round(f.top), Math.round(f.width), Math.round(f.height)], tag: [Math.round(t.left), Math.round(t.top), Math.round(t.width), Math.round(t.height)] },
		};
	})()`);
	ctx.log(`${where}: Hit points tag ${JSON.stringify(pool)}`);
	ctx.expect(pool?.text ?? null, 'Now 52', `${where}: Hit points is tagged Now 52, inside its Pool`);
	ctx.expect(pool?.inside ?? null, true, `${where}: Hit points' tag lies inside the Pool's frame`);
	ctx.expect(pool !== null && pool.lowerHalf && pool.end >= 0 && pool.end <= 12, true, `${where}: Hit points' tag sits at the Pool's bottom inline end (${pool?.end}px in)`);
	ctx.expect(pool?.over.label ?? null, false, `${where}: Hit points' tag does not overlap the label`);
	ctx.expect(pool?.over.value ?? null, false, `${where}: Hit points' tag does not overlap the value`);
	ctx.expect(pool?.over.track ?? null, false, `${where}: Hit points' tag does not overlap the bar`);
	ctx.expect(JSON.stringify(pool?.others ?? null), '[]', `${where}: Hit points' tag overlaps nothing else drawn`);
	return pool;
}

/**
 * **Hit points' form tag on a live sheet**, with Bear in play and pushing at
 * `hp.max`: a child of the Pool's frame, at its shipped top inline-start corner
 * (within 12px of the frame's top and inline start), and over no stepper the
 * live sheet draws in its bottom row (owner, the land stop's third ruling: the
 * frozen sheets' bottom inline-end place covered **Increase**'s foot). The
 * label is logged, not asserted: a narrow Pool's tag covers it there, a known
 * gap (`docs/BACKLOG.md` § UI).
 */
async function liveFormTagReading(ctx, where) {
	const pool = await ctx.evaluate(`(() => {
		const cell = ${cellOf('Hit points')};
		const frame = cell?.querySelector('.sheetsmith-pool');
		const tag = frame?.querySelector(":scope > .sheetsmith-in-play-mark[aria-hidden='true']");
		if (!frame || !tag) return null;
		const r = (q) => [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)];
		const f = frame.getBoundingClientRect();
		const t = tag.getBoundingClientRect();
		const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
		const seen = (el) => {
			if (getComputedStyle(el).visibility === 'hidden') return false;
			const q = el.getBoundingClientRect();
			return q.width > 1 && q.height > 1;
		};
		const steppers = [...frame.querySelectorAll('.sheetsmith-pool-controls button, .sheetsmith-pool-step')].filter(seen);
		const label = frame.querySelector('.sheetsmith-pool-label');
		const rtl = getComputedStyle(frame).direction === 'rtl';
		return {
			text: tag.textContent,
			comparing: ${ROOT}.classList.contains('sheetsmith-comparing') || ${ROOT}.classList.contains('sheetsmith-snapshot'),
			inside: t.left >= f.left - 0.5 && t.right <= f.right + 0.5 && t.top >= f.top - 0.5 && t.bottom <= f.bottom + 0.5,
			top: Math.round((t.top - f.top) * 10) / 10,
			start: Math.round((rtl ? f.right - t.right : t.left - f.left) * 10) / 10,
			steppers: steppers.length,
			overSteppers: steppers.filter((el) => hit(t, el.getBoundingClientRect())).map((el) => (el.getAttribute('aria-label') ?? el.className) + ' ' + JSON.stringify(r(el.getBoundingClientRect()))),
			overLabel: label !== null && hit(t, label.getBoundingClientRect()),
			width: Math.round(f.width),
			rects: {
				frame: r(f),
				tag: r(t),
				label: label && r(label.getBoundingClientRect()),
				steppers: steppers.map((el) => (el.getAttribute('aria-label') ?? el.className.split(' ')[0]) + ' ' + JSON.stringify(r(el.getBoundingClientRect()))),
			},
		};
	})()`);
	ctx.log(`${where}: live Hit points form tag ${JSON.stringify(pool)}`);
	ctx.expect(pool !== null, true, `${where}: Hit points carries Bear's tag on the live sheet`);
	ctx.expect(pool?.comparing ?? null, false, `${where}: the sheet is live, not a snapshot or a compare`);
	ctx.expect(pool?.inside ?? null, true, `${where}: the tag lies inside the Pool's frame`);
	ctx.expect(pool !== null && pool.top >= 0 && pool.top <= 12 && pool.start >= 0 && pool.start <= 12, true, `${where}: the tag sits at the Pool's top inline-start corner (${pool?.top}px down, ${pool?.start}px in)`);
	ctx.expect(pool !== null && pool.steppers > 0, true, `${where}: the live Pool draws its steppers`);
	ctx.expect(JSON.stringify(pool?.overSteppers ?? null), '[]', `${where}: the tag overlaps no stepper`);
	if (pool?.overLabel) ctx.log(`${where}: the tag covers the label at ${pool.width}px, the known gap in docs/BACKLOG.md § UI`);
	return pool;
}

/**
 * **Puts Bear in play on Mira's live note, pushing at Hit points' ceiling,** and
 * confirms each link before the tag is measured.
 *
 * A Pool publishes `hp` (the current points) and `hp.max` (its ceiling); this
 * layout gives it no temporary points. **Neither takes a modifier as the
 * fixture stands**: a name takes one only where its own formula reads
 * `mod.self` (SPEC §5, `formula/modifier-targets.ts`), and Hit points' `max`
 * does not. A push at `hp.max` then changes nothing and the Forms block says so
 * on Bear's change, *does not take modifiers*. Run 10 met exactly that. So the
 * check first makes the ceiling read its slot, `+ mod.self` on `max` in today's
 * layout, as the harness's `forms-tint-pool` Pool does, then writes the note.
 * Both files are fixtures, so the runner restores their bytes, pass or fail.
 *
 * Then, in order, each with its own failure: Forms reads *Bear* in play; Hit
 * points' ceiling carries its modified mark (`.sheetsmith-pool-max-modified`),
 * so the push reached it; the form's tag is drawn on the Pool.
 */
async function bearOnHitPoints(ctx) {
	const layout = await ctx.evaluate(`(async () => {
		const file = app.vault.getFileByPath(${JSON.stringify(LAYOUT)});
		const layout = JSON.parse(await app.vault.read(file));
		const hp = layout.components.find((one) => one.id === 'hp');
		if (!hp || typeof hp.max !== 'string') return null;
		if (!/mod\\.self/.test(hp.max)) hp.max = hp.max + ' + mod.self';
		await app.vault.modify(file, JSON.stringify(layout, null, '\\t'));
		return hp.max;
	})()`);
	if (layout === null) throw new Error("Today's layout has no Pool hp with a max formula to make read its slot.");
	ctx.log(`Hit points' max now reads ${layout}`);
	const written = await ctx.evaluate(`(async () => {
		const file = app.vault.getFileByPath(${JSON.stringify(note)});
		const before = await app.vault.read(file);
		const text = before.replace(/(### Bear\\n+.{3}sheet\\n)Active: no\\nModifiers: Bear\\n/, '$1Active: yes\\nModifiers: Bear; hp.max += 10\\n');
		if (text === before) return null;
		await app.vault.modify(file, text);
		// What the layout editor's save does next (step 13): every open sheet
		// redraws, so the new formula is read with the new note.
		for (const leaf of app.workspace.getLeavesOfType('sheetsmith-sheet')) leaf.view.refresh?.();
		return text;
	})()`);
	if (written === null) throw new Error("Mira's note has no Bear row reading Active: no and Modifiers: Bear to put in play.");
	const STATE = `(() => {
		const forms = ${cellOf('Forms')};
		const pool = ${cellOf('Hit points')}?.querySelector('.sheetsmith-pool');
		return {
			inPlay: forms?.querySelector('.sheetsmith-stat-block-title')?.textContent ?? null,
			changes: [...(forms?.querySelectorAll('.sheetsmith-stat-block-change-item') ?? [])].map((el) => (el.classList.contains('sheetsmith-stat-block-change-idle') ? 'idle: ' : '') + el.textContent),
			max: pool?.querySelector('.sheetsmith-pool-max')?.textContent ?? null,
			marked: pool?.querySelector('.sheetsmith-pool-max-modified') != null,
			tag: pool?.querySelector(":scope > .sheetsmith-in-play-mark[aria-hidden='true']") != null,
		};
	})()`;
	const read = () => ctx.evaluate(STATE);
	const say = (state) => `Forms reads ${JSON.stringify(state.inPlay)}, its changes ${JSON.stringify(state.changes)}; Hit points' ceiling ${JSON.stringify(state.max)}`;
	await until(async () => (await read()).inPlay === 'Bear', WRITE_BOUND_MS, 'Bear is not in play on the live sheet.').catch(async () => {
		throw new Error(`Bear is not in play on the live sheet: ${say(await read())}.`);
	});
	await until(async () => (await read()).marked, WRITE_BOUND_MS, '').catch(async () => {
		throw new Error(`Bear is in play, but its push did not reach Hit points' ceiling (no modified mark): ${say(await read())}.`);
	});
	await until(async () => (await read()).tag, WRITE_BOUND_MS, '').catch(async () => {
		throw new Error(`Bear's push reached Hit points' ceiling, but the live sheet drew no form tag on the Pool: ${say(await read())}.`);
	});
	ctx.log(`live setup: ${say(await read())}`);
	return written;
}

/**
 * **Whether the controls line stays at the top of what is visible, measured
 * against the element that really scrolls**, found at run time rather than
 * assumed: the nearest ancestor of the line whose `overflow-y` is `auto` or
 * `scroll` and whose content is taller than its box, or the document's. It is
 * scrolled to its foot, and the line's top is read against that scroller's
 * visible top (its padding edge, or 0 for the document). Also named: the
 * line's own sticky container, the nearest ancestor that clips at all, since a
 * sticky line holds only against that one, and what is drawn at the line's
 * centre, so a fixed header over it reads as covered. Logged in full.
 *
 * **It first proves there is room to stick**: the scroller's overflow, its
 * scroll height less its client height, must pass the line's offset from the
 * scroller's visible top at rest by `STICKY_ROOM_MARGIN`. Otherwise the line
 * could never reach the top, and the failure says so rather than "not stuck".
 */
/**
 * The desktop sticky check's viewport height, in CSS px: under the 709px the
 * scroller had in the runs that passed, so Mira's sheet always overflows it by
 * well past the controls line's own offset.
 */
const DESKTOP_STICKY_HEIGHT = 700;

/**
 * How much scroll room past the line's offset the sticky check needs, in px:
 * the line has to travel its offset to reach the top, and this much further,
 * so a sticky line has visibly held rather than just arrived.
 */
const STICKY_ROOM_MARGIN = 16;

async function stickyReading(ctx, where) {
	const scrolled = await ctx.evaluate(`(() => {
		const line = ${ROOT}.querySelector('.sheetsmith-compare-controls');
		if (!line) return null;
		const name = (el) => el === document.scrollingElement ? 'document' : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '');
		let scroller = null;
		let sticky = null;
		const chain = [];
		for (let el = line.parentElement; el; el = el.parentElement) {
			const style = getComputedStyle(el);
			const clips = style.overflowY !== 'visible';
			const scrolls = /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
			if (clips && sticky === null) sticky = el;
			if (scrolls && scroller === null) scroller = el;
			chain.push(name(el) + ' ' + style.overflowY + ' ' + el.scrollHeight + '/' + el.clientHeight);
		}
		const page = document.scrollingElement;
		if (scroller === null && page.scrollHeight > page.clientHeight + 1) scroller = page;
		if (scroller === null) return { chain, scroller: null };
		// To the top first: the line's lower edge and height are read at rest
		// once the view has answered that scroll.
		scroller.scrollTop = 0;
		window.__sheetsmithStickyCheck = { line, scroller, sticky, chain, names: [name(scroller), sticky ? name(sticky) : null] };
		return true;
	})()`);
	if (scrolled !== null && scrolled !== true && scrolled.scroller === null) {
		ctx.log(`${where}: nothing scrolls: ${scrolled.chain.join(' > ')}`);
		return { scrolls: false };
	}
	if (scrolled !== null) {
		await wait(300);
		await ctx.evaluate(`(() => {
			const check = window.__sheetsmithStickyCheck;
			const probe = document.body.createDiv();
			probe.style.setProperty('color', 'var(--background-modifier-border)');
			check.border = getComputedStyle(probe).color;
			probe.remove();
			const card = (line) => { const b = getComputedStyle(line, '::before'); return { top: b.borderTopStyle, radii: [b.borderTopLeftRadius, b.borderTopRightRadius, b.borderBottomRightRadius, b.borderBottomLeftRadius] }; };
			check.card = card;
			check.rest = { ...card(check.line), shadow: getComputedStyle(check.line).boxShadow, height: check.line.getBoundingClientRect().height, stuck: check.line.classList.contains('is-stuck') };
			const atTop = check.scroller === document.scrollingElement ? 0 : check.scroller.getBoundingClientRect().top + check.scroller.clientTop;
			check.room = {
				viewport: window.innerHeight,
				overflow: check.scroller.scrollHeight - check.scroller.clientHeight,
				offset: Math.round((check.line.getBoundingClientRect().top - atTop) * 10) / 10,
				size: check.scroller.scrollHeight + '/' + check.scroller.clientHeight,
			};
			check.scroller.scrollTop = check.scroller.scrollHeight;
			return true;
		})()`);
	}
	if (scrolled === null) throw new Error(`${where}: no controls line to measure.`);
	if (scrolled.scroller === null) {
		ctx.log(`${where}: nothing scrolls: ${scrolled.chain.join(' > ')}`);
		return { scrolls: false };
	}
	await wait(400);
	const reading = await ctx.evaluate(`(() => {
		const { line, scroller, sticky, chain, names, border, rest, room, card } = window.__sheetsmithStickyCheck;
		delete window.__sheetsmithStickyCheck;
		const page = scroller === document.scrollingElement;
		const box = scroller.getBoundingClientRect();
		const visibleTop = page ? 0 : box.top + scroller.clientTop;
		const top = line.getBoundingClientRect().top;
		const r = line.getBoundingClientRect();
		const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
		return {
			scroller: names[0],
			sticky: names[1],
			same: sticky === scroller || (page && sticky === null),
			scrollTop: scroller.scrollTop,
			visibleTop: Math.round(visibleTop * 10) / 10,
			lineTop: Math.round(top * 10) / 10,
			covered: hit === null || !line.contains(hit),
			chain,
			border,
			rest,
			room,
			stuckEdge: { ...card(line), shadow: getComputedStyle(line).boxShadow, height: r.height, stuck: line.classList.contains('is-stuck') },
		};
	})()`);
	const { room } = reading;
	ctx.log(`${where}: viewport ${room.viewport}px tall; scroller ${room.size}, ${room.overflow}px of scroll room against the line's offset ${room.offset}px and a ${STICKY_ROOM_MARGIN}px margin`);
	if (!(room.overflow > room.offset + STICKY_ROOM_MARGIN)) {
		throw new Error(`not enough room to scroll the controls line to the top (${where}): the scroller overflows by ${room.overflow}px (${room.size}), the line sits ${room.offset}px below its visible top, and the check needs ${room.offset + STICKY_ROOM_MARGIN}px, in a ${room.viewport}px viewport.`);
	}
	ctx.log(`${where}: scroller ${reading.scroller} (scrollTop ${reading.scrollTop}), sticky container ${reading.sticky}${reading.same ? '' : ' (not the scroller)'}; line top ${reading.lineTop} against the visible top ${reading.visibleTop}${reading.covered ? ', covered at its centre' : ''}`);
	ctx.log(`${where}: chain ${reading.chain.join(' > ')}`);
	ctx.log(`${where}: the card at rest ${JSON.stringify(reading.rest)}, stuck ${JSON.stringify(reading.stuckEdge)}, border colour ${reading.border}`);
	// **At rest the line is the panel's footer, stuck it is a card of its
	// own** (docs/features/snapshot-banner.md § Owner amendment, 2026-12-13):
	// no top edge and square top corners under the banner, the top edge and
	// all four corners once stuck, the line 44px either way and no shadow
	// drawn on it in either.
	ctx.expect(reading.rest.stuck, false, `${where}: the line is not stuck at the top of the scroll`);
	ctx.expect(reading.rest.top, 'none', `${where}: at rest the footer has no top edge, the banner above it`);
	ctx.expect(reading.rest.radii[0] === '0px' && reading.rest.radii[1] === '0px', true, `${where}: at rest the footer's top corners are square (${reading.rest.radii})`);
	ctx.expect(reading.stuckEdge.stuck, true, `${where}: the line is stuck at the foot`);
	ctx.expect(reading.stuckEdge.top, 'solid', `${where}: stuck, the card draws its top edge`);
	ctx.expect(reading.stuckEdge.radii.every((r) => r !== '0px' && r === reading.stuckEdge.radii[0]), true, `${where}: stuck, the card rounds all four corners alike (${reading.stuckEdge.radii})`);
	ctx.expect(reading.rest.shadow === 'none' && reading.stuckEdge.shadow === 'none', true, `${where}: no shadow on the line at rest or stuck (${reading.rest.shadow}, ${reading.stuckEdge.shadow})`);
	ctx.expect(Math.abs(reading.rest.height - 44) <= 0.5, true, `${where}: the line is 44px at rest (${reading.rest.height}px)`);
	ctx.expect(Math.abs(reading.stuckEdge.height - 44) <= 0.5, true, `${where}: the line is 44px stuck (${reading.stuckEdge.height}px)`);
	return { scrolls: true, ...reading };
}

/** Scroll the sheet to its foot and wait for the line to stick. */
async function stuckAtFoot(ctx) {
	await ctx.evaluate(`(() => { const root = ${ROOT}; root.scrollTop = root.scrollHeight; return true; })()`);
	await until(
		() => ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-compare-controls')?.classList.contains('is-stuck') ?? false`),
		OPEN_BOUND_MS,
		'The controls line did not stick at the foot of the sheet.',
	);
	await wait(300);
}

/**
 * **A stuck line is a card, and nothing of the sheet shows past it**
 * (`docs/features/snapshot-banner.md` § Owner amendment, 2026-12-13). Its
 * `::before` keeps the panel's fill, all four edges in the border colour, the
 * banner's corner radius, and the banner's side insets; the line's own box
 * behind it is a strip of `--background-primary`, opaque, across the whole
 * scroller. Then the gutters beside the card and its four corners are hit
 * tested, each a point just outside the card's paint but inside the line: the
 * point lands on the line, never in the grid, and the line's own fill there is
 * the page's. Read where the line is already stuck.
 */
async function expectStuckPaint(ctx, where) {
	const paint = await ctx.evaluate(`(() => {
		const root = ${ROOT};
		const line = root.querySelector(':scope > .sheetsmith-compare-controls');
		const banner = root.querySelector(':scope > .sheetsmith-snapshot-banner');
		const grid = root.querySelector(':scope > .sheetsmith-grid');
		const before = getComputedStyle(line, '::before');
		const own = getComputedStyle(line);
		const probe = document.body.createDiv();
		probe.style.setProperty('color', 'var(--background-modifier-border)');
		probe.style.setProperty('background-color', 'var(--background-primary)');
		const border = getComputedStyle(probe).color;
		const page = getComputedStyle(probe).backgroundColor;
		probe.remove();
		const round = (n) => Math.round(n * 10) / 10;
		const l = line.getBoundingClientRect();
		const v = root.getBoundingClientRect();
		const card = { left: l.left + parseFloat(before.left), right: l.right - parseFloat(before.right), top: l.top + parseFloat(before.top), bottom: l.bottom - parseFloat(before.bottom) };
		// The banner is scrolled away, so its insets are read off its box,
		// which keeps its place in the flow.
		const b = banner.getBoundingClientRect();
		const radius = parseFloat(before.borderTopLeftRadius) || 0;
		// Points just outside the card's paint: the two gutters at the line's
		// middle, then each corner's outermost pixel, half a pixel in from both
		// edges, which a rounded corner leaves unpainted (its arc passes over
		// 0.29 of the radius in, at 45 degrees). The right-hand corners sit a
		// pixel further in (owner ruling), since the card's right edge is
		// fractional and a point at its last half pixel fell past it. A gutter
		// of no width (no cap) has nothing to read, and says so; nor do corners
		// a theme squares.
		const mid = (card.top + card.bottom) / 2;
		const cut = 0.5;
		const cutEnd = 1.5;
		const points = {
			gutterLeft: card.left - v.left - root.clientLeft > 2 ? [card.left - 2, mid] : null,
			gutterRight: v.right - card.right > 2 + (root.offsetWidth - root.clientWidth - root.clientLeft) ? [card.right + 2, mid] : null,
			topLeft: [card.left + cut, card.top + cut],
			topRight: [card.right - cutEnd, card.top + cut],
			bottomLeft: [card.left + cut, card.bottom - cut],
			bottomRight: [card.right - cutEnd, card.bottom - cut],
			aboveLine: [(card.left + card.right) / 2, l.top + 1],
		};
		// **The top edge, drawn inside the scroller**: a point on the top
		// border's row at the card's middle, and one on each top corner's arc
		// at 45 degrees, half a pixel inside its outer edge.
		// The border's point is the first along the row, past the left arc,
		// where nothing of the line's own controls lies over the border.
		const arc = radius - (radius - 0.5) / Math.SQRT2;
		let bare = (card.left + card.right) / 2;
		for (let x = card.left + radius + 1; x < card.right - radius - 1; x += 2) {
			if (document.elementFromPoint(x, card.top + 0.5) === line) { bare = x; break; }
		}
		const edge = {
			topBorder: [bare, card.top + 0.5],
			arcLeft: [card.left + arc, card.top + arc],
			arcRight: [card.right - arc, card.top + arc],
		};
		const hits = {};
		for (const [key, at] of Object.entries(points)) {
			if (at === null) { hits[key] = null; continue; }
			const hit = document.elementFromPoint(at[0], at[1]);
			hits[key] = {
				line: hit !== null && line.contains(hit),
				grid: hit !== null && grid !== null && grid.contains(hit),
				at: hit ? hit.tagName.toLowerCase() + '.' + [...hit.classList].join('.') : null,
			};
		}
		return {
			clip: { x: Math.max(0, Math.floor(l.left) - 4), y: Math.max(0, Math.floor(l.top) - 2), width: Math.ceil(l.width) + 8, height: Math.ceil(l.height) + 4 },
			dpr: window.devicePixelRatio || 1,
			points,
			edge,
			scrollerTop: round(v.top + root.clientTop),
			lineTop: round(l.top),
			radius,
			stuck: line.classList.contains('is-stuck'),
			fill: before.backgroundColor,
			panel: getComputedStyle(banner).backgroundColor,
			edges: [before.borderTopStyle, before.borderRightStyle, before.borderBottomStyle, before.borderLeftStyle],
			widths: [before.borderTopWidth, before.borderRightWidth, before.borderBottomWidth, before.borderLeftWidth],
			colours: [before.borderTopColor, before.borderRightColor, before.borderBottomColor, before.borderLeftColor],
			radii: [before.borderTopLeftRadius, before.borderTopRightRadius, before.borderBottomRightRadius, before.borderBottomLeftRadius],
			bannerRadius: getComputedStyle(banner).borderTopLeftRadius,
			sides: { card: [round(card.left), round(card.right)], banner: [round(b.left), round(b.right)] },
			flush: [round(l.top), round(v.top + root.clientTop)],
			strip: own.backgroundColor,
			page,
			border,
			hits,
		};
	})()`);
	ctx.log(`${where}: stuck card ${JSON.stringify(paint)}`);
	ctx.expect(paint.stuck, true, `${where}: the line is stuck`);
	ctx.expect(paint.fill, paint.panel, `${where}: the stuck card keeps the panel's fill`);
	ctx.expect(JSON.stringify(paint.edges), JSON.stringify(['solid', 'solid', 'solid', 'solid']), `${where}: the stuck card draws all four edges`);
	ctx.expect(paint.widths.every((w) => w === '1px') && paint.colours.every((c) => c === paint.border), true, `${where}: each edge is 1px in the border colour (${paint.widths}, ${paint.colours})`);
	ctx.expect(paint.radii.every((r) => r === paint.bannerRadius), true, `${where}: the stuck card has the panel's corner radius on all four corners (${paint.radii} against ${paint.bannerRadius})`);
	ctx.expect(
		Math.abs(paint.sides.card[0] - paint.sides.banner[0]) <= 1 && Math.abs(paint.sides.card[1] - paint.sides.banner[1]) <= 1,
		true,
		`${where}: the stuck card has the panel's side insets (${paint.sides.card} against ${paint.sides.banner})`,
	);
	ctx.expect(Math.abs(paint.flush[0] - paint.flush[1]) <= 1, true, `${where}: the stuck line is flush with the scroller's top (${paint.flush})`);
	ctx.expect(paint.strip, paint.page, `${where}: the strip behind the card is the page's background, opaque (${paint.strip})`);
	for (const [key, hit] of Object.entries(paint.hits)) {
		if (hit === null) {
			ctx.log(`${where}: ${key}: no gutter at this width, nothing to read`);
			continue;
		}
		// The owner's words: never on the sheet; the view's own padding or
		// the line are both the page.
		ctx.expect(!hit.grid, true, `${where}: ${key} does not land on the sheet (${hit.at})`);
	}
	// **The pixels say the same**: photographed, each of those points is the
	// page's colour, within a step of rounding, never the sheet's ink or the
	// card's fill. Corners only where the theme rounds them.
	const rounded = paint.radius >= 2;
	const read = Object.fromEntries(
		Object.entries(paint.points).filter(([key, at]) => at !== null && key !== 'aboveLine' && (rounded || key.startsWith('gutter'))),
	);
	const colours = await pixelsAt(ctx, paint.clip, read, { scale: paint.dpr });
	// The computed colours, read by the shared parser. Compared with pixels,
	// not measured for contrast, so nothing is composited: each is a surface
	// or a border the theme paints opaque.
	const rgbOf = (text, what) => {
		const read = readColour(text);
		if (read === null) throw new Error(`${where}: the ${what} colour does not read (${text})`);
		return read.slice(0, 3);
	};
	const page = rgbOf(paint.page, 'page');
	for (const [key, rgb] of Object.entries(colours)) {
		const off = rgb === null ? null : Math.max(...rgb.map((c, i) => Math.abs(c - page[i])));
		ctx.expect(off !== null && off <= 3, true, `${where}: the pixel at ${key} is the page's colour (${rgb} against ${page})`);
	}
	// **The top border and both top corners are drawn, not clipped by the
	// scroller's top** (owner ruling): the line's top at or below the
	// scroller's content top, and, photographed at the display's own scale,
	// the top border's row and each corner's arc reading the border colour:
	// of the pixels around each point, the one nearest the border colour is
	// nearer it than to the panel's fill or the page.
	ctx.expect(paint.lineTop >= paint.scrollerTop - 0.5, true, `${where}: the line's top is inside the scroller (${paint.lineTop} against the scroller's content top ${paint.scrollerTop})`);
	const border = rgbOf(paint.border, 'border');
	const fill = rgbOf(paint.fill, 'fill');
	const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
	const around = await pixelsAt(ctx, paint.clip, paint.edge, { scale: paint.dpr, around: 1 });
	const edgeReads = {};
	for (const [key, list] of Object.entries(around)) {
		const near = list === null ? null : list.reduce((best, rgb) => (best === null || distance(rgb, border) < distance(best, border) ? rgb : best), null);
		edgeReads[key] = near === null ? null : { rgb: near, toBorder: Math.round(distance(near, border) * 10) / 10, toFill: Math.round(distance(near, fill) * 10) / 10, toPage: Math.round(distance(near, page) * 10) / 10 };
	}
	ctx.log(`${where}: TOP EDGE line top ${paint.lineTop}, scroller content top ${paint.scrollerTop}, dpr ${paint.dpr}, border ${border}, fill ${fill}, page ${page}: ${JSON.stringify(edgeReads)}`);
	for (const [key, one] of Object.entries(edgeReads)) {
		ctx.expect(
			one !== null && one.toBorder < one.toFill && one.toBorder < one.toPage,
			true,
			`${where}: the ${key} pixel reads the border colour, drawn rather than clipped (${JSON.stringify(one)})`,
		);
	}
}

/**
 * Photograph `clip` at `scale` image pixels per CSS pixel and read the colour
 * at each of `points`, viewport CSS px keyed by name: `[r, g, b]`, or null
 * where a point falls outside the clip. With `around`, each point reads the
 * list of pixels within that many image pixels of it instead.
 */
async function pixelsAt(ctx, clip, points, { scale: wanted = 1, around = null } = {}) {
	const { data } = await ctx.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: wanted } });
	return ctx.evaluate(`(async () => {
		const image = new Image();
		image.src = 'data:image/png;base64,${data}';
		await image.decode();
		const canvas = document.createElement('canvas');
		canvas.width = image.width;
		canvas.height = image.height;
		const g = canvas.getContext('2d');
		g.drawImage(image, 0, 0);
		const pixels = g.getImageData(0, 0, image.width, image.height).data;
		const scale = image.width / ${clip.width};
		const out = {};
		for (const [key, at] of Object.entries(${JSON.stringify(points)})) {
			const x = Math.floor((at[0] - ${clip.x}) * scale);
			const y = Math.floor((at[1] - ${clip.y}) * scale);
			if (x < 0 || y < 0 || x >= image.width || y >= image.height) { out[key] = null; continue; }
			const at1 = (px, py) => { const i = (py * image.width + px) * 4; return [pixels[i], pixels[i + 1], pixels[i + 2]]; };
			const reach = ${around === null ? 'null' : Number(around)};
			if (reach === null) { out[key] = at1(x, y); continue; }
			const list = [];
			for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
				const px = x + dx;
				const py = y + dy;
				if (px >= 0 && py >= 0 && px < image.width && py < image.height) list.push(at1(px, py));
			}
			out[key] = list;
		}
		return out;
	})()`);
}

/** The banner under forced colors: the edges drawn, and the modes' outlines. */
const forcedBanner = (ctx) =>
	ctx.evaluate(`(() => {
		const root = ${ROOT};
		const probe = document.body.createDiv();
		probe.style.color = 'CanvasText';
		const canvasText = getComputedStyle(probe).color;
		probe.remove();
		const banner = getComputedStyle(root.querySelector('.sheetsmith-snapshot-banner'));
		const chip = getComputedStyle(root.querySelector('.sheetsmith-snapshot-chip'));
		const face = (word) => getComputedStyle([...root.querySelectorAll('.sheetsmith-compare-mode')].find((mode) => mode.querySelector('.sheetsmith-compare-mode-word')?.textContent === word).querySelector('.sheetsmith-compare-mode-face'));
		const checked = root.querySelector('.sheetsmith-compare-mode-radio:checked')?.closest('label')?.querySelector('.sheetsmith-compare-mode-word')?.textContent;
		const on = face(checked);
		const off = face(checked === 'Marked' ? 'Clean' : 'Marked');
		return {
			forced: matchMedia('(forced-colors: active)').matches,
			canvasText,
			banner: [banner.borderTopStyle, banner.borderTopWidth, banner.borderTopColor],
			chip: [chip.borderTopStyle, chip.borderTopWidth, chip.borderTopColor],
			checked: [on.outlineStyle, on.outlineWidth, on.outlineColor],
			unchecked: [off.outlineStyle, off.outlineColor],
		};
	})()`);

/** What forced colors must keep of the banner. */
function expectForcedBanner(ctx, forced, where) {
	ctx.expect(forced.forced, true, `${where}: forced colors is emulated`);
	ctx.expect(forced.banner[0] === 'solid' && forced.banner[1] === '1px' && forced.banner[2] === forced.canvasText, true, `${where}: the panel's edge is drawn (${forced.banner.join(' ')})`);
	ctx.expect(forced.chip[0] === 'solid' && forced.chip[1] === '1px' && forced.chip[2] === forced.canvasText, true, `${where}: the chip's edge is drawn (${forced.chip.join(' ')})`);
	ctx.expect(forced.checked[0] === 'solid' && forced.checked[1] === '2px' && forced.checked[2] === forced.canvasText, true, `${where}: the checked mode's outline is 2px CanvasText (${forced.checked.join(' ')})`);
	// The mode repaints any outline colour, a transparent one included, so the
	// unchecked mode has no outline at all there: one ring, the checked edge.
	ctx.expect(forced.unchecked[0], 'none', `${where}: the unchecked mode draws no outline (${forced.unchecked.join(' ')})`);
}

/** The open snapshots window (`compare-drive.mjs`). */
const MODAL = SNAPSHOTS_MODAL;

/** How long a view may take to open and draw. */
const OPEN_BOUND_MS = 10000;

/** An expression yielding the cell holding the component labelled `label`. */
const cellOf = (label) =>
	`[...${ROOT}.querySelectorAll('[data-sheetsmith-component]')].find((cell) => [...cell.querySelectorAll('.sheetsmith-component-label, .sheetsmith-card-set-label, .sheetsmith-table-label')].some((el) => el.textContent === ${JSON.stringify(label)}))`;

/**
 * The pointer moved onto the compare's chip, which draws no hover state, and
 * left there long enough for a tooltip it was over elsewhere to close: a shot
 * after a click on the app's own chrome caught its tooltip (design wave, D5).
 */
async function pointerOff(ctx) {
	const at = await ctx.evaluate(`(() => {
		const chip = ${ROOT}.querySelector('.sheetsmith-snapshot-chip');
		if (!chip) return null;
		const r = chip.getBoundingClientRect();
		return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
	})()`);
	if (at === null) return;
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
	await until(() => ctx.evaluate(`document.querySelector('.tooltip') === null`), OPEN_BOUND_MS, 'A tooltip stayed open after the pointer moved off.');
}

/** Press a key, as the keyboard does. */
async function key(ctx, name, code, keyCode, text) {
	const event = { key: name, code, windowsVirtualKeyCode: keyCode };
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...event, ...(text === undefined ? {} : { text }) });
	await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
}
const escape = (ctx) => key(ctx, 'Escape', 'Escape', 27);
const enter = (ctx) => key(ctx, 'Enter', 'Enter', 13);

/**
 * Select the entry titled `title` from the sheet's **More options**, through
 * its own `onPaneMenu` into a recorder (`character-snapshots.mjs`, `paneMenu`).
 * Returns the titles offered, in order.
 */
async function paneMenu(ctx, title) {
	const result = await ctx.evaluate(`(() => {
		const items = [];
		const chain = (record) => {
			const self = new Proxy(function () {}, { get: (_t, name) => (...args) => { record?.(name, args); return self; } });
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
		${SHEET}.view.onPaneMenu(menu, 'more-options');
		const titles = items.map((item) => item.title);
		const found = items.find((item) => item.title === ${JSON.stringify(title)});
		if (found) found.click(new MouseEvent('click'));
		return { titles, found: found !== undefined };
	})()`);
	if (!result.found) throw new Error(`More options offered no ${title}: ${JSON.stringify(result.titles)}.`);
	return result.titles;
}

/**
 * What the compare's chrome says: the label, the chip's words, the date line,
 * the Changes button's count, the live region, and which mode is checked
 * (`docs/features/snapshot-banner.md`). The layout's changes are in the
 * Changes list, read by `changesList`.
 */
const chrome = (ctx) =>
	ctx.evaluate(`(() => {
		const root = ${ROOT};
		// The plain label where the character has one snapshot, the switch's
		// chosen option where it has more.
		const select = root.querySelector('.sheetsmith-snapshot-switch-select');
		return {
			label: select ? (select.options[select.selectedIndex]?.text ?? null) : (root.querySelector('.sheetsmith-snapshot-label')?.textContent ?? null),
			chip: root.querySelector('.sheetsmith-snapshot-chip-words')?.textContent ?? null,
			meta: root.querySelector('.sheetsmith-snapshot-meta')?.textContent ?? null,
			// The words on screen: *No changes* as text where there is nothing
			// to list (design wave, D3), the button's count otherwise.
			count: (() => {
				const plain = root.querySelector('.sheetsmith-compare-changes-plain:not([hidden])');
				return plain ? plain.textContent : (root.querySelector('.sheetsmith-compare-changes:not([hidden]) .sheetsmith-compare-changes-count')?.textContent ?? null);
			})(),
			live: root.querySelector('.sheetsmith-snapshot-banner [aria-live]')?.textContent ?? null,
			mode: root.querySelector('.sheetsmith-compare-mode-radio:checked')?.closest('label')?.querySelector('.sheetsmith-compare-mode-word')?.textContent ?? null,
		};
	})()`);

/** The footer's **Changes** button. */
const CHANGES = `${ROOT}.querySelector('.sheetsmith-compare-changes')`;

/** The controls line's first tab stop: Changes, or Previous where *No changes* is text. */
const FIRST_STOP = `${ROOT}.querySelector('.sheetsmith-compare-controls').querySelector('button:not([hidden]):not([tabindex="-1"])')`;

/**
 * **No changes is text, not a button** (design wave, D3): no button drawn, no
 * chevron, no popup, no tab stop, and the words read in the line's order.
 */
const PLAIN_COUNT = `(() => {
	const root = ${ROOT};
	const plain = root.querySelector('.sheetsmith-compare-changes-plain');
	const button = root.querySelector('.sheetsmith-compare-changes:not(.sheetsmith-compare-changes-reserve)');
	const line = root.querySelector('.sheetsmith-compare-controls');
	const stops = [...line.querySelectorAll('button, [tabindex]')].filter((el) => el.tabIndex >= 0 && getComputedStyle(el).display !== 'none' && !el.closest('[inert]'));
	return {
		text: plain && getComputedStyle(plain).display !== 'none' ? plain.textContent : null,
		tag: plain?.tagName ?? null,
		buttonShown: button !== null && getComputedStyle(button).display !== 'none',
		popup: plain?.hasAttribute('aria-haspopup') ?? null,
		chevron: plain ? getComputedStyle(plain, '::after').content : null,
		firstStop: stops[0]?.getAttribute('aria-label') ?? stops[0]?.className ?? null,
		order: [...line.querySelectorAll('.sheetsmith-compare-changes-plain:not([hidden]), button.sheetsmith-compare-step')].map((el) => el.getAttribute('aria-label') ?? el.textContent),
	};
})()`;

/**
 * Write `n` into Changes as a total of that many reads: the button's count
 * and the slot's two hidden copies, which hold its place, so a width check
 * sees what a real total of `n` draws.
 */
const countAt = (n) => `(() => {
	const button = ${CHANGES};
	button.querySelector('.sheetsmith-compare-changes-count').textContent = '${n} changes';
	const [wide, step] = button.closest('.sheetsmith-compare-changes-slot').querySelectorAll('.sheetsmith-compare-changes-reserve .sheetsmith-compare-changes-count');
	wide.textContent = '${n} changes';
	step.textContent = '${n} of ${n}';
	return true;
})()`;

/** The open Changes list, or null. */
const LIST = `document.querySelector('.sheetsmith-panel .sheetsmith-compare-list')`;

/** A mode's radio, by its word: *Marked* or *Clean*. */
const modeOf = (word) =>
	`[...${ROOT}.querySelectorAll('.sheetsmith-compare-mode')].find((mode) => mode.querySelector('.sheetsmith-compare-mode-word')?.textContent === ${JSON.stringify(word)})`;

/**
 * A mode's focus ring as drawn: its radio focused and `:focus-visible`, and
 * the face's outline, which is the ring.
 */
const modeRing = (word) => `(() => {
	const mode = ${modeOf(word)};
	const input = mode?.querySelector('input');
	const face = mode?.querySelector('.sheetsmith-compare-mode-face');
	if (!input || !face) return null;
	const s = getComputedStyle(face);
	return {
		focused: document.activeElement === input,
		visible: input.matches(':focus-visible'),
		checked: input.checked,
		outline: s.outlineStyle,
		width: s.outlineWidth,
		color: s.outlineColor,
	};
})()`;

/** Choose a mode by a real press on its label, and wait for its radio to be checked. */
async function chooseMode(ctx, word) {
	await clickAt(ctx, `${modeOf(word)}?.querySelector('.sheetsmith-compare-mode-face')`, `the ${word} mode`);
	await until(() => ctx.evaluate(`${modeOf(word)}?.querySelector('input')?.checked === true`), OPEN_BOUND_MS, `${word} was not checked after a press.`);
	await wait(300);
}

/** Open the Changes list by a real press, and wait for it. */
async function openChanges(ctx) {
	await clickAt(ctx, CHANGES, 'Changes');
	await until(() => ctx.evaluate(`${LIST} !== null`), OPEN_BOUND_MS, 'The Changes list did not open.');
	await wait(200);
}

/**
 * The Changes list as drawn: each row's name and detail, the layout section's
 * heading and lines. Opened by a press and closed by Escape, which leaves the
 * sheet comparing, unless `keep` holds it open.
 */
async function changesList(ctx, { keep = false } = {}) {
	await openChanges(ctx);
	const read = await ctx.evaluate(`(() => {
		const list = ${LIST};
		return {
			rows: [...list.querySelectorAll('.sheetsmith-compare-list-row')].map((row) => ({
				name: row.querySelector('.sheetsmith-compare-list-name')?.textContent ?? null,
				detail: row.querySelector('.sheetsmith-compare-list-detail')?.textContent ?? null,
				disabled: row.getAttribute('aria-disabled') === 'true',
			})),
			lead: list.querySelector('.sheetsmith-compare-list-lead')?.textContent ?? null,
			heading: list.querySelector('.sheetsmith-compare-list-heading')?.textContent ?? null,
			layout: [...list.querySelectorAll('.sheetsmith-compare-list-layout li')].map((li) => li.textContent),
		};
	})()`);
	if (!keep) {
		await escape(ctx);
		await until(() => ctx.evaluate(`${LIST} === null`), OPEN_BOUND_MS, 'Escape did not close the Changes list.');
		await wait(200);
	}
	return read;
}

/**
 * The footer as drawn: its controls in DOM order and in screen order, each
 * named (*Changes*, the steppers' names, *modes*, *Back to now*), and the
 * space between neighbours on screen.
 */
const footer = (ctx) =>
	ctx.evaluate(`(() => {
		const line = ${ROOT}.querySelector('.sheetsmith-compare-controls');
		const name = (el) =>
			el.classList.contains('sheetsmith-compare-changes-slot')
				? 'Changes'
				: el.getAttribute('role') === 'radiogroup'
					? 'modes'
					: (el.getAttribute('aria-label') ?? el.textContent);
		const shown = [...line.children].filter((el) => getComputedStyle(el).display !== 'none');
		const screen = [...shown].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
		return {
			gap: parseFloat(getComputedStyle(line).columnGap) || 0,
			order: shown.map(name),
			screen: screen.map(name),
			spaces: screen.slice(1).map((el, at) => Math.round((el.getBoundingClientRect().left - screen[at].getBoundingClientRect().right) * 10) / 10),
			tops: shown.map((el) => Math.round(el.getBoundingClientRect().top)),
			bottoms: shown.map((el) => Math.round(el.getBoundingClientRect().bottom)),
		};
	})()`);

/**
 * **The controls line as drawn** (`docs/features/snapshot-banner.md` § Owner
 * amendment, 2026-12-13): *Changes*, *Previous*, *Next*, the modes and *Back to
 * now*, in that order on screen as in the DOM; one row; the arrows a gap after
 * the count's button and each other, never more than 8px; the modes a gap
 * before Back to now, which is last. What lies between *Next* and the modes is
 * the line's free room, and is not held.
 */
function expectControlsLine(ctx, group, where) {
	ctx.expect(JSON.stringify(group.order), JSON.stringify(['Changes', 'Previous change', 'Next change', 'modes', 'Back to now']), `${where}: the controls in order`);
	ctx.expect(JSON.stringify(group.order), JSON.stringify(group.screen), `${where}: reading order is screen order on the controls line`);
	const [toPrevious, toNext, toModes, toBack] = group.spaces;
	ctx.expect(toPrevious >= 0 && toPrevious <= Math.min(8, group.gap + 1), true, `${where}: Previous sits within 8px of the count's button (${toPrevious}px, gap ${group.gap})`);
	ctx.expect(toNext >= 0 && toNext <= Math.min(8, group.gap + 1), true, `${where}: Next sits within 8px of Previous (${toNext}px)`);
	ctx.expect(toModes >= group.gap - 1, true, `${where}: the modes sit apart from the arrows, at the end (${toModes}px)`);
	ctx.expect(toBack >= 0 && toBack <= group.gap + 1, true, `${where}: Back to now sits a gap after the modes (${toBack}px)`);
	const top = Math.max(...group.tops);
	const bottom = Math.min(...group.bottoms);
	ctx.expect(bottom > top, true, `${where}: the controls line is one row (${group.tops} to ${group.bottoms})`);
}

/**
 * **The panel's three rows as drawn** (`docs/features/snapshot-banner.md` §
 * Owner amendment, 2026-12-13), read at rest, the scroller at its top: the
 * chip's top-right corner on the panel's content box's, the name on the
 * chip's row, the date under the name and starting where it does, the
 * controls line 44px, one row, its count and arrows at its start and the
 * modes and Back to now at its end. Returns the reading, the sheet's width
 * with it.
 */
async function expectPanelLayout(ctx, where) {
	const at = await ctx.evaluate(`(() => {
		const root = ${ROOT};
		root.scrollTop = 0;
		const banner = root.querySelector(':scope > .sheetsmith-snapshot-banner');
		const line = root.querySelector(':scope > .sheetsmith-compare-controls');
		const chip = banner?.querySelector('.sheetsmith-snapshot-chip');
		const name = banner?.querySelector('.sheetsmith-snapshot-switch .sheetsmith-select-face') ?? banner?.querySelector('.sheetsmith-snapshot-label');
		const date = banner?.querySelector('.sheetsmith-snapshot-meta');
		if (!banner || !line || !chip || !name || !date) return null;
		const round = (n) => Math.round(n * 10) / 10;
		const s = getComputedStyle(banner);
		const b = banner.getBoundingClientRect();
		const c = chip.getBoundingClientRect();
		const n = name.getBoundingClientRect();
		const d = date.getBoundingClientRect();
		const v = getComputedStyle(root);
		return {
			sheet: Math.round(root.clientWidth - parseFloat(v.paddingLeft) - parseFloat(v.paddingRight)),
			content: [round(b.top + parseFloat(s.borderTopWidth) + parseFloat(s.paddingTop)), round(b.right - parseFloat(s.borderRightWidth) - parseFloat(s.paddingRight))],
			chip: [round(c.top), round(c.right), round(c.bottom)],
			name: [round(n.left), round(n.top), round(n.bottom)],
			date: [round(d.left), round(d.top)],
			line: round(line.getBoundingClientRect().height),
		};
	})()`);
	ctx.log(`${where}: the panel ${JSON.stringify(at)}`);
	ctx.expect(at !== null, true, `${where}: the banner, its chip, name and date, and the controls line are drawn`);
	if (at === null) return null;
	ctx.expect(
		Math.abs(at.chip[0] - at.content[0]) <= 1 && Math.abs(at.chip[1] - at.content[1]) <= 1,
		true,
		`${where}: the chip's top-right corner is the panel's content box's (${at.chip[0]}, ${at.chip[1]} against ${at.content[0]}, ${at.content[1]})`,
	);
	ctx.expect(at.name[1] < at.chip[2], true, `${where}: the name shares the chip's row (name top ${at.name[1]}, chip bottom ${at.chip[2]})`);
	ctx.expect(at.date[1] >= at.name[2] - 0.5, true, `${where}: the date sits under the name (${at.date[1]} against the name's foot ${at.name[2]})`);
	ctx.expect(Math.abs(at.date[0] - at.name[0]) <= 1.5, true, `${where}: the date starts where the name does (${at.date[0]} against ${at.name[0]})`);
	ctx.expect(Math.abs(at.line - 44) <= 0.5, true, `${where}: the controls line is 44px at rest (${at.line}px)`);
	const group = await footer(ctx);
	ctx.log(`${where}: the controls ${JSON.stringify(group)}`);
	expectControlsLine(ctx, group, where);
	return at;
}

/**
 * **The panel's rows** (`docs/features/snapshot-banner.md` § Owner amendment,
 * 2026-12-12): how many horizontal bands the chip, the heading line, the date
 * where it is drawn apart, and the controls line take, two of them one band
 * where their vertical extents overlap, and the panel's height as a multiple
 * of the controls line's, which is the row the amendment measures in: a ratio,
 * not a pixel count, so a theme's sizes do not move it. Read at rest, the
 * scroller at its top. Also the sheet's width, the container's content box.
 */
const PANEL_ROWS = `(() => {
	const root = ${ROOT};
	root.scrollTop = 0;
	const banner = root.querySelector(':scope > .sheetsmith-snapshot-banner');
	const line = root.querySelector(':scope > .sheetsmith-compare-controls');
	if (!banner || !line) return null;
	const drawn = (el) => el !== null && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
	const parts = [
		banner.querySelector('.sheetsmith-snapshot-chip'),
		banner.querySelector('.sheetsmith-snapshot-heading'),
		banner.querySelector(':scope > .sheetsmith-snapshot-meta'),
		line,
	].filter(drawn);
	const bands = [];
	for (const el of parts) {
		const r = el.getBoundingClientRect();
		const hit = bands.find((band) => r.top < band[1] - 0.5 && r.bottom > band[0] + 0.5);
		if (hit) {
			hit[0] = Math.min(hit[0], r.top);
			hit[1] = Math.max(hit[1], r.bottom);
		} else bands.push([r.top, r.bottom]);
	}
	const b = banner.getBoundingClientRect();
	const l = line.getBoundingClientRect();
	const s = getComputedStyle(root);
	return {
		rows: bands.length,
		ratio: Math.round(((Math.max(b.bottom, l.bottom) - Math.min(b.top, l.top)) / l.height) * 100) / 100,
		panel: Math.round(Math.max(b.bottom, l.bottom) - Math.min(b.top, l.top)),
		line: Math.round(l.height),
		sheet: Math.round(root.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)),
	};
})()`;

/**
 * The panel's paint against the tokens it names: the banner's computed fill and
 * edge beside a probe painted with `--background-secondary` and
 * `--background-modifier-border`, so the comparison is the theme's own.
 */
const panelPaint = (ctx) =>
	ctx.evaluate(`(() => {
		const banner = ${ROOT}.querySelector('.sheetsmith-snapshot-banner');
		const probe = banner.parentElement.createDiv();
		probe.style.cssText = 'position:absolute;visibility:hidden;background-color:var(--background-secondary);border:1px solid var(--background-modifier-border);border-radius:var(--radius-m)';
		const want = getComputedStyle(probe);
		const have = getComputedStyle(banner);
		const line = ${ROOT}.querySelector('.sheetsmith-compare-controls');
		const foot = getComputedStyle(line, '::before');
		const read = {
			fill: have.backgroundColor === want.backgroundColor,
			edge: have.borderTopColor === want.borderTopColor && have.borderTopWidth === '1px',
			radius: have.borderTopLeftRadius === want.borderTopLeftRadius,
			footFill: foot.backgroundColor === want.backgroundColor,
			footEdge: foot.borderBottomColor === want.borderBottomColor && foot.borderBottomWidth === '1px',
			footFillIsPanel: foot.backgroundColor === have.backgroundColor,
		};
		// **The footer's paint closes the panel as one box.** The ::before has no
		// rect of its own, so its edges are the line's less its computed insets;
		// a collapsed paint (its insets auto, 2px of side borders) reads as
		// edges far from the banner's. The first control starts where the
		// banner's own content does, the panel's inline padding in, and the
		// last ends where it ends.
		const b = banner.getBoundingClientRect();
		const l = line.getBoundingClientRect();
		const shown = [...line.children].filter((el) => getComputedStyle(el).display !== 'none');
		const first = shown[0];
		const last = shown.at(-1);
		const round = (n) => Math.round(n * 10) / 10;
		read.edges = {
			panel: [round(b.left), round(b.right)],
			foot: [round(l.left + parseFloat(foot.left)), round(l.right - parseFloat(foot.right))],
			panelContent: round(b.left + banner.clientLeft + parseFloat(have.paddingLeft)),
			panelContentEnd: round(b.right - parseFloat(have.borderRightWidth) - parseFloat(have.paddingRight)),
			firstControl: first ? round(first.getBoundingClientRect().left) : null,
			lastControl: last ? round(last.getBoundingClientRect().right) : null,
		};

		probe.remove();
		return read;
	})()`);

/** The banner's switch, the select in the label's place. */
const SWITCH = `${ROOT}.querySelector('.sheetsmith-snapshot-switch-select')`;

/**
 * The switch's heading block as drawn, in viewport px: the wrapper, the select
 * stretched over it, the name's face, the date line and its two spans, and the
 * chevron. The chevron is the wrapper's `::after`, which has no rect of its
 * own, so its box is placed from layout: its grid column starts after the
 * face's stack by the wrapper's column gap, the mark starts its own start
 * margin into that column, it is its computed size, centred
 * on the face's row and lifted by its own margin, and it is grown to the
 * rotated square's diagonal, which is what is painted.
 */
const HEADING_BLOCK = `(() => {
	const select = ${SWITCH};
	const wrapper = select?.closest('.sheetsmith-snapshot-switch') ?? null;
	const stack = wrapper?.querySelector('.sheetsmith-select-stack') ?? null;
	const face = wrapper?.querySelector('.sheetsmith-select-face') ?? null;
	const meta = wrapper?.querySelector(':scope > .sheetsmith-snapshot-meta') ?? null;
	if (!select || !wrapper || !stack || !face || !meta) return null;
	const rect = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
	const w = getComputedStyle(wrapper);
	const after = getComputedStyle(wrapper, '::after');
	const size = parseFloat(after.width) || 0;
	const painted = size * Math.SQRT2;
	const f = rect(face);
	const centreX = rect(stack).right + (parseFloat(w.columnGap) || 0) + (parseFloat(after.marginLeft) || 0) + size / 2;
	const centreY = f.top + f.height / 2 + (parseFloat(after.marginTop) || 0) / 2;
	return {
		wrapper: rect(wrapper),
		select: rect(select),
		face: f,
		meta: rect(meta),
		chevron: after.content === 'none' || size === 0 ? null : { left: centreX - painted / 2, right: centreX + painted / 2, top: centreY - painted / 2, bottom: centreY + painted / 2, x: centreX, y: centreY },
	};
})()`;

/**
 * **The chevron's gap from the name's ink**, the name as the engine cuts it
 * (`docs/features/snapshot-banner.md` § Phone width, item 3). Read per
 * character, never by one Range over the face's text: a Range reports the
 * whole untruncated name (897px against a 248px box, measured). The ink ends
 * after the last character whose end leaves room for the "…" in the face's
 * box, plus the "…"; where the name is not cut, after its last character. The
 * "…" is measured in the face's own font, inside it, and removed at once, and
 * only where the name is cut. **A probe in a whole name's face is a mutation
 * that moves what it measures**: the face is as wide as its text there, so the
 * probe widens it and its removal lays it out again, and a run at 1280 read
 * the name's column 0.259px narrower after it than the chevron, placed off the
 * column before it, had been (`lead` 4.259px). A cut name's face is capped by
 * the fit, so a probe there moves nothing; `drift` says so, run by run.
 * Also returns the width `view/switch-fit.ts` set, or '' where it set none;
 * where the name is cut, `next`, the advance of the first character the cut
 * left out, the one that with its "…" would not have fitted (null where the
 * name is whole), unrounded, since a limit adds it; `lead`, the chevron's
 * painted start past the name's column, both from the one read before
 * anything is appended, beside `gapToken`, the app's `--size-2-2` it should
 * equal (a card's gap, the chevron's start margin); and `drift`, how far the
 * name's column moved between that read and the last, which is 0 unless the
 * reading itself moved the layout.
 */
const NAME_INK_GAP = `(() => {
	const block = ${HEADING_BLOCK};
	const face = ${SWITCH}?.closest('.sheetsmith-snapshot-switch')?.querySelector('.sheetsmith-select-face') ?? null;
	const text = face?.firstChild ?? null;
	if (!block?.chevron || !face || !text || text.nodeType !== 3) return null;
	const stack = face.closest('.sheetsmith-select-stack');
	const stackRight = stack.getBoundingClientRect().right;
	const s = getComputedStyle(face);
	const left = face.getBoundingClientRect().left + face.clientLeft + parseFloat(s.paddingLeft);
	const right = left + face.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
	const truncated = face.scrollWidth > face.clientWidth;
	let ellipsis = 0;
	if (truncated) {
		const probe = document.createElement('span');
		probe.textContent = '\u2026';
		face.appendChild(probe);
		ellipsis = probe.getBoundingClientRect().width;
		probe.remove();
	}
	let ink = left;
	let next = null;
	const range = document.createRange();
	for (let at = 0; at < text.length; at++) {
		range.setStart(text, at);
		range.setEnd(text, at + 1);
		const end = range.getBoundingClientRect().right;
		if (end <= right - (truncated ? ellipsis : 0) + 0.5) ink = end;
		else {
			next = end - ink;
			break;
		}
	}
	if (truncated) ink += ellipsis;
	return {
		truncated,
		ink: Math.round(ink * 10) / 10,
		next: truncated ? next : null,
		lead: block.chevron.left - stackRight,
		drift: stack.getBoundingClientRect().right - stackRight,
		gapToken: parseFloat(getComputedStyle(face).getPropertyValue('--size-2-2')),
		chevron: Math.round(block.chevron.left * 10) / 10,
		gap: Math.round((block.chevron.left - ink) * 10) / 10,
		fitted: ${SWITCH}.closest('.sheetsmith-snapshot-switch').style.getPropertyValue('--sheetsmith-switch-name-width'),
	};
})()`;

/**
 * **One layout unit**: Chromium places boxes in 1/64px, so a track width the
 * stylesheet computes as a fraction (the chevron's `0.2071em` margin) lands up
 * to 1/64px off the sum of its computed parts. The only slack the switch's
 * geometry assertions allow.
 */
const LAYOUT_UNIT = 1 / 64;

/**
 * Whether the chevron starts a card's gap after the name's column, to one
 * layout unit, on a reading that did not move the column while it read.
 */
const keepsLead = (name) =>
	name !== null && Number.isFinite(name.gapToken) && name.gapToken > 0 && Math.abs(name.lead - name.gapToken) <= LAYOUT_UNIT && Math.abs(name.drift) <= LAYOUT_UNIT;

/**
 * The most the chevron may stand after the name's ink, cut or whole
 * (`docs/features/snapshot-banner.md` § Phone width, item 3), in px.
 */
const NAME_INK_ROOM = 8;

/**
 * Whether the chevron starts after the name's ink and at most
 * `NAME_INK_ROOM` past it: never over the ink, never a glyph of empty box
 * away. The one spelling of that bound, at every width the check reads.
 */
const inkGapHolds = (name) => name !== null && name.gap >= 0 && name.gap <= NAME_INK_ROOM;

/**
 * **The cut name's fit in every theme, the compare kept open**
 * (`view/switch-fit.ts`, "When it runs"). Each combination is switched to
 * live, which fires `css-change` and resizes nothing, so the reading straight
 * after the switch is the view's refit on that event and nothing else; then
 * the view redraws (`refresh`), which fits afresh in that theme, and the two
 * must be the same width with the chevron within 8px of the "…" in both. Then
 * the matrix puts the found theme back, live again, and the fit must be the
 * one the step started from. Before the refit listened for `css-change`, ITS
 * Theme at 380px read the chevron 19.7px after the "…".
 */
async function expectNameFitInEveryTheme(ctx, where) {
	const gapHolds = (name) => inkGapHolds(name) && name.truncated === true && name.fitted !== '';
	const say = (name) => `${name?.gap}px, fitted ${name?.fitted || 'none'}`;
	const before = await ctx.evaluate(NAME_INK_GAP);
	ctx.log(`${where}, the name's fit as the step drew it: ${JSON.stringify(before)}`);
	await withThemeMatrix(ctx, async (combo) => {
		const live = await ctx.evaluate(NAME_INK_GAP);
		await ctx.evaluate(`(() => { ${SHEET}.view.refresh(); return true; })()`);
		await wait(300);
		const drawn = await ctx.evaluate(NAME_INK_GAP);
		ctx.log(`${where} ${combo.name}: after the live switch ${JSON.stringify(live)}; redrawn ${JSON.stringify(drawn)}`);
		ctx.expect(gapHolds(live), true, `${where} ${combo.name}, switched live: the name is cut and fitted, the chevron at most ${NAME_INK_ROOM}px after its ink (${say(live)})`);
		ctx.expect(gapHolds(drawn), true, `${where} ${combo.name}, redrawn: the chevron at most ${NAME_INK_ROOM}px after the name's ink (${say(drawn)})`);
		ctx.expect(live?.fitted ?? null, drawn?.fitted ?? null, `${where} ${combo.name}: the refit on the switch is the width a redraw fits`);
	});
	const after = await ctx.evaluate(NAME_INK_GAP);
	ctx.log(`${where}, the found theme put back live: ${JSON.stringify(after)}`);
	ctx.expect(gapHolds(after), true, `${where}, the found theme put back live: the chevron at most ${NAME_INK_ROOM}px after the name's ink (${say(after)})`);
	ctx.expect(after?.fitted ?? null, before?.fitted ?? null, `${where}, the found theme put back live: the fit is the one the step drew`);
}

/**
 * The accessibility tree under what `elementExpr` yields, as the app's own
 * Chromium computes it: a remote handle to the element from `Runtime.evaluate`,
 * then `Accessibility.queryAXTree` for its subtree (`role` narrows it) or
 * `Accessibility.getPartialAXTree` for the element's own node. Each node comes
 * back as `{ role, name, value, description, ignored }`.
 */
async function axOf(ctx, elementExpr, { role = null, own = false } = {}) {
	const handle = await ctx.send('Runtime.evaluate', { expression: elementExpr, returnByValue: false });
	const objectId = handle?.result?.objectId;
	if (typeof objectId !== 'string') throw new Error(`No element to read the accessibility tree of: ${elementExpr}`);
	try {
		const reply = own
			? await ctx.send('Accessibility.getPartialAXTree', { objectId, fetchRelatives: false })
			: await ctx.send('Accessibility.queryAXTree', role === null ? { objectId } : { objectId, role });
		return (reply?.nodes ?? []).map((node) => ({
			role: node.role?.value ?? null,
			name: node.name?.value ?? null,
			value: node.value?.value ?? null,
			description: node.description?.value ?? null,
			ignored: node.ignored === true,
		}));
	} finally {
		await ctx.send('Runtime.releaseObject', { objectId }).catch(() => undefined);
	}
}

/** Whether box `outer` holds box `inner`, to the half pixel. */
const holds = (outer, inner) =>
	outer !== null && inner !== null && inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5 && inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5;

/**
 * How far box `outer` clears box `inner` on its nearest side, in px: the
 * least of the four gaps between their edges, negative where `inner` reaches
 * past `outer`.
 */
const clearance = (outer, inner) =>
	outer === null || inner === null
		? -Infinity
		: Math.min(inner.left - outer.left, outer.right - inner.right, inner.top - outer.top, outer.bottom - inner.bottom);

/** A box rounded to a tenth for a log line. */
const boxText = (box) => (box === null ? 'null' : `[${[box.left, box.top, box.right, box.bottom].map((n) => Math.round(n * 10) / 10).join(', ')}]`);

/**
 * Pick the option labelled `label` from the banner's switch: focus the select,
 * set its value and dispatch `change`, since its list is a native menu CDP
 * cannot press (the header's gap). Then wait for the compare to answer.
 */
async function pickSnapshot(ctx, label) {
	const picked = await ctx.evaluate(`(() => {
		const select = ${SWITCH};
		const option = [...(select?.options ?? [])].find((one) => one.text === ${JSON.stringify(label)});
		if (!option) return false;
		select.focus();
		select.value = option.value;
		select.dispatchEvent(new Event('change', { bubbles: true }));
		return true;
	})()`);
	if (!picked) throw new Error(`The banner's switch offered no ${label}.`);
	await until(
		async () => (await chrome(ctx)).live?.startsWith(`Comparing with ${label}:`) === true,
		OPEN_BOUND_MS,
		`Picking ${label} did not compare with it.`,
	);
	await wait(300);
}

/** Photograph the sheet's visible pane in every combination of the theme matrix. */
async function shootThemes(ctx, name) {
	await withThemeMatrix(ctx, async (combo) => {
		ctx.log(`shot ${await ctx.shotOf(ROOT, shotName(name, combo))}`);
	});
}

/**
 * The contrast of an element's text on the surface under it, off computed
 * styles: the text over the element's background and every one beneath it,
 * flattened down to the first opaque one (`groundOf`, `contrast.mjs`). A tag's
 * text is read the same way, on its own fill over its box, the box's 12% tint
 * counted where the box is an ancestor. Null where any colour or background
 * image in it does not read.
 */
const contrastOf = (ctx, elementExpr) =>
	ctx.evaluate(`(() => {
		${PAGE_HELPERS}
		const el = ${elementExpr};
		if (!el) return null;
		const ground = groundOf(el);
		const fore = readColour(getComputedStyle(el).color);
		return ground === null || fore === null ? null : contrastRatio(fore, ground);
	})()`);

/**
 * **Whether an element's text is exactly the theme's muted** (`docs/UI.md` §6:
 * on a theme surface the bar is the theme's own pair), through
 * `readsThemeMuted` (`contrast.mjs`). Null where the element is missing or a
 * colour does not read.
 */
const themeMutedOf = (ctx, elementExpr) =>
	ctx.evaluate(`(() => {
		${PAGE_HELPERS}
		const el = ${elementExpr};
		return el ? readsThemeMuted(el) : null;
	})()`);

export const checks = [
	{
		name: 'a window row enters compare: the banner, Level tagged Now 7, and the accent history icon',
		async run(ctx) {
			await enterCompare(ctx);
			ctx.expect(await ctx.evaluate(`${MODAL} === null`), true, 'the window closed');
			const said = await chrome(ctx);
			ctx.expect(said.label, 'Level 5', 'the banner label');
			// The date alone: the chip and the panel say it is a snapshot.
			ctx.expect(said.meta, 'November 20, 2026, 7:00 PM', 'the meta line');
			ctx.expect(/^Snapshot · .+ ago$/.test(said.chip ?? ''), true, `the chip reads Snapshot · … ago (${said.chip})`);
			ctx.expect(said.count, '10 changes', 'the count');
			// **A space each side of the dot**, as drawn: the suffix's rendered
			// text after the count's, and its leading space given a width.
			const words = await ctx.evaluate(`(() => {
				const button = ${CHANGES};
				const suffix = button.querySelector('.sheetsmith-compare-changes-suffix');
				const range = document.createRange();
				range.setStart(suffix.firstChild, 0);
				range.setEnd(suffix.firstChild, 1);
				return { text: button.querySelector('.sheetsmith-compare-changes-count').innerText + suffix.innerText, space: Math.round(range.getBoundingClientRect().width * 10) / 10 };
			})()`);
			ctx.expect(words.text, '10 changes · layout changed', 'Changes reads 10 changes · layout changed');
			ctx.expect(words.space > 0, true, `the space before the dot is drawn (${words.space}px)`);
			const paint = await panelPaint(ctx);
			ctx.log(`panel paint: ${JSON.stringify(paint)}`);
			ctx.expect(paint.fill && paint.footFill, true, "the banner and the footer are --background-secondary");
			ctx.expect(paint.edge && paint.footEdge, true, 'the banner and the footer have a 1px --background-modifier-border edge');
			ctx.expect(paint.radius, true, 'the banner is --radius-m at its top');
			ctx.expect(paint.footFillIsPanel, true, "the footer's fill is the panel's own computed fill");
			// **No native radio is drawn**, in any theme combination: each mode's radio is
			// a 1px clipped box, and the face beside it carries the state.
			await withThemeMatrix(ctx, async (combo) => {
				const radios = await ctx.evaluate(`[...${ROOT}.querySelectorAll('.sheetsmith-compare-mode-radio')].map((radio) => {
					const r = radio.getBoundingClientRect();
					const s = getComputedStyle(radio);
					return { width: r.width, height: r.height, clipped: s.clip !== 'auto', appearance: s.appearance };
				})`);
				ctx.log(`${combo.name}: the mode radios ${JSON.stringify(radios)}`);
				ctx.expect(radios.length, 2, `${combo.name}: two mode radios`);
				ctx.expect(radios.every((one) => one.width <= 1 && one.height <= 1 && one.clipped && one.appearance === 'none'), true, `${combo.name}: no native radio circle is drawn`);
			});
			// **One box**: the footer's edges are the banner's, and its controls
			// run from the panel's content start to its content end.
			const { panel, foot, panelContent, panelContentEnd, firstControl, lastControl } = paint.edges;
			ctx.expect(
				Math.abs(panel[0] - foot[0]) <= 1 && Math.abs(panel[1] - foot[1]) <= 1,
				true,
				`the footer's left and right edges line up with the panel's (${foot.join('–')} against ${panel.join('–')})`,
			);
			ctx.expect(
				firstControl !== null && Math.abs(firstControl - panelContent) <= 1,
				true,
				`the first control starts where the panel's content does (${firstControl} against ${panelContent})`,
			);
			ctx.expect(
				lastControl !== null && Math.abs(lastControl - panelContentEnd) <= 1,
				true,
				`Back to now ends where the panel's content does (${lastControl} against ${panelContentEnd})`,
			);
			ctx.expect(
				await ctx.evaluate(`(() => { const h = ${HISTORY}; return h.classList.contains('is-active') && h.getAttribute('aria-label'); })()`),
				'Back to now',
				'the history icon is active and named Back to now',
			);
			ctx.expect(
				await ctx.evaluate(`${cellOf('Level')}?.querySelector('.sheetsmith-compare-mark')?.textContent ?? null`),
				'Now 7',
				'Level is tagged Now 7',
			);
			// A Pool's tag sits inside the Pool at its bottom inline end, above
			// the bar, over nothing (owner, the land stop's second ruling).
			await poolTagReading(ctx, 'desktop');
			// A whole-component mark sits on the component's own frame, as on a
			// Card: the outline wraps the box, never the label strip above it,
			// and the tag hangs at the frame's foot, not below the cell.
			for (const [label, frame] of [['Forms', '.sheetsmith-placed-box'], ['Inventory', '.sheetsmith-table-box']]) {
				const placed = await ctx.evaluate(`(() => {
					const cell = ${cellOf(label)};
					const box = cell?.querySelector('.sheetsmith-compare-changed');
					const tag = cell?.querySelector('.sheetsmith-compare-mark');
					if (!box || !tag) return null;
					const b = box.getBoundingClientRect();
					const t = tag.getBoundingClientRect();
					return { frame: box.matches(${JSON.stringify(frame)}), straddles: t.top < b.bottom && t.bottom > b.bottom };
				})()`);
				ctx.log(`${label} whole mark: ${JSON.stringify(placed)}`);
				ctx.expect(placed?.frame ?? null, true, `${label}'s outline is on its frame`);
				ctx.expect(placed?.straddles ?? null, true, `${label}'s tag straddles the frame's bottom edge`);
				// The whole frame and its tag, clear of the status bar.
				const shot = await ctx.frameShotOf(`${cellOf(label)}?.querySelector('.sheetsmith-compare-changed')`, `compare-whole-marks-${label.toLowerCase()}`, {
					tag: `${cellOf(label)}?.querySelector('.sheetsmith-compare-mark')`,
				});
				ctx.log(`shot ${shot?.file ?? null} ${JSON.stringify(shot?.inside ?? null)}`);
				ctx.expect(shot?.inside?.tag ?? null, true, `${label}'s shot holds its tag`);
			}
			await shootThemes(ctx, 'compare');
			// Desktop: the count and the arrows at the line's start, the modes
			// and Back to now at its end.
			const group = await footer(ctx);
			ctx.log(`desktop controls: ${JSON.stringify(group)}`);
			expectControlsLine(ctx, group, 'desktop');
			// Desktop: the controls line stays at the top of the real scroller,
			// in a viewport of a fixed height, so a taller window cannot take the
			// scroll room away (vault run 8: 945/912 left 33px, under the line's
			// own offset). The window's width is kept.
			const width = await ctx.evaluate('window.innerWidth');
			await ctx.send('Emulation.setDeviceMetricsOverride', { width, height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
			try {
				await wait(400);
				const sticky = await stickyReading(ctx, 'desktop');
				ctx.expect(sticky.scrolls, true, 'the sheet scrolls on desktop');
				if (sticky.scrolls) {
					ctx.expect(sticky.scrollTop > 0, true, 'the scroller moved');
					ctx.expect(Math.abs(sticky.lineTop - sticky.visibleTop) <= 1, true, `after scrolling to the foot the line's top is the scroller's visible top (${sticky.lineTop} against ${sticky.visibleTop})`);
					ctx.expect(sticky.covered, false, 'nothing covers the line');
				}
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await wait(400);
			}
		},
	},
	{
		name: 'one level change marks only Level: the derived numbers read their old values, and a derived press says now',
		async run(ctx) {
			await enterCompare(ctx);
			for (const label of ['Saving throws', 'Proficiency bonus', 'Initiative']) {
				ctx.expect(
					await ctx.evaluate(`${cellOf(label)}?.querySelector('.sheetsmith-compare-changed, .sheetsmith-compare-mark') === null`),
					true,
					`${label} is unmarked`,
				);
			}
			ctx.expect(
				await ctx.evaluate(`${cellOf('Initiative')}?.querySelector('[data-sheetsmith-published]')?.textContent?.trim() ?? null`),
				'+9',
				'Initiative reads its Level 5 number, Bear included',
			);
			await clickAt(
				ctx,
				`${cellOf('Saving throws')}?.querySelector('[data-sheetsmith-compare-part="DEX"] [data-sheetsmith-published]')`,
				'the Saving throws DEX number',
			);
			const popover = await until(
				() => ctx.evaluate(`document.querySelector('.sheetsmith-popover')?.textContent ?? null`),
				OPEN_BOUND_MS,
				'No popover opened on the derived number.',
			);
			ctx.expect(popover.startsWith('Now: '), true, `the popover reads its current value (${popover})`);
			ctx.expect((await chrome(ctx)).live === BLOCKED, false, 'the read-only sentence was not said');
			ctx.log(`shot ${await ctx.shotOf(cellOf('Saving throws'), 'compare-derived')}`);
			await escape(ctx);
			await wait(300);
			ctx.expect(await ctx.evaluate(`document.querySelector('.sheetsmith-popover') === null`), true, 'Esc closed the popover');
			ctx.expect(await comparing(ctx), true, 'and the sheet is still comparing');
		},
	},
	{
		name: 'the layout changed since: the old formula, the frozen Track, the Changes list, and the added parts dimmed',
		async run(ctx) {
			await enterCompare(ctx);
			ctx.expect(
				await ctx.evaluate(`${cellOf('Armor class')}?.querySelector('[data-sheetsmith-published]')?.textContent?.trim() ?? null`),
				// Signed, as the live card signs it: a Card's number is signed unless
				// its config says `signed: false`, and neither layout says so.
				'+12',
				'Armor class reads +12 under the old formula',
			);
			ctx.expect(
				await ctx.evaluate(`${cellOf('Armor class')}?.querySelector('.sheetsmith-compare-mark, .sheetsmith-compare-changed') ?? null`),
				null,
				'Armor class is unmarked',
			);
			ctx.expect(
				JSON.stringify(await ctx.evaluate(`[...(${cellOf('Spell slots')}?.querySelectorAll('.sheetsmith-track-row-name') ?? [])].map((name) => name.value ?? name.textContent)`)),
				JSON.stringify(['1st', '2nd']),
				'Spell slots draws its frozen rows, 1st and 2nd, with no 3rd',
			);
			// The strip's five lines, now the Changes list's layout section, uncapped.
			const listed = await changesList(ctx);
			ctx.log(`layout section: ${JSON.stringify(listed.layout)}`);
			ctx.expect(listed.heading, 'Layout changed since this snapshot', 'the layout section heading');
			ctx.expect(
				JSON.stringify(listed.layout),
				JSON.stringify(['Armor class: formula changed', 'Spell slots: settings changed, shown as they were', 'Speed: removed', 'Notes: removed', 'Functions changed']),
				'the layout section lists the five lines, in order, uncapped',
			);
			const open = { strip: listed.layout };
			for (const label of ['Inspiration', 'Notes']) {
				ctx.expect(
					await ctx.evaluate(`${cellOf(label)}?.querySelector('.sheetsmith-compare-placeholder.sheetsmith-compare-layout-added')?.textContent ?? null`),
					`${label}Added since this snapshot`,
					`${label} is drawn as added since`,
				);
			}
			ctx.expect(
				await ctx.evaluate(`${cellOf('Abilities')}?.querySelector('[data-sheetsmith-compare-part="WIS"]')?.classList.contains('sheetsmith-compare-layout-added') ?? null`),
				true,
				'Abilities draws WIS dimmed',
			);
			ctx.expect(
				open.strip.some((line) => line.includes('WIS') || line.includes('Abilities')),
				false,
				'the strip does not name WIS',
			);
			ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-layout')}`);
		},
	},
	{
		name: 'Next opens the Features tab by itself, and records read struck, Now removed and changed',
		async run(ctx) {
			await enterCompare(ctx);
			// Another sheet on this layout repeats the Tab set's region ids, which
			// is what once sent Next's tab press to the wrong sheet: logged, so a
			// failure here says whether one was open.
			// Each one named by the leaf holding it, so a second says what it is.
			const panels = await ctx.evaluate(`[...document.querySelectorAll('[id="sheetsmith-panel-book-1"]')].map((panel) => {
				const leaf = app.workspace.getLeavesOfType('sheetsmith-sheet').concat(app.workspace.getLeavesOfType('sheetsmith-snapshot')).find((one) => one.view?.containerEl?.contains(panel));
				return {
					runner: ${ROOT}.contains(panel),
					view: leaf?.view?.getViewType?.() ?? null,
					file: leaf?.view?.file?.path ?? null,
					shown: panel.closest('.workspace-leaf')?.isShown?.() ?? null,
				};
			})`);
			ctx.log(`Features panels in the window: ${panels.length} ${JSON.stringify(panels)}`);
			// The places in reading order: Level, Abilities DEX, Hit points, Forms,
			// Inventory, then Second wind, the first record, on the sixth press.
			const where = () =>
				ctx.evaluate(`(() => {
					const at = document.activeElement;
					const record = at?.closest('.sheetsmith-record');
					return {
						mine: ${ROOT}.contains(at),
						component: at?.closest('[data-sheetsmith-component]')?.getAttribute('data-sheetsmith-component') ?? null,
						record: record
							? (() => {
									const slot = record.querySelector('[data-sheetsmith-compare-name]');
									const input = slot?.querySelector('input');
									if (input) return input.value;
									const copy = slot?.cloneNode(true);
									copy?.querySelectorAll('.sheetsmith-sr-only').forEach((said) => said.remove());
									return copy?.textContent?.trim() ?? '';
								})()
							: null,
					};
				})()`);
			let focused = null;
			let presses = 0;
			while (presses < 10) {
				await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next change"]')`, 'Next change');
				presses += 1;
				await wait(300);
				focused = await where();
				ctx.log(`Next ${presses}: ${JSON.stringify(focused)}`);
				ctx.expect((await chrome(ctx)).count, `${presses} of 10`, `Changes reads ${presses} of 10`);
				if (focused.record !== null) break;
			}
			ctx.expect(focused?.record !== null, true, 'a record is focused');
			ctx.expect(focused?.mine, true, "the focused record is on the runner's own sheet");
			ctx.expect(presses, 6, 'the first record is the sixth place');
			ctx.expect(focused?.record, 'Second wind', 'and it is Second wind');
			// The record's name from its input where it is one (a live record's
			// name is a field, so its text is empty), else its text, and the
			// hidden words a compare says beside it apart.
			const records = await ctx.evaluate(`[...${cellOf('Class features')}.querySelectorAll('.sheetsmith-record')].map((record) => ({
				name: (() => {
					const slot = record.querySelector('[data-sheetsmith-compare-name]');
					const input = slot?.querySelector('input');
					if (input) return input.value;
					const copy = slot?.cloneNode(true);
					copy?.querySelectorAll('.sheetsmith-sr-only').forEach((said) => said.remove());
					return copy?.textContent?.trim() ?? '';
				})(),
				said: record.querySelector('[data-sheetsmith-compare-name] .sheetsmith-sr-only')?.textContent?.trim() ?? '',
				struck: record.classList.contains('sheetsmith-compare-struck'),
				removed: record.classList.contains('sheetsmith-compare-removed'),
				tag: record.querySelector(':scope > .sheetsmith-compare-mark, :scope > [data-sheetsmith-compare-row] > .sheetsmith-compare-mark')?.textContent ?? null,
				tagName: record.querySelector(':scope > .sheetsmith-compare-mark, :scope > [data-sheetsmith-compare-row] > .sheetsmith-compare-mark')?.getAttribute('aria-label') ?? null,
				outlined: getComputedStyle(record).outlineStyle !== 'none' && getComputedStyle(record).outlineWidth !== '0px',
				dashed: getComputedStyle(record).borderTopStyle === 'dashed',
			}))`);
			ctx.log(`records ${JSON.stringify(records)}`);
			// In the drawn order: Second wind, Action surge, Extra attack, Tough
			// (Now removed), Maneuver, Maneuver (struck), Indomitable (struck).
			const names = records.map((one) => one.name);
			ctx.expect(JSON.stringify(names), JSON.stringify(['Second wind', 'Action surge', 'Extra attack', 'Tough', 'Maneuver', 'Maneuver', 'Indomitable']), 'the records in drawn order');
			ctx.expect(JSON.stringify(records.map((one, at) => (one.struck ? at : -1)).filter((at) => at >= 0)), JSON.stringify([5, 6]), 'the second Maneuver and Indomitable are struck');
			ctx.expect(JSON.stringify(records.filter((one) => one.struck).map((one) => one.said)), JSON.stringify(['Not in this snapshot', 'Not in this snapshot']), 'each struck one says Not in this snapshot');
			ctx.expect(JSON.stringify(records.filter((one) => one.removed).map((one) => one.name)), JSON.stringify(['Tough']), 'Tough alone is removed since');
			// Drawn as it was: no dashed edge, no hidden words; its tag's name says it.
			const tough = records.find((one) => one.removed);
			ctx.expect(tough?.dashed ?? null, false, 'Tough has no dashed outline');
			ctx.expect(tough?.said ?? null, '', 'Tough carries no hidden words at its name');
			ctx.expect(tough?.tagName ?? null, 'Tough: now removed', "Tough's tag is named Tough: now removed");
			// A struck record strikes its name and field values, never a field's
			// label. A strike set on an ancestor is drawn through the label without
			// showing in its own computed style, so the label is read with every
			// ancestor up to the record, and the value beside it must be struck.
			const labels = await ctx.evaluate(`[...${cellOf('Class features')}.querySelectorAll('.sheetsmith-compare-struck .sheetsmith-record-field')].map((field) => {
				const label = field.querySelector(':scope > .sheetsmith-card-abbreviation');
				const record = field.closest('.sheetsmith-record');
				const lines = [];
				for (let at = label; at && at !== record; at = at.parentElement) lines.push(getComputedStyle(at).textDecorationLine);
				const value = field.querySelector('input') ?? [...field.children].find((child) => child !== label);
				return {
					label: label?.textContent ?? null,
					labelLines: lines,
					value: value ? getComputedStyle(value).textDecorationLine : null,
				};
			})`);
			ctx.log(`struck field labels and values: ${JSON.stringify(labels)}`);
			ctx.expect(labels.length > 0, true, 'the struck records draw fields');
			for (const one of labels) {
				ctx.expect(one.labelLines.every((line) => !line.includes('line-through')), true, `a struck record's field label ${one.label} is not struck, nor anything around it (${one.labelLines.join(', ')})`);
				ctx.expect(one.value?.includes('line-through') ?? false, true, `the value beside ${one.label} is struck (${one.value})`);
			}
			ctx.expect(tough?.outlined ?? null, false, 'Tough has no outline, which on a record means different now');
			// Inside its row, centred on it, ending one normal gap before the
			// row's reserved delete slot, and meeting nothing in the row: no
			// field value, not the name, and no control, hidden ones included.
			const inRow = await ctx.evaluate(`(() => {
				const record = ${cellOf('Class features')}.querySelector('.sheetsmith-compare-removed');
				const row = record?.querySelector('[data-sheetsmith-compare-row]');
				const tag = row?.querySelector(':scope > .sheetsmith-compare-mark');
				if (!row || !tag) return null;
				const r = row.getBoundingClientRect();
				const t = tag.getBoundingClientRect();
				const meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
				const contents = [...row.querySelectorAll('.sheetsmith-record-field, .sheetsmith-record-name, input, select, button:not(.sheetsmith-compare-mark)')]
					.filter((el) => !tag.contains(el) && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0);
				const hits = contents.filter((el) => meets(el.getBoundingClientRect(), t)).map((el) => el.className || el.tagName);
				const slot = row.querySelector('.sheetsmith-record-remove');
				const s = slot?.getBoundingClientRect() ?? null;
				const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
				return {
					row: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
					tag: [Math.round(t.left), Math.round(t.top), Math.round(t.width), Math.round(t.height)],
					inside: t.left >= r.left - 0.5 && t.right <= r.right + 0.5 && t.top >= r.top - 0.5 && t.bottom <= r.bottom + 0.5,
					centred: Math.abs((t.top + t.bottom) / 2 - (r.top + r.bottom) / 2) <= 1,
					slot: s ? [Math.round(s.left), Math.round(s.width), getComputedStyle(slot).visibility] : null,
					gap,
					beforeSlot: s !== null && Math.abs(s.left - gap - t.right) <= 1,
					hits,
					furthest: Math.round(Math.max(...contents.map((el) => el.getBoundingClientRect().right))),
				};
			})()`);
			ctx.log(`Tough's tag in its row: ${JSON.stringify(inRow)}`);
			ctx.expect(inRow?.inside ?? null, true, "Tough's tag lies inside its row");
			ctx.expect(inRow?.centred ?? null, true, "Tough's tag is centred on its row");
			ctx.expect(inRow?.beforeSlot ?? null, true, "Tough's tag ends one gap before its row's delete slot");
			ctx.expect(inRow?.hits ?? null, [], "Tough's tag meets none of its row's values");
			ctx.expect(
				JSON.stringify(records.filter((one) => one.tag !== null).map((one) => [one.name, one.tag])),
				JSON.stringify([['Second wind', 'Changed'], ['Tough', 'Now removed']]),
				'Second wind is tagged Changed and Tough Now removed, and no other',
			);
			// No mark changes layout (docs/UI.md § Compare): every marked record
			// has the border, padding and margin an unmarked one has.
			const edges = await ctx.evaluate(`[...${cellOf('Class features')}.querySelectorAll('.sheetsmith-record')].map((record) => {
				const style = getComputedStyle(record);
				return ['top', 'right', 'bottom', 'left'].map((side) => [style.getPropertyValue('border-' + side + '-width'), style.getPropertyValue('padding-' + side), style.getPropertyValue('margin-' + side)].join(' ')).join(' | ');
			})`);
			ctx.log(`record edges ${JSON.stringify(edges)}`);
			ctx.expect(new Set(edges).size, 1, 'a marked record and an unmarked one have the same box edges');
			/*
			 * Every combination's readings first, then the assertions, so one
			 * shortfall never hides the rest. **Struck text is the theme's own
			 * muted on the record's theme surface** (`docs/UI.md` §6, owner
			 * ruling 2026-12-19): it must be exactly that colour and read what
			 * that pair reads, never a floor of our own, so ITS Theme light's
			 * 4.23:1 passes and a raised colour leaking onto the record fails.
			 */
			const struckName = `(() => { const name = ${cellOf('Class features')}.querySelector('.sheetsmith-compare-struck .sheetsmith-record-name'); return name?.querySelector('input') ?? name; })()`;
			const readings = [];
			await withThemeMatrix(ctx, async (combo) => {
				// The struck name's own text: muted as a placeholder is, on the record's surface.
				const muted = await themeMutedOf(ctx, struckName);
				const tag = await contrastOf(ctx, `${cellOf('Class features')}.querySelector('.sheetsmith-compare-mark')`);
				const gone = await contrastOf(ctx, `${cellOf('Class features')}.querySelector('.sheetsmith-compare-removed .sheetsmith-compare-mark')`);
				ctx.log(`struck record text ${muted?.ratio ?? null}:1, record tag text ${tag}:1, Now removed tag text ${gone}:1 (${combo.name}); muted ${JSON.stringify(muted)}`);
				readings.push({ combo: combo.name, muted, tag, gone });
			});
			ctx.expect(readings.length, 4, 'every theme combination was read');
			ctx.expect(
				readings.filter(({ muted }) => !isThemeMuted(muted)).map(({ combo, muted }) => `${combo} ${JSON.stringify(muted)}`),
				[],
				'struck record text reads exactly the theme\'s muted',
			);
			const missed = [];
			const hold = (ok, what) => {
				if (!ok) missed.push(what);
			};
			for (const { combo, tag, gone } of readings) {
				hold(gone !== null && gone >= 4.5, `the Now removed tag measures at least 4.5:1 on its fill in ${combo} (${gone})`);
				hold(tag !== null && tag >= 4.5, `a record's tag measures at least 4.5:1 on its fill in ${combo} (${tag})`);
			}
			ctx.expect(missed, [], 'record tags in every theme combination');
			// Every record, Second wind through Indomitable, and both tags. The
			// Record set's placed box scrolls its records inside the Book's three
			// rows, so no one frame of the page holds all seven: the box is shot at
			// its top and again scrolled to its foot, and each record must be whole
			// in one of the two.
			const record = (at) => `[...${cellOf('Class features')}.querySelectorAll('.sheetsmith-record')][${at}]`;
			const parts = Object.fromEntries(records.map((one, at) => [`${at} ${one.name}`, record(at)]));
			const innerScroller = `(() => { let at = ${record(records.length - 1)}?.parentElement; while (at && !(/(auto|scroll)/.test(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight + 1)) at = at.parentElement; return at && ${cellOf('Class features')}.contains(at) ? at : null; })()`;
			await ctx.evaluate(`(() => { const box = ${innerScroller}; if (box) box.scrollTop = 0; return true; })()`);
			const top = await ctx.frameShotOf(cellOf('Class features'), 'compare-records', {
				...parts,
				changedTag: `${cellOf('Class features')}.querySelector('.sheetsmith-compare-changed > .sheetsmith-compare-mark')`,
				removedTag: `${cellOf('Class features')}.querySelector('.sheetsmith-compare-removed .sheetsmith-compare-mark')`,
			});
			ctx.log(`shot ${top?.file ?? null} ${JSON.stringify(top?.inside ?? null)}`);
			const inner = await ctx.evaluate(`(() => { const box = ${innerScroller}; if (!box) return false; box.scrollTop = box.scrollHeight; return true; })()`);
			ctx.log(`the records scroll inside their box: ${inner}`);
			await wait(200);
			const foot = inner
				? await ctx.frameShotOf(cellOf('Class features'), 'compare-records-foot', {
						...parts,
						removedTag: `${cellOf('Class features')}.querySelector('.sheetsmith-compare-removed .sheetsmith-compare-mark')`,
					})
				: null;
			if (foot) ctx.log(`shot ${foot.file} ${JSON.stringify(foot.inside)}`);
			const unseen = Object.keys(parts).filter((name) => !top?.inside?.[name] && !foot?.inside?.[name]);
			ctx.expect(unseen, [], 'every record is whole in the records shots');
			ctx.expect(top?.inside?.changedTag ?? null, true, "Second wind's tag is in the records shot");
			ctx.expect(Boolean(top?.inside?.removedTag || foot?.inside?.removedTag), true, "Tough's Now removed tag is in a records shot");
			await ctx.evaluate(`(() => { const box = ${innerScroller}; if (box) box.scrollTop = 0; return true; })()`);
		},
	},
	{
		name: "a tag reads at least 4.5:1 on its fill in every theme combination, and forced colors keeps every mark's shape",
		async run(ctx) {
			await enterCompare(ctx);
			const level = `${cellOf('Level')}.querySelector('.sheetsmith-compare-mark')`;
			// Every combination read first, then asserted, so one shortfall never hides the rest.
			const levels = [];
			await withThemeMatrix(ctx, async (combo) => {
				const tag = await contrastOf(ctx, level);
				ctx.log(`Level tag text ${tag}:1 (${combo.name})`);
				levels.push({ combo: combo.name, tag });
			});
			ctx.expect(levels.length, 4, 'every theme combination was read');
			ctx.expect(
				levels.filter(({ tag }) => tag === null || tag < 4.5).map(({ combo, tag }) => `${combo} ${tag}`),
				[],
				"Level's tag measures at least 4.5:1 on its fill in every theme combination",
			);
			// The struck and removed records are in the Features tab: open it first.
			for (let press = 0; press < 10; press++) {
				if (await ctx.evaluate(`document.activeElement?.closest('.sheetsmith-record') != null`)) break;
				await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next change"]')`, 'Next change');
				await wait(200);
			}
			await ctx.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
			try {
				await wait(300);
				const marks = await ctx.evaluate(`(() => {
					const changed = ${cellOf('Level')}.querySelector('.sheetsmith-compare-changed') ?? ${cellOf('Level')}.closest('.sheetsmith-compare-changed');
					const struck = ${cellOf('Class features')}.querySelector('.sheetsmith-compare-struck .sheetsmith-record-name');
					const removed = ${cellOf('Class features')}.querySelector('.sheetsmith-compare-removed .sheetsmith-compare-mark');
					// The system highlight as this emulation resolves it, read off a
					// throwaway element rather than spelt, and removed at once.
					const reference = document.body.createDiv();
					reference.style.outline = '1px solid Highlight';
					const highlight = getComputedStyle(reference).outlineColor;
					reference.remove();
					return {
						forced: matchMedia('(forced-colors: active)').matches,
						outline: changed ? getComputedStyle(changed).outlineStyle + ' ' + getComputedStyle(changed).outlineWidth : null,
						outlineColor: changed ? getComputedStyle(changed).outlineColor : null,
						highlight,
						struck: struck ? getComputedStyle(struck).textDecorationLine : null,
						removed: removed ? getComputedStyle(removed).display : null,
					};
				})()`);
				ctx.log(`forced colors ${JSON.stringify(marks)}`);
				ctx.expect(marks.forced, true, 'forced colors is emulated');
				ctx.expect(marks.outline !== null && !marks.outline.startsWith('none') && !marks.outline.endsWith(' 0px'), true, `a changed box keeps its outline (${marks.outline})`);
				ctx.log(`changed box outline-color ${marks.outlineColor}, system Highlight ${marks.highlight}`);
				ctx.expect(marks.outlineColor, marks.highlight, 'the changed box outline is the system Highlight colour');
				ctx.expect(marks.struck?.includes('line-through') ?? false, true, `a struck record keeps its line-through (${marks.struck})`);
				// A removed record's mark is its tag, a word, which forced colors keeps.
				ctx.expect(marks.removed !== null && marks.removed !== 'none', true, `a removed record keeps its Now removed tag (${marks.removed})`);
				ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-forced-colors')}`);
			} finally {
				await ctx.send('Emulation.setEmulatedMedia', { features: [] });
			}
		},
	},
	{
		name: 'Clean shows the snapshot as it was, Bear tint included, and Marked hides the form again',
		async run(ctx) {
			await enterCompare(ctx);
			// Where Level and the panel's foot sit in the sheet's own scroll,
			// so a scroll a press makes does not read as a move.
			const tops = () =>
				ctx.evaluate(`(() => {
					const root = ${ROOT};
					const at = (el) => el ? Math.round((el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop) * 10) / 10 : null;
					const line = root.querySelector('.sheetsmith-compare-controls');
					const foot = line ? Math.round((line.getBoundingClientRect().bottom - root.getBoundingClientRect().top + root.scrollTop) * 10) / 10 : null;
					return { level: at(${cellOf('Level')}), panel: foot };
				})()`);
			const shown = await tops();
			await chooseMode(ctx, 'Clean');
			const said = await chrome(ctx);
			ctx.expect(said.mode, 'Clean', 'Clean is checked');
			ctx.expect(said.count, '10 changes', 'the count still reads 10 changes');
			ctx.expect(said.live, 'Marks hidden', 'the region says Marks hidden');
			const hidden = await tops();
			ctx.log(`Level and panel foot: shown ${JSON.stringify(shown)}, hidden ${JSON.stringify(hidden)}`);
			ctx.expect(shown.level !== null && shown.panel !== null, true, "Level and the panel's foot are drawn");
			ctx.expect(Math.abs(hidden.level - shown.level) <= 1 && Math.abs(hidden.panel - shown.panel) <= 1, true, "Clean moves neither Level nor the panel's foot");
			ctx.expect(await ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-compare-key') === null`), true, 'no key exists');
			ctx.expect(
				await ctx.evaluate(`[...${ROOT}.querySelectorAll('.sheetsmith-compare-struck')].every((el) => getComputedStyle(el).display === 'none')`),
				true,
				'struck records are gone',
			);
			ctx.expect(
				await ctx.evaluate(`[...${ROOT}.querySelectorAll('.sheetsmith-compare-mark')].every((el) => getComputedStyle(el).visibility === 'hidden')`),
				true,
				'no compare tag shows',
			);
			ctx.expect(
				await ctx.evaluate(`getComputedStyle(${cellOf('Abilities')}.querySelector('[data-sheetsmith-compare-part="WIS"]')).visibility`),
				'hidden',
				'WIS keeps its space, unseen',
			);
			ctx.expect(
				await ctx.evaluate(`(() => { const tag = ${cellOf('Initiative')}?.querySelector('.sheetsmith-in-play-mark[aria-hidden="true"]'); return tag && getComputedStyle(tag).display !== 'none' ? tag.textContent : null; })()`),
				'Bear',
				'Initiative shows Bear’s tag',
			);
			await shootThemes(ctx, 'compare-marks-hidden');
			await chooseMode(ctx, 'Marked');
			const again = await tops();
			ctx.log(`Level and panel foot with marks back: ${JSON.stringify(again)}`);
			ctx.expect(Math.abs(again.level - shown.level) <= 1 && Math.abs(again.panel - shown.panel) <= 1, true, 'choosing Marked again moves neither');
			ctx.expect((await chrome(ctx)).live, 'Marks shown', 'the region says Marks shown');
			ctx.expect(
				await ctx.evaluate(`(() => { const tag = ${cellOf('Initiative')}?.querySelector('.sheetsmith-in-play-mark[aria-hidden="true"]'); return tag === null || getComputedStyle(tag).display === 'none'; })()`),
				true,
				'Bear’s tag steps aside again',
			);
			ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-marks-shown')}`);
		},
	},
	{
		name: 'read-only: a typed 9 and Enter on Level change nothing and say why; the steppers are inert; no trigger bar',
		async run(ctx) {
			const before = noteBytes(ctx, note);
			await enterCompare(ctx);
			await clickAt(ctx, `${cellOf('Level')}?.querySelector('input')`, 'the Level field');
			await key(ctx, '9', 'Digit9', 57, '9');
			await enter(ctx);
			await wait(300);
			ctx.expect(await ctx.evaluate(`${cellOf('Level')}?.querySelector('input')?.value ?? null`), '5', 'Level still reads 5');
			ctx.expect((await chrome(ctx)).live, BLOCKED, 'the live region says why');
			ctx.expect(
				await ctx.evaluate(`[...${cellOf('Hit points')}.querySelectorAll('.sheetsmith-pool-step')].every((el) => el.closest('[inert]') !== null)`),
				true,
				'the Hit points steppers are inert',
			);
			ctx.expect(await ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-triggers') === null`), true, 'no trigger bar');
			ctx.expect((await settle(ctx, note)).equals(before), true, 'the note is unchanged');
		},
	},
	{
		name: 'an outside change to the note redraws the compare against it, and writes nothing more',
		async run(ctx) {
			await enterCompare(ctx);
			const written = await ctx.evaluate(`(async () => {
				const file = app.vault.getFileByPath(${JSON.stringify(note)});
				const text = (await app.vault.read(file)).replace(/(## Level\\n+\`\`\`sheet\\nvalue: )7/, '$18');
				await app.vault.modify(file, text);
				return text;
			})()`);
			await until(
				() => ctx.evaluate(`${cellOf('Level')}?.querySelector('.sheetsmith-compare-mark')?.textContent === 'Now 8'`),
				WRITE_BOUND_MS,
				'The compare did not redraw with Level tagged Now 8.',
			);
			ctx.expect((await settle(ctx, note)).toString('utf8'), written, 'the note is exactly what the check wrote');
		},
	},
	{
		name: "the banner's switch lists the snapshots by month, newest first, and a pick compares in place on the same focused select",
		async run(ctx) {
			const before = { note: sha256(noteBytes(ctx, note)), level5: sha256(noteBytes(ctx, LEVEL_5)), session12: sha256(noteBytes(ctx, SESSION_12)) };
			await enterCompare(ctx);
			const list = await ctx.evaluate(`(() => {
				const select = ${SWITCH};
				if (!select) return null;
				return {
					groups: [...select.querySelectorAll('optgroup')].map((group) => group.label),
					options: [...select.options].map((option) => option.parentElement.label + ' / ' + option.text),
					chosen: select.options[select.selectedIndex]?.text ?? null,
					name: select.labels?.[0]?.textContent ?? null,
				};
			})()`);
			ctx.log(`the switch: ${JSON.stringify(list)}`);
			ctx.expect(list?.groups ?? null, ['December 2026', 'November 2026'], 'the month groups, newest first');
			ctx.expect(list?.options ?? null, ['December 2026 / Session 12', 'November 2026 / Level 5'], 'the options, newest first, each in its month');
			ctx.expect(list?.chosen ?? null, 'Level 5', 'the compared snapshot is chosen');
			ctx.expect(list?.name ?? null, 'Compare with', 'the select is named Compare with');
			// Tagged, so a pick that replaced the element would be seen.
			await ctx.evaluate(`(() => { ${SWITCH}.__sheetsmithVaultCheckTag = 'kept'; return true; })()`);
			// **The heading at rest**: the pointer off it and nothing focused.
			await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
			await ctx.evaluate(`(() => { document.activeElement?.blur?.(); return true; })()`);
			await wait(200);
			const rest = await ctx.evaluate(HEADING_BLOCK);
			ctx.expect(rest !== null, true, "the switch's block holds the select, the name's face, the date line and the chevron");
			await shootThemes(ctx, 'compare-switch-rest');
			// **The heading is the select's target**: a hit test at the date
			// line's centre, the name face's and the chevron's each lands on the
			// tagged select, since what is drawn over it takes no pointer. The
			// native list cannot be pressed on macOS, so no real press is made.
			const hitAt = (x, y) => ctx.evaluate(`(() => { const at = document.elementFromPoint(${x}, ${y}); return { tagged: at?.__sheetsmithVaultCheckTag === 'kept', at: at ? at.tagName + '.' + [...at.classList].join('.') : null }; })()`);
			const centre = (box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
			for (const [what, point] of [
				['the date line', centre(rest.meta)],
				["the name's face", centre(rest.face)],
				['the chevron', rest.chevron === null ? null : { x: rest.chevron.x, y: rest.chevron.y }],
			]) {
				ctx.expect(point !== null, true, `${what} is drawn`);
				const hit = await hitAt(point.x, point.y);
				ctx.log(`hit at ${what} (${Math.round(point.x)}, ${Math.round(point.y)}): ${hit.at}`);
				ctx.expect(hit.tagged, true, `a press on ${what} lands on the banner's tagged select`);
			}
			// **No layout change on hover**: a real pointer over the name.
			const faceCentre = centre(rest.face);
			await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: faceCentre.x, y: faceCentre.y });
			await wait(200);
			const hovered = await ctx.evaluate(`(() => { const select = ${SWITCH}; return { hover: select.matches(':hover'), fill: getComputedStyle(select).backgroundColor, block: ${HEADING_BLOCK} }; })()`);
			ctx.log(`hovered: ${hovered.hover}, fill ${hovered.fill}; block at rest ${boxText(rest.wrapper)}, hovered ${boxText(hovered.block?.wrapper ?? null)}`);
			ctx.expect(hovered.hover, true, 'the pointer over the name hovers the select');
			ctx.expect(boxText(hovered.block?.wrapper ?? null), boxText(rest.wrapper), "the block's box is the same hovered as at rest");
			// **The fill stands off the text**: the hovered select's box, which is
			// what the fill paints, clears the name, the date line and the
			// chevron's painted box by 4px or more on every side.
			for (const [what, inner] of [["the name's face", hovered.block?.face ?? null], ['the date line', hovered.block?.meta ?? null], ['the chevron', hovered.block?.chevron ?? null]]) {
				const room = clearance(hovered.block?.select ?? null, inner);
				ctx.expect(room >= 4 - 0.05, true, `the hover fill clears ${what} by 4px or more on every side (read ${Math.round(room * 10) / 10}px)`);
			}
			// **The chevron is the sheet's own select chevron's size**: the Forms
			// picker's, a record menu's, on Mira's sheet in this view. Read as the
			// switch's is, its mark's computed size grown to the rotated square's
			// diagonal, so the two are measured alike.
			const forms = await ctx.evaluate(`(() => {
				const menu = ${cellOf('Forms')}?.querySelector('.sheetsmith-stat-block-menu') ?? null;
				if (!menu) return null;
				const after = getComputedStyle(menu, '::after');
				const size = parseFloat(after.width) || 0;
				return after.content === 'none' || size === 0 ? null : { size, painted: size * Math.SQRT2, fontSize: after.fontSize };
			})()`);
			const painted = rest.chevron === null ? 0 : rest.chevron.right - rest.chevron.left;
			ctx.log(`the Forms picker's chevron: ${JSON.stringify(forms)}; the switch's chevron painted ${Math.round(painted * 10) / 10}px square, ${Math.round(((rest.chevron?.left ?? 0) - rest.face.right) * 10) / 10}px after the name`);
			ctx.expect(forms !== null, true, "the Forms picker on Mira's sheet draws its chevron");
			ctx.expect(painted >= (forms?.painted ?? Infinity) - 0.05, true, `the chevron is at least the Forms picker's (${Math.round(painted * 10) / 10}px against ${Math.round((forms?.painted ?? 0) * 10) / 10}px)`);
			ctx.expect(rest.chevron !== null && rest.chevron.left - rest.face.right >= 4 - 0.05, true, 'the chevron is painted 4px or more after the name');
			await shootThemes(ctx, 'compare-switch-hover');
			await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
			// **The date line is read, once, and the select is named alone**
			// (§ Amendment, question 2), from the app's own accessibility tree:
			// the date is ordinary static text, nothing over it hidden, and the
			// select is *Compare with*, valued the snapshot's name, with no
			// description taken from the date line.
			const dateText = await ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-snapshot-switch .sheetsmith-snapshot-meta-date')?.textContent ?? null`);
			const hiddenOver = await ctx.evaluate(`(() => { const line = ${ROOT}.querySelector('.sheetsmith-snapshot-switch > .sheetsmith-snapshot-meta'); return line ? line.closest('[aria-hidden="true"]') !== null : null; })()`);
			const dateNodes = await axOf(ctx, `${ROOT}.querySelector('.sheetsmith-snapshot-switch > .sheetsmith-snapshot-meta')`, { role: 'StaticText' });
			const selectNode = (await axOf(ctx, SWITCH, { own: true }))[0] ?? null;
			ctx.log(`the date line in the accessibility tree: ${JSON.stringify(dateNodes)}; the select: ${JSON.stringify(selectNode)}; an aria-hidden ancestor: ${hiddenOver}`);
			ctx.expect(dateText !== null && dateText !== '', true, 'the date line has its date');
			ctx.expect(hiddenOver, false, 'nothing over the date line is aria-hidden');
			// Read as the tree's text runs joined, since how the engine splits a
			// line into static text nodes is its own.
			const spoken = dateNodes.filter((node) => !node.ignored).map((node) => node.name ?? '').join('');
			ctx.expect(spoken.includes(dateText), true, `the date "${dateText}" is static text in the accessibility tree, not ignored (read "${spoken}")`);
			// *Comparing* left the date line (`docs/features/snapshot-banner.md`):
			// what says it is a snapshot is the chip, read before the select and
			// outside it, as static text.
			const chipNodes = await axOf(ctx, `${ROOT}.querySelector('.sheetsmith-snapshot-chip')`, { role: 'StaticText' });
			const chipSpoken = chipNodes.filter((node) => !node.ignored).map((node) => node.name ?? '').join('');
			ctx.expect(chipSpoken.startsWith('Snapshot'), true, `the chip is static text in the accessibility tree, not ignored (read "${chipSpoken}")`);
			ctx.expect(await ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-snapshot-chip')?.closest('.sheetsmith-snapshot-switch') ?? null`), null, "the chip is outside the switch's press target");
			ctx.expect(selectNode?.name ?? null, 'Compare with', "the select's accessible name is Compare with");
			ctx.expect(selectNode?.value ?? null, 'Level 5', "the select's value is the snapshot's name");
			ctx.expect((selectNode?.description ?? '').includes(dateText), false, "the select takes no description from the date line");
			const same = `(() => { const select = ${SWITCH}; return { tagged: select?.__sheetsmithVaultCheckTag === 'kept', focused: document.activeElement === select && select !== null, chosen: select ? select.options[select.selectedIndex]?.text ?? null : null }; })()`;

			await pickSnapshot(ctx, 'Session 12');
			const said = await chrome(ctx);
			ctx.expect(said.label, 'Session 12', 'the label reads Session 12');
			ctx.expect(said.count, 'No changes', 'the count reads No changes');
			ctx.expect(await ctx.evaluate(`${ROOT}.querySelectorAll('.sheetsmith-compare-changed').length`), 0, 'no changed mark is left');
			const after12 = await ctx.evaluate(same);
			ctx.expect(after12.chosen, 'Session 12', 'the selected option is Session 12');
			ctx.expect(after12.tagged, true, 'the select is the same element');
			ctx.expect(after12.focused, true, 'focus is still on the select');
			// **The focused box is held to a rest on the same snapshot.** The
			// block is as wide as its date line, and Session 12's date is not
			// Level 5's, so the pick moves its end; a rest read before it would
			// measure the dates, not the focus (vault run 5, 6.2px).
			await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
			await ctx.evaluate(`(() => { document.activeElement?.blur?.(); return true; })()`);
			await wait(200);
			const rest12 = await ctx.evaluate(HEADING_BLOCK);
			ctx.log(`block at rest on Level 5 ${boxText(rest.wrapper)}, on Session 12 ${boxText(rest12?.wrapper ?? null)}`);
			// The ring is `:focus-visible`'s, which Chromium withholds from a
			// focus a script set after mouse presses. So the shot's focus comes
			// by keyboard: Shift+Tab back from the line's first tab stop, the next
			// one after the select. On Session 12 that is Previous, focusable
			// while disabled (`aria-disabled`), since *No changes* is text there
			// and takes no focus (design wave, D3).
			await ctx.evaluate(`(() => { ${FIRST_STOP}.focus(); return true; })()`);
			const shiftTab = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 };
			await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...shiftTab });
			await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...shiftTab });
			await wait(200);
			// Read off the focused element itself, so a wrong tab order lands on
			// something that fails here, and `expect` throws before any shot.
			// **One ring holds all of it**: the select's own outline, grown by
			// its width and offset, around the name, the date line and the
			// chevron's painted box, and none on the wrapper.
			const ring = await ctx.evaluate(`(() => {
				const at = document.activeElement;
				const wrapper = at?.closest('.sheetsmith-snapshot-switch') ?? null;
				const s = at ? getComputedStyle(at) : null;
				return {
					focused: at?.className ?? null,
					same: at !== null && at === ${SWITCH} && at.__sheetsmithVaultCheckTag === 'kept',
					visible: at?.matches(':focus-visible') ?? false,
					outline: s?.outlineStyle ?? null,
					reach: s ? (parseFloat(s.outlineWidth) || 0) + (parseFloat(s.outlineOffset) || 0) : 0,
					offset: s ? parseFloat(s.outlineOffset) || 0 : 0,
					wrapperOutline: wrapper ? getComputedStyle(wrapper).outlineStyle : null,
					block: ${HEADING_BLOCK},
				};
			})()`);
			ctx.expect(ring.same, true, `Shift+Tab from Changes focuses the banner's tagged snapshot select (focused: ${ring.focused})`);
			ctx.expect(ring.visible, true, 'the select is :focus-visible');
			ctx.expect(ring.outline, 'solid', 'the focused select draws its own outline ring');
			ctx.expect(ring.wrapperOutline, 'none', 'the wrapper draws no second ring');
			const b = ring.block;
			const ringBox = { left: b.select.left - ring.reach, top: b.select.top - ring.reach, right: b.select.right + ring.reach, bottom: b.select.bottom + ring.reach };
			ctx.log(`the ring ${boxText(ringBox)} around the name ${boxText(b.face)}, the date ${boxText(b.meta)} and the chevron ${boxText(b.chevron)}`);
			ctx.expect(holds(ringBox, b.face), true, "the ring holds the name's face");
			ctx.expect(holds(ringBox, b.meta), true, 'the ring holds the date line');
			ctx.expect(holds(ringBox, b.chevron), true, "the ring holds the chevron's painted box");
			// From the ring's inner edge, the select's box grown by the offset.
			const ringInner = { left: b.select.left - ring.offset, top: b.select.top - ring.offset, right: b.select.right + ring.offset, bottom: b.select.bottom + ring.offset };
			for (const [what, inner] of [["the name's face", b.face], ['the date line', b.meta], ['the chevron', b.chevron]]) {
				const room = clearance(ringInner, inner);
				ctx.expect(room >= 4 - 0.05, true, `the focus ring clears ${what} by 4px or more on every side (read ${Math.round(room * 10) / 10}px)`);
			}
			ctx.expect(boxText(b.wrapper), boxText(rest12?.wrapper ?? null), "the block's box is the same focused as at rest");
			await shootThemes(ctx, 'compare-switch-focused');
			// **Forced colors**: the select opts out, so its ring is set to the
			// system's highlight and its text and fill stay transparent, while
			// the face and the date line are painted in the system's text.
			// Both system colours are read off a probe, never spelt.
			await ctx.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
			try {
				await wait(300);
				const forced = await ctx.evaluate(`(() => {
					const select = ${SWITCH};
					const wrapper = select.closest('.sheetsmith-snapshot-switch');
					const probe = (colour) => { const el = document.body.createDiv(); el.style.color = colour; const read = getComputedStyle(el).color; el.remove(); return read; };
					const s = getComputedStyle(select);
					return {
						forced: matchMedia('(forced-colors: active)').matches,
						focused: document.activeElement === select && select.matches(':focus-visible'),
						// Apart, so a blurred or hidden window, which keeps the
						// select as the active element but withdraws
						// :focus-visible, reads apart from a focus the app moved.
						active: document.activeElement === select,
						activeIs: document.activeElement?.className ?? null,
						visible: select.matches(':focus-visible'),
						windowFocus: document.hasFocus(),
						hidden: document.hidden,
						highlight: probe('Highlight'),
						canvasText: probe('CanvasText'),
						outline: s.outlineStyle,
						outlineColor: s.outlineColor,
						color: s.color,
						fill: s.backgroundColor,
						face: getComputedStyle(wrapper.querySelector('.sheetsmith-select-face')).color,
						faceShown: getComputedStyle(wrapper.querySelector('.sheetsmith-select-face')).display !== 'none',
						date: getComputedStyle(wrapper.querySelector('.sheetsmith-snapshot-meta')).color,
					};
				})()`);
				ctx.log(`forced colors: ${JSON.stringify(forced)}`);
				const clear = 'rgba(0, 0, 0, 0)';
				ctx.expect(forced.hidden === false && forced.windowFocus === true, true, `the window is shown and focused for the forced-colors reading (hidden ${forced.hidden}, focus ${forced.windowFocus})`);
				ctx.expect(forced.active, true, `the select is still the active element under forced colors (active: ${forced.activeIs})`);
				ctx.expect(forced.forced && forced.focused, true, 'forced colors is emulated, the select still focus-visible');
				ctx.expect(forced.outline, 'solid', 'the select keeps its ring');
				ctx.expect(forced.outlineColor, forced.highlight, "the select's ring is the system Highlight");
				ctx.expect([forced.color, forced.fill], [clear, clear], "the select's own text and fill are transparent");
				ctx.expect(forced.faceShown, true, 'the name face is kept');
				ctx.expect(forced.face === forced.canvasText && forced.face !== clear, true, `the name face is the system CanvasText (${forced.face})`);
				ctx.expect(forced.date === forced.canvasText && forced.date !== clear, true, `the date line is the system CanvasText (${forced.date})`);
				// **The open list takes the mode's colours**, though the select
				// opts out: `forced-color-adjust` inherits, so the list is put back
				// to `auto` (`shared.css`, issue 6). Read off computed styles, since
				// macOS draws the list as a native menu.
				const list = (await ctx.evaluate(dropdownsIn(`${SWITCH}.closest('.sheetsmith-snapshot-switch')`))) ?? [];
				const items = list.flatMap((one) => one.items);
				ctx.log(`forced colors: the switch's list ${items.map((item) => `${item.kind} ${item.ratio}:1 ${item.color} on ${item.background}`).join('; ')}`);
				ctx.expect(items.length > 0, true, "the switch's list holds options");
				ctx.expect(shortfalls(list, 'forced colors').filter((line) => !line.includes('closed face')), [], "every entry in the switch's list reads at least 4.5:1 under forced colors");
				ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-switch-forced-colors')}`);
			} finally {
				await ctx.send('Emulation.setEmulatedMedia', { features: [] });
			}

			await pickSnapshot(ctx, 'Level 5');
			ctx.expect(
				await ctx.evaluate(`${cellOf('Level')}?.querySelector('.sheetsmith-compare-mark')?.textContent ?? null`),
				'Now 7',
				'Level is tagged Now 7 again',
			);
			ctx.expect((await chrome(ctx)).count, '10 changes', 'the count reads 10 changes');
			const after5 = await ctx.evaluate(same);
			ctx.expect(after5.tagged && after5.focused, true, 'the tagged select is still the focused element');
			await backToNow(ctx);
			const after = { note: sha256(await settle(ctx, note)), level5: sha256(noteBytes(ctx, LEVEL_5)), session12: sha256(noteBytes(ctx, SESSION_12)) };
			ctx.expect(after.note, before.note, 'the note is byte-identical');
			ctx.expect(after.level5, before.level5, 'the Level 5 snapshot is byte-identical');
			ctx.expect(after.session12, before.session12, 'the Session 12 snapshot is byte-identical');
		},
	},
	{
		name: "a switch from the window keeps Clean and the open Features tab, as the banner's does",
		async run(ctx) {
			await enterCompare(ctx);
			// Next before Clean, since a hidden compare has no step to take.
			for (let press = 0; press < 12; press++) {
				if (await ctx.evaluate(`${tabOf('Features', ROOT)}?.getAttribute('aria-selected') === 'true'`)) break;
				await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next change"]')`, 'Next change');
				await wait(200);
			}
			ctx.expect(await ctx.evaluate(`${tabOf('Features', ROOT)}?.getAttribute('aria-selected') ?? null`), 'true', 'Next opened the Features tab');
			await chooseMode(ctx, 'Clean');
			ctx.expect((await chrome(ctx)).mode, 'Clean', 'Clean is checked');
			// The history action is Back to now while comparing, so the window
			// opens from More options.
			await paneMenu(ctx, 'Snapshots');
			await until(() => ctx.evaluate(`${MODAL} !== null`), OPEN_BOUND_MS, 'The snapshots window did not open.');
			await clickAt(
				ctx,
				`[...${MODAL}.querySelectorAll('.sheetsmith-snapshots-open')].find((open) => open.querySelector('.sheetsmith-snapshots-row-label')?.textContent === 'Session 12')`,
				'the Session 12 row',
			);
			await until(
				async () => (await chrome(ctx)).label === 'Session 12',
				OPEN_BOUND_MS,
				'Pressing the Session 12 row did not compare with it.',
			);
			await wait(300);
			ctx.expect((await chrome(ctx)).mode, 'Clean', 'Clean is still checked');
			ctx.expect(await ctx.evaluate(`${ROOT}.classList.contains('sheetsmith-marks-hidden')`), true, 'the marks are still hidden');
			ctx.expect(await ctx.evaluate(`${tabOf('Features', ROOT)}?.getAttribute('aria-selected') ?? null`), 'true', 'the Features tab is still the active one');
		},
	},
	{
		name: 'at 380px under mobile emulation the panel is three rows, the chip with the date, the label line with Back to now beside a truncated label, and the controls line',
		async run(ctx) {
			const reachable = await ctx.evaluate(`typeof app.emulateMobile === 'function'`);
			// No viewport-only stand-in: 380px without the app's mobile layout
			// measures a line Obsidian never draws on a phone (owner, 2026-12-10).
			if (!reachable) throw new Error('app.emulateMobile is not reachable on this app, so the phone width cannot be measured.');
			let switched = false;
			let failure = null;
			try {
				// A label long enough that no phone fits it on one line beside
				// Back to now, written into the Level 5 snapshot's frontmatter. The
				// file is one of this feature's fixtures, so the runner puts its
				// bytes back after the check, pass or fail.
				await ctx.evaluate(`(async () => {
					const file = app.vault.getFileByPath(${JSON.stringify(LEVEL_5)});
					const text = await app.vault.read(file);
					await app.vault.modify(file, text.replace(/^sheet-snapshot-label: .*$/m, 'sheet-snapshot-label: ' + ${JSON.stringify(LONG_LABEL)}));
					return true;
				})()`);
				switched = true;
				await setMobileEmulation(ctx, true);
				await ctx.send('Emulation.setDeviceMetricsOverride', { width: 380, height: 800, deviceScaleFactor: 3, mobile: true });
				await wait(500);
				// The reload took the runner's handle and the compare with it, and
				// restored the tab: `open` adopts that tab rather than opening a
				// second (`drive.openSheet`).
				if (!(await ctx.evaluate(`window.__sheetsmithVaultCheck !== undefined`))) await ctx.open();
				if (!(await comparing(ctx))) await enterCompare(ctx, LONG_LABEL);
				const line = await ctx.evaluate(`(() => {
					const line = ${ROOT}.querySelector('.sheetsmith-compare-controls');
					const drawn = [...line.children].filter((el) => getComputedStyle(el).display !== 'none');
					// One row is one shared band: every child's vertical extent
					// overlaps every other's. Distinct tops alone are not two rows,
					// since the line centres a short count beside 44px buttons.
					const rects = drawn.map((el) => el.getBoundingClientRect());
					const band = Math.min(...rects.map((r) => r.bottom)) - Math.max(...rects.map((r) => r.top));
					return {
						scroll: line.scrollWidth,
						client: line.clientWidth,
						rows: band > 0 ? 1 : 2,
						wrap: getComputedStyle(line).flexWrap,
						drawn: drawn.map((el, at) => {
							const name = el.getAttribute('aria-label') ?? el.className.split(' ')[0];
							return name + ' ' + Math.round(rects[at].width) + 'px wide, offsetTop ' + el.offsetTop + ', ' + Math.round(rects[at].height) + 'px tall';
						}),
						small: [...line.querySelectorAll('button:not(.sheetsmith-compare-changes-reserve), .sheetsmith-compare-mode-face')].filter((el) => getComputedStyle(el).display !== 'none').filter((el) => { const r = el.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).map((el) => el.getAttribute('aria-label') ?? el.textContent),
						order: drawn.map((el) => el.classList.contains('sheetsmith-compare-changes-slot') ? 'Changes' : el.getAttribute('role') === 'radiogroup' ? 'modes' : (el.getAttribute('aria-label') ?? el.textContent)),

						parent: line.parentElement === ${ROOT},
					};
				})()`);
				ctx.log(`controls line ${line.scroll}px in ${line.client}px of room, ${line.rows} row(s), flex-wrap ${line.wrap}: ${line.drawn.join('; ')}`);
				ctx.expect(line.parent, true, 'the controls line is a direct child of the view');
				ctx.expect(line.scroll <= line.client, true, 'the controls line does not overflow');
				ctx.expect(line.rows, 1, 'the controls line is one row');
				ctx.expect(JSON.stringify(line.small), '[]', 'every target on the controls line is at least 44px');
				ctx.expect(JSON.stringify(line.order), JSON.stringify(['Changes', 'Previous change', 'Next change', 'modes']), 'Changes, Previous, Next and the two modes, with no Back to now');
				// **The two modes at 380: icons, named by their words, 44px each**
				// (docs/features/snapshot-banner.md § Marked | Clean, "A phone shows
				// the icons"). The names as the app's Chromium computes them.
				const radios = await axOf(ctx, `${ROOT}.querySelector('.sheetsmith-compare-modes')`, { role: 'radio' });
				ctx.log(`380 modes: ${JSON.stringify(radios)}`);
				ctx.expect(JSON.stringify(radios.filter((node) => !node.ignored).map((node) => node.name)), JSON.stringify(['Marked', 'Clean']), '380: the modes are named Marked and Clean');
				const modes = await ctx.evaluate(`[...${ROOT}.querySelectorAll('.sheetsmith-compare-mode')].map((mode) => {
					const r = mode.querySelector('.sheetsmith-compare-mode-face').getBoundingClientRect();
					const icon = mode.querySelector('.sheetsmith-compare-mode-icon');
					return { width: Math.round(r.width), height: Math.round(r.height), icon: getComputedStyle(icon).display !== 'none' };
				})`);
				ctx.log(`380 mode targets: ${JSON.stringify(modes)}`);
				ctx.expect(modes.length === 2 && modes.every((one) => one.width >= 44 && one.height >= 44), true, '380: each mode is a 44px target');
				ctx.expect(modes.every((one) => one.icon), true, '380: each mode shows its icon');
				// **The count never truncates**: its words as drawn, and at three digits.
				const COUNT = `(() => {
					const line = ${ROOT}.querySelector('.sheetsmith-compare-controls');
					const count = line.querySelector('.sheetsmith-compare-changes-count');
					const rects = [...line.children].filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.getBoundingClientRect());
					return {
						text: count.textContent ?? null,
						clipped: count.scrollWidth > count.clientWidth,
						overflow: line.scrollWidth > line.clientWidth,
						rows: Math.min(...rects.map((r) => r.bottom)) - Math.max(...rects.map((r) => r.top)) > 0 ? 1 : 2,
					};
				})()`;
				const ten = await ctx.evaluate(COUNT);
				ctx.log(`the count at 380: ${JSON.stringify(ten)}`);
				ctx.expect(ten.text, '10 changes', 'Changes reads 10 changes');
				ctx.expect(ten.clipped, false, 'the count is not clipped');
				await ctx.evaluate(countAt(999));
				await wait(200);
				const many = await ctx.evaluate(COUNT);
				ctx.log(`the count at 380, three digits: ${JSON.stringify(many)}`);
				ctx.expect(many.rows, 1, 'with 999 changes the line is still one row');
				ctx.expect(many.overflow, false, 'with 999 changes the line does not overflow');
				ctx.expect(many.clipped, false, 'with 999 changes the count is not clipped');
				await ctx.evaluate(countAt(10));
				// **Three rows** (docs/features/snapshot-banner.md § Owner
				// amendment, 2026-12-12): the chip with the date, the name with
				// Back to now, the controls line. Was four, the date a row of its
				// own under the name.
				const rows = await ctx.evaluate(PANEL_ROWS);
				ctx.log(`the panel at 380: ${JSON.stringify(rows)}`);
				ctx.expect(rows?.rows ?? null, 3, '380: the panel is three rows');
				// The line is its targets' 44px, as at every desktop width, so the
				// two banner rows above it read as more lines of it than at 62px.
				ctx.expect(rows !== null && Math.abs(rows.line - 44) <= 0.5, true, `380: the line is 44px, its targets' height (${rows?.line}px)`);
				ctx.expect(rows !== null && rows.ratio > 2 && rows.ratio < 3.6, true, `380: the panel is two to three and a half controls lines tall (${rows?.ratio})`);
				// **The chip carries the date, one line box**: the history glyph,
				// the age and the date, *Snapshot ·* out of sight and still read;
				// the meta line, the date's other place, not drawn. And the chevron
				// close after the name's ellipsis, measured from the ink
				// (NAME_INK_GAP), which view/switch-fit.ts ends the column at.
				const lines = await ctx.evaluate(`(() => {
					const root = ${ROOT};
					const chip = root.querySelector('.sheetsmith-snapshot-chip');
					const date = chip.querySelector('.sheetsmith-snapshot-chip-date');
					const kind = chip.querySelector('.sheetsmith-snapshot-chip-kind');
					const meta = root.querySelector('.sheetsmith-snapshot-meta');
					const tops = [...new Set([...chip.querySelectorAll('.sheetsmith-snapshot-chip-words, .sheetsmith-snapshot-chip-date')].flatMap((el) => [...el.getClientRects()].map((r) => Math.round(r.top + r.height / 2))))];
					return {
						chip: tops.length,
						chipClipped: chip.scrollWidth > chip.clientWidth,
						seen: chip.innerText.replace(kind?.innerText ?? '', '').replace(/\\s+/g, ' ').trim(),
						dateDrawn: !!date && getComputedStyle(date).display !== 'none',
						kindHidden: !!kind && kind.getBoundingClientRect().width <= 1,
						metaDrawn: getComputedStyle(meta).display !== 'none',
						name: ${NAME_INK_GAP},
					};
				})()`);
				ctx.log(`the chip, the date and the chevron at 380: ${JSON.stringify(lines)}`);
				ctx.expect(lines.chip, 1, 'the chip and its date are one line box');
				ctx.expect(lines.chipClipped, false, 'the chip is not clipped');
				ctx.expect(lines.dateDrawn && !lines.metaDrawn, true, 'the date is drawn in the chip and the meta line is not');
				ctx.expect(lines.kindHidden, true, 'the chip drops Snapshot from sight');
				ctx.expect(/ ago · .+ \d{4}, .+M$/.test(lines.seen), true, `the chip reads the age, then the date (${lines.seen})`);
				// Read once, as ordinary text: the chip's words and its date, the
				// meta line out of the tree.
				const chipText = await axOf(ctx, `${ROOT}.querySelector('.sheetsmith-snapshot-banner')`, { role: 'StaticText' });
				const heard = chipText.filter((node) => !node.ignored).map((node) => node.name).join('');
				ctx.log(`380 banner text: ${JSON.stringify(heard)}`);
				ctx.expect((heard.match(/November 20, 2026/g) ?? []).length, 1, '380: the date is read once');
				ctx.expect(heard.includes('Snapshot'), true, '380: Snapshot is still read');
				ctx.expect(lines.name?.truncated ?? null, true, 'the long name is cut at 380');
				ctx.expect(lines.name?.fitted !== '' && lines.name?.fitted !== undefined, true, `the name column is fitted to its ellipsis (${lines.name?.fitted})`);
				ctx.expect(inkGapHolds(lines.name), true, `the chevron is at most ${NAME_INK_ROOM}px after the name's ink (${lines.name?.gap}px)`);
				// **A card's gap before the chevron**, carried by its margin now
				// the block has no column gap: the date is not drawn here, so its
				// track is 0px and nothing may stand between them but that gap.
				ctx.expect(keepsLead(lines.name), true, `380: the chevron starts ${lines.name?.gapToken}px after the name's column (read ${lines.name ? Math.round(lines.name.lead * 1000) / 1000 : null}px, the column moving ${lines.name ? Math.round(lines.name.drift * 1000) / 1000 : null}px while read)`);
				// The same 8px in every theme of the matrix, each switched to with
				// the compare open, which is how a reader changes theme.
				await expectNameFitInEveryTheme(ctx, '380');
				// Mira has two snapshots, so the label's place holds the switch's
				// block: its name face is what truncates, its name row is the line
				// Back to now sits on, and its date line wraps only between parts, never before a dot
				// (`docs/features/snapshot-switcher.md` § Amendment, question 3).
				const heading = await ctx.evaluate(`(() => {
					const heading = ${ROOT}.querySelector('.sheetsmith-snapshot-heading');
					const select = heading.querySelector('.sheetsmith-snapshot-switch-select');
					const face = heading.querySelector('.sheetsmith-snapshot-switch .sheetsmith-select-face');
					const back = heading.querySelector('.sheetsmith-compare-back-banner');
					// The date is the chip's at this width (above), so the heading
					// line is the name and Back to now alone.
					if (!select || !face || !back) return null;
					const box = heading.getBoundingClientRect();
					const style = getComputedStyle(heading);
					const s = select.getBoundingClientRect();
					const f = face.getBoundingClientRect();
					const b = back.getBoundingClientRect();
					const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
					return {
						width: box.width,
						end: box.right - parseFloat(style.paddingRight),
						backEnd: b.right,
						backSize: [Math.round(b.width), Math.round(b.height)],
						faceSize: [Math.round(f.width), Math.round(f.height)],
						selectEnd: s.right,
						gap: Math.round((b.left - s.right) * 10) / 10,
						centres: Math.round(Math.abs((f.top + f.height / 2) - (b.top + b.height / 2)) * 10) / 10,
						truncated: face.scrollWidth > face.clientWidth && getComputedStyle(face).textOverflow === 'ellipsis',
						labelShown: face.clientWidth,
						labelWants: face.scrollWidth,
						backHit: hit === back || back.contains(hit),
						hitAt: hit ? hit.tagName + '.' + [...hit.classList].join('.') : null,
						rowHeight: Math.round(heading.getBoundingClientRect().height),
						exposed: [...${ROOT}.querySelectorAll('.sheetsmith-compare-back')].filter((el) => getComputedStyle(el).display !== 'none').length,
					};
				})()`);
				ctx.expect(heading !== null, true, "the heading line holds the switch's block, its name face and Back to now");
				ctx.log(`label line ${heading.width}px, ${heading.rowHeight}px tall: the name ${heading.faceSize.join('x')} shows ${heading.labelShown}px of ${heading.labelWants}px; the select ends ${heading.gap}px before Back to now ${heading.backSize.join('x')}, which ends at ${heading.backEnd}, the content box at ${heading.end}; centres ${heading.centres}px apart; a hit at Back to now lands on ${heading.hitAt}`);
				ctx.expect(heading.backHit, true, "a hit at Back to now's centre is Back to now, not the select");
				ctx.expect(heading.gap >= 0, true, "the select's box ends before Back to now");
				ctx.expect(heading.centres <= 1, true, 'the name and Back to now share one row, their centres within 1px');
				ctx.expect(heading.backEnd <= heading.end + 0.5, true, 'Back to now ends inside the content box');
				ctx.expect(heading.truncated, true, "the switch's name face truncates the long label with an ellipsis");
				ctx.expect(heading.faceSize[1] >= 44, true, 'the name row is at least 44px tall');
				ctx.expect(heading.backSize[0] >= 44 && heading.backSize[1] >= 44, true, 'Back to now is at least 44px');
				// **The heading line is one row**: no date under the name now, so
				// it is the 44px name row and no taller.
				ctx.expect(heading.rowHeight <= heading.backSize[1] + 1, true, `the heading line is one row, Back to now's height (${heading.rowHeight}px)`);
				ctx.expect(heading.exposed, 1, 'one Back to now is drawn');

				// **A read field shows no edit box, focused or not.** Each read-only
				// field's painted chrome (its fill, its shadow, and each border
				// side wider than 0) is read at rest, then Rations' Qty is pressed,
				// which leaves it focused and hovered as a tap does, and every
				// field is read again. The design wave saw a black box there.
				const PAINT = `(el) => {
					const s = getComputedStyle(el);
					const sides = ['Top', 'Right', 'Bottom', 'Left'].map((side) => parseFloat(s['border' + side + 'Width']) > 0 && s['border' + side + 'Style'] !== 'none' ? side + ' ' + s['border' + side + 'Width'] + ' ' + s['border' + side + 'Color'] : side + ' none');
					return [s.backgroundColor, s.boxShadow, ...sides].join(' | ');
				}`;
				const FIELDS = `[...${ROOT}.querySelectorAll('.sheetsmith-grid input[readonly], .sheetsmith-grid textarea[readonly]')].filter((el) => el.getClientRects().length > 0)`;
				const QTY = `[...${cellOf('Inventory')}.querySelectorAll('tr')].find((tr) => [...tr.querySelectorAll('input')].some((el) => el.value === 'Rations'))?.querySelector('input.sheetsmith-table-input:not(.sheetsmith-table-name-input)')`;
				const atRest = await ctx.evaluate(`(() => { document.activeElement?.blur?.(); return ${FIELDS}.map(${PAINT}); })()`);
				await clickAt(ctx, QTY, "Rations' Qty");
				await wait(300);
				// Every read-only field's paint, read in one state and set against
				// the fields at rest: each must paint as it does unfocused.
				const READ = `(() => {
					const qty = ${QTY};
					const fields = ${FIELDS};
					return {
						value: qty?.value ?? null,
						readOnly: qty?.readOnly ?? null,
						focused: document.activeElement === qty,
						hovered: qty?.matches(':hover') ?? false,
						painted: fields.map(${PAINT}),
						names: fields.map((el) => el.className.split(' ').filter((one) => one.startsWith('sheetsmith-')).join('.') + '=' + el.value),
					};
				})()`;
				const against = (state, what) => {
					const changed = state.painted.map((paint, at) => (paint === atRest[at] ? null : `${state.names[at]}: ${atRest[at]} -> ${paint}`)).filter((one) => one !== null);
					ctx.log(`${what}: Rations' Qty "${state.value}" (readonly ${state.readOnly}, focused ${state.focused}, hovered ${state.hovered}); ${state.painted.length} read-only fields, ${changed.length} changed${changed.length > 0 ? ': ' + changed.join('; ') : ''}`);
					ctx.expect(atRest.length === state.painted.length && atRest.length > 0, true, `the same read-only fields are read at rest and ${what}`);
					ctx.expect(JSON.stringify(changed), '[]', `every read-only field paints as it does unfocused, ${what}`);
				};
				// A press focuses the field. Whether the pointer still hovers after
				// an emulated tap is the app's to decide (run 11 read it false), so
				// focus is asserted here and hover is driven on its own below.
				const pressed = await ctx.evaluate(READ);
				ctx.expect(pressed.value, '5', "the press found Rations' Qty");
				ctx.expect(pressed.readOnly, true, "Rations' Qty is read-only");
				ctx.expect(pressed.focused, true, "the press left Rations' Qty focused");
				against(pressed, 'after the press');
				// The pointer moved over the field's centre, as clickAt drives
				// input, with the focus kept: focused and hovered at once.
				const centre = await ctx.evaluate(`(() => { const r = ${QTY}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
				await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: centre.x, y: centre.y });
				await wait(300);
				const hovered = await ctx.evaluate(READ);
				ctx.expect(hovered.hovered, true, "the pointer over Rations' Qty hovers it");
				ctx.expect(hovered.focused, true, "Rations' Qty is still focused under the pointer");
				against(hovered, 'focused and hovered');
				// The Pool's tag inside it at 380px, as on desktop.
				await poolTagReading(ctx, 'phone');
				const sticky = await stickyReading(ctx, 'phone');
				ctx.expect(sticky.scrolls, true, 'the sheet scrolls on a phone');
				if (sticky.scrolls) {
					ctx.expect(sticky.scrollTop > 0, true, 'the scroller moved');
					ctx.expect(Math.abs(sticky.lineTop - sticky.visibleTop) <= 1, true, `after scrolling to the foot the line's top is the scroller's visible top (${sticky.lineTop} against ${sticky.visibleTop})`);
					ctx.expect(sticky.covered, false, 'nothing covers the line');
					ctx.expect(Math.abs(sticky.rest.height - 44) <= 0.5, true, `380: the line at rest is 44px (${sticky.rest.height}px)`);
					ctx.expect(Math.abs(sticky.stuckEdge.height - 44) <= 0.5, true, `380: the stuck line is 44px (${sticky.stuckEdge.height}px)`);
					await expectStuckPaint(ctx, 'phone');
					await shootThemes(ctx, 'compare-phone-stuck');
				}
				// The label line at the top of the scroll, framed clear of the
				// app's header: the truncated label and Back to now beside it.
				await ctx.evaluate(`(() => { ${ROOT}.scrollTop = 0; return true; })()`);
				await wait(300);
				// At rest, scrolled back to the top: the stuck shot is above.
				await shootThemes(ctx, 'compare-phone');
				let headingShot = null;
				await withThemeMatrix(ctx, async (combo) => {
					headingShot = await ctx.frameShotOf(`${ROOT}.querySelector('.sheetsmith-snapshot-heading')`, shotName('compare-phone-heading', combo), {
						label: `${ROOT}.querySelector('.sheetsmith-snapshot-heading .sheetsmith-snapshot-switch')`,
						back: `${ROOT}.querySelector('.sheetsmith-compare-back-banner')`,
					});
					ctx.log(`shot ${headingShot?.file ?? null} (${combo.name})`);
				});
				const header = await ctx.evaluate(`(() => {
					const header = ${SHEET}.view.containerEl.querySelector('.view-header');
					const r = header?.getBoundingClientRect();
					const label = ${ROOT}.querySelector('.sheetsmith-snapshot-heading .sheetsmith-snapshot-switch .sheetsmith-select-face');
					return { bottom: r ? r.bottom : null, shown: header ? getComputedStyle(header).visibility !== 'hidden' && getComputedStyle(header).display !== 'none' : false, truncated: label.scrollWidth > label.clientWidth };
				})()`);
				ctx.log(`shot ${headingShot?.file ?? null} ${JSON.stringify(headingShot?.inside ?? null)} clip ${JSON.stringify(headingShot?.clip ?? null)}, app header ${JSON.stringify(header)}`);
				ctx.expect(headingShot?.inside ?? null, { label: true, back: true }, 'the heading shot holds the label and Back to now');
				ctx.expect(header.truncated, true, 'the label is truncated in the heading shot');
				ctx.expect(!header.shown || header.bottom === null || header.bottom <= headingShot.clip.y + 0.5, true, "the heading shot is clear of the app's header");
				// The design review's phone shots: the list open, Clean chosen,
				// forced colors, and Session 12 at rest.
				await openChanges(ctx);
				// **No row's name runs into its category** (design wave, D1): the
				// app's `button` is `nowrap`, which once kept a long name on one
				// line, over the category beside it. Read per text run, since a
				// wrapped name is several boxes.
				const collisions = await ctx.evaluate(`[...${LIST}.querySelectorAll('.sheetsmith-compare-list-row')].map((row) => {
					const name = row.querySelector('.sheetsmith-compare-list-name');
					const detail = row.querySelector('.sheetsmith-compare-list-detail');
					const d = detail.getBoundingClientRect();
					const range = document.createRange();
					range.selectNodeContents(name);
					const hits = [...range.getClientRects()].filter((r) => r.width > 0 && r.right > d.left + 0.5 && r.left < d.right - 0.5 && r.bottom > d.top + 0.5 && r.top < d.bottom - 0.5);
					return { name: name.textContent, lines: Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight || '16')) || 1, overflow: name.scrollWidth > name.clientWidth + 0.5, hits: hits.length };
				})`);
				ctx.log(`380 list rows: ${JSON.stringify(collisions)}`);
				ctx.expect(collisions.length > 0, true, '380: the Changes list has rows');
				ctx.expect(JSON.stringify(collisions.filter((row) => row.hits > 0 || row.overflow).map((row) => row.name)), '[]', "380: no row's name overflows or meets its category");
				await withThemeMatrix(ctx, async (combo) => {
					ctx.log(`shot ${(await ctx.frameShotOf(LIST, shotName('compare-phone-list-open', combo), { list: LIST }))?.file ?? null}`);
				});
				await escape(ctx);
				await until(() => ctx.evaluate(`${LIST} === null`), OPEN_BOUND_MS, 'Escape did not close the Changes list.');
				await chooseMode(ctx, 'Clean');
				await shootThemes(ctx, 'compare-phone-clean');
				await chooseMode(ctx, 'Marked');
				await ctx.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
				try {
					await wait(300);
					const forced = await forcedBanner(ctx);
					ctx.log(`forced colors at 380: ${JSON.stringify(forced)}`);
					expectForcedBanner(ctx, forced, '380');
					ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-banner-forced-colors-phone')}`);
				} finally {
					await ctx.send('Emulation.setEmulatedMedia', { features: [] });
				}
				await pickSnapshot(ctx, 'Session 12');
				ctx.expect((await chrome(ctx)).count, 'No changes', 'Session 12 reads No changes at 380');
				await shootThemes(ctx, 'compare-phone-session-12');
				// Last, since it ends the compare: a real press on Back to now is
				// Back to now's, not the select's stretched under the heading.
				await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-back-banner')`, 'Back to now on the heading line');
				await until(async () => !(await comparing(ctx)), OPEN_BOUND_MS, 'Pressing Back to now on the heading line did not leave compare.');
			} catch (thrown) {
				failure = thrown;
			}
			// Always back out of the emulation, measured or not, and wait for the
			// app to answer again so the next check starts on a running app.
			try {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				if (switched) {
					await setMobileEmulation(ctx, false);
					// The second reload drops the handle again: adopt the restored
					// tab, so the runner closes it as its own.
					await ctx.open();
				}
			} catch (thrown) {
				if (failure === null) failure = thrown;
				else ctx.log(`and leaving the emulation failed too: ${thrown.message}`);
			}
			if (failure !== null) throw failure;
		},
	},
	{
		name: "the Changes list names every marked place in the sheet's words, and a row steps to it",
		async run(ctx) {
			await enterCompare(ctx);
			const listed = await changesList(ctx);
			ctx.log(`Changes list rows: ${JSON.stringify(listed.rows)}`);
			ctx.expect(listed.rows.length, 10, 'ten rows, one per marked place');
			// By value: the runner's expect compares JSON, in which key order counts.
			const [first] = listed.rows;
			ctx.expect([first?.name, first?.detail, first?.disabled], ['Level', 'Changed · now 7', false], 'the first row is Level, Changed · now 7');
			// Each row's words against the sheet's own: a changed place's tag,
			// a struck record's hidden words, a removed one's tag.
			const marks = await ctx.evaluate(`(() => {
				const root = ${ROOT};
				return {
					changed: root.querySelectorAll('.sheetsmith-compare-changed').length,
					struck: root.querySelectorAll('.sheetsmith-compare-struck').length,
					removed: root.querySelectorAll('.sheetsmith-compare-removed').length,
				};
			})()`);
			const count = (test) => listed.rows.filter((row) => test(row.detail ?? '')).length;
			ctx.log(`the sheet's marks ${JSON.stringify(marks)}`);
			ctx.expect(count((detail) => detail.startsWith('Changed')), marks.changed, 'as many Changed rows as changed boxes');
			ctx.expect(count((detail) => detail === 'Not in this snapshot'), marks.struck, 'as many Not in this snapshot rows as struck records');
			ctx.expect(count((detail) => detail === 'Now removed'), marks.removed, 'as many Now removed rows as removed records');
			ctx.expect(listed.rows.some((row) => row.name === 'Class features · Tough' && row.detail === 'Now removed'), true, 'Class features · Tough reads Now removed');
			// A press on the Abilities row: the list closes, the card is focused.
			const abilities = listed.rows.findIndex((row) => row.name?.startsWith('Abilities · '));
			ctx.expect(abilities >= 0, true, 'an Abilities row is listed');
			await openChanges(ctx);
			await withThemeMatrix(ctx, async (combo) => {
				const shot = await ctx.frameShotOf(LIST, shotName('compare-list-open', combo), { list: LIST });
				ctx.log(`shot ${shot?.file ?? null} (${combo.name})`);
			});
			await clickAt(ctx, `${LIST}.querySelectorAll('.sheetsmith-compare-list-row')[${abilities}]`, listed.rows[abilities].name);
			await until(() => ctx.evaluate(`${LIST} === null`), OPEN_BOUND_MS, 'A row press did not close the list.');
			await wait(300);
			ctx.expect(await ctx.evaluate(`document.activeElement?.closest('[data-sheetsmith-component]')?.isSameNode(${cellOf('Abilities')}) ?? false`), true, "the Abilities card's place is focused");
			ctx.expect((await chrome(ctx)).count, `${abilities + 1} of 10`, `Changes reads ${abilities + 1} of 10`);
			ctx.expect((await chrome(ctx)).live, `Change ${abilities + 1} of 10`, `the region says Change ${abilities + 1} of 10`);
			// A press on a Class features row opens the Features tab and focuses the record.
			const feature = listed.rows.findIndex((row) => row.name?.startsWith('Class features · '));
			await openChanges(ctx);
			await clickAt(ctx, `${LIST}.querySelectorAll('.sheetsmith-compare-list-row')[${feature}]`, listed.rows[feature].name);
			await until(() => ctx.evaluate(`${LIST} === null`), OPEN_BOUND_MS, 'A row press did not close the list.');
			await wait(300);
			ctx.expect(await ctx.evaluate(`${tabOf('Features', ROOT)}?.getAttribute('aria-selected') ?? null`), 'true', 'the Features tab opened');
			ctx.expect(await ctx.evaluate(`document.activeElement?.closest('.sheetsmith-record') != null && ${ROOT}.contains(document.activeElement)`), true, 'a record is focused');
		},
	},
	{
		name: 'one Escape closes the Changes list and the sheet stays comparing; a second leaves',
		async run(ctx) {
			await enterCompare(ctx);
			await openChanges(ctx);
			await escape(ctx);
			await until(() => ctx.evaluate(`${LIST} === null`), OPEN_BOUND_MS, 'Escape did not close the Changes list.');
			await wait(300);
			ctx.expect(await ctx.evaluate(`document.activeElement === ${CHANGES}`), true, 'focus is on Changes');
			ctx.expect(await comparing(ctx), true, 'the sheet is still comparing');
			await escape(ctx);
			await until(async () => !(await comparing(ctx)), OPEN_BOUND_MS, 'A second Escape did not leave compare.');
		},
	},
	{
		name: 'Back to now in the stuck line at 1280 takes its own press and leaves, the note byte-identical',
		async run(ctx) {
			const before = sha256(noteBytes(ctx, note));
			await enterCompare(ctx);
			await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
			try {
				await wait(400);
				await stuckAtFoot(ctx);
				const back = await ctx.evaluate(`(() => {
					const line = ${ROOT}.querySelector('.sheetsmith-compare-controls');
					const back = line.querySelector('.sheetsmith-compare-back-line');
					const l = line.getBoundingClientRect();
					const b = back.getBoundingClientRect();
					const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
					return {
						stuck: line.classList.contains('is-stuck'),
						shown: getComputedStyle(back).display !== 'none',
						inside: b.top >= l.top - 0.5 && b.bottom <= l.bottom + 0.5,
						hit: hit === back || back.contains(hit),
						last: [...line.children].filter((el) => getComputedStyle(el).display !== 'none').at(-1) === back,
					};
				})()`);
				ctx.log(`Back to now in the stuck line: ${JSON.stringify(back)}`);
				ctx.expect(back.stuck, true, 'the line is stuck');
				ctx.expect(back.shown && back.inside && back.last, true, 'Back to now is drawn last inside the stuck line');
				ctx.expect(back.hit, true, 'a hit at its centre lands on it');
				await shootThemes(ctx, 'compare-stuck');
				await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-back-line')`, 'Back to now in the stuck line');
				await until(async () => !(await comparing(ctx)), OPEN_BOUND_MS, 'Back to now in the stuck line did not leave compare.');
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await wait(400);
			}
			ctx.expect(sha256(await settle(ctx, note)), before, 'the note is byte-identical');
		},
	},
	{
		name: 'by keyboard at 1280, Previous, Next and Back to now each draw the 2px accent ring',
		async run(ctx) {
			// **The line's own ring** (design wave D2, docs/UI.md §6; design
			// re-check N2): a 2px solid `--interactive-accent` outline at the
			// box, Obsidian's focus shadow off, on each control reached by Tab
			// from the switch, so each is `:focus-visible`.
			await enterCompare(ctx);
			await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
			try {
				await wait(400);
				await ctx.evaluate(`(() => { ${ROOT}.scrollTop = 0; ${SWITCH}.focus(); return true; })()`);
				const tab = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };
				const RING = `(() => {
					const el = document.activeElement;
					const line = ${ROOT}.querySelector(':scope > .sheetsmith-compare-controls');
					const probe = document.body.createDiv();
					probe.style.setProperty('color', 'var(--interactive-accent)');
					const accent = getComputedStyle(probe).color;
					probe.remove();
					const s = el ? getComputedStyle(el) : null;
					return {
						name: el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? null,
						inLine: el !== null && line.contains(el),
						visible: el?.matches(':focus-visible') ?? false,
						outline: s?.outlineStyle ?? null,
						width: s?.outlineWidth ?? null,
						color: s?.outlineColor ?? null,
						offset: s?.outlineOffset ?? null,
						shadow: s?.boxShadow ?? null,
						accent,
					};
				})()`;
				const want = { 'Previous change': 'previous', 'Next change': 'next', 'Back to now': 'back' };
				const seen = {};
				for (let press = 0; press < 8 && Object.keys(seen).length < 3; press++) {
					await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...tab });
					await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...tab });
					await wait(150);
					const ring = await ctx.evaluate(RING);
					if (ring.name === null || !(ring.name in want) || !ring.inLine) continue;
					seen[ring.name] = ring;
					ctx.log(`${ring.name}'s ring by Tab: ${JSON.stringify(ring)}`);
					ctx.expect(
						ring.visible && ring.outline === 'solid' && ring.width === '2px' && ring.color === ring.accent && ring.shadow === 'none',
						true,
						`${ring.name}, reached by Tab, draws a 2px solid accent ring and no focus shadow (${ring.outline} ${ring.width} ${ring.color}, accent ${ring.accent}, shadow ${ring.shadow})`,
					);
					if (ring.name === 'Next change') {
						await withThemeMatrix(ctx, async (combo) => {
							ctx.log(`shot ${(await ctx.frameShotOf(`${ROOT}.querySelector('.sheetsmith-compare-controls')`, shotName('compare-focus-arrow', combo), {}))?.file ?? null}`);
						});
					}
				}
				for (const name of Object.keys(want)) ctx.expect(name in seen, true, `Tab from the switch reaches ${name} in the line`);
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await wait(400);
			}
		},
	},
	{
		name: "no state moves the sheet: hover, focus, steps, Clean and the list leave Level where it was",
		async run(ctx) {
			await enterCompare(ctx);
			const level = () =>
				ctx.evaluate(`(() => {
					const root = ${ROOT};
					return Math.round((${cellOf('Level')}.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop) * 10) / 10;
				})()`);
			const previous = () => ctx.evaluate(`Math.round(${ROOT}.querySelector('[aria-label="Previous change"]').getBoundingClientRect().left * 10) / 10`);
			const rest = await level();
			const moves = [];
			/** Marked's ring, reached by Tab, which Clean's is held to. */
			let markedRing = null;
			const read = async (what) => {
				const at = await level();
				moves.push(`${what} ${Math.round((at - rest) * 10) / 10}`);
				ctx.expect(Math.abs(at - rest) <= 1, true, `${what} leaves Level within 1px of rest (${at} against ${rest})`);
			};
			const select = await ctx.evaluate(`(() => { const r = ${SWITCH}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
			await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: select.x, y: select.y });
			await wait(200);
			await read('hover over the switch');
			await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
			// Focus by keyboard, so each control draws its :focus-visible ring.
			await ctx.evaluate(`(() => { ${SWITCH}.focus(); return true; })()`);
			const tab = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 };
			for (const what of ['Changes', 'Previous', 'Next', 'the modes', 'Back to now']) {
				await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...tab });
				await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...tab });
				await wait(150);
				await read(`focus on ${what}`);
				if (what === 'the modes') {
					markedRing = await ctx.evaluate(modeRing('Marked'));
					ctx.log(`Marked's ring by Tab: ${JSON.stringify(markedRing)}`);
					ctx.expect(markedRing?.focused && markedRing.visible && markedRing.outline === 'solid' && markedRing.width === '2px', true, 'Marked, reached by Tab, draws its 2px ring');
					await withThemeMatrix(ctx, async (combo) => {
						ctx.log(`shot ${(await ctx.frameShotOf(`${ROOT}.querySelector('.sheetsmith-compare-controls')`, shotName('compare-focus-marked', combo), {}))?.file ?? null}`);
					});
				}
			}
			const left = await previous();
			await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next change"]')`, 'Next change');
			await wait(300);
			ctx.expect(await previous(), left, "Previous's left edge is the same after the first step");
			await read('a first step');
			await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next change"]')`, 'Next change');
			await wait(300);
			await read('a later step');
			// **Clean by arrow key from Marked**, so its ring is the keyboard's
			// (design wave, D4): focused by a script after the pointer pressed
			// Next, a radio draws no :focus-visible, and the shot showed none.
			await ctx.evaluate(`(() => { ${modeOf('Marked')}.querySelector('input').focus(); return true; })()`);
			const right = { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 };
			await ctx.send('Input.dispatchKeyEvent', { type: 'keyDown', ...right });
			await ctx.send('Input.dispatchKeyEvent', { type: 'keyUp', ...right });
			await until(() => ctx.evaluate(`${modeOf('Clean')}?.querySelector('input')?.checked === true`), OPEN_BOUND_MS, 'ArrowRight from Marked did not choose Clean.');
			await wait(300);
			await read('Clean');
			const cleanRing = await ctx.evaluate(modeRing('Clean'));
			ctx.log(`Clean's ring by arrow key: ${JSON.stringify(cleanRing)}`);
			ctx.expect(cleanRing?.checked && cleanRing.focused && cleanRing.visible, true, 'Clean, reached by arrow key, is checked, focused and :focus-visible');
			ctx.expect(
				JSON.stringify([cleanRing?.outline, cleanRing?.width, cleanRing?.color]),
				JSON.stringify([markedRing?.outline, markedRing?.width, markedRing?.color]),
				"Clean's ring is Marked's: the same style, width and colour",
			);
			await withThemeMatrix(ctx, async (combo) => {
				ctx.log(`shot ${(await ctx.frameShotOf(`${ROOT}.querySelector('.sheetsmith-compare-controls')`, shotName('compare-focus-clean', combo), {}))?.file ?? null}`);
			});
			await chooseMode(ctx, 'Marked');
			await read('Marked again');
			await openChanges(ctx);
			await read('the list open');
			await escape(ctx);
			await until(() => ctx.evaluate(`${LIST} === null`), OPEN_BOUND_MS, 'Escape did not close the Changes list.');
			await wait(200);
			await read('the list closed');
			ctx.log(`Level against rest: ${moves.join('; ')}`);
		},
	},
	{
		name: 'a narrow desktop sheet of about 520px keeps the footer one row, the count whole, and Back to now last',
		async run(ctx) {
			// A long label, so the name has to give way: written into the Level 5
			// snapshot, a fixture the runner puts back after the check.
			await ctx.evaluate(`(async () => {
				const file = app.vault.getFileByPath(${JSON.stringify(LEVEL_5)});
				const text = await app.vault.read(file);
				await app.vault.modify(file, text.replace(/^sheet-snapshot-label: .*$/m, 'sheet-snapshot-label: ' + ${JSON.stringify(LONG_LABEL)}));
				return true;
			})()`);
			await enterCompare(ctx, LONG_LABEL);
			// The view is the `sheetsmith-sheet` container: its content box is
			// the inline size the phone query reads.
			const containerWidth = () =>
				ctx.evaluate(`(() => { const root = ${ROOT}; const s = getComputedStyle(root); return Math.round(root.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)); })()`);
			await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
			try {
				await wait(400);
				const wide = await containerWidth();
				// The window is set so the sheet, not the window, is the target.
				const target = 520;
				await ctx.send('Emulation.setDeviceMetricsOverride', { width: target + (1280 - wide), height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
				await wait(500);
				const narrow = await containerWidth();
				ctx.log(`the sheet container: ${wide}px at 1280, ${narrow}px at ${target + (1280 - wide)}`);
				ctx.expect(narrow >= 500 && narrow <= 560, true, `the sheet container measures 500 to 560px (${narrow})`);
				const read = () =>
					ctx.evaluate(`(() => {
						const line = ${ROOT}.querySelector('.sheetsmith-compare-controls');
						const drawn = [...line.children].filter((el) => getComputedStyle(el).display !== 'none');
						const rects = drawn.map((el) => el.getBoundingClientRect());
						const count = line.querySelector('.sheetsmith-compare-changes-count');
						const face = ${ROOT}.querySelector('.sheetsmith-snapshot-switch .sheetsmith-select-face');
						const suffix = line.querySelector('.sheetsmith-compare-changes-suffix');
						return {
							rows: Math.min(...rects.map((r) => r.bottom)) - Math.max(...rects.map((r) => r.top)) > 0 ? 1 : 2,
							overflow: line.scrollWidth > line.clientWidth,
							clipped: count.scrollWidth > count.clientWidth,
							last: drawn.at(-1)?.classList.contains('sheetsmith-compare-back-line') ?? false,
							ellipsis: face ? face.scrollWidth > face.clientWidth : null,
							suffixDrawn: !!suffix && !suffix.hidden && getComputedStyle(suffix).display !== 'none',
							suffix: suffix ? Math.round(suffix.getBoundingClientRect().width * 10) / 10 : null,
							suffixCut: suffix ? suffix.scrollWidth > suffix.clientWidth : null,
						};
					})()`);
				const at = await read();
				ctx.log(`narrow desktop: ${JSON.stringify(at)}`);
				ctx.expect(at.rows, 1, 'the footer is one row');
				ctx.expect(at.overflow, false, 'the footer does not overflow');
				ctx.expect(at.clipped, false, 'the count is not clipped');
				ctx.expect(at.last, true, 'Back to now ends the line');
				ctx.expect(at.ellipsis, true, 'the name ellipsises');
				// **Cut only where the room runs out** (design re-check N1): the
				// name's fitted width, its ink's end, and the room from the
				// chevron to the chip. What may lie between them, each read in
				// this step (§ Phone width, the 380px note):
				// - the banner's gap before the chip;
				// - the room the cut could not use. The engine keeps whole
				//   characters, so the fit hands back the empty box after the
				//   "…", less than the next character: the "…" is already
				//   inside the fitted width, so it is not part of this room;
				// - the switch's end padding, the ring's room after the chevron;
				// - the chevron's tail: its box past the rect HEADING_BLOCK
				//   paints (a `size` square rotated about its content box,
				//   where the box also holds its border). Read off the mark's
				//   computed style, never off the tracks, so a date track that
				//   takes width again (design re-check N1) still fails here.
				// Plus one layout unit. Nothing else: the date's track is 0px
				// here and the block has no column gap, so the 4px a gap before
				// that track once took is not a term (owner: a dead gap, which
				// read 35.6px against 26 at this label). And the parts are
				// checked to make up the whole room, so no dead room hides. The
				// next character is NAME_INK_GAP's, so the assertions read one
				// cut. The heading has one column on desktop (owner), so no gap
				// of its own.
				const name = await ctx.evaluate(NAME_INK_GAP);
				const room = await ctx.evaluate(`(() => {
					const root = ${ROOT};
					const banner = root.querySelector(':scope > .sheetsmith-snapshot-banner');
					const heading = banner.querySelector('.sheetsmith-snapshot-heading');
					const wrapper = banner.querySelector('.sheetsmith-snapshot-switch');
					const block = ${HEADING_BLOCK};
					const chip = banner.querySelector('.sheetsmith-snapshot-chip').getBoundingClientRect();
					const px = (v) => parseFloat(v) || 0;
					const after = getComputedStyle(wrapper, '::after');
					const size = px(after.width);
					const box = after.boxSizing === 'border-box' ? size : size + px(after.paddingLeft) + px(after.paddingRight) + px(after.borderLeftWidth) + px(after.borderRightWidth);
					return {
						tail: box - size / 2 - (size * Math.SQRT2) / 2,
						empty: heading.getBoundingClientRect().right - wrapper.getBoundingClientRect().right,
						space: block?.chevron ? chip.left - block.chevron.right : null,
						bannerGap: px(getComputedStyle(banner).columnGap),
						switchEnd: px(getComputedStyle(wrapper).paddingRight),
						switchGap: px(getComputedStyle(wrapper).columnGap),
						headingColumns: getComputedStyle(heading).gridTemplateColumns,
						columns: getComputedStyle(wrapper).gridTemplateColumns,
					};
				})()`);
				ctx.log(`narrow desktop: the cut name ${JSON.stringify(name)}; the room to the chip ${JSON.stringify(room)}`);
				ctx.expect(name?.truncated ?? null, true, 'narrow desktop: the long name is cut');
				ctx.expect(typeof name?.fitted === 'string' && name.fitted !== '', true, `narrow desktop: the name's column is fitted (${name?.fitted})`);
				ctx.expect(inkGapHolds(name), true, `narrow desktop: the chevron is at most ${NAME_INK_ROOM}px after the name's ink (${name?.gap}px, ink ends at ${name?.ink})`);
				const r3 = (n) => (typeof n === 'number' ? Math.round(n * 1000) / 1000 : n);
				ctx.expect(keepsLead(name), true, `narrow desktop: the chevron starts ${name?.gapToken}px after the name's column (read ${r3(name?.lead)}px, the column moving ${r3(name?.drift)}px while read)`);
				// The same 8px in every theme, as at 380: a theme change is not a
				// width, so the narrow desktop is as exposed as the phone.
				await expectNameFitInEveryTheme(ctx, 'narrow desktop');
				// The parts make up the whole room: the banner's gap, the empty
				// box, the end padding and the tail, and nothing besides.
				const parts = room.bannerGap + room.empty + room.switchEnd + room.tail;
				ctx.expect(
					room.space !== null && Math.abs(room.space - parts) <= LAYOUT_UNIT,
					true,
					`narrow desktop: the room to the chip is its parts and no more: ${r3(room.space)}px against ${r3(parts)}px (the banner's ${room.bannerGap}px gap, ${r3(room.empty)}px of empty box, the switch's ${room.switchEnd}px end padding, the chevron's ${r3(room.tail)}px tail; the switch's column gap ${room.switchGap}px, its columns ${room.columns})`,
				);
				const allowed = name === null || name.next === null ? null : room.bannerGap + room.switchEnd + name.next + room.tail + LAYOUT_UNIT;
				ctx.expect(
					allowed !== null && room.space !== null && room.space >= 0 && room.space <= allowed,
					true,
					`narrow desktop: the name is cut only where it would overrun the chip: ${r3(room.space)}px from the chevron to the chip, at most ${r3(allowed)}px (the banner's ${room.bannerGap}px gap, the switch's ${room.switchEnd}px end padding, the next character's ${r3(name?.next)}px against ${r3(room.empty)}px of empty box, the chevron's ${r3(room.tail)}px tail, and one layout unit, ${r3(LAYOUT_UNIT)}px; the heading's columns ${room.headingColumns})`,
				);
				// Level 5's layout changed since, so the suffix is drawn here.
				ctx.expect(at.suffixDrawn, true, 'the layout changed suffix is drawn at narrow desktop');
				await shootThemes(ctx, 'compare-narrow');
				await ctx.evaluate(countAt(999));

				await wait(200);
				const many = await read();
				ctx.log(`narrow desktop, three digits: ${JSON.stringify(many)}`);
				ctx.expect(many.rows === 1 && !many.overflow && !many.clipped, true, 'with 999 changes the footer is still one row, whole');
				// **The suffix is what gave way** (docs/features/snapshot-banner.md
				// § Vault check, Narrow desktop): narrower than at two digits, or
				// already given way to nothing and cut.
				ctx.expect(
					many.suffix !== null && at.suffix !== null && (many.suffix < at.suffix || (many.suffix === 0 && many.suffixCut)),
					true,
					`the suffix gave way to the third digit (${at.suffix}px, then ${many.suffix}px)`,
				);
				await stuckAtFoot(ctx);
				const stuckLine = await ctx.evaluate(`Math.round(${ROOT}.querySelector(':scope > .sheetsmith-compare-controls').getBoundingClientRect().height * 10) / 10`);
				ctx.expect(Math.abs(stuckLine - 44) <= 0.5, true, `narrow desktop: the stuck line is 44px (${stuckLine}px)`);
				await expectStuckPaint(ctx, 'narrow desktop');
				await shootThemes(ctx, 'compare-narrow-stuck');
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await wait(400);
			}
		},
	},
	{
		name: 'at 1280 a short name is whole and the chevron sits right after it, with no fitted width',
		async run(ctx) {
			await enterCompare(ctx);
			await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
			try {
				await wait(400);
				const name = await ctx.evaluate(NAME_INK_GAP);
				ctx.log(`the short name at 1280: ${JSON.stringify(name)}`);
				ctx.expect(name?.truncated ?? null, false, 'Level 5 is whole at 1280');
				ctx.expect(name?.fitted ?? null, '', 'no width is fitted where the name is whole');
				// The column gap and the chevron's overhang, 6px by the stylesheet;
				// the same bound as the phone's, so one rule holds at both widths.
				ctx.expect(inkGapHolds(name), true, `the chevron is at most ${NAME_INK_ROOM}px after the name (${name?.gap}px)`);
				// **Where the date is wider than the name and the chevron**, it
				// is drawn under both, across the block's three tracks: the
				// chevron keeps a card's gap after the name, and the block ends
				// where the date does, its third track taking the difference
				// and nothing more, the date whole.
				ctx.expect(keepsLead(name), true, `1280: the chevron starts ${name?.gapToken}px after the name's column (read ${name ? Math.round(name.lead * 1000) / 1000 : null}px, the column moving ${name ? Math.round(name.drift * 1000) / 1000 : null}px while read)`);
				const wide = await ctx.evaluate(`(() => {
					const block = ${HEADING_BLOCK};
					const wrapper = ${SWITCH}?.closest('.sheetsmith-snapshot-switch') ?? null;
					const meta = wrapper?.querySelector(':scope > .sheetsmith-snapshot-meta') ?? null;
					if (!block?.chevron || !wrapper || !meta) return null;
					const end = block.wrapper.right - (parseFloat(getComputedStyle(wrapper).paddingRight) || 0);
					return { dateRight: block.meta.right, chevronRight: block.chevron.right, contentEnd: end, dateWhole: meta.scrollWidth <= meta.clientWidth, columns: getComputedStyle(wrapper).gridTemplateColumns };
				})()`);
				ctx.log(`1280, the date under a short name: ${JSON.stringify(wide)}`);
				ctx.expect(wide !== null && wide.dateRight > wide.chevronRight, true, `1280: the date reaches past the chevron, so this is the wider date's case (${wide?.dateRight} against ${wide?.chevronRight})`);
				ctx.expect(
					wide !== null && wide.dateWhole && Math.abs(wide.contentEnd - wide.dateRight) <= LAYOUT_UNIT,
					true,
					`1280: the block ends where the date does, the date whole (${wide?.contentEnd} against ${wide?.dateRight}; columns ${wide?.columns})`,
				);
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await wait(400);
			}
		},
	},
	{
		name: 'the panel is three rows: the chip at its top-right corner, the date under the name, and one controls line at 1280 with the sidebar open and on a 700px sheet, 44px at rest and stuck, a step or a pick moving no arrow',

		async run(ctx) {
			// **Three rows at every desktop width** (docs/features/snapshot-banner.md
			// § Owner amendment, 2026-12-13). The owner's width first: 1280 with
			// the left sidebar open, opened if the runner left it closed and put
			// back after.
			await enterCompare(ctx);
			const left = await paneState(ctx);
			await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
			try {
				await ctx.evaluate(`(() => { if (app.workspace.leftSplit.collapsed) app.workspace.leftSplit.expand(); return true; })()`);
				await wait(600);
				const wide = await expectPanelLayout(ctx, '1280, the sidebar open');
				await shootThemes(ctx, 'compare-panel');
				// **A step and Clean move nothing**: every control's place and
				// size across the line, and the banner's height, before and after.
				const PLACES = `(() => {
					const root = ${ROOT};
					const line = root.querySelector(':scope > .sheetsmith-compare-controls');
					const banner = root.querySelector(':scope > .sheetsmith-snapshot-banner');
					const round = (n) => Math.round(n * 10) / 10;
					return {
						controls: [...line.children].map((el) => { const r = el.getBoundingClientRect(); return [round(r.left), round(r.width), round(r.height)]; }),
						banner: round(banner.getBoundingClientRect().height),
						line: round(line.getBoundingClientRect().height),
					};
				})()`;
				const before = await ctx.evaluate(PLACES);
				await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-step:not(.sheetsmith-compare-previous)')`, 'Next');
				await until(async () => /^1 of /.test((await chrome(ctx)).count ?? ''), OPEN_BOUND_MS, 'Next did not step to the first change.');
				await wait(300);
				const stepped = await ctx.evaluate(PLACES);
				ctx.log(`before a step ${JSON.stringify(before)}, after ${JSON.stringify(stepped)}`);
				ctx.expect(JSON.stringify(stepped), JSON.stringify(before), '1280: a step moves no control and no row');
				const phrase = await ctx.evaluate(`(() => {
					const button = ${CHANGES};
					const count = button.querySelector('.sheetsmith-compare-changes-count').getBoundingClientRect();
					const suffix = button.querySelector('.sheetsmith-compare-changes-suffix');
					return { text: button.querySelector('.sheetsmith-compare-changes-count').innerText + suffix.innerText, gap: Math.round((suffix.getBoundingClientRect().left - count.right) * 10) / 10 };
				})()`);
				ctx.log(`the count after a step: ${JSON.stringify(phrase)}`);
				ctx.expect(phrase.text, '1 of 10 · layout changed', 'after a step Changes reads 1 of 10 · layout changed');
				ctx.expect(Math.abs(phrase.gap) <= 0.5, true, `the suffix follows the count with no gap inside the button (${phrase.gap}px)`);
				await chooseMode(ctx, 'Clean');
				const clean = await ctx.evaluate(PLACES);
				ctx.expect(JSON.stringify(clean), JSON.stringify(before), '1280: Clean moves no control and no row');
				await chooseMode(ctx, 'Marked');
				// **A pick moves no arrow either**: the count's reserve does not
				// depend on the compare, so Session 12's plain *No changes* holds
				// the same width as Level 5's *10 changes · layout changed*.
				const ARROWS = `(() => {
					const line = ${ROOT}.querySelector(':scope > .sheetsmith-compare-controls');
					const round = (n) => Math.round(n * 10) / 10;
					const at = (el) => { const r = el.getBoundingClientRect(); return [round(r.left), round(r.right)]; };
					return {
						slot: at(line.querySelector('.sheetsmith-compare-changes-slot')),
						previous: at(line.querySelector('.sheetsmith-compare-previous')),
						next: at(line.querySelector('.sheetsmith-compare-step:not(.sheetsmith-compare-previous)')),
					};
				})()`;
				const onLevel5 = await ctx.evaluate(ARROWS);
				await pickSnapshot(ctx, 'Session 12');
				const onSession12 = await ctx.evaluate(ARROWS);
				await pickSnapshot(ctx, 'Level 5');
				const backOn5 = await ctx.evaluate(ARROWS);
				ctx.log(`the arrows on Level 5 ${JSON.stringify(onLevel5)}, on Session 12 ${JSON.stringify(onSession12)}, on Level 5 again ${JSON.stringify(backOn5)}`);
				ctx.expect(JSON.stringify(onSession12), JSON.stringify(onLevel5), '1280: picking Session 12, which has no changes, moves neither the count nor the arrows');
				ctx.expect(JSON.stringify(backOn5), JSON.stringify(onLevel5), '1280: picking Level 5 again moves nothing');
				// **Stuck, a card of its own on the page's strip**.
				const sticky = await stickyReading(ctx, '1280, the sidebar open');
				ctx.expect(sticky.scrolls, true, 'the sheet scrolls at 1280 with the sidebar open');
				if (sticky.scrolls) {
					ctx.expect(Math.abs(sticky.lineTop - sticky.visibleTop) <= 1, true, `1280: after scrolling to the foot the line's top is the scroller's visible top (${sticky.lineTop} against ${sticky.visibleTop})`);
					ctx.expect(sticky.covered, false, '1280: nothing covers the line');
					await expectStuckPaint(ctx, '1280, the sidebar open');
					const pressed = await ctx.evaluate(`(() => {
						const line = ${ROOT}.querySelector(':scope > .sheetsmith-compare-controls');
						const banner = ${ROOT}.querySelector(':scope > .sheetsmith-snapshot-banner');
						return banner.getBoundingClientRect().bottom <= line.getBoundingClientRect().top + 0.5;
					})()`);
					ctx.expect(pressed, true, '1280: the banner has scrolled away above the stuck line');
					await shootThemes(ctx, 'compare-panel-stuck');
					// **A tinted card under the stuck card's corners**, for the
					// owner's eye: Level's card (tagged *Now 7*), or failing it the
					// first marked box whose fill is the accent tint, scrolled so
					// its top passes 12px under the line's foot.
					const over = await ctx.evaluate(`(() => {
						const root = ${ROOT};
						const line = root.querySelector(':scope > .sheetsmith-compare-controls');
						const probe = document.body.createDiv();
						probe.style.setProperty('color', 'var(--interactive-accent)');
						const accent = getComputedStyle(probe).color;
						probe.remove();
						const tintOf = (el) => {
							const p = el.createDiv();
							p.style.setProperty('color', 'var(--sheetsmith-tint)');
							const colour = getComputedStyle(p).color;
							p.remove();
							return colour;
						};
						const tinted = (el) => el.getBoundingClientRect().height > 0 && /linear-gradient/.test(getComputedStyle(el).backgroundImage) && tintOf(el) === accent;
						const level = ${cellOf('Level')}?.querySelector('.sheetsmith-compare-changed') ?? null;
						const chosen = level && tinted(level) ? level : [...root.querySelectorAll('.sheetsmith-grid .sheetsmith-compare-changed')].find(tinted) ?? null;
						if (chosen === null) return null;
						root.scrollTop += chosen.getBoundingClientRect().top - (line.getBoundingClientRect().bottom - 12);
						return {
							box: chosen.tagName.toLowerCase() + '.' + [...chosen.classList].join('.'),
							level: chosen === level,
							fill: getComputedStyle(chosen).backgroundImage,
							tint: tintOf(chosen),
							accent,
						};
					})()`);
					ctx.log(`the tinted box scrolled under the stuck line: ${JSON.stringify(over)}`);
					ctx.expect(over !== null, true, 'a marked box filled with the accent tint is drawn to scroll under the stuck line');
					ctx.expect(over !== null && /linear-gradient/.test(over.fill) && over.tint === over.accent, true, `the chosen box's fill is the accent tint (${over?.fill}; tint ${over?.tint} against the accent ${over?.accent})`);
					await until(
						() => ctx.evaluate(`${ROOT}.querySelector(':scope > .sheetsmith-compare-controls')?.classList.contains('is-stuck') ?? false`),
						OPEN_BOUND_MS,
						'The controls line was not stuck over the marked box.',
					);
					await wait(300);
					await shootThemes(ctx, 'compare-stuck-over-mark');
				}
				// **The same on a 700px sheet**: the window narrowed by what the
				// sheet must lose, the sidebar still open.
				await ctx.evaluate(`(() => { ${ROOT}.scrollTop = 0; return true; })()`);
				const target = 700;
				await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280 - ((wide?.sheet ?? target) - target), height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
				await wait(600);
				const medium = await expectPanelLayout(ctx, '700');
				ctx.expect(medium !== null && Math.abs(medium.sheet - target) <= 20, true, `the sheet measures about ${target}px (${medium?.sheet})`);
				await shootThemes(ctx, 'compare-panel-700');
				const stuck700 = await stickyReading(ctx, '700');
				ctx.expect(stuck700.scrolls, true, 'the sheet scrolls at 700');
				if (stuck700.scrolls) {
					ctx.expect(Math.abs(stuck700.lineTop - stuck700.visibleTop) <= 1, true, `700: the stuck line is flush with the scroller's visible top (${stuck700.lineTop} against ${stuck700.visibleTop})`);
					await expectStuckPaint(ctx, '700');
				}
				await ctx.evaluate(`(() => { ${ROOT}.scrollTop = 0; return true; })()`);
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await restorePane(ctx, left).catch(() => undefined);
				await wait(400);
			}
		},
	},
	{
		name: 'a stuck line at 1280 is flush with the top, a card with the panel fill, edges, radius and insets, on a strip of the page',

		async run(ctx) {
			await enterCompare(ctx);
			await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
			try {
				await wait(400);
				const sticky = await stickyReading(ctx, 'desktop 1280');
				ctx.expect(sticky.scrolls, true, 'the sheet scrolls');
				if (sticky.scrolls) ctx.expect(Math.abs(sticky.lineTop - sticky.visibleTop) <= 1, true, `the line's top is the scroller's visible top (${sticky.lineTop} against ${sticky.visibleTop})`);
				await expectStuckPaint(ctx, 'desktop 1280');
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await wait(400);
			}
		},
	},
	{
		name: "the panel's muted text reads at least 4.5:1 on the panel and on the chip, and the switch closed and open, in every theme combination",
		async run(ctx) {
			await enterCompare(ctx);
			await withThemeMatrix(ctx, async (combo) => {
				const date = await contrastOf(ctx, `${ROOT}.querySelector('.sheetsmith-snapshot-meta-date')`);
				const chip = await contrastOf(ctx, `${ROOT}.querySelector('.sheetsmith-snapshot-chip-words')`);
				ctx.log(`${combo.name}: the date ${date}:1 on the panel, the chip ${chip}:1 on its fill`);
				ctx.expect(date !== null && date >= 4.5, true, `--text-muted on the panel reaches 4.5:1 in ${combo.name} (${date})`);
				ctx.expect(chip !== null && chip >= 4.5, true, `--text-muted on the chip reaches 4.5:1 in ${combo.name} (${chip})`);
				// The switch's closed name and its open list (issue 6), read off
				// computed styles: macOS draws the list as a native menu.
				const list = (await ctx.evaluate(dropdownsIn(`${SWITCH}.closest('.sheetsmith-snapshot-switch')`))) ?? [];
				const items = list.flatMap((one) => one.items);
				ctx.log(`${combo.name}: the switch's face ${list.map((one) => one.closed).join(', ')}:1, its list ${Math.min(...items.map((item) => item.ratio))}:1 at the lowest of ${items.length}`);
				ctx.expect(items.length > 0, true, `${combo.name}: the switch's list holds options`);
				ctx.expect(shortfalls(list, combo.name), [], `${combo.name}: the switch reads at least 4.5:1 closed and open`);
			});
		},
	},
	{
		name: 'forced colors keep the panel, the chip, the checked mode and the stuck edge',
		async run(ctx) {
			await enterCompare(ctx);
			await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
			await ctx.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
			try {
				await wait(400);
				const forced = await forcedBanner(ctx);
				ctx.log(`forced colors at 1280: ${JSON.stringify(forced)}`);
				expectForcedBanner(ctx, forced, '1280');
				ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-banner-forced-colors')}`);
				await stuckAtFoot(ctx);
				const edge = await ctx.evaluate(`(() => {
					const line = ${ROOT}.querySelector('.sheetsmith-compare-controls');
					const before = getComputedStyle(line, '::before');
					const probe = document.body.createDiv();
					probe.style.backgroundColor = 'CanvasText';
					const canvasText = getComputedStyle(probe).backgroundColor;
					probe.remove();
					return {
						stuck: line.classList.contains('is-stuck'),
						styles: [before.borderTopStyle, before.borderRightStyle, before.borderBottomStyle, before.borderLeftStyle],
						widths: [before.borderTopWidth, before.borderRightWidth, before.borderBottomWidth, before.borderLeftWidth],
						colours: [before.borderTopColor, before.borderRightColor, before.borderBottomColor, before.borderLeftColor],
						canvasText,
					};
				})()`);
				ctx.log(`the stuck edge in forced colors: ${JSON.stringify(edge)}`);
				// The card's edges are real borders, which forced colors repaint
				// in CanvasText: no stand-in edge is needed.
				ctx.expect(
					edge.stuck && edge.styles.every((one) => one === 'solid') && edge.widths.every((one) => one === '1px') && edge.colours.every((one) => one === edge.canvasText),
					true,
					'a stuck line draws its card in 1px CanvasText edges on all four sides',
				);
				ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-banner-forced-colors-stuck')}`);
			} finally {
				await ctx.send('Emulation.setEmulatedMedia', { features: [] });
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await wait(400);
			}
		},
	},
	{
		name: 'Session 12 at rest at 1280 reads No changes in the panel',
		async run(ctx) {
			await enterCompare(ctx, 'Session 12');
			await ctx.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: DESKTOP_STICKY_HEIGHT, deviceScaleFactor: 0, mobile: false });
			try {
				await wait(400);
				ctx.expect((await chrome(ctx)).count, 'No changes', 'the count');
				// The pointer off anything with a tooltip: it was last on the
				// file explorer, whose tooltip the shots once caught (design wave,
				// D5). The chip draws no hover state.
				await pointerOff(ctx);
				await shootThemes(ctx, 'compare-session-12');
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
				await wait(400);
			}
		},
	},
	{
		name: 'leaving by Back to now, Esc and the history icon puts the sheet back to now with the note byte-identical',
		async run(ctx) {
			const before = sha256(noteBytes(ctx, note));
			await enterCompare(ctx);
			await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next change"]')`, 'Next change');
			await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next change"]')`, 'Next change');
			await chooseMode(ctx, 'Clean');
			await chooseMode(ctx, 'Marked');
			await backToNow(ctx);
			ctx.expect(await ctx.evaluate(`${cellOf('Level')}?.querySelector('input')?.value ?? null`), '7', 'Level reads 7');
			ctx.expect(await ctx.evaluate(`${HISTORY}.classList.contains('is-active')`), false, 'the history icon is plain');
			await enterCompare(ctx);
			await ctx.evaluate(`(() => { ${ROOT}.querySelector('.sheetsmith-compare-back-line').focus(); return true; })()`);
			await escape(ctx);
			await until(async () => !(await comparing(ctx)), OPEN_BOUND_MS, 'Esc did not leave compare.');
			await enterCompare(ctx);
			await clickAt(ctx, HISTORY, 'the history icon');
			await until(async () => !(await comparing(ctx)), OPEN_BOUND_MS, 'The history icon did not leave compare.');
			ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-left')}`);
			const after = sha256(await settle(ctx, note));
			ctx.log(`hash before ${before === after ? '=' : '≠'} hash after`);
			ctx.expect(after, before, 'the note is byte-identical');
		},
	},
	{
		name: 'a snapshot of now reads No changes as text, with Previous and Next disabled',
		async run(ctx) {
			await enterCompare(ctx, 'Session 12');
			ctx.expect((await chrome(ctx)).count, 'No changes', 'the count');
			const plain = await ctx.evaluate(PLAIN_COUNT);
			ctx.log(`No changes as text: ${JSON.stringify(plain)}`);
			ctx.expect(plain.text, 'No changes', 'No changes is drawn as text');
			ctx.expect(plain.tag, 'SPAN', 'No changes is not a button');
			ctx.expect(plain.buttonShown, false, 'the Changes button is not drawn');
			ctx.expect(plain.popup, false, 'No changes opens no popup');
			ctx.expect(plain.chevron === 'none' || plain.chevron === 'normal', true, `No changes draws no chevron (${plain.chevron})`);
			ctx.expect(plain.firstStop, 'Previous change', "the line's first tab stop is Previous, not No changes");
			ctx.expect(JSON.stringify(plain.order), JSON.stringify(['No changes', 'Previous change', 'Next change']), 'No changes is read before Previous and Next');
			ctx.expect(
				await ctx.evaluate(`['Previous change', 'Next change'].map((name) => ${ROOT}.querySelector('[aria-label="' + name + '"]')?.getAttribute('aria-disabled')).join()`),
				'true,true',
				'Previous and Next are disabled',
			);
		},
	},
	{
		name: 'the row action opens the snapshot in its own view, whose window opens a snapshot, not a compare',
		async run(ctx) {
			await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
			await clickAt(ctx, HISTORY, 'the history header action');
			await until(() => ctx.evaluate(`${MODAL} !== null`), OPEN_BOUND_MS, 'The snapshots window did not open.');
			await clickAt(ctx, `${MODAL}.querySelector('.sheetsmith-snapshots-open-note[aria-label="Open Level 5"]')`, 'Open Level 5');
			const opened = await until(
				() =>
					ctx.evaluate(`(() => {
						const leaf = app.workspace.getMostRecentLeaf();
						if (leaf?.view?.getViewType() !== 'sheetsmith-snapshot' || leaf.view.file?.path !== ${JSON.stringify(LEVEL_5)}) return null;
						window.__sheetsmithCompareCheck = leaf;
						return true;
					})()`),
				OPEN_BOUND_MS,
				'Open Level 5 did not open the snapshot view.',
			);
			try {
				ctx.expect(opened, true, 'the snapshot opened in its own view');
				await ctx.evaluate(`(() => { window.__sheetsmithCompareCheck.view.openSnapshots(); return true; })()`);
				await until(() => ctx.evaluate(`${MODAL}?.querySelectorAll('.sheetsmith-snapshots-row').length === 2`), OPEN_BOUND_MS, 'The window from the snapshot did not list both.');
				ctx.expect(await ctx.evaluate(`${MODAL}.querySelector('.sheetsmith-snapshots-open-note') === null`), true, 'no secondary action there');
				await escape(ctx);
				ctx.expect(await comparing(ctx), false, 'the sheet is not comparing');
			} finally {
				await ctx.evaluate(`(() => { window.__sheetsmithCompareCheck?.detach(); delete window.__sheetsmithCompareCheck; return true; })()`);
			}
		},
	},
	{
		name: 'the snapshot deleted while comparing puts the sheet back to now, with a notice',
		async run(ctx) {
			await enterCompare(ctx);
			await ctx.evaluate(`app.fileManager.trashFile(app.vault.getFileByPath(${JSON.stringify(LEVEL_5)}))`);
			await until(async () => !(await comparing(ctx)), OPEN_BOUND_MS, 'Deleting the snapshot did not leave compare.');
			ctx.expect(
				await ctx.evaluate(`[...document.querySelectorAll('.notice')].some((el) => el.textContent.includes('The snapshot was deleted, so the sheet is back to now.'))`),
				true,
				'the notice says so',
			);
			ctx.expect(existsSync(join(ctx.vault, LEVEL_5)), false, 'the snapshot is gone, for the runner to restore');
		},
	},
	{
		name: 'a layout save while comparing redraws the compare, with Inventory renamed Pack',
		async run(ctx) {
			await enterCompare(ctx);
			await ctx.evaluate(`(async () => {
				const file = app.vault.getFileByPath(${JSON.stringify(LAYOUT)});
				const layout = JSON.parse(await app.vault.read(file));
				const rename = (list) => list.forEach((one) => { if (one.id === 'inventory') one.label = 'Pack'; if (one.children) rename(one.children); });
				rename(layout.components);
				await app.vault.modify(file, JSON.stringify(layout, null, '\\t'));
				// What the layout editor's save does next (\`open-sheets.ts\`,
				// \`refreshSheets\`): every open sheet redraws. A bare modify is
				// not one of the layout file events the plugin listens to.
				for (const leaf of app.workspace.getLeavesOfType('sheetsmith-sheet')) leaf.view.refresh?.();
				return true;
			})()`);
			await until(
				() => ctx.evaluate(`${ROOT}.querySelector('[data-sheetsmith-component="inventory"]')?.textContent.includes('Pack') === true`),
				OPEN_BOUND_MS,
				'The compare did not redraw with Pack.',
			);
			ctx.expect(await comparing(ctx), true, 'still comparing');
		},
	},
	{
		name: "on a live sheet a form's tag on a Pool keeps its top inline-start corner and overlaps no stepper, on desktop and at 380px",
		async run(ctx) {
			// Mira has no form in play, Bear pushes at Initiative alone, and Hit
			// points' ceiling reads no modifier, so the check writes the layout and
			// the note (`bearOnHitPoints`). Both are fixtures the runner restores.
			await bearOnHitPoints(ctx);
			const desktop = await liveFormTagReading(ctx, 'desktop');
			// A phone draws the Pool about 346px wide at 380 (the grid is one
			// column); the desktop's two columns may already be narrower.
			if (desktop !== null && desktop.width <= 300) {
				ctx.log(`the desktop Pool is ${desktop.width}px, narrower than a 380px phone draws it, so the phone is not measured`);
				return;
			}
			const reachable = await ctx.evaluate(`typeof app.emulateMobile === 'function'`);
			if (!reachable) throw new Error('app.emulateMobile is not reachable on this app, so the phone width cannot be measured.');
			let switched = false;
			let failure = null;
			try {
				switched = true;
				await setMobileEmulation(ctx, true);
				await ctx.send('Emulation.setDeviceMetricsOverride', { width: 380, height: 800, deviceScaleFactor: 3, mobile: true });
				await wait(500);
				if (!(await ctx.evaluate(`window.__sheetsmithVaultCheck !== undefined`))) await ctx.open();
				await until(
					() => ctx.evaluate(`${cellOf('Hit points')}?.querySelector(".sheetsmith-pool > .sheetsmith-in-play-mark[aria-hidden='true']") != null`),
					OPEN_BOUND_MS,
					"The phone's sheet did not draw Bear's tag on Hit points.",
				);
				const phone = await liveFormTagReading(ctx, 'phone');
				ctx.log(`shot ${await ctx.shotOf(`${cellOf('Hit points')}`, 'live-pool-tag-phone')}`);
				if (phone !== null && desktop !== null) ctx.log(`Pool widths: desktop ${desktop.width}px, phone ${phone.width}px`);
			} catch (thrown) {
				failure = thrown;
			}
			try {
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
		},
	},
];
