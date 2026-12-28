// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { parseCharacter } from '../parse/character';
import { parseLayout } from '../parse/layout';
import { computeSheet } from './sheet-draw';

/*
 * The words that turn a modifier off, stored in each component that can hold the
 * value its condition reads (`docs/features/field-change-conditions.md`, 1). The
 * reader itself is `formula/condition.test.ts`'s; what is held here is that every
 * component hands it the word as it was typed.
 */

const at = (row: number) => ({ col: 1, row, width: 6, height: 2 });
const number = { key: 'On', type: 'number' };
const push = { key: 'Effect', type: 'modifier' };

const COMPONENTS = {
	record: { id: 'list', type: 'record-set', label: 'List', position: at(3), fields: [number, push] },
	block: { id: 'list', type: 'stat-block', label: 'List', position: at(3), fields: [number, push] },
	'text column': { id: 'list', type: 'table', label: 'List', position: at(3), rowHeader: 'Item', openRows: true, columns: [{ key: 'On' }, push] },
	'number column': { id: 'list', type: 'table', label: 'List', position: at(3), rowHeader: 'Item', openRows: true, columns: [number, push] },
	roster: {
		id: 'list',
		type: 'roster',
		label: 'List',
		position: at(3),
		rowHeader: 'Item',
		stats: [{ key: 'WIS', name: 'Wisdom' }],
		columns: [{ ...number, publish: true }],
		rows: [{ label: 'Ring', stat: 'WIS', key: 'ring' }],
	},
};

/** Armor class with `word` stored where the condition reads it: 12 while on, 10 while off. */
function armor(on: keyof typeof COMPONENTS, word: string, when = on === 'roster' ? 'list.ring' : 'On'): unknown {
	const effect = `armor += 2 when ${when}`;
	const holder = { id: 'holder', type: 'record-set', label: 'Holder', position: at(6), fields: [push] };
	const layout = parseLayout(
		JSON.stringify({
			name: 'Words',
			components: [{ id: 'armor', type: 'card', label: 'Armor', position: at(1), derived: '10 + mod.self' }, COMPONENTS[on], holder],
		}),
	);
	const record = (...lines: string[]) => `### Ring\n\n\`\`\`sheet\n${lines.join('\n')}\n\`\`\`\n`;
	const body =
		on === 'record' || on === 'block'
			? record(`On: ${word}`, `Effect: ${effect}`)
			: on === 'roster'
				? `\`\`\`sheet\nWIS: 10\n\`\`\`\n\n| Item | On |\n| --- | --- |\n| Ring | ${word} |\n\n## Holder\n\n${record(`Effect: ${effect}`)}`
				: `| Item | On | Effect |\n| --- | --- | --- |\n| Ring | ${word} | ${effect} |\n`;
	const { env } = computeSheet(parseCharacter(`---\nsheet-layout: Words\n---\n\n## List\n\n${body}`), layout);
	return env.sheet('armor');
}

describe.each(Object.keys(COMPONENTS) as (keyof typeof COMPONENTS)[])('a condition reading a %s', (on) => {
	it.each(['no', 'No', 'false', 'FALSE'])('is off at %s', (word) => {
		expect(armor(on, word)).toBe(10);
	});

	it('is on at a number', () => {
		expect(armor(on, '3')).toBe(12);
	});
});

it('still refuses the words inside count()', () => {
	for (const word of ['no', 'false']) expect(armor('record', word, 'count(list, On) > 0')).toBeUndefined();
});
