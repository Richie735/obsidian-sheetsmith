/*
 * The compendium picker over hundreds of entries, checked in the real app, and its
 * pictures (`docs/features/compendium.md`, **The picker amendment**). They run as
 * part of `npm run vault:check -- compendium`, after that check's own steps
 * (`checks/compendium.mjs`), which says how both fixtures are built.
 *
 * *Desktop* is a window emulated at 1280 by 800, and *phone* is the app's own
 * phone mode at 380 by 800 with touch on, or 320 wide where a check says so.
 *
 * **Everything is counted and compared from boxes, never by eye.** The pictures
 * are for whoever reviews the design, and each is taken once what it is named for
 * has been found in the page.
 */

import { rmSync } from 'node:fs';
import { join } from 'node:path';

import {
	ADD,
	boxOf,
	component,
	namesOf,
	onDesktop,
	onPhone,
	openPicker,
	part,
	partsOf,
	phoneScreen,
	PICKER,
	pickButton,
	row,
	rows,
	SEARCH,
	READS,
	SEEN,
	shut,
	sourceOf,
	tabUntil,
	tick,
} from './compendium-drive.mjs';
import * as small from './compendium-fixture.mjs';
import { inVault, record } from './compendium-fixture.mjs';
import { fixtureFiles, GAME, LAYOUT, LEVELS, NAMED, NOTE, SPELLS, SYSTEM, CHARMS, WRONG } from './compendium-scale-fixture.mjs';
import { atRest } from './at-rest.mjs';
import { LARGE_RATIO, MIN_RATIO, PAGE_HELPERS } from './contrast.mjs';
import { clickAt, closeSheet, inForcedColors, installFixture, listLeaves, noteBytes, OPEN_BOUND_MS, openSheet, pointerAway, press, selectAll, tapAt, type, until, wait, writtenOnce } from './drive.mjs';
import { shotName, withThemeMatrix } from './theme-matrix.mjs';

const FILES = fixtureFiles();

/** Every spell the fixture's books hold, by its name. */
const HELD = new Map(
	Object.entries(FILES)
		.filter(([path]) => path.endsWith('.json') && path !== SYSTEM)
		.flatMap(([, text]) => {
			const { book, entries } = JSON.parse(text);
			return entries.map((entry) => [entry.name, { ...entry, tie: `${book.id}/${entry.id}` }]);
		}),
);

/** The word the fixture's named spells share, which brings every mark together. */
const WORD = 'lantern';
/** A spell the sheet has nothing of, near the top of the list. */
const PLAIN = 'Mended bell';
/** The four ticked over the mark tables: one for each kind of row a tick changes, so the rest are seen at rest. */
const TICKED = [NAMED.typed.name, NAMED.once.name, NAMED.both.name, NAMED.upgrade.was];

/**
 * A check that starts on this fixture's character and not on the first one's.
 * The leaves open before it are read first, so the tab an app reload restores is
 * adopted and not opened twice (`leaves.mjs`).
 */
async function atScale(ctx) {
	await ctx.close();
	const before = await listLeaves(ctx);
	const b = { ...ctx, open: () => openSheet(ctx, NOTE, before), close: () => closeSheet(ctx) };
	await b.open();
	return b;
}

/** Run a check on a desktop window and then on a phone, each told apart by its name, the last word of a picture's. */
async function onBoth(ctx, each) {
	await onDesktop(ctx, () => each({ by: clickAt, on: 'desktop' }));
	await onPhone(ctx, () => each({ by: tapAt, on: 'phone' }));
}

/** The window's close button, by the name this version of the app gives it and by the older one. */
const CLOSE = `${PICKER}.querySelector('.modal-close-button, .modal-header-button')`;

/* --- What the page shows -------------------------------------------------------------- */

const textOf = (ctx, name) => ctx.evaluate(`${part(name)}?.textContent ?? null`);
const textsOf = (ctx, name) => ctx.evaluate(`${partsOf(name)}.map((el) => el.textContent)`);

/** Each row's marks, by its name. */
const marksByName = async (ctx) => Object.fromEntries((await rows(ctx)).map(({ name, marks }) => [name, marks]));

/**
 * Wait until the first page is drawn whole, since it is drawn in turns, and until
 * the window is at rest: a phone's slides up from the foot of the screen.
 */
async function drawn(ctx) {
	await until(
		() => ctx.evaluate(`${partsOf('row')}.length === 100 && ${part('more')}?.hidden === false`),
		OPEN_BOUND_MS,
		'The first hundred rows were not drawn.',
	);
	await atRest(ctx, PICKER, 'The picker');
}

/** How many whole rows a reader sees under the heading that covers the top of the list. */
const wholeRows = (ctx) =>
	ctx.evaluate(`(() => {
		const seen = ${part('scroller')}.getBoundingClientRect();
		const top = seen.top + (${part('heading')}?.offsetHeight ?? 0);
		return ${partsOf('row')}.filter((el) => {
			const box = el.getBoundingClientRect();
			return box.top >= top - 0.5 && box.bottom <= seen.bottom + 0.5;
		}).length;
	})()`);

/** The bar and every row that is drawn, each by its place and height: a row's within the list, which a press scrolls. */
const places = (ctx) =>
	ctx.evaluate(`(() => {
		const round = (value) => Math.round(value * 100) / 100;
		const bar = ${part('bar')}.getBoundingClientRect();
		const scroller = ${part('scroller')}.getBoundingClientRect();
		const list = ${part('list')}.getBoundingClientRect();
		return {
			bar: [bar.top, bar.height].map(round),
			scroller: [scroller.top, scroller.height].map(round),
			rows: ${partsOf('row')}.map((el) => {
				const box = el.getBoundingClientRect();
				return [el.dataset.tie, round(box.top - list.top), round(box.height)];
			}),
		};
	})()`);

/** Say the first thing that moved, since a list of a hundred rows is no message. */
function expectSamePlaces(ctx, was, now, when) {
	ctx.expect(now.bar, was.bar, `the bar is where it was and as tall ${when}`);
	ctx.expect(now.scroller, was.scroller, `the list has the room it had ${when}`);
	const moved = now.rows.filter((one, at) => JSON.stringify(one) !== JSON.stringify(was.rows[at]));
	ctx.expect([now.rows.length, moved.slice(0, 3)], [was.rows.length, []], `every one of the ${was.rows.length} rows is where it was and as tall ${when}`);
}

const FILTERS = partsOf('filter');
const filterAt = (label) => `${FILTERS}.find((el) => el.querySelector('[role="group"]').getAttribute('aria-label') === ${JSON.stringify(label)})`;
const optionOf = (label, value) =>
	`[...${filterAt(label)}.querySelectorAll('.sheetsmith-compendium-picker-option')].find((el) => el.textContent === ${JSON.stringify(value)})?.querySelector('input')`;

/** Open a filter's checkboxes and tick these, leaving them open. */
async function setFilter(ctx, by, label, ...values) {
	const button = `${filterAt(label)}?.querySelector('button')`;
	if ((await ctx.evaluate(`${button}.getAttribute('aria-expanded')`)) !== 'true') await by(ctx, button, `the filter ${label}`);
	for (const value of values) {
		await by(ctx, optionOf(label, value), `${value} under ${label}`);
		await until(() => ctx.evaluate(`${optionOf(label, value)}.checked`), OPEN_BOUND_MS, `${value} was not ticked.`);
	}
}

/** Look for a word, whatever it leaves, and wait until the rows are only those with it. */
async function look(ctx, by, word) {
	await by(ctx, SEARCH, 'Search');
	await selectAll(ctx);
	await type(ctx, word);
	await until(
		async () => namesOf(await rows(ctx)).every((name) => name.toLowerCase().includes(word)),
		OPEN_BOUND_MS,
		`Searching "${word}" left other entries.`,
	);
}

async function showReplaced(ctx, by) {
	const box = `${partsOf('switch')}.find((el) => el.textContent === 'Show replaced entries')?.querySelector('input')`;
	await by(ctx, box, 'Show replaced entries');
	await until(() => ctx.evaluate(`${box}.checked`), OPEN_BOUND_MS, 'The replaced entries were not asked for.');
}

/**
 * Close the picker, whatever is open in it: Escape closes one thing at a time. A phone's
 * slides out, and is not pressed again while it does: the key would go to what is behind.
 */
async function leave(ctx) {
	for (let pressed = 0; pressed < 3 && (await ctx.evaluate(`${PICKER}?.closest('.is-closing') === null`)); pressed++) {
		await press(ctx, 'Escape');
		await wait(200);
	}
	await shut(ctx);
}

/**
 * Open the last list's picker on a phone from the keyboard. The app's floating bar
 * covers the end of a sheet there, this list's **From compendium** with it, which is
 * known and left alone: no finger reaches the button, and nothing here moves the bar
 * or styles the page. The list above is opened with a finger and closed, which gives
 * its button the focus back, and Tab goes on from there.
 */
async function openCharmsByKeyboard(ctx, by) {
	await openPicker(ctx, WRONG, by);
	await leave(ctx);
	await until(() => ctx.evaluate(`document.activeElement === ${pickButton(WRONG)}`), OPEN_BOUND_MS, `Closing the picker did not give "${WRONG}" its focus back.`);
	await tabUntil(ctx, `document.activeElement === ${pickButton(CHARMS)}`, `From compendium in "${CHARMS}"`);
	await press(ctx, 'Enter', { text: '\r' });
}

/** Scroll the list to its top, or to its end. */
const scrollTo = (ctx, end = false) =>
	ctx.evaluate(`((el) => { el.scrollTop = ${end} ? el.scrollHeight : 0; return true; })(${part('scroller')})`);

/**
 * A picture in the four themes, named for what it shows and where. `atEnd` scrolls the
 * list to its end in each of them, since a theme's rows have a height of their own.
 */
async function picture(ctx, element, name, on, { atEnd = false, ...options } = {}) {
	await pointerAway(ctx);
	await withThemeMatrix(ctx, async (combo) => {
		if (atEnd) await scrollTo(ctx, true);
		ctx.log(`shot: ${await ctx.shotOf(element, shotName(`${name}-${on}`, combo), options)}`);
	});
}

/** The + of a group's heading, by the group's name as the button says it. */
const plusOf = (name) =>
	`[...(${component(SPELLS)}?.querySelectorAll('.sheetsmith-record-group-pick') ?? [])].find((el) => el.getAttribute('aria-label').startsWith(${JSON.stringify(`Add ${name} `)}))`;

/* --- What it does ---------------------------------------------------------------------- */

/** What a spell with no modifier adds to the note. */
const added = (name) => {
	const { fields, tie } = HELD.get(name);
	return record(
		name,
		[
			`Level: ${fields.level}`,
			`Casting time: ${fields.casting}`,
			`Range: ${fields.range}`,
			`Components: ${fields.components.join(', ')}`,
			`Cost: ${fields.cost}`,
			`Compendium entry: ${tie}`,
		],
		fields.text,
	);
};

/** Each heading, by the group's name and its count. */
const headings = (ctx) =>
	ctx.evaluate(`${partsOf('heading')}.map((el) => ['name', 'count'].map((what) => el.querySelector('.sheetsmith-compendium-picker-heading-' + what).textContent))`);

const doing = [
	{
		name: 'three levels ticked together list all three, and two picks land in the order of the list',
		async run(ctx) {
			const b = await atScale(ctx);
			const before = noteBytes(b, NOTE);
			await openPicker(b, SPELLS);
			b.expect(await textOf(b, 'total'), '320 spells', 'the count says how many there are');
			await setFilter(b, clickAt, 'Level', '1st', '2nd', '3rd');
			b.expect(await textOf(b, 'total'), '132 of 320', 'and then how many the three levels leave');
			await press(b, 'Escape');
			b.expect(await b.evaluate(`${part('options')}.hidden && ${PICKER} !== null`), true, 'Escape closes the checkboxes and not the picker');
			await clickAt(b, part('more'), 'Show 32 more');
			await until(() => b.evaluate(`${partsOf('row')}.length === 132`), OPEN_BOUND_MS, 'The rest of the three levels was not drawn.');
			b.expect(await headings(b), [['1st', '50'], ['2nd', '54'], ['3rd', '28']], 'the three levels have a heading each, with its count');

			const ofLevel = async (level) => namesOf(await rows(b)).find((name) => HELD.get(name).fields.level === level && !name.toLowerCase().includes(WORD));
			const [first, third] = [await ofLevel(1), await ofLevel(3)];
			// The later one first, so the order written is the list's and not the ticks'.
			await tick(b, clickAt, third, true);
			await tick(b, clickAt, first, true);
			await clickAt(b, ADD, 'the Add button');
			await shut(b);
			const after = await writtenOnce(b, NOTE, before);
			b.expect(after.subarray(0, before.length).equals(before), true, 'the bytes before the new records are unchanged');
			b.expect(after.subarray(before.length).toString('utf8'), `\n${added(first)}\n${added(third)}`, 'the note gained exactly the two, the 1st level one first');
		},
	},
	{
		name: 'the plus on a heading opens the picker on that level, and closing it goes back there',
		async run(ctx) {
			const b = await atScale(ctx);
			await onBoth(b, async ({ by, on }) => {
				await by(b, plusOf('2nd'), 'the + on 2nd');
				await until(() => b.evaluate(`${part('row')} != null`), OPEN_BOUND_MS, 'The picker listed no entries.');
				b.expect((await textsOf(b, 'filter-words'))[0], 'Level: 2nd', `on a ${on}, Level is set to 2nd`);
				b.expect(await headings(b), [['2nd', '54']], 'and 2nd is the only heading');
				b.expect(await textOf(b, 'filter-toggle'), 'Filter (1)', 'the one button of a narrow window counts it');
				await press(b, 'Escape');
				await shut(b);
				await until(() => b.evaluate(`document.activeElement === ${plusOf('2nd')}`), OPEN_BOUND_MS, `Focus did not go back to the + on a ${on}.`);
			});
		},
	},
	{
		name: 'a fault of the whole list is said once, and its button opens the layout editor on that list',
		async run(ctx) {
			const b = await atScale(ctx);
			await openPicker(b, WRONG);
			b.expect(
				await b.evaluate(`[...${part('faults')}.querySelectorAll('li')].map((el) => el.textContent)`),
				['Range takes a number, and all 320 spells that have one hold something else. It is left blank on those.'],
				'the line over the list says it once',
			);
			b.expect((await textsOf(b, 'mark')).filter((text) => text.includes('Range')), [], 'and no row says it again');
			const editors = `app.workspace.getLeavesOfType('sheetsmith-layout-editor')`;
			const had = await b.evaluate(`${editors}.map((leaf) => leaf.id)`);
			try {
				await clickAt(b, part('edit-list'), 'Open layout editor');
				await shut(b);
				const opened = `${editors}.find((leaf) => leaf.view.file?.path === ${JSON.stringify(LAYOUT)})`;
				b.expect(
					await until(
						() => b.evaluate(`${opened}?.view.containerEl.querySelector('.sheetsmith-tree-name[aria-current="true"]')?.textContent ?? null`),
						OPEN_BOUND_MS,
						'The layout editor did not open with anything selected.',
					),
					WRONG,
					'the layout editor is on the list the picker was open for',
				);
			} finally {
				// The runner puts back sheets alone, so this tab is closed here.
				await b.evaluate(`(() => { ${editors}.filter((leaf) => !${JSON.stringify(had)}.includes(leaf.id)).forEach((leaf) => leaf.detach()); return true; })()`);
			}
		},
	},
	{
		name: 'ten whole rows are in view on a desktop and eight on a phone',
		async run(ctx) {
			const b = await atScale(ctx);
			const count = async (least, where) => {
				const found = await wholeRows(b);
				const insets = await b.evaluate(`['top', 'bottom'].map((side) => getComputedStyle(document.body).getPropertyValue('--safe-area-inset-' + side))`);
				b.log(`whole rows in view ${where}: ${found}, with ${insets.join(' and ')} of it already the notch's and the home bar's`);
				b.expect(found >= least, true, `at least ${least} whole rows are in view ${where} (${found})`);
			};
			await onDesktop(b, async () => {
				await openPicker(b, SPELLS);
				await drawn(b);
				await count(10, 'at 1280 by 800');
				await leave(b);
			});
			await onPhone(b, async () => {
				await openPicker(b, SPELLS, tapAt);
				await drawn(b);
				await count(8, 'on a phone at 380 by 800');
				await leave(b);
			});
		},
	},
	{
		name: 'no tick moves the bar or a row, the first one and the first of a duplicate among them',
		async run(ctx) {
			const b = await atScale(ctx);
			const measure = async (by, where) => {
				await openPicker(b, SPELLS, by);
				await drawn(b);
				const before = await places(b);
				await tick(b, by, PLAIN, true);
				b.expect(await textOf(b, 'chosen'), '1 chosen', `one is counted ${where}`);
				expectSamePlaces(b, before, await places(b), `after the first tick ${where}`);
				await tick(b, by, NAMED.once.name, true);
				b.expect(await textOf(b, 'chosen'), '2 chosen, 1 already on the sheet', `and then the one that is there ${where}`);
				expectSamePlaces(b, before, await places(b), `after the second count comes ${where}`);
				await tick(b, by, NAMED.typed.name, true);
				b.expect(await textOf(b, 'chosen'), '3 chosen, 2 already on the sheet', `and then the one of the same name ${where}`);
				expectSamePlaces(b, before, await places(b), `after the one of the same name ${where}`);
				await leave(b);
			};
			await onDesktop(b, () => measure(clickAt, 'on a desktop'));
			await onPhone(b, async () => {
				await measure(tapAt, 'on a phone at 380');
				await phoneScreen(b, 320);
				await measure(tapAt, 'on a phone at 320');
			});
		},
	},
	{
		name: 'on a phone the counts are whole, the names give way, and both buttons are in view',
		async run(ctx) {
			const b = await atScale(ctx);
			await onPhone(b, async () => {
				for (const width of [380, 320]) {
					await phoneScreen(b, width);
					await openPicker(b, SPELLS, tapAt);
					await look(b, tapAt, WORD);
					for (const name of [NAMED.once.name, NAMED.odd.name, NAMED.ward.name, NAMED.upgrade.name]) await tick(b, tapAt, name, true);
					const bar = await b.evaluate(`(() => {
						const [counts, names, review, add] = [${part('chosen')}, ${part('names')}, ${part('review')}, ${ADD}];
						const inView = (el) => {
							const box = el.getBoundingClientRect();
							return box.width > 0 && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
						};
						return {
							said: counts.textContent,
							whole: inView(counts) && counts.scrollWidth <= counts.clientWidth + 1 && counts.scrollHeight <= counts.clientHeight + 1,
							named: names.textContent,
							cut: names.clientWidth === 0 || (names.scrollWidth > names.clientWidth && getComputedStyle(names).textOverflow === 'ellipsis'),
							buttons: [review, add].map((el) => el.textContent + (inView(el) && el.scrollWidth <= el.clientWidth + 1 ? '' : ', not in view')),
						};
					})()`);
					b.log(`the bar at ${width}: ${JSON.stringify(bar)}`);
					b.expect(bar.said, '4 chosen, 1 already on the sheet', `both counts are said at ${width}`);
					b.expect(bar.whole, true, `and neither is cut at ${width}`);
					b.expect(bar.cut, true, `the names end in an ellipsis or are gone at ${width}`);
					b.expect(bar.buttons, ['Review', 'Add 4 spells'], `both buttons are in view at ${width}`);
					if (width === 320) await picture(b, PICKER, 'bar', '320');
					await leave(b);
				}
			});
		},
	},
	{
		name: "no word of a long game's name is under the close button",
		async run(ctx) {
			const b = await atScale(ctx);
			const long = `${GAME} and the long road back to the harbor, fourth printing, with every correction`;
			await installFixture(b, inVault(SYSTEM), FILES[SYSTEM].replace(JSON.stringify(GAME), JSON.stringify(long)));
			const measure = async (by, where, name) => {
				await openPicker(b, SPELLS, by);
				await drawn(b);
				const title = await b.evaluate(`(() => {
					const title = ${PICKER}.querySelector('.modal-title');
					const close = ${CLOSE}.getBoundingClientRect();
					const under = [];
					const texts = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
					while (texts.nextNode()) {
						for (const word of texts.currentNode.data.matchAll(/\\S+/g)) {
							const range = document.createRange();
							range.setStart(texts.currentNode, word.index);
							range.setEnd(texts.currentNode, word.index + word[0].length);
							for (const box of range.getClientRects()) {
								if (box.right > close.left && box.left < close.right && box.bottom > close.top && box.top < close.bottom) under.push(word[0]);
							}
						}
					}
					const clear = [${SEARCH}, ${part('filter-toggle')}].every((el) => el.getClientRects().length === 0 || el.getBoundingClientRect().top >= close.bottom);
					return { text: title.textContent, width: close.width, under, clear };
				})()`);
				b.expect(title.text, `Add spells from ${long}`, `the title names the game ${where}`);
				b.expect(title.width > 0, true, `the close button is there ${where}`);
				b.expect(title.under, [], `no word of it is under that button ${where}`);
				b.expect(title.clear, true, `and neither is Search or Filter ${where}`);
				b.log(`shot: ${await b.shotOf(PICKER, `long-name-${name}`)}`);
				await leave(b);
			};
			await onDesktop(b, () => measure(clickAt, 'on a desktop', 'desktop'));
			await onPhone(b, async () => {
				await measure(tapAt, 'on a phone at 380', '380');
				await phoneScreen(b, 320);
				await measure(tapAt, 'on a phone at 320', '320');
			});
		},
	},
	{
		name: "a marked row's label is on one line, and it, the edge bar and the grounds read in the four themes",
		async run(ctx) {
			const b = await atScale(ctx);
			/**
			 * A marked row's label text on its own fill, its edge bar on the row's band,
			 * and where the label stands: beside the name or under it, and on how many lines.
			 */
			const read = () =>
				b.evaluate(`(() => {
					${PAGE_HELPERS}
					// The first box of each line: words in two parts have a box each.
					const linesOf = (el) => {
						const range = document.createRange();
						range.selectNodeContents(el);
						return [...range.getClientRects()].filter((box, at, all) => all.findIndex((one) => Math.abs(one.top - box.top) < 2) === at);
					};
					return [${row(NAMED.once.name)}, ${row(NAMED.typed.name)}].map((el) => {
						const line = el.querySelector('.sheetsmith-compendium-picker-line');
						const label = ${SEEN}.find((mark) => mark.closest('.sheetsmith-compendium-picker-label'));
						const ratio = (ink, ground) => ink === null || ground === null ? null : Math.round(contrastRatio(ink, ground) * 100) / 100;
						const facts = el.querySelector('.sheetsmith-compendium-picker-facts');
						const [bookEl, valuesEl] = ['book', 'values'].map((what) => facts.querySelector('.sheetsmith-compendium-picker-' + what));
						const [book, values] = [bookEl, valuesEl].map((part) => part.getBoundingClientRect());
						const name = linesOf(el.querySelector('.sheetsmith-compendium-picker-name'));
						const words = linesOf(label.lastElementChild);
						const middle = (box) => box.top + box.height / 2;
						return {
							name: el.querySelector('.sheetsmith-compendium-picker-name').textContent,
							said: ((mark) => ${READS})(label),
							lines: [name.length, words.length],
							place: words[0].left > name[0].right && Math.abs(middle(words[0]) - middle(name[0])) < 4 ? 'beside' : words[0].top >= name.at(-1).bottom - 2 ? 'under' : 'neither',
							bookWhole: bookEl.scrollWidth <= bookEl.clientWidth + 1,
							oneLine: Math.abs(values.top - book.top) < 2 || values.top >= facts.getBoundingClientRect().bottom - 1,
							label: ratio(inkOf(label), groundOf(label)),
							bar: ratio(readColour(getComputedStyle(line).borderInlineStartColor), groundOf(line)),
						};
					});
				})()`);
			/** The band under a heading and the ground of an open preview: told from the window's own fill, with muted text that reads. */
			const grounds = () =>
				b.evaluate(`(() => {
					${PAGE_HELPERS}
					const ratio = (ink, ground) => ink === null || ground === null ? null : Math.round(contrastRatio(ink, ground) * 100) / 100;
					const own = groundOf(${part('bar')});
					return Object.fromEntries([
						['heading', ${part('heading-count')}],
						['preview', ${PICKER}.querySelector('.sheetsmith-compendium-picker-preview:not([hidden]) dt')],
					].map(([what, el]) => [what, { muted: ratio(inkOf(el), groundOf(el)), told: ratio(groundOf(el), own) }]));
				})()`);
			await onBoth(b, async ({ by, on }) => {
				await openPicker(b, SPELLS, by);
				await by(b, `${row(PLAIN)}?.querySelector('button')`, `the row of ${PLAIN}`);
				await until(async () => ((await textOf(b, 'prose')) ?? '').trim() !== '', OPEN_BOUND_MS, 'The preview did not draw.');
				await pointerAway(b);
				await withThemeMatrix(b, async (combo) => {
					for (const [what, { muted, told }] of Object.entries(await grounds())) {
						const where = `${combo.name}, ${on}, the ${what}`;
						b.log(`${where}: muted text ${muted}:1, ground against the window's own fill ${told}:1`);
						b.expect(muted !== null && muted >= MIN_RATIO, true, `muted text reads at least ${MIN_RATIO}:1 (${where}: ${muted})`);
						b.expect(told !== null && told >= 1.05, true, `its ground is not the window's own fill (${where}: ${told})`);
					}
					if (on !== 'phone') return;
					const gap = await b.evaluate(`${part('filter-toggle')}.getBoundingClientRect().top - ${CLOSE}.getBoundingClientRect().bottom`);
					b.log(`${combo.name}: ${gap}px between the close button and Filter`);
					b.expect(gap >= 7.5, true, `a slip off Filter does not close the picker (${combo.name}: ${gap}px)`);
				});
				for (const ticked of [false, true]) {
					if (ticked) for (const { name } of [NAMED.once, NAMED.typed]) await tick(b, by, name, true);
					await pointerAway(b);
					await withThemeMatrix(b, async (combo) => {
						for (const { said, label, bar, oneLine, lines, place, bookWhole, name } of await read()) {
							const where = `${combo.name}, ${on}, ${ticked ? 'ticked' : 'at rest'}, "${said}"`;
							b.log(`${where}: label ${label}:1, edge bar ${bar}:1`);
							b.expect(oneLine, true, `the fields and the book are on one line (${where})`);
							if (!ticked) b.expect(said, name === NAMED.typed.name ? (on === 'phone' ? 'Same name' : 'Same name on the sheet') : 'On the sheet', `the label's words (${where})`);
							b.expect([lines, place], [[1, 1], 'beside'], `the name is on one line, and the label on one line beside it (${where})`);
							if (on === 'phone') b.expect(bookWhole, true, `and the book is whole under it (${where})`);
							b.expect(label !== null && label >= MIN_RATIO, true, `the label reads at least ${MIN_RATIO}:1 (${where}: ${label})`);
							b.expect(bar !== null && bar >= LARGE_RATIO, true, `the edge bar reads at least ${LARGE_RATIO}:1 (${where}: ${bar})`);
						}
					});
				}
				if (on === 'phone') {
					// Where the name leaves the label no room it has the line under it.
					await phoneScreen(b, 320);
					await withThemeMatrix(b, async (combo) => {
						for (const { said, lines, place, bookWhole } of await read()) {
							const where = `${combo.name}, on a phone at 320, ticked, "${said}"`;
							b.log(`${where}: ${place} the name`);
							b.expect([lines, place !== 'neither', bookWhole], [[1, 1], true, true], `the name, the label and the book are whole (${where})`);
						}
					});
				}
				await leave(b);
			});
		},
	},
];

/* --- What it pictures ------------------------------------------------------------------ */

/** Search the word every mark shares with the replaced entries shown, and tick four of what it leaves. */
async function everyMark(ctx, by) {
	await showReplaced(ctx, by);
	await look(ctx, by, WORD);
	for (const name of TICKED) await tick(ctx, by, name, true);
}

const picturing = [
	{
		name: 'pictures of the list, every mark and Review',
		async run(ctx) {
			const b = await atScale(ctx);
			await onBoth(b, async ({ by, on }) => {
				await openPicker(b, SPELLS, by);
				await tick(b, by, PLAIN, true);
				await scrollTo(b);
				const first = await marksByName(b);
				b.expect(
					[PLAIN, NAMED.once.name, NAMED.typed.name].map((name) => first[name]),
					[[], ['On the sheet'], [on === 'phone' ? 'Same name' : 'Same name on the sheet']],
					'a ticked row, one on the sheet and one of the same name are there as the list opens',
				);
				b.expect(
					await b.evaluate(`[...${row(NAMED.typed.name)}.querySelectorAll('[aria-describedby]')].map((el) => document.getElementById(el.getAttribute('aria-describedby')).textContent)`),
					['Same name on the sheet', 'Same name on the sheet'],
					`a screen reader hears all of its words on a ${on}`,
				);
				await picture(b, PICKER, 'opened', on);
				b.expect([await textOf(b, 'count'), await textOf(b, 'more')], ['Showing 100 of 320', 'Show 100 more'], 'the foot of the list says how much of it is drawn');
				await picture(b, PICKER, 'show-more', on, { atEnd: true });

				await tick(b, by, PLAIN, false);
				await everyMark(b, by);
				const marks = await marksByName(b);
				b.log(`every mark on a ${on}: ${JSON.stringify(marks)}`);
				b.expect(Object.keys(marks).length, 11, 'one search brings every marked row together');
				b.expect(TICKED.slice(0, 3).map((name) => marks[name][0]), ['Adds another', 'Adds another', 'Adds another'], 'a ticked row says what it adds');
				await scrollTo(b);
				await picture(b, PICKER, 'marks', on);
				await picture(b, PICKER, 'marks-end', on, { atEnd: true });

				for (const name of TICKED) await tick(b, by, name, false);
				for (const name of [NAMED.once.name, NAMED.odd.name, NAMED.ward.name, NAMED.upgrade.name]) await tick(b, by, name, true);
				await by(b, part('review'), 'Review');
				await until(async () => (await rows(b)).length === 4, OPEN_BOUND_MS, 'Review did not show the four.');
				b.expect(await textOf(b, 'reviewed'), '4 chosen, 1 already on the sheet', 'Review says how many, and how many are there');
				await picture(b, PICKER, 'review', on);
				await leave(b);
			});
		},
	},
	{
		name: 'pictures of the filters, a preview, and a list set up wrongly',
		async run(ctx) {
			const b = await atScale(ctx);
			await onBoth(b, async ({ by, on }) => {
				await openPicker(b, SPELLS, by);
				if (on === 'phone') await by(b, part('filter-toggle'), 'Filter');
				await setFilter(b, by, 'Level', '1st', '2nd');
				await picture(b, PICKER, 'filter-open', on);
				await setFilter(b, by, 'School', 'Glass', 'Salt', 'Tides');
				await press(b, 'Escape');
				b.expect((await textsOf(b, 'filter-words')).slice(0, 2), ['Level: 1st, 2nd', 'School: Glass, Salt and 1 more'], 'two filters are set, and each says how');
				await picture(b, PICKER, 'filters-set', on);
				await leave(b);

				await openPicker(b, SPELLS, by);
				await look(b, by, NAMED.ward.name.toLowerCase());
				await by(b, `${row(NAMED.ward.name)}?.querySelector('button')`, `the row of ${NAMED.ward.name}`);
				await until(async () => ((await textOf(b, 'prose')) ?? '').trim() !== '', OPEN_BOUND_MS, 'The preview did not draw.');
				b.expect(await textOf(b, 'also'), 'Also in the compendium: School Glass · Classes Lamplighter, Bellringer', 'the preview says what no field of the list takes');
				b.expect(await textOf(b, 'does'), 'While active: adds 3 to Armor class (ward)', 'and its modifier in words');
				await picture(b, PICKER, 'preview', on);
				const button = `${row(NAMED.ward.name)}?.querySelector('button')`;
				await tick(b, by, NAMED.ward.name, true);
				await press(b, 'Tab');
				b.expect(await b.evaluate(`document.activeElement === ${button} && ${button}.matches(':focus-visible')`), true, 'Tab goes from the box to the button of its row');
				await picture(b, PICKER, 'preview-ticked', on);
				await look(b, by, NAMED.odd.name.toLowerCase());
				b.expect((await rows(b))[0].marks, ['Cost left blank and 1 more'], 'a row names the first thing wrong with its entry and counts the rest');
				await picture(b, PICKER, 'odd-row', on);
				await leave(b);

				await openPicker(b, WRONG, by);
				b.expect((await textsOf(b, 'value')).some((text) => text === 'Level 1'), true, 'a bare number is under its field\'s name');
				await picture(b, PICKER, 'wrong-list', on);
				await look(b, by, NAMED.twice.name.toLowerCase());
				await picture(b, PICKER, 'wrong-list-level', on);
				await leave(b);
			});
		},
	},
	{
		name: 'pictures of a kind with no entries, and of the plus on each heading but Other',
		async run(ctx) {
			const b = await atScale(ctx);
			await onBoth(b, async ({ by, on }) => {
				if (on === 'phone') await openCharmsByKeyboard(b, by);
				else await by(b, pickButton(CHARMS), `From compendium in "${CHARMS}"`);
				await until(async () => (await textOf(b, 'status')) === `${GAME} has no charms yet.`, OPEN_BOUND_MS, 'Nothing said that there are no charms.');
				await picture(b, PICKER, 'no-entries', on);
				await leave(b);

				const groups = await b.evaluate(`[...${component(SPELLS)}.querySelectorAll('.sheetsmith-record-group-heading')].map((el) => ({
					text: el.textContent,
					plus: el.parentElement.querySelector(':scope > .sheetsmith-record-group-pick')?.getAttribute('aria-label') ?? null,
				}))`);
				b.log(`the headings on a ${on}: ${JSON.stringify(groups)}`);
				b.expect(
					groups.map(({ plus }) => plus),
					[...LEVELS.slice(0, 3).map((name) => `Add ${name} spells from compendium`), null],
					'each heading has a + for its own level, and Other has none',
				);
				await withThemeMatrix(b, async (combo) => {
					const ends = await b.evaluate(`[...${component(SPELLS)}.querySelectorAll('.sheetsmith-record-group-count')].map((el) => el.getBoundingClientRect().right)`);
					b.log(`where the counts end on a ${on}, ${combo.name}: ${ends.join(', ')}`);
					// ITS Theme draws a line after a count that moves it a little with the length of the name.
					const [others, other] = [ends.slice(0, -1), ends.at(-1)];
					b.expect(other >= Math.min(...others) - 0.5 && other <= Math.max(...others) + 0.5, true, `Other's count lines up with the others' (${combo.name}, ${on}: ${ends.join(', ')})`);
				});
				await picture(b, component(SPELLS), 'sheet', on, { scroll: true });
				const other = `[...${component(SPELLS)}.querySelectorAll('.sheetsmith-record-group-heading')].at(-1)`;
				await b.evaluate(`(() => { ${other}.scrollIntoView({ block: 'center' }); return true; })()`);
				await picture(b, component(SPELLS), 'sheet-other', on, { scroll: true });
				b.expect(await b.evaluate(`((el) => { const box = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(box.left + 40, box.top + box.height / 2)); })(${other})`), true, 'Other is in view in that picture');
			});
		},
	},
	{
		name: 'pictures of nothing found, the problems list and a field an entry does not fit',
		async run(ctx) {
			const layout = JSON.parse(small.fixtureFiles()[small.LAYOUT]);
			const range = layout.components.find(({ label }) => label === SPELLS).fields.find(({ key }) => key === 'Range');
			range.type = 'number';
			await onBoth(ctx, async ({ by, on }) => {
				await openPicker(ctx, SPELLS, by);
				await by(ctx, SEARCH, 'Search');
				await type(ctx, 'moonrise');
				await until(() => ctx.evaluate(`${part('none')}?.hidden === false`), OPEN_BOUND_MS, 'Nothing said that no entry matches.');
				await picture(ctx, PICKER, 'nothing-found', on);
				await selectAll(ctx);
				await press(ctx, 'Backspace');
				await by(ctx, `${part('problems')}?.querySelector('summary')`, 'the problems in this compendium');
				const said = await ctx.evaluate(`[...${part('problems')}.querySelectorAll('li')].map((el) => el.textContent)`);
				ctx.expect([said.length, said[0]?.startsWith('broken.json: ')], [1, true], `broken.json is the one problem (${said.join('; ')})`);
				await picture(ctx, PICKER, 'problems', on);
				await leave(ctx);

				await installFixture(ctx, small.LAYOUT, `${JSON.stringify(layout, null, '\t')}\n`);
				await openPicker(ctx, SPELLS, by);
				await by(ctx, `${row('Lantern ward')}?.querySelector('button')`, 'the row of Lantern ward');
				await until(async () => ((await textOf(ctx, 'prose')) ?? '').trim() !== '', OPEN_BOUND_MS, 'The preview did not draw.');
				const preview = await ctx.evaluate(`${row('Lantern ward')}.querySelector('.sheetsmith-compendium-picker-preview').textContent`);
				ctx.log(`the preview: ${preview}`);
				ctx.expect(preview.includes('Range'), true, 'the preview still says what is left out');
				await picture(ctx, PICKER, 'left-out', on);
				await leave(ctx);
				await installFixture(ctx, small.LAYOUT, small.fixtureFiles()[small.LAYOUT]);
			});
		},
	},
	{
		name: "pictures of a sheet whose book is gone: the list's foot and each source line",
		async run(ctx) {
			const core = inVault(small.CORE_RULES);
			// Off the disk, as a sync or a file manager takes it; the runner puts it back.
			rmSync(join(ctx.vault, core));
			await until(() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(core)}) === null`), OPEN_BOUND_MS, 'The app did not notice the book was gone.');
			await onBoth(ctx, async ({ on }) => {
				await until(
					async () => (await sourceOf(ctx, SPELLS, 1)).startsWith('From core-rules/ember-lash, which is not in the Emberfall compendium.'),
					OPEN_BOUND_MS,
					'The sheet did not notice the book was gone.',
				);
				for (const at of [1, 2, 3, 4]) ctx.log(`record ${at + 1} on a ${on}: ${await sourceOf(ctx, SPELLS, at)}`);
				await picture(ctx, `${pickButton(SPELLS)}.parentElement`, 'foot', on, { scroll: true, pad: 8 });
				await picture(ctx, component(SPELLS), 'sources', on, { scroll: true });
				if (on !== 'phone') return;
				const clipped = await ctx.evaluate(`[...${component(SPELLS)}.querySelectorAll('.sheetsmith-record-source, .sheetsmith-record-pick, .sheetsmith-record-add')]
					.filter((el) => el.getClientRects().length > 0 && (el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth))
					.map((el) => el.textContent)`);
				ctx.expect(clipped, [], 'nothing of the foot or the source lines is clipped');
			});
		},
	},
	{
		name: 'the keyboard is outlined on a row, plain, marked and ticked, in the four themes and in forced colors',
		async run(ctx) {
			const b = await atScale(ctx);
			await onDesktop(b, async () => {
				await openPicker(b, SPELLS);
				await clickAt(b, SEARCH, 'Search');
				await press(b, 'ArrowDown');
				await press(b, 'ArrowDown');
				await press(b, 'Space');
				const outline = async (where) => {
					const found = await b.evaluate(`(() => {
						const el = document.activeElement;
						const [style, box, seen] = [getComputedStyle(el), el.getBoundingClientRect(), ${part('scroller')}.getBoundingClientRect()];
						const reach = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
						return {
							on: el.type === 'checkbox' && el.checked && el.closest('.sheetsmith-compendium-picker-ticked') !== null,
							drawn: el.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
							inside: box.left - reach >= seen.left && box.top - reach >= seen.top && box.bottom + reach <= seen.bottom,
							outline: style.outline,
						};
					})()`);
					b.log(`${where}: ${found.outline}`);
					b.expect([found.on, found.drawn, found.inside], [true, true, true], `the checkbox of a ticked row has its outline whole (${where}: ${found.outline})`);
				};
				/** The outline of a row's box and of its button on that row's own ground, then the focus where it was. */
				const outlines = () =>
					b.evaluate(`(() => {
						${PAGE_HELPERS}
						const was = document.activeElement;
						const found = Object.entries({ plain: ${row('Ashen bell')}, marked: ${row(NAMED.once.name)}, ticked: was.closest('li') }).flatMap(([what, el]) => {
							const line = el.querySelector('.sheetsmith-compendium-picker-line');
							return ['input', 'button'].map((part) => {
								const control = el.querySelector(part);
								control.focus({ preventScroll: true });
								const ratio = contrastRatio(readColour(getComputedStyle(control).outlineColor), groundOf(line));
								return { on: what + ' ' + part, drawn: control.matches(':focus-visible'), ratio: Math.round(ratio * 100) / 100 };
							});
						});
						was.focus({ preventScroll: true });
						return found;
					})()`);
				await pointerAway(b);
				await withThemeMatrix(b, async (combo) => {
					const found = await outlines();
					b.log(`${combo.name}: ${found.map(({ on, ratio }) => `${on} ${ratio}:1`).join(', ')}`);
					b.expect(found.filter(({ drawn, ratio }) => !drawn || !(ratio >= LARGE_RATIO)), [], `every outline reads at least ${LARGE_RATIO}:1 (${combo.name})`);
					await outline(combo.name);
					b.log(`shot: ${await b.shotOf(PICKER, shotName('focus', combo))}`);
				});
				await inForcedColors(b, async () => {
					await outline('forced colors');
					b.log(`shot: ${await b.shotOf(PICKER, 'focus-forced-colors')}`);
				});
				await leave(b);
			});
		},
	},
	{
		name: 'marked rows keep their edge bar and label in forced colors, and no other row has a bar',
		async run(ctx) {
			const b = await atScale(ctx);
			await onBoth(b, async ({ by, on }) => {
				await openPicker(b, SPELLS, by);
				await everyMark(b, by);
				await pointerAway(b);
				await inForcedColors(b, async () => {
					const found = await b.evaluate(`${partsOf('row')}.map((el) => {
						const line = getComputedStyle(el.querySelector('.sheetsmith-compendium-picker-line'));
						const label = ${SEEN}.find((mark) => mark.closest('.sheetsmith-compendium-picker-label'));
						return {
							name: el.querySelector('.sheetsmith-compendium-picker-name').textContent,
							marked: el.classList.contains('sheetsmith-compendium-picker-here'),
							bar: line.borderInlineStartStyle === 'solid' && parseFloat(line.borderInlineStartWidth) >= 3,
							label: label === undefined ? null : ((mark) => ${READS})(label),
							icon: label?.querySelector('svg')?.getAttribute('class') ?? null,
							edge: label === undefined ? null : getComputedStyle(label).borderTopStyle === 'solid' && getComputedStyle(label).borderTopColor !== 'rgba(0, 0, 0, 0)',
						};
					})`);
					b.log(`forced colors on a ${on}: ${JSON.stringify(found)}`);
					b.expect(found.filter(({ marked, bar }) => marked !== bar).map(({ name }) => name), [], 'the marked rows have an edge bar, and no other row has one');
					b.expect(found.filter(({ marked, edge }) => marked && edge !== true).map(({ name }) => name), [], 'each label keeps its border');
					const said = new Set(found.filter(({ marked }) => marked).map(({ label }) => label));
					const icons = new Set(found.filter(({ marked }) => marked).map(({ icon }) => icon));
					b.expect(
						[...said].sort(),
						['Adds another', 'On the sheet', 'On the sheet 2 times', on === 'phone' ? 'Same name' : 'Same name on the sheet'],
						'on the sheet, the same name and ticked are told apart by their words',
					);
					b.expect(icons.size, 3, `and by their icons (${[...icons].join(', ')})`);
					const search = await b.evaluate(`((style) => [style.borderTopStyle, parseFloat(style.borderTopWidth) >= 1, style.borderTopColor])(getComputedStyle(${SEARCH}))`);
					b.log(`Search's edge in forced colors on a ${on}: ${search.join(', ')}`);
					b.expect(search.slice(0, 2), ['solid', true], 'Search has an edge');
					await scrollTo(b);
					b.log(`shot: ${await b.shotOf(PICKER, `forced-colors-${on}`)}`);
				});
				await leave(b);
			});
		},
	},
];

/** Run after the first fixture's checks, on files `checks/compendium.mjs` puts back as built before each. */
export const scaleChecks = [...doing, ...picturing];
