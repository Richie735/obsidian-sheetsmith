/*
 * One kind of a game, drawn as a form: its name, its fields, and where they are
 * saved (`docs/features/compendium-entry-editor.md`, **Whose `system.json` it
 * is**, **Q2**, `docs/features/compendium-editor-layout.md`, **A kind's page**).
 *
 * It draws and it answers presses. What is held of the kind, and which file's part
 * of it that is, is `compendium-kind-session.ts`'s.
 *
 * **Every field of the kind is here, whoever declares it.** Those of the chosen
 * file are boxes. All of any other file are one box to read, which says once where
 * they come from, so that one Save writes one file.
 */

import { KindDraft, newTag } from '../compendium-drafts';
import { KindHome, sameHome } from '../compendium-kind-home';
import { FIELD_TYPE_LABELS, TEXT } from '../en';
import { KIND_FIELD_TYPES, nameOnOneLine, placesOf, tieKey } from '../parse/compendium';
import { nameKey, sameName } from '../parse/compendium-file';
import { series } from '../parse/spelled';
import type { BookName } from '../parse/compendium-edit';
import { AddedField, declares, FieldParts, heldFields, HeldField, undeclaredFields } from '../parse/compendium-typed-kind';
import { KindField, KindFieldType } from '../types';
import { drawEntryCheck } from '../ui/entry-check';
import { copyableName } from './copyable-name';
import { BookField, bookKey, BookMenu, drawBookField, savesTo } from './compendium-book-field';
import { messagesOf, paintHead, pressSave, unlessTyped } from './compendium-form-answers';
import { FormField } from './compendium-form-field';
import { FormFrame } from './compendium-form-frame';
import { deleteDraft, discardTyped } from './compendium-form-requests';
import { deletingCost, removalCost, retypeCost, TYPE_SAID, typeSaid } from './compendium-kind-costs';
import { KindSession, KindStanding, KindView } from './compendium-kind-session';
import { drawMenu } from './compendium-modifier-form';
import { drawKindNext } from './compendium-kind-next';
import { drawNameBox } from './compendium-name-box';
import { askGameMine, askMine, drawButton, drawDelete, GamePart, KindPart, Page, PageHost, Shown } from './compendium-page';
import { drawReadOnly } from './compendium-read-only';

/** One field as the form has it: held by the chosen file, being added, or another file's. */
type Row =
	| { own: 'held'; field: HeldField; key: string }
	| { own: 'added'; field: AddedField; key: string }
	| { own: 'other'; field: KindField; from: string };

let drawn = 0;

/** What is not to be changed here, and where what is added goes instead. */
const cannotChange = (what: string, instead: string): string => `${what} cannot be changed here. What you add is saved in ${instead}.`;

export class KindForm implements Page, KindView {
	private readonly session: KindSession;
	private readonly frame: FormFrame;
	private name: FormField | null = null;
	private home: BookField | null = null;
	/** Whether the menu of its places was opened. */
	private choosing = false;
	/** That some of it cannot be changed here, where that is so. */
	private readOnly: HTMLElement | null = null;
	/** The fields that go once this is saved, by name. */
	private going!: HTMLElement;
	private about!: HTMLElement;
	private fields!: HTMLElement;
	private leftover!: HTMLElement;
	private foot: HTMLElement | null = null;
	private checks: (() => FormField | null)[] = [];
	/** What each row says as things stand, repainted without touching a box. */
	private rows: (() => void)[] = [];
	/** The tag each field had while it was being added, by the id it got, so its boxes are found again. */
	private readonly tags = new Map<string, string>();

	constructor(
		private readonly host: PageHost,
		private readonly into: HTMLElement,
		draft: KindDraft,
		now: KindStanding,
	) {
		this.frame = new FormFrame(host, into, { discard: () => discardTyped(this.session), save: () => void this.save() });
		this.session = new KindSession(host, this, draft, now);
		this.draw();
	}

	get shown(): Shown {
		return this.session.shown;
	}

	get tag(): string {
		return this.session.draft.tag;
	}

	get held(): KindDraft {
		return this.session.draft;
	}

	focus(at?: GamePart | KindPart): void {
		if (at !== 'new-field') {
			this.frame.title.focus();
			return;
		}
		// One that waits from before is gone on with.
		const added = this.session.draft.typed.added ?? [];
		const waits = added.find(({ name }) => nameOnOneLine(name) === '') ?? added[0];
		if (waits === undefined) this.addNew();
		else this.focusField(waits.tag);
	}

	destroy(): void {
		this.session.close();
	}

	refresh(now: KindStanding): void {
		this.session.refresh(now);
	}

	named(ids: ReadonlyMap<string, string>): void {
		for (const [tag, id] of ids) this.tags.set(id, tag);
	}

	save(again = false): Promise<void> {
		return pressSave(this.session, this.checks, again);
	}

	/* --- Drawing ---------------------------------------------------------- */

	draw(): void {
		this.frame.redraw(() => {
			const { into, session } = this;
			this.checks = [];
			this.rows = [];
			this.name = this.home = this.foot = this.readOnly = null;
			this.drawReadOnly();
			this.going = into.createDiv('sheetsmith-compendium-editor-going');
			this.drawName();
			this.about = into.createDiv('sheetsmith-compendium-editor-about');
			const { kind, system, draft } = session;
			const next = (): void => {
				if (draft.id !== null && kind !== null) drawKindNext(into, this.host, system, kind);
			};
			// A saved kind with no fields is to get one first, so what comes after that is under them.
			const bare = kind?.fields.length === 0;
			if (!bare) next();
			const section = into.createDiv('sheetsmith-compendium-editor-section');
			section.createEl('h4', { text: 'Fields' });
			section.createEl('p', { cls: 'sheetsmith-compendium-editor-note', text: 'The table has room for up to five columns. The rest are under the name.' });
			this.fields = section.createDiv();
			const rows = this.rowsNow();
			this.drawOthers(rows);
			for (const row of rows) {
				if (row.own === 'other') continue;
				if (row.own === 'held' && draft.typed.fields?.[row.field.id]?.removed === true) this.drawRemoved(row.field, row.key);
				else this.drawField(row);
			}
			if (rows.length === 0) {
				this.fields.createEl('p', { cls: 'sheetsmith-compendium-editor-note', text: 'No fields yet. An entry of this kind has only a name.' });
			}
			const add = drawButton(section, TEXT.addField, () => this.addNew());
			add.dataset.key = 'add-field';
			this.drawUndeclared(section);
			if (bare) next();
			this.leftover = into.createDiv('sheetsmith-compendium-editor-note');
			this.drawHome();
			if (declares(draft.base)) this.drawDelete();
			this.paint();
		});
	}

	/** The files a kind has parts in that are not to be changed, by what each is called. */
	private lockedIn(): readonly { name: string; book: BookName | null }[] {
		const { system, homes, draft, file } = this.session;
		if (draft.id === null) return [];
		const locked = placesOf(system, draft.id).filter((one) => one.file !== file && !homes.some((home) => home.file === one.file));
		return [...new Map(locked.map(({ book }) => {
			const named = book === null ? null : (system.books.find(({ id }) => tieKey(id) === tieKey(book)) ?? { id: book, name: book });
			return [book, { name: named?.name ?? system.name, book: named }] as const;
		})).values()];
	}

	/** Where the kind's fields that cannot be changed here come from, once for all of them. One with none says at its end why it stays out of the game. */
	private drawReadOnly(): void {
		const { session, host } = this;
		const { opened } = session.now;
		const { system } = opened;
		const locked = this.lockedIn();
		const [only] = locked;
		if (only === undefined) return;
		const mine = host.own.hasGame(system.id);
		const { book } = only;
		// With the game open to change, what is left is of somebody else's books.
		const press = mine && book !== null ? () => askMine(host, opened, book, () => this.focusAllow()) : () => askGameMine(host, opened, () => this.focusAllow());
		this.readOnly = drawReadOnly(
			this.into,
			cannotChange(`Fields from ${series(locked.map(({ name }) => name))}`, mine ? system.file : 'a book of yours'),
			[{ words: TEXT.allowEditing, key: 'allow', press }],
			// Entries can be added to it all the same.
			TEXT.fieldsReadOnly,
		);
	}

	/** The button the question was asked from, or the title where the answer took it away. */
	private focusAllow(): void {
		(this.readOnly?.querySelector<HTMLElement>('[data-key="allow"]') ?? this.frame.title).focus();
	}

	private drawName(): void {
		const { session } = this;
		const from = this.nameFrom();
		if (from !== null) {
			const line = this.into.createDiv('sheetsmith-compendium-editor-fixed');
			line.createDiv({ cls: 'sheetsmith-compendium-editor-fixed-label', text: 'Name' });
			line.createDiv({ text: session.nameHeld });
			if (this.isHome(from)) line.createDiv({ cls: 'sheetsmith-compendium-editor-fixed-from', text: `From ${from}. To change it, choose that file at the end of this page.` });
			return;
		}
		const { field, check } = drawNameBox(this.into, {
			name: () => session.nameHeld,
			typed: () => session.draft.typed.name !== undefined,
			needed: () => session.draft.id === null,
			none: 'Give the kind a name.',
			onName: (name) => session.type({ name }),
		});
		this.name = field;
		this.checks.push(check);
	}

	/** The file that names the kind, where that is another than the chosen one. */
	private nameFrom(): string | null {
		const { draft, system, file } = this.session;
		if (draft.id === null) return null;
		const naming = placesOf(system, draft.id).find(({ name }) => name !== '');
		return naming === undefined || naming.file === file ? null : naming.file;
	}

	/**
	 * Where it is saved, with the menu behind **Change**, or the one place there is.
	 * **A saved kind says that in its head** until something is typed, so it is here
	 * from then on, while something new is to go somewhere, while there is another file
	 * to choose, and where its own is gone.
	 */
	private drawHome(): void {
		this.drawPlace();
		const { session, host, into } = this;
		const { opened } = session.now;
		const { system } = opened;
		if (host.own.hasGame(system.id) || this.lockedIn().length > 0) return;
		// Why one that is all the user's does not go into the game, where it says where it goes: beside the way to have it go there.
		const line = into.createDiv('sheetsmith-compendium-editor-saves-to-line sheetsmith-compendium-editor-saves-to-game');
		line.createSpan({ text: cannotChange(system.name, 'a book of yours') });
		drawButton(line, TEXT.allowEditing, () => askGameMine(host, opened, () => this.focusAllow())).dataset.key = 'allow';
		this.readOnly = line;
	}

	private drawPlace(): void {
		const { session, into, host } = this;
		const { draft, homes, now: { opened } } = session;
		const { system } = opened;
		const held: KindHome = { book: draft.book, file: draft.file };
		const adds = draft.id === null || session.question?.ask === 'gone' || !declares(draft.base) || (draft.typed.added ?? []).length > 0;
		const [only] = homes;
		const goesTo = (): ReturnType<BookMenu['goesTo']> => ({ book: session.draft.book, isNew: session.draft.newBook === true, file: session.file });
		const typedOnly = !adds && homes.length < 2;
		if (typedOnly || (host.own.hasGame(system.id) && homes.length === 1 && only !== undefined && sameHome(only, held))) {
			const el = into.createDiv('sheetsmith-compendium-editor-saves-to');
			const line = el.createDiv('sheetsmith-compendium-editor-saves-to-line');
			this.home = {
				check: () => null,
				paint: () => {
					el.hidden = typedOnly && session.untouched;
					line.setText(el.hidden ? '' : savesTo(system.name, goesTo()));
				},
			};
			return;
		}
		const making = draft.newBook === true && draft.book !== null;
		// One that lost its mark is still where this would go, and says so.
		const all = making || homes.some((home) => sameHome(home, held)) ? homes : [...homes, held];
		const several = (book: KindHome['book']): boolean =>
			book !== null && all.filter((one) => one.book !== null && bookKey(one.book) === bookKey(book)).length > 1;
		// A `/` is in no id, so no book's place has the game's key, or another book's.
		const keyOf = ({ book, file }: KindHome): string => (book === null ? '/' : `${bookKey(book)}${several(book) ? `/${nameKey(file ?? '')}` : ''}`);
		this.home = drawBookField(
			{
				host,
				opened,
				open: this.choosing,
				opens: () => (this.choosing = true),
				asked: () => session.asksPlace,
				places: all.map((home) => ({
					key: keyOf(home),
					book: home.book,
					...(home.book === null ? { text: system.file } : {}),
					...(several(home.book) && home.file !== null ? { file: home.file } : {}),
				})),
				// In a game that is the user's a kind goes into its own file, or into a book that has part of it.
				makes: !host.own.hasGame(system.id),
				marks: (book) => !host.own.hasGame(system.id) || (draft.id !== null && placesOf(system, draft.id).some((one) => one.book !== null && tieKey(one.book) === bookKey(book))),
				chosen: making ? { making: draft.book?.name ?? '' } : { key: keyOf(held) },
				fixed: () => (session.changesHeld ? `You changed what ${session.file} already holds. Save or discard that first.` : null),
				goesTo,
				choose: (key) => {
					const home = all.find((one) => keyOf(one) === key);
					if (home !== undefined) session.move(home);
					session.settle(false);
					this.draw();
				},
				make: (book, typed) => {
					if (typed) {
						session.goInto({ newBook: true, book });
						this.paint();
						return;
					}
					session.move({ newBook: true, book, file: null });
					session.settle(false);
					this.draw();
				},
				marked: (book) => {
					if (session.closed) return;
					const declares = placesOf(session.system, session.draft.id ?? '').find((one) => one.book !== null && tieKey(one.book) === bookKey(book));
					session.move({ book, file: declares?.file ?? null });
					session.settle(false);
					this.draw();
				},
			},
			into,
		);
		this.checks.push(this.home.check);
	}

	/** Whether a file is one the kind can be changed in. */
	private isHome(file: string): boolean {
		return this.session.homes.some((home) => home.file === file);
	}

	/** The kind's fields in the order an entry has them, then what only the chosen file has, then those being added. */
	private rowsNow(): readonly Row[] {
		const { session } = this;
		const { draft, kind, system, file } = session;
		const held = heldFields(draft.base);
		const places = draft.id === null ? [] : placesOf(system, draft.id);
		const rows: Row[] = [];
		const seen = new Set<string>();
		for (const field of kind?.fields ?? []) {
			const from = places.find(({ fields }) => fields.some(({ id }) => id === field.id))?.file ?? system.file;
			if (from !== file) {
				rows.push({ own: 'other', field, from });
				continue;
			}
			const mine = held.find(({ id }) => id === field.id);
			// One the file came to have is said of the question, and has no box until that is answered.
			if (mine === undefined) continue;
			seen.add(field.id);
			rows.push({ own: 'held', field: mine, key: this.tags.get(field.id) ?? field.id });
		}
		for (const field of held) if (!seen.has(field.id)) rows.push({ own: 'held', field, key: this.tags.get(field.id) ?? field.id });
		for (const field of draft.typed.added ?? []) rows.push({ own: 'added', field, key: field.tag });
		return rows;
	}

	/** The file whose field of this id is used instead of the chosen file's, or null. */
	private usedInstead(id: string): { file: string; type: KindFieldType } | null {
		const { draft, system } = this.session;
		if (draft.id === null) return null;
		const first = placesOf(system, draft.id).find(({ fields }) => fields.some((field) => field.id === id));
		const field = first?.fields.find((one) => one.id === id);
		return first === undefined || field === undefined || sameName(first.file, draft.file) ? null : { file: first.file, type: field.type };
	}

	/** A box for each file whose fields cannot be changed now: where they come from, and a line for each. */
	private drawOthers(rows: readonly Row[]): void {
		const { system } = this.session;
		const byFile = new Map<string, KindField[]>();
		for (const row of rows) if (row.own === 'other') byFile.set(row.from, [...(byFile.get(row.from) ?? []), row.field]);
		for (const [file, fields] of byFile) {
			const book = system.declared.find((one) => one.file === file)?.book ?? null;
			const from = this.isHome(file) ? file : book === null ? system.name : (system.books.find(({ id }) => tieKey(id) === tieKey(book))?.name ?? book);
			const box = this.fields.createDiv({ cls: 'sheetsmith-compendium-editor-kind-field', attr: { role: 'group', 'aria-label': `Fields from ${from}` } });
			box.createDiv({
				cls: 'sheetsmith-compendium-editor-row-detail',
				text: this.isHome(file) ? `From ${from}. To change these, choose that file at the end of this page.` : `From ${from}`,
			});
			const list = box.createEl('ul', 'sheetsmith-compendium-editor-fixed-fields');
			for (const { name, type, filter } of fields) {
				list.createEl('li', { text: [name, FIELD_TYPE_LABELS[type], ...(filter ? ['Column and filter'] : [])].join(' · ') });
			}
		}
	}

	private drawRemoved(field: HeldField, key: string): void {
		const { session } = this;
		const row = this.fields.createDiv({
			cls: 'sheetsmith-compendium-editor-kind-field',
			attr: { role: 'group', 'aria-label': `${field.name}, removed`, 'data-field': `kind-${key}-name` },
		});
		row.createDiv({ cls: 'sheetsmith-compendium-editor-row-name', text: `${field.name} is removed once this is saved.` });
		const cost = row.createDiv({ cls: 'sheetsmith-compendium-editor-costs', attr: { id: `sheetsmith-compendium-cost-${++drawn}` } });
		const foot = row.createDiv('sheetsmith-compendium-editor-buttons');
		const keep = drawButton(foot, 'Keep it', () => {
			session.typeField(field.id, { removed: false });
			this.draw();
			this.focusField(key);
		});
		keep.setAttribute('aria-label', `Keep it, ${field.name}`);
		keep.setAttribute('aria-describedby', cost.id);
		this.rows.push(() => {
			const { draft, system } = session;
			cost.setText(draft.id === null ? '' : removalCost(system, draft.id, draft.file ?? '', field));
		});
	}

	private drawField(row: Exclude<Row, { own: 'other' }>): void {
		const { session } = this;
		const { key, field } = row;
		const el = this.fields.createDiv({ cls: 'sheetsmith-compendium-editor-kind-field', attr: { role: 'group' } });
		const parts = el.createDiv('sheetsmith-compendium-editor-parts');
		const now = (): FieldParts =>
			row.own === 'added'
				? (session.draft.typed.added?.find(({ tag }) => tag === row.field.tag) ?? row.field)
				: { name: field.name, type: field.type, filter: field.filter, ...session.draft.typed.fields?.[row.field.id] };
		const type = (part: Partial<FieldParts>): void => {
			if (row.own === 'added') session.typeAdded(row.field.tag, part);
			else session.typeField(row.field.id, part);
		};

		const { field: name, check } = drawNameBox(parts, {
			label: 'Field name',
			key: `kind-${key}-name`,
			name: () => now().name,
			typed: () => row.own === 'added' || session.draft.typed.fields?.[row.field.id]?.name !== undefined,
			none: 'Give the field a name, or remove it.',
			onName: (typed) => type({ name: typed }),
		});
		this.checks.push(check);
		if (row.own === 'held') copyableName(name.under('sheetsmith-compendium-editor-about').createDiv({ text: 'In files and layouts, ' }), row.field.id);
		else if (row.field.id !== undefined) name.under('sheetsmith-compendium-editor-about').createDiv({ text: `Takes the values entries hold in ${row.field.id}.` });

		const holds = new FormField(parts, 'Holds', `kind-${key}-type`);
		drawMenu(holds, KIND_FIELD_TYPES.map((one) => [one, FIELD_TYPE_LABELS[one]] as const), now().type, (chosen) => type({ type: chosen as KindFieldType }));

		const foot = el.createDiv('sheetsmith-compendium-editor-modifier-foot');
		const { el: label, box: filter } = drawEntryCheck(foot, 'sheetsmith-compendium-editor-switch');
		filter.checked = now().filter;
		filter.dataset.key = `filter ${key}`;
		label.createSpan({ text: TEXT.columnAndFilter });
		filter.addEventListener('change', () => type({ filter: filter.checked }));
		const remove = drawButton(foot, 'Remove', () => this.remove(row));
		remove.addClass('sheetsmith-compendium-editor-end');

		this.rows.push(() => {
			const { name: shown, type: typed } = now();
			const called = nameOnOneLine(shown);
			el.setAttribute('aria-label', called === '' ? 'New field' : called);
			remove.setAttribute('aria-label', `Remove ${called === '' ? 'the new field' : called}`);
			this.sayOfField(row, called, typed, name, holds);
		});
	}

	/** What a change to one field costs, what another file has of it, and what its own file came to say. */
	private sayOfField(row: Exclude<Row, { own: 'other' }>, called: string, type: KindFieldType, name: FormField, holds: FormField): void {
		const { draft, system, question } = this.session;
		const twin = this.rowsNow().some(
			(other) =>
				(other.own === 'other' || other.key !== row.key) &&
				called !== '' &&
				nameOnOneLine(this.nameOf(other)).toLowerCase() === called.toLowerCase(),
		);
		name.say('hint', twin ? `This kind already has a field called ${called}.` : null);
		if (row.own === 'added') {
			holds.say('cost', row.field.id === undefined || draft.id === null ? null : retypeCost(system, draft.id, { id: row.field.id, name: called }, type));
			return;
		}
		const { field } = row;
		const instead = this.usedInstead(field.id);
		if (instead !== null) name.say('hint', `${instead.file} has it too, as ${TYPE_SAID[instead.type]}, and that one is used. Remove yours.`);
		const cost = instead !== null || type === field.type || draft.id === null ? null : retypeCost(system, draft.id, field, type);
		holds.say('cost', cost);
		if (question?.ask !== 'changed' || !question.differs.fields.includes(field.id)) {
			name.say('now', null);
			return;
		}
		const inFile = heldFields(question.now).find(({ id }) => id === field.id);
		const typed = draft.typed.fields?.[field.id];
		name.say('now', inFile === undefined ? 'The file no longer has this field.' : unlessTyped({ text: `The file now says ${partsSaid(inFile)}` }, typed));
	}

	private nameOf(row: Row): string {
		const { typed } = this.session.draft;
		return row.own === 'held' ? (typed.fields?.[row.field.id]?.name ?? row.field.name) : row.field.name;
	}

	/** Fields the entries hold and no file declares, each a press from being one again. */
	private drawUndeclared(into: HTMLElement): void {
		const { draft, system } = this.session;
		const taken = new Set((draft.typed.added ?? []).map(({ id }) => id));
		const found = draft.id === null ? [] : undeclaredFields(system, draft.id).filter(({ id }) => !taken.has(id));
		if (found.length === 0) return;
		into.createEl('h4', { text: 'Use a field already in the entries' });
		const list = into.createEl('ul', 'sheetsmith-compendium-editor-books');
		for (const { id, count, type } of found) {
			const row = list.createEl('li');
			const text = row.createDiv('sheetsmith-compendium-editor-row-text');
			text.createDiv({ cls: 'sheetsmith-compendium-editor-row-name', text: id });
			text.createDiv({ cls: 'sheetsmith-compendium-editor-row-detail', text: `${FIELD_TYPE_LABELS[type]}, in ${count === 1 ? '1 entry' : `${count} entries`}` });
			const words = id.replace(/[-_]+/g, ' ').trim();
			const use = drawButton(row, 'Use it', () => this.add({ id, name: `${words.charAt(0).toUpperCase()}${words.slice(1)}`, type, filter: false }));
			use.setAttribute('aria-label', `Use it, ${id}`);
		}
	}

	private drawDelete(): void {
		const foot = this.into.createDiv('sheetsmith-compendium-editor-delete');
		this.foot = foot;
		drawDelete(foot, () => void deleteDraft(this.session)).dataset.key = 'delete';
	}

	/* --- What the buttons do ------------------------------------------------- */

	private addNew(): void {
		this.add({ name: '', type: 'text', filter: false });
	}

	private add(field: Omit<AddedField, 'tag'>): void {
		const tag = newTag();
		this.session.type({ added: [...(this.session.draft.typed.added ?? []), { tag, ...field }] });
		this.draw();
		this.focusField(tag);
	}

	private remove(row: Exclude<Row, { own: 'other' }>): void {
		const { session } = this;
		if (row.own === 'added') {
			session.type({ added: (session.draft.typed.added ?? []).filter(({ tag }) => tag !== row.field.tag) });
			this.draw();
			this.into.querySelector<HTMLElement>('[data-key="add-field"]')?.focus();
			return;
		}
		session.typeField(row.field.id, { removed: true });
		this.draw();
		this.focusField(row.key);
	}

	/** Focus a field's name, or the way back where it is removed. */
	private focusField(key: string): void {
		this.into.querySelector<HTMLElement>(`[data-field="${CSS.escape(`kind-${key}-name`)}"] :is(textarea, button)`)?.focus();
	}

	/* --- What is said, repainted without touching a box -------------------- */

	paint(): void {
		const { session } = this;
		const { draft, system, question } = session;
		this.paintState();
		const mark = draft.book === null
			? () => askGameMine(this.host, session.now.opened)
			: () => askMine(this.host, session.now.opened, draft.book ?? { id: '', name: '' });
		this.frame.paintMessages(
			messagesOf(session, { save: (again) => void this.save(again), remove: () => void deleteDraft(session), mark: [TEXT.allowEditing, mark] }),
		);
		// Said by the message then, with what it stands in the way of.
		if (this.readOnly !== null) this.readOnly.hidden = (session.refusal ?? session.standing)?.then === 'mark';
		const { fields = {} } = draft.typed;
		const going = heldFields(draft.base).filter(({ id }) => fields[id]?.removed === true);
		this.going.setText(going.length === 0 ? '' : `Removed once you save: ${series(going.map(({ name }) => name))}.`);
		this.home?.paint();
		this.sayOfName();
		this.paintAbout();
		for (const paint of this.rows) paint();
		this.paintLeftover();
		if (this.foot !== null) {
			// Gone from its file, so there is nothing left to delete.
			this.foot.toggleAttribute('hidden', question?.ask === 'gone');
			this.foot.querySelector('span')?.setText(draft.id === null ? '' : deletingCost(system, draft.id, draft.file ?? '', heldFields(draft.base)));
		}
	}

	paintState(): void {
		paintHead(this.session, this.frame);
	}

	answer(): void {
		this.paint();
		this.frame.showAnswer();
	}

	private sayOfName(): void {
		const { name: field, session } = this;
		if (field === null) return;
		const { draft, system, question } = session;
		const name = session.nameHeld;
		const one = nameOnOneLine(name).toLowerCase();
		const twin = system.kinds.find((kind) => (draft.id === null || tieKey(kind.id) !== tieKey(draft.id)) && kind.name.toLowerCase() === one);
		field.say('hint', twin === undefined ? 'Name one of them, such as Spell or Feat.' : `${system.name} already has a kind called ${twin.name}.`);
		const now = question?.ask === 'changed' && question.differs.name ? question.now.name : undefined;
		const says = typeof now === 'string' ? now : 'nothing';
		field.say('now', question?.ask === 'changed' && question.differs.name ? unlessTyped({ text: `The file now says ${says}` }, draft.typed.name) : null);
	}

	private paintAbout(): void {
		const { about, session, frame } = this;
		const { draft, system, kind } = session;
		const had = about.contains(about.ownerDocument.activeElement);
		about.empty();
		if (draft.id !== null) copyableName(about.createDiv({ text: `Kind in ${system.name}, as ` }), kind?.id ?? draft.id);
		if (had) (about.querySelector<HTMLElement>('[tabindex]') ?? frame.title).focus();
	}

	/** The fields the file came to have, which no row here is of. */
	private paintLeftover(): void {
		const { leftover, session: { question, draft } } = this;
		leftover.empty();
		if (question?.ask !== 'changed') return;
		const held = new Set(heldFields(draft.base).map(({ id }) => id));
		for (const field of heldFields(question.now)) {
			if (!held.has(field.id)) leftover.createDiv({ text: `The file now also has ${partsSaid(field)}. Saving keeps that.` });
		}
	}
}

/** A field as a sentence says it. */
function partsSaid({ name, type, filter }: FieldParts): string {
	return `${name}, ${typeSaid(type)}${filter ? ', shown as a column and filter' : ''}`;
}
