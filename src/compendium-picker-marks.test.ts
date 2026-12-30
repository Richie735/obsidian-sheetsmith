import { describe, expect, it } from 'vitest';
import { OnTheSheet } from './compendium-picker-marks';
import { entryFor } from './parse/compendium';
import { EMBERFALL_FILES, systemOf } from './test/compendium-example';

/* What a list says of an entry, shown and heard. How a row draws it is the picker's own test's. */

const SYSTEM = systemOf(EMBERFALL_FILES);
const LASH = 'core-revised/cinder-lash';
const OLD = 'core-rules/ember-lash';
const AS_OLD = 'On the sheet as Ember lash (Core rules)';

function said(ties: readonly string[], names: readonly string[] = []) {
	const entry = entryFor(SYSTEM, LASH);
	if (entry === null) throw new Error('no entry');
	const sheet = new OnTheSheet(ties, names);
	const { label, earlier, heard, warned } = sheet.marks(entry, SYSTEM);
	return { has: sheet.has(entry), label: label?.said ?? null, earlier: earlier?.said ?? null, heard: heard.join('. '), warned: warned.join('. ') };
}

describe('what the list says of an entry', () => {
	it.each([
		['nothing of it', [], [], false, null, null, '', ''],
		['it', [LASH], [], true, 'On the sheet', null, 'On the sheet', 'On the sheet, adds another'],
		['it, by another case', [LASH.toUpperCase()], [], true, 'On the sheet', null, 'On the sheet', 'On the sheet, adds another'],
		['it three times', [LASH, LASH, LASH], [], true, 'On the sheet 3 times', null, 'On the sheet 3 times', 'On the sheet 3 times, adds another'],
		['its name', [], ['cinder LASH'], true, 'Same name on the sheet', null, 'Same name on the sheet', 'Same name on the sheet, adds another'],
		['it and its name', [LASH], ['Cinder lash'], true, 'On the sheet', null, 'On the sheet', 'On the sheet, adds another'],
		// It may be the upgrade of what is there, so that alone is no warning.
		['what it replaced', [OLD], [], false, null, AS_OLD, AS_OLD, AS_OLD],
		[
			'it and what it replaced',
			[OLD, LASH],
			[],
			true,
			'On the sheet',
			AS_OLD,
			'On the sheet, and as Ember lash (Core rules)',
			'On the sheet, and as Ember lash (Core rules), adds another',
		],
		[
			'its name and what it replaced',
			[OLD],
			['Cinder lash'],
			true,
			'Same name on the sheet',
			AS_OLD,
			`${AS_OLD}. Same name on the sheet`,
			`${AS_OLD}. Same name on the sheet, adds another`,
		],
	])('where it holds %s', (_what, ties, names, has, label, earlier, heard, warned) => {
		expect(said(ties, names)).toEqual({ has, label, earlier, heard, warned });
	});
});
