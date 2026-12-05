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
 * - `pool-phone-light-390.png`: a coarse pointer on a 390 × 844 screen, with
 *   the example's own phone detection asserted on `body` before the shot. It
 *   deliberately does not stage the classes itself, so a detection that failed
 *   throws rather than drawing a plausible desktop card.
 *
 * Then the checks a picture cannot make, one `PASS` or `FAIL` line each, and a
 * non-zero exit if any fails: search finds Pool after an example mounted, the
 * theme toggle still switches, no request leaves the site, typing 5 into Level
 * moves the max to 34 and Increase moves the current to 19, the edits write
 * nothing to storage and request nothing off the site, a reload puts all three
 * numbers back, and a site link outside the example keeps the site's color.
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
const PAGES = readdirSync(join(dist, 'components'))
	.filter((file) => file.endsWith('.html'))
	.map((file) => file.slice(0, -'.html'.length))
	.sort();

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
	// The home page draws no example; a component page always does.
	const drawn = path === ''
		? `document.querySelector('.VPHome .VPHero') !== null`
		: `document.querySelector('.sheetsmith-docs-frame .sheetsmith-view') !== null`;
	for (let tries = 0; tries < 100; tries++) {
		if (await evaluate(drawn)) break;
		await wait(100);
	}
	if (!(await evaluate(drawn))) {
		throw new Error(path === '' ? 'The home page drew no hero.' : `${path} drew no example.`);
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

/** Press the first element a selector finds, with a real pointer. */
async function pressAt(selector) {
	const box = await evaluate(`(() => {
		const el = document.querySelector(${JSON.stringify(selector)});
		if (el === null) return null;
		el.scrollIntoView({ block: 'center' });
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	})()`);
	if (box === null) throw new Error(`Nothing matches ${selector}.`);
	await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
	await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
	await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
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
	await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
	await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });

	// The site's own appearance switch, still working with the stub installed.
	const darkBefore = await evaluate(`document.documentElement.classList.contains('dark')`);
	await pressAt('.VPNavBar .VPSwitchAppearance');
	const toggled = await until(`document.documentElement.classList.contains('dark') === ${!darkBefore}`);
	check('the theme toggle switches after an example mounted', toggled, 'html.dark did not change');

	// Nothing leaves the page: the Pool page's load, the home page, the search
	// index and the toggle above, all on one page's timeline.
	const foreign = await evaluate(FOREIGN_REQUESTS);
	check('no request leaves the site', foreign.length === 0, foreign.join(', '));

	// Typing 5 into Level moves the max, through the plugin's own write,
	// re-read and redraw: 10 + 6 × (5 − 1) = 34. Then one press of the Pool's
	// increment in the same load, so the reload below has two edits to undo.
	await load('components/pool', { width: 1280, theme: 'light' });
	const storedBefore = await evaluate(STORAGE);
	const maxBefore = await evaluate(POOL_MAX);
	await pressAt('.sheetsmith-docs-frame .sheetsmith-card-input');
	await evaluate(`document.querySelector('.sheetsmith-docs-frame .sheetsmith-card-input').select()`);
	await send('Input.insertText', { text: '5' });
	await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
	await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
	const moved = await until(`${POOL_MAX} === '34'`);
	check('typing 5 into Level moves the max from 22 to 34', maxBefore === '22' && moved,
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
	console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
} finally {
	await browser.close();
	server.close();
}
