/*
 * The field change check's vault fixture, from the recipe in
 * `docs/features/field-change-conditions.md` § The vault fixture, and the
 * command that writes it into the throwaway vault:
 *
 *     node vault-check/field-change-conditions-fixture.mjs
 *
 * The layout is `docs/features/compendium.md`'s example with no compendium, so
 * the check needs no other file. It writes nothing over anything, and refuses any
 * vault but the throwaway one (`compendium-fixture.mjs`'s `buildFixture`).
 */

import { buildFixture, documented, isCommand } from './compendium-fixture.mjs';

export const LAYOUT = 'Sheetsmith layouts/Field changes.sheetsmith';
/** The character whose sheet the check opens. */
export const NOTE = 'Characters/Mira of the lanterns.md';
/** A second character on the layout, with its sheet closed. */
export const SECOND = 'Characters/Bran of the lanterns.md';

/** A record's heading and block, with no text of its own under it. */
const record = (name, ...lines) => `\n### ${name}\n\n\`\`\`sheet\n${lines.join('\n')}\n\`\`\`\n`;

const character = (...records) => `---
sheet-layout: Field changes
---

## Abilities

\`\`\`sheet
MIG: 3
\`\`\`

## Spells
${records.join('')}`;

const WARD = 'Modifiers: armor_class += 2 as ward when Active';

/** Every fixture file by its vault path. */
export function fixtureFiles() {
	const { layout } = documented();
	layout.name = 'Field changes';
	delete layout.compendium;
	const spells = layout.components.find(({ id }) => id === 'spells');
	spells.fields.push({ key: 'Charged', type: 'toggle' });
	spells.groupBy = 'Level';
	return {
		[LAYOUT]: `${JSON.stringify(layout, null, '\t')}\n`,
		[NOTE]: character(
			record('Lantern ward', 'Active: yes', 'Charged: yes', `${WARD}; armor_class += 1 when Charged`),
			record('Haste', 'Modifiers: armor_class += 1 when Active && Raised'),
			record('Blink', 'Modifiers: armor_class += 2 when Active'),
			record('Shield', 'Active: no', 'Raised: yes', 'Modifiers: armor_class += 4 when Active'),
		),
		[SECOND]: character(record('Lantern ward', 'Active:  no ', WARD)),
	};
}

if (isCommand(import.meta.url)) process.exitCode = buildFixture(fixtureFiles());
