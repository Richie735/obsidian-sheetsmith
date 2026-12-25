import { describe, expect, it } from 'vitest';
import { EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { formsOf, sharedEnds } from '../test/json-forms';
import { BYTE_ORDER_MARK, readBook, readSystem } from './compendium';
import {
	addKind,
	changeKind,
	JsonObject,
	kindIndex,
	newBookOfKind,
	newSystemText,
	openBookKinds,
	OpenedKinds,
	OpenedSystem,
	openSystem,
	putKindBack,
	Refusal,
	removeKind,
	renameGame,
} from './compendium-edit';

const MISHAP = { id: 'spell', fields: [{ id: 'mishap', name: 'Mishap', type: 'prose' }] };
const VESSEL = { id: 'vessel', name: 'Vessel', fields: [{ id: 'crew', name: 'Crew', type: 'number', filter: true }] };

function ok<T extends { ok: true }>(result: T | Refusal): T {
	if (!result.ok) throw new Error(result.said);
	return result;
}
const text = (result: { ok: true; text: string } | Refusal): string => ok(result).text;

/** The two files that hold kinds, each opened its own way. */
const HOLDERS: readonly (readonly [string, unknown, (whole: string) => OpenedKinds | Refusal])[] = [
	['a system', EMBERFALL_SYSTEM, (whole) => openSystem(whole, 'system.json')],
	['a book', { ...MY_TABLE, kinds: [MISHAP, VESSEL] }, (whole) => openBookKinds(whole, 'my-table.json')],
];

describe.each(HOLDERS)('one kind of %s', (_, value, open) => {
	describe.each(Object.entries(formsOf(value)))('in %s', (__, form) => {
		it.each([
			['with a byte order mark', BYTE_ORDER_MARK],
			['with none', ''],
		])('changes, adds, deletes and puts back, %s', (___, mark) => {
			const whole = mark + form;
			const was = ok(open(whole));
			const [first, last] = was.kinds as [JsonObject, JsonObject];

			const renamed = text(changeKind(was, 1, { ...last, name: 'Gift' }));
			const shared = sharedEnds(whole, renamed);
			expect(whole.slice(shared.start, whole.length - shared.end)).not.toMatch(/[{}[\]]/);
			expect(text(changeKind(ok(open(renamed)), 1, last))).toBe(whole);

			const more = text(addKind(was, { id: 'ship', name: 'Ship' }));
			const ends = sharedEnds(whole, more);
			expect(ends.start + ends.end).toBe(whole.length);

			for (const at of [0, 1]) {
				const gone = ok(removeKind(was, at));
				expect(ok(open(gone.text)).kinds).toEqual([at === 0 ? last : first]);
				expect(text(putKindBack(ok(open(gone.text)), gone.cut))).toBe(whole);
			}
		});
	});
});

describe.each(Object.entries(formsOf(MY_TABLE)))('a book that declares none yet, in %s', (_, form) => {
	it('gets the list with its first kind, and no other byte changes', () => {
		const made = text(addKind(ok(openBookKinds(form, 'b.json')), MISHAP));
		const ends = sharedEnds(form, made);
		expect(ends.start + ends.end).toBeGreaterThanOrEqual(form.length);
		expect(JSON.parse(made)).toEqual({ ...MY_TABLE, kinds: [MISHAP] });
	});
});

describe.each(Object.entries(formsOf(EMBERFALL_SYSTEM)))('the name of a game, in %s', (_, form) => {
	it('changes alone', () => {
		const open = (whole: string): OpenedSystem => ok(openSystem(whole, 'system.json'));
		const renamed = text(renameGame(open(form), 'Cinderfall'));
		expect(renamed).toBe(form.replace('"Emberfall"', '"Cinderfall"'));
		expect(text(renameGame(open(BYTE_ORDER_MARK + form), 'Cinderfall'))).toBe(BYTE_ORDER_MARK + renamed);
	});
});

it('finds a kind by its id, whatever its case', () => {
	const open = ok(openSystem(JSON.stringify(EMBERFALL_SYSTEM), 'system.json'));
	expect(kindIndex(open, 'KNACK')).toBe(1);
	expect(kindIndex(open, 'vessel')).toBe(-1);
});

describe('a file that is not written', () => {
	it.each([
		['{\n  "system":', 'is not valid JSON at line 2. Fix it there in a text editor, then try again.'],
		['{ "kinds": [] }', 'names no system. Give it "system": { "id": "…", "name": "…" } in a text editor, then try again.'],
		['{ "system": { "id": "a" }, "kinds": {} }', 'has no "kinds" list. Give it one in a text editor, then try again.'],
	])('system.json as %j', (whole, said) => {
		expect(openSystem(whole, 'system.json')).toEqual({ ok: false, said: `system.json ${said}` });
	});

	it('refuses a kind in a book whose kinds are no list, or that is no book', () => {
		expect(openBookKinds('{ "book": { "id": "a" }, "kinds": {}, "entries": [] }', 'a.json')).toEqual({
			ok: false,
			said: 'a.json holds "kinds" that is not a list. Make it a list in a text editor, then try again.',
		});
		expect(openBookKinds('{ "entries": [] }', 'a.json')).toMatchObject({ ok: false });
	});
});

it('writes files the reader has nothing to say of', () => {
	expect(readBook(newBookOfKind({ id: 'homebrew', name: 'Homebrew' }, VESSEL), 'homebrew/homebrew.json')).toMatchObject({ problems: [] });
	expect(readSystem(newSystemText({ id: 'cinder', name: 'Cinder' }), 'system.json')).toMatchObject({ ok: true, problems: [] });
});
