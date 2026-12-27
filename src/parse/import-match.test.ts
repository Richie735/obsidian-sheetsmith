import { describe, expect, it } from 'vitest';
import type { CompendiumKind, KindFieldType } from '../types';
import type { ImportKey } from './import-key';
import { filledFields, Match, matchKind, matchNew, matchSaved, Placement } from './import-match';
import { rowsOf, SourceRow } from './import-rows';
import { placeKey } from './import-value';

const rowsIn = (all: readonly unknown[]): readonly SourceRow[] =>
	rowsOf(
		all.map((value) => ({ value, spelled: undefined })),
		['name'],
	);
const at = (match: Match, ...from: string[]): Placement | undefined => match.get(placeKey(from));
const kind = (...fields: [id: string, name: string, type: KindFieldType][]): CompendiumKind => ({
	id: 'spell',
	name: 'Spell',
	fields: fields.map(([id, name, type]) => ({ id, name, type, filter: false })),
});
const OUT = { to: 'out' };
const UNNAMED = { to: 'out', why: 'unnamed' };

const TEN = Array.from({ length: 10 }, (_, nth) => ({
	index: `n${nth}`,
	slug: `s${nth}`,
	name: `N${nth}`,
	level: nth % 3,
	casting_time: nth % 2 === 0 ? '1 action' : '1 reaction',
	desc: ['A paragraph.', 'Another.'],
	srd: true,
	none: '',
	url: `/api/${nth}`,
	paths: ['Ash'].concat(nth > 4 ? ['Tide'] : []),
}));

describe('matchNew', () => {
	const match = matchNew(rowsIn(TEN), ['index']);

	it('starts on what says something to a reader, as its best type', () => {
		expect(at(match, 'level')).toEqual({ to: 'new', type: 'number' });
		expect(at(match, 'casting_time')).toEqual({ to: 'new', type: 'text' });
		expect(at(match, 'paths')).toEqual({ to: 'new', type: 'list' });
	});

	it('starts off for an id, an empty key, one that says the same and addresses, and says which', () => {
		const why = (key: string, of = match): unknown => at(of, key);
		expect([why('index'), why('slug')]).toEqual([{ to: 'out', why: 'id' }, { to: 'out', why: 'id' }]);
		expect([why('srd'), why('desc')]).toEqual([{ to: 'out', why: 'same' }, { to: 'out', why: 'same' }]);
		expect([why('none'), why('url')]).toEqual([{ to: 'out', why: 'empty' }, { to: 'out', why: 'addresses' }]);
		expect(why('level', matchNew(rowsIn(TEN), ['level']))).toEqual({ to: 'out', why: 'id' });
	});
});

describe('matchKind', () => {
	it('goes by the name or the id of a field, and makes no new one', () => {
		const rows = rowsIn(TEN);
		const match = matchKind(rows, kind(['level', 'Level', 'number'], ['casting', 'Casting time', 'text'], ['text', 'Text', 'prose']), ['index']);
		expect(at(match, 'level')).toEqual({ to: 'field', id: 'level' });
		expect(at(match, 'casting_time')).toEqual({ to: 'field', id: 'casting' });
		expect(at(match, 'desc')).toEqual({ to: 'field', id: 'text' });
		expect(at(match, 'paths')).toEqual(UNNAMED);
		expect([at(match, 'none'), at(match, 'index')]).toEqual([{ to: 'out', why: 'empty' }, { to: 'out', why: 'id' }]);
		expect([...match.values()].some(({ to }) => to === 'new')).toBe(false);
	});

	it('says why a row called like a field is left out, at under half', () => {
		const rows = (fit: number): readonly SourceRow[] => rowsIn(Array.from({ length: 10 }, (_, nth) => ({ name: `N${nth}`, level: nth < fit ? nth : 'high' })));
		const level = kind(['level', 'Level', 'number']);
		expect(at(matchKind(rows(4), level, ['name']), 'level')).toEqual({ to: 'out', tooFew: { field: 'Level', fit: 4 } });
		expect(at(matchKind(rows(5), level, ['name']), 'level')).toEqual({ to: 'field', id: 'level' });
	});

	it('fills a field once, from the row called just so', () => {
		const match = matchKind(rowsIn([{ name: 'A', desc: 'One', text: 'Two' }]), kind(['body', 'Text', 'prose']), ['name']);
		expect([at(match, 'desc'), at(match, 'text')]).toEqual([UNNAMED, { to: 'field', id: 'body' }]);
	});
});

const KEY: ImportKey = {
	file: 'a.json',
	list: [],
	kind: 'spell',
	name: ['name'],
	id: ['name'],
	fields: [
		{ from: ['level'], to: 'level' },
		{ from: ['desc'], to: 'text' },
	],
	keys: [['name'], ['level'], ['desc'], ['cost', 'unit'], ['range']],
};
const SPELL = kind(['level', 'Level', 'number'], ['text', 'Rules', 'prose'], ['range', 'Range', 'text'], ['mishap', 'Mishap', 'text']);

describe('matchSaved', () => {
	it('puts each back where it went, and what was left out stays out by any name', () => {
		const { match, fresh, unfilled } = matchSaved(rowsIn([{ name: 'A', level: 1, desc: 'x', range: 'Near', cost: { unit: 'sp' } }]), SPELL, KEY);
		expect(at(match, 'level')).toEqual({ to: 'field', id: 'level' });
		expect(at(match, 'desc')).toEqual({ to: 'field', id: 'text' });
		expect(at(match, 'range')).toEqual({ to: 'out', why: 'last-time' });
		expect([fresh, unfilled]).toEqual([[], []]);
	});

	it('says what the file has gained, and guesses nothing for it', () => {
		const { match, fresh } = matchSaved(rowsIn([{ name: 'A', level: 1, desc: 'x', range: 'Near', mishap: 'Sparks', cost: { unit: 'sp', tax: 1 } }]), SPELL, KEY);
		expect(fresh.map(({ label }) => label)).toEqual(['Mishap', 'Cost: tax']);
		expect(at(match, 'mishap')).toEqual(OUT);
	});

	it('lets a new row take over a field whose place is gone, and no other', () => {
		const { match, fresh, unfilled } = matchSaved(rowsIn([{ name: 'A', description: 'x', mishap: 'Sparks' }]), SPELL, KEY);
		expect(at(match, 'description')).toEqual({ to: 'field', id: 'text' });
		expect(at(match, 'mishap')).toEqual(OUT);
		expect(fresh.map(({ label }) => label)).toEqual(['Mishap']);
		expect(unfilled.map(({ name }) => name)).toEqual(['Level']);
	});

	it('says so where the kind has lost the field', () => {
		const { match } = matchSaved(rowsIn([{ name: 'A', level: 1, desc: 'x' }]), kind(['text', 'Text', 'prose']), KEY);
		expect(at(match, 'level')).toEqual({ to: 'out', gone: 'level' });
	});
});

describe('filledFields', () => {
	it('names new fields apart from the kind and from each other', () => {
		const rows = rowsIn([{ name: 'A', casting_time: 'x', castingTime: 'y', range: 'z' }]);
		const all: Match = new Map(rows.map(({ from }) => [placeKey(from), { to: 'new', type: 'text' } as const]));
		const filled = filledFields(rows, all, kind(['range', 'Range', 'number']), 1);
		expect(filled.map(({ field }) => [field.id, field.name])).toEqual([
			['casting-time', 'Casting time'],
			['casting-time-2', 'Casting time 2'],
			['range-2', 'Range 2'],
		]);
	});

	it('filters a new kind by up to five fields most entries have and that say few things, fewest first', () => {
		const many = Array.from({ length: 30 }, (_, nth) => ({
			name: `N${nth}`,
			...Object.fromEntries([2, 3, 4, 5, 6, 7].map((of) => [`of${of}`, `v${nth % of}`])),
			each: `v${nth}`,
			switch: nth % 2 === 0,
			...(nth < 19 ? { few: `v${nth % 2}` } : {}),
		}));
		const rows = rowsIn(many);
		const filters = (one: CompendiumKind | null): string[] =>
			filledFields(rows, matchNew(rows, ['name']), one, 30)
				.filter(({ field }) => field.filter)
				.map(({ field }) => field.name);
		expect(filters(null)).toEqual(['Of2', 'Of3', 'Of4', 'Of5', 'Of6']);
		expect(filters(kind())).toEqual([]);
	});
});
