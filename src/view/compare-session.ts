/*
 * One open sheet's compare with a snapshot (`docs/features/snapshot-compare.md`):
 * entering and leaving it, drawing the sheet in it, stepping through its marked
 * places, **Marked | Clean**, the Changes list, Esc, the compared snapshot's own file events, and the
 * stuck line's lower rule.
 *
 * **Its own module rather than in `sheet-view.ts`** (`docs/PATTERNS.md` §8):
 * the view is the sheet's lifecycle and its writes, and a compare is a second
 * way of drawing that writes nothing. What stays in the view is what has to:
 * the save and commit guards that refuse a write while this is on, the render
 * branch that hands it the parsed note and today's layout, and the `history`
 * action, which the view owns and this only asks to repaint and focus.
 *
 * **Switching while comparing is one act, whichever door starts it**
 * (`docs/features/snapshot-switcher.md` §2): the banner's switch and a row of
 * the snapshots window both call `enter`, and `enter` carries the mode, open
 * tabs, collapsed groups and the banner itself across, and starts the step
 * and open records afresh, wherever a compare is already on. The
 * rule is here once so the two doors cannot drift apart.
 *
 * **The view keeps every registration** (`register`): the vault events and the
 * scroll listener are registered through the view's own `registerEvent` and
 * `registerDomEvent`, so unloading the view still cleans them up. Held by the
 * view only: not in `getState`, never written, gone with the leaf.
 */

import { type App, type Component, type KeymapEventHandler, Notice, type Scope, TAbstractFile, TFile } from 'obsidian';
import { TEXT } from '../en';
import { snapshotsOf } from '../snapshot-scan';
import type { CharacterNote } from '../parse/character';
import type { Layout } from '../parse/layout';
import type { LinkContext } from '../types';
import { closePopover, popoverOpen, showPopover } from '../ui/popover';
import { anchoredPanelHolding, closeAnchoredPanel, openAnchoredPanelKey } from '../ui/anchored-panel';
import { changeCount, CHANGES_LIST_KEY, stepWords } from './compare-changes';
import { CompareBanner, CompareBannerOptions, CompareChrome, drawCompareChrome, markStuck } from './compare-chrome';
import { applyCompareMarks, ComparePlace, nowText, openAround, publishedAt } from './compare-decorations';
import { ComparableSnapshot, planCompare, readComparable } from './compare-plan';
import { freezeControls, Frozen } from './freeze-controls';
import type { HeadlineFit } from './headline-fit';
import type { SwitchFit } from './switch-fit';
import type { MarkdownPasses } from './markdown-pass';
import { noteResourceUrl } from './note-links';
import { pickTagText } from './placement-decorations';
import { ReaderPosture } from './reader-posture';
import { computeSheet, drawSheetGrid } from './sheet-draw';
import { snapshotLabel } from './snapshot-banner';

/** What a blocked press says while comparing, once per render. */
export const COMPARE_BLOCKED = `Comparing with a snapshot, so nothing on the sheet changes. Select ${TEXT.backToNow} to edit.`;

/** What a pick of a snapshot deleted since the list was read says. */
export const SNAPSHOT_GONE = 'That snapshot no longer exists.';

/** The view a compare is drawn in, as far as a compare needs it. */
export interface CompareHost {
	readonly app: App;
	/** The view's content, its scroller and the root a compare draws into. */
	readonly contentEl: HTMLElement;
	/** The view's scope, where Esc is registered while comparing. */
	scope(): Scope | null;
	/** The character note's path, for resources a component draws. */
	path(): string;
	/** The character note, whose snapshots the banner's switch lists. */
	character(): TFile | null;
	/** Write any pending edit, so it is "now" in the comparison. */
	flushSave(): Promise<void>;
	/** Draw the sheet again, which draws the compare while one is on. */
	renderSheet(): Promise<void>;
	/** The `history` action in the accent and named *Back to now*, or not. */
	paintHistory(comparing: boolean): void;
	/** Focus the `history` action, where a reader left by it. */
	focusHistory(): void;
	/** A sentence in the view's own live region and in a notice. */
	say(sentence: string): void;
}

/** What a compare registers through, so the view owns every cleanup. */
export type CompareRegistrar = Pick<Component, 'registerEvent' | 'registerDomEvent'>;

/** What one render hands a compare to draw with. */
export interface CompareDraw {
	note: CharacterNote;
	layout: Layout;
	link: LinkContext;
	renderMarkdown: ReturnType<MarkdownPasses['begin']>;
	headlineFit: HeadlineFit;
	/** The view's refit of the banner's switch: its name column, ended at the name's ellipsis. */
	switchFit: SwitchFit;
}

/** One compare's state. */
interface Session {
	file: TFile;
	snapshot: Extract<ComparableSnapshot, { ok: true }>;
	/**
	 * Compare's own posture, never the sheet's: a struck record inserted into
	 * the drawn data shifts every record position after it, so a shared posture
	 * would open the wrong records on both sides of **Back to now**.
	 */
	posture: ReaderPosture;
	hidden: boolean;
	/** The place last stepped to, or null before the reader steps. */
	step: number | null;
	/** The places this render marked, in reading order. */
	places: ComparePlace[];
	chrome: CompareChrome | null;
	/** The banner the last draw made, kept across every redraw of this compare. */
	banner: CompareBanner | null;
	frozen: Frozen | null;
	escape: KeymapEventHandler | null;
	/** Whether the next render announces the compare it draws. */
	announce: boolean;
}

/** One sheet's compare, on or off. */
export class SheetCompare {
	/** The compare this sheet is in, or null on the live sheet. */
	private session: Session | null = null;

	constructor(private readonly host: CompareHost) {}

	/**
	 * The compared snapshot's own events, explicit rather than leaned on the
	 * base class for (`docs/BACKLOG.md`, "The sheet leans on the base class's
	 * vault event"): each does nothing unless this sheet compares with it. And
	 * the line's lower rule, shown only while it is stuck: passive, and a no-op
	 * on a sheet that is not comparing, which draws no line.
	 */
	register(registrar: CompareRegistrar): void {
		const { vault } = this.host.app;
		registrar.registerEvent(vault.on('modify', (file) => void this.onSnapshotModified(file)));
		registrar.registerEvent(vault.on('delete', (file) => this.onSnapshotDeleted(file)));
		registrar.registerEvent(vault.on('rename', (file) => this.onSnapshotRenamed(file)));
		const root = this.host.contentEl;
		registrar.registerDomEvent(root, 'scroll', () => markStuck(root), { passive: true });
	}

	/** Whether this sheet is comparing. */
	get active(): boolean {
		return this.session !== null;
	}

	/** The snapshot this sheet compares with, or null. */
	get file(): TFile | null {
		return this.session?.file ?? null;
	}

	/**
	 * What a redraw must leave in place: the compare's banner, whose switch
	 * keeps focus only by never being removed. Null on a live sheet, which the
	 * view empties whole.
	 */
	kept(): HTMLElement | null {
		return this.session?.banner?.banner ?? null;
	}

	/** Whether **Changes** held focus when the view began its last rebuild. */
	private changesHeld = false;

	/**
	 * Read before the view removes the controls line: whether **Changes** has
	 * focus, which the draw after puts back on the new one, or, where that is
	 * *No changes* drawn as text, on the switch (design wave, D3). A node
	 * removed with focus on it leaves focus nowhere.
	 */
	beforeRebuild(): void {
		const changes = this.session?.chrome?.changes ?? null;
		this.changesHeld = changes !== null && changes.isConnected && changes.ownerDocument.activeElement === changes;
	}

	/**
	 * Put this sheet into compare with `file`, or switch the compare to it.
	 * Returns null once it has, or the sentence saying why it cannot, for the
	 * snapshots window to show under the row
	 * (`docs/features/snapshot-compare.md` § Entering compare).
	 *
	 * **A pending edit is written first**, so a value typed a moment before is
	 * the reader's and is "now" in the comparison: nothing is held unsaved
	 * across a compare, which saves nothing.
	 */
	async enter(file: TFile): Promise<string | null> {
		// Asked of the vault, since a pick may name a file deleted since the
		// banner read its list.
		if (this.host.app.vault.getAbstractFileByPath(file.path) !== file) return SNAPSHOT_GONE;
		const snapshot = readComparable(await this.host.app.vault.read(file));
		if (!snapshot.ok) return snapshot.error;
		await this.host.flushSave();
		const scope = this.host.scope();
		const held = this.session;
		if (held !== null) {
			held.frozen?.release();
			if (held.escape !== null) scope?.unregister(held.escape);
			// Records are keyed by position, which the new snapshot's struck
			// records shift; tabs and groups by component id, which they do not.
			held.posture.forgetRecords();
		}
		const session: Session = {
			file,
			snapshot,
			// A switch keeps the reader's tabs, groups, mode and banner; the
			// step describes the old snapshot's places and goes.
			posture: held?.posture ?? new ReaderPosture(),
			hidden: held?.hidden ?? false,
			step: null,
			places: [],
			chrome: null,
			banner: held?.banner ?? null,
			frozen: null,
			escape: null,
			announce: true,
		};
		session.escape =
			scope?.register([], 'Escape', () => {
				// A popover or a panel open takes the key first; the popover's own
				// Esc stops, and this is the backstop for any order the app's
				// keymap runs in.
				if (popoverOpen() || openAnchoredPanelKey() !== null) return true;
				void this.leave('view');
				return false;
			}) ?? null;
		this.session = session;
		this.host.paintHistory(true);
		await this.host.renderSheet();
		return null;
	}

	/**
	 * Back to now: redraw from the text the view holds, write nothing, close any
	 * open popover, and put focus back on the history icon where the reader left
	 * by it, or on the view.
	 */
	async leave(by: 'history' | 'view', redraw = true): Promise<void> {
		const session = this.session;
		if (session === null) return;
		this.session = null;
		session.frozen?.release();
		if (session.escape !== null) this.host.scope()?.unregister(session.escape);
		closePopover();
		closeList(this.host.contentEl.ownerDocument);
		const root = this.host.contentEl;
		root.removeClass('sheetsmith-comparing', 'sheetsmith-marks-hidden');
		this.host.paintHistory(false);
		if (!redraw) return;
		await this.host.renderSheet();
		if (by === 'history') this.host.focusHistory();
		else this.focusView();
	}

	/**
	 * Focus back on **Changes** after a redraw, or, where it is now *No changes*
	 * as text, which takes no focus, on the banner's switch, the control before
	 * it; on the view where the banner draws a plain label.
	 */
	private focusChanges(chrome: CompareChrome): void {
		if (chrome.changesPressable()) {
			chrome.changes.focus();
			return;
		}
		const select = chrome.banner.switcher()?.select ?? null;
		if (select !== null) select.focus({ preventScroll: true });
		else this.focusView();
	}

	/** Focus on the view itself, where a control that held it has gone. */
	private focusView(): void {
		const root = this.host.contentEl;
		if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
		root.focus({ preventScroll: true });
	}

	/**
	 * The sheet in compare: today's layout draws, the snapshot's frozen layout
	 * computes, and the note's own sheet computes beside it, never drawn, for
	 * the popovers' *Now* (`docs/features/snapshot-compare.md` § What the sheet
	 * draws). The chrome goes first, where the trigger bar would; the freeze
	 * covers the grid alone. Does nothing on the live sheet.
	 */
	draw({ note, layout, link, renderMarkdown, headlineFit, switchFit }: CompareDraw): void {
		const session = this.session;
		if (session === null) return;
		const root = this.host.contentEl;
		const { frozen, then } = session.snapshot;
		session.frozen?.release();
		root.addClass('sheetsmith-comparing');
		root.toggleClass('sheetsmith-marks-hidden', session.hidden);

		const plan = planCompare({ today: layout, frozen, now: note, then }, TEXT.addedSinceSnapshot);
		const now = computeSheet(note, layout);
		// **A redraw closes an open list**: its rows name the last draw's places.
		// Where focus was in it, it lands on the redrawn Changes button below.
		const listHeld = closeList(root.ownerDocument);
		const banner = this.bannerOptions(session);
		const label = snapshotLabel(banner.snapshot);
		const chrome = drawCompareChrome(root, {
			...banner,
			kept: session.banner,
			onSwitch: (picked) => void this.switchTo(picked),
			onSlotLost: () => this.focusView(),
			strip: plan.strip,
			places: () => session.places,
			onPrevious: () => this.step(-1),
			onNext: () => this.step(1),
			onStepTo: (index) => this.stepTo(index),
			onToggleHide: () => this.toggleMarks(),
			onBack: () => void this.leave('view'),
		});
		// The switch drawn or kept, where the label is not plain.
		switchFit.watch(root);

		const path = this.host.path();
		const { grid } = drawSheetGrid(root, {
			note: then,
			layout: frozen,
			link,
			renderMarkdown,
			headlineFit,
			posture: session.posture,
			context: () => ({
				// The freeze's backstop: a control that reports anything reports
				// it to nowhere, since nothing saves while comparing.
				onChange: () => undefined,
				resource: (target) => noteResourceUrl(this.host.app, target, path),
			}),
			draw: { components: plan.components, entries: plan.drawn },
		});

		const { places } = applyCompareMarks(grid, plan.compared);
		session.places = places;
		session.chrome = chrome;
		session.banner = chrome.banner;
		if (session.step !== null && session.step >= places.length) session.step = null;
		chrome.setCount({ total: places.length, step: session.step, hidden: session.hidden });
		chrome.setHidden(session.hidden);
		session.frozen = freezeControls(
			grid,
			() => chrome.live.setText(COMPARE_BLOCKED),
			(target) => {
				const hit = publishedAt(target);
				if (hit === null) return false;
				showPopover(hit.host, nowText(now.env.sheet(hit.name), hit.host.textContent ?? ''));
				return true;
			},
		);
		if (session.announce) {
			session.announce = false;
			chrome.live.setText(`Comparing with ${label}: ${changeCount(places.length).toLowerCase()}.`);
		}
		const changesHeld = listHeld || this.changesHeld;
		this.changesHeld = false;
		if (changesHeld) this.focusChanges(chrome);
		// A redraw keeps the scroll, so the line may already be stuck.
		markStuck(root);
	}

	/**
	 * A pick from the banner's switch: the compare switches to it, or, where
	 * it cannot, stays where it was with the switch put back on the compared
	 * snapshot, and says why in the banner and a notice. Nothing is redrawn on
	 * a refusal, and focus never left the switch.
	 */
	private async switchTo(file: TFile): Promise<void> {
		const refused = await this.enter(file);
		const session = this.session;
		if (refused === null || session === null) return;
		// The list read again, so a file deleted since the draw loses its option.
		session.banner?.update(this.bannerOptions(session));
		session.chrome?.live.setText(refused);
		new Notice(refused);
	}

	/**
	 * What heads the banner for `session`. The character's snapshots are read
	 * at each call, a cache read per note as the window reads them on open, so
	 * a snapshot taken or deleted elsewhere shows at the next draw.
	 */
	private bannerOptions(session: Session): CompareBannerOptions {
		const character = this.host.character();
		return {
			snapshot: { fields: session.snapshot.fields, basename: session.file.basename },
			compared: session.file,
			snapshots: character === null ? [] : snapshotsOf(this.host.app, character),
		};
	}

	/** Step to the next or the previous marked place, wrapping at the ends. */
	private step(by: 1 | -1): void {
		const session = this.session;
		if (session === null) return;
		const total = session.places.length;
		if (total === 0) return;
		this.stepTo(session.step === null ? (by === 1 ? 0 : total - 1) : (session.step + by + total) % total);
	}

	/**
	 * Step to the marked place at `at`: open what holds it, scroll it to the
	 * middle and focus it. **Previous**, **Next** and a row of the Changes list
	 * all come here, so the three cannot step differently.
	 */
	private stepTo(at: number): void {
		const session = this.session;
		if (session === null || session.hidden) return;
		const total = session.places.length;
		if (at < 0 || at >= total) return;
		session.step = at;
		const place = session.places[at]?.element;
		if (place === undefined) return;
		openAround(place);
		place.setAttribute('tabindex', '-1');
		const still = place.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
		place.scrollIntoView?.({ block: 'center', behavior: still === false ? 'smooth' : 'auto' });
		place.focus({ preventScroll: true });
		session.chrome?.setCount({ total, step: at, hidden: false });
		// Announced politely, beside the focus move: *Change 3 of 10*.
		session.chrome?.live.setText(stepWords(at, total));
	}

	/**
	 * **Marked | Clean**: one class on the view, and no redraw. The radio
	 * names the mode; the region says what it did.
	 */
	private toggleMarks(): void {
		const session = this.session;
		if (session === null) return;
		session.hidden = !session.hidden;
		this.host.contentEl.toggleClass('sheetsmith-marks-hidden', session.hidden);
		session.chrome?.setHidden(session.hidden);
		session.chrome?.setCount({ total: session.places.length, step: session.step, hidden: session.hidden });
		session.chrome?.live.setText(session.hidden ? 'Marks hidden' : 'Marks shown');
		// A form's tag shows or hides with the flip, so its text is picked again.
		pickTagText(this.host.contentEl);
	}

	/** The compared snapshot edited (a link updated, a hand edit): redraw against it. */
	private async onSnapshotModified(file: TAbstractFile): Promise<void> {
		const session = this.session;
		if (session === null || file !== session.file || !(file instanceof TFile)) return;
		const snapshot = readComparable(await this.host.app.vault.read(file));
		if (this.session !== session) return;
		if (!snapshot.ok) {
			await this.leave('view');
			this.host.say(`${snapshot.error} The sheet is back to now.`);
			return;
		}
		session.snapshot = snapshot;
		await this.host.renderSheet();
	}

	/** The compared snapshot deleted: back to now, and said. */
	private onSnapshotDeleted(file: TAbstractFile): void {
		if (this.session === null || file !== this.session.file) return;
		void this.leave('view');
		this.host.say('The snapshot was deleted, so the sheet is back to now.');
	}

	/** The compared snapshot renamed: the compare follows the file, redrawn for its name. */
	private onSnapshotRenamed(file: TAbstractFile): void {
		if (this.session === null || file !== this.session.file) return;
		void this.host.renderSheet();
	}
}

/**
 * Close the Changes list where it is the open panel, and say whether focus
 * was in it, so a redraw can put it on the new Changes button.
 */
function closeList(doc: Document): boolean {
	if (openAnchoredPanelKey() !== CHANGES_LIST_KEY) return false;
	const active = doc.activeElement;
	const held = active !== null && anchoredPanelHolding(active) === CHANGES_LIST_KEY;
	closeAnchoredPanel();
	return held;
}
