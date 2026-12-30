/*
 * What opens under a row of the compendium picker: the record as it will be written
 * (`docs/features/compendium.md`, **The preview**).
 *
 * It draws the record it is handed and works nothing out, so what is read here is
 * what is added.
 */

import type { App, Component } from 'obsidian';
import { changeNotes, drawInertProse, drawSaid } from './compendium-prose';
import type { PickedRecord } from './types';

export interface PreviewOf {
	record: PickedRecord;
	book: string;
	/** What the entry says that no field of the list takes, each a name and its words. */
	also: readonly string[];
	/** The key of the field whose group is above the row, so its value is not said again. */
	heading: string | null;
}

/** Draw it, and answer once the text has been drawn too, which is after everything else. */
export function drawPickerPreview(app: App, into: HTMLElement, { record, book, also, heading }: PreviewOf, owner: Component): Promise<void> {
	drawSaid(into, [...record.said, ...changeNotes(record.changed)]);
	const fields = into.createEl('dl', 'sheetsmith-compendium-picker-fields');
	const shown = record.shown.filter(({ key }) => heading === null || key !== heading);
	for (const { label, text } of [...shown, { label: 'Book', text: book }]) {
		const field = fields.createDiv('sheetsmith-compendium-picker-field');
		field.createEl('dt', { text: label });
		field.createEl('dd', { text });
	}
	if (also.length > 0) {
		into.createDiv({ cls: 'sheetsmith-compendium-picker-also', text: `Also in the compendium: ${also.join(' · ')}` });
	}
	if (record.does.length > 0) {
		const does = into.createEl('ul', 'sheetsmith-compendium-picker-does');
		for (const text of record.does) does.createEl('li', { text });
	}
	if (record.body === '') return Promise.resolve();
	const prose = into.createDiv('sheetsmith-compendium-picker-prose');
	return drawInertProse(app, { text: record.body, changes: record.changed }, prose, owner);
}
