/*
 * The compendium editor's tab (`docs/features/compendium-entry-editor.md`, **Q3**).
 *
 * A tab and not a modal, since Escape, a press outside and a phone's swipe all
 * close one, and this holds long text. And no file's view: a game is many files.
 *
 * What this owns is the frame: what the tab remembers between starts, Mod+S, when
 * unsaved text has to reach the device at once, and the way back to the sheet a
 * picker was opened from. The sheet is never navigated, drawn again or told:
 * going back only shows its tab.
 */

import { ItemView, Scope, setIcon, TFile, ViewStateResult, WorkspaceLeaf } from 'obsidian';
import { CompendiumEditor, EditorState, EditorTarget } from '../editor/compendium-editor';
import type { Shown } from '../editor/compendium-page';
import type SheetsmithPlugin from '../main';
import { VIEW_TYPE_SHEET } from './sheet-view-type';

export const VIEW_TYPE_COMPENDIUM_EDITOR = 'sheetsmith-compendium-editor';

/** The sheet the editor was opened from. */
export interface BackTo {
	/** Its note's path. */
	note: string;
	/** The component whose picker was open, by its id. */
	component: string;
	/** Its tab, while Obsidian is open. A tab has no name to keep past that. */
	leaf?: WorkspaceLeaf;
}

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function shownFrom(value: unknown): Shown {
	const { page, tie, tag, id } = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
	if (page === 'game' || page === 'import') return { page };
	if (page === 'entry' && typeof tie === 'string') return { page, tie };
	if (page === 'kind' && typeof id === 'string') return { page, id };
	return page === 'draft' && typeof tag === 'string' ? { page, tag } : { page: 'none' };
}

/** The note a tab shows, whether or not its view is loaded yet. */
function noteIn(leaf: WorkspaceLeaf): string | null {
	return text(leaf.getViewState().state?.file);
}

export class CompendiumEditorView extends ItemView {
	private editor: CompendiumEditor | null = null;
	private backTo: BackTo | null = null;
	private backRow: HTMLElement | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: SheetsmithPlugin,
	) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE_COMPENDIUM_EDITOR;
	}

	getDisplayText(): string {
		return 'Compendium editor';
	}

	getIcon(): string {
		return 'book-marked';
	}

	onload(): void {
		super.onload();
		// The chord on the view's own scope, so it is taken before the app's own.
		this.scope = new Scope(this.app.scope);
		this.scope.register(['Mod'], 's', () => {
			this.save();
			return false;
		});
		this.registerEvent(
			this.app.vault.on('rename', (file, from) => {
				if (this.backTo === null || this.backTo.note !== from) return;
				this.backTo = { ...this.backTo, note: file.path };
				this.drawBack();
				this.keep();
			}),
		);
		this.registerEvent(
			this.app.vault.on('delete', (file) => {
				if (this.backTo?.note !== file.path) return;
				this.backTo = null;
				this.drawBack();
				this.keep();
			}),
		);
	}

	async onOpen(): Promise<void> {
		const { app, plugin, contentEl } = this;
		contentEl.empty();
		contentEl.addClass('sheetsmith-compendium-editor-pane');
		this.backRow = contentEl.createDiv('sheetsmith-compendium-editor-back-to');
		this.editor = new CompendiumEditor(
			{
				app,
				compendiums: plugin.compendiums,
				writer: plugin.compendiumWriter,
				drafts: plugin.compendiumDrafts,
				own: plugin.ownBooks,
				owner: this,
				changed: () => this.keep(),
			},
			contentEl,
		);
		// A phone may close the app from here on without another word, and nothing
		// promises that the app's own `quit` is run.
		const doc = contentEl.ownerDocument;
		this.registerDomEvent(doc, 'visibilitychange', () => {
			if (doc.visibilityState === 'hidden') plugin.compendiumDrafts.flush();
		});
		this.registerDomEvent(contentEl.win, 'pagehide', () => plugin.compendiumDrafts.flush());
		this.drawBack();
		await this.editor.restore({ game: null, shown: { page: 'none' } });
	}

	async onClose(): Promise<void> {
		this.editor?.destroy();
		this.editor = null;
		this.contentEl.empty();
	}

	getState(): Record<string, unknown> {
		const { game, shown } = this.editor?.state ?? { game: null, shown: { page: 'none' } };
		const { backTo } = this;
		return {
			...super.getState(),
			game,
			shown,
			...(backTo === null ? {} : { back: { note: backTo.note, component: backTo.component } }),
		};
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		await super.setState(state, result);
		const { game, shown, back } = (typeof state === 'object' && state !== null ? state : {}) as Record<string, unknown>;
		if (typeof back === 'object' && back !== null) {
			const { note, component } = back as Record<string, unknown>;
			if (typeof note === 'string' && typeof component === 'string') this.backTo = { note, component };
			this.drawBack();
		}
		if (game === undefined) return;
		const restored: EditorState = { game: text(game), shown: shownFrom(shown) };
		await this.editor?.restore(restored);
	}

	/** Open what a picker or a command asks for. A way back is replaced only by another one. */
	async show(target: EditorTarget | null, back: BackTo | null): Promise<void> {
		if (back !== null) {
			this.backTo = back;
			this.drawBack();
		}
		if (target !== null) await this.editor?.open(target);
		this.keep();
	}

	/** Whether there is a form to save. */
	get canSave(): boolean {
		return this.editor?.canSave === true;
	}

	save(): void {
		void this.editor?.save();
	}

	private keep(): void {
		this.app.workspace.requestSaveLayout();
	}

	/** **Back to Aramil**, above both halves, named for the note. */
	private drawBack(): void {
		const { backRow, backTo } = this;
		if (backRow === null) return;
		backRow.empty();
		const file = backTo === null ? null : this.app.vault.getFileByPath(backTo.note);
		backRow.hidden = file === null;
		if (file === null || backTo === null) return;
		const button = backRow.createEl('button', { attr: { type: 'button' } });
		const glyph = button.createSpan({ attr: { 'aria-hidden': 'true' } });
		setIcon(glyph, 'arrow-left');
		button.createSpan({ text: `Back to ${file.basename}` });
		button.addEventListener('click', () => void this.goBack(backTo, file));
	}

	/** Show the sheet's tab, on the button its picker was opened from, or open its note again. */
	private async goBack({ leaf: from, component }: BackTo, file: TFile): Promise<void> {
		const { workspace } = this.app;
		const showing: WorkspaceLeaf[] = [];
		workspace.iterateAllLeaves((leaf) => {
			if (noteIn(leaf) === file.path) showing.push(leaf);
		});
		const leaf =
			showing.find((one) => one === from) ??
			showing.find((one) => one.getViewState().type === VIEW_TYPE_SHEET);
		if (leaf === undefined) {
			const opened = workspace.getLeaf('tab');
			await opened.openFile(file);
			await workspace.revealLeaf(opened);
			return;
		}
		await workspace.revealLeaf(leaf);
		leaf.view.containerEl
			.querySelector<HTMLElement>(`[data-sheetsmith-component="${CSS.escape(component)}"] .sheetsmith-record-pick`)
			?.focus({ preventScroll: true });
	}
}

/**
 * Show the compendium editor, in the tab it is open in or in one of its own.
 * What an open one held unsaved is kept.
 */
export async function openCompendiumEditor(
	plugin: SheetsmithPlugin,
	target: EditorTarget | null = null,
	back: BackTo | null = null,
): Promise<void> {
	const { workspace } = plugin.app;
	const leaf = workspace.getLeavesOfType(VIEW_TYPE_COMPENDIUM_EDITOR)[0] ?? workspace.getLeaf('tab');
	if (!(leaf.view instanceof CompendiumEditorView)) {
		// Also a tab restored and not looked at yet, whose view the app makes on demand.
		await workspace.revealLeaf(leaf);
	}
	if (!(leaf.view instanceof CompendiumEditorView)) {
		await leaf.setViewState({ type: VIEW_TYPE_COMPENDIUM_EDITOR, active: true });
	}
	await workspace.revealLeaf(leaf);
	if (leaf.view instanceof CompendiumEditorView) await leaf.view.show(target, back);
}
