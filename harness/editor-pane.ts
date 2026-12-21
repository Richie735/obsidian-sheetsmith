/*
 * Renders the plugin's real layout editor pane — where a sheet is actually
 * designed — outside Obsidian.
 *
 * The view is the genuine `LayoutEditorView` in a genuine leaf, so what appears
 * is the frame a user works in: the leaf's own box, its header, and the pane's
 * two columns inside it. Editing here writes the real serialised JSON back into
 * the stub vault, and the callback re-renders the sheet from it — which closes
 * the loop the two surfaces have in the app and nowhere else: change a
 * component's config, watch the card change.
 */

import { App } from '../src/test/obsidian-stub';
import { openView, showFile } from '../src/test/workspace';
import { LayoutEditorView } from '../src/view/layout-editor-view';
import { Layout, parseLayout, serialiseLayout } from '../src/parse/layout';
import { fakePlugin } from '../src/test/plugin';
import { LayoutSource, plantLayout, watchLayoutFile } from './stub-app';
import { CLIPBOARD_FIXTURES } from './samples';

/** Which of the pane's own controls a view wants driven. */
export interface PaneView {
	/**
	 * A component id whose settings to open — a Table's rows and columns lists
	 * are most of what the layout editor is, and a screenshot has no way to
	 * click. The layout's own settings are `::sheet::`, which is the selection's
	 * word for the top level.
	 */
	open?: string;
	/**
	 * `open` presses **Choose**, which opens the component picker
	 * (`docs/features/component-picker.md`). The four below it act on the open
	 * picker, and any of them opens it first.
	 */
	picker?: 'open';
	/** Text typed into the picker's search field. */
	pickerQuery?: string;
	/** A picker line to press, as a type id or `<type>:<index>`. */
	pickerActive?: string;
	/** A container id to choose as the destination, on the picker's action bar. */
	pickerInto?: string;
	/** Press the picker's **Add**, once everything above has been driven. */
	pickerAdd?: boolean;
	/**
	 * `<id>:<dx>,<dy>` — drag that component's own resize corner by `(dx,
	 * dy)` pixels and leave the gesture mid-flight rather than releasing. A
	 * still cannot drag, and the grid canvas's own reflow-during-resize
	 * criterion (`docs/features/grid-canvas.md` §3, §7) has no other way to
	 * be photographed: the live component genuinely reflows, in a real
	 * browser, because this dispatches the same `pointerdown`/`pointermove`
	 * pair a real drag would rather than assigning an end state.
	 */
	resize?: string;
	/**
	 * The **Sample values** toggle, pressed to this state
	 * (`docs/features/preview-sample-values.md` §3).
	 *
	 * A pane opens with it on, so `false` is the only value that does
	 * anything — and it is what makes the empty canvas photographable at all
	 * now that the filled one is the default. Driven through the control's own
	 * `change`, for the reason `setSamples` below measures out.
	 */
	samples?: boolean;
	/**
	 * `<focus token>:<text>` — put `text` into the field that token addresses,
	 * caret at the end, and let its name suggester open over it
	 * (`docs/features/formula-name-suggestions.md` §7).
	 *
	 * A still cannot type, and this popup exists only while somebody is typing:
	 * it is disarmed on focus by design, so no stored layout and no press can
	 * reach it. Dispatched rather than keyed, which is the route `setSamples`
	 * already measures out — this pane is detached while it is being built, and
	 * a detached input fires none of its own events.
	 *
	 * Driven by `harness.ts` after the pane is on screen rather than here, for
	 * `resize`'s reason: the popup has to be *placed*, and placement reads real
	 * geometry.
	 */
	suggest?: string;
	/**
	 * `<fromId>:<toId>` — drag `fromId`'s tree row onto `toId`'s and leave
	 * it hovering, showing the valid-drop highlight if the drop would
	 * succeed. Never completes the drop.
	 */
	treeHover?: string;
	/**
	 * `<fromId>:<toId>` — the same drag, completed where a browser would
	 * complete it. A refused pair gets no drop, as in a browser, and is left
	 * hovering, which is where its inline message is shown; for a valid one it is
	 * what `shot.mjs`'s `canvas-tree-drag-complete` drives to show the
	 * component actually landed at its new container's first free row —
	 * nothing else here exercises a released, valid drop.
	 */
	treeDrop?: string;
	/**
	 * `<id>[,<id>…]` — press each container's chevron in the tree, in order
	 * (`docs/features/layout-editor-tree.md` §9). A press rather than a state
	 * handed to the view, so the shot exercises the same write to view state a
	 * reader's press makes; a restore from saved state is a test's to cover.
	 */
	collapse?: string;
	/**
	 * `<id>` — press that row's menu button and leave the app's menu open.
	 * Pressed as Enter presses it, which places the menu under the button rather
	 * than at a pointer a still has none of — and that reads the button's real
	 * box, so it is driven once the pane is on screen, by `driveTree`.
	 */
	menu?: string;
	/**
	 * `<id>:<key>` — focus that row's name button and press Alt with the key, one
	 * of `ArrowUp`, `ArrowDown`, `ArrowRight`, `ArrowLeft`. A completed move and a
	 * refused one's line under the row are both photographable this way. Driven
	 * by `driveTree` too, because a detached button cannot take focus.
	 */
	treeKey?: string;
	/**
	 * `<id>:<fixture>[:config]` — paste onto that tree row
	 * (`docs/features/component-copy-paste.md` §10). `<fixture>` names one of
	 * `CLIPBOARD_FIXTURES`, copies made in another layout, or is `self`, which
	 * has the pane copy that same row first through its own Mod+C.
	 *
	 * The paste goes the keyboard's way: the row's name focused and a `paste`
	 * event dispatched with the text in a `DataTransfer`, which is what the app
	 * delivers for Mod+V and needs no clipboard permission. `:config` presses the
	 * row's **Paste configuration** instead, through its menu, which reads the
	 * clipboard — so the page's clipboard is replaced by one that answers with
	 * the fixture, for that read and for the copy `self` makes through the pane's
	 * own `copy` event.
	 */
	paste?: string;
	/**
	 * The pane holding a layout it cannot save
	 * (`docs/features/unsaveable-layout.md` §7), reached by the route the app
	 * reaches it by rather than by handing the pane a state.
	 *
	 * `write`: the stub vault refuses writes to the planted layout with `disk
	 * full`, and **Label** on the component `open` selects is committed through
	 * its own field, as its label plus ` (draft)`. `invalid`: no field reaches
	 * this state any more, so the plugin's store is handed the planted layout
	 * with `rest_pool`'s first reset binding set to a formula with no
	 * expression, kept against the planted bytes, and the pane puts it back on
	 * its first render exactly as reopening would. `write-path` is `write` with
	 * the vault's own kind of refusal, a long unbroken path, which is the message
	 * that tests whether the block wraps inside its border.
	 */
	unsaved?: 'write' | 'write-path' | 'invalid';
	/**
	 * A JSON view's draft of the planted layout kept in the plugin's store
	 * against its bytes, as toggling away from a dirty JSON view keeps one
	 * (`docs/features/layout-json-view.md` §5), so the pane draws the block
	 * saying it is there.
	 */
	keptJson?: boolean;
	/**
	 * Character notes on the planted layout, put in the stub vault before the
	 * pane opens, so the Modifiers report's scan at open has something to name
	 * (`docs/features/undeclared-modifier-report.md`): one name held by more
	 * than five notes and one held by one, in Magic items' modifier cells.
	 */
	undeclaredNotes?: boolean;
}

/**
 * The notes `undeclaredNotes` plants: six whose Magic items row enrols in
 * "War Caster" and one whose row enrols in "Bless", neither of which the
 * harness layout declares, beside a declared name and a typed part each, which
 * the report must not list. Named for the spec's own example lines.
 */
const UNDECLARED_NOTES: readonly [string, string][] = [
	['Ilona', 'War Caster; Ring of Protection'],
	['Mira', 'War Caster'],
	['Ravel', 'War Caster; armour_class += 1 as item'],
	['Sera', 'War Caster'],
	['Thora', 'War Caster'],
	['Ugo', 'War Caster'],
	['Launch review', 'Bless'],
];

async function plantUndeclaredNotes(app: App, layoutName: string): Promise<void> {
	await app.vault.createFolder('Characters');
	for (const [name, parts] of UNDECLARED_NOTES) {
		await app.vault.create(
			`Characters/${name}.md`,
			`---\nsheet-layout: ${layoutName}\n---\n\n## Magic items\n\n| Item | Modifiers | Worn | Notes |\n| --- | --- | --- | --- |\n| Keepsake | ${parts} | yes |  |\n`,
		);
	}
}

export interface PaneHost {
	/** Called whenever the editor saves, with the layout as it now stands. */
	onLayoutChange: (layout: Layout) => void;
}

export async function renderEditorPane(
	container: HTMLElement,
	host: PaneHost,
	/**
	 * The layout to put in the stub vault, so both surfaces read one — or
	 * `'none'` or `'broken'`, which are the two states the editor draws instead
	 * of a tree and which have no other way of being reached here.
	 */
	layout: LayoutSource,
	/**
	 * Which of the pane's own controls to drive once it has drawn, for the views
	 * that live inside one. Every one of these presses the control a user would
	 * press rather than reaching into the view's state, so the harness stays a
	 * page that clicks buttons.
	 */
	view: PaneView = {},
): Promise<void> {
	const app = new App();
	watchLayoutFile(app.vault, host.onLayoutChange);
	const path = await plantLayout(app, layout);
	if (view.undeclaredNotes === true && path !== null) {
		const file = app.vault.getFileByPath(path);
		if (file !== null) await plantUndeclaredNotes(app, file.basename);
	}

	const plugin = fakePlugin(app);
	if (view.unsaved === 'invalid' && path !== null) await keepInvalid(app, plugin, path);
	if (view.keptJson === true && path !== null) await keepJsonDraft(app, plugin, path);
	const pane = await openView(app, container, LayoutEditorView, plugin);
	// Opened on the file it planted, the way a click in the file explorer
	// opens one: the pane is bound to a file and never picks one for itself.
	if (path !== null) await showFile(pane, path);
	if (view.open !== undefined) await select(pane.contentEl, view.open);
	if (
		(view.unsaved === 'write' || view.unsaved === 'write-path') &&
		path !== null &&
		view.open !== undefined
	) {
		await refuseAndCommit(
			app,
			pane.contentEl,
			path,
			view.open,
			view.unsaved === 'write' ? 'disk full' : REFUSED_PATH,
		);
	}
	// The picker is not driven here either, for `resize`'s reason below: opening
	// it scrolls the search field clear of the pinned bar, which reads real
	// geometry. `drivePicker` is `harness.ts`'s to call once the pane is on
	// screen.
	if (view.samples !== undefined) await setSamples(pane.contentEl, view.samples);
	// `resize` is deliberately not driven here: it reads real geometry
	// (`getBoundingClientRect`), and `container` has not been attached to
	// the visible document by the caller yet at this point — every rect on
	// it reads zero. `driveResize` below is `harness.ts`'s to call once its
	// own `draw()` has appended the pane, which `select` never needed because a synthetic `click`/`change` dispatches
	// correctly whether or not the element is on screen.
	if (view.collapse !== undefined) {
		for (const id of view.collapse.split(',')) {
			const chevron = await control(pane.contentEl, `tree-disclosure-${id.trim()}`);
			if (chevron === null) {
				console.warn(`No container "${id}" in the tree to collapse.`);
				continue;
			}
			chevron.click();
		}
	}
	if (view.treeHover !== undefined) {
		await dragTreeRow(pane.contentEl, view.treeHover, false);
	}
	if (view.treeDrop !== undefined) {
		await dragTreeRow(pane.contentEl, view.treeDrop, true);
	}
}

/**
 * What a desktop vault says when it refuses a file: the path it could not open,
 * one token with no space to break at, long enough to outrun the block's width.
 */
const REFUSED_PATH =
	"EACCES: permission denied, open '/Users/example/Vault/a/deeply/nested/folder/structure/that/keeps/going/Harness sheet.sheetsmith'";

/**
 * `unsaved=invalid`'s seed: the planted layout with `rest_pool`'s first reset
 * binding switched to a formula and its expression removed, kept in the
 * plugin's store against the planted bytes, with the parser's own sentence.
 */
async function keepInvalid(
	app: App,
	plugin: ReturnType<typeof fakePlugin>,
	path: string,
): Promise<void> {
	const file = app.vault.getFileByPath(path);
	if (file === null) return;
	const base = await app.vault.read(file);
	const layout = parseLayout(base);
	const pool = layout.components.find((c) => c.id === 'rest_pool');
	const binding = pool?.reset?.[0];
	if (binding === undefined) {
		console.warn('No reset binding on rest_pool to break.');
		return;
	}
	binding.action = 'formula';
	delete binding.to;
	let message = '';
	try {
		parseLayout(serialiseLayout(layout));
	} catch (error) {
		message = error instanceof Error ? error.message : String(error);
	}
	plugin.unsavedLayouts.keep(path, {
		reason: 'invalid',
		message,
		source: 'pane',
		base,
		text: serialiseLayout(layout),
	});
}

/** `kept=json`'s seed: a draft not applied, kept against the planted bytes. */
async function keepJsonDraft(
	app: App,
	plugin: ReturnType<typeof fakePlugin>,
	path: string,
): Promise<void> {
	const file = app.vault.getFileByPath(path);
	if (file === null) return;
	const base = await app.vault.read(file);
	plugin.unsavedLayouts.keep(path, {
		source: 'json',
		reason: 'draft',
		message: '',
		base,
		text: base.replace('"columns": 12', '"columns": 10'),
	});
}

/**
 * `unsaved=write`'s route: the vault refuses the planted layout from here on,
 * and the selected component's **Label** is committed through its own field —
 * dispatched rather than keyed, `driveSuggest`'s way, since a detached input
 * fires none of its own events.
 */
async function refuseAndCommit(
	app: App,
	pane: HTMLElement,
	path: string,
	id: string,
	message: string,
): Promise<void> {
	const modify = app.vault.modify.bind(app.vault);
	app.vault.modify = async (file, content) => {
		if (file.path === path) throw new Error(message);
		return modify(file, content);
	};
	const field = await control(pane, `label-${id}`);
	if (!(field instanceof HTMLInputElement)) {
		console.warn(`No label field for "${id}" to commit.`);
		return;
	}
	field.value = `${field.value} (draft)`;
	field.dispatchEvent(new Event('input'));
	field.dispatchEvent(new Event('change'));
	await new Promise((resolve) => window.setTimeout(resolve, 0));
}

/**
 * Drive `view.menu` and `view.treeKey` against an already-attached pane.
 *
 * The menu is opened the way Enter on the button opens it — a click whose
 * `detail` is 0 — so it lands under the button, where a keyboard reader meets
 * it, rather than at a pointer position a still has no way to choose.
 */
export async function driveTree(pane: HTMLElement, view: PaneView): Promise<void> {
	if (view.menu !== undefined) {
		const button = await control(pane, `tree-menu-${view.menu}`);
		if (button === null) {
			console.warn(`No "${view.menu}" row in the tree to open a menu on.`);
		} else {
			button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
		}
	}
	if (view.treeKey !== undefined) {
		const [id, key] = view.treeKey.split(':');
		const name = await control(pane, `edit-${id ?? ''}`);
		if (name === null || key === undefined) {
			console.warn(`Bad treeKey "${view.treeKey}"; want "<id>:<ArrowUp|ArrowDown|ArrowRight|ArrowLeft>".`);
			return;
		}
		name.focus();
		name.dispatchEvent(
			new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true }),
		);
	}
	if (view.paste !== undefined) await drivePaste(pane, view.paste);
}

/**
 * A clipboard the page owns, in place of the browser's: headless Chrome grants
 * neither a read nor a write, and a shot must not depend on a permission. The
 * pane reads it off its own window, which is this one.
 */
function fakeClipboard(): { text: string } {
	const held = { text: '' };
	Object.defineProperty(navigator, 'clipboard', {
		configurable: true,
		value: {
			writeText: async (text: string): Promise<void> => {
				held.text = text;
			},
			readText: async (): Promise<string> => held.text,
		},
	});
	return held;
}

/** Drive `view.paste`, in `<id>:<fixture>[:config]` form. */
async function drivePaste(pane: HTMLElement, spec: string): Promise<void> {
	const [id, fixture, mode] = spec.split(':');
	const name = await control(pane, `edit-${id ?? ''}`);
	if (name === null || fixture === undefined) {
		console.warn(`Bad paste "${spec}"; want "<id>:<fixture>[:config]".`);
		return;
	}
	const clipboard = fakeClipboard();
	if (fixture === 'self') {
		name.focus();
		document.body.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true }));
		// The copy's write resolves on the next turn.
		await new Promise((resolve) => window.setTimeout(resolve, 0));
	} else {
		const make = CLIPBOARD_FIXTURES[fixture];
		if (make === undefined) {
			console.warn(`No clipboard fixture "${fixture}". Try ${Object.keys(CLIPBOARD_FIXTURES).join(', ')} or self.`);
			return;
		}
		clipboard.text = make();
	}
	if (mode === 'config') {
		const button = await control(pane, `tree-menu-${id ?? ''}`);
		button?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
		const item = Array.from(document.body.querySelectorAll('.menu .menu-item')).find(
			(el) => el.querySelector('.menu-item-title')?.textContent === 'Paste configuration',
		);
		if (!(item instanceof HTMLElement)) {
			console.warn('No Paste configuration item on the menu.');
			return;
		}
		item.click();
		return;
	}
	// Mod+V as the app delivers it: a `paste` event on the document, carrying
	// the text, with the row's name focused.
	const data = new DataTransfer();
	data.setData('text/plain', clipboard.text);
	name.focus();
	document.body.dispatchEvent(
		new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
	);
}

/**
 * Drive `view.resize` against an already-attached pane. Exported
 * separately from `renderEditorPane` for the reason named above it: a
 * resize gesture needs the pane's own real layout, which only exists once
 * the caller has put it on screen.
 */
export async function driveResize(pane: HTMLElement, spec: string): Promise<void> {
	await dragInPlace(pane, spec, 'resize');
}

/**
 * Drive `view.drag` against an already-attached pane: the same gesture on the
 * block itself rather than on its corner, left mid-flight.
 */
export async function driveDrag(pane: HTMLElement, spec: string): Promise<void> {
	await dragInPlace(pane, spec, 'move');
}

/**
 * Drive `view.suggest` against an already-attached pane, in
 * `"<focus token>:<text>"` form.
 *
 * **The placement is the harness's own stand-in and is named as one.** Obsidian
 * positions `.suggestion-container` from JavaScript at open time — it flips when
 * the input sits low in the window, clamps its height and follows a scroll —
 * and `src/test/obsidian-stub.ts` deliberately models none of that, because a
 * double reimplementing the app's placement is a double that can be wrong about
 * it silently. So the CSS is Obsidian's, borrowed by `harness:calibrate`, and
 * the two numbers are put here: directly under the field, at its left edge and
 * its width. What the shots therefore cannot show is the flip and the clamp,
 * which is a backlog row (`docs/BACKLOG.md` § UI) waiting on the same driven
 * browser a hover state needs.
 */
export async function driveSuggest(pane: HTMLElement, spec: string): Promise<void> {
	const at = spec.indexOf(':');
	const token = at === -1 ? spec : spec.slice(0, at);
	const text = at === -1 ? '' : spec.slice(at + 1);
	const field = await control(pane, token);
	if (!(field instanceof HTMLInputElement)) {
		console.warn(`No field "${token}" in the pane to suggest over.`);
		return;
	}
	field.focus();
	field.value = text;
	field.setSelectionRange(text.length, text.length);
	field.dispatchEvent(new Event('input'));
	// No wait: the app branches on `Array.isArray` and draws a plain array
	// straight through, and this suggester returns one.
	const popup = document.body.querySelector('.suggestion-container');
	if (!(popup instanceof HTMLElement)) {
		console.warn(`Nothing to suggest for "${text}".`);
		return;
	}
	const box = field.getBoundingClientRect();
	popup.setCssStyles({
		position: 'absolute',
		top: `${box.bottom + window.scrollY}px`,
		left: `${box.left + window.scrollX}px`,
		width: `${box.width}px`,
	});
}

/**
 * Wait for one of the pane's controls to exist, by its focus token.
 *
 * A view's first render starts asynchronously and nothing it draws exists when
 * `openView` resolves — hence the wait rather than a straight query. The token is
 * the address because the editor already gives every control one, to restore
 * focus across its own rebuilds.
 */
async function control(
	root: HTMLElement,
	token: string,
): Promise<HTMLElement | null> {
	const selector = `[data-sheetsmith-focus="${token}"]`;
	for (let attempt = 0; attempt < 40; attempt++) {
		const el = root.querySelector(selector);
		if (el instanceof HTMLElement) return el;
		await new Promise((resolve) => window.setTimeout(resolve, 25));
	}
	return null;
}

/** Press a tree row's name, which is what selects it. */
async function select(root: HTMLElement, id: string): Promise<void> {
	const row = await control(root, `edit-${id}`);
	if (row === null) {
		console.warn(`No "${id}" in the tree to select.`);
		return;
	}
	row.click();
}

/**
 * Press the **Sample values** toggle to a state.
 *
 * The token is on the container `Setting.addToggle` builds, which is where the
 * pane's other booleans carry theirs, so the input inside it is what takes the
 * press. Already in the wanted state is a no-op rather than a second press,
 * which would put the canvas back where it started.
 *
 * **Set and dispatched rather than clicked, and `box.click()` was tried and
 * measured.** It flips `checked` and fires nothing: this runs before
 * `harness.ts` has appended the pane to the document — the same window
 * `driveResize` is deferred out of — and Chrome skips a detached input's own
 * `input` and `change` events. The click therefore left the checkbox unticked,
 * the row still `is-enabled` and the canvas still filled, which is worse than
 * not pressing at all, since the control would then disagree with what it
 * governs. So this dispatches the event the app listens for, exactly as
 * `chooseAdd` above does for a `<select>`, and the sentence claiming a press
 * went with the attempt.
 */
async function setSamples(root: HTMLElement, on: boolean): Promise<void> {
	const row = await control(root, 'sample-values');
	const box = row?.querySelector('input[type="checkbox"]');
	if (!(box instanceof HTMLInputElement)) {
		console.warn('No sample values toggle in the pane.');
		return;
	}
	if (box.checked === on) return;
	box.checked = on;
	box.dispatchEvent(new Event('change'));
}

/**
 * Drive the component picker the way an author would: press **Choose**, type
 * into the search field, press a line, choose a destination, press **Add** — in
 * that order, and only the steps the view asks for.
 *
 * Every step presses or dispatches on the control a user would reach, rather
 * than reaching into the picker's state. Called once the pane is attached,
 * because opening scrolls the field and the active line clear of the pinned bar
 * and a detached pane has no geometry to scroll by. The search field is still
 * dispatched an `input` rather than typed at, which is the route `setSamples`
 * measures out.
 */
export async function drivePicker(root: HTMLElement, view: PaneView): Promise<void> {
	const wanted =
		view.picker === 'open' ||
		view.pickerQuery !== undefined ||
		view.pickerActive !== undefined ||
		view.pickerInto !== undefined ||
		view.pickerAdd === true;
	if (!wanted) return;
	const toggle = await control(root, 'picker-toggle');
	if (toggle === null) {
		console.warn('No Choose button in the pane.');
		return;
	}
	if (toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
	if (view.pickerQuery !== undefined) {
		const search = await control(root, 'picker-search');
		if (search instanceof HTMLInputElement) {
			search.value = view.pickerQuery;
			search.dispatchEvent(new Event('input'));
		}
	}
	if (view.pickerActive !== undefined) {
		const line = root.querySelector<HTMLElement>(
			`[data-sheetsmith-choice="${CSS.escape(view.pickerActive)}"]`,
		);
		if (line === null) {
			console.warn(`No picker line "${view.pickerActive}". Try a type id, or "<type>:<index>".`);
		} else {
			line.click();
		}
	}
	if (view.pickerInto !== undefined) {
		const menu = await control(root, 'add-destination');
		if (
			menu instanceof HTMLSelectElement &&
			Array.from(menu.options).some((option) => option.value === view.pickerInto)
		) {
			menu.value = view.pickerInto;
			menu.dispatchEvent(new Event('change'));
		} else {
			console.warn(`No destination "${view.pickerInto}" on the picker.`);
		}
	}
	if (view.pickerAdd === true) {
		const add = await control(root, 'picker-add');
		add?.click();
		// The insert redraws the pane; wait for the picker to be drawn again.
		await control(root, 'picker-search');
	}
}

/**
 * Drag a component by `(dx, dy)` pixels, in `"<id>:<dx>,<dy>"` form, and leave
 * the gesture mid-flight rather than releasing — by its resize corner, or by
 * the block itself.
 *
 * A real pointer gesture rather than a static end state, so the live
 * component genuinely reflows under a real browser's own layout — the whole
 * point of the shot this drives (`docs/features/grid-canvas.md` §3, §7).
 * `pointerId: 1` throughout, matching `src/test/pointer.ts`'s own
 * convention, so `setPointerCapture` is asked to capture the same pointer
 * every event in the sequence claims to be.
 *
 * **Both gestures rather than the corner alone**, since the grid a gesture
 * draws behind itself appears on either and a still can reach neither any
 * other way: `&press=` cannot hold a pointer down, and the lattice is gone
 * before the release. The two differ in one line — which element is grabbed —
 * so they are one function and not two.
 */
async function dragInPlace(
	root: HTMLElement,
	spec: string,
	mode: 'move' | 'resize',
): Promise<void> {
	const [id, delta] = spec.split(':');
	const [rawX, rawY] = (delta ?? '').split(',');
	const dx = Number(rawX);
	const dy = Number(rawY);
	if (!id || !Number.isFinite(dx) || !Number.isFinite(dy)) {
		console.warn(`Bad ${mode} spec "${spec}"; want "<id>:<dx>,<dy>".`);
		return;
	}
	const overlay = await control(root, `preview-${id}`);
	// The corner for a resize, the block itself for a move: the overlay is
	// what carries both listeners, and the corner is a child of it that stops
	// the press from reaching the move.
	const handle =
		mode === 'resize'
			? overlay?.querySelector('.sheetsmith-preview-resize')
			: overlay;
	if (!handle) {
		console.warn(`No ${mode} target on "${id}".`);
		return;
	}
	// The real stylesheet may still be loading when this runs — under
	// Chrome's headless virtual-time clock a script can run several
	// simulated seconds ahead of a `<link>`'s own load event, which leaves
	// every rect zero. `position: absolute` only ever comes from
	// `styles.css`, so waiting for it is waiting for the sheet itself.
	for (let attempt = 0; attempt < 40; attempt++) {
		if (window.getComputedStyle(handle).position === 'absolute') break;
		await new Promise((resolve) => window.setTimeout(resolve, 25));
	}
	const box = handle.getBoundingClientRect();
	const startX = box.left + box.width / 2;
	const startY = box.top + box.height / 2;
	handle.dispatchEvent(
		new PointerEvent('pointerdown', {
			pointerId: 1,
			button: 0,
			clientX: startX,
			clientY: startY,
			bubbles: true,
			cancelable: true,
		}),
	);
	overlay?.dispatchEvent(
		new PointerEvent('pointermove', {
			pointerId: 1,
			clientX: startX + dx,
			clientY: startY + dy,
			bubbles: true,
		}),
	);
}

/**
 * Drag `fromId`'s tree row onto `toId`'s, and either leave it hovering
 * (`complete: false`) or complete the drop (`complete: true`).
 *
 * `tree.ts`'s own drag reads a component id off a shared cursor rather than
 * off the event's `DataTransfer`, so a plain `Event` answers exactly as a
 * real `DragEvent` would — nothing here needs a native drag session. The
 * drag itself starts on the row's own handle (`bindDragSource`'s drag
 * source, `list-fields.ts`'s own split), never the row: the row is only ever
 * a drop target.
 */
async function dragTreeRow(
	root: HTMLElement,
	spec: string,
	complete: boolean,
): Promise<void> {
	const [fromId, toId] = spec.split(':');
	if (!fromId || !toId) {
		console.warn(`Bad tree-drag spec "${spec}"; want "<fromId>:<toId>".`);
		return;
	}
	const from = await control(root, `tree-handle-${fromId}`);
	const to = await control(root, `edit-${toId}`);
	if (!from || !to) {
		console.warn(`No tree row for "${fromId}" or "${toId}".`);
		return;
	}
	const toRow = to.closest('.setting-item') ?? to;
	from.dispatchEvent(new Event('dragstart', { bubbles: true }));
	const over = new Event('dragover', { bubbles: true, cancelable: true });
	toRow.dispatchEvent(over);
	// A browser drops only on a row that accepted the dragover, and a refused
	// row says why while the pointer rests on it, so a refused "complete" drag
	// is left resting there: releasing it would end the drag and take the
	// message down with it.
	if (complete && over.defaultPrevented) {
		toRow.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
		from.dispatchEvent(new Event('dragend', { bubbles: true }));
	}
}
