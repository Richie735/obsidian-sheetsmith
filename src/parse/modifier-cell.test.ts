import { describe, expect, it } from 'vitest';
import {
	partExpressions,
	cellParts,
	groupsOf,
	groupTargetOf,
	holdsSeparator,
	mixedGroupList,
	MODIFIER_SEPARATOR,
	parseModifierPart,
	readsAsAssignment,
	spellGroups,
	spellParts,
	spellTypedEffect,
	storedParts,
	unspellableColumn,
	unspellableName,
	unspellableNote,
	unspellableOption,
	withoutPart,
} from './modifier-cell';
import { TypedEffect } from '../types';

/*
 * The modifier cell's own format (feature doc §6).
 *
 * One file, because the character that separates two parts, the shape that marks a
 * part as typed, and the two things a definition's name may therefore not be are
 * the *same three facts* — and two declarations of them could drift apart, which is
 * the one way this feature could silently produce a cell nobody can spell.
 */

/** A typed part, as `parseModifierPart` gives one back. */
function typed(part: string): TypedEffect {
	const read = parseModifierPart(part);
	if (read.kind !== 'typed') {
		throw new Error(`"${part}" read as a name, not as a typed effect.`);
	}
	return read.effect;
}

/** A named part's name, as `parseModifierPart` gives it back. */
function name(part: string): string {
	const read = parseModifierPart(part);
	if (read.kind !== 'named') {
		throw new Error(`"${part}" read as a typed effect, not as a name.`);
	}
	return read.name;
}

describe('splitting a cell into its parts', () => {
	it('is a semicolon, and one declaration of it', () => {
		expect(MODIFIER_SEPARATOR).toBe(';');
	});

	it('reads a cell tolerantly, however a hand-editor spelled it', () => {
		// Every one of these is the same pair of parts, and every one of them keeps
		// its own bytes in the note: `parse/table.ts` rewrites only the cells whose
		// text actually changed, so a tolerant read costs nothing.
		expect(cellParts('A;B')).toEqual(['A', 'B']);
		expect(cellParts('A;;B')).toEqual(['A', 'B']);
		expect(cellParts(' A ; B ')).toEqual(['A', 'B']);
		expect(cellParts('A; B')).toEqual(['A', 'B']);
		expect(cellParts('A ;B')).toEqual(['A', 'B']);
	});

	it('reads a repeated name as one enrolment', () => {
		// Two pushes of one definition would reach the stacking rule as two lines
		// with the second suppressed as "another item bonus of the same size
		// applies" — a true sentence about a typo, and noise.
		expect(cellParts('A; A')).toEqual(['A']);
		expect(cellParts('A; B; A')).toEqual(['A', 'B']);
	});

	it('reads two identical typed parts as two effects', () => {
		/*
		 * **Deliberately not collapsed**, and the asymmetry is the whole model: two
		 * named parts are two references to one thing, so they are one enrolment;
		 * two typed parts are two effects, because nothing else holds either of them
		 * and a reader who typed the same effect twice has two. The stacking rule
		 * will then say something true about it.
		 */
		expect(cellParts('armour_class += 1; armour_class += 1')).toEqual([
			'armour_class += 1',
			'armour_class += 1',
		]);
	});

	it('reads a blank cell as no parts, which is the ordinary case', () => {
		expect(cellParts('')).toEqual([]);
		expect(cellParts('  ')).toEqual([]);
		expect(cellParts(';')).toEqual([]);
	});

	it('writes canonically, in the order it was given', () => {
		// Appended rather than sorted into place: the order a reader put them in is
		// theirs, and reordering stored text is a correction §10 forbids.
		expect(spellParts(['A', 'B'])).toBe('A; B');
		expect(spellParts(['B', 'A'])).toBe('B; A');
		expect(spellParts(['A'])).toBe('A');
		expect(spellParts([])).toBe('');
	});

	it('round-trips whatever it wrote', () => {
		for (const parts of [
			['A'],
			['A', 'B'],
			["Bull's Strength", 'Plate armour'],
			['Ring of Protection', 'armour_class += 2 as item when Worn'],
			['skills.stealth >= 4 when abilities.DEX >= 14'],
		]) {
			expect(cellParts(spellParts(parts))).toEqual(parts);
		}
	});
});

/*
 * **At least** (`docs/features/character-forms.md`): `>=` at the head of a part,
 * matched before a bare `=`, so a condition's own comparison stays a comparison.
 */
describe('an at least typed on a row', () => {
	it('round-trips the corpus line byte for byte, its condition intact', () => {
		const cell = 'skills.stealth >= 4 when abilities.DEX >= 14';
		expect(typed(cell)).toEqual({
			target: 'skills.stealth',
			operator: 'upgrade',
			amount: '4',
			when: 'abilities.DEX >= 14',
		});
		expect(spellTypedEffect(typed(cell))).toBe(cell);
		expect(spellParts(storedParts(cell))).toBe(cell);
	});

	it('reads however it is spaced, and is an assignment for the name rule', () => {
		expect(typed('skills.stealth>=4').operator).toBe('upgrade');
		expect(readsAsAssignment('skills.stealth >= 4')).toBe(true);
		expect(unspellableName('x >= 3')).not.toBeNull();
	});

	it('drops a phase clause on write, as an override does', () => {
		const read = typed('skills.stealth >= 4 to result');
		expect(read.operator).toBe('upgrade');
		expect(spellTypedEffect(read)).toBe('skills.stealth >= 4');
	});

	it('keeps a bonus type and a note it was typed with', () => {
		const cell = 'skills.stealth >= 4 as item when Worn note: Keen hearing';
		expect(spellTypedEffect(typed(cell))).toBe(cell);
	});
});

describe('telling a name from an effect typed on the row', () => {
	it('reads an item name as a name, arithmetic in it and all', () => {
		/*
		 * The evidence the discriminator had to survive, and the reason "anything
		 * with an operator is a formula" lost: item names carry `+1` and `+2` as a
		 * matter of course in every system surveyed, and a comma is ordinary too.
		 */
		expect(name('Belt of Giant Strength')).toBe('Belt of Giant Strength');
		expect(name('Bracers of Defence +1')).toBe('Bracers of Defence +1');
		expect(name('Bracers of Armor, Greater')).toBe('Bracers of Armor, Greater');
		expect(name('Ring of Protection +2')).toBe('Ring of Protection +2');
	});

	it('reads an assignment as a typed effect, however it is spaced', () => {
		expect(typed('armour_class += 2')).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: '2',
		});
		expect(typed('armour_class+=2')).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: '2',
		});
		expect(typed('armour_class  +=  2')).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: '2',
		});
	});

	it('reads `=` as Sets and `+=` as Adds to', () => {
		expect(typed('armour_class = 18').operator).toBe('override');
		expect(typed('armour_class += 18').operator).toBe('add');
	});

	it('reads a dotted target, and an amount that reads the row', () => {
		expect(typed('abilities.STR += Qty * 2')).toEqual({
			target: 'abilities.STR',
			operator: 'add',
			amount: 'Qty * 2',
		});
	});

	it('reads a comparison as a stray name and not as a typed effect', () => {
		/*
		 * **The negative lookahead, and it is the one character between a mistake a
		 * reader can see and an effect nothing can resolve.** Without it
		 * `armour_class == 2` reads as a target, an operator `=` and an amount
		 * `= 2` — so a comparison written by mistake becomes an unresolvable effect
		 * rather than a stray name with a line under it saying so.
		 */
		expect(name('armour_class == 2')).toBe('armour_class == 2');
	});

	it('reads an amount holding `==` as a typed effect', () => {
		expect(typed('armour_class += if(Training == 2, 2, 0)').amount).toBe(
			'if(Training == 2, 2, 0)',
		);
	});

	it('reads a name with no assignment in it as a name', () => {
		// `armour_class + 2` has no `=`, so it is a name: the discriminator is the
		// assignment and nothing else.
		expect(name('armour_class + 2')).toBe('armour_class + 2');
	});

	it('reads an assignment with no amount as an unfinished typed effect', () => {
		// **Changes nothing and is not an error** (§6), which is what makes the form
		// safe to commit one field at a time.
		expect(typed('armour_class +=')).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: '',
		});
	});

	it('reads a target that starts with a digit as a name', () => {
		expect(name('2nd wind = 3')).toBe('2nd wind = 3');
	});
});

describe('the clause keywords', () => {
	it('reads both, from the right', () => {
		expect(typed('armour_class += 2 as item when Worn')).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: '2',
			bonusType: 'item',
			when: 'Worn',
		});
	});

	it('reads a condition with no bonus type', () => {
		const effect = typed('armour_class += 2 when Worn');
		expect(effect.when).toBe('Worn');
		expect(effect.bonusType).toBeUndefined();
	});

	it('reads a bonus type with no condition', () => {
		const effect = typed('armour_class += 2 as item');
		expect(effect.bonusType).toBe('item');
		expect(effect.when).toBeUndefined();
	});

	it('leaves a keyword inside parentheses in the amount', () => {
		/*
		 * The one collision the rule has: a column heading literally spelled `as` or
		 * `when` used as a bare amount, which SPEC §5 makes reachable because a row
		 * expression may read a column by heading. One paren wide, and stated rather
		 * than glossed.
		 */
		const effect = typed('armour_class += (when)');
		expect(effect.amount).toBe('(when)');
		expect(effect.when).toBeUndefined();
	});
});

describe('spelling a typed effect', () => {
	it('writes single spaces and omits the blank clauses', () => {
		expect(
			spellTypedEffect({ target: 'armour_class', operator: 'add', amount: '2' }),
		).toBe('armour_class += 2');
		expect(
			spellTypedEffect({
				target: 'armour_class',
				operator: 'override',
				amount: '18',
			}),
		).toBe('armour_class = 18');
		expect(
			spellTypedEffect({
				target: 'armour_class',
				operator: 'add',
				amount: '2',
				bonusType: 'item',
				when: 'Worn',
			}),
		).toBe('armour_class += 2 as item when Worn');
	});

	it('writes an unfinished effect with no trailing space', () => {
		expect(
			spellTypedEffect({ target: 'armour_class', operator: 'add', amount: '' }),
		).toBe('armour_class +=');
	});

	it('spells then parses back to the same effect, over every clause pair', () => {
		/*
		 * **The cheapest guard this design has.** There is one spelling and one
		 * parse, on either side of the seam — the component spells a part and never
		 * reads one, `formula/` reads one and never spells one — so this property is
		 * what stops the form and the number disagreeing about what
		 * `armour_class += 2 as item when Worn` means.
		 */
		for (const bonusType of [undefined, 'item']) {
			for (const when of [undefined, 'Worn']) {
				for (const amount of ['2', '', 'Qty * 2']) {
					const effect: TypedEffect = {
						target: 'abilities.STR',
						operator: 'add',
						amount,
						...(bonusType === undefined ? {} : { bonusType }),
						...(when === undefined ? {} : { when }),
					};
					expect(typed(spellTypedEffect(effect))).toEqual(effect);
				}
			}
		}
	});
});

describe('taking one enrolment off a cell', () => {
	/*
	 * **Remove acts on an enrolment, not on a byte range**, and the case that forced
	 * it was reported from the app: "the remove modifier isn't working". A cell
	 * holding one name twice is *one* enrolment — the row applies it once, the glyph
	 * counts it once, the arithmetic sees it once — so dropping a single byte range
	 * left the row still applying the modifier, and the reader pressed the only
	 * control there is and nothing came off.
	 *
	 * Reachable in two presses without touching the file: **Add a modifier**, then
	 * pick a definition another part of the same cell already names.
	 */
	it('drops every part naming the same definition', () => {
		expect(withoutPart(['A', 'B', 'A'], 0)).toEqual(['B']);
		expect(withoutPart(['A', 'B', 'A'], 2)).toEqual(['B']);
		expect(withoutPart(['A', 'A'], 0)).toEqual([]);
	});

	it('drops one part where the name appears once, which is every ordinary cell', () => {
		expect(withoutPart(['A', 'B'], 0)).toEqual(['B']);
		expect(withoutPart(['A', 'B'], 1)).toEqual(['A']);
		expect(withoutPart(['A'], 0)).toEqual([]);
	});

	it('drops one of two identical typed parts, because they are two effects', () => {
		// The same asymmetry `cellParts` draws: they are not references to one thing,
		// so there is no single enrolment to take off.
		expect(
			withoutPart(['armour_class += 1', 'armour_class += 1'], 0),
		).toEqual(['armour_class += 1']);
	});

	it('leaves a typed part alone when a name is removed beside it', () => {
		expect(
			withoutPart(['Ring', 'armour_class += 2 as item', 'Ring'], 0),
		).toEqual(['armour_class += 2 as item']);
	});

	it('changes nothing for an index the cell does not have', () => {
		// A stale index is a stale read rather than a part to invent, which is
		// `parse/table.ts`'s own rule for a row index past the table.
		expect(withoutPart(['A', 'B'], 5)).toEqual(['A', 'B']);
	});
});

describe('why a name a cell cannot spell is refused', () => {
	/*
	 * **One sentence per rule, in the one place that owns it.** The predicates were
	 * extracted and the sentences they produce were left written out in three files
	 * — the parser's report, the writer's refusal and the panel's — which is §1's
	 * named trap exactly: share the application, not just the fact.
	 */
	it('names the fix for each of the three shapes', () => {
		expect(unspellableName('  ')).toBe('Give it a name to reuse it by.');
		expect(unspellableName('Boots; gloves')).toBe(
			'"Boots; gloves" cannot be a name, because a row separates the modifiers it applies with a semicolon. Rename it without one.',
		);
		expect(unspellableName('armour_class = 18')).toBe(
			'"armour_class = 18" cannot be a name, because a row spells its own modifiers that way. Rename it, or write it as a modifier\'s Value and Amount instead.',
		);
	});

	it('refuses nothing a cell can spell, arithmetic in the name and all', () => {
		for (const name of [
			'Ring of Protection +2',
			'Bracers of Armor, Greater',
			'armour_class == 2',
			"Bull's Strength",
		]) {
			expect(unspellableName(name), name).toBeNull();
		}
	});

	it('trims before judging, because the parser dedupes on the trimmed name', () => {
		// A refusal that accepted what the parser then dropped would be the
		// instrument disagreeing with itself.
		expect(unspellableName(' Boots; gloves ')).toContain('semicolon');
	});
});

describe('the two tests a name check needs', () => {
	it('says whether a name holds the separator', () => {
		expect(holdsSeparator('Boots; gloves')).toBe(true);
		expect(holdsSeparator('Boots and gloves')).toBe(false);
	});

	it('says whether a name reads as an assignment', () => {
		expect(readsAsAssignment('armour_class = 18')).toBe(true);
		expect(readsAsAssignment('armour_class += 2')).toBe(true);
		expect(readsAsAssignment('Ring of Protection +2')).toBe(false);
		expect(readsAsAssignment('armour_class == 2')).toBe(false);
	});
});

describe('the read list and the write list', () => {
	/*
	 * **The one split §6 depends on**, and the reason it is two functions rather
	 * than one with a flag: the collapse is a read and never a write, so the list a
	 * commit re-joins has to be every part the cell holds while the list the
	 * arithmetic and the glyph read is every enrolment the row makes.
	 */
	it('keeps a repeated name in the stored list and drops it from the enrolments', () => {
		expect(storedParts('A; B; A')).toEqual(['A', 'B', 'A']);
		expect(cellParts('A; B; A')).toEqual(['A', 'B']);
	});

	it('agrees exactly wherever there is no repeated name', () => {
		// Which is every cell but a hand-edited typo, so the two lists are the same
		// list in the ordinary case and the split costs the reader nothing.
		for (const cell of [
			'',
			'A',
			'A; B',
			'A ;B',
			'A;;B',
			'armour_class += 2 as item',
			'Ring of Protection; armour_class += 2 as item when Worn',
		]) {
			expect(cellParts(cell), cell).toEqual(storedParts(cell));
		}
	});

	it('keeps both of two identical typed parts in either list', () => {
		// They are not references to one thing, so neither list has anything to
		// collapse: a reader who typed the same effect twice has two effects.
		const cell = 'armour_class += 1; armour_class += 1';
		expect(storedParts(cell)).toHaveLength(2);
		expect(cellParts(cell)).toHaveLength(2);
	});
});

/*
 * **The phase clause.** Only the result phase is ever spelled: the value phase is
 * the absent clause, so every cell written before phases existed round-trips byte
 * for byte (Constraint 3) and there is one spelling per meaning.
 */
describe('the phase a typed effect applies to', () => {
	it('reads and spells the result phase', () => {
		const part = 'abilities.STR += 1 to result';
		const read = parseModifierPart(part);
		expect(read.kind === 'typed' ? read.effect.applies : null).toBe('result');
		expect(read.kind === 'typed' ? read.effect.amount : null).toBe('1');
		expect(
			read.kind === 'typed' ? spellTypedEffect(read.effect) : null,
		).toBe(part);
	});

	it('leaves an effect that says nothing in the value phase', () => {
		const read = parseModifierPart('abilities.STR += 1');
		// Absent rather than 'value': the storage carries no key, which is what
		// keeps the round trip byte-identical for every cell written before this.
		expect(read.kind === 'typed' ? read.effect.applies : 'x').toBeUndefined();
		expect(
			read.kind === 'typed' ? spellTypedEffect(read.effect) : null,
		).toBe('abilities.STR += 1');
	});

	it('reads the phase beside the other two clauses, in one spelling', () => {
		const part = 'armour_class += 2 to result as item when Worn';
		const read = parseModifierPart(part);
		if (read.kind !== 'typed') throw new Error('expected a typed effect');
		expect(read.effect).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: '2',
			applies: 'result',
			bonusType: 'item',
			when: 'Worn',
		});
		expect(spellTypedEffect(read.effect)).toBe(part);
	});

	it('never spells a phase on an override, which is in one by construction', () => {
		expect(
			spellTypedEffect({
				target: 'armour_class',
				operator: 'override',
				amount: '18',
				applies: 'result',
			}),
		).toBe('armour_class = 18');
	});

	it('drops a phase a reader typed on an override, deliberately', () => {
		/*
		 * **The one place this file corrects rather than carries, and SPEC licenses
		 * it in terms**: §5 says a phase beside an override is "refused in the
		 * layout editor, dropped in a cell, and never spelled back out". So
		 * `armour_class = 18 to result` reads as an override of 18 and respells
		 * without the clause — the reader's bytes are not what comes back.
		 *
		 * **The case exists because nothing said the drop was on purpose.** The
		 * assertion above spells a *constructed* effect and never a stored one, so
		 * the parse-then-spell path — the only one a note reaches — was uncovered,
		 * and a reviewer meeting it could not tell a ruling from an oversight. It is
		 * the reading `spellTypedEffect` already refuses, arrived at from the file.
		 *
		 * **Constraint 3 is untouched**: `parse/table.ts` re-joins every part the
		 * reader did not edit from its own stored text, so no cell is rewritten by
		 * being read. What the drop costs is the fragment, on the next edit of *this*
		 * part — and `18 to result` was never an amount that could resolve.
		 */
		const effect = typed('armour_class = 18 to result');
		expect(effect.operator).toBe('override');
		expect(effect.amount).toBe('18');
		expect(spellTypedEffect(effect)).toBe('armour_class = 18');
	});

	/*
	 * **The clause checks its own value, where ` as ` and ` when ` do not.** Those
	 * take arbitrary text, so finding the keyword is enough. ` to ` cannot borrow
	 * that: it is a common word, and an amount reading a column headed `to` — which
	 * SPEC §5 makes reachable — would otherwise lose everything after it.
	 */
	it('leaves a "to" that is not a phase inside the amount', () => {
		const part = 'armour_class += Bonus to Hit';
		const read = parseModifierPart(part);
		if (read.kind !== 'typed') throw new Error('expected a typed effect');
		expect(read.effect.applies).toBeUndefined();
		expect(read.effect.amount).toBe('Bonus to Hit');
		expect(spellTypedEffect(read.effect)).toBe(part);
	});
});

describe('a typed part carrying a note (docs/features/modifier-notes.md)', () => {
	it('reads the note as the last clause, and a blank amount with it as complete', () => {
		expect(
			typed('skills.stealth += note: Advantage on Dexterity (Stealth) checks'),
		).toEqual({
			target: 'skills.stealth',
			operator: 'add',
			amount: '',
			note: 'Advantage on Dexterity (Stealth) checks',
		});
		expect(
			typed('armour_class += 1 as item when Worn note: and resistance to cold'),
		).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: '1',
			bonusType: 'item',
			when: 'Worn',
			note: 'and resistance to cold',
		});
	});

	it('keeps an override as stored when the amount is blank', () => {
		expect(typed('initiative = note: Roll twice')).toEqual({
			target: 'initiative',
			operator: 'override',
			amount: '',
			note: 'Roll twice',
		});
		expect(
			spellTypedEffect({
				target: 'initiative',
				operator: 'override',
				amount: '',
				note: 'Roll twice',
			}),
		).toBe('initiative = note: Roll twice');
	});

	it('takes the note off first, at its leftmost keyword, so its own text survives', () => {
		// Every clause keyword the right-to-left scans look for, inside the note,
		// and a second keyword: none of them may be read as a clause.
		const tricky = [
			'counts as magic when worn',
			'only to result in a reroll',
			'see note: the second one',
			'(when raging) as a bonus action',
			'Advantage on Dexterity (Stealth) checks',
		];
		for (const note of tricky) {
			const effect: TypedEffect = {
				target: 'skills.stealth',
				operator: 'add',
				amount: '2',
				applies: 'result',
				bonusType: 'item',
				when: 'Worn',
				note,
			};
			const spelt = spellTypedEffect(effect);
			expect(typed(spelt), spelt).toEqual(effect);
			expect(spellTypedEffect(typed(spelt))).toBe(spelt);
		}
	});

	it('spells then parses to the identity for every clause combination with a note', () => {
		for (const amount of ['', '2', 'max(1, Level)']) {
			for (const applies of [undefined, 'result'] as const) {
				for (const bonusType of [undefined, 'item']) {
					for (const when of [undefined, 'Worn && Attuned']) {
						const effect: TypedEffect = {
							target: 'abilities.STR',
							operator: 'add',
							amount,
							...(applies === undefined ? {} : { applies }),
							...(bonusType === undefined ? {} : { bonusType }),
							...(when === undefined ? {} : { when }),
							note: 'Advantage when it matters',
						};
						expect(typed(spellTypedEffect(effect))).toEqual(effect);
					}
				}
			}
		}
	});

	it('reads every combination without a note exactly as it always did', () => {
		// The path a cell with no ` note:` takes is today's, so no clause gains a
		// note and every spelling round-trips byte for byte.
		for (const amount of ['', '2', '(when)']) {
			for (const to of ['', ' to result']) {
				for (const as of ['', ' as item']) {
					for (const when of ['', ' when Worn']) {
						const cell = `armour_class +=${amount === '' ? '' : ` ${amount}`}${amount === '' ? '' : to}${as}${when}`;
						const effect = typed(cell);
						expect(effect.note, cell).toBeUndefined();
						expect(spellTypedEffect(effect), cell).toBe(cell);
					}
				}
			}
		}
	});

	it('keeps a column called note in an amount, because the keyword is spelled with a colon', () => {
		// `note` is a legal name and a column may be headed with it, so a keyword
		// without the colon would have captured both of these.
		expect(typed('x += note + 1')).toEqual({
			target: 'x',
			operator: 'add',
			amount: 'note + 1',
		});
		expect(typed('x += 1 when note > 0')).toEqual({
			target: 'x',
			operator: 'add',
			amount: '1',
			when: 'note > 0',
		});
	});

	it('treats a blank note after the keyword as no note', () => {
		expect(typed('armour_class += 2 note:')).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: '2',
		});
	});

	it('spells no clause for a blank note', () => {
		expect(
			spellTypedEffect({
				target: 'armour_class',
				operator: 'add',
				amount: '2',
				note: '  ',
			}),
		).toBe('armour_class += 2');
	});

	it('reads a hand-typed semicolon in a note as the start of the next part', () => {
		// The cell's own separator wins, as it does everywhere: the tail is a part
		// of its own, rendered as a stray by its own sentence.
		expect(storedParts('x += note: Roll twice; take the higher')).toEqual([
			'x += note: Roll twice',
			'take the higher',
		]);
	});
});

describe('why a note a cell cannot spell is refused', () => {
	it('refuses a semicolon and a line break, each with the fix', () => {
		expect(unspellableNote('Roll twice; take the higher')).toBe(
			'A note cannot hold a semicolon, because a row separates the modifiers it applies with one. Reword it without one.',
		);
		expect(unspellableNote('Roll twice\ntake the higher')).toBe(
			'A note cannot hold a line break, because a row keeps each modifier on one line. Reword it on one line.',
		);
	});

	it('takes every other note, a pipe and a colon included', () => {
		expect(unspellableNote('Advantage: on | Stealth checks')).toBeNull();
		expect(unspellableNote('')).toBeNull();
	});
});

describe('the column clause (docs/features/non-number-modifiers.md)', () => {
	it('parses `in Training` after the amount, and spells it back to the same bytes', () => {
		const text = 'abilities.stealth >= 1 in Training';
		const parsed = parseModifierPart(text);
		expect(parsed).toEqual({
			kind: 'typed',
			effect: {
				target: 'abilities.stealth',
				column: 'Training',
				operator: 'upgrade',
				amount: '1',
			},
		});
		if (parsed.kind !== 'typed') return;
		expect(spellTypedEffect(parsed.effect)).toBe(text);
	});

	it('round-trips a part carrying every clause, in the spec\'s order', () => {
		const text = 'skills.stealth += 1 in Training to result as item when Worn note: Cat Form';
		const parsed = parseModifierPart(text);
		expect(parsed.kind === 'typed' && parsed.effect).toEqual({
			target: 'skills.stealth',
			column: 'Training',
			operator: 'add',
			amount: '1',
			applies: 'result',
			bonusType: 'item',
			when: 'Worn',
			note: 'Cat Form',
		});
		if (parsed.kind !== 'typed') return;
		expect(spellTypedEffect(parsed.effect)).toBe(text);
	});

	it('reads a blank amount before the clause as an unfinished change at that column', () => {
		const parsed = parseModifierPart('inspiration = in Flag');
		expect(parsed.kind === 'typed' && parsed.effect).toEqual({
			target: 'inspiration',
			column: 'Flag',
			operator: 'override',
			amount: '',
		});
	});

	it('ignores the keyword inside parentheses, so `(in)` reads a column headed in', () => {
		const parsed = parseModifierPart('armour_class += (in)');
		expect(parsed.kind === 'typed' && parsed.effect).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: '(in)',
		});
	});

	it('spells no clause for a part without a column, so a cell written before keeps its bytes', () => {
		expect(
			spellTypedEffect({ target: 'armour_class', operator: 'add', amount: '2', bonusType: 'item' }),
		).toBe('armour_class += 2 as item');
		expect(
			spellTypedEffect({ target: 'armour_class', column: '  ', operator: 'add', amount: '2' }),
		).toBe('armour_class += 2');
	});

	it('refuses a column a cell could not spell, and takes every other', () => {
		const refusal = (key: string) =>
			`"${key}" cannot be set from a row's own modifier, because a cell spells that word as a clause. Name the change in a modifier definition instead.`;
		for (const key of ['A;B', 'Worn when on', 'Kept as is', 'Up to two', 'Skill in hand', 'Odd note: here']) {
			expect(unspellableColumn(key), key).toBe(refusal(key));
		}
		expect(unspellableColumn('Training')).toBeNull();
		expect(unspellableColumn('Proficiency bonus')).toBeNull();
	});
});

describe('the option literal (docs/features/text-value-modifiers.md)', () => {
	it('parses `option: Large` in the amount\'s place, and spells it back to the same bytes', () => {
		const text = 'size = option: Large';
		expect(typed(text)).toEqual({ target: 'size', operator: 'override', amount: '', option: 'Large' });
		expect(spellTypedEffect(typed(text))).toBe(text);
	});

	it('round-trips an option change with a condition and a note', () => {
		const text = 'size = option: Large when Wild note: Beast form';
		expect(typed(text)).toEqual({
			target: 'size',
			operator: 'override',
			amount: '',
			option: 'Large',
			when: 'Wild',
			note: 'Beast form',
		});
		expect(spellTypedEffect(typed(text))).toBe(text);
	});

	it('keeps the space inside a literal', () => {
		expect(typed('alignment = option: Chaotic good').option).toBe('Chaotic good');
	});

	it('reads `option:` alone as an unfinished option change, and spells it back', () => {
		expect(typed('size = option:')).toEqual({ target: 'size', operator: 'override', amount: '', option: '' });
		expect(spellTypedEffect(typed('size = option:'))).toBe('size = option:');
	});

	it('leaves every amount without the keyword at its head as it was', () => {
		expect(typed('armour_class += option + 1')).toEqual({ target: 'armour_class', operator: 'add', amount: 'option + 1' });
		expect(typed('armour_class = 18').option).toBeUndefined();
	});

	it('refuses a literal a cell could not spell, and takes one it could', () => {
		expect(unspellableOption('Size in feet')).toBe(
			'"Size in feet" cannot be chosen from a row\'s own modifier, because a cell spells that word as a clause. Name the change in a modifier definition instead.',
		);
		expect(unspellableOption('a;b')).not.toBeNull();
		expect(unspellableOption('Chaotic good')).toBeNull();
	});
});

describe('a target naming modifier groups (docs/features/table-row-modifier-target.md)', () => {
	it('reads `@save += 1 as item when Worn` as a typed part aimed at one group', () => {
		const effect = typed('@save += 1 as item when Worn');
		expect(effect).toEqual({
			target: '@save',
			operator: 'add',
			amount: '1',
			bonusType: 'item',
			when: 'Worn',
		});
		expect(groupsOf(effect.target)).toEqual(['save']);
		expect(spellTypedEffect(effect)).toBe('@save += 1 as item when Worn');
	});

	it('reads a comma list as several groups, and spells it canonically', () => {
		const effect = typed('@save, @skill += -1');
		expect(groupsOf(effect.target)).toEqual(['save', 'skill']);
		expect(spellTypedEffect(typed('@save,@skill += -1'))).toBe('@save, @skill += -1');
	});

	it('drops a repeat and a blank at the read, and keeps the stored bytes', () => {
		const cell = '@save,  @save += 1';
		expect(groupsOf(typed(cell).target)).toEqual(['save']);
		expect(groupsOf(typed('@save, , @skill += 1').target)).toEqual(['save', 'skill']);
		// The read list is the cell's own text: nothing re-spells an untouched part.
		expect(spellParts(storedParts(cell))).toBe(cell);
	});

	it('reads `@` alone as a list naming no group yet, which is unfinished', () => {
		const effect = typed('@ += 1');
		expect(groupsOf(effect.target)).toEqual([]);
		expect(spellGroups([])).toBe('@');
		expect(spellTypedEffect(effect)).toBe('@ += 1');
	});

	it('leaves a published name a name, and a comma list with no sigil a stray', () => {
		expect(groupsOf(typed('armour_class += 1').target)).toBeNull();
		expect(name('a, b += 1')).toBe('a, b += 1');
	});

	it('reads a list holding a published name as typed, so its refusal can be said', () => {
		const effect = typed('@attack, armour_class += -1');
		expect(groupTargetOf(effect.target)).toEqual({ groups: ['attack'], names: ['armour_class'] });
		// Kept as written, since the row is told to change it.
		expect(spellTypedEffect(effect)).toBe('@attack, armour_class += -1');
		expect(mixedGroupList('armour_class')).toBe(
			'A list of groups can hold only groups. Write armour_class as its own part, or give it a group.',
		);
	});

	it('widens the discriminator, so a definition named like a group part is refused', () => {
		expect(readsAsAssignment('@save += 1')).toBe(true);
		expect(unspellableName('@save += 1')).not.toBeNull();
		expect(readsAsAssignment('@save')).toBe(false);
	});
});

describe('the reserved member condition (docs/features/table-row-modifier-target.md D8)', () => {
	it('keeps `where:` and its condition, and spells them back', () => {
		const text = '@skill += floor(prof / 2) where: Training == 0';
		expect(typed(text)).toEqual({
			target: '@skill',
			operator: 'add',
			amount: 'floor(prof / 2)',
			where: 'Training == 0',
		});
		expect(spellTypedEffect(typed(text))).toBe(text);
	});

	it('keeps a condition before it and a note after it', () => {
		const text = '@save += 1 when Worn where: x note: y';
		expect(typed(text)).toEqual({
			target: '@save',
			operator: 'add',
			amount: '1',
			when: 'Worn',
			where: 'x',
			note: 'y',
		});
		expect(spellTypedEffect(typed(text))).toBe(text);
	});

	it('keeps a blank `where:`, so the part is still refused rather than applied', () => {
		expect(typed('@save += 1 where:').where).toBe('');
		expect(spellTypedEffect(typed('@save += 1 where:'))).toBe('@save += 1 where:');
	});

	it('leaves the bare word `where` a name', () => {
		expect(typed('armour_class += where + 1')).toEqual({
			target: 'armour_class',
			operator: 'add',
			amount: 'where + 1',
		});
	});
});

describe('where a part\'s amount and condition sit (docs/features/field-change-conditions.md)', () => {
	it.each([
		['armor += 1', '1', undefined],
		['  armor  +=   Level + 1   as ward  when   Active && Raised  ', 'Level + 1', 'Active && Raised'],
		['armor += Active when Active note: when Active', 'Active', 'Active'],
		['armor += 2 in Bonus to result as ward when Active', '2', 'Active'],
		['size = option: Active when Active', undefined, 'Active'],
		['armor += note: Active', undefined, undefined],
	])('%s', (part, amount, when) => {
		const at = partExpressions(part);
		expect({ amount: at?.amount?.text, when: at?.when?.text }).toEqual({ amount, when });
		for (const span of [at?.amount, at?.when]) {
			if (span !== undefined) expect(part.slice(span.start, span.start + span.text.length)).toBe(span.text);
		}
	});

	it('has none for a part naming a definition', () => {
		expect(partExpressions('Bless')).toBeNull();
	});
});
