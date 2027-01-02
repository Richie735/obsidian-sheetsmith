/*
 * An entry's modifiers, each a sentence once it is finished and fields while it is
 * open, so nobody has to know how a change is spelled
 * (`docs/features/compendium-entry-editor.md`, **Q6**, and
 * `docs/features/compendium-variables.md`, **The modifier form**).
 *
 * **A modifier nobody touched is kept as its file has it.** A row holds what was
 * read beside what was typed, and only a typed one is spelled again, with
 * whatever its file holds that no field shows. One the fields cannot show whole,
 * or that cannot be read at all, is one line of text with the same checks.
 *
 * **None closes by itself**, which would move the form under the caret: only **Done**
 * does, and there is none while the modifier is not right. So whatever a save stops at
 * has its field on the page.
 *
 * What is wrong and what is only worth saying is `parse/compendium-modifier.ts`'s, and
 * the sentence is `compendium-modifier-line.ts`'s.
 */

import type { App } from 'obsidian';
import { OPERATOR_LABELS, TEXT } from '../en';
import { readModifiers } from '../parse/compendium';
import { GameNames, modifierFaults, modifierHints, ModifierPart, unfinishedIn } from '../parse/compendium-modifier';
import { appliesIn, changeText, fitsFields, modifierJson, modifierSays, TypedModifier } from '../parse/compendium-typed';
import { countsUnder } from '../parse/compendium-variable-uses';
import { GROUP_SIGIL, groupTargetOf } from '../parse/modifier-cell';
import { EntryModifier, ModifierOperator, TypedEffect } from '../types';
import { drawSelectFace } from '../ui/select-face';
import { askChange } from './compendium-change-picker';
import { FormField } from './compendium-form-field';
import { after, calledIn, modifierSentence } from './compendium-modifier-line';
import { putIn, suggestNames, suggestVariables } from './compendium-name-suggest';
import { drawButton } from './compendium-page';
import { drawTextBox, holdsBreak } from './compendium-text-field';

/** A modifier as a form holds it, and whether its fields are shown. The same one from form to form, which is how a window finds its modifier again. */
export interface HeldRow {
	modifier: TypedModifier;
	open: boolean;
}

/** Which field a window was opened from, and what in it is to be replaced: what the modifier changed then, or a word of a formula. */
export type AskedFrom = { row: HeldRow } & (
	| { part: 'target'; target: string }
	| { part: ModifierPart; word: { start: number; text: string; before: string } }
);

export interface ModifierFormOptions {
	app: App;
	/** The game's name, as a hint says it. */
	game: string;
	/** As the game was last read, which changes while the form stands. */
	names: () => GameNames;
	modifiers: readonly TypedModifier[];
	/** The rows of the form this one takes the place of, so that none opens or closes by that. */
	held: readonly HeldRow[];
	/** Every one of them, after any change. */
	onModifiers: (modifiers: readonly TypedModifier[]) => void;
	/** One was taken out: what is said of it, and every modifier as they were, to offer the way back. */
	onRemoved: (said: string, before: readonly TypedModifier[]) => void;
	/*
	 * What a window over the form comes to. The file may change under it and this form
	 * be gone by then, so `put` and `goTo` are called on the one there is.
	 */
	/** List what was typed as a variable. */
	onAdd: (typed: string, from: AskedFrom) => void;
	onChosen: (target: string, from: AskedFrom) => void;
	onClosed: (from: AskedFrom) => void;
}

const APPLIES: Readonly<Record<EntryModifier['applies'], string>> = {
	always: 'Always',
	'while on': 'While on',
};

export const BREAK_SAID = 'This holds a line break.';

/** A menu under a field's label. */
export function drawMenu(
	field: FormField,
	options: readonly (readonly [value: string, text: string])[],
	chosen: string,
	onChosen: (value: string) => void,
): HTMLSelectElement {
	const select = field.body.createEl('select', 'dropdown');
	for (const [value, text] of options) select.createEl('option', { value, text });
	select.value = chosen;
	field.attach(select);
	drawSelectFace(select);
	select.addEventListener('change', () => onChosen(select.value));
	return select;
}

/** One modifier's row, and what each part of it is shown in. A closed one has no fields. */
interface Row {
	el: HTMLElement;
	fields: ReadonlyMap<ModifierPart, FormField>;
	/** The boxes of its text, by part. */
	boxes: ReadonlyMap<ModifierPart, HTMLTextAreaElement>;
	/** Say again what is said of it, and touch no box. */
	paint: () => void;
	focus: () => void;
	/** Change the value it changes, as the picker does, and whether it still was `from`. */
	retarget: (from: string, target: string) => boolean;
}

/** Names the layout editor's own section and row, which is why it is capitalized inside. */
export const NAMES_SAID = "Use the game's variables. Each layout matches them to its own values under Compendium, Names, in the layout editor.";

/** The rows of these: each the one of the last form that says the same, in its own place before any other, and one that is new here closed. */
function carriedOver(modifiers: readonly TypedModifier[], held: readonly HeldRow[]): HeldRow[] {
	const says = (modifier: TypedModifier): string => JSON.stringify(modifierJson(modifier)) ?? '';
	const left = new Map(held.map((row) => [row, says(row.modifier)]));
	// Where one was added or taken out, a place says nothing of which is which.
	const inPlace = (at: number): HeldRow | undefined => (held.length === modifiers.length ? held[at] : undefined);
	const take = (row: HeldRow | undefined): HeldRow | undefined => (row !== undefined && left.delete(row) ? row : undefined);
	const own = modifiers.map(says);
	const stayed = own.map((said, at) => {
		const there = inPlace(at);
		return there !== undefined && left.get(there) === said ? take(there) : undefined;
	});
	const same = own.map((said, at) => stayed[at] ?? take([...left].find(([, was]) => was === said)?.[0]));
	return modifiers.map((modifier, at) => {
		// One that says something else in the same place is the same one, typed in elsewhere.
		const row = same[at] ?? take(inPlace(at)) ?? { modifier, open: false };
		row.modifier = modifier;
		return row;
	});
}

export class ModifierForm {
	private held: HeldRow[];
	private rows: Row[] = [];
	private painted: GameNames;
	private readonly list: HTMLElement;
	private readonly add: HTMLButtonElement;

	constructor(
		into: HTMLElement,
		private readonly options: ModifierFormOptions,
	) {
		this.held = carriedOver(options.modifiers, options.held);
		this.painted = options.names();
		into.createEl('p', {
			cls: 'sheetsmith-compendium-editor-note',
			text: NAMES_SAID,
		});
		this.list = into.createDiv('sheetsmith-compendium-editor-modifiers');
		this.add = drawButton(into, 'Add modifier', () => {
			this.held.push({
				modifier: { typed: { change: { target: '', operator: 'add', amount: '' }, applies: 'always' } },
				open: true,
			});
			this.changed();
			this.draw();
			this.rows.at(-1)?.focus();
		});
		this.draw();
	}

	/** What another form in this one's place begins from. */
	get holds(): readonly HeldRow[] {
		return this.held;
	}

	/** Focus the first modifier, or the way to add one. */
	focus(): void {
		const [first] = this.rows;
		if (first === undefined) this.add.focus();
		else first.focus();
	}

	/** Say everything again where the game's names are not those it was said by. */
	refresh(): void {
		const names = this.options.names();
		if (names === this.painted) return;
		this.painted = names;
		for (const row of this.rows) row.paint();
	}

	/** Mark every modifier that cannot be saved, and answer the first field that is wrong. */
	check(): FormField | null {
		let first: FormField | null = null;
		this.rows.forEach(({ fields }, at) => {
			for (const { part, said } of modifierFaults(this.modifierAt(at))) {
				const field = fields.get(part);
				field?.fail(said);
				first ??= field ?? null;
			}
		});
		return first;
	}

	/** Put a spelling where a window was asked for it, and focus that. Answers whether it is there: nothing is replaced that came to say something else meanwhile. */
	put(id: string, from: AskedFrom): boolean {
		const row = this.rowOf(from);
		let isPut = false;
		if (!('word' in from)) isPut = row?.retarget(from.target, id) === true;
		else {
			const { part, word } = from;
			const box = row?.boxes.get(part);
			const end = word.start + word.text.length;
			isPut = box?.value.slice(word.start, end) === word.text;
			if (box !== undefined && isPut) putIn(box, word.start, end, word.before + id);
		}
		this.goTo(from);
		return isPut;
	}

	/** Focus the field a window was opened from. */
	goTo(from: AskedFrom): void {
		const row = this.rowOf(from);
		if (row === undefined) this.focus();
		else (row.fields.get(from.part) ?? row).focus();
	}

	private rowOf({ row }: AskedFrom): Row | undefined {
		return this.rows[this.held.indexOf(row)];
	}

	private modifierAt(at: number): TypedModifier {
		return this.held[at]?.modifier ?? {};
	}

	private changed(): void {
		this.options.onModifiers(this.held.map(({ modifier }) => modifier));
	}

	private draw(): void {
		this.list.empty();
		this.rows = this.held.map((_, at) => this.drawRow(at));
	}

	/** Open one or close it, which draws that one alone. */
	private show(at: number, open: boolean): void {
		const held = this.held[at];
		const old = this.rows[at];
		if (held === undefined || old === undefined) return;
		held.open = open;
		const row = this.drawRow(at);
		old.el.replaceWith(row.el);
		this.rows[at] = row;
		row.focus();
	}

	private drawRow(at: number): Row {
		const el = this.list.createDiv({
			cls: 'sheetsmith-compendium-editor-modifier',
			attr: { role: 'group', 'aria-label': `Modifier ${at + 1}` },
		});
		const sentence = modifierSentence(this.modifierAt(at), this.options.names());
		return sentence === null || this.held[at]?.open === true ? this.drawOpen(el, at) : this.drawClosed(el, at);
	}

	/** What a row ends with: what opens it or closes it, and **Remove**. */
	private drawButtons(into: HTMLElement, at: number, word: 'Edit' | 'Done'): { turn: HTMLButtonElement; remove: HTMLButtonElement } {
		const buttons = into.createDiv('sheetsmith-compendium-editor-end');
		const turn = drawButton(buttons, word, () => this.show(at, word === 'Edit'));
		turn.dataset.key = `modifier-${at}-turn`;
		const remove = drawButton(buttons, 'Remove', () => this.remove(at));
		remove.dataset.key = `modifier-${at}-remove`;
		return { turn, remove };
	}

	private drawClosed(el: HTMLElement, at: number): Row {
		const line = el.createDiv('sheetsmith-compendium-editor-modifier-line');
		const text = line.createDiv('sheetsmith-compendium-editor-modifier-text');
		const said = text.createDiv('sheetsmith-compendium-editor-modifier-said');
		const hint = text.createDiv('sheetsmith-compendium-editor-line sheetsmith-compendium-editor-hint');
		const { turn, remove } = this.drawButtons(line, at, 'Edit');
		const paint = (): void => {
			const names = this.options.names();
			const modifier = this.modifierAt(at);
			const sentence = modifierSentence(modifier, names) ?? changeText(modifier);
			said.setText(sentence);
			turn.setAttribute('aria-label', after('Edit', sentence));
			remove.setAttribute('aria-label', after('Remove', sentence));
			const hints = modifierHints(modifier, this.options.game, names);
			hint.setText(hints.map((one) => one.said).join(' '));
			hint.hidden = hints.length === 0;
		};
		paint();
		return { el, fields: new Map(), boxes: new Map(), paint, focus: () => turn.focus(), retarget: () => false };
	}

	private drawOpen(el: HTMLElement, at: number): Row {
		const { app, game, names, onAdd } = this.options;
		const own = this.held[at] as HeldRow;
		const { modifier } = own;
		const parts = el.createDiv('sheetsmith-compendium-editor-parts');
		const fields = new Map<ModifierPart, FormField>();
		const boxes = new Map<ModifierPart, HTMLTextAreaElement>();
		const spelled = changeText(modifier);
		const typed = modifier.typed?.change;
		const effect = typeof typed === 'object' ? typed : fitsFields(spelled);
		const applies = modifier.typed?.applies ?? appliesIn(modifier.was);
		/** What the row's controls hold now, spelled or not. */
		let now: NonNullable<TypedModifier['typed']> = { change: effect ?? spelled, applies };
		let paintChanges = (): void => undefined;

		const field = (part: ModifierPart, label: string): FormField => {
			const made = new FormField(parts, label, `modifier-${at}-${part}`);
			fields.set(part, made);
			return made;
		};
		const type = (part: ModifierPart, next: typeof now): void => {
			now = next;
			own.modifier = { ...modifier, typed: now };
			// One that was open for being wrong stays so once it is right.
			own.open = true;
			fields.get(part)?.fail(null);
			paint();
			this.changed();
		};
		const text = (
			part: Exclude<ModifierPart, 'applies' | 'target'>,
			label: string,
			value: string,
			over: (value: string) => typeof now,
			offer?: 'types' | 'variables',
		): void => {
			const made = field(part, label);
			made.el.addClass(`sheetsmith-compendium-editor-part-${part}`);
			const paintBreak = (said: string): void => made.say('break', holdsBreak(said) ? BREAK_SAID : null);
			const { el: box } = drawTextBox(made.body, value, (said) => {
				paintBreak(said);
				type(part, over(said));
			});
			boxes.set(part, box);
			// A formula. On what holds the box, so that the copy behind it breaks its lines alike.
			if (offer === 'variables') box.parentElement?.addClass('sheetsmith-compendium-editor-spelling');
			box.setAttribute('spellcheck', 'false');
			box.setAttribute('autocapitalize', 'off');
			made.attach(box);
			paintBreak(value);
			// Checked when it is left, since half a formula is not a mistake.
			box.addEventListener('blur', () => {
				if (this.modifierAt(at).typed === undefined || made.failed) return;
				const fault = modifierFaults(this.modifierAt(at)).find((one) => one.part === part);
				// An empty one is only unfinished until Save.
				if (fault !== undefined && box.value.trim() !== '') made.fail(fault.said);
			});
			if (offer === 'types') suggestNames(app, box, () => names().bonusTypes);
			else if (offer === 'variables') {
				suggestVariables(app, box, names, ({ start, before, id }) => onAdd(id, { row: own, part, word: { start, before, text: before + id } }));
			}
		};

		const retarget = (from: string, target: string): boolean => {
			const change = now.change as TypedEffect;
			if (change.target !== from) return false;
			if (target !== from) type('target', { ...now, change: { ...change, target } });
			return true;
		};
		if (effect === null) text('change', 'Change', now.change as string, (value) => ({ ...now, change: value }));
		else {
			paintChanges = this.drawChanges(field('target', 'Changes'), own, () => (now.change as TypedEffect).target);
			const over = (part: keyof TypedEffect) => (value: string): typeof now => {
				const held = now.change as TypedEffect;
				const next = { ...held, [part]: value };
				if (value === '' && (part === 'bonusType' || part === 'when')) delete next[part];
				return { ...now, change: next };
			};
			const how = new FormField(parts, 'How', `modifier-${at}-operator`);
			drawMenu(how, Object.entries(OPERATOR_LABELS), effect.operator, (operator) =>
				type('target', { ...now, change: { ...(now.change as TypedEffect), operator: operator as ModifierOperator } }),
			);
			text('amount', 'Amount', effect.amount, over('amount'), 'variables');
			text('bonusType', 'Bonus type (optional)', effect.bonusType ?? '', over('bonusType'), 'types');
			text('when', 'Only when (optional)', effect.when ?? '', over('when'), 'variables');
		}
		const when = field('applies', 'Applies');
		drawMenu(
			when,
			[...(applies === '' ? ([['', 'Not set']] as const) : []), ...Object.entries(APPLIES)],
			applies,
			(chosen) => type('applies', { ...now, applies: chosen as typeof applies }),
		);

		const foot = el.createDiv('sheetsmith-compendium-editor-modifier-foot');
		const code = foot.createEl('code');
		const { turn, remove } = this.drawButtons(foot, at, 'Done');
		remove.setAttribute('aria-label', `Remove modifier ${at + 1}`);

		const paint = (): void => {
			const held = this.modifierAt(at);
			const change = changeText(held);
			const faults = modifierFaults(held);
			const complete = effect === null || faults.length === 0;
			code.setText(complete ? change : '');
			code.hidden = effect === null || !complete || change === '';
			const sentence = modifierSentence(held, names());
			turn.hidden = sentence === null;
			if (sentence !== null) turn.setAttribute('aria-label', after('Done', sentence));
			paintChanges();
			when.say(
				'hint',
				now.applies === 'while on'
					? 'Only while the record is switched on. The layout says which field does that.'
					: null,
			);
			const hints = modifierHints(held, game, names());
			// What keeps it from being finished and stops no save, so it is no error.
			const notes = unfinishedIn(held).filter(({ part, said }) => !faults.some((one) => one.part === part && one.said === said));
			for (const [part, one] of fields) {
				one.say('now', notes.find((note) => note.part === part)?.said ?? null);
				if (part === 'applies') continue;
				const said = hints.filter((hint) => hint.part === part).map((hint) => hint.said);
				one.say('hint', said.length === 0 ? null : said.join(' '));
			}
			if (effect === null && held.typed === undefined) this.sayUnread(held, fields.get('change'));
		};
		paint();
		const first = fields.values().next().value;
		return { el, fields, boxes, paint, focus: () => first?.focus(), retarget: effect === null ? () => false : retarget };
	}

	/** Say why one that no field shows whole cannot be read. It is kept as it is unless it is changed, so this is not an error. */
	private sayUnread({ was }: TypedModifier, change: FormField | undefined): void {
		const said: string[] = [];
		readModifiers([was], (one) => said.push(one));
		if (said.length === 0) return;
		const shown = changeText({ was }) === '' ? `The file holds ${modifierSays(was)}. ` : '';
		change?.say('now', `${shown}${said.join(' ')}`);
	}

	/**
	 * What a modifier changes: a button that looks like a menu, and opens a window that
	 * can be searched. Answers what says again what is chosen.
	 */
	private drawChanges(field: FormField, row: HeldRow, target: () => string): () => void {
		const { app, names, onAdd, onChosen, onClosed } = this.options;
		const button = drawButton(field.body, '', () => {
			const from: AskedFrom = { row, part: 'target', target: target() };
			askChange(app, {
				target: from.target,
				names: names(),
				onChosen: (chosen) => onChosen(chosen, from),
				onAdd: (typed) => onAdd(typed, from),
				onClosed: () => onClosed(from),
			});
		});
		button.addClass('dropdown', 'sheetsmith-compendium-editor-changes');
		button.setAttribute('aria-haspopup', 'dialog');
		field.attach(button);
		return () => {
			const now = target().trim();
			const { variables } = names();
			const listed = new Set(variables.map(({ id }) => id));
			const each = groupTargetOf(now)?.groups.map((group) => `${GROUP_SIGIL}${group}`) ?? (now === '' ? [] : [now]);
			const called = each.map((one) => calledIn(variables, one));
			const isNamed = called.some((name) => name !== null);
			const words: readonly (readonly [cls: string, text: string])[] =
				each.length === 0
					? [['sheetsmith-compendium-offer-name', TEXT.chooseVariable]]
					: [
							...(isNamed ? [['sheetsmith-compendium-offer-name', each.map((one, index) => called[index] ?? one).join(', ')] as const] : []),
							['sheetsmith-compendium-editor-spelling', now],
							...(each.every((one) => countsUnder(one, listed) !== null) ? [] : [['sheetsmith-compendium-offer-more', TEXT.notListed] as const]),
						];
			button.empty();
			for (const [cls, text] of words) button.createSpan({ cls, text });
			button.setAttribute('aria-label', ['Changes', ...words.map(([, text]) => text)].join(', '));
		};
	}

	private remove(at: number): void {
		const before = this.held.map(({ modifier }) => modifier);
		const [gone] = this.held.splice(at, 1);
		if (gone === undefined) return;
		this.changed();
		this.draw();
		const next = this.rows[Math.min(at, this.rows.length - 1)];
		if (next === undefined) this.add.focus();
		else next.focus();
		const change = changeText(gone.modifier);
		this.options.onRemoved(change === '' ? 'Removed a modifier.' : `Removed ${change}.`, before);
	}
}
