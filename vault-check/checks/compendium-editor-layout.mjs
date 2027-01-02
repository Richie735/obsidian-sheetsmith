/*
 * The pages of books in the compendium editor, checked in the real app
 * (`docs/features/compendium-editor-layout.md` § The book pages, § The entry page and
 * the filter buttons and § More, one line per cell, and smaller items, **Held by
 * `npm run vault:check -- compendium-editor-layout`**).
 *
 * None of the three games is in a clone's vault until it is built, and the note every
 * check opens is another fixture's:
 *
 *     node vault-check/compendium-editor-layout-fixture.mjs
 *     node vault-check/compendium-books-fixture.mjs
 *     node vault-check/compendium-scale-fixture.mjs
 *     node vault-check/compendium-editor-fixture.mjs
 *
 * **The first press the page never hears ends the run's checks** (`watched`): what
 * comes after one says nothing about the plugin.
 *
 * **The three checks of the owner's own table are first, and read the third game alone.**
 *
 * *Desktop* is a window emulated so that the tab is as wide, and its left side as
 * high, as a check says. *Phone* is the app's own phone mode at 380 by 800, with
 * touch on.
 */

import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { atRest } from '../at-rest.mjs';
import { FINGER, lowBoxes, px } from '../boxes.mjs';
import { onPhone, phoneScreen, tabUntil } from '../compendium-drive.mjs';
import * as books from '../compendium-books-fixture.mjs';
import {
	asBuilt,
	bookRow,
	button,
	EDITOR,
	entryRow,
	expectFits,
	expectTall,
	fill,
	filterButton,
	found,
	hand,
	inApp,
	keyed,
	linesOver,
	MORE,
	MORE_PANEL,
	openBook,
	openBooksPage,
	opened,
	openGame,
	openKind,
	outside,
	pageKeyed,
	pageText,
	save,
	savesTo,
	stateLine,
	tableOpened,
	toFilter,
	toKinds,
} from '../compendium-editor-drive.mjs';
import { NOTE } from '../compendium-editor-fixture.mjs';
import * as layout from '../compendium-editor-layout-fixture.mjs';
import { marks, staged } from '../compendium-editor-state.mjs';
import { inVault } from '../compendium-fixture.mjs';
import * as scale from '../compendium-scale-fixture.mjs';
import { MIN_RATIO, PAGE_HELPERS } from '../contrast.mjs';
import { clickAt, hoverAt, inForcedColors, inMoreContrast, noteBytes, OPEN_BOUND_MS, pointerAway, press, settle, tapAt, type, until, wait, writtenOnce } from '../drive.mjs';
import { expectBytes } from '../expectation.mjs';
import { withNoGames } from '../no-games-there.mjs';
import { pressItem, withPageMenus } from '../page-menus.mjs';
import { pixelsOf } from '../png-crop.mjs';
import { CLICK_HEARD, STOP_WATCH, watched } from '../press-watch.mjs';
import { combinations, shotName, THEMES, TWO_THEMES, withThemeMatrix } from '../theme-matrix.mjs';

/** The note every check opens, as a vault path. */
export const note = inVault(NOTE);

const builtOf = (files) => Object.fromEntries(Object.entries(files).map(([path, text]) => [inVault(path), Buffer.from(text)]));
const BUILT = builtOf({ ...layout.fixtureFiles(), ...books.fixtureFiles() });
/** The game of the owner's own table. Its character and its layout are not opened here. */
const LAMPLIGHT = builtOf(Object.fromEntries(Object.entries(scale.fixtureFiles()).filter(([path]) => path.startsWith(`${scale.FOLDER}/`))));

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, ...Object.keys(LAMPLIGHT), ...Object.keys(BUILT)];

const NEW_BOOK = inVault(`${books.FOLDER}/homebrew/harbor-talk.sheetbook`);

/** What the check of a new book makes, which it also takes away again. */
export const created = [NEW_BOOK];

const BELL_SONGS = inVault(`${books.FOLDER}/bell-songs.sheetbook`);
const GULL_SPELLS = inVault(`${books.FOLDER}/imported/gull-spells.sheetbook`);
const TIDEWATER = 'Tidewater archive';
const UNDERTOW = 'Undertow library';

/* --- A press that is watched ------------------------------------------------- */

/** How long a click may take to reach the page, a tap's among them. */
const HEARD_MS = 2000;

/** The control whose press the page never heard, which ends the checks. */
let lost = null;

/** `by`, held to the page having heard the click. */
const heard = (by) =>
	async function pressed(ctx, elementExpr, what) {
		await by(ctx, watched(elementExpr), what);
		let last = null;
		await until(async () => ((last = await ctx.evaluate(CLICK_HEARD)), last.hit || last.went !== null), HEARD_MS, 'late').catch(() => undefined);
		await ctx.evaluate(STOP_WATCH);
		if (last?.hit === true) return;
		if (last?.went != null) throw new Error(`The press on ${what} went to ${last.went}.`);
		lost = what;
		throw new Error(`The page never heard the press on ${what}.`);
	};
const click = heard(clickAt);
const tap = heard(tapAt);

/** Open a menu from what has a key and choose in it. The app closes a menu under the press, so that is not watched. */
async function chooseIn(ctx, key, words, by) {
	await withPageMenus(ctx, async () => {
		await by(ctx, keyed(key), words);
		await pressItem(ctx, words);
	});
}

/** What a menu holds, in order, with a mark after what is ticked. Closed again. */
async function menuOf(ctx, key, by) {
	return withPageMenus(ctx, async () => {
		await by(ctx, keyed(key), 'More options');
		await until(() => ctx.evaluate("document.querySelector('.menu .menu-item') !== null"), OPEN_BOUND_MS, 'The menu did not open.');
		const held = await ctx.evaluate(`[...document.querySelectorAll('.menu .menu-item')].map((el) => el.querySelector('.menu-item-title').textContent + (el.matches('.mod-checked') || el.querySelector('.mod-checked, .lucide-check') !== null ? ' (on)' : ''))`);
		await press(ctx, 'Escape');
		await until(() => ctx.evaluate("document.querySelector('.menu') === null"), OPEN_BOUND_MS, 'The menu did not close.');
		return held;
	});
}

/* --- What is on the screen ------------------------------------------------------ */

const SIDE = '.sheetsmith-compendium-editor-side';
const ENTRIES = '.sheetsmith-compendium-editor-entries';
const one = (selector) => `${EDITOR}?.querySelector(${JSON.stringify(selector)})`;
const focusOn = (expr) => `document.activeElement === ${expr}`;
const focused = (ctx, expr, what) => until(() => ctx.evaluate(focusOn(expr)), OPEN_BOUND_MS, `Focus did not go to ${what}.`);

/** The books on the left, as they are heard. */
const listed = (ctx) => ctx.evaluate(`${found(`${SIDE} [data-key^="book "]`)}.map((el) => el.getAttribute('aria-label'))`);
/** What the left side says is open. */
const current = (ctx) => ctx.evaluate(`${found(`${SIDE} [aria-current]`)}.map((el) => el.dataset.key)`);
/** The tabs of the open book, each with its count, and which is open. */
const tabsOf = (ctx) =>
	ctx.evaluate(`${found('.sheetsmith-compendium-editor-tab')}.map((el) => [el.firstElementChild.textContent, Number(el.lastElementChild.textContent.replaceAll(',', '')), el.getAttribute('aria-selected') === 'true'])`);
const lineOf = (ctx) => ctx.evaluate(`${one('.sheetsmith-compendium-editor-book-line')}?.textContent ?? null`);
/** Each row of the table over which no page is open, as its name. */
const rowsIn = (ctx) => ctx.evaluate(`${found(`${ENTRIES} .sheetsmith-compendium-editor-entry`)}.map((el) => el.textContent)`);
const saysOver = (ctx) => ctx.evaluate(`${one(`${ENTRIES} .sheetsmith-compendium-editor-shows`)}?.textContent ?? ''`);
/** A row of the page of all books, as its text, by the book's id. */
const rowOf = (ctx, id) => ctx.evaluate(`${pageKeyed(`book ${id}`)}?.closest('tr').textContent ?? null`);
/** What the last cell of that row says of editing, as it is seen. */
const editingOf = (ctx, id) => ctx.evaluate(`${pageKeyed(`book ${id}`)}.closest('tr').lastElementChild.innerText.trim()`);
/** What each replaced entry of the open book says after its name, by that. */
const notes = (ctx) => ctx.evaluate(`Object.fromEntries(${found(`${ENTRIES} .sheetsmith-compendium-editor-replaced`)}.map((el) => [el.firstElementChild.textContent, el.lastElementChild.textContent]))`);

/** How tall the lowest row, tab and button in sight is, in pixels. */
const lowest = (ctx) =>
	ctx.evaluate(`Object.fromEntries(Object.entries({ line: '.sheetsmith-compendium-editor-line-row', row: '.sheetsmith-compendium-editor-table tbody tr', tab: '.sheetsmith-compendium-editor-tab', back: '.sheetsmith-compendium-editor-back', button: '.sheetsmith-compendium-editor-buttons button' })
		.map(([name, selector]) => [name, [...${EDITOR}.querySelectorAll(selector)].filter((el) => el.offsetParent !== null).map((el) => Math.round(el.getBoundingClientRect().height * 10) / 10)])
		.filter(([, heights]) => heights.length > 0).map(([name, heights]) => [name, Math.min(...heights)]))`);

/** Nothing in a row is drawn over what is under it, or cut off at its start. */
async function expectWhole(ctx, where) {
	ctx.expect(
		await ctx.evaluate(`${found('.sheetsmith-compendium-editor-table tbody :is(th, td)')}
			.filter((el) => el.offsetParent !== null && el.scrollHeight > el.clientHeight + 1).map((el) => [el.textContent, el.scrollHeight, el.clientHeight])`),
		[],
		`every cell of ${where} is as tall as what is in it`,
	);
	ctx.expect(
		await ctx.evaluate(`${found('.sheetsmith-compendium-editor-under > div > span')}.filter((el) => {
			const text = document.createRange();
			text.selectNodeContents(el);
			const from = el.closest('.sheetsmith-compendium-editor-under').getBoundingClientRect().left;
			return [...text.getClientRects()].some(({ left, width }) => width > 0 && left < from - 1);
		}).map((el) => el.textContent)`),
		[],
		`nothing under a name of ${where} is cut off at its start`,
	);
}

/** Where the name of a book or of the page of all books starts, and the line under it, from the top of the editor. */
const headAt = (ctx) =>
	ctx.evaluate(`(() => {
		const top = (...selectors) => {
			const el = [...${EDITOR}.querySelectorAll(selectors.join())].find((el) => el.offsetParent !== null);
			return el === undefined ? null : Math.round(el.getBoundingClientRect().top - ${EDITOR}.getBoundingClientRect().top);
		};
		return { title: top('.sheetsmith-compendium-editor-title'), line: top('.sheetsmith-compendium-editor-book-line', '.sheetsmith-compendium-editor-books-body > .sheetsmith-compendium-editor-note') };
	})()`);

/** Each kind and each book that a row of the page of all books names is on one line where its cell has room for one, and none is wider than its cell. */
async function expectItems(ctx, where) {
	ctx.expect(
		await ctx.evaluate(`${found('.sheetsmith-compendium-editor-item')}.filter((el) => {
			const cell = el.closest('td');
			const { paddingLeft, paddingRight } = getComputedStyle(cell);
			const room = cell.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
			const { height, right } = el.getBoundingClientRect();
			el.style.cssText = 'max-width: none; white-space: nowrap';
			const whole = el.getBoundingClientRect();
			el.style.cssText = '';
			return right > cell.getBoundingClientRect().right + 1 || (height > whole.height + 1 && whole.width <= room);
		}).map((el) => el.textContent)`),
		[],
		`nothing that a row names is broken where it fits on ${where}`,
	);
}

/**
 * How each row of the table that is open is drawn, by its name: the lowest ratio of what
 * is quiet in it, whether its name and what marks it are in the color they are to be in,
 * how many lines its name takes, and how far under the first line of the name that of
 * each cell is. The name of an entry that a book shows as replaced is as quiet as its cells.
 */
const rowsDrawn = (ctx) =>
	ctx.evaluate(`(() => {
		${PAGE_HELPERS}
		const said = (el) => {
			const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (at) => (at.data.trim() !== '' && at.parentElement.offsetParent !== null ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP));
			const found = [];
			while (texts.nextNode()) found.push(texts.currentNode);
			return found;
		};
		// Where the first line stands, by a mark with no size put on it.
		const line = (el) => {
			const [first] = said(el);
			const mark = document.createElement('span');
			mark.style.cssText = 'display: inline-block; width: 0; height: 0';
			first.parentNode.insertBefore(mark, first);
			const { bottom } = mark.getBoundingClientRect();
			mark.remove();
			return bottom;
		};
		return Object.fromEntries(${found('.sheetsmith-compendium-editor-table tbody tr')}.filter((row) => row.offsetParent !== null).map((row) => {
			const name = row.querySelector('.sheetsmith-compendium-editor-entry');
			const cells = [...row.querySelectorAll('td')].filter((el) => el.offsetParent !== null && said(el).length > 0);
			const replaced = row.querySelector('.sheetsmith-compendium-editor-replaced');
			const details = [...row.querySelectorAll('.sheetsmith-compendium-editor-row-detail')];
			const ratios = [...cells, ...details, ...(replaced === null ? [] : [replaced])].flatMap(said).map(({ parentElement: el }) => contrastRatio(inkOf(el), groundOf(el)));
			const normal = colourIn(name, 'var(--text-normal)');
			const muted = colourIn(name, 'var(--text-muted)');
			const marked = [...row.querySelectorAll('.sheetsmith-compendium-editor-mark')];
			return [name.textContent, {
				lowest: ratios.includes(null) ? null : Math.min(...ratios),
				right: [...(replaced === null ? [name] : []), ...marked].every((el) => sameColour(inkOf(el), normal)) && (replaced === null || [...replaced.children].every((el) => sameColour(inkOf(el), muted))),
				lines: Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight)),
				off: cells.map((el) => Math.round((line(el) - line(name)) * 100) / 100),
			}];
		}));
	})()`);

/** What is quiet in the table that is open can be read, its names are in their color, and on a wide one each first line is level with its name. */
async function expectDrawn(ctx, where, { level = true } = {}) {
	const rows = await rowsDrawn(ctx);
	const drawn = Object.values(rows);
	const lowest = Math.min(...drawn.map((row) => row.lowest ?? 0));
	const off = Math.max(...drawn.flatMap((row) => row.off.map(Math.abs)));
	ctx.log(`${where}: ${drawn.length} rows, cells at least ${lowest.toFixed(2)}:1${level ? `, first lines at most ${off}px off` : ''}`);
	ctx.expect(drawn.length > 0, true, `${where} has rows`);
	ctx.expect(lowest >= MIN_RATIO, true, `the cells of ${where} read at least ${MIN_RATIO}:1, and the lowest ${lowest.toFixed(2)}:1`);
	ctx.expect(Object.entries(rows).filter(([, row]) => !row.right).map(([name]) => name), [], `the names of ${where} are in the normal color, but for a replaced one's, which is muted with what it says`);
	if (level) ctx.expect(Object.entries(rows).filter(([, row]) => row.off.some((by) => Math.abs(by) > 1)), [], `each cell of ${where} starts on the line of its name`);
	return rows;
}

/** What can be done with the open book is on the line of its name, where it is the menu alone. */
const menuBeside = (ctx) =>
	ctx.evaluate(`((title, more) => more.top < title.bottom && more.left >= title.right)(...[${found(`${ENTRIES} .sheetsmith-compendium-editor-over-text`)}[0], ${keyed('book-more')}].map((el) => el.getBoundingClientRect()))`);

/** Hold the app's next write of a new file, until what this answers is run. The write and what follows it are the app's own. */
async function heldCreate(ctx) {
	const HELD = 'window.__sheetsmithVaultCheckCreate';
	await ctx.evaluate(`(() => {
		const { vault } = app;
		const { create } = vault;
		const held = (${HELD} = { asked: false });
		const gate = new Promise((resolve) => (held.go = resolve));
		held.back = () => delete vault.create;
		vault.create = async (...args) => {
			held.asked = true;
			await gate;
			return create.apply(vault, args);
		};
		return true;
	})()`);
	return {
		asked: () => ctx.evaluate(`${HELD}?.asked === true`),
		go: () => ctx.evaluate(`(() => { ${HELD}?.back(); ${HELD}?.go(); delete ${HELD}; return true; })()`),
	};
}

/** Show a book from the page of all of them, which is where most of the twelve are. */
async function openFromAll(ctx, id, name, by) {
	await openBooksPage(ctx, by);
	await by(ctx, pageKeyed(`book ${id}`), `the row of ${name}`);
	await tableOpened(ctx, name);
}

/** Answer the question about allowing editing. */
const ALLOW = "[...document.querySelectorAll('.modal button')].find((el) => el.textContent === 'Allow editing')";

/** How long nothing may move once the window has another size. Longer than after a press: the app hears of it a moment later. */
const RESIZED_MS = 400;

/**
 * Run `each` with the editor's tab `width` wide and its left side `height` high, in
 * a window emulated for that, and give the app its own back. The editor has to be open.
 * With no games there is no left side, and the whole of the tab is as high.
 * The tab is that wide or less than a pixel wider, never a part of a pixel under it: the
 * layout is by the real width, and 719.6 is a narrow tab that rounds to a wide one.
 */
async function inTab(ctx, { width = 1000, height = 618 }, each) {
	const wanted = { width: width + 400, height: height + 150 };
	const asked = (at) => at.width >= width && at.width < width + 1 && Math.round(at.height) === height;
	let has = null;
	try {
		for (let pass = 0; pass < 5; pass++) {
			await ctx.send('Emulation.setDeviceMetricsOverride', { ...wanted, deviceScaleFactor: 0, mobile: false });
			await atRest(ctx, EDITOR, 'The editor at its new size', { still: RESIZED_MS });
			has = await ctx.evaluate(`({ width: ${one('.sheetsmith-compendium-editor')}.getBoundingClientRect().width, height: ((side) => side.getClientRects().length > 0 ? side : ${one('.sheetsmith-compendium-editor')})(${one(SIDE)}).getBoundingClientRect().height })`);
			if (asked(has)) break;
			wanted.width += Math.ceil(width - has.width);
			wanted.height += height - Math.round(has.height);
		}
		ctx.log(`the tab is ${has.width}px wide, and its left side ${has.height}px high`);
		ctx.expect(asked(has), true, `the tab is at least ${width}px wide and under ${width + 1}, and its left side ${height} high: it has ${has.width} and ${has.height}`);
		await each();
	} finally {
		await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
		await wait(500);
	}
}

/* --- The pictures ----------------------------------------------------------------- */

/**
 * Each picture that is asked for of a screen, the way to it, and the main button there:
 * none over a book that is read-only. Beside the left side is a kind's table on a desktop.
 */
const SCREENS = [
	['left-side', toKinds, /^New spell$/],
	['all-books', openBooksPage, /^Import a book$/],
	['book', (ctx, by) => openBook(ctx, 'core-rules', 'Core rules', by)],
	['editable-book', (ctx, by) => openBook(ctx, 'bell-songs', 'Bell songs', by), /^New spell$/],
	['empty-book', (ctx, by) => openBook(ctx, 'empty-shelf', 'Empty shelf', by)],
	['imported-book', (ctx, by) => openFromAll(ctx, 'gull-spells', 'Gull spells', by)],
	['all-replaced', (ctx, by) => openFromAll(ctx, 'old-spells', 'Old spells', by)],
];

const inThemes = (ctx, name, what, combos) => withThemeMatrix(ctx, async (combo) => ctx.log(`shot: ${await ctx.shotOf(what, shotName(name, combo))}`), { combos });

/** The **Editing** column with its heading, and a read-only and an allowed book in it, as one thing to photograph. */
const EDITING_COLUMN = `(() => {
	const cells = [${one('.sheetsmith-compendium-editor-all-books thead th:last-child')}, ...['almanac', 'bell-songs'].map((id) => ${one('.sheetsmith-compendium-editor-page')}.querySelector('[data-key="book ' + id + '"]').closest('tr').lastElementChild)].map((el) => el.getBoundingClientRect());
	const x = Math.min(...cells.map((box) => box.x));
	const y = Math.min(...cells.map((box) => box.y));
	const right = Math.max(...cells.map((box) => box.right));
	const bottom = Math.max(...cells.map((box) => box.bottom));
	return { getBoundingClientRect: () => ({ x, y, right, bottom }) };
})()`;

/* --- The measures ----------------------------------------------------------------- */

/** What the owner's two pictures have, in pixels, on a desktop in the default theme, and how far off it may be. */
const MEASURES = { titleToLine: [27, 2], lineToTabs: [39, 2], searchToHeads: [37, 2], tabLeft: [11, 1.5], tabRight: [11, 1.5] };

/** Hold each number of `has` to the measure of its name. */
function expectMeasures(ctx, has, where) {
	ctx.log(`${where}: ${JSON.stringify(has)}`);
	for (const [what, at] of Object.entries(has)) {
		const [wanted, by] = MEASURES[what];
		ctx.expect(at !== null && Math.abs(at - wanted) <= by, true, `${what} on ${where} is ${wanted}px within ${by}, and is ${at}px`);
	}
}

/** Page code: the middle of a text, by its own box and not its element's, and a number to a tenth. */
const MIDDLE = `
	const textBox = (el) => { const range = document.createRange(); range.selectNodeContents(el); return range.getBoundingClientRect(); };
	const middle = (el) => ((box) => (box.top + box.bottom) / 2)(textBox(el));
	const tenth = (at) => Math.round(at * 10) / 10;
	const seen = (selector) => [...${EDITOR}.querySelectorAll(selector)].find((el) => el.offsetParent !== null);
`;

/** How far the parts over a table are from each other. A kind's table has no line under its name and no tabs. */
const overTable = (ctx) =>
	ctx.evaluate(`(() => {
		${MIDDLE}
		const title = seen('.sheetsmith-compendium-editor-title');
		const line = seen('.sheetsmith-compendium-editor-book-line');
		const tab = seen('.sheetsmith-compendium-editor-tab');
		const box = tab.getBoundingClientRect();
		const search = seen('.sheetsmith-compendium-editor-search input').getBoundingClientRect();
		return {
			titleToLine: tenth(middle(line) - middle(title)),
			lineToTabs: tenth(middle(tab.firstElementChild) - middle(line)),
			tabLeft: tenth(textBox(tab.firstElementChild).left - box.left),
			tabRight: tenth(box.right - textBox(tab.lastElementChild).right),
			searchToHeads: tenth(middle(seen('.sheetsmith-compendium-editor-table thead button span')) - (search.top + search.bottom) / 2),
		};
	})()`);

/** The height of each row whose name is on one line with nothing under it, once each. */
const oneLineRows = (ctx) =>
	ctx.evaluate(`[...new Set(${found('.sheetsmith-compendium-editor-table tbody tr')}.filter((row) => row.offsetParent !== null).filter((row) => {
		const name = row.querySelector('.sheetsmith-compendium-editor-entry');
		const lines = (el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
		return lines(name) === 1 && row.querySelector('.sheetsmith-compendium-editor-under').getBoundingClientRect().height === 0 && [...row.querySelectorAll('td')].every((el) => {
			const range = document.createRange();
			range.selectNodeContents(el);
			return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size <= 1;
		});
	}).map((row) => Math.round(row.getBoundingClientRect().height * 10) / 10))]`);

/** Where the line under the search row, and the first row, are. The line's color is what of it can be seen. */
const searchLine = (ctx) =>
	ctx.evaluate(`(() => {
		const row = ${found('.sheetsmith-compendium-editor-search')}.find((el) => el.offsetParent !== null);
		const scroller = ${one(ENTRIES)};
		const { borderBottomColor, borderBottomWidth, backgroundColor } = getComputedStyle(row);
		return {
			seen: !['rgba(0, 0, 0, 0)', backgroundColor].includes(borderBottomColor),
			wide: borderBottomWidth,
			high: row.getBoundingClientRect().height,
			first: Math.round(scroller.querySelector('tbody tr').getBoundingClientRect().top + scroller.scrollTop),
		};
	})()`);

/* --- The filters over a table ------------------------------------------------------ */

/** The filters of the table that is open, which are in sight, and the same with **More** after them. */
const FILTER = '[data-key^="filter "]';
const FILTERS = `${found(`${ENTRIES} ${FILTER}`)}.filter((el) => el.offsetParent !== null)`;
const FILTERS_AND_MORE = `[...${FILTERS}, ${MORE}].filter((el) => el !== undefined)`;
const filterList = (key) => `document.getElementById(${filterButton(key)}?.getAttribute('aria-controls'))`;

/** What **More** says, or null where there is none. */
const moreSays = (ctx) => ctx.evaluate(`${MORE}?.textContent ?? null`);

/** Open **More**, with the panel under its button and inside the tab. */
async function openMore(ctx, by) {
	await by(ctx, MORE, 'More');
	await until(() => ctx.evaluate(`${MORE_PANEL} !== undefined`), OPEN_BOUND_MS, 'The panel of More did not open.');
	await expectMoreLies(ctx, 'as it opens');
}

/** Close **More** by its key, with its lists closed already. */
async function closeMore(ctx) {
	await press(ctx, 'Escape');
	await focused(ctx, MORE, 'More');
	ctx.expect(await ctx.evaluate(`${MORE_PANEL} === undefined`), true, 'the panel of More is closed');
}

/** The open panel is under **More** and ends inside the tab. */
async function expectMoreLies(ctx, where) {
	const has = await ctx.evaluate(`(() => {
		const [panel, more, room] = [${MORE_PANEL}, ${MORE}, ${one(ENTRIES)}].map((el) => el.getBoundingClientRect());
		return { under: panel.top - more.bottom, meets: panel.left < more.right && panel.right > more.left, below: room.bottom - panel.bottom, right: room.right - panel.right, left: panel.left - room.left, high: panel.height };
	})()`);
	ctx.log(`the panel of More ${where}: ${JSON.stringify(has)}`);
	ctx.expect([has.under >= -1 && has.under <= 5, has.meets, has.below >= -1, has.right >= -1, has.left >= -1], [true, true, true, true, true], `the panel is under More and inside the tab ${where}`);
}

/** Tick values of a filter, in the list its button opens, which stays open. One behind **More** is found there. */
async function tickIn(ctx, key, values, by) {
	await toFilter(ctx, key, by);
	await by(ctx, filterButton(key), `the filter ${key}`);
	await until(() => ctx.evaluate(`${filterList(key)}?.offsetParent != null`), OPEN_BOUND_MS, `The list of ${key} did not open.`);
	for (const value of values) {
		const box = `[...${filterList(key)}.querySelectorAll('label')].find((el) => el.textContent === ${JSON.stringify(value)})`;
		await by(ctx, box, `${value} of ${key}`);
		await until(() => ctx.evaluate(`${box}.querySelector('input').checked`), OPEN_BOUND_MS, `${value} of ${key} was not ticked.`);
	}
}

/** Close that list by its key, before the next one: it may lie over that one's button. */
async function closeList(ctx, key) {
	await press(ctx, 'Escape');
	await focused(ctx, filterButton(key), `the filter ${key}`);
}

/**
 * What stays over the table at a scroll, how high that is and what it leaves of the tab,
 * in pixels and in rows. What is not in sight is null here, and nothing throws for it.
 */
const overRows = (ctx) =>
	ctx.evaluate(`(() => {
		const whole = (at) => (at === undefined ? null : Math.round(at * 10) / 10);
		const boxOf = (el) => el?.getBoundingClientRect();
		const shown = (all) => all.filter((el) => el.offsetParent !== null);
		const linesOf = (all) => {
			let lines = 0;
			let foot = -Infinity;
			for (const { top, bottom } of all.map(boxOf).sort((a, b) => a.top - b.top)) {
				if (top >= foot) lines++;
				foot = top >= foot ? bottom : Math.max(foot, bottom);
			}
			return lines;
		};
		const scroller = ${one(ENTRIES)};
		const box = boxOf(scroller);
		const search = boxOf(shown(${found('.sheetsmith-compendium-editor-search')})[0]);
		const filters = boxOf(shown(${found('.sheetsmith-compendium-editor-filters')})[0]);
		const input = boxOf(${keyed('search')});
		const buttons = ${FILTERS_AND_MORE};
		const sort = boxOf(${keyed('menu sort')});
		const table = boxOf(shown([...(scroller?.querySelectorAll('table') ?? [])])[0]);
		const rows = shown([...(scroller?.querySelectorAll('tbody tr') ?? [])]).map(boxOf);
		const foot = Math.max(search?.bottom ?? 0, filters?.bottom ?? 0);
		const stays = search === undefined ? undefined : foot - search.top;
		const rowHigh = rows.length === 0 ? undefined : rows.reduce((sum, row) => sum + row.height, 0) / rows.length;
		const fit = (room) => (room === undefined || !rowHigh ? null : Math.floor(room / rowHigh));
		const leaves = stays === undefined || box === undefined ? undefined : box.height - stays;
		return {
			// As the layout has it, which is by the real width: see inTab.
			tab: boxOf(${one('.sheetsmith-compendium-editor')})?.width ?? null,
			filtersShown: filters !== undefined,
			table: whole(table?.width),
			high: whole(box?.height),
			buttonLines: linesOf(buttons),
			// Sort by is after the last button, on its line or on one of its own.
			sortBy: sort === undefined ? 'not there' : buttons.some((el) => boxOf(el).top < sort.bottom && boxOf(el).bottom > sort.top) ? 'on the line of a button' : 'on a line of its own',
			stays: whole(stays),
			leaves: whole(leaves),
			percent: whole(stays === undefined ? undefined : (stays / box.height) * 100),
			rowHigh: whole(rowHigh),
			rowHeights: rows.map((row) => whole(row.height)),
			// Under what stays, once the head is scrolled away; and as it opens, with all of that over it.
			rowsFit: fit(leaves),
			rowsFitAsOpened: fit(rows.length === 0 ? undefined : box.bottom - rows[0].top),
			rowsSeen: rows.filter((row) => row.top >= foot - 1 && row.bottom <= box.bottom + 1).length,
			scrolled: scroller?.scrollTop ?? null,
			search: whole(input?.width),
			beside: input === undefined ? 0 : buttons.filter((el) => boxOf(el).top < input.bottom).length,
			past: table === undefined ? [] : buttons.filter((el) => boxOf(el).right > table.right + 1).map((el) => el.textContent),
			words: buttons.map((el) => el.textContent),
		};
	})()`);

/** Two values of each field's filter over Relics, and a book, which leave two of its five. */
const RELIC_TICKS = { rank: ['2', '3'], slot: ['Hand', 'Neck'], weight: ['1', '4'], attuned: ['no', 'yes'], origin: ['A wreck', 'The old harbor'], charges: ['3', '5'], tags: ['Brass', 'Salt'], '/book': ['Core rules'] };

/** The filters of the table that is open, each with its words. */
const wordsOf = (ctx) => ctx.evaluate(`Object.fromEntries(${FILTERS}.map((el) => [el.dataset.key.slice(7), el.textContent]))`);

/**
 * The words of each filter in sight and of **More**, in the order they lie on the page: by
 * line, and then from the left. **An array, since what the page answers comes back with
 * the keys of an object in alphabetical order** (`expectation.mjs`), and `wordsOf` cannot tell.
 */
const wordsInOrder = (ctx) =>
	ctx.evaluate(`${FILTERS_AND_MORE}
		.map((el) => ({ words: el.textContent, box: el.getBoundingClientRect() }))
		.sort(({ box: a }, { box: b }) => (a.bottom <= b.top ? -1 : b.bottom <= a.top ? 1 : a.left - b.left)).map(({ words }) => words)`);

/** All that a filter is set to: its name where its words only count them, as in the row and while its list is open, or else its words. */
const saidOf = (ctx, key) => ctx.evaluate(`((el) => el.getAttribute('aria-label') ?? el.textContent)(${filterButton(key)})`);

/**
 * How an open list lies on its button on a wide tab, in pixels, with where a box of it is
 * on the screen and what is wrong with the buttons around it.
 */
const listDrawn = (ctx, key, value) =>
	ctx.evaluate(`(() => {
		const boxOf = (el) => el.getBoundingClientRect();
		const [list, button, scroller] = [${filterList(key)}, ${filterButton(key)}, ${one(ENTRIES)}];
		const box = boxOf([...list.querySelectorAll('label')].find((el) => el.textContent === ${JSON.stringify(value)}).querySelector('input'));
		const all = [...${FILTERS_AND_MORE}, ${keyed('menu sort')}].filter((el) => el !== undefined);
		const over = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
		return {
			list: [boxOf(list).left - boxOf(button).left, boxOf(list).top - boxOf(button).bottom],
			// Where it ends, from the right edge that it may not pass.
			ends: boxOf(list).right - boxOf(list.closest('.sheetsmith-compendium-editor-listing')).right,
			box: [box.left, box.top],
			buttons: all.map((el) => [boxOf(el).left, boxOf(el).top, boxOf(el).width]),
			search: ((at) => [at.left, at.top, at.width])(boxOf(${keyed('search')})),
			overlaps: all.filter((el, at) => all.slice(at + 1).some((other) => over(boxOf(el), boxOf(other)))).map((el) => el.dataset.key),
			past: [...all, list].filter((el) => boxOf(el).left < boxOf(scroller).left || boxOf(el).right > boxOf(scroller).left + scroller.clientWidth + 0.5).length,
			cut: all.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map((el) => el.dataset.key),
			sideways: scroller.scrollWidth > scroller.clientWidth,
			scrolled: scroller.scrollTop,
			words: button.textContent,
		};
	})()`);

/** Whether every one of these pairs of numbers is within a pixel of the other. */
const same = (one, other) => one.length === other.length && one.every((at, index) => Math.abs(at - other[index]) <= 1);

/**
 * Tick values one by one with `by`, and hold each to leaving the list on its button, the
 * box that was ticked where it was, and every button where it was. The list is open before.
 */
async function tickHeld(ctx, key, values, by, where) {
	const first = await listDrawn(ctx, key, values[0]);
	for (const value of values) {
		const before = await listDrawn(ctx, key, value);
		const box = `[...${filterList(key)}.querySelectorAll('label')].find((el) => el.textContent === ${JSON.stringify(value)})`;
		await by(ctx, box, `${value} of ${key}`);
		await until(() => ctx.evaluate(`${box}.querySelector('input').checked`), OPEN_BOUND_MS, `${value} of ${key} was not ticked.`);
		const has = await listDrawn(ctx, key, value);
		ctx.log(`${value} of ${key} ticked ${where}: ${JSON.stringify(has)}`);
		ctx.expect([Math.abs(has.list[0]) <= 1 || (has.list[0] < 0 && Math.abs(has.ends) <= 1), has.list[1] >= -1 && has.list[1] <= 5], [true, true], `the list is under its own button after ${value} ${where}`);
		ctx.expect(same(has.box, before.box), true, `the box of ${value} does not move as it is ticked ${where}`);
		ctx.expect([same(has.buttons.flat(), first.buttons.flat()), same(has.search, first.search)], [true, true], `no button moves or grows at ${value} ${where}, and nor does the search`);
		ctx.expect([has.overlaps, has.past, has.cut, has.sideways], [[], 0, [], false], `no button is over another, past the edge or cut off after ${value} ${where}`);
	}
}

/**
 * Open a table, and answer the least width of the tab at which all of its filters are
 * beside the search. Sought and not reckoned, since **Sort by** is among them until the
 * table has a heading for every column, and may be what does not fit.
 */
async function justFits(ctx, open, where) {
	let [under, beside] = [720, 1400];
	await inTab(ctx, { width: beside }, async () => {
		await open();
		const fits = async (at) => {
			const has = await filterRow(ctx);
			expectRow(ctx, has, `${where} on a tab of ${at}px`);
			return has.beside === has.parts;
		};
		ctx.expect(await fits(beside), true, `all of them are beside the search on a tab of ${beside}px ${where}`);
		while (beside - under > 1) {
			const at = Math.floor((under + beside) / 2);
			await tabTo(ctx, at);
			if (await fits(at)) beside = at;
			else under = at;
		}
	});
	ctx.log(`the filters are beside the search from ${beside}px ${where}`);
	return beside;
}

/**
 * Where the filters lie beside the search on a wide tab, in pixels, and how wide the
 * table has to be for all of them to fit beside a search of 200.
 */
const filterRow = (ctx) =>
	ctx.evaluate(`(() => {
		const shown = (el) => el != null && el.offsetParent !== null;
		const listing = ${found('.sheetsmith-compendium-editor-listing')}.find(shown);
		const search = ${found('.sheetsmith-compendium-editor-search')}.find(shown).getBoundingClientRect();
		const row = ${found('.sheetsmith-compendium-editor-filters')}.find(shown);
		const scroller = ${one(ENTRIES)}.getBoundingClientRect();
		// Without the panel of **More**, which lies over the table.
		const parts = [...row.children].filter((el) => shown(el) && getComputedStyle(el).position !== 'absolute').map((el) => el.getBoundingClientRect());
		const gap = (el) => parseFloat(getComputedStyle(el).columnGap) || 0;
		const table = listing.querySelector('table').getBoundingClientRect();
		const box = row.getBoundingClientRect();
		return {
			table: table.width,
			needs: 200 + gap(listing) + parts.reduce((sum, part) => sum + part.width, 0) + gap(row) * (parts.length - 1),
			search: search.width,
			beside: parts.filter((part) => part.top < search.bottom - 1).length,
			parts: parts.length,
			// How far the last of them ends from the table's edge, where they are on one line.
			short: Math.max(...parts.map((part) => part.right)) - table.right,
			// From the top of what scrolls, and whether the buttons are whole in it.
			top: search.top - scroller.top,
			inView: Math.min(...parts.map((part) => part.top)) >= scroller.top - 1 && Math.max(...parts.map((part) => part.bottom)) <= scroller.bottom + 1,
			under: box.top - search.bottom,
		};
	})()`);

/** The search has 200px beside all of the filters, which end where the table does, or a line of its own. */
function expectRow(ctx, has, where) {
	ctx.log(`the filters ${where}: ${JSON.stringify(has)}`);
	ctx.expect(
		has.beside === 0 ? Math.abs(has.search - has.table) <= 1 : has.beside === has.parts && has.search >= 199.5 && Math.abs(has.short) <= 1,
		true,
		`the search has its line alone, or at least 200px beside all of them, ${where}`,
	);
}

/** Each value in a column of the table that is open, with the name of its row and whether it is cut. */
const cellsOf = (ctx) =>
	ctx.evaluate(`${found(`${ENTRIES} tbody td`)}.filter((el) => el.offsetParent !== null && el.textContent !== '').map((el) => ({
		name: el.closest('tr').querySelector('.sheetsmith-compendium-editor-entry').textContent,
		value: el.textContent,
		cut: el.scrollWidth > el.clientWidth,
	}))`);

/** What a value says with the mouse on it, by its row's name. */
async function hoverSays(ctx, { name, value }) {
	const cell = `[...${entryRow(name)}.closest('tr').querySelectorAll('td')].find((el) => el.textContent === ${JSON.stringify(value)})`;
	await hoverAt(ctx, cell, `"${value}" of ${name}`);
	await wait(150);
	return ctx.evaluate(`${cell}.getAttribute('title')`);
}

/** Rest the mouse on a value: one that is cut then says all of itself, and one that fits says nothing. */
async function expectRead(ctx, { name, value, cut }) {
	const title = await hoverSays(ctx, { name, value });
	ctx.log(`"${value}" of ${name} is ${cut ? 'cut' : 'whole'}, and with the mouse on it says ${JSON.stringify(title)}`);
	ctx.expect(title, cut ? value : null, `"${value}" ${cut ? 'is cut, and the mouse on it shows all of it' : 'fits, and the mouse on it shows nothing'}`);
}

/** Rest the mouse on one cell of every value that is cut, and answer what each then says. All of them are logged before anything is asked. */
async function expectCutRead(ctx, where) {
	const cut = [...new Map((await cellsOf(ctx)).filter((cell) => cell.cut).map((cell) => [cell.value, cell])).values()];
	const said = [];
	for (const { name, value } of cut) {
		said.push({ value, of: name, says: await hoverSays(ctx, { name, value }) });
	}
	ctx.log(`the ${cut.length} values that are still cut ${where}, and what each says with the mouse on it: ${JSON.stringify(said)}`);
	ctx.expect(said.filter(({ value, says }) => says !== value), [], `every value that is cut ${where} is shown whole by the mouse`);
}

/* --- The look of the buttons over a table -------------------------------------------- */

/** The main buttons that are in sight in the tab, by their words. */
const mainsIn = (ctx) => ctx.evaluate(`${found('.mod-cta')}.filter((el) => el.offsetParent !== null && el.getBoundingClientRect().height > 0).map((el) => el.textContent)`);

/** One main button at the most is in sight, and it is this one. */
const expectMain = async (ctx, words, where) => ctx.expect(await mainsIn(ctx), words, `${words.length === 0 ? 'no main button is' : 'one main button is'} in sight ${where}`);

/** The same for one of `SCREENS`, whose main button goes by `main`. */
async function expectScreenMain(ctx, main, where) {
	const words = await mainsIn(ctx);
	ctx.log(`the main buttons in sight, ${where}: ${JSON.stringify(words)}`);
	ctx.expect([words.length, words.every((name) => main?.test(name))], [main === null ? 0 : 1, true], main === null ? `no main button is in sight, ${where}` : `one main button is in sight, ${where}`);
}

/** How each filter that is in sight is drawn, **More** and **Filter** among them, and **Edit fields** where it is there. */
const looksOf = (ctx) =>
	ctx.evaluate(`(() => {
		${PAGE_HELPERS}
		const lookOf = (button) => {
			// Where its list opens in place its card has the edge, and the button none.
			const card = button.closest('.sheetsmith-compendium-editor-filter');
			const isCard = card !== null && getComputedStyle(button).borderTopWidth === '0px';
			const [el, other] = isCard ? [card, button] : [button, card];
			const style = { ...Object.fromEntries(['borderTopColor', 'borderTopWidth', 'borderTopStyle', 'boxShadow'].map((name) => [name, getComputedStyle(el)[name]])), ...Object.fromEntries(['backgroundColor', 'outlineStyle', 'outlineWidth', 'outlineOffset', 'outlineColor'].map((name) => [name, getComputedStyle(button)[name]])) };
			const edge = readColour(style.borderTopColor);
			const is = (value) => sameColour(edge, colourIn(el, value));
			return {
				words: button.textContent,
				isCard,
				// Another edge or shadow than that one, on the other of the two.
				twice: other !== null && (getComputedStyle(other).borderTopWidth !== '0px' || getComputedStyle(other).boxShadow !== 'none'),
				fill: style.backgroundColor,
				clear: readColour(style.backgroundColor)?.[3] === 0,
				tinted: sameColour(readColour(style.backgroundColor), colourIn(el, 'color-mix(in srgb, var(--text-normal) 8%, transparent)')),
				shadow: style.boxShadow,
				width: style.borderTopWidth,
				line: style.borderTopStyle,
				color: style.borderTopColor,
				plain: is('var(--background-modifier-border)'),
				accent: is('var(--interactive-accent)'),
				ring: [style.outlineStyle, style.outlineWidth, style.outlineOffset].join(' '),
				ringAccent: sameColour(readColour(style.outlineColor), colourIn(el, 'var(--interactive-accent)')),
				ground: groundOf(button),
			};
		};
		const shown = (el) => el != null && el.offsetParent !== null;
		const [edit, main] = [${keyed('edit-fields')}, ${keyed('new')}].map((el) => (shown(el) ? lookOf(el) : null));
		const filters = [...new Set([...${FILTERS_AND_MORE}, ${keyed('filter')}])].filter(shown).map(lookOf);
		// How far each is from the main button's fill, by the level that differs most, and from the first of them that has none.
		const page = filters.find(({ clear }) => clear)?.ground ?? null;
		const ratio = (one, other) => (one == null || other == null ? null : Math.round(contrastRatio(one, other) * 100) / 100);
		const far = (one, other) => (one == null || other == null ? null : Math.round(Math.max(...[0, 1, 2].map((at) => Math.abs(one[at] - other[at])))));
		return { filters: filters.map((look) => ({ ...look, fromMain: far(look.ground, main?.ground), fromPage: ratio(look.ground, page) })), edit, main };
	})()`);

/**
 * **Every filter is an outline**: no fill, no shadow and an edge of 1px in the theme's
 * color for one, or in the accent where it is set. `set` has the words of those. **Edit
 * fields**, where it is there, is filled or shaded, so the two are told apart. What each
 * lies on has to be read for that, so one that could not be is said and fails.
 */
async function expectOutlines(ctx, where, set = []) {
	const { filters, edit } = await looksOf(ctx);
	ctx.log(`the filters ${where}: ${JSON.stringify(filters.map(({ words, fill, shadow, width, line, color }) => ({ words, fill, shadow, edge: `${width} ${line} ${color}` })))}`);
	if (edit !== null) ctx.log(`Edit fields ${where}: ${JSON.stringify({ fill: edit.fill, shadow: edit.shadow, ground: edit.ground })}`);
	ctx.expect([...filters, edit].filter((look) => look !== null && look.ground === null).map(({ words }) => words), [], `the color under each could be read ${where}`);
	ctx.expect(filters.length > 0, true, `there are filters in sight ${where}`);
	ctx.expect(filters.filter(({ clear, twice, shadow, width, line }) => !clear || twice || shadow !== 'none' || width !== '1px' || line !== 'solid').map(({ words }) => words), [], `each has no fill, no shadow and one edge of 1px ${where}`);
	ctx.expect(filters.filter(({ accent }) => accent).map(({ words }) => words), set, `the accent edge is on what is set and on nothing else ${where}`);
	ctx.expect(filters.filter(({ words, plain }) => !set.includes(words) && !plain).map(({ words }) => words), [], `the others have the theme's color for an edge ${where}`);
	const apart = filters.every(({ ground }) => ground.some((at, index) => Math.abs(at - (edit?.ground[index] ?? at)) >= 1));
	if (edit !== null) ctx.expect([edit.clear, apart || edit.shadow !== 'none'], [false, true], `Edit fields is filled, and not as a filter is ${where}`);
}

/**
 * How far a filter's color under the mouse has to be from the main button's, by the red,
 * green or blue that differs most, of 255. Not by contrast: ITS Theme's dark main button is
 * a red about as dark as the page, and the theme's own hover color there is the same red.
 */
const FROM_MAIN = 40;

/** The mouse on a filter: the light tint alone, not the main button's color, with its edge as it was and the others with nothing. */
async function expectHovered(ctx, key, where, isSet) {
	await hoverAt(ctx, filterButton(key), `the filter ${key}`);
	await atRest(ctx, filterButton(key), 'The filter');
	const { filters } = await looksOf(ctx);
	const [on, ...rest] = filters;
	ctx.log(`with the mouse on ${on.words} ${where}: ${JSON.stringify(on)}`);
	ctx.expect([on.clear, on.tinted, on.shadow, on.accent, on.plain], [false, true, 'none', isSet, !isSet], `the mouse gives it a light tint, over an edge that is ${isSet ? 'set' : 'not set'} ${where}`);
	ctx.expect(rest.filter(({ clear }) => !clear).map(({ words }) => words), [], `and gives the others nothing ${where}`);
	ctx.expect([on.fromPage !== null && on.fromPage >= 1.1, on.fromMain !== null && on.fromMain >= FROM_MAIN], [true, true], `it can be told from the page (${on.fromPage}:1) and from the main button (by ${on.fromMain} of 255) ${where}`);
}

/** Take the focus off everything, so that no ring is in a picture. */
const unfocused = (ctx) => ctx.evaluate(`(() => { document.activeElement?.blur(); return true; })()`);

/** How far round a filter its picture goes, in pixels, and how far from it the middle of its ring is. */
const ROUND = 12;
const RING = 2;
/** The same for a filter that is the top of a card, whose ring is inside it. */
const RING_IN_CARD = -2;

/**
 * **The ring is whole round a filter**, by its pixels in a picture of it: one color on all
 * four sides, which is not the page's. And nothing shows in the gap before the first one,
 * where rows go behind it. Compared with each other, since a screen has colors of its own.
 */
async function expectRingWhole(ctx, key, name, where, ring = RING) {
	const { width, height } = await ctx.evaluate(`((box) => ({ width: box.width, height: box.height }))(${filterButton(key)}.getBoundingClientRect())`);
	const file = await ctx.shotOf(filterButton(key), name, { pad: ROUND, whole: true });
	ctx.log(`shot: ${file}`);
	const image = pixelsOf(readFileSync(file));
	const scale = image.width / (width + 2 * ROUND);
	const at = (x, y) => image.at((ROUND + x) * scale, (ROUND + y) * scale);
	const far = (one, other) => Math.max(...one.map((level, index) => Math.abs(level - other[index])));
	const sides = [at(-ring, height / 2), at(width + ring, height / 2), at(width / 2, -ring), at(width / 2, height + ring)];
	const gap = Array.from({ length: Math.floor(height) + 12 }, (_, y) => at(-5, y - 6));
	ctx.log(`the ring ${where}, left, right, over and under: ${JSON.stringify(sides)}, beside the page's ${JSON.stringify(gap[0])}`);
	ctx.expect([sides.every((side) => far(side, sides[1]) <= 8), sides.every((side) => far(side, gap[0]) > 30)], [true, true], `the ring is whole on all four sides ${where}`);
	ctx.expect(gap.filter((one) => far(one, gap[0]) > 3), [], `and no row shows in the gap beside it ${where}`);
}

/**
 * Where the filters lie over the owner's own table at 1178px in the default theme, in
 * pixels: from the table's right edge to the left one of each, and how wide each is.
 */
const ROW = { 'filter level': [396, 87], 'filter school': [303, 89], 'filter casting': [208, 123.5], 'more-filters': [78.5, 78.5] };
/** The same of what is in sight now, by its key, with the search, and how high each is. */
const rowBoxes = (ctx) =>
	ctx.evaluate(`((right) => Object.fromEntries([${keyed('search')}, ...${FILTERS_AND_MORE}.filter((el) => !${MORE_PANEL}?.contains(el))].map((el) => [el.dataset.key, ((box) => [right - box.left, box.width, box.height])(el.getBoundingClientRect())])))(${found(`${ENTRIES} table`)}.find((el) => el.offsetParent !== null).getBoundingClientRect().right)`);

/** The search and every button of the row lie where they did in `rest`, as wide and as high, to half a pixel. */
async function expectRowKept(ctx, rest, where) {
	const has = await rowBoxes(ctx);
	ctx.log(`the search and the buttons ${where}: ${JSON.stringify(has)}`);
	ctx.expect(Object.keys(has), Object.keys(rest), `the same ones are there ${where}`);
	ctx.expect(Object.entries(has).filter(([key, box]) => box.some((at, index) => Math.abs(at - rest[key][index]) > 0.5)), [], `neither the search nor a button moved or has another size ${where}`);
}

/**
 * Each filter in sight whose list opens in place, from the top: its card, the name in it,
 * the arrow after that, and its values where they are open. In pixels.
 */
const cardsDrawn = (ctx) =>
	ctx.evaluate(`(() => {
		${PAGE_HELPERS}
		const boxOf = (el) => el.getBoundingClientRect();
		const edges = (el) => ['Top', 'Right', 'Bottom', 'Left'].map((side) => parseFloat(getComputedStyle(el)['border' + side + 'Width']));
		return ${FILTERS}.filter((el) => el.closest('.sheetsmith-compendium-editor-more-panel') !== null || ${MORE} === undefined).map((name) => {
			const card = name.closest('.sheetsmith-compendium-editor-filter');
			const list = card.querySelector('.sheetsmith-compendium-editor-options');
			const arrow = name.querySelector('.sheetsmith-compendium-editor-filter-arrow');
			const words = document.createRange();
			words.selectNodeContents(name.querySelector('.sheetsmith-compendium-editor-filter-words'));
			const open = list.offsetParent !== null;
			const last = open ? list : name;
			const [outer, top] = [boxOf(card), boxOf(name)];
			return {
				words: name.textContent,
				open,
				expanded: name.getAttribute('aria-expanded'),
				edge: edges(card),
				within: [...edges(name), ...edges(list)],
				accent: sameColour(readColour(getComputedStyle(card).borderTopColor), colourIn(card, 'var(--interactive-accent)')),
				// How far its name is inside its edge, and how far what is last in it.
				inset: [top.left - outer.left, top.top - outer.top, outer.right - top.right, outer.bottom - boxOf(last).bottom],
				between: open ? boxOf(list).top - top.bottom : null,
				top: outer.top,
				bottom: outer.bottom,
				high: outer.height,
				nameHigh: top.height,
				valuesHigh: open ? Math.min(...[...list.querySelectorAll('label')].map((el) => boxOf(el).height)) : null,
				arrow: arrow === null || arrow.getClientRects().length === 0 ? null : {
					hidden: arrow.getAttribute('aria-hidden'),
					wide: boxOf(arrow).width,
					// Down is the glyph as it is, and up is that turned half round.
					points: new DOMMatrix(getComputedStyle(arrow).transform).d < 0 ? 'up' : 'down',
					fromEnd: top.right - boxOf(arrow).right,
					fromWords: boxOf(arrow).left - words.getBoundingClientRect().right,
				},
			};
		}).sort((one, other) => one.top - other.top);
	})()`);

/**
 * **A filter whose list opens in place is one card**: one edge round its name and its
 * values with nothing between them, further from the next card than those are from each
 * other, and an arrow that is down, or up while it is open. `set` has the words of those
 * with the accent, and `open` of the one that is open. `least` is how high a name and a
 * value are at least.
 */
async function expectCards(ctx, where, { open = null, set = [], least = 28 } = {}) {
	const cards = await cardsDrawn(ctx);
	ctx.log(`the cards ${where}: ${JSON.stringify(cards)}`);
	const wrong = (is) => cards.filter((card) => !is(card)).map(({ words }) => words);
	ctx.expect(cards.length > 1, true, `there are cards ${where}`);
	ctx.expect(cards.filter((card) => card.open).map(({ words }) => words), open === null ? [] : [open], `which is open ${where}`);
	ctx.expect(wrong(({ edge, within }) => edge.every((wide) => wide === 1) && within.every((wide) => wide === 0)), [], `each has one edge, and its name and values have none ${where}`);
	ctx.expect(wrong(({ inset }) => inset.every((far) => Math.abs(far - 1) <= 0.1)), [], `its name and values fill it ${where}`);
	ctx.expect(wrong(({ between }) => between === null || Math.abs(between) <= 0.1), [], `nothing is between its name and its values ${where}`);
	const gaps = cards.slice(1).map(({ top }, at) => top - cards[at].bottom);
	ctx.expect(gaps.filter((gap) => Math.abs(gap - 8) > 0.5), [], `each is 8px from the next ${where}`);
	ctx.expect(cards.filter(({ accent }) => accent).map(({ words }) => words), set, `the accent is round what is set alone ${where}`);
	ctx.expect(wrong(({ arrow, expanded }) => arrow?.hidden === 'true' && arrow.wide >= 14 && arrow.points === (expanded === 'true' ? 'up' : 'down')), [], `the arrow is down, or up where the list is open ${where}`);
	ctx.expect(wrong(({ arrow }) => arrow.fromEnd >= 0 && arrow.fromEnd <= 24 && arrow.fromWords >= 4), [], `it is at the end of the name, and no words are under it ${where}`);
	ctx.expect(wrong(({ nameHigh, valuesHigh }) => (least < FINGER ? nameHigh >= least - 0.1 && (valuesHigh === null || valuesHigh >= 24 - 0.1) : px(nameHigh) >= least && (valuesHigh === null || px(valuesHigh) >= least))), [], `each name and each value is high enough to press ${where}`);
	return cards;
}

/** The mouse on the name of an open card tints that row alone, and on one of its values nothing. */
async function expectNameTinted(ctx, key, where) {
	const fills = () => ctx.evaluate(`((name) => [name, name.closest('.sheetsmith-compendium-editor-filter'), ${filterList(key)}].map((el) => getComputedStyle(el).backgroundColor))(${filterButton(key)})`);
	const none = 'rgba(0, 0, 0, 0)';
	await hoverAt(ctx, filterButton(key), `the filter ${key}`);
	await atRest(ctx, filterButton(key), 'The filter');
	const onName = await fills();
	await hoverAt(ctx, `${filterList(key)}.querySelector('label')`, `the first value of ${key}`);
	await atRest(ctx, filterButton(key), 'The filter');
	const onValue = await fills();
	await pointerAway(ctx);
	ctx.log(`the fill of ${key}'s name, card and values with the mouse on its name, and on a value, ${where}: ${JSON.stringify([onName, onValue])}`);
	ctx.expect([onName[0] !== none, onName.slice(1), onValue], [true, [none, none], [none, none, none]], `the mouse tints the name alone, and only when it is on that ${where}`);
}

/** What the button of a filter says, what it is called where that is more, and how high it is. */
const nameOf = (ctx, key) => ctx.evaluate(`((el) => ({ words: el.textContent, called: el.getAttribute('aria-label'), high: el.getBoundingClientRect().height }))(${filterButton(key)})`);

/**
 * With the text of the editor's buttons this many pixels high for as long as `each` takes,
 * by a style of the page's own, as for a reader who set it large.
 */
async function inLargeText(ctx, size, each) {
	await ctx.evaluate(`((el) => { el.id = 'sheetsmith-vault-check-large'; el.textContent = '.sheetsmith-compendium-editor-filters button { font-size: ${size}px !important; }'; document.head.append(el); return true; })(document.createElement('style'))`);
	try {
		await atRest(ctx, one(ENTRIES), 'The table');
		await each();
	} finally {
		await ctx.evaluate(`(() => { document.getElementById('sheetsmith-vault-check-large')?.remove(); return true; })()`);
	}
}

/** The name of a filter is whole in sight on a narrow tab, below the search row that sticks there. */
async function expectNameInSight(ctx, key, where) {
	const [top, bottom, from, to] = await ctx.evaluate(`((name, search, room) => [name.top, name.bottom, search.bottom, room.bottom])(...[${filterButton(key)}, ${keyed('search')}, ${one(ENTRIES)}].map((el) => el.getBoundingClientRect()))`);
	ctx.log(`the name of ${key} is from ${top} to ${bottom}px, and what is in sight from ${from} to ${to}px, ${where}`);
	ctx.expect([top >= from, bottom <= to], [true, true], `the name of ${key} is in sight below the search row ${where}`);
}

/**
 * Turn a value of an open list on or off, and hold it to leaving that
 * box where it was, to half a pixel, and the name to its height. Answers how high that is.
 */
async function expectBoxStays(ctx, key, value, by, where) {
	const label = `[...${filterList(key)}.querySelectorAll('label')].find((el) => el.textContent === ${JSON.stringify(value)})`;
	const drawn = () => ctx.evaluate(`[${label}.getBoundingClientRect().top, ${filterButton(key)}.getBoundingClientRect().height, ${label}.querySelector('input').checked, ${filterButton(key)}.textContent]`);
	// As a press here scrolls to what it is on, which the reader's own does not.
	await ctx.evaluate(`(() => { ${label}.scrollIntoView({ block: 'center' }); return true; })()`);
	await atRest(ctx, one(ENTRIES), 'The table');
	const before = await drawn();
	await by(ctx, label, `${value} of ${key}`);
	await until(async () => (await drawn())[2] !== before[2], OPEN_BOUND_MS, `${value} of ${key} was not turned.`);
	await atRest(ctx, one(ENTRIES), 'The table');
	const after = await drawn();
	ctx.log(`${value} of ${key} turned ${where}, its top, how high the name is, and its words: ${JSON.stringify([before, after])}`);
	ctx.expect(Math.abs(after[0] - before[0]) <= 0.5, true, `the box of ${value} does not move as it is turned ${where}`);
	ctx.expect(Math.abs(after[1] - before[1]) <= 0.1, true, `and the name of ${key} is as high ${where}`);
	return after[1];
}

/** How long the app takes to show a tooltip, and longer. */
const TOOLTIP_MS = 1600;
const TOOLTIPS = `[...document.querySelectorAll('.tooltip')].map((el) => el.textContent)`;

/** Rest the mouse on a filter until the app shows its name, or for long enough that it would have. `says` is null where it shows none. The mouse stays. */
async function expectTooltip(ctx, key, says, where) {
	await pointerAway(ctx);
	await until(async () => (await ctx.evaluate(TOOLTIPS)).length === 0, OPEN_BOUND_MS, 'A tooltip stays with the mouse away.');
	await hoverAt(ctx, filterButton(key), `the filter ${key}`);
	await wait(TOOLTIP_MS);
	const shown = await ctx.evaluate(TOOLTIPS);
	ctx.log(`with the mouse on ${key} ${where}, the app shows ${JSON.stringify(shown)}`);
	ctx.expect(shown, says === null ? [] : [says], says === null ? `${key} has no tooltip ${where}` : `the tooltip of ${key} has all that it is set to ${where}`);
	if (says === null) return;
	await atRest(ctx, "document.querySelector('.tooltip')", 'The tooltip');
	const box = await ctx.evaluate(`((box) => [box.left, box.top, innerWidth - box.right, innerHeight - box.bottom])(document.querySelector('.tooltip').getBoundingClientRect())`);
	ctx.expect(box.filter((room) => room < 0), [], `it is whole inside the window ${where}`);
}

/** In each theme: which values are cut, whether each of these fits, and each heading, with its lines and how far its last part is past its cell. With `shot` a picture of each first. */
async function themesDrawn(ctx, values, shot = null) {
	const themes = {};
	await withThemeMatrix(ctx, async (combo) => {
		const { theme } = combo;
		if (shot !== null) ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName(shot, combo))}`);
		const cells = await cellsOf(ctx);
		themes[theme] = {
			cut: [...new Set(cells.filter(({ cut }) => cut).map(({ value }) => value))],
			fits: values.map((value) => [value, cells.some((cell) => cell.value === value) && !cells.some((cell) => cell.value === value && cell.cut)]),
			heads: await ctx.evaluate(`${found(`${ENTRIES} thead th`)}.filter((el) => el.offsetParent !== null).map((el) => {
				const words = document.createRange();
				words.selectNodeContents(el.querySelector('button > span'));
				const parts = [...el.querySelectorAll('button > span')].map((part) => part.getBoundingClientRect());
				return {
					words: el.textContent,
					width: Math.round(el.getBoundingClientRect().width * 10) / 10,
					lines: new Set([...words.getClientRects()].map((box) => Math.round(box.top))).size,
					arrow: parts.length > 1,
					oneLine: parts.every((part) => part.top < parts[0].bottom && part.bottom > parts[0].top),
					past: Math.round((parts.at(-1).right - el.getBoundingClientRect().right) * 10) / 10,
				};
			})`),
		};
	}, { combos: combinations(THEMES, ['light']) });
	return themes;
}

/** Hold the headings to one line each, inside their cells, in both themes. */
function expectHeads(ctx, themes, where) {
	for (const [theme, { heads }] of Object.entries(themes)) {
		ctx.log(`the headings ${where} in ${theme}: ${JSON.stringify(heads)}`);
		ctx.expect(heads.filter(({ lines, oneLine, past }) => lines !== 1 || !oneLine || past > 0), [], `each heading is one line high and inside its cell ${where} in ${theme}`);
	}
}

/** Whether a row is as high as one of one line is by a mouse, in pixels: about 32. */
const isOneLine = (high) => high >= 31 && high <= 34;

/** The rows that are not one line high, each by its name. */
const notOneLine = async (ctx) =>
	(await ctx.evaluate(`${found(`${ENTRIES} tbody tr`)}.filter((el) => el.offsetParent !== null).map((el) => [el.querySelector('.sheetsmith-compendium-editor-entry').textContent, Math.round(el.getBoundingClientRect().height * 10) / 10])`)).filter(([, high]) => !isOneLine(high));

/** With six filters and nothing set: three and **More** on one line beside the search, a heading for each column, and rows of one line. */
async function expectOneLine(ctx, where, { words, heads }) {
	const has = await filterRow(ctx);
	expectRow(ctx, has, where);
	ctx.expect(await wordsInOrder(ctx), [...words, 'More'], `the first three filters and More are there, in that order ${where}`);
	ctx.expect([has.beside, has.parts], [4, 4], `the four of them are on one line beside the search ${where}`);
	ctx.expect(await ctx.evaluate(`${found(`${ENTRIES} thead th`)}.filter((el) => el.offsetParent !== null).map((el) => el.textContent)`), heads, `each field has a column ${where}`);
	const count = (await rowsIn(ctx)).length;
	const high = await notOneLine(ctx);
	ctx.log(`${count} rows ${where}, and those that are not 31 to 34px high: ${JSON.stringify(high)}`);
	ctx.expect([count > 0, high], [true, []], `every row is one line high ${where}`);
}

/**
 * The pictures of six filters: nothing set, the rest of them in sight, and a list open
 * among those with values ticked. The rest are behind **More** on a wide tab, where the
 * panel is pictured closed again too, and behind **Filter** on a phone. Nothing is asked
 * of what is drawn, so what is wrong is in them. A phone keeps what is ticked.
 */
async function filterPictures(ctx, name, { key, values }, what, by) {
	await inThemes(ctx, name, what);
	const isWide = await ctx.evaluate(`${MORE} !== undefined`);
	await by(ctx, isWide ? MORE : keyed('filter'), isWide ? 'More' : 'Filter');
	await until(() => ctx.evaluate(`${filterButton(key)} !== undefined`), OPEN_BOUND_MS, `The filter ${key} did not come into sight.`);
	if (isWide) await pointerAway(ctx);
	await inThemes(ctx, `${name}-open`, what);
	await tickIn(ctx, key, values, by);
	if (isWide) await pointerAway(ctx);
	await inThemes(ctx, `${name}-list`, what);
	await closeList(ctx, key);
	if (isWide) await press(ctx, 'Escape');
	else {
		// From the first of them, with no ring on the one that was closed.
		await unfocused(ctx);
		await ctx.evaluate(`((el) => { el.scrollTop = 0; return true; })(${one(ENTRIES)})`);
		await atRest(ctx, one(ENTRIES), 'The table');
	}
	await inThemes(ctx, `${name}-set`, what);
	if (!isWide) return;
	await by(ctx, button('Clear filters'), 'Clear filters');
}

/**
 * Log how the table that is open is laid out, a line of JSON for each of its rows, its
 * columns and what is over it. It only reads, and asks nothing: what cannot be measured
 * is logged as that, and the check goes on.
 */
async function logTable(ctx) {
	const measured = async (what, read) => {
		try {
			ctx.log(`${what}: ${JSON.stringify(await read())}`);
		} catch (error) {
			ctx.log(`${what} could not be measured: ${error?.message ?? error}`);
		}
	};
	await measured('the rows', () =>
		ctx.evaluate(`(() => {
			const heights = ${found(`${ENTRIES} tbody tr`)}.filter((el) => el.offsetParent !== null).map((el) => Math.round(el.getBoundingClientRect().height * 100) / 100);
			const each = {};
			for (const high of heights) each[high] = (each[high] ?? 0) + 1;
			return { count: heights.length, lowest: Math.min(...heights), highest: Math.max(...heights), rowsOfEachHeight: each };
		})()`));
	await measured('the columns', () =>
		ctx.evaluate(`(() => {
			const rows = ${found(`${ENTRIES} tbody tr`)}.filter((el) => el.offsetParent !== null);
			const tenth = (at) => Math.round(at * 10) / 10;
			return ${found(`${ENTRIES} thead th`)}.map((head, at) => ({ head, at })).filter(({ head }) => head.offsetParent !== null).map(({ head, at }) => {
				const cells = rows.map((row) => row.children[at]).filter((el) => el !== undefined);
				const cut = {};
				const whole = new Set();
				for (const el of cells) {
					const value = (el.querySelector('.sheetsmith-compendium-editor-entry') ?? el).textContent;
					if (el.scrollWidth > el.clientWidth) cut[value] = { scrollWidth: el.scrollWidth, rows: (cut[value]?.rows ?? 0) + 1 };
					else if (value !== '') whole.add(value);
				}
				const style = cells.length === 0 ? null : getComputedStyle(cells[0]);
				return {
					heading: head.textContent,
					width: tenth(head.getBoundingClientRect().width),
					textRoom: style === null ? null : tenth(cells[0].clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)),
					clientWidth: cells[0]?.clientWidth ?? null,
					cut,
					valuesNotCut: [...whole].filter((value) => !(value in cut)).length,
				};
			});
		})()`));
	await measured('the tab, the table, Search and the buttons', () =>
		ctx.evaluate(`(() => {
			const tenth = (at) => Math.round(at * 10) / 10;
			const boxOf = (el) => el?.getBoundingClientRect() ?? null;
			const widthOf = (el) => (el == null ? null : tenth(boxOf(el).width));
			return {
				tab: widthOf(${one('.sheetsmith-compendium-editor')}),
				table: widthOf(${found(`${ENTRIES} table`)}.find((el) => el.offsetParent !== null)),
				search: widthOf(${keyed('search')}),
				buttons: ${FILTERS_AND_MORE}.map((el) => ({ words: el.textContent, left: tenth(boxOf(el).left), top: tenth(boxOf(el).top), width: widthOf(el) })),
			};
		})()`));
}

/** The routes of the charters, and the book they are in. */
const ROUTES = ['Reedmouth to Gull point', 'Bellwick to Reedmouth', 'Gull point, round the outer bank, to Bellwick', 'Bellwick to Gull point', 'Reedmouth'];
const REVISED = 'Core rules, revised';

/* --- An entry to read ----------------------------------------------------------------- */

const SLOW_BOAT = 'Slow boat to Reedmouth';
const DETAILS = keyed('details');
const PAGE = '.sheetsmith-compendium-editor-page';
const scrollPage = async (ctx, to) => {
	await ctx.evaluate(`(() => { const el = ${one(PAGE)}; el.scrollTop = ${to}; return true; })()`);
	await atRest(ctx, one(PAGE), 'The page');
};

/** Open a voyage from the table of them, with its long texts drawn. */
async function openVoyage(ctx, by, name = SLOW_BOAT) {
	await openKind(ctx, 'Voyage', by);
	await by(ctx, entryRow(name), `the row of ${name}`);
	await opened(ctx, name);
	if (name === SLOW_BOAT) await until(() => ctx.evaluate(`${one('.sheetsmith-compendium-editor-text li')} != null`), OPEN_BOUND_MS, 'Its log was not drawn.');
}

/** How the page of a read-only entry is laid out, in pixels. */
const entryDrawn = (ctx) =>
	ctx.evaluate(`(() => {
		const page = ${one(PAGE)};
		const at = (selector) => page.querySelector(selector)?.getBoundingClientRect();
		const { paddingLeft, paddingRight } = getComputedStyle(page);
		const from = page.getBoundingClientRect().left + parseFloat(paddingLeft);
		const room = page.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
		const short = page.querySelector('.sheetsmith-compendium-editor-short');
		const styles = short === null ? null : getComputedStyle(short);
		const fields = [...(short?.children ?? [])].map((row) => {
			const [name, value] = [row.querySelector('dt'), row.querySelector('dd')];
			return {
				name: name.textContent,
				width: row.getBoundingClientRect().width,
				high: value.getBoundingClientRect().height,
				over: name.getBoundingClientRect().bottom <= value.getBoundingClientRect().top + 1,
				smaller: parseFloat(getComputedStyle(name).fontSize) < parseFloat(getComputedStyle(value).fontSize),
			};
		});
		const [head, title, line, buttons, more] = ['.sheetsmith-compendium-editor-head', '.sheetsmith-compendium-editor-title', '.sheetsmith-compendium-editor-book-line', '.sheetsmith-compendium-editor-over-entry .sheetsmith-compendium-editor-buttons', '[data-key="entry-more"]'].map(at);
		return {
			room,
			over: at('.sheetsmith-compendium-editor-over').width,
			short: short === null ? null : short.getBoundingClientRect().width,
			columns: styles === null ? [] : styles.gridTemplateColumns.split(' ').map(parseFloat),
			gap: styles === null ? 0 : parseFloat(styles.columnGap) || 0,
			fields,
			long: [...page.querySelectorAll('.sheetsmith-compendium-editor-text, .sheetsmith-compendium-editor-details')].map((el) => el.getBoundingClientRect().width),
			rules: [getComputedStyle(page.querySelector('.sheetsmith-compendium-editor-head')).borderBottomWidth, getComputedStyle(page.querySelector('.sheetsmith-compendium-editor-facts')).borderTopWidth, styles?.borderBottomWidth ?? null],
			backOver: head.bottom <= title.top + 1,
			backInView: Math.abs(head.top - page.getBoundingClientRect().top) <= 1,
			nameInView: title.bottom > head.bottom,
			backWords: [...page.querySelectorAll('.sheetsmith-compendium-editor-back-words')].some((el) => el.getBoundingClientRect().width > 10),
			buttonsUnder: buttons.top >= title.bottom - 1,
			buttonsOverLine: buttons.bottom <= line.top + 1,
			endsShort: from + room - more.right,
		};
	})()`);

/** How the short fields of the form that is open are laid out. */
const formDrawn = (ctx) =>
	ctx.evaluate(`(() => {
		const row = ${one('.sheetsmith-compendium-editor-side-by-side')};
		return {
			form: ${one('.sheetsmith-compendium-editor-beside')}.getBoundingClientRect().width,
			columns: getComputedStyle(row).gridTemplateColumns.split(' ').map(parseFloat),
		};
	})()`);

/** The pictures of a list open over a kind and over a book, of a voyage to read, of its **Details**, and of the form of a copy. */
async function voyagePictures(ctx, what, by) {
	for (const [name, open] of [['kind-list', () => openKind(ctx, 'Voyage', by)], ['book-list', () => openBook(ctx, 'voyages', 'Voyages', by)]]) {
		await open();
		if (!('crew' in (await wordsOf(ctx)))) await by(ctx, keyed('filter'), 'Filter');
		await tickIn(ctx, 'crew', ['2', '4'], by);
		await inThemes(ctx, name, what);
		await closeList(ctx, 'crew');
	}
	await openVoyage(ctx, by);
	await inThemes(ctx, 'voyage', what);
	await by(ctx, DETAILS, 'Details');
	await scrollPage(ctx, `${one(PAGE)}.scrollHeight`);
	await inThemes(ctx, 'voyage-details', what);
	await by(ctx, button('Edit a copy'), 'Edit a copy');
	await until(() => ctx.evaluate(`${one('.sheetsmith-compendium-editor-side-by-side')} != null`), OPEN_BOUND_MS, 'The form of the copy did not open.');
	await inThemes(ctx, 'voyage-form', what);
}

/**
 * Put an error, a longer list and text that grows its box in the form of a copy, each beside
 * or over other fields and what it is a copy of says under most, and hold the lines under
 * the boxes to being there and not over another field.
 */
async function expectApart(ctx, by, where) {
	await fill(ctx, 'field-crew', 'many', by);
	await fill(ctx, 'field-hull', 'Pitch, oak, tar, rope and whatever else was lying about on the quay that morning', by);
	await fill(ctx, 'field-ports', 'Reedmouth', by);
	await press(ctx, 'Enter', { text: '\r' });
	await type(ctx, 'Bellwick');
	await press(ctx, 'Enter', { text: '\r' });
	await type(ctx, 'Gull point');
	// Leaving the list, and the number before it, is what says that one is wrong.
	await fill(ctx, 'field-season', 'Winter', by);
	const has = await ctx.evaluate(linesOver);
	ctx.log(`the lines under the boxes ${where}: ${JSON.stringify(has)}`);
	for (const said of ['field-crew: Crew is a number', 'field-ports: One a line.', 'field-ports: Voyages says', 'field-season: Voyages says AutumnUse this']) {
		ctx.expect(has.lines.some((line) => line.startsWith(said)), true, `"${said}" is there ${where}`);
	}
	ctx.expect(has.over, [], `no line under a box lies over another field ${where}`);
	ctx.log(`shot: ${await ctx.shotOf(EDITOR, `lines-${where.replaceAll(' ', '-')}`)}`);
}

/** What is quiet on the page of an entry is the theme's muted color on the page's own ground, and can be read. */
async function expectQuiet(ctx, where) {
	const has = await ctx.evaluate(`(() => {
		${PAGE_HELPERS}
		return Object.fromEntries(Object.entries({ line: '.sheetsmith-compendium-editor-book-line', name: '.sheetsmith-compendium-editor-short dt', details: '[data-key="details"]' }).map(([what, selector]) => {
			const el = ${one(PAGE)}.querySelector(selector);
			return [what, { ratio: contrastRatio(inkOf(el), groundOf(el)), muted: sameColour(inkOf(el), colourIn(el, 'var(--text-muted)')) }];
		}));
	})()`);
	ctx.log(`what is quiet on an entry's page in ${where}: ${JSON.stringify(has)}`);
	ctx.expect(Object.entries(has).filter(([, { ratio, muted }]) => !muted || !(ratio >= MIN_RATIO)), [], `each is the muted color, at least ${MIN_RATIO}:1, in ${where}`);
}

/** Every word of the filters that are in sight is the normal color: the buttons, the values of the open list, and the switch among them. */
async function expectFilterInk(ctx, where, kinds) {
	const has = await ctx.evaluate(`(() => {
		${PAGE_HELPERS}
		return Object.fromEntries(Object.entries({ button: '${FILTER}', value: '.sheetsmith-compendium-editor-option', switch: '.sheetsmith-compendium-editor-switch' }).map(([what, selector]) => {
			const drawn = [...${EDITOR}.querySelectorAll('.sheetsmith-compendium-editor-filters ' + selector)].filter((el) => el.offsetParent !== null);
			return [what, { drawn: drawn.length, off: drawn.filter((el) => !sameColour(inkOf(el), colourIn(el, 'var(--text-normal)'))).map((el) => el.textContent) }];
		}));
	})()`);
	ctx.log(`the words of the filters in ${where}: ${JSON.stringify(has)}`);
	ctx.expect(kinds.filter((what) => has[what].drawn === 0), [], `each of ${kinds.join(', ')} is in sight in ${where}`);
	ctx.expect(Object.values(has).flatMap(({ off }) => off), [], `the words of every filter and of the open list are the normal color in ${where}`);
}

/**
 * Under a finger, the first tick and the last untick move no row, with the list open and
 * closed. An open list pushes the table down there, so each is told from its own three.
 * The table's top is within what scrolls: a tap may scroll that on its way to a box.
 * With `always` the line over the table is there before the first tick too, and is as
 * high as a finger's button each time, also where its words take two lines. Answers the
 * most lines they took.
 */
async function expectTableStays(ctx, key, by, { shot = 'phone-first-tick', always = false } = {}) {
	const measured = async () => {
		await atRest(ctx, one(ENTRIES), 'The table');
		return ctx.evaluate(`(() => {
			const scroller = ${one(ENTRIES)};
			const top = scroller.querySelector('.sheetsmith-compendium-editor-table').getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
			const heightOf = (el) => el?.getBoundingClientRect().height ?? null;
			return {
				top: Math.round(top * 10) / 10,
				line: heightOf(scroller.querySelector('.sheetsmith-compendium-editor-shows')),
				says: scroller.querySelector('.sheetsmith-compendium-editor-shows')?.innerText ?? null,
				lines: [...scroller.querySelectorAll('.sheetsmith-compendium-editor-shows > span')].filter((el) => el.offsetParent !== null).map((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))),
				clear: heightOf(${button('Clear filters')}),
				finger: matchMedia('(pointer: coarse)').matches,
			};
		})()`);
	};
	const toggle = async () => {
		const open = await ctx.evaluate(`${filterList(key)}?.offsetParent != null`);
		await by(ctx, filterButton(key), `the filter ${key}`);
		await until(() => ctx.evaluate(`(${filterList(key)}?.offsetParent != null) === ${!open}`), OPEN_BOUND_MS, `The list of ${key} did not ${open ? 'close' : 'open'}.`);
	};
	const turn = async (ticked) => {
		const box = `${filterList(key)}.querySelector('label')`;
		await by(ctx, box, `the first value of ${key}`);
		await until(() => ctx.evaluate(`${box}.querySelector('input').checked === ${ticked}`), OPEN_BOUND_MS, `The first value of ${key} was not ${ticked ? 'ticked' : 'unticked'}.`);
	};
	const closed = [await measured()];
	if (always) ctx.log(`shot: ${await ctx.shotOf('document.body', `${shot}-before`)}`);
	await toggle();
	const open = [await measured()];
	await turn(true);
	open.push(await measured());
	ctx.log(`shot: ${await ctx.shotOf('document.body', shot)}`);
	await toggle();
	closed.push(await measured());
	await toggle();
	await turn(false);
	open.push(await measured());
	await toggle();
	closed.push(await measured());
	ctx.log(`the table under a finger, before the first tick, after it and after the last untick: ${JSON.stringify({ open, closed })}`);
	ctx.expect([...open, ...closed].every(({ finger }) => finger), true, 'the pointer is a finger');
	ctx.expect([open, closed].map((all) => all.map(({ clear }) => (clear === null ? null : px(clear) >= FINGER))), [[null, true, null], [null, true, null]], 'Clear filters is there after the tick alone, at least 44px high');
	if (always) ctx.expect([...open, ...closed].filter(({ line }) => line === null || Math.abs(line - 44) > 1).map(({ line, says }) => [line, says]), [], 'the line over the table is 44px high before the tick, after it and after the last untick');
	for (const [where, all] of Object.entries({ open, closed })) {
		const tops = all.map(({ top }) => top);
		ctx.expect(Math.max(...tops) - Math.min(...tops) < 1, true, `with the list ${where}, the table stays where it is at the first tick and at the last untick: ${tops.join('px, ')}px`);
	}
	return Math.max(0, ...[...open, ...closed].flatMap(({ lines }) => lines));
}

/** Give the tab that `inTab` has open another width, as dragging the edge of the window does. */
async function tabTo(ctx, width) {
	const has = await ctx.evaluate(`({ tab: ${one('.sheetsmith-compendium-editor')}.getBoundingClientRect().width, width: innerWidth, height: innerHeight })`);
	await ctx.send('Emulation.setDeviceMetricsOverride', { width: Math.ceil(has.width + width - has.tab), height: has.height, deviceScaleFactor: 0, mobile: false });
	await atRest(ctx, EDITOR, 'The editor at its new size', { still: RESIZED_MS });
	const now = await ctx.evaluate(`${one('.sheetsmith-compendium-editor')}.getBoundingClientRect().width`);
	ctx.expect(now >= width && now < width + 1, true, `the tab is ${width}px wide now, and has ${now}`);
}

/** The game's own file. */
const SYSTEM_FILE = inVault(`${layout.FOLDER}/system.sheetbook`);
/** That with one more kind, which has no field and no entry. */
function withOmen() {
	const held = JSON.parse(BUILT[SYSTEM_FILE].toString('utf8'));
	held.kinds.push({ id: 'omen', name: 'Omen' });
	return Buffer.from(`${JSON.stringify(held, null, 2)}\n`);
}

/** The table and the page of that kind lead with **Add field**, and the page has one button of that name. */
async function expectAddField(ctx, by, where, what) {
	const begins = (selector) => ctx.evaluate(`${found(`${selector} button`)}.filter((el) => el.offsetParent !== null && ['Add field', 'Write the first omen'].includes(el.textContent)).map((el) => [el.textContent, el.matches('.mod-cta')])`);
	await openKind(ctx, 'Omen', by);
	await inThemes(ctx, `table-${where}`, what);
	ctx.expect(await begins('.sheetsmith-compendium-editor-none'), [['Add field', true], ['Write the first omen', false]], `Add field leads in the empty table on ${where}`);
	await expectMain(ctx, ['Add field'], `over a kind with no fields on ${where}`);
	await by(ctx, keyed('edit-fields'), 'Edit fields');
	await opened(ctx, 'Omen');
	await inThemes(ctx, `page-${where}`, what, TWO_THEMES);
	ctx.expect((await begins(PAGE)).map(([words]) => words), ['Add field', 'Write the first omen'], `the page of the kind has one Add field on ${where}, before its first entry`);
	await expectFits(ctx, `the page of a kind with no fields on ${where}`);
}

/* --- The checks -------------------------------------------------------------------- */

const ofUndertow = (...ids) => ids.map((id) => `${books.SYSTEM}/${id}`);

/** Open the editor with no games, and picture what it says, named for `where`. **Nothing there is pressed**: both of its buttons start something. */
const noGamesPictured = (ctx, where, what) =>
	withNoGames(ctx, async () => {
		const says = `((el) => [el.textContent, el.offsetParent !== null])(${one(ENTRIES)})`;
		const wanted = ['You have no games yet. A game holds the spells, items and other entries your sheets pick from.New gameImport', true];
		const pictured = async () => {
			await until(async () => (await ctx.evaluate(says))[0] !== '', OPEN_BOUND_MS, 'The editor says nothing with no games.');
			await pointerAway(ctx);
			ctx.expect(await ctx.evaluate(says), wanted, 'with no games it says what a game is, over New game and Import, and nothing else');
			await expectFits(ctx, `the page with no games on ${where}`);
			await inThemes(ctx, where, what, combinations([THEMES[0]]));
			ctx.expect(await ctx.evaluate(says), wanted, 'and still does once it is pictured');
		};
		await ctx.command('command', { id: 'sheetsmith:open-compendium-editor' });
		await until(() => ctx.evaluate(`${one(ENTRIES)} != null`), OPEN_BOUND_MS, 'The compendium editor did not open.');
		await (where === 'desktop' ? inTab(ctx, {}, pictured) : pictured());
	});

const steps = [
	{
		name: "the owner's own table: Spells of Lamplight at 1178px, with More closed, open and with a list open",
		built: LAMPLIGHT,
		async run(ctx) {
			await openGame(ctx, scale.GAME);
			await inTab(ctx, { width: 1178, height: 656 }, async () => {
				await openKind(ctx, 'Spell', click);
				await pointerAway(ctx);
				// Taken before anything is asked of them, so a failure leaves them.
				try {
					await filterPictures(ctx, 'spells', { key: 'classes', values: ['Bellringer', 'Ferryman'] }, EDITOR, click);
				} finally {
					// Also where a press among them failed, for the numbers of what is there then.
					await logTable(ctx);
				}
				await pointerAway(ctx);
				const GUIDE = "Lamplighter's guide";
				const byName = await themesDrawn(ctx, [GUIDE]);
				for (const [theme, { cut, fits: [[, fits]] }] of Object.entries(byName)) ctx.log(`in ${theme}, "${GUIDE}" ${fits ? 'fits' : 'does not fit'}, and these are still cut: ${JSON.stringify(cut)}`);
				await click(ctx, keyed('sort level'), 'the heading Level');
				await pointerAway(ctx);
				const byLevel = await themesDrawn(ctx, [], 'spells-by-level');
				await click(ctx, keyed('sort /name'), 'the heading Name');
				await pointerAway(ctx);
				await expectCutRead(ctx, 'over Spells of Lamplight');

				await expectOneLine(ctx, 'over Spells of Lamplight', { words: ['Level', 'School', 'Casting time'], heads: ['Name', 'Level', 'School', 'Casting time', 'Components', 'Classes', 'Book'] });
				const cells = await cellsOf(ctx);
				const wrapped = [GUIDE, 'Ferryman, Lamplighter', 'Voice, Hand, Token'].flatMap((value) => cells.find((cell) => cell.value === value) ?? []);
				ctx.expect([wrapped.length, wrapped.some(({ cut }) => cut)], [3, true], 'the three that wrapped in the picture are there, and one of them at least is cut');
				for (const cell of wrapped) await expectRead(ctx, cell);
				expectHeads(ctx, byName, 'sorted by name');
				ctx.expect(Object.values(byLevel).map(({ heads }) => heads.filter(({ arrow }) => arrow).map(({ words }) => words)), [['Level'], ['Level']], 'Level has the arrow once it is sorted by');
				expectHeads(ctx, byLevel, 'sorted by Level');
				ctx.expect(byName.default.fits, [[GUIDE, true]], 'the name of the book fits its column in the default theme');
			});
		},
	},
	{
		name: 'the two groups of buttons over Spells of Lamplight, and over a kind with no entries',
		built: LAMPLIGHT,
		async run(ctx) {
			await openGame(ctx, scale.GAME);
			await inTab(ctx, { width: 1178, height: 656 }, async () => {
				const level = filterButton('level');
				/** By keyboard from the search, so the ring is drawn. */
				const reach = async () => {
					await click(ctx, keyed('search'), 'the search');
					await tabUntil(ctx, focusOn(level), 'the filter Level');
					await pointerAway(ctx);
				};
				/** The ring is outside the edge and twice as wide, and the edge says still whether it is set. */
				const ringed = async (where, isSet) => {
					const { filters } = await looksOf(ctx);
					const [on, ...rest] = filters;
					ctx.log(`with the focus on ${on.words} ${where}: ${JSON.stringify(on)}`);
					ctx.expect([on.ring, on.ringAccent, on.accent, on.clear, on.shadow], ['solid 2px 1px', true, isSet, true, 'none'], `the ring is there, over an edge that is ${isSet ? 'set' : 'not set'} ${where}`);
					ctx.expect(rest.filter(({ ring }) => ring.startsWith('solid')).map(({ words }) => words), [], `and on no other filter ${where}`);
				};

				await openKind(ctx, 'Spell', click);
				await pointerAway(ctx);
				// Taken before anything is asked of them, so a failure leaves them.
				await inThemes(ctx, 'nothing-set', EDITOR);
				await expectMain(ctx, ['New spell'], 'over Spells');
				await withThemeMatrix(ctx, ({ name }) => expectOutlines(ctx, `with nothing set in ${name}`));
				await withThemeMatrix(ctx, async () => {
					const rest = await rowBoxes(ctx);
					const { search, ...filters } = rest;
					ctx.log(`the search is ${search[1]}px wide, and from the table's right edge, how wide and how high: ${JSON.stringify(filters)}`);
					ctx.expect(Object.keys(filters).toSorted(), Object.keys(ROW).toSorted(), 'the four are there');
					ctx.expect(Object.entries(filters).filter(([key, [from, wide, high]]) => Math.abs(from - ROW[key][0]) > 1 || Math.abs(wide - ROW[key][1]) > 1 || Math.abs(high - 30) > 0.5), [], 'each has room for all of its values, and is 30px high');
					await hoverAt(ctx, level, 'the filter Level');
					await atRest(ctx, level, 'The filter');
					await expectRowKept(ctx, rest, 'with the mouse on one');
					await pointerAway(ctx);
				}, { combos: combinations([THEMES[0]], ['light']) });
				/** Pictured whole and cut here, since a picture of a part takes the mouse off what it is on. */
				const hovered = (suffix, isSet) =>
					withThemeMatrix(ctx, async (combo) => {
						await hoverAt(ctx, level, 'the filter Level');
						await atRest(ctx, level, 'The filter');
						ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName(suffix, combo), { whole: true })}`);
						await expectHovered(ctx, 'level', `in ${combo.name}`, isSet);
						await pointerAway(ctx);
					});
				await hovered('hovered', false);

				await reach();
				await withThemeMatrix(ctx, async (combo) => {
					await ringed(`in ${combo.name}`, false);
					ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName('ring-not-set', combo))}`);
					await expectRingWhole(ctx, 'level', shotName('ring-not-set-close', combo), `in ${combo.name}`);
				});

				await tickIn(ctx, 'level', ['1'], click);
				await closeList(ctx, 'level');
				await unfocused(ctx);
				await pointerAway(ctx);
				await inThemes(ctx, 'level-set', EDITOR);
				await expectMain(ctx, ['New spell'], 'with a filter set');
				await withThemeMatrix(ctx, ({ name }) => expectOutlines(ctx, `with one set in ${name}`, ['Level (1)']));
				await hovered('hovered-set', true);
				await reach();
				await withThemeMatrix(ctx, async (combo) => {
					await ringed(`in ${combo.name}, with it set`, true);
					ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName('ring-set', combo))}`);
					await expectRingWhole(ctx, 'level', shotName('ring-set-close', combo), `in ${combo.name}, with it set`);
				});
				/** With rows behind the search and the gap: the line between two is in it at one of these at least, since a row is no higher than they go. */
				const overRowsRinged = async (suffix, where) => {
					for (const top of [100, 109, 118, 127]) {
						await ctx.evaluate(`((el) => { el.scrollTop = ${top}; return true; })(${one(ENTRIES)})`);
						await atRest(ctx, one(ENTRIES), 'The table');
						ctx.expect(await ctx.evaluate(`[${one(ENTRIES)}.scrollTop, ${focusOn(level)}, ${one('.sheetsmith-compendium-editor-filters')}.matches('.is-beside.is-stuck')]`), [top, true, true], `the rows are behind the filters, which are beside the search, ${where}`);
						await expectRingWhole(ctx, 'level', `${suffix}-${top}`, `over rows scrolled by ${top}px ${where}`);
					}
				};
				await withThemeMatrix(ctx, (combo) => overRowsRinged(shotName('ring-over-rows', combo), `in ${combo.name}`));
				await inForcedColors(ctx, () => overRowsRinged('ring-over-rows-forced-colors', 'in forced colors'));
				await ctx.evaluate(`((el) => { el.scrollTop = 0; return true; })(${one(ENTRIES)})`);
				await atRest(ctx, one(ENTRIES), 'The table');
				await inForcedColors(ctx, async () => {
					const { filters: [set, ...rest], edit } = await looksOf(ctx);
					ctx.log(`in forced colors, set and on: ${JSON.stringify(set)}, not set: ${JSON.stringify(rest)}, Edit fields: ${JSON.stringify(edit)}`);
					ctx.expect([set.line, set.width, rest.map(({ line, width }) => `${width} ${line}`), edit.line], ['solid', '1px', rest.map(() => '1px dashed'), 'solid'], 'in forced colors a set filter is a line, one that is not is dashes, and Edit fields is a line');
					ctx.expect([set.color !== edit.color, set.ring], [true, 'solid 2px 1px'], 'the line of a set filter has a color of its own, and the ring is still there');
					ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'forced-colors')}`);
				});

				// Behind More, where More is set too.
				await tickIn(ctx, 'classes', ['Ferryman'], click);
				await closeList(ctx, 'classes');
				await pointerAway(ctx);
				await withThemeMatrix(ctx, ({ name }) => expectOutlines(ctx, `with the panel of More open in ${name}`, ['Level (1)', 'Classes: Ferryman', 'More (1)']));
				await closeMore(ctx);
				await click(ctx, button('Clear filters'), 'Clear filters');

				await openKind(ctx, 'Charm', click);
				await pointerAway(ctx);
				await inThemes(ctx, 'empty-kind', EDITOR);
				await expectMain(ctx, ['Write the first charm'], 'over a kind with no entries');
			});
		},
	},
	{
		name: 'no tick over Spells of Lamplight resizes the search or a button, which counts its values',
		built: LAMPLIGHT,
		async run(ctx) {
			await openGame(ctx, scale.GAME);
			await inTab(ctx, { width: 1178, height: 656 }, async () => {
				/** The first values of a filter whose list is open, as many as are asked for. */
				const valuesOf = (key, many) => ctx.evaluate(`[...${filterList(key)}.querySelectorAll('label')].slice(0, ${many}).map((el) => el.textContent)`);
				const ROWS = { level: 'Level', school: 'School', casting: 'Casting time' };
				const BEHIND = { classes: 'Classes', '/book': 'Book' };
				const saysOf = (key) => ctx.evaluate(`((el) => [el.textContent, el.getAttribute('aria-label')])(${filterButton(key)})`);

				await openKind(ctx, 'Spell', click);
				await pointerAway(ctx);
				const rest = await rowBoxes(ctx);
				ctx.log(`with nothing set: ${JSON.stringify(rest)}`);
				// A theme's own letters are of another width.
				const restIn = {};
				await withThemeMatrix(ctx, async ({ name }) => { restIn[name] = await rowBoxes(ctx); });
				await expectTooltip(ctx, 'level', null, 'with nothing set');

				for (const [key, label] of Object.entries(ROWS)) {
					await tickIn(ctx, key, [], click);
					await expectRowKept(ctx, rest, `with the list of ${label} open and nothing ticked`);
					const [value] = await valuesOf(key, 1);
					await tickHeld(ctx, key, [value], click, 'with nothing else set');
					await expectRowKept(ctx, rest, `with one value of ${label} ticked and its list open`);
					ctx.expect(await saysOf(key), [`${label} (1)`, `${label}: ${value}`], `${label} says one, and is called by it`);
					await closeList(ctx, key);
					await expectRowKept(ctx, rest, `with one value of ${label} ticked`);
					await click(ctx, button('Clear filters'), 'Clear filters');
				}

				const names = {};
				for (const [key, label] of Object.entries({ ...ROWS, ...BEHIND })) {
					await tickIn(ctx, key, [], click);
					const values = await valuesOf(key, 3);
					await tickHeld(ctx, key, values, click, 'with the others set');
					await expectRowKept(ctx, rest, `with ${values.length} values of ${label} ticked and its list open`);
					if (key in BEHIND) ctx.expect(await saysOf(key), [`${label} (${values.length})`, `${label}: ${values.join(', ')}`], `${label} counts them too while its list is open, and is called by all of them`);
					await closeList(ctx, key);
					names[key] = `${label}: ${values.join(', ')}`;
					if (key in ROWS) ctx.expect(await saysOf(key), [`${label} (${values.length})`, names[key]], `${label} says how many, and is called by all of them`);
					else ctx.expect((await saysOf(key))[0].startsWith(`${label}: ${values[0]}`), true, `${label} is behind More, and says its values itself`);
				}
				// What its words say already is said by nothing else.
				await expectTooltip(ctx, 'classes', null, 'in the panel of More');
				await pointerAway(ctx);
				await closeMore(ctx);
				await expectRowKept(ctx, rest, 'with several values ticked in five filters, two of them behind More');
				const COUNTED = [...Object.entries(ROWS).map(([key, label]) => `${label} (${names[key].split(', ').length})`), 'More (2)'];
				ctx.expect(await wordsInOrder(ctx), COUNTED, 'each says how many, and More how many of its filters');
				await unfocused(ctx);
				await inThemes(ctx, 'all-set', EDITOR);
				await withThemeMatrix(ctx, async ({ name }) => {
					await expectRowKept(ctx, restIn[name], `with five set in ${name}`);
					await expectOutlines(ctx, `with five set in ${name}`, COUNTED);
				});
				await withThemeMatrix(ctx, async (combo) => {
					await expectTooltip(ctx, 'level', names.level, `in ${combo.name}`);
					ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName('mouse-on-a-set-filter', combo), { whole: true })}`);
				});
				// Under it the ticked boxes say the same.
				await click(ctx, filterButton('level'), 'the filter Level');
				await until(() => ctx.evaluate(`${filterList('level')}?.offsetParent != null`), OPEN_BOUND_MS, 'The list of Level did not open.');
				await expectTooltip(ctx, 'level', null, 'with its list open');
				ctx.expect((await saysOf('level'))[1], names.level, 'and is still called by all of them');
				await closeList(ctx, 'level');
				await pointerAway(ctx);

				// One set and three not, so that they can be told apart where more contrast is asked for.
				await click(ctx, button('Clear filters'), 'Clear filters');
				await tickIn(ctx, 'level', [], click);
				await tickHeld(ctx, 'level', await valuesOf('level', 2), click, 'after Clear filters');
				await closeList(ctx, 'level');
				await unfocused(ctx);
				await pointerAway(ctx);
				await inMoreContrast(ctx, () =>
					withThemeMatrix(ctx, async (combo) => {
						ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName('more-contrast', combo))}`);
						const { filters: [set, ...others] } = await looksOf(ctx);
						ctx.log(`with more contrast in ${combo.name}, set: ${JSON.stringify(set)}, not set: ${JSON.stringify(others)}`);
						ctx.expect([set.accent, set.width, set.shadow.endsWith('0px 0px 0px 1px inset')], [true, '1px', true], `a set filter has a second line inside its edge in ${combo.name}`);
						ctx.expect(others.filter(({ shadow, width }) => shadow !== 'none' || width !== '1px').map(({ words }) => words), [], `the others have one in ${combo.name}`);
						await expectRowKept(ctx, restIn[combo.name], `with more contrast in ${combo.name}`);
					}));

				// The same tab narrow and back, with a list open.
				const some = (await saysOf('level'))[1];
				await click(ctx, filterButton('level'), 'the filter Level');
				await tabTo(ctx, 640);
				await focused(ctx, keyed('filter'), 'Filter, from the list of Level');
				await click(ctx, keyed('filter'), 'Filter');
				ctx.expect(await saysOf('level'), [some, null], 'on a narrow tab it says its values, and is called by its words');
				await expectTooltip(ctx, 'level', null, 'on a narrow tab');
				await click(ctx, filterButton('level'), 'the filter Level');
				await tabTo(ctx, 1178);
				await focused(ctx, filterButton('level'), 'the filter Level, from its list');
				ctx.expect(await saysOf('level'), ['Level (2)', some], 'and on a wide one it counts them again');
				await expectRowKept(ctx, rest, 'once the tab is wide again');
				await click(ctx, button('Clear filters'), 'Clear filters');
			});
		},
	},
	{
		name: 'an open filter is one card, behind More, on a narrow tab and on a phone',
		built: LAMPLIGHT,
		async run(ctx) {
			const OPEN = { open: 'Classes' };
			const toFirstBox = async (key) => {
				await focused(ctx, `${filterList(key)}.querySelector('input')`, 'the first value');
			};
			await openGame(ctx, scale.GAME);
			await inTab(ctx, { width: 1178, height: 656 }, async () => {
				await openKind(ctx, 'Spell', click);
				// In the row there is none, and no arrow is drawn.
				ctx.expect(await ctx.evaluate(`${FILTERS}.filter((el) => el.querySelector('.sheetsmith-compendium-editor-filter-arrow')?.getClientRects().length > 0).length`), 0, 'no filter in the row has an arrow');
				await openMore(ctx, click);
				await expectCards(ctx, 'behind More, all closed');
				await tickIn(ctx, 'classes', [], click);
				await unfocused(ctx);
				await pointerAway(ctx);
				// Taken before anything is asked of them, so a failure leaves them.
				await inThemes(ctx, 'more-with-classes-open-nothing-ticked', EDITOR);
				await withThemeMatrix(ctx, async ({ name }) => {
					await expectCards(ctx, `behind More, with Classes open in ${name}`, OPEN);
					await expectNameTinted(ctx, 'classes', `in ${name}`);
				});
				const values = ['Bellringer', 'Ferryman'];
				await tickHeld(ctx, 'classes', values, click, 'in its card');
				await unfocused(ctx);
				await pointerAway(ctx);
				await inThemes(ctx, 'more-with-classes-open-two-ticked', EDITOR);
				/** An open card counts what is ticked on one line, and is called by all of it. */
				const expectCounted = (count, all) =>
					withThemeMatrix(ctx, async ({ name }) => {
						const words = `Classes (${count})`;
						const cards = await expectCards(ctx, `with ${count} of Classes ticked in ${name}`, { open: words, set: [words] });
						ctx.expect(cards.map(({ nameHigh }) => nameHigh), cards.map(() => 28), `every name is on one line in ${name}`);
						ctx.expect((await nameOf(ctx, 'classes')).called, `Classes: ${all.join(', ')}`, `and it is called by every value in ${name}`);
					});
				await expectCounted(2, values);
				await tickHeld(ctx, 'classes', ['Lamplighter'], click, 'in its card, as the third');
				await unfocused(ctx);
				await pointerAway(ctx);
				await inThemes(ctx, 'more-with-classes-open-three-ticked', EDITOR);
				await expectCounted(3, [...values, 'Lamplighter']);
				// Closed it says which, on two lines where they need them, and open again it is on one.
				await click(ctx, filterButton('classes'), 'the name of Classes, open');
				await focused(ctx, filterButton('classes'), 'the name of Classes');
				const shut = await nameOf(ctx, 'classes');
				ctx.log(`with three ticked and closed: ${JSON.stringify(shut)}`);
				ctx.expect([shut.words, shut.called, shut.high > 33], ['Classes: Bellringer, Ferryman and 1 more', null, true], 'closed it names two values and counts the rest, on two lines');
				await click(ctx, filterButton('classes'), 'the name of Classes, closed on two lines');
				await toFirstBox('classes');
				ctx.expect((await nameOf(ctx, 'classes')).high, 28, 'it is on one line as it opens');
				for (const value of ['Mason', 'Mason', 'Lamplighter']) await expectBoxStays(ctx, 'classes', value, click, 'after its closed name took two lines');
				await click(ctx, filterButton('classes'), 'the name of Classes, open');
				await focused(ctx, filterButton('classes'), 'the name of Classes');
				await unfocused(ctx);
				await pointerAway(ctx);
				await inThemes(ctx, 'more-with-classes-closed-two-ticked', EDITOR);
				const named = 'Classes: Bellringer, Ferryman';
				await withThemeMatrix(ctx, async ({ name }) => {
					await expectCards(ctx, `with two of Classes ticked and closed in ${name}`, { set: [named] });
					const has = await nameOf(ctx, 'classes');
					ctx.log(`closed with two ticked in ${name}: ${JSON.stringify(has)}`);
					ctx.expect([has.words, has.called], [named, null], `closed it names both values, and is called by its words in ${name}`);
				});
				await click(ctx, filterButton('classes'), 'the name of Classes, closed');
				await toFirstBox('classes');
				await unfocused(ctx);
				await pointerAway(ctx);
				const said = 'Classes (2)';
				await inMoreContrast(ctx, () =>
					withThemeMatrix(ctx, async (combo) => {
						ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName('card-more-contrast', combo))}`);
						const { filters } = await looksOf(ctx);
						const cards = filters.filter(({ isCard }) => isCard);
						ctx.expect(cards.map(({ words, shadow, twice }) => [words, shadow.endsWith('0px 0px 0px 1px inset'), twice]), cards.map(({ words }) => [words, words === said, false]), `the second line is inside the set card alone, and round all of it, in ${combo.name}`);
					}));
				await inForcedColors(ctx, async () => {
					ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'card-forced-colors')}`);
					const { filters } = await looksOf(ctx);
					const cards = filters.filter(({ isCard }) => isCard);
					ctx.expect(cards.map(({ words, width, line }) => [words, width, line]), cards.map(({ words }) => [words, '1px', words === said ? 'solid' : 'dashed']), 'in forced colors a set card is a line, and the others are dashes');
					const [arrow, name] = await ctx.evaluate(`((name) => [name.querySelector('.sheetsmith-compendium-editor-filter-arrow'), name].map((el) => getComputedStyle(el).color))(${filterButton('classes')})`);
					ctx.expect(arrow, name, 'and the arrow has the color of the words');
				});

				// By keyboard back to the name, whose ring is inside the card.
				await click(ctx, `${filterList('classes')}.querySelector('label')`, 'the first value of Classes');
				await click(ctx, `${filterList('classes')}.querySelector('label')`, 'the first value of Classes, back');
				await toFirstBox('classes');
				await tabUntil(ctx, focusOn(filterButton('classes')), 'the filter Classes', { shift: true });
				await pointerAway(ctx);
				await withThemeMatrix(ctx, async (combo) => {
					const { filters } = await looksOf(ctx);
					ctx.expect(filters.filter(({ ring }) => ring.startsWith('solid')).map(({ words, ring, ringAccent, accent }) => [words, ring, ringAccent, accent]), [[said, 'solid 2px -3px', true, true]], `the ring is on the name alone, inside its card, in ${combo.name}`);
					await expectRingWhole(ctx, 'classes', shotName('ring-in-a-card', combo), `in the card of Classes in ${combo.name}`, RING_IN_CARD);
				});
				// Its name closes it, and so does Escape.
				await press(ctx, 'Space');
				await until(() => ctx.evaluate(`${filterList('classes')}.offsetParent === null`), OPEN_BOUND_MS, 'The name of Classes did not close its list.');
				await click(ctx, filterButton('classes'), 'the name of Classes, closed');
				await toFirstBox('classes');
				await click(ctx, filterButton('classes'), 'the name of Classes, open');
				await focused(ctx, filterButton('classes'), 'the name of Classes');
				await pointerAway(ctx);
				await expectCards(ctx, 'with Classes set and closed', { set: [named] });
				await tickIn(ctx, '/book', [], click);
				// A press on another name closes this one, and leads to the values of that.
				await click(ctx, filterButton('classes'), 'the name of Classes, with Book open');
				await until(() => ctx.evaluate(`${filterList('classes')}.offsetParent !== null && ${filterList('/book')}.offsetParent === null && ${filterList('classes')}.contains(document.activeElement)`), OPEN_BOUND_MS, 'Classes did not open in place of Book.');
				for (const value of values) await expectBoxStays(ctx, 'classes', value, click, 'as it is taken back, with no other left');
				await closeList(ctx, 'classes');
				await closeMore(ctx);
			});
			// Low enough that the panel scrolls.
			await inTab(ctx, { width: 1178, height: 260 }, async () => {
				await openKind(ctx, 'Spell', click);
				await openMore(ctx, click);
				for (const key of ['classes', '/book']) {
					await tickIn(ctx, key, [], click);
					const all = await ctx.evaluate(`[...${filterList(key)}.querySelectorAll('label')].map((el) => el.textContent)`);
					const last = all.slice(-3).reverse();
					for (const value of last) await expectBoxStays(ctx, key, value, click, 'in a panel that scrolls');
					ctx.log(`the panel is scrolled by ${await ctx.evaluate(`${MORE_PANEL}.scrollTop`)}px with ${key} open`);
					for (const value of last) await expectBoxStays(ctx, key, value, click, 'as it is taken back, in a panel that scrolls');
					await closeList(ctx, key);
				}
				await closeMore(ctx);
			});
			await inTab(ctx, { width: 600, height: 656 }, async () => {
				await openKind(ctx, 'Spell', click);
				await click(ctx, keyed('filter'), 'Filter');
				await tickIn(ctx, 'classes', [], click);
				await unfocused(ctx);
				await pointerAway(ctx);
				await inThemes(ctx, 'narrow-tab-classes-open', EDITOR);
				await expectCards(ctx, 'on a narrow tab', OPEN);
				await expectNameTinted(ctx, 'classes', 'on a narrow tab');
				await click(ctx, filterButton('classes'), 'the name of Classes');
				await expectCards(ctx, 'on a narrow tab, all closed');
			});
			await onPhone(ctx, async () => {
				await openGame(ctx, scale.GAME);
				await openKind(ctx, 'Spell', tap);
				await tap(ctx, keyed('filter'), 'Filter');
				await expectCards(ctx, 'on a phone, all closed', { least: 44 });
				await tickIn(ctx, 'level', ['1', '2'], tap);
				await unfocused(ctx);
				await ctx.evaluate(`((el) => { el.scrollTop = 0; return true; })(${one(ENTRIES)})`);
				await atRest(ctx, one(ENTRIES), 'The table');
				await inThemes(ctx, 'phone-level-open-and-set', 'document.body');
				await expectNameInSight(ctx, 'level', 'as it is pictured');
				await withThemeMatrix(ctx, ({ name }) => expectCards(ctx, `on a phone, with Level open and set in ${name}`, { open: 'Level (2)', set: ['Level (2)'], least: 44 }));
				ctx.expect((await nameOf(ctx, 'level')).called, 'Level: 1, 2', 'it is called by both on a phone');
				await expectFits(ctx, 'an open card on a phone');
				// What closes is over the one that is pressed, and takes it up with it.
				// Pressed by the page, at places where that leaves it in part or whole behind the search
				// row: a tap here first scrolls to the middle.
				for (const left of [20, 45, 70, 95, 120]) {
					const places = await ctx.evaluate(`(() => {
						const [name, list, scroller] = [${filterButton('classes')}, ${filterList('level')}, ${one(ENTRIES)}];
						scroller.scrollTop += name.getBoundingClientRect().top - list.getBoundingClientRect().height - ${left};
						const at = name.getBoundingClientRect().top;
						name.click();
						return { pressed: at, list: list.hidden };
					})()`);
					await focused(ctx, `${filterList('classes')}.querySelector('input')`, 'the first value of Classes');
					await atRest(ctx, one(ENTRIES), 'The table');
					ctx.log(`pressed on a phone: ${JSON.stringify(places)}`);
					await expectNameInSight(ctx, 'classes', `once Level closed over it, which would leave it at ${left}px`);
					await tap(ctx, filterButton('level'), 'the name of Level');
					await focused(ctx, `[...${filterList('level')}.querySelectorAll('input')].find((el) => el.checked)`, 'the first ticked value of Level');
				}
				await tap(ctx, filterButton('level'), 'the name of Level');
				await until(() => ctx.evaluate(`${filterList('level')}.offsetParent === null`), OPEN_BOUND_MS, 'The name of Level did not close its list.');
				await expectCards(ctx, 'on a phone, with Level set and closed', { set: ['Level: 1, 2'], least: 44 });
				// Text so large that a count takes a line more at some of these sizes.
				const lines = [];
				for (const size of [30, 36, 42, 48, 54]) {
					await inLargeText(ctx, size, async () => {
						const where = `on a phone with text of ${size}px`;
						await tickIn(ctx, 'casting', [], tap);
						const all = await ctx.evaluate(`[...${filterList('casting')}.querySelectorAll('label')].map((el) => el.textContent)`);
						for (const value of [all.at(-1), all[0], all[0], all.at(-1)]) lines.push([size, await expectBoxStays(ctx, 'casting', value, tap, where)]);
						await tap(ctx, filterButton('casting'), 'the name of Casting time');
						await until(() => ctx.evaluate(`${filterList('casting')}.offsetParent === null`), OPEN_BOUND_MS, 'The name of Casting time did not close its list.');
						lines.push([size, 'closed', (await nameOf(ctx, 'casting')).high]);
					});
				}
				ctx.log(`how high the name of Casting time is, open and then closed with nothing ticked, by the size of its text: ${JSON.stringify(lines)}`);
			});
		},
	},
	{
		name: 'Charters at 1190px: six filters on one line, rows of one line, and More ticked, scrolled and closed',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, { width: 1190, height: 656 }, async () => {
				await openKind(ctx, 'Charter', click);
				await pointerAway(ctx);
				await filterPictures(ctx, 'charters', { key: 'cargo', values: ['Oil', 'Salt'] }, EDITOR, click);
				await pointerAway(ctx);
				await expectOneLine(ctx, 'over Charters', { words: ['Route', 'Season', 'Tonnage'], heads: ['Name', 'Route', 'Season', 'Tonnage', 'Cargo', 'Sealed', 'Book'] });
				const cells = await cellsOf(ctx);
				const read = [cells.find(({ value, cut }) => cut && value === REVISED), cells.find(({ value, cut }) => cut && ROUTES.includes(value)), cells.find(({ cut }) => !cut)];
				ctx.expect(read.map((cell) => cell !== undefined), [true, true, true], 'a book and a route that are cut are there to rest on, and one that fits');
				for (const cell of read) await expectRead(ctx, cell);

				// One value of each filter behind **More**, with the panel open throughout.
				await openMore(ctx, click);
				for (const [at, [key, value]] of [['cargo', 'Salt'], ['sealed', 'yes'], ['/book', REVISED]].entries()) {
					await tickIn(ctx, key, [], click);
					await tickHeld(ctx, key, [value], click, 'in the panel of More');
					ctx.expect(await moreSays(ctx), `More (${at + 1})`, `More counts ${key}`);
					await expectMoreLies(ctx, `with ${key} ticked`);
				}
				ctx.expect((await rowsIn(ctx)).toSorted(), ['Herring run', 'Lamp round'], 'the three filters leave what matches all of them');
				await closeList(ctx, '/book');
				await closeMore(ctx);
				await click(ctx, entryRow('Lamp round'), 'the row of Lamp round');
				await opened(ctx, 'Lamp round');
				await click(ctx, keyed('back'), 'the way back');
				await focused(ctx, entryRow('Lamp round'), 'the row it was opened from');
				ctx.expect([await moreSays(ctx), (await rowsIn(ctx)).length], ['More (3)', 2], 'the ticks behind More are kept through an entry');
				await click(ctx, button('Clear filters'), 'Clear filters');
			});
			// Low enough that the table scrolls and the panel does too.
			await inTab(ctx, { width: 1190, height: 260 }, async () => {
				await openKind(ctx, 'Charter', click);
				for (const scrolled of [false, true]) {
					const where = scrolled ? 'on a low tab, with the table scrolled' : 'on a low tab';
					await ctx.evaluate(`((el) => { el.scrollTop = ${scrolled ? 'el.scrollHeight' : '0'}; return true; })(${one(ENTRIES)})`);
					await atRest(ctx, one(ENTRIES), 'The table');
					ctx.expect((await ctx.evaluate(`${one(ENTRIES)}.scrollTop`)) > 0, scrolled, `the table is ${scrolled ? '' : 'not '}scrolled`);
					await openMore(ctx, click);
					await tickIn(ctx, '/book', [], click);
					const last = `[...${filterList('/book')}.querySelectorAll('input')].at(-1)`;
					for (let left = 20; left > 0 && !(await ctx.evaluate(focusOn(last))); left--) await press(ctx, 'ArrowDown');
					await atRest(ctx, one(ENTRIES), 'The table');
					await expectMoreLies(ctx, where);
					await inThemes(ctx, scrolled ? 'low-tab-scrolled' : 'low-tab', EDITOR, TWO_THEMES);
					const has = await ctx.evaluate(`(() => {
						const [panel, value] = [${MORE_PANEL}, ${last}.closest('label')].map((el) => el.getBoundingClientRect());
						return { focused: ${focusOn(last)}, over: value.top - panel.top, under: panel.bottom - value.bottom };
					})()`);
					ctx.log(`the last book ${where}: ${JSON.stringify(has)}`);
					ctx.expect([has.focused, has.over >= 0, has.under >= 0], [true, true, true], `the panel scrolls to the last value of Book, with room for its ring ${where}`);
					await closeList(ctx, '/book');
					await closeMore(ctx);
				}
			});
		},
	},
	{
		name: 'by keyboard alone: from the search to More, two ticks behind it, a row, its entry and back',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, { width: 1190 }, async () => {
				await openKind(ctx, 'Charter', click);
				await click(ctx, keyed('search'), 'the search');
				await tabUntil(ctx, focusOn(MORE), 'More');
				await press(ctx, 'Enter', { text: '\r' });
				await focused(ctx, filterButton('cargo'), 'the first filter behind More');
				await inThemes(ctx, 'ring-on-a-button', EDITOR, TWO_THEMES);
				await press(ctx, 'Space');
				const boxes = `[...(${filterList('cargo')}?.querySelectorAll('input') ?? [])]`;
				await focused(ctx, `${boxes}[0]`, 'the first value');
				await press(ctx, 'Space');
				await press(ctx, 'ArrowDown');
				await focused(ctx, `${boxes}[1]`, 'the next value');
				await inThemes(ctx, 'ring-on-a-box', EDITOR, TWO_THEMES);
				await press(ctx, 'Space');
				await until(async () => (await saidOf(ctx, 'cargo')) === 'Cargo: Bells, Herring', OPEN_BOUND_MS, 'The two values were not ticked.');
				await closeList(ctx, 'cargo');
				await closeMore(ctx);
				ctx.expect([await moreSays(ctx), (await rowsIn(ctx)).toSorted()], ['More (1)', ['Bell haul', 'Herring run']], 'one filter behind More is set, and two charters match');
				const first = `${found(`${ENTRIES} .sheetsmith-compendium-editor-entry`)}[0]`;
				const name = await ctx.evaluate(`${first}.textContent`);
				await tabUntil(ctx, focusOn(first), 'the first row');
				await press(ctx, 'Enter', { text: '\r' });
				await opened(ctx, name);
				await tabUntil(ctx, focusOn(keyed('back')), 'the way back', { shift: true });
				await press(ctx, 'Space');
				await focused(ctx, first, 'the row it was opened from');
				ctx.expect(await moreSays(ctx), 'More (1)', 'it is still set');
			});
		},
	},
	{
		name: 'how high three filters and More are over Relics on a tab of 720px, with none set and with all',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, { width: 720 }, async () => {
				await openKind(ctx, 'Relic', click);
				/**
				 * Pictured and measured in one theme, since a theme's own letters are of another
				 * width. Both are kept before anything is asked of them, so a failure leaves them.
				 */
				const pictured = async (state, name) => {
					let has = null;
					await pointerAway(ctx);
					await withThemeMatrix(ctx, async (combo) => {
						ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName(name, combo))}`);
						has = await overRows(ctx);
						ctx.log(`over Relics at 720px with ${state}: ${JSON.stringify(has)}`);
						ctx.log(`with ${state}: the buttons take ${has.buttonLines} lines, and Sort by is ${has.sortBy}; ${has.stays}px stays in view and leaves ${has.leaves}px; at ${has.rowHigh}px a row that is ${has.rowsFit} rows, and ${has.rowsFitAsOpened} as it opens; ${has.rowsSeen} rows are seen`);
					}, { combos: combinations([THEMES[0]], ['light']) });
					ctx.expect(has.filtersShown, true, `the filters are in sight with ${state}, on a tab of ${has.tab}px, which is wide from 720`);
					ctx.expect([has.words.length, has.past], [4, []], `three filters and More are there and end inside the table, with ${state}`);
					ctx.expect(has.beside === 0 ? Math.abs(has.search - has.table) <= 1 : has.beside === 4 && has.search >= 199.5, true, `the search has its line alone, or 200px beside all of them, with ${state}`);
					ctx.expect(has.sortBy, 'not there', `Sort by is not in the row, with ${state}`);
					await expectFits(ctx, `Relics with ${state}`);
					return has;
				};
				const rest = await pictured('nothing set', 'relics-720-none-set');
				ctx.expect(await wordsInOrder(ctx), ['Rank', 'Slot', 'Weight', 'More'], "they are the first three in the kind's order, and More");
				await openMore(ctx, click);
				ctx.expect(
					await ctx.evaluate(`[...${MORE_PANEL}.querySelectorAll('button, select')].filter((el) => el.offsetParent !== null).map((el) => (el.matches('select') ? 'Sort by' : el.textContent))`),
					['Attuned', 'Origin', 'Charges', 'Tags', 'Book', 'Sort by'],
					"the rest are behind it in the kind's order, then Book, and Sort by where fields have no heading",
				);
				await pointerAway(ctx);
				await inThemes(ctx, 'relics-720-panel', EDITOR, TWO_THEMES);
				await closeMore(ctx);
				for (const [key, values] of Object.entries(RELIC_TICKS)) {
					await tickIn(ctx, key, values, click);
					await closeList(ctx, key);
				}
				await closeMore(ctx);
				ctx.expect([(await saysOver(ctx)).startsWith('2 of 5 relics match'), await moreSays(ctx)], [true, 'More (5)'], 'every filter is set, five of them behind More, and two relics match them all');
				const set = await pictured('every filter set', 'relics-720-all-set');
				ctx.expect([set.buttonLines, set.search, set.stays], [rest.buttonLines, rest.search, rest.stays], 'the search and what stays in view are as they were with nothing set');
			});
		},
	},
	{
		name: 'the focus goes to what leads on as the tab turns narrow and wide, from More, a button behind it and Sort by',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, { width: 800 }, async () => {
				// Which has more fields than columns, so Sort by is there at every width.
				await openKind(ctx, 'Relic', click);
				await click(ctx, keyed('search'), 'the search');
				await tabUntil(ctx, focusOn(MORE), 'More');
				await tabTo(ctx, 640);
				await focused(ctx, keyed('filter'), 'Filter, from More');
				await press(ctx, 'Enter', { text: '\r' });
				for (const [key, what] of [['menu sort', 'Sort by'], ['filter attuned', 'a button that goes behind More']]) {
					await tabUntil(ctx, focusOn(keyed(key)), what);
					await tabTo(ctx, 800);
					await focused(ctx, MORE, `More, from ${what}`);
					await tabTo(ctx, 640);
					await focused(ctx, keyed('filter'), 'Filter, from More with the filters in sight');
				}
				await tabUntil(ctx, focusOn(filterButton('slot')), 'the second filter');
				for (const width of [800, 640]) {
					await tabTo(ctx, width);
					await focused(ctx, filterButton('slot'), `the second filter, which is in sight at ${width}px too`);
				}
				await click(ctx, keyed('filter'), 'Filter');
			});
		},
	},
	{
		name: 'a kind with no entries and no fields leads with Add field, in its table and on its page',
		async run(ctx) {
			// The runner puts the file back after the check.
			await outside(ctx, SYSTEM_FILE, withOmen());
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, {}, () => expectAddField(ctx, click, 'desktop', EDITOR));
			await onPhone(ctx, async () => {
				await openGame(ctx, TIDEWATER);
				await expectAddField(ctx, tap, 'phone', 'document.body');
			});
		},
	},
	{
		name: 'a listed book opens in one press, and each tab has as many rows as its count',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, {}, async () => {
				ctx.log(JSON.stringify(await listed(ctx)));
				ctx.expect((await listed(ctx)).length, 6, 'all six books are listed');
				await openBook(ctx, 'core-rules', 'Core rules', click);
				ctx.expect(await current(ctx), ['book core-rules'], 'its row alone is the open one');
				const tabs = await tabsOf(ctx);
				ctx.expect(tabs.map(([name, count]) => [name, count]), [['Spells', 3], ['Species', 3], ['Feats', 4], ['Rumors', 3], ['Relics', 5]], 'it has a tab for each kind it holds');
				for (const kind of ['spell', 'species', 'feats', 'rumor', 'relic']) {
					await click(ctx, keyed(`tab ${kind}`), `the tab of ${kind}`);
					await until(() => ctx.evaluate(`${keyed(`tab ${kind}`)}.getAttribute('aria-selected') === 'true'`), OPEN_BOUND_MS, `The tab of ${kind} did not open.`);
					const [, count] = (await tabsOf(ctx)).find(([, , open]) => open);
					ctx.expect((await rowsIn(ctx)).length, count, `the tab of ${kind} has as many rows as it says`);
				}
				await openBook(ctx, 'blank-pages', 'Blank pages', click);
				ctx.expect(await ctx.evaluate(`${one(ENTRIES)}.textContent.includes('Blank pages has no entries yet.')`), true, 'an empty book says so');
			});
		},
	},
	{
		name: 'an entry far down a book goes back to its row, with the sort, the search and the scroll',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, {}, async () => {
				await openBook(ctx, 'bestiary', 'Bestiary', click);
				await click(ctx, keyed('sort level'), 'the heading Level');
				await click(ctx, keyed('search'), 'the search');
				await type(ctx, 'e');
				await until(async () => (await saysOver(ctx)).includes(' of 400 creatures match'), OPEN_BOUND_MS, 'The search left nothing out.');
				ctx.log(await saysOver(ctx));
				await click(ctx, keyed('more'), 'Show more');
				await until(async () => (await rowsIn(ctx)).length > 100, OPEN_BOUND_MS, 'Show more showed no more.');
				const far = `${found(`${ENTRIES} .sheetsmith-compendium-editor-entry`)}[140]`;
				// In the middle, where a press finds it without scrolling to it.
				await ctx.evaluate(`(() => { ${far}.scrollIntoView({ block: 'center' }); return true; })()`);
				const place = () =>
					ctx.evaluate(`({
						scroll: Math.round(${one(ENTRIES)}.scrollTop),
						sorted: ${keyed('sort level')}?.closest('th').getAttribute('aria-sort') ?? null,
						search: ${keyed('search')}?.value ?? null,
						rows: ${found(`${ENTRIES} .sheetsmith-compendium-editor-entry`)}.map((el) => el.textContent),
					})`);
				const before = await place();
				ctx.log(`${before.rows.length} rows, scrolled ${before.scroll}px, sorted ${before.sorted}`);
				ctx.expect([before.scroll > 0, before.sorted, before.search], [true, 'ascending', 'e'], 'it is sorted, searched and scrolled');
				await click(ctx, far, `the row of ${before.rows[140]}`);
				await opened(ctx, before.rows[140]);
				ctx.expect(await current(ctx), ['book bestiary'], 'the book is still the open one on the left');
				await click(ctx, keyed('back'), 'Back to Bestiary');
				await tableOpened(ctx, 'Bestiary');
				await focused(ctx, far, 'the row');
				ctx.expect(await place(), before, 'everything is as it was left');
			});
		},
	},
	{
		name: 'by keyboard alone: a book, its tabs, an entry and back, the page of all books, and allowing editing',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, {}, async () => {
				await ctx.evaluate(`(() => { ${keyed('games')}.focus(); return true; })()`);
				await tabUntil(ctx, focusOn(bookRow('core-rules')), 'the row of Core rules');
				await press(ctx, 'Space');
				await tableOpened(ctx, 'Core rules');
				ctx.expect(await ctx.evaluate(focusOn(bookRow('core-rules'))), true, 'focus stays on the row of the book');
				await tabUntil(ctx, focusOn(keyed('tab spell')), 'the tab of Spells');
				await press(ctx, 'ArrowRight');
				await focused(ctx, keyed('tab species'), 'the next tab');
				await press(ctx, 'ArrowLeft');
				await focused(ctx, keyed('tab spell'), 'the tab before');
				await press(ctx, 'ArrowLeft');
				await focused(ctx, keyed('tab relic'), 'the last tab, round the end');
				ctx.expect((await tabsOf(ctx)).filter(([, , open]) => open).map(([name]) => name), ['Relics'], 'and that one is open');

				const second = `${found(`${ENTRIES} .sheetsmith-compendium-editor-entry`)}[1]`;
				const name = await ctx.evaluate(`${second}.textContent`);
				await tabUntil(ctx, focusOn(second), 'the second row');
				await press(ctx, 'Enter', { text: '\r' });
				await opened(ctx, name);
				await tabUntil(ctx, focusOn(keyed('back')), 'the way back', { shift: true });
				await press(ctx, 'Space');
				await focused(ctx, second, 'the row it was opened from');

				await tabUntil(ctx, focusOn(keyed('books')), 'the heading Books', { shift: true });
				await press(ctx, 'Space');
				await opened(ctx, 'Books');
				await tabUntil(ctx, focusOn(pageKeyed('book my-table')), 'the name of My table');
				await press(ctx, 'Enter', { text: '\r' });
				await tableOpened(ctx, 'My table');
				ctx.expect(await ctx.evaluate(`document.activeElement?.textContent`), 'My table', 'focus is on the name of the book');

				/** **Allow editing** in the menu of the book, by its keys. */
				const allow = () =>
					withPageMenus(ctx, async () => {
						await tabUntil(ctx, focusOn(keyed('book-more')), 'the menu of My table');
						await press(ctx, 'Enter', { text: '\r' });
						const item = "[...document.querySelectorAll('.menu .menu-item')].find((el) => el.querySelector('.menu-item-title')?.textContent === 'Allow editing')";
						await until(() => ctx.evaluate(`${item} !== undefined`), OPEN_BOUND_MS, 'The menu did not open.');
						for (let left = 12; left > 0 && !(await ctx.evaluate(`${item}.classList.contains('selected')`)); left--) {
							await press(ctx, 'ArrowDown');
							await wait(120);
						}
						await press(ctx, 'Enter', { text: '\r' });
					});
				await allow();
				await until(() => ctx.evaluate(`${ALLOW} !== undefined`), OPEN_BOUND_MS, 'Allowing editing asked nothing.');
				await tabUntil(ctx, focusOn(ALLOW), 'Allow editing in the question');
				await press(ctx, 'Space');
				await until(async () => (await marks(ctx)).own.length === 1, OPEN_BOUND_MS, 'My table was not marked.');
				ctx.expect((await marks(ctx)).own, [`${layout.SYSTEM}/my-table`], 'editing is allowed');
				await focused(ctx, keyed('book-more'), 'the menu of My table');
				await allow();
				await until(async () => (await marks(ctx)).own.length === 0, OPEN_BOUND_MS, 'The mark was not taken back at once.');
				ctx.expect(await ctx.evaluate("document.querySelector('.modal') === null"), true, 'taking it back asks nothing');
			});
		},
	},
	{
		name: 'twelve books: see all, one beyond the sixth, and an update that asks and comes back to the book',
		async run(ctx) {
			await openGame(ctx, UNDERTOW);
			await inTab(ctx, {}, async () => {
				ctx.expect(await ctx.evaluate(`${keyed('books')}.getAttribute('aria-label')`), 'Books, see all 12', 'the heading says how many there are');
				ctx.expect(
					await listed(ctx),
					['Almanac, read-only, 3 entries', 'Bell songs, read-only, 2 entries', 'Core rules, read-only, 9 entries', 'Deep charts of the outer banks, with soundings, read-only, 2 entries', 'Empty shelf, read-only, 0 entries', 'House rules, read-only, 3 entries'],
					'six of them are listed',
				);
				await openBooksPage(ctx, click);
				ctx.expect((await pageText(ctx)).includes('12 books in Undertow library'), true, 'the page counts them');
				const house = await rowOf(ctx, 'house-rules');
				ctx.log(house);
				ctx.expect(house.includes('1 in Core rules · 1 in Gull spells'), true, 'it says what a book replaces, and where');
				const night = await rowOf(ctx, 'night-notes');
				ctx.expect(['homebrew/night-notes.sheetbook', 'homebrew/night-notes-more.sheetbook'].filter((file) => !night.includes(file)), [], 'and each file of one in two');

				await openFromAll(ctx, 'old-spells', 'Old spells', click);
				ctx.expect((await listed(ctx)).at(-1), 'Old spells, read-only, 2 entries', 'the open book is listed sixth');
				ctx.expect((await listed(ctx)).length, 6, 'and there are still six');
				ctx.expect(await lineOf(ctx), 'Read-only · 2 entries, all replaced', 'it says that all of it is replaced');
				ctx.expect(await notes(ctx), { 'Eel light': 'Replaced by Tide spells', 'Kelp knot': 'Replaced by Tide spells' }, 'and each row says by which book');
				ctx.expect(await saysOver(ctx), '', 'with no line over them that says it again');

				await openFromAll(ctx, 'gull-spells', 'Gull spells', click);
				ctx.expect(await lineOf(ctx), 'Read-only · from gull-spells.json · 5 entries', 'an imported book names its file');
				const before = noteBytes(ctx, GULL_SPELLS);
				let byKeys = true;
				const update = async () => {
					// The first time by its key, and then with the mouse.
					if (byKeys) {
						await tabUntil(ctx, focusOn(keyed('update')), 'Update from a file');
						await press(ctx, 'Space');
					} else await click(ctx, keyed('update'), 'Update from a file');
					byKeys = false;
					await hand(ctx, 'gull-spells.json', noteBytes(ctx, inVault(books.SOURCE)));
					await until(async () => (await stateLine(ctx)) !== '', OPEN_BOUND_MS, 'The page of the update counts nothing.');
					ctx.expect(await stateLine(ctx), '1 new, 1 changed, 0 not in this file.', 'it counts what changes');
					await click(ctx, button('Update'), 'Update');
					const question = "[...document.querySelectorAll('.modal')].find((el) => el.textContent.includes('Update Gull spells?'))";
					await until(() => ctx.evaluate(`${question} !== undefined`), OPEN_BOUND_MS, 'The update asked nothing.');
					ctx.log(await ctx.evaluate(`${question}.textContent`));
					expectBytes(noteBytes(ctx, GULL_SPELLS), before, 'nothing is written before the answer');
					await click(ctx, `[...${question}.querySelectorAll('button')].find((el) => el.textContent === 'Update')`, 'Update in the question');
					await writtenOnce(ctx, GULL_SPELLS, before);
					await opened(ctx, 'Updated Gull spells');
				};
				await update();
				await click(ctx, button('Undo'), 'Undo');
				await until(() => noteBytes(ctx, GULL_SPELLS).equals(before), OPEN_BOUND_MS, 'Undo did not give the file back byte for byte.');
				await opened(ctx, 'Gull spells is as it was');
				await click(ctx, keyed('back'), 'the way back');
				await tableOpened(ctx, 'Gull spells');
				ctx.expect((await rowsIn(ctx)).length, 5, 'the way back leads to the book, as it was');
				await update();
				await click(ctx, button('Show the entries'), 'Show the entries');
				await tableOpened(ctx, 'Gull spells');
				ctx.expect((await rowsIn(ctx)).length, 6, 'Show the entries leads to the book, with the new one');
				await focused(ctx, `${found(`${ENTRIES} .sheetsmith-compendium-editor-entry`)}[0]`, 'its first row');
			});
		},
	},
	{
		name: 'a new book is a file only once it is saved, and takes its first entry',
		async run(ctx) {
			const file = 'homebrew/harbor-talk.sheetbook';
			const isThere = () => existsSync(join(ctx.vault, NEW_BOOK));
			const bytesOf = (entries) => Buffer.from(`${JSON.stringify({ book: { id: 'harbor-talk', name: 'Harbor talk' }, entries }, null, 2)}\n`);
			try {
				await openGame(ctx, UNDERTOW);
				await inTab(ctx, {}, async () => {
					await openBooksPage(ctx, click);
					await click(ctx, pageKeyed('new-book'), 'New book');
					await focused(ctx, "document.querySelector('.modal input')", 'the box of the window');
					await type(ctx, 'Harbor talk');
					await until(() => ctx.evaluate(`document.querySelector('.modal').textContent.includes('Saves to ${file}')`), OPEN_BOUND_MS, 'The window did not say where it is saved.');
					await wait(1000);
					ctx.expect(isThere(), false, 'nothing is made before Save');
					ctx.log(`shot: ${await ctx.shotOf("document.querySelector('.modal')", 'window')}`);
					const create = await heldCreate(ctx);
					try {
						await click(ctx, "[...document.querySelectorAll('.modal button')].find((el) => el.textContent === 'Save')", 'Save');
						await until(create.asked, OPEN_BOUND_MS, 'Save wrote nothing.');
						await press(ctx, 'Escape');
						await wait(500);
						ctx.expect(
							await ctx.evaluate("[document.querySelector('.modal input')?.value, [...document.querySelectorAll('.modal button')].find((el) => el.textContent === 'Cancel')?.disabled]"),
							['Harbor talk', true],
							'Escape leaves the window as it is while the book is being written, and Cancel is off',
						);
					} finally {
						await create.go();
					}
					await inApp(ctx, NEW_BOOK);
					ctx.expect(await ctx.evaluate("document.querySelector('.modal') === null"), true, 'the window is gone once it is written');
					await tableOpened(ctx, 'Harbor talk');
					expectBytes(await settle(ctx, NEW_BOOK), bytesOf([]), 'the file is a book with nothing in it');
					ctx.expect((await marks(ctx)).own, ofUndertow('harbor-talk'), "it is the user's");
					await focused(ctx, keyed('new-entry'), 'New entry');
					ctx.expect(await ctx.evaluate(`${keyed('books')}.getAttribute('aria-label')`), 'Books, see all 13', 'and thirteen are counted');
					ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'empty')}`);

					await chooseIn(ctx, 'new-entry', 'New spell', click);
					await opened(ctx, 'New spell');
					ctx.expect((await savesTo(ctx)).includes('Harbor talk'), true, 'its first entry goes into it');
					await fill(ctx, 'name', 'Pier song', click);
					await fill(ctx, 'field-level', '2', click);
					expectBytes(await save(ctx, NEW_BOOK, click), bytesOf([{ id: 'pier-song', kind: 'spell', name: 'Pier song', fields: { level: 2 } }]), 'the file has that entry and nothing else new');
					await click(ctx, keyed('back'), 'Back to Harbor talk');
					await focused(ctx, entryRow('Pier song'), 'the row of the entry');
					ctx.expect(await tabsOf(ctx), [['Spells', 1, true]], 'the book has its first tab');
				});
			} finally {
				rmSync(join(ctx.vault, NEW_BOOK), { force: true });
				await until(() => ctx.evaluate(`app.vault.getFileByPath(${JSON.stringify(NEW_BOOK)}) === null`), OPEN_BOUND_MS, 'The app still has the book that was made.');
			}
		},
	},
	{
		name: 'an entry of a kind the book has none of starts from its page, and brings its tab',
		own: ofUndertow('bell-songs'),
		async run(ctx) {
			await openGame(ctx, UNDERTOW);
			await inTab(ctx, {}, async () => {
				await openBook(ctx, 'bell-songs', 'Bell songs', click);
				ctx.expect(await tabsOf(ctx), [['Spells', 2, true]], 'the book holds only spells');
				ctx.expect(
					await menuOf(ctx, 'book-more', click),
					['New relic', 'New feats', 'New species', 'New rumor', 'New creature', 'New boat', 'New vow', 'Allow editing (on)'],
					'its menu offers each other kind, over Allow editing',
				);
				const before = noteBytes(ctx, BELL_SONGS);
				await chooseIn(ctx, 'book-more', 'New relic', click);
				await opened(ctx, 'New relic');
				ctx.expect((await savesTo(ctx)).includes('Bell songs'), true, 'it goes into this book');
				await fill(ctx, 'name', 'Cracked clapper', click);
				const after = JSON.parse((await save(ctx, BELL_SONGS, click)).toString('utf8'));
				ctx.expect(after.entries.slice(0, -1), JSON.parse(before.toString('utf8')).entries, 'what was in the book is as it was');
				ctx.expect([after.entries.at(-1).kind, after.entries.at(-1).name], ['relic', 'Cracked clapper'], 'and the entry is in it');
				await click(ctx, keyed('back'), 'Back to Bell songs');
				await focused(ctx, entryRow('Cracked clapper'), 'the row of the entry');
				ctx.expect(await tabsOf(ctx), [['Spells', 2, false], ['Relics', 1, true]], 'its tab is there, and open');
				ctx.expect((await menuOf(ctx, 'book-more', click)).includes('New relic'), false, 'and the menu has it no more');
				ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'new-tab')}`);
			});
		},
	},
	{
		name: 'the left side in a column 618px high, with twelve books and eight kinds',
		async run(ctx) {
			await openGame(ctx, UNDERTOW);
			await inTab(ctx, { height: 618 }, async () => {
				await pointerAway(ctx);
				const room = await ctx.evaluate(`(() => {
					const inside = (el, box) => ((a, b) => a.top >= b.top - 1 && a.bottom <= b.bottom + 1)(el.getBoundingClientRect(), box.getBoundingClientRect());
					const kinds = ${one('.sheetsmith-compendium-editor-kinds')};
					const scroller = ${one('.sheetsmith-compendium-editor-scroller')};
					return {
						kinds: [...kinds.children].filter((el) => inside(el, kinds)).length,
						// What says that there are more, where one is cut.
						fades: Number(getComputedStyle(kinds.parentElement, '::after').opacity) > 0,
						of: kinds.children.length,
						add: inside(${keyed('add-kind')}, scroller),
						books: ${found(`${SIDE} [data-key^="book "]`)}.filter((el) => inside(el, scroller)).length,
						import: inside(${found(`${SIDE} [data-key="import-book"]`)}[0], scroller),
						all: ${keyed('books')}.textContent,
						// The lines of the longest name, which takes its room from the kinds.
						lines: ((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)))(${bookRow('deep-charts')}.firstElementChild),
						// How much of the first kind that is cut is in sight, in pixels, and so under the fade.
						next: [...kinds.children].filter((el) => !inside(el, kinds)).slice(0, 1).map((el) => Math.round(kinds.getBoundingClientRect().bottom - el.getBoundingClientRect().top))[0] ?? null,
						row: Math.round(kinds.firstElementChild.getBoundingClientRect().height),
						kindsHigh: Math.round(kinds.getBoundingClientRect().height),
						scrolled: scroller.scrollTop,
						scrolls: scroller.scrollHeight - scroller.clientHeight,
					};
				})()`);
				ctx.log(`whole in sight as it opens: ${JSON.stringify(room)}`);
				await inThemes(ctx, 'left-side-618', one(SIDE));
				ctx.expect([room.add, room.scrolled, room.of], [true, 0, 8], 'Add kind is in sight as it opens, with nothing scrolled');
				ctx.expect([room.all.includes('12'), room.lines], [true, 3], 'there are twelve books, and one of them has a name on three lines');
				// Six before **Variables** took a row over them (`docs/features/compendium-variables.md`).
				ctx.expect(room.kinds >= 5, true, `at least five of the eight kinds are whole, and ${room.kinds} are`);
				ctx.expect(room.kinds === 8 || (room.next > 0 && room.fades), true, 'and the next one shows under the fade');

				// By a wheel over the list, as a reader gets to the rest of it.
				const list = await ctx.evaluate(`(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(${one('.sheetsmith-compendium-editor-kinds')}.getBoundingClientRect())`);
				await ctx.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...list, deltaX: 0, deltaY: 400 });
				await until(
					() => ctx.evaluate(`((list, last) => last.getBoundingClientRect().bottom <= list.getBoundingClientRect().bottom + 1)(${one('.sheetsmith-compendium-editor-kinds')}, ${one('.sheetsmith-compendium-editor-kinds')}.lastElementChild)`),
					OPEN_BOUND_MS,
					'The list did not scroll to the last kind.',
				);
				const after = await ctx.evaluate(`((scroller, add) => ({ side: scroller.scrollTop, add: add.bottom <= scroller.getBoundingClientRect().bottom && add.top >= scroller.getBoundingClientRect().top }))(${one('.sheetsmith-compendium-editor-scroller')}, ${keyed('add-kind')}.getBoundingClientRect())`);
				ctx.expect(after, { side: 0, add: true }, 'the last kind is reached in the list alone, with Add kind still in sight');
				await pointerAway(ctx);
			});
		},
	},
	{
		name: 'the cells of the three tables can be read, and start on the line of the name',
		own: ofUndertow('bell-songs'),
		async run(ctx) {
			await openGame(ctx, UNDERTOW);
			await inTab(ctx, { height: 760 }, async () => {
				await openBooksPage(ctx, click);
				await withThemeMatrix(ctx, async ({ name }) => {
					await pointerAway(ctx);
					const rows = await expectDrawn(ctx, `the page of all books in ${name}`);
					const kinds = { ordinary: 'Almanac', 'one that may be edited': 'Bell songs', 'one that was imported': 'Gull spells', 'a name that wraps': 'Deep charts of the outer banks, with soundings' };
					ctx.log(`off the name in ${name}: ${JSON.stringify(Object.fromEntries(Object.entries(kinds).map(([kind, book]) => [kind, rows[book].off])))}`);
					ctx.expect(rows[kinds['a name that wraps']].lines > 1, true, 'the long name is on more than one line');
					await hoverAt(ctx, pageKeyed('book almanac'), 'the row of Almanac');
					await expectDrawn(ctx, `the page of all books in ${name}, with the pointer on a row`);
				});
				await openBook(ctx, 'core-rules', 'Core rules', click);
				ctx.expect(await notes(ctx), { 'Slow lantern': 'Replaced by House rules' }, 'the replaced entry names only the book');
				await withThemeMatrix(ctx, async ({ name }) => {
					await pointerAway(ctx);
					await expectDrawn(ctx, `the table of a book in ${name}`);
					await hoverAt(ctx, entryRow('Slow lantern'), 'the row of Slow lantern');
					await expectDrawn(ctx, `the table of a book in ${name}, with the pointer on the replaced one`);
				});
				await click(ctx, `${found(`${SIDE} [data-key="kind spell"]`)}[0]`, 'the row of Spells');
				await tableOpened(ctx, 'Spells');
				await withThemeMatrix(ctx, async ({ name }) => {
					await pointerAway(ctx);
					await expectDrawn(ctx, `the table of a kind in ${name}`);
				});
			});
		},
	},
	{
		name: 'the measures of the two pictures, on a desktop in the default theme',
		own: ofUndertow('bell-songs'),
		async run(ctx) {
			await openGame(ctx, UNDERTOW);
			await inTab(ctx, { width: 1190, height: 656 }, () =>
				withThemeMatrix(ctx, async ({ name }) => {
					await openBook(ctx, 'core-rules', 'Core rules', click);
					await pointerAway(ctx);
					expectMeasures(ctx, await overTable(ctx), `a book in ${name}`);
					const rows = { book: await oneLineRows(ctx) };
					const plus = await ctx.evaluate(`(() => {
						${MIDDLE}
						const starts = (el) => tenth(el.getBoundingClientRect().left + el.clientLeft + parseFloat(getComputedStyle(el).paddingLeft));
						const names = [...${EDITOR}.querySelectorAll('${SIDE} li > .sheetsmith-compendium-editor-line-row:not([aria-current]) > span:first-child')].map((el) => tenth(textBox(el).left));
						return { names: [...new Set(names)], signs: ['add-kind', 'import-book'].map((key) => seen('${SIDE} [data-key="' + key + '"]')).map((el) => [starts(el), getComputedStyle(el, '::before').content.startsWith('"+"')]) };
					})()`);
					ctx.log(`the names on the left and the plus signs in ${name}: ${JSON.stringify(plus)}`);
					ctx.expect(plus.signs.filter(([at, sign]) => !sign || plus.names.some((left) => Math.abs(left - at) > 1)), [], 'each plus sign starts where the names over it do');

					await click(ctx, `${found(`${SIDE} [data-key="kind spell"]`)}[0]`, 'the row of Spells');
					await tableOpened(ctx, 'Spells');
					await pointerAway(ctx);
					rows.kind = await oneLineRows(ctx);
					ctx.log(`rows of one line in ${name}: ${JSON.stringify(rows)}`);
					for (const [of, heights] of Object.entries(rows)) ctx.expect([heights.length > 0, heights.filter((high) => !isOneLine(high))], [true, []], `a row of one line in the table of a ${of} is about 32px high`);

					await openBooksPage(ctx, click);
					await pointerAway(ctx);
					expectMeasures(
						ctx,
						await ctx.evaluate(`(() => { ${MIDDLE}
							return { titleToLine: tenth(middle(seen('.sheetsmith-compendium-editor-books-body > .sheetsmith-compendium-editor-note')) - middle(seen('.sheetsmith-compendium-editor-page .sheetsmith-compendium-editor-title'))) }; })()`),
						`the page of all books in ${name}`,
					);
					const columns = await ctx.evaluate(`((table) => [...table.querySelectorAll('thead th')].map((el) => Math.round((el.getBoundingClientRect().width / table.getBoundingClientRect().width) * 1000) / 10))(${one('.sheetsmith-compendium-editor-all-books table')})`);
					ctx.log(`the columns of the page of all books in ${name}, in percent: ${columns.join(', ')}`);
					ctx.expect([Math.abs(columns[0] - 26) <= 1, Math.abs(columns[1] - 36) <= 1, Math.max(...columns) === columns[1]], [true, true, true], 'Holds is the widest, about 36%, and Name about 26%');
				}, { combos: combinations([THEMES[0]]) }));
		},
	},
	{
		name: 'the search row has a line only while rows are behind it, and nothing moves as it comes',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, {}, async () => {
				await openBook(ctx, 'bestiary', 'Bestiary', click);
				const scrollTo = async (at) => {
					await ctx.evaluate(`(() => { ${one(ENTRIES)}.scrollTo({ top: ${at} }); return true; })()`);
					await atRest(ctx, one(ENTRIES), 'The table');
				};
				const through = async (where) => {
					await scrollTo(0);
					const rest = await searchLine(ctx);
					await scrollTo(400);
					const behind = await searchLine(ctx);
					ctx.log(`the line under the search row ${where}: ${JSON.stringify({ rest, behind })}`);
					ctx.expect([rest.seen, behind.seen], [false, true], `it is not there at rest and is with rows behind it, ${where}`);
					ctx.expect({ ...behind, seen: false }, rest, `and nothing moved, ${where}`);
				};
				await withThemeMatrix(ctx, ({ name }) => through(`in ${name}`));
				await inForcedColors(ctx, () => through('in forced colors'));
				await scrollTo(0);
			});
		},
	},
	{
		name: 'the pages of books on desktop, in the four themes',
		own: ofUndertow('bell-songs'),
		async run(ctx) {
			await openGame(ctx, UNDERTOW);
			await inTab(ctx, { height: 760 }, async () => {
				const heads = {};
				for (const [name, open, main = null] of SCREENS) {
					await open(ctx, click);
					await pointerAway(ctx);
					await expectWhole(ctx, name);
					heads[name] = await headAt(ctx);
					if (name === 'all-books') {
						await withThemeMatrix(ctx, (combo) => expectItems(ctx, `desktop in ${combo.name}`));
						ctx.expect([await editingOf(ctx, 'almanac'), await editingOf(ctx, 'bell-songs')], ['Read-only', 'Allowed'], 'each row says whether its book may be edited');
						ctx.expect(await ctx.evaluate(`${found('.sheetsmith-compendium-editor-page tbody :is(button, input, select, a)')}.filter((el) => !el.matches('.sheetsmith-compendium-editor-entry')).length`), 0, 'and has no control but its name');
					}
					await inThemes(ctx, name, EDITOR);
					await expectScreenMain(ctx, main, name);
					if (name === 'all-books') await inThemes(ctx, 'editing-column', EDITING_COLUMN);
				}
				ctx.log(`the name and the line under it: ${JSON.stringify(heads)}`);
				ctx.expect(heads['all-books'], heads.book, "the page of all books starts where a book's does");
			});
		},
	},
	{
		name: 'two ticks of one filter, kept through an entry and back, over a kind and over its book',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, {}, async () => {
				const CREWED = ['Back before supper', 'Nine days of fog', SLOW_BOAT, 'The lantern run'];
				for (const [where, open, first] of [
					['the kind', () => openKind(ctx, 'Voyage', click), ['Season', 'Crew', 'Ports', 'More']],
					['the book', () => openBook(ctx, 'voyages', 'Voyages', click), ['Season', 'Crew', 'Ports', 'Escorted']],
				]) {
					await open();
					ctx.expect(await wordsInOrder(ctx), first, `nothing is set, over ${where}`);
					await tickIn(ctx, 'crew', ['2', '4'], click);
					ctx.expect(await saidOf(ctx, 'crew'), 'Crew: 2, 4', `the button is called by both, over ${where}`);
					ctx.expect((await rowsIn(ctx)).toSorted(), CREWED, `the entries of both are listed, over ${where}`);
					ctx.expect((await saysOver(ctx)).startsWith('4 of 6 voyages match'), true, `the line says how many, over ${where}`);
					await closeList(ctx, 'crew');
					ctx.expect([(await wordsOf(ctx)).crew, await saidOf(ctx, 'crew')], ['Crew (2)', 'Crew: 2, 4'], `the button counts both once its list is closed, and is still called by them, over ${where}`);
					await click(ctx, entryRow('The lantern run'), 'the row of The lantern run');
					await opened(ctx, 'The lantern run');
					await click(ctx, keyed('back'), 'the way back');
					await focused(ctx, entryRow('The lantern run'), 'the row it was opened from');
					ctx.expect([(await wordsOf(ctx)).crew, (await rowsIn(ctx)).length], ['Crew (2)', 4], `both are still ticked, over ${where}`);
				}
			});
		},
	},
	{
		name: 'by keyboard alone: from the search to a filter, two ticks, a row, its entry and back',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, {}, async () => {
				await openKind(ctx, 'Voyage', click);
				await click(ctx, keyed('search'), 'the search');
				await tabUntil(ctx, focusOn(filterButton('crew')), 'the filter Crew');
				await press(ctx, 'Space');
				const boxes = `[...(${filterList('crew')}?.querySelectorAll('input') ?? [])]`;
				await focused(ctx, `${boxes}[0]`, 'the first value');
				await press(ctx, 'Space');
				await press(ctx, 'ArrowDown');
				await focused(ctx, `${boxes}[1]`, 'the next value');
				await press(ctx, 'Space');
				await until(async () => (await saidOf(ctx, 'crew')) === 'Crew: 2, 4', OPEN_BOUND_MS, 'The two values were not ticked.');
				ctx.expect(await ctx.evaluate(focusOn(`${boxes}[1]`)), true, 'focus stays on the box that was ticked');
				await press(ctx, 'Escape');
				await focused(ctx, filterButton('crew'), 'the filter Crew');
				ctx.expect([await ctx.evaluate(`${boxes}.some((el) => el.offsetParent !== null)`), await ctx.evaluate(`${keyed('search')} !== undefined`), (await rowsIn(ctx)).length], [false, true, 4], 'the list is closed, and the tab is as it was');
				const first = `${found(`${ENTRIES} .sheetsmith-compendium-editor-entry`)}[0]`;
				const name = await ctx.evaluate(`${first}.textContent`);
				await tabUntil(ctx, focusOn(first), 'the first row');
				await press(ctx, 'Enter', { text: '\r' });
				await opened(ctx, name);
				await tabUntil(ctx, focusOn(keyed('back')), 'the way back', { shift: true });
				await press(ctx, 'Space');
				await focused(ctx, first, 'the row it was opened from');
			});
		},
	},
	{
		name: 'the filters stand beside the search where all of them fit, under it where they do not, and stay in view',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			const width = await justFits(ctx, () => openBook(ctx, 'voyages', 'Voyages', click), 'over the book');
			const line = async (where) => {
				await tickIn(ctx, 'season', ['Autumn'], click);
				await closeList(ctx, 'season');
				ctx.expect([(await saysOver(ctx)).startsWith('2 of 6 voyages match'), await ctx.evaluate(`${one(`${ENTRIES} .sheetsmith-compendium-editor-shows`)}.contains(${button('Clear filters')})`)], [true, true], `the count and Clear filters are over the table ${where}`);
				const has = await filterRow(ctx);
				await click(ctx, button('Clear filters'), 'Clear filters');
				return has;
			};
			await inTab(ctx, { width: width + 1 }, async () => {
				const has = await filterRow(ctx);
				expectRow(ctx, has, 'where they just fit');
				ctx.expect(has.beside, has.parts, 'all of them are beside the search');
				const ticked = await line('where they just fit');
				expectRow(ctx, ticked, 'where one is set');
				ctx.expect([ticked.beside, Math.abs(ticked.search - has.search) <= 0.5], [has.parts, true], 'they stay beside it with one set, and it is as wide');
			});
			await inTab(ctx, { width: width - 3 }, async () => {
				const has = await filterRow(ctx);
				expectRow(ctx, has, 'where they just do not fit');
				ctx.expect(has.beside, 0, 'none of them is beside the search');
				await line('where they do not fit');
			});
			for (const at of [1000, 720]) {
				await inTab(ctx, { width: at }, async () => {
					await openKind(ctx, 'Creature', click);
					await ctx.evaluate(`((el) => { el.scrollTop = 600; return true; })(${one(ENTRIES)})`);
					await atRest(ctx, one(ENTRIES), 'The table');
					const has = await filterRow(ctx);
					expectRow(ctx, has, `of 400 creatures, scrolled, on a tab of ${at}px`);
					ctx.expect([Math.abs(has.top) <= 1, has.inView, has.beside > 0 || Math.abs(has.under) <= 1], [true, true, true], `the search and the filters stay in view at ${at}px`);
					await click(ctx, filterButton('level'), 'the filter Level');
					await until(() => ctx.evaluate(`${filterList('level')}?.offsetParent != null`), OPEN_BOUND_MS, 'The list of Level did not open.');
					const last = `[...${filterList('level')}.querySelectorAll('input')].at(-1)`;
					for (let left = 60; left > 0 && !(await ctx.evaluate(focusOn(last))); left--) await press(ctx, 'ArrowDown');
					const list = await ctx.evaluate(`(() => {
						const [box, value, room] = [${filterList('level')}, ${last}.closest('label'), ${one(ENTRIES)}].map((el) => el.getBoundingClientRect());
						return { focused: ${focusOn(last)}, listEnds: room.bottom - box.bottom, sideways: room.right - box.right, valueEnds: box.bottom - value.bottom, values: ${filterList('level')}.querySelectorAll('input').length };
					})()`);
					ctx.log(`the open list at ${at}px: ${JSON.stringify(list)}`);
					ctx.expect([list.focused, list.listEnds >= -1, list.sideways >= -1, list.valueEnds >= -1], [true, true, true, true], `the list ends inside the tab and scrolls to its last value at ${at}px`);
					const value = await ctx.evaluate(`${last}.closest('label').textContent`);
					const before = await listDrawn(ctx, 'level', value);
					await press(ctx, 'Space');
					await until(() => ctx.evaluate(`${last}.checked`), OPEN_BOUND_MS, 'The last level was not ticked.');
					const after = await listDrawn(ctx, 'level', value);
					ctx.log(`the last level ticked at ${at}px, far down the table: ${JSON.stringify([before, after])}`);
					ctx.expect([same(after.list, before.list), same(after.box, before.box), after.scrolled < before.scrolled], [true, true, true], `the table goes to its top at a tick, and the open list and its box stay, at ${at}px`);
					await closeList(ctx, 'level');
					await click(ctx, button('Clear filters'), 'Clear filters');
				});
			}
		},
	},
	{
		name: 'an open list stays under its button as values are ticked, no button moves once it closes, and what is pressed to close it is what is meant',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			for (const [where, name, open] of [
				['over the kind', 'ticked-kind', () => openKind(ctx, 'Voyage', click)],
				['over the book', 'ticked-book', () => openBook(ctx, 'voyages', 'Voyages', click)],
			]) {
				const width = await justFits(ctx, open, where);
				await inTab(ctx, { width: width + 1 }, async () => {
					const beside = async (when) => {
						const has = await filterRow(ctx);
						expectRow(ctx, has, `${where}, ${when}`);
						return [has.beside, has.parts];
					};
					const VALUES = ['2', '4', '7'];
					/** Tick them all from nothing set, with every button beside the search before and after. */
					const ticked = async () => {
						const [before, parts] = await beside('with nothing set');
						ctx.expect(before, parts, `all of them are beside the search ${where}`);
						await tickIn(ctx, 'crew', [], click);
						await tickHeld(ctx, 'crew', VALUES, click, where);
						const [held] = await beside('with the list open');
						ctx.expect(held, parts, `they are still beside it with three values ticked and the list open ${where}`);
						ctx.expect(await saidOf(ctx, 'crew'), 'Crew: 2, 4, 7', `the button is called by what is ticked ${where}`);
					};
					const stay = async (how) => {
						const [now, parts] = await beside(how);
						ctx.expect([now, (await wordsOf(ctx)).crew], [parts, 'Crew (3)'], `the buttons stay beside it ${how} ${where}`);
					};

					await ticked();
					await pointerAway(ctx);
					// Kept first, so a failure under this leaves it.
					await inThemes(ctx, name, EDITOR);
					await closeList(ctx, 'crew');
					await stay('once Escape closed the list');
					await click(ctx, button('Clear filters'), 'Clear filters');

					await ticked();
					// In the row over the book, and behind **More** over the kind.
					const isBehind = await toFilter(ctx, 'escorted', click);
					if (isBehind) await expectMoreLies(ctx, `${where}, once it closed the list of Crew`);
					await click(ctx, filterButton('escorted'), 'the filter Escorted, with the list of Crew open');
					await until(() => ctx.evaluate(`${filterList('escorted')}?.offsetParent != null`), OPEN_BOUND_MS, 'The list of Escorted did not open.');
					ctx.expect(await ctx.evaluate(`${filterList('crew')}.offsetParent === null`), true, `the list of Crew closed ${where}`);
					await stay('once another list opened');
					await tickHeld(ctx, 'escorted', ['yes'], click, `${where}, after another list`);
					await closeList(ctx, 'escorted');
					if (isBehind) await closeMore(ctx);
					await click(ctx, button('Clear filters'), 'Clear filters');

					await ticked();
					await click(ctx, button('Clear filters'), 'Clear filters, with the list of Crew open');
					await until(async () => (await wordsOf(ctx)).crew === 'Crew', OPEN_BOUND_MS, 'Clear filters did not clear them.');
					ctx.expect((await rowsIn(ctx)).length, 6, `every voyage is back ${where}`);

					await ticked();
					await click(ctx, entryRow('The lantern run'), 'the row of The lantern run, with the list of Crew open');
					await opened(ctx, 'The lantern run');
					await click(ctx, keyed('back'), 'the way back');
					await focused(ctx, entryRow('The lantern run'), 'the row it was opened from');
					await stay('once a row was opened');
					await click(ctx, button('Clear filters'), 'Clear filters');
				});
			}
		},
	},
	{
		name: 'Sort by is there where a column has no heading, and not where all have one',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			const there = [];
			for (const width of [720, 860, 1000]) {
				await inTab(ctx, { width }, async () => {
					await openKind(ctx, 'Spell', click);
					const has = await ctx.evaluate(`({
						lacks: ${found(`${ENTRIES} thead [data-key^="sort "]`)}.filter((el) => el.offsetParent === null).map((el) => el.textContent),
						sortBy: ${keyed('menu sort')} !== undefined,
					})`);
					ctx.log(`headings that a tab of ${width}px has no room for: ${JSON.stringify(has)}`);
					ctx.expect(has.sortBy, has.lacks.length > 0, `Sort by is there only for want of a heading at ${width}px`);
					there.push(has.sortBy);
				});
			}
			ctx.expect([there.includes(true), there.includes(false)], [true, true], 'and both were seen');
		},
	},
	{
		name: 'a read-only voyage on desktop: its head, its short fields in columns, its long texts, and its form',
		own: [`${layout.SYSTEM}/my-table`],
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			for (const width of [1000, 1400]) {
				await inTab(ctx, { width }, async () => {
					await openVoyage(ctx, click);
					const has = await entryDrawn(ctx);
					ctx.log(`a voyage on a tab of ${width}px: ${JSON.stringify(has)}`);
					const { columns, gap, room } = has;
					ctx.expect([Math.abs(has.over - room) <= 1, Math.abs(has.short - room) <= 1], [true, true], `the head and the short fields are as wide as the pane at ${width}px`);
					ctx.expect([Math.min(...columns) >= 149.5, Math.max(...columns) - Math.min(...columns) <= 1, (columns.length + 1) * 150 + columns.length * gap > room], [true, true, true], `the columns are equal, at least 150px, and as many as fit at ${width}px`);
					ctx.expect(has.fields.map(({ name }) => name), ['Season', 'Crew', 'Ports', 'Escorted', 'Captain', 'Cargo', 'Days', 'Hull', 'Terms', 'Flag'], 'the ten short fields are together, in the order of the kind');
					ctx.expect(has.fields.filter(({ over, smaller }) => !over || !smaller).map(({ name }) => name), [], 'each name is over its value, and smaller');
					const terms = has.fields.find(({ name }) => name === 'Terms');
					ctx.expect([terms.high > 2 * has.fields[0].high, Math.abs(terms.width - columns[0]) <= 1], [true, true], 'the long sentence of Terms makes its row higher, and its column no wider');
					ctx.expect(has.long.every((wide) => wide <= 680.5), true, `its long texts and Details are 680px at the most at ${width}px`);
					ctx.expect([has.rules, has.backOver, Math.abs(has.endsShort) <= 1], [['1px', '1px', '1px'], true, true], 'the way back is over the name, each part has its rule, and [...] ends at the edge of the pane');
					await scrollPage(ctx, `${one(PAGE)}.scrollHeight`);
					const end = await entryDrawn(ctx);
					// Only where the page is longer than the tab does the name go.
					const scrolls = await ctx.evaluate(`${one(PAGE)}.scrollTop > 100`);
					ctx.expect([end.backInView, end.nameInView], [true, !scrolls], `the way back stays in view at the end of the page, and the name does not, at ${width}px`);
					await click(ctx, button('Edit a copy'), 'Edit a copy');
					await until(() => ctx.evaluate(`${one('.sheetsmith-compendium-editor-side-by-side')} != null`), OPEN_BOUND_MS, 'The form of the copy did not open.');
					const form = await formDrawn(ctx);
					ctx.log(`its form on a tab of ${width}px: ${JSON.stringify(form)}`);
					ctx.expect([form.form <= 680.5, form.columns.length > 1, Math.min(...form.columns) >= 199.5], [true, true, true], `the form is 680px at the most, with several short fields to a row, at ${width}px`);
					await expectApart(ctx, click, `on a tab of ${width}px`);
				});
			}
			await openGame(ctx, 'Emberfall workshop');
			await inTab(ctx, { width: 1400 }, async () => {
				await openKind(ctx, 'Spell', click);
				await click(ctx, entryRow('Lantern ward'), 'the row of Lantern ward');
				await opened(ctx, 'Lantern ward');
				const said = await ctx.evaluate(`${found('.sheetsmith-compendium-editor-text')}.map((el) => [el.querySelector('h4').textContent, el.getBoundingClientRect().width])`);
				ctx.log(`the long parts of Lantern ward: ${JSON.stringify(said)}`);
				ctx.expect([said.at(-1)?.[0], said.every(([, wide]) => wide <= 680.5)], ['Modifiers', true], 'its modifiers are 680px at the most');
			});
		},
	},
	{
		name: 'what is quiet on an entry is the muted color, and a filter tells what is set by its words',
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, {}, async () => {
				await openVoyage(ctx, click);
				await withThemeMatrix(ctx, ({ name }) => expectQuiet(ctx, name));
				await click(ctx, keyed('back'), 'the way back');
				await tickIn(ctx, 'crew', ['2'], click);
				await withThemeMatrix(ctx, ({ name }) => expectFilterInk(ctx, name, ['button', 'value']));
				await inForcedColors(ctx, async () => {
					ctx.expect((await wordsOf(ctx)).crew, 'Crew (1)', 'its words tell that it is set');
					ctx.log(`shot: ${await ctx.shotOf(EDITOR, 'forced-colors')}`);
				});
				await closeList(ctx, 'crew');
			});
		},
	},
	{
		name: 'a voyage, its form and the filters on desktop, in the four themes',
		own: [`${layout.SYSTEM}/my-table`],
		async run(ctx) {
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, { height: 760 }, () => voyagePictures(ctx, EDITOR, click));
		},
	},
	{
		name: 'on a phone: one screen at a time, and the way back from each',
		own: ofUndertow('bell-songs'),
		async run(ctx) {
			await onPhone(ctx, async () => {
				await openGame(ctx, UNDERTOW);
				/** One of the three is on the screen, it fits, and what is on it can be pressed. */
				const alone = async (which, where) => {
					const on = await ctx.evaluate(`${JSON.stringify(['side', 'entries', 'page'])}.filter((part) => ${EDITOR}.querySelector('.sheetsmith-compendium-editor-' + part).getBoundingClientRect().height > 0)`);
					ctx.expect(on, [which], `${where} is the one thing on the screen`);
					await expectTall(ctx, where);
					await expectFits(ctx, where);
					await expectWhole(ctx, where);
					ctx.log(`${where}, lowest of each: ${JSON.stringify(await lowest(ctx))}`);
				};
				const back = (what) => tap(ctx, keyed('back'), what);

				const add = await ctx.evaluate(`(() => {
					const { bottom } = ${keyed('add-kind')}.getBoundingClientRect();
					const scroller = ${one('.sheetsmith-compendium-editor-scroller')};
					const bar = document.querySelector('.mobile-navbar')?.getBoundingClientRect().top ?? innerHeight;
					return { scrolled: scroller.scrollTop, bottom: Math.round(bottom), room: Math.round(Math.min(scroller.getBoundingClientRect().bottom, bar)) };
				})()`);
				ctx.log(`Add kind as the first screen opens: ${JSON.stringify(add)}`);
				ctx.expect([add.scrolled, add.bottom <= add.room], [0, true], 'Add kind is in the first screen');
				await alone('side', 'the first screen');

				await openBook(ctx, 'core-rules', 'Core rules', tap);
				await alone('entries', 'a book');
				ctx.expect(await menuBeside(ctx), true, 'its menu is beside its name');
				await tap(ctx, keyed('tab relic'), 'the tab of Relics');
				await focused(ctx, keyed('tab relic'), 'the tab of Relics');
				await tap(ctx, entryRow('Reed compass'), 'the row of Reed compass');
				await opened(ctx, 'Reed compass');
				await alone('page', 'an entry');
				await back('Back to Core rules');
				await focused(ctx, entryRow('Reed compass'), 'the row of Reed compass');
				ctx.expect((await tabsOf(ctx)).filter(([, , open]) => open).map(([name]) => name), ['Relics'], 'on the tab it was opened from');
				await back('Back to kinds');
				await focused(ctx, bookRow('core-rules'), 'the row of Core rules');

				await openBooksPage(ctx, tap);
				await alone('page', 'the page of all books');
				await expectItems(ctx, 'a phone');
				ctx.expect([await editingOf(ctx, 'almanac'), await editingOf(ctx, 'bell-songs')], ['Read-only', 'Editing allowed'], 'with no heading over it, a row says what is allowed');
				await phoneScreen(ctx, 360);
				await alone('page', 'the page of all books at 360');
				await expectItems(ctx, 'a phone of 360');
				const stays = await ctx.evaluate(`(() => {
					const page = ${one('.sheetsmith-compendium-editor-page')};
					const head = page.querySelector('.sheetsmith-compendium-editor-head');
					page.scrollTop = page.scrollHeight;
					const top = page.getBoundingClientRect().top;
					const said = { scrolled: page.scrollTop > 0, head: Math.round(head.getBoundingClientRect().top - top), high: Math.round(head.getBoundingClientRect().height), buttons: ${pageKeyed('new-book')}.getBoundingClientRect().bottom <= top };
					page.scrollTop = 0;
					return said;
				})()`);
				ctx.log(`the head of the page of all books at 360, scrolled to the end: ${JSON.stringify(stays)}`);
				ctx.expect([stays.scrolled, stays.head, stays.high < 70, stays.buttons], [true, 0, true, true], 'only the way back and the title stay');
				await phoneScreen(ctx);
				await tap(ctx, pageKeyed('book wreck-list'), 'the row of Wreck list');
				await tableOpened(ctx, 'Wreck list');
				await tap(ctx, entryRow('Brass plumb, raised'), 'the row of Brass plumb, raised');
				await opened(ctx, 'Brass plumb, raised');
				await back('Back to Wreck list');
				await focused(ctx, entryRow('Brass plumb, raised'), 'the row of Brass plumb, raised');
				await back('Back to books');
				await opened(ctx, 'Books');
				await focused(ctx, pageKeyed('book wreck-list'), 'the row of Wreck list');
				// And one that the first screen lists too, whose row there is not what the page goes back to.
				await tap(ctx, pageKeyed('book core-rules'), 'the row of Core rules');
				await tableOpened(ctx, 'Core rules');
				await back('Back to books');
				await opened(ctx, 'Books');
				await focused(ctx, pageKeyed('book core-rules'), 'the row of Core rules');
				await back('Back to kinds');
				await focused(ctx, keyed('books'), 'the heading Books');

				await openBook(ctx, 'bell-songs', 'Bell songs', tap);
				await alone('entries', 'a book that may be edited');
				await chooseIn(ctx, 'book-more', 'Allow editing', tap);
				await until(async () => (await marks(ctx)).own.length === 0, OPEN_BOUND_MS, 'The mark was not taken back at once.');
				ctx.expect((await lineOf(ctx)).startsWith('Read-only'), true, 'it may not be edited any more');
				await chooseIn(ctx, 'book-more', 'Allow editing', tap);
				await until(() => ctx.evaluate(`${ALLOW} !== undefined`), OPEN_BOUND_MS, 'Allowing editing asked nothing.');
				await tap(ctx, ALLOW, 'Allow editing in the question');
				await until(async () => (await marks(ctx)).own.length === 1, OPEN_BOUND_MS, 'Bell songs was not marked.');
				await openBook(ctx, 'empty-shelf', 'Empty shelf', tap);
				await alone('entries', 'an empty book');
				await openFromAll(ctx, 'gull-spells', 'Gull spells', tap);
				await alone('entries', 'an imported book');
				await tap(ctx, keyed('update'), 'Update from a file');
				await opened(ctx, 'Update Gull spells');
				await back('Back to Gull spells');
				await tableOpened(ctx, 'Gull spells');
			});
		},
	},
	{
		name: 'the pages of books on a phone, in the four themes',
		own: ofUndertow('bell-songs'),
		async run(ctx) {
			await onPhone(ctx, async () => {
				await openGame(ctx, UNDERTOW);
				for (const [name, open, main = null] of SCREENS) {
					await open(ctx, tap);
					await expectWhole(ctx, name);
					await inThemes(ctx, name, 'document.body');
					await expectScreenMain(ctx, name === 'left-side' ? null : main, `${name} on a phone`);
					if (name === 'all-books') await withThemeMatrix(ctx, (combo) => expectDrawn(ctx, `the page of all books on a phone in ${combo.name}`, { level: false }));
				}
			});
		},
	},
	{
		name: 'on a phone: the filters behind Filter, a voyage and its form',
		own: [`${layout.SYSTEM}/my-table`],
		async run(ctx) {
			await onPhone(ctx, async () => {
				await openGame(ctx, TIDEWATER);
				// A kind with something replaced, so that the switch is there.
				await openKind(ctx, 'Spell', tap);
				await tap(ctx, keyed('filter'), 'Filter');
				await tickIn(ctx, 'level', [], tap);
				await expectFilterInk(ctx, 'the open filters on a phone', ['button', 'value', 'switch']);
				await closeList(ctx, 'level');
				// Its four replaced entries are hidden, so the line over the table is there from the start.
				const most = {};
				for (const width of [380, 360, 320]) {
					await phoneScreen(ctx, width);
					most[width] = await expectTableStays(ctx, 'level', tap, { shot: `phone-first-tick-replaced-${width}`, always: true });
				}
				ctx.log(`the most lines its words took, by the width of the phone: ${JSON.stringify(most)}`);
				ctx.expect(Math.max(...Object.values(most)) >= 2, true, 'its words took two lines on one of them at least, so 44px was held with those too');
				await phoneScreen(ctx);
				await tap(ctx, keyed('filter'), 'Filter');

				await openKind(ctx, 'Creature', tap);
				ctx.expect(await wordsOf(ctx), {}, 'no filter is in sight');
				await withThemeMatrix(ctx, ({ name }) => expectOutlines(ctx, `on a phone with Filter closed in ${name}`));
				await tap(ctx, keyed('filter'), 'Filter');
				ctx.expect(await wordsInOrder(ctx), ['Level', 'Habitat', 'Book'], 'Filter shows them');
				await expectTall(ctx, 'the open filters');
				await expectTableStays(ctx, 'level', tap);
				await tap(ctx, filterButton('level'), 'the filter Level');
				await until(() => ctx.evaluate(`${filterList('level')}?.offsetParent != null`), OPEN_BOUND_MS, 'The list of Level did not open.');
				ctx.expect(await ctx.evaluate(lowBoxes(`${filterList('level')}.querySelectorAll('label')`)), [], 'each value is at least 44px tall under a finger');
				await expectFits(ctx, 'an open list');
				const low = `[...${filterList('level')}.querySelectorAll('label')].at(-1)`;
				await ctx.evaluate(`(() => { ${low}.scrollIntoView({ block: 'center' }); return true; })()`);
				await atRest(ctx, one(ENTRIES), 'The table');
				const topOf = () => ctx.evaluate(`${low}.getBoundingClientRect().top`);
				const before = await topOf();
				await tap(ctx, low, 'the last level');
				await until(() => ctx.evaluate(`${low}.querySelector('input').checked`), OPEN_BOUND_MS, 'The last level was not ticked.');
				const after = await topOf();
				ctx.log(`the last level is ${before}px down before the tick, and ${after}px after it`);
				ctx.expect(Math.abs(after - before) <= 1, true, 'a tick low in the list leaves its box where it was');
				const [first] = await rowsIn(ctx);
				await tap(ctx, entryRow(first), `the row of ${first}`);
				await opened(ctx, first);
				await tap(ctx, keyed('back'), 'the way back');
				await tableOpened(ctx, 'Creatures');

				await tap(ctx, button('Clear filters'), 'Clear filters');
				if (Object.keys(await wordsOf(ctx)).length === 0) await tap(ctx, keyed('filter'), 'Filter');
				await ctx.evaluate(`(() => { const el = ${one(ENTRIES)}; el.scrollTop = el.scrollHeight; return true; })()`);
				await atRest(ctx, one(ENTRIES), 'The table');
				ctx.expect(
					await ctx.evaluate(`((room) => ['search', 'back', 'filter'].map((key) => [...${EDITOR}.querySelectorAll('${ENTRIES} [data-key="' + key + '"]')].find((el) => el.offsetParent !== null)?.getBoundingClientRect()).map((box) => box !== undefined && box.top >= room.top - 1 && box.bottom <= room.bottom + 1))(${one(ENTRIES)}.getBoundingClientRect())`),
					[true, true, true],
					'the search, the way back and Filter are in view at the end of the table, with the filters open',
				);

				await openVoyage(ctx, tap);
				const has = await entryDrawn(ctx);
				ctx.log(`a voyage on a phone: ${JSON.stringify(has)}`);
				ctx.expect([has.columns.length, has.backWords, has.buttonsUnder, has.buttonsOverLine], [1, true, true, true], 'there is one short field to a row, the way back has its words, and the buttons are under the name and over the line');
				await tap(ctx, DETAILS, 'Details');
				await expectTall(ctx, "an entry's page");
				await expectFits(ctx, "an entry's page");
				await scrollPage(ctx, `${one(PAGE)}.scrollHeight`);
				const end = await entryDrawn(ctx);
				ctx.expect([end.backInView, end.nameInView], [true, false], 'the way back is in view at the end of the page, and the name is not');
				await tap(ctx, button('Edit a copy'), 'Edit a copy');
				await until(() => ctx.evaluate(`${one('.sheetsmith-compendium-editor-side-by-side')} != null`), OPEN_BOUND_MS, 'The form of the copy did not open.');
				ctx.expect((await formDrawn(ctx)).columns.length, 1, 'there is one short field to a row on the form');
				await expectTall(ctx, 'the form of a voyage');
				await expectFits(ctx, 'the form of a voyage');
				await expectApart(ctx, tap, 'on a phone');
			});
		},
	},
	{
		name: 'Charters under a finger: the filters on a phone, and More on a wide tab',
		async run(ctx) {
			/**
			 * The two longest routes, on, and off again after the list was closed and opened with
			 * both. Answers how much higher than open the name is closed, where it says both.
			 */
			const routesTurned = async (by, where) => {
				const [long, less] = await ctx.evaluate(`[...${filterList('route')}.querySelectorAll('label')].map((el) => el.textContent).toSorted((one, other) => other.length - one.length).slice(0, 2)`);
				const open = [];
				for (const value of [long, less]) open.push(await expectBoxStays(ctx, 'route', value, by, where));
				await closeList(ctx, 'route');
				const shut = await nameOf(ctx, 'route');
				ctx.log(`Route closed with both ${where}: ${JSON.stringify(shut)}`);
				ctx.expect([shut.words.includes(long), shut.words.includes(less), shut.called], [true, true, null], `closed the name says both ${where}`);
				await by(ctx, filterButton('route'), 'the name of Route, with both ticked');
				await focused(ctx, `[...${filterList('route')}.querySelectorAll('input')].find((el) => el.checked)`, 'the first ticked route');
				for (const value of [less, long]) open.push(await expectBoxStays(ctx, 'route', value, by, `after its closed name said both ${where}`));
				await closeList(ctx, 'route');
				ctx.expect(open.filter((high) => Math.abs(high - open[0]) > 0.1), [], `the open name has one height ${where}`);
				return shut.high - open[0];
			};
			await openGame(ctx, TIDEWATER);
			await inTab(ctx, { width: 400 }, async () => {
				await openKind(ctx, 'Charter', click);
				await click(ctx, keyed('filter'), 'Filter');
				await tickIn(ctx, 'route', [], click);
				ctx.expect((await routesTurned(click, 'on a tab of 400px')) > 5, true, 'closed, the name takes a line more for both');
			});
			await onPhone(ctx, async () => {
				await openGame(ctx, TIDEWATER);
				await openKind(ctx, 'Charter', tap);
				const folded = await ctx.evaluate(`${keyed('filter')}.getBoundingClientRect().width`);
				await filterPictures(ctx, 'charters', { key: 'cargo', values: ['Oil', 'Salt'] }, 'document.body', tap);
				await withThemeMatrix(ctx, ({ name }) => expectOutlines(ctx, `on a phone with Filter open in ${name}`, ['Cargo: Oil, Salt', 'Filter']));
				ctx.expect(await ctx.evaluate(`${keyed('filter')}.getBoundingClientRect().width`), folded, 'Filter is as wide open as closed');
				await expectMain(ctx, ['New charter'], 'over Charters on a phone');
				ctx.expect(
					await wordsInOrder(ctx),
					['Route', 'Season', 'Tonnage', 'Cargo: Oil, Salt', 'Sealed', 'Book'],
					'all six are behind Filter on a phone, with no More',
				);
				await tickIn(ctx, 'route', [], tap);
				await routesTurned(tap, 'on a phone');
				await tickIn(ctx, '/book', [], tap);
				await expectTall(ctx, 'the six filters on a phone');
				await expectFits(ctx, 'the six filters on a phone');
				await closeList(ctx, '/book');

				await phoneScreen(ctx, 1180);
				const wide = await ctx.evaluate(`${one('.sheetsmith-compendium-editor')}.getBoundingClientRect().width`);
				ctx.expect([wide >= 720, await ctx.evaluate("matchMedia('(pointer: coarse)').matches")], [true, true], `the tab is wide under a finger: ${wide}px`);
				ctx.expect(await moreSays(ctx), 'More (1)', 'More counts what was ticked on the narrow tab');
				await openMore(ctx, tap);
				await tickIn(ctx, 'cargo', [], tap);
				const inPanel = `[${MORE}, ${button('Clear filters')}, ...${MORE_PANEL}.querySelectorAll('button, select, label.sheetsmith-entry-check')].filter((el) => el != null && el.offsetParent !== null)`;
				await atRest(ctx, MORE_PANEL, 'The panel of More');
				const drawn = await ctx.evaluate(`${inPanel}.map((el) => [el.textContent, el.getBoundingClientRect().height])`);
				ctx.log(`More, Clear filters and what is in the panel under a finger: ${JSON.stringify(drawn)}`);
				ctx.expect([drawn.length >= 10, await ctx.evaluate(lowBoxes(inPanel))], [true, []], 'each is at least 44px high');
				ctx.log(`shot: ${await ctx.shotOf('document.body', 'wide-under-a-finger')}`);
				await closeList(ctx, 'cargo');
				await closeMore(ctx);
			});
		},
	},
	{
		name: 'a voyage, its form and the filters on a phone, in the four themes',
		own: [`${layout.SYSTEM}/my-table`],
		async run(ctx) {
			await onPhone(ctx, async () => {
				await openGame(ctx, TIDEWATER);
				await voyagePictures(ctx, 'document.body', tap);
			});
		},
	},
	// Last, since it is the one that has the plugin look elsewhere for a while.
	{
		name: 'the page with no games, on desktop and on a phone, and the games again after it',
		async run(ctx) {
			await noGamesPictured(ctx, 'desktop', EDITOR);
			await openGame(ctx, TIDEWATER);
			await onPhone(ctx, async () => {
				await noGamesPictured(ctx, 'phone', 'document.body');
				await openGame(ctx, TIDEWATER);
			});
		},
	},
];

export const checks = steps.map(({ name, run, own = [], built = BUILT }) => ({
	name,
	async run(ctx) {
		if (lost !== null) throw new Error(`Not run: the page did not hear the press on ${lost}. Run again.`);
		await staged(ctx, own, async () => {
			await asBuilt(ctx, built);
			const before = noteBytes(ctx, note);
			await run(ctx);
			expectBytes(noteBytes(ctx, note), before, "the character's note is byte-identical");
		});
	},
}));
