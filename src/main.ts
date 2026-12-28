import { Plugin } from 'obsidian';
import { closePopover } from './ui/popover';
import { registerCommands } from './commands';
import { CompendiumDrafts, deviceStorage } from './compendium-drafts';
import { OwnBooks } from './compendium-own';
import { CompendiumWriter } from './compendium-writer';
import { Compendiums, registerCompendiumEvents } from './compendiums';
import {
	DEFAULT_SETTINGS,
	SheetsmithSettings,
	SheetsmithSettingTab,
} from './settings';
import { registerConversionOffer } from './layout-conversion';
import { registerAutoOpen } from './view/auto-open';
import {
	registerOpenAsSheetAction,
	registerOpenAsSheetMenu,
} from './view/open-as-sheet';
import {
	announceUnsavedLayouts,
	LayoutEditorView,
	VIEW_TYPE_LAYOUT_EDITOR,
} from './view/layout-editor-view';
import { UnsavedLayouts } from './editor/unsaved-layouts';
import { CompendiumEditorView, VIEW_TYPE_COMPENDIUM_EDITOR } from './view/compendium-editor-view';
import { LayoutJsonView } from './view/layout-json-view';
import { registerCompendiumExtension } from './view/compendium-extension';
import { VIEW_TYPE_LAYOUT_JSON } from './view/layout-view-types';
import { registerLayoutExtension } from './view/layout-extension';
import { registerLayoutFileEvents } from './view/layout-file-events';
import { SheetView } from './view/sheet-view';
import { VIEW_TYPE_SHEET } from './view/sheet-view-type';
import { SnapshotView } from './view/snapshot-view';
import { VIEW_TYPE_SNAPSHOT } from './view/snapshot-view-type';

export default class SheetsmithPlugin extends Plugin {
	/*
	 * `declare`, not an assignment: Obsidian 1.13's `Plugin` owns `settings`
	 * (typed `unknown`) and this only narrows it. Under `target: ES2022` a class
	 * field is *defined* rather than assigned, so a redeclaration here would
	 * write `undefined` over the base's own property — which is what TS2612
	 * reports and what `declare` emits nothing for.
	 */
	declare settings: SheetsmithSettings;
	/** Files the user chose to keep in markdown view this session. */
	markdownOverrides = new Set<string>();
	/**
	 * Layouts a layout editor pane let go of unsaved, by path, until Obsidian
	 * closes (`docs/features/unsaveable-layout.md` §4). Memory only: never
	 * written to `data.json`.
	 */
	unsavedLayouts = new UnsavedLayouts();
	/**
	 * Layout files last switched to the JSON view this session, by path
	 * (`view/layout-mode.ts`). Memory only, like the two above: never written
	 * to `data.json`, and gone when the plugin stops.
	 */
	jsonLayouts = new Set<string>();
	/**
	 * The compendium folder's reader (`docs/features/compendium.md`). It reads
	 * nothing until a sheet or the layout editor asks it to.
	 */
	compendiums = new Compendiums(this.app, () => this.settings.compendiumFolder);
	/** Which of its books and games the user says are theirs, and so may be written. */
	ownBooks = new OwnBooks(
		{
			held: () => this.settings.ownBooks,
			keep: async (books) => {
				this.settings.ownBooks = books;
				await this.saveSettings();
			},
		},
		{
			held: () => this.settings.ownGames,
			keep: async (games) => {
				this.settings.ownGames = games;
				await this.saveSettings();
			},
		},
	);
	/** Its one writer (`docs/features/compendium-entry-editor.md`). */
	compendiumWriter = new CompendiumWriter(this.app, this.compendiums, this.ownBooks);
	/** What is typed in its editor and not saved. One store, for every tab. */
	compendiumDrafts = new CompendiumDrafts(deviceStorage(this.app));

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new SheetsmithSettingTab(this.app, this));
		this.registerView(VIEW_TYPE_SHEET, (leaf) => new SheetView(leaf, this));
		// Registered for no extension: a snapshot is a markdown note, reached
		// through auto-open and **Open as sheet** (`view/snapshot-view.ts`).
		this.registerView(VIEW_TYPE_SNAPSHOT, (leaf) => new SnapshotView(leaf, this));
		this.registerView(
			VIEW_TYPE_LAYOUT_EDITOR,
			(leaf) => new LayoutEditorView(leaf, this),
		);
		// Registered for no extension: reached only through the toggle's
		// `setViewState`, so `.sheetsmith` stays the layout editor's.
		this.registerView(
			VIEW_TYPE_LAYOUT_JSON,
			(leaf) => new LayoutJsonView(leaf, this),
		);
		this.registerView(
			VIEW_TYPE_COMPENDIUM_EDITOR,
			(leaf) => new CompendiumEditorView(leaf, this),
		);
		// Registered after the view, so it runs before the view's own teardown
		// (cleanups run last registered first) and before `onunload`: every
		// unsaved layout, in a pane or kept, gets its one notice while the panes
		// still hold theirs (`docs/features/unsaveable-layout.md` §4).
		this.register(() => announceUnsavedLayouts(this));
		// A sheet's cells can hold wikilinks, so the view emits `hover-link` for
		// them. Registering it is what makes Page preview treat this view as a
		// source it knows: the user gets an entry for Sheetsmith in that plugin's
		// settings, and with it the choice of whether a preview wants the Mod key
		// — which matters on a card whose rows are dense with links.
		this.registerHoverLinkSource(VIEW_TYPE_SHEET, {
			display: this.manifest.name,
			defaultMod: false,
		});
		registerCommands(this);
		registerAutoOpen(this);
		registerOpenAsSheetAction(this);
		registerOpenAsSheetMenu(this);
		registerLayoutFileEvents(this);
		registerCompendiumEvents(this);
		this.register(() => this.compendiumDrafts.flush());
		registerConversionOffer(this);
		// Last, and each caught inside: the app throws where another plugin already
		// holds an extension, and neither the other nor anything above may be
		// skipped because of it.
		registerCompendiumExtension(this);
		registerLayoutExtension(this);
	}

	onunload() {
		// The one piece of DOM this plugin puts outside its own views: a cell
		// popover attaches to document.body to escape the table's overflow
		// clip, and takes three capture-phase listeners with it. Nothing else
		// would collect them, so an unload with a bubble open would leave both
		// behind.
		closePopover();
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<SheetsmithSettings>,
		);
		/*
		 * Guard against untrimmed or emptied values already persisted: whatever
		 * the settings tab does to a typed value the loader has to do to a
		 * stored one, or the effective folder depends on whether the tab
		 * happened to be opened this session.
		 *
		 * **The two guards differ because the two empty values mean opposite
		 * things.** An empty layout folder would relocate every lookup to the
		 * vault root, so it falls back to the default folder name. An empty
		 * character folder is the shipped value and means the app's own
		 * **Default location for new notes** answers, so it is trimmed and kept
		 * — a fallback here would invent a folder the reader never asked for.
		 */
		const folder = this.settings.layoutFolder.trim();
		this.settings.layoutFolder =
			folder === '' ? DEFAULT_SETTINGS.layoutFolder : folder;
		this.settings.characterFolder = this.settings.characterFolder.trim();
		// Empty falls back, as the layout folder does: every folder in this one is
		// read as a game, and the vault root is not a folder of games.
		const compendiums = this.settings.compendiumFolder.trim();
		this.settings.compendiumFolder =
			compendiums === '' ? DEFAULT_SETTINGS.compendiumFolder : compendiums;
		for (const key of ['ownBooks', 'ownGames'] as const) {
			const own: unknown = this.settings[key];
			this.settings[key] = Array.isArray(own)
				? own.filter((one): one is string => typeof one === 'string')
				: DEFAULT_SETTINGS[key];
		}
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
