import { describe, expect, it } from 'vitest';
import { bookIdFor, bookNameFor, kindNameFor, singular } from './import-names';

describe('bookNameFor', () => {
	it('is the file as words, and which list it was where there are several', () => {
		expect(bookNameFor('emberfall-spells.json', [], false)).toBe('Emberfall spells');
		expect(bookNameFor('5e-SRD_Spells.json', ['results'], false)).toBe('5e SRD Spells');
		expect(bookNameFor('emberfall-all.json', ['magic_items'], true)).toBe('Emberfall all magic items');
	});
});

describe('kindNameFor', () => {
	it.each([
		['emberfall-spells.json', [], 'Spell'],
		['emberfall-spells-2.json', [], 'Spell'],
		['emberfall.json', ['magicItems'], 'Magic item'],
		['emberfall-spells.json', ['results'], 'Spell'],
		['all.json', ['NPCs'], 'NPC'],
		['123.json', [], ''],
	])('of %s and %j is %s', (file, list, name) => {
		expect(kindNameFor(file, list)).toBe(name);
	});
});

describe('singular', () => {
	it.each([
		['abilities', 'ability'],
		['classes', 'class'],
		['boxes', 'box'],
		['branches', 'branch'],
		['species', 'species'],
		['class', 'class'],
		['spells', 'spell'],
		['equipment', 'equipment'],
	])('of %s is %s', (many, one) => {
		expect(singular(many)).toBe(one);
	});
});

describe('bookIdFor', () => {
	it('is short enough for the name of a file, and never a path', () => {
		expect(bookIdFor('Emberfall spells')).toBe('emberfall-spells');
		expect(bookIdFor('../../x/con')).toBe('x-con');
		expect(bookIdFor(`${'a'.repeat(99)} b`)).toBe('a'.repeat(99));
		expect(bookIdFor('?')).toBe('book');
	});
});
