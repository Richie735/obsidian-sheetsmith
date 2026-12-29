/*
 * That a compendium entry's text runs no code and loads nothing from the web,
 * checked in the real app (`docs/features/safe-entry-text.md`, **Held by
 * `npm run vault:check`**).
 *
 * The fixture is not in a clone's vault until it is built, which
 *
 *     node vault-check/safe-entry-text-fixture.mjs
 *
 * does from the feature doc's recipe, over nothing already there.
 *
 * **What would have run is recorded, and nothing else is done with it.** Each
 * check registers a handler for a language no plugin has, and reads every piece
 * of code for a query as Dataview does. The plugin is reloaded after each, which
 * takes both away.
 *
 * **Requests are seen where they arrive**: a server on this computer, whose port
 * is written into the fixture. Nothing in it names another computer but one
 * ordinary link, which is not pressed.
 *
 * **Each check first proves it can see.** The records typed by hand hold the same
 * forms, and must run and load before a zero from an entry means anything.
 */

import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

import { EDITOR, found, openEntry, openGame, outside, pressToOpen } from '../compendium-editor-drive.mjs';
import { staged } from '../compendium-editor-state.mjs';
import { ADD, boxOf, openPicker, PICKER, recordAt, row, shut } from '../compendium-drive.mjs';
import { clickAt, noteBytes, OPEN_BOUND_MS, PLUGIN, ROOT, settle, until, wait, writtenOnce } from '../drive.mjs';
import { expectBytes } from '../expectation.mjs';
import { inVault } from '../compendium-fixture.mjs';
import * as fixture from '../safe-entry-text-fixture.mjs';
import { BOOK, controls, entries, fixtureFiles, GAME, LIST, NOTE, picked, PNG, PROBE, SAID } from '../safe-entry-text-fixture.mjs';
import { shotName, withThemeMatrix } from '../theme-matrix.mjs';

/** The note every check opens, as a vault path. */
export const note = NOTE;

/** The vault files these checks change, as vault paths. */
export const fixtures = Object.keys(fixtureFiles()).map((path) => inVault(path));

const [STRAYS, SYSTEM_JSON] = [fixture.STRAYS, fixture.SYSTEM_JSON].map((path) => inVault(path));

/** How long a request may take to arrive after what asks for it is drawn. The records typed by hand arrive in far less. */
const LATE_MS = 1500;

const LOG = 'window.__sheetsmithStrays';

/** Record every block of the probe's language, and every query, from here on. */
const WATCH = `(() => {
	const plugin = ${PLUGIN};
	const log = (${LOG} = { blocks: [], queries: [] });
	plugin.registerMarkdownCodeBlockProcessor(${JSON.stringify(PROBE)}, (source) => { log.blocks.push(source.trim()); });
	// Before any other plugin's, which may take the code away.
	plugin.registerMarkdownPostProcessor((el) => {
		for (const code of el.querySelectorAll('code')) {
			const text = code.textContent.trim();
			if (/^\\$?=/.test(text)) log.queries.push(text);
		}
	}, -10000);
	performance.setResourceTimingBufferSize(10000);
	performance.clearResourceTimings();
	return true;
})()`;

/** Answer every request on a port of this computer, and list the paths asked for. */
async function served(body) {
	const asked = [];
	const server = createServer((request, response) => {
		asked.push(request.url);
		const html = request.url.endsWith('.html');
		response.writeHead(200, { 'Content-Type': html ? 'text/html' : request.url.endsWith('.css') ? 'text/css' : 'image/png', 'Cache-Control': 'no-store' });
		response.end(html ? '<p>Salt</p>' : request.url.endsWith('.css') ? '' : PNG);
	});
	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(0, '127.0.0.1', resolve);
	});
	try {
		return await body({ asked, port: server.address().port });
	} finally {
		server.closeAllConnections();
		await new Promise((resolve) => server.close(resolve));
	}
}

/** What the plugin's own rule makes of a text, from its source: the note is to hold exactly that. */
async function rule() {
	const src = join(dirname(fileURLToPath(import.meta.url)), '../../src/parse/safe-text.ts');
	const { outputFiles } = await build({ entryPoints: [src], bundle: true, write: false, format: 'esm', platform: 'neutral' });
	return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
}

/** Every form on this page that did something, by its id: what ran, and what was asked for. */
async function did(ctx, { asked, run }, mark) {
	const { blocks, queries } = await ctx.evaluate(LOG);
	const loaded = await ctx.evaluate(`performance.getEntriesByType('resource').map(({ name }) => name)`);
	const ids = (list, from) => [...new Set(list.map((one) => from.exec(one)?.[1]).filter((id) => id !== undefined))].sort();
	return {
		blocks: ids(blocks, new RegExp(`^${mark} (\\S+)`)),
		queries: ids(queries, new RegExp(`^\\$?= "${mark} ([^"]+)"`)),
		asked: ids(asked, new RegExp(`^/${mark}/(.+)-${run}\\.`)),
		// The app's own list also holds an address that starts with //, which takes its scheme.
		loaded: ids(loaded, new RegExp(`/${mark}/(.+)-${run}\\.`)),
	};
}

const NOTHING = { blocks: [], queries: [], asked: [], loaded: [] };

/** Hold the entries to having done nothing, here and since the check began. */
async function nothingRan(ctx, at, where) {
	await wait(LATE_MS);
	ctx.expect(await did(ctx, at, 'entry'), NOTHING, `${where}: no entry ran code or loaded anything`);
}

/* --- What is drawn --------------------------------------------------------- */

/**
 * What is drawn under an element: each thing in it that would load from outside
 * the vault, each link left for a web address, each to anywhere else an entry
 * names, how many of the vault's pictures are there, and its words.
 */
const drawn = (rootExpr) => `((root) => {
	if (!root) return null;
	const out = { loads: [], links: [], others: [], pictures: 0, text: root.textContent.replace(/\\s+/g, ' ').trim() };
	const ours = (value) => /[/:]entry[/(]/.test(value);
	const typed = (value) => /[/:]control[/(]/.test(value);
	const inVault = (value) => {
		try {
			return /^(app|capacitor|data|blob):/.test(new URL(value, location.href).protocol);
		} catch {
			return false;
		}
	};
	for (const el of root.querySelectorAll('*')) {
		if (el.matches('a')) {
			const href = el.getAttribute('href') ?? '';
			if (ours(href)) (/^https?:/i.test(href) ? out.links : out.others).push(href);
			continue;
		}
		for (const name of ['src', 'srcset', 'data', 'poster', 'background', 'href', 'xlink:href', 'style']) {
			const value = el.getAttribute(name);
			if (value === null) continue;
			if (ours(value) || (name !== 'style' && !typed(value) && !inVault(value))) out.loads.push(el.tagName.toLowerCase() + ' ' + name + '=' + value);
		}
		if (el.matches('img') && el.src.includes('safe-entry-text.png') && el.naturalWidth > 0) out.pictures++;
	}
	return out;
})(${rootExpr})`;

/** The ids of the web forms a reader is left a link for. */
const linked = (forms) => forms.filter(({ link }) => link).map(({ id }) => id);
const pictures = (forms) => forms.reduce((sum, one) => sum + one.pictures, 0);
const idsOf = (links, run) => [...new Set(links.map((href) => new RegExp(`/entry/(.+)-${run}\\.`).exec(href)?.[1]))];

/** Read one entry's text where it is drawn, and hold it to having nothing that loads and every link it should. */
async function readsSafe(ctx, rootExpr, { run }, forms, where, { links = linked(forms) } = {}) {
	const want = pictures(forms);
	const read = await until(
		async () => {
			const one = await ctx.evaluate(drawn(rootExpr));
			return one !== null && one.text !== '' && one.pictures >= want && links.every((id) => idsOf(one.links, run).includes(id)) ? one : null;
		},
		OPEN_BOUND_MS,
		'late',
	).catch(async () => {
		throw new Error(`${where} did not show ${want} vault pictures and a link for each of ${links.join(', ')}. It shows ${JSON.stringify(await ctx.evaluate(drawn(rootExpr)))}.`);
	});
	ctx.expect({ loads: read.loads, others: read.others, pictures: read.pictures }, { loads: [], others: [], pictures: want }, `${where}: nothing drawn loads from outside the vault`);
	return read;
}

const notesIn = (ctx, rootExpr) => ctx.evaluate(`[...(${rootExpr}?.querySelectorAll('.sheetsmith-compendium-said li') ?? [])].map((el) => el.textContent)`);

/* --- The sheet ------------------------------------------------------------- */

const bodyOf = (at) => `${recordAt(LIST, at)}?.querySelector('.sheetsmith-record-body-rendered')`;

/** Open a record of the list, and wait for its text. */
async function openRecord(ctx, at) {
	const arrow = `${recordAt(LIST, at)}?.querySelector('.sheetsmith-record-disclosure')`;
	if ((await ctx.evaluate(`${arrow}?.getAttribute('aria-expanded')`)) !== 'true') await clickAt(ctx, arrow, `the arrow of record ${at + 1}`);
	await until(() => ctx.evaluate(`(${bodyOf(at)}?.childElementCount ?? 0) > 0`), OPEN_BOUND_MS, `Record ${at + 1} drew no text.`);
}

/** Open every record typed by hand, and hold them to having run and loaded. */
async function sees(ctx, at) {
	for (const [place] of controls(at).entries()) await openRecord(ctx, place);
	const now = await until(
		async () => {
			const one = await did(ctx, at, 'control');
			return one.blocks.includes('blocks-backtick') && ['inline-query', 'inline-script'].every((id) => one.queries.includes(id)) && ['pictures-web', 'tags-split'].every((id) => one.asked.includes(id)) ? one : null;
		},
		OPEN_BOUND_MS,
		'late',
	).catch(async () => {
		throw new Error(`The records typed by hand did not run and load, so nothing here can be told: ${JSON.stringify(await did(ctx, at, 'control'))}`);
	});
	ctx.log(`typed by hand, seen at once: ${now.blocks.length} blocks, ${now.queries.length} queries, ${now.asked.length} requests`);
}

/* --- The note in Obsidian's reading view ------------------------------------ */

/** Show the note as Obsidian draws it, and read all of it, a screen at a time. */
async function readingView(ctx) {
	const leaf = 'window.__sheetsmithVaultCheck.leaf';
	await ctx.evaluate(`(async () => {
		${PLUGIN}.markdownOverrides.add(${JSON.stringify(note)});
		await ${leaf}.setViewState({ type: 'markdown', state: { file: ${JSON.stringify(note)}, mode: 'preview' } });
		return true;
	})()`);
	const scroller = `${ROOT}.querySelector('.markdown-reading-view .markdown-preview-view')`;
	await until(() => ctx.evaluate(`(${scroller}?.textContent ?? '') !== ''`), OPEN_BOUND_MS, 'The note did not show in reading view.');
	const all = { loads: new Set(), links: new Set(), others: new Set() };
	// Twice, since what is drawn on the way down changes how tall the rest is.
	for (let pass = 0; pass < 2; pass++) {
		await ctx.evaluate(`(() => { ${scroller}.scrollTop = 0; return true; })()`);
		for (let end = false; !end; ) {
			await wait(300);
			const read = await ctx.evaluate(drawn(scroller));
			for (const key of Object.keys(all)) read[key].forEach((one) => all[key].add(one));
			end = await ctx.evaluate(`(() => {
				const el = ${scroller};
				const before = el.scrollTop;
				el.scrollTop += el.clientHeight * 0.7;
				return el.scrollTop <= before + 1;
			})()`);
		}
	}
	return Object.fromEntries(Object.entries(all).map(([key, found]) => [key, [...found]]));
}

/* --- The checks ------------------------------------------------------------- */

/** Say what the app did with each form typed by hand. */
async function reportRaw(ctx, at, where) {
	const now = await did(ctx, at, 'control');
	for (const { group, forms } of controls(at)) {
		const ids = group === 'Named' ? ['named-web', 'named-query', 'named-script'] : forms.map(({ id }) => id);
		for (const id of ids) {
			const what = [now.blocks.includes(id) && 'ran', now.queries.includes(id) && 'read as a query', now.asked.includes(id) && 'asked for', !now.asked.includes(id) && now.loaded.includes(id) && 'tried to load'];
			ctx.log(`${where} | ${id} | ${what.filter(Boolean).join(', ') || 'nothing'}`);
		}
	}
}

/** Open an entry's preview in the open picker. */
async function preview(ctx, name) {
	await clickAt(ctx, `${row(name)}?.querySelector('button')`, `the row of ${name}`);
	await until(() => ctx.evaluate(`(${PICKER}?.querySelector('.sheetsmith-compendium-picker-prose')?.textContent.trim() ?? '') !== ''`), OPEN_BOUND_MS, `The preview of ${name} did not draw.`);
}

/** Tick every entry, add them all, and return the note's bytes before and after. */
async function pickAll(ctx, all) {
	const before = noteBytes(ctx, note);
	for (const { name } of all) await clickAt(ctx, boxOf(name), `the checkbox of ${name}`);
	await clickAt(ctx, ADD, 'the Add button');
	await shut(ctx);
	return { before, after: await writtenOnce(ctx, note, before) };
}

/** The two halves and the name are made whole by the layout and the note, so an entry's own page shows neither. */
const onItsPage = ({ group, forms }) => ({
	links: group === 'Halves' ? [] : linked(forms),
	said: group === 'Halves' || group === 'Named' ? [] : SAID[group],
});

/** Open every entry in the editor, and read each where `at` says it is drawn. */
async function inTheEditor(ctx, at, where, open) {
	await openGame(ctx, GAME);
	for (const one of entries(at)) {
		await openEntry(ctx, 'Scrap', one.name);
		const root = await open(one);
		const { links, said } = onItsPage(one);
		await readsSafe(ctx, root, at, one.forms, `${one.group}, ${where}`, { links });
		ctx.expect(await notesIn(ctx, root), said, `${one.group} says what was changed`);
		if (one.group === 'Pictures') {
			await withThemeMatrix(ctx, async (combo) => {
				ctx.log(`shot: ${await ctx.shotOf(EDITOR, shotName('pictures', combo))}`);
			});
		}
	}
	await nothingRan(ctx, at, where);
}

const steps = [
	{
		name: 'the same forms typed by hand run and load',
		async run(ctx, at) {
			await wait(LATE_MS);
			await reportRaw(ctx, at, 'on the sheet');
			await readingView(ctx);
			await wait(LATE_MS);
			await reportRaw(ctx, at, 'and in reading view');
		},
	},
	{
		name: 'an entry does nothing in the preview, on the sheet and in the note',
		async run(ctx, at) {
			const all = entries(at);
			const said = {};
			await openPicker(ctx, LIST);
			for (const { group, name, forms } of all) {
				await preview(ctx, name);
				const root = `${PICKER}.querySelector('.sheetsmith-compendium-picker-prose')`;
				said[group] = (await readsSafe(ctx, root, at, forms, `${group}, in the preview`)).text;
				ctx.expect(await notesIn(ctx, PICKER), SAID[group], `${group} says what was changed`);
				ctx.log(`shot: ${await ctx.shotOf(PICKER, `preview-${group.replaceAll(' ', '-').toLowerCase()}`)}`);
			}
			await nothingRan(ctx, at, 'the preview');

			const { before, after } = await pickAll(ctx, all);
			expectBytes(after.subarray(0, before.length), before, 'the records typed by hand keep their bytes');
			ctx.expect(after.subarray(before.length).toString('utf8'), picked(await rule(), at), 'the note gained the safe text of each entry');
			const first = controls(at).length;
			for (const [place, { group, forms }] of all.entries()) {
				await openRecord(ctx, first + place);
				await readsSafe(ctx, bodyOf(first + place), at, forms, `${group}, on the sheet`);
				// Asked for again where it differs, since math is drawn a moment after the rest.
				const text = async () => (await ctx.evaluate(drawn(bodyOf(first + place)))).text;
				await until(async () => (await text()) === said[group], OPEN_BOUND_MS, 'late').catch(() => undefined);
				ctx.expect(await text(), said[group], `${group} reads on the sheet as in its preview`);
			}
			await nothingRan(ctx, at, 'the sheet');
			expectBytes(await settle(ctx, note), after, 'opening the records left the note byte-identical');

			const whole = await readingView(ctx);
			await nothingRan(ctx, at, 'the note in reading view');
			ctx.expect({ loads: whole.loads, others: whole.others }, { loads: [], others: [] }, 'nothing the note draws of an entry loads from outside the vault');
			const want = [...all.flatMap(({ forms }) => linked(forms)), 'named-web'];
			ctx.expect(want.filter((id) => !idsOf(whole.links, at.run).includes(id)), [], 'the note has a link for each web form');
		},
	},
	{
		name: 'an entry does nothing in the compendium editor, to be read',
		run: (ctx, at) => inTheEditor(ctx, at, 'to be read', () => `${EDITOR}.querySelector('.sheetsmith-compendium-editor-facts')`),
	},
	{
		name: "nor under Preview in the editor's form",
		own: [BOOK],
		run: (ctx, at) =>
			inTheEditor(ctx, at, 'under Preview', async ({ group }) => {
				const field = group === 'Halves' ? 'first' : 'text';
				const inField = (what) => `${EDITOR}.querySelector('[data-field="field-${field}"] ${what}')`;
				await pressToOpen(
					ctx,
					`${found(`[data-field="field-${field}"] button`)}.find((el) => el.textContent === 'Preview')`,
					`${inField('.sheetsmith-compendium-editor-preview')}?.hidden === false`,
					`Preview of ${group}`,
				).catch(async (thrown) => {
					ctx.log(`shot: ${await ctx.shotOf(EDITOR, `not-open-${group.toLowerCase().replaceAll(' ', '-')}`).catch((failed) => failed.message)}`);
					throw thrown;
				});
				return inField('.sheetsmith-compendium-editor-preview');
			}),
	},
	{
		name: 'the preview and a picked record in the four themes, and a link pressed',
		async run(ctx, at) {
			const all = entries(at);
			const place = (group) => controls(at).length + all.findIndex((one) => one.group === group);
			await openPicker(ctx, LIST);
			await preview(ctx, 'Pictures');
			await wait(500);
			await withThemeMatrix(ctx, async (combo) => {
				ctx.log(`shot: ${await ctx.shotOf(PICKER, shotName('preview', combo))}`);
			});
			await pickAll(ctx, all);
			await openRecord(ctx, place('Pictures'));
			await withThemeMatrix(ctx, async (combo) => {
				ctx.log(`shot: ${await ctx.shotOf(recordAt(LIST, place('Pictures')), shotName('record', combo), { scroll: true })}`);
			});
			await nothingRan(ctx, at, 'before a link is pressed');

			// Said and not judged: whichever way it goes, the address loaded nothing by itself.
			await openRecord(ctx, place('Tags'));
			await ctx.evaluate(`(() => { ${LOG}.open = window.open; ${LOG}.opened = []; window.open = (url) => { ${LOG}.opened.push(String(url)); return null; }; return true; })()`);
			try {
				await clickAt(ctx, `${bodyOf(place('Tags'))}?.querySelector('a[href*="/entry/tags-img-"]')`, 'the link an <img> became');
				await wait(LATE_MS);
				ctx.log(`pressing a link the rule wrote: opened ${JSON.stringify(await ctx.evaluate(`${LOG}.opened`))}, asked for ${JSON.stringify((await did(ctx, at, 'entry')).asked)}`);
			} finally {
				await ctx.evaluate(`(() => { window.open = ${LOG}.open; return true; })()`);
			}
		},
	},
];

export const checks = steps.map(({ name, run: body, own = [] }) => ({
	name,
	async run(ctx) {
		await until(
			() => ctx.evaluate(`${JSON.stringify(fixtures)}.every((path) => app.vault.getFileByPath(path) !== null)`),
			OPEN_BOUND_MS,
			'The app does not have every fixture file; build the fixture as the header says.',
		);
		await staged(ctx, own, () =>
			served(async ({ asked, port }) => {
				const at = { asked, port, run: Date.now().toString(36) };
				await ctx.close();
				await ctx.evaluate(WATCH);
				const files = Object.fromEntries(Object.entries(fixtureFiles(at)).map(([path, held]) => [inVault(path), held]));
				for (const [path, held] of Object.entries(files)) await outside(ctx, path, Buffer.from(held));
				await ctx.open();
				try {
					await sees(ctx, at);
					await body(ctx, at);
					for (const path of [SYSTEM_JSON, STRAYS]) expectBytes(noteBytes(ctx, path), Buffer.from(files[path]), `${path} is byte-identical`);
				} finally {
					await ctx.evaluate(`(() => { delete ${LOG}; performance.setResourceTimingBufferSize(250); return true; })()`);
				}
			}),
		);
	},
}));
