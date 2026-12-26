/*
 * Texts joined at random from pieces of every form a stranger could write, made
 * safe and then read by something else (`docs/features/safe-entry-text.md`,
 * criterion 5). `TEXTS` asks for more of them than a run of the suite takes.
 */

import { env } from 'node:process';
import { describe, expect, it } from 'vitest';
import { chances } from '../test/chances';
import { liveIn } from '../test/markdown-reader';
import { pageProblems, problems, randomText } from '../test/random-entry-text';
import { safeName, safeText } from './safe-text';
import { NO_CHANGES } from './safe-text-changes';

const FROM = Number(env.FROM ?? 0);
const seeds = Array.from({ length: Number(env.TEXTS ?? 300) }, (_, at) => FROM + at + 1);

describe('text joined at random', () => {
	it('runs nothing, loads nothing, loses no word and is the same twice', () => {
		for (const seed of seeds) {
			const { text, words } = randomText(chances(seed));
			expect({ seed, text, out: safeText(text).text, problems: problems(text, words) }).toMatchObject({ problems: [] });
		}
	});

	it('is as safe in one note with another entry and with what a player typed', () => {
		for (const seed of seeds) {
			const [one = '', other = ''] = [seed, seed + 1_000_000].map((from) => safeText(randomText(chances(from)).text).text);
			expect({ seed, problems: pageProblems(one, other, chances(seed)) }).toEqual({ seed, problems: [] });
		}
	});

	it('is as safe in a name', () => {
		for (const seed of seeds) {
			const name = randomText(chances(seed)).text.replace(/\s+/g, ' ').trim();
			const { text } = safeName(name);
			expect({ seed, name, text, live: liveIn(`### ${text}`), twice: safeName(text) }).toMatchObject({ live: [], twice: { text, changes: NO_CHANGES } });
		}
	});
});
