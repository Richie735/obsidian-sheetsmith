import { describe, expect, it } from 'vitest';
import { DeclaringFolder, usesOf } from './compendium-folder';
import { inPathOrder } from './compendium-file';

const game = (called: string, name = 'Emberfall', id = 'emberfall'): DeclaringFolder => ({ called, id, name });
const broken = (called: string, text = '{ "system": { "id": "emberfall"'): { file: string; text: string } => ({ file: `${called}/system.sheetbook`, text });

/** What becomes of each folder, given in any order and asked by path as `Compendiums` does. */
function becomes(folders: readonly DeclaringFolder[], unread: Parameters<typeof usesOf>[1] = []): Record<string, string> {
	const uses = usesOf(inPathOrder(folders, ({ called }) => called), unread);
	return Object.fromEntries([...uses].map(([{ called }, use]) => [called, use.is === 'left' ? use.by.called : use.is === 'held' ? `held by ${use.by.file}` : 'used']));
}
const opens = (...folders: readonly DeclaringFolder[]): string[] =>
	Object.entries(becomes(folders)).filter(([, is]) => is === 'used').map(([called]) => called);

describe('which folder of a game opens', () => {
	it.each<[string, string, DeclaringFolder[]]>([
		['under another name that comes first', 'Emberfall', [game('Emberfall'), game('Backup'), game('Copy of Emberfall')]],
		['several, numbered and not', 'Emberfall', [game('Emberfall'), game('Emberfall 1'), game('Emberfall 1 1'), game('Archive'), game('Zephyr')]],
		['in any letter case', 'EMBERFALL', [game('EMBERFALL'), game('backup')]],
		['with a sign before the original\'s name', 'Emberfall', [game('_Emberfall'), game('Emberfall')]],
		['of a game with signs in its name', 'Emberfall The sea', [game('Backup', 'Emberfall: The sea?', 'emberfall-the-sea'), game('Emberfall The sea', 'Emberfall: The sea?', 'emberfall-the-sea')]],
		['of a game with no letter in its name', '!!!', [game('!!', '!!!', 'game'), game('!!!', '!!!', 'game')]],
		['of a game whose id is written another way', 'DnD 5e', [game('Backup', 'Fifth', 'dnd_5e'), game('DnD 5e', 'Fifth', 'dnd_5e')]],
		['of a game given another name', 'Emberfall', [game('Emberfall', 'Saltmarsh'), game('Backup', 'Saltmarsh'), game('_Emberfall', 'Saltmarsh')]],
		['of a game given another name, folder and all', 'Saltmarsh', [game('Saltmarsh', 'Saltmarsh'), game('Backup', 'Saltmarsh')]],
		['called what the game is now', 'Zephyr', [game('Zephyr', 'Alder', 'zephyr'), game('Alder', 'Alder', 'zephyr')]],
		['of a game with an id written by hand', 'Dungeons and Dragons', [game('Dungeons and Dragons', 'Dungeons and Dragons', '5e'), game('Backup', 'Dungeons and Dragons', '5e')]],
		['of a game whose name starts with a sign', '🔥 Emberfall', [game('🔥 Emberfall', '🔥 Emberfall'), game('Emberfall', '🔥 Emberfall'), game('Backup', '🔥 Emberfall')]],
		['of one whose name started with a sign', '🔥 Emberfall', [game('🔥 Emberfall', 'Saltmarsh'), game('Backup', 'Saltmarsh')]],
		['of one whose name had signs around it', '¡Arriba!', [game('¡Arriba!', 'Saltmarsh', 'arriba'), game('Backup', 'Saltmarsh', 'arriba')]],
		['given a name of its own in its file too', 'Emberfall', [game('Dark Emberfall', 'Dark Emberfall'), game('Emberfall')]],
		['named for the name the game has now', 'Emberfall', [game('Archive', 'Archive'), game('Emberfall', 'Saltmarsh')]],
		['of a game whose id had a number added', 'Emberfall', [game('Emberfall', 'Emberfall', 'emberfall-2'), game('Backup', 'Emberfall', 'emberfall-2'), game('Emberfall 2', 'Emberfall', 'emberfall-2')]],
		['the same, given another name', 'Emberfall', [game('Emberfall', 'Saltmarsh', 'emberfall-2'), game('Backup', 'Saltmarsh', 'emberfall-2')]],
		['of a game with a number in its name', 'Level 2', [game('Level 2', 'Level 2', 'level-2'), game('Level', 'Level 2', 'level-2'), game('Level 2 1', 'Level 2', 'level-2'), game('Backup', 'Level 2', 'level-2')]],
		['of a game with a number in its name, given another', 'Level 2', [game('Level 2', 'Saltmarsh', 'level-2'), game('Backup', 'Saltmarsh', 'level-2')]],
		['of a game whose name got a sign since', 'Emberfall', [game('Emberfall', 'Emberfall!'), game('Backup', 'Emberfall!')]],
		['of a game whose own number is one no id is given', 'Ward 1', [game('Ward 1', 'Saltmarsh', 'ward-1'), game('Ward', 'Saltmarsh', 'ward-1')]],
	])('is the original, beside a copy %s', (_, original, folders) => {
		expect(opens(...folders)).toEqual([original]);
		expect(opens(...[...folders].reverse())).toEqual([original]);
	});

	it('is a copy once the original is gone', () => {
		for (const called of ['Backup', 'Emberfall 1']) expect(opens(game(called))).toEqual([called]);
	});

	it.each<[string, DeclaringFolder[]]>([
		['none is named for the game', [game('Backup'), game('Zephyr')]],
		['one is numbered, as a backup that was gone back to is', [game('Emberfall 1'), game('Safe')]],
		['one is numbered, and its copy goes on from the game\'s name', [game('Emberfall 1'), game('Emberfall backup')]],
		['one is numbered, and the other may be the original', [game('Emberfall 1'), game('Old Emberfall')]],
		['one has a year', [game('Emberfall 2024'), game('Old backup')]],
		['both are numbered', [game('Emberfall 1'), game('Emberfall 2')]],
		['a copy was given a name in its file too', [game('Alpha', 'My homebrew', 'core'), game('Beta', 'Beta', 'core')]],
		['the same, and the id is no word of either', [game('DnD', 'Dungeons and Dragons', '5e'), game('Homebrew', 'Homebrew', '5e')]],
		['the same, and the id was made from both', [game('The Old Sea', 'Saltmarsh', 'the-old-sea'), game('The-Old-Sea', 'The-Old-Sea', 'the-old-sea')]],
		['the id may have had its number added or not', [game('Emberfall', 'Saltmarsh', 'emberfall-2'), game('Emberfall 2', 'Saltmarsh', 'emberfall-2')]],
		['one starts with a sign that the game has not', [game('Old Emberfall'), game('⭐ Emberfall')]],
		['the same, and it comes first', [game('_Emberfall'), game('Old Emberfall')]],
		['one has the number that was added to the id', [game('Emberfall 1', 'Emberfall', 'emberfall-2'), game('Emberfall 2', 'Emberfall', 'emberfall-2')]],
		['the same, and the other is not numbered', [game('Backup', 'Emberfall', 'emberfall-2'), game('Emberfall 2', 'Emberfall', 'emberfall-2')]],
		['one is without the number that is the game\'s own', [game('Backup', 'Level 2', 'level-2'), game('Level', 'Level 2', 'level-2')]],
		['one starts with a sign, and the other is what the game is called now', [game('_Emberfall', 'Saltmarsh'), game('Saltmarsh', 'Saltmarsh')]],
	])('is the first by path where %s', (_, [first, second]) => {
		expect(opens(first!, second!)).toEqual([first!.called]);
		expect(opens(second!, first!)).toEqual([first!.called]);
	});

	it('is one for each id, in any letter case', () => {
		expect(becomes([game('Backup', 'Emberfall', 'EMBERFALL'), game('Emberfall'), game('Saltmarsh', 'Saltmarsh', 'saltmarsh')])).toEqual({
			Backup: 'Emberfall', Emberfall: 'used', Saltmarsh: 'used',
		});
	});
});

describe('a folder of a game beside one whose own file cannot be read', () => {
	const held = (called: string): string => `held by ${called}/system.sheetbook`;

	it('does not open where that one is the original, whatever the copies are called', () => {
		expect(becomes([game('Backup'), game('Emberfall 1'), game('Zephyr')], [broken('Emberfall')])).toEqual({
			Backup: held('Emberfall'), 'Emberfall 1': held('Emberfall'), Zephyr: held('Emberfall'),
		});
		expect(becomes([game('Old 1')], [broken('Old')])).toEqual({ 'Old 1': held('Old') });
		// Named for the name that the others say.
		expect(becomes([game('Backup', 'Saltmarsh')], [broken('Saltmarsh')])).toEqual({ Backup: held('Saltmarsh') });
	});

	it('does not open where it is the numbered one and that text has its id anywhere', () => {
		expect(becomes([game('Level 2', 'Level 2', 'level-2')], [broken('Level', '{ "x": "level-2"')])).toEqual({ 'Level 2': held('Level') });
	});

	it('opens where that one is another game that has its id for a name', () => {
		const other = [broken('Emberfall', '{ "system": { "id": "emberfall-2", "name": "Emberfall" }, "kinds": [{ "id": "emberfall" }')];
		expect(becomes([game('Old Emberfall')], other)).toEqual({ 'Old Emberfall': 'used' });
	});

	it('opens where it is the original, where nothing tells, and where that one has no word of its id', () => {
		expect(becomes([game('Emberfall')], [broken('Backup'), broken('Emberfall 1')])).toEqual({ Emberfall: 'used' });
		expect(becomes([game('Zephyr')], [broken('Backup')])).toEqual({ Zephyr: 'used' });
		expect(becomes([game('Emberfall 1')], [broken('Old Emberfall')])).toEqual({ 'Emberfall 1': 'used' });
		expect(becomes([game('Backup')], [broken('Emberfall', '{ "system": { "id": "second"')])).toEqual({ Backup: 'used' });
		expect(becomes([game('Old Emberfall')], [broken('⭐ Emberfall')])).toEqual({ 'Old Emberfall': 'used' });
		for (const called of ['Backup', 'Emberfall 1']) {
			expect(becomes([game(called, 'Emberfall', 'emberfall-2')], [broken('Emberfall 2', '{ "system": { "id": "emberfall-2"')])).toEqual({ [called]: 'used' });
		}
	});
});
