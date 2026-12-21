// @vitest-environment happy-dom
/*
 * The walk over a layout's notes for their modifier parts
 * (`docs/features/undeclared-modifier-report.md` §5): which notes it reads,
 * which it counts as unreadable, which sections it skips, and what it hands
 * its two consumers. What each consumer makes of the parts is in
 * `id-rename-report.test.ts` and `undeclared-modifier-report.test.ts`.
 *
 * happy-dom because `obsidian` resolves to the stub, whose `Vault` and
 * `MetadataCache` are what the walk reads its candidates and their content out
 * of.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { App as ObsidianApp } from 'obsidian';
import { layoutNoteParts } from './layout-note-parts';
import { Layout } from './parse/layout';
import { App } from './test/obsidian-stub';
import { ComponentConfig } from './types';

let app: App;
const vault = () => app as unknown as ObsidianApp;

beforeEach(() => {
	app = new App();
});

/** A Card, which pushes nothing, and a Record set inside a Group, which does. */
const LAYOUT: Layout = {
	name: 'Walked',
	components: [
		{
			id: 'ac',
			type: 'card',
			label: 'Armour class',
			position: { col: 1, row: 1, width: 2, height: 1 },
		},
		{
			id: 'group',
			type: 'group',
			label: 'Extras',
			position: { col: 1, row: 2, width: 6, height: 4 },
			children: [
				{
					id: 'features',
					type: 'record-set',
					label: 'Features',
					position: { col: 1, row: 1, width: 6, height: 3 },
					recordName: 'Feature',
					fields: [{ key: 'Modifiers', type: 'modifier' }],
				} as ComponentConfig,
			],
		},
	],
};

/** A note on `layout` whose Features hold these records and their parts. */
function note(entries: [string, string][], layout = 'Walked'): string {
	const body = entries
		.map(([name, parts]) => `### ${name}\n\`\`\`sheet\nModifiers: ${parts}\n\`\`\`\n`)
		.join('\n');
	return `---\nsheet-layout: ${layout}\n---\n\n## Features\n\n${body}`;
}

const walk = (layout: Layout = LAYOUT) => layoutNoteParts(vault(), layout, 'Walked');

describe('layoutNoteParts', () => {
	it('hands each note its pushing components\' raw parts, in vault-path order', async () => {
		await app.vault.create('b.md', note([['Gifts', 'War Caster; ac += 1']]));
		await app.vault.create('a.md', note([['Alert', 'Alert']]));
		const { notes, unreadable } = await walk();
		expect(unreadable).toBe(0);
		expect(notes.map((one) => [one.path, one.name])).toEqual([
			['a.md', 'a'],
			['b.md', 'b'],
		]);
		// Only the Record set, found inside its Group; the Card pushes nothing.
		expect(notes[1]?.groups.map((group) => group.source.config.id)).toEqual(['features']);
		// Every part, typed ones included, as the cell holds it.
		expect(notes[1]?.groups[0]?.pushes.map((push) => push.part)).toEqual(['War Caster', 'ac += 1']);
	});

	it('leaves out a note on another layout, and a section its component refuses', async () => {
		// Two fields called alike is a configuration Record set refuses to read.
		const refusing: Layout = {
			...LAYOUT,
			components: [
				...LAYOUT.components,
				{
					id: 'spells',
					type: 'record-set',
					label: 'Spells',
					position: { col: 1, row: 6, width: 6, height: 3 },
					recordName: 'Spell',
					fields: [
						{ key: 'Modifiers', type: 'modifier' },
						{ key: 'modifiers', type: 'modifier' },
					],
				} as ComponentConfig,
			],
		};
		await app.vault.create('Other.md', note([['Gifts', 'Bless']], 'Elsewhere'));
		await app.vault.create(
			'Both.md',
			`${note([['Gifts', 'War Caster']])}
## Spells

### Bless
\`\`\`sheet
Modifiers: Bless
\`\`\`
`,
		);
		const { notes } = await walk(refusing);
		expect(notes.map((one) => one.name)).toEqual(['Both']);
		expect(notes[0]?.groups.map((group) => group.source.config.id)).toEqual(['features']);
	});

	it('counts a note it cannot read only where its frontmatter named the layout exactly', async () => {
		await app.vault.create('Broken.md', note([]));
		// YAML coerces this to a number, which the candidates admit as undecidable.
		await app.vault.create('Coerced.md', note([], '12'));
		const read = vi.spyOn(app.vault, 'read').mockRejectedValue(new Error('locked'));
		const { notes, unreadable } = await walk();
		expect(read).toHaveBeenCalled();
		expect(notes).toEqual([]);
		expect(unreadable).toBe(1);
	});

	it('reads no note where nothing on the layout pushes a part', async () => {
		await app.vault.create('a.md', note([['Alert', 'Alert']]));
		const read = vi.spyOn(app.vault, 'read');
		const bare: Layout = { name: 'Walked', components: [LAYOUT.components[0] as ComponentConfig] };
		expect(await walk(bare)).toEqual({ notes: [], unreadable: 0 });
		expect(read).not.toHaveBeenCalled();
	});
});
