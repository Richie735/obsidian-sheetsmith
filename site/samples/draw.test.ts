// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { drawSheet, sheetEnv } from '../../src/standalone/draw';
import { applyEdit, readSections } from '../../src/standalone/sections';
import { createHeadlineFit } from '../../src/view/headline-fit';
import { PAGES } from '.';
import type { Example } from './example';
import { bodiesOf, layoutOf, noteText } from './files';
import { primaryExample } from './example';

/*
 * Every page sample drawn the way the live example draws it, through
 * `src/standalone/` (`docs/features/user-docs-site.md`): with no configuration
 * error, and with the names its page lists resolving to the values it states.
 */

const examples = Object.values(PAGES).flatMap((page) => Object.entries(page.examples));

function draw(example: Example): { root: HTMLElement; redraws: () => number } {
	const layout = layoutOf(example);
	const bodies = bodiesOf(example);
	const live = readSections(layout.components, bodies);
	const host = document.body.createDiv();
	let count = 0;
	const root = drawSheet(host, {
		layout,
		live,
		bodies,
		headlineFit: createHeadlineFit(undefined),
		redraw: () => {
			count += 1;
		},
	});
	return { root, redraws: () => count };
}

describe('a page sample drawn standalone', () => {
	it.each(examples)('%s draws every component with no error mark', (_name, example) => {
		const { root } = draw(example);
		expect(root.classList.contains('sheetsmith-view')).toBe(true);
		expect(root.querySelectorAll('.sheetsmith-error')).toHaveLength(0);
		for (const sample of example.samples) {
			expect(root.textContent, sample.config.label).toContain(sample.config.label);
		}
	});

	it.each(Object.entries(PAGES))('%s lists names that resolve to what it states', (_slug, page) => {
		expect(page.published.length).toBeGreaterThan(0);
		const example = primaryExample(page);
		const layout = layoutOf(example);
		const { env } = sheetEnv(layout, readSections(layout.components, bodiesOf(example)));
		for (const entry of page.published) expect(env.sheet(entry.name), entry.name).toBe(entry.value);
	});

	it("moves the Pool's max from 22 to 34 when Level becomes 5, and writes only the copy in memory", () => {
		const example = PAGES.pool?.examples.pool;
		if (example === undefined) throw new Error('No Pool example.');
		const layout = layoutOf(example);
		const bodies = bodiesOf(example);
		const before = noteText(example, bodies);
		const live = readSections(layout.components, bodies);
		expect(sheetEnv(layout, live).env.sheet('hit_points.max')).toBe(22);
		const level = live.find((entry) => entry.config.id === 'level');
		if (level === undefined) throw new Error('No Level card.');
		applyEdit(level, { value: '5' }, bodies);
		expect(sheetEnv(layout, live).env.sheet('hit_points.max')).toBe(34);
		expect(bodies.get('level')).toBe('```sheet\nvalue: 5\n```');
		expect(noteText(example, bodies)).not.toBe(before);
		expect(noteText(example, bodiesOf(example))).toBe(before);
	});

	it("moves the Computed card's reading when a first-level slot is filled", () => {
		const example = PAGES.track?.examples['track-rows'];
		if (example === undefined) throw new Error('No rows example.');
		const layout = layoutOf(example);
		const bodies = bodiesOf(example);
		const live = readSections(layout.components, bodies);
		expect(sheetEnv(layout, live).env.sheet('spell_slots.L1.left')).toBe(3);
		const slots = live.find((entry) => entry.config.id === 'spell_slots');
		if (slots === undefined) throw new Error('No Spell slots.');
		applyEdit(slots, { values: { L1: '2' } }, bodies);
		expect(sheetEnv(layout, live).env.sheet('spell_slots.L1.left')).toBe(2);
	});
});
