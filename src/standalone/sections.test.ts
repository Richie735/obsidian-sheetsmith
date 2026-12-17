import { describe, expect, it } from 'vitest';
import { ComponentConfig, ComponentDefinition } from '../types';
import { applyEdit, Live, readSections } from './sections';

/*
 * Reading a sheet's sections from bodies held in memory, and the edit round
 * trip, as the harness and the documentation site share them. The happy path
 * is drawn end to end by `site/samples/draw.test.ts`; this holds the branches
 * a sample never reaches.
 */

const at = { col: 1, row: 1, width: 1, height: 1 };

function card(id: string): ComponentConfig {
	return { id, type: 'card', label: id, position: at };
}

describe('readSections', () => {
	it('reads a section through its own component', () => {
		const [entry] = readSections([card('level')], new Map([['level', '```sheet\nvalue: 3\n```']]));
		expect(entry?.error).toBeNull();
		expect(entry?.data).toMatchObject({ value: '3' });
	});

	it('names a type nothing registers, and reads nothing for it', () => {
		const config: ComponentConfig = { ...card('odd'), type: 'nonexistent' };
		const [entry] = readSections([config], new Map([['odd', 'anything']]));
		expect(entry?.component).toBeUndefined();
		expect(entry?.data).toBeNull();
		expect(entry?.error).toBe('Unknown component type "nonexistent".');
		expect(entry?.body).toBe('anything');
	});

	it("carries a failed read's error and no data", () => {
		// A Card whose key it cannot store, which it refuses rather than writes.
		const [entry] = readSections(
			[{ ...card('level'), key: 'note' } as ComponentConfig],
			new Map([['level', '```sheet\nvalue: 3\n```']]),
		);
		expect(entry?.component).toBeDefined();
		expect(entry?.data).toBeNull();
		expect(typeof entry?.error).toBe('string');
	});

	it('reads nothing for a section the note does not have', () => {
		const [entry] = readSections([card('level')], new Map());
		expect(entry).toMatchObject({ body: null, data: null, error: null });
	});

	it("reads nothing for a container, even with a body, and walks into its children", () => {
		const group: ComponentConfig = {
			id: 'abilities',
			type: 'group',
			label: 'Abilities',
			position: { col: 1, row: 1, width: 4, height: 2 },
			children: [card('strength')],
		};
		const live = readSections(
			[group],
			new Map([
				['abilities', 'stray text'],
				['strength', '```sheet\nvalue: 16\n```'],
			]),
		);
		expect(live.map((entry) => entry.config.id)).toEqual(['abilities', 'strength']);
		expect(live[0]).toMatchObject({ body: 'stray text', data: null, error: null });
		expect(live[1]?.data).toMatchObject({ value: '16' });
	});
});

describe('applyEdit', () => {
	it('writes the body into the map and the entry, then reads it back', () => {
		const bodies = new Map<string, string | null>([['level', '```sheet\nvalue: 3\n```']]);
		const [entry] = readSections([card('level')], bodies);
		applyEdit(entry!, { value: '5' }, bodies);
		expect(bodies.get('level')).toBe(entry?.body);
		expect(entry?.body).toContain('value: 5');
		expect(entry?.data).toMatchObject({ value: '5' });
		expect(entry?.error).toBeNull();
	});

	it('takes what the text says over the object it was handed, and drops stale data on a failed re-read', () => {
		// A component whose write produces something it cannot read back: the
		// failure the re-read exists to surface.
		const broken = {
			write: () => 'written',
			read: () => ({ ok: false, error: 'Cannot read what was written.' }),
		} as unknown as ComponentDefinition;
		const entry: Live = {
			config: card('level'),
			component: broken,
			body: 'before',
			data: { value: '3' },
			error: null,
		};
		const bodies = new Map<string, string | null>([['level', 'before']]);
		applyEdit(entry, { value: '5' }, bodies);
		expect(bodies.get('level')).toBe('written');
		expect(entry).toMatchObject({ body: 'written', data: null, error: 'Cannot read what was written.' });
	});

	it('does nothing for a type nothing registers', () => {
		const entry: Live = { config: card('odd'), component: undefined, body: 'x', data: null, error: 'e' };
		const bodies = new Map<string, string | null>([['odd', 'x']]);
		applyEdit(entry, { value: '1' }, bodies);
		expect(bodies.get('odd')).toBe('x');
		expect(entry.body).toBe('x');
	});
});
