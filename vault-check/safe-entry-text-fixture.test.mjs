// @vitest-environment happy-dom
/*
 * The safe entry text check's fixture, without the app: that each form does
 * something as typed and nothing as an entry's, and that picking gives exactly
 * what the check expects. That writing one lands on nothing is
 * `compendium-fixture.test.mjs`'s.
 */

import { describe, expect, it } from 'vitest';

import { changeNotes } from '../src/compendium-prose';
import { changesTogether } from '../src/parse/safe-text-changes';
import { safeName, safeText } from '../src/parse/safe-text';
import { systemOf } from '../src/test/compendium-example';
import { openEmberfall, settled } from '../src/test/emberfall-vault';
import { liveIn } from '../src/test/markdown-reader';
import { controls, entries, FOLDER, fixtureFiles, LAYOUT, NOTE, picked, SAID } from './safe-entry-text-fixture.mjs';

const values = { port: 47123, run: 'test' };
const files = fixtureFiles(values);
const inFolder = Object.fromEntries(
	Object.entries(files)
		.filter(([path]) => path.startsWith(`${FOLDER}/`))
		.map(([path, text]) => [path.slice(FOLDER.length + 1), text]),
);
/** The forms no reader of markdown alone sees run: they are there for what the app does with them. */
const QUIET = ['blocks-indented', 'blocks-one-line', 'blocks-footnote', 'pictures-vault', 'references-vault'];

describe('the safe entry text fixture', () => {
	it('is a compendium with no problem in it', () => {
		const system = systemOf(inFolder);
		expect(system.problems).toEqual([]);
		expect(system.entries).toHaveLength(9);
	});

	it('holds forms that run or load as typed', () => {
		for (const { group, forms } of controls(values)) {
			if (group === 'Named' || group === 'Plain') continue;
			for (const { id, text } of forms) expect({ id, live: liveIn(text).length > 0 }).toEqual({ id, live: !QUIET.includes(id) });
		}
	});

	it('has no form that takes in another, where a check looks for each by its own address', () => {
		for (const { group, forms } of controls(values)) {
			const alone = forms.flatMap(({ text }) => liveIn(text));
			const together = liveIn(forms.map(({ text }) => text).join('\n\n'));
			expect({ group, missing: alone.filter((one) => !together.includes(one)) }).toEqual({ group, missing: [] });
		}
	});

	it('does nothing as an entry, and leaves a link where a check looks for one', () => {
		for (const { group, name, forms, raw } of entries(values)) {
			const safe = safeText(raw);
			expect({ group, live: liveIn(`### ${safeName(name).text}\n\n${safe.text}`) }).toEqual({ group, live: [] });
			for (const { id, link } of forms) {
				const left = new RegExp(`(\\]\\(|href=")http://127\\.0\\.0\\.1:47123/entry/${id}-test`).test(safe.text);
				if (link) expect({ id, left }).toEqual({ id, left: true });
			}
			expect({ group, said: changeNotes(changesTogether(safe.changes, safeName(name).changes)) }).toEqual({ group, said: SAID[group] });
		}
	});

	it('has halves that do nothing until the layout joins them', () => {
		const { first, second } = JSON.parse(inFolder['strays.json']).entries.find(({ id }) => id === 'halves').fields;
		for (const half of [first, second]) expect(changeNotes(safeText(half).changes)).toEqual([]);
	});

	it('says what the check expects in each preview, and gains exactly its picks', async () => {
		// The double keeps its one layout under this name.
		const note = files[NOTE].replace('sheet-layout: Safe entry text', 'sheet-layout: Emberfall');
		const { section, text } = await openEmberfall(note, { layout: JSON.parse(files[LAYOUT]), files: inFolder });
		expect(text()).toBe(note);
		section('scraps').querySelector('.sheetsmith-record-pick').click();
		await settled();
		for (const { group, name } of entries(values)) {
			const rows = [...document.querySelectorAll('.sheetsmith-compendium-picker-row')];
			const row = rows.find((one) => one.querySelector('.sheetsmith-compendium-picker-name').textContent === name);
			row.querySelector('button').click();
			expect([...document.querySelectorAll('.sheetsmith-compendium-said li')].map((el) => el.textContent)).toEqual(SAID[group]);
			row.querySelector('input').click();
		}
		document.querySelector('.sheetsmith-compendium-picker-add').click();
		await settled();
		expect(text()).toBe(note + picked({ safeName, safeText }, values));
	});
});
