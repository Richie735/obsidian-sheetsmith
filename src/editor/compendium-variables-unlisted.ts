/*
 * The box over a game's variables with the names that entries use and no file lists
 * (`docs/features/compendium-variables.md`, **The names that are not listed**).
 *
 * **A name only conditions read stands apart**, since it may be a field of the record
 * and nothing tells the two apart. **A name that cannot be listed has no button** and
 * is not counted, and the box says why.
 */

import { setIcon } from 'obsidian';
import type { NewVariable } from '../compendium-variable-writer';
import type { UnlistedName } from '../parse/compendium-variable-uses';
import { nameFrom } from '../parse/compendium-variables';
import { grouped } from '../ui/noun-in-sentence';
import { drawButton, focusKey } from './compendium-page';

/** How many are drawn before **Show all**. */
export const NAMES_SHOWN = 12;

export interface UnlistedBox {
	names: readonly UnlistedName[];
	/** Nothing is listed yet, so that the main button is here where there is anything to add. */
	main: boolean;
	/** Whether every one is drawn, and that it was asked for. */
	all: boolean;
	showAll: () => void;
	/** List these, and then move focus to the first of these keys that is there. */
	add: (names: readonly NewVariable[], then: readonly string[]) => void;
	/** Say where they go, at the end of the box. */
	drawPlace: (into: HTMLElement) => void;
	/** The keys of the table's first row and of **Add variable**. */
	first: string;
	last: string;
}

const keyFor = ({ id }: UnlistedName): string => `add ${id}`;

let drawn = 0;

export function drawUnlisted(into: HTMLElement, { names, main, all, showAll, add, drawPlace, first, last }: UnlistedBox): void {
	if (names.length === 0) return;
	const can = names.filter(({ refused }) => refused === null);
	const values = can.filter(({ condition }) => !condition);
	const conditions = can.filter(({ condition }) => condition);
	const inOrder = [...values, ...conditions];
	const shown = all ? inOrder : inOrder.slice(0, NAMES_SHOWN);
	const id = `sheetsmith-compendium-unlisted-${++drawn}`;
	const box = into.createDiv({ cls: 'sheetsmith-compendium-editor-unlisted', attr: { role: 'group', ...(can.length === 0 ? { 'aria-label': 'Names that cannot be listed' } : { 'aria-labelledby': id }) } });
	const fresh = (one: UnlistedName): NewVariable => ({ id: one.id, name: nameFrom(one.id) });

	const drawNames = (list: readonly UnlistedName[]): void => {
		const row = box.createDiv('sheetsmith-compendium-editor-buttons');
		for (const one of list) {
			const next = shown.slice(shown.indexOf(one) + 1).map(keyFor);
			const button = drawButton(row, '', () => add([fresh(one)], [...next, last]), `sheetsmith-compendium-editor-add-name${main && can.length === 1 ? ' mod-cta' : ''}`);
			button.setAttribute('aria-label', `Add ${one.id} as a variable`);
			button.dataset.key = keyFor(one);
			const plus = button.createSpan({ attr: { 'aria-hidden': 'true' } });
			setIcon(plus, 'plus');
			button.createEl('code', { cls: 'sheetsmith-compendium-editor-spelling', text: one.id });
		}
		for (const { id: name, like } of list) {
			if (like !== null) box.createEl('p', { text: `${name} differs from ${like} only in capitals. Formulas tell them apart, so this may be a typo.` });
		}
	};

	if (can.length > 0) {
		const head = box.createDiv('sheetsmith-compendium-editor-unlisted-head');
		head.createEl('p', { attr: { id }, text: `Entries use ${grouped(can.length)} ${can.length === 1 ? 'name that is' : 'names that are'} not listed here.` });
		if (can.length > 1) {
			drawButton(head, `Add all ${grouped(can.length)}`, () => add(inOrder.map(fresh), [first, last]), main ? 'mod-cta' : '').dataset.key = 'add-all';
		}
	}
	const shownValues = shown.filter(({ condition }) => !condition);
	const shownConditions = shown.filter(({ condition }) => condition);
	if (shownValues.length > 0) drawNames(shownValues);
	if (shownConditions.length > 0) {
		box.createEl('p', {
			text: `Used only in conditions, so ${shownConditions.length === 1 ? 'it may be a field of the record and not a variable' : 'they may be fields of the record and not variables'}:`,
		});
		drawNames(shownConditions);
	}
	for (const { refused } of names) if (refused !== null) box.createEl('p', { text: refused });

	if (shown.length < inOrder.length) {
		const foot = box.createDiv('sheetsmith-compendium-editor-buttons');
		drawButton(foot, `Show all ${grouped(inOrder.length)}`, () => {
			const next = inOrder[shown.length];
			showAll();
			if (next !== undefined) focusKey(into, keyFor(next));
		}).dataset.key = 'show-names';
	}
	if (can.length > 0) drawPlace(box);
}
