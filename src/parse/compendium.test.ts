import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import {
	CORE_REVISED,
	CORE_RULES,
	EMBERFALL_FILES,
	EMBERFALL_LAYOUT,
	EMBERFALL_SYSTEM,
	MY_TABLE,
	systemOf,
} from '../test/compendium-example';
import {
	assembleSystem,
	CompendiumSystem,
	entryFor,
	entryTitle,
	isReplaced,
	isTieKey,
	kindIn,
	parseTie,
	problemText,
	readBook,
	readSystem,
	replacedTies,
	replacementsOf,
	tieOf,
} from './compendium';
import { spellingAt } from './json-splice';
import { spellTypedEffect } from './modifier-cell';
import { EntryModifier } from '../types';

/** Every fenced `json` block of the spec, in the order it holds them. */
function documentBlocks(): string[] {
	const text = readFileSync('docs/features/compendium.md', 'utf8');
	return [...text.matchAll(/^```json\n([\s\S]*?)^```$/gm)].map((found) => found[1] ?? '');
}

const said = (system: CompendiumSystem): string[] => system.problems.map(problemText);
const titles = (system: CompendiumSystem, tie: string): string[] =>
	replacementsOf(system, tie).map(entryTitle);
/** Every entry the picker lists with **Show replaced entries** off. */
const shown = (system: CompendiumSystem): string[] =>
	system.entries.filter((entry) => !isReplaced(system, entry.tie)).map((entry) => entry.tie);

/** A modifier as its file spells it. */
const changeOf = ({ effect, applies }: EntryModifier): string[] => [spellTypedEffect(effect), applies];

/** A book of spells holding only what a case names. */
function book(
	id: string,
	entries: readonly Record<string, unknown>[],
	more: Record<string, unknown> = {},
): Record<string, unknown> {
	return {
		book: { id, name: `Book ${id}`, ...more },
		entries: entries.map((entry) => ({ kind: 'spell', name: `Name ${String(entry.id)}`, ...entry })),
	};
}

const only = (files: Record<string, unknown>): CompendiumSystem =>
	systemOf({ 'system.json': EMBERFALL_SYSTEM, ...files });

describe('the documented example', () => {
	it('is what the shared test module holds', () => {
		expect(documentBlocks().map((text) => JSON.parse(text) as unknown)).toEqual([
			EMBERFALL_SYSTEM,
			CORE_RULES,
			CORE_REVISED,
			MY_TABLE,
			EMBERFALL_LAYOUT,
		]);
	});

	it('reads as 10 entries in 3 books with no problem', () => {
		const [declared, ...books] = documentBlocks();
		const read = readSystem(declared ?? '', 'system.json');
		if (!read.ok) throw new Error(read.problem.said);
		const system = assembleSystem(
			read.system,
			books.slice(0, 3).map((text, at) => readBook(text, `${at}.json`)),
			read.problems,
		);
		expect(system.entries).toHaveLength(10);
		expect(system.books.map((one) => one.name)).toEqual([
			'Core rules',
			'Core rules, revised',
			'My table',
		]);
		expect(said(system)).toEqual([]);
	});

	it('keeps an entry value by its type', () => {
		const ward = entryFor(systemOf(EMBERFALL_FILES), 'core-rules/lantern-ward');
		expect([...(ward?.values ?? [])]).toEqual([
			['level', 1],
			['casting', '1 action'],
			['range', 'Self'],
			['paths', ['Ash', 'Tide']],
			['text', 'A pane of warm light hangs between you and harm.'],
			['stronger', 'The light also covers one ally beside you.'],
		]);
		expect(ward?.modifiers.map(changeOf)).toEqual([['armor += 2 as ward', 'while on']]);
	});
});

describe('a fault loses only itself', () => {
	it('names the file and the fix, and keeps everything else', () => {
		const system = systemOf({
			...EMBERFALL_FILES,
			'broken.json': '{\n  "book":',
			'homebrew/faults.json': book('faults', [
				{ id: undefined, name: 'No id' },
				{ id: 'wrong', fields: { level: 'two', range: 'Near' } },
				{
					id: 'bad-modifier',
					modifiers: [
						{ change: 'armor', applies: 'always' },
						{ change: 'armor += 1' },
						{ change: 'armor += 1; might += 1', applies: 'always' },
						{ change: 'armor += 2', applies: 'always' },
					],
				},
			]),
		});
		expect(system.entries).toHaveLength(12);
		const wrong = entryFor(system, 'faults/wrong');
		expect(wrong?.values.has('level')).toBe(false);
		expect(wrong?.values.get('range')).toBe('Near');
		expect(entryFor(system, 'faults/bad-modifier')?.modifiers.map(changeOf)).toEqual([
			['armor += 2', 'always'],
		]);
		expect(said(system)).toEqual([
			'broken.json: It is not valid JSON at line 2. Fix it there, and what it holds is read again.',
			'homebrew/faults.json, "No id": It has no id, so it is left out. Add an "id". Use letters, digits, - and _, starting with a letter or a digit.',
			'homebrew/faults.json, "Name wrong": Level is not a number with no quotation marks, so it is left out. Correct it.',
			'homebrew/faults.json, "Name bad-modifier": The modifier "armor" names no value and operator, so it is left out. Write it as "armor += 2".',
			'homebrew/faults.json, "Name bad-modifier": The modifier "armor += 1" does not say when it applies, so it is left out. Add "applies": "always" or "applies": "while on".',
			'homebrew/faults.json, "Name bad-modifier": The modifier "armor += 1; might += 1" holds a ;, so it is left out. Write each change as a modifier of its own.',
		]);
	});

	it('loses a file that names no book', () => {
		const system = only({ 'a.json': { entries: [] }, 'b.json': [] });
		expect(said(system)).toEqual([
			expect.stringContaining('a.json: It names no book'),
			expect.stringContaining('b.json: It holds a list or a value'),
		]);
	});

	it('loses an entry of a kind the system does not declare', () => {
		const system = only({ 'a.json': book('a', [{ id: 'x', kind: 'relic' }, { id: 'y' }]) });
		expect(system.entries.map((entry) => entry.tie)).toEqual(['a/y']);
		expect(said(system)).toEqual([
			'a.json, "Name x": Emberfall has no kind called "relic", so it is left out. Use a kind it has, or add the file that declares this one.',
		]);
	});

	it.each([
		['text', { range: 3 }],
		['toggle', { flag: 'yes' }],
		['list', { paths: 'Ash' }],
		['list item', { paths: ['Ash', 1] }],
		['prose', { text: true }],
		['null', { range: null }],
	])('drops a value that does not match a field of type %s', (_, fields) => {
		const kinds = [
			{
				...EMBERFALL_SYSTEM.kinds[0],
				fields: [
					...(EMBERFALL_SYSTEM.kinds[0]?.fields ?? []),
					{ id: 'flag', name: 'Flag', type: 'toggle' },
				],
			},
		];
		const system = systemOf({
			'system.json': { ...EMBERFALL_SYSTEM, kinds },
			'a.json': book('a', [{ id: 'x', fields }]),
		});
		expect(entryFor(system, 'a/x')?.values.size).toBe(0);
		expect(system.problems).toHaveLength(1);
	});

	it('reads an empty value as none, and says nothing', () => {
		const system = only({
			'a.json': book('a', [{ id: 'x', fields: { range: ' ', paths: [], text: '' } }]),
		});
		expect(entryFor(system, 'a/x')?.values.size).toBe(0);
		expect(system.problems).toEqual([]);
	});

	it('refuses a system it cannot read, and keeps one with a broken kind', () => {
		expect(readSystem('{', 'system.json').ok).toBe(false);
		expect(readSystem('{"system":{"id":"a b"},"kinds":[]}', 'system.json').ok).toBe(false);
		expect(readSystem('{"system":{"id":"a"}}', 'system.json').ok).toBe(false);
		const read = readSystem(
			JSON.stringify({
				system: { id: 'a' },
				kinds: [
					{ name: 'No id' },
					{ id: 'k', fields: [{ id: 'one', type: 'dice' }, { id: 'two', type: 'text' }] },
					{ id: 'K' },
				],
			}),
			'system.json',
		);
		if (!read.ok) throw new Error(read.problem.said);
		expect(read.system).toMatchObject({
			id: 'a',
			name: 'a',
			kinds: [
				{ id: 'k', name: 'k', fields: [{ id: 'two', name: 'two', type: 'text', filter: false }] },
			],
		});
		expect(read.problems).toHaveLength(3);
	});
});

describe('what is reported and still read', () => {
	it('reports an undeclared field once a file, and keeps the entry', () => {
		const system = only({
			'a.json': book('a', [
				{ id: 'x', fields: { school: 'Fire', level: 1 } },
				{ id: 'y', fields: { school: 'Ice' } },
			]),
		});
		expect(system.entries).toHaveLength(2);
		expect(said(system)).toEqual([
			'a.json, "Name x": Spell has no field called "school", so it is not shown. Use a field it has, or add the file that declares this one.',
		]);
	});

	it('uses the first of two entries with one id, and names both files', () => {
		const system = only({
			'b.json': book('core', [{ id: 'x', name: 'Second' }]),
			'a.json': book('core', [{ id: 'x', name: 'First' }]),
		});
		expect(entryFor(system, 'core/x')?.name).toBe('First');
		expect(system.entries).toHaveLength(1);
		expect(said(system)).toEqual([
			'b.json, "Second": The id "core/x" is already used in a.json, so this one is left out. Give it an id of its own.',
		]);
	});

	it('uses the first name where two files of a book disagree', () => {
		const system = only({
			'a.json': { book: { id: 'core' }, entries: [] },
			'b.json': { book: { id: 'core', name: 'Core', updates: 'old' }, entries: [] },
			'c.json': { book: { id: 'core', name: 'Kore', updates: 'older' }, entries: [] },
		});
		expect(system.books).toEqual([{ id: 'core', name: 'Core', updates: 'old' }]);
		expect(said(system)).toEqual([
			'c.json: It calls the book "core" "Kore", where b.json calls it "Core". The second is used. Make the two agree.',
			'c.json: It says "core" updates "older", where b.json says "old". The second is used. Make the two agree.',
		]);
	});

	it('reports a loop, and ignores the link that closed it', () => {
		const system = only({
			'a.json': book('a', [
				{ id: 'x', replaces: 'a/y' },
				{ id: 'y', replaces: 'a/x' },
				{ id: 'z', replaces: 'a/z' },
			]),
		});
		expect(shown(system)).toEqual(['a/x', 'a/z']);
		expect(said(system)).toEqual([
			'a.json, "Name y": It replaces "a/x", which already comes after it, so that is ignored. Remove "replaces" from the older entry.',
			'a.json, "Name z": It replaces "a/z", which already comes after it, so that is ignored. Remove "replaces" from the older entry.',
		]);
	});

	it('reports books that update each other once, not once an entry', () => {
		const system = only({
			'a.json': book('a', [{ id: 'x' }, { id: 'y' }], { updates: 'b' }),
			'b.json': book('b', [{ id: 'x' }, { id: 'y' }], { updates: 'a' }),
		});
		expect(system.problems).toHaveLength(1);
		expect(shown(system)).toEqual(['b/x', 'b/y']);
	});

	it('reports `replaces` naming an entry its book lacks, or one of another kind', () => {
		const system = only({
			'a.json': book('a', [
				{ id: 'x', replaces: 'a/gone' },
				{ id: 'k', kind: 'knack' },
				{ id: 'y', replaces: 'a/k' },
			]),
		});
		expect(said(system)).toEqual([
			'a.json, "Name x": It replaces "a/gone", which that book does not have. Correct the id, or remove "replaces".',
			'a.json, "Name y": It replaces "a/k", which is another kind of entry, so that is ignored. Name one of the same kind.',
		]);
		expect(titles(system, 'a/gone')).toEqual(['Name x (Book a)']);
		expect(isReplaced(system, 'a/k')).toBe(false);
	});

	it('reads a name on one line, and loses an entry whose name is only spaces', () => {
		const system = only({
			'a.json': book('a', [
				{ id: 'x', name: '  ' },
				{ id: 'y', name: ' Two\nlines ' },
				{ id: 'z', name: 'Three\r\n\r\nlines' },
			]),
		});
		expect(system.entries.map((entry) => entry.name)).toEqual(['Two lines', 'Three lines']);
		expect(said(system)).toEqual([
			'a.json, "x": It has no name, so it is left out. Add a "name".',
			'a.json, "Two lines": Its name holds a line break, which is read as a space. Put it on one line.',
			'a.json, "Three lines": Its name holds a line break, which is read as a space. Put it on one line.',
		]);
	});

	it('reports prose that never closes its code block', () => {
		const system = only({
			'a.json': book('a', [{ id: 'x', fields: { text: 'One\n~~~\ncode' } }]),
		});
		expect(entryFor(system, 'a/x')?.values.get('text')).toBe('One\n~~~\ncode');
		expect(said(system)).toEqual([expect.stringContaining('opens a code block')]);
	});

	it.each([
		['under math left open, which a pick makes text', '$$\nx\n\n~~~\ncode', 1],
		['under a tag, after math left open there', '<b>x</b>\n$$\n\n```\n$$', 1],
		['and not one that math under a tag holds', '<b>x</b>\n$$\n```\n$$', 0],
		['and not a fence in math that ends', '$$\n~~~\n$$', 0],
		['and not one in math that ends, in a file with Windows line ends', '$$\r\n~~~\r\n$$\r\n', 0],
	])('reports one %s', (_, text, times) => {
		expect(said(only({ 'a.json': book('a', [{ id: 'x', fields: { text } }]) }))).toHaveLength(times);
	});
});

describe('what replaces what', () => {
	it('is by id in a book that updates another, and by `replaces` in any', () => {
		const system = systemOf(EMBERFALL_FILES);
		expect(titles(system, 'core-rules/lantern-ward')).toEqual([
			'Lantern ward (Core rules, revised)',
		]);
		expect(titles(system, 'core-rules/ember-lash')).toEqual(['Cinder lash (Core rules, revised)']);
		expect(titles(system, 'core-rules/tide-step')).toEqual([
			'Tide step (Core rules, revised)',
			'Tide step, the long way (My table)',
		]);
		expect(shown(system)).toEqual([
			'core-revised/lantern-ward',
			'core-revised/cinder-lash',
			'core-revised/tide-step',
			'core-rules/ward-training',
			'core-rules/rooftop-runner',
			'my-table/long-tide-step',
			'my-table/salt-oath',
		]);
	});

	it('follows an absent book, and reports nothing about it', () => {
		const files: Record<string, unknown> = { ...EMBERFALL_FILES };
		delete files['core-rules.json'];
		const system = systemOf(files);
		expect(said(system)).toEqual([]);
		expect(titles(system, 'core-rules/ember-lash')).toEqual(['Cinder lash (Core rules, revised)']);
		expect(titles(system, 'core-rules/lantern-ward')).toEqual([
			'Lantern ward (Core rules, revised)',
		]);
		expect(replacedTies(system, 'core-revised/cinder-lash')).toContain('core-rules/ember-lash');
	});

	it('names the last entry of each branch', () => {
		const system = systemOf({
			...EMBERFALL_FILES,
			'third.json': book('third', [{ id: 'longest', replaces: 'my-table/long-tide-step' }]),
		});
		expect(titles(system, 'core-rules/tide-step')).toEqual([
			'Name longest (Book third)',
			'Tide step (Core rules, revised)',
		]);
		expect(replacedTies(system, 'third/longest')).toEqual([
			'my-table/long-tide-step',
			'core-rules/tide-step',
		]);
	});

	it('names an entry two branches meet at once', () => {
		const system = only({
			'a.json': book('a', [{ id: 'old' }]),
			'b.json': book('b', [{ id: 'left', replaces: 'a/old' }]),
			'c.json': book('c', [{ id: 'right', replaces: 'a/old' }]),
			'd.json': book('d', [{ id: 'right', replaces: 'b/left' }], { updates: 'c' }),
		});
		expect(titles(system, 'a/old')).toEqual(['Name right (Book d)']);
		expect(shown(system)).toEqual(['d/right']);
	});

	it('shows only the last of a chain, through a book that skipped an entry', () => {
		const system = only({
			'a.json': book('a', [{ id: 'x' }, { id: 'y' }]),
			'b.json': book('b', [{ id: 'x' }], { updates: 'a' }),
			'c.json': book('c', [{ id: 'x' }, { id: 'y' }], { updates: 'b' }),
		});
		expect(shown(system)).toEqual(['c/x', 'c/y']);
		expect(system.problems).toEqual([]);
	});

	it('leaves two unrelated books sharing a name alone', () => {
		const system = only({
			'a.json': book('a', [{ id: 'x', name: 'Same' }]),
			'b.json': book('b', [{ id: 'x', name: 'Same' }]),
		});
		expect(shown(system)).toEqual(['a/x', 'b/x']);
	});

	it('does not replace an entry of another kind that shares the id', () => {
		const system = only({
			'a.json': book('a', [{ id: 'x', kind: 'knack' }]),
			'b.json': book('b', [{ id: 'x' }], { updates: 'a' }),
		});
		expect(shown(system)).toEqual(['a/x', 'b/x']);
		expect(system.problems).toEqual([]);
	});
});

describe('names a file may spell like an inherited one', () => {
	it('finds nothing inherited', () => {
		const text = JSON.stringify(
			book('constructor', [
				{ id: 'constructor', fields: { constructor: 'x' } },
				{ id: 'toString', kind: 'constructor' },
			]),
		).replace('"constructor":"x"', '"constructor":"x","__proto__":{"level":3}');
		const system = only({ 'a.json': text });
		const entry = entryFor(system, 'constructor/constructor');
		expect(entry?.values.size).toBe(0);
		expect(system.entries).toHaveLength(1);
		expect(entryFor(system, 'a/__proto__')).toBeNull();
		expect(replacementsOf(system, 'constructor/toString')).toEqual([]);
		// `__proto__` starts with an underscore, so it is no id at all.
		expect(parseTie('__proto__/x')).toBeNull();
		expect(said(system).filter((line) => line.includes('__proto__'))).toHaveLength(1);
	});

	it('reads a kind declared with an inherited name', () => {
		const system = systemOf({
			'system.json': {
				system: { id: 's' },
				kinds: [{ id: 'constructor', fields: [{ id: 'constructor', type: 'number' }] }],
			},
			'a.json': book('a', [
				{ id: 'x', kind: 'constructor', fields: {} },
				{ id: 'y', kind: 'constructor', fields: { constructor: 2 } },
			]),
		});
		expect(entryFor(system, 'a/x')?.values.has('constructor')).toBe(false);
		expect(entryFor(system, 'a/y')?.values.get('constructor')).toBe(2);
	});
});

describe('a tie', () => {
	it('is a book and an entry, in any alphabet', () => {
		expect(parseTie(' core-rules / ember-lash ')).toBe('core-rules/ember-lash');
		expect(parseTie('livro-básico/fúria')).toBe('livro-básico/fúria');
		expect(parseTie('基本/火')).toBe('基本/火');
		for (const text of ['', 'ember-lash', 'a/b/c', '-a/b', 'a b/c', '[[a/b]]', 'a:b/c']) {
			expect(parseTie(text)).toBeNull();
		}
	});

	it('is found in a record whatever its line is spelled like', () => {
		expect(isTieKey('compendium  ENTRY')).toBe(true);
		expect(isTieKey('Compendium')).toBe(false);
		expect(tieOf({ Level: '1', 'compendium entry': 'Core-Rules/x' })).toBe('Core-Rules/x');
		expect(tieOf({ 'Compendium entry': 'nothing' })).toBeNull();
		expect(tieOf({ Level: '1' })).toBeNull();
	});

	it('finds its entry whatever its case', () => {
		expect(entryFor(systemOf(EMBERFALL_FILES), 'Core-Rules/Ember-Lash')?.name).toBe('Ember lash');
	});
});

describe('a book that declares kinds', () => {
	const MISHAP = { id: 'mishap', name: 'Mishap', type: 'prose' };
	const VESSEL = { id: 'vessel', name: 'Vessel', fields: [{ id: 'crew', name: 'Crew', type: 'number', filter: true }] };
	const kinds = (id: string, declared: unknown, entries: Record<string, unknown>[] = []): Record<string, unknown> => ({
		...book(id, entries),
		kinds: declared,
	});
	const fieldsOf = (system: CompendiumSystem, id: string): string[] | undefined => kindIn(system, id)?.fields.map((field) => field.id);

	it('adds a field after the game\'s own, and a kind of its own, for every entry', () => {
		const system = systemOf({
			...EMBERFALL_FILES,
			'homebrew/ours.json': kinds('ours', [{ id: 'Spell', fields: [MISHAP] }, VESSEL], [
				{ id: 'gull', kind: 'vessel', fields: { crew: 4 } },
				{ id: 'fog', fields: { mishap: 'You are lost.' } },
			]),
			'z.json': book('z', [{ id: 'x', fields: { mishap: 'Damp.' } }]),
		});
		expect(said(system)).toEqual([]);
		expect(system.kinds.map(({ id }) => id)).toEqual(['spell', 'knack', 'vessel']);
		expect(fieldsOf(system, 'spell')).toEqual(['level', 'casting', 'range', 'paths', 'text', 'stronger', 'mishap']);
		expect(kindIn(system, 'vessel')).toEqual({ id: 'vessel', name: 'Vessel', fields: [{ id: 'crew', name: 'Crew', type: 'number', filter: true }] });
		expect(entryFor(system, 'ours/gull')?.values.get('crew')).toBe(4);
		expect(entryFor(system, 'z/x')?.values.get('mishap')).toBe('Damp.');
		// Which file says what, which is what a change to it needs.
		expect(system.declared.map(({ file, book: from, id, name }) => [file, from, id, name])).toEqual([
			['system.json', null, 'spell', 'Spell'],
			['system.json', null, 'knack', 'Knack'],
			['homebrew/ours.json', 'ours', 'Spell', ''],
			['homebrew/ours.json', 'ours', 'vessel', 'Vessel'],
		]);
	});

	it('takes the first of two files, by path, and the first name given', () => {
		const system = only({
			'b.json': kinds('b', [{ ...VESSEL, name: 'Boat', fields: [{ id: 'crew', name: 'Hands', type: 'number' }, MISHAP] }]),
			'a.json': kinds('a', [{ id: 'vessel', fields: [{ id: 'crew', name: 'Crew', type: 'number' }] }]),
			'c.json': kinds('c', [VESSEL]),
		});
		expect(kindIn(system, 'vessel')).toMatchObject({ name: 'Boat', fields: [{ name: 'Crew' }, { name: 'Mishap' }] });
		// They agree on what it holds, so there is nothing to say.
		expect(said(system)).toEqual([]);
	});

	it('uses the game\'s where both have a field, and says so only where the types differ', () => {
		const spell = { ...EMBERFALL_SYSTEM.kinds[0], fields: [...(EMBERFALL_SYSTEM.kinds[0]?.fields ?? []), { id: 'mishap', name: 'Mishap', type: 'text' }] };
		const files = (type: string): Record<string, unknown> => ({
			'system.json': { ...EMBERFALL_SYSTEM, kinds: [spell] },
			'homebrew/my-table.json': kinds('my-table', [{ id: 'spell', fields: [{ ...MISHAP, type }] }], [{ id: 'fog', fields: { mishap: 'Lost.' } }]),
		});
		const same = systemOf(files('text'));
		expect([said(same), entryFor(same, 'my-table/fog')?.values.get('mishap')]).toEqual([[], 'Lost.']);
		const other = systemOf(files('prose'));
		expect(said(other)).toEqual(['homebrew/my-table.json: Spell already has a field called "mishap", as text. That one is used, so remove yours.']);
		expect(entryFor(other, 'my-table/fog')?.values.get('mishap')).toBe('Lost.');
	});

	it('keeps what it adds to a kind the game drops, and says the rest is undeclared', () => {
		const system = systemOf({
			'system.json': { ...EMBERFALL_SYSTEM, kinds: [] },
			'a.json': kinds('a', [{ id: 'spell', fields: [MISHAP] }], [{ id: 'fog', fields: { mishap: 'Lost.', range: 'Near' } }]),
		});
		expect(entryFor(system, 'a/fog')?.values).toEqual(new Map([['mishap', 'Lost.']]));
		expect(said(system)).toEqual(['a.json, "Name fog": spell has no field called "range", so it is not shown. Use a field it has, or add the file that declares this one.']);
	});

	it('keeps its entries where its "kinds" is not a list, and loses only a broken one of a list', () => {
		const system = only({
			'a.json': kinds('a', { vessel: VESSEL }, [{ id: 'x' }]),
			'b.json': kinds('b', [{ name: 'No id' }, VESSEL], [{ id: 'gull', kind: 'vessel' }]),
		});
		expect(system.entries.map(({ tie }) => tie)).toEqual(['a/x', 'b/gull']);
		expect(said(system)).toEqual([
			'a.json: Its "kinds" is not a list, so it adds none. Make it a list.',
			'b.json: Kind 1 has no id that can be used, so it is left out. Use letters, digits, - and _, starting with a letter or a digit.',
		]);
	});

	it('is needed by another that uses its kind or its field, which says so until it is there', () => {
		const homebrew = {
			...EMBERFALL_FILES,
			'homebrew/homebrew.json': book('homebrew', [
				{ id: 'gull', kind: 'vessel', name: 'Gull', fields: { crew: 4 } },
				{ id: 'fog', name: 'Fog walk', fields: { mishap: 'Lost.' } },
			]),
		};
		const alone = systemOf(homebrew);
		expect(said(alone)).toEqual([
			'homebrew/homebrew.json, "Gull": Emberfall has no kind called "vessel", so it is left out. Use a kind it has, or add the file that declares this one.',
			'homebrew/homebrew.json, "Fog walk": Spell has no field called "mishap", so it is not shown. Use a field it has, or add the file that declares this one.',
		]);
		expect(entryFor(alone, 'homebrew/gull')).toBeNull();
		expect(entryFor(alone, 'homebrew/fog')?.name).toBe('Fog walk');
		const both = systemOf({ ...homebrew, 'homebrew/ours.json': kinds('ours', [{ id: 'spell', fields: [MISHAP] }, VESSEL]) });
		expect(said(both)).toEqual([]);
		expect(entryFor(both, 'homebrew/gull')?.values.get('crew')).toBe(4);
	});
});

it('reads a file with one text of millions of characters, and its numbers as they are spelled', () => {
	const long = 'a\\\\\\"9.0 '.repeat(1_200_000);
	const read = readBook(`{ "book": { "id": "b", "name": "B" }, "entries": [ { "id": "e", "text": "${long}", "n": 2.50 } ] }`, 'b.json');
	if (!read.ok) throw new Error('not read');
	expect(read.entries).toEqual([{ id: 'e', text: 'a\\"9.0 '.repeat(1_200_000), n: 2.5 }]);
	expect(spellingAt(spellingAt(read.spelled, 0), 'n')).toBe('2.50');
});

describe('a file that is a copy of another', () => {
	const ids = (count: number, from = 0): Record<string, unknown>[] => Array.from({ length: count }, (_, at) => ({ id: `e${at + from}` }));
	const looks = (copy: string, of: string): string =>
		`${copy}: It looks like a copy of ${of}, so it is not used or changed. Keep it as a backup, or delete it. To use it instead, delete the other file.`;
	const numbered = (copy: string, of: string, which = 'it'): string => `${looks(copy, of)} If it is another part of the book, give ${which} a name without the number at the end.`;
	const used = ({ files }: CompendiumSystem): string[] => files.map(({ file }) => file);

	it('is left out whole, with one line for a book of 300 entries', () => {
		const system = only({ 'big.sheetbook': book('big', ids(300)), 'big 1.sheetbook': book('big', ids(300).map((one) => ({ ...one, name: 'Edited' }))) });
		expect(said(system)).toEqual([numbered('big 1.sheetbook', 'big.sheetbook')]);
		expect([system.entries.length, system.copies, used(system)]).toEqual([300, ['big 1.sheetbook'], ['big.sheetbook']]);
		expect(entryFor(system, 'big/e0')?.name).toBe('Name e0');
	});

	it.each([
		['json', 'json'],
		['json', 'sheetbook'],
		['sheetbook', 'json'],
	])('is told whichever endings the two have: .%s and .%s', (one, other) => {
		const system = only({ [`homebrew/mine 1.${other}`]: book('mine', ids(4)), [`homebrew/mine.${one}`]: book('mine', ids(4)) });
		expect(said(system)).toEqual([numbered(`homebrew/mine 1.${other}`, `homebrew/mine.${one}`)]);
	});

	it('is each of several, by the file that is used', () => {
		const files = ['mine 1.json', 'mine 1 1.json', 'mine 10.json', 'MINE 2.json'];
		const system = only({ 'homebrew/mine.json': book('mine', ids(2)), ...Object.fromEntries([...files.map((name) => `homebrew/${name}`), 'homebrew 1/mine.json'].map((path) => [path, book('mine', ids(2))])) });
		expect(used(system)).toEqual(['homebrew/mine.json']);
		expect(said(system)).toHaveLength(5);
		for (const line of said(system)) expect(line).toContain('It looks like a copy of homebrew/mine.json, so');
	});

	it('says nothing of its own faults', () => {
		const odd = { kind: 'nothing', name: '' };
		const system = only({ 'mine.json': book('mine', ids(2)), 'mine 1.json': book('mine', [...ids(2), odd]) });
		expect(said(system)).toEqual([numbered('mine 1.json', 'mine.json')]);
	});

	// Each condition just missed, and every one of these files stays its book's.
	it.each<[string, Record<string, unknown>, number]>([
		['another book', { 'mine 1.json': book('yours', ids(4)) }, 8],
		['a folder more', { 'backup/mine 1.json': book('mine', ids(1, 9)) }, 5],
		['a name of its own', { 'spells.json': book('mine', ids(1, 9)) }, 5],
		['two of two, under a name of its own', { 'backup.json': book('mine', ids(2)) }, 4],
		['a digit and no space', { 'mine1.json': book('mine', ids(1, 9)) }, 5],
		['two of two, with words added', { 'mine-more.json': book('mine', ids(2)) }, 4],
		['three of seven, with words added', { 'mine-more.json': book('mine', [...ids(3), ...ids(4, 9)]) }, 8],
		['no entries, with words added', { 'mine-kinds.json': book('mine', []) }, 4],
	])('is not one with %s', (_, files, entries) => {
		const system = only({ 'mine.json': book('mine', ids(4)), ...files });
		expect(system.copies).toEqual([]);
		expect(used(system)).toHaveLength(2);
		expect(system.entries).toHaveLength(entries);
	});

	it('is one with the same just met', () => {
		for (const file of [
			{ 'mine 1.json': book('mine', [{ id: 'e0' }, { id: 'x' }, { id: 'y' }]) },
			{ 'mine 1.json': book('mine', ids(9, 20)) },
			{ 'mine-more.json': book('mine', [...ids(3), ...ids(3, 9)]) },
			{ 'backup.json': book('mine', [...ids(3), ...ids(3, 9)]) },
			{ 'mine 1.json': book('mine', []) },
		]) {
			const system = only({ 'mine.json': book('mine', ids(4)), ...file });
			expect([system.copies, system.entries.length]).toEqual([Object.keys(file), 4]);
		}
	});

	it('is none of a book split over files that are named alike', () => {
		const parts = ['core.json', 'spells.json', 'spells-2.json', 'spells3.sheetbook', 'spells-high.json', 'spells 2/high.json', 'core-more.json'];
		const system = only(Object.fromEntries(parts.map((path, at) => [path, book('core', ids(20, at * 20))])));
		expect([system.copies, system.problems, system.entries.length]).toEqual([[], [], 140]);
		expect(new Set(used(system))).toEqual(new Set(parts));
	});

	it('is a part of the book too where its name has the number, and its line says how it is read', () => {
		const field = (id: string): Record<string, unknown> => ({ id: 'ship', name: 'Ship', fields: [{ id, name: id, type: 'text' }] });
		const kinds = (id: string): Record<string, unknown> => ({ ...book('mine', []), kinds: [field(id)] });
		const system = only({ 'mine.json': kinds('hull'), 'mine 2.json': kinds('sail') });
		expect(said(system)).toEqual([numbered('mine 2.json', 'mine.json')]);
		const fields = ({ kinds: all }: CompendiumSystem): string[] | undefined => all.find(({ id }) => id === 'ship')?.fields.map(({ id }) => id);
		expect(fields(system)).toEqual(['hull']);
		expect(fields(only({ 'mine.json': kinds('hull'), 'mine-2.json': kinds('sail') }))).toEqual(['hull', 'sail']);
	});

	it('says that its folder has the number, where that is what does', () => {
		const system = only({ 'homebrew/mine.json': book('mine', ids(2)), 'homebrew 1/mine.json': book('mine', ids(2)) });
		expect(said(system)).toEqual([numbered('homebrew 1/mine.json', 'homebrew/mine.json', 'its folder')]);
	});

	it('is told by its name however little of the original is left', () => {
		for (const left of [3, 1, 0]) {
			const system = only({ 'mine.json': book('mine', ids(left)), 'mine 1.json': book('mine', ids(4)) });
			expect([system.copies, system.entries.length]).toEqual([['mine 1.json'], left]);
		}
	});

	it('says nothing of a number where what it holds tells it', () => {
		expect(said(only({ 'mine.json': book('mine', ids(4)), 'backup.json': book('mine', ids(4)) }))).toEqual([looks('backup.json', 'mine.json')]);
	});

	it('comes after the file named for the book where it is too small to tell', () => {
		const edited = [{ id: 'e0', name: 'Edited' }];
		const system = only({ 'backup.json': book('mine', edited), 'homebrew/mine.json': book('mine', ids(1)) });
		expect([system.copies, used(system)]).toEqual([[], ['homebrew/mine.json', 'backup.json']]);
		expect(entryFor(system, 'mine/e0')?.name).toBe('Name e0');
		expect(system.places.get('mine/e0')?.file).toBe('homebrew/mine.json');
	});

	describe('of an original that was renamed', () => {
		const edited = (count: number, from = 0): Record<string, unknown>[] => ids(count, from).map((one) => ({ ...one, name: 'Edited' }));

		it('comes after it, and is left out whole by what it holds', () => {
			for (const copy of ['homebrew/mine 1.sheetbook', 'homebrew/Mine 12.json', 'homebrew/mine 1 1.json', 'homebrew/mine 1-old.json', 'a/mine 1.json']) {
				// One of six was deleted since, and one added.
				const system = only({ 'homebrew/table.sheetbook': book('mine', [...edited(5, 1), { id: 'new' }]), [copy]: book('mine', ids(6)) });
				expect(said(system)).toEqual([looks(copy, 'homebrew/table.sheetbook')]);
				expect([system.entries.length, entryFor(system, 'mine/e1')?.name, entryFor(system, 'mine/e0')]).toEqual([6, 'Edited', null]);
			}
		});

		it('is read after it where too little is left to tell', () => {
			for (const [left, mine] of [[ids(2), ids(6)], [ids(2), ids(2)]] as const) {
				const system = only({ 'table.json': book('mine', left.map((one) => ({ ...one, name: 'Edited' }))), 'mine 1.json': book('mine', mine) });
				expect([system.copies, used(system)]).toEqual([[], ['table.json', 'mine 1.json']]);
				expect([entryFor(system, 'mine/e0')?.name, system.entries.length]).toEqual(['Edited', mine.length]);
			}
		});

		it('is read after it where the book is of kinds alone', () => {
			const kinds = (name: string): Record<string, unknown> => ({ ...book('mine', []), kinds: [{ id: 'ship', name, fields: [] }] });
			const system = only({ 'table.json': kinds('Vessel'), 'mine 1.json': kinds('Ship') });
			expect([used(system), system.kinds.find(({ id }) => id === 'ship')?.name]).toEqual([['table.json', 'mine 1.json'], 'Vessel']);
		});

		it('is a part of a split book where they share no id', () => {
			const system = only({ 'spells.json': book('mine', ids(5)), 'mine 2.json': book('mine', ids(5, 5)), 'mine 3 items.json': book('mine', ids(5, 10)) });
			expect([system.copies, system.problems, system.entries.length]).toEqual([[], [], 15]);
		});

		it('is each of several, and one of them is the book once the original is gone', () => {
			const copies = { 'mine 1.json': book('mine', ids(4)), 'mine 2.json': book('mine', edited(4)), 'mine 1 1.json': book('mine', ids(4)) };
			expect(only({ 'table.json': book('mine', ids(4)), ...copies }).copies).toEqual(['mine 1.json', 'mine 1 1.json', 'mine 2.json']);
			const alone = only(copies);
			expect([used(alone)[0], alone.entries.length, entryFor(alone, 'mine/e0')?.name]).toEqual(['mine 1.json', 4, 'Name e0']);
		});

		it('stays the book where a copy of it has its name with something added', () => {
			const system = only({ 'mine 1.json': book('mine', edited(4)), 'mine 1-old.json': book('mine', ids(4)) });
			expect([system.copies, entryFor(system, 'mine/e0')?.name]).toEqual([['mine 1-old.json'], 'Edited']);
		});
	});

	it('is not a part that entries were moved into, though an old copy has them all', () => {
		const system = only({ 'homebrew/mine.json': book('mine', ids(1)), 'homebrew 1/mine.json': book('mine', ids(6)), 'spells.json': book('mine', ids(5, 1)) });
		expect([system.copies, system.entries.length]).toEqual([['homebrew 1/mine.json'], 6]);
	});

	it('is left out too where the other cannot be read and says its book, and is the book once that is gone', () => {
		const whole = JSON.stringify(book('mine', ids(4)));
		const copy = { 'mine 1.sheetbook': whole };
		const system = only({ 'mine.sheetbook': whole.slice(0, -1), ...copy });
		expect([system.entries, system.copies]).toEqual([[], ['mine 1.sheetbook']]);
		expect(said(system).at(-1)).toBe('mine 1.sheetbook: It may be a copy of mine.sheetbook, which cannot be read, so it is not used or changed. Fix that file, or delete it to use this one.');
		expect(only(copy).entries).toHaveLength(4);
		// It is another book's: then what can be read is used.
		expect(only({ 'mine.sheetbook': whole.slice(0, -1).replace('"id":"mine"', '"id":"yours"'), ...copy }).entries).toHaveLength(4);
		// The same by what it holds, where the name does not say it, and not where it holds something else.
		for (const [broken, name] of [['mine', 'mine-more'], ['mine', 'backup'], ['table', 'mine 1'], ['table', 'mine 1-old']]) {
			const other = { [`${broken}.sheetbook`]: whole.slice(0, -1) };
			expect(only({ ...other, [`${name}.sheetbook`]: whole }).copies).toEqual([`${name}.sheetbook`]);
			expect(only({ ...other, [`${name}.sheetbook`]: book('mine', ids(6, 2)) }).entries).toHaveLength(6);
		}
		expect(only({ 'table.sheetbook': whole.slice(0, -1).replace('"id":"mine"', '"id":"yours"'), ...copy }).entries).toHaveLength(4);
	});
});

describe('a part of a book whose other part cannot be read', () => {
	const named = (names: readonly string[]): Record<string, unknown>[] => names.map((id) => ({ id }));
	const broken = (value: unknown): string => JSON.stringify(value).slice(0, -1);

	it('is read where its ids are values, kinds or fields there, and no entries', () => {
		const spells = {
			...book('my-table', [{ id: 'fire-bolt', kind: 'spell', fields: { classes: ['Wizard', 'Cleric', 'Bard'] } }]),
			kinds: [{ id: 'spell', name: 'Spell', fields: [{ id: 'range', name: 'Range' }, { id: 'level', name: 'Level' }] }],
		};
		for (const ids of [['wizard', 'cleric', 'bard'], ['spell', 'range', 'level'], ['my-table', 'spell', 'fire-bolt']]) {
			const system = only({ 'my-table.sheetbook': broken(spells), 'classes.sheetbook': book('my-table', named(ids)) });
			expect([system.copies, system.entries.length]).toEqual([[], 3]);
		}
	});

	it('is left out where it is that one over again', () => {
		const spells = book('my-table', named(['wizard', 'cleric', 'bard']).map((one) => ({ ...one, fields: { classes: ['Druid'] } })));
		expect(only({ 'my-table.sheetbook': broken(spells), 'backup.sheetbook': spells }).copies).toEqual(['backup.sheetbook']);
		expect(only({ 'table.sheetbook': broken(spells), 'my-table 1.sheetbook': spells }).copies).toEqual(['my-table 1.sheetbook']);
		// The two shapes of a slip that hid its entries.
		const kinds = '"kinds":[{"id":"spell","name":"Spell","fields":[]}]';
		const stray = JSON.stringify(spells).replace('"entries":[', `${kinds},"entries":"[`);
		const empty = JSON.stringify(spells).replace(/"classes":\["Druid"\]/g, '"kinds":[]').slice(0, -1);
		for (const text of [stray, empty]) expect(only({ 'table.sheetbook': text, 'my-table 1.sheetbook': spells }).copies, text).toEqual(['my-table 1.sheetbook']);
		// The name says it here, and not what it holds.
		expect(only({ 'my-table.sheetbook': broken(spells), 'my-table 1.sheetbook': book('my-table', named(['druid'])) }).copies).toEqual(['my-table 1.sheetbook']);
	});
});

describe('many entries of one file that another has', () => {
	const ids = (count: number, from = 0): Record<string, unknown>[] => Array.from({ length: count }, (_, at) => ({ id: `e${at + from}` }));
	const lines = (more: Record<string, unknown>[]): string[] => said(only({ 'backup/mine.json': book('mine', ids(120)), 'homebrew/mine.json': book('mine', more) }));

	it('are one line at three and half the file', () => {
		expect(lines([...ids(118), ...ids(2, 200)])).toEqual([
			'homebrew/mine.json: 118 of its 120 entries are already in backup/mine.json, which is used, so these are left out. ' +
			"If one of the two is a copy, delete it or move it out of the game's folder. If not, give these entries ids of their own.",
		]);
		expect(lines([...ids(3), ...ids(3, 200)])).toHaveLength(1);
	});

	it('are named one by one below either', () => {
		expect(lines(ids(2))).toHaveLength(2);
		expect(lines([...ids(3), ...ids(4, 200)])).toHaveLength(3);
		for (const line of lines(ids(2))) expect(line).toContain('is already used in backup/mine.json');
	});

	it('leave the file\'s other problems where they were', () => {
		const all = lines([{ id: 'odd one' }, ...ids(4), { id: 'late', kind: 'nothing' }]);
		expect(all).toHaveLength(3);
		expect(all[1]).toContain('4 of its 6 entries');
	});
});

describe('a copy of the game\'s own file', () => {
	const SAID = 'It describes a game, and only system.json does that in this folder, so it is not used. If it is a copy, keep it as a backup, or delete it. If it is another game, put it in a folder of its own and name it system.sheetbook.';
	it.each(['system 1.json', 'system 1.sheetbook', 'System 2.json', 'old/game.json'])('gets a line of its own as %s, and is in no id\'s way', (path) => {
		const system = only({ [path]: EMBERFALL_SYSTEM });
		expect(said(system)).toEqual([`${path}: ${SAID}`]);
		expect(system.unread).toEqual([]);
	});

	it('is in no id\'s way where it is broken either', () => {
		const system = only({ 'system 1.json': JSON.stringify(EMBERFALL_SYSTEM).slice(0, -1) });
		expect(system.unread).toEqual([]);
		expect(said(system)[0]).toContain('system 1.json');
		expect(said(system)).toHaveLength(1);
	});
});
