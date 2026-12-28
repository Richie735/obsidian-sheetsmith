/*
 * The list half of the compendium editor: a game's entries of one kind, what is
 * not saved, and what is wrong with the files
 * (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * It follows the picker, whose search and page size it shares
 * (`compendium-list.ts`), and never draws more than the pages asked for. **What
 * is not saved comes first**, a row for each, a kind and a game's name too,
 * whatever the filters say: an entry whose kind or book is gone has no other row,
 * and no text may be out of reach.
 */

import type { Draft } from '../compendium-drafts';
import { answersSearch, folded, PAGE, problemsSummary, searchWords } from '../compendium-list';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { byNameThenBook, CompendiumEntry, isReplaced, kindIn, nameOnOneLine, problemText, tieKey } from '../parse/compendium';
import { SYSTEM_FILE } from '../parse/compendium-file';
import { drawEntryCheck } from '../ui/entry-check';
import { countOf, nounInSentence, pluralInSentence } from '../ui/noun-in-sentence';
import { drawSelectFace } from '../ui/select-face';
import { drawButton, PageHost, Shown, shownOf } from './compendium-page';

/** What the list is set to, kept while the tab is open. */
export interface ListSettings {
	search: string;
	kind: string | null;
	/** A book's id, folded, or nothing for all. */
	book: string;
	replaced: boolean;
	pages: number;
}

export interface ListHost extends Pick<PageHost, 'drafts' | 'own' | 'addKind'> {
	open: (shown: Shown) => void;
	/** A new entry of a kind, by the name searched for where nothing had it. */
	write: (kind: string, name: string) => void;
	newGame: () => void;
	startImport: () => void;
	settings: ListSettings;
	/** What is beside the list, which its row says. */
	shown: () => Shown;
	/** What stays at the top of `scroller` while it scrolls, just drawn. */
	sticks: (scroller: HTMLElement, row: HTMLElement | null) => void;
}

let drawn = 0;

/** What finds a row again: what it opens. */
function keyOf(shown: Shown): string {
	switch (shown.page) {
		case 'entry':
			return `entry ${tieKey(shown.tie)}`;
		case 'draft':
			return `draft ${shown.tag}`;
		case 'kind':
			return `kind ${tieKey(shown.id)}`;
		default:
			return shown.page;
	}
}

/** What something unsaved is called in the list. */
export function draftName(draft: Draft, noun: string): string {
	const name = draft.typed.name ?? draft.base.name;
	const said = typeof name === 'string' ? nameOnOneLine(name) : '';
	return said === '' ? `Unnamed ${nounInSentence(noun)}` : said;
}

/** What an unsaved thing is, and where: its noun, and the rest of its row. */
function saidOf(draft: Draft, opened: OpenSystem | null): { name: string; detail: string } {
	const fresh = draft.id === null;
	if (draft.what === 'game') return { name: draftName(draft, 'Game'), detail: fresh ? 'New game' : 'Name of the game' };
	const known = opened === null ? null : kindIn(opened.system, draft.what === 'kind' ? (draft.id ?? '') : draft.kind);
	const into = draft.book?.name ?? opened?.system.file ?? draft.file ?? SYSTEM_FILE;
	if (draft.what === 'kind') {
		// A book's part of a kind may give no name, which another file does.
		const named = draft.typed.name === undefined && draft.base.name === undefined ? (known?.name ?? draft.id) : null;
		return { name: named ?? draftName(draft, 'Kind'), detail: `${fresh ? 'New kind' : 'Kind'} in ${into}` };
	}
	const kind = known?.name ?? draft.kind;
	return { name: draftName(draft, kind), detail: `${fresh ? `New ${nounInSentence(kind)}` : kind} in ${into}` };
}

export class EntryList {
	private readonly id = `sheetsmith-compendium-list-${++drawn}`;
	private opened: OpenSystem | null = null;
	private rows: HTMLElement;
	private unsaved: HTMLElement;
	private search: HTMLInputElement | null = null;
	private problemsOpen = false;
	/** What is wrong with another folder that this game's problems have to name. */
	private beside: readonly string[] = [];
	/** Where the list stood when a search began, for when it is cleared. */
	private restAt: number | null = null;
	/** What the two parts a draft changes were last drawn from, so typing draws nothing again that it did not change. */
	private said = { unsaved: '', waiting: '' };

	private readonly into: HTMLElement;
	/** How many entries the filters leave. One for the tab's life, since a region is heard when it changes and not as it arrives. */
	private readonly status: HTMLElement;

	constructor(
		private readonly host: ListHost,
		private readonly scroller: HTMLElement,
	) {
		this.status = scroller.createDiv({ cls: 'sheetsmith-sr-only', attr: { role: 'status' } });
		const into = scroller.createDiv();
		this.into = into;
		this.unsaved = into.createDiv();
		this.rows = into.createDiv();
	}

	/**
	 * Draw all of it for a game, or, where there is none, why, what is wrong with
	 * the files, and what is still not saved of it. With a game, `wrong` is what is
	 * wrong beside its folder, and goes on from its own problems. `first` where there is no game
	 * at all, so none can be chosen above and one is made here.
	 */
	draw(opened: OpenSystem | null, gone: string | null, wrong: readonly string[] = [], lost: readonly Draft[] = [], first = false): void {
		this.opened = opened;
		const { into } = this;
		const had = this.focusedKey();
		const caret = had === 'search' ? (this.search?.selectionStart ?? null) : null;
		into.empty();
		this.search = null;
		if (gone !== null) into.createEl('p', { text: gone });
		this.beside = wrong;
		if (opened === null && wrong.length > 0) {
			const list = into.createEl('ul', 'sheetsmith-compendium-editor-wrongs');
			for (const text of wrong) list.createEl('li', { text });
		}
		if (first) {
			const buttons = into.createDiv('sheetsmith-compendium-editor-buttons');
			drawButton(buttons, TEXT.newGame, () => this.host.newGame(), 'mod-cta').dataset.key = 'new-game';
			drawButton(buttons, TEXT.importFile, () => this.host.startImport()).dataset.key = 'import';
		}
		if (opened !== null) this.drawGame(opened);
		this.unsaved = into.createDiv('sheetsmith-compendium-editor-unsaved');
		if (opened === null) this.drawDrafts(lost);
		else this.drawUnsaved();
		this.rows = into.createDiv();
		if (opened !== null) this.drawFilters(opened);
		this.said = this.saying();
		this.host.sticks(this.scroller, into.querySelector<HTMLElement>('.sheetsmith-compendium-editor-search'));
		this.refocus(had);
		const search = this.search as HTMLInputElement | null;
		if (caret !== null) search?.setSelectionRange(caret, caret);
	}

	/** Only what a draft or the page beside it changes: the unsaved rows and each row's words. */
	repaint(): void {
		if (this.opened === null) return;
		const before = this.said;
		const now = this.saying();
		const had = this.focusedKey();
		if (now.unsaved !== before.unsaved) this.drawUnsaved();
		if (now.waiting !== before.waiting) this.drawRows(this.opened);
		this.said = now;
		this.refocus(had);
	}

	private saying(): { unsaved: string; waiting: string } {
		const drafts = this.opened === null ? [] : this.waiting(this.opened);
		const shown = keyOf(this.host.shown());
		return {
			unsaved: JSON.stringify([shown, drafts.map((draft) => [draft.tag, saidOf(draft, this.opened)])]),
			waiting: JSON.stringify([shown, drafts.map(({ tag }) => tag)]),
		};
	}

	/** All that is not saved of a game, and each new game, which is of none yet. */
	private waiting({ system }: OpenSystem): readonly Draft[] {
		const { drafts } = this.host;
		return [...drafts.every(system.id), ...drafts.every('')];
	}

	/** Focus the row of what was open, or the search. */
	focus(shown: Shown): void {
		const key = keyOf(shown);
		if (!this.find(key) && !this.find(`unsaved ${key}`)) (this.search ?? this.into.querySelector<HTMLElement>('button'))?.focus();
	}

	/** Focus the first entry the filters leave, or the search. */
	focusFirst(): void {
		(this.rows.querySelector<HTMLElement>('.sheetsmith-compendium-editor-row') ?? this.search)?.focus();
	}

	private focusedKey(): string | null {
		const active = this.into.ownerDocument.activeElement as HTMLElement | null;
		return active !== null && this.into.contains(active) ? (active.dataset.key ?? null) : null;
	}

	private find(key: string): boolean {
		const row = this.into.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
		row?.focus();
		return row !== null;
	}

	private refocus(key: string | null): void {
		if (key !== null && !this.find(key)) this.search?.focus();
	}

	private drawRow(into: HTMLElement, shown: Shown, name: string, detail: readonly string[]): HTMLButtonElement {
		const button = into.createEl('li').createEl('button', { cls: 'sheetsmith-compendium-editor-row', attr: { type: 'button' } });
		button.dataset.key = keyOf(shown);
		button.createSpan({ cls: 'sheetsmith-compendium-editor-row-name', text: name });
		if (detail.length > 0) button.createSpan({ cls: 'sheetsmith-compendium-editor-row-detail', text: detail.join(' · ') });
		if (keyOf(this.host.shown()) === keyOf(shown)) button.setAttribute('aria-current', 'true');
		button.addEventListener('click', () => this.host.open(shown));
		return button;
	}

	private drawGame({ system }: OpenSystem): void {
		const list = this.into.createEl('ul', 'sheetsmith-compendium-editor-rows');
		this.drawRow(list, { page: 'game' }, `${system.name}: kinds and books`, []);
	}

	private drawUnsaved(): void {
		const { opened } = this;
		if (opened === null) return;
		this.drawDrafts(this.waiting(opened));
	}

	private drawDrafts(drafts: readonly Draft[]): void {
		const into = this.unsaved;
		into.empty();
		const { lost } = this.host.drafts;
		if (drafts.length === 0 && lost === 0) return;
		into.createEl('h4', { text: 'Not saved', attr: { id: `${this.id}-unsaved` } });
		if (lost > 0) {
			into.createEl('p', { text: `${lost === 1 ? '1 unsaved text' : `${lost} unsaved texts`} could not be read. What is there is left on this device.` });
		}
		const list = into.createEl('ul', { cls: 'sheetsmith-compendium-editor-rows', attr: { 'aria-labelledby': `${this.id}-unsaved` } });
		for (const draft of drafts) {
			const shown = shownOf(draft);
			const { name, detail } = saidOf(draft, this.opened);
			const row = this.drawRow(list, shown, name, [detail]);
			// Its entry has a row of its own further down.
			row.dataset.key = `unsaved ${keyOf(shown)}`;
		}
	}

	/* --- The entries -------------------------------------------------------- */

	private get kind(): { id: string; name: string } | null {
		if (this.opened === null) return null;
		const { system } = this.opened;
		const { kind } = this.host.settings;
		return (kind === null ? null : kindIn(system, kind)) ?? system.kinds[0] ?? null;
	}

	private drawFilters(opened: OpenSystem): void {
		const { rows, host } = this;
		const { system } = opened;
		const { settings } = host;
		const { kind } = this;
		if (kind === null) {
			rows.createEl('p', { text: `${system.name} has no kinds yet. Add one, such as a spell or an item, to write entries.` });
			const buttons = rows.createDiv('sheetsmith-compendium-editor-buttons');
			drawButton(buttons, TEXT.addKind, () => host.addKind(), 'mod-cta').dataset.key = 'add-kind';
			this.drawProblems(rows, opened);
			return;
		}
		// Over the filters and not among them, so it stays put while the rows scroll under it.
		const searching = rows.createDiv('sheetsmith-compendium-editor-search');
		const filters = rows.createDiv('sheetsmith-compendium-editor-filters');
		this.search = searching.createEl('input', {
			type: 'search',
			attr: { placeholder: 'Search by name', 'aria-label': 'Search by name', autocomplete: 'off', spellcheck: 'false', 'data-key': 'search' },
		});
		this.search.value = settings.search;
		this.search.addEventListener('input', () => {
			this.restAt ??= this.scroller.scrollTop;
			settings.search = this.search?.value ?? '';
			this.refilter();
			if (settings.search.trim() !== '') {
				this.showResults(searching);
				return;
			}
			this.scroller.scrollTop = this.restAt;
			this.restAt = null;
		});
		this.search.addEventListener('keydown', (event) => {
			if (event.key !== 'ArrowDown' || event.isComposing) return;
			event.preventDefault();
			this.rows.querySelector<HTMLElement>('.sheetsmith-compendium-editor-row')?.focus();
		});
		const menu = (label: string, options: readonly (readonly [string, string])[], chosen: string, choose: (value: string) => void): void => {
			const holder = filters.createDiv('sheetsmith-compendium-editor-filter');
			const id = `${this.id}-${label.toLowerCase()}`;
			holder.createEl('label', { text: label, attr: { for: id } });
			const select = holder.createEl('select', { cls: 'dropdown', attr: { id, 'data-key': label } });
			for (const [value, text] of options) select.createEl('option', { value, text });
			select.value = chosen;
			drawSelectFace(select);
			select.addEventListener('change', () => {
				choose(select.value);
				this.refilter();
			});
		};
		menu('Kind', system.kinds.map(({ id, name }) => [id, name] as const), kind.id, (value) => (settings.kind = value));
		if (!system.books.some(({ id }) => tieKey(id) === settings.book)) settings.book = '';
		menu('Book', [['', 'All'], ...system.books.map(({ id, name }) => [tieKey(id), name] as const)], settings.book, (value) => (settings.book = value));
		if (system.replacedBy.size > 0) {
			const { el, box } = drawEntryCheck(filters, 'sheetsmith-compendium-editor-switch');
			box.dataset.key = 'replaced';
			box.checked = settings.replaced;
			el.createSpan({ text: TEXT.showReplacedEntries });
			box.addEventListener('change', () => {
				settings.replaced = box.checked;
				this.refilter();
			});
		}
		this.drawProblems(filters, opened);
		rows.createDiv('sheetsmith-compendium-editor-found').addEventListener('keydown', (event) => this.onRowKey(event));
		this.drawRows(opened);
	}

	private drawProblems(into: HTMLElement, { system }: OpenSystem): void {
		const problems = [...system.problems.map(problemText), ...this.beside];
		if (problems.length === 0) return;
		const details = into.createEl('details', 'sheetsmith-compendium-editor-problems');
		details.open = this.problemsOpen;
		details.addEventListener('toggle', () => (this.problemsOpen = details.open));
		details.createEl('summary', { text: problemsSummary(problems.length), attr: { 'data-key': 'problems' } });
		const list = details.createEl('ul');
		for (const text of problems) list.createEl('li', { text });
	}

	private refilter(): void {
		this.host.settings.pages = 1;
		if (this.opened !== null) this.drawRows(this.opened);
		this.scroller.scrollTop = 0;
	}

	/**
	 * After a search, bring the results up under the box where not one of them would
	 * be in sight, which over a phone's keyboard is what the rows above leave. Where
	 * one is, the list stays: it holds the game and what is not saved, and a letter
	 * typed on a desktop would take them away.
	 */
	private showResults(searching: HTMLElement): void {
		const results = this.rows.querySelector('.sheetsmith-compendium-editor-found');
		if (results === null) return;
		const { scroller } = this;
		const { top } = scroller.getBoundingClientRect();
		const first = results.querySelector('.sheetsmith-compendium-editor-row') ?? results.firstElementChild ?? results;
		if (first.getBoundingClientRect().bottom <= top + scroller.clientHeight) return;
		scroller.scrollTop += results.getBoundingClientRect().top - top - searching.getBoundingClientRect().height;
	}

	private count(said: string): void {
		if (this.status.textContent !== said) this.status.setText(said);
	}

	/** The entries the filters leave, by name. */
	private found({ system }: OpenSystem, kind: string): readonly CompendiumEntry[] {
		const { search, book, replaced } = this.host.settings;
		const words = searchWords(search);
		return system.entries
			.filter(
				(entry) =>
					entry.kind === kind &&
					(replaced || !isReplaced(system, entry.tie)) &&
					(book === '' || tieKey(entry.tie).startsWith(`${book}/`)) &&
					answersSearch(folded(entry.name), words),
			)
			.sort(byNameThenBook);
	}

	private drawRows(opened: OpenSystem): void {
		const into = this.rows.querySelector<HTMLElement>('.sheetsmith-compendium-editor-found');
		const { kind, host } = this;
		if (into === null || kind === null) return;
		const { system } = opened;
		const { settings } = host;
		into.empty();
		const noun = nounInSentence(kind.name);
		const add = (row: HTMLElement): void => {
			const button = drawButton(row, `New ${noun}`, () => host.write(kind.id, found.length === 0 ? settings.search.trim() : ''));
			button.dataset.key = 'new';
		};
		const found = this.found(opened, kind.id);
		if (found.length === 0) {
			const none = into.createDiv('sheetsmith-compendium-editor-none');
			const any = system.entries.some((entry) => entry.kind === kind.id);
			const said = any ? `No ${pluralInSentence(kind.name)} match.` : `${system.name} has no ${pluralInSentence(kind.name)} yet.`;
			none.createEl('p', { text: said });
			this.count(said);
			const buttons = none.createDiv('sheetsmith-compendium-editor-buttons');
			if (any) drawButton(buttons, 'Clear filters', () => this.clear());
			add(buttons);
			return;
		}
		add(into.createDiv('sheetsmith-compendium-editor-buttons'));
		const list = into.createEl('ul', { cls: 'sheetsmith-compendium-editor-rows', attr: { 'aria-label': pluralInSentence(kind.name) } });
		const waiting = new Set(host.drafts.of(system.id).flatMap(({ id, book }) => (id === null ? [] : [tieKey(`${book.id}/${id}`)])));
		const shown = found.slice(0, settings.pages * PAGE);
		for (const { tie, name, book } of shown) {
			this.drawRow(list, { page: 'entry', tie }, name, [
				book,
				...(host.own.has(system.id, tie.slice(0, tie.indexOf('/'))) ? ['Yours'] : []),
				...(isReplaced(system, tie) ? ['Replaced'] : []),
				...(waiting.has(tieKey(tie)) ? ['Not saved'] : []),
			]);
		}
		const foot = into.createDiv('sheetsmith-compendium-editor-foot');
		const left = found.length - shown.length;
		const said = left === 0 ? countOf(found.length, kind.name) : `Showing ${shown.length} of ${found.length}`;
		foot.createSpan({ text: said });
		this.count(said);
		if (left === 0) return;
		drawButton(foot, `Show ${Math.min(left, PAGE)} more`, () => {
			settings.pages++;
			this.drawRows(opened);
			this.rows.querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-row')[shown.length]?.focus();
		}).dataset.key = 'more';
	}

	private clear(): void {
		const { settings } = this.host;
		settings.search = '';
		settings.book = '';
		this.restAt = null;
		if (this.opened !== null) this.draw(this.opened, null);
		this.search?.focus();
	}

	/** Arrows move between rows, and up out of the first to the search. Enter is a button's own. */
	private onRowKey(event: KeyboardEvent): void {
		if (event.metaKey || event.ctrlKey || event.altKey || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
		const rows = Array.from(this.rows.querySelectorAll<HTMLElement>('.sheetsmith-compendium-editor-row'));
		const at = rows.indexOf(event.target as HTMLElement);
		if (at === -1) return;
		event.preventDefault();
		if (event.key === 'ArrowUp' && at === 0) this.search?.focus();
		else rows[at + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
	}
}
