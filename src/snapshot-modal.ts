/*
 * A character's snapshots in one place: take one, find one, delete one
 * (`docs/features/character-snapshots.md` § The snapshots modal, direction C).
 *
 * **An Obsidian `Modal`, not a `SuggestModal`.** A suggest modal is one query
 * field over choices, where Enter chooses the highlighted one. This one needs a
 * field whose Enter takes a snapshot, a button beside it, and a second control
 * on every row, and a suggest modal has none of those. A character's snapshots
 * are a short list, so filtering by typing is not missed.
 *
 * Top to bottom: the heading with the character's file name under it; a top
 * bar holding the count and **New snapshot**; the entry **New snapshot** opens;
 * then the timeline, grouped by month, newest first, each row an open button
 * and a delete button. Opened from a snapshot view there is no **New
 * snapshot** and no entry, since a snapshot has no sheet to take one from.
 *
 * **The modal's own delete updates it in place**, and a take closes it; a
 * snapshot added or deleted elsewhere while it is open shows up the next time
 * it opens, since the scan runs once, on open.
 *
 * **A take closes the modal and says so in a `Notice` with Open**, and opens
 * nothing by itself: that would take the reader off the live sheet, which on a
 * phone is the whole screen, mid-session. A refusal is drawn in place, in the
 * entry, with the label kept (UI.md §10).
 */

import { Modal, Notice, setIcon, TFile } from 'obsidian';
import { TEXT } from './en';
import { messageOf } from './error-message';
import type SheetsmithPlugin from './main';
import { SnapshotSource, takeSnapshot } from './snapshots';
import { FoundSnapshot, snapshotsOf } from './snapshot-scan';
import { monthOf, readableTime } from './snapshot-time';
import { offerAction, UNDO_TIMEOUT } from './ui/undo-notice';
import { snapshotViewState } from './view/snapshot-view-type';

/** Open `path` as a snapshot in a new tab. */
export async function openSnapshot(plugin: SheetsmithPlugin, path: string): Promise<void> {
	try {
		await plugin.app.workspace.getLeaf('tab').setViewState(snapshotViewState(path));
	} catch (error) {
		new Notice(`Sheetsmith could not open "${path}": ${messageOf(error)}`);
	}
}

/** Where the modal was opened from, which decides its entry and its focus. */
export type SnapshotsOpening =
	/**
	 * A sheet: **New snapshot**, and focus on the newest row, or in an open
	 * entry's field where `focus` is `label` or there is no row.
	 */
	| { from: 'sheet'; source: SnapshotSource; focus: 'list' | 'label'; compare?: SnapshotComparer }
	/** A snapshot view: no entry, and the open snapshot's row marked as this one. */
	| { from: 'snapshot'; current: TFile };

/**
 * What a sheet offers the window so a row can put it into compare
 * (`docs/features/snapshot-compare.md` § Entering compare). Absent, or
 * answering `offered` false — today's layout missing or broken — and a row
 * opens its snapshot instead, as from a snapshot view.
 */
export interface SnapshotComparer {
	/** Whether the sheet can compare at all right now. */
	offered(): boolean;
	/** The snapshot the sheet is comparing with, or null. */
	compared(): TFile | null;
	/** Read `file` and compare with it: null once it has, or why it cannot. */
	compareWith(file: TFile): Promise<string | null>;
}

/** The sentence under the entry's line while nothing has gone wrong. */
const DESCRIPTION = 'Name what this moment marks: a level, a chapter, a session.';

/** Tells one modal's ids from the next one's. */
let opened = 0;

/** *1 snapshot*, *3 snapshots*, and nothing where there are none. */
function countOf(n: number): string {
	if (n === 0) return '';
	return n === 1 ? '1 snapshot' : `${n} snapshots`;
}

/** The dot a node sits on the timeline's line with: decoration, hidden from the tree. */
function dot(into: HTMLElement): void {
	into.createSpan({ cls: 'sheetsmith-snapshots-dot', attr: { 'aria-hidden': 'true' } });
}

export class SnapshotsModal extends Modal {
	private readonly id = `sheetsmith-snapshots-${++opened}`;
	private snapshots: FoundSnapshot[] = [];
	private count: HTMLElement | null = null;
	private newButton: HTMLButtonElement | null = null;
	private entry: HTMLElement | null = null;
	private field: HTMLInputElement | null = null;
	private takeButton: HTMLButtonElement | null = null;
	private now: HTMLElement | null = null;
	private note: HTMLElement | null = null;
	private timeline: HTMLElement | null = null;
	private live: HTMLElement | null = null;
	/** Counts the rows drawn, so each row's label and time get an id of their own. */
	private rowIds = 0;
	/** Set while a take is being written, so two presses take one snapshot. */
	private writing = false;
	/** Set once the modal has closed, so a take finishing after it says so in a notice. */
	private closed = false;

	constructor(
		private plugin: SheetsmithPlugin,
		private character: TFile,
		private opening: SnapshotsOpening,
	) {
		super(plugin.app);
	}

	onOpen(): void {
		const { modalEl, titleEl, contentEl } = this;
		modalEl.addClass('sheetsmith-snapshots-modal');
		titleEl.setText('Snapshots');
		titleEl.id = `${this.id}-title`;
		// Under the heading, the character's file name: the name the plugin has,
		// so no display name joins the component contract for it.
		// Drawn at the content's head rather than in the app's header, whose
		// height is fixed and which a phone lays out as a row.
		contentEl.empty();
		const name = contentEl.createDiv({ cls: 'sheetsmith-snapshots-character', text: this.character.basename });
		name.id = `${this.id}-character`;
		// So a screen reader hears *Snapshots, Aramil* as the modal opens.
		modalEl.setAttribute('aria-labelledby', titleEl.id);
		modalEl.setAttribute('aria-describedby', name.id);

		const bar = contentEl.createDiv('sheetsmith-snapshots-topbar');
		this.count = bar.createSpan('sheetsmith-snapshots-count');
		if (this.opening.from === 'sheet') {
			const button = bar.createEl('button', { cls: 'sheetsmith-snapshots-new', text: TEXT.newSnapshot });
			button.setAttribute('aria-expanded', 'false');
			button.setAttribute('aria-controls', `${this.id}-entry`);
			button.addEventListener('click', () => this.openEntry());
			this.newButton = button;
		}
		this.timeline = contentEl.createDiv('sheetsmith-snapshots-timeline');
		this.live = contentEl.createDiv('sheetsmith-sr-only');
		this.live.setAttribute('aria-live', 'polite');

		this.snapshots = snapshotsOf(this.app, this.character);
		this.drawTimeline();
		if (this.opening.from === 'sheet' && (this.opening.focus === 'label' || this.snapshots.length === 0)) {
			this.openEntry(false);
		}
	}

	/**
	 * **The initial focus is placed after the app's own, not in `onOpen`.** The
	 * app's `open` runs `onOpen` and then focuses the modal's first focusable
	 * element, on any device with a physical keyboard, so a focus `onOpen` set
	 * was overridden and **New snapshot** took it even with a list to read
	 * (found in the app by the vault check; the stub's `Modal` now does the same).
	 * The flag that turns that off is not public, so this goes after instead.
	 */
	open(): void {
		super.open();
		if (this.entry) this.field?.focus();
		else (this.firstOpen() ?? this.emptySentence())?.focus();
	}

	onClose(): void {
		this.closed = true;
		this.contentEl.empty();
	}

	/**
	 * Open the entry at the head of the timeline, or where it is open already
	 * only focus its field: a second press never closes it, so a half-typed
	 * label does not vanish under it. It stays open until the modal closes.
	 */
	private openEntry(focus = true): void {
		if (!this.entry) this.drawEntry();
		this.newButton?.setAttribute('aria-expanded', 'true');
		if (focus) this.field?.focus();
	}

	/**
	 * The entry: the label field, **Take snapshot**, the time a snapshot taken
	 * now would carry, and the description, whose slot the error line takes.
	 */
	private drawEntry(): void {
		const timeline = this.timeline;
		if (!timeline) return;
		const entry = createDiv('sheetsmith-snapshots-entry');
		entry.id = `${this.id}-entry`;
		timeline.before(entry);
		this.entry = entry;
		dot(entry);
		const box = entry.createDiv('sheetsmith-snapshots-entry-box');
		const line = box.createDiv('sheetsmith-snapshots-entry-line');
		const fieldId = `${this.id}-label`;
		const labelled = line.createDiv('sheetsmith-snapshots-field');
		labelled.createEl('label', { text: 'Label', attr: { for: fieldId } });
		const field = labelled.createEl('input', {
			type: 'text',
			attr: { id: fieldId, placeholder: 'Level 5, or chapter 12' },
		});
		this.field = field;
		this.takeButton = line.createEl('button', { cls: 'mod-cta', text: TEXT.takeSnapshot });
		this.now = box.createDiv('sheetsmith-snapshots-now');
		this.now.setText(`Now · ${readableTime(new Date(), 'short') ?? ''}`);
		this.note = box.createDiv('sheetsmith-snapshots-note');
		this.note.id = `${this.id}-note`;
		field.setAttribute('aria-describedby', this.note.id);
		this.say(null);

		field.addEventListener('input', () => {
			if (field.getAttribute('aria-invalid') === 'true') this.say(null);
			this.paint();
		});
		field.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter' || event.isComposing) return;
			event.preventDefault();
			void this.take();
		});
		this.takeButton.addEventListener('click', () => void this.take());
		this.paint();
	}

	/** The description, or the refusal in its place, marked on the field and spoken once. */
	private say(error: string | null): void {
		if (!this.note || !this.field) return;
		this.note.setText(error ?? DESCRIPTION);
		this.note.toggleClass('sheetsmith-snapshots-error', error !== null);
		if (error === null) {
			this.field.removeAttribute('aria-invalid');
			return;
		}
		this.field.setAttribute('aria-invalid', 'true');
		this.live?.setText(error);
	}

	/** Blank or whitespace names nothing; a take being written is not pressed twice. */
	private paint(): void {
		if (!this.takeButton || !this.field) return;
		this.takeButton.disabled = this.writing || this.field.value.trim() === '';
		if (this.writing) this.entry?.setAttribute('aria-busy', 'true');
		else this.entry?.removeAttribute('aria-busy');
	}

	/**
	 * Take the snapshot. **Closing the modal mid-write does not cancel it**: the
	 * take never depended on the modal, so the write finishes and its notice
	 * still fires; a refusal with no modal left to draw it in is a notice too.
	 */
	private async take(): Promise<void> {
		if (this.opening.from !== 'sheet' || !this.field || this.writing) return;
		// As typed: the frontmatter keeps the label exactly, and only the
		// filename is cleaned (`parse/snapshot-name.ts`).
		const label = this.field.value;
		if (label.trim() === '') return;
		this.writing = true;
		this.paint();
		const result = await takeSnapshot(this.plugin, this.opening.source, label, new Date());
		this.writing = false;
		if (!result.ok) {
			if (this.closed) {
				new Notice(result.error);
				return;
			}
			this.say(result.error);
			this.paint();
			this.field.focus();
			return;
		}
		if (!this.closed) this.close();
		offerAction(
			`Snapshot "${label}" taken.`,
			'Open',
			() => void openSnapshot(this.plugin, result.path),
			UNDO_TIMEOUT,
		);
	}

	/** The months, newest first, each a heading naming its list; or the empty sentence. */
	private drawTimeline(): void {
		const timeline = this.timeline;
		if (!timeline) return;
		timeline.empty();
		this.count?.setText(countOf(this.snapshots.length));
		// The entry draws its stretch of the line only where a row follows it.
		this.modalEl.toggleClass('sheetsmith-snapshots-has-rows', this.snapshots.length > 0);
		if (this.snapshots.length === 0) {
			timeline.createDiv({
				cls: 'sheetsmith-snapshots-empty',
				text: `No snapshots of ${this.character.basename} yet.`,
			});
			return;
		}
		const months = new Map<string, FoundSnapshot[]>();
		for (const snapshot of this.snapshots) {
			const month = monthOf(snapshot.taken, snapshot.file.stat.ctime);
			months.set(month, [...(months.get(month) ?? []), snapshot]);
		}
		let index = 0;
		for (const [month, snapshots] of months) {
			const group = timeline.createDiv('sheetsmith-snapshots-group');
			const heading = group.createDiv({ cls: 'sheetsmith-snapshots-month', text: month });
			heading.id = `${this.id}-month-${++index}`;
			const list = group.createEl('ul', 'sheetsmith-snapshots-list');
			list.setAttribute('aria-labelledby', heading.id);
			for (const snapshot of snapshots) this.drawRow(list, snapshot);
		}
	}

	/**
	 * One row: the open button, label then time then chevron, and the delete
	 * button. On a sheet that can compare, the row's press compares and a
	 * secondary action between the two opens the note
	 * (`docs/features/snapshot-compare.md` § Entering compare).
	 */
	private drawRow(list: HTMLElement, snapshot: FoundSnapshot): void {
		const row = list.createEl('li', 'sheetsmith-snapshots-row');
		dot(row);
		const current = this.opening.from === 'snapshot' && this.opening.current === snapshot.file;
		const comparer = this.opening.from === 'sheet' && this.opening.compare?.offered() === true ? this.opening.compare : null;
		const compared = comparer?.compared() === snapshot.file;
		const time = current
			? 'This snapshot'
			: compared
				? 'Comparing'
				: snapshot.taken === null
					? null
					: readableTime(snapshot.taken, 'short');
		const open = row.createEl('button', 'sheetsmith-snapshots-open');
		const text = open.createSpan('sheetsmith-snapshots-row-text');
		const id = `${this.id}-row-${++this.rowIds}`;
		text.createSpan({ cls: 'sheetsmith-snapshots-row-label', text: snapshot.label, attr: { id: `${id}-label` } });
		if (time !== null) text.createSpan({ cls: 'sheetsmith-snapshots-row-time', text: time, attr: { id: `${id}-time` } });
		const chevron = open.createSpan({ cls: 'sheetsmith-snapshots-chevron', attr: { 'aria-hidden': 'true' } });
		setIcon(chevron, 'chevron-right');
		// **Named by its visible text through `aria-labelledby`, never
		// `aria-label`.** The app draws a tooltip for every element carrying an
		// `aria-label`, and on this button it only repeated the row: under a
		// pointer it sat over the row below (owner, in the real app). Label then
		// time, so the spoken name is what is on screen (WCAG 2.5.3).
		open.setAttribute('aria-labelledby', time === null ? `${id}-label` : `${id}-label ${id}-time`);
		if (comparer === null) {
			open.addEventListener('click', () => {
				this.close();
				if (!current) void openSnapshot(this.plugin, snapshot.file.path);
			});
		} else {
			open.addEventListener('click', () => void this.compare(comparer, snapshot, row, compared));
			// The note itself, a secondary action named for the label as the
			// delete is, since the row's own press now compares.
			const note = row.createEl('button', 'clickable-icon sheetsmith-snapshots-open-note');
			const opens = `Open ${snapshot.label}`;
			note.setAttribute('aria-label', opens);
			note.setAttribute('title', opens);
			setIcon(note, 'external-link');
			note.addEventListener('click', () => {
				this.close();
				void openSnapshot(this.plugin, snapshot.file.path);
			});
		}

		// Named for the label, since the app's confirmation shows only the file name.
		const remove = row.createEl('button', 'clickable-icon sheetsmith-snapshots-delete');
		const name = `Delete ${snapshot.label}`;
		remove.setAttribute('aria-label', name);
		remove.setAttribute('title', name);
		setIcon(remove, 'trash-2');
		remove.addEventListener('click', () => void this.delete(snapshot, row, remove));
	}

	/**
	 * Put the sheet into compare with this row's snapshot, read before the
	 * window closes: a snapshot that cannot be compared keeps the window open
	 * and says why under its row, in place (UI.md §10). The compared row's
	 * press closes the window and changes nothing.
	 */
	private async compare(
		comparer: SnapshotComparer,
		snapshot: FoundSnapshot,
		row: HTMLElement,
		compared: boolean,
	): Promise<void> {
		if (compared) {
			this.close();
			return;
		}
		const error = await comparer.compareWith(snapshot.file);
		if (error === null) {
			this.close();
			return;
		}
		let said = row.querySelector<HTMLElement>('.sheetsmith-snapshots-row-error');
		said ??= row.createDiv('sheetsmith-snapshots-row-error');
		said.setText(error);
		this.live?.setText(error);
	}

	/**
	 * The app's own confirmation, which honours the reader's trash preference.
	 * The modal re-focuses once it resolves: the confirmation is a second modal
	 * over this one, and where focus lands when it closes is the app's business.
	 */
	private async delete(snapshot: FoundSnapshot, row: HTMLElement, button: HTMLElement): Promise<void> {
		await this.app.fileManager.promptForDeletion(snapshot.file);
		// Asked of the vault rather than of the answer: a delete that failed
		// after a yes leaves the file, and the row with it.
		if (this.app.vault.getAbstractFileByPath(snapshot.file.path) !== null) {
			button.focus();
			return;
		}
		const rows = Array.from(this.timeline?.querySelectorAll('.sheetsmith-snapshots-row') ?? []);
		const at = rows.indexOf(row);
		const next = rows[at + 1] ?? rows[at - 1] ?? null;
		this.snapshots = this.snapshots.filter((one) => one !== snapshot);
		const group = row.closest('.sheetsmith-snapshots-group');
		row.remove();
		// A month left with no rows loses its heading with them.
		if (group && !group.querySelector('.sheetsmith-snapshots-row')) group.remove();
		this.count?.setText(countOf(this.snapshots.length));
		this.live?.setText(`Deleted ${snapshot.label}.`);
		const open = next?.querySelector<HTMLElement>('.sheetsmith-snapshots-open');
		if (open) {
			open.focus();
			return;
		}
		// None left: the empty sentence, and focus where the reader can take one,
		// with the entry left as it was, so a reader pruning gets no keyboard.
		this.drawTimeline();
		if (this.newButton) this.newButton.focus();
		else this.emptySentence()?.focus();
	}

	private firstOpen(): HTMLElement | null {
		return this.timeline?.querySelector<HTMLElement>('.sheetsmith-snapshots-open') ?? null;
	}

	/** The empty sentence, made focusable so focus has somewhere to stand. */
	private emptySentence(): HTMLElement | null {
		const empty = this.timeline?.querySelector<HTMLElement>('.sheetsmith-snapshots-empty') ?? null;
		empty?.setAttribute('tabindex', '-1');
		return empty;
	}
}

/** Open `character`'s snapshots modal. What every door shares. */
export function openSnapshots(
	plugin: SheetsmithPlugin,
	character: TFile,
	opening: SnapshotsOpening,
): SnapshotsModal {
	const modal = new SnapshotsModal(plugin, character, opening);
	modal.open();
	return modal;
}
