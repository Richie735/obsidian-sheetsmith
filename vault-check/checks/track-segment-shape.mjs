/*
 * A Track's segments drawn round, checked in the real app
 * (`docs/features/track-segment-shape.md`, § Held in the real app).
 *
 * The fixture pair is `Sheetsmith layouts/Track variations.sheetsmith` and
 * `Characters/Tracks.md`: one round card per state a segment is drawn in, a
 * square run of five beside them, and a Worn items table whose two rows grant
 * two segments to one run and take two from another.
 *
 * **The runner's finder, and the cell behind it.** Every lookup goes through
 * `drive.mjs`'s `inComponent`, so this file names no label class. A Track a
 * modifier pushes at draws its label in a heading row beside its breakdown door,
 * so for **Round granted** and **Round shackled** what the runner finds is that
 * row rather than the card (`docs/BACKLOG.md` § Patterns, the runner row, whose
 * trigger this is). So every reading here walks up from what the runner found to
 * its grid cell, the hook every component carries, and a card the runner found
 * as its heading is photographed again as its cell, into the file `ctx.shot`
 * wrote, so the runner still owns where shots go and what they are called.
 */

import { writeFileSync } from 'node:fs';
import { clickMatching, inComponent, noteBytes, press, settle, until, wait, WRITE_BOUND_MS } from '../drive.mjs';

/** The note every check opens, as a vault path. */
export const note = 'Characters/Tracks.md';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, 'Sheetsmith layouts/Track variations.sheetsmith'];

/** The round cards, by label, and the one square card beside them. */
const ROUND = [
	'Round',
	'Round pills',
	'Round granted',
	'Round shackled',
	'Round over',
	'Round named',
	'Round harm',
	'Death saves',
];
const SQUARE = 'Square';

/** Run `body` with `cell` bound to the grid cell of the component the runner finds. */
const inCell = (ctx, label, body) =>
	inComponent(ctx, label, `const cell = component?.closest('.sheetsmith-cell') ?? null; ${body}`);

/**
 * Photograph one card through `ctx.shot`, and where the runner found its heading
 * row rather than the card, photograph the cell again into the same file.
 */
async function shoot(ctx, label) {
	const file = await ctx.shot(label, label.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
	const clip = await inCell(
		ctx,
		label,
		`if (cell === null || component.classList.contains('sheetsmith-track')) return null;
		cell.scrollIntoView({ block: 'center' });
		const r = cell.getBoundingClientRect();
		const x = Math.max(0, r.x);
		const y = Math.max(0, r.y);
		return { x, y, width: Math.min(innerWidth, r.right) - x, height: Math.min(innerHeight, r.bottom) - y, scale: 1 };`,
	);
	if (clip !== null) {
		await wait(150);
		const { data } = await ctx.send('Page.captureScreenshot', { format: 'png', clip });
		writeFileSync(file, Buffer.from(data, 'base64'));
	}
	return file;
}

/**
 * What a card's runs draw: whether each carries the round class, each run's
 * first segment's corner radius and size, and the run's value.
 */
const runsOf = (ctx, label) =>
	inCell(
		ctx,
		label,
		`return [...(cell?.querySelectorAll('.sheetsmith-track-run') ?? [])].map((run) => {
			const segment = run.querySelector('.sheetsmith-track-segment');
			const box = segment?.getBoundingClientRect();
			return {
				round: run.classList.contains('sheetsmith-track-round'),
				radius: segment ? getComputedStyle(segment).borderTopLeftRadius : null,
				height: box ? Math.round(box.height * 100) / 100 : null,
				width: Math.round(run.getBoundingClientRect().width * 100) / 100,
				value: run.getAttribute('aria-valuenow'),
				granted: run.querySelectorAll('.sheetsmith-track-segment-granted').length,
				blocked: run.querySelectorAll('.sheetsmith-track-segment-blocked').length,
				over: run.querySelectorAll('.sheetsmith-track-segment-over').length,
			};
		});`,
	);

export const checks = [
	{
		name: 'every round card draws round, and the square one square',
		async run(ctx) {
			for (const label of ROUND) {
				const runs = await runsOf(ctx, label);
				ctx.expect(runs.length > 0, true, `${label} draws a run`);
				for (const [at, run] of runs.entries()) {
					ctx.expect(run.round, true, `${label} run ${at + 1} carries the round class`);
					ctx.expect(run.radius, '999px', `${label} run ${at + 1}'s segment corner`);
				}
				ctx.log(`${label}: ${await shoot(ctx, label)}`);
			}
			const [square] = await runsOf(ctx, SQUARE);
			ctx.expect(square?.round, false, 'Square carries no round class');
			ctx.expect(square?.radius === '999px', false, `Square keeps its own corner (${square?.radius})`);
			ctx.log(`${SQUARE}: ${await shoot(ctx, SQUARE)}`);

			const [round] = await runsOf(ctx, 'Round');
			ctx.expect(round?.width, square?.width, 'a round run of five is as long as the square one');
			ctx.expect(round?.height, square?.height, 'a round segment is as tall as a square one');

			const [granted] = await runsOf(ctx, 'Round granted');
			ctx.expect(granted?.granted, 2, 'the Talisman grants two round segments');
			const [shackled] = await runsOf(ctx, 'Round shackled');
			ctx.expect([shackled?.over, shackled?.blocked], [1, 1], 'the Shackles shut two: one over, one empty');
			const [over] = await runsOf(ctx, 'Round over');
			ctx.expect(over?.over, 2, 'a count of 3 holding 5 draws two over');

			const after = await settle(ctx, ctx.note);
			ctx.expect(after.equals(ctx.original), true, 'opening the sheet writes nothing');
		},
	},
	{
		/*
		 * **Two writes, and the rebuild between them is waited for.** A press
		 * commits on release, the write rebuilds the sheet, and the rebuild
		 * replaces the run: an arrow key sent straight after the press lands on
		 * the old run, whose pending write the commit window then drops once the
		 * card is replaced (`interaction/commit-window.ts`), or on nothing. And
		 * the view does not put focus back on a run after a rebuild, since a
		 * run is not one of the controls `view/cell-focus.ts` counts. So the
		 * press is checked through its own write, and the arrow key goes to the
		 * rebuilt run, focused again as a reader returning to it would. Neither
		 * of those reads the shape: the same holds for a square run.
		 */
		name: 'a press and an arrow key on a round run write its fence alone',
		async run(ctx) {
			const label = 'Round';
			const original = ctx.original.toString('utf8');
			const withValue = (value) =>
				original.replace('## Round\n\n```sheet\nvalue: 2\n```', `## Round\n\n\`\`\`sheet\nvalue: ${value}\n\`\`\``);
			ctx.expect(withValue(3) === original, false, 'the expected note differs from the original');
			const noteReads = (text, what) =>
				until(() => noteBytes(ctx, ctx.note).toString('utf8') === text, WRITE_BOUND_MS, what);
			const markRun = () =>
				inCell(ctx, label, `const run = cell?.querySelector('.sheetsmith-track-run'); if (run) run.dataset.vaultCheck = 'before'; return run != null;`);
			const rebuilt = () =>
				inCell(ctx, label, `const run = cell?.querySelector('.sheetsmith-track-run'); return run != null && run.dataset.vaultCheck !== 'before';`);

			// Fourth segment of five at 2: the press writes 4.
			ctx.expect(await markRun(), true, 'the Round run is drawn');
			await clickMatching(ctx, label, '.sheetsmith-track-run > .sheetsmith-track-segment:nth-child(4)');
			await noteReads(withValue(4), 'The press did not write "value: 4" in the Round fence alone.');
			await until(rebuilt, WRITE_BOUND_MS, 'The sheet did not rebuild after the press.');
			ctx.expect((await runsOf(ctx, label))[0]?.value, '4', 'the rebuilt run stands at 4');
			const kept = await inCell(ctx, label, `return document.activeElement === cell?.querySelector('.sheetsmith-track-run');`);
			ctx.log(`focus on the rebuilt run without help: ${kept}`);

			// ArrowLeft on the rebuilt run steps it to 3, and writes it.
			await inCell(ctx, label, `cell?.querySelector('.sheetsmith-track-run')?.focus(); return true;`);
			await press(ctx, 'ArrowLeft');
			await until(
				async () => (await runsOf(ctx, label))[0]?.value === '3',
				WRITE_BOUND_MS,
				`${label} did not step to 3 on ArrowLeft.`,
			);
			await noteReads(withValue(3), 'ArrowLeft did not write "value: 3" in the Round fence alone.');
			const after = await settle(ctx, ctx.note);
			ctx.expect(after.toString('utf8'), withValue(3), "the note changed in the Round card's fence and nowhere else");
			ctx.log(`after: ${await shoot(ctx, label)}`);
		},
	},
];
