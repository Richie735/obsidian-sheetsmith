import {
	App,
	HoverPopover,
	type Menu,
	Notice,
	Scope,
	TextFileView,
	TFile,
	type ViewState,
	WorkspaceLeaf,
} from 'obsidian';
import { getComponent } from '../components';
import { closePopover } from '../ui/popover';
import { closeAnchoredPanel, dropDetachedAnchoredPanel } from '../ui/anchored-panel';
import { offerUndo } from '../ui/undo-notice';
import {
	appendModifierDefinition,
	hasLayouts,
	layoutFileFor,
	layoutNotFound,
	loadLayout,
} from '../layouts';
import { TEXT } from '../en';
import { pickLayout } from '../layout-picker';
import type SheetsmithPlugin from '../main';
import {
	applySectionWrites,
	CharacterNote,
	CharacterParseError,
	parseCharacter,
	serialiseCharacter,
	withLayoutName,
} from '../parse/character';
import {
	applyPromotedFields,
	parsePromotedFields,
	PromotedFieldRefusal,
} from '../parse/promoted-fields';
import { modifierTargetSource } from '../formula/modifier-targets';
import { FormulaEnv } from '../formula/resolve';
import { compendiumNames, compendiumSystem, Layout, serialiseLayout } from '../parse/layout';
import {
	CompendiumContext,
	ComponentConfig,
	ComponentDefinition,
	LinkContext,
	PromoteResult,
	TypedEffect,
} from '../types';
import { capturePosture, restorePosture } from './sheet-posture';
import { attachFileSuggest, FileSuggest } from './file-suggest';
import { MarkdownPasses } from './markdown-pass';
import { noteLinkContext, noteResourceUrl } from './note-links';
import { showAsMarkdown } from './open-as-markdown';
import { openSnapshots } from '../snapshot-modal';
import { renderMissingLayout } from './missing-layout';
import { openResetConfirmation } from './reset-confirmation';
import { TriggerContext, triggerContext } from './trigger-context';
import { triggerMenu } from './trigger-menu';
import { boundTo, planTrigger, TriggerPlan } from './reset-plan';
import { attachTextSuggest, TextSuggest } from './text-suggest';
import { attachFormulaSuggest, FormulaSuggest } from '../editor/formula-suggest';
import { layoutVocabulary } from '../formula/vocabulary';
import { pickTagText } from './placement-decorations';
import { retireFingerRuns, writeFingerRuns } from '../interaction/commit-window';
import { createHeadlineFit, HeadlineFit, resizeObserverOf } from './headline-fit';
import { createSwitchFit, SwitchFit } from './switch-fit';
import { grantEndEdits, RecordedGrants, recordedActiveGrants } from './grant-ends';
import { ReaderPosture } from './reader-posture';
import { sortStoreFor } from './sort-store';
import { drawSheetGrid, PreparedComponent, SheetDrawOptions } from './sheet-draw';
import { sheetTrial } from './sheet-trial';
import { FunctionLibrary } from '../formula/expression';
import { SheetCompare } from './compare-session';
import { compendiumContext, PickRefusal } from './compendium-context';
import { openCompendiumEditor } from './compendium-editor-view';
import { openLayoutEditorOn } from './open-layout-editor';
import { VIEW_TYPE_SHEET } from './sheet-view-type';

/**
 * What a leaf is asked for in order to show `path` as a sheet.
 *
 * Three callers now — auto-open, **Open as sheet**, and a character just
 * created — which is `docs/PATTERNS.md` §1's third-consumer rung. What makes it
 * worth a name rather than three object literals is that **the compiler cannot
 * check the half that matters**: `ViewState.state` is a
 * `Record<string, unknown>`, so `{ path }` or `{ filePath }` in place of
 * `{ file }` type-checks perfectly, and then the leaf closes without a word:
 * on 1.15.0 `FileView.setState` sets `close` where no file loaded. One spelling,
 * in the module that owns the view type it names.
 *
 * `SheetView.openAsMarkdown` builds the same shape with `type: 'markdown'` and
 * is deliberately not folded in: that is the app's own view type rather than
 * this plugin's, it has one call site, and a helper taking the type as an
 * argument would no longer be able to say "sheet" in its name.
 */
export function sheetViewState(path: string): ViewState {
	return { type: VIEW_TYPE_SHEET, state: { file: path } };
}

/**
 * The sheets currently on screen, in every leaf of this view type.
 *
 * One `getLeavesOfType` and one `instanceof`, named because two modules walk
 * them now: the layout editor pane after it writes a layout, and
 * `layout-file-events.ts` after a layout file is created, renamed or deleted
 * anywhere. **The `instanceof` is the load-bearing half** — a leaf of this type
 * can hold a deferred view, which is not a `SheetView` and has none of its
 * methods — and a copy that dropped it would throw on the first restored
 * workspace.
 */
export function openSheetViews(app: App): SheetView[] {
	const sheets: SheetView[] = [];
	for (const leaf of app.workspace.getLeavesOfType(VIEW_TYPE_SHEET)) {
		if (leaf.view instanceof SheetView) sheets.push(leaf.view);
	}
	return sheets;
}

/**
 * A warning naming the components it affected, one per line.
 *
 * A list rather than a sentence. These messages are read to be counted and
 * checked against the sheet — which pools did not reset, which sections did
 * not save — and several names run together with semicolons is a sentence to
 * parse before the question can be answered. One per line also survives a
 * long reason on each: a failure carries the formula's own explanation, and
 * two of those in one paragraph is unreadable.
 */
function warn(heading: string, items: readonly string[]): void {
	new Notice(
		createFragment((fragment) => {
			fragment.appendText(heading);
			fragment.createEl('ul', { cls: 'sheetsmith-affected' }, (list) => {
				for (const item of items) list.createEl('li', { text: item });
			});
		}),
	);
}

/**
 * What the sheet says about a promoted property it could not write (SPEC §9).
 *
 * **The only thing the sheet ever says about a promoted field**, and it goes
 * through the channel this view already has for a write that did not land — the
 * `Notice` `applyEdits` fires when a section could not be saved. `docs/UI.md`
 * §10 wants failure in place and there is no place: a promoted property belongs
 * to the layout rather than to a component, so no card is the right one to draw
 * it on, and every card renders exactly as it would have.
 *
 * Outside the class because it reads no view state, which is what lets it be
 * driven directly — the same reason `resetSummary` in `reset-confirmation.ts` is
 * a function.
 */
export function promotedFieldMessage(refusal: PromotedFieldRefusal): string {
	return refusal.property === undefined
		? `Sheetsmith could not write this note's promoted properties: ${refusal.reason}`
		: `Sheetsmith could not write the property "${refusal.property}": ${refusal.reason}`;
}

/**
 * Sheet view. Renders a character note against its layout, and writes
 * component edits back into the note body. All writes go through the parse
 * layer, so untouched sections stay byte-identical.
 */
export class SheetView extends TextFileView {
	private plugin: SheetsmithPlugin;
	/** Generation counter; a render that awaits and comes back stale bails. */
	private renderId = 0;
	/** Closed: a render a last write started still saves, and watches nothing. */
	private closed = false;
	/**
	 * Whether this view holds an edit the file does not.
	 *
	 * The plugin's own answer to a question `TextFileView` does not expose:
	 * `requestSave` is a bare debouncer with no `isPending`, so the only party
	 * that can know an edit is outstanding is the one that made it. Raised by
	 * `commit`, which is the single `requestSave` call site, and lowered
	 * wherever `data` stops being the reader's — a completed `save`, either
	 * door into `setViewData`, and `clear`.
	 */
	private pendingSave = false;
	/**
	 * Where a hover preview opened from one of this sheet's links lives.
	 *
	 * Declared because the view hands itself to `hover-link` as the popover's
	 * parent, and a parent is the thing that owns one: only `MarkdownView`
	 * declares this, so a `TextFileView` passing itself was promising an
	 * interface it did not implement and Page preview was assigning onto an
	 * object with no place for it.
	 */
	hoverPopover: HoverPopover | null = null;
	/**
	 * Which tab, records and groups the reader has open, and the sentences a
	 * component holds, by component id (`reader-posture.ts`).
	 * Here rather than in the component, because the sheet re-renders on every
	 * committed edit; dropped when the leaf moves to another file.
	 */
	private posture = new ReaderPosture();

	/**
	 * This sheet's compare with a snapshot, on or off (`compare-session.ts`).
	 * The view keeps the guards that refuse a write while it is on, the render
	 * branch that hands it what to draw, and the `history` action.
	 */
	private compare: SheetCompare;
	/** The `history` header action, which leaves a compare while one is on. */
	private historyAction: HTMLElement;

	/**
	 * **Reset triggers**, the header action whose menu lists every declared
	 * trigger (`docs/features/placed-trigger-buttons.md` § The header action).
	 * Hidden by every render that cannot offer one; shown by a live render of a
	 * layout declaring any.
	 */
	private triggerAction: HTMLElement;

	/**
	 * The latest live render's triggers and its press, which the menu is built
	 * from at the press; null where the render on screen offers none.
	 */
	private triggers: TriggerContext | null = null;
	/**
	 * A polite live region outside the drawn content, which survives the redraw
	 * leaving a compare, so the sentence saying why it left is still heard.
	 */
	private viewLive: HTMLElement;
	/** Whether the last render found today's layout, which a compare needs. */
	private layoutReady = false;

	/**
	 * What the last render knew about grants with spent records, so an edit that
	 * ends one clears its record in the same write
	 * (`docs/features/granted-temporary-points.md` D7). Null before a render and
	 * after a file change, and empty where nothing has a record, so an edit on
	 * such a sheet builds no second walk.
	 */
	private grants: {
		layout: Layout;
		library: FunctionLibrary;
		recorded: readonly RecordedGrants[];
	} | null = null;
	/**
	 * The lifecycle of markdown a component asked the app to draw.
	 *
	 * Here rather than in the component that wants it, because
	 * `MarkdownRenderer.render` needs an `App` and a parent `Component` and a
	 * component has neither — it takes a callback on its `RenderContext`, on
	 * `link`'s own terms. Bounded by this view, so closing the leaf unloads
	 * whatever the last render left loaded.
	 */
	private markdown: MarkdownPasses;
	/**
	 * The one `ResizeObserver` this view owns, keeping every headline's cut
	 * state true as the sheet is resized (`view/headline-fit.ts`). Made on the
	 * first render, from the window the sheet is drawn in, and disconnected
	 * before every rebuild and when the view closes.
	 */
	private headlineFit: HeadlineFit | null = null;
	/**
	 * The second observer this view owns: a compare banner switch's name
	 * column, refit as the heading is resized (`view/switch-fit.ts`), and on
	 * the workspace's `css-change`. The same lifecycle as `headlineFit`: made
	 * on the first compare draw, disconnected before every rebuild (which is
	 * how leaving a compare drops it), on a file change and on close.
	 */
	private switchFit: SwitchFit | null = null;
	/**
	 * Every vault file suggester attached during the render in progress.
	 *
	 * `editor/layout-editor.ts`'s own precedent for `FormulaSuggest`, one render
	 * loop over: an input removed mid-focus fires no `blur`, so nothing else
	 * would close a popup left open across a rebuild, and this view rebuilds far
	 * more often than that editor pane does — on every committed edit to any
	 * component on the sheet, not only on a layout change
	 * (`docs/features/picture-fit-and-suggest.md`).
	 */
	private fileSuggests: FileSuggest[] = [];
	/**
	 * The group-name type-aheads standing on the sheet, held and closed exactly
	 * as `fileSuggests` is and for the same reason: an input removed mid-focus
	 * fires no `blur`, and this view rebuilds on every committed edit.
	 */
	private textSuggests: TextSuggest[] = [];
	/**
	 * The formula suggesters on fields holding an expression a component keeps
	 * in the note — a record's ceiling (`docs/features/record-ceiling-formula.md`)
	 * — held and closed as `fileSuggests` is, for the same reason.
	 */
	private formulaSuggests: FormulaSuggest[] = [];
	/**
	 * What the note is expected to hold when the offered undo is pressed.
	 *
	 * A box rather than the string `offerUndo` used to close over, because the
	 * text a trigger leaves is **not** the text the note ends up holding: the
	 * reset's own render writes the promoted properties the reset moved (SPEC §9),
	 * and it does so a turn later, after `applyPlan` has already finished
	 * synchronously. Measured: `applyEdits` → `commit` → `void renderSheet()`
	 * returns before the render awaits its layout, so the snapshot was always the
	 * pre-promotion text, `restoreDocument`'s guard always failed, and **Undo**
	 * answered "this note has changed since the reset" on every layout that
	 * promotes a value a reset moves — current HP, spell slots — which is this
	 * feature's own motivating case.
	 *
	 * Carried forward by `commit` and only where the plugin is writing its own
	 * output on top of exactly the text this box holds. A *reader's* edit lands
	 * through the redrawing branch and never advances it, which is what keeps an
	 * undo from swallowing an edit made while the offer was standing — and once
	 * the reader has edited, the box stops matching and stays stale, so the
	 * refusal happens for the reason it is for.
	 */
	private undoExpectation: { text: string } | null = null;

	/**
	 * Whether a trigger's confirmation is open, so a press while it is does
	 * nothing. **One press, one run** is the code's guarantee rather than the
	 * modal overlay's: on touch a second tap can land before the overlay has
	 * painted, and two confirmations for one trigger would plan twice and offer
	 * two undos (`docs/features/placed-trigger-buttons.md`, Pressing). Cleared
	 * when the modal goes, by **Apply**, **Cancel**, Escape or a press outside.
	 */
	private confirming = false;

	constructor(leaf: WorkspaceLeaf, plugin: SheetsmithPlugin) {
		super(leaf);
		this.plugin = plugin;
		// In the constructor body rather than as a field initialiser: `app` is the
		// base class's, and a field depending on one is an initialisation order a
		// reader has to know the class hierarchy to check.
		this.markdown = new MarkdownPasses(this, this.app);
		// Every sheet offers this, so it is added once and goes with the view. The
		// way back depends on the note, which is why it lives in `open-as-sheet.ts`.
		this.addAction('file-text', TEXT.openAsMarkdown, () => this.openAsMarkdown());
		// Added after, so it sits beside **Open as Markdown**: the app puts each
		// new action first (`docs/features/character-snapshots.md`).
		this.historyAction = this.addAction('history', TEXT.snapshots, () => {
			if (this.compare.active) void this.leaveCompare('history');
			else this.openSnapshots('list');
		});
		// Added last, so it sits first. Hidden until a render knows the layout
		// declares a trigger; `toggle` writes an inline `display`, which wins over
		// `.clickable-icon`'s own where the `hidden` attribute would not.
		this.triggerAction = this.addAction('flame-kindling', TEXT.resetTriggers, () =>
			this.openTriggerMenu(),
		);
		this.triggerAction.setAttribute('aria-haspopup', 'menu');
		this.triggerAction.toggle(false);
		// Esc leaves a compare, registered on entering and removed on leaving
		// (`enterCompare`), so the view answers it only where focus is in it.
		this.scope = new Scope(this.app.scope);
		this.viewLive = this.containerEl.createDiv({ cls: 'sheetsmith-sr-only' });
		this.viewLive.setAttribute('aria-live', 'polite');
		this.compare = new SheetCompare({
			app: this.app,
			contentEl: this.contentEl,
			scope: () => this.scope,
			path: () => this.file?.path ?? '',
			character: () => this.file,
			flushSave: () => this.flushSave(),
			renderSheet: () => this.renderSheet(),
			paintHistory: (on) => this.paintHistory(on),
			focusHistory: () => this.historyAction.focus(),
			say: (sentence) => this.say(sentence),
		});
		// Registered through the view, so unloading it removes them: the compared
		// snapshot's own file events and the stuck line's scroll listener.
		this.compare.register(this);
		// A theme or snippet change measures again what was measured against the
		// last theme, rather than waiting for a render: a form tag's text, picked
		// against the fill the theme drew (`placement-decorations.ts`,
		// `pickTagText`), and a compare switch's name column, ended where the
		// name's "…" ends in the theme's font, which a theme moves without
		// resizing the view its observer watches (`switch-fit.ts`).
		this.registerEvent(
			this.app.workspace.on('css-change', () => {
				pickTagText(this.contentEl);
				this.switchFit?.refit();
			}),
		);
	}

	/**
	 * Show this note as plain markdown, and remember the choice for the session
	 * so auto-open does not flip it back at its next arrival (`open-as-markdown.ts`).
	 * What the command, this view's action and its menu entry share.
	 */
	openAsMarkdown(): void {
		showAsMarkdown(this.plugin, this.leaf, this.file);
	}

	/**
	 * Words for the action, because its title is a tooltip a finger cannot raise.
	 * In `pane`, where a markdown view lists its own modes, and on either source,
	 * since a markdown view offers the same items for both.
	 */
	onPaneMenu(menu: Menu, source: string): void {
		super.onPaneMenu(menu, source);
		// At the top of the pane section while comparing, so the way back has
		// words here too: the history icon's name is a tooltip a finger cannot
		// raise. A phone does show header actions (1.15.1's header lets the title
		// give way, not an action), but only as icons.
		if (this.compare.active) {
			menu.addItem((item) =>
				item
					.setTitle(TEXT.backToNow)
					.setIcon('history')
					.setSection('pane')
					.onClick(() => void this.leaveCompare('view')),
			);
		}
		menu.addItem((item) =>
			item
				.setTitle(TEXT.openAsMarkdown)
				.setIcon('file-text')
				.setSection('pane')
				.onClick(() => this.openAsMarkdown()),
		);
		// The door a phone can read to the header action.
		menu.addItem((item) =>
			item
				.setTitle(TEXT.snapshots)
				.setIcon('history')
				.setSection('pane')
				.onClick(() => this.openSnapshots('list')),
		);
	}

	/**
	 * This character's snapshots modal, with the take row, focused on the
	 * newest snapshot or on the label field (`snapshot-modal.ts`). What the
	 * header action, the pane menu and both commands share.
	 */
	openSnapshots(focus: 'list' | 'label'): void {
		const file = this.file;
		if (!file) return;
		openSnapshots(this.plugin, file, {
			from: 'sheet',
			source: this,
			focus,
			compare: {
				offered: () => this.layoutReady,
				compared: () => this.compare.file,
				compareWith: (snapshot) => this.enterCompare(snapshot),
			},
		});
	}

	/** Whether this sheet is comparing with a snapshot, and which. */
	comparedSnapshot(): TFile | null {
		return this.compare.file;
	}

	/**
	 * Put this sheet into compare with `file`, or switch the compare to it:
	 * null once it has, or the sentence saying why not (`compare-session.ts`).
	 */
	enterCompare(file: TFile): Promise<string | null> {
		return this.compare.enter(file);
	}

	/** Back to now (`compare-session.ts`); `redraw` false where the view is going anyway. */
	leaveCompare(by: 'history' | 'view', redraw = true): Promise<void> {
		return this.compare.leave(by, redraw);
	}

	/** The history icon in the accent and named *Back to now* while comparing. */
	private paintHistory(on: boolean): void {
		this.historyAction.toggleClass('is-active', on);
		this.historyAction.toggleClass('sheetsmith-history-comparing', on);
		this.historyAction.setAttribute('aria-label', on ? TEXT.backToNow : TEXT.snapshots);
	}

	/** A sentence in the view's own live region and in a notice. */
	private say(sentence: string): void {
		this.viewLive.setText(sentence);
		new Notice(sentence);
	}

	getViewType(): string {
		return VIEW_TYPE_SHEET;
	}

	getDisplayText(): string {
		return this.file?.basename ?? 'Sheet';
	}

	getIcon(): string {
		return 'layout-grid';
	}

	getViewData(): string {
		return this.data;
	}

	/**
	 * Write only what this reader typed, and lower the flag once it has landed.
	 *
	 * **Not the thing that closes the debounce race, and an earlier draft of this
	 * comment claimed it was.** `requestSave` is typed `() => void` with no
	 * `cancel`, so a pending write cannot be called off and firing `save()` early
	 * does not discharge it — it still arrives about two seconds later. But the
	 * base class refuses it on its own: its `save` returns early when
	 * `lastSavedData === getViewData()`, and after a flush the view's text *is*
	 * what it last saved. The race is closed with or without this guard.
	 *
	 * What the guard buys is worth having anyway. It says the same thing in
	 * members the typings admit, rather than resting on a private field — the
	 * `Debouncer.cancel` the runtime object probably has was declined on that
	 * ground, as the suggestion popup's `suggestEl` was. It is assertable from
	 * outside, which `lastSavedData` is not, so the rule is checkable rather than
	 * merely argued. And it suppresses the redundant write `reload` would
	 * otherwise invite, since `reload` moves `data` without touching the
	 * platform's own bookkeeping — which is what keeps a modified time meaning
	 * something. **Nothing is lost by refusing**: the flag is down only when
	 * every edit this reader made is already on disk, `commit` being the one door
	 * into `data` that raises it and the only one the reader can reach.
	 *
	 * It also settles the close write in the same safe direction — a view holding
	 * text staler than its file no longer overwrites it on the way out, which is
	 * the pre-existing half of this that `docs/BACKLOG.md` records.
	 *
	 * The flag drops **after** `super.save()`, never before: a write that throws
	 * leaves the edit outstanding, which is what the flag is for.
	 */
	async save(clear?: boolean): Promise<void> {
		// Nothing saves while comparing (`docs/features/snapshot-compare.md` §
		// Read-only, and the save guard); entering wrote what was pending.
		if (this.compare.active) return;
		if (!this.pendingSave) return;
		await super.save(clear);
		this.pendingSave = false;
	}

	setViewData(data: string, clear: boolean): void {
		// What is drawn now came from other text, and a finger's steps on it must
		// not be written over this (`interaction/commit-window.ts`).
		if (clear || data !== this.data) retireFingerRuns(this.contentEl);
		this.data = data;
		/*
		 * **Only a new file means nothing is owed**, which is what `clear` says —
		 * `onLoadFile` calls the platform's loader with it set, an external-change
		 * update calls it unset. The difference is load bearing and an earlier
		 * draft of this lowered the flag either way, which quietly broke the
		 * platform's merge: a dirty view that has just had an external write
		 * merged into it is handed the *merged* text through this door, still owes
		 * a write of it, and is still `dirty` as far as the base class is
		 * concerned. Clearing the flag there left that merge unsaveable by the
		 * `save` below and lost it on close.
		 */
		if (clear) {
			this.pendingSave = false;
			// The app skips `clear()` where the last note had nothing to save, and a
			// panel a finger opened there would open on this note's number.
			this.posture.closeAdjusting();
		}
		void this.renderSheet();
	}

	clear(): void {
		// Detach all state from the outgoing file: stale text must never be
		// reported by getViewData, and an in-flight render for the previous
		// file must bail rather than repaint the emptied view.
		this.data = '';
		// And nothing is owed on the file being left. Were this to stay raised,
		// a flush arriving after a clear would write the empty string over a
		// note whose only fault was being open a moment ago.
		this.pendingSave = false;
		this.renderId++;
		this.posture.clear();
		// Another file in the leaf leaves a compare, which is per open sheet.
		void this.leaveCompare('view', false);
		this.grants = null;
		// An undo offered on the note being left has nothing to restore into.
		this.undoExpectation = null;
		// The outgoing note's embeds go with it: a transclusion loaded for the
		// file just closed has nothing left to be attached to.
		this.markdown.end();
		this.headlineFit?.disconnect();
		this.switchFit?.disconnect();
		this.contentEl.empty();
		// A popover and a modifier form both live on document.body, so emptying
		// this element does not reach either — they would be left pointing at a
		// cell of the file just closed. The form survives a *render*, deliberately,
		// which is why the file changing has to say so explicitly.
		closePopover();
		closeAnchoredPanel();
	}

	/**
	 * Another note in this leaf, or none. A finger's last taps are written into
	 * the note they were made on, before the base class saves it and lets it go.
	 * The base class clears the view only where it had something to save, so the
	 * old sheet can still be on screen, and tapped, while the next note is read.
	 */
	async onUnloadFile(file: TFile): Promise<void> {
		writeFingerRuns(this.contentEl);
		retireFingerRuns(this.contentEl);
		await super.onUnloadFile(file);
	}

	async onClose(): Promise<void> {
		// Before anything else: the sheet has left the document by now, and its
		// controls are about to.
		this.closed = true;
		writeFingerRuns(this.contentEl);
		void this.leaveCompare('view', false);
		this.headlineFit?.disconnect();
		this.switchFit?.disconnect();
		closePopover();
		closeAnchoredPanel();
	}

	/** Re-render from current data, e.g. after the layout file changed. */
	refresh(): void {
		void this.renderSheet();
	}

	/**
	 * Write what this view holds, if it is holding an edit nobody has saved.
	 *
	 * **`requestSave` is a two-second debounce** — that is what `obsidian.d.ts`
	 * calls it — so for two seconds after a reader leaves a cell, the value they
	 * typed exists only in `this.data`. Anything that scans the vault in that
	 * window reads a note without it, which is how a rename committed moments
	 * after an edit found no section to migrate and reported nothing
	 * (`docs/features/component-rename-migration.md` § Design, "Open sheets").
	 *
	 * **The question is this view's own dirt, never whether the file differs**,
	 * and the two come apart in exactly one direction — the destructive one. A
	 * note whose bytes moved because something *else* wrote it (a Markdown pane
	 * in a split on the same note, which `view/auto-open.ts`'s per-file override
	 * makes a supported state; Sync; another plugin; an earlier rename) differs
	 * from `this.data` while this view has nothing to contribute. Comparing bytes
	 * would call that a flush and write the *older* text over it, because no
	 * vault event ever told this view it was behind. Unsaved, that write waits
	 * for the reader's next edit or for the close; asked for on every rename, it
	 * would be forced on a note the reader never touched.
	 *
	 * So the flag is also what keeps the promise the mtime check in the vault
	 * fixture rests on: a sheet with nothing pending is not written, and there is
	 * no read here at all.
	 */
	async flushSave(): Promise<void> {
		writeFingerRuns(this.contentEl);
		// Straight to `save`, which owns the "only what this reader typed" rule
		// for every caller including the debounce. Repeating the flag test here
		// would be a second copy of a decision that has to hold in one place.
		await this.save();
	}

	/**
	 * Take the file's current contents as this view's, and redraw from them.
	 *
	 * **The other half of the flush above**, and the one the reader sees: nothing
	 * in this folder registers a vault event, so a note rewritten underneath an
	 * open sheet leaves `this.data` holding the text from before. `refresh()`
	 * re-renders *from that*, which after a rename means drawing the renamed
	 * component off a heading its own data no longer carries — a card that goes
	 * blank with its value still in the file. Worse than the blank: `getViewData`
	 * is what a save writes, so the next edit on that sheet, or closing it, puts
	 * the pre-rename heading back and orphans the data for good.
	 */
	async reload(): Promise<void> {
		if (!this.file) return;
		/*
		 * **A view holding an unsaved edit is left to the platform**, which does
		 * this better than a reload can. `TextFileView.onload` registers
		 * `vault.on('modify', this.onModify)` — the base class this extends owns a
		 * vault event even though nothing in `src/view/` registers one — and on a
		 * write to the open file it re-reads, and where the view is dirty it
		 * three-way merges the reader's text against it (base: what the view last
		 * saved) and says so: "…has been modified externally, merging changes
		 * automatically."
		 *
		 * Overwriting `data` here instead would throw the reader's keystroke away
		 * — a keystroke committed between the flush and this call is exactly the
		 * window — and lower the flag that would have saved it, which is worse
		 * than the staleness this method exists to fix and worse than doing
		 * nothing at all. The guard on `onModify` is `this.saving || file !==
		 * this.file`, and `flushSheets` awaits each save to completion before the
		 * migration writes, so `saving` is false by then and the handler is
		 * genuinely reached.
		 *
		 * The clean case — no unsaved edit, which is the ordinary one — still
		 * reloads here, and that is what step 4 is for.
		 */
		if (this.pendingSave) return;
		// Through `setViewData`, which is the one door the app itself uses to put
		// text into this view, and which renders. A second way in would be a
		// second answer to what loading a file means.
		this.setViewData(await this.app.vault.read(this.file), false);
	}

	/**
	 * Parse and load first, touch the DOM last: overlapping runs are routine
	 * (an edit commit, a layout-editor save, and an external modify can all
	 * land inside one vault read), so only the newest run may render, and the
	 * previous sheet stays visible until its replacement is ready.
	 */
	private async renderSheet(): Promise<void> {
		const run = ++this.renderId;
		const root = this.contentEl;
		root.addClass('sheetsmith-view');
		// Before anything is rebuilt, so no observer outlives the headlines it
		// watched, whichever exit below this render takes.
		this.headlineFit?.disconnect();
		this.switchFit?.disconnect();
		// Closed before anything else, so every exit below — an error message,
		// a missing layout, or the grid itself — starts from none standing,
		// whichever one the render before this took.
		for (const suggest of this.fileSuggests) suggest.close();
		this.fileSuggests = [];
		for (const suggest of this.textSuggests) suggest.close();
		this.textSuggests = [];
		for (const suggest of this.formulaSuggests) suggest.close();
		this.formulaSuggests = [];

		let note: CharacterNote;
		try {
			note = parseCharacter(this.data);
		} catch (error) {
			root.empty();
			this.showTriggers(null);
			this.renderMessage(
				error instanceof CharacterParseError
					? error.message
					: String(error),
			);
			return;
		}

		let layout: Layout | null = null;
		let loadError: string | null = null;
		try {
			layout = await loadLayout(
				this.app,
				this.plugin.settings.layoutFolder,
				note.layoutName,
			);
		} catch (error) {
			loadError = error instanceof Error ? error.message : String(error);
		}
		if (run !== this.renderId) return;
		// Steps a finger has made and nothing has written yet, before the controls
		// holding them go. A write draws the sheet again, from the text it left.
		writeFingerRuns(root);
		if (run !== this.renderId) return;

		// Focus, every scroller's sideways offset and the sheet's own `scrollTop`,
		// read now because `root` is the scroll container (`overflow-y: auto`) and
		// emptying it clamps `scrollTop` to 0. Without it every committed edit
		// would jump the reader back to the top of the sheet, and a table back to
		// its start, mid-way through editing several fields (`sheet-posture.ts`).
		const posture = capturePosture(root);
		// Everything a popover could be anchored to is about to be replaced.
		// A pointer interaction dismisses it on its own, but a rebuild driven
		// by anything else — an external edit, a layout saved in settings —
		// would strand it over a cell that no longer exists.
		closePopover();
		this.layoutReady = loadError === null && layout !== null;
		// Today's layout gone or broken: the ordinary message, and no compare,
		// which has nothing to draw with. Left before emptying, so the compare's
		// banner goes with everything else.
		if (!this.layoutReady) void this.leaveCompare('view', false);
		// Nor a **Reset triggers** action, which has no list to open. Here rather
		// than in the two branches below, whose shape `pick-layout-flow.test.ts`
		// pins whole.
		if (!this.layoutReady) this.showTriggers(null);
		// **While comparing, everything but the compare's banner**, whose
		// snapshot switch keeps focus and an open picker only by never being
		// removed (`docs/features/snapshot-switcher.md` § The select is kept
		// across a redraw). A live sheet empties whole.
		this.compare.beforeRebuild();
		const kept = this.compare.kept();
		for (const child of Array.from(root.childNodes)) if (child !== kept) child.remove();
		if (loadError !== null) {
			this.renderMessage(loadError);
			return;
		}
		if (!layout) {
			// SPEC §8's last bullet: a clear message, and the offer to pick
			// another beside it. **Not on the `loadError` branch above**, where
			// the layout is present and its JSON will not parse — that is a
			// layout the reader *has*, and its fix is to repair it, so offering
			// "pick another" there would invite them to abandon it and silently
			// repoint the character at a sheet its author did not build.
			const folder = this.plugin.settings.layoutFolder;
			renderMissingLayout(this.contentEl, {
				message: layoutNotFound(note.layoutName, folder),
				folder,
				hasLayouts: hasLayouts(this.app, folder),
				onPick: () =>
					pickLayout(this.plugin, (name) => this.repointLayout(name)),
			});
			return;
		}

		// One pass per render, begun before the first component draws and ended by
		// the next render or by the file changing. Resolved against this note's own
		// path, exactly as `linkContext` is, so a relative link or embed inside a
		// block means what it would mean written in the note body.
		// The link context is built once here rather than per component, because
		// the markdown pass needs its `resolves` too: the renderer draws its own
		// anchors and marks none of them unresolved.
		const link = this.linkContext();
		const renderMarkdown = this.markdown.begin(this.file?.path ?? '', (target) =>
			link.resolves(target),
		);

		// A compare draws instead of the live sheet: no trigger action, no grant
		// bookkeeping and no promoted-field write, since nothing saves.
		if (this.compare.active) {
			this.showTriggers(null);
			this.headlineFit ??= createHeadlineFit(resizeObserverOf(root));
			this.switchFit ??= createSwitchFit(resizeObserverOf(root));
			this.compare.draw({ note, layout, link, renderMarkdown, headlineFit: this.headlineFit, switchFit: this.switchFit });
			restorePosture(root, posture);
			return;
		}

		// Only for a layout naming a system, so any other sheet asks nothing of the
		// compendium folder (`docs/features/compendium.md`, **Q5**).
		const system = compendiumSystem(layout);
		const file = this.file;
		// By component, since the editor's way back lands on the button its picker
		// was opened from.
		const compendiumFor = (id: string): { compendium?: CompendiumContext } => {
			if (system === '') return {};
			return {
				compendium: compendiumContext({
					app: this.app,
					compendiums: this.plugin.compendiums,
					system,
					names: compendiumNames(layout),
					refusal: () => this.pickRefusal(file, note.layoutName, layout),
					trial: (record) => sheetTrial(drawn, record),
					edit: (target, record) => {
						if (file === null) return;
						void openCompendiumEditor(
							this.plugin,
							{ ...target, game: system },
							{ note: file.path, component: id, leaf: this.leaf, ...(record === undefined ? {} : { record }) },
						);
					},
					editList: () => {
						const { layoutFolder } = this.plugin.settings;
						const at = layoutFileFor(this.app, layoutFolder, note.layoutName);
						if (at !== null) return () => void openLayoutEditorOn(this.plugin, at, id);
						new Notice(layoutNotFound(note.layoutName, layoutFolder));
						return null;
					},
				}),
			};
		};

		// What a formula field on the sheet may name, built once per render by the
		// assembly the layout editor uses, and read only when a popup answers.
		let vocabulary: ReturnType<typeof layoutVocabulary> | null = null;

		this.headlineFit ??= createHeadlineFit(resizeObserverOf(root));
		// The sheet's own draw, which the snapshot view shares rather than copies
		// (`sheet-draw.ts`).
		const drawn: SheetDrawOptions = {
			note,
			layout,
			link,
			renderMarkdown,
			headlineFit: this.headlineFit,
			posture: this.posture,
			context: ({ config, component }, { walk, library }) => ({
				// The reader's sort, kept per layout on this device and never
				// cleared with the posture (`sort-store.ts`). Here and nowhere else:
				// compare took the branch above, and the snapshot view passes none
				// (`docs/features/sorted-entries.md` D14).
				...sortStoreFor(this.app).contextFor(note.layoutName, config.id, () =>
					walk.map((entry) => entry.config.id),
				),
				onChange: (edited: unknown) => this.applyEdit(component, config, edited),
				...compendiumFor(config.id),
				resource: (target) => this.resourceUrl(target),
				suggestFile: (input, commit) => {
					this.fileSuggests.push(
						attachFileSuggest(this.app, input, commit, this.file?.path ?? ''),
					);
				},
				suggestText: (input, names, commit) => {
					this.textSuggests.push(attachTextSuggest(this.app, input, names, commit));
				},
				suggestFormula: (input, owner) => {
					vocabulary ??= layoutVocabulary(
						walk.map((entry) => entry.config),
						library,
						getComponent,
					);
					const held = vocabulary;
					this.formulaSuggests.push(
						attachFormulaSuggest(this.app, input, () => held, owner),
					);
				},
			}),
			/*
			 * **The one path in this plugin where a character's sheet writes the
			 * layout file** (SPEC §7), and it is the view's because a
			 * component never touches a file (PATTERNS §5). Bounded to appending one
			 * definition, ordered so the layout lands before the cell is rewritten,
			 * and every failure is a value the form puts in front of the reader.
			 *
			 * **The effect goes over whole, never rebuilt member by member.** A
			 * `TypedEffect` is a `ModifierDefinition` minus its name, so it
			 * satisfies this parameter as it stands — and `contract.test.ts` forces
			 * any member added to one interface onto the other, which a host
			 * spelling the five fields would then silently drop, because an
			 * optional member missing from an object literal type-checks. The
			 * harness would go on drawing a promotion this never performed, which
			 * is the class of bug the host scan in `sheet.test.ts` exists for — and
			 * that scan holds this too.
			 */
			promote: (name: string, effect: TypedEffect): Promise<PromoteResult> =>
				appendModifierDefinition(
					this.app,
					this.plugin.settings.layoutFolder,
					note.layoutName,
					name,
					effect,
				),
		};
		const { prepared, env, modifiers, library } = drawSheetGrid(root, drawn);
		// A tap written as the sheet closed draws it once more, after the closing
		// stopped these.
		if (this.closed) {
			this.headlineFit?.disconnect();
			this.switchFit?.disconnect();
		}
		// SPEC §10: sections the layout does not map are left alone — they stay
		// in the note untouched and simply do not render.

		// Once the components have been read and the name table built, since a
		// reset resolves formulas and needs both. Every component on every tab
		// is in `prepared`, so the menu reaches a tab nobody has opened.
		this.showTriggers(
			triggerContext(layout, prepared, (name) => this.pressTrigger(name, prepared, env)),
		);

		// After every component has drawn, so asking a buffer which grants are
		// active never moves the modifier walk's first entry in this render.
		this.grants = {
			layout,
			library,
			recorded: recordedActiveGrants(prepared, modifiers),
		};

		// In `sheet-posture.ts`'s order, which the harness shares rather than
		// copies, so check 10 holds this call and not a twin of it.
		restorePosture(root, posture);
		/*
		 * A modifier form left over from the render before this one is handed to the
		 * cell it belongs to while the grid is being built, which is what keeps it
		 * open across a commit. If this render no longer draws that cell — the file
		 * changed, the layout changed, the row went — nothing claimed it, so it goes
		 * rather than floating over a sheet it has nothing to do with.
		 */
		dropDetachedAnchoredPanel();

		// Last, and after everything on screen is final: a promoted property is
		// derived from the same `env` the cards drew from, so there is nothing
		// left to compute and nothing on screen it could change.
		this.writePromotedProperties(run, note, layout, prepared, env);
	}

	/**
	 * Mirror this layout's promoted values into the note's frontmatter (SPEC §9).
	 *
	 * **At the end of the render, from the same `env` the cards drew from.**
	 * Picked over the other three cadences a plugin could choose — on edit, on
	 * save, on close — because it is the only one that covers every way a promoted
	 * value changes: a value edit, a layout edit (a formula, the function library,
	 * a modifier definition), a first open after a field was promoted, and a reset
	 * trigger. What makes it affordable is the change guard: the render already
	 * holds the note parsed and the sheet resolved, so the added cost on a sheet
	 * whose values have not moved is one string comparison per promoted field and
	 * no write at all.
	 *
	 * **A layout with no `promotedFields` key does no work**, which is the
	 * off-by-default promise honoured in the code path and not only in the config.
	 *
	 * **It does not re-render**, which is why `commit` is asked not to. The only
	 * difference between the old text and the new is a frontmatter line no
	 * component draws, so there is nothing on screen to recompute — and without
	 * this the write would cost a second full render on every edit that moved a
	 * promoted value, terminating on the guard rather than by construction.
	 *
	 * **The generation is re-checked here rather than only before the paint.**
	 * Today that is the same answer, because nothing between the check after
	 * `loadLayout` and this line awaits; it is stated at the *write* so that an
	 * await introduced anywhere in the render cannot silently leave this one
	 * statement outliving its own generation. What it guards is the properties-panel
	 * race: such an edit arrives through `setViewData`, which bumps `renderId`, and
	 * a write derived from frontmatter that has since changed would put the older
	 * block back.
	 */
	private writePromotedProperties(
		run: number,
		note: CharacterNote,
		layout: Layout,
		prepared: readonly PreparedComponent[],
		env: FormulaEnv,
	): void {
		if (layout.promotedFields === undefined) return;
		if (run !== this.renderId) return;

		// The same assembly the layout editor's own picker and report read, so
		// the two cannot disagree about what this layout publishes
		// (`formula/modifier-targets.ts`). Every problem this parser reports is
		// the editor's; reporting one here would be `docs/UI.md` §9's two answers
		// to one question.
		const { fields, retired } = parsePromotedFields(
			layout,
			prepared.map((entry) =>
				modifierTargetSource(entry.config, entry.component),
			),
		);
		if (fields.length === 0 && retired.length === 0) return;

		const { note: written, refusals } = applyPromotedFields(
			note,
			{ fields, retired },
			(name) => env.sheet(name),
		);
		if (refusals.length > 0) {
			// At most one per render that attempted a refused write, which is the
			// cadence the existing save warning already has. A refusal changes
			// nothing, so it re-fires whenever the value moves again — acceptable,
			// because the state is rare, user-caused, named, and fixable in one
			// gesture. One `Notice` rather than `warn`'s list: each refusal is a
			// whole sentence naming its own property and its own fix, where
			// `warn`'s items are names read to be counted.
			new Notice(refusals.map(promotedFieldMessage).join(' '));
		}
		if (written === 'unchanged') return;
		this.commit(serialiseCharacter(written), false);
	}

	/**
	 * What a component needs to make a note reference in a cell work, resolved
	 * against this note's own path (`note-links.ts`).
	 */
	private linkContext(): LinkContext {
		return noteLinkContext(this.app, this.file?.path ?? '', this, VIEW_TYPE_SHEET);
	}

	/** A URL for a file a component names, or null (`note-links.ts`). */
	private resourceUrl(target: string): string | null {
		return noteResourceUrl(this.app, target, this.file?.path ?? '');
	}

	/**
	 * Hold a render's triggers for the menu, and show the action only where
	 * there is one to offer. Null hides it: no layout, a broken one, a compare.
	 */
	private showTriggers(context: TriggerContext | null): void {
		this.triggers = context;
		this.triggerAction.toggle(this.offersTriggers());
	}

	/**
	 * The render on screen's triggers, where it offers any, for the
	 * **Start a reset trigger** command (`docs/features/reset-triggers-command.md`
	 * § Design 3); null wherever the header action is hidden. Its `press` is
	 * this view's `pressTrigger`, so a choice from the command meets the same
	 * one-confirmation guard as one from the menu.
	 */
	offeredTriggers(): TriggerContext | null {
		return this.offersTriggers() ? this.triggers : null;
	}

	/**
	 * Whether the render on screen offers a trigger: the one condition the
	 * header action's visibility and the command's availability both read, so
	 * the two cannot disagree.
	 */
	private offersTriggers(): boolean {
		return this.triggers !== null && this.triggers.declared.length > 0;
	}

	/**
	 * The menu of the render on screen, under the action, from the element's
	 * own rect rather than the pointer, so a keyboard activation, which has no
	 * meaningful pointer position, opens it there too.
	 *
	 * **Placed as the app places More options beside it**: the icon's span as
	 * `x` and `width`, `overlap`, and `left`, which 1.15.1's `showAtPosition`
	 * reads as "end at the icon's right edge where there is room". The action
	 * sits at the window's right edge, so a menu started at its left corner was
	 * pushed left until it ended beside the icon, not under it.
	 */
	private openTriggerMenu(): void {
		if (this.triggers === null) return;
		const { left, bottom, width } = this.triggerAction.getBoundingClientRect();
		triggerMenu(this.triggers).showAtPosition({ x: left, y: bottom, width, overlap: true, left: true });
	}

	/**
	 * Plan a trigger against the render that drew its menu, and ask. The one
	 * press: every item of the header menu calls it through the context.
	 *
	 * **Planned at the press, written at Apply.** The confirmation is drawn from
	 * the plan and Apply writes exactly its edits, so a count a component
	 * reports — "2 of 5" — and the records the press writes come from one
	 * evaluation. A plan that fails is listed as not resetting while **Cancel**
	 * is still available, which is the whole reason to plan before asking.
	 */
	private pressTrigger(
		name: string,
		prepared: readonly PreparedComponent[],
		env: FormulaEnv,
	): void {
		if (this.confirming) return;
		const bound = boundTo(name, prepared);
		if (bound.length === 0) return;
		this.confirming = true;
		const plan = planTrigger(name, bound, env);
		openResetConfirmation(
			this.app,
			name,
			plan,
			() => this.applyPlan(name, plan),
			() => {
				this.confirming = false;
			},
		);
	}

	/**
	 * Write a planned trigger's edits, in one write.
	 *
	 * SPEC §6: what resolves is applied and what does not is named. The plan has
	 * already collected both, so this is the write and the report and nothing
	 * else — nothing here evaluates a formula a second time.
	 */
	private applyPlan(name: string, plan: TriggerPlan): void {
		const before = this.data;
		if (plan.failed.length > 0) {
			warn(`${name} could not reset:`, plan.failed);
		}
		if (plan.edits.length === 0) return;

		this.applyEdits(plan.edits);
		// Nothing moved, so there is nothing to offer taking back.
		if (this.data === before) return;
		// A box, because this render's own promoted-field write lands a turn from
		// now and is part of what the trigger did rather than something the reader
		// did (see `undoExpectation`).
		this.undoExpectation = { text: this.data };
		this.offerUndo(name, before, this.undoExpectation);
	}

	/**
	 * Offer to put the note back as it was immediately before the trigger.
	 *
	 * One string swapped for another, which is what the batched write bought:
	 * no inverse edits to compute, and nothing that can half-succeed.
	 */
	private offerUndo(
		name: string,
		before: string,
		after: { text: string },
	): void {
		offerUndo(`${name} applied.`, () => this.restoreDocument(before, after));
	}

	/**
	 * Put `previous` back, but only if the note still holds what the trigger
	 * left. Between the offer and the press the player can edit a field, and a
	 * restore that swallowed that edit would destroy more than it reverted.
	 *
	 * **`expected` is a box rather than a string**, because what the trigger left
	 * is still arriving when the offer is made: the reset's own render writes the
	 * promoted properties it moved, a turn later. `undoExpectation` carries the
	 * argument.
	 */
	private restoreDocument(previous: string, expected: { text: string }): void {
		// Steps still waiting are an edit made since, so they refuse the undo too.
		writeFingerRuns(this.contentEl);
		if (this.data !== expected.text) {
			new Notice(
				'Sheetsmith did not undo: this note has changed since the reset.',
			);
			return;
		}
		this.commit(previous);
	}

	/**
	 * Take `text` as the note's new contents: save it, and redraw from it.
	 *
	 * The three lines every write on this sheet ends with, and a name for them
	 * on `docs/PATTERNS.md` §1's third-consumer rung — an undo, a batch of
	 * component edits, and a layout repointed. Three copies rather than a drift
	 * between them: the guard below is `applyEdits`' own, and it is **inert on
	 * the undo path**, which is why `restoreDocument` never carried one and had
	 * no bug for want of it. An undo is only offered where the reset moved the
	 * text (`offerUndo` is reached from that check), so the text it restores is
	 * never the text on screen.
	 *
	 * **Identical text is not a write.** Obsidian's own save of unchanged bytes
	 * produces no `modify`, so the rebuild that a changed file would have
	 * brought never arrives — which is why the callers cannot simply lean on the
	 * round trip and why the redraw is here rather than left to the vault.
	 *
	 * The redraw is what recomputes every derived display from the fresh data,
	 * and `renderSheet` captures and restores focus, so tabbing into the next
	 * input survives it.
	 *
	 * **`redraw` is asked for by every caller but one**, and the exception is
	 * what the parameter exists for rather than a convenience: the promoted-field
	 * write (SPEC §9) changes one frontmatter line **no component draws**, so
	 * there is nothing on screen to recompute — and it runs *at the end of a
	 * render*, so redrawing would cost a second full render on every edit that
	 * moved a promoted value and would terminate on the change guard rather than
	 * by construction. Suppressing the redraw is not an optimisation there; it is
	 * what keeps the write from being recursive.
	 */
	private commit(text: string, redraw = true): void {
		if (text === this.data) return;
		// The save guard's other half: nothing reaches the note while comparing.
		if (this.compare.active) return;
		/*
		 * A write the plugin made as its own *output* carries a standing undo's
		 * expectation forward with it, and the promoted-field write is the only
		 * one — which is what the suppressed redraw already marks.
		 *
		 * **Only where it is writing on top of exactly the text that expectation
		 * holds**, and that condition is the whole of the rule rather than
		 * caution. Advancing unconditionally would be worse than the bug it
		 * fixes: a reader edits a card while the offer stands, that edit lands
		 * through the redrawing branch and correctly leaves the expectation
		 * stale, and its own render's promoted write would then advance the box
		 * onto the reader's text — so **Undo** would be accepted and would
		 * swallow the edit. Matching first is what keeps a refusal refusing for
		 * the reason it is for.
		 */
		if (!redraw && this.undoExpectation?.text === this.data) {
			this.undoExpectation.text = text;
		}
		this.data = text;
		this.pendingSave = true;
		this.requestSave();
		if (redraw) void this.renderSheet();
	}

	/**
	 * Why a pick opened on `file` and `layout` may not be written now, or null
	 * where it may (`docs/features/compendium.md`, **The picker**).
	 *
	 * The note's own text and name may have moved: the append lands on whatever
	 * this view holds. The layout is read again rather than compared by name,
	 * since the pick was previewed against its fields.
	 */
	private async pickRefusal(
		file: TFile | null,
		name: string,
		layout: Layout,
	): Promise<PickRefusal | null> {
		const gone = (): boolean => file === null || this.file !== file || this.compare.active;
		if (gone()) return 'closed';
		let now: Layout | null;
		try {
			if (parseCharacter(this.data).layoutName !== name) return 'layout';
			now = await loadLayout(this.app, this.plugin.settings.layoutFolder, name);
		} catch {
			return 'layout';
		}
		if (gone()) return 'closed';
		return now !== null && serialiseLayout(now) === serialiseLayout(layout) ? null : 'layout';
	}

	/** One component's edit, as handed to `applyEdits`. */
	private applyEdit(
		component: ComponentDefinition,
		config: ComponentConfig,
		data: unknown,
	): void {
		this.applyEdits([{ component, config, data }]);
	}

	/**
	 * Write edited component data back into the note. Re-parses the current
	 * text so the write always lands on the freshest content, and saves only
	 * when the serialised note actually differs.
	 *
	 * Takes a batch because a reset trigger (SPEC §6) changes several
	 * components at once, and one section at a time would mean one parse,
	 * serialise, save, and re-render per component. An edit from a single
	 * control is a batch of one and behaves exactly as it did.
	 */
	private applyEdits(
		edits: readonly {
			component: ComponentDefinition;
			config: ComponentConfig;
			data: unknown;
		}[],
	): void {
		if (edits.length === 0) return;
		// First, so this edit lands on top of them and not under: a reset, or a
		// record removed, changes what a finger's waiting steps were made on.
		writeFingerRuns(this.contentEl);
		try {
			const { text, failed } = applySectionWrites(
				this.data,
				edits.map(({ component, config, data }) => ({
					label: config.label,
					write: (body: string | null) => component.write(data, body, config),
				})),
			);
			/*
			 * **A grant this edit ended has its record cleared in the same write**
			 * (`docs/features/granted-temporary-points.md` D7): the next text's
			 * sheet is asked which recorded grants are still active, and the
			 * component of each that is not adds its `endGrants` to the batch. One
			 * commit, so one save and one rebuild, and a reset's undo restores
			 * both halves with the note it replaces.
			 */
			const ended =
				this.grants === null
					? []
					: grantEndEdits(this.grants.recorded, this.grants.layout, this.grants.library, text);
			const cleared =
				ended.length === 0
					? { text, failed: [] }
					: applySectionWrites(
							text,
							ended.map(({ component, config, data }) => ({
								label: config.label,
								write: (body: string | null) => component.write(data, body, config),
							})),
						);
			// Every section that could be written still is; the ones that could
			// not are named. A batch must not be all-or-nothing, or one
			// misconfigured component would refuse a whole long rest.
			const notSaved = [...failed, ...cleared.failed];
			if (notSaved.length > 0) {
				warn(
					'Sheetsmith could not save:',
					notSaved.map((failure) => `${failure.label} — ${failure.error}`),
				);
			}
			this.commit(cleared.text);
		} catch (error) {
			// The note itself would not parse, so there is no partial result to
			// keep — nothing was written.
			new Notice(
				`Sheetsmith could not save this change: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
	}

	/**
	 * Point this note at a different layout, through the view's own save path.
	 *
	 * Through `commit` above, which is the tail every value edit on the sheet
	 * already ends with — the same writer and the same spelling, so there is no
	 * second path into a file this view owns and is the editor of.
	 * `withLayoutName` changes the one frontmatter line and nothing else in the
	 * file, so every other property, the preamble and every section come
	 * through byte for byte.
	 *
	 * **No section is added, removed or migrated.** SPEC §10 does the rest:
	 * sections the new layout does not map do not render and are not reported,
	 * so repointing a note is losslessly reversible by repointing it back
	 * (Constraint 4).
	 *
	 * The parse cannot fail on the layout the reader just picked — this state is
	 * reached only after one succeeded — but the picker is a modal, so the file
	 * may have been edited into something unparseable while it was open. That is
	 * `saveSectionWrites`' own case and takes its answer: nothing is written and
	 * the reason is announced.
	 */
	private repointLayout(name: string): void {
		try {
			this.commit(
				serialiseCharacter(withLayoutName(parseCharacter(this.data), name)),
			);
		} catch (error) {
			new Notice(
				`Sheetsmith could not change this note's layout: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
	}

	private renderMessage(text: string): void {
		this.contentEl.createDiv('sheetsmith-notice', (el) => el.setText(text));
	}
}
