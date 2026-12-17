import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getComponent } from '../../src/components';
import { evaluate, FormulaError, type Scope } from '../../src/formula/expression';
import { parseFunctions } from '../../src/formula/functions';
import { callsFrom, makeFieldExplainer } from '../../src/formula/resolve';
import { sheetEnv } from '../../src/standalone/draw';
import { readSections } from '../../src/standalone/sections';
import type { Example } from './example';
import { bodiesOf, layoutOf } from './files';
import { FORMULA_SECTIONS, FORMULA_SHEET, RING, RING_EXPLAINS, type FormulaExample } from './formulas';

/*
 * Every example the formula reference prints, run through the plugin's own
 * evaluator with the function environment a card uses
 * (`docs/features/user-docs-site.md`, the fourth addendum). The page holds no
 * example by hand, so a result on it is a result the plugin gives.
 */

/** The sample sheet as a card sees it: as it starts, or with every body empty. */
function envOf(example: Example, sheet: FormulaExample['sheet']) {
	const layout = layoutOf(example);
	const bodies = bodiesOf(example);
	if (sheet === 'new') for (const id of bodies.keys()) bodies.set(id, null);
	const live = readSections(layout.components, bodies);
	return { layout, live, env: sheetEnv(layout, live).env };
}

/** Run one example the way its card would, returning what it gives. */
function run(example: FormulaExample): number | boolean | string | { error: string } {
	const { env } = envOf(FORMULA_SHEET, example.sheet);
	const calls = callsFrom(env);
	const library = example.library === undefined ? calls.library : parseFunctions(example.library).library;
	const layered: Scope = (name) => example.scope?.[name] ?? env.sheet(name);
	try {
		return evaluate(example.formula, layered, { ...calls, library });
	} catch (error) {
		if (error instanceof FormulaError) return { error: error.message };
		throw error;
	}
}

const examples = FORMULA_SECTIONS.flatMap((section) =>
	section.examples.map((example): [string, FormulaExample] => [`${section.name}: ${example.formula}`, example]),
);

describe('a formula reference example', () => {
	it('exists in every section', () => {
		expect(FORMULA_SECTIONS.length).toBeGreaterThan(5);
		for (const section of FORMULA_SECTIONS) expect(section.examples.length, section.name).toBeGreaterThan(0);
	});

	// A component's own formula is read off its card below, where `mod.self` means something.
	it.each(
		examples.filter(
			([, example]) => example.on === undefined && (typeof example.gives !== 'object' || 'error' in example.gives),
		),
	)(
		'%s gives what the page says',
		(_name, example) => {
			expect(run(example)).toEqual(example.gives);
		},
	);

	it.each(examples.filter(([, example]) => typeof example.gives === 'object' && 'reported' in example.gives))(
		'%s is reported as the page says',
		(_name, example) => {
			const { problems } = parseFunctions([example.formula]);
			expect(problems.map((problem) => problem.message)).toEqual([
				(example.gives as { reported: string }).reported,
			]);
		},
	);

	it.each(examples.filter(([, example]) => example.on !== undefined))(
		"%s is the component's own formula, and its card shows the result",
		(_name, example) => {
			const { live, env } = envOf(FORMULA_SHEET, example.sheet);
			const entry = live.find((one) => one.config.id === example.on);
			expect((entry?.config as { derived?: string } | undefined)?.derived).toBe(example.formula);
			expect(env.sheet(example.on ?? '')).toBe(example.gives);
		},
	);

	it('reads the sample sheet’s library and nothing it reports', () => {
		expect(parseFunctions(FORMULA_SHEET.functions).problems).toEqual([]);
	});
});

describe('the formula ring', () => {
	it.each(Object.entries(RING_EXPLAINS))('%s explains its ? as the page says', (id, sentence) => {
		const { live, env } = envOf(RING, undefined);
		const entry = live.find((one) => one.config.id === id);
		const component = entry === undefined ? undefined : getComponent(entry.config.type);
		if (entry === undefined || component === undefined) throw new Error(`No ${id}.`);
		const explain = makeFieldExplainer(component, entry.config, entry.data, env);
		expect(env.sheet(id)).toBeUndefined();
		expect(explain('derived', { value: undefined as never }, id)).toBe(sentence);
	});
});

describe('the formula reference page', () => {
	const page = readFileSync(new URL('../guide/formulas.md', import.meta.url), 'utf8');

	it('holds no code fence and no table row of its own', () => {
		expect(page).not.toMatch(/^\s*(```|~~~)/m);
		expect(page).not.toMatch(/^\s*\|/m);
	});

	it("includes every section's table, and the ring's, exactly once", () => {
		for (const name of [...FORMULA_SECTIONS.map((section) => section.name), 'ring']) {
			const include = `<!--@include: ../.generated/guide/formulas/${name}.md-->`;
			expect(page.split(include).length - 1, name).toBe(1);
		}
	});
});
