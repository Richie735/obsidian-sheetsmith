/*
 * That a finger changes a Track, a Pool or a Stat block by tapping it and never
 * by passing over it, checked in the real app (issue 8;
 * `docs/features/vault-check.md`, **Issue 8's check**).
 *
 * In the app's own phone mode, since only there does a swipe open a sidebar. Each
 * check writes the sheet it needs over the Pool fixture (`finger-tap-fixture.mjs`),
 * and the runner puts both files back.
 *
 * **No keyboard can be seen here**: a phone's comes up where a field has the
 * focus, so that is what is read.
 */

import { onPhone } from '../compendium-drive.mjs';
import { installFixture, noteBytes, OPEN_BOUND_MS, ROOT, scrollAt, selectAll, settle, swipeAt, tapAt, tapsAt, type, until, wait, writtenOnce } from '../drive.mjs';
import { expectBytes } from '../expectation.mjs';
import { EDITED, FILES, LAYOUT, NOTE, SECOND, TAPS, TARGETS } from '../finger-tap-fixture.mjs';

/** The note every check opens, as a vault path. */
export const note = NOTE;

/** The vault files these checks change, as vault paths. */
export const fixtures = [NOTE, SECOND, LAYOUT];

/** How far a scroll that started on a control must take the sheet, of the 150px the finger goes. */
const SCROLLED = 75;

/** Past the time a run of steps waits before it is written, so a step would show by now. */
const ANSWERED_MS = 1000;

/** How long a run of steps waits for the next before it is written (`GESTURE_COMMIT`). */
const RUN_MS = 700;

/** Longer than the 400ms a finger waits before a button repeats, with time for several more. */
const HOLD_MS = 1500;

const exprOf = ({ selector, at }) => `${ROOT}.querySelectorAll(${JSON.stringify(selector)})[${at}]`;

/** Draw the fixture as built, in phone mode, for as long as `each` runs. */
async function staged(ctx, each) {
	for (const [path, text] of Object.entries(FILES)) await installFixture(ctx, path, text);
	await onPhone(ctx, each);
}

/** What a finger could have changed without writing: the focus, the panel, and the values drawn. */
const drawn = (ctx) =>
	ctx.evaluate(`(() => {
		const root = ${ROOT};
		const active = document.activeElement;
		const field = active?.matches('input, textarea, select, [contenteditable="true"]') === true;
		return {
			focused: root.contains(active) ? active.className : null,
			keyboard: field,
			panel: root.querySelector('.sheetsmith-pool-adjust-open') !== null,
			bubble: document.querySelector('.sheetsmith-popover') !== null,
			track: root.querySelector('.sheetsmith-track-run').getAttribute('aria-valuenow'),
			pool: root.querySelector('.sheetsmith-pool-current').value,
			form: root.querySelector('.sheetsmith-stat-block .sheetsmith-record-input').value,
		};
	})()`);

/** What `drawn` read but the focus, which has a reading of its own where a swipe moves it. */
const valuesOf = ({ focused: _focused, keyboard: _keyboard, ...values }) => values;

/** What the sheet itself scrolls in, and not an area of one component. */
const SHEET = `${ROOT}.querySelector('.sheetsmith-view')`;

/** How far down the sheet is, and how far it goes. */
const scrolledTo = (ctx) => ctx.evaluate(`({ at: Math.round(${SHEET}.scrollTop), end: ${SHEET}.scrollHeight - ${SHEET}.clientHeight })`);

/**
 * **Nothing between a control and the sheet may scroll by itself.** An area that does takes
 * the first scroll that starts in it, and the sheet stays where it is: the Stat block's,
 * where its record does not fit. A layout that brings one back fails here, by name.
 */
async function expectNoneInside(ctx, target) {
	const inside = await ctx.evaluate(`(() => {
		const found = [];
		for (let at = ${exprOf(target)}; at && at !== ${SHEET}; at = at.parentElement) {
			const room = at.scrollHeight - at.clientHeight;
			if (/(auto|scroll)/.test(getComputedStyle(at).overflowY) && room > 0) found.push([...at.classList].join('.') + ' has ' + room + 'px to scroll');
		}
		return found;
	})()`);
	ctx.expect(inside, [], `what scrolls by itself between ${target.what} and the sheet, and would take its scroll (make its card taller in finger-tap-fixture.mjs)`);
}

/**
 * What has the focus: on the sheet, or anywhere else but the page itself. **A swipe moves
 * it off the sheet by itself**: the app's drawer takes the focus from whatever has it as
 * it begins to open. So what is held is that nothing on the sheet gained it.
 */
const focus = (ctx) =>
	ctx.evaluate(`(() => {
		const active = document.activeElement;
		const name = active === null || active === document.body ? null : [active.tagName.toLowerCase(), ...active.classList].join('.');
		return ${ROOT}.contains(active) ? { sheet: name, elsewhere: null } : { sheet: null, elsewhere: name };
	})()`);

const sidebarOpen = (ctx) => ctx.evaluate('app.workspace.leftSplit.collapsed === false');

/** Put the sidebar away again, and wait until it is off the sheet. */
async function closeSidebar(ctx) {
	await ctx.evaluate('(app.workspace.leftSplit.collapse(), true)');
	await until(async () => !(await sidebarOpen(ctx)), OPEN_BOUND_MS, 'The left sidebar did not close.');
	await wait(500);
}

/** Tap a control, and hold the note to the one line it changes. */
async function tapWrites(ctx, target, options) {
	const before = noteBytes(ctx, NOTE);
	await tapAt(ctx, exprOf(target), target.what, options);
	const after = await writtenOnce(ctx, NOTE, before);
	return { before: before.toString('utf8'), after: after.toString('utf8') };
}

export const checks = [
	{
		name: 'a scroll that starts on a control scrolls the sheet and changes nothing',
		async run(ctx) {
			await staged(ctx, async () => {
				const before = await drawn(ctx);
				ctx.expect(before.keyboard, false, 'nothing has the focus to begin with');
				for (const target of Object.values(TARGETS)) await expectNoneInside(ctx, target);
				for (const target of Object.values(TARGETS)) {
					// Centred first, so what is read is what the finger finds.
					await ctx.evaluate(`(${exprOf(target)}.scrollIntoView({ block: 'center' }), true)`);
					const from = await scrolledTo(ctx);
					ctx.expect(from.end - from.at >= SCROLLED, true, `the sheet has room below ${target.what} (at ${from.at} of ${from.end}px)`);
					await scrollAt(ctx, exprOf(target), target.what);
					await wait(ANSWERED_MS);
					const moved = (await scrolledTo(ctx)).at - from.at;
					ctx.log(`${target.what}: the sheet scrolled ${moved}px`);
					ctx.expect(moved >= SCROLLED, true, `a scroll from ${target.what} moves the sheet (${moved}px)`);
					ctx.expect(await drawn(ctx), before, `after a scroll from ${target.what}`);
				}
				expectBytes(await settle(ctx, NOTE), FILES[NOTE], 'the note, after every scroll');
			});
		},
	},
	{
		name: 'a swipe across a control changes nothing, and opens the sidebar where the finger still moves as it lifts',
		async run(ctx) {
			await staged(ctx, async () => {
				if (await sidebarOpen(ctx)) await closeSidebar(ctx);
				await ctx.evaluate('(document.activeElement?.blur(), true)');
				const before = valuesOf(await drawn(ctx));
				ctx.expect((await focus(ctx)).sheet, null, 'what has the focus on the sheet to begin with');
				for (const stops of [false, true]) {
					const how = stops ? 'that stopped before it lifted' : 'still moving as it lifted';
					for (const target of Object.values(TARGETS)) {
						const swipe = `a swipe across ${target.what} ${how}`;
						const had = await focus(ctx);
						await swipeAt(ctx, exprOf(target), target.what, { stops });
						// Read once it is over: the app calls its sidebar open as soon as the finger drags it, and closes it again where that was not enough.
						await wait(ANSWERED_MS);
						const open = await sidebarOpen(ctx);
						// The app's own to decide for one that stopped, by how far it went.
						if (stops) ctx.log(`${swipe}: the left sidebar is ${open ? 'open' : 'closed'}`);
						else ctx.expect(open, true, `the left sidebar is open after ${swipe}`);
						const has = await focus(ctx);
						if (has.elsewhere !== had.elsewhere) ctx.log(`${swipe}: off the sheet, the focus went from ${had.elsewhere ?? 'nothing'} to ${has.elsewhere ?? 'nothing'}`);
						ctx.expect(has.sheet, had.sheet, `what has the focus on the sheet after ${swipe}`);
						ctx.expect(valuesOf(await drawn(ctx)), before, `after ${swipe}`);
						if (open) await closeSidebar(ctx);
					}
					expectBytes(await settle(ctx, NOTE), FILES[NOTE], `the note, after every swipe ${how}`);
				}
			});
		},
	},
	{
		name: 'the first tap on each control does its job, and a hold on + repeats',
		async run(ctx) {
			await staged(ctx, async () => {
				for (const target of Object.values(TARGETS)) {
					if (target.writes === undefined) continue;
					const [from, to] = target.writes;
					// Every tap starts from the sheet as built, so a control is tapped for the first time.
					await installFixture(ctx, NOTE, FILES[NOTE]);
					const { after } = await tapWrites(ctx, target);
					expectBytes(after, FILES[NOTE].replace(from, to), `the note, after a tap on ${target.what}`);
					ctx.expect((await drawn(ctx)).keyboard, false, `a field has the focus after a tap on ${target.what}`);
				}

				await installFixture(ctx, NOTE, FILES[NOTE]);
				for (const target of [TARGETS.number, TARGETS.card]) {
					await ctx.evaluate('(document.activeElement?.blur(), true)');
					await tapAt(ctx, exprOf(target), target.what);
					await until(
						() => ctx.evaluate(`document.activeElement === ${exprOf(TARGETS.number)}`),
						OPEN_BOUND_MS,
						`A tap on ${target.what} did not put the focus in its number.`,
					);
				}
				await ctx.evaluate('(document.activeElement?.blur(), true)');
				await tapAt(ctx, exprOf(TARGETS.adjust), TARGETS.adjust.what);
				await until(async () => (await drawn(ctx)).panel, OPEN_BOUND_MS, 'A tap on Adjust did not open its panel.');
				ctx.expect((await drawn(ctx)).keyboard, true, 'the amount has the focus, for the keyboard');
				expectBytes(await settle(ctx, NOTE), FILES[NOTE], 'the note, after taps that write nothing');

				await installFixture(ctx, NOTE, FILES[NOTE]);
				const { after } = await tapWrites(ctx, TARGETS.plus, { held: HOLD_MS });
				const reached = Number(/current: (\d+)/.exec(after)?.[1]);
				ctx.log(`a hold of ${HOLD_MS}ms on + took the Pool from 5 to ${reached}`);
				ctx.expect(reached >= 7, true, `a hold on + repeats (it reached ${reached})`);
				expectBytes(after, FILES[NOTE].replace('current: 5', `current: ${reached}`), 'the note, after a hold on +');
			});
		},
	},
	{
		name: 'taps as far apart as a run waits are all counted',
		async run(ctx) {
			await staged(ctx, async () => {
				for (const target of [TARGETS.plus, TARGETS.formPlus]) {
					await installFixture(ctx, NOTE, FILES[NOTE]);
					const gaps = await tapsAt(ctx, exprOf(target), target.what, { times: TAPS, every: 750, down: 200 });
					ctx.log(`${target.what}: down and up after the tap before, in ms: ${gaps.map(({ from, to }) => `${from}-${to}`).join(', ')}`);
					// Or the run was never due under a finger, and every count would be right.
					ctx.expect(gaps.some(({ from, to }) => from < RUN_MS && to > RUN_MS), true, `a tap on ${target.what} was down as the run fell due`);
					const [from, to] = target.writes;
					const last = to.replace(/\d+/, (n) => String(Number(n) + TAPS - 1));
					expectBytes(await settle(ctx, NOTE), FILES[NOTE].replace(from, last), `the note, after ${TAPS} taps on ${target.what}`);
				}
			});
		},
	},
	{
		name: 'a tap followed at once by another note is written into its own',
		async run(ctx) {
			await staged(ctx, async () => {
				for (const target of [TARGETS.plus, TARGETS.formPlus]) {
					await installFixture(ctx, SECOND, FILES[SECOND]);
					await installFixture(ctx, NOTE, FILES[NOTE]);
					// From inside the page, so the run is still waiting: a call of its own could take longer.
					await ctx.evaluate(`(() => {
						const leaf = app.workspace.getLeavesOfType('sheetsmith-sheet').find((one) => ${ROOT} === one.view.containerEl);
						const file = app.vault.getFileByPath(${JSON.stringify(SECOND)});
						window.addEventListener('click', () => setTimeout(() => void leaf.openFile(file)), { once: true });
						return true;
					})()`);
					await tapAt(ctx, exprOf(target), target.what);
					await until(() => ctx.evaluate(`${ROOT}.querySelector('.sheetsmith-pool-current')?.value === '28'`), OPEN_BOUND_MS, `${SECOND} did not open.`);
					const [from, to] = target.writes;
					expectBytes(await settle(ctx, NOTE), FILES[NOTE].replace(from, to), `the note tapped, after ${target.what}`);
					expectBytes(await settle(ctx, SECOND), FILES[SECOND], `the note opened after it, after ${target.what}`);
				}
			});
		},
	},
	{
		name: 'a tap that leaves an unsaved edit keeps the edit and is answered',
		async run(ctx) {
			const field = `[...${ROOT}.querySelectorAll('.sheetsmith-cell')].find((cell) => cell.querySelector('.sheetsmith-component-label')?.textContent === ${JSON.stringify(EDITED)})?.querySelector('input')`;
			/** Type over the card's number and leave it there, still focused. */
			const edit = async () => {
				await installFixture(ctx, NOTE, FILES[NOTE]);
				await tapAt(ctx, field, `${EDITED}'s number`);
				await until(() => ctx.evaluate(`document.activeElement === ${field}`), OPEN_BOUND_MS, `${EDITED}'s number did not take the focus.`);
				await selectAll(ctx);
				await type(ctx, '9');
			};
			const edited = FILES[NOTE].replace('value: 1', 'value: 9');
			await staged(ctx, async () => {
				for (const target of [TARGETS.plus, TARGETS.minus]) {
					const [from, to] = target.writes;
					await edit();
					await tapAt(ctx, exprOf(target), target.what);
					// Two writes may reach the disk as one or as two, so the last is read.
					expectBytes(await settle(ctx, NOTE), edited.replace(from, to), `the note, after an edit and a tap on ${target.what}`);
				}
				await edit();
				await tapAt(ctx, exprOf(TARGETS.adjust), TARGETS.adjust.what);
				expectBytes(await settle(ctx, NOTE), edited, 'the note, after an edit and a tap on Adjust');
				const { panel, keyboard } = await drawn(ctx);
				ctx.expect({ panel, keyboard }, { panel: true, keyboard: true }, 'the panel is still open, with the focus in it');
			});
		},
	},
];
