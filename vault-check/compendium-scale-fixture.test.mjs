// @vitest-environment happy-dom
/*
 * The second compendium fixture, without the app: that its counts are what the
 * recipe says, and that a sheet over it shows every mark the check looks for.
 */

import { describe, expect, it } from 'vitest';

import { isReplaced } from '../src/parse/compendium';
import { parseLayout } from '../src/parse/layout';
import { systemOf } from '../src/test/compendium-example';
import { openEmberfall, settled } from '../src/test/emberfall-vault';
import { BOOKS, CHARMS, COUNTS, FOLDER, fixtureFiles, LAYOUT, LEVELS, NAMED, NOTE, SPELLS, WRONG } from './compendium-scale-fixture.mjs';

const files = fixtureFiles();
const inFolder = Object.fromEntries(
	Object.entries(files)
		.filter(([path]) => path.startsWith(`${FOLDER}/`))
		.map(([path, text]) => [path.slice(FOLDER.length + 1), text]),
);
const system = systemOf(inFolder);

describe('the fixture of a large compendium', () => {
	it('is the same every time', () => {
		expect(fixtureFiles()).toEqual(files);
	});

	it('has 320 spells nothing replaced, in two books and at the counts it names, and no charm', () => {
		const current = system.entries.filter((entry) => !isReplaced(system, entry.tie));
		expect(system.problems).toEqual([]);
		expect(current).toHaveLength(320);
		expect(COUNTS.slice(0, 3)).toEqual([24, 50, 54]);
		expect(LEVELS.map((_, level) => current.filter(({ values }) => values.get('level') === level).length)).toEqual(COUNTS);
		expect(new Set(current.map(({ book }) => book))).toEqual(new Set(Object.values(BOOKS)));
		expect(new Set(current.map(({ name }) => name)).size).toBe(320);
		expect(system.entries.length - current.length).toBe(3);
		expect(new Set(system.entries.map(({ kind }) => kind))).toEqual(new Set(['spell']));
	});

	it('has a layout of three lists, which its note names', () => {
		const layout = parseLayout(files[LAYOUT]);
		expect(layout.components.map(({ label }) => label)).toEqual(['Armor class', SPELLS, WRONG, CHARMS]);
		expect(files[NOTE].startsWith(`---\nsheet-layout: ${layout.name}\n---\n`)).toBe(true);
	});

	it('shows every mark at one search, and one fault over the list set up wrongly', async () => {
		const { section } = await openEmberfall(files[NOTE].replace('Lamplight at scale', 'Emberfall'), {
			layout: JSON.parse(files[LAYOUT]),
			files: inFolder,
		});
		const picker = () => document.querySelector('.sheetsmith-compendium-picker-modal');
		const all = (selector) => [...picker().querySelectorAll(`.sheetsmith-compendium-picker-${selector}`)];
		section('spells').querySelector('.sheetsmith-record-pick').click();
		await settled();
		expect(all('total')[0].textContent).toBe('320 spells');
		expect(all('faults')).toEqual([]);
		all('switch')[0].querySelector('input').click();
		const search = all('search')[0];
		search.value = 'lantern';
		search.dispatchEvent(new Event('input'));
		await settled();
		const marks = Object.fromEntries(
			all('row').map((row) => [
				row.querySelector('.sheetsmith-compendium-picker-name').textContent,
				[...row.querySelectorAll('.sheetsmith-compendium-picker-mark:not(.sheetsmith-compendium-picker-warning)')].map((mark) => mark.textContent),
			]),
		);
		const guide = `(${BOOKS.guide})`;
		const house = '(House rules)';
		expect(marks).toEqual({
			[NAMED.once.name]: ['On the sheet'],
			[NAMED.typed.name]: ['Same name on the sheet'],
			[NAMED.twice.name]: ['On the sheet 2 times'],
			[NAMED.odd.name]: ['Cost left blank and 1 more'],
			[NAMED.ward.name]: [],
			[NAMED.upgrade.name]: [`On the sheet as Lantern span ${guide}`],
			[NAMED.upgrade.was]: ['On the sheet', `Replaced by Lantern bridge ${house}`],
			[NAMED.both.name]: ['On the sheet', `On the sheet as Lantern post ${guide}`],
			[NAMED.both.was]: ['On the sheet', `Replaced by Lantern tower ${house}`],
			[NAMED.typedNewer.name]: ['Same name on the sheet', `On the sheet as Lantern song ${guide}`],
			[NAMED.typedNewer.was]: ['On the sheet', `Replaced by Lantern choir ${house}`],
		});
		document.body.replaceChildren();

		section('wrong_spells').querySelector('.sheetsmith-record-pick').click();
		await settled();
		expect(all('faults')[0].querySelector('ul').textContent).toBe(
			'Range takes a number, and all 320 spells that have one hold something else. It is left blank on those.',
		);
		expect(all('row')[0].querySelector('.sheetsmith-compendium-picker-value').textContent).toMatch(/^Level \d$/);
	});
});
