/*
 * The guide pages' generated fragments: getting started's two blocks, the
 * formula reference's example tables and sample sheet, and the recipes' blocks
 * and their notes after a rest (`docs/features/user-docs-site.md`, the fourth
 * addendum).
 *
 * The same builders as a component page's blocks, so a guide block is the
 * serialiser's and the note writers' own output. The notes after a rest are run
 * through the view's own plan and each component's own `write`, so the recipe
 * cannot show a rest the plugin would not perform.
 */

import { sheetEnv } from '../../src/standalone/draw';
import { applyEdit, readSections } from '../../src/standalone/sections';
import { boundTo, planTrigger, type TriggerPlan } from '../../src/view/reset-plan';
import type { Example } from '../samples/example';
import { bodiesOf, layoutOf, noteText } from '../samples/files';
import { FORMULA_SECTIONS, FORMULA_SHEET, RING, RING_EXPLAINS, type FormulaExample } from '../samples/formulas';
import { RECIPE_EXAMPLES } from '../samples/recipes';
import { exampleNamed } from '../samples';
import { layoutFence, noteBlock, noteFence, TRY_IT } from './blocks';

/** The recipes that print a layout and a note, by the fragment name each is written under. */
const RECIPES = ['death-saves', 'mage-armor', 'rests', 'level-history', 'pf2e-bulk'] as const;

/** The two rests the rest recipe binds, by the fragment name each note after it is written under. */
export const RESTS: Readonly<Record<string, string>> = {
	'after-short-rest': 'Short rest',
	'after-long-rest': 'Long rest',
};

/**
 * Text for a markdown table cell: a pipe would end the cell, an angle bracket
 * would open an HTML tag VitePress compiles as one, and an asterisk would end
 * the italics a sentence is set in, as `"*" needs a number` does.
 */
function cellText(text: string): string {
	return text
		.replace(/\|/g, '\\|')
		.replace(/\*/g, '\\*')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

/** A formula in code, with any pipe in it escaped so the cell holds. */
function code(text: string): string {
	return `\`${text.replace(/\|/g, '\\|')}\``;
}

/** What an example gives, as its table writes it: a result in code, or `?` and the sentence. */
function givesText(example: FormulaExample): string {
	const { gives } = example;
	let text: string;
	if (typeof gives === 'object' && 'error' in gives) text = `\`?\` *${cellText(gives.error)}*`;
	else if (typeof gives === 'object') text = `Reported: *${cellText(gives.reported)}*`;
	else text = code(String(gives));
	return example.note === undefined ? text : `${text} (${cellText(example.note)})`;
}

/** One section's examples as a two-column table. */
export function formulaTable(examples: readonly FormulaExample[]): string {
	return [
		'| Formula | Gives |',
		'| --- | --- |',
		...examples.map((example) => `| ${code(example.formula)} | ${givesText(example)} |`),
		'',
	].join('\n');
}

/** The ring's two cards: each one's formula, and the sentence its `?` explains itself with. */
export function ringTable(): string {
	const rows = RING.samples.map(({ config }) => {
		const derived = (config as { derived?: string }).derived ?? '';
		const explains = RING_EXPLAINS[config.id] ?? '';
		return `| ${config.label} (${code(config.id)}) | ${code(derived)} | \`?\` *${cellText(explains)}* |`;
	});
	return ['| Card | Formula | Shows |', '| --- | --- | --- |', ...rows, ''].join('\n');
}

/** The class `page.css` reads to keep a formula on one line in its table. */
export const FORMULA_TABLE_CLASS = 'sheetsmith-docs-formula-table';

/**
 * A formula table inside the element `page.css` styles it through. The blank
 * lines are what let VitePress read the table inside the element as markdown.
 */
function formulaFrame(table: string): string {
	return `<div class="${FORMULA_TABLE_CLASS}">\n\n${table}\n</div>\n`;
}

/** A recipe's or the formula sheet's layout block: the fence, then how to paste it. */
function pastableLayout(example: Example): string {
	return [layoutFence(example), TRY_IT, ''].join('\n');
}

/**
 * The plan a rest makes on an example as it starts, through the view's own
 * planner, and the note's bodies with every edit it makes written through each
 * component's own `write`, as **Apply** writes them.
 */
export function afterTrigger(
	example: Example,
	trigger: string,
): { plan: TriggerPlan; bodies: Map<string, string | null> } {
	const layout = layoutOf(example);
	const bodies = bodiesOf(example);
	const live = readSections(layout.components, bodies);
	const plan = planTrigger(trigger, boundTo(trigger, live), sheetEnv(layout, live).env);
	for (const edit of plan.edits) {
		const entry = live.find((one) => one.config.id === edit.config.id);
		if (entry === undefined) throw new Error(`No ${edit.config.id} to write ${trigger} into.`);
		applyEdit(entry, edit.data, bodies);
	}
	return { plan, bodies };
}

/** The guide's fragments, by their path under `site/.generated/`. */
export function guideFragments(): Record<string, string> {
	const out: Record<string, string> = {};
	const named = (name: string): Example => {
		const example = exampleNamed(name);
		if (example === undefined) throw new Error(`No example is called "${name}".`);
		return example;
	};

	const first = named('getting-started');
	out['guide/getting-started/getting-started.layout.md'] = pastableLayout(first);
	out['guide/getting-started/getting-started.note.md'] = noteBlock(first);

	for (const section of FORMULA_SECTIONS) {
		out[`guide/formulas/${section.name}.md`] = formulaFrame(formulaTable(section.examples));
	}
	out['guide/formulas/ring.md'] = formulaFrame(ringTable());
	out['guide/formulas/sheet.layout.md'] = pastableLayout(FORMULA_SHEET);
	out['guide/formulas/sheet.note.md'] = noteBlock(FORMULA_SHEET);

	for (const name of RECIPES) {
		const example = RECIPE_EXAMPLES[name];
		if (example === undefined) throw new Error(`No recipe is called "${name}".`);
		out[`guide/recipes/${name}.layout.md`] = pastableLayout(example);
		out[`guide/recipes/${name}.note.md`] = noteBlock(example);
	}
	// Wild Shape is the Stat block page's own example, printed here with a
	// recipe's sentence rather than that page's, which points at its settings.
	const wildShape = named('stat-block');
	out['guide/recipes/wild-shape.layout.md'] = pastableLayout(wildShape);
	out['guide/recipes/wild-shape.note.md'] = noteBlock(wildShape);

	const rests = named('rests');
	for (const [name, trigger] of Object.entries(RESTS)) {
		const { bodies } = afterTrigger(rests, trigger);
		out[`guide/recipes/rests.${name}.note.md`] = noteFence(noteText(rests, bodies));
	}
	return out;
}
