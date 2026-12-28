import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLEAR_SPELLINGS, FALSE_TEXT, SET_SPELLINGS, TRUE_TEXT } from './flag-spelling';

describe('flag spellings', () => {
	it('hold what is written, and disagree about nothing', () => {
		expect(SET_SPELLINGS.has(TRUE_TEXT)).toBe(true);
		expect(CLEAR_SPELLINGS.has(FALSE_TEXT)).toBe(true);
		expect([...SET_SPELLINGS].filter((one) => CLEAR_SPELLINGS.has(one))).toEqual([]);
	});

	/*
	 * A second list is how a note comes to be on in one place and off in another
	 * with nothing on screen to say why, and nothing else would notice one.
	 */
	it('are listed in one module', () => {
		const lists = /new Set(?:<\w+>)?\(\[[^\]]*(?:['"`]yes['"`]|['"`]no['"`]|TRUE_TEXT|FALSE_TEXT)[^\]]*\]/;
		const holding = readdirSync('src', { recursive: true, encoding: 'utf8' })
			.filter((path) => path.endsWith('.ts') && !path.endsWith('.test.ts'))
			.filter((path) => lists.test(readFileSync(`src/${path}`, 'utf8')));
		// Frontmatter's are YAML's own words, quoted so that a note's text stays text.
		expect(holding).toEqual(['parse/flag-spelling.ts', 'parse/frontmatter.ts']);
	});
});
