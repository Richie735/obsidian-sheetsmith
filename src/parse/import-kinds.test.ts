import { describe, expect, it } from 'vitest';
import type { KindField } from '../types';
import { CORE_RULES, EMBERFALL_SYSTEM, systemOf } from '../test/compendium-example';
import { kindNamed, kindsWith, missingIn, withDeclared } from './import-kinds';

const field = (id: string, filter = false): KindField => ({ id, name: id, type: 'text', filter });
const SPELL = { id: 'spell', name: 'Spell' };
const RITE = { id: 'rite', name: 'Rite', fields: [{ id: 'hour', name: 'Hour', type: 'text' }] };
const system = systemOf({ 'system.json': EMBERFALL_SYSTEM, 'core-rules.json': { ...CORE_RULES, kinds: [RITE] } });

describe('missingIn', () => {
	it('is nothing where system.json has every field', () => {
		expect(missingIn(system, SPELL, [field('level'), field('text')])).toBeNull();
	});

	it('is the fields it lacks, added to the kind it has', () => {
		expect(missingIn(system, SPELL, [field('level'), field('mishap')])).toEqual({ ...SPELL, fields: [field('mishap')], there: true });
	});

	it('is a kind only a book declares, every field of it', () => {
		expect(missingIn(system, { id: 'rite', name: 'Rite' }, [field('hour')])).toEqual({ id: 'rite', name: 'Rite', fields: [field('hour')], there: false });
	});

	it('is all of it for a new game, and a kind with no fields where it fills none', () => {
		expect(missingIn(null, SPELL, [])).toEqual({ ...SPELL, fields: [], there: false });
	});
});

describe('kindsWith', () => {
	it('adds after what is there, and changes none of it', () => {
		const was = { id: 'Spell', name: 'Mine', note: 'kept', fields: [{ id: 'level', name: 'Rank', type: 'text' }] };
		expect(kindsWith([RITE, was], { ...SPELL, fields: [field('level'), field('mishap', true)], there: true })).toEqual([
			RITE,
			{ ...was, fields: [...was.fields, { id: 'mishap', name: 'mishap', type: 'text', filter: true }] },
		]);
	});

	it('adds a whole kind where there is none, a filter said only where it is one', () => {
		expect(kindsWith([], { ...SPELL, fields: [field('level')], there: false })).toEqual([{ ...SPELL, fields: [{ id: 'level', name: 'level', type: 'text' }] }]);
		expect(withDeclared({ ...SPELL, fields: [], there: true }, { id: 'spell', fields: 'broken' })).toEqual({ id: 'spell', fields: [] });
	});
});

describe('kindNamed', () => {
	it('finds a kind by its name in any case, and by nothing else', () => {
		expect(kindNamed(system, ' SPELL ')?.id).toBe('spell');
		expect(kindNamed(system, 'Spells')).toBeNull();
	});
});
