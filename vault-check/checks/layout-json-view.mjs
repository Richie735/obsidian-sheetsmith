/*
 * A layout edited as JSON in the same tab, checked in the real app
 * (`docs/features/layout-json-view.md`, § Acceptance criteria, "In the app").
 *
 * **The runner opens a note, and these checks open a layout file as well.**
 * The note the runner opens is the fixture character, as a sheet, which is the
 * arrangement the migration is for: a sheet open on the note while its layout
 * is renamed. Each check then opens the layout file in a tab of its own through
 * the app's `open`, which lands a `.sheetsmith` file in the layout editor, and
 * switches that tab with **Toggle JSON editing**, the command a reader runs.
 * The draft is set through the view's own CodeMirror `EditorView` and **Apply**
 * is pressed. A label rename and an id change are two separate cases, as the
 * spec's criteria are: a label migrates on an unchanged id, an id never
 * migrates and is only reported (§7, matched by id only), since the runner presses no chords; Mod+S and Mod+F are checked
 * by hand (the spec records it).
 *
 * The fixture, so a clone can rebuild it:
 *
 * - `Sheetsmith layouts/JSON view.sheetsmith`: a Card `hp` labelled *HP*, a
 *   Pool `wounds` whose maximum reads `hp`, and a Card set.
 * - `Sheetsmith layouts/JSON view broken.sheetsmith`: the same layout with the
 *   comma after `"columns": 6` removed.
 * - `Characters/JSON view.md`: `sheet-layout: JSON view`, with an `## HP`
 *   section holding a value.
 */

import { noteBytes, settle, until, wait, waitForWrite, WRITE_BOUND_MS } from '../drive.mjs';

/** The note the runner opens, as a vault path. */
export const note = 'Characters/JSON view.md';

const LAYOUT = 'Sheetsmith layouts/JSON view.sheetsmith';
const BROKEN = 'Sheetsmith layouts/JSON view broken.sheetsmith';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, LAYOUT, BROKEN];

/** Where the checks keep the leaf they opened, beside the runner's own handle. */
const HANDLE = 'window.__sheetsmithJsonCheck';

/** How long a view may take to open and draw. */
const OPEN_BOUND_MS = 10000;

/**
 * Forget that `path` was last open as JSON, in the plugin's in-memory set.
 *
 * **The checks share one running Obsidian, and the mode memory outlives a
 * check** (`docs/features/layout-json-view.md` §1): a check that toggled a file
 * to JSON leaves it remembered, so the next fresh open of it lands in the JSON
 * view by design. That is what failed the dangling-id check after the label
 * check on the same layout: its open redirected, and waiting for the layout
 * editor timed out. `closeLayout` toggles back the product's way; this is the
 * precondition for a check whose predecessor failed before getting there, or a
 * run after one that did.
 */
const forgetMode = (ctx, path) =>
	ctx.evaluate(`(() => {
		app.plugins.plugins.sheetsmith?.jsonLayouts?.delete(${JSON.stringify(path)});
		return true;
	})()`);

/** Open a layout file in a new tab, and wait for the layout editor to draw it. */
async function openLayout(ctx, path) {
	await forgetMode(ctx, path);
	await ctx.command('open', { path, newtab: true });
	await until(
		() =>
			ctx.evaluate(`(() => {
				const leaf = app.workspace.getMostRecentLeaf();
				if (leaf?.view?.file?.path !== ${JSON.stringify(path)}) return null;
				if (leaf.view.getViewType() !== 'sheetsmith-layout-editor') return null;
				${HANDLE} = { leaf };
				return true;
			})()`),
		OPEN_BOUND_MS,
		`${path} did not open in the layout editor.`,
	);
}

/** The view type the checks' leaf shows now. */
const viewType = (ctx) => ctx.evaluate(`${HANDLE}.leaf.view.getViewType()`);

/** Wait until the checks' leaf shows `type`, on the same file. */
async function untilType(ctx, type, path) {
	await until(
		() =>
			ctx.evaluate(`(() => {
				const view = ${HANDLE}.leaf.view;
				return view.getViewType() === ${JSON.stringify(type)} &&
					view.file?.path === ${JSON.stringify(path)} &&
					(${JSON.stringify(type)} !== 'sheetsmith-layout-json' || view.editor !== null);
			})()`),
		OPEN_BOUND_MS,
		`The tab did not become ${type} on ${path}.`,
	);
}

/** Run **Toggle JSON editing** with the checks' leaf active. */
async function toggle(ctx) {
	await ctx.evaluate(`app.workspace.setActiveLeaf(${HANDLE}.leaf, { focus: true })`);
	await ctx.command('command', { id: 'sheetsmith:toggle-layout-json' });
}

/** Replace the JSON view's draft through its own `EditorView`. */
const setDraft = (ctx, text) =>
	ctx.evaluate(`(() => {
		const editor = ${HANDLE}.leaf.view.editor.editorView;
		editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: ${JSON.stringify(text)} } });
		return true;
	})()`);

/** Press the JSON view's **Apply**. */
const pressApply = (ctx) =>
	ctx.evaluate(`(() => {
		const button = ${HANDLE}.leaf.view.contentEl.querySelector('.sheetsmith-json-actions .mod-cta');
		if (button === null || button.disabled) return false;
		button.click();
		return true;
	})()`);

/** What the JSON view's bar, message line and report say. */
const said = (ctx) =>
	ctx.evaluate(`(() => {
		const root = ${HANDLE}.leaf.view.contentEl;
		const shown = (selector) => {
			const el = root.querySelector(selector);
			return el === null || el.hidden ? null : el.textContent;
		};
		return {
			status: shown('.sheetsmith-json-status'),
			message: shown('.sheetsmith-json-message'),
			report: shown('.sheetsmith-json-report'),
			repair: shown('.sheetsmith-json-repair'),
		};
	})()`);

/**
 * Record every notice the app raises from here on: a `MutationObserver` on the
 * body, collecting each `.notice` element the app adds.
 */
const watchNotices = (ctx) =>
	ctx.evaluate(`(() => {
		window.__sheetsmithJsonNotices = [];
		const observer = new MutationObserver((records) => {
			for (const record of records) {
				for (const node of record.addedNodes) {
					if (node instanceof HTMLElement && node.classList.contains('notice')) {
						window.__sheetsmithJsonNotices.push(node.textContent);
					}
				}
			}
		});
		observer.observe(document.body, { childList: true, subtree: true });
		window.__sheetsmithJsonObserver = observer;
		return true;
	})()`);

/** The notices recorded since `watchNotices`. */
const noticesSeen = (ctx) => ctx.evaluate('window.__sheetsmithJsonNotices ?? []');

/** Stop recording notices. */
const unwatchNotices = (ctx) =>
	ctx.evaluate(`(() => {
		window.__sheetsmithJsonObserver?.disconnect();
		delete window.__sheetsmithJsonObserver;
		delete window.__sheetsmithJsonNotices;
		return true;
	})()`);

/**
 * Close the checks' leaf, toggling it back to the layout editor first where it
 * is in the JSON view, so the file is not left remembered as JSON for the next
 * check or the next run (`forgetMode`). Best effort: a toggle that does not land
 * is covered by `forgetMode` before the next open.
 */
async function closeLayout(ctx) {
	const at = await ctx.evaluate(`(() => {
		const view = ${HANDLE}?.leaf?.view;
		return view === undefined ? null : { type: view.getViewType(), path: view.file?.path ?? null };
	})()`);
	if (at?.type === 'sheetsmith-layout-json' && at.path !== null) {
		try {
			await toggle(ctx);
			await untilType(ctx, 'sheetsmith-layout-editor', at.path);
		} catch {
			await forgetMode(ctx, at.path);
		}
	}
	await ctx.evaluate(`(() => {
		const handle = ${HANDLE};
		if (handle === undefined) return;
		handle.leaf.detach();
		delete ${HANDLE};
	})()`);
}

export const checks = [
	{
		name: 'a label rename on an unchanged id migrates the heading, with one notice',
		async run(ctx) {
			const original = noteBytes(ctx, LAYOUT).toString('utf8');
			try {
				await openLayout(ctx, LAYOUT);
				await toggle(ctx);
				await untilType(ctx, 'sheetsmith-layout-json', LAYOUT);
				ctx.expect(await viewType(ctx), 'sheetsmith-layout-json', 'the command switched the same tab');
				ctx.expect((await said(ctx)).status, 'No changes', 'the status on opening');

				const typed = original.replace('"label": "HP"', '"label": "Hit points"');
				ctx.expect(typed !== original, true, 'the fixture holds the Card to relabel');
				await watchNotices(ctx);
				await setDraft(ctx, typed);
				ctx.expect(await pressApply(ctx), true, 'Apply was enabled and pressed');

				const layout = (await waitForWrite(ctx, LAYOUT, Buffer.from(original))).toString('utf8');
				ctx.expect(layout, typed, 'the layout file holds the typed bytes exactly');
				const migrated = (await waitForWrite(ctx, note, ctx.original)).toString('utf8');
				ctx.expect(
					migrated,
					ctx.original.toString('utf8').replace('## HP\n', '## Hit points\n'),
					'the note\u2019s heading moved, every other byte unchanged',
				);
				await wait(1000);
				const notices = await noticesSeen(ctx);
				ctx.expect(notices.length, 1, `one notice (${JSON.stringify(notices)})`);
				ctx.expect((await said(ctx)).status, 'Applied', 'the status after Apply');
				ctx.expect((await said(ctx)).report, null, 'no dangling report for a label');
			} finally {
				await unwatchNotices(ctx);
				await closeLayout(ctx);
			}
		},
	},
	{
		name: 'an id still named by formulas is reported as dangling, and no note is written',
		async run(ctx) {
			const original = noteBytes(ctx, LAYOUT).toString('utf8');
			try {
				await openLayout(ctx, LAYOUT);
				await toggle(ctx);
				await untilType(ctx, 'sheetsmith-layout-json', LAYOUT);

				const typed = original.replace('"id": "hp"', '"id": "hit_points"');
				ctx.expect(typed !== original, true, 'the fixture holds the Card to re-identify');
				await setDraft(ctx, typed);
				ctx.expect(await pressApply(ctx), true, 'Apply was enabled and pressed');

				const layout = (await waitForWrite(ctx, LAYOUT, Buffer.from(original))).toString('utf8');
				ctx.expect(layout, typed, 'the layout file holds the typed bytes exactly');
				const after = await until(async () => {
					const now = await said(ctx);
					return now.report === null ? null : now;
				}, WRITE_BOUND_MS, 'The report never appeared.');
				ctx.expect(
					after.report.includes('Wounds (Max formula) reads "hp"'),
					true,
					`the report names the Pool's formula (${JSON.stringify(after.report)})`,
				);
				ctx.log(`report: ${after.report}`);
				const untouched = await settle(ctx, note);
				ctx.expect(untouched.equals(ctx.original), true, 'the note is byte-identical: nothing migrates for an id');
			} finally {
				await closeLayout(ctx);
			}
		},
	},
	{
		name: 'a broken layout opens in the JSON view from the repair button, and once fixed opens in the layout editor',
		async run(ctx) {
			const broken = noteBytes(ctx, BROKEN).toString('utf8');
			try {
				await openLayout(ctx, BROKEN);
				const offered = await until(
					() =>
						ctx.evaluate(`(() => {
							const button = ${HANDLE}.leaf.view.contentEl.querySelector('[data-sheetsmith-focus="edit-as-json"]');
							if (button === null) return null;
							const text = button.textContent;
							button.click();
							return text;
						})()`),
					OPEN_BOUND_MS,
					'The layout editor offered no Edit as JSON.',
				);
				ctx.expect(offered, 'Edit as JSON', 'the button under the sentence');
				await untilType(ctx, 'sheetsmith-layout-json', BROKEN);
				const opened = await until(async () => {
					const now = await said(ctx);
					return now.message === null ? null : now;
				}, OPEN_BOUND_MS, 'The JSON view placed no error.');
				ctx.expect(opened.status, 'Does not parse', 'the status on opening');
				ctx.expect(/^Line 3: /.test(opened.message), true, `the message names line 3, where the comma is missing (${JSON.stringify(opened.message)})`);
				ctx.expect(opened.repair !== null, true, 'the repair line says no character data moves');

				const fixed = broken.replace('"columns": 6\n', '"columns": 6,\n');
				ctx.expect(fixed !== broken, true, 'the fixture is missing the comma');
				await setDraft(ctx, fixed);
				ctx.expect(await pressApply(ctx), true, 'Apply was enabled and pressed');
				ctx.expect((await waitForWrite(ctx, BROKEN, Buffer.from(broken))).toString('utf8'), fixed, 'the fix was written');

				await toggle(ctx);
				await untilType(ctx, 'sheetsmith-layout-editor', BROKEN);
				const drawn = await until(
					() =>
						ctx.evaluate(
							`${HANDLE}.leaf.view.contentEl.querySelector('.sheetsmith-editor-panel') !== null || null`,
						),
					OPEN_BOUND_MS,
					'The fixed layout did not draw in the layout editor.',
				);
				ctx.expect(drawn, true, 'the layout editor draws the fixed layout');
				await wait(500);
			} finally {
				await closeLayout(ctx);
			}
		},
	},
];
