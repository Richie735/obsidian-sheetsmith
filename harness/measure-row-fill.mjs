/*
 * Whether a Card set's cards and a Group's children reach the foot of the cell
 * they were placed in, as a script a reviewer can run again: not shipped, and
 * not a test, because it needs a browser. Run `npm run harness` first (it
 * measures the built bundle), then
 *
 *   node harness/measure-row-fill.mjs
 *
 * SPEC §8: a component fills its placement, and a container's inner grid is its
 * placed size. So where a sheet row is taller than a Card set's cards or a
 * Group's children need — a taller neighbour in the row, or a container's own
 * declared height as a floor — the extra height is theirs: a Card set's strip
 * and a Group's inner grid end where the cell ends. They stopped short instead,
 * by 5.3 to 114.6px in `row-fill` and 31.6 to 76px in `populated`, because
 * nothing between the cell and the cards took the cell's height.
 *
 * For every Card set strip and every Group inner grid on the sheet, at the
 * default width and at 380 (where the sheet is one column and every cell is its
 * content), it prints the cell's foot less the strip's or the grid's foot. Each
 * must be within a pixel either way: short of the foot is the defect, and past
 * it is a child pushed out of its cell, which a fix handing height down must
 * never do. It names the components each run must find — the failing cases
 * and the controls whose children already set their row — and fails on any it
 * does not, so a moved sample cannot pass on nothing.
 *
 * Exits non-zero on any failed check.
 */
import { fileURLToPath } from 'node:url';
import { CHROME, launch, loadStaged } from './cdp.mjs';

if (!CHROME) {
	console.error('No Chrome-family browser found.');
	process.exit(1);
}
const root = fileURLToPath(new URL('.', import.meta.url));

const measure = `(() => {
	const out = [];
	for (const cell of document.querySelectorAll('.sheetsmith-view .sheetsmith-cell')) {
		// A Roster's card strip borrows the class and grows rather than fills.
		const strip = cell.querySelector(':scope > .sheetsmith-card-set:not(.sheetsmith-roster-cards)');
		const inner = cell.querySelector(
			':scope > .sheetsmith-group > .sheetsmith-group-body > .sheetsmith-subgrid > .sheetsmith-grid',
		);
		const target = strip ?? inner;
		if (target === null) continue;
		const name =
			cell.querySelector(':scope > .sheetsmith-card-set-label, :scope > .sheetsmith-group > .sheetsmith-group-heading')
				?.textContent ?? cell.getAttribute('data-sheetsmith-component');
		const gap = cell.getBoundingClientRect().bottom - target.getBoundingClientRect().bottom;
		out.push({
			kind: strip !== null ? 'card set' : 'group',
			name,
			gap: Math.round(gap * 10) / 10,
			cell: Math.round(cell.getBoundingClientRect().height),
		});
	}
	return out;
})()`;

/*
 * What each state must hold. `row-fill` is this check's own sheet
 * (`rowFillSamples`): Abilities, Senses and Defenses are the failing cases,
 * Saving throws and Movement the controls. `populated`: Weapons and tools
 * (its heading hidden) are groups a level in, whose cells take the floor their
 * parent's declared height sets; Spellbook sits beside taller sheet rows;
 * Abilities, Currency and Proficiencies are controls.
 */
const EXPECTED = {
	'row-fill': ['Abilities', 'Senses', 'Defenses', 'Wards', 'Saving throws', 'Movement'],
	populated: ['Weapons', 'tools', 'Spellbook', 'Abilities', 'Currency', 'Proficiencies'],
};

const browser = await launch(['--window-size=1400,3800']);
let failed = 0;
for (const state of Object.keys(EXPECTED)) {
	for (const width of [0, 380]) {
		const { unstage } = await loadStaged(
			browser,
			`file://${root}index.html?surface=sheet&theme=light&state=${state}${width ? `&width=${width}` : ''}`,
			{ width: 1400, height: 3800 },
		);
		console.log(`\n-- state=${state}${width ? ` width=${width}` : ''}`);
		const found = await browser.evaluate(measure);
		for (const one of found) {
			const ok = Math.abs(one.gap) <= 1;
			if (!ok) failed++;
			console.log(
				`${ok ? 'PASS' : 'FAIL'}  ${one.kind.padEnd(8)}  ${String(one.name).padEnd(28)} gap ${String(one.gap).padStart(6)}  cell ${one.cell}`,
			);
		}
		for (const name of EXPECTED[state]) {
			if (found.some((one) => one.name === name)) continue;
			failed++;
			console.log(`FAIL  measured no ${name}: the samples or the selectors moved`);
		}
		await unstage();
	}
}
await browser.close();
console.log(`\n${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
