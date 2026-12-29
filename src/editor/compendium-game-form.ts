/*
 * A game's own page: its name, whether it may be edited, its kinds, its books, and
 * what they deleted lately
 * (`docs/features/compendium-entry-editor.md`, **The editor**, **Q1**, **Q10**).
 *
 * Its name is the one thing here that is written, and only at Save. What may be
 * edited is kept with the plugin's settings, and putting something back is the
 * editor's.
 *
 * **The lists are drawn apart from the name** (`paintLists`), since a key typed in
 * the name's box, or in any other form, changes what they say.
 */

import { setIcon } from 'obsidian';
import { GameDraft, gameTag } from '../compendium-drafts';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { fileNow, filesOf, placesOf, tieKey } from '../parse/compendium';
import { bookName } from '../parse/compendium-edit';
import { series } from '../parse/spelled';
import { drawEntryCheck } from '../ui/entry-check';
import { countOf } from '../ui/noun-in-sentence';
import { messagesOf, paintHead, pressSave, unlessTyped } from './compendium-form-answers';
import { FormField } from './compendium-form-field';
import { FormFrame } from './compendium-form-frame';
import { discardTyped } from './compendium-form-requests';
import type { FormView } from './compendium-form-session';
import { drawGameName } from './compendium-game-name';
import { GameSession, GameStanding } from './compendium-game-session';
import { importedOf } from './compendium-import-session';
import { askGameMine, askMine, drawButton, Page, PageHost, Shown } from './compendium-page';

/** What a game says of its name when nothing is typed. */
function draftOfGame({ system }: OpenSystem): GameDraft {
	return { what: 'game', tag: gameTag(system.id), system: system.id, book: null, file: system.file, id: system.id, base: system.raw, typed: {} };
}

export class GamePage implements Page, FormView {
	readonly shown: Shown = { page: 'game' };
	private readonly session: GameSession;
	private readonly frame: FormFrame;
	private name: FormField | null = null;
	private check: () => FormField | null = () => null;
	private lists!: HTMLElement;

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		private opened: OpenSystem,
		problem: string | null,
	) {
		this.frame = new FormFrame(host, into, { discard: () => discardTyped(this.session), save: () => void this.saveName() });
		const draft = host.drafts.get<GameDraft>(gameTag(opened.system.id)) ?? draftOfGame(opened);
		this.session = new GameSession(host, this, draft, { opened, problem });
		this.draw();
	}

	/** The game it is of, by its id. */
	get game(): string {
		return this.opened.system.id;
	}

	refresh(opened: OpenSystem, problem: string | null): void {
		this.opened = opened;
		const now: GameStanding = { opened, problem };
		this.session.refresh(now);
		this.paintLists();
	}

	focus(): void {
		this.frame.title.focus();
	}

	destroy(): void {
		this.session.close();
	}

	/** Only of a game that is the user's, whose name can be written. */
	get save(): (() => Promise<void>) | undefined {
		return this.session.writes ? () => this.saveName() : undefined;
	}

	private saveName(): Promise<void> {
		return pressSave(this.session, [() => this.check()], false);
	}

	draw(): void {
		this.frame.redraw(() => {
			const { session, into } = this;
			this.name = null;
			this.check = () => null;
			if (session.writes) {
				const { field, check } = drawGameName(session, into);
				this.name = field;
				this.check = check;
			}
			this.lists = into.createDiv();
			this.paint();
			this.paintLists();
		});
	}

	paint(): void {
		const { session, host, name } = this;
		const { question, draft } = session;
		this.paintState();
		this.frame.paintMessages(
			// Said by the switch under it while nothing is typed.
			session.untouched && session.refusal === null && session.standing?.then === 'mark' ? [] : messagesOf(session, {
				save: () => void this.saveName(),
				mark: [TEXT.allowEditing, () => askGameMine(host, this.opened)],
			}),
		);
		const now = question?.ask === 'changed' ? question.now.name : undefined;
		name?.say('now', question?.ask === 'changed' ? unlessTyped({ text: `The file now says ${typeof now === 'string' ? now : 'nothing'}` }, draft.typed.name) : null);
	}

	paintState(): void {
		const { session, frame } = this;
		paintHead(session, frame);
		frame.showSaving(session.writes);
	}

	answer(): void {
		this.paint();
		this.frame.showAnswer();
	}

	/** Everything under the name, with whoever was on a control there still on it. */
	paintLists(): void {
		const { lists, frame } = this;
		const active = lists.ownerDocument.activeElement as HTMLElement | null;
		const had = active !== null && lists.contains(active) ? (active.dataset.key ?? '') : null;
		lists.empty();
		this.drawAllowed();
		this.drawKinds();
		this.drawBooks();
		this.drawDeleted();
		if (had === null) return;
		(lists.querySelector<HTMLElement>(`[data-key="${CSS.escape(had)}"]`) ?? frame.title).focus();
	}

	private drawSwitch(row: HTMLElement, key: string, name: string, mine: boolean, asks: (onClosed: () => void) => void, takesBack: () => void): void {
		const { el, box } = drawEntryCheck(row, 'sheetsmith-compendium-editor-switch');
		box.setAttribute('aria-label', `${TEXT.allowEditing}, ${name}`);
		box.dataset.key = key;
		box.checked = mine;
		el.createSpan({ text: TEXT.allowEditing });
		box.addEventListener('change', () => {
			if (!box.checked) {
				takesBack();
				return;
			}
			// Not until the question is answered.
			box.checked = false;
			asks(() => this.lists.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus());
		});
	}

	private drawAllowed(): void {
		const { host, opened, lists } = this;
		const { system } = opened;
		const mine = host.own.hasGame(system.id);
		const list = lists.createEl('ul', 'sheetsmith-compendium-editor-books');
		const row = list.createEl('li');
		const text = row.createDiv('sheetsmith-compendium-editor-row-text');
		text.createDiv({ cls: 'sheetsmith-compendium-editor-row-name', text: 'This game' });
		text.createDiv({
			cls: 'sheetsmith-compendium-editor-row-detail',
			text: mine
				? `Its name, kinds and fields are saved in ${system.file}.`
				: `${TEXT.readOnly}. Its name, kinds and fields cannot be changed here. What you add is saved in a book of yours.`,
		});
		this.drawSwitch(row, 'allow', system.name, mine, (onClosed) => askGameMine(host, opened, onClosed), () => void host.own.takeBackGame(system.id));
	}

	private drawKinds(): void {
		const { host, opened: { system }, lists } = this;
		lists.createEl('h4', { text: 'Kinds' });
		if (system.kinds.length === 0) {
			lists.createEl('p', { cls: 'sheetsmith-compendium-editor-note', text: 'No kinds yet. Add one, such as a spell or an item, to write entries.' });
		}
		const waiting = new Set(host.drafts.every(system.id).flatMap(({ what, id }) => (what === 'kind' && id !== null ? [tieKey(id)] : [])));
		const list = lists.createEl('ul', 'sheetsmith-compendium-editor-rows');
		for (const { id, name, fields } of system.kinds) {
			const row = list.createEl('li').createEl('button', { cls: 'sheetsmith-compendium-editor-row sheetsmith-compendium-editor-opens', attr: { type: 'button' } });
			row.dataset.key = `kind ${tieKey(id)}`;
			// It opens a page, which the book rows under it do not.
			const text = row.createSpan('sheetsmith-compendium-editor-row-text');
			text.createSpan({ cls: 'sheetsmith-compendium-editor-row-name', text: name });
			text.createSpan({
				cls: 'sheetsmith-compendium-editor-row-detail',
				text: [countOf(fields.length, 'field'), series(placesOf(system, id).map(({ file }) => file)), ...(waiting.has(tieKey(id)) ? ['Not saved'] : [])].join(' · '),
			});
			const opens = row.createSpan({ attr: { 'aria-hidden': 'true' } });
			setIcon(opens, 'chevron-right');
			row.addEventListener('click', () => host.show({ page: 'kind', id }));
		}
		const buttons = lists.createDiv('sheetsmith-compendium-editor-buttons');
		drawButton(buttons, TEXT.addKind, () => host.addKind()).dataset.key = 'add-kind';
	}

	private drawBooks(): void {
		const { host, opened, lists } = this;
		const { system } = opened;
		lists.createEl('h4', { text: 'Books' });
		if (system.books.length === 0) lists.createEl('p', { text: 'No books yet. Saving an entry makes one.' });
		const books = lists.createEl('ul', 'sheetsmith-compendium-editor-books');
		const imported = importedOf(opened);
		for (const book of system.books) {
			const row = books.createEl('li');
			const text = row.createDiv('sheetsmith-compendium-editor-row-text');
			text.createDiv({ cls: 'sheetsmith-compendium-editor-row-name', text: book.name });
			for (const { file } of filesOf(system, book.id)) text.createDiv({ cls: 'sheetsmith-compendium-editor-row-detail', text: file });
			const its = imported.find((one) => one.book === book);
			if (its !== undefined) {
				if (its.key.file !== '') text.createDiv({ cls: 'sheetsmith-compendium-editor-row-detail', text: `From ${its.key.file}` });
				const update = drawButton(text, TEXT.updateFromFile, () => host.startImport({ game: system.id, book: bookName(book) }), 'sheetsmith-compendium-editor-row-button');
				update.setAttribute('aria-label', `${TEXT.updateFromFile}, ${book.name}`);
				update.dataset.key = `update ${book.id}`;
			}
			this.drawSwitch(
				row,
				`allow ${book.id}`,
				book.name,
				host.own.has(system.id, book.id),
				(onClosed) => askMine(host, opened, book, onClosed),
				() => void host.own.takeBack(system.id, book.id),
			);
		}
	}

	private drawDeleted(): void {
		const { host, opened: { system }, lists } = this;
		lists.createEl('h4', { text: 'Deleted lately' });
		const deleted = host.drafts.everyDeleted(system.id);
		if (deleted.length === 0) lists.createEl('p', { cls: 'sheetsmith-compendium-editor-note', text: 'Nothing.' });
		else if (!host.drafts.deletedStay) {
			lists.createEl('p', { text: 'There is no room left on this device, so these are kept only until Obsidian closes.' });
		}
		const list = lists.createEl('ul', 'sheetsmith-compendium-editor-books');
		for (const gone of deleted) {
			const row = list.createEl('li');
			const text = row.createDiv('sheetsmith-compendium-editor-row-text');
			text.createDiv({ cls: 'sheetsmith-compendium-editor-row-name', text: gone.name });
			const from = [...(gone.what === 'kind' ? ['Kind'] : []), ...(gone.book === null ? [] : [gone.book.name]), fileNow(system, gone.file) ?? []].flat();
			text.createDiv({
				cls: 'sheetsmith-compendium-editor-row-detail',
				text: `${from.join(', ')}${gone.draft === undefined ? '' : ' · With text not saved'}`,
			});
			const back = drawButton(row, 'Put back', () => host.putBack(gone));
			back.setAttribute('aria-label', `Put back ${gone.name}`);
			back.dataset.key = gone.tag;
		}
	}
}
