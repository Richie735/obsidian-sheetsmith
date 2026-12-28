// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
	FieldMemory,
	FieldTally,
	migrationMessage,
	MigrationSummary,
	RenameIntent,
} from './component-rename-migration';
import { FieldRename } from './formula/field-rename';

/*
 * Every notice a field rename and its Undo can raise, word for word
 * (`docs/features/field-change-conditions.md`, **Exact texts** A and B).
 */

const NO_MEMORY: FieldMemory = { held: new Map(), changed: new Set() };

const tally = (over: Partial<FieldTally> = {}): FieldTally => ({
	notes: 0,
	rewritten: 0,
	kept: 0,
	unread: 0,
	stuck: { condition: 0, amount: 0 },
	doubtful: 0,
	blocked: 0,
	gone: 0,
	named: [],
	memory: NO_MEMORY,
	...over,
});

type Counts = Partial<Omit<MigrationSummary, 'field'>>;

/** The notice for renaming `from` to `to`, or taking that rename back. */
function said(
	counts: Counts,
	over: Partial<FieldTally> = {},
	{ from = 'Active', to = 'Raised', answeredBefore = false, undo = false } = {},
): string | null {
	const rename: FieldRename = {
		from,
		to,
		list: 'spells',
		cells: ['Modifiers'],
		others: { from: [], to: [] },
		modifiers: 'rewrite',
		answered: false,
		answeredBefore,
	};
	const intent: RenameIntent = {
		kind: 'key',
		label: 'Spells',
		from,
		to,
		perRecord: true,
		list: 'spells',
		field: { rename, ...(undo ? { undo: NO_MEMORY } : {}) },
	};
	return migrationMessage(intent, {
		renamed: 0,
		collided: 0,
		partlyKept: 0,
		unreadable: 0,
		unsaved: 0,
		...counts,
		field: tally(over),
	});
}

const NAMED = [
	{ record: 'Haste', note: 'Mira' },
	{ record: 'Shield', note: 'Bran' },
];
const SEVEN = [
	...NAMED,
	{ record: 'Bless', note: 'Bran' },
	{ record: 'Light', note: 'Mira' },
	{ record: 'Ward', note: 'Mira' },
	{ record: 'Blink', note: 'Mira' },
	{ record: 'Ember lash', note: 'Mira' },
];

describe('A: the first sentence after a rename', () => {
	it.each<[string, Counts, string | null]>([
		['one note', { renamed: 1 }, 'Renamed "Active" to "Raised" in 1 character note.'],
		['several', { renamed: 3 }, 'Renamed "Active" to "Raised" in 3 character notes.'],
		[
			'one held both',
			{ renamed: 3, collided: 1 },
			'Renamed "Active" to "Raised" in 3 character notes; 1 left as "Active" because it already has an entry called "Raised", so move it by hand.',
		],
		[
			'several held both',
			{ renamed: 3, collided: 2 },
			'Renamed "Active" to "Raised" in 3 character notes; 2 left as "Active" because they already have an entry called "Raised", so move those by hand.',
		],
		[
			'one partly renamed',
			{ renamed: 3, partlyKept: 1 },
			'Renamed "Active" to "Raised" in 3 character notes; 1 note has a record still under "Active".',
		],
		[
			'several partly renamed',
			{ renamed: 3, partlyKept: 2 },
			'Renamed "Active" to "Raised" in 3 character notes; 2 notes have a record still under "Active".',
		],
		[
			'one unreadable',
			{ renamed: 3, unreadable: 1 },
			'Renamed "Active" to "Raised" in 3 character notes; 1 character note could not be read and was left alone.',
		],
		[
			'several unreadable',
			{ renamed: 3, unreadable: 2 },
			'Renamed "Active" to "Raised" in 3 character notes; 2 character notes could not be read and were left alone.',
		],
		[
			'every note held both',
			{ collided: 1 },
			'Nothing was renamed: 1 character note already has an entry called "Raised", so it keeps "Active" and needs moving by hand.',
		],
		[
			'every note held both, several',
			{ collided: 2 },
			'Nothing was renamed: 2 character notes already have an entry called "Raised", so each keeps "Active" and needs moving by hand.',
		],
		[
			'only unreadable',
			{ unreadable: 1 },
			'Nothing was renamed; 1 character note could not be read and was left alone.',
		],
		['nothing at all', {}, null],
	])('%s', (_what, counts, text) => {
		expect(said(counts)).toBe(text);
	});

	it('says nothing of modifiers that work again after a name no formula reads', () => {
		expect(said({ renamed: 3 }, {}, { from: 'Is raised', to: 'Active' })).toBe(
			'Renamed "Is raised" to "Active" in 3 character notes.',
		);
	});
});

describe('A: what follows it', () => {
	/** What is said after the clean first sentence. */
	const after = (over: Partial<FieldTally>, names = {}): string => {
		const text = said({ renamed: 3 }, over, names) ?? '';
		return text.slice(text.indexOf('character notes. ') + 'character notes. '.length);
	};

	it.each<[string, Partial<FieldTally>, string]>([
		['one rewritten', { rewritten: 1 }, '1 modifier that read it now reads "Raised".'],
		['several rewritten', { rewritten: 4 }, '4 modifiers that read it now read "Raised".'],
		[
			'one kept',
			{ kept: 1 },
			'1 modifier still reads "Active", because its record already has an entry called "Raised". Change it by hand.',
		],
		[
			'several kept',
			{ kept: 2 },
			'2 modifiers still read "Active", because their records already have an entry called "Raised". Change those by hand.',
		],
		[
			'one named',
			{ named: NAMED.slice(0, 1) },
			'1 modifier was left alone because it already reads "Raised": Haste in Mira. Check it by hand.',
		],
		[
			'two named',
			{ named: NAMED },
			'2 modifiers were left alone because they already read "Raised": Haste in Mira, Shield in Bran. Check those by hand.',
		],
		[
			'more than five named',
			{ named: SEVEN },
			'7 modifiers were left alone because they already read "Raised", among them Haste in Mira, Shield in Bran, Bless in Bran, Light in Mira and Ward in Mira. Check those by hand.',
		],
		['one unread', { unread: 1 }, '1 modifier that mentions "Active" could not be read and was left alone.'],
		['several unread', { unread: 2 }, '2 modifiers that mention "Active" could not be read and were left alone.'],
	])('%s', (_what, over, text) => {
		expect(after(over)).toBe(text);
	});

	it.each<[string, FieldTally['stuck'], boolean, string]>([
		[
			'one condition',
			{ condition: 1, amount: 0 },
			false,
			'1 modifier still reads "Active", because no modifier can read a field called "Is raised". It no longer applies.',
		],
		[
			'several conditions',
			{ condition: 4, amount: 0 },
			false,
			'4 modifiers still read "Active", because no modifier can read a field called "Is raised". They no longer apply.',
		],
		[
			'one amount',
			{ condition: 0, amount: 1 },
			false,
			'1 modifier still reads "Active", because no modifier can read a field called "Is raised". The value it changes shows ?.',
		],
		[
			'several amounts',
			{ condition: 0, amount: 2 },
			false,
			'2 modifiers still read "Active", because no modifier can read a field called "Is raised". The values they change show ?.',
		],
		[
			'one, where the sheet has the old name',
			{ condition: 1, amount: 0 },
			true,
			'1 modifier still reads "Active", because no modifier can read a field called "Is raised". The sheet also has a value called "Active", so it now follows that value.',
		],
		[
			'several, where the sheet has the old name',
			{ condition: 1, amount: 1 },
			true,
			'2 modifiers still read "Active", because no modifier can read a field called "Is raised". The sheet also has a value called "Active", so they now follow that value.',
		],
	])('a name no formula can read: %s', (_what, stuck, answeredBefore, text) => {
		expect(after({ stuck }, { to: 'Is raised', answeredBefore })).toBe(text);
	});

	it.each<[number, string]>([
		[1, '1 character note could not be saved and was left alone.'],
		[2, '2 character notes could not be saved and were left alone.'],
	])('says %i that could not be saved, right after the first sentence', (unsaved, text) => {
		expect(said({ renamed: 3, unsaved }, { rewritten: 1 })).toBe(
			`Renamed "Active" to "Raised" in 3 character notes. ${text} 1 modifier that read it now reads "Raised".`,
		);
		expect(said({ unsaved })).toBe(`Renamed "Active" to "Raised". ${text}`);
	});

	it('puts them together in the spec\'s order', () => {
		expect(said({ renamed: 3, collided: 1 }, { rewritten: 4, named: NAMED.slice(0, 1) })).toBe(
			'Renamed "Active" to "Raised" in 3 character notes; 1 left as "Active" because it already has an entry called "Raised", so move it by hand. 4 modifiers that read it now read "Raised". 1 modifier was left alone because it already reads "Raised": Haste in Mira. Check it by hand.',
		);
	});
});

describe('B: after an Undo', () => {
	const back = (over: Partial<FieldTally>, counts: Counts = {}) =>
		said(counts, over, { from: 'Raised', to: 'Active', undo: true });

	it.each<[number, number, string]>([
		[1, 0, 'Undone. "Raised" is "Active" again in 1 character note.'],
		[3, 0, 'Undone. "Raised" is "Active" again in 3 character notes.'],
		[1, 1, 'Undone. "Raised" is "Active" again in 1 character note, and 1 modifier reads "Active" again.'],
		[1, 4, 'Undone. "Raised" is "Active" again in 1 character note, and 4 modifiers read "Active" again.'],
		[3, 1, 'Undone. "Raised" is "Active" again in 3 character notes, and 1 modifier reads "Active" again.'],
		[3, 4, 'Undone. "Raised" is "Active" again in 3 character notes, and 4 modifiers read "Active" again.'],
	])('%i notes and %i modifiers', (notes, rewritten, text) => {
		expect(back({ notes, rewritten })).toBe(text);
	});

	it('says nothing where nothing went back and nothing was left', () => {
		expect(back({})).toBeNull();
	});

	it.each<[string, Partial<FieldTally>, Counts, string]>([
		[
			'one in doubt',
			{ doubtful: 1 },
			{},
			'1 place was left alone because it may have held "Raised" before the rename. Check it by hand.',
		],
		[
			'several in doubt',
			{ doubtful: 2 },
			{},
			'2 places were left alone because they may have held "Raised" before the rename. Check them by hand.',
		],
		[
			'one record holding the old key',
			{ blocked: 1 },
			{},
			'1 record was left alone because it already has an entry called "Active". Change it by hand.',
		],
		[
			'several records holding the old key',
			{ blocked: 2 },
			{},
			'2 records were left alone because they already have an entry called "Active". Change them by hand.',
		],
		[
			'one modifier reading the old name',
			{ named: NAMED.slice(0, 1) },
			{},
			'1 modifier was left alone because it already reads "Active": Haste in Mira. Check it by hand.',
		],
		[
			'several modifiers reading the old name',
			{ named: NAMED },
			{},
			'2 modifiers were left alone because they already read "Active": Haste in Mira, Shield in Bran. Check those by hand.',
		],
		[
			'more than five reading the old name',
			{ named: SEVEN },
			{},
			'7 modifiers were left alone because they already read "Active", among them Haste in Mira, Shield in Bran, Bless in Bran, Light in Mira and Ward in Mira. Check those by hand.',
		],
		['one it cannot read', { unread: 1 }, {}, '1 modifier that mentions "Raised" could not be read and was left alone.'],
		['several it cannot read', { unread: 2 }, {}, '2 modifiers that mention "Raised" could not be read and were left alone.'],
		[
			'one note with its section gone',
			{ gone: 1 },
			{},
			'1 character note no longer has a section called "Spells", so nothing in it was put back.',
		],
		[
			'several notes with their section gone',
			{ gone: 2 },
			{},
			'2 character notes no longer have a section called "Spells", so nothing in them was put back.',
		],
		['one unreadable note', {}, { unreadable: 1 }, '1 character note could not be read and was left alone.'],
		['several unreadable notes', {}, { unreadable: 2 }, '2 character notes could not be read and were left alone.'],
		['one note it could not save', {}, { unsaved: 1 }, '1 character note could not be saved and was left alone.'],
		['several it could not save', {}, { unsaved: 2 }, '2 character notes could not be saved and were left alone.'],
		[
			'one of each',
			{},
			{ unreadable: 1, unsaved: 1 },
			'1 character note could not be read and was left alone. 1 character note could not be saved and was left alone.',
		],
	])('%s, with nothing put back', (_what, over, counts, text) => {
		expect(back(over, counts)).toBe(`Undone in this layout only. ${text}`);
	});

	it('puts them together', () => {
		expect(back({ notes: 3, rewritten: 4, doubtful: 2 })).toBe(
			'Undone. "Raised" is "Active" again in 3 character notes, and 4 modifiers read "Active" again. 2 places were left alone because they may have held "Raised" before the rename. Check them by hand.',
		);
	});
});
