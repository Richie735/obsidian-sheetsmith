import { describe, expect, it, vi } from 'vitest';
import { looksOwn, OwnBooks } from './compendium-own';

function own(books: readonly string[] = []): { own: OwnBooks; held: () => readonly string[] } {
	let held = books;
	return { own: new OwnBooks({ held: () => held, keep: async (next) => void (held = next) }), held: () => held };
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
