// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
	FieldMemory,
	FieldTally,
	migrationMessage,
	MigrationSummary,
	RenameIntent,
} from './component-rename-migration';
import { LayoutPlaces, NO_PLACES } from './field-rename-notice';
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
	places: Partial<LayoutPlaces> = {},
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
		field: { rename, places: { ...NO_PLACES, ...places }, ...(undo ? { undo: NO_MEMORY } : {}) },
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
	const inLayout = { rewritten: 1 };
	const PLACE = ' Updated the place in this layout that read it.';
	it.each<[string, Counts, Partial<LayoutPlaces>, string | null]>([
		['one note', { renamed: 1 }, {}, 'Renamed "Active" to "Raised" in 1 character note.'],
		['several', { renamed: 3 }, {}, 'Renamed "Active" to "Raised" in 3 character notes.'],
		[
			'one held both',
			{ renamed: 3, collided: 1 },
			{},
			'Renamed "Active" to "Raised" in 3 character notes; 1 left as "Active" because it already has an entry called "Raised", so move it by hand.',
		],
		[
			'several held both',
			{ renamed: 3, collided: 2 },
			{},
			'Renamed "Active" to "Raised" in 3 character notes; 2 left as "Active" because they already have an entry called "Raised", so move those by hand.',
		],
		[
			'one partly renamed',
			{ renamed: 3, partlyKept: 1 },
			{},
			'Renamed "Active" to "Raised" in 3 character notes; 1 note has a record still under "Active".',
		],
		[
			'several partly renamed',
			{ renamed: 3, partlyKept: 2 },
			{},
			'Renamed "Active" to "Raised" in 3 character notes; 2 notes have a record still under "Active".',
		],
		[
			'one unreadable',
			{ renamed: 3, unreadable: 1 },
			{},
			'Renamed "Active" to "Raised" in 3 character notes; 1 character note could not be read and was left alone.',
		],
		[
			'several unreadable',
			{ renamed: 3, unreadable: 2 },
			{},
			'Renamed "Active" to "Raised" in 3 character notes; 2 character notes could not be read and were left alone.',
		],
		[
			'every note held both',
			{ collided: 1 },
			{},
			'Nothing was renamed: 1 character note already has an entry called "Raised", so it keeps "Active" and needs moving by hand.',
		],
		[
			'every note held both, several',
			{ collided: 2 },
			{},
			'Nothing was renamed: 2 character notes already have an entry called "Raised", so each keeps "Active" and needs moving by hand.',
		],
		[
			'every note held both, with a layout place',
			{ collided: 1 },
			inLayout,
			`Renamed "Active" to "Raised" in this layout only: 1 character note already has an entry called "Raised", so it keeps "Active" and needs moving by hand.${PLACE}`,
		],
		[
			'every note held both, several, with a layout place',
			{ collided: 2 },
			inLayout,
			`Renamed "Active" to "Raised" in this layout only: 2 character notes already have an entry called "Raised", so each keeps "Active" and needs moving by hand.${PLACE}`,
		],
		[
			'only unreadable',
			{ unreadable: 1 },
			{},
			'Nothing was renamed; 1 character note could not be read and was left alone.',
		],
		[
			'only unreadable, with a layout place',
			{ unreadable: 1 },
			inLayout,
			`Renamed "Active" to "Raised" in this layout only; 1 character note could not be read and was left alone.${PLACE}`,
		],
		['no note changed, with a layout place', {}, inLayout, `Renamed "Active" to "Raised".${PLACE}`],
		[
			'no note changed, with a place that stopped',
			{},
			{ stuck: ['Spells (Cost)'] },
			'Renamed "Active" to "Raised". Spells (Cost) still reads "Active", because no formula can read a field called "Raised". It no longer works.',
		],
		[
			'only unreadable, with a place that stopped',
			{ unreadable: 1 },
			{ stuck: ['Spells (Cost)'] },
			'Renamed "Active" to "Raised" in this layout only; 1 character note could not be read and was left alone. Spells (Cost) still reads "Active", because no formula can read a field called "Raised". It no longer works.',
		],
		['nothing at all', {}, {}, null],
	])('%s', (_what, counts, places, text) => {
		expect(said(counts, {}, places)).toBe(text);
	});

	it('says nothing of modifiers that work again after a name no formula reads', () => {
		expect(said({ renamed: 3 }, {}, {}, { from: 'Is raised', to: 'Active' })).toBe(
			'Renamed "Is raised" to "Active" in 3 character notes.',
		);
	});
});

describe('A: what follows it', () => {
	/** What is said after the clean first sentence. */
	const after = (over: Partial<FieldTally>, places: Partial<LayoutPlaces> = {}, names = {}): string => {
		const text = said({ renamed: 3 }, over, places, names) ?? '';
		return text.slice(text.indexOf('character notes. ') + 'character notes. '.length);
	};

	it.each<[string, Partial<FieldTally>, Partial<LayoutPlaces>, string]>([
		['one rewritten', { rewritten: 1 }, {}, '1 modifier that read it now reads "Raised".'],
		['several rewritten', { rewritten: 4 }, {}, '4 modifiers that read it now read "Raised".'],
		['one place', {}, { rewritten: 1 }, 'Updated the place in this layout that read it.'],
		['several places', {}, { rewritten: 3 }, 'Updated the 3 places in this layout that read it.'],
		[
			'one kept',
			{ kept: 1 },
			{},
			'1 modifier still reads "Active", because its record already has an entry called "Raised". Change it by hand.',
		],
		[
			'several kept',
			{ kept: 2 },
			{},
			'2 modifiers still read "Active", because their records already have an entry called "Raised". Change those by hand.',
		],
		[
			'one named',
			{ named: NAMED.slice(0, 1) },
			{},
			'1 modifier was left alone because it already reads "Raised": Haste in Mira. Check it by hand.',
		],
		[
			'two named',
			{ named: NAMED },
			{},
			'2 modifiers were left alone because they already read "Raised": Haste in Mira, Shield in Bran. Check those by hand.',
		],
		[
			'more than five named',
			{ named: SEVEN },
			{},
			'7 modifiers were left alone because they already read "Raised", among them Haste in Mira, Shield in Bran, Bless in Bran, Light in Mira and Ward in Mira. Check those by hand.',
		],
		['one unread', { unread: 1 }, {}, '1 modifier that mentions "Active" could not be read and was left alone.'],
		['several unread', { unread: 2 }, {}, '2 modifiers that mention "Active" could not be read and were left alone.'],
		[
			'one definition, another list has the field',
			{},
			{ shared: { definitions: ['Bless'], lists: ['Gear'] } },
			'The modifier "Bless" still reads "Active", because Gear also has a field called that. Change it by hand.',
		],
		[
			'several definitions, several lists',
			{},
			{ shared: { definitions: ['Bless', 'Guard'], lists: ['Gear', 'Knacks'] } },
			'The modifiers "Bless" and "Guard" still read "Active", because Gear and Knacks also have a field called that. Change them by hand.',
		],
		[
			'one definition, the sheet has the name',
			{},
			{ onSheet: ['Bless'] },
			'The modifier "Bless" still reads "Active", because the sheet also has a value called that. Change it by hand.',
		],
		[
			'several definitions, the sheet has the name',
			{},
			{ onSheet: ['Bless', 'Guard'] },
			'The modifiers "Bless" and "Guard" still read "Active", because the sheet also has a value called that. Change them by hand.',
		],
		[
			'one place that reads the new name',
			{},
			{ already: ['Spells (Cost)'] },
			'Spells (Cost) was left alone because it already reads "Raised". Check it by hand.',
		],
		[
			'several places that do',
			{},
			{ already: ['Spells (Cost)', 'the modifier "Bless"'] },
			'Spells (Cost) and the modifier "Bless" were left alone because they already read "Raised". Check them by hand.',
		],
	])('%s', (_what, over, places, text) => {
		expect(after(over, places)).toBe(text);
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
		expect(after({ stuck }, {}, { to: 'Is raised', answeredBefore })).toBe(text);
	});

	const COST = 'Spells (Cost)';
	const BLESS = 'the modifier "Bless"';
	const WHY = 'because no formula can read a field called "Is raised"';
	const SIX = [COST, 'Spells (Extra)', 'Spells (Range)', 'Spells (Reset)', BLESS, 'the modifier "Guard"'];
	it.each<[string, readonly string[], boolean, string]>([
		['one', [COST], false, `Spells (Cost) still reads "Active", ${WHY}. It no longer works.`],
		['one definition', [BLESS], false, `The modifier "Bless" still reads "Active", ${WHY}. It no longer works.`],
		[
			'several',
			[COST, 'Spells (Extra)', BLESS],
			false,
			`Spells (Cost), Spells (Extra) and the modifier "Bless" still read "Active", ${WHY}. They no longer work.`,
		],
		[
			'five, still named',
			SIX.slice(0, 5),
			false,
			`Spells (Cost), Spells (Extra), Spells (Range), Spells (Reset) and the modifier "Bless" still read "Active", ${WHY}. They no longer work.`,
		],
		[
			'more than five',
			SIX,
			false,
			`6 places in this layout still read "Active", ${WHY}, among them Spells (Cost), Spells (Extra), Spells (Range), Spells (Reset) and the modifier "Bless". They no longer work.`,
		],
		[
			'one, where the sheet has the old name',
			[COST],
			true,
			`Spells (Cost) still reads "Active", ${WHY}. The sheet also has a value called "Active", so it now follows that value.`,
		],
		[
			'several, where the sheet has the old name',
			[COST, BLESS],
			true,
			`Spells (Cost) and the modifier "Bless" still read "Active", ${WHY}. The sheet also has a value called "Active", so they now follow that value.`,
		],
	])('a place no formula can move: %s', (_what, stuck, answeredBefore, text) => {
		expect(after({}, { stuck }, { to: 'Is raised', answeredBefore })).toBe(text);
	});

	it('says the places straight after the modifiers', () => {
		expect(
			after({ stuck: { condition: 1, amount: 0 } }, { stuck: [COST], already: [BLESS] }, { to: 'Is raised' }),
		).toBe(
			`1 modifier still reads "Active", because no modifier can read a field called "Is raised". It no longer applies. Spells (Cost) still reads "Active", ${WHY}. It no longer works. The modifier "Bless" was left alone because it already reads "Is raised". Check it by hand.`,
		);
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
		expect(said({ renamed: 3, collided: 1 }, { rewritten: 4, named: NAMED.slice(0, 1) }, { rewritten: 2 })).toBe(
			'Renamed "Active" to "Raised" in 3 character notes; 1 left as "Active" because it already has an entry called "Raised", so move it by hand. 4 modifiers that read it now read "Raised". Updated the 2 places in this layout that read it. 1 modifier was left alone because it already reads "Raised": Haste in Mira. Check it by hand.',
		);
	});
});

describe('B: after an Undo', () => {
	it('says nothing of the places', () => {
		expect(said({ renamed: 1 }, { notes: 1 }, { stuck: ['Spells (Cost)'] }, { from: 'Is raised', to: 'Active', undo: true })).toBe(
			'Undone. "Is raised" is "Active" again in 1 character note.',
		);
	});

	const back = (over: Partial<FieldTally>, counts: Counts = {}) =>
		said(counts, over, {}, { from: 'Raised', to: 'Active', undo: true });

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
