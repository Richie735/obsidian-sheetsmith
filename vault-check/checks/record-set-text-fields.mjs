/*
 * Record set text fields, checked in the real app
 * (`docs/features/record-set-text-fields.md`).
 *
 * These are the by-hand items that feature's doc lists for the owner, apart
 * from its phone emulation and WebKit items, which this runner cannot reach
 * (`docs/features/vault-check.md`, Pilot results). Each check runs on a sheet
 * the runner opened in a new tab, and the fixtures are put back after each one,
 * so a check that writes cannot change what the next one reads.
 */

import {
	click,
	clickMatching,
	findPaneSizes,
	focusIn,
	focusedName,
	inComponent,
	noteBytes,
	noteHash,
	paste,
	press,
	selectAll,
	setPaneSize,
	settle,
	statusOf,
	suggestions,
	textsIn,
	type,
	valueOf,
	wait,
	waitForWrite,
} from '../drive.mjs';

/** The note every check opens, as a vault path. */
export const note = 'Characters/Records.md';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, 'Sheetsmith layouts/Record variations.sheetsmith'];

/**
 * The strip threshold for "Range and duration": `232 + 96 × (N + ⌊T/2⌋)` with
 * two fields, both text, so 232 + 96 × 3.
 */
const STRIP_AT = 520;

/** The name's floor under the strip, from the same doc: six ems at 16px. */
const NAME_FLOOR = 96;

/** How long a suggestion popup is given to open after a keystroke. */
const POPUP_MS = 600;

/**
 * The one line a commit changed: the index and both texts. Throws unless the two
 * notes have the same number of lines and differ in exactly one.
 */
function oneChangedLine(before, after) {
	const a = before.toString('utf8').split('\n');
	const b = after.toString('utf8').split('\n');
	if (a.length !== b.length) throw new Error(`the note went from ${a.length} lines to ${b.length}`);
	const changed = a.flatMap((line, index) => (line === b[index] ? [] : [index]));
	if (changed.length !== 1) throw new Error(`${changed.length} lines changed, expected exactly one`);
	return { index: changed[0], lines: b };
}

/** The nearest heading of a level above a line, as its text. */
const headingAbove = (lines, index, marks) => {
	for (let at = index; at >= 0; at--) if (lines[at].startsWith(`${marks} `)) return lines[at].slice(marks.length + 1);
	return null;
};

export const checks = [
	{
		name: 'duration commits',
		async run(ctx) {
			const label = 'Spell details headed';
			ctx.expect(await valueOf(ctx, label, 'Fireball Duration'), '', 'Fireball Duration before typing');
			await click(ctx, label, 'Fireball Duration');
			await type(ctx, '1 minute');
			await press(ctx, 'Enter');
			await waitForWrite(ctx, ctx.note, ctx.original);
			// A write lands whole, but read again after a beat so a second write
			// following the first is compared too.
			await wait(500);
			const { index, lines } = oneChangedLine(ctx.original, noteBytes(ctx, ctx.note));
			ctx.expect(lines[index], 'Duration: 1 minute', 'the changed line');
			ctx.expect(headingAbove(lines, index, '##'), label, 'the section holding it');
			ctx.expect(headingAbove(lines, index, '###'), 'Fireball', 'the record holding it');
			await ctx.shot(label);
		},
	},
	{
		name: 'link refused',
		async run(ctx) {
			const label = 'Spell details headed';
			const field = 'Shield Range';
			await click(ctx, label, field);
			await selectAll(ctx);
			await paste(ctx, '[[Self]]');
			await press(ctx, 'Enter');
			const after = await settle(ctx, ctx.note);
			ctx.expect(after.equals(ctx.original), true, 'the note is unchanged after the refused commit');
			ctx.expect(await valueOf(ctx, label, field), '[[Self]]', 'the draft kept in the field');
			const sentence =
				'Not saved. A spell\'s fields are stored in a code block and Obsidian indexes no link inside one, ' +
				'so "[[Self]]" would stop being a link. Put it in the spell\'s name or its body instead.';
			const shown = (await textsIn(ctx, label)).includes(sentence);
			ctx.expect(shown, true, 'the refusal shown word for word');
			await ctx.shot(label, 'refused');
			await press(ctx, 'Escape');
			ctx.expect(await valueOf(ctx, label, field), 'Self', 'the field after Escape');
			ctx.expect(await statusOf(ctx, label), 'Shield Range restored to Self', 'the status region after Escape');
			ctx.expect((await settle(ctx, ctx.note)).equals(ctx.original), true, 'the note is unchanged after Escape');
		},
	},
	{
		name: 'key suggests, field does not',
		async run(ctx) {
			await click(ctx, 'Homebrew features', 'Lucky Class');
			await type(ctx, 'Fi');
			await wait(POPUP_MS);
			const offered = await suggestions(ctx);
			ctx.expect(offered !== null && offered.includes('Fighter'), true, `the key's suggestions (${JSON.stringify(offered)}) hold Fighter`);
			await ctx.shot('Homebrew features', 'suggesting');
			await press(ctx, 'Escape');
			await press(ctx, 'Escape');

			await click(ctx, 'Spell details headed', 'Bless Duration');
			await type(ctx, ' or until dispelled');
			await wait(POPUP_MS);
			ctx.expect(await suggestions(ctx), null, 'the suggestion popup on a plain field');
			await press(ctx, 'Escape');
		},
	},
	{
		name: 'strip threshold',
		async run(ctx) {
			const label = 'Range and duration';
			const sizes = await findPaneSizes(ctx, label, { atLeast: STRIP_AT, atMost: STRIP_AT - 2 });
			const read = () =>
				inComponent(
					ctx,
					label,
					`const strip = component.querySelector('.sheetsmith-record-strip');
					const drawn = strip !== null && getComputedStyle(strip).display !== 'none' && strip.getBoundingClientRect().height > 0;
					const rows = [...component.querySelectorAll('.sheetsmith-record-summary')].map((row) => {
						const r = row.getBoundingClientRect();
						const name = row.querySelector('.sheetsmith-record-name').getBoundingClientRect().width;
						const inputs = [...row.querySelectorAll('.sheetsmith-record-input-text')].map((input) => {
							const i = input.getBoundingClientRect();
							return { name: input.getAttribute('aria-label'), inside: i.left >= r.left - 0.5 && i.right <= r.right + 0.5 };
						});
						return { name, inputs };
					});
					return { width: component.getBoundingClientRect().width, drawn, rows };`,
				);

			const overWidth = await setPaneSize(ctx, label, sizes.over.size);
			const over = await read();
			ctx.log(`over: list ${over.width}px at sidebar ${sizes.over.size}px (strip ${over.drawn ? 'drawn' : 'withheld'})`);
			ctx.expect(overWidth >= STRIP_AT, true, `the list at ${overWidth}px is at least ${STRIP_AT}px`);
			ctx.expect(over.drawn, true, `the strip at ${over.width}px`);
			const narrowNames = over.rows.filter((row) => row.name < NAME_FLOOR).map((row) => row.name);
			ctx.expect(narrowNames, [], `record names under ${NAME_FLOOR}px at ${over.width}px`);
			const outside = over.rows.flatMap((row) => row.inputs.filter((input) => !input.inside).map((input) => input.name));
			ctx.expect(outside, [], `text inputs outside their record row at ${over.width}px`);
			ctx.expect(over.rows.length > 0 && over.rows.every((row) => row.inputs.length === 2), true, 'every row holds its two text inputs');
			await ctx.shot(label, 'over');

			const underWidth = await setPaneSize(ctx, label, sizes.under.size);
			const under = await read();
			ctx.log(`under: list ${under.width}px at sidebar ${sizes.under.size}px (strip ${under.drawn ? 'drawn' : 'withheld'})`);
			ctx.expect(underWidth <= STRIP_AT - 2, true, `the list at ${underWidth}px is at most ${STRIP_AT - 2}px`);
			ctx.expect(under.drawn, false, `the strip at ${under.width}px`);
			await ctx.shot(label, 'under');
		},
	},
	{
		name: 'no write on reading',
		async run(ctx) {
			const hash = noteHash(ctx, ctx.note);
			const unchanged = async (after) => {
				await settle(ctx, ctx.note);
				ctx.expect(noteHash(ctx, ctx.note), hash, `the note's hash after ${after}`);
			};

			await ctx.close();
			await ctx.open();
			await unchanged('closing and reopening it');

			const toggle = (state) =>
				inComponent(
					ctx,
					'Spell details',
					`return [...component.querySelectorAll('.sheetsmith-record-group-toggle')].find((el) => el.textContent === 'Level 1')?.getAttribute('aria-expanded') ?? ${JSON.stringify(state)};`,
				);
			await clickMatching(ctx, 'Spell details', '.sheetsmith-record-group-toggle', 'Level 1');
			ctx.expect(await toggle('missing'), 'false', 'Level 1 after the first press');
			await ctx.shot('Spell details', 'collapsed');
			await clickMatching(ctx, 'Spell details', '.sheetsmith-record-group-toggle', 'Level 1');
			ctx.expect(await toggle('missing'), 'true', 'Level 1 after the second press');
			await unchanged('collapsing a group and expanding it');

			await click(ctx, 'Spell details', 'Bless Range');
			ctx.expect(await focusIn(ctx, 'Spell details'), true, 'focus in Spell details after the click');
			const focused = await focusedName(ctx);
			ctx.expect(focused, 'Bless Range', 'the focused control');
			await press(ctx, 'Tab');
			const left = await focusedName(ctx);
			ctx.expect(left !== 'Bless Range', true, `focus left Bless Range (now on ${JSON.stringify(left)})`);
			await unchanged('focusing Bless Range and tabbing out');
		},
	},
];
