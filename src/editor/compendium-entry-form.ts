/*
 * One entry of a book that is the user's, drawn as a form
 * (`docs/features/compendium-entry-editor.md`, **The editor**, **Q5** to **Q10**).
 *
 * It draws and it answers presses. What is held of the entry is
 * `compendium-entry-session.ts`'s, what a press asks of the file is
 * `compendium-entry-requests.ts`'s, and each way back is
 * `compendium-entry-undo.ts`'s.
 *
 * **What is said is repainted apart from the boxes** (`paint`, `draw`). The file
 * may change while someone types, and what waits for an answer is said here,
 * never in a window over what was typed. The boxes are drawn again only where what
 * they show is no longer so, since redrawing one takes the caret and the undo out
 * from under whoever types.
 */

import type { EntryDraft } from '../compendium-drafts';
import { TEXT } from '../en';
import { nameOnOneLine } from '../parse/compendium';
import { gameNames } from '../parse/compendium-modifier';
import { emptyValue, typedFrom, untouchedModifiers } from '../parse/compendium-typed';
import { CompendiumKind } from '../types';
import { nounInSentence } from '../ui/noun-in-sentence';
import { BookField, drawBookField } from './compendium-book-field';
import { deletingSaid, NotePresses, paintAbout, paintLeftover, sayOfFields, sayOfModifiers, sayOfName } from './compendium-entry-notes';
import { deleteEntry, discardOnto, discardTyped, saveEntry } from './compendium-entry-requests';
import { EntrySession, EntryStanding, EntryView } from './compendium-entry-session';
import { offerPart } from './compendium-entry-undo';
import { FormField } from './compendium-form-field';
import { FormFrame, FormMessage } from './compendium-form-frame';
import { ModifierForm } from './compendium-modifier-form';
import { askMine, drawButton, Page, PageHost, Shown } from './compendium-page';
import { drawTextBox, holdsBreak } from './compendium-text-field';
import { drawValueField, ValueField } from './compendium-value-field';

export class EntryForm implements Page, EntryView {
	private readonly session: EntrySession;
	private readonly frame: FormFrame;
	private name: FormField | null = null;
	private book: BookField | null = null;
	private about!: HTMLElement;
	private values: readonly ValueField[] = [];
	/** The fields of `values`, by the id of the kind's field. */
	private readonly fields = new Map<string, FormField>();
	private modifiersField: FormField | null = null;
	private modifierForm: ModifierForm | null = null;
	private leftover!: HTMLElement;
	/** Puts the name in its box on one line. */
	private oneLine: () => void = () => undefined;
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
		const { session } = this;
		if (session.writing) return;
		let wrong: FormField | null = null;
		for (const check of this.checks) {
			const found = check();
			wrong ??= found;
		}
		if (wrong !== null) {
			wrong.focus();
			return;
		}
		if (session.untouched && session.draft.id !== null && session.standing === null) {
			this.host.say('Nothing has changed, so there is nothing to save.');
			return;
		}
		await saveEntry(session, again);
	}

	/* --- Drawing ---------------------------------------------------------- */

	draw(): void {
		this.closeValues();
		this.frame.redraw(() => {
			const { into, session } = this;
			const { kind, draft } = session;
			this.fields.clear();
			this.checks = [];
			this.name = this.book = this.modifiersField = null;
			this.modifierForm = null;

			this.drawName(kind);
			if (draft.id === null) {
				this.book = drawBookField(session, into);
				this.checks.push(this.book.check);
			}
			this.about = into.createDiv('sheetsmith-compendium-editor-about');
			this.values = (kind?.fields ?? []).map((field) => {
				const value = drawValueField(session, into, field);
				this.fields.set(field.id, value.field);
				if (value.check !== undefined) this.checks.push(value.check);
				return value;
			});
			this.drawModifiers();
			this.leftover = into.createDiv('sheetsmith-compendium-editor-note');
			if (draft.id !== null) this.drawDelete();
			this.paint();
		});
	}

	private closeValues(): void {
		for (const { close } of this.values) close?.();
		this.values = [];
	}

	private drawName(kind: CompendiumKind | null): void {
		const { session } = this;
		const field = new FormField(this.into, 'Name', 'name');
		this.name = field;
		const { el, set } = drawTextBox(field.body, session.nameHeld, (name) => {
			field.fail(null);
			session.type({ name });
		});
		field.attach(el);
		this.checks.push(() => {
			const name = session.nameHeld;
			if (name.trim() === '') field.fail(`Give the ${kind === null ? 'entry' : nounInSentence(kind.name)} a name.`);
			else if (session.draft.typed.name !== undefined && holdsBreak(name.trim())) field.fail('Put the name on one line.');
			return field.failed ? field : null;
		});
		this.oneLine = () => {
			const name = nameOnOneLine(el.value);
			set(name);
			field.fail(null);
			session.type({ name });
			field.focus();
		};
	}

	private drawModifiers(): void {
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
			names: gameNames(system, draft.id === null ? null : `${draft.book.id}/${draft.id}`),
			modifiers: draft.typed.modifiers ?? untouchedModifiers(draft.base),
			onModifiers: (now) => session.type({ modifiers: now }),
			onRemoved: (said, before) =>
				offerPart(session, said, 'modifiers', 'The modifiers were', {
					...session.draft,
					typed: { ...session.draft.typed, modifiers: before },
				}),
		});
		this.checks.push(() => this.modifierForm?.check() ?? null);
		// What is said of all of them at once, under the last.
		const said = new FormField(section, 'Modifiers', 'modifiers');
		said.el.addClass('sheetsmith-compendium-editor-unlabeled');
		said.instead = () => this.modifierForm?.focus();
		this.modifiersField = said;
	}

	private drawDelete(): void {
		const foot = this.into.createDiv('sheetsmith-compendium-editor-delete');
		this.deleteFoot = foot;
		drawButton(foot, 'Delete', () => void deleteEntry(this.session), 'mod-warning');
		foot.createSpan();
	}

	/* --- What is said, repainted without touching a box -------------------- */

	paint(): void {
		const { session, presses } = this;
		this.paintState();
		this.frame.paintMessages(this.messages());
		this.paintDelete();
		if (this.name !== null) sayOfName(session, this.name, presses);
		this.book?.paint();
		paintAbout(session, this.about, this.frame.title, presses);
		sayOfFields(session, this.fields, presses);
		if (this.modifiersField !== null) sayOfModifiers(session, this.modifiersField, presses);
		paintLeftover(session, this.leftover);
	}

	paintState(): void {
		const { session } = this;
		const { draft, untouched, waits } = session;
		const name = nameOnOneLine(session.nameHeld);
		const fresh = draft.id === null;
		this.frame.paintHead({
			title: name === '' ? (fresh ? `New ${session.kindNoun}` : 'No name') : name,
			state: waits ?? (!untouched
				? 'Not saved, kept on this device'
				: fresh
					? 'Not saved yet'
					: `Saved in ${draft.file ?? draft.book.name}`),
			warns: waits !== null,
			lost: this.host.drafts.problemOf(draft.tag),
			discards: fresh || !untouched,
		});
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

	/** What waits above the form: a question, and why nothing can be saved. */
	private messages(): FormMessage[] {
		const { session } = this;
		const { question, standing } = session;
		const messages: FormMessage[] = [];
		if (question !== null) messages.push({ said: session.questionSaid(question), buttons: this.answersTo(question) });
		const refusal =
			session.refusal ??
			(standing === null || (session.untouched && session.draft.id !== null) ? standing : { ...standing, said: `Not saved. ${standing.said}` });
		if (refusal !== null) {
			messages.push({
				said: refusal.said,
				buttons: [
					...(refusal.then === 'mark' ? [[TEXT.thisBookIsMine, () => askMine(this.host, session.now.opened, session.draft.book)] as const] : []),
					...(refusal.then === 'again' ? [['Try again', () => void this.save()] as const] : []),
				],
			});
		}
		return messages;
	}

	private answersTo(question: NonNullable<EntrySession['question']>): FormMessage['buttons'] {
		const { session } = this;
		switch (question.ask) {
			case 'changed':
				return [
					['Save my changes', () => {
						session.typedOver(question.now);
						if (!session.untouched) void this.save();
					}],
					['Discard my changes', () => discardOnto(session, question.now)],
				];
			case 'delete':
				return [
					['Delete it anyway', () => {
						session.draft = { ...session.draft, base: question.now };
						void deleteEntry(session);
					}],
					['Keep it', () => {
						session.question = null;
						session.settle(false);
						this.draw();
					}],
				];
			case 'gone':
				return [
					['Save it again', () => void this.save(true)],
					['Discard', () => discardTyped(session)],
				];
		}
	}

	/* --- What the buttons beside a line do ---------------------------------- */

	private readonly presses: NotePresses = {
		oneLine: () => this.oneLine(),
		stopReplacing: (tie) => {
			const { session } = this;
			const before = session.draft;
			session.type({ stopReplacing: true });
			offerPart(session, `It no longer replaces ${tie}.`, 'replaces', 'What it replaces was', before);
		},
		useField: (field, value, book) => {
			const { session } = this;
			const before = session.draft;
			session.typeField(field.id, value === undefined ? emptyValue(field.type) : typedFrom(field.type, value));
			this.draw();
			offerPart(session, `${field.name} is now that of ${book}.`, field, `${field.name} was`, before);
		},
		useModifiers: (theirs, book) => {
			const { session } = this;
			const before = session.draft;
			const had = this.modifiersField?.el.contains(this.into.ownerDocument.activeElement) === true;
			session.type({ modifiers: theirs.map((was) => ({ was })) });
			this.draw();
			// Those there before are gone, and there may be none.
			if (had) this.modifierForm?.focus();
			offerPart(session, `The modifiers are now those of ${book}.`, 'modifiers', 'The modifiers were', before);
		},
	};
}
