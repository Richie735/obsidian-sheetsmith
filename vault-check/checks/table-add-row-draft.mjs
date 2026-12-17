/*
 * A Table's Add row draws a draft, checked in the real app
 * (`docs/features/table-add-row-draft.md`, § Evidence).
 *
 * Every name field in a table carries the same accessible name, the column
 * heading, so a row is found by its position among the table's rows through
 * `inComponent` rather than by `aria-label`. A value cell is named for its row
 * and its column (`Dagger Bonus`), which is unique once the row has a name.
 * Each check runs on a sheet the runner opened in a new tab, and the fixtures
 * are put back after each one.
 */

import {
	clickMatching,
	focusedName,
	inComponent,
	noteBytes,
	noteHash,
	press,
	settle,
	statusOf,
	type,
	until,
	wait,
	waitForWrite,
	WRITE_BOUND_MS,
} from '../drive.mjs';

/** The note every check opens, as a vault path. */
export const note = 'Characters/Tables.md';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, 'Sheetsmith layouts/Table variations.sheetsmith'];

/** The line the old Add row left behind, which every check must leave as it is. */
const EMPTY_ROW = '|  |  |  |  |  |';

/** The Add row control of a component. */
const ADD = '.sheetsmith-table-add-button';

/**
 * Wait until `probe` answers true. A rebuild follows a write, so it is given
 * the write's bound.
 */
const untilTrue = (probe, what) => until(probe, WRITE_BOUND_MS, what);

/**
 * What a component's table draws, read off the DOM: each row's name (null for
 * a declared row with no field), whether focus is in the last row's name field,
 * and a mark that a rebuild would not carry over.
 */
const drawn = (ctx, label) =>
	inComponent(
		ctx,
		label,
		`const rows = [...component.querySelectorAll('tbody tr')].filter(
			(tr) => !tr.hidden && tr.querySelector('.sheetsmith-table-empty') === null,
		);
		const last = rows[rows.length - 1];
		const name = last?.querySelector('.sheetsmith-table-name-input') ?? null;
		return {
			names: rows.map((tr) => tr.querySelector('.sheetsmith-table-name-input')?.value ?? null),
			focusInLastName: name !== null && document.activeElement === name,
			focusOnAdd: document.activeElement?.classList.contains('sheetsmith-table-add-button') ?? false,
			lastHasTrash: last?.querySelector('.sheetsmith-table-remove-button') != null,
			lastTrash: last?.querySelector('.sheetsmith-table-remove-button')?.getAttribute('aria-label') ?? null,
			marked: component.querySelector('table')?.dataset.vaultCheck === 'before',
			total: component.querySelector('tfoot .sheetsmith-table-value')?.textContent ?? null,
		};`,
	);

/** What has focus, as its class and accessible name, for a log line. */
const focused = (ctx) =>
	ctx.evaluate("(() => { const el = document.activeElement; return el === null || el === document.body ? 'the body' : `${el.className} ${JSON.stringify(el.getAttribute('aria-label'))}`; })()");

/** Mark a component's table, so a rebuild is seen as the mark's absence. */
const mark = (ctx, label) =>
	inComponent(ctx, label, `component.querySelector('table').dataset.vaultCheck = 'before'; return true;`);

/** The note's text with `lines` inserted after the line `after`, once. */
function insertedAfter(original, after, lines) {
	const text = original.toString('utf8').split('\n');
	const at = text.indexOf(after);
	if (at === -1) throw new Error(`No line ${JSON.stringify(after)} in the note.`);
	text.splice(at + 1, 0, ...lines);
	return text.join('\n');
}

/** Read the note, and fail naming the first line that differs from `expected`. */
function expectNote(ctx, expected, what) {
	const now = noteBytes(ctx, ctx.note).toString('utf8');
	if (now === expected) {
		ctx.expect(true, true, what);
		return;
	}
	const a = expected.split('\n');
	const b = now.split('\n');
	const at = a.findIndex((line, index) => line !== b[index]);
	ctx.expect(b[at === -1 ? a.length : at], a[at === -1 ? b.length : at], `${what}, line ${at === -1 ? a.length + 1 : at + 1}`);
}

/** Press Add row, type a name into the draft, and commit it with `key`. */
async function addNamed(ctx, label, name, key) {
	await clickMatching(ctx, label, ADD);
	ctx.expect((await drawn(ctx, label)).focusInLastName, true, 'focus in the draft name after the press');
	await type(ctx, name);
	await press(ctx, key);
}

/** Wait for the sheet to draw `names` in a component, after a rebuild. */
const untilDrawn = (ctx, label, names) =>
	untilTrue(async () => {
		const now = await drawn(ctx, label);
		return !now.marked && JSON.stringify(now.names) === JSON.stringify(names);
	}, `${label} did not rebuild to draw ${JSON.stringify(names)}.`);

export const checks = [
	{
		name: 'three presses write nothing',
		async run(ctx) {
			const label = 'Attacks';
			ctx.expect((await drawn(ctx, label)).names, ['Longsword', ''], 'the rows before');
			for (let i = 0; i < 3; i++) await clickMatching(ctx, label, ADD);
			const after = await settle(ctx, ctx.note);
			ctx.expect(after.equals(ctx.original), true, 'the note is byte-identical after three presses');
			const now = await drawn(ctx, label);
			ctx.expect(now.names, ['Longsword', '', ''], 'one draft drawn, not three');
			ctx.expect(now.focusInLastName, true, "focus in the draft's name field");
			ctx.expect(await statusOf(ctx, label), 'New row', 'the status region');
			await ctx.shot(label);
		},
	},
	{
		name: 'a name and Enter write one row',
		async run(ctx) {
			const label = 'Attacks';
			await mark(ctx, label);
			await addNamed(ctx, label, 'Dagger', 'Enter');
			await waitForWrite(ctx, ctx.note, ctx.original);
			await untilDrawn(ctx, label, ['Longsword', '', 'Dagger']);
			await wait(500);
			expectNote(ctx, insertedAfter(ctx.original, EMPTY_ROW, ['| Dagger |  |  |  |  |']), 'the note holds one added line');
			await ctx.shot(label);
		},
	},
	{
		name: 'focus stays in the row through the first commit',
		async run(ctx) {
			const label = 'Attacks';
			await mark(ctx, label);
			await addNamed(ctx, label, 'Dagger', 'Tab');
			const first = await waitForWrite(ctx, ctx.note, ctx.original);
			await untilDrawn(ctx, label, ['Longsword', '', 'Dagger']);
			ctx.expect(await focusedName(ctx), 'Dagger Bonus', 'the focused control after the rebuild');
			await ctx.shot(label, 'after-tab');
			await type(ctx, '4');
			await press(ctx, 'Enter');
			await waitForWrite(ctx, ctx.note, first);
			await wait(500);
			expectNote(ctx, insertedAfter(ctx.original, EMPTY_ROW, ['| Dagger | 4 |  |  |  |']), 'the note holds one added line');
			await ctx.shot(label);
		},
	},
	{
		name: 'Escape leaves nothing',
		async run(ctx) {
			const label = 'Attacks';
			await clickMatching(ctx, label, ADD);
			await type(ctx, 'Dag');
			await press(ctx, 'Escape');
			const now = await drawn(ctx, label);
			ctx.expect(now.names, ['Longsword', ''], 'the rows after Escape');
			ctx.expect(now.focusOnAdd, true, 'focus on Add row');
			ctx.expect(await statusOf(ctx, label), 'New row discarded', 'the status region');
			await ctx.shot(label);
			ctx.expect((await settle(ctx, ctx.note)).equals(ctx.original), true, 'the note is byte-identical');
		},
	},
	{
		name: 'delete, then add again',
		async run(ctx) {
			const label = 'Attacks';
			await mark(ctx, label);
			await addNamed(ctx, label, 'Dagger', 'Enter');
			const written = await waitForWrite(ctx, ctx.note, ctx.original);
			await untilDrawn(ctx, label, ['Longsword', '', 'Dagger']);
			ctx.expect((await drawn(ctx, label)).lastTrash, 'Delete Dagger', 'the new row draws its trash icon');
			await ctx.shot(label, 'written');
			await mark(ctx, label);
			const trash = '.sheetsmith-table-remove-button[aria-label^="Delete Dagger"]';
			await clickMatching(ctx, label, trash);
			await clickMatching(ctx, label, trash);
			await waitForWrite(ctx, ctx.note, written);
			await untilDrawn(ctx, label, ['Longsword', '']);
			await wait(500);
			ctx.expect(noteBytes(ctx, ctx.note).equals(ctx.original), true, 'the note is byte-identical after the delete');
			await mark(ctx, label);
			await addNamed(ctx, label, 'Handaxe', 'Enter');
			await waitForWrite(ctx, ctx.note, ctx.original);
			await untilDrawn(ctx, label, ['Longsword', '', 'Handaxe']);
			await wait(500);
			expectNote(ctx, insertedAfter(ctx.original, EMPTY_ROW, ['| Handaxe |  |  |  |  |']), 'the note holds one added line');
			await ctx.shot(label);
		},
	},
	{
		name: 'reading writes nothing',
		async run(ctx) {
			const hash = noteHash(ctx, ctx.note);
			await ctx.close();
			await ctx.open();
			await settle(ctx, ctx.note);
			ctx.expect(noteHash(ctx, ctx.note), hash, "the note's hash after closing and reopening it");
			ctx.expect((await drawn(ctx, 'Attacks')).names, ['Longsword', ''], 'the empty second row still drawn');
			await ctx.shot('Attacks');
		},
	},
	{
		name: 'a foreign rebuild discards the draft',
		async run(ctx) {
			const label = 'Attacks';
			await mark(ctx, label);
			await clickMatching(ctx, label, ADD);
			ctx.expect((await drawn(ctx, label)).focusInLastName, true, 'focus in the draft name');
			const rope = ['', '| Item | Qty | Worn |', '| --- | --- | --- |', '| Rope | 1 |  |'];
			await ctx.evaluate(`(async () => {
				const file = app.vault.getAbstractFileByPath(${JSON.stringify(ctx.note)});
				await app.vault.process(file, (text) => text.replace(/## Gear\\n$/, ${JSON.stringify(`## Gear\n${rope.join('\n')}\n`)}));
				return true;
			})()`);
			await untilTrue(async () => !(await drawn(ctx, label)).marked, 'the sheet did not rebuild after the outside edit');
			await untilTrue(
				async () => JSON.stringify((await drawn(ctx, 'Gear')).names) === JSON.stringify(['Rope']),
				'Gear did not draw the Rope row',
			);
			ctx.expect((await drawn(ctx, label)).names, ['Longsword', ''], 'no draft after the rebuild');
			const expected = `${ctx.original.toString('utf8')}${rope.slice(1).join('\n')}\n`.replace('## Gear\n', '## Gear\n\n');
			await settle(ctx, ctx.note);
			expectNote(ctx, expected, 'the note is the backup plus the Rope table alone');
			ctx.log(`focus after the rebuild: ${JSON.stringify(await focused(ctx))}`);
			await ctx.shot(label);

			// Recorded rather than held (Pilot results): what a draft's typed but
			// uncommitted text does across a rebuild it did not cause.
			await mark(ctx, label);
			await clickMatching(ctx, label, ADD);
			await type(ctx, 'Dag');
			await ctx.evaluate(`(async () => {
				const file = app.vault.getAbstractFileByPath(${JSON.stringify(ctx.note)});
				await app.vault.process(file, (text) => text.replace('| Rope | 1 |  |', '| Rope | 2 |  |'));
				return true;
			})()`);
			await untilTrue(async () => !(await drawn(ctx, label)).marked, 'the sheet did not rebuild after the second outside edit');
			const after = await settle(ctx, ctx.note);
			const typedKept = after.toString('utf8').includes('| Dag |');
			ctx.log(`uncommitted "Dag" across a foreign rebuild: ${typedKept ? 'written as a row' : 'not written'}; rows drawn ${JSON.stringify((await drawn(ctx, label)).names)}; focus ${JSON.stringify(await focused(ctx))}`);
			ctx.expect(after.toString('utf8').includes('| Rope | 2 |  |'), true, 'the second outside edit landed');
			await ctx.shot(label, 'uncommitted');
			// No layout-file half: a newline appended to the layout file did not
			// rebuild the sheet in the build's run (Pilot results), so it could
			// not test this rule and was dropped.
		},
	},
	{
		name: 'a toggle writes, and the draft is not totalled',
		async run(ctx) {
			const label = 'Gear';
			const total = (await drawn(ctx, label)).total;
			await clickMatching(ctx, label, ADD);
			await clickMatching(ctx, label, 'td.sheetsmith-table-number input');
			await type(ctx, '3');
			ctx.expect((await drawn(ctx, label)).total, total, 'the Qty total while the draft holds an uncommitted 3');
			await ctx.shot(label, 'typing');
			await press(ctx, 'Escape');
			ctx.expect((await drawn(ctx, label)).names, [], 'no rows after Escape');
			await mark(ctx, label);
			await clickMatching(ctx, label, ADD);
			await clickMatching(ctx, label, '.sheetsmith-level-ring');
			await waitForWrite(ctx, ctx.note, ctx.original);
			await untilDrawn(ctx, label, ['']);
			await wait(500);
			const text = noteBytes(ctx, ctx.note).toString('utf8');
			const gear = text.slice(text.indexOf('## Gear')).trim().split('\n');
			ctx.log(`Gear section: ${JSON.stringify(gear)}`);
			ctx.expect(gear.length, 5, 'the Gear section is a heading, a blank, a header, a separator and one row');
			ctx.expect(gear[4], '|  |  | yes |', 'the one row: nameless, Worn set');
			ctx.expect(text.slice(0, text.indexOf('## Gear')), ctx.original.toString('utf8').slice(0, ctx.original.indexOf('## Gear')), 'everything above Gear unchanged');
			ctx.expect((await drawn(ctx, label)).lastHasTrash, true, 'the row drawn with its trash icon');
			await ctx.shot(label);
		},
	},
	{
		name: 'discard with typed text writes nothing',
		async run(ctx) {
			const label = 'Attacks';
			await clickMatching(ctx, label, ADD);
			await type(ctx, 'Dag');
			// A real press: were the control to take focus, the name field would
			// blur and commit 'Dag' before the click discarded the draft.
			await clickMatching(ctx, label, '.sheetsmith-table-remove-button[aria-label="Discard new row"]');
			const now = await drawn(ctx, label);
			ctx.expect(now.names, ['Longsword', ''], 'the rows after discard');
			ctx.expect(now.focusOnAdd, true, 'focus on Add row');
			await ctx.shot(label);
			ctx.expect((await settle(ctx, ctx.note)).equals(ctx.original), true, 'the note is byte-identical');
		},
	},
];
