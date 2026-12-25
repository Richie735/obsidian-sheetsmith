import { describe, expect, it, vi } from 'vitest';
import { looksOwn, OwnBooks } from './compendium-own';

function own(): { own: OwnBooks; held: () => readonly string[]; games: () => readonly string[] } {
	let [held, games]: (readonly string[])[] = [[], []];
	const made = new OwnBooks(
		{ held: () => held ?? [], keep: async (next) => void (held = next) },
		{ held: () => games ?? [], keep: async (next) => void (games = next) },
	);
	return { own: made, held: () => held ?? [], games: () => games ?? [] };
}

describe('which books are the user\'s own', () => {
	it('is what they said, compared as a tie is', async () => {
		const { own: books, held } = own();
		const heard = vi.fn();
		const stop = books.onChange(heard);
		expect(books.has('emberfall', 'my-table')).toBe(false);
		await books.mark('emberfall', 'my-table');
		await books.mark('Emberfall', 'My-table');
		expect(held()).toEqual(['emberfall/my-table']);
		expect(books.has('EMBERFALL', 'my-table')).toBe(true);
		expect(books.has('other', 'my-table')).toBe(false);
		await books.takeBack('emberfall', 'MY-TABLE');
		expect(held()).toEqual([]);
		expect(heard).toHaveBeenCalledTimes(2);
		stop();
		await books.mark('emberfall', 'my-table');
		expect(heard).toHaveBeenCalledTimes(2);
	});

	it('is said of a game apart from its books, and heard the same way', async () => {
		const { own: marks, held, games } = own();
		const heard = vi.fn();
		marks.onChange(heard);
		await marks.markGame('emberfall');
		await marks.markGame('Emberfall');
		expect([games(), held(), marks.hasGame('EMBERFALL'), marks.has('emberfall', 'my-table')]).toEqual([['emberfall'], [], true, false]);
		await marks.mark('emberfall', 'my-table');
		await marks.takeBackGame('Emberfall');
		expect([games(), held(), marks.hasGame('emberfall')]).toEqual([[], ['emberfall/my-table'], false]);
		expect(heard).toHaveBeenCalledTimes(3);
	});

	it.each<[string, readonly string[], boolean]>([
		['in homebrew', ['homebrew/my-table.json'], true],
		['in a folder inside one, in any case', ['Homebrew/house/my-table.json'], true],
		['in several files all inside', ['homebrew/a.json', 'more/HOMEBREW/b.json'], true],
		['outside', ['core-rules.json'], false],
		['on both sides', ['homebrew/a.json', 'b.json'], false],
		['in a folder only named like one', ['homebrew-old/a.json'], false],
		['in a file named like one', ['homebrew'], false],
		['in no file', [], false],
	])('is hinted by a homebrew folder: %s', (_, files, hinted) => {
		expect(looksOwn(files)).toBe(hinted);
	});
});
