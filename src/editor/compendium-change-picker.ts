/*
 * The window that says which value a modifier changes
 * (`docs/features/compendium-variables.md`, **The modifier form**): the app's own
 * search window, over the game's variables by any of their names.
 *
 * **What is not in the list can still be chosen.** A name that other modifiers use is
 * offered under the variables, and what was typed can be listed or used as it is, so
 * a game with no list has the same control.
 */

import { App, SuggestModal } from 'obsidian';
import { folded } from '../compendium-list';
import { GameNames, isTarget, ListedVariable } from '../parse/compendium-modifier';
import { bareName, spellingFrom, spellingProblem } from '../parse/compendium-variables';
import { groupTargetOf } from '../parse/modifier-cell';
import { addSaid, drawName, drawTyped, drawVariable, OFFERED, searchVariables } from './compendium-variable-offers';

export interface ChangeAsked {
	/** What it changes now, or nothing. */
	target: string;
	names: GameNames;
	onChosen: (target: string) => void;
	/** List what was typed as a variable first. */
	onAdd: (typed: string) => void;
	/** It closed, but for where a variable is to be added, whose window has focus by then and gives it back itself. */
	onClosed: () => void;
}

type Offer =
	| { offer: 'variable'; one: ListedVariable }
	| { offer: 'unlisted'; id: string }
	| { offer: 'add'; typed: string }
	| { offer: 'use'; typed: string };

export function askChange(app: App, asked: ChangeAsked): void {
	new ChangeWindow(app, asked).open();
}

class ChangeWindow extends SuggestModal<Offer> {
	private adding = false;

	constructor(
		app: App,
		private readonly asked: ChangeAsked,
	) {
		super(app);
		this.setPlaceholder('Search variables');
		this.emptyStateText = 'Type a name to add a variable.';
		const groups = groupTargetOf(asked.target)?.groups.length ?? 0;
		if (groups > 1) {
			const note = createDiv({ cls: 'sheetsmith-compendium-change-note', text: `This changes ${groups} groups. Choosing one replaces ${groups === 2 ? 'both' : 'them all'}.` });
			this.resultContainerEl.before(note);
		}
	}

	/** A phone closes it out of sight first, so after the next window has opened. */
	onClose(): void {
		super.onClose();
		if (!this.adding) this.asked.onClosed();
	}

	selectSuggestion(offer: Offer, event: MouseEvent | KeyboardEvent): void {
		this.adding = offer.offer === 'add';
		super.selectSuggestion(offer, event);
	}

	getSuggestions(search: string): Offer[] {
		const { variables, unlisted } = this.asked.names;
		const typed = search.trim();
		// `mod.might` and `might.value` are `might`, here as wherever a use is counted.
		const bare = bareName(typed);
		const text = folded(bare);
		const found: Offer[] = [
			...searchVariables(variables, bare).map((one): Offer => ({ offer: 'variable', one })),
			...unlisted.filter((id) => folded(id).includes(text)).map((id): Offer => ({ offer: 'unlisted', id })),
		].slice(0, OFFERED);
		if (bare === '') return found;
		const spelled = spellingProblem(bare) === null ? bare : spellingFrom(bare);
		const isListed = (id: string): boolean => variables.some((one) => one.id === id);
		return [
			...found,
			...(isListed(spelled) ? [] : [{ offer: 'add', typed: bare } as const]),
			...(isTarget(typed) && !isListed(bare) && !unlisted.includes(bare) ? [{ offer: 'use', typed } as const] : []),
		];
	}

	renderSuggestion(offer: Offer, el: HTMLElement): void {
		if (offer.offer === 'variable') drawVariable(el, offer.one, true);
		else if (offer.offer === 'unlisted') drawName(el, offer.id, false);
		else drawTyped(el, offer.offer === 'add' ? addSaid(offer.typed) : `Use "${offer.typed}" as typed`);
	}

	onChooseSuggestion(offer: Offer): void {
		if (offer.offer === 'add') this.asked.onAdd(offer.typed);
		else this.asked.onChosen(offer.offer === 'variable' ? offer.one.id : offer.offer === 'unlisted' ? offer.id : offer.typed);
	}
}
