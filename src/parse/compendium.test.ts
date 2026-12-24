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
	parseTie,
	problemText,
	readBook,
	readSystem,
	replacedTies,
	replacementsOf,
	tieOf,
} from './compendium';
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
			'a.json, "Name x": Emberfall has no kind called "relic", so it is left out. Use one that system.json declares.',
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
		expect(read.system).toEqual({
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
			'a.json, "Name x": Spell has no field called "school", so it is not shown. Declare it in system.json, or remove it.',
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
