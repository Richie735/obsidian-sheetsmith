/*
 * The layout editor's Modifiers report naming the modifiers character notes
 * use and the layout does not declare, checked in the real app
 * (`docs/features/undeclared-modifier-report.md`, § Vault fixture and
 * § Acceptance criteria; issue #7).
 *
 * The fixture, so a clone can rebuild it:
 *
 * - `Sheetsmith layouts/Starter 5e undeclared.sheetsmith`: the bundled
 *   `src/starters/5e.json` with only `name` changed to `Starter 5e
 *   undeclared`, tab-indented as an installed starter is. It declares *Shield of
 *   Faith*, *Studded leather*, *Ring of Protection*, *Alert* and *Bark Skin*.
 *   Every check writes the bundled bytes over it first, so the run reads the
 *   starter as built (`starter-5e-launch-review.mjs`'s `install`).
 * - `Characters/Undeclared modifiers.md`, `sheet-layout: Starter 5e
 *   undeclared`, a `## Features` section with two records: `### War Caster`
 *   whose fence reads `Modifiers: War Caster`, and `### Alert` whose fence
 *   reads `Modifiers: Alert` (declared, so never listed).
 * - `Characters/Undeclared modifiers 2.md`, the same `sheet-layout`, a
 *   `## Features` record `### Gifts` whose fence reads `Modifiers: War Caster;
 *   Bless; armour_class += 1` (two names, and a typed part that is never
 *   counted).
 * - Each note's preamble carries the walkthrough under a `###` heading.
 *
 * **The editor is opened in a split beside the runner's sheet**, so a press on
 * the sheet and a rename in the editor follow each other inside the sheet's
 * two-second save debounce without a tab switch between them. The editor leaf
 * is this file's to close, in a `finally`: the runner's sweep watches sheet
 * leaves only.
 *
 * **Two departures from the spec's walkthrough, both forced by the app.**
 * Step 3's pending edit enrols *Bark Skin*, not *Inspired*: the sheet's
 * modifier form offers only the names the layout declares, so no press on a
 * sheet can write an undeclared one. The rename then makes *Bark Skin*
 * undeclared, so its line appears only if the sheet's unsaved edit was written
 * before the notes were read, which is the flush the step is for, and a
 * stronger proof of it than a line that would appear anyway. Step 4 reads the
 * record's Modifiers tooltip and its glyph, and the glyph stays: a definition
 * added with a name and nothing else changes no value, so the button keeps
 * `zap-off` for that reason, and the tooltip says so. What this feature changes
 * is that the sheet no longer says the name is undeclared.
 *
 * **What a screen reader announces is not read here.** The node identity and
 * the content are (spec §6): the pane's own live region, beside the content
 * every redraw empties, is held from the moment the editor leaf exists, an
 * observer on the leaf records every removal and every change to the region's
 * words, and every later read must find that same node, never removed, holding
 * the new report. Whether VoiceOver speaks it is the spec's step 6, done by
 * hand.
 */

import { readFileSync } from 'node:fs';
import { clickAt, installFixture, noteBytes, OPEN_BOUND_MS, press, ROOT, selectAll, type, until, wait } from '../drive.mjs';

/** The note the runner opens, as a vault path. */
export const note = 'Characters/Undeclared modifiers.md';
const SECOND = 'Characters/Undeclared modifiers 2.md';
const LAYOUT = 'Sheetsmith layouts/Starter 5e undeclared.sheetsmith';
const LAYOUT_NAME = 'Starter 5e undeclared';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, SECOND, LAYOUT];

/** The bundled starter, and the bytes an install of it under the scratch name holds. */
const BUNDLED = JSON.parse(readFileSync(new URL('../../src/starters/5e.json', import.meta.url), 'utf8'));
const INSTALLED = `${JSON.stringify({ ...BUNDLED, name: LAYOUT_NAME }, null, '\t')}\n`;

/** The page-side handle on the editor leaf these checks open. */
const HANDLE = 'window.__sheetsmithUndeclaredCheck';
const EDITOR = `${HANDLE}.leaf.view.containerEl`;

/**
 * The Modifiers report as drawn: the block straight after the definitions list.
 * Adjacent, since the panel draws other fields' reports later in the same form.
 */
const REPORT = `${EDITOR}.querySelector('.sheetsmith-list-modifiers + .sheetsmith-field-problems')`;

/** The pane's own live region, on the view's `containerEl` (`LayoutEditorView`). */
const LIVE_SELECTOR = '.sheetsmith-editor-live';

/** The two notes' names as the report spells them, in vault path order. */
const FIRST_NAME = 'Undeclared modifiers 2';
const SECOND_NAME = 'Undeclared modifiers';

/** The report's line for `name`, used by `notes`, as `undeclaredLines` words it. */
const line = (name, notes) => {
	const one = notes.length === 1;
	return `"${name}" is not a modifier this layout declares, and ${notes.length}\u00a0character\u00a0${one ? 'note names' : 'notes name'} it in modifier cells: ${notes.join(', ')}. Add a modifier with that name, or change ${one ? 'that note' : 'those notes'} by hand.`;
};

const BLESS = line('Bless', [FIRST_NAME]);
const WAR_CASTER = line('War Caster', [FIRST_NAME, SECOND_NAME]);
const COUNT = '5 modifiers defined.';
/**
 * A line as the report draws it: its sentence under the note-side locator,
 * which a screen reader is not given, so the live region's words carry none.
 */
const shown = (sentence) => `From character notes${sentence}`;
const AT_REST = [shown(BLESS), shown(WAR_CASTER), COUNT];
/** What the scan at open says: its two new lines, not the count line first paint drew. */
const LANDED = `${BLESS} ${WAR_CASTER}`;

/** The War Caster record's fence line once step 3's sheet edit has enrolled Bark Skin. */
const ENROLLED = 'Modifiers: War Caster; Bark Skin';

/** The sheet's own sentence for an undeclared name, which step 4 sees go. */
const SHEET_UNKNOWN = '"War Caster" is not a modifier this layout declares.';

/** What the sheet says of War Caster once it is declared with a name and nothing else. */
const SHEET_NO_AMOUNT = ' — bonus\nNot applied: the modifier "War Caster" has no amount.';

/**
 * The words the pane says for the rows `lines` that are new since it last
 * spoke, which hold no locator (spec §6): new rows only, or the count line where
 * the report only lost rows.
 */
const spoken = (lines) => lines.join(' ');

/** Write the bundled starter over the scratch layout, and reopen the sheet on it (`drive.mjs`). */
const install = (ctx) => installFixture(ctx, LAYOUT, INSTALLED);

/**
 * Open the layout in the layout editor, in a split beside the runner's sheet,
 * and wait for its tree. **Before the open, an observer goes on the new leaf**,
 * holding the pane's live region the first time it appears and recording every
 * change to its words and every removal of it, so the check can tell what the
 * region said and whether it ever left the document.
 */
async function openEditorBeside(ctx) {
	const opened = await ctx.evaluate(`(async () => {
		const file = app.vault.getFileByPath(${JSON.stringify(LAYOUT)});
		const sheet = app.workspace.getLeavesOfType('sheetsmith-sheet').find((leaf) => leaf.view.containerEl === ${ROOT});
		if (file === null || sheet === undefined) return false;
		const leaf = app.workspace.createLeafBySplit(sheet, 'vertical');
		const seen = { live: null, regions: 0, said: [], removed: 0 };
		const observer = new MutationObserver((records) => {
			for (const record of records) {
				for (const node of record.removedNodes) {
					if (seen.live !== null && (node === seen.live || node.contains(seen.live))) seen.removed += 1;
				}
			}
			const live = leaf.containerEl.querySelector(${JSON.stringify(LIVE_SELECTOR)});
			if (live !== null && live !== seen.live) {
				seen.live = live;
				seen.regions += 1;
			}
			const words = seen.live?.textContent ?? '';
			if (seen.live !== null && words !== (seen.said.at(-1) ?? '')) seen.said.push(words);
		});
		observer.observe(leaf.containerEl, { childList: true, subtree: true, characterData: true });
		${HANDLE} = { leaf, seen, observer };
		await leaf.openFile(file);
		return true;
	})()`);
	if (!opened) throw new Error(`${LAYOUT} or the runner's sheet is missing.`);
	await until(
		() =>
			ctx.evaluate(`(() => {
				const view = ${HANDLE}.leaf.view;
				if (view.getViewType() !== 'sheetsmith-layout-editor' || view.file?.path !== ${JSON.stringify(LAYOUT)}) return null;
				return view.containerEl.querySelector('.sheetsmith-tree-name') !== null;
			})()`),
		OPEN_BOUND_MS,
		`${LAYOUT} did not open in the layout editor.`,
	);
}

/** Close the editor leaf, and stop the observer. */
const closeEditorBeside = (ctx) =>
	ctx.evaluate(`(() => {
		const handle = ${HANDLE};
		if (handle === undefined) return true;
		handle.observer.disconnect();
		handle.leaf.detach();
		delete ${HANDLE};
		return true;
	})()`);

/**
 * The report's lines now, the live region's words, every non-empty set of
 * words it has held, and whether it is still the one node the observer first
 * held, connected and never removed.
 */
const report = (ctx) =>
	ctx.evaluate(`(() => {
		const drawn = ${REPORT};
		if (drawn === null) return null;
		const seen = ${HANDLE}.seen;
		const live = ${HANDLE}.leaf.containerEl.querySelector(${JSON.stringify(LIVE_SELECTOR)});
		return {
			lines: [...drawn.children].map((child) => child.textContent),
			live: live?.textContent ?? null,
			said: seen.said.filter((words) => words !== ''),
			kept: live !== null && live === seen.live && live.isConnected && seen.regions === 1 && seen.removed === 0,
			polite: live?.getAttribute('aria-live') ?? null,
		};
	})()`);

/**
 * Wait until the report draws `lines` and the live region holds `said`, and
 * return what was read.
 */
async function untilSaid(ctx, lines, said, what) {
	let last = null;
	try {
		return await until(
			async () => {
				last = await report(ctx);
				return JSON.stringify(last?.lines) === JSON.stringify(lines) && last?.live === said ? last : null;
			},
			OPEN_BOUND_MS,
			'',
		);
	} catch {
		throw new Error(`${what}: the report read ${JSON.stringify(last?.lines ?? null)} and the live region ${JSON.stringify(last?.live ?? null)}, expected ${JSON.stringify(lines)} and ${JSON.stringify(said)}`);
	}
}

/** The name field of the definition named `name`, as an expression. */
const nameField = (name) =>
	`[...${EDITOR}.querySelectorAll('.sheetsmith-list-modifiers input[aria-label="Modifier name"]')].find((input) => input.value === ${JSON.stringify(name)})`;

/**
 * Rename a definition with real presses: click its name, select it, type, and
 * Tab out. Not Enter: the name commits on the input's `change`, which a CDP
 * Enter carrying no text does not raise.
 */
async function rename(ctx, from, to) {
	await clickAt(ctx, nameField(from), `the "${from}" definition's name`);
	await selectAll(ctx);
	await type(ctx, to);
	await press(ctx, 'Tab');
}

/** Run **Undo layout edit** with the editor's leaf active. */
async function undo(ctx) {
	await ctx.evaluate(`app.workspace.setActiveLeaf(${HANDLE}.leaf, { focus: true })`);
	await ctx.command('command', { id: 'sheetsmith:layout-editor-undo' });
}

/** The War Caster record's Modifiers button on the runner's sheet, as an expression. */
const WAR_CASTER_BUTTON = `[...${ROOT}.querySelectorAll('.sheetsmith-record-modifier')].find((button) => (button.getAttribute('aria-label') ?? '').startsWith('War Caster'))`;

/** What that button says, and which glyph it draws. */
const warCasterButton = (ctx) =>
	ctx.evaluate(`(() => {
		const button = ${WAR_CASTER_BUTTON};
		if (!button) return null;
		const svg = button.querySelector('.sheetsmith-record-modifier-glyph svg');
		return {
			title: button.getAttribute('title') ?? '',
			glyph: [...(svg?.classList ?? [])].find((name) => name.startsWith('lucide-') && name !== 'lucide') ?? null,
		};
	})()`);

/** Open the editor and wait for the scan at open to land, with the region at rest. */
async function openAtRest(ctx) {
	await install(ctx);
	await openEditorBeside(ctx);
	return untilSaid(ctx, AT_REST, LANDED, 'once the scan at open lands');
}

export const checks = [
	{
		name: 'the scan at open names both notes, said once in the pane\'s live region',
		async run(ctx) {
			try {
				await install(ctx);
				const layoutBefore = noteBytes(ctx, LAYOUT).toString('utf8');
				await openEditorBeside(ctx);
				const landed = await untilSaid(ctx, AT_REST, LANDED, 'once the scan at open lands');
				ctx.log(`report once the scan landed: ${JSON.stringify(landed.lines)}`);
				ctx.log(`live region said: ${JSON.stringify(landed.said)}`);
				ctx.expect(landed.polite, 'polite', "the pane's live region is polite");
				ctx.expect(landed.said, [LANDED], 'everything the live region said from the open to the scan landing');
				ctx.expect(landed.kept, true, 'the live region is the one node, never removed');
				await wait(1500);
				ctx.expect(noteBytes(ctx, LAYOUT).toString('utf8') === layoutBefore, true, 'the layout file unchanged by the open alone');
			} finally {
				await closeEditorBeside(ctx);
			}
		},
	},
	{
		name: 'a rename names the notes still holding the old name, and the rescan flushes the sheet first',
		async run(ctx) {
			try {
				await openAtRest(ctx);

				// Step 2: the rename's line comes from the cached result; undo takes it away.
				await rename(ctx, 'Alert', 'Alertness');
				const alert = line('Alert', [SECOND_NAME]);
				const renamed = await untilSaid(ctx, [shown(alert), shown(BLESS), shown(WAR_CASTER), COUNT], spoken([alert]), 'after renaming Alert to Alertness');
				ctx.expect(renamed.kept, true, 'the live region after the rename is the one node, never removed');
				await undo(ctx);
				const undone = await untilSaid(ctx, AT_REST, COUNT, 'after undoing the Alert rename');
				ctx.expect(undone.kept, true, 'the live region after the undo is the one node, never removed');

				// Step 3: a pending sheet edit enrols Bark Skin, then the rename makes it undeclared.
				await clickAt(ctx, WAR_CASTER_BUTTON, "the War Caster record's Modifiers button");
				await until(() => ctx.evaluate("document.querySelector('.sheetsmith-panel-add') !== null"), OPEN_BOUND_MS, "The War Caster record's modifier form did not open.");
				await clickAt(ctx, "document.querySelector('.sheetsmith-panel-add')", 'Add a modifier');
				const chose = await ctx.evaluate(`(() => {
					const select = document.querySelector('[data-sheetsmith-panel-field="modifier"]');
					if (!select || ![...select.options].some((option) => option.value === 'Bark Skin')) return false;
					select.focus();
					select.value = 'Bark Skin';
					select.dispatchEvent(new Event('change', { bubbles: true }));
					return true;
				})()`);
				if (!chose) throw new Error("The modifier form's Modifier picker offered no Bark Skin.");
				await clickAt(ctx, "document.querySelector('.sheetsmith-panel-confirm')", 'Use this modifier');
				const committed = Date.now();
				await press(ctx, 'Escape');
				await clickAt(ctx, nameField('Bark Skin'), 'the "Bark Skin" definition\'s name');
				await selectAll(ctx);
				await type(ctx, 'Barkskin');
				// The flush is only proven where the sheet had not saved yet.
				const onDisk = noteBytes(ctx, note).toString('utf8');
				const elapsed = Date.now() - committed;
				ctx.log(`rename committed ${elapsed}ms after the sheet's edit`);
				// The record's line, not the name: the preamble names Bark Skin too.
				if (onDisk.includes(ENROLLED)) {
					throw new Error(`The sheet saved its edit before the rename (${elapsed}ms), so the flush is unproven. Run again.`);
				}
				await press(ctx, 'Tab');
				const barkSkin = line('Bark Skin', [SECOND_NAME]);
				const flushed = await untilSaid(ctx, [shown(barkSkin), shown(BLESS), shown(WAR_CASTER), COUNT], spoken([barkSkin]), 'after renaming Bark Skin with the sheet\'s edit unsaved');
				ctx.expect(flushed.kept, true, 'the live region after the rescan is the one node, never removed');
				ctx.expect(noteBytes(ctx, note).toString('utf8').includes(ENROLLED), true, "the sheet's edit on disk after the flush");
				await undo(ctx);
				const back = await untilSaid(ctx, AT_REST, COUNT, 'after undoing the Bark Skin rename');
				ctx.expect(back.kept, true, 'the live region after the second undo is the one node, never removed');
				ctx.log(`live region said, in order: ${JSON.stringify(back.said.map((words) => words.slice(0, 12)))}`);
			} finally {
				await closeEditorBeside(ctx);
			}
		},
	},
	{
		name: 'declaring the name takes its line away and the sheet stops calling it undeclared',
		async run(ctx) {
			try {
				await openAtRest(ctx);
				const before = await warCasterButton(ctx);
				ctx.log(`War Caster's Modifiers button before: glyph ${before?.glyph}, title ${JSON.stringify(before?.title)}`);
				ctx.expect(before?.title.includes(SHEET_UNKNOWN), true, "the sheet's tooltip names War Caster undeclared before");
				await clickAt(ctx, `[...${EDITOR}.querySelectorAll('.sheetsmith-list-modifiers .sheetsmith-entry-footer button')].find((button) => button.textContent === 'Add modifier')`, 'Add modifier');
				await until(() => ctx.evaluate(`${nameField('New modifier')} === document.activeElement`), OPEN_BOUND_MS, 'Add modifier did not focus the new name.');
				await selectAll(ctx);
				await type(ctx, 'War Caster');
				await press(ctx, 'Tab');
				const declared = await until(
					async () => {
						const now = await report(ctx);
						return now !== null && !now.lines.includes(shown(WAR_CASTER)) && now.lines.includes(shown(BLESS)) ? now : null;
					},
					OPEN_BOUND_MS,
					'The War Caster line did not go once War Caster was declared.',
				);
				ctx.log(`report after declaring War Caster: ${JSON.stringify(declared.lines)}`);
				ctx.expect(declared.lines.at(-1), '6 modifiers defined.', 'the count line after declaring War Caster');
				ctx.expect(declared.lines.some((text) => text.startsWith(shown('"War Caster" is not a modifier'))), false, 'a War Caster undeclared line after declaring it');
				// Only the new rows: the definition's own two problems, which the
				// name brought. The count line already read 6 once **Add modifier**
				// drew the definition, and Bless's line was there all along.
				ctx.log(`live region said: ${JSON.stringify(declared.live)}`);
				ctx.expect(
					declared.live,
					declared.lines.slice(0, 2).map((text) => text.replace(/^War Caster"/, 'War Caster "')).join(' '),
					"the live region after naming the definition: its two new problem rows alone",
				);
				ctx.expect(declared.said.some((words) => words.endsWith('6 modifiers defined.')), true, 'the new count said when Add modifier drew the definition');
				ctx.expect(declared.kept, true, 'the live region after declaring is the one node, never removed');
				const after = await until(
					async () => {
						const now = await warCasterButton(ctx);
						return now !== null && !now.title.includes(SHEET_UNKNOWN) ? now : null;
					},
					OPEN_BOUND_MS,
					"The sheet's War Caster tooltip still calls it undeclared.",
				);
				ctx.log(`War Caster's Modifiers button after: glyph ${after.glyph}, title ${JSON.stringify(after.title)}`);
				ctx.expect(after.title, SHEET_NO_AMOUNT, "the sheet's War Caster tooltip once declared with a name alone");
				ctx.expect(after.glyph, 'lucide-zap-off', "the sheet's War Caster glyph, since the definition changes no value");
			} finally {
				await closeEditorBeside(ctx);
			}
		},
	},
];
