import { describe, expect, it } from 'vitest';
import { EMBERFALL_SYSTEM, systemOf } from '../test/compendium-example';
import { isReplaced } from './compendium';
import { editionsOf, kindShared } from './import-editions';

const book = (id: string, name: string, ids: readonly string[], more: { updates?: string; kind?: string } = {}): unknown => ({
	book: { id, name, ...(more.updates === undefined ? {} : { updates: more.updates }) },
	entries: ids.map((one) => ({ id: one, kind: more.kind ?? 'spell', name: one })),
});
const system = (books: Readonly<Record<string, unknown>>): ReturnType<typeof systemOf> => systemOf({ 'system.json': EMBERFALL_SYSTEM, ...books });
const offered = (books: Readonly<Record<string, unknown>>, ids: readonly string[], id = 'new'): unknown =>
	editionsOf(system(books), ids, 'spell', id).map(({ book: { id: own }, shared }) => [own, shared]);

describe('editionsOf', () => {
	it('offers a book at exactly half of the new entries, and not under it', () => {
		const books = { 'a.json': book('a', 'A', ['one', 'two', 'x', 'y', 'z']) };
		expect(offered(books, ['one', 'TWO', 'three', 'four'])).toEqual([['a', 2]]);
		expect(offered(books, ['one', 'two', 'three', 'four', 'five'])).toEqual([]);
		expect(offered(books, [])).toEqual([]);
	});

	it('goes by kind as well as id', () => {
		expect(offered({ 'a.json': book('a', 'A', ['one'], { kind: 'knack' }) }, ['one'])).toEqual([]);
	});

	it('lists every one that qualifies, the most shared first and then by name', () => {
		const books = { 'a.json': book('a', 'Zinc', ['one', 'two']), 'b.json': book('b', 'Ash', ['one', 'two']), 'c.json': book('c', 'All', ['one', 'two', 'three']) };
		expect(offered(books, ['one', 'two', 'three'])).toEqual([['c', 3], ['b', 2], ['a', 2]]);
	});

	it('offers one that updates another, and none that leads to the new book', () => {
		const books = {
			'a.json': book('a', 'A', ['one']),
			'b.json': book('b', 'B', ['one'], { updates: 'a' }),
			'c.json': book('c', 'C', ['one'], { updates: 'New' }),
			'd.json': book('d', 'D', ['one'], { updates: 'c' }),
		};
		expect(offered(books, ['one'])).toEqual([['a', 1], ['b', 1]]);
	});

	it('leaves the reader to show the newer of each shared entry', () => {
		const both = system({ 'a.json': book('a', 'A', ['one', 'two']), 'b.json': book('b', 'B', ['one', 'three'], { updates: 'a' }) });
		expect(both.entries.filter(({ tie }) => !isReplaced(both, tie)).map(({ tie }) => tie)).toEqual(['a/two', 'b/one', 'b/three']);
	});
});

describe('kindShared', () => {
	it('is the kind that half of the entries are of in one book, the most shared first', () => {
		const books = { 'a.json': book('a', 'A', ['one', 'two'], { kind: 'knack' }), 'b.json': book('b', 'B', ['one', 'TWO', 'three']) };
		expect(kindShared(system(books), ['one', 'two', 'three', 'four'])).toBe('spell');
		expect(kindShared(system({ 'a.json': books['a.json'] }), ['one', 'two', 'three', 'four'])).toBe('knack');
	});

	it('is none under half, over two books that only come to it together, and of no entries', () => {
		const books = { 'a.json': book('a', 'A', ['one']), 'b.json': book('b', 'B', ['two']) };
		expect(kindShared(system(books), ['one', 'two', 'three', 'four'])).toBeNull();
		expect(kindShared(system(books), [])).toBeNull();
	});
});
