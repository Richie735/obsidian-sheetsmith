import { describe, expect, it } from 'vitest';
import { EMBERFALL_FILES, EMBERFALL_SYSTEM, systemOf } from '../test/compendium-example';
import type { JsonObject } from './compendium-edit';
import {
	AddedField,
	changesHeld,
	entriesHolding,
	entriesUnfit,
	idsForAdded,
	kindDifference,
	settledKind,
	typedAfterSave,
	TypedKind,
	typedOnto,
	undeclaredFields,
	unfitForKind,
	withTypedKind,
} from './compendium-typed-kind';

const HELD: JsonObject = {
	id: 'spell',
	name: 'Spell',
	icon: 'star',
	fields: [
		{ id: 'level', name: 'Level', type: 'number', filter: true, note: 'mine' },
		{ id: 'text', name: 'Text', type: 'prose' },
		'not a field',
	],
};
const added = (tag: string, name: string, more: Partial<AddedField> = {}): AddedField => ({ tag, name, type: 'text', filter: false, ...more });

describe('what a save writes', () => {
	it('changes only what was typed, and keeps what no box shows', () => {
		const now = withTypedKind(HELD, { fields: { level: { name: 'Circle', filter: false } } });
		expect(now).toEqual({
			...HELD,
			fields: [{ id: 'level', name: 'Circle', type: 'number', note: 'mine' }, ...(HELD.fields as unknown[]).slice(1)],
		});
		expect(withTypedKind(HELD, {})).toEqual(HELD);
	});

	it('adds a field last, under its id, and leaves out one that is removed', () => {
		const typed: TypedKind = { fields: { text: { removed: true } }, added: [added('a', ' Mishap ', { filter: true })] };
		expect(withTypedKind(HELD, typed, new Map([['a', 'mishap']])).fields).toEqual([
			(HELD.fields as unknown[])[0],
			'not a field',
			{ id: 'mishap', name: 'Mishap', type: 'text', filter: true },
		]);
	});

	it('takes both of two fields with one id, or the second would come back', () => {
		const twins = { id: 'k', fields: [{ id: 'a', type: 'text' }, { id: 'a', type: 'number' }] };
		expect(withTypedKind(twins, { fields: { a: { removed: true } } }).fields).toEqual([]);
	});

	it('gives a kind that says no fields none it was not given', () => {
		expect(withTypedKind({ id: 'k', name: 'K' }, { name: 'Kay' })).toEqual({ id: 'k', name: 'Kay' });
	});

	it('refuses fields that are no list, which it would erase', () => {
		expect(unfitForKind({ id: 'k', fields: {} }, { added: [added('a', 'A')] })).toMatch(/^Its "fields" is not a list/);
		expect(unfitForKind({ id: 'k', fields: {} }, { name: 'Kay' })).toBeNull();
	});
});

describe('an id for a field', () => {
	it('comes from the name, past those taken, unless entries hold one already', () => {
		const typed = { added: [added('a', 'Casting time'), added('b', 'Casting time'), added('c', 'Anything', { id: 'mood' })] };
		expect([...idsForAdded(typed, ['casting-time'])]).toEqual([
			['a', 'casting-time-2'],
			['b', 'casting-time-3'],
			['c', 'mood'],
		]);
	});
});

describe('what is still typed', () => {
	it('drops what the file says already, and a removal of what is gone', () => {
		expect(settledKind({ name: 'Spell ', fields: { level: { type: 'number' }, gone: { removed: true } } }, HELD)).toEqual({});
		expect(settledKind({ fields: { gone: { name: 'Gone' } } }, HELD)).toEqual({ fields: { gone: { name: 'Gone' } } });
	});

	it('takes a field that came since, saying the same, for the one being added', () => {
		const now = { ...HELD, fields: [...(HELD.fields as unknown[]), { id: 'mishap', name: 'Mishap', type: 'text' }] };
		const typed = { added: [added('a', 'Mishap')] };
		expect(settledKind(typed, now, HELD)).toEqual({});
		// It was there when typing began, so this one is another.
		expect(settledKind(typed, now, now)).toEqual(typed);
	});

	it('adds again a field that was changed here and is gone from the file, under its own id', () => {
		const now = { ...HELD, fields: [] };
		expect(typedOnto({ fields: { level: { name: 'Circle' } } }, HELD, now)).toEqual({
			added: [{ tag: 'back:level', id: 'level', name: 'Circle', type: 'number', filter: true }],
		});
		expect(typedOnto({ fields: { level: { removed: true } } }, HELD, now)).toEqual({});
	});

	it('is a change to an added field once that was saved, and its removal where it was taken off meanwhile', () => {
		const asked = { added: [added('a', 'Mishap'), added('b', 'Mood')] };
		const ids = new Map([['a', 'mishap'], ['b', 'mood']]);
		const saved = withTypedKind(HELD, asked, ids);
		expect(typedAfterSave(asked, asked, ids, saved)).toEqual({});
		expect(typedAfterSave(asked, { added: [added('a', 'Mishaps')] }, ids, saved)).toEqual({
			fields: { mishap: { name: 'Mishaps' }, mood: { removed: true } },
		});
	});

	it('holds the choice of file only where it changes what the file has', () => {
		expect(changesHeld({ added: [added('a', 'A')] }, HELD)).toBe(false);
		expect(changesHeld({ name: 'Spells' }, HELD)).toBe(true);
		expect(changesHeld({ name: 'Spells' }, { id: 'spell' })).toBe(false);
		expect(changesHeld({ fields: { level: { removed: true } } }, HELD)).toBe(true);
	});
});

it('tells what two versions say differently, and not what no box shows', () => {
	expect(kindDifference(HELD, { ...HELD, icon: 'moon' })).toBeNull();
	expect(kindDifference(HELD, { ...HELD, fields: (HELD.fields as unknown[]).slice(1) })).toEqual({ name: false, fields: ['level'] });
	expect(kindDifference(HELD, { ...HELD, name: 'Spells' })).toEqual({ name: true, fields: [] });
});

describe('what a change costs', () => {
	const system = systemOf(EMBERFALL_FILES);

	it('counts every entry of the kind, replaced ones too', () => {
		// Ember lash is replaced by Cinder lash, and both hold a range.
		expect(entriesHolding(system, 'spell', { id: 'range', type: 'text' })).toBe(7);
		expect(entriesHolding(system, 'spell', { id: 'stronger', type: 'prose' })).toBe(1);
		expect(entriesUnfit(system, 'spell', 'level', 'text')).toBe(7);
		expect(entriesUnfit(system, 'spell', 'text', 'text')).toBe(0);
	});

	it('finds the fields entries hold and no file declares, with the type most of them are', () => {
		const without = { ...EMBERFALL_SYSTEM, kinds: [{ id: 'spell', name: 'Spell', fields: [] }] };
		const found = undeclaredFields(systemOf({ ...EMBERFALL_FILES, 'system.json': without }), 'spell');
		expect(found).toHaveLength(6);
		expect(found.find(({ id }) => id === 'level')).toEqual({ id: 'level', count: 7, type: 'number' });
		expect(found.find(({ id }) => id === 'paths')).toEqual({ id: 'paths', count: 7, type: 'list' });
		expect(found.at(-1)).toMatchObject({ id: 'stronger', count: 1 });
		expect(undeclaredFields(system, 'spell')).toEqual([]);
	});
});
