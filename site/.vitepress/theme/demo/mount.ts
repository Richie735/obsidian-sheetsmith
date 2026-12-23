/*
 * The live example's client-only chunk: everything the plugin needs to draw a
 * sheet in a reader's browser, and the drawing.
 *
 * Imported dynamically by `live-example.ts` on mount, so the stub's DOM helpers,
 * the plugin's stylesheet and `src/standalone/` reach only a page that shows an
 * example (`docs/features/user-docs-site.md`).
 *
 * **Nothing is written anywhere.** The example holds the note's bodies in a
 * `Map` for the page's life, an edit goes through the component's own write and
 * re-read and is drawn again, and a reload puts the sample back. No storage, no
 * request, no vault.
 */

// First, and spelled out: under the site's alias this is the stub, and
// importing it installs the DOM helpers the app installs before any plugin code
// runs — the rule `vitest.config.ts` states for its setup file, rather than
// leaving it to a component reaching `setIcon`.
import 'obsidian';
import '../../../../src/standalone/theme.css';
import '../../../../styles.css';
import './demo.css';
import { Platform } from 'obsidian';
import { drawSheet } from '../../../../src/standalone/draw';
import { readSections } from '../../../../src/standalone/sections';
import { walkLayout } from '../../../../src/view/grid-cells';
import { createHeadlineFit, resizeObserverOf } from '../../../../src/view/headline-fit';
import { capturePosture, restorePosture } from '../../../../src/view/sheet-posture';
import { seededSortStorage, SortStore } from '../../../../src/view/sort-store';
import { ReaderPosture } from '../../../../src/view/reader-posture';
import { exampleNamed } from '../../../samples';
import type { Example } from '../../../samples/example';
import type { RenderContext } from '../../../../src/types';
import { bodiesOf, layoutOf, noteText } from '../../../samples/files';

/** What the component holds on to between mount and unmount. */
export interface MountedExample {
	setDark(dark: boolean): void;
	destroy(): void;
}

/** The classes the app puts on `body` on a phone, staged here on the same body. */
const PHONE_CLASSES = ['is-mobile', 'is-phone'];
const THEME_CLASSES = ['theme-light', 'theme-dark'];

/** How many examples are on the page now, so the first decides and the last cleans up. */
let mountedCount = 0;

/**
 * Whether this device is a phone, as Obsidian would decide it: a coarse pointer
 * on a screen whose short side is phone-sized. Read from the screen and not the
 * viewport, so a narrow desktop window is not a phone and a rotation changes
 * nothing; a tablet's short side is over 600, so it is not one either.
 */
export function isPhone(win: Window): boolean {
	return (
		win.matchMedia('(pointer: coarse)').matches &&
		Math.min(win.screen.width, win.screen.height) < 600
	);
}

/**
 * The first example on a page decides the platform, once, before anything
 * draws, and marks `body` the way the app does: there rather than on the frame,
 * because a popover and the anchored panel hang off `body` and would otherwise
 * draw as desktop beside a phone card.
 */
function enterPage(body: HTMLElement): void {
	mountedCount += 1;
	if (mountedCount > 1) return;
	const phone = isPhone(body.win);
	Platform.isMobile = phone;
	for (const name of PHONE_CLASSES) body.toggleClass(name, phone);
}

/** The last example leaving puts `body` back as the site had it. */
function leavePage(body: HTMLElement): void {
	mountedCount = Math.max(0, mountedCount - 1);
	if (mountedCount > 0) return;
	body.removeClass(...PHONE_CLASSES, ...THEME_CLASSES);
}

/**
 * The palette follows the site's own light and dark switch. On `body`, which is
 * what `theme.css`'s palette blocks key on, for the same reason the phone
 * classes are there.
 */
function setTheme(body: HTMLElement, dark: boolean): void {
	body.toggleClass('theme-dark', dark);
	body.toggleClass('theme-light', !dark);
}

/**
 * A component's `resource`, answered from the example's own pictures and from
 * nothing else: the target as the note names it, to the site's own file under
 * its base path. Any other target is null, which a component draws as a
 * picture the vault does not hold. Same origin, so no request leaves the site.
 */
export function pictureResource(
	pictures: Example['pictures'],
	withBase: (path: string) => string,
): (target: string) => string | null {
	return (target) => {
		const path = pictures?.[target];
		return path === undefined ? null : withBase(path);
	};
}

/** The reader's place a component asks the view to hold, and the callbacks that move it. */
type Posture = Pick<
	RenderContext,
	| 'activeTab'
	| 'onActivateTab'
	| 'openRecords'
	| 'onToggleRecord'
	| 'collapsedGroups'
	| 'onToggleGroup'
	| 'heldEntry'
	| 'onHoldEntry'
	| 'placementNotice'
	| 'onPlacementNotice'
>;

/**
 * Where the reader is on the example, held for the page's life as the sheet view
 * holds it for a note: which tab is open, which records are open and which
 * groups are collapsed, by component id. Without it every redraw a commit makes
 * starts over, so editing an opened record would close it and a Tab set would
 * fall back to its first tab.
 *
 * Nothing is stored, and a reload starts over. A copy of the harness's own
 * maps, kept here because folding the two into `src/standalone/` is a `src/`
 * change (`docs/BACKLOG.md`).
 */
export function readerPosture(): (id: string) => Posture {
	const activeTab = new Map<string, number>();
	const openRecords = new Map<string, Set<number>>();
	const collapsedGroups = new Map<string, Set<string>>();
	// The sorted-list pairs are the views' own (D10, D11), not a copy.
	const sortedEntries = new ReaderPosture();
	/** A held set with one member added or taken away. */
	const toggle = <T>(held: Map<string, Set<T>>, id: string, member: T, on: boolean): void => {
		const set = held.get(id) ?? new Set<T>();
		if (on) set.add(member);
		else set.delete(member);
		held.set(id, set);
	};
	return (id) => ({
		activeTab: activeTab.get(id),
		onActivateTab: (index: number) => activeTab.set(id, index),
		openRecords: [...(openRecords.get(id) ?? [])],
		onToggleRecord: (index: number, open: boolean) => toggle(openRecords, id, index, open),
		collapsedGroups: [...(collapsedGroups.get(id) ?? [])],
		onToggleGroup: (key: string, collapsed: boolean) => toggle(collapsedGroups, id, key, collapsed),
		...sortedEntries.sortedEntriesFor(id),
	});
}

/** The sort pair a component's context carries, or nothing. */
type Sorting = Pick<RenderContext, 'sortKeys' | 'onSort'>;

/**
 * The reader's sort on an example that offers one (`Example['sort']`), held in
 * memory for the page's life, starting from the keys the example names: the
 * sheet view's own store over a storage that keeps nothing, so a reload starts
 * from the note's order again (`docs/features/sorted-entries.md` D14). An
 * example that offers none gets no pair, and so no button.
 */
export function exampleSort(example: Example): (id: string) => Sorting {
	const keys = example.sort;
	if (keys === undefined) return () => ({});
	const store = new SortStore(seededSortStorage(example.layoutName, keys));
	const ids = (): string[] => walkLayout(layoutOf(example).components).map((entry) => entry.config.id);
	return (id) => store.contextFor(example.layoutName, id, ids);
}

/**
 * `withBase` is VitePress's, handed in by the component rather than imported
 * here, so this module and its test stay clear of VitePress's client runtime.
 */
export function mountExample(
	sheet: HTMLElement,
	noteHost: HTMLElement,
	name: string,
	dark: boolean,
	withBase: (path: string) => string = (path) => path,
): MountedExample {
	const body = sheet.ownerDocument.body;
	const example = exampleNamed(name);
	if (example === undefined) {
		sheet.createEl('p', { cls: 'sheetsmith-docs-missing', text: `No example is called "${name}".` });
		return { setDark: () => undefined, destroy: () => undefined };
	}

	enterPage(body);
	setTheme(body, dark);

	const layout = layoutOf(example);
	const bodies = bodiesOf(example);
	const live = readSections(layout.components, bodies);
	const headlineFit = createHeadlineFit(resizeObserverOf(sheet));
	const resource = pictureResource(example.pictures, withBase);
	const posture = readerPosture();
	const sorting = exampleSort(example);

	const disclosure = noteHost.createEl('details');
	disclosure.createEl('summary', { text: 'What the note holds now' });
	const noteCode = disclosure.createEl('pre').createEl('code');

	let root: HTMLElement | null = null;
	const draw = (): void => {
		// The view's own focus and scroll carried across the rebuild a commit
		// makes, as the harness and the sheet view both do.
		const before = root?.isConnected === true ? root : null;
		const focus = before === null ? null : capturePosture(before);
		sheet.replaceChildren();
		root = drawSheet(sheet, {
			layout,
			live,
			bodies,
			headlineFit,
			redraw: draw,
			extras: ({ config }) => ({ resource, ...posture(config.id), ...sorting(config.id) }),
		});
		if (focus !== null) restorePosture(root, focus);
		noteCode.setText(noteText(example, bodies));
	};
	draw();

	return {
		setDark: (next) => setTheme(body, next),
		destroy: () => {
			headlineFit.disconnect();
			sheet.replaceChildren();
			noteHost.replaceChildren();
			leavePage(body);
		},
	};
}
