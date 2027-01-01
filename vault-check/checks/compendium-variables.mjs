/*
 * A game's variables, checked in the real app (`docs/features/compendium-variables.md`,
 * **Build 1, held by `npm run vault:check -- compendium-variables`**).
 *
 * The fixture is not in a clone's vault until it is built, which
 *
 *     node vault-check/compendium-variables-fixture.mjs
 *
 * does from the feature doc's recipe, over nothing already there.
 *
 * **Each way through is one function run three times**: by the mouse, by keyboard alone
 * and by taps on the app's own phone at 380 wide. What differs is only how a control is
 * pressed, so all of it is held to all of them.
 *
 * Every file is held to its bytes after each part, but for the one that part is to
 * change. How many kinds stay in sight under the row of the variables is measured where
 * it was before, by `compendium-editor-layout.mjs`.
 */

import {
	asBuilt,
	boxIn,
	button,
	EDITOR,
	expectFits,
	expectTall,
	fill,
	found,
	keyed,
	moreOption,
	openGame,
	opened,
	pageKeyed,
	pageSays,
	problemsListed,
	save,
	savesTo,
	toKinds,
} from '../compendium-editor-drive.mjs';
import { staged } from '../compendium-editor-state.mjs';
import { onDesktop, onPhone, tabUntil } from '../compendium-drive.mjs';
import { fixtureFiles, HARBOR, LANTERN, NOTE, ORCHARD, OWN_BOOKS, OWN_GAMES, SKERRY } from '../compendium-variables-fixture.mjs';
import { clickAt, noteBytes, OPEN_BOUND_MS, pointerAway, press, reloadPlugin, tapAt, type, until, wait, writtenOnce } from '../drive.mjs';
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

const focusOn = (expr) => `document.activeElement === ${expr}`;
const ROWS = `${found('.sheetsmith-compendium-editor-page .sheetsmith-compendium-editor-entry')}.filter((el) => el.offsetParent !== null)`;

/** Go to a control by Tab, or by the arrows in a table and a menu, and press it. A box is only gone to. */
async function byKeys(ctx, expr, what) {
	await until(() => ctx.evaluate(`${expr} != null`), OPEN_BOUND_MS, `${what} is not there.`);
	const is = await ctx.evaluate(`((el) => el.matches('.menu .menu-item') ? 'item' : el.matches('textarea, input') ? 'box' : ${ROWS}.includes(el) ? 'row' : 'button')(${expr})`);
	if (is === 'item') {
		const chosen = () => ctx.evaluate(`${expr}.classList.contains('selected')`);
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

const WAYS = [
	['the list, its counts and the box', readsList],
	['one name added and undone, and several at once', addsNames],
	['one from a read-only book, and one deleted that another book lists', readsAndDeletes],
	['a name and a spelling changed', changes],
	['one deleted, undone, deleted, and put back after a reload', putsBack],
	['every name at once, in a game with no list', addsAll],
	['the first variable of a game with nothing', addsFirst],
	['what is added to a game that may not be edited', addsElsewhere],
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
async function everyWay(ctx, by) {
	for (const [what, way] of WAYS) {
		ctx.log(`- ${what}`);
		await way(ctx, by);
	}
}

const steps = [
	{ name: 'the page in each of its states, in the four themes', run: (ctx) => onWide(ctx, () => pictures(ctx, clickAt, EDITOR)) },
	...WAYS.map(([what, way]) => ({ name: `by the mouse: ${what}`, run: (ctx) => onWide(ctx, () => way(ctx, clickAt)) })),
	{ name: 'all of it by keyboard alone', run: (ctx) => onWide(ctx, () => everyWay(ctx, byKeys)) },
	{
		name: 'all of it by taps on a phone 380 wide, with the page in the four themes',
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

export const checks = steps.map(({ name, run }) => ({
	name,
	async run(ctx) {
		await staged(
			ctx,
			OWN_BOOKS,
			async () => {
				await asBuilt(ctx, BUILT);
				await run(ctx);
				expectBytes(noteBytes(ctx, note), BUILT[note], "the character's note is byte-identical");
			},
			OWN_GAMES,
		);
	},
}));
