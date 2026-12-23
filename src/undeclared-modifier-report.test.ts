// @vitest-environment happy-dom
/*
 * Which modifier names a layout's notes enrol in, and the lines the layout
 * editor's report says about the undeclared ones
 * (`docs/features/undeclared-modifier-report.md`).
 *
 * happy-dom because `obsidian` resolves to the stub, whose `Vault` and
 * `MetadataCache` are what the walk reads its candidates and their content out
 * of. The pane's half — when a scan runs, the flush before it, the words it
 * says — is in `editor/layout-editor.test.ts` and
 * `editor/modifier-definitions-field.test.ts`.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { App as ObsidianApp } from 'obsidian';
import { modifierOutcomeText } from './components/modifier-breakdown';
import { definitionTable, enrolledName } from './formula/modifier-definitions';
import { enrolmentOutcome } from './formula/modifiers';
import { Layout } from './parse/layout';
import { parseModifierDefinitions } from './parse/modifier-definitions';
import { App } from './test/obsidian-stub';
import { ComponentConfig } from './types';
import { NoteEnrolments, notesEnrolling, undeclaredLines } from './undeclared-modifier-report';

let app: App;
const vault = () => app as unknown as ObsidianApp;

beforeEach(() => {
	app = new App();
});

const LAYOUT: Layout = {
	name: 'Enrolments',
	components: [
		{
			id: 'pool',
			type: 'pool',
			label: 'HP',
			position: { col: 1, row: 1, width: 2, height: 1 },
		},
		{
			id: 'inventory',
			type: 'table',
			label: 'Inventory',
			position: { col: 1, row: 2, width: 6, height: 2 },
			rowHeader: 'Item',
			openRows: true,
			columns: [
				{ key: 'level', type: 'number' },
				{ key: 'Effect', type: 'modifier' },
			],
		} as ComponentConfig,
		{
			id: 'features',
			type: 'record-set',
			label: 'Features',
			position: { col: 1, row: 4, width: 6, height: 3 },
			recordName: 'Feature',
			fields: [{ key: 'Modifiers', type: 'modifier' }],
		} as ComponentConfig,
		{
			id: 'forms',
			type: 'stat-block',
			label: 'Wild Shape',
			position: { col: 1, row: 7, width: 6, height: 6 },
			recordName: 'Form',
			fields: [{ key: 'Modifiers', type: 'modifier' }],
		} as ComponentConfig,
	],
	modifiers: [{ name: 'Ring of vigour', target: 'pool', amount: '1' }],
};

const FRONTMATTER = '---\nsheet-layout: Enrolments\n---\n';

/** An Inventory section holding these rows, `Item | level | Effect`. */
function inventory(rows: [string, string, string][]): string {
	const table = rows.map((row) => `| ${row.join(' | ')} |`).join('\n');
	return `\n## Inventory\n\n| Item | level | Effect |\n|---|---|---|\n${table}\n`;
}

/** A section of records, each one name and its Modifiers line. */
function records(label: string, entries: [string, string][]): string {
	const body = entries
		.map(([name, parts]) => `### ${name}\n\`\`\`sheet\nModifiers: ${parts}\n\`\`\`\n`)
		.join('\n');
	return `\n## ${label}\n\n${body}`;
}

async function scan(): Promise<NoteEnrolments> {
	return notesEnrolling(vault(), LAYOUT, 'Enrolments');
}

/** The scan's map as a plain object, so a case reads as the expected table. */
function asObject(enrolments: NoteEnrolments): Record<string, readonly string[]> {
	return Object.fromEntries(enrolments.enrolled);
}

describe('enrolledName', () => {
	it('answers the trimmed name a named part enrols in', () => {
		expect(enrolledName('War Caster')).toBe('War Caster');
		expect(enrolledName('  War Caster  ')).toBe('War Caster');
	});

	it('answers null for a typed part, a note-only one and an `as`-typed one', () => {
		expect(enrolledName('armour_class += 1')).toBeNull();
		expect(enrolledName('skills.stealth += note: Advantage')).toBeNull();
		expect(enrolledName('armour_class += 1 as item when Attuned')).toBeNull();
		expect(enrolledName('armour_class = 18')).toBeNull();
		expect(enrolledName('skills.perception >= 3')).toBeNull();
	});

	it('answers null for an empty part, which names nothing', () => {
		expect(enrolledName('')).toBeNull();
		expect(enrolledName('   ')).toBeNull();
	});
});

describe('notesEnrolling', () => {
	it('maps each named part across Table, Record set and Stat block cells to its notes', async () => {
		await app.vault.create(
			'Characters/Ilona.md',
			`${FRONTMATTER}${inventory([['Amulet', '1', 'War Caster; Ring of vigour']])}`,
		);
		await app.vault.create(
			'Characters/Sera.md',
			`${FRONTMATTER}${records('Features', [['Gifts', 'Bless']])}`,
		);
		await app.vault.create(
			'Characters/Thora.md',
			`${FRONTMATTER}${records('Wild Shape', [['Brown Bear', 'War Caster; Bless']])}`,
		);
		expect(asObject(await scan())).toEqual({
			'War Caster': ['Ilona', 'Thora'],
			'Ring of vigour': ['Ilona'],
			Bless: ['Sera', 'Thora'],
		});
	});

	it('counts a note once however often it names a name, in vault-path order', async () => {
		await app.vault.create(
			'b/Zed.md',
			`${FRONTMATTER}${inventory([
				['Amulet', '1', 'Bless'],
				['Charm', '1', 'Bless'],
			])}${records('Features', [['Gifts', 'Bless']])}`,
		);
		await app.vault.create('a/Yan.md', `${FRONTMATTER}${inventory([['Amulet', '1', 'Bless']])}`);
		expect(asObject(await scan())).toEqual({ Bless: ['Yan', 'Zed'] });
	});

	it('never collects a typed part, even one whose text after its `=` looks like a name', async () => {
		await app.vault.create(
			'Typed.md',
			`${FRONTMATTER}${records('Features', [
				['Gifts', 'War Caster; armour_class += 1; armour_class = Bless; pool += 1 as item'],
			])}`,
		);
		expect(asObject(await scan())).toEqual({ 'War Caster': ['Typed'] });
	});

	it('skips a note on another layout, and a record its component reads no parts from', async () => {
		await app.vault.create(
			'Other.md',
			`---\nsheet-layout: Other\n---\n${inventory([['Amulet', '1', 'War Caster']])}`,
		);
		// Two sheet blocks in one record: Record set reads the section and the
		// record publishes no part. A refused section is `layout-note-parts.test.ts`'s.
		await app.vault.create(
			'Refused.md',
			`${FRONTMATTER}\n## Features\n\n### Gifts\n\`\`\`sheet\nModifiers: Bless\n\`\`\`\n\`\`\`sheet\nModifiers: Bless\n\`\`\`\n`,
		);
		await app.vault.create('Fine.md', `${FRONTMATTER}${inventory([['Amulet', '1', 'War Caster']])}`);
		const found = await scan();
		expect(asObject(found)).toEqual({ 'War Caster': ['Fine'] });
		expect(found.unreadable).toBe(0);
	});

	it('counts a note it cannot read only where its frontmatter named the layout exactly', async () => {
		await app.vault.create('Broken.md', `${FRONTMATTER}${inventory([])}`);
		// A layout value YAML coerced is admitted as undecidable: it might be
		// anyone's, so failing to read it is not counted.
		await app.vault.create('Coerced.md', `---\nsheet-layout: 12\n---\n${inventory([])}`);
		await app.vault.create('Fine.md', `${FRONTMATTER}${inventory([['Amulet', '1', 'War Caster']])}`);
		const read = app.vault.read.bind(app.vault);
		vi.spyOn(app.vault, 'read').mockImplementation(async (file) => {
			if (file.path === 'Broken.md' || file.path === 'Coerced.md') throw new Error('locked');
			return read(file);
		});
		const found = await scan();
		expect(asObject(found)).toEqual({ 'War Caster': ['Fine'] });
		expect(found.unreadable).toBe(1);
	});

	it('reads no note where nothing on the layout pushes a part', async () => {
		await app.vault.create('Fine.md', `${FRONTMATTER}${inventory([['Amulet', '1', 'War Caster']])}`);
		const read = vi.spyOn(app.vault, 'read');
		const bare: Layout = { name: 'Enrolments', components: [LAYOUT.components[0] as ComponentConfig] };
		expect(asObject(await notesEnrolling(vault(), bare, 'Enrolments'))).toEqual({});
		expect(read).not.toHaveBeenCalled();
	});

	it('writes no note', async () => {
		await app.vault.create('Fine.md', `${FRONTMATTER}${inventory([['Amulet', '1', 'War Caster']])}`);
		const process = vi.spyOn(app.vault, 'process');
		const modify = vi.spyOn(app.vault, 'modify');
		await scan();
		expect(process).not.toHaveBeenCalled();
		expect(modify).not.toHaveBeenCalled();
	});
});

describe('undeclaredLines', () => {
	const enrolments = (
		enrolled: Record<string, string[]>,
		unreadable = 0,
	): NoteEnrolments => ({ enrolled: new Map(Object.entries(enrolled)), unreadable });
	const none: ReadonlySet<string> = new Set();

	it('names one note', () => {
		expect(undeclaredLines(enrolments({ 'War Caster': ['Launch review'] }), none)).toEqual([
			'"War Caster" is not a modifier this layout declares, and 1\u00a0character\u00a0note names it in modifier cells: Launch review. Add a modifier with that name, or change that note by hand.',
		]);
	});

	it('holds the count to its noun, and leaves the notes\' names free to wrap', () => {
		const name = 'Thorne the Unrelenting - Character Sheet for the Long Campaign';
		const [line] = undeclaredLines(enrolments({ 'War Caster': [name, 'Sera'] }), none);
		// No-break spaces bind `2 character notes` (`docs/UI.md` §9), so a narrow
		// pane never ends a line on the bare number.
		expect(line).toContain('and 2\u00a0character\u00a0notes name it');
		// A basename keeps its own spaces: bound whole, a long one would push past
		// a 380px pane, since the problem line sets no `overflow-wrap`.
		expect(line).toContain(`: ${name}, Sera.`);
		expect(line?.split('\u00a0')).toHaveLength(3);
	});

	it('names up to five notes', () => {
		expect(undeclaredLines(enrolments({ 'War Caster': ['Ilona', 'Sera'] }), none)).toEqual([
			'"War Caster" is not a modifier this layout declares, and 2\u00a0character\u00a0notes name it in modifier cells: Ilona, Sera. Add a modifier with that name, or change those notes by hand.',
		]);
		const five = ['A', 'B', 'C', 'D', 'E'];
		expect(undeclaredLines(enrolments({ Bless: five }), none)).toEqual([
			'"Bless" is not a modifier this layout declares, and 5\u00a0character\u00a0notes name it in modifier cells: A, B, C, D, E. Add a modifier with that name, or change those notes by hand.',
		]);
	});

	it('counts more than five and names a few among them', () => {
		const eight = ['Ilona', 'Mira', 'Ravel', 'Sera', 'Thora', 'Ugo', 'Vex', 'Wren'];
		expect(undeclaredLines(enrolments({ 'War Caster': eight }), none)).toEqual([
			'"War Caster" is not a modifier this layout declares, and 8\u00a0character\u00a0notes name it in modifier cells, among them Ilona, Mira, Ravel, Sera and Thora. Add a modifier with that name, or change those notes by hand.',
		]);
	});

	it('sorts the names in code-unit order and puts the unreadable notes last', () => {
		const lines = undeclaredLines(
			enrolments({ 'War Caster': ['Ilona'], Bless: ['Sera'], alert: ['Mira'] }, 2),
			none,
		);
		expect(lines.slice(0, 3).map((line) => line.slice(0, line.indexOf('" ') + 1))).toEqual([
			'"Bless"',
			'"War Caster"',
			'"alert"',
		]);
		expect(lines[3]).toBe('2 character notes could not be read and were left alone.');
		expect(undeclaredLines(enrolments({}, 1), none)).toEqual([
			'1 character note could not be read and was left alone.',
		]);
	});

	it('gives no line for a declared name, one whose definition has a faulty change included', () => {
		const layout: Layout = {
			...LAYOUT,
			modifiers: [
				{ name: 'Ring of vigour', target: 'pool', amount: '1' },
				// No amount: a faulty change the parser reports and keeps.
				{ name: 'Bless', target: 'pool' },
			],
		};
		const { definitions, problems } = parseModifierDefinitions(layout, []);
		expect(problems.length).toBeGreaterThan(0);
		const declared = definitionTable(definitions);
		expect(
			undeclaredLines(
				enrolments({ Bless: ['Sera'], 'Ring of vigour': ['Ilona'], 'War Caster': ['Ilona'] }),
				declared,
			),
		).toEqual([
			'"War Caster" is not a modifier this layout declares, and 1\u00a0character\u00a0note names it in modifier cells: Ilona. Add a modifier with that name, or change that note by hand.',
		]);
	});

	it('says nothing where every name is declared and every note read', () => {
		expect(undeclaredLines(enrolments({ Bless: ['Sera'] }), new Set(['Bless']))).toEqual([]);
		expect(undeclaredLines(enrolments({}), none)).toEqual([]);
	});

	it("opens with the sheet's own sentence for the same name", () => {
		// The guard on the one duplicated clause (`docs/PATTERNS.md` §1): the
		// sheet's account of an unknown part, through the path the sheet takes,
		// and the report's line must open the same way.
		const name = 'War Caster';
		const sheet = modifierOutcomeText(
			name,
			enrolmentOutcome(
				{ kind: 'unknown' },
				() => {
					throw new Error('an unknown part reads no slot');
				},
				() => '',
			),
		);
		const opening = (sheet.split('\n')[0] ?? '').replace(/\.$/, '');
		expect(opening).toBe(`"${name}" is not a modifier this layout declares`);
		const [line] = undeclaredLines(enrolments({ [name]: ['Ilona'] }), none);
		expect(line?.startsWith(`${opening}, `)).toBe(true);
	});
});
