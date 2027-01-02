/*
 * The type-ahead of the compendium editor, of two kinds. In a modifier's formulas it
 * offers the game's variables by any of their names, the names its other modifiers use,
 * and to list the one at the caret (`docs/features/compendium-variables.md`, **The
 * modifier form**). Over a whole box it offers plain names: the bonus types and the
 * headings in use.
 *
 * `editor/formula-suggest.ts` offers a layout's own names, and there is no layout
 * here. What is shared with it is the rule for when a list may open
 * (`ui/arm-on-typing.ts`).
 *
 * **It is bound to a text area**, since both show a line break.
 * The app's class reads and writes one as if it were a `div`, so the two members
 * that do are overridden.
 */

import { AbstractInputSuggest, App } from 'obsidian';
import type { GameNames } from '../parse/compendium-modifier';
import { countsUnder } from '../parse/compendium-variable-uses';
import { bareName } from '../parse/compendium-variables';
import { Armed, armOnTyping } from '../ui/arm-on-typing';
import { addSaid, drawName, drawTyped, drawVariable, FormulaSpot, OFFERED, spotAt } from './compendium-variable-offers';

/** What is put in place of what, or null where the box is left as it is. */
type Splice = { start: number; end: number; text: string } | null;

abstract class BoxSuggest<T> extends AbstractInputSuggest<T> {
	private readonly state: Armed & { accepting: boolean };

	constructor(
		app: App,
		protected readonly box: HTMLTextAreaElement,
	) {
		const state = { armed: false, accepting: false };
		// Before the app's own listeners, which ask for the list.
		const bound = armOnTyping(box, state, () => state.accepting);
		super(app, box as unknown as HTMLInputElement);
		this.state = state;
		bound(this);
		box.setAttribute('aria-autocomplete', 'list');
	}

	protected abstract offers(): T[];
	protected abstract accept(offer: T): Splice;

	getValue(): string {
		return this.box.value;
	}

	setValue(value: string): void {
		this.box.value = value;
	}

	protected getSuggestions(): T[] {
		return this.state.armed && !this.state.accepting ? this.offers() : [];
	}

	selectSuggestion(offer: T): void {
		const { box, state } = this;
		state.armed = false;
		const splice = this.accept(offer);
		if (splice !== null) {
			const { start, end, text } = splice;
			// The form hears it as typing, and the list does not open again over it.
			state.accepting = true;
			putIn(box, start, end, text);
			state.accepting = false;
		}
		this.close();
	}
}

/** Put text in a box as if it were typed, with the caret after it. */
export function putIn(box: HTMLTextAreaElement, start: number, end: number, text: string): void {
	box.value = box.value.slice(0, start) + text + box.value.slice(end);
	box.setSelectionRange(start + text.length, start + text.length);
	box.dispatchEvent(new Event('input', { bubbles: true }));
}

class NameSuggest extends BoxSuggest<string> {
	constructor(
		app: App,
		box: HTMLTextAreaElement,
		private readonly names: () => readonly string[],
	) {
		super(app, box);
	}

	protected offers(): string[] {
		const typed = this.box.value.trim().toLowerCase();
		if (typed === '') return [];
		return this.names().filter((name) => name.toLowerCase() !== typed && name.toLowerCase().includes(typed));
	}

	protected accept(text: string): Splice {
		return { start: 0, end: this.box.value.length, text };
	}

	renderSuggestion(name: string, el: HTMLElement): void {
		el.createSpan({ text: name });
	}
}

/** Offer `names` for the whole of `box` as someone types in it. */
export function suggestNames(app: App, box: HTMLTextAreaElement, names: () => readonly string[]): void {
	new NameSuggest(app, box, names);
}

type Fresh = NonNullable<FormulaSpot['fresh']>;
type Offer = { start: number; end: number; text: string; draw: (el: HTMLElement) => void } | { fresh: Fresh };

class VariableSuggest extends BoxSuggest<Offer> {
	constructor(
		app: App,
		box: HTMLTextAreaElement,
		private readonly names: () => GameNames,
		private readonly onAdd: (fresh: Fresh) => void,
	) {
		super(app, box);
	}

	protected offers(): Offer[] {
		const { variables, values } = this.names();
		const spot = spotAt(this.box.value, this.box.selectionStart, variables);
		if (spot === null) return [];
		const { start, end, before, word, fresh } = spot;
		const listed = new Set(variables.map(({ id }) => id));
		const typed = word?.toLowerCase() ?? null;
		const others = typed === null ? [] : values.filter((name) => !listed.has(bareName(name)) && name.toLowerCase() !== typed && name.toLowerCase().includes(typed));
		return [
			...[
				...spot.variables.map((one): Offer => ({ start, end, text: before + one.id, draw: (el) => drawVariable(el, one) })),
				...others.map((name): Offer => ({ start, end, text: name, draw: (el) => drawName(el, name, countsUnder(name, listed) !== null) })),
			].slice(0, OFFERED),
			...(fresh === null ? [] : [{ fresh }]),
		];
	}

	protected accept(offer: Offer): Splice {
		if (!('fresh' in offer)) return offer;
		this.onAdd(offer.fresh);
		return null;
	}

	renderSuggestion(offer: Offer, el: HTMLElement): void {
		if ('fresh' in offer) drawTyped(el, addSaid(offer.fresh.id));
		else offer.draw(el);
	}
}

/** Offer a game's variables at the caret of a formula. `onAdd` is asked to list the name that is there. */
export function suggestVariables(app: App, box: HTMLTextAreaElement, names: () => GameNames, onAdd: (fresh: Fresh) => void): void {
	new VariableSuggest(app, box, names, onAdd);
}
