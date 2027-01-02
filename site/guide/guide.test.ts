import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEW_LAYOUT_LABEL } from '../../src/editor/new-layout';
import { TEXT } from '../../src/en';
import { entryFor, isReplaced } from '../../src/parse/compendium';
import { usesIn } from '../../src/parse/compendium-variable-uses';
import { systemOf } from '../../src/test/compendium-example';
import { BLANK_SOURCE_LABEL, PASTE_SOURCE_LABEL, START_FROM_LABEL } from '../generate/blocks';
import { RECIPE_EXAMPLES } from '../samples/recipes';

/*
 * The **New layout** dialog's words where a guide page's own prose names them
 * (`docs/features/user-docs-site.md`, the fourth addendum). A pasting sentence
 * is generated (`TRY_IT`); a step that walks through the dialog has to be
 * prose, so it is held here to the same constants `blocks.test.ts` holds to
 * `src/editor/new-layout.ts`, and a renamed control fails here rather than
 * leaving a step that names a control the dialog no longer has.
 */

const page = (name: string): string => readFileSync(new URL(`./${name}.md`, import.meta.url), 'utf8');

describe("a guide page's steps", () => {
	it("name the New layout dialog's controls in its own words", () => {
		expect(page('getting-started')).toContain(
			`Select **${NEW_LAYOUT_LABEL}**, leave **${START_FROM_LABEL}** on **${BLANK_SOURCE_LABEL}**,`,
		);
		expect(page('recipes')).toContain(`paste the layout through **${NEW_LAYOUT_LABEL}**`);
	});

	it("name the JSON view's controls in its own words", () => {
		expect(page('getting-started')).toContain(
			`select **${TEXT.editAsJson}** in the layout editor's header, change the text, and select **${TEXT.applyJson}**.`,
		);
		expect(page('recipes')).toContain(
			`paste it over an existing layout's text with **${TEXT.editAsJson}** and select **${TEXT.applyJson}**.`,
		);
	});

	it("name the snapshot controls in their own words", () => {
		const snapshots = page('snapshots');
		expect(snapshots).toContain(`select **${TEXT.snapshots}** in its header, or **More options → ${TEXT.snapshots}**`);
		expect(snapshots).toContain(`select **${TEXT.newSnapshot}**, type a label`);
		expect(snapshots).toContain(`**${TEXT.takeSnapshotCommand}** in the command palette`);
		expect(snapshots).toContain(`select **${TEXT.takeSnapshot}**, or press Enter`);
		expect(snapshots).toContain(`Run **${TEXT.showSnapshots}**`);
		expect(snapshots).toContain(`**More options → ${TEXT.deleteSnapshot}**`);
		expect(snapshots).toContain(`select **${TEXT.openAsMarkdown}**`);
		expect(snapshots).toContain(`Select **${TEXT.changes}** to list every one`);
		expect(snapshots).toContain(`Choose **${TEXT.cleanMode}** to see the sheet exactly as it looked`);
		expect(snapshots).toContain(`**${TEXT.markedMode}** to show the marks again`);
	});

	it('name the reset trigger doors in their own words', () => {
		expect(page('recipes')).toContain(
			`Where the header is hidden, **${TEXT.startResetTrigger}** in the command palette offers the same list.`,
		);
		expect(page('recipes')).toContain(
			`a sheet offers its triggers from **${TEXT.resetTriggers}**, the flame-and-kindling icon in its header, and from **${TEXT.startResetTrigger}** in the command palette.`,
		);
	});

	it('name the ways into an import in their own words', () => {
		const compendium = page('compendium');
		expect(compendium).toContain(`Select **${TEXT.importFile}**, beside **${TEXT.newGame}**, or run **${TEXT.importCompendium}** from the command palette.`);
		expect(compendium).toContain(`open the book and select **${TEXT.updateFromFile}**`);
		expect(compendium).toContain(`**${TEXT.importBook}** below the books`);
		expect(compendium).toContain(`Open an entry and select **${TEXT.editACopy}**`);
	});

	it("name what a book's page and the page of all books offer in their own words", () => {
		const compendium = page('compendium');
		expect(compendium).toContain(`select the heading **${TEXT.books}**, then **${TEXT.newBook}**, and give it a name`);
		expect(compendium).toContain(`select the three dots on its page, and choose **${TEXT.allowEditing}**`);
	});

	it('name the ways on from a read-only entry in their own words', () => {
		const compendium = page('compendium');
		expect(compendium).toContain(`Its entries say **${TEXT.readOnly}** under the name`);
		expect(compendium).toContain(`- **${TEXT.editACopy}** copies the entry into a book of your own`);
		expect(compendium).toContain(`select the three dots beside its name, and choose **${TEXT.allowEditing}**`);
	});

	it("name a field's switch and the filters behind More in their own words", () => {
		const compendium = page('compendium');
		expect(compendium).toContain(`- **${TEXT.columnAndFilter}** gives the field a column in the editor's table of entries`);
		expect(compendium).toContain(`Select **${TEXT.addField}** for each thing an entry of that kind says`);
		expect(compendium).toContain('The button then says how many are ticked, **Level (2)**.');
		expect(compendium).toContain('**More (2)** says that two of those behind it are set');
		expect(compendium).not.toMatch(/offer(ed)? as a filter/i);
	});

	it("name the page of a game's variables and what is on it in their own words", () => {
		const compendium = page('compendium');
		expect(compendium).toContain(`Under it is **${TEXT.variables}**, with how many the game lists`);
		expect(compendium).toContain(`Select **${TEXT.variables}**, above the kinds.`);
		expect(compendium).toContain('select **Add variable**, or **Add several** to type one name a line');
		for (const label of ['Name', TEXT.inFormulas, TEXT.alsoCalled, 'Heading']) expect(compendium).toContain(`- **${label}** `);
		expect(compendium).toContain('choose While on**, and not a condition such as `worn` in **Only when**');
	});

	it('name what a modifier is written with in its own words', () => {
		const compendium = page('compendium');
		expect(compendium).toContain(`- **Changes**: select **${TEXT.chooseVariable}** and search for it by any of its names.`);
		expect(compendium).toContain(`marked **${TEXT.notListed}**`);
		for (const words of ['**Add "dex" as a variable**', '**Use "dex" as typed**', 'Select **Done**', 'with **Edit** and **Remove** beside it']) expect(compendium).toContain(words);
	});

	it('leave the pasting sentence to the generated block', () => {
		for (const name of ['getting-started', 'formulas', 'recipes']) {
			expect(page(name), name).not.toContain(PASTE_SOURCE_LABEL);
		}
	});
});

describe('the PF2e Bulk recipe', () => {
	const text = page('recipes');
	const section = text.slice(text.indexOf('## PF2e Bulk'));
	const inventory = RECIPE_EXAMPLES['pf2e-bulk']?.samples.find((sample) => sample.config.id === 'inventory');
	const columns = (inventory?.config as { columns?: { key: string; type?: string; formula?: string; levels?: string[] }[] })
		.columns;
	const bulk = columns?.find((column) => column.key === 'Bulk');
	const load = columns?.find((column) => column.key === 'Load');

	it('names the level column and the computed column, as the example declares them', () => {
		expect(section.startsWith('## PF2e Bulk')).toBe(true);
		expect(bulk?.type).toBe('level');
		expect(load?.type).toBe('computed');
		expect(section).toContain('A ladder of names is what a **Level** column is for: Bulk is one');
		expect(section).toContain('The **Computed** column Load');
		expect(section).toContain(`\`${load?.formula ?? ''}\``);
		for (const name of bulk?.levels ?? []) expect(section).toContain(`\`${name}\``);
	});
});

describe('the compendium page', () => {
	it('shows files a reader can paste, which the plugin reads with nothing wrong', () => {
		const files = [...page('compendium').matchAll(/```json\n([\s\S]*?)```/g)].map(([, text]) => text);
		expect(files).toHaveLength(3);
		const [system, book, homebrew] = files;
		const read = systemOf({ 'system.json': system, 'core-rules.json': book, 'homebrew/my-table.json': homebrew });
		expect(read.problems).toEqual([]);
		// What its entry changes is listed, and so is what its layout's lines match.
		expect(read.variables.map(({ id }) => id)).toEqual(['armor', 'might']);
		expect(usesIn(read).unlisted).toEqual([]);
		expect(read.entries.map((entry) => entry.tie).sort()).toEqual([
			'core-rules/ember-lash',
			'core-rules/lantern-ward',
			'my-table/slow-ember-lash',
		]);
		expect(entryFor(read, 'core-rules/lantern-ward')?.modifiers).toHaveLength(1);
		expect(isReplaced(read, 'core-rules/ember-lash')).toBe(true);
	});
});
