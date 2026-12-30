// @vitest-environment happy-dom
import { Component } from 'obsidian';
import { beforeEach, describe, expect, it } from 'vitest';
import { drawPickerPreview, PreviewOf } from './compendium-picker-preview';
import { NO_CHANGES } from './parse/safe-text-changes';
import { App } from './test/obsidian-stub';
import type { PickedRecord } from './types';

const RECORD: PickedRecord = {
	tie: 'core/bless',
	name: 'Bless',
	fields: {},
	body: '',
	shown: [
		{ label: 'Level', text: '1st', key: 'Level' },
		{ label: 'Range', text: 'Near', key: 'Range' },
	],
	does: [],
	said: [],
	changed: NO_CHANGES,
	mark: null,
};
let into: HTMLElement;

beforeEach(() => {
	into = document.createElement('div');
	document.body.replaceChildren(into);
});

async function drawn(more: Partial<PickedRecord> = {}, about: Partial<PreviewOf> = {}): Promise<string[]> {
	await drawPickerPreview(new App() as never, into, { record: { ...RECORD, ...more }, book: 'Core', also: [], heading: null, ...about }, new Component());
	return Array.from(into.children).map((part) => `${part.className.replace(/sheetsmith-compendium-(picker-)?/g, '')}: ${part.textContent}`);
}

describe('drawPickerPreview', () => {
	it('goes from what is left out to the text, in the order it is read', async () => {
		expect(
			await drawn(
				{ said: ['Range is left blank.'], does: ['Adds 1 to Speed', 'Adds 2 to Luck'], body: 'Prose.' },
				{ also: ['School Abjuration', 'Classes Cleric, Wizard'] },
			),
		).toEqual([
			'said: Range is left blank.',
			'fields: Level1stRangeNearBookCore',
			'also: Also in the compendium: School Abjuration · Classes Cleric, Wizard',
			'does: Adds 1 to SpeedAdds 2 to Luck',
			'prose: Prose.',
		]);
	});

	it('leaves out the field its heading says, and every part there is nothing for', async () => {
		expect(await drawn({}, { heading: 'Level' })).toEqual(['fields: RangeNearBookCore']);
	});
});
