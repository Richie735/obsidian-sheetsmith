/*
 * The 5e starter's launch review arrangement, checked in the real app
 * (`docs/features/starter-5e-launch-review.md`, § Verification and § Acceptance
 * criteria).
 *
 * The fixture, so a clone can rebuild it:
 *
 * - `Sheetsmith layouts/Starter 5e launch review.sheetsmith`: the bundled
 *   `src/starters/5e.json` with only `name` changed to `Starter 5e launch
 *   review`, tab-indented as an installed starter is. Every check writes the
 *   bundled bytes over it first, so the run reads the starter as built and not
 *   whatever the vault's copy last held; the runner puts the file back after
 *   each check. A file rather than a created path, because the runner refuses
 *   a created path that already exists, and the notes below must open cleanly
 *   outside a run.
 * - `Characters/Launch review.md`, `sheet-layout: Starter 5e launch review`:
 *   - **Passport**: `![[Mireth.svg]]`, then a fence holding name `Mireth
 *     Ashcarn`, class `Sorcerer`, subclass `Wild Magic`, species `Tiefling`,
 *     background `Charlatan`, alignment `Chaotic neutral`, level `4`.
 *   - **Hit points**: `current: 18`, `temp: 0`, `max: 25`.
 *   - **Hit dice**: `current: 3` (its ceiling is `level`, so 3 of 4).
 *   - **Attacks**: Dagger `4`, `1d4+2`, `20/60`, `finesse, thrown`; Fire Bolt
 *     `5`, `1d10`, `120 ft.`, `spell attack`.
 *   - **Proficiencies**: three paragraphs, armor, weapons and tools.
 *   - **Languages**: one line, `Common, Infernal.`
 * - `Characters/Launch review empty.md`: the same `sheet-layout` and nothing
 *   else, a new character, for point 2's Ability column.
 *
 * **Components are found by their placement, never by their label.** The cell
 * a component is drawn into carries its `grid-column` and `grid-row`, which
 * are exactly what this feature changes, and four of the header and body
 * components hide their label (`docs/BACKLOG.md`'s row on `drive.mjs`'s label
 * lookup is the other reason). The placements are read off the bundled layout,
 * so a check never restates the arrangement table by hand.
 *
 * **Widths are the sheet's, set by emulation** (§ Acceptance criteria): the
 * window is sized so the sheet's top grid measures the target, since the
 * sidebars take what the window has beside it. Nothing here writes the app's
 * own settings, and emulation is cleared in a `finally`.
 */

import { readFileSync } from 'node:fs';
import { LABELS, noteBytes, OPEN_BOUND_MS, openSheet, ROOT, sizeSheet, until, wait, WRITE_BOUND_MS } from '../drive.mjs';
import { combinations, shotName, withThemeMatrix } from '../theme-matrix.mjs';

/** The note the runner opens, as a vault path. */
export const note = 'Characters/Launch review.md';
const EMPTY = 'Characters/Launch review empty.md';
const LAYOUT = 'Sheetsmith layouts/Starter 5e launch review.sheetsmith';
const LAYOUT_NAME = 'Starter 5e launch review';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, EMPTY, LAYOUT];

/** The bundled starter, parsed, and the bytes an install of it under the scratch name holds. */
const BUNDLED = JSON.parse(readFileSync(new URL('../../src/starters/5e.json', import.meta.url), 'utf8'));
const INSTALLED = `${JSON.stringify({ ...BUNDLED, name: LAYOUT_NAME }, null, '\t')}\n`;

/** The sheet's top grid: the one `.sheetsmith-grid` no container's subgrid holds. */
const GRID = `[...${ROOT}.querySelectorAll('.sheetsmith-grid')].find((grid) => !grid.closest('.sheetsmith-subgrid'))`;

/** A placement as the cell's inline style spells it, which is the key a cell is found by. */
const placementKey = ({ col, row, width, height }) => `${col} / span ${width}|${row} / span ${height}`;

/** The bundled layout's top-level components, by id. */
const TOP = Object.fromEntries(BUNDLED.components.map((config) => [config.id, config]));

/** Species traits, inside the Details tab set's Features and traits tab, whose box grows into Languages' old place. */
const SPECIES = TOP.details.children.find((tab) => tab.id === 'tab_features').children.find((config) => config.id === 'species_traits');

/** An expression yielding the top-level cell for component `id`. */
const cellOf = (id) =>
	`[...(${GRID}?.children ?? [])].find((cell) => cell.classList.contains('sheetsmith-cell') && (cell.style.gridColumn + '|' + cell.style.gridRow) === ${JSON.stringify(placementKey(TOP[id].position))})`;

/** The header's components: every top-level one starting in the two header rows. */
const HEADER = BUNDLED.components.filter((config) => config.position.row <= 2).map((config) => config.id);

/** The sheet's reading order at the top level, grid order: row, then column (`walkComponents`). */
const GRID_ORDER = [...BUNDLED.components]
	.sort((a, b) => a.position.row - b.position.row || a.position.col - b.position.col)
	.map((config) => config.label);

/** The phone order the spec's criterion names, word for word. */
const PHONE_ORDER = [
	'Passport',
	'Armor class',
	'Initiative',
	'Speed',
	'Inspiration',
	'Hit points',
	'Hit dice',
	'Death saves',
	'Exhaustion',
	'Abilities',
	'Saving throws',
	'Pages',
	'Proficiency bonus',
	'Proficiencies',
	'Skills',
	'Languages',
	'Senses',
	'Details',
];

/** How tall the emulated window is: the header and the bands' foot both fit. */
const WINDOW_HEIGHT = 1100;

/** How far a measured sheet width may land from its target. */
const WIDTH_SLACK = 2;

/**
 * The page helpers the measuring expressions share, spliced into each one:
 * `inside`, whether `inner`'s rect lies within `outer`'s; `fits`, whether a
 * field shows its whole value; `shown`, whether an element is drawn and visible.
 */
const MEASURE_HELPERS = `const inside = (inner, outer) => {
	const a = inner.getBoundingClientRect();
	const b = outer.getBoundingClientRect();
	return a.width > 0 && a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
};
const fits = (field) => field.scrollWidth <= field.clientWidth + 1;
const shown = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && el.closest('[hidden]') === null; };`;

/**
 * Write the bundled starter over the scratch layout through the app, then
 * reopen the sheet so it draws from what was written.
 */
async function install(ctx) {
	const done = await ctx.evaluate(`(async () => {
		const file = app.vault.getFileByPath(${JSON.stringify(LAYOUT)});
		if (file === null) return false;
		await app.vault.modify(file, ${JSON.stringify(INSTALLED)});
		return true;
	})()`);
	if (!done) throw new Error(`${LAYOUT} is not in the vault; rebuild the fixture from this file's header.`);
	await until(
		() => noteBytes(ctx, LAYOUT).toString('utf8') === INSTALLED,
		WRITE_BOUND_MS,
		`${LAYOUT} did not come to hold the bundled starter under the scratch name.`,
	);
	await ctx.close();
	await ctx.open();
	await wait(500);
}

/**
 * Size the window so the sheet's top grid measures `target` px (`drive.mjs`),
 * the width the criteria name: the sheet's, not the window's.
 */
const sizeGrid = (ctx, target) =>
	sizeSheet(ctx, target, `(${GRID})?.getBoundingClientRect().width ?? 0`, { height: WINDOW_HEIGHT, slack: WIDTH_SLACK });

/** Every top-level cell's label, read off the bundled layout by its placement, with its rect. */
const topCells = (ctx) =>
	ctx.evaluate(`(() => {
		const labels = ${JSON.stringify(Object.fromEntries(BUNDLED.components.map((config) => [placementKey(config.position), config.label])))};
		return [...(${GRID}?.children ?? [])]
			.filter((cell) => cell.classList.contains('sheetsmith-cell'))
			.map((cell) => {
				const r = cell.getBoundingClientRect();
				return { label: labels[cell.style.gridColumn + '|' + cell.style.gridRow] ?? null, top: r.top, left: r.left, bottom: r.bottom, right: r.right };
			});
	})()`);

/** Hit points' and the Passport's fit, read in the page. */
const readFit = (ctx) =>
	ctx.evaluate(`(() => {
		${MEASURE_HELPERS}
		const hpCell = ${cellOf('hp')};
		const card = hpCell?.querySelector('.sheetsmith-pool');
		const passportCell = ${cellOf('passport')};
		const face = passportCell?.querySelector('.sheetsmith-passport-face');
		if (!card || !face) return null;
		const current = card.querySelector('.sheetsmith-pool-current');
		const ceiling = card.querySelector('.sheetsmith-pool-ceiling');
		const temp = card.querySelector('.sheetsmith-pool-temp');
		const tempInput = card.querySelector('.sheetsmith-pool-temp-input');
		const controls = [...card.querySelectorAll('.sheetsmith-pool-controls button')].filter(shown);
		const name = face.querySelector('.sheetsmith-passport-name-input');
		const chips = [...face.querySelectorAll('.sheetsmith-passport-input')];
		const r = (el) => { const b = el.getBoundingClientRect(); return Math.round(b.width * 10) / 10; };
		return {
			hp: {
				width: r(card),
				value: current ? { text: current.value, inside: inside(current, card), whole: fits(current) } : null,
				// The ceiling is a field here, since the character owns the maximum
				// (\`maxSource: "character"\`), so its number is the field's value.
				ceiling: ceiling
					? (() => {
							const field = ceiling.querySelector('input');
							const number = field ? field.value : ceiling.querySelector('.sheetsmith-pool-max')?.textContent ?? '';
							return {
								text: (ceiling.querySelector('.sheetsmith-pool-separator')?.textContent ?? '') + number,
								inside: inside(ceiling, card) && (!field || inside(field, card)),
								whole: field ? fits(field) : ceiling.scrollWidth <= ceiling.clientWidth + 1,
							};
						})()
					: null,
				temp: temp ? { text: tempInput?.value ?? null, inside: inside(temp, card), whole: tempInput ? fits(tempInput) : false } : null,
				controls: controls.map((button) => ({ name: button.getAttribute('aria-label'), inside: inside(button, card) })),
			},
			passport: {
				width: r(face),
				name: name ? { text: name.value, inside: inside(name, face), whole: fits(name) } : null,
				chips: chips.map((chip) => ({ name: chip.getAttribute('aria-label'), text: chip.value, inside: inside(chip, face), whole: fits(chip) })),
			},
		};
	})()`);

/** Hold one reading of the fit to the criteria, naming the combination in every message. */
function expectFit(ctx, fit, where) {
	ctx.expect(fit !== null, true, `Hit points and the Passport are drawn ${where}`);
	const { hp, passport } = fit;
	ctx.log(`${where}: Hit points ${hp.width}px, Passport face ${passport.width}px`);
	ctx.expect(hp.value?.text, '18', `Hit points' value ${where}`);
	ctx.expect(hp.value?.inside && hp.value?.whole, true, `Hit points' value inside its box and whole ${where}`);
	ctx.expect(hp.ceiling?.text.replace(/\s+/g, ''), '/25', `Hit points' ceiling ${where}`);
	ctx.expect(hp.ceiling?.inside && hp.ceiling?.whole, true, `Hit points' ceiling inside its box and whole ${where}`);
	ctx.expect(hp.temp?.inside && hp.temp?.whole, true, `Hit points' Temp inside its box and whole ${where}`);
	ctx.expect(hp.controls.length, 3, `Hit points draws three controls ${where} (${JSON.stringify(hp.controls.map((c) => c.name))})`);
	ctx.expect(hp.controls.filter((c) => !c.inside).map((c) => c.name), [], `Hit points' controls outside its box ${where}`);
	ctx.expect(passport.name?.text, 'Mireth Ashcarn', `the Passport's name ${where}`);
	ctx.expect(passport.name?.inside && passport.name?.whole, true, `the Passport's name inside its face and unclipped ${where}`);
	ctx.expect(passport.chips.length, 6, `the Passport draws six chips ${where}`);
	ctx.expect(
		passport.chips.filter((chip) => !(chip.inside && chip.whole)).map((chip) => `${chip.name}: ${chip.text}`),
		[],
		`Passport chips clipped or outside the face ${where}`,
	);
}

/** Photograph the header whole: the Passport's cell with every header cell as a part. */
const shotHeader = (ctx, suffix) =>
	ctx.frameShotOf(cellOf('passport'), suffix, Object.fromEntries(HEADER.filter((id) => id !== 'passport').map((id) => [id, cellOf(id)])));

export const checks = [
	{
		name: 'the bundled starter draws the agreed arrangement',
		async run(ctx) {
			await install(ctx);
			const errors = await ctx.evaluate(`${ROOT}.querySelectorAll('.sheetsmith-error').length`);
			ctx.expect(errors, 0, 'error messages on the sheet');

			const cells = await topCells(ctx);
			ctx.expect(cells.filter((cell) => cell.label === null).length, 0, 'top-level cells whose placement is not in the bundled layout');
			ctx.expect(cells.length, BUNDLED.components.length, 'top-level cells drawn');
			ctx.expect(GRID_ORDER, PHONE_ORDER, "the bundled layout's grid order is the spec's reading order");

			const at = Object.fromEntries(cells.map((cell) => [cell.label, cell]));
			// The right column, top to bottom, and its foot level with the other bands'.
			const right = ['Proficiency bonus', 'Proficiencies', 'Languages'];
			const tops = right.map((label) => at[label]?.top ?? NaN);
			ctx.expect(tops.every((top, index) => index === 0 || top > tops[index - 1]), true, `the right column reads ${right.join(', ')} (tops ${tops.map(Math.round).join(', ')})`);
			const feet = ['Senses', 'Skills', 'Pages', 'Languages'].map((label) => Math.round(at[label]?.bottom ?? NaN));
			ctx.log(`band feet, left to right: ${feet.join(', ')}px`);
			ctx.expect(Math.max(...feet) - Math.min(...feet) <= 1, true, `the four bands end level (${feet.join(', ')})`);

			// The Combat tab, the Pages tab set's first, top to bottom.
			const combat = await ctx.evaluate(`(() => {
				const pages = ${cellOf('pages')};
				const panel = [...(pages?.querySelectorAll('.sheetsmith-tabset-panel') ?? [])].find((one) => !one.classList.contains('sheetsmith-tabset-panel-hidden'));
				if (!panel) return null;
				return [...panel.querySelectorAll(${JSON.stringify(LABELS)})]
					.map((label) => ({ text: label.textContent, top: label.getBoundingClientRect().top }))
					.sort((a, b) => a.top - b.top)
					.map((one) => one.text);
			})()`);
			ctx.expect(combat, ['Attacks', 'Conditions', 'Defenses'], 'the Combat tab, top to bottom');

			// The Features and traits tab: no Languages box, and Species traits four rows tall.
			const features = await ctx.evaluate(`(() => {
				const details = ${cellOf('details')};
				const panel = details?.querySelector('.sheetsmith-tabset-panel');
				if (!panel) return null;
				const labels = [...panel.querySelectorAll(${JSON.stringify(LABELS)})].map((label) => label.textContent);
				// Found by its placement, as every component here is, then its label read.
				const species = [...panel.querySelectorAll('.sheetsmith-cell')].find((cell) => (cell.style.gridColumn + '|' + cell.style.gridRow) === ${JSON.stringify(placementKey(SPECIES.position))});
				return { labels, species: species?.querySelector(${JSON.stringify(LABELS)})?.textContent ?? null };
			})()`);
			ctx.expect(features?.labels.includes('Languages'), false, 'a Languages box in Features and traits');
			ctx.expect(features?.species, 'Species traits', `the box at ${placementKey(SPECIES.position)} in Features and traits`);
			await ctx.shotOf(GRID, 'sheet');
		},
	},
	{
		name: 'hit points and the passport fit a 1300px sheet',
		async run(ctx) {
			await install(ctx);
			try {
				const width = await sizeGrid(ctx, 1300);
				ctx.log(`the sheet measures ${width}px`);
				ctx.expect(Math.abs(width - 1300) <= WIDTH_SLACK, true, `the sheet measures 1300px (${width})`);
				await withThemeMatrix(ctx, async (combo) => {
					expectFit(ctx, await readFit(ctx), `in ${combo.name}`);
					await shotHeader(ctx, shotName('header-1300', combo));
				});
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
			}
		},
	},
	{
		name: 'a phone-width sheet stacks in grid order with nothing sideways',
		async run(ctx) {
			await install(ctx);
			try {
				const width = await sizeGrid(ctx, 380);
				ctx.log(`the sheet measures ${width}px`);
				ctx.expect(width < 480, true, `the sheet is under the 480px collapse (${width})`);
				const cells = await topCells(ctx);
				const stacked = cells.every((cell) => Math.abs(cell.left - cells[0].left) <= 1);
				ctx.expect(stacked, true, 'every top-level cell starts at one left edge');
				const order = [...cells].sort((a, b) => a.top - b.top).map((cell) => cell.label);
				ctx.expect(order, PHONE_ORDER, 'the phone order, top to bottom');
				const sideways = await ctx.evaluate(`(() => {
					const cells = [${HEADER.map(cellOf).join(', ')}];
					const scrolling = [];
					for (const cell of cells) {
						for (const el of [cell, ...cell.querySelectorAll('*')]) {
							if (/(auto|scroll)/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1) scrolling.push(el.className);
						}
					}
					const scroller = ${ROOT}.querySelector('.view-content');
					return { scrolling, page: scroller ? scroller.scrollWidth > scroller.clientWidth + 1 : null };
				})()`);
				ctx.expect(sideways.scrolling, [], 'header elements that scroll sideways');
				ctx.expect(sideways.page, false, 'the sheet scrolls sideways');
				await withThemeMatrix(
					ctx,
					async (combo) => {
						await shotHeader(ctx, shotName('header-phone', combo));
					},
					{ combos: combinations().filter((combo) => combo.css === '') },
				);
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
			}
		},
	},
	{
		name: "a new character's Ability column",
		async run(ctx) {
			await install(ctx);
			await ctx.close();
			await openSheet(ctx, EMPTY);
			try {
				// At the 1300px sheet the other criteria name, so the positions read
				// here are recorded against a stated width (the feature doc, point 2).
				const width = await sizeGrid(ctx, 1300);
				ctx.expect(Math.abs(width - 1300) <= WIDTH_SLACK, true, `the sheet measures 1300px (${width})`);
				await until(
					() => ctx.evaluate(`(${cellOf('skills')})?.querySelectorAll('tbody tr').length === 18`),
					OPEN_BOUND_MS,
					'The Skills table did not draw its eighteen rows on the new character.',
				);
				const skills = await ctx.evaluate(`(() => {
					const cell = ${cellOf('skills')};
					const table = cell?.querySelector('table');
					if (!table) return null;
					const origin = table.getBoundingClientRect().left;
					const headings = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
					const row = [...table.querySelectorAll('tbody tr')].find((tr) => tr.querySelector('.sheetsmith-table-name')?.textContent.trim() === 'Acrobatics');
					if (!row) return { headings, row: null };
					// Offsets from the table's own left edge, so the reading does not
					// depend on how wide the sidebars beside the sheet are.
					const cells = [...row.children].map((td) => {
						const r = td.getBoundingClientRect();
						const field = td.querySelector('input');
						return {
							kind: td.classList.contains('sheetsmith-table-name') ? 'name' : field?.classList.contains('sheetsmith-table-input-secondary') ? 'ability' : td.querySelector('button') ? 'ring' : 'total',
							left: Math.round(r.left - origin),
							right: Math.round(r.right - origin),
							value: field?.value ?? td.textContent.trim(),
						};
					});
					const abilities = [...table.querySelectorAll('tbody .sheetsmith-table-input-secondary')].map((field) => field.value);
					return { headings, cells, abilities };
				})()`);
				ctx.expect(skills !== null && skills.cells !== undefined, true, 'the Skills table and its Acrobatics row are drawn');
				ctx.log(`Skills headings: ${JSON.stringify(skills.headings)}`);
				ctx.log(`Acrobatics, from the table's left edge: ${skills.cells.map((cell) => `${cell.kind} ${cell.left}-${cell.right}px ${JSON.stringify(cell.value)}`).join('; ')}`);
				const kinds = skills.cells.map((cell) => cell.kind);
				ctx.expect(kinds.indexOf('ability') < kinds.indexOf('name'), true, 'the Ability column draws left of the skill name');
				ctx.expect(skills.abilities.length, 18, 'an Ability field on every skill');
				ctx.expect(skills.abilities.filter((value) => value !== ''), [], 'Ability fields holding a value on a new character');
				ctx.expect(await ctx.evaluate(`${ROOT}.querySelectorAll('.sheetsmith-error').length`), 0, 'error messages on the new character');

				// The shot is of the table whole: scrolled to the top of the pane and
				// held to lie inside the window before it is taken, since a capture
				// clipped to a box below the fold draws none of it.
				const framed = await ctx.evaluate(`(() => {
					const cell = ${cellOf('skills')};
					cell.scrollIntoView({ block: 'start' });
					const r = cell.getBoundingClientRect();
					return { top: Math.round(r.top), bottom: Math.round(r.bottom), window: innerHeight };
				})()`);
				ctx.expect(framed.top >= 0 && framed.bottom <= framed.window, true, `the Skills table lies inside the window for its shot (${JSON.stringify(framed)})`);
				await ctx.shotOf(cellOf('skills'), 'skills');
			} finally {
				await ctx.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => undefined);
			}
		},
	},
];
