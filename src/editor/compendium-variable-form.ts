/*
 * One variable of a game: its name, its spelling in formulas, the other names for it
 * and its heading (`docs/features/compendium-variables.md`, **A variable's page**).
 *
 * It draws and it answers presses. What is held of the variable is
 * `compendium-variable-session.ts`'s, and what is said of who uses it
 * `compendium-variable-said.ts`'s.
 *
 * **The spelling is a box only while no entry uses it**, since no entry is written with
 * a variable. **One that is locked is the same page as text**, and with nothing typed
 * there is nothing on it to save.
 */

import type { VariableDraft } from '../compendium-drafts';
import { spellingTaken } from '../compendium-variable-writer';
import { TEXT } from '../en';
import { nameOnOneLine } from '../parse/compendium';
import { heldVariable, VariablePart } from '../parse/compendium-typed-variable';
import { sameButCapitals } from '../parse/compendium-variable-uses';
import { BookField, savesTo } from './compendium-book-field';
import { messagesOf, paintHead, pressSave, unlessTyped } from './compendium-form-answers';
import { FormField } from './compendium-form-field';
import { FormFrame } from './compendium-form-frame';
import { deleteDraft, discardTyped } from './compendium-form-requests';
import type { FormView } from './compendium-form-session';
import { drawNameBox } from './compendium-name-box';
import { suggestNames } from './compendium-name-suggest';
import { askGameMine, askMine, drawDelete, Page, PageHost, Shown } from './compendium-page';
import { drawReadOnly } from './compendium-read-only';
import { drawListBox, drawTextBox, holdsBreak } from './compendium-text-field';
import { drawAddPlace } from './compendium-variable-place';
import { headingsOf } from './compendium-variables-page';
import { alsoListedSaid, deletingSaid, entriesUsing, inUseSaid, sharedSaid, unknownSaid, unsavedUseSaid, usedBySaid } from './compendium-variable-said';
import { VariableSession, VariableStanding } from './compendium-variable-session';

const NAME = 'Name';
const HEADING = 'Heading';

export class VariableForm implements Page, FormView {
	private readonly session: VariableSession;
	private readonly frame: FormFrame;
	private name: FormField | null = null;
	private spelling: { field: FormField; set: (value: string) => void } | null = null;
	private also: FormField | null = null;
	private heading: FormField | null = null;
	private home: BookField | null = null;
	/** Whether the menu of its places was opened. */
	private choosing = false;
	private foot: HTMLElement | null = null;
	private checks: (() => FormField | null)[] = [];

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		draft: VariableDraft,
		now: VariableStanding,
	) {
		this.frame = new FormFrame(host, into, { discard: () => discardTyped(this.session), save: () => void this.saveIt() });
		this.session = new VariableSession(host, this, draft, now);
		this.draw();
	}

	get shown(): Shown {
		return this.session.shown;
	}

	get tag(): string {
		return this.session.draft.tag;
	}

	get held(): VariableDraft {
		return this.session.draft;
	}

	/** Only where there is something to save, or could be. */
	get save(): (() => Promise<void>) | undefined {
		return this.session.locked ? undefined : () => this.saveIt();
	}

	focus(): void {
		this.frame.title.focus();
	}

	destroy(): void {
		this.session.close();
	}

	refresh(now: VariableStanding): void {
		this.session.refresh(now);
	}

	private saveIt(again = false): Promise<void> {
		return pressSave(this.session, this.checks, again);
	}

	/* --- Drawing ---------------------------------------------------------- */

	draw(): void {
		this.frame.redraw(() => {
			const { session, into } = this;
			this.checks = [];
			this.name = this.spelling = this.also = this.heading = this.home = this.foot = null;
			if (session.locked) this.drawLocked();
			else {
				this.drawName();
				if (session.spellingStays) this.drawSpellingText();
				else this.drawSpelling();
				this.drawAlso();
				this.drawHeading();
				this.drawHome();
				if (session.draft.id !== null) {
					const foot = into.createDiv('sheetsmith-compendium-editor-delete');
					this.foot = foot;
					drawDelete(foot, () => void deleteDraft(session)).dataset.key = 'delete';
				}
			}
			this.paint();
		});
	}

	/** A label over text that no box holds. */
	private drawFixed(label: string, text: string, under: readonly string[] = []): void {
		const line = this.into.createDiv('sheetsmith-compendium-editor-fixed');
		line.createDiv({ cls: 'sheetsmith-compendium-editor-fixed-label', text: label });
		// A spelling is in the font of formulas, here and wherever these pages show one.
		if (label === TEXT.inFormulas) line.createEl('code', { cls: 'sheetsmith-compendium-editor-spelling', text });
		else line.createDiv({ text });
		for (const said of under) line.createDiv({ cls: 'sheetsmith-compendium-editor-fixed-from', text: said });
	}

	private drawLocked(): void {
		const { session, into, host } = this;
		const { system, draft: { book, id, base } } = session;
		const { opened } = session.now;
		const back = (): void => (into.querySelector<HTMLElement>('[data-key="allow"]') ?? this.frame.title).focus();
		drawReadOnly(into, `This variable comes from ${book?.name ?? system.name} and cannot be changed here.`, [
			{ words: TEXT.allowEditing, key: 'allow', press: () => (book === null ? askGameMine(host, opened, back) : askMine(host, opened, book, back)) },
		]);
		const { also, heading } = heldVariable(base);
		this.drawFixed(TEXT.inFormulas, id ?? '', this.listedToo());
		if (also.length > 0) this.drawFixed(TEXT.alsoCalled, also.join(', '));
		if (heading !== '') this.drawFixed(HEADING, heading);
		this.drawFixed('Used by', usedBySaid(entriesUsing(system, id ?? '').length));
	}

	private listedToo(): readonly string[] {
		const { own, system } = this.session;
		const said = own === null ? null : alsoListedSaid(system, own);
		return said === null ? [] : [said];
	}

	private drawName(): void {
		const { session } = this;
		const { field, check } = drawNameBox(this.into, {
			label: NAME,
			name: () => session.parts.name,
			typed: () => session.draft.typed.name !== undefined,
			needed: () => session.draft.id === null,
			none: TEXT.nameTheVariable,
			onName: (name) => {
				session.type({ name });
				// A new one is spelled as it is named until its spelling is typed.
				if (session.draft.typed.id !== undefined || session.draft.id !== null) return;
				this.spelling?.set(session.parts.id);
				this.spelling?.field.fail(null);
			},
		});
		this.name = field;
		this.checks.push(check);
	}

	private drawSpellingText(): void {
		const { system, draft: { id } } = this.session;
		this.drawFixed(TEXT.inFormulas, id ?? '', [inUseSaid(entriesUsing(system, id ?? '')), ...this.listedToo()]);
	}

	private drawSpelling(): void {
		const { session, into } = this;
		const field = new FormField(into, TEXT.inFormulas, 'id');
		const { el, set } = drawTextBox(field.body, session.parts.id, (id) => {
			field.fail(null);
			session.type({ id });
		});
		// On what holds the box, so that the copy behind it breaks its lines alike.
		el.parentElement?.addClass('sheetsmith-compendium-editor-spelling');
		el.setAttribute('spellcheck', 'false');
		el.setAttribute('autocapitalize', 'off');
		field.attach(el);
		const check = (): FormField | null => {
			const { draft: { id }, parts, system } = session;
			const now = parts.id.trim();
			const said = now === id ? null : spellingTaken(system, now);
			field.fail(said);
			return said === null ? null : field;
		};
		el.addEventListener('blur', () => {
			// One nobody typed in, of a variable with no name, is only unfinished until Save.
			if (session.draft.typed.id !== undefined || session.parts.id !== '') check();
		});
		this.spelling = { field, set };
		this.checks.push(check);
	}

	private drawAlso(): void {
		const { session, into } = this;
		const field = new FormField(into, TEXT.alsoCalled, 'also');
		const { el } = drawListBox(field.body, session.parts.also, TEXT.alsoCalled, (also) => session.type({ also }));
		field.attach(el);
		this.also = field;
	}

	private drawHeading(): void {
		const { session, into, host } = this;
		const field = new FormField(into, HEADING, 'heading');
		const { el } = drawTextBox(field.body, session.parts.heading, (heading) => session.type({ heading }));
		field.attach(el);
		suggestNames(host.app, el, () => headingsOf(session.system));
		this.heading = field;
	}

	/** Where it is saved. A saved one says that in its head until something is typed, and stays where it is. */
	private drawHome(): void {
		const { session, into, host } = this;
		const { opened } = session.now;
		const { draft } = session;
		if (draft.id !== null) {
			const el = into.createDiv('sheetsmith-compendium-editor-saves-to');
			const line = el.createDiv('sheetsmith-compendium-editor-saves-to-line');
			this.home = {
				check: () => null,
				paint: () => {
					el.hidden = session.untouched;
					line.setText(el.hidden ? '' : savesTo(opened.system.name, { book: draft.book, isNew: false, file: session.file }));
				},
			};
			return;
		}
		this.home = drawAddPlace(
			{
				host,
				opened,
				place: () => ({ book: session.draft.book, ...(session.draft.newBook === true ? { newBook: true } : {}) }),
				open: this.choosing,
				opens: () => (this.choosing = true),
				asked: () => session.asksPlace,
				choose: (place, typed) => {
					if (typed) {
						session.goInto(place);
						this.paint();
						return;
					}
					session.goTo(place);
					session.settle(false);
					this.draw();
				},
			},
			into,
		);
		this.checks.push(this.home.check);
	}

	/* --- What is said ------------------------------------------------------ */

	paint(): void {
		const { session, host, frame } = this;
		const { system, question, draft: { id, book }, parts, own } = session;
		const { opened } = session.now;
		this.paintState();
		frame.paintMessages(
			// Said by the block under it while nothing is typed.
			session.locked && session.refusal === null ? [] : messagesOf(session, {
				save: (again) => void this.saveIt(again),
				mark: [TEXT.allowEditing, () => (book === null ? askGameMine(host, opened) : askMine(host, opened, book))],
				remove: () => void deleteDraft(session),
			}),
		);
		if (session.locked) return;
		this.home?.paint();
		const words = [parts.name.trim(), ...parts.also.map((one) => one.trim())];
		this.name?.say('hint', sharedSaid(system, id, words.slice(0, 1)));
		this.also?.say('hint', ['One a line. Modifiers can be written by any of these names.', sharedSaid(system, id, words.slice(1)) ?? []].flat().join(' '));
		this.heading?.say('hint', 'Variables with the same heading are listed together.');
		this.heading?.say('break', holdsBreak(parts.heading.trim()) ? `A heading is one line. It is read as "${nameOnOneLine(parts.heading)}".` : null);
		this.paintNow('name', this.name);
		this.paintNow('also', this.also);
		this.paintNow('heading', this.heading);
		if (this.spelling !== null) this.paintSpelling(this.spelling.field);
		if (this.foot === null || own === null) return;
		// Gone from its file, so there is nothing left to delete.
		this.foot.toggleAttribute('hidden', question?.ask === 'gone');
		this.foot.querySelector('span')?.setText(deletingSaid(system, own));
	}

	private paintSpelling(field: FormField): void {
		const { session, host } = this;
		const { system, draft: { id, typed }, parts } = session;
		const now = parts.id.trim();
		const using = id === null ? [] : entriesUsing(system, id);
		field.say('cost', id !== null && typed.id !== undefined ? `A layout that matches ${id} keeps that line under Names. It does no harm.` : null);
		const other = now === id || now === '' ? null : sameButCapitals(now, system.variables.map((one) => one.id).filter((one) => one !== id));
		const said = [
			...(other === null || system.variables.some((one) => one.id === now) ? [] : [`${other} is listed too. Formulas tell capitals apart, so these are two.`]),
			...(id === null ? [] : using.length > 0 ? [inUseSaid(using)] : [...this.listedToo(), ...unknownSaid(system, id), unsavedUseSaid(system, host.drafts.of(system.id), id) ?? []].flat()),
		];
		field.say('hint', said.length === 0 ? null : said.join(' '));
	}

	/** What the file says of a part now, where it changed under what is typed. */
	private paintNow(part: VariablePart, field: FormField | null): void {
		const { question, draft: { typed } } = this.session;
		if (question?.ask !== 'changed' || !question.differs.includes(part)) {
			field?.say('now', null);
			return;
		}
		const { [part]: now } = heldVariable(question.now);
		const said = typeof now === 'string' ? now : now.join(', ');
		field?.say('now', unlessTyped({ text: `The file now says ${said === '' ? 'nothing' : said}` }, typed[part]));
	}

	paintState(): void {
		const { session, frame } = this;
		paintHead(session, frame);
		frame.showSaving(!session.locked);
	}

	answer(): void {
		this.paint();
		this.frame.showAnswer();
	}
}
