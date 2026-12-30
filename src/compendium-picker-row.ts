/*
 * One row of the compendium picker: a checkbox, and a button that holds everything
 * else (`docs/features/compendium.md`, **A row**).
 *
 * **One set of parts for a wide window and a narrow one.** The stylesheet lays them
 * out as columns or as two lines, so a row never has to be drawn again for a width.
 *
 * **What a tick changes is laid out both ways at once, in one place.** The longer
 * always has its room, so a tick moves nothing, and the row's class says which is
 * seen.
 */

import { setIcon } from 'obsidian';
import { ADDS_ANOTHER, Mark, SheetMarks } from './compendium-picker-marks';
import { drawEntryCheck } from './ui/entry-check';

/** What a row says of its entry. */
export interface RowWords {
	name: string;
	/** A place for each column, empty where the entry has no value for it. */
	fields: readonly string[];
	book: string;
	marks: SheetMarks;
	/** What stands in its place now, where something does. */
	replaced: string | null;
	/** What a pick of it would leave out. */
	wrong: string | null;
}

/** A drawn row, and the parts of it that are pressed or filled later. */
export interface PickerRow {
	el: HTMLElement;
	box: HTMLInputElement;
	button: HTMLButtonElement;
	preview: HTMLElement;
}

const WARNING = 'alert-triangle';

/** An icon and its words. */
function drawMark(into: HTMLElement, { icon, said, brief = said }: Mark, cls = ''): HTMLElement {
	const mark = into.createSpan('sheetsmith-compendium-picker-mark');
	if (cls !== '') mark.addClass(cls);
	const glyph = mark.createSpan({ cls: 'sheetsmith-compendium-picker-mark-icon', attr: { 'aria-hidden': 'true' } });
	setIcon(glyph, icon);
	const words = mark.createSpan({ text: brief });
	// Drawn at every width, and the stylesheet leaves it out of a narrow window. What is
	// heard is never read from here: the row's controls have a name and a description.
	if (brief !== said) words.createSpan({ cls: 'sheetsmith-compendium-picker-wide-words', text: said.slice(brief.length) });
	return mark;
}

/** The same place as it rests and as it is once the row is ticked. */
function drawFaces(into: HTMLElement, resting: Mark, ticked: Mark): HTMLElement {
	const faces = into.createSpan('sheetsmith-compendium-picker-faces');
	drawMark(faces, resting, 'sheetsmith-compendium-picker-resting');
	drawMark(faces, ticked, 'sheetsmith-compendium-picker-warning');
	return faces;
}

export function drawPickerRow(into: HTMLElement, id: string, words: RowWords): PickerRow {
	const { name, fields, book, marks, replaced, wrong } = words;
	const el = into.createEl('li', 'sheetsmith-compendium-picker-row');
	const line = el.createDiv('sheetsmith-compendium-picker-line');
	const { box } = drawEntryCheck(line, 'sheetsmith-compendium-picker-check');
	const button = line.createEl('button', 'sheetsmith-compendium-picker-open');
	button.setAttribute('aria-expanded', 'false');
	button.setAttribute('aria-controls', `${id}-preview`);
	// Both are the entry's, so both say it: the name, what a reader tells it by, the book.
	const said = [name, ...fields.filter((text) => text !== ''), book].join(', ');
	box.setAttribute('aria-label', said);
	button.setAttribute('aria-label', said);

	const head = button.createSpan('sheetsmith-compendium-picker-head');
	head.createSpan({ cls: 'sheetsmith-compendium-picker-name', text: name });
	if (marks.label !== null) {
		drawFaces(head, marks.label, ADDS_ANOTHER).addClass('sheetsmith-compendium-picker-label');
		el.addClass('sheetsmith-compendium-picker-here');
	}
	const facts = button.createSpan('sheetsmith-compendium-picker-facts');
	// No place for none of them: an empty one would take the book's column.
	const values = fields.length === 0 ? null : facts.createSpan('sheetsmith-compendium-picker-values');
	for (const text of fields) values?.createSpan({ cls: 'sheetsmith-compendium-picker-value', text });
	facts.toggleClass('sheetsmith-compendium-picker-bare', fields.every((text) => text === ''));
	facts.createSpan({ cls: 'sheetsmith-compendium-picker-book', text: book });
	const chevron = button.createSpan({ cls: 'sheetsmith-compendium-picker-chevron', attr: { 'aria-hidden': 'true' } });
	setIcon(chevron, 'chevron-right');

	/** A line under the row's own that asks for more notice once the row is ticked. */
	const turning = (mark: Mark): void => {
		const faces = drawFaces(button, mark, { icon: WARNING, said: mark.said });
		faces.addClass('sheetsmith-compendium-picker-under');
		faces.lastElementChild?.addClass('sheetsmith-compendium-picker-warns');
	};
	if (marks.earlier !== null) turning(marks.earlier);
	if (replaced !== null) turning({ icon: 'arrow-right', said: replaced });
	if (wrong !== null) {
		drawMark(button, { icon: WARNING, said: wrong }, 'sheetsmith-compendium-picker-under').addClass('sheetsmith-compendium-picker-warns');
	}

	// The resting words whether or not they are seen: a description that changed with
	// the tick would be read out beside the live message. In an element of their own,
	// hidden, since lines named by id are read with no stop between.
	const describe = (control: HTMLElement, part: string, lines: readonly (string | null)[]): void => {
		const held = lines.filter((one) => one !== null);
		if (held.length === 0) return;
		line.createSpan({ text: held.join('. '), attr: { id: `${id}-${part}`, hidden: '' } });
		control.setAttribute('aria-describedby', `${id}-${part}`);
	};
	describe(box, 'said', [...marks.heard, wrong]);
	describe(button, 'told', [...marks.heard, replaced, wrong]);

	const preview = el.createDiv('sheetsmith-compendium-picker-preview');
	preview.id = `${id}-preview`;
	preview.hidden = true;
	return { el, box, button, preview };
}
