/*
 * A Record set or Stat block field renamed inside one note's section: its key
 * line in every record, and its name in the modifiers those records hold
 * (`docs/features/field-change-conditions.md`, 4 and 6).
 *
 * **An Undo is this same rename with its names swapped**, plus a memory of what
 * already held the new name before. Nothing else tells the two apart, so what the
 * rename would find, its Undo finds, a switch pressed since included.
 *
 * Pure, and it changes the characters of the name alone: every other byte of the
 * section, a cell's odd spacing included, comes back as it was.
 */

import { fencedEntryAt, renameFencedEntry } from '../parse/fenced';
import { listSpans } from '../parse/list-value';
import { joinRecords, RecordBlock, splitRecords } from '../parse/records';
import { FieldNames, renameInModifier } from './field-reads';
import { readableName } from './rename-names';

export interface FieldRename extends FieldNames {
	/** The keys of the list's modifier fields, as the notes hold them before this runs. */
	cells: readonly string[];
	/**
	 * What a modifier reading the old name is owed. `stuck`: the new name is one no
	 * formula can read, so it stays and is counted. `leave`: it is not this field it
	 * reads, or no name to give it, so it is not looked at.
	 */
	modifiers: 'rewrite' | 'stuck' | 'leave';
	/** Whether something on the sheet besides this field answers to the new name. */
	answered: boolean;
	/** Whether something on the sheet besides this field answers to the old name. */
	answeredBefore: boolean;
}

/** One modifier cell that held the new name before the rename. */
interface RememberedCell {
	key: string;
	/** The cell as the rename left it. */
	left: string;
	/** The modifiers in it that are not the rename's: their place, and their exact text. */
	kept: readonly { at: number; text: string }[];
	/** The text of each modifier the rename wrote there. */
	wrote: readonly string[];
}

/** One record that held the new name before the rename. */
interface RememberedRecord {
	name: string;
	/** Its place among the records of that name. */
	nth: number;
	/** Whether it held the key, so all of it is from before. */
	held: boolean;
	cells: readonly RememberedCell[];
}

/** What of one note's list held the new name before the rename. */
export interface ListMemory {
	/** How many records of each name the list had. */
	counts: ReadonlyMap<string, number>;
	records: readonly RememberedRecord[];
}

/** What to leave alone on the way back: what a list held, or all of it where it could not be read then. */
export type Remembered = ListMemory | 'unknown' | null;

export interface FieldRenamed {
	body: string;
	changed: boolean;
	/** Modifiers whose name was changed. */
	rewritten: number;
	/** Whether a record held both keys, so its line stayed. */
	collided: boolean;
	/** Modifiers left on the old name because their record already held the new key. */
	kept: number;
	/** The record of each modifier that already reads the new name, left as it is. */
	named: readonly string[];
	/** Modifiers that mention the old name and cannot be read. */
	unread: number;
	/** Modifiers on a name nothing can rename them to, by where they read it. */
	stuck: { condition: number; amount: number };
	/** On the way back, lines and modifiers that may be from before the rename. */
	doubtful: number;
	/** On the way back, records left because they hold the old key again. */
	blocked: number;
	/** What held the new name before this ran, or null where nothing did. */
	memory: ListMemory | null;
}

/** The rename that takes `rename` back. */
export function reversed(rename: FieldRename): FieldRename {
	const { from, to, others, cells } = rename;
	return {
		...rename,
		from: to,
		to: from,
		others: { from: others.to, to: others.from },
		cells: cells.map((key) => (key === from ? to : key)),
		// A modifier the rename could not move has nothing to come back from, and one
		// cannot be given a name no formula reads.
		modifiers: rename.modifiers === 'rewrite' && readableName(from) ? 'rewrite' : 'leave',
		answered: rename.answeredBefore,
		answeredBefore: rename.answered,
	};
}

/** What a found record owes its place in the memory. */
type Standing =
	| { kind: 'free' }
	| { kind: 'held' }
	| { kind: 'doubtful' }
	| { kind: 'partly'; cells: readonly RememberedCell[] };

const FREE: Standing = { kind: 'free' };

/** Count each value of a list. */
function tally(names: readonly string[]): Map<string, number> {
	const counts = new Map<string, number>();
	for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
	return counts;
}

/**
 * Where each record of a list stands against what was remembered of it.
 *
 * **Found by its name and its place among records of that name**, while there are
 * as many as there were. A record nothing was remembered of is new or was the
 * rename's own, unless one that was remembered is missing: then a record of a new
 * name may be that one, renamed.
 */
function standings(names: readonly string[], remembered: Remembered | undefined): Standing[] {
	if (remembered === undefined || remembered === null) return names.map(() => FREE);
	if (remembered === 'unknown') return names.map(() => ({ kind: 'doubtful' }));
	const { counts: had, records } = remembered;
	const has = tally(names);
	const now = (name: string): number => has.get(name) ?? 0;
	const before = (name: string): number => had.get(name) ?? 0;
	const missing = records.some(({ name }) => now(name) < before(name));
	const seen = new Map<string, number>();
	return names.map((name): Standing => {
		const nth = seen.get(name) ?? 0;
		seen.set(name, nth + 1);
		const ofName = records.filter((record) => record.name === name);
		if (ofName.length > 0 && now(name) !== before(name)) return { kind: 'doubtful' };
		if (missing && now(name) > before(name)) return { kind: 'doubtful' };
		const found = ofName.find((record) => record.nth === nth);
		if (found === undefined) return FREE;
		return found.held ? { kind: 'held' } : { kind: 'partly', cells: found.cells };
	});
}

/** What a modifier in a remembered cell is: from before, the rename's, or impossible to tell. */
function partStanding(
	cell: RememberedCell | undefined,
	value: string,
	parts: readonly { text: string }[],
	at: number,
): 'ours' | 'before' | 'doubtful' {
	if (cell === undefined) return 'ours';
	const text = parts[at]?.text ?? '';
	if (value.trim() === cell.left.trim()) {
		return cell.kept.some((kept) => kept.at === at) ? 'before' : 'ours';
	}
	const before = cell.kept.some((kept) => kept.text === text);
	const wrote = cell.wrote.includes(text);
	if (before) return wrote ? 'doubtful' : 'before';
	if (wrote) return 'ours';
	return cell.kept.every((kept) => parts.some((part) => part.text === kept.text)) ? 'ours' : 'doubtful';
}

/**
 * Run one field rename over one section's body. `remembered` makes it an Undo:
 * null where the note held nothing of the new name, and absent for a rename.
 */
export function renameField(body: string, rename: FieldRename, remembered?: Remembered): FieldRenamed {
	const undo = remembered !== undefined;
	const split = splitRecords(body);
	const names = split.records.map(({ name }) => name);
	const standing = standings(names, remembered);
	const memory: RememberedRecord[] = [];
	const seen = new Map<string, number>();
	const said = { rewritten: 0, collided: false, kept: 0, unread: 0, doubtful: 0, blocked: 0 };
	const stuck = { condition: 0, amount: 0 };
	const named: string[] = [];
	const looks = rename.modifiers !== 'leave';

	/** Each modifier of one record, with its cell. */
	const modifiersOf = (head: string) =>
		(looks ? rename.cells : []).flatMap((key) => {
			const entry = fencedEntryAt(head, key);
			if (entry === null) return [];
			const parts = listSpans(entry.value);
			const verdicts = parts.map(({ text }) => renameInModifier(text, rename));
			return [{ key, entry, parts, verdicts }];
		});
	const readsOld = (head: string): number =>
		modifiersOf(head).reduce(
			(sum, { verdicts }) => sum + verdicts.filter(({ kind }) => kind === 'old' || kind === 'both').length,
			0,
		);

	const one = (record: RecordBlock, at: number): RecordBlock => {
		const { name, head } = record;
		const nth = seen.get(name) ?? 0;
		seen.set(name, nth + 1);
		const where = standing[at] ?? FREE;
		if (where.kind === 'held') return record;
		const line = fencedEntryAt(head, rename.from) !== null;
		if (where.kind === 'doubtful') {
			said.doubtful += (line ? 1 : 0) + readsOld(head);
			return record;
		}
		if (fencedEntryAt(head, rename.to) !== null) {
			memory.push({ name, nth, held: true, cells: [] });
			if (undo) {
				if (line || readsOld(head) > 0) said.blocked += 1;
				return record;
			}
			if (line) said.collided = true;
			for (const { verdicts } of modifiersOf(head)) {
				for (const verdict of verdicts) {
					if (verdict.kind === 'unread' && verdict.mentions.from) said.unread += 1;
					if (verdict.kind !== 'old' && verdict.kind !== 'both') continue;
					if (rename.modifiers === 'rewrite') said.kept += 1;
					else if (verdict.kind === 'both' || verdict.condition) stuck.condition += 1;
					else stuck.amount += 1;
				}
			}
			return record;
		}

		let next = head;
		const cells: RememberedCell[] = [];
		for (const { key, entry, parts, verdicts } of modifiersOf(head)) {
			const held = where.kind === 'partly' ? where.cells.find((cell) => cell.key === key) : undefined;
			const kept: { at: number; text: string }[] = [];
			const wrote: string[] = [];
			let value = entry.value;
			let moved = 0;
			parts.forEach((part, index) => {
				const verdict = verdicts[index] ?? { kind: 'none' };
				const from = partStanding(held, entry.value, parts, index);
				const keep = (): void => void kept.push({ at: index, text: part.text });
				if (from === 'before') return keep();
				if (from === 'doubtful') {
					if (verdict.kind === 'old' || verdict.kind === 'both') said.doubtful += 1;
					return keep();
				}
				if (verdict.kind === 'unread') {
					if (verdict.mentions.from) said.unread += 1;
					if (verdict.mentions.to) keep();
				} else if (verdict.kind === 'both') {
					keep();
					named.push(name);
				} else if (verdict.kind === 'new') {
					keep();
					if (rename.answered) named.push(name);
				} else if (verdict.kind === 'old') {
					if (rename.modifiers === 'stuck') stuck[verdict.condition ? 'condition' : 'amount'] += 1;
					else if (verdict.text === null) {
						said.unread += 1;
						keep();
					} else {
						const start = part.start + moved;
						value = value.slice(0, start) + verdict.text + value.slice(start + part.text.length);
						moved += verdict.text.length - part.text.length;
						wrote.push(verdict.text);
						said.rewritten += 1;
					}
				}
			});
			if (kept.length > 0) {
				cells.push({ key: key === rename.from ? rename.to : key, left: value, kept, wrote });
			}
			if (value === entry.value) continue;
			// Located again: an earlier cell of this record may have moved it.
			const start = fencedEntryAt(next, key)?.start ?? entry.start;
			next = next.slice(0, start) + value + next.slice(start + entry.value.length);
		}
		if (cells.length > 0) memory.push({ name, nth, held: false, cells });
		const renamed = renameFencedEntry(next, rename.from, rename.to);
		if (renamed.kind === 'renamed') next = renamed.body;
		return next === head ? record : { ...record, head: next };
	};

	const records = split.records.map(one);
	const after = joinRecords({ preamble: split.preamble, records });
	return {
		body: after,
		changed: after !== body,
		...said,
		named,
		stuck,
		memory: memory.length === 0 ? null : { counts: tally(names), records: memory },
	};
}
