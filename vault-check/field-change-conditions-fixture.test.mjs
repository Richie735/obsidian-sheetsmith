/*
 * The field change check's fixture, without the app: that it is the recipe's
 * layout and characters, and the ones the pane's own tests press
 * (`src/editor/field-rename-pane.test.ts`), so what the check expects is what
 * those already hold.
 */

import { describe, expect, it } from 'vitest';

import { parseLayout, serialiseLayout } from '../src/parse/layout';
import { BRAN, layoutOf, MIRA } from '../src/test/field-change-sample';
import { sheetOf } from '../src/test/compendium-sheet';
import { fixtureFiles, LAYOUT, NOTE, SECOND } from './field-change-conditions-fixture.mjs';

const files = fixtureFiles();

describe('the field change fixture', () => {
	it('is a layout and two characters on it, and no file of a compendium', () => {
		expect(Object.keys(files)).toEqual([LAYOUT, NOTE, SECOND]);
		expect(parseLayout(files[LAYOUT]).compendium).toBeUndefined();
	});

	it('is the layout and the notes the tests press', () => {
		// As the plugin writes it, so an undo of a rename can put its first bytes back.
		expect(files[LAYOUT]).toBe(serialiseLayout(layoutOf()));
		expect(files[NOTE]).toBe(MIRA);
		expect(files[SECOND]).toBe(BRAN);
	});

	it('groups its spells by level, and has Charged unticked and last', () => {
		const spells = parseLayout(files[LAYOUT]).components.find(({ id }) => id === 'spells');
		expect(spells.groupBy).toBe('Level');
		expect(spells.fields.map(({ key }) => key)).toEqual(['Level', 'Casting time', 'Range', 'Active', 'Modifiers', 'Charged']);
		expect(spells.fields.at(-1)).toEqual({ key: 'Charged', type: 'toggle' });
	});

	it('starts Mira at an armor class of 13', () => {
		expect(sheetOf(parseLayout(files[LAYOUT]), files[NOTE]).value('armor_class')).toBe(13);
	});
});
