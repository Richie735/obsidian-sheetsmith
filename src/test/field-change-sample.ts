/*
 * A list whose field modifiers read, and two characters on it, for the tests that
 * rename, remove or retype the field from the pane and from the JSON view
 * (`docs/features/field-change-conditions.md`). The layout and the notes are the
 * vault fixture's, whose own copy is `vault-check/field-change-conditions-fixture.mjs`.
 */

import { Layout } from '../parse/layout';
import { emberfallLayout } from './compendium-sheet';

type Loose = Record<string, unknown>;

/** The example layout with a second toggle and the spells grouped, and no compendium. */
export function layoutOf(edit: (spells: Loose & { fields: Loose[] }, layout: Layout) => void = () => undefined): Layout {
	return emberfallLayout((layout) => {
		layout.name = 'Field changes';
		delete layout.compendium;
		const spells = layout.components.find(({ id }) => id === 'spells') as unknown as Loose & { fields: Loose[] };
		spells.fields.push({ key: 'Charged', type: 'toggle' });
		spells.groupBy = 'Level';
		edit(spells, layout);
	});
}

export const record = (name: string, ...lines: string[]): string => `\n### ${name}\n\n\`\`\`sheet\n${lines.join('\n')}\n\`\`\`\n`;
export const note = (...records: string[]): string =>
	`---\nsheet-layout: Field changes\n---\n\n## Abilities\n\n\`\`\`sheet\nMIG: 3\n\`\`\`\n\n## Spells\n${records.join('')}`;

const WARD = 'Modifiers: armor_class += 2 as ward when Active';
export const MIRA = note(
	record('Lantern ward', 'Active: yes', 'Charged: yes', `${WARD}; armor_class += 1 when Charged`),
	record('Haste', 'Modifiers: armor_class += 1 when Active && Raised'),
	record('Blink', 'Modifiers: armor_class += 2 when Active'),
	record('Shield', 'Active: no', 'Raised: yes', 'Modifiers: armor_class += 4 when Active'),
);
export const BRAN = note(record('Lantern ward', 'Active:  no ', WARD));

/** What Mira's note holds once the rename is through. */
export const MIRA_RAISED = MIRA.replace('Active: yes', 'Raised: yes')
	.replace('as ward when Active', 'as ward when Raised')
	.replace('+= 2 when Active', '+= 2 when Raised');
export const BRAN_RAISED = BRAN.replace('Active:  no ', 'Raised:  no ').replace('when Active', 'when Raised');
