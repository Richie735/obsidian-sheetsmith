/*
 * One row of an import: what the file calls a thing, what will be written of it in
 * the example, and one menu for where it goes
 * (`docs/features/compendium-import.md`, **Q2. How nested values are offered**).
 *
 * The example is what the entry will hold and not what the file says, so a wrong
 * match is seen before anything is written. Both it and what is said under it are
 * tied to the menu, so they are heard with it.
 *
 * Everything from the file is shown as text. Nothing here is drawn as markdown.
 */

import { FIELD_TYPE_LABELS } from '../en';
import { KIND_FIELD_TYPES } from '../parse/compendium';
import type { Placement } from '../parse/import-match';
import { SourceRow, tallyOf } from '../parse/import-rows';
import { readAs, SourceValue, valueAt } from '../parse/import-value';
import type { CompendiumKind, KindField, KindFieldType } from '../types';
import { grouped } from '../ui/noun-in-sentence';
import { drawSelectFace } from '../ui/select-face';
import { goneSaid, tooFewSaid, whySaid } from './compendium-import-said';
import { TYPE_SAID } from './compendium-kind-costs';
import { saidValue } from './compendium-page';

/** What is said under an example. `warns` is for what the reader would lose by not reading it. */
export type RowNote = string | { said: string; warns: true };

/** What a row holds, whoever draws it. */
export interface RowContent {
	/** Finds it again after a redraw. */
	key: string;
	label: string;
	/** What the example has, or null where it has nothing. */
	value: string | null;
	/** It is not written, or it is not as it should be. */
	muted: boolean;
	notes: readonly RowNote[];
	/** What is still to be chosen in the menu, or null where it is. A press that needs it marks the row wrong. */
	asks?: string | null;
	/** Draws the menu's options. Null where there is nothing to choose. */
	menu: ((select: HTMLSelectElement) => void) | null;
	onChosen: (value: string) => void;
}

/** A row as it is drawn. */
export interface ImportRow {
	/** Go to its menu. */
	focus: () => void;
	/** Say what it asks for as an error, until it is drawn again. */
	fail: () => void;
}

let drawn = 0;

/** What the three parts of the rows under it are, where they are columns. Each menu is named by its own row all the same. */
export function drawImportHeads(into: HTMLElement): void {
	const heads = into.createDiv('sheetsmith-compendium-import-heads');
	for (const text of ['In the file', 'Example', 'Goes to']) heads.createDiv({ text });
}

export function drawImportRow(into: HTMLElement, { key, label, value, muted, notes, asks = null, menu, onChosen }: RowContent): ImportRow {
	const id = `sheetsmith-compendium-import-${++drawn}`;
	const row = into.createDiv({ cls: 'sheetsmith-compendium-import-row', attr: { 'data-field': key } });
	row.createEl(menu === null ? 'div' : 'label', { cls: 'sheetsmith-compendium-import-label', text: label, attr: menu === null ? {} : { for: id } });
	const says = row.createDiv({ cls: 'sheetsmith-compendium-import-says', attr: { id: `${id}-says` } });
	const shown = says.createDiv({ cls: 'sheetsmith-compendium-import-value', text: value ?? 'Nothing in this entry' });
	shown.toggleClass('sheetsmith-compendium-import-muted', muted || value === null);
	for (const note of notes) {
		const warns = typeof note !== 'string';
		says.createDiv({ cls: 'sheetsmith-compendium-import-note', text: warns ? note.said : note }).toggleClass('sheetsmith-compendium-import-warns', warns);
	}
	const asked = asks === null ? null : says.createDiv({ cls: 'sheetsmith-compendium-import-note', text: asks });
	if (menu === null) return { focus: () => undefined, fail: () => undefined };
	const select = row.createEl('select', { cls: 'dropdown', attr: { id, 'aria-describedby': `${id}-says` } });
	menu(select);
	drawSelectFace(select);
	select.addEventListener('change', () => onChosen(select.value));
	return {
		focus: () => select.focus(),
		fail: () => {
			asked?.addClass('sheetsmith-compendium-import-wrong');
			select.setAttribute('aria-invalid', 'true');
		},
	};
}

/** A value of the file as a field of this type has it, or why it has not. */
export function exampleOf(source: SourceValue, type: KindFieldType): { value: string | null; fits: boolean } {
	const read = readAs(source, type);
	if (read.state === 'empty') return { value: null, fits: true };
	if (read.state === 'value') {
		// An item a line, since one of a list may be a sentence with commas of its own.
		if (Array.isArray(read.value)) return { value: read.value.join('\n'), fits: true };
		return { value: typeof read.spelled === 'string' ? read.spelled : saidValue(read.value), fits: true };
	}
	const text = readAs(source, 'prose');
	return { value: text.state === 'value' ? `"${saidValue(text.value)}" is not ${TYPE_SAID[type]}` : 'Nested too deeply to be read', fits: false };
}

/** The type a row's values are read as where it goes. */
function typeAt(placement: Placement, row: SourceRow, fields: readonly KindField[]): KindFieldType {
	if (placement.to === 'new') return placement.type;
	const field = placement.to === 'field' ? fields.find(({ id }) => id === placement.id) : undefined;
	return field?.type ?? row.type;
}

/** What is said under the example of a row. `entries` is how many there are. */
function notesOf(row: SourceRow, placement: Placement, type: KindFieldType, entries: number, kind: CompendiumKind | null): readonly RowNote[] {
	const { length } = row.values;
	const { unfit, unsaid } = tallyOf(row.values, type);
	const each = row.values.some(({ value }) => Array.isArray(value));
	const named = kind?.name ?? 'the kind';
	return [
		...(length < entries && length > 0 ? [`In ${grouped(length)} of ${grouped(entries)}`] : []),
		...(unsaid === null ? [] : [unsaid === 'names' ? (each ? 'Only the name of each' : 'Only its name') : each ? 'Only the name and text of each' : 'Only its name and text']),
		...(unfit === 0 || placement.to === 'out'
			? []
			: [{ said: `${grouped(unfit)} of ${grouped(length)} ${unfit === 1 ? 'does not fit and is' : 'do not fit and are'} left out`, warns: true as const }]),
		...(placement.to !== 'out' || placement.tooFew === undefined ? [] : [tooFewSaid(placement.tooFew, length)]),
		...(placement.to !== 'out' || placement.gone === undefined ? [] : [goneSaid(placement.gone, named)]),
		...(placement.to !== 'out' || placement.why === undefined ? [] : [whySaid(placement.why, named)]),
	];
}

const valueOf = (placement: Placement): string =>
	placement.to === 'out' ? 'out' : placement.to === 'field' ? `field ${placement.id}` : `new ${placement.type}`;

function placementFrom(value: string): Placement {
	const [to, rest = ''] = [value.slice(0, value.indexOf(' ')), value.slice(value.indexOf(' ') + 1)];
	if (to === 'field') return { to: 'field', id: rest };
	const type = KIND_FIELD_TYPES.find((one) => one === rest);
	return to === 'new' && type !== undefined ? { to: 'new', type } : { to: 'out' };
}

export interface FieldRowOptions {
	row: SourceRow;
	/** Finds it again after a redraw. A key of the file would not do in a selector. */
	at: number;
	placement: Placement;
	/** The kind the entries go into, or null for a new one. */
	kind: CompendiumKind | null;
	/** The fields of it that some row fills, by id. */
	taken: ReadonlySet<string>;
	/** The entry shown as the example. */
	example: SourceValue | undefined;
	entries: number;
	onPlaced: (placement: Placement) => void;
}

/** The row of one thing the file holds, with where it may go. */
export function drawFieldRow(into: HTMLElement, { row, at, placement, kind, taken, example, entries, onPlaced }: FieldRowOptions): void {
	const fields = kind?.fields ?? [];
	const type = typeAt(placement, row, fields);
	const { value, fits } = example === undefined ? { value: null, fits: true } : exampleOf(valueAt(example, row.from), type);
	const own = placement.to === 'field' ? placement.id : null;
	drawImportRow(into, {
		key: `row-${at}`,
		label: row.label,
		value,
		muted: placement.to === 'out' || !fits,
		notes: notesOf(row, placement, type, entries, kind),
		menu: (select) => {
			select.createEl('option', { value: 'out', text: 'Leave out' });
			if (kind !== null && fields.length > 0) {
				const group = select.createEl('optgroup', { attr: { label: kind.name } });
				for (const { id, name } of fields) {
					group.createEl('option', { value: `field ${id}`, text: name }).disabled = id !== own && taken.has(id);
				}
			}
			const more = select.createEl('optgroup', { attr: { label: 'New field' } });
			for (const one of KIND_FIELD_TYPES) more.createEl('option', { value: `new ${one}`, text: `New: ${FIELD_TYPE_LABELS[one]}` });
			select.value = valueOf(placement);
		},
		onChosen: (chosen) => onPlaced(placementFrom(chosen)),
	});
}
