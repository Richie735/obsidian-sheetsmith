/*
 * A reader's posture on one open note, held by each view that draws a sheet:
 * the sheet and a snapshot (`view/sheet-view.ts`, `view/snapshot-view.ts`).
 *
 * Extracted from `sheet-view.ts` when the snapshot view became its second
 * holder (`docs/features/character-snapshots.md`), since two copies of the same
 * maps and their `clear()` drift silently: forget one `clear()` and a reopened
 * note inherits the last note's tab and records.
 *
 * **Not `sheet-posture.ts`**, which is a different posture: where focus and
 * scroll were before a rebuild, carried across it. This one is which parts of
 * the sheet the reader opened, carried across every rebuild until the note
 * changes. `harness/harness.ts` and the site's live example still keep copies of
 * these maps (`docs/BACKLOG.md` § Patterns).
 */

import type { RenderContext } from '../types';

/**
 * The reader's posture on one open note: which alternative is open in each
 * container, which records in each list, which groups are collapsed, and the
 * sentences a component has asked to hold — each by component id.
 *
 * Held by the view rather than in the note, because it is this reader's posture
 * and not the character's data — a plugin writing its own UI state into a file
 * the user hand-edits would break the promise the whole plugin rests on, and
 * Obsidian keeps its own folds out of markdown for the same reason. Held by the
 * view rather than in the component, because the sheet re-renders on every
 * committed edit: a tab set taking its state from its own closure would snap
 * back to the first tab the moment a pool inside it was edited.
 *
 * Cleared when the leaf moves to another file, so a reopened note starts from
 * the first tab with everything open rather than inheriting the last note's.
 */
export class ReaderPosture {
	private activeTab = new Map<string, number>();
	/** A `Set` rather than an index, since several records may be open at once. */
	private openRecords = new Map<string, Set<number>>();
	/** The *collapsed* keys, so absence is the default of open. */
	private collapsedGroups = new Map<string, Set<string>>();
	/** D8's held sentences (`types.ts`, `heldNotice`). */
	private heldNotices = new Map<string, string>();

	clear(): void {
		this.activeTab.clear();
		this.openRecords.clear();
		this.collapsedGroups.clear();
		this.heldNotices.clear();
	}

	/**
	 * Close every open record and keep the rest. A compare switching snapshots
	 * calls it (`docs/features/snapshot-switcher.md` §2): tabs and groups are
	 * keyed by component id, which means the same thing in every snapshot, while
	 * records are keyed by position, which a struck record shifts.
	 */
	forgetRecords(): void {
		this.openRecords.clear();
	}

	/** The posture half of one component's context. */
	contextFor(id: string): Pick<
		RenderContext,
		| 'activeTab'
		| 'onActivateTab'
		| 'openRecords'
		| 'onToggleRecord'
		| 'collapsedGroups'
		| 'onToggleGroup'
		| 'heldNotice'
		| 'onHoldNotice'
	> {
		return {
			activeTab: this.activeTab.get(id),
			onActivateTab: (index: number) => this.activeTab.set(id, index),
			openRecords: [...(this.openRecords.get(id) ?? [])],
			onToggleRecord: (index: number, open: boolean) => {
				const held = this.openRecords.get(id) ?? new Set<number>();
				if (open) held.add(index);
				else held.delete(index);
				this.openRecords.set(id, held);
			},
			collapsedGroups: [...(this.collapsedGroups.get(id) ?? [])],
			onToggleGroup: (key: string, collapsed: boolean) => {
				const held = this.collapsedGroups.get(id) ?? new Set<string>();
				if (collapsed) held.add(key);
				else held.delete(key);
				this.collapsedGroups.set(id, held);
			},
			heldNotice: this.heldNotices.get(id),
			onHoldNotice: (stored: string | null) => {
				if (stored === null) this.heldNotices.delete(id);
				else this.heldNotices.set(id, stored);
			},
		};
	}
}
