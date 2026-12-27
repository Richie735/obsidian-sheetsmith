/*
 * What the page of an import says of what is about to be written, and the page
 * after it of what was (`docs/features/compendium-import.md`, **O3**, **Q4**,
 * **Q5**, **Q7**, **Q11**, **The page**).
 *
 * Sentences only, out of a plan and of how things stand: no element and no write.
 */

import type { ImportPlan } from '../compendium-import-writer';
import { TEXT } from '../en';
import { SYSTEM_FILE } from '../parse/compendium';
import type { Unfit } from '../parse/import-entries';
import type { Fit } from '../parse/import-key';
import { samePlace } from '../parse/import-lists';
import type { Placement, WhyOut } from '../parse/import-match';
import type { SourceRow } from '../parse/import-rows';
import { placeKey, Steps, withoutWrapper } from '../parse/import-value';
import { series } from '../parse/spelled';
import { countOf } from '../ui/noun-in-sentence';
import type { Finished, Standing } from './compendium-import-session';

/** A list this long is cut in a sentence on the page. The page after an import names all of it. */
const NAMED = 5;

/** Over this many bytes a book is left out by the cheapest plan of Obsidian's own sync. */
const SYNCED = 5 * 1024 * 1024;

/** A count as a reader reads it: `1,125`. */
export const grouped = (count: number): string => count.toLocaleString('en-US');

/** `1 entry`, `319 entries`. */
export function entriesOf(count: number): string {
	return `${grouped(count)} ${count === 1 ? 'entry' : 'entries'}`;
}

/** A few names, and how many more there are. */
function fewOf(names: readonly string[]): string {
	return names.length > NAMED + 1 ? `${names.slice(0, NAMED).join(', ')} and ${names.length - NAMED} more` : series(names);
}

const labels = (rows: readonly SourceRow[]): readonly string[] => rows.map(({ label }) => label);

/** Which list of a file this is: the keys on the way to it, or what the root is called. */
export function listName(at: Steps): string {
	return at.length === 0 ? 'The whole file' : at.join(': ');
}

/** A key as the file spells it, without the wrapper every record has. */
export function keyName(place: Steps, name: Steps | null): string {
	return withoutWrapper(place, name).join(': ');
}

/* --- Before it ----------------------------------------------------------------- */

/** `22 new, 317 changed, 2 not in this file.` */
export function countsSaid({ merged: { added, changed, gone } }: ImportPlan): string {
	return `${grouped(added)} new, ${grouped(changed)} changed, ${grouped(gone.length)} not in this file.`;
}

/** Whether pressing would change anything of the entries. */
export function hasNews({ isUpdate, merged: { added, changed, gone } }: ImportPlan, remove: boolean): boolean {
	return !isUpdate || added > 0 || changed > 0 || (remove && gone.length > 0);
}

/** Whether anybody changed the book since, and what an update of it then loses. */
export function changedSaid({ changed, merged: { added } }: ImportPlan): string {
	if (!changed) return 'Nobody has changed this book since its last import.';
	const back = added > 0 ? ` ${COME_BACK}` : '';
	return `This book was changed after it was imported, in the editor or by hand in its file. Updating loses changes to names and to the fields filled below. Modifiers and other fields stay.${back}`;
}

const CHANGED = 'It was changed after it was imported.';
const COME_BACK = 'Entries deleted from the book come back if this file has them.';

/** What is asked before a book that is the user's or was changed is written over. */
export function updateQuestion({ book, changed, marked, merged: { added, changed: differ, gone } }: ImportPlan, remove: boolean): { said: string; lines: readonly string[] } {
	const count = grouped(gone.length);
	return {
		said: `Update ${book.name}? ${marked ? 'It is marked as yours.' : CHANGED}`,
		lines: [
			`${grouped(added)} new, ${grouped(differ)} changed, ${remove ? `${count} removed` : `${count} not in this file, which stay`}.`,
			...(changed
				? [
						...(marked ? [CHANGED] : []),
						'Changes to names and to the fields that are filled are lost. Modifiers and other fields stay.',
						...(added > 0 ? [COME_BACK] : []),
					]
				: ['Nobody has changed it since its last import.']),
		],
	};
}

/** What the button does that updates a book this file does not fit. */
export const anywaySaid = (name: string): string => `Update ${name} anyway`;

/** Why a file does not update a book by itself, and what each of the two buttons does then. */
export function differsSaid(name: string, { missing }: Fit & { fits: false }): string {
	const quoted = (missing ?? []).map((key) => `"${key}"`);
	const why =
		missing?.length === 0
			? `${name} no longer says how the last file imported into it was laid out.`
			: `This file is laid out differently from the last one imported into ${name}: ${
					missing === null ? 'its list is not where it was' : `it has no ${missing.length === 1 ? 'field' : 'fields'} called ${fewOf(quoted)}`
				}.`;
	return `${why} ${TEXT.importFile} makes a new book. To change ${name} instead, select ${anywaySaid(name)}.`;
}

/** How many values of the file go nowhere, since their field does not take them. Null where all fit. */
export function doNotFitSaid({ made: { unfit } }: ImportPlan): string | null {
	const count = [...unfit.values()].reduce((sum, one) => sum + one.count, 0);
	return count === 0 ? null : `${grouped(count)} ${count === 1 ? 'value does' : 'values do'} not fit.`;
}

/** Where the book will be, and where what it needs is declared. */
export function savedSaid({ file, kind, game, declares, size }: ImportPlan): string {
	const said = [`Will be saved in ${file}.`];
	if (declares !== null) {
		const { declaration: { fields, there }, inSystem } = declares;
		const one = there ? fields.length === 1 : fields.length === 0;
		const what = there
			? `${countOf(fields.length, 'new field')} of ${kind.name}`
			: fields.length === 0
				? kind.name
				: `${kind.name} and its ${countOf(fields.length, 'field')}`;
		said.push(`${what} ${one ? 'goes' : 'go'} into ${inSystem ? SYSTEM_FILE : `the same file, since ${game.name} is not marked as yours`}.`);
	}
	if (size > SYNCED) said.push(`This book will be ${Math.round(size / 1024 / 1024)} MB. Obsidian Sync's Standard plan leaves out files over 5 MB.`);
	return said.join(' ');
}

/** What of the file comes to no entry, or to one under another id. */
export function itemsSaid({ made: { nameless, repeats, numbered } }: ImportPlan, byName: string | null): readonly string[] {
	const share = byName === null ? 'a name' : byName;
	return [
		...(nameless === 0 ? [] : [nameless === 1 ? '1 item has no name and is left out.' : `${grouped(nameless)} items have no name and are left out.`]),
		...(repeats === 0 ? [] : [repeats === 1 ? '1 entry is in the file twice, and is written once.' : `${grouped(repeats)} entries repeat another word for word, and are written once.`]),
		...(numbered === 0
			? []
			: [numbered === 1 ? `1 shares ${share} with another, and is told apart by a number.` : `${grouped(numbered)} share ${share} with another, and are told apart by a number.`]),
	];
}

/** What a sentence calls the thing entries are recognized by, or null where that is their name. */
export function sharedSaid({ id, name }: Pick<Standing, 'id' | 'name'>): string | null {
	return name !== null && !samePlace(id, name) ? `the same ${keyName(id, name)}` : null;
}

/** `6 fields are left out: Url, Range`. */
export function outSaid(out: readonly SourceRow[]): string {
	return `${countOf(out.length, 'field')} ${out.length === 1 ? 'is' : 'are'} left out: ${fewOf(labels(out))}`;
}

/** Why a row is left out that nobody left out, under it and on the page after. */
export function whySaid(why: WhyOut, kind: string): string {
	return {
		empty: 'Empty in every entry',
		id: 'Only tells entries apart',
		addresses: 'Only web addresses or paths',
		same: 'The same in every entry',
		unnamed: `No field of that name in ${kind}`,
		'last-time': 'Left out last time',
	}[why];
}

/** Where a row went last time that has no such field now. */
export const goneSaid = (gone: string, kind: string): string => `It went into "${gone}" last time, which ${kind} no longer has.`;

/** All that is left out by name: together where the reason is one, and those with a reason of their own after. */
function allOutSaid(out: readonly SourceRow[], match: Standing['match'], kind: string): readonly string[] {
	const areOut = (rows: readonly SourceRow[]): string => `${series(labels(rows))} ${rows.length === 1 ? 'is' : 'are'} left out`;
	const alike = new Map<WhyOut | undefined, SourceRow[]>();
	const own: string[] = [];
	for (const row of out) {
		const placed: Placement | undefined = match.get(placeKey(row.from));
		const { why, tooFew, gone } = placed?.to === 'out' ? placed : {};
		if (tooFew !== undefined) own.push(`${areOut([row])}. ${tooFewSaid(tooFew, row.values.length)}`);
		else if (gone !== undefined) own.push(`${areOut([row])}. ${goneSaid(gone, kind)}`);
		else alike.set(why, [...(alike.get(why) ?? []), row]);
	}
	const reason = (why: WhyOut | undefined): string => {
		if (why === undefined) return '';
		const said = whySaid(why, kind);
		return why === 'last-time' ? ', as last time' : `: ${said.charAt(0).toLowerCase()}${said.slice(1)}`;
	};
	return [...[...alike].map(([why, rows]) => `${areOut(rows)}${reason(why)}.`), ...own];
}

export function freshSaid(fresh: readonly SourceRow[]): string {
	return `New in this file, and left out: ${labels(fresh).join(', ')}.`;
}

export function unfilledSaid(unfilled: Standing['unfilled']): string {
	return `Not in this file any more, so the book keeps what it has: ${unfilled.map(({ name }) => name).join(', ')}.`;
}

export function namelessSaid(lists: readonly { at: Steps }[]): string {
	return `Left out, since nothing in ${lists.length === 1 ? 'it' : 'them'} is named: ${series(lists.map(({ at }) => listName(at)))}.`;
}

/* --- After it ------------------------------------------------------------------- */

/** Which of a field's values were not written, and whose. */
function unfitSaid(label: string, { count, of, names }: Unfit): string {
	const whose = names.length < count ? `, such as in ${series(names)}` : `, in ${series(names)}`;
	return `${label}: ${grouped(count)} of ${grouped(of)} did not fit and ${count === 1 ? 'was' : 'were'} left out${whose}.`;
}

/** Why a row that is called like a field was not put in it. */
export function tooFewSaid({ field, fit }: { field: string; fit: number }, of: number): string {
	return `Not matched to ${field}: only ${grouped(fit)} of ${grouped(of)} values fit it.`;
}

/** What to delete to take a new book back, since the plugin deletes no file. */
function takeBackSaid({ plan: { file }, folder, made }: Finished, compendiums: string): string {
	if (made === null) return `To take this back, delete ${file} in the folder ${folder}.`;
	return made.there
		? `To take this back, delete ${SYSTEM_FILE} and ${file} in the folder ${folder}. The folder was there before.`
		: `To take this back, delete the folder ${folder} in ${compendiums}. That deletes everything in it, so check it first if you have added anything.`;
}

export interface FinishedWords {
	title: string;
	/** What was written, and what was not. */
	what: readonly string[];
	/** What to do from here. */
	next: readonly string[];
}

/** All the page after an import says. `compendiums` is the folder the games are in. */
export function finishedSaid(finished: Finished, compendiums: string): FinishedWords {
	const { plan, folder, standing, updates, removed } = finished;
	const { book, file, made, merged, game, isUpdate, ownGame, marked, kind } = plan;
	const { out, fresh, unfilled, rows, match } = standing;
	const gone = merged.gone.length;
	const goneSaid = gone === 0 ? '' : removed ? ` ${entriesOf(gone)} ${gone === 1 ? 'was' : 'were'} removed.` : ` ${entriesOf(gone)} not in the file ${gone === 1 ? 'was' : 'were'} kept.`;
	return {
		title: isUpdate ? `Updated ${book.name}` : `Imported ${entriesOf(made.entries.length)}`,
		what: [
			isUpdate
				? `${grouped(merged.added)} new and ${grouped(merged.changed)} changed, in ${file} in the folder ${folder}.${goneSaid}`
				: `${book.name} is in ${file} in the folder ${folder}.`,
			...(updates === null ? [] : [`It is a newer version of ${updates.name}.`]),
			...itemsSaid(plan, sharedSaid(standing)),
			...rows.flatMap((row) => {
				const unfit = made.unfit.get(placeKey(row.from));
				return unfit === undefined ? [] : [unfitSaid(row.label, unfit)];
			}),
			...(fresh.length === 0 ? [] : [freshSaid(fresh)]),
			...allOutSaid(out.filter((row) => !fresh.includes(row)), match, kind.name),
			...(unfilled.length === 0 ? [] : [unfilledSaid(unfilled)]),
		],
		next: [
			...(marked ? [] : [`To change one, open it and select ${TEXT.makeMyVersion}.`]),
			`To pick them on a sheet, choose ${game.name} under Compendium in the layout editor.`,
			...(ownGame ? [`${book.name} uses kinds and fields kept in ${SYSTEM_FILE}. Anyone you send it to needs that file too.`] : []),
			...(isUpdate ? [] : [takeBackSaid(finished, compendiums)]),
		],
	};
}
