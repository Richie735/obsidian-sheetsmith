import { describe, expect, it } from 'vitest';
import type { CompendiumSystem } from '../parse/compendium';
import { heldFields } from '../parse/compendium-typed-kind';
import { systemOf } from '../test/compendium-example';
import { deletingCost, removalCost, retypeCost } from './compendium-kind-costs';

const FILE = 'homebrew/mine.json';
const AURA = { id: 'aura', name: 'Aura', type: 'number' } as const;
const MOOD = { id: 'mood', name: 'Mood', type: 'text' } as const;
const TONE = { id: 'tone', name: 'Tone', type: 'text' } as const;

/**
 * A game whose kind has `charms` entries, all holding `fields`, and which so many
 * books besides the user's own declare too, each with `theirs`.
 */
function game(charms: number, others = 0, fields: Record<string, unknown> = {}, theirs: readonly unknown[] = []): CompendiumSystem {
	const kind = (more: readonly unknown[]): unknown => ({ id: 'charm', name: 'Charm', fields: more });
	return systemOf({
		'system.json': { system: { id: 'mist', name: 'Mist' }, kinds: [] },
		[FILE]: {
			book: { id: 'mine', name: 'Mine' },
			kinds: [kind([AURA, MOOD, TONE])],
			entries: Array.from({ length: charms }, (_, at) => ({ id: `charm-${at}`, kind: 'charm', name: `Charm ${at}`, fields })),
		},
		...Object.fromEntries(
			['homebrew/one.json', 'homebrew/two.json'].slice(0, others).map((file, at) => [
				file,
				{ book: { id: `other-${at}`, name: `Other ${at}` }, kinds: [kind(theirs)], entries: [] },
			]),
		),
	});
}

const BLANK = 'A layout that fills a field from it leaves that field blank.';

describe('removing a field', () => {
	it.each([
		['that no entry holds', game(2), AURA, `No entry holds an Aura. ${BLANK}`],
		['that one does', game(1, 0, { mood: 'Grim' }), MOOD, `1 entry holds a Mood. It stays in its file and is no longer shown. ${BLANK}`],
		['that several do', game(3, 0, { aura: 1 }), AURA, `3 entries hold an Aura. It stays in their files and is no longer shown. ${BLANK}`],
		['that is empty in each', game(2, 0, { mood: '' }), MOOD, `No entry holds a Mood. ${BLANK}`],
		['another file has', game(3, 1, { aura: 1 }, [AURA]), AURA, 'Aura stays, since homebrew/one.json has it too.'],
		['two others have', game(3, 2, { aura: 1 }, [AURA]), AURA, 'Aura stays, since homebrew/one.json and homebrew/two.json have it too.'],
		['of a kind another file has without it', game(1, 1, { mood: 'Grim' }), MOOD, `1 entry holds a Mood. It stays in its file and is no longer shown. ${BLANK}`],
	])('%s', (_, system, one, said) => {
		expect(removalCost(system, 'charm', FILE, one)).toBe(said);
	});
});

describe('giving a field another type', () => {
	it.each([
		['that every value fits', game(3, 0, { mood: 'Grim' }), MOOD, 'prose', null],
		['that no entry holds', game(3), AURA, 'text', null],
		['that one value does not fit', game(1, 0, { aura: 1 }), AURA, 'toggle', '1 entry holds an Aura that is not yes or no. It reads as blank until it is saved again.'],
		['that several do not', game(2, 0, { mood: 'Grim' }), MOOD, 'number', '2 entries hold a Mood that is not a number. Each reads as blank until it is saved again.'],
		['of a list', game(2, 0, { mood: 'Grim' }), MOOD, 'list', '2 entries hold a Mood that is not a list of texts. Each reads as blank until it is saved again.'],
	] as const)('%s', (_, system, one, type, said) => {
		expect(retypeCost(system, 'charm', one, type)).toBe(said);
	});
});

describe('deleting a file\'s part of a kind', () => {
	const HELD = heldFields({ fields: [AURA, MOOD, TONE] });
	const [aura, mood] = HELD;
	const gone = (count: string): string => `${count} Characters who picked one keep it.`;

	it.each([
		['no other file has, with no entry', game(0), HELD, 'No entry is of this kind.'],
		['no other file has, with one', game(1), HELD, gone('1 entry is of this kind. It stays in its file and is no longer listed.')],
		['no other file has, with several', game(2), HELD, gone('2 entries are of this kind. They stay in their files and are no longer listed.')],
		['another has too, with every field', game(2, 1, { aura: 1 }, [AURA]), [aura!], 'Charm stays, since homebrew/one.json has it too.'],
		[
			'another has too, but for one field',
			game(2, 1, { aura: 1 }, [MOOD]),
			[aura!, mood!],
			`Charm stays, since homebrew/one.json has it too. 2 entries hold an Aura. It stays in their files and is no longer shown. ${BLANK}`,
		],
		[
			'two others have too, but for two, which says once what becomes of a layout',
			game(1, 2, { aura: 1 }),
			[aura!, mood!],
			'Charm stays, since homebrew/one.json and homebrew/two.json have it too. 1 entry holds an Aura. It stays in its file and is no longer shown. '
				+ 'No entry holds a Mood. A layout that fills a field from one of these leaves that field blank.',
		],
	])('%s', (_, system, fields, said) => {
		expect(deletingCost(system, 'charm', FILE, fields)).toBe(said);
	});
});
