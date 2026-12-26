/*
 * Texts joined at random from pieces of every form a stranger could write, made
 * safe and then read by something else (`docs/features/safe-entry-text.md`,
 * criterion 5). `TEXTS` asks for more of them than a run of the suite takes.
 */

import { env } from 'node:process';
import { describe, expect, it } from 'vitest';
import { chances } from '../test/chances';
import { codeTakesRecord, liveIn, openMathIn } from '../test/markdown-reader';
import { pageProblems, problems, randomText } from '../test/random-entry-text';
import { openFenceAtEnd } from './open-fence';
import { plainMath } from './safe-math';
import { plainTags } from './safe-tag';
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

	it('has the author told of a code block left open exactly where a pick closes one', () => {
		let open = 0;
		for (const seed of seeds) {
			const text = randomText(chances(seed)).text.replace(/\r\n?/g, '\n').trim();
			// The report reads the text as written, so one whose tags change is another text to it.
			if (plainTags(text, () => undefined) !== text) continue;
			const told = openFenceAtEnd(plainMath(text)) !== null;
			const closed = safeText(text).text.split('\n').length > text.split('\n').length;
			expect({ seed, text, told }).toEqual({ seed, text, told: closed });
			if (told) open++;
		}
		expect(open).toBeGreaterThan(0);
	});

	it('loses what follows to a code block, where it did not before, only with one near a tag or math in a list, and seldom', () => {
		const next = '\n\n### Other\n';
		const lost = seeds
			.map((seed) => ({ seed, text: randomText(chances(seed)).text }))
			.filter(({ text }) => codeTakesRecord(safeText(text).text + next) && !codeTakesRecord(text + next) && openMathIn(text + next).length === 0);
		for (const { text } of lost) expect(text).toMatch(/<[a-z!?/][^]*(?:`{3}|~{3})|(?:`{3}|~{3})[^]*<[a-z!?/]|(?:[-+*]|\d[.)])[ \t]+\$\$[^]*(?:`{3}|~{3})/i);
		expect({ lost, seldom: lost.length <= 1 + seeds.length / 50 }).toMatchObject({ seldom: true });
	});
});
