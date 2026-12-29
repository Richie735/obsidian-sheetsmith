/*
 * A new game: its name, and the folder it is made in
 * (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * The folder and the game's own file are made together at Save, and nothing is made
 * before it. A folder of that name that holds no game is taken for this one's.
 */

import type { GameDraft } from '../compendium-drafts';
import { SYSTEM_FILE } from '../parse/compendium-file';
import { savesTo } from './compendium-book-field';
import { messagesOf, paintHead, pressSave } from './compendium-form-answers';
import { FormField } from './compendium-form-field';
import { FormFrame } from './compendium-form-frame';
import { discardTyped } from './compendium-form-requests';
import type { FormView } from './compendium-form-session';
import { drawGameName, folderIsThere } from './compendium-game-name';
import { GameSession } from './compendium-game-session';
import type { Page, PageHost, Shown } from './compendium-page';

export class NewGameForm implements Page, FormView {
	private readonly session: GameSession;
	private readonly frame: FormFrame;
	private name!: FormField;
	private goes!: HTMLElement;
	private check!: () => FormField | null;

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		draft: GameDraft,
	) {
		this.frame = new FormFrame(host, into, { discard: () => discardTyped(this.session), save: () => void this.save() });
		this.session = new GameSession(host, this, draft, { opened: null, problem: null });
		this.draw();
	}

	get shown(): Shown {
		return this.session.shown;
	}

	get tag(): string {
		return this.session.draft.tag;
	}

	focus(): void {
		this.frame.title.focus();
	}

	destroy(): void {
		this.session.close();
	}

	/** A folder may have come or gone. */
	refresh(): void {
		this.session.refresh({ opened: null, problem: null });
	}

	save(): Promise<void> {
		return pressSave(this.session, [this.check], false);
	}

	draw(): void {
		this.frame.redraw(() => {
			const { field, check } = drawGameName(this.session, this.into);
			this.name = field;
			this.check = () => {
				const wrong = check();
				if (wrong !== null) return wrong;
				const folder = this.host.writer.kinds.folderFor(this.session.nameHeld.trim());
				if (!folder.ok) field.fail(folder.said);
				return folder.ok ? null : field;
			};
			this.into.createEl('p', {
				cls: 'sheetsmith-compendium-editor-note',
				text: 'A game holds its kinds, such as spells and items, and the books their entries are in. You add both once it is saved.',
			});
			this.goes = this.into.createDiv('sheetsmith-compendium-editor-saves-to');
			this.goes.createDiv('sheetsmith-compendium-editor-saves-to-line');
			this.paint();
		});
	}

	paint(): void {
		const { session, host } = this;
		this.paintState();
		// No mark is asked for: a new game is the user's.
		this.frame.paintMessages(messagesOf(session, { save: () => void this.save(), mark: ['', () => undefined] }));
		const name = session.nameHeld.trim();
		const folder = name === '' ? null : host.writer.kinds.folderFor(name);
		this.name.say(
			'hint',
			folder === null || this.name.failed
				? null
				: !folder.ok
					? folder.said
					: folder.there
						? folderIsThere(folder.name)
						: null,
		);
		// Nowhere yet, where there is no name or its folder is another game's.
		this.goes.hidden = folder?.ok !== true;
		this.goes.firstElementChild?.setText(folder?.ok === true ? savesTo(name, { book: null, isNew: false, file: `${folder.name}/${SYSTEM_FILE}` }) : '');
	}

	paintState(): void {
		paintHead(this.session, this.frame);
	}

	answer(): void {
		this.paint();
		this.frame.showAnswer();
	}
}
