/*
 * The pages of books in the compendium editor, checked in the real app
 * (`docs/features/compendium-editor-layout.md` § The book pages and § The entry page and
 * the filter buttons, **Held by `npm run vault:check -- compendium-editor-layout`**).
 *
 * Neither game is in a clone's vault until it is built, and the note every check
 * opens is another fixture's:
 *
 *     node vault-check/compendium-editor-layout-fixture.mjs
 *     node vault-check/compendium-books-fixture.mjs
 *     node vault-check/compendium-editor-fixture.mjs
 *
 * **The first press the page never hears ends the run's checks** (`watched`): what
 * comes after one says nothing about the plugin.
 *
 * *Desktop* is a window emulated so that the tab is as wide, and its left side as
 * high, as a check says. *Phone* is the app's own phone mode at 380 by 800, with
 * touch on.
 */

import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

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
	found,
	hand,
	inApp,
	keyed,
	linesOver,
	openBook,
	openBooksPage,
	opened,
	openGame,
	openKind,
	pageKeyed,
	pageText,
	save,
	savesTo,
	stateLine,
	tableOpened,
	toKinds,
} from '../compendium-editor-drive.mjs';
import { NOTE } from '../compendium-editor-fixture.mjs';
import * as layout from '../compendium-editor-layout-fixture.mjs';
import { marks, staged } from '../compendium-editor-state.mjs';
import { inVault } from '../compendium-fixture.mjs';
import { MIN_RATIO, PAGE_HELPERS } from '../contrast.mjs';
import { clickAt, hoverAt, inForcedColors, noteBytes, OPEN_BOUND_MS, pointerAway, press, settle, tapAt, type, until, wait, writtenOnce } from '../drive.mjs';
import { expectBytes } from '../expectation.mjs';
import { pressItem, withPageMenus } from '../page-menus.mjs';
import { CLICK_HEARD, STOP_WATCH, watched } from '../press-watch.mjs';
import { combinations, shotName, THEMES, withThemeMatrix } from '../theme-matrix.mjs';

/** The note every check opens, as a vault path. */
export const note = inVault(NOTE);

const BUILT = Object.fromEntries(Object.entries({ ...layout.fixtureFiles(), ...books.fixtureFiles() }).map(([path, text]) => [inVault(path), Buffer.from(text)]));

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, ...Object.keys(BUILT)];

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

/**
 * Run `each` with the editor's tab `width` wide and its left side `height` high, in
 * a window emulated for that, and give the app its own back. The editor has to be open.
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
			await wait(500);
			has = await ctx.evaluate(`({ width: ${one('.sheetsmith-compendium-editor')}.getBoundingClientRect().width, height: ${one(SIDE)}.getBoundingClientRect().height })`);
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

/** Each picture that is asked for of a screen, and the way to it. */
const SCREENS = [
	['left-side', toKinds],
	['all-books', openBooksPage],
	['book', (ctx, by) => openBook(ctx, 'core-rules', 'Core rules', by)],
	['editable-book', (ctx, by) => openBook(ctx, 'bell-songs', 'Bell songs', by)],
	['empty-book', (ctx, by) => openBook(ctx, 'empty-shelf', 'Empty shelf', by)],
	['imported-book', (ctx, by) => openFromAll(ctx, 'gull-spells', 'Gull spells', by)],
	['all-replaced', (ctx, by) => openFromAll(ctx, 'old-spells', 'Old spells', by)],
];

const inThemes = (ctx, name, what) => withThemeMatrix(ctx, async (combo) => ctx.log(`shot: ${await ctx.shotOf(what, shotName(name, combo))}`));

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

const filterButton = (key) => keyed(`filter ${key}`);
const filterList = (key) => `document.getElementById(${filterButton(key)}?.getAttribute('aria-controls'))`;

/** Tick values of a filter, in the list its button opens, which stays open. */
async function tickIn(ctx, key, values, by) {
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
		const buttons = shown(${found(`${ENTRIES} [data-key^="filter "]`)});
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
const wordsOf = (ctx) => ctx.evaluate(`Object.fromEntries(${found(`${ENTRIES} [data-key^="filter "]`)}.filter((el) => el.offsetParent !== null).map((el) => [el.dataset.key.slice(7), el.textContent]))`);

/** All that a filter is set to, which is its name to a screen reader where an open list leaves its button no room to show it. */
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
		const all = [...${found(`${ENTRIES} [data-key^="filter "]`)}, ${keyed('menu sort')}].filter((el) => el != null && el.offsetParent !== null);
		const over = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
		return {
			list: [boxOf(list).left - boxOf(button).left, boxOf(list).top - boxOf(button).bottom],
			box: [box.left, box.top],
			buttons: all.map((el) => [boxOf(el).left, boxOf(el).top, boxOf(el).width]),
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
		ctx.expect([Math.abs(has.list[0]) <= 1, has.list[1] >= -1 && has.list[1] <= 5], [true, true], `the list is under its own button after ${value} ${where}`);
		ctx.expect(same(has.box, before.box), true, `the box of ${value} does not move as it is ticked ${where}`);
		ctx.expect(same(has.buttons.flat(), first.buttons.flat()), true, `no button moves or grows at ${value} ${where}`);
		ctx.expect([has.overlaps, has.past, has.cut, has.sideways], [[], 0, [], false], `no button is over another, past the edge or cut off after ${value} ${where}`);
	}
}

/** Open a table where its filters just fit beside the search, and answer how wide the tab is then. */
async function justFits(ctx, open, where) {
	let width = 1000;
	for (let pass = 0; pass < 6; pass++) {
		let off = 0;
		await inTab(ctx, { width }, async () => {
			await open();
			const has = await filterRow(ctx);
			expectRow(ctx, has, `${where} on a tab of ${width}px`);
			off = Math.ceil(has.needs - has.table);
		});
		if (off === 0) break;
		width += off;
	}
	return width;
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
		const parts = [...row.children].filter(shown).map((el) => el.getBoundingClientRect());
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

/* --- An entry to read ----------------------------------------------------------------- */

const SLOW_BOAT = 'Slow boat to Reedmouth';
const DETAILS = keyed('details');
const PAGE = '.sheetsmith-compendium-editor-page';
const scrollPage = async (ctx, to) => {
	await ctx.evaluate(`(() => { const el = ${one(PAGE)}; el.scrollTop = ${to}; return true; })()`);
	await wait(200);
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
		return Object.fromEntries(Object.entries({ button: '[data-key^="filter "]', value: '.sheetsmith-compendium-editor-option', switch: '.sheetsmith-compendium-editor-switch' }).map(([what, selector]) => {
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
 */
async function expectTableStays(ctx, key, by) {
	const measured = async () => {
		await wait(200);
		return ctx.evaluate(`(() => {
			const scroller = ${one(ENTRIES)};
			const top = scroller.querySelector('.sheetsmith-compendium-editor-table').getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
			const heightOf = (el) => el?.getBoundingClientRect().height ?? null;
			return {
				top: Math.round(top * 10) / 10,
				line: heightOf(scroller.querySelector('.sheetsmith-compendium-editor-shows')),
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
	await toggle();
	const open = [await measured()];
	await turn(true);
	open.push(await measured());
	ctx.log(`shot: ${await ctx.shotOf('document.body', 'phone-first-tick')}`);
	await toggle();
	closed.push(await measured());
	await toggle();
	await turn(false);
	open.push(await measured());
	await toggle();
	closed.push(await measured());
	ctx.log(`the table under a finger, before the first tick, after it and after the last untick: ${JSON.stringify({ open, closed })}`);
	ctx.expect([...open, ...closed].every(({ finger }) => finger), true, 'the pointer is a finger');
	ctx.expect([open, closed].map((all) => all.map(({ clear }) => (clear === null ? null : clear >= 44))), [[null, true, null], [null, true, null]], 'Clear filters is there after the tick alone, at least 44px high');
	for (const [where, all] of Object.entries({ open, closed })) {
		const tops = all.map(({ top }) => top);
		ctx.expect(Math.max(...tops) - Math.min(...tops) < 1, true, `with the list ${where}, the table stays where it is at the first tick and at the last untick: ${tops.join('px, ')}px`);
	}
}

/* --- The checks -------------------------------------------------------------------- */

const ofUndertow = (...ids) => ids.map((id) => `${books.SYSTEM}/${id}`);

const steps = [
	{
		name: 'how high seven filters and Book are over Relics on a tab of 720px, with none set and with all',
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
					ctx.expect([has.words.length, has.past], [8, []], `all eight are there and end inside the table, with ${state}`);
					ctx.expect(has.beside === 0 ? Math.abs(has.search - has.table) <= 1 : has.beside === 8 && has.search >= 200, true, `the search has its line alone, or 200px beside all of them, with ${state}`);
					ctx.expect(has.sortBy !== 'not there', true, `Sort by is there, where fields have no heading, with ${state}`);
					await expectFits(ctx, `Relics with ${state}`);
					return has;
				};
				const none = await pictured('nothing set', 'relics-720-none-set');
				ctx.expect(none.words, ['Rank', 'Slot', 'Weight', 'Attuned', 'Origin', 'Charges', 'Tags', 'Book'], "they are in the kind's order, and Book is last");
				for (const [key, values] of Object.entries(RELIC_TICKS)) {
					await tickIn(ctx, key, values, click);
					await closeList(ctx, key);
				}
				ctx.expect((await saysOver(ctx)).startsWith('2 of 5 relics match'), true, 'every filter is set, and two relics match them all');
				await pictured('every filter set', 'relics-720-all-set');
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
				ctx.expect(room.kinds >= 6, true, `at least six of the eight kinds are whole, and ${room.kinds} are`);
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
					for (const [of, heights] of Object.entries(rows)) ctx.expect([heights.length > 0, heights.filter((high) => high < 31 || high > 34)], [true, []], `a row of one line in the table of a ${of} is about 32px high`);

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
					await wait(200);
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
				for (const [name, open] of SCREENS) {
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
					['the kind', () => openKind(ctx, 'Voyage', click), { season: 'Season', crew: 'Crew', ports: 'Ports', escorted: 'Escorted', '/book': 'Book' }],
					['the book', () => openBook(ctx, 'voyages', 'Voyages', click), { season: 'Season', crew: 'Crew', ports: 'Ports', escorted: 'Escorted' }],
				]) {
					await open();
					ctx.expect(await wordsOf(ctx), first, `nothing is set, over ${where}`);
					await tickIn(ctx, 'crew', ['2', '4'], click);
					ctx.expect(await saidOf(ctx, 'crew'), 'Crew: 2, 4', `the button is called by both, over ${where}`);
					ctx.expect((await rowsIn(ctx)).toSorted(), CREWED, `the entries of both are listed, over ${where}`);
					ctx.expect((await saysOver(ctx)).startsWith('4 of 6 voyages match'), true, `the line says how many, over ${where}`);
					await closeList(ctx, 'crew');
					ctx.expect((await wordsOf(ctx)).crew, 'Crew: 2, 4', `the button shows both once its list is closed, over ${where}`);
					await click(ctx, entryRow('The lantern run'), 'the row of The lantern run');
					await opened(ctx, 'The lantern run');
					await click(ctx, keyed('back'), 'the way back');
					await focused(ctx, entryRow('The lantern run'), 'the row it was opened from');
					ctx.expect([(await wordsOf(ctx)).crew, (await rowsIn(ctx)).length], ['Crew: 2, 4', 4], `both are still ticked, over ${where}`);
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
			// The width at which they just fit, from what they need where they are.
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
				const grown = await line('where they just fit');
				expectRow(ctx, grown, 'where a tick made one wider');
				ctx.expect(grown.beside, 0, 'a button that a tick made wider sends all of them down');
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
					await wait(200);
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
		name: 'an open list stays under its button as values are ticked, the buttons wrap once it closes, and what is pressed to close it is what is meant',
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
						ctx.expect(await saidOf(ctx, 'crew'), 'Crew: 2, 4 and 1 more', `the button is called by what is ticked ${where}`);
					};
					const wrapped = async (how) => {
						const [now] = await beside(how);
						ctx.expect([now, (await wordsOf(ctx)).crew], [0, 'Crew: 2, 4 and 1 more'], `the buttons wrap ${how} ${where}`);
					};

					await ticked();
					await pointerAway(ctx);
					// Kept first, so a failure under this leaves it.
					await inThemes(ctx, name, EDITOR);
					await closeList(ctx, 'crew');
					await wrapped('once Escape closed the list');
					await click(ctx, button('Clear filters'), 'Clear filters');

					await ticked();
					await click(ctx, filterButton('escorted'), 'the filter Escorted, with the list of Crew open');
					await until(() => ctx.evaluate(`${filterList('escorted')}?.offsetParent != null`), OPEN_BOUND_MS, 'The list of Escorted did not open.');
					ctx.expect(await ctx.evaluate(`${filterList('crew')}.offsetParent === null`), true, `the list of Crew closed ${where}`);
					await wrapped('once another list opened');
					await tickHeld(ctx, 'escorted', ['yes'], click, `${where}, after another list`);
					await closeList(ctx, 'escorted');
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
					await wrapped('once a row was opened');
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
				// Opened again, with room in its button for what it is set to.
				await closeList(ctx, 'crew');
				await tickIn(ctx, 'crew', [], click);
				await withThemeMatrix(ctx, ({ name }) => expectFilterInk(ctx, name, ['button', 'value']));
				await inForcedColors(ctx, async () => {
					ctx.expect((await wordsOf(ctx)).crew, 'Crew: 2', 'its words tell that it is set');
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
				for (const [name, open] of SCREENS) {
					await open(ctx, tap);
					await expectWhole(ctx, name);
					await inThemes(ctx, name, 'document.body');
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
				await tap(ctx, keyed('filter'), 'Filter');

				await openKind(ctx, 'Creature', tap);
				ctx.expect(await wordsOf(ctx), {}, 'no filter is in sight');
				await tap(ctx, keyed('filter'), 'Filter');
				ctx.expect(await wordsOf(ctx), { level: 'Level', habitat: 'Habitat', '/book': 'Book' }, 'Filter shows them');
				await expectTall(ctx, 'the open filters');
				await expectTableStays(ctx, 'level', tap);
				await tap(ctx, filterButton('level'), 'the filter Level');
				await until(() => ctx.evaluate(`${filterList('level')}?.offsetParent != null`), OPEN_BOUND_MS, 'The list of Level did not open.');
				ctx.expect(await ctx.evaluate(`[...${filterList('level')}.querySelectorAll('label')].filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.textContent)`), [], 'each value is at least 44px tall under a finger');
				await expectFits(ctx, 'an open list');
				const low = `[...${filterList('level')}.querySelectorAll('label')].at(-1)`;
				await ctx.evaluate(`(() => { ${low}.scrollIntoView({ block: 'center' }); return true; })()`);
				await wait(200);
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
				await wait(200);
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
		name: 'a voyage, its form and the filters on a phone, in the four themes',
		own: [`${layout.SYSTEM}/my-table`],
		async run(ctx) {
			await onPhone(ctx, async () => {
				await openGame(ctx, TIDEWATER);
				await voyagePictures(ctx, 'document.body', tap);
			});
		},
	},
];

export const checks = steps.map(({ name, run, own = [] }) => ({
	name,
	async run(ctx) {
		if (lost !== null) throw new Error(`Not run: the page did not hear the press on ${lost}. Run again.`);
		await staged(ctx, own, async () => {
			await asBuilt(ctx, BUILT);
			const before = noteBytes(ctx, note);
			await run(ctx);
			expectBytes(noteBytes(ctx, note), before, "the character's note is byte-identical");
		});
	},
}));
