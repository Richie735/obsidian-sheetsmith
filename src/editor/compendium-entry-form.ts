/*
 * One entry of a book that is the user's, drawn as a form
 * (`docs/features/compendium-entry-editor.md`, **The editor**, **Q5** to **Q10**).
 *
 * It draws and it answers presses. What is held of the entry is
 * `compendium-entry-session.ts`'s, what a press asks of the file is
 * `compendium-form-requests.ts`'s, and the way back from a press is
 * `compendium-entry-undo.ts`'s.
 *
 * **What is said is repainted apart from the boxes** (`paint`, `draw`). The file
 * may change while someone types, and what waits for an answer is said here,
 * never in a window over what was typed. The boxes are drawn again only where what
 * they show is no longer so, since redrawing one takes the caret and the undo out
 * from under whoever types.
 */

import { Notice } from 'obsidian';
import type { EntryDraft } from '../compendium-drafts';
import { TEXT } from '../en';
import { GameNames, gameNames } from '../parse/compendium-modifier';
import { untouchedModifiers } from '../parse/compendium-typed';
import type { CompendiumSystem } from '../parse/compendium';
import { CompendiumKind, KindField } from '../types';
import { nounInSentence } from '../ui/noun-in-sentence';
import { BookField, bookKey, drawBookField } from './compendium-book-field';
import { EntryDetails } from './compendium-entry-details';
import { deletingSaid, NotePresses, paintLeftover, paintNotes, paintReplaces, sayOfFields, sayOfModifiers, sayOfName } from './compendium-entry-notes';
import { EntrySession, EntryStanding } from './compendium-entry-session';
import { offerPart } from './compendium-entry-undo';
import { FormField } from './compendium-form-field';
import { messagesOf, paintHead, pressSave } from './compendium-form-answers';
import { FormFrame } from './compendium-form-frame';
import { deleteDraft, discardTyped } from './compendium-form-requests';
import type { FormView } from './compendium-form-session';
import { askVariable } from './compendium-add-variable';
import { AskedFrom, HeldRow, ModifierForm } from './compendium-modifier-form';
import { drawNameBox } from './compendium-name-box';
import { askMine, drawDelete, Page, PageHost, Shown } from './compendium-page';
import { drawValueField, ValueField } from './compendium-value-field';

const LEFT_SAID = 'The modifier changed or was closed meanwhile, so nothing was put in it.';

export class EntryForm implements Page, FormView {
	private readonly session: EntrySession;
	private readonly frame: FormFrame;
	private name: FormField | null = null;
	private book: BookField | null = null;
	/** Whether the menu of its books was opened. */
	private choosing = false;
	/** What it replaces, over the fields. */
	private about!: HTMLElement;
	private values: readonly ValueField[] = [];
	/** The fields of `values`, by the id of the kind's field. */
	private readonly fields = new Map<string, FormField>();
	private modifiersField: FormField | null = null;
	private modifierForm: ModifierForm | null = null;
	/** The names the modifiers are written with, of one reading of the game. */
	private named: { system: CompendiumSystem; names: GameNames } | null = null;
	/** What is only good to know, after them. */
	private notes!: HTMLElement;
	private leftover!: HTMLElement;
	/** What it is, by its id, which a new one has none of. */
	private details: EntryDetails | null = null;
	private deleteFoot: HTMLElement | null = null;
	/** Every field's check, in the form's order. Each marks what is wrong and answers it. */
	private checks: (() => FormField | null)[] = [];

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		draft: EntryDraft,
		now: EntryStanding,
	) {
		this.frame = new FormFrame(host, into, { discard: () => discardTyped(this.session), save: () => void this.save() });
		this.session = new EntrySession(host, this, draft, now);
		this.draw();
	}

	get shown(): Shown {
		return this.session.shown;
	}

	get tag(): string {
		return this.session.draft.tag;
	}

	/** What the entry said when it was last in step with its file, and where that was. */
	get held(): EntryDraft {
		return this.session.draft;
	}

	focus(): void {
		this.frame.title.focus();
	}

	destroy(): void {
		this.session.close();
		this.closeValues();
	}

	refresh(now: EntryStanding): void {
		this.session.refresh(now);
	}

	/** Save, or say what stands in the way. `again` puts back an entry that is gone. */
	async save(again = false): Promise<void> {
		await pressSave(this.session, this.checks, again);
	}

	/* --- Drawing ---------------------------------------------------------- */

	draw(): void {
		this.closeValues();
		this.session.follow();
		this.frame.redraw(() => {
			const { into, session } = this;
			const { kind, draft } = session;
			this.fields.clear();
			this.checks = [];
			this.name = this.book = this.modifiersField = null;
			const rows = this.modifierForm?.holds ?? [];
			this.modifierForm = null;

			this.drawName(kind);
			this.about = into.createDiv('sheetsmith-compendium-editor-about');
			this.drawValues(kind);
			this.drawModifiers(rows);
			this.notes = into.createDiv('sheetsmith-compendium-editor-about');
			this.leftover = into.createDiv('sheetsmith-compendium-editor-note');
			this.details = draft.id === null ? null : new EntryDetails(into, this.details);
			if (draft.id !== null) this.drawDelete();
			else {
				this.book = this.drawBook();
				this.checks.push(this.book.check);
			}
			this.paint();
		});
	}

	/** The short ones side by side, then the long texts, each in the kind's order. By type, so that none moves as someone types. */
	private drawValues(kind: CompendiumKind | null): void {
		const { into, session } = this;
		const draw = (within: HTMLElement, field: KindField): ValueField => {
			const value = drawValueField(session, within, field);
			this.fields.set(field.id, value.field);
			if (value.check !== undefined) this.checks.push(value.check);
			return value;
		};
		const fields = kind?.fields ?? [];
		const long = fields.filter(({ type }) => type === 'prose');
		const short = fields.filter((field) => !long.includes(field));
		const values: ValueField[] = [];
		if (short.length > 0) {
			const row = into.createDiv('sheetsmith-compendium-editor-side-by-side');
			for (const field of short) {
				const value = draw(row, field);
				value.field.inRow();
				values.push(value);
			}
		}
		for (const field of long) values.push(draw(into, field));
		this.values = values;
	}

	private closeValues(): void {
		for (const { close } of this.values) close?.();
		this.values = [];
	}

	private drawName(kind: CompendiumKind | null): void {
		const { session } = this;
		const { field, check } = drawNameBox(this.into, {
			name: () => session.nameHeld,
			typed: () => session.draft.typed.name !== undefined,
			needed: () => true,
			none: `Give the ${kind === null ? 'entry' : nounInSentence(kind.name)} a name.`,
			onName: (name) => session.type({ name }),
		});
		this.name = field;
		this.checks.push(check);
	}

	private drawBook(): BookField {
		const { session, into, host } = this;
		const { draft, now: { opened } } = session;
		const { system } = opened;
		const mine = host.own.booksOf(system);
		const making = draft.newBook === true;
		const known = making || mine.some((one) => bookKey(one) === bookKey(draft.book)) ? mine : [...mine, draft.book];
		return drawBookField(
			{
				host,
				opened,
				open: this.choosing,
				opens: () => (this.choosing = true),
				asked: () => session.asksPlace,
				places: known.map((book) => ({ key: bookKey(book), book })),
				makes: true,
				marks: () => true,
				chosen: making ? { making: draft.book.name } : { key: bookKey(draft.book) },
				fixed: () => null,
				goesTo: () => {
					const { book, kind, newBook } = session.draft;
					const isNew = newBook === true;
					return { book, isNew, file: host.writer.fileFor(session.now.opened, isNew ? host.writer.newBook(opened, book.name) : book, kind) };
				},
				choose: (key) => {
					const book = known.find((one) => bookKey(one) === key);
					if (book !== undefined) session.goInto({ book });
					this.draw();
				},
				make: (book, typed) => {
					session.goInto({ newBook: true, book });
					if (typed) this.paint();
					else this.draw();
				},
				marked: (book) => {
					if (session.closed) return;
					session.goInto({ book });
					session.settle(false);
					this.draw();
				},
			},
			into,
		);
	}

	private get names(): GameNames {
		const { draft, now: { opened: { system } } } = this.session;
		if (this.named?.system !== system) {
			this.named = { system, names: gameNames(system, draft.id === null ? null : `${draft.book.id}/${draft.id}`) };
		}
		return this.named.names;
	}

	/** `held` is how the form before this one had them. */
	private drawModifiers(held: readonly HeldRow[]): void {
		const { session } = this;
		const { draft } = session;
		const { system } = session.now.opened;
		const section = this.into.createDiv('sheetsmith-compendium-editor-section');
		section.createEl('h4', { text: 'Modifiers' });
		const { modifiers } = draft.base;
		if (modifiers !== undefined && !Array.isArray(modifiers)) {
			section.createEl('p', {
				cls: 'sheetsmith-compendium-editor-note',
				text: 'The file holds "modifiers" that is not a list, so none are shown. Make it a list in a text editor.',
			});
			return;
		}
		this.modifierForm = new ModifierForm(section, {
			app: this.host.app,
			game: system.name,
			names: () => this.names,
			held,
			modifiers: draft.typed.modifiers ?? untouchedModifiers(draft.base, draft.spelled),
			onModifiers: (now) => session.type({ modifiers: now }),
			onRemoved: (said, before) =>
				offerPart(session, said, 'modifiers', 'The modifiers were', {
					...session.draft,
					typed: { ...session.draft.typed, modifiers: before },
				}),
			onAdd: (typed, from) =>
				askVariable(
					this.host,
					session.now.opened,
					typed,
					(id) => this.put(id, from),
					() => this.modifiersNow?.goTo(from),
				),
			onChosen: (target, from) => this.put(target, from),
			onClosed: (from) => this.modifiersNow?.goTo(from),
		});
		this.checks.push(() => this.modifierForm?.check() ?? null);
		// What is said of all of them at once, under the last.
		const said = new FormField(section, 'Modifiers', 'modifiers');
		said.el.addClass('sheetsmith-compendium-editor-unlabeled');
		said.instead = () => this.modifierForm?.focus();
		this.modifiersField = said;
	}

	/** The modifiers as they are drawn now, which is not as they were when a window over them opened. */
	private get modifiersNow(): ModifierForm | null {
		return this.session.closed ? null : this.modifierForm;
	}

	/** Put what a window came to in the modifier it was opened from, or say that it is in none. */
	private put(id: string, from: AskedFrom): void {
		if (this.modifiersNow?.put(id, from) === true) return;
		new Notice(LEFT_SAID);
		this.host.say(LEFT_SAID);
	}

	private drawDelete(): void {
		const foot = this.into.createDiv('sheetsmith-compendium-editor-delete');
		this.deleteFoot = foot;
		drawDelete(foot, () => void deleteDraft(this.session));
	}

	/* --- What is said, repainted without touching a box -------------------- */

	paint(): void {
		const { session, presses } = this;
		this.paintState();
		this.frame.paintMessages(
			messagesOf(session, {
				save: (again) => void this.save(again),
				remove: () => void deleteDraft(session),
				mark: [TEXT.allowEditing, () => askMine(this.host, session.now.opened, session.draft.book)],
			}),
		);
		this.paintDelete();
		if (this.name !== null) sayOfName(session, this.name);
		this.modifierForm?.refresh();
		this.book?.paint();
		paintReplaces(session, this.about, this.frame.title, presses);
		sayOfFields(session, this.fields, presses);
		if (this.modifiersField !== null) sayOfModifiers(session, this.modifiersField, presses);
		paintNotes(session, this.notes);
		paintLeftover(session, this.leftover);
		this.sayDetails();
	}

	private sayDetails(): void {
		const { kind, draft } = this.session;
		if (draft.id !== null) this.details?.say({ kind: kind?.name ?? draft.kind, book: draft.book.name, tie: `${draft.book.id}/${draft.id}`, why: null });
	}

	paintState(): void {
		paintHead(this.session, this.frame);
	}

	answer(): void {
		this.paint();
		this.frame.showAnswer();
	}

	private paintDelete(): void {
		const { deleteFoot: foot } = this;
		if (foot === null) return;
		// Gone from its file, so there is nothing left to delete.
		foot.toggleAttribute('hidden', this.session.question?.ask === 'gone');
		foot.querySelector('span')?.setText(deletingSaid(this.session));
	}

	/* --- What the buttons beside a line do ---------------------------------- */

	private readonly presses: NotePresses = {
		stopReplacing: (tie) => {
			const { session } = this;
			const before = session.draft;
			session.type({ stopReplacing: true });
			offerPart(session, `It no longer replaces ${tie}.`, 'replaces', 'What it replaces was', before);
		},
		useField: (field, value, book) => {
			const { session } = this;
			const before = session.draft;
			session.typeField(field.id, value);
			this.draw();
			offerPart(session, `${field.name} is now that of ${book}.`, field, `${field.name} was`, before);
		},
		useModifiers: (theirs, book) => {
			const { session } = this;
			const before = session.draft;
			const had = this.modifiersField?.el.contains(this.into.ownerDocument.activeElement) === true;
			session.type({ modifiers: theirs });
			this.draw();
			// Those there before are gone, and there may be none.
			if (had) this.modifierForm?.focus();
			offerPart(session, `The modifiers are now those of ${book}.`, 'modifiers', 'The modifiers were', before);
		},
	};
}
