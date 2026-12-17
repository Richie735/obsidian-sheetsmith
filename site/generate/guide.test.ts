import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { noteFence, TRY_IT } from './blocks';
import { afterTrigger, FORMULA_TABLE_CLASS, formulaTable, guideFragments, RESTS, ringTable } from './guide';
import { bodiesOf, layoutOf, noteText } from '../samples/files';
import { RECIPE_EXAMPLES } from '../samples/recipes';

/*
 * The guide pages' generated fragments (`docs/features/user-docs-site.md`, the
 * fourth addendum): how a formula example's table cell is written, branch by
 * branch, the ring's table, the pasting sentence under a guide layout, and the
 * notes the rest recipe prints after each rest.
 */

describe('a formula example table', () => {
	it('writes a result in code under a two-column heading', () => {
		expect(formulaTable([{ formula: '2 + 3', gives: 5 }, { formula: 'level >= 5', gives: true }])).toBe(
			'| Formula | Gives |\n| --- | --- |\n| `2 + 3` | `5` |\n| `level >= 5` | `true` |\n',
		);
	});

	it('writes a failure as ? and the sentence in italics', () => {
		expect(formulaTable([{ formula: 'level / 0', gives: { error: 'Division by zero.' } }])).toContain(
			'| `level / 0` | `?` *Division by zero.* |',
		);
	});

	it('writes a reported library line after Reported:', () => {
		expect(formulaTable([{ formula: 'half(x) = x /', gives: { reported: 'Expected a value in formula.' } }])).toContain(
			'| `half(x) = x /` | Reported: *Expected a value in formula.* |',
		);
	});

	it('puts a note in parentheses after the result', () => {
		expect(formulaTable([{ formula: '7 % 2', gives: 1, note: 'the remainder' }])).toContain('| `7 % 2` | `1` (the remainder) |');
	});

	it('escapes a pipe in a formula, a sentence or a note, so the cell holds', () => {
		const table = formulaTable([{ formula: 'a || b', gives: { error: 'x | y' }, note: 'p | q' }]);
		expect(table).toContain('| `a \\|\\| b` | `?` *x \\| y* (p \\| q) |');
	});

	it('escapes an angle bracket in a sentence, which VitePress would compile as a tag', () => {
		const table = formulaTable([{ formula: 'sum(t, x)', gives: { error: 'with count(t, <condition>).' } }]);
		expect(table).toContain('with count(t, &lt;condition&gt;).');
		expect(table).not.toContain('<condition>');
	});

	it('escapes an asterisk in a sentence, which would end the italics around it', () => {
		const table = formulaTable([{ formula: 'x * 1', gives: { error: '"*" needs a number.' } }]);
		expect(table).toContain('`?` *"\\*" needs a number.*');
	});
});

describe('a formula table fragment', () => {
	it('sits in the element the site styles it through, which keeps each formula on one line on a wide screen', () => {
		const fragments = guideFragments();
		for (const name of ['numbers', 'library', 'ring']) {
			expect(fragments[`guide/formulas/${name}.md`]?.startsWith(`<div class="${FORMULA_TABLE_CLASS}">\n\n| `), name).toBe(true);
		}
		const css = readFileSync(new URL('../.vitepress/theme/page.css', import.meta.url), 'utf8');
		expect(css).toContain(
			`@media (min-width: 640px) {\n\t.vp-doc .${FORMULA_TABLE_CLASS} td code {\n\t\twhite-space: nowrap;`,
		);
	});
});

describe('the ring table', () => {
	it("names each card, its formula, and the sentence its ? shows", () => {
		expect(ringTable()).toBe(
			[
				'| Card | Formula | Shows |',
				'| --- | --- | --- |',
				'| Ring A (`ring_a`) | `ring_b + 1` | `?` *Unknown name "ring_b".* |',
				'| Ring B (`ring_b`) | `ring_a + 1` | `?` *Unknown name "ring_a".* |',
				'',
			].join('\n'),
		);
	});
});

describe('a guide layout block', () => {
	it.each(['getting-started/getting-started', 'formulas/sheet', 'recipes/rests', 'recipes/wild-shape'])(
		'%s ends on the pasting sentence',
		(name) => {
			const block = guideFragments()[`guide/${name}.layout.md`];
			expect(block?.trimEnd().endsWith(TRY_IT)).toBe(true);
		},
	);
});

describe('the notes after a rest', () => {
	const rests = RECIPE_EXAMPLES.rests;
	if (rests === undefined) throw new Error('No rest recipe.');

	it.each(Object.entries(RESTS))('prints the note %s as the edits write it', (name, trigger) => {
		const { plan } = afterTrigger(rests, trigger);
		expect(plan.edits.length).toBeGreaterThan(0);
		// The edits applied here through each component's own `write`, not through `afterTrigger`.
		const bodies = bodiesOf(rests);
		for (const edit of plan.edits) {
			bodies.set(edit.config.id, edit.component.write(edit.data, bodies.get(edit.config.id) ?? null, edit.config));
		}
		expect(guideFragments()[`guide/recipes/rests.${name}.note.md`]).toBe(noteFence(noteText(rests, bodies)));
		expect(layoutOf(rests).triggers).toContain(trigger);
	});
});
