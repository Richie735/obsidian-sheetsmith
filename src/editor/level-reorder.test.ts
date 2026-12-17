import { describe, expect, it } from 'vitest';
import { levelListReaders, levelListsOf, levelReorderNotice, ResetReaders } from './level-reorder';

const RECHARGES = ['None', 'Short rest', 'Long rest', 'Always-on'];

describe('levelReorderNotice', () => {
	it('names one moved level and the one field reading it', () => {
		expect(
			levelReorderNotice(
				'Recharges',
				{ levels: RECHARGES },
				{ levels: ['None', 'Short rest', 'Always-on', 'Long rest'] },
				['Active'],
			),
		).toBe(
			'"Recharges" levels moved: "Long rest" was 2 and is now 3; "Always-on" was 3 and is now 2. The condition on "Active" reads Recharges by position, so it now means something else. Check it under Shown when.',
		);
	});

	it('names every reader, and counts past three moves', () => {
		const said = levelReorderNotice(
			'Rank',
			{ levels: ['A', 'B', 'C', 'D', 'E'] },
			{ levels: ['E', 'D', 'C', 'B', 'A'] },
			['Uses', 'Active', 'DC'],
		);
		expect(said).toContain('"A" was 0 and is now 4; "B" was 1 and is now 3; "D" was 3 and is now 1; and 1 more.');
		expect(said).toContain('The conditions on "Uses", "Active" and "DC" read Rank by position, so they now mean something else. Check them under Shown when.');
	});

	it('says nothing where a level is renamed in place', () => {
		expect(
			levelReorderNotice(
				'Recharges',
				{ levels: RECHARGES },
				{ levels: ['None', 'Short rest', 'Long rest', 'Permanent'] },
				['Active'],
			),
		).toBeNull();
	});

	it('ignores a mark changing, which is not the name', () => {
		expect(
			levelReorderNotice(
				'Rank',
				{ levels: ['Untrained', 'Trained', 'Expert'] },
				{ levels: ['Untrained', 'Trained:', 'Expert:★'] },
				['Uses'],
			),
		).toBeNull();
	});

	it('reports a shortened list, named or not', () => {
		expect(
			levelReorderNotice('Recharges', { levels: RECHARGES }, { levels: RECHARGES.slice(0, 3) }, [
				'Active',
			]),
		).toBe(
			'"Recharges" levels shortened: the highest is now 2, where it was 3. The condition on "Active" reads Recharges by position, so it now means something else. Check it under Shown when.',
		);
		expect(levelReorderNotice('Tier', { max: 4 }, { max: 2 }, ['Uses'])).toContain(
			'shortened: the highest is now 2, where it was 4',
		);
		expect(levelReorderNotice('Tier', { max: 2 }, { max: 4 }, ['Uses'])).toBeNull();
	});

	it('reports a move and a shortening in one sentence', () => {
		expect(
			levelReorderNotice(
				'Recharges',
				{ levels: RECHARGES },
				{ levels: ['None', 'Long rest', 'Short rest'] },
				['Uses'],
			),
		).toContain('moved: "Short rest" was 1 and is now 2; "Long rest" was 2 and is now 1; and shortened: the highest is now 2, where it was 3.');
	});

	it('says nothing where no condition reads the list', () => {
		expect(
			levelReorderNotice('Recharges', { levels: RECHARGES }, { levels: [...RECHARGES].reverse() }, []),
		).toBeNull();
	});

	/*
	 * A reset's **Only where** reads a level by position too
	 * (`docs/features/record-set-reset-scope.md`).
	 */
	const MOVED = { levels: ['None', 'Short rest', 'Always-on', 'Long rest'] };

	it('adds a clause for the resets reading the key, beside the fields', () => {
		expect(
			levelReorderNotice('Recharges', { levels: RECHARGES }, MOVED, ['Active'], whereOnly(['Short rest'])),
		).toBe(
			'"Recharges" levels moved: "Long rest" was 2 and is now 3; "Always-on" was 3 and is now 2. The condition on "Active" reads Recharges by position, so it now means something else. Check it under Shown when. The Short rest reset reads it by position too, so what it resets has changed. Check it under Only where.',
		);
	});

	it('leaves the field clause out where only resets read it', () => {
		expect(
			levelReorderNotice('Recharges', { levels: RECHARGES }, MOVED, [], whereOnly(['Short rest', 'Long rest'])),
		).toBe(
			'"Recharges" levels moved: "Long rest" was 2 and is now 3; "Always-on" was 3 and is now 2. The Short rest and Long rest resets read Recharges by position, so what they reset has changed. Check them under Only where.',
		);
	});

	it('says nothing for a reset where a level is renamed in place', () => {
		expect(
			levelReorderNotice(
				'Recharges',
				{ levels: RECHARGES },
				{ levels: ['None', 'Short rest', 'Long rest', 'Permanent'] },
				[],
				whereOnly(['Short rest']),
			),
		).toBeNull();
	});

	/*
	 * A reset's **Resets to** reads a level by position too, where it is worked
	 * out on each entry (`docs/features/record-set-reset-field-targeting.md`,
	 * Part 6), so the clause names the row the fix is under.
	 */
	it('names Resets to, or both rows, as the resets that read the key say', () => {
		const to = levelReorderNotice('Recharges', { levels: RECHARGES }, MOVED, [], {
			triggers: ['Short rest'],
			where: false,
			to: true,
		});
		expect(to).toContain('The Short rest reset reads Recharges by position, so what it resets has changed. Check it under Resets to.');
		const both = levelReorderNotice('Recharges', { levels: RECHARGES }, MOVED, [], {
			triggers: ['Short rest'],
			where: true,
			to: true,
		});
		expect(both).toContain('Check it under Only where and Resets to.');
	});
});

/*
 * The notes clause (`docs/features/level-list-reorder-report.md`): the notes on
 * this layout holding a section for the component, which every stored level is
 * reread in, reported whether or not anything else reads the list.
 */
describe('levelReorderNotice, counting the notes', () => {
	const PROFICIENCY = ['Untrained', 'Proficient', 'Expertise'];
	const SWAPPED = { levels: ['Untrained', 'Expertise', 'Proficient'] };
	const MOVES =
		'"Proficiency" levels moved: "Proficient" was 1 and is now 2; "Expertise" was 2 and is now 1.';

	it('counts the notes where nothing else reads the list', () => {
		expect(
			levelReorderNotice('Proficiency', { levels: PROFICIENCY }, SWAPPED, [], undefined, {
				label: 'Skills',
				notes: 4,
			}),
		).toBe(
			`${MOVES} 4 notes on this layout hold a section for Skills, and any Proficiency level they store is now read against the new list.`,
		);
	});

	it('says one note in the singular', () => {
		expect(
			levelReorderNotice('Proficiency', { levels: PROFICIENCY }, SWAPPED, [], undefined, {
				label: 'Skills',
				notes: 1,
			}),
		).toBe(
			`${MOVES} 1 note on this layout holds a section for Skills, and any Proficiency level it stores is now read against the new list.`,
		);
	});

	it('says nothing where no note holds a section and nothing else reads the list', () => {
		expect(
			levelReorderNotice('Proficiency', { levels: PROFICIENCY }, SWAPPED, [], undefined, {
				label: 'Skills',
				notes: 0,
			}),
		).toBeNull();
	});

	it('counts the notes on a shortening', () => {
		expect(
			levelReorderNotice('Tier', { max: 4 }, { max: 2 }, [], undefined, { label: 'Feats', notes: 2 }),
		).toBe(
			'"Tier" levels shortened: the highest is now 2, where it was 4. 2 notes on this layout hold a section for Feats, and any Tier level they store is now read against the new list.',
		);
	});

	it('says nothing for a rename in place or a mark changed, whatever the count', () => {
		const holding = { label: 'Skills', notes: 9 };
		expect(
			levelReorderNotice(
				'Proficiency',
				{ levels: PROFICIENCY },
				{ levels: ['Untrained', 'Trained', 'Expertise'] },
				[],
				undefined,
				holding,
			),
		).toBeNull();
		expect(
			levelReorderNotice(
				'Proficiency',
				{ levels: PROFICIENCY },
				{ levels: ['Untrained', 'Proficient:', 'Expertise:★'] },
				[],
				undefined,
				holding,
			),
		).toBeNull();
	});

	it('puts the condition, the reset and the notes clauses in that order', () => {
		const said = levelReorderNotice(
			'Recharges',
			{ levels: RECHARGES },
			{ levels: ['None', 'Short rest', 'Always-on', 'Long rest'] },
			['Active'],
			whereOnly(['Short rest']),
			{ label: 'Spells', notes: 3 },
		);
		expect(said).toBe(
			'"Recharges" levels moved: "Long rest" was 2 and is now 3; "Always-on" was 3 and is now 2. The condition on "Active" reads Recharges by position, so it now means something else. Check it under Shown when. The Short rest reset reads it by position too, so what it resets has changed. Check it under Only where. 3 notes on this layout hold a section for Spells, and any Recharges level they store is now read against the new list.',
		);
	});
});

/** Readers found through **Only where** alone, which is every reader before a `to` could read a record. */
function whereOnly(triggers: string[]): ResetReaders {
	return { triggers, where: true, to: false };
}


describe('levelListsOf', () => {
	const pos = { col: 1, row: 1, width: 1, height: 1 };

	it("answers a Record set's level fields with the siblings and resets reading each", () => {
		const record = {
			id: 'spells',
			type: 'record-set',
			label: 'Spells',
			position: pos,
			fields: [
				{ key: 'Recharges', type: 'level', levels: ['None', 'Short rest', 'Long rest'] },
				{ key: 'Uses', type: 'number', visibleWhen: 'Recharges >= 1' },
				{ key: 'Notes' },
			],
			reset: [{ trigger: 'Long rest', column: 'Uses', action: 'full', where: 'Recharges == 2' }],
		};
		expect(levelListsOf(record)).toEqual([
			{
				field: 'fields',
				key: 'Recharges',
				list: { levels: ['None', 'Short rest', 'Long rest'], max: undefined },
				readers: ['Uses'],
				resets: { triggers: ['Long rest'], where: true, to: false },
			},
		]);
	});

	it('answers the same readers the columns editor asks for one key', () => {
		const record = {
			id: 'spells',
			type: 'record-set',
			label: 'Spells',
			position: pos,
			fields: [
				{ key: 'Recharges', type: 'level', levels: ['None', 'Short rest'] },
				{ key: 'Uses', type: 'number', visibleWhen: 'Recharges >= 1' },
			],
		};
		const [reading] = levelListsOf(record);
		expect(levelListReaders(record, record.fields, 'Recharges', true)).toEqual({
			readers: reading?.readers,
			resets: reading?.resets,
		});
		// A list whose entries cannot carry a condition has no sibling readers.
		expect(levelListReaders(record, record.fields, 'Recharges', false).readers).toEqual([]);
	});

	it("answers a Table's level column, whose entries take no condition, and a Track's names", () => {
		const table = {
			id: 'skills',
			type: 'table',
			label: 'Skills',
			position: pos,
			columns: [
				{ key: 'Training', type: 'level', max: 2 },
				{ key: 'Bonus', type: 'number', visibleWhen: 'Training >= 1' },
			],
		};
		expect(levelListsOf(table)).toEqual([
			{
				field: 'columns',
				key: 'Training',
				list: { levels: undefined, max: 2 },
				readers: [],
				resets: { triggers: [], where: false, to: false },
			},
		]);
		const track = {
			id: 'exhaustion',
			type: 'track',
			label: 'Exhaustion',
			position: pos,
			levels: ['Fine', 'Tired'],
		};
		expect(levelListsOf(track)).toEqual([
			{
				field: 'levels',
				key: 'Exhaustion',
				list: { levels: ['Fine', 'Tired'] },
				readers: [],
				resets: { triggers: [], where: false, to: false },
			},
		]);
	});

	it('answers nothing for a component it does not know', () => {
		expect(levelListsOf({ id: 'x', type: 'nonesuch', label: 'X' })).toEqual([]);
	});
});
