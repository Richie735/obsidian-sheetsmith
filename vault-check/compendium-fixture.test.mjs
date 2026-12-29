// @vitest-environment happy-dom
/*
 * The compendium check's fixture, without the app: that it is what the recipe
 * says, that the plugin reads it as the check expects, and that writing it
 * never lands on a file already there.
 */

import { mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { parseLayout } from '../src/parse/layout';
import { systemOf } from '../src/test/compendium-example';
import { openEmberfall, settled } from '../src/test/emberfall-vault';
import { CORE_RULES, FOLDER, fixtureFiles, inVault, LAYOUT, NOTE, TWO_PICKS, writeFixture } from './compendium-fixture.mjs';

const files = fixtureFiles();
const inFolder = Object.fromEntries(
	Object.entries(files)
		.filter(([path]) => path.startsWith(`${FOLDER}/`))
		.map(([path, text]) => [path.slice(FOLDER.length + 1), text]),
);

describe('the compendium fixture', () => {
	it('holds the documented files and one broken one, which is the only problem', () => {
		const system = systemOf(inFolder);
		expect(system.entries).toHaveLength(10);
		expect(system.problems.map(({ file }) => file)).toEqual(['broken.json']);
	});

	it('adds a list with no switch and no modifier field to the documented layout', () => {
		const layout = parseLayout(files[LAYOUT]);
		expect(layout.name).toBe('Compendium variations');
		expect(layout.components.map(({ label }) => label)).toEqual(['Abilities', 'Armor class', 'Spells', 'Knacks', 'Loose spells']);
	});

	it('names that layout from its note', () => {
		expect(files[NOTE].startsWith(`---\nsheet-layout: ${parseLayout(files[LAYOUT]).name}\n---\n`)).toBe(true);
	});

	it('gains exactly the two picks the check expects', async () => {
		// The double keeps its one layout under this name.
		const note = files[NOTE].replace('Compendium variations', 'Emberfall');
		const { section, text } = await openEmberfall(note, {
			layout: JSON.parse(files[LAYOUT]),
			files: inFolder,
		});
		const before = text();
		expect(before).toBe(note);
		section('spells').querySelector('.sheetsmith-record-pick').click();
		await settled();
		for (const row of document.querySelectorAll('.sheetsmith-compendium-picker-row')) {
			const name = row.querySelector('.sheetsmith-compendium-picker-name').textContent;
			if (name === 'Cinder lash' || name === 'Lantern ward') row.querySelector('input').click();
		}
		document.querySelector('.sheetsmith-compendium-picker-add').click();
		await settled();
		expect(text()).toBe(before + TWO_PICKS);
	});
});

describe('writing the fixture', () => {
	let vault;
	beforeEach(() => (vault = mkdtempSync(join(tmpdir(), 'sheetsmith-fixture-'))));
	afterEach(() => rmSync(vault, { recursive: true, force: true }));

	it('writes every file, then refuses to write over any of them', () => {
		expect(writeFixture(vault, files)).toEqual(Object.keys(files));
		expect(readFileSync(join(vault, NOTE), 'utf8')).toBe(files[NOTE]);
		expect(() => writeFixture(vault, files)).toThrow(NOTE);
	});

	it('is found where the vault converted it, and else where the recipe puts it', () => {
		expect([inVault(CORE_RULES, vault), inVault(CORE_RULES, undefined)]).toEqual([CORE_RULES, CORE_RULES]);
		writeFixture(vault, files);
		expect(inVault(CORE_RULES, vault)).toBe(CORE_RULES);
		const converted = `${FOLDER}/core-rules.sheetbook`;
		renameSync(join(vault, CORE_RULES), join(vault, converted));
		expect([inVault(CORE_RULES, vault), inVault(NOTE, vault)]).toEqual([converted, NOTE]);
	});

	it('writes none where one is taken', () => {
		writeFixture(vault, { [LAYOUT]: 'mine' });
		expect(() => writeFixture(vault, files)).toThrow('Nothing was written');
		expect(readFileSync(join(vault, LAYOUT), 'utf8')).toBe('mine');
		expect(() => readFileSync(join(vault, NOTE))).toThrow();
	});
});
