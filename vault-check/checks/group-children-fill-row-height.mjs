/*
 * A Group's inner grid reaches the foot of the cell it was placed in, one level
 * in and two, checked in the real app. Named for what it asserts, as a bug's
 * check is (`docs/PATTERNS.md` §2); a Card set's cards are
 * `card-set-cards-fill-row-height.mjs`, on the sheet that defect was seen on.
 *
 * The fixture pair is `Sheetsmith layouts/Group variations.sheetsmith` and
 * `Characters/Sera.md`. Defences is a Group three rows high holding two Groups,
 * Melee and Wards, each a card over a Table; its cell is taller than its
 * children need, and before the fix its inner grid stopped 102.5px short of
 * the foot, Melee's 6.9px and Wards' 9.4px (measured off the same files in a
 * browser). Rows inside (bare) is a Group holding one Table beside a taller
 * neighbour, 38.5px short. Reference is the control: it already reached.
 * One row declared holds a Table taller than its declared row, which must grow
 * the cell rather than be stretched or clipped.
 *
 * **Found by a child's label, walked up by cells.** A Group draws its heading
 * in a class `LABELS` does not hold, and one heading here is hidden, so each
 * Group is reached from a component inside it, and every level above is the
 * next `.sheetsmith-cell`, the hook every component carries. A level's inner
 * grid is the parent of the cell inside it. Geometry only: nothing is typed and
 * nothing is written.
 */

import { inComponent, settle } from '../drive.mjs';

/** The note every check opens, as a vault path. */
export const note = 'Characters/Sera.md';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, 'Sheetsmith layouts/Group variations.sheetsmith'];

/** How far, in CSS px, an inner grid's foot may sit from its cell's. */
const TOLERANCE = 1;

/**
 * Every container level above the component the runner finds by `label`,
 * innermost first: that level's cell foot, its inner grid's foot, and where
 * the children's own content ends. Stops at the sheet's own grid, whose parent
 * is not a cell.
 *
 * The content's end is read with the inner grid's rows held at their content
 * height (`align-content: start` inline, removed at once), which is what they
 * were before the fix. Without it a foot that matches proves nothing: it also
 * matches where the children set the row themselves, so a fixture edit that
 * left no slack would pass on the fix's absence.
 */
const levelsAbove = (ctx, label) =>
	inComponent(
		ctx,
		label,
		`let cell = component?.closest('.sheetsmith-cell') ?? null;
		if (cell === null) return null;
		cell.scrollIntoView({ block: 'center' });
		const round = (n) => Math.round(n * 10) / 10;
		const levels = [];
		for (;;) {
			const grid = cell.parentElement;
			const outer = grid?.parentElement?.closest('.sheetsmith-cell') ?? null;
			if (outer === null) break;
			grid.style.alignContent = 'start';
			const content = round(Math.max(...[...grid.children].map((one) => one.getBoundingClientRect().bottom)));
			grid.style.removeProperty('align-content');
			levels.push({ cell: round(outer.getBoundingClientRect().bottom), grid: round(grid.getBoundingClientRect().bottom), content });
			cell = outer;
		}
		return levels;`,
	);

/** Whether anything in the labelled component's cell runs past the cell's foot. */
const overflows = (ctx, label) =>
	inComponent(
		ctx,
		label,
		`const cell = component?.closest('.sheetsmith-cell') ?? null;
		if (cell === null) return null;
		const foot = cell.getBoundingClientRect().bottom;
		return [...cell.querySelectorAll('*')].some((el) => el.getBoundingClientRect().bottom > foot + ${TOLERANCE});`,
	);

/**
 * Hold every level above `label` to its cell's foot, naming each by `names`,
 * innermost first. `slack` says what the case is: true for a failing case,
 * where every level's cell must run more than the tolerance past its children's
 * content, so the foot matching is the fix and not the fixture; false for a
 * control, where the children set the cell and there is nothing to hand down.
 */
async function holdsFoot(ctx, label, names, slack) {
	const levels = await levelsAbove(ctx, label);
	ctx.expect(levels !== null, true, `${label} is drawn`);
	if (levels === null) return;
	ctx.expect(levels.length, names.length, `${label} sits ${names.length} container level(s) in`);
	for (const [at, level] of levels.entries()) {
		const name = names[at] ?? `level ${at + 1}`;
		ctx.log(`${name}: cell foot ${level.cell}, inner grid foot ${level.grid}, children's content ends ${level.content}`);
		ctx.expect(
			level.cell - level.content > TOLERANCE,
			slack,
			slack ? `${name}'s cell is taller than its children need (the failing shape)` : `${name}'s children set its cell, so there is no slack to hand down`,
		);
		ctx.expect(Math.abs(level.cell - level.grid) <= TOLERANCE, true, `${name}'s inner grid ends at its cell's foot`);
	}
}

export const checks = [
	{
		name: 'a group inner grid reaches its cell foot, one level in and two',
		async run(ctx) {
			await holdsFoot(ctx, 'Attack bonus', ['Melee', 'Defences'], true);
			await holdsFoot(ctx, 'Armour class', ['Wards', 'Defences'], true);
			await holdsFoot(ctx, 'Rows inside bare', ['Rows inside (bare)'], true);
			await holdsFoot(ctx, 'Hiding place', ['Reference (the control)'], false);
			ctx.log(`shot: ${await ctx.shot('Attack bonus', 'defences')}`);
			const after = await settle(ctx, ctx.note);
			ctx.expect(after.equals(ctx.original), true, 'reading the sheet writes nothing');
		},
	},
	{
		name: 'a table taller than its group declared row grows the cell, unclipped',
		async run(ctx) {
			await holdsFoot(ctx, 'Overflowing table', ['One row declared'], false);
			ctx.expect(await overflows(ctx, 'Overflowing table'), false, "nothing in Overflowing table's cell runs past its foot");
			ctx.log(`shot: ${await ctx.shot('Overflowing table', 'overflow')}`);
		},
	},
];
