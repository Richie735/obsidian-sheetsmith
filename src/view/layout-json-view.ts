/*
 * A layout file as text, in the leaf the layout editor was in
 * (`docs/features/layout-json-view.md`).
 *
 * **A second view over the same file, registered for no extension.**
 * `.sheetsmith` stays the layout editor's (`layout-extension.ts`); this view is
 * reached only through `setViewState` with its own type, by the toggle in
 * `layout-mode.ts`. One view per leaf, and a layout editor on the same file in
 * another leaf follows the one rule both keep: a view tells its own writes apart
 * by content, and reloads on anyone else's.
 *
 * What this owns is the frame: which file, the header action, Mod+S, what the
 * vault says about the file, and what leaving does with a draft not applied.
 * The draft itself — the bar, the text, Apply — is `editor/json-editor.ts`'s.
 *
 * **Leaving with text not applied keeps it** in the plugin's store of unsaved
 * layouts, by path, until Obsidian closes, as the layout editor keeps a layout
 * it could not save (`docs/features/unsaveable-layout.md` §4). Opening the file
 * again in this view puts it back where the file still holds the bytes it was
 * kept against.
 */

import {
	FileView,
	Scope,
	TAbstractFile,
	TFile,
	WorkspaceLeaf,
} from 'obsidian';
import { TEXT } from '../en';
import { offerLayoutCopy } from '../editor/layout-copy';
import { JsonEditor } from '../editor/json-editor';
import {
	changedWhileClosedSentence,
	deletedSentence,
	keptSentence,
} from '../editor/unsaved-layouts';
import { isLayoutExtension } from '../layouts';
import type SheetsmithPlugin from '../main';
import { UNDO_TIMEOUT } from '../ui/undo-notice';
import { toggleLayoutMode } from './layout-mode';
import { VIEW_TYPE_LAYOUT_JSON } from './layout-view-types';
import { flushSheets, refreshSheets, reloadSheets } from './open-sheets';
import { messageOf } from '../error-message';

export class LayoutJsonView extends FileView {
	private plugin: SheetsmithPlugin;
	/** The draft, while a file is loaded and could be read. */
	private draft: JsonEditor | null = null;
	/** The file the draft is of, cleared first on the way out (as the pane's). */
	private bound: TFile | null = null;
	/** Set by the toggle, so leaving for the other view says nothing (§5). */
	private toggling = false;

	/** No file is a state this view has: a delete. */
	allowNoFile = true;

	constructor(leaf: WorkspaceLeaf, plugin: SheetsmithPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_LAYOUT_JSON;
	}

	getDisplayText(): string {
		return this.file?.basename ?? 'Layout JSON';
	}

	getIcon(): string {
		return 'braces';
	}

	/** Both layout extensions, as the layout editor accepts. */
	canAcceptExtension(extension: string): boolean {
		return isLayoutExtension(extension);
	}

	/** The draft, for the command that applies it and for the harness. */
	get editor(): JsonEditor | null {
		return this.draft;
	}

	onload(): void {
		super.onload();
		this.registerEvent(
			this.app.vault.on('modify', (file) => void this.onModify(file)),
		);
		// The editor's dark flag follows the app's theme as it changes, so
		// CodeMirror's own fallbacks never draw light chrome in the dark theme.
		this.registerEvent(this.app.workspace.on('css-change', () => this.draft?.followTheme()));
		this.addAction('pencil-ruler', TEXT.editInLayoutEditor, () => {
			void toggleLayoutMode(this.plugin, this);
		});
		// Mod+S on the view's own scope, which is how the app gives the active
		// view a chord ahead of the global **Save current file**: the keyboard
		// route to Apply needs no focus in the editor. `false` stops the app
		// walking on to its own binding.
		this.scope = new Scope(this.app.scope);
		this.scope.register(['Mod'], 's', () => {
			void this.draft?.apply();
			return false;
		});
	}

	async onOpen(): Promise<void> {
		if (this.file === null) this.drawNoFile();
	}

	async onLoadFile(file: TFile): Promise<void> {
		this.bound = file;
		this.contentEl.empty();
		let source: string;
		try {
			source = await this.app.vault.read(file);
		} catch (error) {
			if (this.bound !== file) return;
			this.contentEl.createDiv('sheetsmith-error', (el) =>
				el.setText(`"${file.basename}" cannot be read: ${messageOf(error)}`),
			);
			return;
		}
		if (this.bound !== file) return;
		// Both kinds come back here: a draft this view kept, and a layout the
		// layout editor could not save, which is its own serialisation and so
		// lands the author on exactly that text with its error placed.
		const kept = this.plugin.unsavedLayouts.take(file.path);
		let text = source;
		if (kept !== undefined && kept.base === source) {
			text = kept.text;
		} else if (kept !== undefined) {
			offerLayoutCopy(
				changedWhileClosedSentence(file.basename),
				file.basename,
				kept.text,
				0,
			);
		}
		this.contentEl.addClass('sheetsmith-layout-json-pane');
		const plugin = this.plugin;
		this.draft = new JsonEditor(
			{
				app: this.app,
				get folder(): string {
					return plugin.settings.layoutFolder;
				},
				file,
				changedOnDisk: (current) => this.takeForeign(file, current),
				refreshSheets: () => refreshSheets(this.app),
				flushSheets: () => flushSheets(this.app),
				reloadSheets: () => reloadSheets(this.app),
			},
			this.contentEl,
			source,
			text,
		);
	}

	/**
	 * Let go of the file: a dirty draft is kept, or dropped with its copy where
	 * the file is gone, since writing it back would recreate the file.
	 */
	async onUnloadFile(file: TFile): Promise<void> {
		const draft = this.draft;
		const toggling = this.toggling;
		this.toggling = false;
		this.bound = null;
		this.draft = null;
		if (draft !== null) {
			this.letGo(file, draft, toggling);
			draft.destroy();
		}
		this.contentEl.empty();
		this.contentEl.removeClass('sheetsmith-layout-json-pane');
		if (this.file === file && this.app.vault.getAbstractFileByPath(file.path) !== file) {
			this.drawNoFile();
		}
	}

	/** The toggle is about to switch this leaf to the other view of the file. */
	leavingForToggle(): void {
		this.toggling = true;
	}

	/** The draft's text where it is dirty, or null — what the unload offers to copy. */
	unappliedText(): string | null {
		return this.draft?.dirty === true ? this.draft.text : null;
	}

	/** Keep a dirty draft, or say it went where the file went. */
	private letGo(file: TFile, draft: JsonEditor, toggling: boolean): void {
		if (!draft.dirty) return;
		const store = this.plugin.unsavedLayouts;
		if (store.stopped) return;
		const text = draft.text;
		if (this.app.vault.getAbstractFileByPath(file.path) !== file) {
			offerLayoutCopy(deletedSentence(file.basename), file.basename, text, 0);
			return;
		}
		store.keep(file.path, {
			source: 'json',
			reason: 'draft',
			message: draft.problemMessage,
			base: draft.baseText,
			text,
		});
		// The toggle lands on the same file in the same leaf, and the next view
		// says where the edits are, so "open it again" would be wrong.
		if (!toggling) {
			offerLayoutCopy(keptSentence(file.basename), file.basename, text, UNDO_TIMEOUT);
		}
	}

	/** A write to this file, from here or from anywhere (§3). */
	private async onModify(file: TAbstractFile): Promise<void> {
		const bound = this.bound;
		if (bound === null || file !== bound || this.draft === null) return;
		let text: string;
		try {
			text = await this.app.vault.read(bound);
		} catch {
			// Gone between the write and this read; the delete handles it.
			return;
		}
		if (this.bound !== bound) return;
		this.takeForeign(bound, text);
	}

	/**
	 * Take bytes somebody else wrote: silently where the draft was clean, and
	 * with the sticky notice and its copy where it was not, since the notice is
	 * then the only place the dropped text still exists outside the editor's
	 * history.
	 */
	private takeForeign(file: TFile, text: string): void {
		const draft = this.draft;
		if (draft === null || draft.holds(text)) return;
		const dropped = draft.takeDisk(text);
		if (dropped === null) return;
		offerLayoutCopy(
			`"${file.basename}" changed on disk, so the JSON view reloaded it. Text not applied here was dropped.`,
			file.basename,
			dropped,
			0,
		);
	}

	/**
	 * The body for a view with no file: the layout editor's sentence without its
	 * second half, "Choose one above.", since this view has no picker above to
	 * choose from. Different text, so not shared through `en.ts`.
	 */
	private drawNoFile(): void {
		this.contentEl.empty();
		this.contentEl.createDiv({
			cls: 'sheetsmith-layout-json-empty',
			text: 'No layout is open.',
		});
	}
}
