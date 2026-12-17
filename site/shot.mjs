/*
 * Renders the documentation site's land-stop PNGs into `site/shots/`.
 *
 * Renders and never builds, as `harness:shot` does: run `npm run docs:build`
 * first. Serves `site/.vitepress/dist` under the site's base path from a
 * dependency-free server on a free port, drives Chrome over the DevTools
 * Protocol through the harness's own `launch`, and writes the land stop's PNGs
 * (`docs/features/user-docs-site.md`, the land stop's PNGs):
 *
 * - Every component page, light and dark, at 1280 and 390. The 390 shots are a narrow
 *   desktop window: a fine pointer, so no phone classes.
 * - The home page, light and dark at 1280 and light at 390, and
 *   `nav-search-light-1280.png`, the nav bar alone, for its search box.
 * - `pool-stepped-light-1280.png`: Pool's increment pressed once.
 * - `card-chosen-light-1280.png`, `card-set-changed-light-1280.png`,
 *   `table-added-light-1280.png` and `roster-changed-light-1280.png`: one edit
 *   on each of those pages, each with a check that its number moved.
 * - `record-set-opened-light-1280.png`, `stat-block-switched-light-1280.png` and
 *   `tab-set-switched-light-1280.png`: a record opened and edited, a form
 *   switched and a tab chosen, each with checks on what moved and what held.
 * - Every guide page, light and dark at 1280 and light at 390, and four recipe
 *   interactions: `recipes-circles-light-1280.png` (a death save pressed),
 *   `recipes-mage-armor-light-1280.png` (Mage Armor turned on),
 *   `recipes-wild-shape-light-1280.png` (Hawk chosen) and
 *   `recipes-level-history-light-1280.png` (a level row added), each with
 *   checks on what moved.
 * - `pool-phone-light-390.png`: a coarse pointer on a 390 × 844 screen, with
 *   the example's own phone detection asserted on `body` before the shot. It
 *   deliberately does not stage the classes itself, so a detection that failed
 *   throws rather than drawing a plausible desktop card.
 *
 * Then the checks a picture cannot make, one `PASS` or `FAIL` line each, and a
 * non-zero exit if any fails: search finds Pool after an example mounted, the
 * theme toggle still switches, no request leaves the site, changing Level to 5
 * by hand moves the max to 34 on Getting started and on the Pool page, Increase
 * moves the current to 19, the edits write
 * nothing to storage and request nothing off the site, a reload puts all three
 * numbers back, a site link outside the example keeps the site's color, the
 * Image and Passport pages draw their picture with no request leaving the site,
 * no request leaves the Record set, Stat block, Group and Tab set pages, and
 * none leaves the three guide pages.
 */

import { createServer } from 'node:http';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPlatform, launch } from '../harness/cdp.mjs';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What Obsidian puts on `body` on a phone, and what the example has to have put there. */
const PHONE = { name: 'phone', classes: ['is-mobile', 'is-phone'] };

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, '.vitepress', 'dist');
const out = join(here, 'shots');
/**
 * The site's base path and its component pages, read off the build this serves
 * rather than restated: the base from the site data VitePress writes into every
 * page, the pages from what it rendered under `components/`. A page added to
 * `site/samples` and built is shot without anyone coming back here.
 */
const BASE = (() => {
	const html = readFileSync(join(dist, 'index.html'), 'utf8');
	const match = /\\"base\\":\\"([^\\"]+)\\"/.exec(html);
	if (match === null) throw new Error('No base path in the built index.html. Run `npm run docs:build` first.');
	return match[1];
})();
/** The pages a build rendered under one folder, by slug. */
const builtPages = (folder) =>
	readdirSync(join(dist, folder))
		.filter((file) => file.endsWith('.html'))
		.map((file) => file.slice(0, -'.html'.length))
		.sort();
const PAGES = builtPages('components');
/** The guide's pages, read off the build the same way (the fourth addendum). */
const GUIDE = builtPages('guide');
/**
 * Whether a page draws a live example, read off its source: every component
 * page does, and a guide page does where it places a `<LiveExample>`. A guide
 * page of prose alone, such as snapshots, whose subject is a view no example
 * can draw, waits for its heading instead.
 */
const drawsExample = (path) =>
	!path.startsWith('guide/') || readFileSync(join(here, `${path}.md`), 'utf8').includes('<LiveExample');

const TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2',
	'.png': 'image/png',
};

/** The file a request names, with VitePress's clean URLs resolved to `.html`. */
function fileFor(pathname) {
	if (!pathname.startsWith(BASE)) return null;
	const rest = normalize(decodeURIComponent(pathname.slice(BASE.length))).replace(/^(\.\.[/\\])+/, '');
	// `normalize('')` is '.', which is the base itself: the home page.
	const candidates = rest === '.' || rest.endsWith('/') ? [join(rest, 'index.html')] : [rest, `${rest}.html`];
	for (const candidate of candidates) {
		const file = join(dist, candidate);
		try {
			if (statSync(file).isFile()) return file;
		} catch {
			// Not this one.
		}
	}
	return null;
}

statSync(join(dist, 'index.html'));
const server = createServer((request, response) => {
	const file = fileFor(new URL(request.url ?? '/', 'http://localhost').pathname);
	if (file === null) {
		response.writeHead(404).end();
		return;
	}
	response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
	response.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

mkdirSync(out, { recursive: true });
const browser = await launch();
const { send, evaluate, next } = browser;

/**
 * Load a page at a size and scheme, and wait for it to draw: a component page
 * until its first example has, the home page, `''`, until its hero has. `path`
 * is under the base.
 */
async function load(path, { width, theme, screen = null }) {
	await send('Page.enable');
	await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
	await send('Emulation.setDeviceMetricsOverride', {
		width,
		height: 900,
		deviceScaleFactor: 1,
		mobile: false,
		...(screen === null ? {} : { screenWidth: screen.width, screenHeight: screen.height }),
	});
	const loaded = next('Page.loadEventFired');
	await Promise.race([send('Page.navigate', { url: `${origin}${BASE}${path}` }), wait(15000)]);
	await Promise.race([loaded, wait(15000)]);
	// The home page draws no example; a component page always does, and a
	// guide page where it places one (`drawsExample`).
	const drawn = path === ''
		? `document.querySelector('.VPHome .VPHero') !== null`
		: drawsExample(path)
			? `document.querySelector('.sheetsmith-docs-frame .sheetsmith-view') !== null`
			: `document.querySelector('.vp-doc h1') !== null`;
	for (let tries = 0; tries < 100; tries++) {
		if (await evaluate(drawn)) break;
		await wait(100);
	}
	if (!(await evaluate(drawn))) {
		throw new Error(
			path === '' ? 'The home page drew no hero.' : `${path} drew no ${drawsExample(path) ? 'example' : 'heading'}.`,
		);
	}
	await wait(500);
}

/** The whole page, as tall as it lays out. */
async function shoot(name, width) {
	const height = await evaluate('document.documentElement.scrollHeight');
	const shot = await send('Page.captureScreenshot', {
		format: 'png',
		captureBeyondViewport: true,
		clip: { x: 0, y: 0, width, height, scale: 1 },
	});
	writeFileSync(join(out, `${name}.png`), Buffer.from(shot.data, 'base64'));
	console.log(`site/shots/${name}.png`);
}

/** Press the element a page expression finds, with a real pointer. `what` names it in the error. */
async function pressFound(expression, what) {
	const box = await evaluate(`(() => {
		const el = ${expression};
		if (el === null || el === undefined) return null;
		el.scrollIntoView({ block: 'center' });
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	})()`);
	if (box === null) throw new Error(`Nothing found for ${what}.`);
	await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
	await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
	await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
}

/** Press the first element a selector finds, with a real pointer. */
async function pressAt(selector) {
	await pressFound(`document.querySelector(${JSON.stringify(selector)})`, selector);
}

/** Press a control by its accessible name, with a real pointer. */
async function press(label) {
	await pressAt(`[aria-label="${label}"]`);
}

/** Wait for an expression to hold, up to a few seconds, and say whether it did. */
async function until(expression, ms = 5000) {
	for (let waited = 0; waited < ms; waited += 100) {
		if (await evaluate(expression)) return true;
		await wait(100);
	}
	return Boolean(await evaluate(expression));
}

/**
 * The criteria a picture cannot show, asserted and reported one line each
 * (`docs/features/user-docs-site.md`, the land stop). A failure sets the exit
 * code rather than throwing, so every check still reports.
 */
const results = [];
function check(name, passed, detail) {
	results.push(passed);
	console.log(`${passed ? 'PASS' : 'FAIL'} ${name}${passed ? '' : `: ${detail}`}`);
	if (!passed) process.exitCode = 1;
}

/** What the Pool example's max reads now. */
const POOL_MAX = `document.querySelector('.sheetsmith-docs-frame .sheetsmith-pool-max')?.textContent?.trim() ?? null`;
/** What the Level card's field holds now. */
const LEVEL_VALUE = `document.querySelector('.sheetsmith-docs-frame .sheetsmith-card-input')?.value ?? null`;
/** What the Pool example's current points read now. */
const POOL_CURRENT = `document.querySelector('.sheetsmith-docs-frame .sheetsmith-pool-current')?.value ?? null`;
/** Everything the page holds in both storages, as one comparable string. */
const STORAGE = `JSON.stringify([localStorage, sessionStorage].map((store) =>
	Object.keys(store).sort().map((key) => [key, store.getItem(key)])))`;

/**
 * Every request the page made beyond its own origin, from the Resource Timing
 * entries a page keeps across client-side navigation: scripts, styles, fonts,
 * images, `fetch` and XHR alike.
 */
const FOREIGN_REQUESTS = `performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => !name.startsWith(location.origin + '/'))`;

/** What the card named `name` shows in large type: a Computed card is named by its derived number. */
const derivedNamed = (name) =>
	`document.querySelector('.sheetsmith-docs-frame .sheetsmith-card-derived[aria-label=${JSON.stringify(name)}]')?.textContent?.trim() ?? null`;
/** What the Table example's Qty total reads now. */
const QTY_TOTAL = `document.querySelector('.sheetsmith-docs-frame tfoot .sheetsmith-table-value')?.textContent?.trim() ?? null`;
/** What the Roster example's Athletics row reads in its Bonus column. */
const ATHLETICS = `[...document.querySelectorAll('.sheetsmith-docs-frame th.sheetsmith-table-name')]
	.find((th) => th.textContent.trim() === 'Athletics')?.closest('tr')?.querySelector('.sheetsmith-table-value')?.textContent?.trim() ?? null`;

/**
 * One key pressed and released. Enter carries its text; a key with none goes
 * down raw, which is what makes Chrome run its editing command (End moves the
 * caret, Backspace deletes).
 */
async function key(name, code) {
	const enter = name === 'Enter';
	await send('Input.dispatchKeyEvent', { type: enter ? 'keyDown' : 'rawKeyDown', key: name, code: name, windowsVirtualKeyCode: code, ...(enter ? { text: '\r' } : {}) });
	await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code });
}

/** Type over the text of the field a page expression finds, with real input, and commit it with Enter. */
async function typeFound(expression, what, text) {
	await pressFound(expression, what);
	await evaluate(`(${expression}).select()`);
	await send('Input.insertText', { text });
	await key('Enter', 13);
}

/**
 * Change a number field the way the Getting started page tells a reader to:
 * select it with a real pointer press, which on a computer places a caret, take
 * the old number out with End and Backspace, type the new one, press Enter.
 */
async function changeByHand(selector, text) {
	const expression = `document.querySelector(${JSON.stringify(selector)})`;
	await pressFound(expression, selector);
	const length = await evaluate(`(${expression}).value.length`);
	await key('End', 35);
	for (let i = 0; i < length; i++) await key('Backspace', 8);
	await send('Input.insertText', { text });
	await key('Enter', 13);
}

/** Type over the text of the first field a selector finds, and commit it with Enter. */
async function typeInto(selector, text) {
	await typeFound(`document.querySelector(${JSON.stringify(selector)})`, selector, text);
}

/** Load a page under the base and check that nothing it requested left the site. */
async function checkNothingLeaves(path, name) {
	await load(path, { width: 1280, theme: 'light' });
	const foreign = await evaluate(FOREIGN_REQUESTS);
	check(`no request leaves the ${name}`, foreign.length === 0, foreign.join(', '));
}

try {
	for (const page of PAGES) {
		for (const theme of ['light', 'dark']) {
			for (const width of [1280, 390]) {
				await load(`components/${page}`, { width, theme });
				await shoot(`${page}-${theme}-${width}`, width);
			}
		}
	}

	// The home page: light and dark at 1280, and light at 390.
	for (const [theme, width] of [['light', 1280], ['dark', 1280], ['light', 390]]) {
		await load('', { width, theme });
		await shoot(`home-${theme}-${width}`, width);
	}

	// The guide pages: light and dark at 1280, and light at 390.
	for (const page of GUIDE) {
		for (const [theme, width] of [['light', 1280], ['dark', 1280], ['light', 390]]) {
			await load(`guide/${page}`, { width, theme });
			await shoot(`${page}-${theme}-${width}`, width);
		}
	}

	// The nav bar alone at 1280, for the search box that takes its free space.
	await load('', { width: 1280, theme: 'light' });
	await evaluate('window.scrollTo(0, 0)');
	const bar = JSON.parse(await evaluate(`JSON.stringify(document.querySelector('.VPNavBar').getBoundingClientRect())`));
	const crop = await send('Page.captureScreenshot', {
		format: 'png',
		clip: { x: 0, y: 0, width: 1280, height: Math.ceil(bar.bottom), scale: 1 },
	});
	writeFileSync(join(out, 'nav-search-light-1280.png'), Buffer.from(crop.data, 'base64'));
	console.log('site/shots/nav-search-light-1280.png');

	// The stepper: the Pool's increment, found by the name `pool.ts` gives it,
	// pressed once, and given time to commit and redraw.
	await load('components/pool', { width: 1280, theme: 'light' });
	await press('Increase Hit points');
	await wait(1500);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('pool-stepped-light-1280', 1280);

	// The phone: a coarse pointer and a phone's screen, and the example's own
	// detection held to having marked `body` the way the app does.
	await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
	await load('components/pool', { width: 390, theme: 'light', screen: { width: 390, height: 844 } });
	await checkPlatform(evaluate, PHONE);
	await shoot('pool-phone-light-390', 390);
	await send('Emulation.setTouchEmulationEnabled', { enabled: false });

	// Search after an example has mounted: an example drawn on the Pool page,
	// which installs the stub for the rest of the session, then home through the
	// nav, as a reader goes, and the local search for a word only the Pool page
	// holds. The home page draws no example, so the Pool page is what mounts one.
	await load('components/pool', { width: 1280, theme: 'light' });
	await pressAt('.VPNavBar a[href="' + BASE + '"]');
	// The home page drawn, not only routed: the search button moves left once
	// the sidebar goes, and a press before that lands where it used to be.
	const home = await until(`location.pathname === ${JSON.stringify(BASE)} && document.querySelector('.VPHome') !== null`);
	await wait(500);
	await pressAt('.DocSearch-Button');
	const opened = await until(`document.querySelector('#localsearch-input') !== null`);
	if (opened) {
		await pressAt('#localsearch-input');
		await send('Input.insertText', { text: 'temporary' });
	}
	const found = opened && (await until(
		`[...document.querySelectorAll('a.result')].some((a) => a.getAttribute('href').includes('components/pool'))`,
	));
	check('search finds the Pool page after an example mounted', home && found,
		!home ? 'the Home link did not navigate' : !opened ? 'the search box did not open' : 'no result links to components/pool');
	await key('Escape', 27);

	// The site's own appearance switch, still working with the stub installed.
	const darkBefore = await evaluate(`document.documentElement.classList.contains('dark')`);
	await pressAt('.VPNavBar .VPSwitchAppearance');
	const toggled = await until(`document.documentElement.classList.contains('dark') === ${!darkBefore}`);
	check('the theme toggle switches after an example mounted', toggled, 'html.dark did not change');

	// Nothing leaves the page: the Pool page's load, the home page, the search
	// index and the toggle above, all on one page's timeline.
	const foreign = await evaluate(FOREIGN_REQUESTS);
	check('no request leaves the site', foreign.length === 0, foreign.join(', '));

	// Getting started's step, as its page words it: select Level's number,
	// change it to 5, press Enter, and the max reads 10 + 6 × (5 − 1) = 34.
	await load('guide/getting-started', { width: 1280, theme: 'light' });
	const firstBefore = await evaluate(POOL_MAX);
	await changeByHand('.sheetsmith-docs-frame .sheetsmith-card-input', '5');
	const firstMoved = await until(`${POOL_MAX} === '34'`);
	check('on Getting started, selecting Level and changing it to 5 moves the max from 22 to 34',
		firstBefore === '22' && firstMoved, `before ${firstBefore}, after ${await evaluate(POOL_MAX)}`);

	// The same change on the Pool page, which words it the same way, through
	// the plugin's own write, re-read and redraw. Then one press of the Pool's
	// increment in the same load, so the reload below has two edits to undo.
	await load('components/pool', { width: 1280, theme: 'light' });
	const storedBefore = await evaluate(STORAGE);
	const maxBefore = await evaluate(POOL_MAX);
	await changeByHand('.sheetsmith-docs-frame .sheetsmith-card-input', '5');
	const moved = await until(`${POOL_MAX} === '34'`);
	check('selecting Level and changing it to 5 moves the max from 22 to 34', maxBefore === '22' && moved,
		`before ${maxBefore}, after ${await evaluate(POOL_MAX)}`);
	await press('Increase Hit points');
	const stepped = await until(`${POOL_CURRENT} === '19'`);
	check('pressing Increase Hit points moves the current points from 18 to 19', stepped,
		`current ${await evaluate(POOL_CURRENT)}`);

	// Neither edit wrote anything the page keeps, nor asked anything of
	// another origin.
	const storedAfter = await evaluate(STORAGE);
	check('the edits write nothing to localStorage or sessionStorage', storedAfter === storedBefore,
		`before ${storedBefore}, after ${storedAfter}`);
	const foreignAfterEdits = await evaluate(FOREIGN_REQUESTS);
	check('no request leaves the site after the edits', foreignAfterEdits.length === 0, foreignAfterEdits.join(', '));

	// And a reload puts the sample back, because nothing was saved.
	const reloaded = next('Page.loadEventFired');
	await send('Page.reload', { ignoreCache: false });
	await Promise.race([reloaded, wait(15000)]);
	const drawn = await until(`document.querySelector('.sheetsmith-docs-frame .sheetsmith-view') !== null`, 15000);
	const level = await evaluate(LEVEL_VALUE);
	const max = await evaluate(POOL_MAX);
	const current = await evaluate(POOL_CURRENT);
	check('a reload puts the sample back', drawn && level === '3' && max === '22' && current === '18',
		`Level ${level}, max ${max}, current ${current}`);

	/*
	 * `theme.css`'s one unlayered rule that reaches the site: a bare `a`, the
	 * harness's accent and underline, which `demo.css` undoes outside the frame
	 * by coming later in the one stylesheet. A bare link on `body`, outside both
	 * the frame and `.vp-doc`, meets only the base rules, so it has to inherit
	 * its parent's color and carry no underline. Asserted with an example on the
	 * page, because only then does `body` hold the theme class that gives
	 * `--text-accent` a value; without one the stray rule would resolve to
	 * nothing and pass by accident.
	 */
	const link = JSON.parse(await evaluate(`(() => {
		const holder = document.body.createDiv ? document.body.createDiv() : document.body.appendChild(document.createElement('div'));
		const a = holder.appendChild(document.createElement('a'));
		a.href = '#';
		a.textContent = 'probe';
		const seen = {
			themed: document.body.classList.contains('theme-light') || document.body.classList.contains('theme-dark'),
			color: getComputedStyle(a).color,
			parent: getComputedStyle(holder).color,
			decoration: getComputedStyle(a).textDecorationLine,
		};
		holder.remove();
		return JSON.stringify(seen);
	})()`));
	check('a site link outside the example keeps the site\'s color, not the harness accent',
		link.themed && link.color === link.parent && link.decoration === 'none',
		JSON.stringify(link));

	/*
	 * The new pages' interactions (`docs/features/user-docs-site.md`, addendum):
	 * one edit each, through the page's own controls, a shot of the result, and
	 * a check that the number the edit should move moved.
	 */

	// The toggle check above stored the site's appearance, which outranks the
	// emulated scheme on every later load. Cleared, so these shots are light as
	// their names say.
	await evaluate(`localStorage.removeItem('vitepress-theme-appearance')`);

	// Card: Expertise chosen in Training's dropdown moves Stealth from +5 to +7.
	// A native select's own list is drawn by the browser, outside the page, so
	// the choice is set on the element and its change event fired, which is what
	// choosing from that list does.
	await load('components/card', { width: 1280, theme: 'light' });
	const stealthBefore = await evaluate(derivedNamed('Stealth'));
	await evaluate(`(() => {
		const select = document.querySelector('select[aria-label="Training"]');
		select.scrollIntoView({ block: 'center' });
		select.value = '2';
		select.dispatchEvent(new Event('change', { bubbles: true }));
	})()`);
	const chose = await until(`${derivedNamed('Stealth')} === '+7'`);
	check('choosing Expertise moves Stealth from +5 to +7', stealthBefore === '+5' && chose,
		`before ${stealthBefore}, after ${await evaluate(derivedNamed('Stealth'))}`);
	// Scrolled to the variation above, the sticky nav and sidebar would be
	// captured partway down the full-page shot.
	await evaluate('window.scrollTo(0, 0)');
	await shoot('card-chosen-light-1280', 1280);

	// Card set: 18 typed into DEX moves Armor class from 12 to 14.
	await load('components/card-set', { width: 1280, theme: 'light' });
	const armorBefore = await evaluate(derivedNamed('Armor class'));
	await typeInto('input[aria-label="Dexterity"]', '18');
	const armored = await until(`${derivedNamed('Armor class')} === '14'`);
	check('typing 18 into DEX moves Armor class from 12 to 14', armorBefore === '12' && armored,
		`before ${armorBefore}, after ${await evaluate(derivedNamed('Armor class'))}`);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('card-set-changed-light-1280', 1280);

	// Table: a carried row added with a Qty of 2 and a Weight of 3 moves all
	// three numbers, which is what the page's How it works line says. Add row
	// puts focus in the new row's name.
	await load('components/table', { width: 1280, theme: 'light' });
	const TABLE_NUMBERS = `[${QTY_TOTAL}, ${derivedNamed('Carried load')}, ${derivedNamed('Things carried')}].join(' ')`;
	const tableBefore = await evaluate(TABLE_NUMBERS);
	await pressAt('.sheetsmith-docs-frame .sheetsmith-table-add-button');
	await until(`document.activeElement?.classList.contains('sheetsmith-table-name-input') === true`);
	await send('Input.insertText', { text: 'Rations' });
	await key('Enter', 13);
	// The name's commit writes the row and redraws, so the Qty field is found
	// again by its name in the redrawn row rather than reached by Tab.
	await until(`document.querySelector('input[aria-label="Rations Qty"]') !== null`);
	await typeInto('input[aria-label="Rations Qty"]', '2');
	await until(`document.querySelector('input[aria-label="Rations Weight"]') !== null`);
	await typeInto('input[aria-label="Rations Weight"]', '3');
	await wait(500);
	await pressAt('button[aria-label="Rations Carried"]');
	// Held after the redraw too, so a number painted from a draft and then lost
	// on the write cannot pass.
	const added = (await until(`${TABLE_NUMBERS} === '9 21 3'`)) && (await wait(1500), (await evaluate(TABLE_NUMBERS)) === '9 21 3');
	check('adding a carried row with a Qty of 2 and a Weight of 3 moves the Qty total 7 to 9, Carried load 15 to 21 and Things carried 2 to 3',
		tableBefore === '7 15 2' && added, `before ${tableBefore}, after ${await evaluate(TABLE_NUMBERS)}`);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('table-added-light-1280', 1280);

	// Roster: 18 typed into STR moves Athletics from 5 to 6.
	await load('components/roster', { width: 1280, theme: 'light' });
	const athleticsBefore = await evaluate(ATHLETICS);
	await typeInto('input[aria-label="Strength value"]', '18');
	const strong = await until(`${ATHLETICS} === '6'`);
	check('typing 18 into STR moves Athletics from 5 to 6', athleticsBefore === '5' && strong,
		`before ${athleticsBefore}, after ${await evaluate(ATHLETICS)}`);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('roster-changed-light-1280', 1280);

	// The two pages that draw a picture: it is drawn, from the site's own
	// origin, and nothing else leaves the site either.
	for (const page of ['image', 'passport']) {
		await load(`components/${page}`, { width: 1280, theme: 'light' });
		const drew = await until(`(() => {
			const img = document.querySelector('.sheetsmith-docs-frame img');
			return img !== null && img.complete && img.naturalWidth > 0 && img.src.startsWith(location.origin + '/');
		})()`);
		const foreignHere = await evaluate(FOREIGN_REQUESTS);
		check(`the ${page} page draws its picture and no request leaves the site`, drew && foreignHere.length === 0,
			drew ? foreignHere.join(', ') : 'no picture drawn from the site');
	}

	/*
	 * The last four pages' interactions (`docs/features/user-docs-site.md`, the
	 * last four component pages): each one through the page's own controls, a
	 * shot of the result, and checks on what moved and on what had to hold.
	 */

	// Record set: Steady Breath opened, its Uses set to 1, and Ready to use
	// moves from 1 to 2 with the record still open after the redraw the commit
	// makes, which is the reader's place the example holds.
	await load('components/record-set', { width: 1280, theme: 'light' });
	const STEADY_OPEN = `[...document.querySelectorAll('.sheetsmith-docs-frame .sheetsmith-record-disclosure')]
		.find((button) => (button.getAttribute('aria-label') ?? '').endsWith('Steady Breath'))?.getAttribute('aria-expanded') ?? null`;
	const readyBefore = await evaluate(derivedNamed('Ready to use'));
	await press('Open Steady Breath');
	const openedRecord = await until(`${STEADY_OPEN} === 'true'`);
	await typeInto('input[aria-label="Steady Breath Uses"]', '1');
	const ready = await until(`${derivedNamed('Ready to use')} === '2'`);
	check('setting Steady Breath\'s Uses to 1 moves Ready to use from 1 to 2', readyBefore === '1' && ready,
		`before ${readyBefore}, after ${await evaluate(derivedNamed('Ready to use'))}`);
	await wait(500);
	check('Steady Breath stays open after the edit redraws the sheet', openedRecord && (await evaluate(STEADY_OPEN)) === 'true',
		`opened ${openedRecord}, now ${await evaluate(STEADY_OPEN)}`);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('record-set-opened-light-1280', 1280);

	// Stat block: Hawk chosen in the picker. A native select's list is drawn by
	// the browser, so the choice is set and its change fired, as on the Card page.
	await load('components/stat-block', { width: 1280, theme: 'light' });
	const TAGS = `[...document.querySelectorAll('.sheetsmith-docs-frame .sheetsmith-in-play-mark:not(.sheetsmith-sr-only)')].map((tag) => tag.textContent.trim())`;
	const USES = `document.querySelector('.sheetsmith-docs-frame .sheetsmith-stat-block-uses-run')?.getAttribute('aria-valuenow') ?? null`;
	// A card with its own value field is named by the field, so its derived
	// number is found beside that field rather than by a name of its own.
	const derivedBeside = (name) =>
		`document.querySelector('.sheetsmith-docs-frame input[aria-label=${JSON.stringify(name)}]')?.closest('[data-sheetsmith-component]')?.querySelector('.sheetsmith-card-derived')?.textContent?.trim() ?? null`;
	const FORM_NUMBERS = `[${derivedBeside('Armor class')}, ${derivedBeside('Speed')}, ${USES}].join(' ')`;
	const formBefore = await evaluate(FORM_NUMBERS);
	const tagsBefore = await evaluate(TAGS);
	await evaluate(`(() => {
		const select = document.querySelector('select[aria-label="Wild shape: form in play"]');
		select.scrollIntoView({ block: 'center' });
		select.value = '1';
		select.dispatchEvent(new Event('change', { bubbles: true }));
	})()`);
	const switched = await until(`${FORM_NUMBERS} === '12 10 0'`);
	check('choosing Hawk moves Armor class 13 to 12, Speed 40 to 10 and the uses 1 to 0', formBefore === '13 40 1' && switched,
		`before ${formBefore}, after ${await evaluate(FORM_NUMBERS)}`);
	const tagsAfter = await evaluate(TAGS);
	check('the tags read Hawk after the switch, where they read Wolf',
		tagsBefore.length > 0 && tagsBefore.every((tag) => tag === 'Wolf') && tagsAfter.length > 0 && tagsAfter.every((tag) => tag === 'Hawk'),
		`before ${JSON.stringify(tagsBefore)}, after ${JSON.stringify(tagsAfter)}`);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('stat-block-switched-light-1280', 1280);

	// Tab set: Notes chosen. Combat's panel goes inert, and the set's height and
	// the note's text hold, since choosing a tab writes nothing.
	await load('components/tab-set', { width: 1280, theme: 'light' });
	const TAB_HEIGHT = `(() => {
		const tab = document.querySelector('.sheetsmith-docs-frame .sheetsmith-tabset-tab');
		const cell = tab?.closest('[data-sheetsmith-component]');
		return cell === null || cell === undefined ? null : cell.getBoundingClientRect().height;
	})()`;
	const NOTE_TEXT = `document.querySelector('.sheetsmith-docs-note code')?.textContent ?? null`;
	const COMBAT_INERT = `[...document.querySelectorAll('.sheetsmith-docs-frame [inert]')].some((panel) => panel.textContent.includes('Armor class'))`;
	const heightBefore = await evaluate(TAB_HEIGHT);
	const noteBefore = await evaluate(NOTE_TEXT);
	await pressAt('.sheetsmith-docs-frame .sheetsmith-tabset-tab:nth-child(2)');
	const shown = await until(`document.querySelector('.sheetsmith-docs-frame .sheetsmith-tabset-tab[aria-selected="true"]')?.textContent?.trim() === 'Notes'`);
	const inert = await until(COMBAT_INERT);
	const heightAfter = await evaluate(TAB_HEIGHT);
	const noteAfter = await evaluate(NOTE_TEXT);
	check('choosing Notes shows it and makes Combat\'s panel inert', shown && inert, `shown ${shown}, inert ${inert}`);
	check('the tab set keeps its height when Notes is chosen', heightBefore !== null && heightBefore === heightAfter,
		`before ${heightBefore}, after ${heightAfter}`);
	check('choosing a tab leaves the note as it was', noteBefore !== null && noteBefore === noteAfter, 'the note changed');
	await evaluate('window.scrollTo(0, 0)');
	await shoot('tab-set-switched-light-1280', 1280);

	// Nothing leaves the last four pages either.
	for (const page of ['record-set', 'stat-block', 'group', 'tab-set']) {
		await checkNothingLeaves(`components/${page}`, `${page} page`);
	}

	/*
	 * The recipes' interactions (`docs/features/user-docs-site.md`, the fourth
	 * addendum). The recipes page draws four examples, so every lookup is scoped
	 * to the frame holding the example it is about, found by a label only that
	 * example draws.
	 */
	const frame = (label) =>
		`[...document.querySelectorAll('.sheetsmith-docs-frame')].find((f) => [...f.querySelectorAll('*')].some((el) => el.childElementCount === 0 && el.textContent.trim() === ${JSON.stringify(label)}))`;
	const inFrame = (label, selector) => `${frame(label)}?.querySelector(${JSON.stringify(selector)})`;
	// Circles that fill: the second Successes segment pressed fills one more.
	await load('guide/recipes', { width: 1280, theme: 'light' });
	const FILLED = `${frame('Death saves')}?.querySelectorAll('.sheetsmith-track-segment-full').length ?? null`;
	const filledBefore = await evaluate(FILLED);
	await pressFound(`${frame('Death saves')}?.querySelectorAll('.sheetsmith-track-segment')[1]`, 'the second death save');
	const filled = await until(`${FILLED} === ${filledBefore + 1}`);
	check('pressing the second Successes segment fills one more death save, 3 to 4', filledBefore === 3 && filled,
		`before ${filledBefore}, after ${await evaluate(FILLED)}`);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('recipes-circles-light-1280', 1280);

	// Mage Armor: its Active toggle turned on moves Armor class from 15 to 18.
	await load('guide/recipes', { width: 1280, theme: 'light' });
	const MAGE_AC = `${inFrame('Effects', '.sheetsmith-card-derived[aria-label="Armor class"]')}?.textContent?.trim() ?? null`;
	const acBefore = await evaluate(MAGE_AC);
	await pressFound(inFrame('Effects', 'button[aria-label="Mage Armor Active"]'), "Mage Armor's Active toggle");
	const armoredUp = await until(`${MAGE_AC} === '18'`);
	check('turning Mage Armor on moves Armor class from 15 to 18', acBefore === '15' && armoredUp,
		`before ${acBefore}, after ${await evaluate(MAGE_AC)}`);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('recipes-mage-armor-light-1280', 1280);

	// Wild Shape: Hawk chosen in the Stat block's picker, as on the Stat block page.
	await load('guide/recipes', { width: 1280, theme: 'light' });
	const shapeBeside = (name) =>
		`${frame('Wild shape')}?.querySelector('input[aria-label=${JSON.stringify(name)}]')?.closest('[data-sheetsmith-component]')?.querySelector('.sheetsmith-card-derived')?.textContent?.trim() ?? null`;
	const SHAPE_NUMBERS = `[${shapeBeside('Armor class')}, ${shapeBeside('Speed')}].join(' ')`;
	const shapeBefore = await evaluate(SHAPE_NUMBERS);
	await evaluate(`(() => {
		const select = ${inFrame('Wild shape', 'select[aria-label="Wild shape: form in play"]')};
		select.scrollIntoView({ block: 'center' });
		select.value = '1';
		select.dispatchEvent(new Event('change', { bubbles: true }));
	})()`);
	const shaped = await until(`${SHAPE_NUMBERS} === '12 10'`);
	check('choosing Hawk in the recipe moves Armor class 13 to 12 and Speed 40 to 10', shapeBefore === '13 40' && shaped,
		`before ${shapeBefore}, after ${await evaluate(SHAPE_NUMBERS)}`);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('recipes-wild-shape-light-1280', 1280);

	// Level history: a row named 4 added, with Wizard and an HP of 3, moves Level
	// 3 to 4 and the max 26 to 31.
	await load('guide/recipes', { width: 1280, theme: 'light' });
	const HISTORY = `[${inFrame('Level history', '.sheetsmith-card-derived[aria-label="Level"]')}?.textContent?.trim(), ${inFrame('Level history', '.sheetsmith-pool-max')}?.textContent?.trim()].join(' ')`;
	const historyBefore = await evaluate(HISTORY);
	await pressFound(inFrame('Level history', '.sheetsmith-table-add-button'), 'Add row');
	await until(`(${frame('Level history')})?.contains(document.activeElement) === true && document.activeElement.classList.contains('sheetsmith-table-name-input')`);
	await send('Input.insertText', { text: '4' });
	await key('Enter', 13);
	// The name's commit redraws, so each field is found again in the redrawn row.
	const CLASS_FIELD = inFrame('Level history', 'input[aria-label="4 Class"]');
	const HP_FIELD = inFrame('Level history', 'input[aria-label="4 HP"]');
	await until(`(${CLASS_FIELD}) != null`);
	await typeFound(CLASS_FIELD, 'the new row\'s Class', 'Wizard');
	await until(`(${HP_FIELD}) != null`);
	await typeFound(HP_FIELD, 'the new row\'s HP', '3');
	const leveled = (await until(`${HISTORY} === '4 31'`)) && (await wait(1500), (await evaluate(HISTORY)) === '4 31');
	check('adding level 4 with an HP of 3 moves Level 3 to 4 and the max 26 to 31', historyBefore === '3 26' && leveled,
		`before ${historyBefore}, after ${await evaluate(HISTORY)}`);
	await evaluate('window.scrollTo(0, 0)');
	await shoot('recipes-level-history-light-1280', 1280);

	// Nothing leaves the guide pages either.
	for (const page of GUIDE) {
		await checkNothingLeaves(`guide/${page}`, `${page} guide page`);
	}

	console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
} finally {
	await browser.close();
	server.close();
}
