// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { callsFrom } from '../../src/formula/resolve';
import { evaluate } from '../../src/formula/expression';
import { drawSheet, sheetEnv } from '../../src/standalone/draw';
import { createHeadlineFit } from '../../src/view/headline-fit';
import { exampleSort } from '../.vitepress/theme/demo/mount';
import { readSections } from '../../src/standalone/sections';
import { boundTo, planTrigger } from '../../src/view/reset-plan';
import type { ComponentConfig } from '../../src/types';
import type { Example } from './example';
import { bodiesOf, layoutOf, sheetFence } from './files';
import { RECIPE_EXAMPLES } from './recipes';

/*
 * The rest recipe's results (`docs/features/user-docs-site.md`, the fourth
 * addendum), through the view's own plan as the rest button would run it. The
 * two notes the page prints after each rest are held to these edits beside
 * their generator, in `generate/guide.test.ts`; every other recipe's numbers
 * are held in `draw.test.ts`, beside the live examples that draw them. The
 * Level history recipe's count of one class is held here too, since it reads a
 * card the recipe's sheet does not have.
 */

const rests = RECIPE_EXAMPLES.rests;
if (rests === undefined) throw new Error('No rest recipe.');

/** The rest's plan on the recipe as it starts, and the bodies its edits write, applied here by hand. */
function rest(trigger: string) {
	const layout = layoutOf(rests!);
	const bodies = bodiesOf(rests!);
	const live = readSections(layout.components, bodies);
	const plan = planTrigger(trigger, boundTo(trigger, live), sheetEnv(layout, live).env);
	for (const edit of plan.edits) {
		const entry = live.find((one) => one.config.id === edit.config.id);
		if (entry?.component === undefined) throw new Error(`No ${edit.config.id}.`);
		bodies.set(entry.config.id, entry.component.write(edit.data, entry.body, entry.config));
	}
	return { plan, bodies };
}

describe('the rest recipe', () => {
	it('gives Second Wind its use back on a short rest, and touches nothing else', () => {
		const { plan, bodies } = rest('Short rest');
		expect(plan.failed).toEqual([]);
		expect(plan.edits.map((edit) => edit.config.id)).toEqual(['features']);
		const [result] = plan.components.flatMap((component) => component.bindings.map((binding) => binding.result));
		expect(result?.ok && result.reach).toEqual({ reached: 1, of: 2 });
		expect(bodies.get('features')).toContain('### Second Wind\n```sheet\nUses: 1 / 1\n');
		expect(bodies.get('features')).toContain('### Action Surge\n```sheet\nUses: 0 / 1\n');
		for (const id of ['level', 'hit_points', 'hit_dice', 'spell_slots']) {
			expect(bodies.get(id), id).toBe(bodiesOf(rests).get(id));
		}
	});

	it('fills Hit points and clears the temporary points, brings Hit dice to 3, empties the slots and refills both features on a long rest', () => {
		const { plan, bodies } = rest('Long rest');
		expect(plan.failed).toEqual([]);
		expect(bodies.get('hit_points')).toBe('\n```sheet\ncurrent: 32\ntemp: 0\n```');
		expect(bodies.get('hit_dice')).toBe('\n```sheet\ncurrent: 3\n```');
		expect(bodies.get('spell_slots')).toBe('\n```sheet\nL1: 0\nL2: 0\n```');
		expect(bodies.get('features')?.match(/Uses: 1 \/ 1/g)).toHaveLength(2);
		expect(bodies.get('level')).toBe(bodiesOf(rests).get('level'));
	});
});

describe('the level history recipe', () => {
	it('counts the levels of one class against a Card whose options store class names', () => {
		const history = RECIPE_EXAMPLES['level-history'];
		if (history === undefined) throw new Error('No level history recipe.');
		const chosen = {
			config: {
				id: 'chosen_class',
				type: 'card',
				label: 'Chosen class',
				options: [{ value: 'Fighter' }, { value: 'Wizard' }],
				position: { col: 1, row: 4, width: 2, height: 1 },
			} as ComponentConfig,
			body: sheetFence('value: Wizard'),
		};
		const example: Example = { ...history, samples: [...history.samples, chosen] };
		const layout = layoutOf(example);
		const env = sheetEnv(layout, readSections(layout.components, bodiesOf(example))).env;
		expect(evaluate('count(level_history, Class == chosen_class)', env.sheet, callsFrom(env))).toBe(1);
	});
});

describe('the PF2e Bulk recipe', () => {
	const bulk = RECIPE_EXAMPLES['pf2e-bulk'];
	if (bulk === undefined) throw new Error('No PF2e Bulk recipe.');

	it('draws its rows up the ladder, —, L, 1, 2, whatever their order in the note', () => {
		const layout = layoutOf(bulk);
		const bodies = bodiesOf(bulk);
		const sorting = exampleSort(bulk);
		const root = drawSheet(document.body.createDiv(), {
			layout,
			live: readSections(layout.components, bodies),
			bodies,
			headlineFit: createHeadlineFit(undefined),
			redraw: () => undefined,
			extras: ({ config }) => sorting(config.id),
		});
		const rows = Array.from(root.querySelectorAll<HTMLElement>('[data-sheetsmith-component="inventory"] tbody tr')).filter(
			(row) => row.querySelector('th input') !== null,
		);
		expect(rows.map((row) => row.querySelector<HTMLInputElement>('th input')?.value)).toEqual([
			'Signet ring',
			'Rope',
			'Torch',
			'Longsword',
			'Chain mail',
		]);
		expect(rows.map((row) => row.querySelector('select')?.selectedOptions[0]?.textContent)).toEqual(['—', 'L', 'L', '1', '2']);
		// The note holds them out of the ladder's order.
		const note = bodies.get('inventory') ?? '';
		expect(note.indexOf('Chain mail')).toBeLessThan(note.indexOf('Signet ring'));
		document.body.replaceChildren();
	});

	it("adds the ladder's arithmetic up in Total Bulk, an L counting 0.1", () => {
		const layout = layoutOf(bulk);
		const env = sheetEnv(layout, readSections(layout.components, bodiesOf(bulk))).env;
		// Chain mail 2, Longsword 1, Rope and Torch 0.1 each, Signet ring 0.
		expect(evaluate('total_bulk', env.sheet, callsFrom(env))).toBeCloseTo(3.2, 10);
	});
});
