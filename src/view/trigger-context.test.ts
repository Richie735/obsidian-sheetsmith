import { describe, expect, it } from 'vitest';
import { Layout } from '../parse/layout';
import { ComponentConfig } from '../types';
import { triggerContext } from './trigger-context';

/*
 * The trigger context a render hands whatever draws its triggers.
 */

const at = (col: number, row: number) => ({ col, row, width: 2, height: 1 });

function layout(components: ComponentConfig[], triggers = ['Short rest', 'Long rest', 'Dawn']): Layout {
	return { name: 'L', triggers, components };
}

const pool: ComponentConfig = {
	id: 'hp',
	type: 'pool',
	label: 'Hit points',
	position: at(3, 1),
	max: 10,
	reset: [{ trigger: 'Long rest', action: 'full' }],
} as unknown as ComponentConfig;

describe('the context a render holds', () => {
	const read = [{ config: pool, component: undefined, error: null, data: null }];

	it('names the usable declared triggers and asks what binds', async () => {
		const { getComponent } = await import('../components');
		const prepared = [{ ...read[0]!, component: getComponent('pool') }];
		const context = triggerContext(layout([pool], ['Short rest', ' ', 'Long rest', 'Long rest']), prepared, () => undefined);
		expect(context.declared).toEqual(['Short rest', 'Long rest']);
		expect(context.binds('Long rest')).toBe(true);
		expect(context.binds('Short rest')).toBe(false);
	});

	it('carries the view\'s press', () => {
		const pressed: string[] = [];
		const context = triggerContext(layout([]), [], (name) => void pressed.push(name));
		context.press('Dawn');
		expect(pressed).toEqual(['Dawn']);
	});
});
