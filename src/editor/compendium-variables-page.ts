/*
 * The page of a game's variables: what entries use and nobody listed, and a row for
 * each that is, under its heading (`docs/features/compendium-variables.md`, **The
 * Variables page, with a list**).
 *
 * **It is built as the page of all books is** (`compendium-books-page.ts`): one real
 * table whose cells are drawn once, whose parts say their own roles, and which stands
 * its cells under the name where the columns do not fit.
 *
 * **The order is the file's own.** Its author's order means something, and a sort would
 * fight the headings: what has none comes first, and then each where it first appears.
 *
 * **One main button in sight**, read from what was drawn: **Add variable**, unless what
 * is under it lists something in a game where nothing is listed yet.
 */

import { Notice } from 'obsidian';
import { newTag } from '../compendium-drafts';
import { answersSearch, folded, PAGE, searchWords } from '../compendium-list';
import type { NewVariable } from '../compendium-variable-writer';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { onRowArrows } from '../interaction/row-keys';
import { CompendiumSystem, tieKey } from '../parse/compendium';
import { usesIn } from '../parse/compendium-variable-uses';
import { NO_LIST, VariablePlace } from '../parse/compendium-variables';
import { countOf, grouped } from '../ui/noun-in-sentence';
import { askSeveral } from './compendium-add-several';
import { addVariables } from './compendium-add-variables';
import type { BookField } from './compendium-book-field';
import { drawButton, focusedKey, focusKey, keyOf, Page, PageHost, Shown, WHOLE } from './compendium-page';
import { drawPageHead } from './compendium-page-head';
import { drawUnlisted } from './compendium-variables-unlisted';
import { AddPlace, drawAddPlace, placeToAdd } from './compendium-variable-place';
import { entriesUsing, usedBySaid } from './compendium-variable-said';
import { newVariableDraft } from './compendium-variable-session';

/** What the page is for, to somebody who has never used a modifier. It names the layout editor's own section and row. */
export const VARIABLES_SAID =
	"The values on a sheet that this game's entries can change or read. Each layout matches them to its own under Compendium, Names, in the layout editor.";

export const NONE_YET = 'No variables yet. Add the values that spells, gear and other entries can change, such as an armor value or an ability.';

/** Every way to a new one, by its key. */
const ADD = 'add-variable';
const ADD_FIRST = 'add-first';
const SEVERAL = 'add-several';
const COLUMNS = ['Name', TEXT.inFormulas, TEXT.alsoCalled, 'Used by'] as const;

/** What the page is set to and where it stood, kept while the tab is open on one game, and what is typed in **Add several** in each. */
export class VariableSettings {
	/** `several` is by game, and goes along to the settings of the next one, since nothing but this holds what was typed. */
	constructor(readonly several: Map<string, string> = new Map()) {}

	search = '';
	pages = 1;
	/** Where it stood when it was left. */
	at = 0;
	/** The rows as they were last drawn, by key, and as they were when the page was left, for the one that took a row's place. */
	rows: readonly string[] = [];
	left: readonly string[] = [];
	/** The button that began the new one that is open over it. */
	began: string | null = null;
	/** Where one that is added goes, where that was chosen, and whether the menu of the places is open. */
	place: AddPlace | null = null;
	choosing = false;
	/** Whether every name that is not listed is drawn. */
	allNames = false;
}

export class VariablesPage implements Page {
	readonly shown: Shown = { page: 'variables' };
	private readonly title: HTMLElement;
	private readonly add: HTMLButtonElement;
	private readonly body: HTMLElement;
	private search: HTMLInputElement | null = null;
	private count: HTMLElement | null = null;
	private found: HTMLElement | null = null;
	/** Where focus goes once what is being added is drawn: the first of these keys that is there. `always` where what had it is still there. */
	private then: { keys: readonly string[]; always: boolean } | null = null;
	/** Where the names of the box go, in a game whose own file they do not go into. */
	private place: BookField | null = null;
	private adding = false;
	/** The rows that say **Not saved**, as they were last drawn. */
	private waiting = '';

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		private readonly scroller: HTMLElement,
		private opened: OpenSystem,
		private readonly settings: VariableSettings,
	) {
		into.empty();
		// As wide as a table of entries, and not held to a form's width.
		into.addClass(WHOLE);
		const page = into.createDiv('sheetsmith-compendium-editor-books-page');
		const { title } = drawPageHead(host, page, TEXT.variables);
		title.dataset.key = 'title';
		this.title = title;
		// Not in the head, so a phone keeps only the way back and the title in sight.
		const buttons = page.createDiv('sheetsmith-compendium-editor-buttons');
		drawButton(buttons, 'Add several', () => this.askSeveral()).dataset.key = SEVERAL;
		this.add = drawButton(buttons, 'Add variable', () => this.begin(ADD));
		this.add.dataset.key = ADD;
		this.body = page.createDiv('sheetsmith-compendium-editor-books-body');
		this.draw();
	}

	/** The game it is of. */
	get game(): string {
		return this.opened.system.id;
	}

	/** Draw it again on the files as they are, with whoever was on a control there still on it. */
	refresh(opened: OpenSystem): void {
		this.opened = opened;
		this.redraw();
	}

	/** Only what a draft changes: which rows say **Not saved**. */
	repaint(): void {
		if (this.found !== null && this.waiting !== this.waitingNow()) this.drawRows();
	}

	focus(): void {
		this.title.focus();
	}

	destroy(): void {
		const { settings } = this;
		settings.at = this.scroller.scrollTop;
		settings.left = settings.rows;
		this.into.removeClass(WHOLE);
	}

	/**
	 * Focus the row of the variable that was open. Where it is gone, the one in its
	 * place, and past the last of them the main button. A search that hides it is
	 * focused itself. With none, what began the new one that was let go of.
	 */
	returnTo(id: string | null): void {
		const { settings, into, opened: { system } } = this;
		if (id === null) {
			if (settings.began === null || !focusKey(into, settings.began)) focusKey(into, ADD);
			return;
		}
		const key = keyOf({ page: 'variable', id });
		const at = settings.left.indexOf(key);
		const index = this.inOrder().findIndex((one) => one.id === id);
		if (index >= settings.pages * PAGE) {
			settings.pages = Math.floor(index / PAGE) + 1;
			this.drawRows();
		}
		if (focusKey(into, key)) return;
		if (system.variables.some((one) => one.id === id)) this.search?.focus();
		else this.focusRow(at === -1 ? settings.rows.length : at);
	}

	/** The rows there are now, by key. */
	private keys(): readonly string[] {
		return this.inOrder().slice(0, this.settings.pages * PAGE).map(({ id }) => keyOf({ page: 'variable', id }));
	}

	/* --- Drawing ------------------------------------------------------------- */

	private redraw(): void {
		const { into, body, settings, then } = this;
		const active = into.ownerDocument.activeElement;
		const had = into.contains(active) ? (focusedKey(into) ?? 'title') : null;
		const caret = had === 'search' ? (this.search?.selectionStart ?? null) : null;
		const { rows } = settings;
		body.empty();
		this.draw();
		// What asked for it is over once it is drawn after the write.
		if (!this.adding) this.then = null;
		if (had === null) return;
		if (then?.always !== true && focusKey(into, had)) {
			if (caret !== null) this.search?.setSelectionRange(caret, caret);
			return;
		}
		if (then?.keys.some((key) => this.focusOn(key)) === true) return;
		const at = rows.indexOf(had);
		if (at === -1) this.focus();
		else this.focusRow(at);
	}

	/** The row that has a place now, or past the last of them the main button. */
	private focusRow(at: number): void {
		const next = this.settings.rows[at];
		if (next === undefined || !focusKey(this.into, next)) (this.into.querySelector<HTMLElement>('.mod-cta') ?? this.add).focus();
	}

	private focusOn(key: string): boolean {
		const { into, settings } = this;
		const found = key === FIRST_ROW ? settings.rows[0] : key;
		return found !== undefined && focusKey(into, found);
	}

	private draw(): void {
		const { body, host, opened: { system } } = this;
		this.search = this.count = this.found = null;
		this.place = null;
		body.createEl('p', { cls: 'sheetsmith-compendium-editor-note', text: VARIABLES_SAID });
		if (!host.own.hasGame(system.id)) {
			body.createEl('p', { cls: 'sheetsmith-compendium-editor-note', text: `Variables from ${system.name} cannot be changed here. What you add is saved in a book of yours.` });
		}
		for (const file of system.noList) body.createEl('p', { text: `${file}: ${NO_LIST}` });
		const none = system.variables.length === 0;
		this.drawBox(body, none);
		if (none) {
			body.createEl('p', { text: NONE_YET });
			// Where the box has something to add, that is what comes first.
			if (body.querySelector('.mod-cta') === null) {
				drawButton(body.createDiv('sheetsmith-compendium-editor-buttons'), 'Add the first variable', () => this.begin(ADD_FIRST), 'mod-cta').dataset.key = ADD_FIRST;
			}
			this.settings.rows = [];
		} else this.drawList(body);
		this.paintMain();
	}

	/** Only a class changes, so whoever is on **Add variable** stays there. */
	private paintMain(): void {
		this.add.toggleClass('mod-cta', this.body.querySelector('.mod-cta') === null);
	}

	private drawBox(into: HTMLElement, none: boolean): void {
		const { settings, opened: { system } } = this;
		drawUnlisted(into, {
			names: usesIn(system).unlisted,
			main: none,
			all: settings.allNames,
			showAll: () => {
				settings.allNames = true;
				this.redraw();
			},
			add: (names, then) => void this.addNames(names, then),
			drawPlace: (box) => this.drawPlace(box),
			first: FIRST_ROW,
			last: ADD,
		});
	}

	/** Where the names go, only where that is not the game's own file. */
	private drawPlace(into: HTMLElement): void {
		const { host, opened, settings } = this;
		if (host.own.hasGame(opened.system.id)) return;
		const el = into.createDiv();
		const draw = (): void => {
			el.empty();
			this.place = drawAddPlace(
				{
					host,
					opened: this.opened,
					place: () => this.goesTo,
					open: settings.choosing,
					opens: () => (settings.choosing = true),
					asked: () => false,
					choose: (place, typed) => {
						settings.place = place;
						if (typed) {
							this.place?.paint();
							return;
						}
						draw();
						el.querySelector<HTMLElement>('select')?.focus();
					},
				},
				el,
			);
		};
		draw();
	}

	private get goesTo(): AddPlace {
		return placeToAdd(this.host, this.opened, this.settings.place);
	}

	private drawList(into: HTMLElement): void {
		const { settings, scroller } = this;
		const row = into.createDiv('sheetsmith-compendium-editor-variables-search');
		const words = 'Search variables';
		const search = row.createEl('input', {
			type: 'search',
			attr: { placeholder: words, 'aria-label': words, autocomplete: 'off', spellcheck: 'false', 'data-key': 'search' },
		});
		this.search = search;
		search.value = settings.search;
		search.addEventListener('input', () => {
			settings.search = search.value;
			settings.pages = 1;
			this.drawRows();
			// What it found is under the box, and not where the page stood.
			const { top } = row.getBoundingClientRect();
			const over = top - scroller.getBoundingClientRect().top;
			if (over < 0) scroller.scrollTop += over;
		});
		search.addEventListener('keydown', (event) => {
			if (event.key !== 'ArrowDown' || event.isComposing) return;
			event.preventDefault();
			this.found?.querySelector<HTMLElement>('.sheetsmith-compendium-editor-entry')?.focus();
		});
		this.count = row.createSpan({ cls: 'sheetsmith-compendium-editor-variables-count', attr: { role: 'status' } });
		this.found = into.createDiv();
		onRowArrows(this.found, '.sheetsmith-compendium-editor-entry', () => search.focus());
		this.drawRows();
	}

	/** Those the search leaves: what is under no heading, and then each heading's where the first of it is. */
	private inOrder(): readonly VariablePlace[] {
		const words = searchWords(this.settings.search);
		const left = this.opened.system.variables.filter(({ id, name, also, heading }) => answersSearch(folded([name, id, ...also, heading].join(' ')), words));
		const under = new Map<string, VariablePlace[]>([['', []]]);
		for (const one of this.opened.system.variables) if (!under.has(headingKey(one))) under.set(headingKey(one), []);
		for (const one of left) under.get(headingKey(one))?.push(one);
		return [...under.values()].flat();
	}

	private waitingNow(): string {
		return [...this.waitingIds()].sort().join('\n');
	}

	/** Each one with text waiting. */
	private waitingIds(): ReadonlySet<string> {
		return new Set(this.host.drafts.every(this.game).flatMap((draft) => (draft.what === 'variable' && draft.id !== null ? [draft.id] : [])));
	}

	/** What the search changes, with whoever was on a row still on it. */
	private drawRows(): void {
		const { found, count, settings, into, opened: { system } } = this;
		if (found === null || count === null) return;
		const had = found.contains(into.ownerDocument.activeElement) ? focusedKey(into) : null;
		this.waiting = this.waitingNow();
		found.empty();
		const all = system.variables.length;
		const left = this.inOrder();
		const said = left.length === all && settings.search.trim() === '' ? countOf(all, 'variable') : `${grouped(left.length)} of ${countOf(all, 'variable')}`;
		if (count.textContent !== said) count.setText(said);
		settings.rows = this.keys();
		if (left.length === 0) this.drawNoMatch(found);
		else this.drawTable(found, left.slice(0, settings.pages * PAGE));
		const drew = Math.min(left.length, settings.pages * PAGE);
		if (drew < left.length) this.drawMore(found, drew, left.length);
		if (had !== null && !focusKey(into, had)) this.search?.focus();
	}

	private drawNoMatch(into: HTMLElement): void {
		const { settings } = this;
		into.createEl('p', { text: `No variable matches "${settings.search.trim()}".` });
		drawButton(into.createDiv('sheetsmith-compendium-editor-buttons'), 'Clear search', () => {
			settings.search = '';
			if (this.search !== null) this.search.value = '';
			this.drawRows();
			this.search?.focus();
		}).dataset.key = 'clear';
	}

	private drawMore(into: HTMLElement, drew: number, all: number): void {
		const { settings } = this;
		const foot = into.createDiv('sheetsmith-compendium-editor-foot');
		foot.createSpan({ text: `Showing ${grouped(drew)} of ${grouped(all)}` });
		drawButton(foot, `Show ${Math.min(all - drew, PAGE)} more`, () => {
			settings.pages++;
			this.drawRows();
			const next = settings.rows[drew];
			if (next !== undefined) focusKey(this.into, next);
		}).dataset.key = 'more';
	}

	private drawTable(into: HTMLElement, variables: readonly VariablePlace[]): void {
		const { opened: { system } } = this;
		const table = into
			.createDiv('sheetsmith-compendium-editor-all-books sheetsmith-compendium-editor-variables')
			.createEl('table', { cls: 'sheetsmith-compendium-editor-table', attr: { role: 'table', 'aria-label': TEXT.variables } });
		const heads = table.createEl('thead', { attr: { role: 'rowgroup' } }).createEl('tr', { attr: { role: 'row' } });
		for (const text of COLUMNS) heads.createEl('th', { text, attr: { scope: 'col', role: 'columnheader' } });
		const waiting = this.waitingIds();
		let under = '';
		let rows = table.createEl('tbody', { attr: { role: 'rowgroup' } });
		for (const one of variables) {
			if (headingKey(one) !== under) {
				under = headingKey(one);
				if (rows.childElementCount > 0) rows = table.createEl('tbody', { attr: { role: 'rowgroup' } });
				const row = rows.createEl('tr', { cls: 'sheetsmith-compendium-editor-variables-heading', attr: { role: 'row' } });
				row.createEl('th', { text: headingOf(system, under), attr: { scope: 'rowgroup', role: 'rowheader', colspan: String(COLUMNS.length), 'aria-colspan': String(COLUMNS.length) } });
			}
			this.drawRow(rows, one, waiting.has(one.id));
		}
	}

	private drawRow(into: HTMLElement, { id, name, also, book }: VariablePlace, waits: boolean): void {
		const { host, opened: { system } } = this;
		const shown: Shown = { page: 'variable', id };
		const row = into.createEl('tr', { attr: { role: 'row' } });
		row.addEventListener('click', () => host.show(shown));
		const head = row.createEl('th', { attr: { scope: 'row', role: 'rowheader' } });
		const button = head.createEl('button', { cls: 'sheetsmith-compendium-editor-entry', text: name, attr: { type: 'button', 'data-key': keyOf(shown) } });
		if (waits) {
			button.setAttribute('aria-label', `${name}, Not saved`);
			head.createDiv({ cls: 'sheetsmith-compendium-editor-row-detail sheetsmith-compendium-editor-mark', text: 'Not saved' });
		}
		row.createEl('td', { attr: { role: 'cell' } }).createEl('code', { cls: 'sheetsmith-compendium-editor-spelling', text: id });
		row.createEl('td', { text: also.join(', '), attr: { role: 'cell' }, ...(also.length === 0 ? { cls: IN_COLUMNS } : {}) });
		// Whose it is matters where the game's own list is not to be changed.
		const from = book === null || host.own.hasGame(system.id) ? [] : [system.books.find((one) => tieKey(one.id) === tieKey(book))?.name ?? book];
		row.createEl('td', { text: [usedBySaid(entriesUsing(system, id).length), ...from].join(' · '), attr: { role: 'cell' } });
	}

	/* --- What the buttons do --------------------------------------------------- */

	private begin(key: string): void {
		const { host, opened, settings } = this;
		settings.began = key;
		host.start(newVariableDraft(host, opened, newTag(), settings.place));
	}

	private async addNames(names: readonly NewVariable[], then: readonly string[]): Promise<void> {
		const { host, opened, settings } = this;
		if (this.adding) return;
		const unnamed = this.place?.check() ?? null;
		if (unnamed !== null) {
			unnamed.focus();
			return;
		}
		this.adding = true;
		// The files may be read again before the write is known to be over.
		this.then = { keys: then, always: false };
		const outcome = await addVariables(host, opened, this.goesTo, names).finally(() => (this.adding = false));
		if ('said' in outcome) {
			this.then = null;
			this.refuse(outcome.said);
			return;
		}
		if (outcome.book !== null) settings.place = { book: outcome.book };
		this.added();
	}

	private refuse(why: string): void {
		const said = `Not added. ${why}`;
		new Notice(said);
		this.host.say(said);
	}

	/** They are in their file, which is to be read again where it was not yet. */
	private added(): void {
		if (this.into.contains(this.title)) this.host.moved(this.shown);
	}

	private askSeveral(): void {
		const { host, opened, settings } = this;
		const game = tieKey(this.game);
		askSeveral(
			host,
			opened,
			{
				get several() {
					return settings.several.get(game) ?? '';
				},
				set several(text) {
					settings.several.set(game, text);
				},
				place: () => this.goesTo,
				choose: (place) => (settings.place = place),
			},
			() => {
				focusKey(this.into, SEVERAL);
				this.then = { keys: [FIRST_ROW, ADD], always: true };
				this.added();
			},
			() => void focusKey(this.into, SEVERAL),
		);
	}
}

const FIRST_ROW = 'first-row';
/** What is said only under its column's heading. */
const IN_COLUMNS = 'sheetsmith-compendium-editor-in-columns';

/** A heading as the first variable under it writes it. */
function headingOf({ variables }: CompendiumSystem, under: string): string {
	return variables.find((one) => headingKey(one) === under)?.heading ?? '';
}

/** Every heading in use, each as the table writes it. */
export function headingsOf(system: CompendiumSystem): readonly string[] {
	const keys = new Set(system.variables.map(headingKey));
	return [...keys].filter((key) => key !== '').map((key) => headingOf(system, key));
}

/** Two headings that differ only in capitals are one. */
const headingKey = ({ heading }: VariablePlace): string => heading.toLowerCase();
