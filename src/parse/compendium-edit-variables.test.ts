import { describe, expect, it } from 'vitest';
import { EMBERFALL_SYSTEM, MY_TABLE } from '../test/compendium-example';
import { formsOf, sharedEnds } from '../test/json-forms';
import { BYTE_ORDER_MARK, readBook, readSystem } from './compendium';
import {
	addVariables,
	changeVariable,
	JsonObject,
	newBookOfVariables,
	openBookVariables,
	OpenedVariables,
	openSystemVariables,
	putVariableBack,
	Refusal,
	removeVariable,
	spelledSo,
	variableIndex,
} from './compendium-edit';

function ok<T extends { ok: true }>(result: T | Refusal): T {
	if (!result.ok) throw new Error(result.said);
	return result;
}
const text = (result: { ok: true; text: string } | Refusal): string => ok(result).text;

const LIST = [
	{ id: 'hp', name: 'Health', also: ['HP', 'Life'] },
	{ id: 'echo', name: 'Echo', heading: 'Defense', weight: 2.5 },
	{ id: '@saves', name: 'All saves' },
];

/** The two files that list variables, each opened its own way, with keys no form knows. */
const HOLDERS: readonly (readonly [string, object, (whole: string) => OpenedVariables | Refusal])[] = [
	['a game', { ...EMBERFALL_SYSTEM, note: { price: 2.5 } }, (whole) => openSystemVariables(whole, 'system.sheetbook')],
	['a book', { ...MY_TABLE, note: { price: 2.5 } }, (whole) => openBookVariables(whole, 'my-table.sheetbook')],
];
const FORMS = ['', BYTE_ORDER_MARK].flatMap((mark) => Object.keys(formsOf({})).flatMap((form) => ['\n', '\r\n'].map((eol) => [mark, form, eol] as const)));
/** A value as a file holds it, `2.5` spelled as `2.50`. */
const written = (value: unknown, [mark, form, eol]: (typeof FORMS)[number]): string =>
	mark + (formsOf(value)[form] as string).replace(/2\.5\b/g, '2.50').replace(/\r?\n/g, eol);

describe.each(HOLDERS)('the variables of %s', (_, value, open) => {
	it('change, are added, go and come back, and no other byte does, in every form of file', () => {
		for (const form of FORMS) {
			const whole = written({ ...value, variables: LIST }, form);
			const was = ok(open(whole));
			const [hp, echo, saves] = was.variables as [JsonObject, JsonObject, JsonObject];

			const renamed = text(changeVariable(was, 1, { ...echo, name: 'Sound' }));
			expect(renamed).toBe(whole.replace('"Echo"', '"Sound"'));
			const spelled = text(changeVariable(was, 1, { ...echo, id: 'sound' }));
			expect(spelled).toBe(whole.replace('"echo"', '"sound"'));

			const more = text(addVariables(was, [{ id: 'ward', name: 'Ward' }, { id: 'tide', name: 'Tide' }]));
			const ends = sharedEnds(whole, more);
			expect(ends.start + ends.end).toBe(whole.length);

			for (const at of [0, 1, 2]) {
				const gone = ok(removeVariable(was, at));
				expect(ok(open(gone.text)).variables).toEqual([hp, echo, saves].filter((__, index) => index !== at));
				expect(text(putVariableBack(ok(open(gone.text)), gone.cut))).toBe(whole);
			}
		}
	});

	it('get their list with the first, and nothing else changes', () => {
		for (const form of FORMS) {
			const whole = written(value, form);
			const made = text(addVariables(ok(open(whole)), [{ id: 'ward', name: 'Ward' }]));
			const ends = sharedEnds(whole, made);
			expect(ends.start + ends.end).toBe(whole.length);
			expect(JSON.parse(made.replace(BYTE_ORDER_MARK, ''))).toEqual({ ...value, variables: [{ id: 'ward', name: 'Ward' }] });
		}
	});

	it('leave an empty list behind the last', () => {
		const whole = written({ ...value, variables: [LIST[0]] }, FORMS[0] as (typeof FORMS)[number]);
		const gone = ok(removeVariable(ok(open(whole)), 0));
		expect((JSON.parse(gone.text) as JsonObject).variables).toEqual([]);
		expect(text(putVariableBack(ok(open(gone.text)), gone.cut))).toBe(whole);
	});

	it('are not written over what is no list', () => {
		const said = open(JSON.stringify({ ...value, variables: { hp: 1 } }));
		expect(said).toEqual({ ok: false, said: expect.stringMatching(/^The "variables" of \S+ is not a list\. Make it a list, then add this\.$/) as string });
	});
});

it('stand on a line each in a file of lines', () => {
	const whole = `${JSON.stringify(EMBERFALL_SYSTEM, null, '\t')}\n`;
	const first = text(addVariables(ok(openSystemVariables(whole, 's')), [{ id: 'hp', name: 'Health' }]));
	const second = text(addVariables(ok(openSystemVariables(first, 's')), [{ id: 'ward', name: 'Ward', also: ['W'] }]));
	expect(second.endsWith(`,
	"variables": [
		{ "id": "hp", "name": "Health" },
		{ "id": "ward", "name": "Ward", "also": ["W"] }
	]
}
`)).toBe(true);
});

it('are found by a spelling as it is, capitals included', () => {
	const variables = [{ id: 'Might' }, { id: ' might ' }, { id: 'might' }];
	expect(variableIndex({ variables }, 'might')).toBe(1);
	expect(spelledSo({ variables }, 'might')).toBe(2);
	expect(variableIndex({ variables }, 'MIGHT')).toBe(-1);
});

it('make a new book the reader has nothing to say of', () => {
	const made = newBookOfVariables({ id: 'homebrew', name: 'Homebrew' }, [{ id: 'hp', name: 'Health' }]);
	const read = readBook(made, 'homebrew.sheetbook');
	expect(read.ok && [read.problems, read.listed.map(({ id }) => id)]).toEqual([[], ['hp']]);
	expect(readSystem(JSON.stringify({ ...EMBERFALL_SYSTEM, variables: [] }), 's')).toMatchObject({ ok: true, problems: [] });
});
