import { describe, expect, it } from 'vitest';
import { availableName, availablePath } from './available-name';

describe('a free name', () => {
	it('gives a taken name a 1, and the next one a 2', () => {
		const held = new Set(['Aramil - Level 5']);
		expect(availableName('Aramil - Level 5', (name) => held.has(name))).toBe('Aramil - Level 5 1');
		held.add('Aramil - Level 5 1');
		expect(availableName('Aramil - Level 5', (name) => held.has(name))).toBe('Aramil - Level 5 2');
		expect(availableName('Free', () => false)).toBe('Free');
	});

	it('counts a folder at the candidate path as taken, as a file is', () => {
		const held = new Map<string, unknown>([
			['Characters/Untitled character.md', { kind: 'file' }],
			['Characters/Untitled character 1.md', { kind: 'folder' }],
		]);
		const vault = { getAbstractFileByPath: (path: string) => held.get(path) ?? null };
		const join = (name: string): string => `Characters/${name}.md`;

		expect(availablePath('Untitled character', join, vault)).toBe('Characters/Untitled character 2.md');
	});
});
