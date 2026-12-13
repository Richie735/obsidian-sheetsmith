/*
 * Every plugin dropdown reads at least 4.5:1, closed and open, in every theme
 * combination, checked in the real app (GitHub issue 6: a dropdown's text read
 * white on white in light mode, in ITS Theme and in Obsidian's default).
 *
 * **The cause, so the check is read against it**: a select whose value is
 * drawn by a face (`ui/select-face.ts`) has its own text made transparent, and
 * its options inherited that, so every faced select's open list was drawn in
 * transparent text wherever Chromium draws the list from the page's styles
 * (Windows and Linux). `shared.css` now gives the list its text back.
 *
 * **The open list is read off computed styles, never photographed and never
 * pressed** (`contrast.mjs`): on macOS it is a native menu that a page capture
 * does not hold, and a real press would open it and block the run. So each
 * shot shows the closed face, and the list's colours are the readings. What
 * the list looks like on Windows and Linux is proven by those readings and by
 * reasoning, not by a picture.
 *
 * Every reading and shot runs in the four combinations of the theme matrix
 * (`theme-matrix.mjs`): the default theme and ITS Theme, light and dark. The
 * forced-colors check runs once, in the theme the owner has, since the mode
 * replaces the theme's colours.
 *
 * Three surfaces, each read whole, so a family is covered by being drawn
 * rather than by being named here:
 *
 * - the sheet: the Card dropdowns and the graded table and record menus;
 * - the modifier form, opened from the first modifier cell on the sheet with a
 *   real press and then a line in it with a second, whose **Modifier** and
 *   value selects are the panel's;
 * - the layout editor on the same layout, as it opens, then with *Inventory*
 *   and then *Heritage* chosen in the tree: the editor's faced selects and the
 *   Settings-API dropdowns of its forms.
 *
 * Not here, and covered elsewhere: the compare banner's snapshot switch, read
 * in `snapshot-compare.mjs` (the panel's contrast step and the forced-colors
 * switch step), and a Stat block's Forms menu, which this fixture has no Stat
 * block for and which takes the same shared rule. The plugin's settings tab
 * draws no dropdown.
 *
 * Nothing here writes: no press commits a value, and Escape abandons the form.
 *
 * The fixture, so a clone can rebuild it:
 *
 * - `Characters/Harness populated.md` on `Sheetsmith layouts/Harness
 *   populated.sheetsmith`, the harness's populated sheet stored as a vault
 *   note: Cards with `options` (*Heritage*, *Stealth*, *Vice*, *Alignment*),
 *   tables and record sets with graded columns whose `input` is `select`, and
 *   table columns of type `modifier` with rows that hold modifiers.
 * - ITS Theme 1.4.22 installed in `.obsidian/themes/ITS Theme/` and not active:
 *   the matrix applies it without selecting it.
 */

import { clickAt, press, until, wait } from '../drive.mjs';
import { dropdownsIn, shortfalls } from '../contrast.mjs';
import { shotName, withThemeMatrix } from '../theme-matrix.mjs';

/** The note the runner opens, as a vault path. */
export const note = 'Characters/Harness populated.md';

const LAYOUT = 'Sheetsmith layouts/Harness populated.sheetsmith';

/** The vault files these checks may change, as vault paths: none should change. */
export const fixtures = [note, LAYOUT];

/** An expression yielding the runner's sheet's root element. */
const ROOT = 'window.__sheetsmithVaultCheck.leaf.view.containerEl';

/** Where the editor check keeps the leaf it opened. */
const EDITOR = 'window.__sheetsmithDropdownEditor';

/** An expression yielding the open modifier form. */
const PANEL = "document.querySelector('.sheetsmith-panel')";

/** How long a view or a panel may take to draw. */
const OPEN_BOUND_MS = 10000;

/** Read every dropdown under `scopeExpr`, log the lowest ratios, and fail on any under the floor. */
async function readAndExpect(ctx, scopeExpr, where) {
	const readings = await ctx.evaluate(dropdownsIn(scopeExpr));
	if (readings === null) throw new Error(`${where}: nothing to read dropdowns in.`);
	const items = readings.flatMap((one) => one.items);
	const lowest = (values) => (values.length === 0 ? null : Math.min(...values));
	ctx.log(
		`${where}: ${readings.length} dropdowns (${readings.filter((one) => one.faced).length} faced), ${items.length} options; ` +
			`lowest closed ${lowest(readings.map((one) => one.closed))}:1, lowest open ${lowest(items.map((item) => item.ratio))}:1`,
	);
	ctx.expect(readings.length > 0, true, `${where}: dropdowns are drawn`);
	ctx.expect(shortfalls(readings, where), [], `${where}: every dropdown reads at least 4.5:1 closed and open`);
	return readings;
}

/** Photograph the grid cell holding the first drawn select matching `selector`, scrolled into view. */
async function shootCellOf(ctx, selector, name) {
	const cell = `[...${ROOT}.querySelectorAll(${JSON.stringify(selector)})].find((el) => el.getClientRects().length > 0)?.closest('.sheetsmith-cell')`;
	await ctx.evaluate(`(() => { ${cell}?.scrollIntoView({ block: 'center' }); return true; })()`);
	await wait(150);
	const file = await ctx.shotOf(cell, name);
	if (file === null) throw new Error(`No cell holding ${selector} to photograph.`);
	ctx.log(`shot ${file}`);
}

/** Open the layout file in a tab of its own, in the layout editor. */
async function openEditor(ctx) {
	await ctx.command('open', { path: LAYOUT, newtab: true });
	await until(
		() =>
			ctx.evaluate(`(() => {
				const leaf = app.workspace.getMostRecentLeaf();
				if (leaf?.view?.file?.path !== ${JSON.stringify(LAYOUT)}) return null;
				if (leaf.view.getViewType() !== 'sheetsmith-layout-editor') return null;
				${EDITOR} = { leaf };
				return leaf.view.containerEl.querySelector('.sheetsmith-tree-name') !== null;
			})()`),
		OPEN_BOUND_MS,
		`${LAYOUT} did not open in the layout editor.`,
	);
}

const closeEditor = (ctx) =>
	ctx.evaluate(`(() => {
		${EDITOR}?.leaf.detach();
		delete ${EDITOR};
		return true;
	})()`);

/** Choose a component in the editor's tree by its name, with a real press, and wait for its form. */
async function choose(ctx, name) {
	const button = `[...${EDITOR}.leaf.view.containerEl.querySelectorAll('.sheetsmith-tree-name')].find((el) => el.textContent === ${JSON.stringify(name)})`;
	await clickAt(ctx, button, `tree row "${name}"`);
	await until(
		() => ctx.evaluate(`${button}?.getAttribute('aria-current') === 'true'`),
		OPEN_BOUND_MS,
		`Choosing "${name}" in the tree did not select it.`,
	);
	await wait(300);
}

export const checks = [
	{
		name: 'every dropdown on the sheet reads at least 4.5:1 closed and open, in every theme combination',
		async run(ctx) {
			await withThemeMatrix(ctx, async (combo) => {
				const readings = await readAndExpect(ctx, ROOT, `sheet ${combo.name}`);
				const has = (family) => readings.some((one) => one.classes.split(' ').includes(family));
				ctx.expect(has('sheetsmith-card-select'), true, `sheet ${combo.name}: a Card dropdown is drawn`);
				ctx.expect(has('sheetsmith-table-select') || has('sheetsmith-record-select'), true, `sheet ${combo.name}: a graded menu is drawn`);
				await shootCellOf(ctx, '.sheetsmith-card-select', shotName('sheet-card', combo));
				await shootCellOf(ctx, '.sheetsmith-table-select, .sheetsmith-record-select', shotName('sheet-menu', combo));
			});
		},
	},
	{
		name: "the modifier form's dropdowns read at least 4.5:1 closed and open, in every theme combination",
		async run(ctx) {
			// The first one drawn: one in a closed group or a hidden tab has no box to press.
			await clickAt(ctx, `[...${ROOT}.querySelectorAll('.sheetsmith-table-modifier-button')].find((el) => el.getClientRects().length > 0)`, 'modifier cell');
			await until(() => ctx.evaluate(`${PANEL} !== null`), OPEN_BOUND_MS, 'The modifier form did not open.');
			// **A second press, on a line**: the form opens on its list of lines,
			// and a line's selects are drawn only once it is pressed open, as the
			// harness presses it. The typed line where the row has one, else the
			// first line.
			const line = `(${PANEL}.querySelector(".sheetsmith-panel-line[data-sheetsmith-part='typed']") ?? ${PANEL}.querySelector('.sheetsmith-panel-line'))`;
			ctx.log(`pressing the ${await ctx.evaluate(`${line}?.dataset.sheetsmithPart ?? 'missing'`)} line`);
			await clickAt(ctx, line, 'line in the modifier form');
			await until(() => ctx.evaluate(`${PANEL}?.querySelector('select') != null`), OPEN_BOUND_MS, "The modifier form's line drew no select once pressed.");
			await wait(300);
			try {
				await withThemeMatrix(ctx, async (combo) => {
					await readAndExpect(ctx, PANEL, `modifier form ${combo.name}`);
					const file = await ctx.shotOf(PANEL, shotName('form', combo));
					ctx.log(`shot ${file}`);
				});
			} finally {
				await press(ctx, 'Escape');
				await until(() => ctx.evaluate(`${PANEL} === null`), OPEN_BOUND_MS, 'Escape did not close the modifier form.');
			}
		},
	},
	{
		name: "the layout editor's dropdowns read at least 4.5:1 closed and open, in every theme combination",
		async run(ctx) {
			await openEditor(ctx);
			try {
				for (const state of ['as-opened', 'Inventory', 'Heritage']) {
					if (state !== 'as-opened') await choose(ctx, state);
					const slug = state.toLowerCase();
					await withThemeMatrix(ctx, async (combo) => {
						await readAndExpect(ctx, `${EDITOR}.leaf.view.containerEl`, `editor ${state} ${combo.name}`);
						ctx.log(`shot ${await ctx.shotOf(`${EDITOR}.leaf.view.containerEl`, shotName(`editor-${slug}`, combo))}`);
					});
				}
			} finally {
				await closeEditor(ctx);
			}
		},
	},
	{
		name: "under forced colors every sheet dropdown's list takes the mode's colours and reads at least 4.5:1",
		async run(ctx) {
			await ctx.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
			try {
				await wait(300);
				ctx.expect(await ctx.evaluate(`matchMedia('(forced-colors: active)').matches`), true, 'forced colors is emulated');
				const readings = await readAndExpect(ctx, ROOT, 'sheet forced colors');
				ctx.expect(readings.filter((one) => one.faced).map((one) => one.classes), [], 'no face is drawn under forced colors: each select draws its own text');
				const adjust = await ctx.evaluate(`[...new Set([...${ROOT}.querySelectorAll('select option, select optgroup')].map((el) => getComputedStyle(el).forcedColorAdjust))]`);
				ctx.expect(adjust, ['auto'], "every option is left to the mode's repainting");
				await shootCellOf(ctx, '.sheetsmith-card-select', 'sheet-card-forced-colors');
			} finally {
				await ctx.send('Emulation.setEmulatedMedia', { features: [] });
			}
		},
	},
];
