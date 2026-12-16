/*
 * The **Start a reset trigger** command, checked in the real app
 * (`docs/features/reset-triggers-command.md`, § Acceptance criteria, Vault
 * check).
 *
 * The fixture is `placed-trigger-buttons`'s, unchanged, and its recipe is in
 * `checks/placed-trigger-buttons.mjs` so a clone builds it once:
 * `Sheetsmith layouts/Trigger buttons variations.sheetsmith`, declaring *Long
 * rest, Clear stress, Downtime, Unbound*, and `Characters/Ilse.md` on it, Hit
 * points `current: 4` of 10. *Unbound* is declared and nothing binds to it.
 *
 * **Every press is a real one**: the palette opens on Mod+P, its query is
 * typed, Enter runs the command, a chooser row is clicked, and so are **Apply**
 * and **Undo** (`drive.mjs` `clickAt`, `press`, `type`). The sidebar leaf is
 * opened through the app's API in the page, since no reader gesture docks a
 * sheet there in one step, and it is detached at the end with the right
 * sidebar put back as it was. Nothing here writes the app's own settings.
 *
 * The shared steps (`confirmation`, `apply`, `stored`, the modal, **Apply**,
 * **Undo** and the four names) are `trigger-drive.mjs`'s, the same copy
 * the header menu's check presses with.
 */

import { clickAt, OPEN_BOUND_MS, press, settle, type, until, wait } from '../drive.mjs';
import { sha256 } from '../vault-guard.mjs';
import { apply, confirmation, MODAL, REASON, stored, TRIGGERS, undo } from '../trigger-drive.mjs';

/** The note the runner opens, as a vault path. */
export const note = 'Characters/Ilse.md';
const LAYOUT = 'Sheetsmith layouts/Trigger buttons variations.sheetsmith';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, LAYOUT];

/** The runner's own sheet leaf (`drive.mjs`). */
const SHEET = 'window.__sheetsmithVaultCheck.leaf';
/** Where a check keeps a leaf it opened itself, and the right sidebar's state before it. */
const HANDLE = 'window.__sheetsmithCommandCheck';

/** The command's name as the palette lists it: the plugin's name, then `TEXT.startResetTrigger`. */
const COMMAND = 'Start a reset trigger';
const PALETTE_ENTRY = `Sheetsmith: ${COMMAND}`;

/** The open prompt whose input carries `placeholder`, or any open prompt where none is given. */
const promptWith = (placeholder = null) =>
	`[...document.querySelectorAll('.prompt')].find((prompt) => ${
		placeholder === null ? 'true' : `prompt.querySelector('.prompt-input')?.getAttribute('placeholder') === ${JSON.stringify(placeholder)}`
	})`;
/** The chooser the command opens, by its placeholder (`view/trigger-chooser.ts`). */
const CHOOSER = promptWith('Choose a reset trigger');
/** A chooser row, by the trigger name its title holds. */
const rowOf = (name) =>
	`[...(${CHOOSER}?.querySelectorAll('.suggestion-item') ?? [])].find((item) => item.querySelector('.suggestion-title')?.textContent === ${JSON.stringify(name)})`;

/** The command palette's visible entries, once it has listed some for the query typed. */
const paletteEntries = (ctx) =>
	ctx.evaluate(`[...(${promptWith()}?.querySelectorAll('.suggestion-item') ?? [])].map((item) => ${entryName('item')})`);

/**
 * A palette row's command name as the app shows it, from the element `item`
 * names. 1.15.1's palette splits `name` at its first ": " into
 * `.suggestion-title > span.suggestion-prefix` and a plain span after it, with
 * no separator in the DOM, so `textContent` reads "SheetsmithStart a reset
 * trigger". This joins the two spans back with ": ", which is what the app
 * draws, and leaves out the hotkeys in `.suggestion-aux`.
 */
const entryName = (item) => `(() => {
	const title = ${item}.querySelector('.suggestion-title');
	if (!title) return ${item}.textContent.trim();
	const [first, rest] = title.children;
	return first?.classList.contains('suggestion-prefix') && rest ? first.textContent + ': ' + rest.textContent : title.textContent;
})()`;

/**
 * Open the command palette with Mod+P and type the command's name, all real.
 * Resolves with the entries it then lists.
 */
async function paletteFor(ctx) {
	await press(ctx, 'p', { mod: true });
	await until(
		() => ctx.evaluate(`document.activeElement === ${promptWith()}?.querySelector('.prompt-input')`),
		OPEN_BOUND_MS,
		'Mod+P opened no command palette. Is it bound to another key in Settings → Hotkeys?',
	);
	await type(ctx, COMMAND);
	await wait(300);
	return paletteEntries(ctx);
}

/** Close whatever prompt is open, by Escape as a reader would, and wait for it to go. */
async function closePrompt(ctx) {
	if (await ctx.evaluate(`${promptWith()} === undefined`)) return;
	await press(ctx, 'Escape');
	await until(() => ctx.evaluate(`${promptWith()} === undefined`), OPEN_BOUND_MS, 'Escape did not close the prompt.');
}

/**
 * From the palette, run the command and wait for its chooser: Mod+P, the name
 * typed, and Enter on the entry the palette selected, which must be this one.
 * Resolves with the chooser's rows as `{ title, note }`.
 */
async function openChooser(ctx) {
	const entries = await paletteFor(ctx);
	const selected = await ctx.evaluate(`(() => {
		const item = ${promptWith()}?.querySelector('.suggestion-item.is-selected');
		return item ? ${entryName('item')} : null;
	})()`);
	if (selected !== PALETTE_ENTRY) {
		throw new Error(`The palette selected ${JSON.stringify(selected)} for "${COMMAND}", among ${JSON.stringify(entries)}.`);
	}
	await press(ctx, 'Enter');
	await until(() => ctx.evaluate(`${CHOOSER} !== undefined`), OPEN_BOUND_MS, 'Running the command opened no chooser.');
	await wait(200);
	return ctx.evaluate(`[...${CHOOSER}.querySelectorAll('.suggestion-item')].map((item) => ({
		title: item.querySelector('.suggestion-title')?.textContent ?? null,
		note: item.querySelector('.suggestion-note')?.textContent ?? null,
	}))`);
}

/** Choose `name` from the open chooser with a real click, and wait for it to close. */
async function chooseRow(ctx, name) {
	await clickAt(ctx, rowOf(name), `the chooser's ${name}`);
	await until(() => ctx.evaluate(`${CHOOSER} === undefined`), OPEN_BOUND_MS, `Choosing ${name} did not close the chooser.`);
}

/**
 * Long rest through the chooser, from whichever sheet is active: it asks naming
 * Hit points, **Apply** fills it to 10, **Undo** puts back 4.
 */
async function longRest(ctx, where) {
	const rows = await openChooser(ctx);
	ctx.expect(rows.map((row) => row.title), TRIGGERS, `${where}: the chooser lists the four triggers, in the layout’s order`);
	ctx.expect(rows.find((row) => row.title === 'Unbound')?.note ?? null, REASON, `${where}: the reason under Unbound`);
	ctx.expect(rows.filter((row) => row.title !== 'Unbound').map((row) => row.note), [null, null, null], `${where}: no reason under a bound trigger`);
	ctx.log(`${where} chooser: ${await ctx.shotOf(CHOOSER, `chooser-${where}`)}`);
	await chooseRow(ctx, 'Long rest');
	const asked = await confirmation(ctx);
	ctx.expect(asked.includes('Hit points'), true, `${where}: the confirmation lists Hit points (${asked})`);
	await apply(ctx);
	ctx.expect(stored(ctx, 'Hit points', 'current'), '10', `${where}: Hit points reads 10`);
	await undo(ctx);
	ctx.expect(stored(ctx, 'Hit points', 'current'), '4', `${where}: Hit points reads 4 again`);
}

/** Detach the leaf a step opened, if one is held. */
const closeOwn = (ctx) => ctx.evaluate(`${HANDLE}?.leaf?.detach(); delete ${HANDLE};`);

export const checks = [
	{
		name: 'main area: the palette runs the command, and Long rest asks, applies and undoes',
		async run(ctx) {
			await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
			try {
				await longRest(ctx, 'main');
			} finally {
				await closePrompt(ctx);
			}
		},
	},
	{
		name: 'docked in the right sidebar, where no header is drawn: the same command, the same press',
		async run(ctx) {
			const leaf = `${HANDLE}.leaf`;
			await ctx.evaluate(`(async () => {
				const collapsed = app.workspace.rightSplit.collapsed;
				const leaf = app.workspace.getRightLeaf(false);
				${HANDLE} = { leaf, collapsed };
				await leaf.setViewState({ type: 'sheetsmith-sheet', state: { file: ${JSON.stringify(note)} } });
				await app.workspace.revealLeaf(leaf);
			})()`);
			try {
				await until(
					() => ctx.evaluate(`${leaf}.view.getViewType() === 'sheetsmith-sheet' && ${leaf}.view.containerEl.querySelectorAll('.sheetsmith-cell').length > 0`),
					OPEN_BOUND_MS,
					'Ilse did not open as a sheet in the right sidebar.',
				);
				await wait(300);
				const header = await ctx.evaluate(`(() => {
					const header = ${leaf}.view.containerEl.querySelector('.view-header');
					return header === null ? 'absent' : getComputedStyle(header).display;
				})()`);
				ctx.expect(header === 'none' || header === 'absent', true, `the sidebar leaf's header is not drawn (${header}), so the header action cannot be reached there`);
				// A real click in the sheet's content, on a component's label, which
				// is text and changes nothing: the app makes a leaf active on its
				// own pointerdown, whatever split it sits in.
				const label = `[...${leaf}.view.contentEl.querySelectorAll('.sheetsmith-component-label')].find((label) => label.textContent.trim() === 'Stress')`;
				try {
					await clickAt(ctx, label, "the sidebar sheet's Stress label");
				} catch (error) {
					// Where the label and the sidebar were when the press could not
					// land, since "covered by nothing" means only that the point
					// was outside the viewport. Seen once in a run, 2026-12-16,
					// and not reproduced since.
					const geometry = await ctx.evaluate(`(() => {
						const el = ${label};
						const r = el?.getBoundingClientRect();
						const split = app.workspace.rightSplit;
						const s = split.containerEl.getBoundingClientRect();
						const round = (box) => box && [box.x, box.y, box.width, box.height].map(Math.round);
						return { label: round(r), split: round(s), collapsed: split.collapsed, animations: split.containerEl.getAnimations().map((a) => a.playState), viewport: [innerWidth, innerHeight], hidden: document.hidden, active: app.workspace.activeLeaf === ${leaf} };
					})()`);
					ctx.log(`sidebar geometry at the failed press: ${JSON.stringify(geometry)}`);
					throw error;
				}
				await until(() => ctx.evaluate(`app.workspace.activeLeaf === ${leaf}`), OPEN_BOUND_MS, 'Clicking into the sidebar sheet did not make it the active leaf.');
				ctx.expect(await ctx.evaluate(`app.workspace.activeLeaf === ${leaf}`), true, 'the sidebar sheet is the active leaf');
				ctx.log(`sidebar: ${await ctx.shotOf(`${leaf}.view.containerEl`, 'sidebar-sheet')}`);
				await longRest(ctx, 'sidebar');
			} finally {
				await closePrompt(ctx);
				await ctx.evaluate(`(() => {
					const held = ${HANDLE};
					if (held === undefined) return;
					held.leaf.detach();
					if (held.collapsed) app.workspace.rightSplit.collapse();
					delete ${HANDLE};
				})()`);
			}
			ctx.expect(
				await ctx.evaluate(`(() => { let found = false; app.workspace.iterateLeaves(app.workspace.rightSplit, (one) => { if (one.view?.getViewType?.() === 'sheetsmith-sheet') found = true; }); return found; })()`),
				false,
				'no sheet is left in the right sidebar',
			);
		},
	},
	{
		name: 'Unbound from the palette says why in a notice, and changes nothing',
		async run(ctx) {
			const NOTICE = `[...document.querySelectorAll('.notice')].filter((el) => el.textContent.includes(${JSON.stringify(REASON)})).at(-1)`;
			await ctx.evaluate(`app.workspace.setActiveLeaf(${SHEET}, { focus: true })`);
			try {
				await openChooser(ctx);
				await chooseRow(ctx, 'Unbound');
			} finally {
				await closePrompt(ctx);
			}
			await until(() => ctx.evaluate(`${NOTICE} !== undefined`), OPEN_BOUND_MS, 'Choosing Unbound raised no notice.');
			ctx.expect(await ctx.evaluate(`${NOTICE}.textContent.trim()`), REASON, 'the notice reads the reason');
			ctx.expect(await ctx.evaluate(`${MODAL} === null`), true, 'no confirmation opened');
			const after = await settle(ctx, note);
			ctx.expect(sha256(after), sha256(ctx.original), 'the note’s text hash is unchanged');
		},
	},
	{
		name: 'not offered on the note as Markdown',
		async run(ctx) {
			await ctx.evaluate(`(async () => {
				const leaf = app.workspace.getLeaf('tab');
				${HANDLE} = { leaf };
				await leaf.openFile(app.vault.getFileByPath(${JSON.stringify(note)}));
			})()`);
			const leaf = `${HANDLE}.leaf`;
			try {
				// Through the sheet's own **Open as Markdown**, pressed for real, where
				// auto-open made the new tab a sheet; a tab left as Markdown is
				// already what the step needs.
				const opened = await until(
					() => ctx.evaluate(`(() => { const type = ${leaf}.view.getViewType(); return type === 'sheetsmith-sheet' || type === 'markdown' ? type : null; })()`),
					OPEN_BOUND_MS,
					'Ilse did not open in a tab of its own.',
				);
				if (opened === 'sheetsmith-sheet') {
					await wait(500);
					await ctx.evaluate(`app.workspace.setActiveLeaf(${leaf}, { focus: true })`);
					await clickAt(ctx, `${leaf}.view.containerEl.querySelector('.view-header .view-action[aria-label="Open as Markdown"]')`, 'Open as Markdown');
				}
				await until(() => ctx.evaluate(`${leaf}.view.getViewType() === 'markdown'`), OPEN_BOUND_MS, 'Open as Markdown did not show the note as Markdown.');
				await ctx.evaluate(`app.workspace.setActiveLeaf(${leaf}, { focus: true })`);
				ctx.expect(await ctx.evaluate(`app.workspace.activeLeaf === ${leaf}`), true, 'the Markdown leaf is active');
				const entries = await paletteFor(ctx);
				ctx.log(`palette for "${COMMAND}" on Markdown: ${JSON.stringify(entries)}`);
				ctx.expect(entries.filter((entry) => entry.includes(COMMAND)), [], 'the palette lists no Start a reset trigger');
			} finally {
				await closePrompt(ctx);
				await closeOwn(ctx);
			}
			const after = await settle(ctx, note);
			ctx.expect(after.equals(ctx.original), true, 'opening the note as Markdown wrote nothing');
		},
	},
];
