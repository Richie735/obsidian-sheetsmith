/*
 * **Game settings**: a game's name, whether it may be edited, its books and what
 * each holds, and what was deleted lately
 * (`docs/features/compendium-editor-layout.md`, **Game settings**,
 * `docs/features/compendium-entry-editor.md`, **Q1**, **Q10**).
 *
 * Its name is the one thing here that is written, and only at Save. What may be
 * edited is kept with the plugin's settings, and putting something back is the
 * editor's.
 *
 * **The lists are drawn apart from the name** (`paintLists`), since a key typed in
 * the name's box, or in any other form, changes what they say.
 */

import { GameDraft, gameTag } from '../compendium-drafts';
import type { OpenSystem } from '../compendiums';
import { TEXT } from '../en';
import { fileNow, filesOf, isReplaced, tieKey } from '../parse/compendium';
import { bookName } from '../parse/compendium-edit';
import { drawEntryCheck } from '../ui/entry-check';
import { countOf, grouped } from '../ui/noun-in-sentence';
import { messagesOf, paintHead, pressSave, unlessTyped } from './compendium-form-answers';
import { FormField } from './compendium-form-field';
import { FormFrame } from './compendium-form-frame';
import { discardTyped } from './compendium-form-requests';
import type { FormView } from './compendium-form-session';
import { drawGameName } from './compendium-game-name';
import { GameSession, GameStanding } from './compendium-game-session';
import { importedOf } from './compendium-import-session';
import { askGameMine, askMine, drawButton, focusedKey, focusKey, GamePart, Page, PageHost, Shown } from './compendium-page';
import { drawReadOnly } from './compendium-read-only';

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
	/** That its name and its kinds cannot be changed here, where that is so. */
	private locked!: HTMLElement;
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

	focus(at?: GamePart): void {
		const heading = at === undefined ? null : this.lists.querySelector<HTMLElement>(`[data-part="${at}"]`);
		(heading ?? this.frame.title).focus();
		// Right under what sticks, and not only somewhere in sight.
		heading?.scrollIntoView({ block: 'start' });
	}

	destroy(): void {
		this.session.close();
	}

	/** Only of a game that may be edited, whose name can be written. */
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
			this.locked = into.createDiv();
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
			// Said by the block under it while nothing is typed.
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
		paintHead(session, frame, TEXT.gameSettings);
		frame.showSaving(session.writes);
	}

	answer(): void {
		this.paint();
		this.frame.showAnswer();
	}

	/** Everything but the name, with whoever was on a control there still on it. */
	paintLists(): void {
		const { lists, locked, into, frame } = this;
		const active = into.ownerDocument.activeElement;
		const had = lists.contains(active) || locked.contains(active) ? (focusedKey(into) ?? '') : null;
		lists.empty();
		locked.empty();
		this.drawAllowed();
		this.drawBooks();
		this.drawDeleted();
		if (had !== null && !focusKey(into, had)) frame.title.focus();
	}

	/** The switch that says whether something may be edited. Turning it off asks nothing, since nothing is lost. */
	private drawSwitch(row: HTMLElement, key: string, name: string, on: boolean, asks: (onClosed: () => void) => void, takesBack: () => void): void {
		const { el, box } = drawEntryCheck(row, 'sheetsmith-compendium-editor-switch');
		box.setAttribute('aria-label', `${TEXT.allowEditing}, ${name}`);
		box.dataset.key = key;
		box.checked = on;
		el.createSpan({ text: TEXT.allowEditing });
		box.addEventListener('change', () => {
			if (!box.checked) {
				takesBack();
				return;
			}
			// Not until the question is answered.
			box.checked = false;
			asks(() => void focusKey(this.lists, key));
		});
	}

	/** Whether the game's own file may be changed: said under the title where it may not, and a switch where it may. */
	private drawAllowed(): void {
		const { host, opened, lists, locked, session } = this;
		const { system } = opened;
		if (!host.own.hasGame(system.id)) {
			// Said by the message then, with what it stands in the way of.
			if ((session.refusal ?? session.standing)?.then === 'mark' && !session.untouched) return;
			drawReadOnly(locked, `The name, kinds and fields of ${system.name} cannot be changed here. What you add is saved in a book of yours.`, [
				{ words: TEXT.allowEditing, key: 'allow', press: () => askGameMine(host, opened, () => void focusKey(this.into, 'allow')) },
			]);
			return;
		}
		const row = lists.createEl('ul', 'sheetsmith-compendium-editor-books').createEl('li');
		const text = row.createDiv('sheetsmith-compendium-editor-row-text');
		text.createDiv({ cls: 'sheetsmith-compendium-editor-row-name', text: 'This game' });
		text.createDiv({ cls: 'sheetsmith-compendium-editor-row-detail', text: `Its name, kinds and fields are saved in ${system.file}.` });
		this.drawSwitch(row, 'allow', system.name, true, () => undefined, () => void host.own.takeBackGame(system.id));
	}

	/** What a book holds, a kind at a time: `3 spells, all replaced · 2 knacks`. */
	private holds(book: string): string {
		const { system } = this.opened;
		const prefix = `${tieKey(book)}/`;
		const its = system.entries.filter(({ tie }) => tieKey(tie).startsWith(prefix));
		const said = system.kinds.flatMap(({ id, name }) => {
			const of = its.filter(({ kind }) => kind === id);
			if (of.length === 0) return [];
			const replaced = of.filter(({ tie }) => isReplaced(system, tie)).length;
			const how = replaced === 0 ? '' : replaced < of.length ? `, ${grouped(replaced)} replaced` : of.length === 1 ? ', replaced' : ', all replaced';
			return [`${countOf(of.length, name)}${how}`];
		});
		return said.length === 0 ? 'No entries yet' : said.join(' · ');
	}

	/** A heading the page can be opened at. */
	private drawPart(part: GamePart, text: string): void {
		this.lists.createEl('h4', { text, attr: { tabindex: '-1', 'data-part': part } });
	}

	private drawBooks(): void {
		const { host, opened, lists } = this;
		const { system } = opened;
		this.drawPart('books', 'Books');
		if (system.books.length === 0) lists.createEl('p', { text: 'No books yet. Saving an entry makes one.' });
		const books = lists.createEl('ul', 'sheetsmith-compendium-editor-books');
		const imported = importedOf(opened);
		for (const book of system.books) {
			const row = books.createEl('li');
			const text = row.createDiv('sheetsmith-compendium-editor-row-text');
			text.createDiv({ cls: 'sheetsmith-compendium-editor-row-name', text: book.name });
			const allowed = host.own.has(system.id, book.id);
			text.createDiv({ cls: 'sheetsmith-compendium-editor-row-detail', text: [...(allowed ? [] : [TEXT.readOnly]), this.holds(book.id)].join(' · ') });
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
				allowed,
				(onClosed) => askMine(host, opened, book, onClosed),
				() => void host.own.takeBack(system.id, book.id),
			);
		}
	}

	private drawDeleted(): void {
		const { host, opened: { system }, lists } = this;
		this.drawPart('deleted', TEXT.deletedLately);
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
