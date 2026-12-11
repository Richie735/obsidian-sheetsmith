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
 * The checks that write do so deliberately and on their own: step 7 writes
 * Mira's Level through `vault.modify`, step 12 trashes the snapshot through
 * `fileManager.trashFile`, step 13 renames *Inventory* in today's layout, and
 * step 14 makes Hit points' `max` read `mod.self` in today's layout and puts
 * Bear in play on Mira's note with a typed push at `hp.max`, so a live form tag
 * lands on a Pool. The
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
import { noteBytes, settle, until, wait, WRITE_BOUND_MS } from '../drive.mjs';
import { sha256 } from '../vault-guard.mjs';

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
			check.rest = { shadow: getComputedStyle(check.line).boxShadow, height: check.line.getBoundingClientRect().height, stuck: check.line.classList.contains('is-stuck') };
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
		const { line, scroller, sticky, chain, names, border, rest, room } = window.__sheetsmithStickyCheck;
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
			stuckEdge: { shadow: getComputedStyle(line).boxShadow, height: r.height, stuck: line.classList.contains('is-stuck') },
		};
	})()`);
	const { room } = reading;
	ctx.log(`${where}: viewport ${room.viewport}px tall; scroller ${room.size}, ${room.overflow}px of scroll room against the line's offset ${room.offset}px and a ${STICKY_ROOM_MARGIN}px margin`);
	if (!(room.overflow > room.offset + STICKY_ROOM_MARGIN)) {
		throw new Error(`not enough room to scroll the controls line to the top (${where}): the scroller overflows by ${room.overflow}px (${room.size}), the line sits ${room.offset}px below its visible top, and the check needs ${room.offset + STICKY_ROOM_MARGIN}px, in a ${room.viewport}px viewport.`);
	}
	ctx.log(`${where}: scroller ${reading.scroller} (scrollTop ${reading.scrollTop}), sticky container ${reading.sticky}${reading.same ? '' : ' (not the scroller)'}; line top ${reading.lineTop} against the visible top ${reading.visibleTop}${reading.covered ? ', covered at its centre' : ''}`);
	ctx.log(`${where}: chain ${reading.chain.join(' > ')}`);
	ctx.log(`${where}: lower edge at rest ${JSON.stringify(reading.rest)}, stuck ${JSON.stringify(reading.stuckEdge)}, border colour ${reading.border}`);
	// The stuck line's lower rule: the border colour, 1px, only while stuck,
	// and the line the same height either way.
	ctx.expect(reading.rest.stuck, false, `${where}: the line is not stuck at the top of the scroll`);
	ctx.expect(reading.rest.shadow.includes(reading.border), false, `${where}: no lower rule at rest (${reading.rest.shadow})`);
	ctx.expect(reading.stuckEdge.stuck, true, `${where}: the line is stuck at the foot`);
	ctx.expect(reading.stuckEdge.shadow.includes(reading.border) && /0px -1px 0px/.test(reading.stuckEdge.shadow) && reading.stuckEdge.shadow.includes('inset'), true, `${where}: a 1px lower rule in the border colour while stuck (${reading.stuckEdge.shadow})`);
	ctx.expect(Math.abs(reading.stuckEdge.height - reading.rest.height) < 0.5, true, `${where}: the line keeps its height when it sticks (${reading.rest.height} and ${reading.stuckEdge.height})`);
	return { scrolls: true, ...reading };
}

/** The open snapshots window. */
const MODAL = `document.querySelector('.sheetsmith-snapshots-modal')`;
/** The sheet's history header action. */
const HISTORY = `${SHEET}.view.containerEl.querySelector('.view-header .view-action[data-icon="history"], .view-header .view-action:has(.lucide-history)')`;

/** How long a view may take to open and draw. */
const OPEN_BOUND_MS = 10000;

/** An expression yielding the cell holding the component labelled `label`. */
const cellOf = (label) =>
	`[...${ROOT}.querySelectorAll('[data-sheetsmith-component]')].find((cell) => [...cell.querySelectorAll('.sheetsmith-component-label, .sheetsmith-card-set-label, .sheetsmith-table-label')].some((el) => el.textContent === ${JSON.stringify(label)}))`;

/**
 * A real left click at the centre of what `elementExpr` yields, once it has
 * stopped moving and is the element on top (`character-snapshots.mjs`, whose
 * reasons hold here: a modal scales in, a notice slides over the header).
 */
async function clickAt(ctx, elementExpr, what) {
	let seen = null;
	try {
		seen = await until(
			() =>
				ctx.evaluate(`new Promise((resolve) => {
					const el = ${elementExpr};
					if (!el) return resolve(null);
					el.scrollIntoView({ block: 'center', inline: 'nearest' });
					const a = el.getBoundingClientRect();
					setTimeout(() => {
						const b = el.getBoundingClientRect();
						if (a.x !== b.x || a.y !== b.y || b.width === 0) return resolve(null);
						const x = b.x + b.width / 2;
						const y = b.y + b.height / 2;
						const top = document.elementFromPoint(x, y);
						const notice = top?.closest('.notice');
						if (notice && !notice.contains(el)) { notice.remove(); return resolve(null); }
						if (top !== el && !el.contains(top)) return resolve(null);
						resolve({ x, y });
					}, 50);
				})`),
			OPEN_BOUND_MS,
			'',
		);
	} catch {
		if (await ctx.evaluate('document.hidden')) throw new Error(`${what}: the Obsidian window is hidden, so nothing draws.`);
		throw new Error(`${what} could not be pressed.`);
	}
	const { x, y } = seen;
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
	await ctx.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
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

/** Whether the sheet is comparing. */
const comparing = (ctx) => ctx.evaluate(`${ROOT}.classList.contains('sheetsmith-comparing')`);

/** What the compare's chrome says. */
const chrome = (ctx) =>
	ctx.evaluate(`(() => {
		const root = ${ROOT};
		// The plain label where the character has one snapshot, the switch's
		// chosen option where it has more.
		const select = root.querySelector('.sheetsmith-snapshot-switch-select');
		return {
			label: select ? (select.options[select.selectedIndex]?.text ?? null) : (root.querySelector('.sheetsmith-snapshot-label')?.textContent ?? null),
			meta: root.querySelector('.sheetsmith-snapshot-meta')?.textContent ?? null,
			count: root.querySelector('.sheetsmith-compare-count-wide')?.textContent ?? null,
			live: root.querySelector('.sheetsmith-snapshot-banner [aria-live]')?.textContent ?? null,
			strip: [...root.querySelectorAll('.sheetsmith-compare-strip li')].filter((li) => !li.hidden).map((li) => li.textContent),
			more: root.querySelector('.sheetsmith-compare-strip-more')?.textContent ?? null,
		};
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

/** The Tab set tab named `name`, as an expression. */
const tabOf = (name) =>
	`[...${ROOT}.querySelectorAll('.sheetsmith-tabset-tab')].find((tab) => tab.textContent.trim() === ${JSON.stringify(name)})`;

/** Open the window from the history action and press the row labelled `label`, then wait for compare. */
async function enterCompare(ctx, label = 'Level 5') {
	await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
	await clickAt(ctx, HISTORY, 'the history header action');
	await until(() => ctx.evaluate(`${MODAL} !== null`), OPEN_BOUND_MS, 'The snapshots window did not open.');
	await clickAt(
		ctx,
		`[...${MODAL}.querySelectorAll('.sheetsmith-snapshots-open')].find((open) => open.querySelector('.sheetsmith-snapshots-row-label')?.textContent === ${JSON.stringify(label)})`,
		`the ${label} row`,
	);
	await until(() => comparing(ctx), OPEN_BOUND_MS, `Pressing ${label} did not put the sheet into compare.`);
	// **The window is gone, not just closing.** It closes on the press but
	// animates out, and its container lies over the sheet until it has: a hit
	// test at 380px once landed on its `.modal-bg` beside Back to now.
	await until(
		() => ctx.evaluate(`document.querySelector('.modal-container') === null`),
		OPEN_BOUND_MS,
		`The snapshots window was still in the DOM ${OPEN_BOUND_MS / 1000}s after pressing ${label}.`,
	);
	await wait(300);
}

/** Leave by **Back to now** and wait for the live sheet. */
async function backToNow(ctx) {
	await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-back-line')`, 'Back to now');
	await until(async () => !(await comparing(ctx)), OPEN_BOUND_MS, 'Back to now did not leave compare.');
}

/**
 * Run `each(theme)` under the light theme and then the dark one, by the body's
 * class, which writes nothing, and put the theme back (`character-snapshots.mjs`,
 * `shootModal`).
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

/** Photograph the sheet's visible pane in both themes. */
async function shootThemes(ctx, name) {
	await withThemes(ctx, async (theme) => {
		ctx.log(`shot ${await ctx.shotOf(ROOT, `${name}-${theme}`)}`);
	});
}

/** The contrast of an element's text on the first opaque surface under it, both read off computed styles. */
const contrastOf = (ctx, elementExpr) =>
	ctx.evaluate(`(() => {
		const el = ${elementExpr};
		if (!el) return null;
		const rgb = (text) => (text.match(/[\\d.]+/g) ?? []).map(Number);
		const lum = ([r, g, b]) => [r, g, b].map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
		let ground = null;
		for (let at = el; at && ground === null; at = at.parentElement) {
			const paint = rgb(getComputedStyle(at).backgroundColor);
			if (paint.length >= 3 && (paint[3] ?? 1) >= 1) ground = paint;
		}
		const fore = rgb(getComputedStyle(el).color);
		if (ground === null) return null;
		const [a, b] = [lum(fore), lum(ground)].sort((x, y) => y - x);
		return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
	})()`);

/**
 * The contrast of a tag's text on its own fill, laid over the first opaque
 * surface under the tag's box: the ground `pickTagText` judges by, short of the
 * box's tint layer, which is a 12% wash and moves the number by little.
 */
const tagContrastOf = (ctx, tagExpr) =>
	ctx.evaluate(`(() => {
		const tag = ${tagExpr};
		if (!tag) return null;
		const rgb = (text) => (text.match(/[\\d.]+/g) ?? []).map(Number);
		const lum = ([r, g, b]) => [r, g, b].map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
		let ground = null;
		for (let at = tag.parentElement; at && ground === null; at = at.parentElement) {
			const paint = rgb(getComputedStyle(at).backgroundColor);
			if (paint.length >= 3 && (paint[3] ?? 1) >= 1) ground = paint;
		}
		if (ground === null) return null;
		const fill = rgb(getComputedStyle(tag).backgroundColor);
		const alpha = fill[3] ?? 1;
		const under = [0, 1, 2].map((i) => fill[i] * alpha + ground[i] * (1 - alpha));
		const fore = rgb(getComputedStyle(tag).color);
		const [a, b] = [lum(fore), lum(under)].sort((x, y) => y - x);
		return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
	})()`);

/** How long the app may take to come back from a reload into or out of mobile emulation. */
const RELOAD_BOUND_MS = 45000;

/**
 * Switch the app's mobile emulation and wait until it answers again.
 *
 * **`app.emulateMobile` reloads the app**, and while it does the CLI's
 * `dev:cdp` is not registered, so every call fails with *Command "dev:cdp" not
 * found*. A marker on `window` tells the reload from the moment before it: the
 * wait ends once `dev:cdp` answers, the marker is gone, the workspace's layout
 * is ready and Sheetsmith is loaded. Should the app ever switch without
 * reloading, the wait still ends at the bound if the app is already in the
 * wanted mode, and says so; otherwise it fails with what it last saw.
 */
async function setMobileEmulation(ctx, on) {
	await ctx.evaluate(`(() => { window.__sheetsmithBeforeEmulation = true; app.emulateMobile(${on}); return true; })()`);
	const started = Date.now();
	let last = 'no answer yet';
	while (Date.now() - started < RELOAD_BOUND_MS) {
		await wait(500);
		try {
			const state = await ctx.evaluate(`({
				reloaded: window.__sheetsmithBeforeEmulation === undefined,
				ready: app.workspace?.layoutReady === true && app.plugins?.plugins?.sheetsmith !== undefined,
				mobile: app.isMobile === true,
			})`);
			last = JSON.stringify(state);
			if (state.reloaded && state.ready) {
				ctx.log(`mobile emulation ${on ? 'on' : 'off'}: the app answered again after ${Date.now() - started}ms`);
				return;
			}
		} catch (thrown) {
			last = thrown.message;
		}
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

export const checks = [
	{
		name: 'a window row enters compare: the banner, Level tagged Now 7, and the accent history icon',
		async run(ctx) {
			await enterCompare(ctx);
			ctx.expect(await ctx.evaluate(`${MODAL} === null`), true, 'the window closed');
			const said = await chrome(ctx);
			ctx.expect(said.label, 'Level 5', 'the banner label');
			ctx.expect(said.meta, 'November 20, 2026, 7:00 PM · Comparing', 'the meta line');
			ctx.expect(said.count, '10 differences', 'the count');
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
			// Desktop: Previous, the count and Next stand together, a gap apart.
			const group = await ctx.evaluate(`(() => {
				const line = ${ROOT}.querySelector('.sheetsmith-compare-controls');
				const gap = parseFloat(getComputedStyle(line).columnGap) || 0;
				const p = line.querySelector('[aria-label="Previous difference"]').getBoundingClientRect();
				const c = line.querySelector('.sheetsmith-compare-count').getBoundingClientRect();
				const n = line.querySelector('[aria-label="Next difference"]').getBoundingClientRect();
				const order = [...line.children].filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.getAttribute('aria-label') ?? el.className.split(' ')[0]);
				return { gap, before: Math.round((c.left - p.right) * 10) / 10, after: Math.round((n.left - c.right) * 10) / 10, order, screen: [...line.children].filter((el) => getComputedStyle(el).display !== 'none').sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((el) => el.getAttribute('aria-label') ?? el.className.split(' ')[0]) };
			})()`);
			ctx.log(`desktop controls: ${JSON.stringify(group)}`);
			ctx.expect(group.before <= group.gap + 1 && group.after <= group.gap + 1, true, `the count sits a gap from Previous and from Next (${group.before} and ${group.after}, gap ${group.gap})`);
			ctx.expect(group.order, group.screen, 'reading order is screen order on the controls line');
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
		name: 'the layout changed since: the old formula, the frozen Track, the strip, and the added parts dimmed',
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
			const said = await chrome(ctx);
			ctx.expect(
				JSON.stringify(said.strip),
				JSON.stringify(['Armor class: formula changed', 'Spell slots: settings changed, shown as they were', 'Speed: removed']),
				'the strip shows three entries',
			);
			ctx.expect(said.more, '+2 more', 'and +2 more');
			await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-strip-more')`, '+2 more');
			const open = await chrome(ctx);
			ctx.expect(open.strip.length, 5, 'five entries');
			ctx.expect(open.strip.slice(3).join(' | '), 'Notes: removed | Functions changed', 'the two more');
			ctx.expect(open.more, 'Show fewer', 'Show fewer');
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
				await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next difference"]')`, 'Next difference');
				presses += 1;
				await wait(300);
				focused = await where();
				ctx.log(`Next ${presses}: ${JSON.stringify(focused)}`);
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
			await withThemes(ctx, async (theme) => {
				// The struck name's own text: muted as a placeholder is, on the record's surface.
				const struck = await contrastOf(ctx, `(() => { const name = ${cellOf('Class features')}.querySelector('.sheetsmith-compare-struck .sheetsmith-record-name'); return name?.querySelector('input') ?? name; })()`);
				ctx.log(`struck record text ${struck}:1 (${theme})`);
				ctx.expect(struck !== null && struck >= 4.5, true, `muted struck text measures at least 4.5:1 in the ${theme} theme (${struck})`);
				const tag = await tagContrastOf(ctx, `${cellOf('Class features')}.querySelector('.sheetsmith-compare-mark')`);
				ctx.log(`record tag text ${tag}:1 (${theme})`);
				const gone = await tagContrastOf(ctx, `${cellOf('Class features')}.querySelector('.sheetsmith-compare-removed .sheetsmith-compare-mark')`);
				ctx.log(`Now removed tag text ${gone}:1 (${theme})`);
				ctx.expect(gone !== null && gone >= 4.5, true, `the Now removed tag measures at least 4.5:1 on its fill in the ${theme} theme (${gone})`);
				ctx.expect(tag !== null && tag >= 4.5, true, `a record's tag measures at least 4.5:1 on its fill in the ${theme} theme (${tag})`);
			});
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
		name: "a tag reads at least 4.5:1 on its fill in both themes, and forced colors keeps every mark's shape",
		async run(ctx) {
			await enterCompare(ctx);
			await withThemes(ctx, async (theme) => {
				const tag = await tagContrastOf(ctx, `${cellOf('Level')}.querySelector('.sheetsmith-compare-mark')`);
				ctx.log(`Level tag text ${tag}:1 (${theme})`);
				ctx.expect(tag !== null && tag >= 4.5, true, `Level's tag measures at least 4.5:1 on its fill in the ${theme} theme (${tag})`);
			});
			// The struck and removed records are in the Features tab: open it first.
			for (let press = 0; press < 10; press++) {
				if (await ctx.evaluate(`document.activeElement?.closest('.sheetsmith-record') != null`)) break;
				await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next difference"]')`, 'Next difference');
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
		name: 'Hide marks shows the snapshot as it was, Bear tint included, and turning it off hides the form again',
		async run(ctx) {
			await enterCompare(ctx);
			// Where Level and the strip heading sit in the sheet's own scroll,
			// so a scroll a press makes does not read as a move.
			const tops = () =>
				ctx.evaluate(`(() => {
					const root = ${ROOT};
					const at = (el) => el ? Math.round((el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop) * 10) / 10 : null;
					return { level: at(${cellOf('Level')}), strip: at(root.querySelector('.sheetsmith-compare-strip-heading')) };
				})()`);
			const shown = await tops();
			await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-hide')`, 'Hide marks');
			await wait(300);
			ctx.expect((await chrome(ctx)).count, 'Marks hidden', 'the count reads Marks hidden');
			const hidden = await tops();
			ctx.log(`Level and strip heading tops: shown ${JSON.stringify(shown)}, hidden ${JSON.stringify(hidden)}`);
			ctx.expect(shown.level !== null && shown.strip !== null, true, 'Level and the strip heading are drawn');
			ctx.expect(Math.abs(hidden.level - shown.level) <= 1 && Math.abs(hidden.strip - shown.strip) <= 1, true, 'Hide marks moves neither Level nor the strip heading');
			ctx.expect(
				await ctx.evaluate(`getComputedStyle(${ROOT}.querySelector('.sheetsmith-compare-key')).visibility`),
				'hidden',
				'the key keeps its line, unseen',
			);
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
			ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-marks-hidden')}`);
			await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-hide')`, 'Hide marks again');
			await wait(300);
			const again = await tops();
			ctx.log(`Level and strip heading tops with marks back: ${JSON.stringify(again)}`);
			ctx.expect(Math.abs(again.level - shown.level) <= 1 && Math.abs(again.strip - shown.strip) <= 1, true, 'turning Hide marks off moves neither');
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
			ctx.expect(spoken.includes('Comparing'), true, `the Comparing part is static text in the accessibility tree, not ignored (read "${spoken}")`);
			ctx.expect(selectNode?.name ?? null, 'Compare with', "the select's accessible name is Compare with");
			ctx.expect(selectNode?.value ?? null, 'Level 5', "the select's value is the snapshot's name");
			ctx.expect((selectNode?.description ?? '').includes(dateText), false, "the select takes no description from the date line");
			const same = `(() => { const select = ${SWITCH}; return { tagged: select?.__sheetsmithVaultCheckTag === 'kept', focused: document.activeElement === select && select !== null, chosen: select ? select.options[select.selectedIndex]?.text ?? null : null }; })()`;

			await pickSnapshot(ctx, 'Session 12');
			const said = await chrome(ctx);
			ctx.expect(said.label, 'Session 12', 'the label reads Session 12');
			ctx.expect(said.count, 'No differences', 'the count reads No differences');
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
			// by keyboard: Shift+Tab back from Previous, the next stop after the
			// select, which is focusable while disabled (`aria-disabled`).
			await ctx.evaluate(`(() => { ${ROOT}.querySelector('[aria-label="Previous difference"]').focus(); return true; })()`);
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
			ctx.expect(ring.same, true, `Shift+Tab from Previous focuses the banner's tagged snapshot select (focused: ${ring.focused})`);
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
				ctx.expect(forced.forced && forced.focused, true, 'forced colors is emulated, the select still focus-visible');
				ctx.expect(forced.outline, 'solid', 'the select keeps its ring');
				ctx.expect(forced.outlineColor, forced.highlight, "the select's ring is the system Highlight");
				ctx.expect([forced.color, forced.fill], [clear, clear], "the select's own text and fill are transparent");
				ctx.expect(forced.faceShown, true, 'the name face is kept');
				ctx.expect(forced.face === forced.canvasText && forced.face !== clear, true, `the name face is the system CanvasText (${forced.face})`);
				ctx.expect(forced.date === forced.canvasText && forced.date !== clear, true, `the date line is the system CanvasText (${forced.date})`);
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
			ctx.expect((await chrome(ctx)).count, '10 differences', 'the count reads 10 differences');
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
		name: "a switch from the window keeps Hide marks and the open Features tab, as the banner's does",
		async run(ctx) {
			await enterCompare(ctx);
			// Next before Hide marks, since a hidden compare has no step to take.
			for (let press = 0; press < 12; press++) {
				if (await ctx.evaluate(`${tabOf('Features')}?.getAttribute('aria-selected') === 'true'`)) break;
				await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next difference"]')`, 'Next difference');
				await wait(200);
			}
			ctx.expect(await ctx.evaluate(`${tabOf('Features')}?.getAttribute('aria-selected') ?? null`), 'true', 'Next opened the Features tab');
			await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-hide')`, 'Hide marks');
			await wait(300);
			ctx.expect((await chrome(ctx)).count, 'Marks hidden', 'the count reads Marks hidden');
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
			ctx.expect(await ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-compare-hide')?.getAttribute('aria-pressed') ?? null`), 'true', 'Hide marks is still pressed');
			ctx.expect((await chrome(ctx)).count, 'Marks hidden', 'the count still reads Marks hidden');
			ctx.expect(await ctx.evaluate(`${tabOf('Features')}?.getAttribute('aria-selected') ?? null`), 'true', 'the Features tab is still the active one');
		},
	},
	{
		name: 'at 380px under mobile emulation the controls line and the label line each fit one row, Back to now beside a truncated label',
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
						small: [...line.querySelectorAll('button')].filter((el) => getComputedStyle(el).display !== 'none').filter((el) => { const r = el.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).map((el) => el.getAttribute('aria-label') ?? el.textContent),
						parent: line.parentElement === ${ROOT},
					};
				})()`);
				ctx.log(`controls line ${line.scroll}px in ${line.client}px of room, ${line.rows} row(s), flex-wrap ${line.wrap}: ${line.drawn.join('; ')}`);
				ctx.expect(line.parent, true, 'the controls line is a direct child of the view');
				ctx.expect(line.scroll <= line.client, true, 'the controls line does not overflow');
				ctx.expect(line.rows, 1, 'the controls line is one row');
				ctx.expect(JSON.stringify(line.small), '[]', 'every target on the controls line is at least 44px');
				// Mira has two snapshots, so the label's place holds the switch's
				// block: its name face is what truncates, its name row is the line
				// Back to now sits on, and its date line wraps only between parts, never before a dot
				// (`docs/features/snapshot-switcher.md` § Amendment, question 3).
				const heading = await ctx.evaluate(`(() => {
					const heading = ${ROOT}.querySelector('.sheetsmith-snapshot-heading');
					const select = heading.querySelector('.sheetsmith-snapshot-switch-select');
					const face = heading.querySelector('.sheetsmith-snapshot-switch .sheetsmith-select-face');
					const meta = heading.querySelector('.sheetsmith-snapshot-switch > .sheetsmith-snapshot-meta');
					const parts = meta ? [...meta.querySelectorAll(':scope > .sheetsmith-snapshot-meta-part')] : [];
					const back = heading.querySelector('.sheetsmith-compare-back-banner');
					if (!select || !face || !back || !meta || parts.length < 2) return null;
					// Each part's line or lines, one line being one top: an engine
					// hands back a rect per text node, so a count of rects is not
					// a line count. The parts as laid out, line by line, each
					// line's parts in reading order.
					const tops = (el) => [...new Set([...el.getClientRects()].map((r) => Math.round(r.top)))];
					const laid = parts.map((el) => ({ text: el.textContent ?? '', tops: tops(el), left: el.getClientRects()[0]?.left ?? 0, width: [...el.getClientRects()].reduce((sum, r) => sum + r.width, 0) }));
					const lineTops = [...new Set(laid.flatMap((one) => one.tops))].sort((x, y) => x - y);
					const starts = lineTops.map((top) => laid.filter((one) => one.tops[0] === top).sort((x, y) => x.left - y.left)[0]?.text ?? '');
					// What the line would take on one row: its parts and the spaces
					// between them, a space measured in the line's own font.
					const probe = document.body.createSpan({ text: ' ' });
					probe.style.cssText = 'position: fixed; visibility: hidden; white-space: pre; font: ' + getComputedStyle(meta).font;
					const space = probe.getBoundingClientRect().width;
					probe.remove();
					const natural = laid.reduce((sum, one) => sum + one.width, 0) + space * (laid.length - 1);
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
						parts: laid.map((one) => one.text),
						partLines: laid.map((one) => one.tops.length),
						lines: lineTops.length,
						starts,
						natural: Math.round(natural * 10) / 10,
						room: Math.round(meta.clientWidth * 10) / 10,
						exposed: [...${ROOT}.querySelectorAll('.sheetsmith-compare-back')].filter((el) => getComputedStyle(el).display !== 'none').length,
					};
				})()`);
				ctx.expect(heading !== null, true, "the heading line holds the switch's block, its name face, its date line and Back to now");
				ctx.log(`label line ${heading.width}px: the name ${heading.faceSize.join('x')} shows ${heading.labelShown}px of ${heading.labelWants}px; the select ends ${heading.gap}px before Back to now ${heading.backSize.join('x')}, which ends at ${heading.backEnd}, the content box at ${heading.end}; centres ${heading.centres}px apart; the date line ${JSON.stringify(heading.parts)} on ${heading.lines} line(s) starting ${JSON.stringify(heading.starts)}, ${heading.natural}px on one row in ${heading.room}px; a hit at Back to now lands on ${heading.hitAt}`);
				ctx.expect(heading.backHit, true, "a hit at Back to now's centre is Back to now, not the select");
				ctx.expect(heading.gap >= 0, true, "the select's box ends before Back to now");
				ctx.expect(heading.centres <= 1, true, 'the name and Back to now share one row, their centres within 1px');
				ctx.expect(heading.backEnd <= heading.end + 0.5, true, 'Back to now ends inside the content box');
				ctx.expect(heading.truncated, true, "the switch's name face truncates the long label with an ellipsis");
				ctx.expect(heading.faceSize[1] >= 44, true, 'the name row is at least 44px tall');
				ctx.expect(heading.backSize[0] >= 44 && heading.backSize[1] >= 44, true, 'Back to now is at least 44px');
				// **The date line breaks only between parts, never before a dot**,
				// and stays on one row where it fits there.
				ctx.expect(heading.partLines.every((n) => n === 1), true, `each part of the date line holds to one line (${JSON.stringify(heading.partLines)})`);
				ctx.expect(heading.starts.filter((text) => text.trimStart().startsWith('·')), [], 'no line of the date line begins with a dot');
				ctx.expect(heading.natural > heading.room + 0.5 || heading.lines === 1, true, `the date line is one row where it fits (${heading.natural}px in ${heading.room}px, ${heading.lines} line(s))`);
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
				}
				ctx.log(`shot ${await ctx.shotOf(ROOT, 'compare-phone')}`);
				// The label line at the top of the scroll, framed clear of the
				// app's header: the truncated label and Back to now beside it.
				await ctx.evaluate(`(() => { ${ROOT}.scrollTop = 0; return true; })()`);
				await wait(300);
				let headingShot = null;
				await withThemes(ctx, async (theme) => {
					headingShot = await ctx.frameShotOf(`${ROOT}.querySelector('.sheetsmith-snapshot-heading')`, `compare-phone-heading-${theme}`, {
						label: `${ROOT}.querySelector('.sheetsmith-snapshot-heading .sheetsmith-snapshot-switch')`,
						back: `${ROOT}.querySelector('.sheetsmith-compare-back-banner')`,
					});
					ctx.log(`shot ${headingShot?.file ?? null} (${theme})`);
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
		name: 'leaving by Back to now, Esc and the history icon puts the sheet back to now with the note byte-identical',
		async run(ctx) {
			const before = sha256(noteBytes(ctx, note));
			await enterCompare(ctx);
			await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next difference"]')`, 'Next difference');
			await clickAt(ctx, `${ROOT}.querySelector('[aria-label="Next difference"]')`, 'Next difference');
			await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-hide')`, 'Hide marks');
			await clickAt(ctx, `${ROOT}.querySelector('.sheetsmith-compare-hide')`, 'Hide marks');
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
		name: 'a snapshot of now reads No differences, with Previous and Next disabled',
		async run(ctx) {
			await enterCompare(ctx, 'Session 12');
			ctx.expect((await chrome(ctx)).count, 'No differences', 'the count');
			ctx.expect(
				await ctx.evaluate(`['Previous difference', 'Next difference'].map((name) => ${ROOT}.querySelector('[aria-label="' + name + '"]')?.getAttribute('aria-disabled')).join()`),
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
