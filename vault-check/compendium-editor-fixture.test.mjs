/*
 * The compendium editor check's fixture, without the app: that it is what the
 * recipe says, and that the plugin reads it as the checks expect. That writing
 * one lands on nothing is `compendium-fixture.test.mjs`'s.
 */

import { describe, expect, it } from 'vitest';

import { parseLayout } from '../src/parse/layout';
import { systemOf } from '../src/test/compendium-example';
import { FOLDER, fixtureFiles, LATIN, LAYOUT, MADE, MARKED, MORE, MY_TABLE, NOTE, OWN, SYSTEM } from './compendium-editor-fixture.mjs';

const files = fixtureFiles();
/** What the app hands over: its bytes as UTF-8, whatever they are, less a byte order mark. */
const read = (path) => Buffer.from(files[path]).toString('utf8').replace(/^\uFEFF/, '');

describe('the compendium editor fixture', () => {
	it('holds two files that cannot be read as a book, and names them and the undeclared field', () => {
		const inFolder = Object.keys(files).filter((path) => path.startsWith(`${FOLDER}/`));
		const system = systemOf(Object.fromEntries(inFolder.map((path) => [path.slice(FOLDER.length + 1), read(path)])));
		expect(system.id).toBe(SYSTEM);
		expect(system.problems.map(({ file }) => file).sort()).toEqual([
			'homebrew/broken.json',
			'homebrew/my-table.json',
			'homebrew/no-list.json',
		]);
		expect(system.problems.find(({ file }) => file === 'homebrew/my-table.json')?.said).toContain('"mood"');
		expect(system.entries.filter(({ tie }) => OWN.includes(tie.split('/')[0])).map(({ name }) => name).sort()).toEqual([
			'Chalk oath',
			'Glass oath',
			'Salt oath',
			'Tide step, the long way',
			'\uFFFDclat',
		]);
	});

	it('keeps each file in the form it is there for', () => {
		expect(read(MY_TABLE)).toContain('"level": 2.0,');
		const { page, fields } = JSON.parse(read(MY_TABLE)).entries[0];
		expect([page, fields.mood]).toEqual([12, 'grim']);
		expect(read(MORE).replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
		expect(read(MORE).endsWith('}')).toBe(true);
		expect(files[LATIN].includes(0xc9)).toBe(true);
		expect([...Buffer.from(files[MARKED]).subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
	});

	it('leaves the game a check makes to that check', () => {
		expect(Object.keys(files).filter((path) => path.startsWith(MADE.folder))).toEqual([]);
		const spells = parseLayout(files[LAYOUT]).components.find(({ type, compendiumKind }) => type === 'record-set' && compendiumKind === 'spell');
		expect(spells?.fields.some(({ key }) => key === 'Range')).toBe(true);
	});

	it('has a layout for its game, named by the note', () => {
		const layout = parseLayout(files[LAYOUT]);
		expect(layout.compendium.system).toBe(SYSTEM);
		// The check of a new game puts that game's id in its place.
		expect(files[LAYOUT].split(`"system": "${SYSTEM}"`)).toHaveLength(2);
		expect(files[NOTE].startsWith(`---\nsheet-layout: ${layout.name}\n---\n`)).toBe(true);
	});
});
