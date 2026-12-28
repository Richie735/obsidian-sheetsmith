/*
 * What a renamed Record set or Stat block field did to the modifiers that read
 * it, and what taking the rename back did, in the words the notices show
 * (`docs/features/field-change-conditions.md`, **Exact texts** A and B).
 *
 * Sentences only. The counting is `component-rename-migration.ts`'s, whose own
 * message opens A, and the layout's places are `editor/field-places.ts`'s.
 */

import type { FieldTally } from './component-rename-migration';
import type { FieldRename } from './formula/field-rename';
import { namedOrCounted, series, spelled, tooManyToName, unreadableClause } from './parse/spelled';

/** What one layout write did to the places in the layout that name a field. */
export interface LayoutPlaces {
	/** How many were given the new name. */
	rewritten: number;
	/** Modifier definitions left because another list has a field of the old name. */
	shared: { definitions: readonly string[]; lists: readonly string[] };
	/** Modifier definitions left because the sheet has a value of the old name. */
	onSheet: readonly string[];
	/** Places left reading the old name because no formula can read the new one, and so stopped. */
	stuck: readonly string[];
	/** Places left because they read the new name already, as a sentence names one. */
	already: readonly string[];
}

export const NO_PLACES: LayoutPlaces = {
	rewritten: 0,
	shared: { definitions: [], lists: [] },
	onSheet: [],
	stuck: [],
	already: [],
};

/** One form of a sentence for one, another for several. */
function counted(count: number, one: string, several: string): string {
	return count === 1 ? one : several;
}

/** The modifiers left because they read `name` already, naming each record and its note. */
function namedSentence(named: FieldTally['named'], name: string): string[] {
	if (named.length === 0) return [];
	const places = [...new Set(named.map(({ record, note }) => `${record} in ${note}`))];
	const one = named.length === 1;
	const said = `${named.length} ${one ? 'modifier was' : 'modifiers were'} left alone because ${
		one ? 'it already reads' : 'they already read'
	} "${name}"`;
	return [`${namedOrCounted(said, places)}. Check ${one ? 'it' : 'those'} by hand.`];
}

/** The modifiers that mention `name` and cannot be read. */
function unreadSentence(count: number, name: string): string[] {
	if (count === 0) return [];
	return [
		`${count} ${counted(count, 'modifier that mentions', 'modifiers that mention')} "${name}" could not be read and ${counted(count, 'was', 'were')} left alone.`,
	];
}

/** What a reader left on the old name does where the sheet has a value of that name too. */
function follows(from: string, it: string): string {
	return `The sheet also has a value called "${from}", so ${it} that value.`;
}

/** The modifiers left on the old name because no formula could read the new one. */
function stuckSentences(rename: FieldRename, stuck: FieldTally['stuck']): string[] {
	const { from, to } = rename;
	const said = (count: number, one: string, several: string): string[] =>
		count === 0
			? []
			: [
					`${count} ${counted(count, 'modifier still reads', 'modifiers still read')} "${from}", because no modifier can read a field called "${to}". ${counted(count, one, several)}`,
				];
	if (rename.answeredBefore) {
		return said(
			stuck.condition + stuck.amount,
			follows(from, 'it now follows'),
			follows(from, 'they now follow'),
		);
	}
	return [
		...said(stuck.condition, 'It no longer applies.', 'They no longer apply.'),
		...said(stuck.amount, 'The value it changes shows ?.', 'The values they change show ?.'),
	];
}

/** The layout's places left on the old name for the same reason, named or counted. */
function stuckPlacesSentences(rename: FieldRename, stuck: readonly string[]): string[] {
	if (stuck.length === 0) return [];
	const { from, to } = rename;
	const still = (reads: string): string =>
		`still ${reads} "${from}", because no formula can read a field called "${to}"`;
	return [
		tooManyToName(stuck)
			? `${namedOrCounted(`${stuck.length} places in this layout ${still('read')}`, stuck)}.`
			: `${opening(stuck)} ${still(counted(stuck.length, 'reads', 'read'))}.`,
		rename.answeredBefore
			? follows(from, counted(stuck.length, 'it now follows', 'they now follow'))
			: counted(stuck.length, 'It no longer works.', 'They no longer work.'),
	];
}

/** Places as a series that opens a sentence. */
function opening(places: readonly string[]): string {
	const said = series(places);
	return `${said.charAt(0).toUpperCase()}${said.slice(1)}`;
}

/** The definitions left on the old name, with why. */
function definitionSentence(names: readonly string[], from: string, because: string): string[] {
	if (names.length === 0) return [];
	const one = names.length === 1;
	return [
		`The ${one ? 'modifier' : 'modifiers'} ${spelled(names)} still ${one ? 'reads' : 'read'} "${from}", because ${because} called that. Change ${one ? 'it' : 'them'} by hand.`,
	];
}

/** Every sentence of A after the first, in its order. */
export function fieldRenameSentences(
	rename: FieldRename,
	tally: FieldTally,
	places: LayoutPlaces,
): string[] {
	const { from, to } = rename;
	const { rewritten, kept } = tally;
	const { shared, onSheet, already } = places;
	const sentences: string[] = [];
	if (rewritten > 0) {
		sentences.push(
			`${rewritten} ${counted(rewritten, 'modifier that read it now reads', 'modifiers that read it now read')} "${to}".`,
		);
	}
	if (places.rewritten > 0) {
		sentences.push(
			`Updated the ${counted(places.rewritten, 'place', `${places.rewritten} places`)} in this layout that read it.`,
		);
	}
	if (kept > 0) {
		sentences.push(
			`${kept} ${counted(kept, 'modifier still reads', 'modifiers still read')} "${from}", because ${counted(
				kept,
				'its record already has',
				'their records already have',
			)} an entry called "${to}". Change ${counted(kept, 'it', 'those')} by hand.`,
		);
	}
	sentences.push(
		...namedSentence(tally.named, to),
		...unreadSentence(tally.unread, from),
		...stuckSentences(rename, tally.stuck),
		...stuckPlacesSentences(rename, places.stuck),
		...definitionSentence(
			shared.definitions,
			from,
			`${series(shared.lists)} also ${counted(shared.lists.length, 'has', 'have')} a field`,
		),
		...definitionSentence(onSheet, from, 'the sheet also has a value'),
	);
	if (already.length > 0) {
		sentences.push(
			`${opening(already)} ${counted(already.length, 'was', 'were')} left alone because ${counted(
				already.length,
				'it already reads',
				'they already read',
			)} "${to}". Check ${counted(already.length, 'it', 'them')} by hand.`,
		);
	}
	return sentences;
}

/**
 * B, for a rename taken back: `from` is the name it left and `to` the one it
 * returns to. Null where nothing went back and nothing was left to say, which
 * the author sees as the layout changing on screen.
 */
export function fieldUndoMessage(
	{ from, to }: { from: string; to: string },
	tally: FieldTally,
	{ unreadable, unsaved }: { unreadable: number; unsaved: number },
	label: string,
): string | null {
	const { notes, rewritten, doubtful, blocked, gone } = tally;
	const after: string[] = [];
	if (doubtful > 0) {
		after.push(
			`${doubtful} ${counted(doubtful, 'place was', 'places were')} left alone because ${counted(doubtful, 'it', 'they')} may have held "${from}" before the rename. Check ${counted(doubtful, 'it', 'them')} by hand.`,
		);
	}
	if (blocked > 0) {
		after.push(
			`${blocked} ${counted(blocked, 'record was', 'records were')} left alone because ${counted(blocked, 'it already has', 'they already have')} an entry called "${to}". Change ${counted(blocked, 'it', 'them')} by hand.`,
		);
	}
	after.push(...namedSentence(tally.named, to), ...unreadSentence(tally.unread, from));
	if (gone > 0) {
		after.push(
			`${gone} character ${counted(gone, 'note no longer has', 'notes no longer have')} a section called "${label}", so nothing in ${counted(gone, 'it', 'them')} was put back.`,
		);
	}
	if (unreadable > 0) after.push(`${unreadableClause(unreadable)}.`);
	if (unsaved > 0) after.push(`${unreadableClause(unsaved, 'saved')}.`);
	if (notes === 0) return after.length === 0 ? null : ['Undone in this layout only.', ...after].join(' ');
	const modifiers =
		rewritten === 0
			? ''
			: `, and ${rewritten} ${counted(rewritten, 'modifier reads', 'modifiers read')} "${to}" again`;
	return [
		`Undone. "${from}" is "${to}" again in ${notes} character ${counted(notes, 'note', 'notes')}${modifiers}.`,
		...after,
	].join(' ');
}
