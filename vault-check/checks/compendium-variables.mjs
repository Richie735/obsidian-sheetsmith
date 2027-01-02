/*
 * A game's variables, checked in the real app (`docs/features/compendium-variables.md`,
 * **Build 1** and **Build 2, held by `npm run vault:check -- compendium-variables`**).
 *
 * The fixture is not in a clone's vault until it is built, which
 *
 *     node vault-check/compendium-variables-fixture.mjs
 *
 * does from the feature doc's recipe, over nothing already there.
 *
 * **Each way through is one function run three times**: by the mouse, by keyboard alone
 * and by taps on the app's own phone at 380 wide. What differs is only how a control is
 * pressed, so all of it is held to all of them. One button of the sheet is out of a
 * finger's reach on that phone, and is pressed by key there (`pickCharm`).
 *
 * Every file is held to its bytes after each part, but for the one that part is to
 * change. How many kinds stay in sight under the row of the variables is measured where
 * it was before, by `compendium-editor-layout.mjs`.
 *
 * **Two ways of the modifier form are on entries of Core rules**, which the recipe has to
 * be read-only. They run with that book allowed to be edited, as a person would allow it,
 * in steps of their own: the other ways count on it being locked.
 */

import { rmdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import {
	asBuilt,
	boxIn,
	button,
	changesOf,
	chooseChange,
	EDITOR,
	expectFits,
	expectFocus,
	expectTall,
	fill,
	focusOn,
	found,
	inApp,
	keyed,
	moreOption,
	newEntry,
	offer,
	openEntry,
	openGame,
	opened,
	outside,
	pageKeyed,
	pageSays,
	problemsListed,
	save,
	savesTo,
	SEARCH_BOX,
	searchChanges,
	SUGGESTED,
	toKinds,
} from '../compendium-editor-drive.mjs';
import { staged } from '../compendium-editor-state.mjs';
import { atRest } from '../at-rest.mjs';
import { BOX_HELPERS, FINGER } from '../boxes.mjs';
import { ADD, component, listed, onDesktop, onPhone, openPicker, openPickerByKeys, pickButton, search, shut, tabUntil, tick } from '../compendium-drive.mjs';
import { fixtureFiles, HARBOR, LANTERN, LAYOUT, NOTE, ORCHARD, OWN_BOOKS, OWN_GAMES, SKERRY } from '../compendium-variables-fixture.mjs';
import { clickAt, noteBytes, OPEN_BOUND_MS, PLUGIN, pointerAway, press, reloadPlugin, ROOT, selectAll, tapAt, thenAlways, type, until, wait, writtenOnce } from '../drive.mjs';
import { expectBytes } from '../expectation.mjs';
import { shotName, withThemeMatrix } from '../theme-matrix.mjs';

/** The note every check opens, as a vault path. */
export const note = NOTE;

const BUILT = Object.fromEntries(Object.entries(fixtureFiles()).map(([path, held]) => [path, Buffer.from(held)]));

/** The vault files these checks may change, as vault paths. */
export const fixtures = Object.keys(BUILT);

const systemOf = ({ folder }) => `${folder}/system.sheetbook`;
const LANTERN_SYSTEM = systemOf(LANTERN);
const MY_ORCHARD = `${ORCHARD.folder}/homebrew/my-orchard.sheetbook`;
const MY_LANTERN = `${LANTERN.folder}/homebrew/my-lantern.sheetbook`;
const CORE_RULES = `${LANTERN.folder}/core-rules.sheetbook`;
/** The book that the first entry of Bare Skerry makes, which its check takes away again. */
const SKERRY_BOOK = `${SKERRY.folder}/homebrew/homebrew.sheetbook`;
export const created = [SKERRY_BOOK];

/* --- Files ----------------------------------------------------------------- */

/** `bytes` with one run of them, there once, as another. */
function swapped(bytes, from, to) {
	const text = bytes.toString('utf8');
	if (text.split(from).length !== 2) throw new Error(`"${from}" is not there once.`);
	return Buffer.from(text.replace(from, () => to));
}

/** Every file is as it was built, but for these. */
function expectOthers(ctx, ...changed) {
	for (const [path, bytes] of Object.entries(BUILT)) if (!changed.includes(path)) expectBytes(noteBytes(ctx, path), bytes, `${path} is byte-identical`);
}

const variablesIn = (bytes) => JSON.parse(bytes.toString('utf8')).variables ?? [];

/** What was there is there still, up to where the list was added at the end of the file. */
function expectListAdded(ctx, path, after) {
	const before = BUILT[path].toString('utf8');
	const kept = before.slice(0, before.trimEnd().lastIndexOf('\n}'));
	ctx.expect([after.toString('utf8').startsWith(kept), after.toString('utf8').endsWith('\n}\n')], [true, true], `everything ${path} had is as it was`);
}

/* --- Pressing by keys ------------------------------------------------------- */

const ROWS = `${found('.sheetsmith-compendium-editor-page .sheetsmith-compendium-editor-entry')}.filter((el) => el.offsetParent !== null)`;

/** Go to a control by Tab, or by the arrows in a table and a menu, and press it. A box is only gone to. */
async function byKeys(ctx, expr, what) {
	await until(() => ctx.evaluate(`${expr} != null`), OPEN_BOUND_MS, `${what} is not there.`);
	const is = await ctx.evaluate(`((el) => el.matches('.menu .menu-item, .suggestion-item') ? 'item' : el.matches('textarea, input') ? 'box' : ${ROWS}.includes(el) ? 'row' : 'button')(${expr})`);
	if (is === 'item') {
		// In a menu, and in a list of suggestions.
		const chosen = () => ctx.evaluate(`['selected', 'is-selected'].some((name) => ${expr}.classList.contains(name))`);
		for (let left = 20; left > 0 && !(await chosen()); left--) {
			await press(ctx, 'ArrowDown');
			await wait(120);
		}
		ctx.expect(await chosen(), true, `the arrows reach ${what}`);
		await press(ctx, 'Enter', { text: '\r' });
		return;
	}
	/** Which way it is from what has focus. */
	const to = async (target) => {
		const shift = await ctx.evaluate(`((el, at) => at !== document.body && (el.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)(${target}, document.activeElement)`);
		await tabUntil(ctx, focusOn(target), what, { shift });
	};
	if (is === 'row') {
		const steps = () => ctx.evaluate(`((rows) => { const at = rows.indexOf(document.activeElement); return at === -1 ? null : rows.indexOf(${expr}) - at; })(${ROWS})`);
		if ((await steps()) === null) await to(`${ROWS}[0]`);
		for (let left = await steps(); left !== 0; left -= Math.sign(left)) await press(ctx, left > 0 ? 'ArrowDown' : 'ArrowUp');
	} else await to(expr);
	ctx.expect(await ctx.evaluate(focusOn(expr)), true, `focus is on ${what}`);
	if (is === 'row') await press(ctx, 'Enter', { text: '\r' });
	else if (is === 'button') await press(ctx, 'Space');
}

/** Press **Undo** in the notice on screen. It goes by itself, so by keys it is given the focus and then pressed. */
async function undo(ctx, by) {
	const action = `[...document.querySelectorAll('.notice .sheetsmith-notice-action')].filter((el) => el.textContent === 'Undo').at(-1)`;
	if (by !== byKeys) return by(ctx, action, 'Undo in the notice');
	await ctx.evaluate(`(() => { ${action}.focus(); return true; })()`);
	await press(ctx, 'Space');
}

const noticeSays = (ctx, words) =>
	until(() => ctx.evaluate(`[...document.querySelectorAll('.notice')].some((el) => el.textContent.includes(${JSON.stringify(words)}))`), OPEN_BOUND_MS, `No notice said "${words}".`);

/* --- The page of the variables ------------------------------------------------ */

const BOX = '.sheetsmith-compendium-editor-unlisted';
const rowKey = (id) => pageKeyed(`variable ${id}`);
/** Each row as its cells say it, and each heading by itself. */
const rowsIn = (ctx) =>
	ctx.evaluate(`${found('.sheetsmith-compendium-editor-variables tbody tr')}.map((row) => [...row.children].map((cell) => (cell.querySelector('button') ?? cell).textContent))`);
/** The names in the box, each a button, and then what else it offers. */
const boxHas = (ctx) => ctx.evaluate(`${found(`${BOX} button`)}.map((el) => el.textContent)`);
/** Whether **Add all** is beside the first line of the sentence over the names, and not under it. */
const allIsBeside = (ctx) =>
	ctx.evaluate(`(() => {
		const all = ${pageKeyed('add-all')}.getBoundingClientRect();
		const words = document.createRange();
		words.selectNodeContents(${EDITOR}.querySelector('${BOX} p'));
		const [line] = words.getClientRects();
		return all.left >= line.right && all.top < line.bottom && all.bottom > line.top;
	})()`);
const boxSays = (ctx) => ctx.evaluate(`${EDITOR}?.querySelector('${BOX}')?.textContent ?? ''`);
const mainsIn = (ctx) => ctx.evaluate(`${found('.mod-cta')}.filter((el) => el.offsetParent !== null).map((el) => el.textContent)`);
const expectMain = async (ctx, words, where) => ctx.expect(await mainsIn(ctx), words, `the main button ${where}`);
const isText = (ctx, key) => ctx.evaluate(`${boxIn(key)} == null`);

async function toVariables(ctx, by) {
	if (await ctx.evaluate(`${EDITOR}?.querySelector('.sheetsmith-compendium-editor-page .sheetsmith-compendium-editor-title')?.textContent === 'Variables'`)) return;
	await toKinds(ctx, by);
	await by(ctx, keyed('variables'), 'Variables');
	await opened(ctx, 'Variables');
}

/** Show a game's variables, with every file as built. */
async function openVariables(ctx, game, by) {
	await asBuilt(ctx, BUILT);
	await openGame(ctx, game.name);
	if (by === byKeys) await ctx.evaluate(`(() => { ${keyed('games')}?.focus(); return true; })()`);
	await toVariables(ctx, by);
}

async function openVariable(ctx, id, name, by) {
	await toVariables(ctx, by);
	await by(ctx, rowKey(id), `the row of ${name}`);
	await opened(ctx, name);
}

async function back(ctx, by) {
	await by(ctx, keyed('back'), 'Back to variables');
	await opened(ctx, 'Variables');
}

/** Everything that was to be pressed or read on this screen can be. */
async function expectScreen(ctx, by, where) {
	if (by !== tapAt) return;
	await expectTall(ctx, where);
	await expectFits(ctx, where);
	ctx.expect(
		await ctx.evaluate(`${found('.sheetsmith-compendium-editor-page :is(button, td, p, h3)')}
			.filter((el) => el.offsetParent !== null && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent)`),
		[],
		`no text of ${where} is cut`,
	);
}

/* --- The ways through ------------------------------------------------------------ */

/** Lanternreach as it opens: its rows, their headings and counts, and the box. */
async function readsList(ctx, by) {
	await openGame(ctx, LANTERN.name);
	await toKinds(ctx, by);
	ctx.expect(await ctx.evaluate(`${keyed('variables')}.getAttribute('aria-label')`), 'Variables, 6', 'the row on the left counts them');
	const wrong = await problemsListed(ctx);
	ctx.log(wrong);
	ctx.expect(
		['armor is listed twice in system.sheetbook', '"cold ward" is not a name', 'Brawn'].map((words) => wrong.includes(words)),
		[true, true, false],
		'Problems has the second Armor and Cold ward, and not Brawn',
	);
	await openVariables(ctx, LANTERN, by);
	ctx.expect(
		await rowsIn(ctx),
		[
			['Health', 'hp', 'Life', '1 entry'],
			['Lull', 'lull', '', 'Not used'],
			['Defense'],
			['Armor', 'armor', 'AR', '3 entries'],
			['Echo', 'echo', '', 'Not used'],
			['All saves', '@saves', '', '1 entry'],
			['Abilities'],
			['Might', 'might', '', '2 entries'],
		],
		'the table is what the recipe says',
	);
	ctx.expect(await boxHas(ctx), ['Add all 4', '@skills', 'Armor', 'renown', 'worn'], 'the box has the four names that are not listed');
	const said = await boxSays(ctx);
	ctx.expect(
		['Armor differs from armor only in capitals.', 'it may be a field of the record and not a variable'].filter((words) => !said.includes(words)),
		[],
		'it says which is like another, and which may be a field',
	);
	ctx.expect(said.indexOf('only in capitals.') < said.indexOf('Used only in conditions'), true, 'the word on capitals is under the row that has the name');
	ctx.expect(await allIsBeside(ctx), true, "Add all is on the sentence's first line, at its right");
	await expectMain(ctx, ['Add variable'], 'is Add variable where something is listed');
	await expectScreen(ctx, by, 'the variables');
	expectOthers(ctx);
}

/** One name added from the box and taken back, and several at once. */
async function addsNames(ctx, by) {
	await openVariables(ctx, LANTERN, by);
	const before = BUILT[LANTERN_SYSTEM];
	await by(ctx, pageKeyed('add renown'), '+ renown');
	const added = await writtenOnce(ctx, LANTERN_SYSTEM, before);
	ctx.expect(variablesIn(added).at(-1), { id: 'renown', name: 'Renown' }, 'it is listed under the name made of it');
	ctx.expect((await boxHas(ctx)).includes('renown'), false, 'and is in the box no more');
	await noticeSays(ctx, 'Added 1 variable to Lanternreach.');
	await undo(ctx, by);
	await until(() => noteBytes(ctx, LANTERN_SYSTEM).equals(before), OPEN_BOUND_MS, 'Undo did not give the file back byte for byte.');
	ctx.expect((await boxHas(ctx)).includes('renown'), true, 'and it is in the box again');

	await by(ctx, keyed('add-several'), 'Add several');
	const box = "document.querySelector('.modal textarea')";
	await until(() => ctx.evaluate(`${box} !== null`), OPEN_BOUND_MS, 'Add several did not open.');
	await by(ctx, box, 'the box of Add several');
	await type(ctx, 'Tide\nArmor\nDeep water');
	const add = "[...document.querySelectorAll('.modal button')].find((el) => el.textContent === 'Add 2')";
	await until(() => ctx.evaluate(`${add} !== undefined`), OPEN_BOUND_MS, 'The button does not count two.');
	if (by !== byKeys) {
		await withThemeMatrix(ctx, async (combo) => ctx.log(`shot: ${await ctx.shotOf("document.querySelector('.modal')", shotName(by === tapAt ? 'several-380' : 'several', combo))}`));
	}
	await by(ctx, add, 'Add 2');
	const both = await writtenOnce(ctx, LANTERN_SYSTEM, before);
	ctx.expect(variablesIn(both).slice(-2), [{ id: 'tide', name: 'Tide' }, { id: 'deep_water', name: 'Deep water' }], 'the two that can be are added in one write');
	expectOthers(ctx, LANTERN_SYSTEM);
}

/** One that is locked, one that another book lists too, and what a delete of that leaves. */
async function readsAndDeletes(ctx, by) {
	await openVariables(ctx, LANTERN, by);
	await openVariable(ctx, 'lull', 'Lull', by);
	await pageSays(ctx, 'This variable comes from Core rules and cannot be changed here.');
	ctx.expect(
		[await isText(ctx, 'name'), await ctx.evaluate(`[${button('Save')}, ${button('Delete')}].every((el) => el === undefined)`), await ctx.evaluate(`${button('Allow editing')} !== undefined`)],
		[true, true, true],
		'Lull is text, with no Save and no Delete, and offers Allow editing',
	);
	await expectScreen(ctx, by, 'a locked variable');
	await back(ctx, by);

	await openVariable(ctx, 'might', 'Might', by);
	await pageSays(ctx, 'My lantern lists it too. This one is used.');
	await pageSays(ctx, 'and the one in My lantern is used instead.');
	const before = noteBytes(ctx, LANTERN_SYSTEM);
	await by(ctx, button('Delete'), 'Delete');
	await writtenOnce(ctx, LANTERN_SYSTEM, before);
	await opened(ctx, 'Variables');
	ctx.expect((await rowsIn(ctx)).find(([, id]) => id === 'might'), ['Brawn', 'might', '', '2 entries'], 'Brawn is listed with the same two');
	ctx.expect(await boxHas(ctx), ['Add all 4', '@skills', 'Armor', 'renown', 'worn'], 'and nothing is new in the box');
	await noticeSays(ctx, 'The one in My lantern is used now.');
	await undo(ctx, by);
	await until(() => noteBytes(ctx, LANTERN_SYSTEM).equals(before), OPEN_BOUND_MS, 'Undo did not give the file back byte for byte.');
	await opened(ctx, 'Might');
	expectOthers(ctx);
}

/** A name changed with no entry's file, and a spelling that nothing is known to use. */
async function changes(ctx, by) {
	await openVariables(ctx, LANTERN, by);
	await openVariable(ctx, 'armor', 'Armor', by);
	ctx.expect(await isText(ctx, 'id'), true, 'a spelling in use is text');
	await pageSays(ctx, '3 entries use this spelling, so it cannot change: Ember ward, Hide coat and Ember ward.');
	const before = noteBytes(ctx, LANTERN_SYSTEM);
	await fill(ctx, 'name', 'Armor class', by);
	const renamed = await save(ctx, LANTERN_SYSTEM, by);
	expectBytes(renamed, swapped(before, '"name": "Armor"', '"name": "Armor class"'), 'its name alone changed');
	expectOthers(ctx, LANTERN_SYSTEM);
	await back(ctx, by);

	await openVariable(ctx, 'echo', 'Echo', by);
	await fill(ctx, 'id', 'echoes', by);
	await pageSays(ctx, 'broken.sheetbook could not be read, so entries in it may use echo.');
	await pageSays(ctx, 'A modifier of Cracked charm in core-rules.sheetbook could not be read, so it may use echo.');
	await pageSays(ctx, 'A layout that matches echo keeps that line under Names.');
	await expectScreen(ctx, by, 'a variable');
	expectBytes(await save(ctx, LANTERN_SYSTEM, by), swapped(renamed, '"id": "echo"', '"id": "echoes"'), 'its spelling alone changed');
	expectOthers(ctx, LANTERN_SYSTEM);
}

/** One deleted and put back, by Undo and after the plugin was loaded again. */
async function putsBack(ctx, by) {
	await openVariables(ctx, LANTERN, by);
	const before = BUILT[LANTERN_SYSTEM];
	const remove = async () => {
		await openVariable(ctx, 'echo', 'Echo', by);
		await by(ctx, button('Delete'), 'Delete');
		const gone = await writtenOnce(ctx, LANTERN_SYSTEM, before);
		ctx.expect(gone.toString('utf8').includes('2.50'), false, 'it is gone with what no form shows');
	};
	await remove();
	await undo(ctx, by);
	await until(() => noteBytes(ctx, LANTERN_SYSTEM).equals(before), OPEN_BOUND_MS, 'Undo did not give the file back byte for byte.');
	await opened(ctx, 'Echo');
	await back(ctx, by);
	await remove();
	await reloadPlugin(ctx);
	await openGame(ctx, LANTERN.name);
	await toKinds(ctx, by);
	if (by === byKeys) await ctx.evaluate(`(() => { ${keyed('games')}.focus(); return true; })()`);
	await moreOption(ctx, 'Game settings', by);
	await opened(ctx, 'Game settings');
	const put = `${found('button')}.find((el) => el.offsetParent !== null && el.getAttribute('aria-label') === 'Put back Echo')`;
	await by(ctx, put, 'Put back Echo');
	await until(() => noteBytes(ctx, LANTERN_SYSTEM).equals(before), OPEN_BOUND_MS, 'Put back did not give the file back byte for byte.');
	ctx.expect(noteBytes(ctx, LANTERN_SYSTEM).includes('"weight": 2.50'), true, 'the number is spelled as it was');
	await wait(1000);
	expectOthers(ctx);
}

/** A game with no list whose entries use names: one press lists them all. */
async function addsAll(ctx, by) {
	await openVariables(ctx, HARBOR, by);
	ctx.expect(await boxHas(ctx), ['Add all 3', 'tide', 'keel', '@crew'], 'the box has every name');
	await expectMain(ctx, ['Add all 3'], 'is Add all where nothing is listed');
	await expectScreen(ctx, by, 'a game with no list');
	expectOthers(ctx);
	await by(ctx, keyed('add-all'), 'Add all 3');
	const system = systemOf(HARBOR);
	const after = await writtenOnce(ctx, system, BUILT[system]);
	ctx.expect(variablesIn(after), [{ id: 'tide', name: 'Tide' }, { id: 'keel', name: 'Keel' }, { id: '@crew', name: 'All crew' }], 'one press lists all three');
	expectListAdded(ctx, system, after);
	ctx.expect(await ctx.evaluate(`document.activeElement?.dataset.key`), 'variable tide', 'focus goes to the first row');
	await expectMain(ctx, ['Add variable'], 'is Add variable from then on');
	expectOthers(ctx, system);
}

/** A game with nothing at all: the first variable, by its form. */
async function addsFirst(ctx, by) {
	await openVariables(ctx, SKERRY, by);
	await expectMain(ctx, ['Add the first variable'], 'is Add the first variable where there is nothing to add');
	await expectScreen(ctx, by, 'a game with nothing to add');
	expectOthers(ctx);
	await by(ctx, keyed('add-first'), 'Add the first variable');
	await opened(ctx, 'New variable');
	await fill(ctx, 'name', 'Lamp oil', by);
	ctx.expect(await ctx.evaluate(`${boxIn('id')}.value`), 'lamp_oil', 'its spelling follows its name');
	const system = systemOf(SKERRY);
	const after = await save(ctx, system, by);
	ctx.expect(variablesIn(after), [{ id: 'lamp_oil', name: 'Lamp oil' }], 'it is what was typed');
	expectListAdded(ctx, system, after);
	await back(ctx, by);
	await expectMain(ctx, ['Add variable'], 'is Add variable once one is saved');
	expectOthers(ctx, system);
}

/** A game that may not be edited: what is added goes into the user's own book. */
async function addsElsewhere(ctx, by) {
	await openVariables(ctx, ORCHARD, by);
	await pageSays(ctx, 'Variables from Far Orchard cannot be changed here. What you add is saved in a book of yours.');
	await pageSays(ctx, 'Saves to My orchard (homebrew/my-orchard.sheetbook)');
	await expectScreen(ctx, by, 'a game that may not be edited');
	await by(ctx, pageKeyed('add sap'), '+ sap');
	const one = await writtenOnce(ctx, MY_ORCHARD, BUILT[MY_ORCHARD]);
	ctx.expect(variablesIn(one), [{ id: 'sap', name: 'Sap' }], "the name is in the user's book");
	await by(ctx, keyed('add-variable'), 'Add variable');
	await opened(ctx, 'New variable');
	await fill(ctx, 'name', 'Frost', by);
	ctx.expect(await savesTo(ctx), 'Saves to My orchard (homebrew/my-orchard.sheetbook)', 'and so is one of its own to be');
	ctx.expect(variablesIn(await save(ctx, MY_ORCHARD, by)).map(({ id }) => id), ['sap', 'frost'], 'both are there');
	expectOthers(ctx, MY_ORCHARD);
}

/* --- The modifier form -------------------------------------------------------------- */

const modifier = (at) => `${found('.sheetsmith-compendium-editor-modifier')}[${at}]`;
const turn = (at) => keyed(`modifier-${at}-turn`);
/** What a modifier reads as: its sentence, or null while it is open. */
const sentence = (ctx, at) => ctx.evaluate(`${modifier(at)}?.querySelector('.sheetsmith-compendium-editor-modifier-said')?.textContent ?? null`);
const offersIn = (ctx) => ctx.evaluate(`${SUGGESTED}.map((el) => el.textContent)`);
const ADDING = "document.querySelector('.sheetsmith-compendium-add-variable')";
const adding = (words) => `[...(${ADDING}?.querySelectorAll('button') ?? [])].find((el) => el.textContent === ${JSON.stringify(words)})`;
const addingBox = (at) => `${ADDING}?.querySelectorAll('input')[${at}]`;

/**
 * What is open over the page can be read and pressed, on a phone. Held once it is at rest,
 * and in hundredths of a pixel: each box of the small window is 44px high and no more, and
 * was once read as lower while the window slid in.
 */
async function expectOver(ctx, by, where) {
	if (by !== tapAt) return;
	await atRest(ctx, EDITOR, `The page under ${where}`);
	ctx.expect(
		await ctx.evaluate(`(() => {
			${BOX_HELPERS}
			return [...document.querySelectorAll('.suggestion-item, .prompt-input, .sheetsmith-compendium-add-variable :is(button, input)')].filter((el) => el.offsetParent !== null)
				.map((el) => ({ ...boxOf(el), textCut: el.tagName === 'INPUT' ? 0 : Math.max(0, el.scrollWidth - el.clientWidth - 1) }))
				.filter(({ high, left, right, textCut }) => high < ${FINGER} || left < 0 || right > innerWidth || textCut > 0);
		})()`),
		[],
		`every row, box and button of ${where} is at least 44px tall and none is cut`,
	);
	ctx.expect(await ctx.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, `nothing of ${where} scrolls sideways`);
}

/** The same of the modifiers on the page. */
async function expectModifiers(ctx, by, where) {
	await expectScreen(ctx, by, where);
	if (by !== tapAt) return;
	ctx.expect(
		await ctx.evaluate(`${found('.sheetsmith-compendium-editor-modifier, .sheetsmith-compendium-editor-modifier-said, .sheetsmith-compendium-editor-changes > span, .sheetsmith-compendium-editor-modifier code')}
			.filter((el) => el.offsetParent !== null).filter((el) => { const at = el.getBoundingClientRect(); return Math.round(at.left * 100) < 0 || at.right > innerWidth + 0.5 || (getComputedStyle(el).display !== 'inline' && el.scrollWidth > el.clientWidth + 1); }).map((el) => el.textContent)`),
		[],
		`no modifier of ${where} is cut`,
	);
}

async function edit(ctx, by, at) {
	await by(ctx, turn(at), 'Edit');
	await expectFocus(ctx, changesOf(at), 'Changes after Edit');
}

async function done(ctx, by, at, says) {
	await by(ctx, turn(at), 'Done');
	ctx.expect(await sentence(ctx, at), says, 'after Done it is a sentence');
	await expectFocus(ctx, turn(at), 'Edit after Done');
	ctx.expect(await ctx.evaluate(`${turn(at)}.getAttribute('aria-label')`), `Edit, ${says.charAt(0).toLowerCase()}${says.slice(1)}`, 'Edit is read out with the sentence');
}

/** Choose in **Changes**, whose window fits while it is open. */
const chooseHere = (ctx, by, at, words, offered) => chooseChange(ctx, at, words, offered, { by, seen: () => expectOver(ctx, by, 'the window of Changes') });

/** Type in a formula, and take what is offered for the end of it. */
async function fillBy(ctx, by, key, words, offered) {
	await fill(ctx, key, words, by);
	await until(() => ctx.evaluate(`${offer(offered)} !== undefined`), OPEN_BOUND_MS, `"${words}" did not offer ${offered}.`);
	await expectOver(ctx, by, 'the list under the box');
	await by(ctx, offer(offered), offered);
}

/** Close the list under a box, where one is open, so that it is over nothing. */
async function shutList(ctx) {
	if ((await offersIn(ctx)).length === 0) return;
	await press(ctx, 'Escape');
	await until(async () => (await offersIn(ctx)).length === 0, OPEN_BOUND_MS, 'The list did not close.');
}

async function openWard(ctx, by) {
	await asBuilt(ctx, BUILT);
	await openGame(ctx, LANTERN.name);
	if (by === byKeys) await ctx.evaluate(`(() => { ${keyed('games')}?.focus(); return true; })()`);
	await openEntry(ctx, 'Charm', 'Ember ward', { by, book: 'My lantern' });
}

/** What is unsaved here is given up, and the next way starts from the files. */
async function discard(ctx, by) {
	await by(ctx, button('Discard'), 'Discard');
	await until(() => ctx.evaluate(`${button('Discard')} === undefined`), OPEN_BOUND_MS, 'What was typed is still there.');
}

/** A modifier changed by names alone, and only its spellings written. */
async function choosesByName(ctx, by) {
	await openWard(ctx, by);
	ctx.expect(await sentence(ctx, 0), 'Adds 2 to Armor', 'it opens as a sentence');
	await expectModifiers(ctx, by, 'a finished modifier');
	await edit(ctx, by, 0);
	await done(ctx, by, 0, 'Adds 2 to Armor');
	await edit(ctx, by, 0);
	await chooseHere(ctx, by, 0, 'life', 'HealthhpLife');
	ctx.expect(await ctx.evaluate(`[...${changesOf(0)}.children].map((el) => el.textContent)`), ['Health', 'hp'], 'the button has the name and the spelling');
	await fillBy(ctx, by, 'modifier-0-amount', '2 + mig', 'Mightmight');
	ctx.expect(await ctx.evaluate(`${boxIn('modifier-0-amount')}.value`), '2 + might', 'the spelling is put in, and the rest is as it was');
	await expectFocus(ctx, boxIn('modifier-0-amount'), 'Amount after a choice');
	await expectModifiers(ctx, by, 'an open modifier');
	await done(ctx, by, 0, 'Adds 2 + might to Health');
	expectBytes(await save(ctx, MY_LANTERN, by), swapped(BUILT[MY_LANTERN], '"change": "armor += 2"', '"change": "hp += 2 + might"'), 'the change alone is written, by its spellings');
	expectOthers(ctx, MY_LANTERN);
}

/**
 * The small window is open, and what is typed goes to none of the entry behind it. The
 * app focuses its Name only where there is a physical keyboard, so on a phone nothing
 * has focus until a box is tapped.
 */
async function expectAdding(ctx, by) {
	await until(() => ctx.evaluate(`${ADDING} !== null`), OPEN_BOUND_MS, 'The window to add a variable did not open.');
	if (by !== tapAt) return expectFocus(ctx, addingBox(0), 'its Name');
	// Past its opening, and the closing of the window it was opened from.
	await atRest(ctx, ADDING, 'The window to add a variable');
	const focus = await ctx.evaluate('`${document.activeElement?.tagName ?? null} ${document.activeElement?.className ?? null}`');
	ctx.log(`focus with the window open on a phone: ${focus}`);
	ctx.expect(await ctx.evaluate(`document.activeElement === document.body || ${ADDING}.contains(document.activeElement)`), true, 'nothing behind the window has focus');
	const held = () =>
		ctx.evaluate(`JSON.stringify([
			[...${EDITOR}.querySelectorAll('textarea, input, select')].map((el) => el.value),
			${PLUGIN}.compendiumDrafts.of(${JSON.stringify(LANTERN.id)}),
			[...${ADDING}.querySelectorAll('input')].map((el) => el.value),
		])`);
	const before = await held();
	// With nothing to type in, the browser may refuse it, which is as good.
	await type(ctx, 'q').catch((thrown) => ctx.log(`nothing took the letter: ${thrown.message}`));
	await press(ctx, 'p', { text: 'p' });
	await wait(300);
	ctx.expect(await held(), before, 'what is typed goes in no box of the entry, nor in its unsaved text, nor in the window');
}

/** A variable added from Amount while the entry has text that is not saved. */
async function addsFromAmount(ctx, by) {
	await openWard(ctx, by);
	await fill(ctx, 'name', 'Ember wall', by);
	await edit(ctx, by, 0);
	await fillBy(ctx, by, 'modifier-0-amount', '2 + dex', 'Add "dex" as a variable');
	await expectAdding(ctx, by);
	ctx.expect(await ctx.evaluate(`[${addingBox(0)}.value, ${addingBox(1)}.value]`), ['Dex', 'dex'], 'it begins from what was typed');
	await expectOver(ctx, by, 'the window to add a variable');
	const typed = () => ctx.evaluate(`[${boxIn('name')}.value, ${boxIn('modifier-0-amount')}.value]`);
	await by(ctx, adding('Cancel'), 'Cancel');
	await expectFocus(ctx, boxIn('modifier-0-amount'), 'Amount after Cancel');
	ctx.expect(await typed(), ['Ember wall', '2 + dex'], 'Cancel changes nothing typed');

	await searchChanges(ctx, 0, 'glow', by);
	await until(() => ctx.evaluate(`${offer('Add "glow" as a variable')} !== undefined`), OPEN_BOUND_MS, 'Changes does not offer to add glow.');
	await by(ctx, offer('Add "glow" as a variable'), 'Add glow');
	await until(() => ctx.evaluate(`${SEARCH_BOX} === null`), OPEN_BOUND_MS, 'The window of Changes did not close.');
	await expectAdding(ctx, by);
	await by(ctx, adding('Cancel'), 'Cancel');
	await expectFocus(ctx, changesOf(0), 'Changes after Cancel');
	ctx.expect(await typed(), ['Ember wall', '2 + dex'], 'and nothing typed changed');
	expectOthers(ctx);

	await fillBy(ctx, by, 'modifier-0-amount', '2 + dex', 'Add "dex" as a variable');
	await by(ctx, addingBox(0), 'Name');
	await selectAll(ctx);
	await type(ctx, 'Dexterity');
	await by(ctx, adding('Add'), 'Add');
	const listedNow = await writtenOnce(ctx, LANTERN_SYSTEM, BUILT[LANTERN_SYSTEM]);
	ctx.expect(variablesIn(listedNow).at(-1), { id: 'dex', name: 'Dexterity' }, 'the variable is saved by itself');
	await expectFocus(ctx, boxIn('modifier-0-amount'), 'Amount after Add');
	ctx.expect(await typed(), ['Ember wall', '2 + dex'], "the entry's text is as it was typed");
	expectOthers(ctx, LANTERN_SYSTEM);
	await until(() => ctx.evaluate(`!${modifier(0)}.textContent.includes('is not one of')`), OPEN_BOUND_MS, 'The new variable is still said not to be listed.');
	const after = await save(ctx, MY_LANTERN, by);
	expectBytes(after, swapped(swapped(BUILT[MY_LANTERN], '"name": "Ember ward"', '"name": "Ember wall"'), '"change": "armor += 2"', '"change": "armor += 2 + dex"'), 'and then it saves, asking nothing');
	expectOthers(ctx, LANTERN_SYSTEM, MY_LANTERN);
}

/** The modifier of a game with no list: the same control, over what other modifiers use. */
async function choosesWithNoList(ctx, by) {
	await asBuilt(ctx, BUILT);
	await openGame(ctx, HARBOR.name);
	if (by === byKeys) await ctx.evaluate(`(() => { ${keyed('games')}?.focus(); return true; })()`);
	await newEntry(ctx, 'Charm', by);
	await by(ctx, button('Add modifier'), 'Add modifier');
	await expectFocus(ctx, changesOf(0), 'Changes of the new one');
	ctx.expect(await ctx.evaluate(`[${changesOf(0)}.textContent, ${turn(0)} === undefined]`), ['Choose a variable', true], 'it is not finished, so it has no Done');
	await searchChanges(ctx, 0, '', by);
	ctx.expect(await offersIn(ctx), ['@crewNot listed', 'keelNot listed', 'tideNot listed'], 'it offers what other modifiers use');
	await type(ctx, 'ti');
	await until(() => ctx.evaluate(`${offer('Use "ti" as typed')} !== undefined`), OPEN_BOUND_MS, 'What is typed cannot be used.');
	await by(ctx, offer('tideNot listed'), 'tide');
	await fill(ctx, 'modifier-0-amount', '1', by);
	await shutList(ctx);
	await done(ctx, by, 0, 'Adds 1 to "tide"');
	await discard(ctx, by);
	expectOthers(ctx);
}

/** Take the book of Bare Skerry away again, with its folder. */
async function takeAway(ctx) {
	rmSync(join(ctx.vault, SKERRY_BOOK), { force: true });
	const folder = SKERRY_BOOK.slice(0, SKERRY_BOOK.lastIndexOf('/'));
	try {
		// Only where it is empty: anything else in it is not the check's.
		rmdirSync(join(ctx.vault, folder));
	} catch (error) {
		if (error.code !== 'ENOENT') throw error;
	}
	await until(() => ctx.evaluate(`app.vault.getFolderByPath(${JSON.stringify(folder)}) === null`), OPEN_BOUND_MS, 'The app still has the book that was made.');
}

/**
 * Pick one entry into the list of charms. **On a phone its From compendium is the one
 * button that is not tapped**: the list is the last of the sheet, where the app's floating
 * bar covers it, so it is reached by Tab from the sheet's first control and pressed with
 * Enter (`openPickerByKeys`). What is in the picker is tapped as everything else is.
 */
async function pickCharm(ctx, by, name) {
	if (by !== byKeys) {
		if (by === tapAt) {
			ctx.expect(await ctx.evaluate(`((el) => { el?.focus(); return el != null && document.activeElement === el; })([...${ROOT}.querySelectorAll('.sheetsmith-cell :is(input, textarea, button)')].find((el) => !el.disabled && el.offsetParent !== null))`), true, 'the first control of the sheet has focus');
			await openPickerByKeys(ctx, 'Charms');
			await listed(ctx);
		} else await openPicker(ctx, 'Charms', by);
		await tick(ctx, by, name, true);
		await by(ctx, ADD, 'Add');
	} else {
		await tabUntil(ctx, focusOn(pickButton('Charms')), 'From compendium');
		await press(ctx, 'Space');
		await listed(ctx);
		await search(ctx, name, [name]);
		await press(ctx, 'ArrowDown');
		await press(ctx, 'Space');
		await press(ctx, 'Enter', { mod: true });
	}
	await shut(ctx);
}

/** From a game with nothing to a number that changed on a sheet, and no spelling typed on the way. */
async function writesFromNothing(ctx, by) {
	await openVariables(ctx, SKERRY, by);
	await thenAlways(async () => {
		const system = systemOf(SKERRY);
		await by(ctx, keyed('add-first'), 'Add the first variable');
		for (const [name, last] of [['Lamp oil', false], ['Wick', true]]) {
			await opened(ctx, 'New variable');
			await fill(ctx, 'name', name, by);
			await save(ctx, system, by);
			await back(ctx, by);
			if (!last) await by(ctx, keyed('add-variable'), 'Add variable');
		}
		await newEntry(ctx, 'Charm', by);
		await fill(ctx, 'name', 'Long burn', by);
		await by(ctx, button('Add modifier'), 'Add modifier');
		await chooseHere(ctx, by, 0, 'lamp', 'Lamp oillamp_oil');
		await fillBy(ctx, by, 'modifier-0-amount', '1 + wi', 'Wickwick');
		await by(ctx, button('Save'), 'Save');
		await inApp(ctx, SKERRY_BOOK);
		await pageSays(ctx, 'Saved in homebrew/homebrew.sheetbook');
		ctx.expect(JSON.parse(noteBytes(ctx, SKERRY_BOOK).toString('utf8')).entries[0].modifiers, [{ change: 'lamp_oil += 1 + wick', applies: 'always' }], 'the modifier has the spellings');
		expectOthers(ctx, system);

		await ctx.close();
		const held = [[`"system": "${LANTERN.id}"`, `"system": "${SKERRY.id}"`], ['"armor": "armor_total"', '"lamp_oil": "armor_total"'], ['"might": "abilities.MIGHT"', '"wick": "abilities.MIGHT"']];
		await outside(ctx, LAYOUT, held.reduce((bytes, [from, to]) => swapped(bytes, from, to), BUILT[LAYOUT]));
		await ctx.open();
		const armor = () => ctx.evaluate(`${component('Armor')}?.textContent ?? ''`);
		await until(async () => (await armor()).includes('10'), OPEN_BOUND_MS, 'Armor is not 10 before the pick.');
		const before = noteBytes(ctx, note);
		await pickCharm(ctx, by, 'Long burn');
		await writtenOnce(ctx, note, before);
		await until(async () => (await armor()).includes('14'), OPEN_BOUND_MS, 'late').catch(async () => {
			throw new Error(`Armor did not become 14, which is 10 with 1 and the 3 of Might. It says "${await armor()}".`);
		});
	}, async () => {
		await ctx.close();
		for (const path of [LAYOUT, note]) await outside(ctx, path, BUILT[path]);
		await takeAway(ctx);
		await ctx.open();
	});
}

/** Two groups in one sentence, which a save of another field leaves as they are. */
async function keepsGroups(ctx, by) {
	await openCore(ctx, by, 'Charm', 'Bell of calm');
	ctx.expect(await sentence(ctx, 0), 'Adds 1 to All saves and "@skills"', 'both groups are in one sentence');
	await edit(ctx, by, 0);
	ctx.expect(await ctx.evaluate(`[...${changesOf(0)}.children].map((el) => el.textContent)`), ['All saves, @skills', '@saves, @skills', 'Not listed'], 'the button shows both');
	await searchChanges(ctx, 0, '', by);
	ctx.expect(await ctx.evaluate(`document.querySelector('.sheetsmith-compendium-change-note')?.textContent`), 'This changes 2 groups. Choosing one replaces both.', 'the window says what choosing does');
	await expectOver(ctx, by, 'the window over two groups');
	await press(ctx, 'Escape');
	await expectFocus(ctx, changesOf(0), 'Changes after Escape');
	await done(ctx, by, 0, 'Adds 1 to All saves and "@skills"');
	await fill(ctx, 'field-text', 'One note, and the room is quiet.', by);
	expectBytes(
		await save(ctx, CORE_RULES, by),
		swapped(BUILT[CORE_RULES], 'One note, and the room remembers its manners.', 'One note, and the room is quiet.'),
		'its text alone is written, and the modifier keeps its bytes',
	);
	expectOthers(ctx, CORE_RULES);
}

/** A variable found in a formula by another of its names. */
async function findsByOtherName(ctx, by) {
	await openCore(ctx, by, 'Gear', 'Hide coat');
	ctx.expect(await sentence(ctx, 0), 'When worn: adds mod.might to Armor', 'the formula and the condition are as they are written');
	await edit(ctx, by, 0);
	await fillBy(ctx, by, 'modifier-0-amount', 'life', 'Healthhp');
	ctx.expect(await ctx.evaluate(`${boxIn('modifier-0-amount')}.value`), 'hp', 'Health puts in hp');
	await discard(ctx, by);
	expectOthers(ctx);
}

async function openCore(ctx, by, kind, name) {
	await asBuilt(ctx, BUILT);
	await openGame(ctx, LANTERN.name);
	if (by === byKeys) await ctx.evaluate(`(() => { ${keyed('games')}?.focus(); return true; })()`);
	await openEntry(ctx, kind, name, { by });
}

const CORE_WAYS = [
	['two groups in one sentence, kept by a save', keepsGroups],
	['a variable found in Amount by another of its names', findsByOtherName],
];

const WAYS = [
	['the list, its counts and the box', readsList],
	['one name added and undone, and several at once', addsNames],
	['one from a read-only book, and one deleted that another book lists', readsAndDeletes],
	['a name and a spelling changed', changes],
	['one deleted, undone, deleted, and put back after a reload', putsBack],
	['every name at once, in a game with no list', addsAll],
	['the first variable of a game with nothing', addsFirst],
	['what is added to a game that may not be edited', addsElsewhere],
	['a modifier changed by names alone', choosesByName],
	['a variable added from Amount, beside unsaved text', addsFromAmount],
	['a modifier in a game with no list', choosesWithNoList],
	['from a game with nothing to a number on a sheet', writesFromNothing],
];

/* --- The pictures ------------------------------------------------------------------ */

/** The page in each of its states, as it opens, in the four themes. */
async function pictures(ctx, by, what, suffix = '') {
	const inThemes = (name) => withThemeMatrix(ctx, async (combo) => ctx.log(`shot: ${await ctx.shotOf(what, shotName(`${name}${suffix}`, combo))}`));
	const unfocused = () => ctx.evaluate(`(() => { document.activeElement?.blur(); ${EDITOR}.querySelector('.sheetsmith-compendium-editor-page').scrollTo(0, 0); return true; })()`);
	for (const [name, game] of [['list', LANTERN], ['none-with-names', HARBOR], ['none', SKERRY], ['read-only', ORCHARD]]) {
		await openVariables(ctx, game, by);
		await pointerAway(ctx);
		await unfocused();
		await inThemes(name);
	}
	await openVariables(ctx, LANTERN, by);
	await openVariable(ctx, 'armor', 'Armor', by);
	await unfocused();
	await inThemes('variable');
	await back(ctx, by);
	await openVariable(ctx, 'echo', 'Echo', by);
	ctx.expect(await ctx.evaluate(`((el) => el != null && !el.readOnly && !el.disabled)(${boxIn('id')})`), true, 'the spelling of one that nothing uses is a box to type in');
	await pointerAway(ctx);
	await unfocused();
	await inThemes('variable-unused');
	expectOthers(ctx);
}

/**
 * The red edges of a box with an error, and whether it has just one, of 1px on each side.
 * An edge is its border, or a shadow inside it that is neither moved nor blurred, and its
 * color and its width are read from that same one: a theme has shadows of its own. Red is
 * what the sentence under the box is in. Runs in the page, so it uses nothing of this file.
 */
function redEdges(box) {
	const style = getComputedStyle(box);
	const error = box.closest('[data-field]')?.querySelector('.sheetsmith-compendium-editor-error');
	const red = error == null ? null : getComputedStyle(error).color;
	const border = ['Top', 'Right', 'Bottom', 'Left'].map((side) => (style[`border${side}Color`] === red ? parseFloat(style[`border${side}Width`]) : 0));
	// The commas between shadows, and not those of a color.
	const shadows = style.boxShadow.split(/,(?![^(]*\))/).flatMap((one) => {
		const [, color, x, y, blur, spread, inset] = /^\s*(.+?)\s+(\S+)px (\S+)px (\S+)px (\S+)px( inset)?\s*$/.exec(one) ?? [];
		return inset !== undefined && color === red && [x, y, blur].every((length) => Number(length) === 0) ? [Array(4).fill(Number(spread))] : [];
	});
	const edges = [{ of: 'border', wide: border }, ...shadows.map((wide) => ({ of: 'shadow', wide }))].filter(({ wide }) => wide.some((side) => side > 0));
	return { one: edges.length === 1 && edges[0].wide.every((side) => side > 0.5 && side < 1.5), edges, red, boxShadow: style.boxShadow };
}

/** Page code: `redEdges` of the element that `box` yields. */
export const redEdgesOf = (box) => `(${redEdges})(${box})`;

/** A box with an error has one red edge: one of `of`. The app fades it in. */
async function expectRedEdge(ctx, box, what, of = ['border', 'shadow']) {
	let has = null;
	const marked = () => has?.one === true && of.includes(has.edges[0].of);
	await until(async () => ((has = await ctx.evaluate(redEdgesOf(box))), marked()), OPEN_BOUND_MS, 'late').catch(() => undefined);
	ctx.log(`the edge of ${what}: ${JSON.stringify(has)}`);
	ctx.expect(marked(), true, `${what} has one red edge, 1px on each side: it has ${JSON.stringify(has)}`);
}

/** The modifier form in each of its states, in the four themes. `seen` is what a picture of the page holds. */
async function formPictures(ctx, by, seen, suffix = '') {
	const inThemes = async (name, what = seen) => {
		await pointerAway(ctx);
		await withThemeMatrix(ctx, async (combo) => ctx.log(`shot: ${await ctx.shotOf(what, shotName(`modifier-${name}${suffix}`, combo))}`));
	};
	const show = (expr) => ctx.evaluate(`(() => { ${expr}.scrollIntoView({ block: 'center' }); return true; })()`);
	const WHOLE = 'document.body';

	await openCore(ctx, by, 'Charm', 'Bell of calm');
	for (const [at, search, offered, amount] of [[1, 'ar', 'ArmorarmorAR', '2'], [2, 'life', 'HealthhpLife', '1 + might']]) {
		await by(ctx, button('Add modifier'), 'Add modifier');
		await chooseHere(ctx, by, at, search, offered);
		await fill(ctx, `modifier-${at}-amount`, amount, by);
		await shutList(ctx);
		if (at === 1) await ctx.evaluate(`((select) => { select.value = 'while on'; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })(${boxIn('modifier-1-applies', 'select')})`);
		await by(ctx, turn(at), 'Done');
	}
	ctx.expect([await sentence(ctx, 1), await sentence(ctx, 2)], ['While on: adds 2 to Armor', 'Adds 1 + might to Health'], 'three are finished');
	await expectModifiers(ctx, by, 'three finished modifiers');
	await show(modifier(1));
	await inThemes('finished');

	await edit(ctx, by, 1);
	await fill(ctx, 'modifier-1-amount', '2 + m', by);
	await until(() => ctx.evaluate(`${offer('Mightmight')} !== undefined`), OPEN_BOUND_MS, 'Might is not offered.');
	await expectOver(ctx, by, 'the list under Amount');
	await show(boxIn('modifier-1-amount'));
	ctx.expect(await ctx.evaluate(`${offer('Mightmight')} !== undefined`), true, 'the list is still open for its picture');
	await inThemes('open', WHOLE);
	await shutList(ctx);

	for (const [name, words, offered] of [['changes-ar', 'AR', 'ArmorarmorAR'], ['changes-life', 'life', 'HealthhpLife']]) {
		await searchChanges(ctx, 1, words, by);
		await until(() => ctx.evaluate(`${SUGGESTED}[0]?.textContent === ${JSON.stringify(offered)}`), OPEN_BOUND_MS, `"${words}" did not find ${offered} first.`);
		await expectOver(ctx, by, 'the window of Changes');
		await inThemes(name, WHOLE);
		await press(ctx, 'Escape');
		await until(() => ctx.evaluate(`${SEARCH_BOX} === null`), OPEN_BOUND_MS, 'The window did not close.');
	}

	await fillBy(ctx, by, 'modifier-1-amount', '2 + dex', 'Add "dex" as a variable');
	await until(() => ctx.evaluate(`${ADDING} !== null`), OPEN_BOUND_MS, 'The window to add a variable did not open.');
	await expectOver(ctx, by, 'the window to add a variable');
	await inThemes('add', WHOLE);
	await by(ctx, adding('Cancel'), 'Cancel');

	await fill(ctx, 'modifier-1-amount', 'might +', by);
	await by(ctx, button('Save'), 'Save');
	await until(() => ctx.evaluate(`${boxIn('modifier-1-amount')}.getAttribute('aria-invalid') === 'true'`), OPEN_BOUND_MS, 'Save did not stop at Amount.');
	await expectFocus(ctx, boxIn('modifier-1-amount'), 'Amount after a save that stopped there');
	await expectRedEdge(ctx, boxIn('modifier-1-amount'), 'Amount, wrong and focused,');
	ctx.expect(await ctx.evaluate(`${turn(1)} === undefined`), true, 'one that is wrong has no Done');
	await shutList(ctx);
	await expectModifiers(ctx, by, 'a modifier that is wrong');
	await show(modifier(1));
	await inThemes('wrong');
	await discard(ctx, by);

	await by(ctx, button('Add modifier'), 'Add modifier');
	await by(ctx, button('Save'), 'Save');
	await until(() => ctx.evaluate(`${changesOf(1)}?.getAttribute('aria-invalid') === 'true'`), OPEN_BOUND_MS, 'Save did not stop at Changes.');
	await expectFocus(ctx, changesOf(1), 'Changes after a save that stopped there');
	// The app gives a button no border, so its red is the shadow.
	await expectRedEdge(ctx, changesOf(1), 'Changes, with nothing chosen and focused,', ['shadow']);
	await show(modifier(1));
	await inThemes('nothing-chosen');
	await discard(ctx, by);

	await openGame(ctx, HARBOR.name);
	await newEntry(ctx, 'Charm', by);
	await by(ctx, button('Add modifier'), 'Add modifier');
	await chooseHere(ctx, by, 0, 'tide', 'tideNot listed');
	await fill(ctx, 'modifier-0-amount', '1', by);
	await shutList(ctx);
	await expectModifiers(ctx, by, 'a modifier of a game with no list');
	await show(modifier(0));
	await inThemes('no-list');
	await discard(ctx, by);
	expectOthers(ctx);
}

/** Run `each` where the kinds are beside the page. */
const onWide = (ctx, each) =>
	onDesktop(
		ctx,
		async () => {
			await openGame(ctx, LANTERN.name);
			const wide = await ctx.evaluate(`${EDITOR}.querySelector('.sheetsmith-compendium-editor').getBoundingClientRect().width`);
			ctx.expect(wide >= 720, true, `the tab is wide enough for the kinds beside the page: ${wide}px`);
			await toVariables(ctx, clickAt);
			ctx.expect(await ctx.evaluate(`${keyed('back')} === undefined`), true, 'a wide tab has no way back on this page');
			await each();
		},
		{ width: 1500 },
	);

/** Run every way through, each from the files as they were built. */
async function everyWay(ctx, by, ways = WAYS) {
	for (const [what, way] of ways) {
		ctx.log(`- ${what}`);
		await way(ctx, by);
	}
}

/** The user's books, and Core rules allowed to be edited beside them. */
const WITH_CORE = [...OWN_BOOKS, `${LANTERN.id}/core-rules`];

const steps = [
	{ name: 'the page in each of its states, in the four themes', run: (ctx) => onWide(ctx, () => pictures(ctx, clickAt, EDITOR)) },
	...WAYS.map(([what, way]) => ({ name: `by the mouse: ${what}`, run: (ctx) => onWide(ctx, () => way(ctx, clickAt)) })),
	{ name: 'the modifier form in each of its states, in the four themes', own: WITH_CORE, run: (ctx) => onWide(ctx, () => formPictures(ctx, clickAt, EDITOR)) },
	...CORE_WAYS.map(([what, way]) => ({ name: `by the mouse: ${what}`, own: WITH_CORE, run: (ctx) => onWide(ctx, () => way(ctx, clickAt)) })),
	{ name: 'the two on entries of Core rules by keyboard alone', own: WITH_CORE, run: (ctx) => onWide(ctx, () => everyWay(ctx, byKeys, CORE_WAYS)) },
	{
		name: 'the modifier form by taps on a phone 380 wide, in the four themes',
		own: WITH_CORE,
		run: (ctx) =>
			onPhone(ctx, async () => {
				await formPictures(ctx, tapAt, 'document.body', '-380');
				await everyWay(ctx, tapAt, CORE_WAYS);
			}),
	},
	{ name: 'all of it by keyboard alone', run: (ctx) => onWide(ctx, () => everyWay(ctx, byKeys)) },
	{
		name: 'all of it by taps but for one button on a phone 380 wide, with the page in the four themes',
		run: (ctx) =>
			onPhone(ctx, async () => {
				await openGame(ctx, LANTERN.name);
				await toVariables(ctx, tapAt);
				ctx.expect(await ctx.evaluate(`${keyed('back')}?.textContent`), 'Back to kinds', 'a narrow tab has a way back on this page');
				await pictures(ctx, tapAt, 'document.body', '-380');
				await everyWay(ctx, tapAt);
			}),
	},
];

export const checks = steps.map(({ name, run, own = OWN_BOOKS }) => ({
	name,
	async run(ctx) {
		await staged(
			ctx,
			own,
			async () => {
				await asBuilt(ctx, BUILT);
				await run(ctx);
				expectBytes(noteBytes(ctx, note), BUILT[note], "the character's note is byte-identical");
			},
			OWN_GAMES,
		);
	},
}));
