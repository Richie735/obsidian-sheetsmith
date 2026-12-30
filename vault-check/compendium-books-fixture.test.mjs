/*
 * The game with twelve books, without the app: that it is what the recipe says, that
 * the plugin reads it so, and that the newer copy of Gull spells comes to one new
 * entry and one changed. That writing one lands on nothing is
 * `compendium-fixture.test.mjs`'s.
 */

import { describe, expect, it } from 'vitest';

import { countSaid, factsOfBooks, holdsSaid, replacesSaid } from '../src/editor/compendium-book-facts';
import { countsOf } from '../src/editor/compendium-kinds';
import { filesOf, isReplaced } from '../src/parse/compendium';
import { idFromName } from '../src/parse/compendium-id';
import { makeEntries, mergeEntries } from '../src/parse/import-entries';
import { readChosen } from '../src/parse/import-file';
import { fitOf, readImportKey, wasChanged } from '../src/parse/import-key';
import { matchSaved } from '../src/parse/import-match';
import { rowsOf } from '../src/parse/import-rows';
import { systemOf } from '../src/test/compendium-example';
import { FOLDER, fixtureFiles, SOURCE, SYSTEM } from './compendium-books-fixture.mjs';
import * as layout from './compendium-editor-layout-fixture.mjs';

const files = fixtureFiles();
const inGame = Object.fromEntries(Object.entries(files).flatMap(([path, text]) => (path.startsWith(`${FOLDER}/`) ? [[path.slice(FOLDER.length + 1), text]] : [])));
const system = systemOf(inGame);
const books = factsOfBooks(system);

describe('the game with twelve books', () => {
	it('is read with nothing wrong in it, in the order of its table', () => {
		expect([system.id, system.name, system.problems]).toEqual([SYSTEM, 'Undertow library', []]);
		expect(books.map((one) => [one.book.name, countSaid(one)])).toEqual([
			['Almanac', '3 entries'],
			['Bell songs', '2 entries'],
			['Core rules', '9 entries'],
			['Deep charts of the outer banks, with soundings', '2 entries'],
			['Empty shelf', '0 entries'],
			['House rules', '3 entries'],
			['Night notes', '2 entries'],
			['Gull relics', '3 entries'],
			['Gull spells', '5 entries'],
			['Old spells', '2 entries, all replaced'],
			['Tide spells', '2 entries'],
			['Wreck list', '1 entry'],
		]);
	});

	it('has the kinds, columns and counts of its table', () => {
		expect(system.kinds.map(({ name, fields }) => [name, fields.filter(({ filter }) => filter).map((one) => one.name)])).toEqual([
			['Spell', ['Level', 'Paths']],
			['Relic', ['Slot']],
			['Feats', ['Tier']],
			['Species', ['Size']],
			['Rumor', []],
			['Creature', ['Level']],
			['Boat', ['Crew']],
			['Vow', ['Rank']],
		]);
		const all = Object.fromEntries(system.kinds.map(({ id }) => [id, system.entries.filter(({ kind }) => kind === id)]));
		expect(Object.entries(all).map(([id, its]) => [id, its.length, its.filter(({ tie }) => isReplaced(system, tie)).length])).toEqual([
			['spell', 22, 4],
			['relic', 9, 1],
			['feats', 0, 0],
			['species', 0, 0],
			['rumor', 3, 0],
			['creature', 0, 0],
			['boat', 0, 0],
			['vow', 0, 0],
		]);
		expect(Object.fromEntries(countsOf(system))).toEqual({ spell: 18, relic: 8, feats: 0, species: 0, rumor: 3, creature: 0, boat: 0, vow: 0 });
	});

	it('replaces what its table says, one book as a whole', () => {
		const said = Object.fromEntries(books.map(({ book }) => [book.name, replacesSaid(system, book.id)]));
		expect(Object.entries(said).filter(([, its]) => its.length > 0)).toEqual([
			['House rules', ['1 in Core rules', '1 in Gull spells']],
			['Tide spells', ['2 in Old spells']],
			['Wreck list', ['1 in Core rules']],
		]);
		expect(holdsSaid(books[2])).toEqual(['6 spells', '2 relics', '1 rumor']);
	});

	it('gives each entry the id the editor would, and Night notes two files', () => {
		expect(system.entries.filter(({ tie, name, kind }) => tie.split('/')[1] !== idFromName(name, kind))).toEqual([]);
		expect(filesOf(system, 'night-notes').map(({ file }) => file)).toEqual(['homebrew/night-notes.sheetbook', 'homebrew/night-notes-more.sheetbook']);
	});

	it('has two books an import made, which count as changed since, and says a newer copy is one new and one changed', () => {
		const roots = Object.fromEntries(Object.entries(inGame).map(([path, text]) => [path, JSON.parse(text)]));
		const signed = Object.entries(roots).filter(([, root]) => root.import !== undefined);
		expect(signed.map(([path, root]) => [path, readImportKey(root.import)?.file, wasChanged(root)])).toEqual([
			['imported/gull-relics.sheetbook', 'gull-relics.json', true],
			['imported/gull-spells.sheetbook', 'gull-spells.json', true],
		]);

		const root = roots['imported/gull-spells.sheetbook'];
		const key = readImportKey(root.import);
		const read = readChosen('gull-spells.json', Buffer.from(files[SOURCE]), 'Sheetsmith compendiums');
		const [list] = read.file.lists.lists;
		expect(fitOf(key, list)).toEqual({ fits: true });
		const spells = system.kinds.find(({ id }) => id === 'spell');
		const rows = rowsOf(list.items, key.name);
		// Every row goes where it went, with nothing to ask.
		expect(matchSaved(rows, spells, key)).toMatchObject({ fresh: [], unfilled: [] });
		const filled = key.fields.map(({ from, to }) => ({ from, field: spells.fields.find(({ id }) => id === to) }));
		const made = makeEntries(list.items, { kind: 'spell', name: key.name, id: key.id, filled }, root.entries);
		expect(mergeEntries({ entries: root.entries, spelled: undefined }, made.entries, { kind: 'spell', filled }, false)).toMatchObject({ added: 1, changed: 1, gone: [], held: 5 });
	});

	it('is the same files at every run, and none of the other game', () => {
		expect(fixtureFiles()).toEqual(files);
		expect(Object.keys(layout.fixtureFiles()).filter((path) => path in files)).toEqual([]);
	});
});
