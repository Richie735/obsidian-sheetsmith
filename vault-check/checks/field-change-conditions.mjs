/*
 * A field that modifiers read, renamed, undone and removed in the real app
 * (`docs/features/field-change-conditions.md`, § The vault fixture and
 * § Acceptance criteria).
 *
 * The fixture is `../field-change-conditions-fixture.mjs`, whose own command
 * writes it into the throwaway vault. Every check writes it afresh first, so
 * the files are as built whatever somebody has since tried on them.
 *
 * **The editor is opened in a split beside the runner's sheet**, since each step
 * changes a layout and reads what the open sheet makes of it. The leaf is these
 * checks' to close, in a `finally`.
 *
 * **What every sentence says is `src/field-rename-notice.test.ts`'s**, and what
 * a rename leaves in a note is `src/formula/field-rename.test.ts`'s. Held here
 * is what only the app has: the two panes, the notices, the presses, and the
 * bytes on the disk.
 */

import {
	choose,
	clickAt,
	closeEditor,
	EDITOR_ROOT,
	editorCommand,
	installFixture,
	noteBytes,
	OPEN_BOUND_MS,
	openEditor,
	press,
	ROOT,
	selectAll,
	settle,
	tapAt,
	type,
	until,
	WRITE_BOUND_MS,
	wait,
} from '../drive.mjs';
import { fixtureFiles, LAYOUT, NOTE, SECOND } from '../field-change-conditions-fixture.mjs';

/** The note the runner opens, as a vault path. */
export const note = NOTE;

/** The vault files these checks may change, as vault paths. */
export const fixtures = [NOTE, SECOND, LAYOUT];

const BUILT = fixtureFiles();
const MARK = `${ROOT}.querySelector('[aria-label="1 modifier cannot apply"]')`;
const POPOVER = `document.querySelector('.sheetsmith-popover')`;
const UNDO = `[...document.querySelectorAll('.notice .sheetsmith-notice-action')].find((el) => el.textContent === 'Undo')`;

/** The key's own input, by where the field sits in the list, since its token does not move with a rename. */
const keyInput = (at) => `${EDITOR_ROOT}.querySelector('[data-sheetsmith-focus="spells-col-${at}-key"]')`;
const LEVEL = 0;
const ACTIVE = 3;

const text = (ctx, path) => noteBytes(ctx, path).toString('utf8');

/** One record of a note: its heading's line to the next heading. */
const recordIn = (held, name) => held.split(/^(?=### )/m).find((part) => part.startsWith(`### ${name}\n`)) ?? null;

/** Write the fixture as built, reopen the sheet on it, and open the editor on Spells beside it. */
async function begin(ctx) {
	// An earlier check's notice stays for 12 seconds, and would answer for this one's.
	await ctx.evaluate(`(() => { document.querySelectorAll('.notice').forEach((el) => el.remove()); return true; })()`);
	for (const path of [LAYOUT, SECOND, NOTE]) await installFixture(ctx, path, BUILT[path]);
	await armorIs(ctx, '+13', 'as built');
	await openEditor(ctx, LAYOUT, { beside: true });
	await choose(ctx, 'Spells');
}

/** Wait until the sheet's Armor class card reads `value`, with a mark or with none. */
async function armorIs(ctx, value, when, marks = null) {
	let last = null;
	try {
		await until(
			async () => {
				last = await ctx.evaluate(`({
					value: ${ROOT}.querySelector('[data-sheetsmith-published="armor_class"]')?.textContent ?? null,
					marks: [...${ROOT}.querySelectorAll('[aria-label*="cannot apply"]')].map((el) => el.getAttribute('aria-label')),
				})`);
				return last.value === value && (marks === null || JSON.stringify(last.marks) === JSON.stringify(marks)) ? last : null;
			},
			OPEN_BOUND_MS,
			'',
		);
	} catch {
		throw new Error(`${when}: Armor class was drawn as ${JSON.stringify(last)}, expected ${value}${marks === null ? '' : ` with the marks ${JSON.stringify(marks)}`}.`);
	}
}

/** Type a new key for the field at `at`, and Tab out, which is what commits it. */
async function rename(ctx, at, to) {
	await clickAt(ctx, keyInput(at), `the key of field ${at + 1}`);
	await selectAll(ctx);
	await type(ctx, to);
	await press(ctx, 'Tab');
}

/** Wait for a notice starting with `start`, and return what it says. */
const noticed = (ctx, start) =>
	until(
		() => ctx.evaluate(`[...document.querySelectorAll('.notice')].map((el) => el.textContent.replaceAll('\\u00a0', ' ')).find((said) => said.startsWith(${JSON.stringify(start)})) ?? null`),
		OPEN_BOUND_MS,
		`No notice starting ${JSON.stringify(start)} was shown.`,
	);

/** Wait until a file on the disk passes `holds`, and return its text. */
async function untilHeld(ctx, path, holds, what) {
	return until(
		() => {
			const held = text(ctx, path);
			return held !== '' && holds(held) ? held : null;
		},
		WRITE_BOUND_MS,
		() => `${path} never came to hold ${what}. It holds:\n${text(ctx, path)}`,
	);
}

/** Rename Active to Raised and wait for both notes to be rewritten. */
async function renameSwitch(ctx) {
	await rename(ctx, ACTIVE, 'Raised');
	const said = await noticed(ctx, 'Renamed "Active" to "Raised"');
	await untilHeld(ctx, NOTE, (held) => recordIn(held, 'Lantern ward')?.includes('Raised: yes') === true, 'Raised in Lantern ward');
	await untilHeld(ctx, SECOND, (held) => held.includes('Raised:  no '), 'Raised, in its own spacing');
	return said;
}

/** Turn a record's Raised switch on, by a press on its ring. */
async function turnOn(ctx, name) {
	const ring = `${ROOT}.querySelector('[aria-label="${name} Raised"]')`;
	await clickAt(ctx, ring, `${name}'s Raised switch`);
	await until(() => ctx.evaluate(`${ring}?.getAttribute('aria-pressed') === 'true'`), OPEN_BOUND_MS, `${name}'s Raised switch did not turn on.`);
}

/** Run each check over a fresh fixture, and close the editor after it whatever happened. */
const beside = (run) => async (ctx) => {
	try {
		await begin(ctx);
		await run(ctx);
	} finally {
		await closeEditor(ctx);
	}
};

export const checks = [
	{
		name: 'a rename reaches both notes, and the notice\'s Undo puts every byte back',
		run: beside(async (ctx) => {
			const said = await renameSwitch(ctx);
			ctx.log(`notice: ${said}`);
			ctx.expect(said.includes('in 2 character notes'), true, 'the notice counts two notes');
			ctx.expect(said.includes('Haste in Mira of the lanterns'), true, 'the notice names the modifier it left alone');
			await armorIs(ctx, '+13', 'after the rename', ['2 modifiers cannot apply']);
			await clickAt(ctx, UNDO, 'Undo in the notice');
			await untilHeld(ctx, NOTE, (held) => held === BUILT[NOTE], 'its first bytes');
			await untilHeld(ctx, SECOND, (held) => held === BUILT[SECOND], 'its first bytes');
			await armorIs(ctx, '+13', 'after Undo', []);
			await settle(ctx, NOTE);
			for (const path of fixtures) ctx.expect(text(ctx, path) === BUILT[path], true, `${path} still holds its first bytes once nothing more is written`);
		}),
	},
	{
		name: 'an undo in the editor keeps what the sheet changed since the rename',
		run: beside(async (ctx) => {
			await renameSwitch(ctx);
			await turnOn(ctx, 'Blink');
			await armorIs(ctx, '+15', 'with Blink on');
			await clickAt(ctx, `[...${ROOT}.querySelectorAll('.sheetsmith-record-add')].find((el) => el.textContent === 'Add spell')`, 'Add spell');
			await until(() => ctx.evaluate(`document.activeElement?.getAttribute('aria-label') === 'Spell'`), OPEN_BOUND_MS, 'Add spell did not put the caret in the new name.');
			await selectAll(ctx);
			await type(ctx, 'Ember lash');
			await press(ctx, 'Enter');
			await turnOn(ctx, 'Ember lash');

			await editorCommand(ctx, 'sheetsmith:layout-editor-undo');
			ctx.log(`notice: ${await noticed(ctx, 'Undone.')}`);
			const held = await untilHeld(
				ctx,
				NOTE,
				(now) => ['Blink', 'Ember lash'].every((name) => recordIn(now, name)?.includes('Active: yes') === true),
				'Active: yes in Blink and in Ember lash',
			);
			ctx.expect(recordIn(held, 'Blink').includes('Raised'), false, 'Blink holds no Raised');
			ctx.expect(recordIn(held, 'Ember lash').includes('Raised'), false, 'Ember lash holds no Raised');
			ctx.expect(recordIn(held, 'Shield').trimEnd(), recordIn(BUILT[NOTE], 'Shield').trimEnd(), 'Shield holds both its lines still');
			await armorIs(ctx, '+15', 'after Undo', []);
			for (const name of ['Blink', 'Ember lash']) {
				ctx.expect(await ctx.evaluate(`${ROOT}.querySelector('[aria-label="${name} Active"]')?.getAttribute('aria-pressed') ?? null`), 'true', `${name} is still on`);
			}
			ctx.expect(text(ctx, SECOND) === BUILT[SECOND], true, 'the second character holds its first bytes');
		}),
	},
	{
		name: 'renaming the field Spells is grouped by keeps it grouped',
		run: beside(async (ctx) => {
			const groups = () => ctx.evaluate(`[...${ROOT}.querySelectorAll('.sheetsmith-record-group')].map((group) => [group.querySelector('.sheetsmith-record-group-name')?.textContent ?? null, group.querySelectorAll('.sheetsmith-record').length])`);
			const before = await groups();
			ctx.expect(before.length > 0, true, 'Spells is drawn in groups');
			await rename(ctx, LEVEL, 'Rank');
			await untilHeld(ctx, LAYOUT, (held) => JSON.parse(held).components.find(({ id }) => id === 'spells').groupBy === 'Rank', 'Rank as what Spells is grouped by');
			await until(() => ctx.evaluate(`${ROOT}.querySelector('[aria-label^="Blink Rank"]') !== null`), OPEN_BOUND_MS, 'The sheet did not redraw with Rank.');
			ctx.expect(await groups(), before, 'the same groups, with the same records');
		}),
	},
	{
		name: 'removing a field a modifier reads names the note and marks the value, opened by mouse, key and touch',
		run: beside(async (ctx) => {
			await clickAt(ctx, `${EDITOR_ROOT}.querySelector('[data-sheetsmith-focus="spells-col-Charged-remove"]')`, 'Remove Charged');
			const said = await noticed(ctx, 'The field "Charged" was removed');
			ctx.log(`notice: ${said}`);
			ctx.expect(said.includes('Mira of the lanterns'), true, 'the notice names the character');
			ctx.expect(said.includes('Bran of the lanterns'), false, 'the notice leaves out the character no modifier of whose reads it');
			// 12 here and 14 where a hand goes on from the second step, which left Blink on.
			await armorIs(ctx, '+12', 'after the removal', ['1 modifier cannot apply']);
			ctx.expect(text(ctx, NOTE) === BUILT[NOTE], true, 'the removal wrote nothing in the note');
			ctx.log(`shot: ${await ctx.shotOf(`${ROOT}.querySelector('[data-sheetsmith-component="armor_class"]')`, 'mark')}`);

			// Obsidian draws nothing for a glyph its own Lucide does not have.
			ctx.expect(await ctx.evaluate(`${MARK}.querySelector('svg path') !== null`), true, 'the mark draws its glyph');

			const opens = async (how) => {
				const words = await until(() => ctx.evaluate(`${POPOVER}?.textContent ?? null`), OPEN_BOUND_MS, `The mark did not open by ${how}.`);
				ctx.expect(words.includes('its condition reads "Charged", and nothing on this sheet is called that'), true, `opened by ${how}, the mark says why`);
				await press(ctx, 'Escape');
				await until(() => ctx.evaluate(`${POPOVER} === null`), OPEN_BOUND_MS, `Esc did not close what ${how} opened.`);
			};
			await clickAt(ctx, MARK, 'the mark');
			await opens('mouse');
			await ctx.evaluate(`(() => { ${MARK}.focus(); return true; })()`);
			await press(ctx, 'Enter', { text: '\r' });
			await opens('Enter');
			await ctx.send('Emulation.setTouchEmulationEnabled', { enabled: true });
			try {
				await wait(300);
				await tapAt(ctx, MARK, 'the mark');
				await opens('touch');
			} finally {
				await ctx.send('Emulation.setTouchEmulationEnabled', { enabled: false });
			}
		}),
	},
];
