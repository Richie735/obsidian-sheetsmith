/*
 * A Card set's cards reach the foot of a sheet row a neighbour made taller,
 * checked in the real app on the sheet the defect was seen on. Named for what
 * it asserts, as a bug's check is (`docs/PATTERNS.md` §2); a Group's children
 * are `group-children-fill-row-height.mjs`, on a sheet that has one.
 *
 * The fixture pair is `Sheetsmith layouts/Compare variations.sheetsmith` and
 * `Characters/Mira.md`. Its first row is Level, an Abilities Card set of four
 * plain entries, Proficiency bonus and Inspiration; Proficiency bonus is a
 * derived card with its value's pill, the tallest thing in the row, so the
 * ability cards have slack under them. Its second row opens on a Saving throws
 * Card set whose derived entries are taller than Armor class beside them, so
 * its own cards set that row: the control.
 *
 * Geometry only: nothing is typed and nothing is written. The harness holds the
 * same shapes in `harness/measure-row-fill.mjs`; this is the app's own
 * stylesheet, theme and fonts drawing them.
 */

import { inComponent, LABELS, settle } from '../drive.mjs';

/** The note every check opens, as a vault path. */
export const note = 'Characters/Mira.md';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, 'Sheetsmith layouts/Compare variations.sheetsmith'];

/** How far, in CSS px, a card's foot may sit from its cell's. */
const TOLERANCE = 1;

/**
 * One row's reading, from the component the runner finds by `label`: its
 * cell's foot, every card's foot inside that cell, each named neighbour's cell
 * foot, and the row's height with and without this cell, which says whether
 * this component is what sets the row.
 */
const rowOf = (ctx, label, neighbours) =>
	inComponent(
		ctx,
		label,
		`const cell = component?.closest('.sheetsmith-cell') ?? null;
		if (cell === null) return null;
		cell.scrollIntoView({ block: 'center' });
		const round = (n) => Math.round(n * 10) / 10;
		const bottom = (el) => round(el.getBoundingClientRect().bottom);
		const grid = cell.parentElement;
		const others = ${JSON.stringify(neighbours)}.map((name) => {
			const found = [...grid.querySelectorAll(${JSON.stringify(LABELS)})].find((el) => el.textContent === name);
			const own = found?.closest('.sheetsmith-cell');
			return { name, bottom: own ? bottom(own) : null };
		});
		const height = round(cell.getBoundingClientRect().height);
		cell.style.display = 'none';
		const without = round(Math.max(...[...grid.children].filter((one) => one !== cell && Math.abs(one.getBoundingClientRect().top - cell.getBoundingClientRect().top) < 1).map((one) => one.getBoundingClientRect().height), 0));
		cell.style.removeProperty('display');
		return {
			cell: bottom(cell),
			height,
			cards: [...cell.querySelectorAll(':scope > .sheetsmith-card-set > *')].map(bottom),
			others,
			setsRow: height - without > ${TOLERANCE},
		};`,
	);

/** A reading as one log line. */
const describe = (label, r) =>
	`${label}: cell ${r.height}px tall, foot ${r.cell}; cards' feet ${r.cards.join(', ')}; ` +
	`${r.others.map((one) => `${one.name} foot ${one.bottom}`).join(', ')}; sets its own row: ${r.setsRow}`;

export const checks = [
	{
		name: 'the four ability cards reach the foot of the row Proficiency bonus sets',
		async run(ctx) {
			const r = await rowOf(ctx, 'Abilities', ['Level', 'Proficiency bonus', 'Inspiration']);
			ctx.expect(r !== null, true, 'Abilities is drawn');
			ctx.log(describe('Abilities', r));
			ctx.expect(r.setsRow, false, 'a neighbour, not Abilities, sets row 1 (the failing shape)');
			ctx.expect(r.cards.length, 4, 'four ability cards');
			for (const [at, foot] of r.cards.entries()) {
				ctx.expect(Math.abs(foot - r.cell) <= TOLERANCE, true, `ability card ${at + 1} ends at its cell's foot (${foot} against ${r.cell})`);
			}
			for (const one of r.others) {
				ctx.expect(one.bottom !== null, true, `${one.name} is drawn in row 1`);
				if (one.bottom === null) continue;
				ctx.expect(Math.abs(one.bottom - r.cell) <= TOLERANCE, true, `${one.name} ends level with the ability cards (${one.bottom})`);
			}
			ctx.log(`shot: ${await ctx.shot('Abilities', 'abilities')}`);
			const after = await settle(ctx, ctx.note);
			ctx.expect(after.equals(ctx.original), true, 'reading the sheet writes nothing');
		},
	},
	{
		name: 'the saving throw cards, which set their own row, still reach its foot',
		async run(ctx) {
			const r = await rowOf(ctx, 'Saving throws', ['Armor class', 'Initiative', 'Hit points']);
			ctx.expect(r !== null, true, 'Saving throws is drawn');
			ctx.log(describe('Saving throws', r));
			for (const one of r.others) ctx.expect(one.bottom !== null, true, `${one.name} is drawn in row 2`);
			ctx.expect(r.setsRow, true, 'Saving throws sets row 2 (the control)');
			ctx.expect(r.cards.length, 3, 'three saving throw cards');
			for (const [at, foot] of r.cards.entries()) {
				ctx.expect(Math.abs(foot - r.cell) <= TOLERANCE, true, `saving throw card ${at + 1} ends at its cell's foot (${foot} against ${r.cell})`);
			}
			ctx.log(`shot: ${await ctx.shot('Saving throws', 'saves')}`);
		},
	},
];
