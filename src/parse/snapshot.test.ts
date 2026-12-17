import { describe, expect, it } from 'vitest';
import { splitFrontmatter } from './character';
import {
	NO_FROZEN_LAYOUT,
	readSnapshot,
	readSnapshotFields,
	serialiseSnapshot,
	snapshotFrontmatter,
	snapshotNote,
	takenStamp,
} from './snapshot';
import { snapshotBaseName, snapshotLabelPart } from './snapshot-name';

/*
 * The snapshot note's file format (`docs/features/character-snapshots.md` §
 * Data and file model). Constraint 3, stated for a snapshot: the file round
 * trips, the body read back is the character's body, and the layout read back
 * is the layout's bytes, all byte for byte.
 */

const LAYOUT = '{\n\t"name": "L",\n\t"components": []\n}\n';
/** A layout whose strings hold backtick runs, which must not close the fence. */
const BACKTICK_LAYOUT =
	'{"name":"L","components":[{"type":"rich-text","id":"n","label":"```fenced``` ``` and ````"}]}';

const FRONTMATTER = snapshotFrontmatter({
	character: 'Aramil',
	label: 'Level 5',
	taken: '2026-12-07T14:32',
});

/** A character's text after its frontmatter, the way the take copies it. */
function bodyOf(character: string): string {
	const split = splitFrontmatter(character);
	if (!split) throw new Error('no frontmatter');
	return split.rest;
}

const CHARACTERS: readonly [string, string][] = [
	['ending in a newline', '---\nsheet-layout: L\n---\n\n## Level\n```sheet\nvalue: 5\n```\n'],
	['ending without one', '---\nsheet-layout: L\n---\n\n## Level\n```sheet\nvalue: 5\n```'],
	['with CRLF endings', '---\r\nsheet-layout: L\r\n---\r\n\r\n## Level\r\n```sheet\r\nvalue: 5\r\n```\r\n'],
	['with a preamble', '---\nsheet-layout: L\n---\nA note before any section.\n\n## Notes\nText.\n'],
	['with a fence left unclosed last', '---\nsheet-layout: L\n---\n\n## Notes\n```\nnever closed\n'],
	['with an empty body', '---\nsheet-layout: L\n---\n'],
];

describe('a snapshot file', () => {
	it.each(CHARACTERS)('round trips, and gives back the body %s', (_name, character) => {
		for (const layoutText of [LAYOUT, LAYOUT.trimEnd(), BACKTICK_LAYOUT, '']) {
			const body = bodyOf(character);
			const file = serialiseSnapshot({ frontmatter: FRONTMATTER, body, layoutText, end: '\n' });
			const read = readSnapshot(file);
			if (!read.ok) throw new Error(read.error);
			expect(read.parts.body).toBe(body);
			expect(read.parts.layoutText).toBe(layoutText);
			expect(read.parts.frontmatter).toBe(FRONTMATTER);
			expect(serialiseSnapshot(read.parts)).toBe(file);
		}
	});

	it('keeps a body with and without its last newline apart', () => {
		const one = serialiseSnapshot({ frontmatter: FRONTMATTER, body: 'x', layoutText: LAYOUT, end: '\n' });
		const two = serialiseSnapshot({ frontmatter: FRONTMATTER, body: 'x\n', layoutText: LAYOUT, end: '\n' });
		expect(one).not.toBe(two);
		const [a, b] = [readSnapshot(one), readSnapshot(two)];
		expect(a.ok && a.parts.body).toBe('x');
		expect(b.ok && b.parts.body).toBe('x\n');
	});

	it('reads a file whose closing fence has no newline after it, and writes it back so', () => {
		const file = serialiseSnapshot({ frontmatter: FRONTMATTER, body: '\n', layoutText: LAYOUT, end: '' });
		expect(file.endsWith('```')).toBe(true);
		const read = readSnapshot(file);
		expect(read.ok && serialiseSnapshot(read.parts)).toBe(file);
	});

	it('writes the tail a reader without the plugin can read', () => {
		const file = serialiseSnapshot({ frontmatter: FRONTMATTER, body: '\n## Notes\nText.\n', layoutText: LAYOUT, end: '\n' });
		expect(file).toBe(
			`${FRONTMATTER}\n## Notes\nText.\n\n\n## Layout as it stood\n\n\`\`\`sheetsmith-layout\n${LAYOUT}\n\`\`\`\n`,
		);
	});

	it('takes the last sheetsmith-layout fence, so a body quoting one is still body', () => {
		const body = '\n## Notes\n```sheetsmith-layout\n{}\n```\n';
		const file = serialiseSnapshot({ frontmatter: FRONTMATTER, body, layoutText: LAYOUT, end: '\n' });
		const read = readSnapshot(file);
		expect(read.ok && read.parts.body).toBe(body);
	});

	it('does not read the tail heading as a section of the body', () => {
		const file = serialiseSnapshot({ frontmatter: FRONTMATTER, body: '\n## Notes\nText.\n', layoutText: LAYOUT, end: '\n' });
		const read = readSnapshot(file);
		if (!read.ok) throw new Error(read.error);
		const note = snapshotNote(read.parts, 'L');
		expect(note.sections.map((section) => section.label)).toEqual(['Notes']);
	});
});

describe('a snapshot whose tail is missing or mangled', () => {
	const good = serialiseSnapshot({ frontmatter: FRONTMATTER, body: '\n## Notes\nText.\n', layoutText: LAYOUT, end: '\n' });

	it.each([
		['no fence at all', `${FRONTMATTER}\n## Notes\nText.\n`],
		['a fence that is not last', `${good}\n## Later\nMore.\n`],
		['a fence never closed', good.slice(0, good.lastIndexOf('```'))],
		['a fence closed early', good.replace('"components": []', '"components": []\n```')],
		['no heading before the fence', good.replace('## Layout as it stood\n\n', '')],
		['the heading renamed', good.replace('Layout as it stood', 'Layout')],
		['a second line after the fence', `${good}\n`],
	])('refuses %s with the sentence the view draws, without throwing', (_name, text) => {
		const read = readSnapshot(text);
		expect(read).toEqual({ ok: false, error: NO_FROZEN_LAYOUT });
	});
});

describe('a snapshot frontmatter', () => {
	it('holds exactly the three snapshot keys', () => {
		const keys = FRONTMATTER.split('\n')
			.filter((line) => line.includes(':'))
			.map((line) => line.slice(0, line.indexOf(':')));
		expect(keys).toEqual(['sheet-snapshot', 'sheet-snapshot-label', 'sheet-snapshot-taken']);
		expect(FRONTMATTER).toBe(
			'---\nsheet-snapshot: "[[Aramil]]"\nsheet-snapshot-label: Level 5\nsheet-snapshot-taken: 2026-12-07T14:32\n---\n',
		);
	});

	it.each(['Level 5', '12', 'No', 'null', 'End of chapter 12: "The fall"', 'a\\b', '#tag', 'Level 5 ', '[[Level 5]]', '[draft]'])(
		'reads the label %j back exactly as typed',
		(label) => {
			const written = snapshotFrontmatter({ character: 'Aramil', label, taken: '2026-12-07T14:32' });
			expect(readSnapshotFields(written)).toEqual({
				character: 'Aramil',
				label,
				taken: '2026-12-07T14:32',
			});
		},
	);

	it('quotes a label that opens with a bracket, which YAML would read as a list', () => {
		expect(snapshotFrontmatter({ character: 'Aramil', label: '[draft]', taken: '2026-12-07T14:32' })).toContain(
			'sheet-snapshot-label: "[draft]"\n',
		);
	});

	it('reads a frontmatter missing a key as what it has', () => {
		expect(readSnapshotFields('---\nsheet-snapshot: "[[Aramil]]"\n---\n')).toEqual({ character: 'Aramil' });
		expect(readSnapshotFields('')).toEqual({});
	});

	it('spells the time taken as local minutes', () => {
		expect(takenStamp(new Date(2026, 11, 7, 14, 32, 59))).toBe('2026-12-07T14:32');
		expect(takenStamp(new Date(2026, 0, 3, 4, 5))).toBe('2026-01-03T04:05');
	});
});

describe('a snapshot file name', () => {
	const taken = new Date(2026, 11, 7, 14, 32);

	it('maps every refused character to a space, collapses and trims', () => {
		for (const refused of ['\\', '/', ':', '*', '?', '"', '<', '>', '|', '#', '^', '[', ']']) {
			expect(snapshotLabelPart(`Level${refused}5`, taken), refused).toBe('Level 5');
		}
		expect(snapshotLabelPart('  End: of  chapter [12]  ', taken)).toBe('End of chapter 12');
	});

	it('cuts the label part at 100 characters', () => {
		const part = snapshotLabelPart('x'.repeat(150), taken);
		expect(part).toBe('x'.repeat(100));
		expect(snapshotLabelPart(`${'x'.repeat(99)} yz`, taken)).toBe('x'.repeat(99));
	});

	it('falls back to the time taken where nothing remains', () => {
		expect(snapshotLabelPart('[[ ]] ##', taken)).toBe('2026-12-07 1432');
		expect(snapshotBaseName('Aramil', '???', taken)).toBe('Aramil - 2026-12-07 1432');
	});

	it('is the character, a dash, and the label', () => {
		expect(snapshotBaseName('Aramil', 'Level 5', taken)).toBe('Aramil - Level 5');
	});
});
