import { describe, expect, it } from 'vitest';
import { FieldNames, fieldReads, renameInExpression, renameInModifier } from './field-reads';

/*
 * What counts as reading a field, and which characters a rename may change
 * (`docs/features/field-change-conditions.md`, 4).
 */

const NAMES: FieldNames = {
	from: 'Active',
	to: 'Raised',
	list: 'spells',
	others: { from: ['gear'], to: ['knacks'] },
};

const text = (source: string): string | null => {
	const verdict = renameInExpression(source, NAMES);
	return verdict.kind === 'old' ? verdict.text : null;
};

describe('an expression', () => {
	it.each([
		['Active', 'Raised'],
		['  Active  &&Level>0', '  Raised  &&Level>0'],
		['!Active || (Active&&Level)', '!Raised || (Raised&&Level)'],
		['if(Active, 1, 2)', 'if(Raised, 1, 2)'],
		['count(spells, Active)', 'count(spells, Raised)'],
		['sum(bags, Active)', 'sum(bags, Raised)'],
		['count(spells, Active) + count(gear, Active)', 'count(spells, Raised) + count(gear, Active)'],
		['Active && count(gear, Active) > 0', 'Raised && count(gear, Active) > 0'],
		['Active.value + mod.Active + Active', 'Active.value + mod.Active + Raised'],
	])('%s', (source, expected) => {
		expect(text(source)).toBe(expected);
	});

	it.each([
		['Active.value', 'none'],
		['mod.Active', 'none'],
		['Active(1)', 'none'],
		['active', 'none'],
		['Actively', 'none'],
		['count(gear, Active)', 'none'],
		['sum(Active, Level)', 'none'],
		['Raised', 'new'],
		['Active && Raised', 'both'],
		// Under another list's own field of the new name, the read would change hands.
		['count(knacks, Active)', 'both'],
		['Active "', 'unread'],
	])('leaves %s: %s', (source, kind) => {
		expect(renameInExpression(source, NAMES).kind).toBe(kind);
	});

	it('names the calls a read sits inside', () => {
		const reads = fieldReads('Active + if(half(Active), 1, 2)', 'Active', { list: 'spells', others: [] });
		expect(reads?.map(({ calls }) => [...calls].sort())).toEqual([[], ['half', 'if']]);
	});
});

describe('a modifier', () => {
	it.each([
		['armor += 2 when Active', 'armor += 2 when Raised'],
		['armor += Active as ward when Active', 'armor += Raised as ward when Raised'],
		['Active  +=  Active + 1   when  Active', 'Active  +=  Raised + 1   when  Raised'],
		[
			'armor += 1 as Active when Active note: Active, not Raised',
			'armor += 1 as Active when Raised note: Active, not Raised',
		],
		['size = option: Active when Active', 'size = option: Active when Raised'],
	])('%s', (part, expected) => {
		expect(renameInModifier(part, NAMES)).toMatchObject({ kind: 'old', text: expected });
	});

	it.each([
		['Active', 'none'],
		['Active += 1', 'none'],
		['armor += mod.Active', 'none'],
		['armor += 1 note: Active', 'none'],
		['armor += 2 when Raised', 'new'],
		['armor += Active when Raised', 'both'],
		['armor += 2 when Active && Raised', 'both'],
	])('leaves %s: %s', (part, kind) => {
		expect(renameInModifier(part, NAMES).kind).toBe(kind);
	});

	it('says which names one it cannot read mentions, as whole words', () => {
		const mentions = (part: string) => {
			const verdict = renameInModifier(part, NAMES);
			return verdict.kind === 'unread' ? verdict.mentions : null;
		};
		expect(mentions('armor += 1 when Active "')).toEqual({ from: true, to: false });
		expect(mentions('armor += 1 when Raised "')).toEqual({ from: false, to: true });
		expect(mentions('armor += 1 when Actively "')).toEqual({ from: false, to: false });
	});

	it('gives no text where the new name would be read as a clause', () => {
		expect(renameInModifier('armor += 1 + Active + 2', { ...NAMES, to: 'when' })).toMatchObject({ kind: 'old', text: null });
		expect(renameInModifier('armor += Active', { ...NAMES, to: 'when' })).toMatchObject({ kind: 'old', text: 'armor += when' });
	});

	it('says whether the condition is what reads it', () => {
		expect(renameInModifier('armor += Active', NAMES)).toMatchObject({ kind: 'old', condition: false });
		expect(renameInModifier('armor += 1 when Active', NAMES)).toMatchObject({ kind: 'old', condition: true });
	});
});
