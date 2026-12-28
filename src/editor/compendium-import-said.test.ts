import { describe, expect, it } from 'vitest';
import type { ImportPlan } from '../compendium-import-writer';
import type { Match } from '../parse/import-match';
import type { SourceRow } from '../parse/import-rows';
import { placeKey } from '../parse/import-value';
import type { KindField } from '../types';
import {
	changedSaid,
	countsSaid,
	differsSaid,
	doNotFitSaid,
	entriesOf,
	finishedSaid,
	freshSaid,
	goneSaid,
	hasNews,
	itemsSaid,
	keyName,
	listName,
	namelessSaid,
	outSaid,
	savedSaid,
	sharedSaid,
	tooFewSaid,
	unfilledSaid,
	updateQuestion,
	whySaid,
} from './compendium-import-said';
import type { Finished, Standing } from './compendium-import-session';

const FILE = 'imported/spells.json';

type Merged = ImportPlan['merged'];
type Made = ImportPlan['made'];
type Parts = Partial<Omit<ImportPlan, 'made' | 'merged'>> & { made?: Partial<Made>; merged?: Partial<Merged> };

/** `count` names, as a list of entries that are gone has them. */
const names = (count: number): string[] => Array.from({ length: count }, (_, at) => `E${at + 1}`);
function plan({ made = {}, merged = {}, ...more }: Parts = {}): ImportPlan {
	return {
		game: { id: 'emberfall', name: 'Emberfall' },
		system: 'system.json',
		kind: { id: 'spell', name: 'Spell' },
		book: { id: 'spells', name: 'Spells' },
		file: FILE,
		isUpdate: true,
		declares: null,
		ownGame: false,
		changed: false,
		marked: false,
		editions: [],
		size: 1024,
		...more,
		made: { entries: [], nameless: 0, repeats: 0, numbered: 0, unfit: new Map(), ...made },
		merged: { entries: [], spelled: {}, added: 0, changed: 0, gone: [], found: 0, held: 0, ...merged },
	};
}
const field = (name: string): KindField => ({ id: name.toLowerCase(), name, type: 'text', filter: false });
const row = (label: string, count = 0): SourceRow => ({
	from: [label.toLowerCase()],
	label,
	values: Array.from({ length: count }, () => ({ value: 'x', spelled: undefined })),
	type: 'text',
	same: false,
	addresses: false,
	machine: false,
});
const declares = (fields: number, there: boolean, inSystem: boolean): ImportPlan['declares'] => ({
	declaration: { id: 'spell', name: 'Spell', fields: names(fields).map(field), there },
	inSystem,
});

describe('the names in a sentence', () => {
	it('count entries, by the thousand', () => {
		expect([0, 1, 2, 1125].map(entriesOf)).toEqual(['0 entries', '1 entry', '2 entries', '1,125 entries']);
	});

	it('call a list by the keys on the way to it, and a key without its wrapper', () => {
		expect([listName([]), listName(['data', 'spells'])]).toEqual(['The whole file', 'data: spells']);
		expect([keyName(['fields', 'cost', 'unit'], ['fields', 'name']), keyName(['pk'], ['fields', 'name']), keyName(['cost', 'unit'], null)]).toEqual(['cost: unit', 'pk', 'cost: unit']);
	});
});

describe('what is said before a write', () => {
	it('counts, and knows when there is nothing to do', () => {
		expect(countsSaid(plan({ merged: { added: 1125, changed: 317, gone: names(2) } }))).toBe('1,125 new, 317 changed, 2 not in this file.');
		expect(hasNews(plan({ isUpdate: false }), false)).toBe(true);
		expect([{ added: 1 }, { changed: 1 }, { gone: ['A'] }, {}].map((merged) => [hasNews(plan({ merged }), false), hasNews(plan({ merged }), true)])).toEqual([
			[true, true],
			[true, true],
			[false, true],
			[false, false],
		]);
	});

	it('warns of a changed book, and of entries that come back only where some are new', () => {
		const lost = 'This book was changed after it was imported, in the editor or by hand in its file. Updating loses changes to names and to the fields filled below. Modifiers and other fields stay.';
		expect(changedSaid(plan({ merged: { added: 1 } }))).toBe('Nobody has changed this book since its last import.');
		expect(changedSaid(plan({ changed: true }))).toBe(lost);
		expect(changedSaid(plan({ changed: true, merged: { added: 1 } }))).toBe(`${lost} Entries deleted from the book come back if this file has them.`);
	});

	it('asks about a marked book, a changed one, and one that is both', () => {
		const lost = 'Changes to names and to the fields that are filled are lost. Modifiers and other fields stay.';
		const back = 'Entries deleted from the book come back if this file has them.';
		const merged = { added: 1, changed: 3, gone: names(2) };
		expect(updateQuestion(plan({ marked: true, merged }), false)).toEqual({
			said: 'Update Spells? It is marked as yours.',
			lines: ['1 new, 3 changed, 2 not in this file, which stay.', 'Nobody has changed it since its last import.'],
		});
		expect(updateQuestion(plan({ changed: true, merged }), true)).toEqual({
			said: 'Update Spells? It was changed after it was imported.',
			lines: ['1 new, 3 changed, 2 removed.', lost, back],
		});
		expect(updateQuestion(plan({ marked: true, changed: true, merged: { ...merged, added: 0 } }), false)).toEqual({
			said: 'Update Spells? It is marked as yours.',
			lines: ['0 new, 3 changed, 2 not in this file, which stay.', 'It was changed after it was imported.', lost],
		});
	});

	it('says how a file differs from the last one', () => {
		const ways = ' Import makes a new book. To change Spells instead, select Update Spells anyway.';
		const said = (missing: readonly string[] | null): string => {
			const all = differsSaid('Spells', { fits: false, missing });
			expect(all.endsWith(ways)).toBe(true);
			return all.slice(0, -ways.length);
		};
		const start = 'This file is laid out differently from the last one imported into Spells: ';
		expect(said([])).toBe('Spells no longer says how the last file imported into it was laid out.');
		expect(said(null)).toBe(`${start}its list is not where it was.`);
		expect(said(['desc'])).toBe(`${start}it has no field called "desc".`);
		expect(said(['desc', 'subclasses'])).toBe(`${start}it has no fields called "desc" and "subclasses".`);
		expect(said(names(6))).toBe(`${start}it has no fields called "E1", "E2", "E3", "E4", "E5" and 1 more.`);
		expect(said(names(7))).toBe(`${start}it has no fields called "E1", "E2", "E3", "E4", "E5" and 2 more.`);
	});

	it('says where the book goes, and where what it needs is declared', () => {
		const start = `Will be saved in ${FILE}.`;
		const said = (fields: number, there: boolean, inSystem = true): string => savedSaid(plan({ declares: declares(fields, there, inSystem) }));
		expect(savedSaid(plan())).toBe(start);
		expect(said(9, false)).toBe(`${start} Spell and its 9 fields go into system.json.`);
		expect(said(1, false)).toBe(`${start} Spell and its 1 field go into system.json.`);
		expect(said(0, false)).toBe(`${start} Spell goes into system.json.`);
		expect(said(1, true)).toBe(`${start} 1 new field of Spell goes into system.json.`);
		expect(said(2, true)).toBe(`${start} 2 new fields of Spell go into system.json.`);
		expect(said(2, false, false)).toBe(`${start} Spell and its 2 fields go into the same file, since Emberfall is not marked as yours.`);
	});

	it('warns of a book over 5 MB, and not of one of just that', () => {
		const most = 5 * 1024 * 1024;
		expect(savedSaid(plan({ size: most }))).toBe(`Will be saved in ${FILE}.`);
		expect(savedSaid(plan({ size: 6 * 1024 * 1024 }))).toBe(`Will be saved in ${FILE}. This book will be 6 MB. Obsidian Sync's Standard plan leaves out files over 5 MB.`);
	});

	it('says which items come to no entry, or to one under another id', () => {
		const said = (one: number, by: string | null = null): readonly string[] => itemsSaid(plan({ made: { nameless: one, repeats: one, numbered: one } }), by);
		expect(said(0)).toEqual([]);
		expect(said(1)).toEqual([
			'1 item has no name and is left out.',
			'1 entry is in the file twice, and is written once.',
			'1 shares a name with another, and is told apart by a number.',
		]);
		expect(said(1200, 'the same slug')).toEqual([
			'1,200 items have no name and are left out.',
			'1,200 entries repeat another word for word, and are written once.',
			'1,200 share the same slug with another, and are told apart by a number.',
		]);
	});

	it('calls what entries share by its key, or a name where it is that', () => {
		expect(sharedSaid({ id: ['fields', 'slug'], name: ['fields', 'name'] })).toBe('the same slug');
		expect(sharedSaid({ id: ['name'], name: ['name'] })).toBeNull();
		expect(sharedSaid({ id: ['slug'], name: null })).toBeNull();
	});

	it('counts the values that do not fit, over all fields', () => {
		const of = (...counts: number[]): string | null => doNotFitSaid(plan({ made: { unfit: new Map(counts.map((count, at) => [String(at), { count, of: 12, names: [] }])) } }));
		expect([of(), of(1), of(4, 1200)]).toEqual([null, '1 value does not fit.', '1,204 values do not fit.']);
	});

	it('names what is left out, and says why', () => {
		const rows = names(7).map((name) => row(name));
		expect(outSaid(rows.slice(0, 1))).toBe('1 field is left out: E1');
		expect(outSaid(rows)).toBe('7 fields are left out: E1, E2, E3, E4, E5 and 2 more');
		expect((['empty', 'id', 'addresses', 'same', 'unnamed', 'last-time'] as const).map((why) => whySaid(why, 'Spell'))).toEqual([
			'Empty in every entry',
			'Only tells entries apart',
			'Only web addresses or paths',
			'The same in every entry',
			'No field of that name in Spell',
			'Left out last time',
		]);
		expect(goneSaid('price', 'Rite')).toBe('It went into "price" last time, which Rite no longer has.');
		expect(freshSaid(rows.slice(0, 2))).toBe('New in this file, and left out: E1, E2.');
		expect(unfilledSaid([field('Range'), field('Subclasses')])).toBe('Not in this file any more, so the book keeps what it has: Range, Subclasses.');
		expect(tooFewSaid({ field: 'Level', fit: 12 }, 1319)).toBe('Not matched to Level: only 12 of 1,319 values fit it.');
	});

	it('names the lists that have no names', () => {
		expect(namelessSaid([{ at: ['notes'] }])).toBe('Left out, since nothing in it is named: notes.');
		expect(namelessSaid([{ at: ['notes'] }, { at: ['data', 'rolls'] }])).toBe('Left out, since nothing in them is named: notes and data: rolls.');
	});
});

describe('what is said after one', () => {
	function finished({ plan: parts = {}, standing = {}, ...more }: Partial<Omit<Finished, 'plan' | 'standing'>> & { plan?: Parts; standing?: Partial<Standing> } = {}): Finished {
		const { out = [] } = standing;
		return {
			plan: plan(parts),
			system: 'emberfall',
			folder: 'Emberfall',
			made: null,
			undo: null,
			updates: null,
			removed: false,
			several: false,
			standing: { id: ['name'], name: ['name'], rows: out, match: new Map() as Match, fresh: [], unfilled: [], out, ...standing } as unknown as Standing,
			...more,
		};
	}
	const said = (...of: Parameters<typeof finished>): ReturnType<typeof finishedSaid> => finishedSaid(finished(...of), 'Sheetsmith compendiums');
	const PICK = 'To pick them on a sheet, choose Emberfall under Compendium in the layout editor.';
	const OWN = 'To change one, open it and select Make my version.';

	it('says what a new book is, and how to take it back', () => {
		const entries = [{ id: 'a', name: 'A', fields: {}, spelled: {} }];
		expect(said({ plan: { isUpdate: false, made: { entries } } })).toEqual({
			title: 'Imported 1 entry',
			what: [`Spells is in ${FILE} in the folder Emberfall.`],
			next: [OWN, PICK, `To take this back, delete ${FILE} in the folder Emberfall.`],
		});
	});

	it('names the folder of a game it made, or the two files where the folder was there', () => {
		const last = (there: boolean): string | undefined => said({ plan: { isUpdate: false }, made: { id: 'emberfall', name: 'Emberfall', folder: 'Emberfall', there } }).next.at(-1);
		expect(last(false)).toBe('To take this back, delete the folder Emberfall in Sheetsmith compendiums. That deletes everything in it, so check it first if you have added anything.');
		expect(last(true)).toBe(`To take this back, delete system.json and ${FILE} in the folder Emberfall. The folder was there before.`);
	});

	it('counts an update, and what the file did not have', () => {
		const update = (count: number, removed = false): string | undefined => said({ plan: { merged: { added: 1, changed: 317, gone: names(count) } }, removed }).what[0];
		const start = `1 new and 317 changed, in ${FILE} in the folder Emberfall.`;
		expect(said().title).toBe('Updated Spells');
		expect(said().next).toEqual([OWN, PICK]);
		expect(update(0)).toBe(start);
		expect([update(1), update(2)]).toEqual([`${start} 1 entry not in the file was kept.`, `${start} 2 entries not in the file were kept.`]);
		expect([update(1, true), update(2, true)]).toEqual([`${start} 1 entry was removed.`, `${start} 2 entries were removed.`]);
	});

	it('says what it is a newer version of, what a friend needs, and not to copy an entry that is the user\'s', () => {
		const { what, next } = said({ plan: { ownGame: true, marked: true }, updates: { id: 'core', name: 'Core spells' } });
		expect(what).toContain('It is a newer version of Core spells.');
		expect(next).toEqual([PICK, 'Spells uses kinds and fields kept in system.json. Anyone you send it to needs that file too.']);
	});

	it('names what did not fit, whose it was, and what was left out and why', () => {
		const [level, price, mishap, url] = [row('Level', 319), row('Price', 319), row('Mishap', 90), row('Url', 319)];
		const unfit = new Map([
			[placeKey(level.from), { count: 17, of: 1319, names: ['A', 'B', 'C'] }],
			[placeKey(price.from), { count: 1, of: 319, names: ['A'] }],
		]);
		const match: Match = new Map([[placeKey(url.from), { to: 'out' as const, tooFew: { field: 'Source', fit: 12 } }]]);
		expect(said({ plan: { made: { unfit, nameless: 1 } }, standing: { rows: [level, price, mishap, url], out: [mishap, url], fresh: [mishap], match, unfilled: [field('Range')] } }).what.slice(1)).toEqual([
			'1 item has no name and is left out.',
			'Level: 17 of 1,319 did not fit and were left out, such as in A, B and C.',
			'Price: 1 of 319 did not fit and was left out, in A.',
			'New in this file, and left out: Mishap.',
			'Url is left out. Not matched to Source: only 12 of 319 values fit it.',
			'Not in this file any more, so the book keeps what it has: Range.',
		]);
	});

	it('says a reason once for all it is the reason of, and none for what the user left out', () => {
		const out = ['School', 'Url', 'Source', 'Price', 'Range', 'Mine'].map((label) => row(label, 12));
		const [school, url, source, price, range] = out.map(({ from }) => placeKey(from)) as [string, string, string, string, string];
		const match: Match = new Map([
			[school, { to: 'out', why: 'unnamed' }],
			[url, { to: 'out', why: 'addresses' }],
			[source, { to: 'out', why: 'unnamed' }],
			[price, { to: 'out', gone: 'price' }],
			[range, { to: 'out', why: 'last-time' }],
		]);
		expect(said({ standing: { out, match } }).what.slice(1)).toEqual([
			'School and Source are left out: no field of that name in Spell.',
			'Url is left out: only web addresses or paths.',
			'Range is left out, as last time.',
			'Mine is left out.',
			'Price is left out. It went into "price" last time, which Spell no longer has.',
		]);
	});
});
