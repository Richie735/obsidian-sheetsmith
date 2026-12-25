/*
 * The window a reader picks compendium entries from
 * (`docs/features/compendium.md`, **The picker**).
 *
 * **An Obsidian `Modal`, not a `SuggestModal`**, on `snapshot-modal.ts`'s
 * precedent: a suggest modal chooses one thing, and this chooses any number.
 *
 * **It knows no component.** What an entry becomes, and what the sheet calls a
 * field or a value, are asked of whoever opened it, so the preview shows the
 * record that will be written rather than a second reading of the entry.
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
 * It keeps the list it opened with: a file changing underneath moves no row
 * under a finger, and what is written is what the preview showed.
 */

import { App, Component, Modal, setIcon } from 'obsidian';
import { answersSearch, folded, PAGE, problemsSummary, searchWords } from './compendium-list';
import { drawInertProse } from './compendium-prose';
import { messageOf } from './error-message';
import { translateChange } from './formula/translate-names';
import {
	byNameThenBook,
	CompendiumEntry,
	CompendiumSystem,
	entryFor,
	entryTitle,
	isReplaced,
	kindIn,
	missingKind,
	missingSystem,
	problemText,
	replacedTies,
	replacementsOf,
	tieKey,
} from './parse/compendium';
import { valueText } from './parse/entry-template';
import { series } from './parse/spelled';
import { CompendiumKind, EntryValue, PickedEntry, PickedRecord, PickRequest, PickSource } from './types';
import type { EditorTarget } from './editor/compendium-editor';
import { TEXT } from './en';
import { ConfirmModal } from './ui/confirm-modal';
import { drawEntryCheck } from './ui/entry-check';
import { countOf, nounInSentence, pluralInSentence } from './ui/noun-in-sentence';

/** How long a run of drawing may hold the screen before it lets a frame through. */
const YIELD_AFTER = 16;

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
	/** What each filter reads of it, in the filters' order: the book, then each field. */
	facets: readonly (readonly string[])[];
	/** The line under the name: the book, then each filter field's value. */
	detail: string;
	replaced: boolean;
}

/** One menu over the list, and what it is set to: `''` for everything. */
interface Filter {
	label: string;
	options: readonly string[];
	chosen: string;
	select: HTMLSelectElement | null;
}

/** One drawn row. */
interface Row {
	one: Listed;
	el: HTMLElement;
	box: HTMLInputElement;
	button: HTMLButtonElement;
}

/** One line under a row's name, beyond what the entry holds. */
interface Mark {
	icon: string;
	said: string;
	/** It asks for something, so it reads at full contrast. */
	warns?: boolean;
	/** What it says as a warning while the row is ticked, where it is about the sheet. */
	ticked?: string;
}

/** What a row shows of a value that is a number and nothing else. */
const BARE_NUMBER = /^-?\d+(?:\.\d+)?$/;

/** A name as it is compared with a record's: its case and how it is encoded aside. Both were trimmed when read. */
function sameName(text: string): string {
	return text.normalize().toLowerCase();
}

/** An icon and its words, one line of a row. */
function drawMark(into: HTMLElement, icon: string, said: string, warns = false): HTMLElement {
	const mark = into.createSpan('sheetsmith-compendium-picker-mark');
	mark.toggleClass('sheetsmith-compendium-picker-warns', warns);
	const glyph = mark.createSpan({ cls: 'sheetsmith-compendium-picker-mark-icon', attr: { 'aria-hidden': 'true' } });
	setIcon(glyph, icon);
	mark.createSpan({ text: said });
	return mark;
}

export class CompendiumPicker extends Modal {
	private readonly id = `sheetsmith-compendium-picker-${++opened}`;
	/** What a rendered preview belongs to, unloaded as the next one opens. */
	private preview: { key: string; el: HTMLElement; owner: Component } | null = null;
	private closed = false;

	private system: CompendiumSystem | null = null;
	private source: PickSource | null = null;
	/** Every entry of the kind, in the order the list and the note take them. */
	private listed: readonly Listed[] = [];
	/** The entries the filters leave, all of them, whether or not they are drawn. */
	private shown: readonly Listed[] = [];
	private readonly rows = new Map<string, Row>();
	/** How many rows the pages asked for come to, drawn or still to be. */
	private paged = 0;
	/** The next turn of drawing, where a page is part drawn. */
	private turn: number | null = null;
	/** The entry whose preview is to be open once its row is drawn again. */
	private reopen: string | null = null;
	private readonly records = new Map<string, PickedRecord>();
	private readonly chosen = new Set<string>();
	/** How many records of the list hold each tie. */
	private readonly held = new Map<string, number>();
	/** The names of the list's records that hold no tie. */
	private readonly untied: ReadonlySet<string>;
	private filters: Filter[] = [];
	private chosenOnly = false;
	private showReplaced = false;

	private search!: HTMLInputElement;
	private scroller!: HTMLElement;
	private list!: HTMLElement;
	private status!: HTMLElement;
	private count!: HTMLElement;
	private more!: HTMLButtonElement;
	private none!: HTMLElement;
	private chosenBox: { el: HTMLElement; box: HTMLInputElement } | null = null;
	private chosenCount!: HTMLElement;
	/** What a tick says aloud, in one message: the row's warning, then the count. */
	private live!: HTMLElement;
	private addButton!: HTMLButtonElement;

	constructor(
		app: App,
		private readonly options: PickerOptions,
	) {
		super(app);
		for (const tie of options.request.ties) {
			const key = tieKey(tie);
			this.held.set(key, (this.held.get(key) ?? 0) + 1);
		}
		this.untied = new Set(options.request.names.map(sameName));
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
		// First in the window and there before the files are read, since the app
		// focuses the first control as it opens, and only where there is a keyboard.
		this.search = contentEl.createEl('input', {
			type: 'search',
			cls: 'sheetsmith-compendium-picker-search',
			attr: { placeholder: 'Search by name', 'aria-label': 'Search by name', autocomplete: 'off', spellcheck: 'false' },
		});
		this.search.addEventListener('input', () => {
			this.refilter();
			this.showResults();
		});
		this.search.addEventListener('keydown', (event) => {
			if (event.key !== 'ArrowDown' || event.isComposing) return;
			const first = this.shown[0];
			if (first === undefined) return;
			event.preventDefault();
			this.rows.get(first.key)?.box.focus();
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
		this.closePreview();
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
		this.titleEl.setText(`Add ${this.plural} from ${system.name}`);
		const kind = kindIn(system, request.kind);
		if (kind === null) {
			this.refuse(missingKind(system, request.kind, 'for this list, in the layout editor'));
			return;
		}
		this.system = system;
		this.source = { kind, names };
		const entries = system.entries.filter((entry) => entry.kind === kind.id).sort(byNameThenBook);
		if (entries.length === 0) {
			this.refuse(`${system.name} has no ${this.plural} yet.`, system);
			this.drawWrite(this.contentEl, kind);
			return;
		}
		this.index(system, kind, entries);
		this.status.setText('');
		this.draw(system);
		this.refilter();
	}

	/** One sentence in place of the list, with what is wrong with the files where that is why. */
	private refuse(said: string, system?: CompendiumSystem): void {
		const had = this.search.contains(this.search.ownerDocument.activeElement);
		this.search.remove();
		this.status.setText(said);
		this.status.addClass('sheetsmith-compendium-picker-refused');
		if (system !== undefined) this.drawProblems(this.contentEl, system);
		// The control the reader was on is gone, so the sentence takes its place.
		this.status.tabIndex = -1;
		if (had) this.status.focus();
	}

	/** Read every entry once, as the filters and the rows need it. */
	private index(
		system: CompendiumSystem,
		kind: CompendiumKind,
		entries: readonly CompendiumEntry[],
	): void {
		const { request } = this.options;
		const source: PickSource = { kind, names: this.options.names };
		const fields = kind.fields.filter((field) => field.filter);
		/** Each different value's words, asked for once. */
		const words = fields.map(() => new Map<string, { text: string; order?: number }>());
		const word = (at: number, value: EntryValue): string => {
			const field = fields[at];
			const known = words[at];
			if (field === undefined || known === undefined) return valueText(value);
			const key = `${typeof value} ${valueText(value)}`;
			let found = known.get(key);
			if (found === undefined) {
				found = request.word(field.id, value, source) ?? {
					text: valueText(value),
					...(typeof value === 'number' ? { order: value } : {}),
				};
				known.set(key, found);
			}
			return found.text;
		};
		const labels = fields.map((field) => request.word(field.id, undefined, source)?.text ?? field.name);
		this.listed = entries.map((entry) => {
			const facets = fields.map((field, at) => {
				const value = entry.values.get(field.id);
				if (value === undefined) return [];
				return typeof value === 'object' ? value.map((one) => word(at, one)) : [word(at, value)];
			});
			const detail = facets
				// A bare "yes" or number says nothing on a row, where the menu names its field.
				.map((held, at) => {
					const text = held.join(', ');
					if (fields[at]?.type === 'toggle' && text !== '') return `${labels[at] ?? ''}: ${text}`;
					return BARE_NUMBER.test(text) ? `${labels[at] ?? ''} ${text}` : text;
				})
				.filter((text) => text !== '');
			return {
				entry,
				key: tieKey(entry.tie),
				name: folded(entry.name),
				facets: [[entry.book], ...facets],
				detail: [entry.book, ...detail].join(' · '),
				replaced: isReplaced(system, entry.tie),
			};
		});
		const orders = words.map(
			(known) => new Map([...known.values()].map(({ text, order }) => [text, order])),
		);
		this.filters = ['Book', ...labels].map((label, at) => {
			const found = [...new Set(this.listed.flatMap((one) => one.facets[at] ?? []))];
			const order = at === 0 ? undefined : orders[at - 1];
			return {
				label,
				chosen: '',
				select: null,
				options: found.sort((left, right) => {
					// Values with a place of their own first, in that order, then by name.
					const [a, b] = [order?.get(left) ?? Infinity, order?.get(right) ?? Infinity];
					return a === b ? left.localeCompare(right, undefined, { numeric: true }) : a - b;
				}),
			};
		});
	}

	/** Everything under Search: the filters and the list in one scroller, then the bar. */
	private draw(system: CompendiumSystem): void {
		this.modalEl.addClass('sheetsmith-compendium-picker-listing');
		const scroller = this.contentEl.createDiv('sheetsmith-compendium-picker-scroller');
		this.scroller = scroller;
		const filters = scroller.createDiv('sheetsmith-compendium-picker-filters');
		this.filters.forEach((filter, at) => {
			const holder = filters.createDiv('sheetsmith-compendium-picker-filter');
			const id = `${this.id}-filter-${at}`;
			holder.createEl('label', { text: filter.label, attr: { for: id } });
			const select = holder.createEl('select', { cls: 'dropdown', attr: { id } });
			select.createEl('option', { text: 'All', value: '' });
			for (const option of filter.options) {
				if (option !== '') select.createEl('option', { text: option, value: option });
			}
			select.addEventListener('change', () => {
				filter.chosen = select.value;
				this.refilter();
			});
			filter.select = select;
		});
		const switches = scroller.createDiv('sheetsmith-compendium-picker-switches');
		this.chosenBox = this.drawSwitch(switches, 'Chosen only', (on) => (this.chosenOnly = on));
		this.chosenBox.box.addEventListener('blur', () => this.paintBar());
		if (this.listed.some((one) => one.replaced)) {
			this.drawSwitch(switches, 'Show replaced entries', (on) => (this.showReplaced = on));
		}
		this.drawProblems(scroller, system);

		this.list = scroller.createEl('ul', 'sheetsmith-compendium-picker-list');
		this.list.setAttribute('aria-labelledby', this.titleEl.id);
		this.list.addEventListener('keydown', (event) => this.onRowKey(event));
		this.none = scroller.createDiv('sheetsmith-compendium-picker-none');
		this.none.createSpan({ text: `No ${this.plural} match.` });
		this.none
			.createEl('button', { text: 'Clear filters' })
			.addEventListener('click', () => this.clearFilters());
		const foot = scroller.createDiv('sheetsmith-compendium-picker-foot');
		this.count = foot.createDiv({ cls: 'sheetsmith-compendium-picker-count', attr: { role: 'status' } });
		this.more = foot.createEl('button', 'sheetsmith-compendium-picker-more');
		this.more.addEventListener('click', () => {
			const next = this.shown[this.paged];
			this.drawPage();
			if (next !== undefined) this.rows.get(next.key)?.box.focus();
		});
		if (this.source !== null) this.drawWrite(foot, this.source.kind);

		const bar = this.contentEl.createDiv('sheetsmith-compendium-picker-bar');
		this.chosenCount = bar.createSpan('sheetsmith-compendium-picker-chosen');
		this.addButton = bar.createEl('button', 'mod-cta sheetsmith-compendium-picker-add');
		this.addButton.addEventListener('click', () => this.add());
		this.live = bar.createDiv({ cls: 'sheetsmith-sr-only', attr: { 'aria-live': 'polite' } });
		this.paintBar();
	}

	/** **Write a new spell**, under the list whether or not anything is in it. */
	private drawWrite(into: HTMLElement, kind: CompendiumKind): void {
		if (this.options.edit === undefined) return;
		into
			.createEl('button', {
				cls: 'sheetsmith-compendium-picker-write',
				text: `Write a new ${nounInSentence(kind.name)}`,
			})
			.addEventListener('click', () => {
				// What was looked for and is not there is what is about to be written.
				const name = this.shown.length === 0 ? this.search.value.trim() : '';
				this.leaveFor({ write: { kind: kind.id, name } });
			});
	}

	/** Close, then open the editor: this would lie over its tab. Asks first where a choice would be lost. */
	private leaveFor(target: PickerEdit): void {
		const { edit, request } = this.options;
		if (edit === undefined) return;
		const go = (): void => {
			this.close();
			edit(target);
		};
		const { size } = this.chosen;
		if (size === 0) {
			go();
			return;
		}
		const lost =
			size === 1
				? `The ${nounInSentence(request.noun)} you chose is not added.`
				: `The ${countOf(size, request.noun)} you chose are not added.`;
		new ConfirmModal(this.app, `Open the compendium editor? ${lost}`, 'Open editor', go).open();
	}

	private drawSwitch(
		into: HTMLElement,
		text: string,
		set: (on: boolean) => void,
	): { el: HTMLElement; box: HTMLInputElement } {
		const { el, box } = drawEntryCheck(into, 'sheetsmith-compendium-picker-switch');
		el.createSpan({ text });
		box.addEventListener('change', () => {
			set(box.checked);
			this.refilter();
			this.paintBar();
		});
		return { el, box };
	}

	/** `2 problems in this compendium`, opening to a line for each. */
	private drawProblems(into: HTMLElement, { problems }: CompendiumSystem): void {
		if (problems.length === 0) return;
		const details = into.createEl('details', 'sheetsmith-compendium-picker-problems');
		details.createEl('summary', { text: problemsSummary(problems.length) });
		const list = details.createEl('ul');
		for (const problem of problems) list.createEl('li', { text: problemText(problem) });
	}

	private clearFilters(): void {
		this.search.value = '';
		for (const filter of this.filters) {
			filter.chosen = '';
			if (filter.select !== null) filter.select.value = '';
		}
		this.chosenOnly = false;
		if (this.chosenBox !== null) this.chosenBox.box.checked = false;
		this.refilter();
		this.paintBar();
		this.search.focus();
	}

	/** Work out which entries are left, and draw the first page of them. */
	private refilter(): void {
		if (this.system === null) return;
		const asked = searchWords(this.search.value);
		this.shown = this.listed.filter(
			(one) =>
				// What was chosen stays findable, so **Chosen only** shows a replaced one too.
				(this.chosenOnly ? this.chosen.has(one.key) : this.showReplaced || !one.replaced) &&
				answersSearch(one.name, asked) &&
				this.filters.every(({ chosen }, at) => chosen === '' || (one.facets[at] ?? []).includes(chosen)),
		);
		this.reopen = this.preview?.key ?? this.reopen;
		this.closePreview();
		this.rows.clear();
		this.paged = 0;
		this.list.empty();
		this.drawPage();
		this.scroller.scrollTop = 0;
	}

	/**
	 * After a search, bring the results up where the filters leave them less than
	 * half the room: over a phone's keyboard that is not one whole row. With more
	 * room than that the filters stay, being what a reader reaches for next.
	 */
	private showResults(): void {
		if (this.system === null) return;
		const { scroller } = this;
		const results = this.list.hidden ? this.none : this.list;
		const above = results.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
		if (above > scroller.clientHeight / 2) scroller.scrollTop += above;
	}

	/** Draw the next page of rows, and say how many of how many it comes to. */
	private drawPage(): void {
		const total = this.shown.length;
		this.paged = Math.min(total, this.paged + PAGE);
		// Room for the page while it is part drawn, so the scroll position holds.
		this.list.setCssStyles({ minHeight: `${this.scroller.clientHeight}px` });
		this.drawRows();
		const left = total - this.paged;
		this.none.hidden = total > 0;
		this.list.hidden = total === 0;
		this.count.setText(
			total === 0
				? ''
				: left === 0
					? countOf(total, this.options.request.noun)
					: `Showing ${this.paged} of ${total}`,
		);
		this.more.setText(`Show ${Math.min(left, PAGE)} more`);
	}

	/** Draw what the page still lacks, a turn at a time, from the top. */
	private drawRows(): void {
		this.stopDrawing();
		const since = performance.now();
		while (this.rows.size < this.paged) {
			const one = this.shown[this.rows.size];
			if (one === undefined) break;
			this.drawRow(one);
			if (this.rows.size < this.paged && performance.now() - since >= YIELD_AFTER) {
				this.turn = this.modalEl.win.setTimeout(() => this.drawRows(), 0);
				break;
			}
		}
		// Not offered under a list still growing, where it would move from a press.
		this.more.hidden = this.turn !== null || this.paged === this.shown.length;
		if (this.turn !== null) return;
		this.list.setCssStyles({ minHeight: '' });
		this.reopen = null;
	}

	private stopDrawing(): void {
		if (this.turn !== null) this.modalEl.win.clearTimeout(this.turn);
		this.turn = null;
	}

	private drawRow(one: Listed): void {
		const id = `${this.id}-row-${this.rows.size}`;
		const el = this.list.createEl('li', 'sheetsmith-compendium-picker-row');
		el.dataset.tie = one.key;
		el.toggleClass('sheetsmith-compendium-picker-here', this.isHere(one));
		el.toggleClass('sheetsmith-compendium-picker-ticked', this.chosen.has(one.key));
		const line = el.createDiv('sheetsmith-compendium-picker-line');
		const { box } = drawEntryCheck(line, 'sheetsmith-compendium-picker-check');
		box.checked = this.chosen.has(one.key);
		// The book with the name, since two entries may share one.
		box.setAttribute('aria-labelledby', `${id}-name ${id}-detail`);
		box.addEventListener('change', () => this.choose(one, box.checked));
		const button = line.createEl('button', 'sheetsmith-compendium-picker-open');
		button.setAttribute('aria-expanded', 'false');
		button.setAttribute('aria-controls', `${id}-preview`);
		const text = button.createSpan('sheetsmith-compendium-picker-text');
		text.createSpan({ cls: 'sheetsmith-compendium-picker-name', text: one.entry.name, attr: { id: `${id}-name` } });
		text.createSpan({ cls: 'sheetsmith-compendium-picker-detail', text: one.detail, attr: { id: `${id}-detail` } });
		const described: string[] = [];
		for (const { icon, said, warns, ticked } of this.marks(one)) {
			if (ticked !== undefined || warns === true) described.push(said);
			if (ticked === undefined) {
				drawMark(text, icon, said, warns);
				continue;
			}
			// Both ways at once in one place, so the longer always has its room and a
			// tick moves nothing. The row's class says which is seen.
			const faces = text.createSpan('sheetsmith-compendium-picker-faces');
			drawMark(faces, icon, said).addClass('sheetsmith-compendium-picker-resting');
			drawMark(faces, 'alert-triangle', ticked, true).addClass('sheetsmith-compendium-picker-warning');
		}
		// The resting words whether or not they are seen: a description that changed
		// with the tick would be read out beside the live message. In an element of
		// their own, hidden, since lines named by id are read with no stop between.
		if (described.length > 0) {
			line.createSpan({ text: described.join('. '), attr: { id: `${id}-said`, hidden: '' } });
			box.setAttribute('aria-describedby', `${id}-said`);
		}
		const chevron = button.createSpan({ cls: 'sheetsmith-compendium-picker-chevron', attr: { 'aria-hidden': 'true' } });
		setIcon(chevron, 'chevron-down');
		button.addEventListener('click', () => {
			this.togglePreview(one.key, true);
		});
		const preview = el.createDiv('sheetsmith-compendium-picker-preview');
		preview.id = `${id}-preview`;
		preview.hidden = true;
		this.rows.set(one.key, { one, el, box, button });
		if (this.reopen === one.key) {
			this.reopen = null;
			this.togglePreview(one.key);
		}
	}

	/** Whether the list has this entry already, or a record typed by hand with its name. */
	private isHere(one: Listed): boolean {
		return this.held.has(one.key) || this.untied.has(sameName(one.entry.name));
	}

	/** What a row says about its entry beyond what the entry holds. */
	private marks(one: Listed): readonly Mark[] {
		const { system } = this;
		if (system === null) return [];
		const marks: Mark[] = [];
		const times = this.held.get(one.key) ?? 0;
		const earlier = replacedTies(system, one.entry.tie)
			.filter((tie) => this.held.has(tieKey(tie)))
			.map((tie) => {
				const old = entryFor(system, tie);
				return old === null ? tie : entryTitle(old);
			});
		const here = times > 1 ? `On the sheet ${times} times` : 'On the sheet';
		if (earlier.length > 0) {
			const said = `${times > 0 ? `${here}, and` : here} as ${series(earlier)}`;
			// An earlier one alone may be what this replaces, so its words stay as they are.
			marks.push({ icon: 'history', said, ticked: times > 0 ? `${said}, adds another` : said });
		} else if (times > 0) marks.push({ icon: 'check', said: here, ticked: `${here}, adds another` });
		if (times === 0 && this.isHere(one)) {
			const said = 'Same name on the sheet';
			marks.push({ icon: 'equal', said, ticked: `${said}, adds another` });
		}
		if (one.replaced) {
			marks.push({
				icon: 'arrow-right',
				said: `Replaced by ${series(replacementsOf(system, one.entry.tie).map(entryTitle))}`,
			});
		}
		const wrong = this.record(one)?.mark ?? null;
		if (wrong !== null) marks.push({ icon: 'alert-triangle', said: wrong, warns: true });
		return marks;
	}

	/** The record an entry becomes, worked out once, so the preview and the write agree. */
	private record(one: Listed): PickedRecord | null {
		if (this.source === null) return null;
		let record = this.records.get(one.key);
		if (record === undefined) {
			record = this.options.request.convert(pickedEntry(one.entry, this.source.names), this.source);
			this.records.set(one.key, record);
		}
		return record;
	}

	private choose(one: Listed, on: boolean): void {
		if (on) this.chosen.add(one.key);
		else this.chosen.delete(one.key);
		this.rows.get(one.key)?.el.toggleClass('sheetsmith-compendium-picker-ticked', on);
		this.paintBar();
		const warned = on ? this.marks(one).flatMap(({ ticked }) => ticked ?? []) : [];
		this.live.setText([...warned, this.chosenText()].join('. '));
	}

	/** How many are chosen, a search's hidden rows included, and how many of those are here already. */
	private chosenText(): string {
		const { size } = this.chosen;
		if (size === 0) return 'None chosen';
		const here = this.listed.filter((one) => this.chosen.has(one.key) && this.isHere(one)).length;
		return here === 0 ? `${size} chosen` : `${size} chosen, ${here} already on the sheet`;
	}

	private paintBar(): void {
		const { size } = this.chosen;
		const { noun } = this.options.request;
		this.chosenCount.setText(this.chosenText());
		this.addButton.disabled = size === 0;
		this.addButton.setText(size === 0 ? `Add ${this.plural}` : `Add ${countOf(size, noun)}`);
		if (this.chosenBox === null) return;
		const { el, box } = this.chosenBox;
		// Always drawn, so the first tick moves no row. Left on while it is ticked
		// or focused, so nothing takes a control out from under the reader.
		box.disabled = size === 0 && !this.chosenOnly && box !== box.ownerDocument.activeElement;
		el.toggleClass('sheetsmith-compendium-picker-off', box.disabled);
	}

	/**
	 * Scroll the open preview into view, as far as its row stays in view: a press
	 * on a row near the foot would otherwise seem to do nothing.
	 */
	private showPreview(): void {
		const { preview, scroller } = this;
		const row = preview === null ? undefined : this.rows.get(preview.key);
		if (preview === null || row === undefined) return;
		const view = scroller.getBoundingClientRect();
		const under = preview.el.getBoundingClientRect().bottom - view.bottom;
		const above = row.el.getBoundingClientRect().top - view.top;
		// Above the view already, where a taller preview over it has just closed.
		if (above < 0 || under > 0) scroller.scrollTop += Math.min(above, Math.max(under, 0));
	}

	/**
	 * Open one entry under its row, closing whichever was open. `pressed` is a
	 * reader asking for it, who is then shown it.
	 */
	private togglePreview(key: string, pressed = false): void {
		const closing = this.preview?.key === key;
		this.reopen = null;
		this.closePreview();
		const row = this.rows.get(key);
		const one = this.listed.find((other) => other.key === key);
		const el = row?.el.querySelector<HTMLElement>('.sheetsmith-compendium-picker-preview');
		if (closing || row === undefined || one === undefined || !el) return;
		const record = this.record(one);
		if (record === null) return;
		const owner = new Component();
		owner.load();
		this.preview = { key, el, owner };
		row.button.setAttribute('aria-expanded', 'true');
		el.hidden = false;
		if (record.said.length > 0) {
			const said = el.createEl('ul', 'sheetsmith-compendium-picker-said');
			for (const sentence of record.said) said.createEl('li', { text: sentence });
		}
		if (record.shown.length > 0) {
			const fields = el.createEl('dl', 'sheetsmith-compendium-picker-fields');
			for (const { label, text } of record.shown) {
				const field = fields.createDiv('sheetsmith-compendium-picker-field');
				field.createEl('dt', { text: label });
				field.createEl('dd', { text });
			}
		}
		if (record.body !== '') this.drawProse(el, record.body, owner, pressed);
		if (this.options.edit !== undefined) {
			el.createEl('button', { cls: 'sheetsmith-compendium-picker-edit', text: TEXT.openInCompendiumEditor }).addEventListener(
				'click',
				() => this.leaveFor({ entry: one.entry.tie }),
			);
		}
		if (pressed) this.showPreview();
	}

	/** The record's text as the app draws markdown, or as written where it cannot. */
	private drawProse(into: HTMLElement, body: string, owner: Component, pressed: boolean): void {
		const prose = into.createDiv('sheetsmith-compendium-picker-prose');
		void drawInertProse(this.app, body, prose, owner).then(() => {
			// Drawn after the press was answered, and usually most of its height.
			if (pressed && this.preview?.owner === owner) this.showPreview();
		});
	}

	private closePreview(): void {
		const { preview } = this;
		if (preview === null) return;
		this.preview = null;
		preview.owner.unload();
		preview.el.empty();
		preview.el.hidden = true;
		this.rows.get(preview.key)?.button.setAttribute('aria-expanded', 'false');
	}

	/** Arrows move between rows, Space chooses and Enter opens, on either control of a row. */
	private onRowKey(event: KeyboardEvent): void {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const target = event.target as HTMLElement;
		const key = target.closest<HTMLElement>('.sheetsmith-compendium-picker-row')?.dataset.tie;
		const row = key === undefined ? undefined : this.rows.get(key);
		if (key === undefined || row === undefined || (target !== row.box && target !== row.button)) return;
		const part = target === row.box ? 'box' : 'button';
		switch (event.key) {
			case 'ArrowDown':
			case 'ArrowUp': {
				const step = event.key === 'ArrowDown' ? 1 : -1;
				const next = this.shown[this.shown.findIndex((one) => one.key === key) + step];
				const to = next === undefined ? undefined : this.rows.get(next.key)?.[part];
				event.preventDefault();
				if (to !== undefined) to.focus();
				else if (step < 0) this.search.focus();
				else if (!this.more.hidden) this.more.focus();
				return;
			}
			case 'Enter':
				event.preventDefault();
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

	/** Hand over every chosen record, in the list's order, and close. */
	private add(): void {
		if (this.chosen.size === 0) return;
		const { source } = this;
		if (source === null) return;
		const picks = this.listed.flatMap((one) => {
			const record = this.chosen.has(one.key) ? this.record(one) : null;
			return record === null ? [] : [{ entry: pickedEntry(one.entry, source.names), record }];
		});
		const records = this.options.request.together(picks, source);
		this.close();
		this.options.request.add(records);
	}
}
