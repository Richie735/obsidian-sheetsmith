/*
 * The compendium editor's left side under the game: its kinds with how many entries
 * each has, **Add kind**, and a line each for its books, what is not saved and what
 * is wrong with its files (`docs/features/compendium-editor-layout.md`, **The left
 * side**).
 *
 * **A count is of the saved entries nothing replaces, in the whole game.** No
 * search, filter or **Show** changes it, so it says what is there and not what the
 * table happens to show.
 *
 * **Only the kinds scroll**, so that **Add kind** and the lines under it stay in
 * sight under any number of them. The stylesheet does that, from how many there are.
 */

import { setIcon } from 'obsidian';
import type { CompendiumDrafts, Draft } from '../compendium-drafts';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { CompendiumSystem, isReplaced, problemText, tieKey } from '../parse/compendium';
import { grouped, pluralOf } from '../ui/noun-in-sentence';
import { entriesOf } from './compendium-import-said';
import { drawButton, focusedKey, focusKey, keyOf, Shown } from './compendium-page';
import { drawLost, drawUnsaved, unsavedSaid } from './compendium-unsaved';

export interface KindsHost {
	drafts: CompendiumDrafts;
	openKind: (id: string) => void;
	addKind: () => void;
	books: () => void;
	open: (shown: Shown) => void;
	/** The kind whose table, entry or page is shown, by its id. */
	kind: () => string | null;
	shown: () => Shown;
}

/** What is drawn of a game, or of one that is not there. */
export interface KindsSays {
	opened: OpenSystem | null;
	/** Why there is no game, and what is wrong with the files. The table says both on a wide tab. */
	gone: string | null;
	wrong: readonly string[];
	/** What is not saved of the game. */
	drafts: readonly Draft[];
}

/** How many saved entries nothing replaces each kind has, by its id. */
export function countsOf(system: CompendiumSystem): ReadonlyMap<string, number> {
	const counts = new Map<string, number>(system.kinds.map(({ id }) => [id, 0]));
	for (const { kind, tie } of system.entries) if (!isReplaced(system, tie)) counts.set(kind, (counts.get(kind) ?? 0) + 1);
	return counts;
}

/** Why a game with no kinds shows none, and what to do. */
export const noKindsSaid = (game: string): string => `${game} has no kinds yet. Add one, such as a spell or an item, to write entries.`;

/** Say why there is no game, with what is wrong with the files. */
export function drawGone(into: HTMLElement, gone: string, wrong: readonly string[]): void {
	into.createEl('p', { text: gone });
	if (wrong.length === 0) return;
	const list = into.createEl('ul', 'sheetsmith-compendium-editor-wrongs');
	for (const text of wrong) list.createEl('li', { text });
}

export class Kinds {
	private says: KindsSays = { opened: null, gone: null, wrong: [], drafts: [] };
	private counts: ReadonlyMap<string, number> = new Map();
	/** What was drawn last, so that nothing is drawn again that says the same. */
	private drew = '';
	/** The disclosures that are open. */
	private readonly unfolded = { unsaved: false, problems: false };

	constructor(
		private readonly host: KindsHost,
		private readonly into: HTMLElement,
	) {}

	/** Draw it for a game, or with nothing under the games. */
	draw(says: KindsSays): void {
		this.says = says;
		this.counts = says.opened === null ? new Map() : countsOf(says.opened.system);
		this.paint();
	}

	/** Only what a draft or the page changes. */
	repaint(drafts: readonly Draft[]): void {
		this.says = { ...this.says, drafts };
		this.paint();
	}

	/** Focus a kind's row, or the first of what there is. */
	focus(kind: string | null): void {
		if (kind === null || !focusKey(this.into, keyOf({ page: 'kind', id: kind }))) this.into.querySelector<HTMLElement>('button')?.focus();
	}

	/** Focus what has a key, where it is here. */
	focusKey(key: string): boolean {
		return focusKey(this.into, key);
	}

	private get problems(): readonly string[] {
		const { opened, wrong } = this.says;
		return opened === null ? [] : [...opened.system.problems.map(problemText), ...wrong];
	}

	private paint(): void {
		const { into, says: { opened, gone, wrong, drafts }, host, counts } = this;
		const current = [host.kind(), host.shown().page === 'game', keyOf(host.shown())];
		const now = JSON.stringify([
			opened === null ? null : [opened.system.name, opened.system.kinds.map(({ id, name }) => [id, name, counts.get(id)]), opened.system.books.length],
			gone, wrong, unsavedSaid(drafts, opened), host.drafts.lost, this.problems, current,
		]);
		if (now === this.drew) return;
		this.drew = now;
		const had = focusedKey(into);
		const at = into.querySelector('.sheetsmith-compendium-editor-kinds')?.scrollTop ?? 0;
		into.empty();
		if (gone !== null) drawGone(into.createDiv('sheetsmith-compendium-editor-on-narrow'), gone, wrong);
		if (opened !== null) this.drawKinds(opened.system);
		const kinds = into.querySelector('.sheetsmith-compendium-editor-kinds');
		if (kinds !== null) kinds.scrollTop = at;
		const lines = into.createDiv('sheetsmith-compendium-editor-lines');
		if (opened !== null) {
			const { length } = opened.system.books;
			const books = this.drawLine(lines, 'Books', length, () => host.books());
			books.setAttribute('aria-label', `Books, ${length}`);
			books.dataset.key = 'books';
			if (host.shown().page === 'game') books.setAttribute('aria-current', 'true');
		}
		if (drafts.length > 0) {
			const details = this.drawFold(lines, 'unsaved', 'Unsaved', drafts.length);
			drawUnsaved(details, drafts, opened, 'Unsaved', (shown) => host.open(shown));
			details.querySelector(`[data-key="${CSS.escape(`unsaved ${keyOf(host.shown())}`)}"]`)?.setAttribute('aria-current', 'true');
		}
		drawLost(lines, host.drafts);
		const { problems } = this;
		if (problems.length > 0) {
			const details = this.drawFold(lines, 'problems', TEXT.compendiumProblems, problems.length);
			const list = details.createEl('ul', 'sheetsmith-compendium-editor-wrongs');
			for (const text of problems) list.createEl('li', { text });
		}
		if (had !== null && !focusKey(into, had)) this.focus(host.kind());
	}

	private drawKinds({ name: game, kinds }: CompendiumSystem): void {
		const { into, host, counts } = this;
		into.createEl('h4', { text: 'Kinds' });
		if (kinds.length === 0) into.createEl('p', { cls: 'sheetsmith-compendium-editor-on-narrow', text: noKindsSaid(game) });
		// The two classes that say more is under its foot (`docs/UI.md` §9).
		const box = into.createDiv('sheetsmith-compendium-editor-kinds-box sheetsmith-placed-scroll');
		const list = box.createEl('ul', { cls: 'sheetsmith-compendium-editor-rows sheetsmith-compendium-editor-kinds sheetsmith-placed-scroller', attr: { 'aria-label': 'Kinds' } });
		// How many rows are always to be in sight, for the stylesheet.
		box.style.setProperty('--sheetsmith-compendium-kinds', String(Math.min(kinds.length, 3)));
		for (const { id, name } of kinds) {
			const count = counts.get(id) ?? 0;
			const row = this.drawLine(list.createEl('li'), pluralOf(name), count, () => host.openKind(id));
			row.setAttribute('aria-label', `${pluralOf(name)}, ${entriesOf(count)}`);
			row.dataset.key = keyOf({ page: 'kind', id });
			if (host.kind() !== null && tieKey(host.kind() ?? '') === tieKey(id)) row.setAttribute('aria-current', 'true');
		}
		const add = drawButton(into, '', () => host.addKind(), 'sheetsmith-compendium-editor-line-row sheetsmith-compendium-editor-add-kind');
		const plus = add.createSpan({ cls: 'sheetsmith-compendium-editor-line-icon', attr: { 'aria-hidden': 'true' } });
		setIcon(plus, 'plus');
		add.createSpan({ text: TEXT.addKind });
		add.dataset.key = 'add-kind';
	}

	/** A row of a name and a count. */
	private drawLine(into: HTMLElement, name: string, count: number, press: () => void): HTMLButtonElement {
		const row = drawButton(into, '', press, 'sheetsmith-compendium-editor-line-row');
		row.createSpan({ text: name });
		row.createSpan({ cls: 'sheetsmith-compendium-editor-count', text: grouped(count) });
		return row;
	}

	/** The same as a line that opens in place, and stays as it was left. */
	private drawFold(into: HTMLElement, which: 'unsaved' | 'problems', name: string, count: number): HTMLElement {
		const details = into.createEl('details', 'sheetsmith-compendium-editor-fold');
		details.open = this.unfolded[which];
		details.addEventListener('toggle', () => (this.unfolded[which] = details.open));
		const summary = details.createEl('summary', { cls: 'sheetsmith-compendium-editor-line-row', attr: { 'aria-label': `${name}, ${count}`, 'data-key': which } });
		summary.createSpan({ text: name });
		summary.createSpan({ cls: 'sheetsmith-compendium-editor-count', text: grouped(count) });
		return details;
	}
}
