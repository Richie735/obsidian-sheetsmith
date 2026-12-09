/*
 * A snapshot of a character, drawn read-only: the sheet as it was, through the
 * layout as it was (`docs/features/character-snapshots.md` § The snapshot
 * view).
 *
 * **A `FileView` and not a `TextFileView`, so that it has no save path at
 * all.** Read-only by construction rather than by care: nothing here holds a
 * buffer, so nothing can write one back. It reads the file when it loads and
 * again on the vault's `modify` for that file — Obsidian's own link updating
 * rewrites a snapshot's body when a linked note is renamed, and a reader may
 * edit the markdown — and draws.
 *
 * **What it draws**, inside a root carrying `sheetsmith-view` so every rule
 * under that scope holds: the banner where a sheet's trigger bar sits, then the
 * grid, drawn from the snapshot's body through its frozen layout by the sheet's
 * own draw (`sheet-draw.ts`) — never a copy — and then frozen
 * (`freeze-controls.ts`). **No trigger bar, no reset, no promoted-field write
 * and no `promote` callback**, so no modifier form can offer **Save to the
 * layout**. Forms that were in play are drawn in play, because that is what
 * the sheet showed. The frozen layout's fence is file syntax, never drawn.
 *
 * **What it is not: a sheet.** It does not read `sheet-layout`, which a
 * snapshot does not carry, and it never looks up a layout file: the copy in the
 * tail is the only layout it reads, which is what lets a snapshot show the
 * derived numbers of a formula the live layout has since changed.
 */

import { FileView, type HoverPopover, type Menu, TFile, WorkspaceLeaf } from 'obsidian';
import { paintLinkedText } from '../components/linked-text';
import { TEXT } from '../en';
import { messageOf } from '../error-message';
import type SheetsmithPlugin from '../main';
import { splitFrontmatter } from '../parse/character';
import { parseLayout } from '../parse/layout';
import { readSnapshot, readSnapshotFields, snapshotNote } from '../parse/snapshot';
import { openSnapshots } from '../snapshot-modal';
import { snapshotCharacter } from '../snapshot-scan';
import { readableTime } from '../snapshot-time';
import { closeAnchoredPanel } from '../ui/anchored-panel';
import { closePopover } from '../ui/popover';
import { freezeControls, Frozen } from './freeze-controls';
import { createHeadlineFit, HeadlineFit, resizeObserverOf } from './headline-fit';
import { resolvesLink } from './link-resolution';
import { MarkdownPasses } from './markdown-pass';
import { noteLinkContext, noteResourceUrl } from './note-links';
import { showAsMarkdown } from './open-as-markdown';
import { ReaderPosture } from './reader-posture';
import { drawSheetGrid } from './sheet-draw';
import { VIEW_TYPE_SHEET } from './sheet-view';
import { VIEW_TYPE_SNAPSHOT } from './snapshot-view-type';
import type { LinkContext } from '../types';

export class SnapshotView extends FileView {
	private plugin: SheetsmithPlugin;
	/** Generation counter; a render that awaits and comes back stale bails. */
	private renderId = 0;
	private markdown: MarkdownPasses;
	private headlineFit: HeadlineFit | null = null;
	/** The freeze over the last render, released before the next one draws. */
	private frozen: Frozen | null = null;
	/**
	 * Which tab, records and groups the reader has open, as on the sheet: a
	 * snapshot's tabs and disclosures work, since they change only what is shown
	 * (`interaction/view-only.ts`), and a re-render on `modify` keeps them.
	 */
	private posture = new ReaderPosture();
	/** Declared for `hover-link`, which hands its popover to the view as its parent. */
	hoverPopover: HoverPopover | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: SheetsmithPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.markdown = new MarkdownPasses(this, this.app);
		this.addAction('file-text', TEXT.openAsMarkdown, () => this.openAsMarkdown());
	}

	onload(): void {
		super.onload();
		this.registerEvent(
			this.app.vault.on('modify', (file) => {
				if (file === this.file) void this.render();
			}),
		);
	}

	getViewType(): string {
		return VIEW_TYPE_SNAPSHOT;
	}

	getDisplayText(): string {
		return this.file?.basename ?? 'Snapshot';
	}

	getIcon(): string {
		return 'history';
	}

	/** Show this snapshot as plain markdown, remembered for the session as the sheet's is. */
	openAsMarkdown(): void {
		showAsMarkdown(this.plugin, this.leaf, this.file);
	}

	/**
	 * Words for the action, and the two things only a snapshot is asked: its
	 * character's snapshots, and its own deletion. **Delete** is here as well as
	 * on the modal's rows, so a reader looking at a snapshot they do not want
	 * need not go back to the list. **No header action**: the history icon means
	 * "this character's snapshots", and on a snapshot it would read as this
	 * snapshot's own history.
	 */
	onPaneMenu(menu: Menu, source: string): void {
		super.onPaneMenu(menu, source);
		menu.addItem((item) =>
			item
				.setTitle(TEXT.openAsMarkdown)
				.setIcon('file-text')
				.setSection('pane')
				.onClick(() => this.openAsMarkdown()),
		);
		const character = this.character();
		if (character) {
			menu.addItem((item) =>
				item
					.setTitle(TEXT.snapshots)
					.setIcon('history')
					.setSection('pane')
					.onClick(() => this.openSnapshots()),
			);
		}
		const file = this.file;
		if (file) {
			menu.addItem((item) =>
				item
					.setTitle(TEXT.deleteSnapshot)
					.setIcon('trash')
					.setSection('danger')
					.setWarning(true)
					.onClick(() => void this.app.fileManager.promptForDeletion(file)),
			);
		}
	}

	/**
	 * Its character's snapshots modal, with no take row and this snapshot's row
	 * marked as this one. Nothing where the link back does not resolve, since
	 * there is no character to list.
	 */
	openSnapshots(): void {
		const character = this.character();
		if (!character || !this.file) return;
		openSnapshots(this.plugin, character, { from: 'snapshot', current: this.file });
	}

	/** The character this snapshot links back to, or null where the link does not resolve. */
	character(): TFile | null {
		return this.file ? snapshotCharacter(this.app, this.file) : null;
	}

	async onLoadFile(file: TFile): Promise<void> {
		await super.onLoadFile(file);
		await this.render();
	}

	async onUnloadFile(file: TFile): Promise<void> {
		this.renderId++;
		this.posture.clear();
		this.release();
		this.contentEl.empty();
		await super.onUnloadFile(file);
	}

	async onClose(): Promise<void> {
		this.release();
		await super.onClose();
	}

	/** Everything the last render left standing, taken down. */
	private release(): void {
		this.frozen?.release();
		this.frozen = null;
		this.markdown.end();
		this.headlineFit?.disconnect();
		closePopover();
		closeAnchoredPanel();
	}

	/** Read the file and draw it, the newest run only. */
	private async render(): Promise<void> {
		const file = this.file;
		if (!file) return;
		const run = ++this.renderId;
		const text = await this.app.vault.read(file);
		if (run !== this.renderId || file !== this.file) return;

		this.release();
		const root = this.contentEl;
		root.empty();
		root.addClass('sheetsmith-view', 'sheetsmith-snapshot');

		const read = readSnapshot(text);
		const frontmatter = read.ok ? read.parts.frontmatter : (splitFrontmatter(text)?.frontmatter ?? '');
		// The sheet's Page preview source: one setting governs a sheet's links and a
		// snapshot's, since a snapshot is a sheet to read.
		const link = noteLinkContext(this.app, file.path, this, VIEW_TYPE_SHEET);
		const renderMarkdown = this.markdown.begin(file.path, (target) => link.resolves(target));
		const live = this.drawBanner(root, file, readSnapshotFields(frontmatter), link);

		// Either refusal ends on the way out, the view's own words for it.
		if (!read.ok) {
			root.createDiv('sheetsmith-error', (el) =>
				el.setText(`${read.error} ${TEXT.openAsMarkdown} shows its sections as text.`),
			);
			return;
		}
		let layout;
		try {
			layout = parseLayout(read.parts.layoutText);
		} catch (error) {
			const reason = messageOf(error).replace(/\.$/, '');
			root.createDiv('sheetsmith-error', (el) =>
				el.setText(
					// The cause is a hand edit to the copy, so the fix is undoing it,
					// which is done in the markdown (UI.md §10: name the fix).
					`This snapshot's copy of its layout does not parse: ${reason}. ${TEXT.openAsMarkdown} to read its sections, or to undo the edit to its copy of the layout.`,
				),
			);
			return;
		}

		this.headlineFit = createHeadlineFit(resizeObserverOf(root));
		drawSheetGrid(root, {
			note: snapshotNote(read.parts, layout.name),
			layout,
			link,
			renderMarkdown,
			headlineFit: this.headlineFit,
			posture: this.posture,
			context: () => ({
				// The backstop the freeze makes unreachable: a control that
				// reports anything reports it to nowhere, since this view has no
				// save path.
				onChange: () => undefined,
				resource: (target) => noteResourceUrl(this.app, target, file.path),
			}),
		});

		// What a press on a snapshot that did nothing says, once per render.
		this.frozen = freezeControls(root, () => live.setText('This is a snapshot, so nothing on it changes.'));
	}

	/**
	 * The banner: the label at a component label's rank, then *December 7,
	 * 2026, 2:32 PM · Read-only · Snapshot of [[Aramil]]*, muted, and a polite
	 * live region the freeze speaks through. It draws what the frontmatter has:
	 * the label falls back to the filename and a missing time is left out.
	 * Returns the live region.
	 */
	private drawBanner(
		root: HTMLElement,
		file: TFile,
		fields: ReturnType<typeof readSnapshotFields>,
		link: LinkContext,
	): HTMLElement {
		const banner = root.createDiv('sheetsmith-snapshot-banner');
		banner.createDiv({
			cls: 'sheetsmith-component-label sheetsmith-snapshot-label',
			text: fields.label ?? file.basename,
		});
		const meta = banner.createDiv('sheetsmith-snapshot-meta');
		// **The moment first, then what it is, then whose**: the date a reader
		// came for, *Read-only*, and the character's link last.
		const parts: (string | ((into: HTMLElement) => void))[] = [];
		const time = fields.taken === undefined ? null : readableTime(fields.taken);
		if (time !== null) parts.push(time);
		parts.push('Read-only');
		const character = fields.character;
		if (character !== undefined && character !== '') {
			parts.push((into) => {
				into.appendText('Snapshot of ');
				// The sheet's own inline link, so it opens, previews on hover and
				// paints unresolved as a cell's link does. Not the markdown pass,
				// whose paragraph would break the line.
				const anchor = into.createSpan('sheetsmith-snapshot-character');
				paintLinkedText(anchor, `[[${character}]]`, { link });
				if (!resolvesLink(this.app, character, file.path)) {
					into.appendText(' (note not found)');
				}
			});
		} else {
			parts.push('Snapshot');
		}
		// Every part after the first in a span of its own with its separator, held
		// to one line, so a wrap breaks before a dot and never after one.
		parts.forEach((part, index) => {
			let into: HTMLElement = meta;
			if (index > 0) {
				meta.appendText(' ');
				into = meta.createSpan({ cls: 'sheetsmith-snapshot-meta-part', text: '· ' });
			}
			if (typeof part === 'string') into.appendText(part);
			else part(into);
		});
		const live = banner.createSpan('sheetsmith-sr-only');
		live.setAttribute('aria-live', 'polite');
		return live;
	}
}
