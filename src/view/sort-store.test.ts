import { describe, expect, it } from 'vitest';
import { ReaderPosture } from './reader-posture';
import { memorySortStorage, seededSortStorage, SortStorage, SortStore, sortStorageKey } from './sort-store';

/** A storage that records every write, so a test can say none happened. */
function recorded(initial: Record<string, unknown> = {}): SortStorage & {
	writes: [string, unknown][];
	held: Map<string, unknown>;
} {
	const held = new Map<string, unknown>(Object.entries(initial));
	const writes: [string, unknown][] = [];
	return {
		held,
		writes,
		load: (key) => held.get(key) ?? null,
		save: (key, value) => {
			writes.push([key, value]);
			held.set(key, JSON.parse(JSON.stringify(value)) as unknown);
		},
	};
}

describe('SortStore', () => {
	it('keeps a layout under sheetsmith-sort:<layout name>', () => {
		expect(sortStorageKey('Table variations')).toBe('sheetsmith-sort:Table variations');
		const storage = recorded();
		new SortStore(storage).set('Table variations', 'gear', [{ by: 'Weight', dir: 'desc' }], ['gear']);
		expect(storage.writes.map(([key]) => key)).toEqual(['sheetsmith-sort:Table variations']);
		expect(storage.held.get('sheetsmith-sort:Table variations')).toEqual({
			version: 1,
			components: { gear: [{ by: 'Weight', dir: 'desc' }] },
		});
	});

	it('hands back what was kept, through a store built later on the same storage', () => {
		const storage = recorded();
		new SortStore(storage).set('L', 'gear', [{ by: '', dir: 'asc' }], ['gear']);
		expect(new SortStore(storage).keysFor('L', 'gear')).toEqual([{ by: '', dir: 'asc' }]);
		expect(new SortStore(storage).keysFor('L', 'other')).toBeUndefined();
	});

	it('prunes the components the layout no longer has on every write', () => {
		const storage = recorded({
			'sheetsmith-sort:L': {
				version: 1,
				components: { gone: [{ by: 'X', dir: 'asc' }], kept: [{ by: 'Y', dir: 'desc' }] },
			},
		});
		new SortStore(storage).set('L', 'gear', [], ['gear', 'kept']);
		expect(storage.held.get('sheetsmith-sort:L')).toEqual({
			version: 1,
			components: { kept: [{ by: 'Y', dir: 'desc' }], gear: [] },
		});
	});

	it('stores Clear sort as an empty list, never by deleting the entry', () => {
		const storage = recorded();
		const store = new SortStore(storage);
		store.set('L', 'gear', [{ by: 'Weight', dir: 'asc' }], ['gear']);
		store.set('L', 'gear', [], ['gear']);
		expect(store.keysFor('L', 'gear')).toEqual([]);
		expect(storage.held.get('sheetsmith-sort:L')).toEqual({ version: 1, components: { gear: [] } });
	});

	it('ignores a malformed value, a bad dir and a duplicate key when read, and does not rewrite them', () => {
		const malformed = { version: 1, components: 'nope' };
		const mixed = {
			version: 1,
			components: {
				gear: [
					{ by: 'Nope', dir: 'asc' },
					{ by: 'Weight', dir: 'sideways' },
					{ by: 'Weight', dir: 'desc' },
					{ by: 'Weight', dir: 'asc' },
					'junk',
				],
			},
		};
		const storage = recorded({
			'sheetsmith-sort:Broken': malformed,
			'sheetsmith-sort:Old': { version: 0, components: { gear: [{ by: 'Weight', dir: 'asc' }] } },
			'sheetsmith-sort:Mixed': mixed,
		});
		const store = new SortStore(storage);
		expect(store.keysFor('Broken', 'gear')).toBeUndefined();
		expect(store.keysFor('Old', 'gear')).toBeUndefined();
		// An unknown `by` passes the shape: whether it names a column is the
		// component's to decide when drawing, and it ignores it there.
		expect(store.keysFor('Mixed', 'gear')).toEqual([
			{ by: 'Nope', dir: 'asc' },
			{ by: 'Weight', dir: 'desc' },
		]);
		expect(storage.writes).toEqual([]);
		expect(storage.held.get('sheetsmith-sort:Mixed')).toEqual(mixed);
	});

	it('keeps the session copy in force where the write throws', () => {
		const storage: SortStorage = {
			load: () => null,
			save: () => {
				throw new Error('Quota exceeded');
			},
		};
		const store = new SortStore(storage);
		expect(() => store.set('L', 'gear', [{ by: 'Qty', dir: 'asc' }], ['gear'])).not.toThrow();
		expect(store.keysFor('L', 'gear')).toEqual([{ by: 'Qty', dir: 'asc' }]);
	});

	it('is untouched by ReaderPosture.clear()', () => {
		const store = new SortStore(memorySortStorage());
		const posture = new ReaderPosture();
		store.contextFor('L', 'gear', () => ['gear']).onSort?.([{ by: 'Qty', dir: 'desc' }]);
		posture.clear();
		expect(store.contextFor('L', 'gear', () => ['gear']).sortKeys).toEqual([
			{ by: 'Qty', dir: 'desc' },
		]);
	});
});

describe('seededSortStorage', () => {
	it("holds one layout's keys as a reader's choice, read back through the store", () => {
		const storage = seededSortStorage('L', { gear: [{ by: 'Weight', dir: 'desc' }] });
		expect(storage.load(sortStorageKey('L'))).toEqual({ version: 1, components: { gear: [{ by: 'Weight', dir: 'desc' }] } });
		expect(new SortStore(storage).keysFor('L', 'gear')).toEqual([{ by: 'Weight', dir: 'desc' }]);
		expect(storage.load(sortStorageKey('Other'))).toBeNull();
	});
});
