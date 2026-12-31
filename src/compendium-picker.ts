/*
 * The window a reader picks compendium entries from
 * (`docs/features/compendium.md`, **The picker**).
 *
 * **An Obsidian `Modal`, not a `SuggestModal`**, on `snapshot-modal.ts`'s
 * precedent: a suggest modal chooses one thing, and this chooses any number.
 *
 * **It knows no component.** What an entry becomes, what the sheet calls a field or
 * a value, which group an entry lands in and what is set up wrongly for the whole
 * list are asked of whoever opened it, so the preview shows the record that will be
 * written rather than a second reading of the entry.
 *
 * **Never more than a page of rows is drawn at once.** Drawing is the one step
 * whose cost grows badly with the size of a compendium (**Q6**), so typing
 * filters every entry and draws the first hundred.
 *
 * **And never for longer than a frame.** A row says whether its entry needs
 * attention, which may work the whole sheet out, so a page is drawn from the top
 * in turns that let a keystroke in. A row is never drawn without its mark: one
 * that arrived later would move the rows under a finger, and one guessed at could
 * be contradicted by the pick.
 *
 * **Review is a second list in the first one's place.** The first is kept as it was
 * drawn, so going back finds its filters, its pages and its place without drawing
 * any of it again.
 *
 * It keeps the list it opened with: a file changing underneath moves no row
 * under a finger, and what is written is what the preview showed.
 */

import { App, Component, Modal } from 'obsidian';
import type { FilterOf } from './compendium-filters';
import { answersSearch, folded, PAGE, problemsSummary, searchWords } from './compendium-list';
import { PickerFilters } from './compendium-picker-filters';
import { inGroups } from './compendium-picker-groups';
import { OnTheSheet } from './compendium-picker-marks';
import { drawPickerPreview } from './compendium-picker-preview';
import { drawPickerRow, PickerRow } from './compendium-picker-row';
import { countEntries } from './compendium-tally';
import { filterValuesOf, optionsOf } from './compendium-values';
import { messageOf } from './error-message';
import { translateChange } from './formula/translate-names';
import {
	byNameThenBook,
	CompendiumEntry,
	CompendiumSystem,
	entryTitle,
	isReplaced,
	kindIn,
	missingKind,
	missingSystem,
	problemText,
	replacementsOf,
	tieKey,
} from './parse/compendium';
import { series } from './parse/spelled';
import { CompendiumKind, EntryValue, PickCovered, PickedEntry, PickedRecord, PickGroup, PickGrouping, PickRequest, PickSource } from './types';
import type { EditorTarget } from './editor/compendium-editor';
import { TEXT } from './en';
import { ConfirmModal } from './ui/confirm-modal';
import { drawEntryCheck } from './ui/entry-check';
import { countOf, grouped, nounInSentence, pluralInSentence } from './ui/noun-in-sentence';
import { revealWhenTruncated } from './ui/truncation';

/** How long a run of drawing may hold the screen before it lets a frame through. */
const YIELD_AFTER = 16;

/** How many of a kind's filter fields a row has room for beside its name and book. */
const COLUMNS = 3;

/** Tells one picker's ids from the next one's. */
let opened = 0;

export interface PickerOptions {
	request: PickRequest;
	/** The id of the system the layout names, for the sentence where it is missing. */
	system: string;
	/** The layout's own names for the compendium's. */
	names: ReadonlyMap<string, string>;
	/** The compendium folder, for the same sentence. */
	folder: string;
	/** Read the system, or null where the folder holds none with that id. */
	open: () => Promise<CompendiumSystem | null>;
	/** Open the compendium editor on an entry or a new one, where whoever opened this can. */
	edit?: (target: PickerEdit) => void;
	/**
	 * How to open the layout editor on the list this picks for, where whoever opened
	 * this can: null where it cannot be opened now, which has been said.
	 */
	editList?: () => (() => void) | null;
}

/** What the picker asks the editor for: an entry, or a new one of the kind. */
export type PickerEdit = Omit<EditorTarget, 'game'>;

/** An entry as a component is handed it, its modifiers in the layout's names. */
export function pickedEntry(
	entry: CompendiumEntry,
	names: ReadonlyMap<string, string>,
): PickedEntry {
	return {
		tie: entry.tie,
		name: entry.name,
		values: entry.values,
		modifiers: entry.modifiers.map(({ effect, applies }) => ({
			effect: translateChange(effect, names),
			applies,
		})),
	};
}

/** One entry as the list filters and draws it. */
interface Listed {
	entry: CompendiumEntry;
	key: string;
	/** The name as a search compares it. */
	name: string;
	/** What each filter reads of it, in the filters' order: each field, then the book. */
	facets: readonly (readonly string[])[];
	/** What each column of its row says. */
	columns: readonly string[];
	/** What it says that no field of the list takes. */
	also: readonly string[];
	/** The group it is listed under, where the list has headings. */
	group: PickGroup | null;
	replaced: boolean;
}

/** One drawn row. */
interface Row extends PickerRow {
	one: Listed;
	/** The heading over it, which covers the top of the list while the row is there. */
	heading: HTMLElement | null;
}

/** One group as it is drawn: its rows, under a heading where the list has any. */
interface Section {
	key: string;
	heading: HTMLElement | null;
	rows: HTMLElement;
	/** Say how many entries it has. */
	count: (entries: number) => void;
}

/** A list as it is drawn: every entry, or those that are chosen. */
interface View {
	/** Tells its rows' ids from the other one's. */
	id: string;
	el: HTMLElement;
	/** The entries it lists, all of them, whether or not they are drawn. */
	shown: readonly Listed[];
	rows: Map<string, Row>;
	sections: Map<string, Section>;
	/** How many rows the pages asked for come to, drawn or still to be. */
	paged: number;
	/** The row last used, which is the one a Tab stops at. */
	current: string | null;
	/** The open preview, and what it belongs to, unloaded as the next one opens. */
	preview: { key: string; el: HTMLElement; owner: Component } | null;
	/** The entry whose preview is to be open once its row is drawn again. */
	reopen: string | null;
}

export class CompendiumPicker extends Modal {
	private readonly id = `sheetsmith-compendium-picker-${++opened}`;
	private closed = false;

	private system: CompendiumSystem | null = null;
	private source: PickSource | null = null;
	/** Every entry of the kind, in the order the list and the note take them. */
	private listed: readonly Listed[] = [];
	/** What was said once for the whole list, which no row says again. */
	private covered: PickCovered | undefined;
	/** The next turn of drawing, where a page is part drawn. */
	private turn: number | null = null;
	private readonly records = new Map<string, PickedRecord>();
	private readonly chosen = new Set<string>();
	private readonly sheet: OnTheSheet;
	private filters: PickerFilters | null = null;
	private showReplaced = false;
	/** A sentence for each thing set up wrongly for the whole list. */
	private faults: readonly string[] = [];
	/** What the headings say, where the list has any. */
	private heading: PickGrouping | null = null;
	/** How many fields a row has a column for. */
	private columns = 0;

	private head!: HTMLElement;
	private search!: HTMLInputElement;
	/** What stands in place of the search and the filters while reviewing. */
	private reviewed!: HTMLElement;
	private scroller!: HTMLElement;
	/** The lines over the first group, which scroll away with it. */
	private above!: HTMLElement;
	/** The list on screen, and while that is Review's, the one it stands in for and its place. */
	private view!: View;
	private kept: { view: View; place: number } | null = null;
	/** Seen while the files are read or cannot be, and heard alone once there is a list. */
	private status!: HTMLElement;
	private count!: HTMLElement;
	private more!: HTMLButtonElement;
	private none!: HTMLElement;
	private chosenCount!: HTMLElement;
	private chosenNames!: HTMLElement;
	/** What a tick says aloud, in one message: the row's warning, then the count. */
	private live!: HTMLElement;
	private reviewButton!: HTMLButtonElement;
	private addButton!: HTMLButtonElement;

	constructor(
		app: App,
		private readonly options: PickerOptions,
	) {
		super(app);
		this.sheet = new OnTheSheet(options.request.ties, options.request.names);
	}

	/** The noun of the list, as a sentence counts more than one of them. */
	private get plural(): string {
		return pluralInSentence(this.options.request.noun);
	}

	onOpen(): void {
		const { modalEl, titleEl, contentEl } = this;
		modalEl.addClass('sheetsmith-compendium-picker-modal');
		titleEl.setText(`Add ${this.plural}`);
		titleEl.id = `${this.id}-title`;
		modalEl.setAttribute('aria-labelledby', titleEl.id);
		contentEl.empty();
		this.head = contentEl.createDiv('sheetsmith-compendium-picker-head-line');
		// First in the window and there before the files are read, since the app
		// focuses the first control as it opens, and only where there is a keyboard.
		const looksFor = `Search ${this.plural}`;
		this.search = this.head.createEl('input', {
			type: 'search',
			cls: 'sheetsmith-compendium-picker-search',
			attr: { placeholder: looksFor, 'aria-label': looksFor, autocomplete: 'off', spellcheck: 'false' },
		});
		this.search.addEventListener('input', () => {
			this.refilter();
			this.showResults();
		});
		this.search.addEventListener('keydown', (event) => {
			if (event.key !== 'ArrowDown' || event.isComposing || this.system === null) return;
			const first = this.view.shown[0];
			if (first === undefined) return;
			event.preventDefault();
			this.goTo(first.key);
		});
		this.status = contentEl.createDiv({ cls: 'sheetsmith-compendium-picker-status', attr: { role: 'status' } });
		this.status.setText('Reading the compendium…');
		this.scope.register(['Mod'], 'Enter', () => {
			this.add();
			return false;
		});
		void this.read();
	}

	onClose(): void {
		this.closed = true;
		this.stopDrawing();
		this.filters?.shut();
		if (this.system !== null) for (const view of [this.view, ...(this.kept === null ? [] : [this.kept.view])]) this.closePreview(view);
		this.contentEl.empty();
	}

	/** Read the system and draw it, or the sentence for why there is no list. */
	private async read(): Promise<void> {
		const { open, request, system: id, folder, names } = this.options;
		let system: CompendiumSystem | null;
		try {
			system = await open();
		} catch (error) {
			if (!this.closed) this.refuse(`The compendium could not be read: ${messageOf(error)}`);
			return;
		}
		if (this.closed) return;
		if (system === null) {
			this.refuse(missingSystem(id, folder, 'in the layout editor'));
			return;
		}
		this.titleEl.appendText(' ');
		this.titleEl.createSpan({ cls: 'sheetsmith-compendium-picker-from', text: `from ${system.name}` });
		const kind = kindIn(system, request.kind);
		if (kind === null) {
			this.refuse(missingKind(system, request.kind, 'for this list, in the layout editor'));
			return;
		}
		const entries = system.entries.filter((entry) => entry.kind === kind.id).sort(byNameThenBook);
		if (entries.length === 0) {
			this.refuse(`${system.name} has no ${this.plural} yet.`, system);
			this.drawWrite(this.contentEl, kind);
			return;
		}
		this.source = { kind, names };
		const filters = this.index(system, this.source, entries);
		this.status.setText('');
		this.status.addClass('sheetsmith-sr-only');
		this.draw(system, this.source, filters);
		this.system = system;
		this.refilter(true);
	}

	/** One sentence in place of the list, with what is wrong with the files where that is why. */
	private refuse(said: string, system?: CompendiumSystem): void {
		const had = this.search.contains(this.search.ownerDocument.activeElement);
		this.head.remove();
		this.status.setText(said);
		this.status.addClass('sheetsmith-compendium-picker-refused');
		if (system !== undefined) this.drawProblems(this.contentEl, system);
		// The control the reader was on is gone, so the sentence takes its place.
		this.status.tabIndex = -1;
		if (had) this.status.focus();
	}

	/** Read every entry once, as the filters and the rows need it, and answer with the filters. */
	private index(system: CompendiumSystem, source: PickSource, entries: readonly CompendiumEntry[]): readonly FilterOf[] {
		const { request } = this.options;
		const { kind } = source;
		const wordOf = (field: string, value: EntryValue | undefined) => request.word(field, value, source);
		const fills = (field: string): boolean => wordOf(field, undefined) !== null;
		// A replaced entry is out of the list until it is asked for, so it is no sign of a fault.
		const current = entries.filter((entry) => !isReplaced(system, entry.tie));
		const setup = request.check?.(
			countEntries(current, kind.fields.map(({ id }) => id).filter(fills), source.names),
			source,
		);
		this.covered = setup?.covered;
		this.faults = setup?.lines ?? [];
		const grouping = kind.fields.some(({ id }) => id === request.group?.field) ? request.group : undefined;
		const headed = grouping !== undefined && setup?.ungrouped !== true;
		const placed = headed ? inGroups(entries, grouping, source) : entries.map((entry) => ({ entry, group: null }));
		const { fields, values } = filterValuesOf(kind, placed.map(({ entry }) => entry), wordOf, grouping?.field);
		this.heading = headed ? grouping : null;
		const at = [...fields.keys()];
		const offered = at.filter((one) => fields[one]?.field.filter === true && fields[one]?.field.id !== this.heading?.field);
		const columns = offered.slice(0, COLUMNS);
		const apart = offered.filter((one) => !fills(fields[one]?.field.id ?? ''));
		this.columns = columns.length;
		this.listed = placed.map(({ entry, group }, one) => {
			const { words = [], said = [] } = values[one] ?? {};
			return {
				entry,
				key: tieKey(entry.tie),
				name: folded(entry.name),
				facets: [...words, [entry.book]],
				columns: columns.map((column) => said[column] ?? ''),
				also: apart.flatMap((field) => {
					const held = (words[field] ?? []).join(', ');
					return held === '' ? [] : [`${fields[field]?.label ?? ''} ${held}`];
				}),
				group,
				replaced: isReplaced(system, entry.tie),
			};
		});
		const start = grouping?.start;
		return [
			...fields.map(({ field, label, options, called }): FilterOf => {
				const offers = options.filter((option) => option !== '');
				if (start === undefined || grouping === undefined || field.id !== grouping.field) return { label, options: offers };
				const lands = new Set(called.filter(([value]) => grouping.of(value, source).key === start.key).map(([, word]) => word));
				const ticked = offers.filter((option) => lands.has(option));
				// Nothing lands there, so the group's own name says why the list is empty.
				return ticked.length > 0
					? { label, options: offers, start: ticked }
					: { label, options: [...new Set([...offers, start.name])], start: [start.name] };
			}),
			{ label: 'Book', options: optionsOf(entries.map(({ book }) => book)) },
		];
	}

	/** Everything under Search: the filters, the list in a scroller, then the bar. */
	private draw(system: CompendiumSystem, { kind }: PickSource, filters: readonly FilterOf[]): void {
		const { contentEl, options: { request } } = this;
		this.modalEl.addClass('sheetsmith-compendium-picker-listing');
		this.filters = new PickerFilters(
			{
				modal: this,
				head: this.head,
				into: contentEl,
				id: this.id,
				noun: request.noun,
				changed: () => this.refilter(),
				clear: () => this.clearFilters(),
			},
			filters,
		);
		this.reviewed = contentEl.createDiv('sheetsmith-compendium-picker-reviewed');
		this.reviewed.hidden = true;

		const scroller = contentEl.createDiv('sheetsmith-compendium-picker-scroller');
		this.scroller = scroller;
		scroller.style.setProperty('--sheetsmith-picker-columns', String(this.columns + 1));
		this.above = scroller.createDiv('sheetsmith-compendium-picker-above');
		this.drawFaults(this.above);
		if (this.listed.some((one) => one.replaced)) {
			const { el, box } = drawEntryCheck(this.above, 'sheetsmith-compendium-picker-switch');
			el.createSpan({ text: TEXT.showReplacedEntries });
			box.addEventListener('change', () => {
				this.showReplaced = box.checked;
				this.refilter();
			});
		}
		this.drawProblems(this.above, system);
		this.view = this.newView(this.id);
		scroller.appendChild(this.view.el);
		this.none = scroller.createDiv('sheetsmith-compendium-picker-none');
		this.none.createSpan({ text: `No ${this.plural} match.` });
		this.none
			.createEl('button', { text: 'Clear filters' })
			.addEventListener('click', () => this.clearFilters());
		const foot = scroller.createDiv('sheetsmith-compendium-picker-foot');
		this.count = foot.createDiv('sheetsmith-compendium-picker-count');
		this.more = foot.createEl('button', 'sheetsmith-compendium-picker-more');
		this.more.addEventListener('click', () => {
			const next = this.view.shown[this.view.paged];
			this.drawPage();
			// The last page empties the line on screen, so what is heard is said for itself.
			this.status.setText(this.count.textContent || countOf(this.view.shown.length, request.noun));
			if (next !== undefined) this.goTo(next.key);
		});
		this.drawWrite(foot, kind);
		this.drawBar();
	}

	private drawBar(): void {
		const { contentEl, listed, options: { request } } = this;
		const bar = contentEl.createDiv('sheetsmith-compendium-picker-bar');
		const words = bar.createDiv('sheetsmith-compendium-picker-words');
		// The longest these counts could get, laid out unseen in the same place, so the
		// line has its height before anything is ticked and never grows.
		words.createSpan({
			cls: 'sheetsmith-compendium-picker-room',
			text: this.countsOf(listed.length, listed.length),
			attr: { 'aria-hidden': 'true' },
		});
		const said = words.createSpan('sheetsmith-compendium-picker-tally');
		this.chosenCount = said.createSpan('sheetsmith-compendium-picker-chosen');
		this.chosenNames = said.createSpan('sheetsmith-compendium-picker-names');
		this.reviewButton = bar.createEl('button', 'sheetsmith-compendium-picker-review');
		this.reviewButton.dataset.longest = TEXT.showAll;
		this.reviewButton.addEventListener('click', () => this.review());
		this.reviewButton.addEventListener('blur', () => this.paintBar());
		this.addButton = bar.createEl('button', 'mod-cta sheetsmith-compendium-picker-add');
		this.addButton.dataset.longest = `Add ${countOf(listed.length, request.noun)}`;
		this.addButton.addEventListener('click', () => this.add());
		this.live = bar.createDiv({ cls: 'sheetsmith-sr-only', attr: { 'aria-live': 'polite' } });
		this.paintBar();
	}

	/** **Write a new spell**, under the list whether or not anything is in it. */
	private drawWrite(into: HTMLElement, kind: CompendiumKind): void {
		const { edit } = this.options;
		if (edit === undefined) return;
		into
			.createEl('button', {
				cls: 'sheetsmith-compendium-picker-write',
				text: `Write a new ${nounInSentence(kind.name)}`,
			})
			.addEventListener('click', () => {
				// What was looked for and is not there is what is about to be written.
				const list = this.kept?.view ?? this.view;
				const name = this.system !== null && list.shown.length === 0 ? this.search.value.trim() : '';
				this.leaveFor('compendium', () => edit({ write: { kind: kind.id, name } }));
			});
	}

	/** Close, then open an editor: this would lie over its tab. Asks first where a choice would be lost. */
	private leaveFor(editor: 'compendium' | 'layout', open: () => void): void {
		const go = (): void => {
			this.close();
			open();
		};
		const { size } = this.chosen;
		const { noun } = this.options.request;
		if (size === 0) {
			go();
			return;
		}
		const lost =
			size === 1 ? `The ${nounInSentence(noun)} you chose is not added.` : `The ${countOf(size, noun)} you chose are not added.`;
		new ConfirmModal(this.app, `Open the ${editor} editor? ${lost}`, 'Open editor', go).open();
	}

	/** What is set up wrongly for the whole list, and the way to where it is put right. */
	private drawFaults(into: HTMLElement): void {
		if (this.faults.length === 0) return;
		const { editList } = this.options;
		const el = into.createDiv('sheetsmith-compendium-picker-faults');
		const lines = el.createEl('ul');
		for (const text of this.faults) lines.createEl('li', { text });
		if (editList === undefined) return;
		el.createEl('button', { cls: 'sheetsmith-compendium-picker-edit-list', text: TEXT.openLayoutEditor }).addEventListener('click', () => {
			// Asked before anything closes, so what is chosen stays where there is nothing to open.
			const open = editList();
			if (open !== null) this.leaveFor('layout', open);
		});
	}

	/** `2 problems in this compendium`, opening to a line for each. */
	private drawProblems(into: HTMLElement, { problems }: CompendiumSystem): void {
		if (problems.length === 0) return;
		const details = into.createEl('details', 'sheetsmith-compendium-picker-problems');
		details.createEl('summary', { text: problemsSummary(problems.length) });
		const list = details.createEl('ul');
		for (const problem of problems) list.createEl('li', { text: problemText(problem) });
	}

	/** Empty the search and every filter. Which entries are offered at all stays as it was. */
	private clearFilters(): void {
		this.search.value = '';
		this.filters?.empty();
		this.refilter();
		this.search.focus();
	}

	/** Work out which entries are left, and draw the first page of them. `quiet` as the window opens. */
	private refilter(quiet = false): void {
		const { filters, view } = this;
		if (this.system === null || filters === null) return;
		const asked = searchWords(this.search.value);
		const offered = this.showReplaced ? this.listed : this.listed.filter((one) => !one.replaced);
		view.shown = offered.filter((one) => answersSearch(one.name, asked) && filters.keeps(one.facets));
		const said = filters.say(view.shown.length, offered.length, asked.length > 0 || filters.set);
		if (!quiet) this.status.setText(said);
		view.reopen = view.preview?.key ?? view.reopen;
		this.closePreview();
		view.rows.clear();
		view.sections.clear();
		view.el.empty();
		view.paged = 0;
		view.current = null;
		this.drawPage();
		this.scroller.scrollTop = 0;
	}

	/**
	 * After a search, bring the results up where the lines over them leave less than
	 * half the room: over a phone's keyboard that is not one whole row.
	 */
	private showResults(): void {
		if (this.system === null) return;
		const { scroller, view } = this;
		const results = view.el.hidden ? this.none : view.el;
		const above = results.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
		if (above > scroller.clientHeight / 2) scroller.scrollTop += above;
	}

	/* --- The list --------------------------------------------------------------------- */

	private newView(id: string): View {
		const el = createDiv('sheetsmith-compendium-picker-list');
		el.addEventListener('keydown', (event) => this.onRowKey(event));
		return { id, el, shown: [], rows: new Map(), sections: new Map(), paged: 0, current: null, preview: null, reopen: null };
	}

	/** Draw the next page of rows, and say how many of how many it comes to. */
	private drawPage(): void {
		const { view } = this;
		view.paged = Math.min(view.shown.length, view.paged + PAGE);
		// Room for the page while it is part drawn, so the scroll position holds.
		view.el.setCssStyles({ minHeight: `${this.scroller.clientHeight}px` });
		this.drawRows();
		this.paintFoot();
	}

	private paintFoot(): void {
		const { shown, paged, el } = this.view;
		const left = shown.length - paged;
		this.none.hidden = shown.length > 0;
		el.hidden = shown.length === 0;
		this.count.setText(left === 0 ? '' : `Showing ${grouped(paged)} of ${grouped(shown.length)}`);
		this.more.setText(`Show ${Math.min(left, PAGE)} more`);
	}

	/** Draw what the page still lacks, a turn at a time, from the top. */
	private drawRows(): void {
		this.stopDrawing();
		const { view } = this;
		const since = performance.now();
		while (view.rows.size < view.paged) {
			const one = view.shown[view.rows.size];
			if (one === undefined) break;
			this.drawRow(view, one);
			if (view.rows.size < view.paged && performance.now() - since >= YIELD_AFTER) {
				this.turn = this.modalEl.win.setTimeout(() => this.drawRows(), 0);
				break;
			}
		}
		// Not offered under a list still growing, where it would move from a press.
		this.more.hidden = this.turn !== null || view.paged === view.shown.length;
		if (this.turn !== null) return;
		view.el.setCssStyles({ minHeight: '' });
		view.reopen = null;
	}

	private stopDrawing(): void {
		if (this.turn !== null) this.modalEl.win.clearTimeout(this.turn);
		this.turn = null;
	}

	/** The rows an entry goes with, under a heading of their own where the list has groups. */
	private sectionFor(view: View, group: PickGroup | null): Section {
		const key = group?.key ?? '';
		const drawn = view.sections.get(key);
		if (drawn !== undefined) return drawn;
		const el = view.el.createDiv('sheetsmith-compendium-picker-group');
		const id = `${view.id}-group-${view.sections.size}`;
		const heading = group === null ? null : el.createEl('h3', 'sheetsmith-compendium-picker-heading');
		let count: Section['count'] = () => undefined;
		if (heading !== null && group !== null) {
			heading.id = id;
			revealWhenTruncated(heading.createSpan({ cls: 'sheetsmith-compendium-picker-heading-name', text: group.name }));
			const seen = heading.createSpan({ cls: 'sheetsmith-compendium-picker-heading-count', attr: { 'aria-hidden': 'true' } });
			const heard = heading.createSpan('sheetsmith-sr-only');
			count = (entries) => {
				seen.setText(grouped(entries));
				heard.setText(` ${countOf(entries, this.options.request.noun)}`);
			};
		}
		const rows = el.createEl('ul', 'sheetsmith-compendium-picker-rows');
		rows.setAttribute('aria-labelledby', heading === null ? this.titleEl.id : id);
		const section = { key, heading, rows, count };
		// Every entry of it, and not only those a page has drawn.
		if (group !== null) count(view.shown.filter((one) => one.group?.key === key).length);
		view.sections.set(key, section);
		return section;
	}

	private drawRow(view: View, one: Listed): void {
		const { system } = this;
		if (system === null) return;
		const { heading, rows } = this.sectionFor(view, one.group);
		const parts = drawPickerRow(rows, `${view.id}-row-${view.rows.size}`, {
			name: one.entry.name,
			fields: one.columns,
			book: one.entry.book,
			marks: this.sheet.marks(one.entry, system),
			replaced: one.replaced ? `Replaced by ${series(replacementsOf(system, one.entry.tie).map(entryTitle))}` : null,
			wrong: this.record(one)?.mark ?? null,
		});
		const row: Row = { ...parts, one, heading };
		row.el.dataset.tie = one.key;
		this.tick(row);
		view.rows.set(one.key, row);
		// The rows are one stop for Tab, and until one is used that is the first.
		if (view.current === null) view.current = one.key;
		this.stopAt(row, view.current === one.key);
		row.box.addEventListener('change', () => this.choose(one, row.box.checked));
		row.button.addEventListener('click', () => {
			this.use(one.key);
			this.togglePreview(one.key, true);
		});
		if (view.reopen !== one.key) return;
		view.reopen = null;
		this.togglePreview(one.key);
	}

	/** Show whether a row is chosen. */
	private tick({ el, box, one }: Row): void {
		const on = this.chosen.has(one.key);
		box.checked = on;
		el.toggleClass('sheetsmith-compendium-picker-ticked', on);
	}

	private stopAt({ box, button }: Row, on: boolean): void {
		for (const control of [box, button]) control.tabIndex = on ? 0 : -1;
	}

	/** Make a row the one a Tab stops at. */
	private use(key: string): void {
		const { view } = this;
		const [was, now] = [view.rows.get(view.current ?? ''), view.rows.get(key)];
		if (now === undefined || was === now) return;
		if (was !== undefined) this.stopAt(was, false);
		this.stopAt(now, true);
		view.current = key;
	}

	/** Put the reader on a row, which is then the one a Tab stops at. */
	private goTo(key: string, part: 'box' | 'button' = 'box'): void {
		this.use(key);
		this.view.rows.get(key)?.[part].focus();
	}

	/** The record an entry becomes, worked out once, so the preview and the write agree. */
	private record(one: Listed): PickedRecord | null {
		if (this.source === null) return null;
		let record = this.records.get(one.key);
		if (record === undefined) {
			record = this.options.request.convert(pickedEntry(one.entry, this.source.names), this.source, this.covered);
			this.records.set(one.key, record);
		}
		return record;
	}

	/* --- What is chosen --------------------------------------------------------------- */

	private choose(one: Listed, on: boolean): void {
		if (on) this.chosen.add(one.key);
		else this.chosen.delete(one.key);
		this.use(one.key);
		const row = this.view.rows.get(one.key);
		if (row !== undefined) this.tick(row);
		this.paintBar();
		if (this.kept !== null && one.group !== null) {
			const { key } = one.group;
			const held = this.view.shown.filter((other) => other.group?.key === key && this.chosen.has(other.key));
			this.view.sections.get(key)?.count(held.length);
		}
		const warned = on && this.system !== null ? this.sheet.marks(one.entry, this.system).warned : [];
		this.live.setText([...warned, this.chosenText()].join('. '));
	}

	/** `4 chosen, 1 already on the sheet`, the second count only where there are any. */
	private countsOf(chosen: number, here: number): string {
		if (chosen === 0) return 'None chosen';
		const counted = `${grouped(chosen)} chosen`;
		return here === 0 ? counted : `${counted}, ${grouped(here)} already on the sheet`;
	}

	/** Everything chosen, in the list's order, what a search or a filter hides included. */
	private picked(): readonly Listed[] {
		return this.chosen.size === 0 ? [] : this.listed.filter((one) => this.chosen.has(one.key));
	}

	private chosenText(picked = this.picked()): string {
		return this.countsOf(picked.length, picked.filter(({ entry }) => this.sheet.has(entry)).length);
	}

	private paintBar(): void {
		const picked = this.picked();
		const { noun } = this.options.request;
		const [said, reviewing] = [this.chosenText(picked), this.kept !== null];
		this.chosenCount.setText(said);
		this.chosenNames.setText(picked.length === 0 ? '' : ` · ${picked.map(({ entry }) => entry.name).join(', ')}`);
		this.reviewed.setText(said);
		this.addButton.disabled = picked.length === 0;
		this.addButton.setText(picked.length === 0 ? `Add ${this.plural}` : `Add ${countOf(picked.length, noun)}`);
		const { reviewButton: button } = this;
		button.setText(reviewing ? TEXT.showAll : 'Review');
		// Left on while it is focused, so nothing takes it out from under the reader.
		button.disabled = picked.length === 0 && !reviewing && button !== button.ownerDocument.activeElement;
	}

	/** Show what is chosen and nothing else, or go back to the list as it was left. */
	private review(): void {
		const { kept, scroller } = this;
		if (kept === null && this.chosen.size === 0) return;
		this.stopDrawing();
		this.filters?.shut();
		const was = this.view;
		if (kept === null) {
			this.kept = { view: was, place: scroller.scrollTop };
			this.view = this.newView(`${this.id}-review`);
			this.view.shown = this.picked();
		} else {
			this.closePreview();
			this.kept = null;
			this.view = kept.view;
			for (const row of this.view.rows.values()) this.tick(row);
		}
		was.el.replaceWith(this.view.el);
		const reviewing = kept === null;
		this.head.hidden = reviewing;
		if (this.filters !== null) this.filters.el.hidden = reviewing;
		this.above.hidden = reviewing;
		this.reviewed.hidden = !reviewing;
		this.paintBar();
		if (kept === null) this.drawPage();
		else {
			this.drawRows();
			this.paintFoot();
		}
		scroller.scrollTop = kept?.place ?? 0;
	}

	/** Hand over every chosen record, in the list's order, and close. */
	private add(): void {
		const { source } = this;
		if (this.chosen.size === 0 || source === null) return;
		const picks = this.picked().flatMap((one) => {
			const record = this.record(one);
			return record === null ? [] : [{ entry: pickedEntry(one.entry, source.names), record }];
		});
		const records = this.options.request.together(picks, source);
		this.close();
		this.options.request.add(records);
	}

	/* --- The preview ------------------------------------------------------------------ */

	/**
	 * Scroll the open preview into view, as far as its row stays in view under the
	 * heading: a press on a row near the foot would otherwise seem to do nothing.
	 */
	private showPreview(): void {
		const { scroller, view: { preview, rows } } = this;
		const row = preview === null ? undefined : rows.get(preview.key);
		if (preview === null || row === undefined) return;
		const seen = scroller.getBoundingClientRect();
		const under = preview.el.getBoundingClientRect().bottom - seen.bottom;
		const above = row.el.getBoundingClientRect().top - seen.top - (row.heading?.offsetHeight ?? 0);
		// Above the view already, where a taller preview over it has just closed.
		if (above < 0 || under > 0) scroller.scrollTop += Math.min(above, Math.max(under, 0));
	}

	/**
	 * Open one entry under its row, closing whichever was open. `pressed` is a
	 * reader asking for it, who is then shown it.
	 */
	private togglePreview(key: string, pressed = false): void {
		const { view, options: { edit } } = this;
		const closing = view.preview?.key === key;
		view.reopen = null;
		this.closePreview();
		const row = view.rows.get(key);
		if (closing || row === undefined) return;
		const { one, preview: el } = row;
		const record = this.record(one);
		if (record === null) return;
		const owner = new Component();
		owner.load();
		view.preview = { key, el, owner };
		row.button.setAttribute('aria-expanded', 'true');
		el.hidden = false;
		void drawPickerPreview(this.app, el, { record, book: one.entry.book, also: one.also, heading: this.heading?.fills ?? null }, owner).then(() => {
			// Drawn after the press was answered, and usually most of its height.
			if (pressed && this.view.preview?.owner === owner) this.showPreview();
		});
		if (edit !== undefined) {
			el.createEl('button', { cls: 'sheetsmith-compendium-picker-edit', text: TEXT.openInCompendiumEditor }).addEventListener('click', () =>
				this.leaveFor('compendium', () => edit({ entry: one.entry.tie })),
			);
		}
		if (pressed) this.showPreview();
	}

	private closePreview(view = this.view): void {
		const { preview } = view;
		if (preview === null) return;
		view.preview = null;
		preview.owner.unload();
		preview.el.empty();
		preview.el.hidden = true;
		view.rows.get(preview.key)?.button.setAttribute('aria-expanded', 'false');
	}

	/** Arrows move between rows, Space chooses and Enter opens, on either control of a row. */
	private onRowKey(event: KeyboardEvent): void {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const { view } = this;
		const target = event.target as HTMLElement;
		const key = target.closest<HTMLElement>('.sheetsmith-compendium-picker-row')?.dataset.tie;
		const row = key === undefined ? undefined : view.rows.get(key);
		if (key === undefined || row === undefined || (target !== row.box && target !== row.button)) return;
		const part = target === row.box ? 'box' : 'button';
		switch (event.key) {
			case 'ArrowDown':
			case 'ArrowUp': {
				const step = event.key === 'ArrowDown' ? 1 : -1;
				const next = view.shown[view.shown.indexOf(row.one) + step];
				event.preventDefault();
				if (next !== undefined && view.rows.has(next.key)) this.goTo(next.key, part);
				else if (step > 0) {
					if (!this.more.hidden) this.more.focus();
				} else if (this.kept === null) this.search.focus();
				return;
			}
			case 'Enter':
				event.preventDefault();
				this.use(key);
				this.togglePreview(key, true);
				return;
			case ' ':
				// The box takes its own press; the button's would open the preview.
				if (part === 'box') return;
				event.preventDefault();
				row.box.checked = !row.box.checked;
				this.choose(row.one, row.box.checked);
		}
	}
}
