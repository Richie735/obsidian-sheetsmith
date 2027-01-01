/*
 * An entry's modifiers as fields, so nobody has to know how a change is spelled
 * (`docs/features/compendium-entry-editor.md`, **Q6**).
 *
 * **A modifier nobody touched is kept as its file has it.** A row holds what was
 * read beside what was typed, and only a typed one is spelled again, with
 * whatever its file holds that no field shows. One the fields cannot show whole,
 * or that cannot be read at all, is one line of text with the same checks.
 *
 * What is wrong and what is only worth saying is `parse/compendium-modifier.ts`'s.
 */

import { App, setIcon } from 'obsidian';
import { OPERATOR_LABELS } from '../en';
import { readModifiers } from '../parse/compendium';
import { GameNames, modifierFaults, modifierHints, ModifierPart } from '../parse/compendium-modifier';
import { changeText, fitsFields, modifierSays, TypedModifier } from '../parse/compendium-typed';
import { isJsonObject } from '../parse/compendium-edit';
import { EntryModifier, ModifierOperator, TypedEffect } from '../types';
import { drawSelectFace } from '../ui/select-face';
import { FormField } from './compendium-form-field';
import { suggestNames } from './compendium-name-suggest';
import { drawTextBox, holdsBreak } from './compendium-text-field';

export interface ModifierFormOptions {
	app: App;
	/** The game's name, as a hint says it. */
	game: string;
	names: GameNames;
	modifiers: readonly TypedModifier[];
	/** Every one of them, after any change. */
	onModifiers: (modifiers: readonly TypedModifier[]) => void;
	/** One was taken out: what is said of it, and every modifier as they were, to offer the way back. */
	onRemoved: (said: string, before: readonly TypedModifier[]) => void;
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

/** One modifier's row, and what each part of it is shown in. */
interface Row {
	modifier: TypedModifier;
	fields: ReadonlyMap<ModifierPart, FormField>;
	paint: () => void;
}

/** Names the layout editor's own section and row, which is why it is capitalized inside. */
export const NAMES_SAID = "Use the game's variables. Each layout matches them to its own values under Compendium, Names, in the layout editor.";

export class ModifierForm {
	private modifiers: TypedModifier[];
	private rows: Row[] = [];
	private readonly list: HTMLElement;
	private readonly add: HTMLButtonElement;

	constructor(
		into: HTMLElement,
		private readonly options: ModifierFormOptions,
	) {
		this.modifiers = [...options.modifiers];
		into.createEl('p', {
			cls: 'sheetsmith-compendium-editor-note',
			text: NAMES_SAID,
		});
		this.list = into.createDiv('sheetsmith-compendium-editor-modifiers');
		this.add = into.createEl('button', { text: 'Add modifier', attr: { type: 'button' } });
		this.add.addEventListener('click', () => {
			this.modifiers.push({
				typed: { change: { target: '', operator: 'add', amount: '' }, applies: 'always' },
			});
			this.changed();
			this.draw();
			this.rows.at(-1)?.fields.values().next().value?.focus();
		});
		this.draw();
	}

	/** Focus the first modifier, or the way to add one. */
	focus(): void {
		const first = this.rows[0]?.fields.values().next().value;
		if (first === undefined) this.add.focus();
		else first.focus();
	}

	/** Mark every modifier that cannot be saved, and answer the first field that is wrong. */
	check(): FormField | null {
		let first: FormField | null = null;
		for (const { modifier, fields } of this.rows) {
			for (const { part, said } of modifierFaults(modifier)) {
				const field = fields.get(part);
				field?.fail(said);
				first ??= field ?? null;
			}
		}
		return first;
	}

	private changed(): void {
		this.options.onModifiers([...this.modifiers]);
	}

	private draw(): void {
		this.list.empty();
		this.rows = this.modifiers.map((modifier, at) => this.drawRow(modifier, at));
	}

	private drawRow(modifier: TypedModifier, at: number): Row {
		const el = this.list.createDiv({
			cls: 'sheetsmith-compendium-editor-modifier',
			attr: { role: 'group', 'aria-label': `Modifier ${at + 1}` },
		});
		const parts = el.createDiv('sheetsmith-compendium-editor-parts');
		const fields = new Map<ModifierPart, FormField>();
		const spelled = changeText(modifier);
		const typed = modifier.typed?.change;
		const effect = typeof typed === 'object' ? typed : fitsFields(spelled);
		const raw = isJsonObject(modifier.was) ? modifier.was.applies : undefined;
		const applies = modifier.typed?.applies ?? (raw === 'always' || raw === 'while on' ? raw : '');
		/** What the row's controls hold now, spelled or not. */
		let now: NonNullable<TypedModifier['typed']> = { change: effect ?? spelled, applies };

		const field = (part: ModifierPart, label: string): FormField => {
			const made = new FormField(parts, label, `modifier-${at}-${part}`);
			fields.set(part, made);
			return made;
		};
		const row: Row = { modifier, fields, paint: () => undefined };
		const type = (part: ModifierPart, next: typeof now): void => {
			now = next;
			row.modifier = { ...modifier, typed: now };
			this.modifiers[at] = row.modifier;
			fields.get(part)?.fail(null);
			row.paint();
			this.changed();
		};
		const text = (
			part: Exclude<ModifierPart, 'applies'>,
			label: string,
			value: string,
			over: (value: string) => typeof now,
			offer?: { names: readonly string[]; mode: 'whole' | 'formula' },
		): void => {
			const made = field(part, label);
			made.el.addClass(`sheetsmith-compendium-editor-part-${part}`);
			const paint = (said: string): void => made.say('break', holdsBreak(said) ? BREAK_SAID : null);
			const { el: box } = drawTextBox(made.body, value, (said) => {
				paint(said);
				type(part, over(said));
			});
			box.setAttribute('spellcheck', 'false');
			box.setAttribute('autocapitalize', 'off');
			made.attach(box);
			paint(value);
			// Checked when it is left, since half a formula is not a mistake.
			box.addEventListener('blur', () => {
				if (row.modifier.typed === undefined || made.failed) return;
				const fault = modifierFaults(row.modifier).find((one) => one.part === part);
				// An empty one is only unfinished until Save.
				if (fault !== undefined && box.value.trim() !== '') made.fail(fault.said);
			});
			if (offer !== undefined) suggestNames(this.options.app, box, () => offer.names, offer.mode);
		};

		if (effect === null) this.drawAsText(row, now, text);
		else {
			const { values, bonusTypes } = this.options.names;
			const over = (part: keyof TypedEffect) => (value: string): typeof now => {
				const held = now.change as TypedEffect;
				const next = { ...held, [part]: value };
				if (value === '' && (part === 'bonusType' || part === 'when')) delete next[part];
				return { ...now, change: next };
			};
			text('target', 'Changes', effect.target, over('target'), { names: values, mode: 'whole' });
			const how = new FormField(parts, 'How', `modifier-${at}-operator`);
			drawMenu(how, Object.entries(OPERATOR_LABELS), effect.operator, (operator) =>
				type('target', { ...now, change: { ...(now.change as TypedEffect), operator: operator as ModifierOperator } }),
			);
			text('amount', 'Amount', effect.amount, over('amount'), { names: values, mode: 'formula' });
			text('bonusType', 'Bonus type', effect.bonusType ?? '', over('bonusType'), { names: bonusTypes, mode: 'whole' });
			text('when', 'Only when', effect.when ?? '', over('when'), { names: values, mode: 'formula' });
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
		const remove = foot.createEl('button', {
			cls: 'clickable-icon',
			attr: { type: 'button', 'aria-label': `Remove modifier ${at + 1}` },
		});
		setIcon(remove, 'trash-2');
		remove.addEventListener('click', () => this.remove(at));

		row.paint = (): void => {
			const change = changeText(row.modifier);
			const complete = effect === null || modifierFaults(row.modifier).length === 0;
			code.setText(complete ? change : '');
			code.hidden = effect === null || !complete || change === '';
			when.say(
				'hint',
				now.applies === 'while on'
					? 'Only while the record is switched on. The layout says which field does that.'
					: null,
			);
			const hints = modifierHints(row.modifier, this.options.game, this.options.names);
			for (const [part, one] of fields) {
				if (part === 'applies') continue;
				const said = hints.filter((hint) => hint.part === part).map((hint) => hint.said);
				one.say('hint', said.length === 0 ? null : said.join(' '));
			}
		};
		row.paint();
		return row;
	}

	/** One no field shows whole: its change as a line, or the whole of it where it has none. */
	private drawAsText(
		row: Row,
		now: NonNullable<TypedModifier['typed']>,
		text: (part: 'change', label: string, value: string, over: (value: string) => typeof now) => void,
	): void {
		text('change', 'Change', now.change as string, (value) => ({ ...now, applies: row.modifier.typed?.applies ?? now.applies, change: value }));
		if (row.modifier.typed !== undefined) return;
		// Kept as it is unless it is changed, so this is not an error.
		const said: string[] = [];
		readModifiers([row.modifier.was], (one) => said.push(one));
		if (said.length === 0) return;
		const change = row.fields.get('change');
		const shown = now.change === '' ? `The file holds ${modifierSays(row.modifier.was)}. ` : '';
		change?.say('now', `${shown}${said.join(' ')}`);
	}

	private remove(at: number): void {
		const before = [...this.modifiers];
		const [gone] = this.modifiers.splice(at, 1);
		if (gone === undefined) return;
		this.changed();
		this.draw();
		const next = this.rows[Math.min(at, this.rows.length - 1)];
		if (next === undefined) this.add.focus();
		else next.fields.values().next().value?.focus();
		const change = changeText(gone);
		this.options.onRemoved(change === '' ? 'Removed a modifier.' : `Removed ${change}.`, before);
	}
}
