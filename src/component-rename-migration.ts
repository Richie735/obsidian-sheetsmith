/*
 * Vault-wide migration for a component rename
 * (`docs/features/component-rename-migration.md`).
 *
 * Renaming a component's `label`, or a declared entry key, in the layout
 * editor finds every character note pointing at this layout and rewrites the
 * matching section heading or fenced `key: value` line in place — byte for
 * byte otherwise — so existing characters keep reading correctly the moment
 * the author renames something, instead of going quiet under a heading or a
 * key the layout no longer looks for.
 *
 * A sibling to `layouts.ts` rather than a member of `parse/`, `components/`
 * or `formula/`: it reaches `app.vault` and `app.metadataCache`, which
 * Constraint 5 keeps out of `parse/`, and it is layout-scoped machinery
 * rather than one component's own contract. The rewrite itself is two pure
 * functions in `parse/` — `renameSectionLabel` and `renameFencedEntry` — so
 * what is left here is one job: carry one rename across every note that
 * names this layout.
 *
 * **Split once, on the scan, and not on the sentence** (`docs/PATTERNS.md`
 * §1). This held a scan, a write and a sentence as one decision seen at three
 * moments — which notes a rename reaches, what each one's own text becomes, and
 * what the author is told happened. The scan got a second caller: a *layout
 * file* renamed in the file explorer counts the notes still naming its old name
 * (`docs/features/visible-layout-files.md`), and "which notes name this layout"
 * is a predicate, which §1 extracts on its second consumer. So it lives in
 * `layout-notes.ts` and both import it. `migrationMessage` stays: it is still a
 * pure function with one consumer, and the layout rename's sentence is a
 * different sentence about a different event.
 */

import { App, Notice, TFile } from 'obsidian';
import { FieldRename, FieldRenamed, renameField, Remembered, reversed } from './formula/field-rename';
import { fieldRenameSentences, fieldUndoMessage, LayoutPlaces, NO_PLACES } from './field-rename-notice';
import { layoutCandidates } from './layout-notes';
import { AdoptionSubject, adoptionReport } from './section-adoption';
import { EntryAddress } from './types';
import {
	getSection,
	parseCharacter,
	renameSectionLabel,
	serialiseCharacter,
	setSectionBody,
} from './parse/character';
import { renameFencedEntry } from './parse/fenced';
import { joinRecords, splitRecords } from './parse/records';
import { unreadableClause } from './parse/spelled';
import { renameZoneHeading } from './parse/zones';

/**
 * What one field's commit in the layout editor hands this module: a label
 * pair, or a section-plus-key pair.
 *
 * `'key'` names the section by `label` — unchanged by a key rename — because
 * a fenced entry has to be found inside a section before it can be renamed,
 * and the section itself is not what moved. `perRecord` is not decided here
 * or by the editor: it is `EntryAddress.fence` as the owning component
 * declared it, translated once by `keyRename` above — `'record'` for a
 * section holding one fence per `### ` record, `'section'` for one holding a
 * single fence. Record set is the only component declaring the first today,
 * and nothing outside it says so. See the feature doc's Model question for
 * the boundary this union is drawn to: Table's and Roster's own `columns`,
 * Roster's `rows[].key` and every component's `id` never produce one.
 */
export type RenameIntent =
	| { kind: 'label'; from: string; to: string }
	| {
			kind: 'key';
			label: string;
			from: string;
			to: string;
			perRecord: boolean;
			/** The id of the list the key is a field of, where it is one of a record's. */
			list?: string;
			/** What a Record set or Stat block field carries beside its key line. */
			field?: FieldCarry;
	  }
	/*
	 * A Stat block zone's heading: one `#### ` line inside every `### ` record
	 * of the section `label` names (`docs/features/stat-block-zones.md`). Its
	 * own kind rather than a third `perRecord` shape, because what moves is a
	 * heading line rather than a fenced entry, and `parse/zones.ts` is the one
	 * reader that knows which lines are zone headings.
	 */
	| { kind: 'heading'; label: string; from: string; to: string };

/**
 * What a field's rename carries into the modifiers that read it
 * (`docs/features/field-change-conditions.md`, 4 and 6). Worked out once from the
 * layout (`editor/field-carry.ts`), so nothing here learns a component.
 */
export interface FieldCarry {
	rename: FieldRename;
	/** What the same layout write did to the places in the layout that name it. */
	places: LayoutPlaces;
	/** Present on an Undo, which is this rename in reverse: what held the name first. */
	undo?: FieldMemory;
	/** The modifiers left on the old name are said already, by the question's own text. */
	stuckSaid?: boolean;
}

/** A rename of a record's field, with what it carries into the modifiers. */
export type FieldIntent = Extract<RenameIntent, { kind: 'key' }> & { field: FieldCarry };

/** Whether a rename is a record's field's, so it reaches modifiers and its undo the notes. */
export function isFieldIntent(rename: RenameIntent | undefined): rename is FieldIntent {
	return rename?.kind === 'key' && rename.field !== undefined;
}

/**
 * What held the new name before a field was renamed, and which notes the rename
 * changed.
 *
 * **By file and not by path**, so a note moved since is followed. A note missing
 * from `held` held nothing: one created since, or moved onto the layout since.
 */
export interface FieldMemory {
	held: ReadonlyMap<TFile, Remembered>;
	changed: ReadonlySet<TFile>;
}

/**
 * What takes a field's rename back: the rename in reverse, on the notes as they are
 * now but for what it remembered. The pane's Undo and the JSON view's way back both
 * run this.
 */
export function takenBack({ rename }: FieldCarry, memory: FieldMemory): FieldCarry {
	return { rename: reversed(rename), places: NO_PLACES, undo: memory };
}

/** What a field rename did beside its key lines, over every note. */
export interface FieldTally {
	/** Notes any byte of which changed, the key line's and a modifier's alike. */
	notes: number;
	rewritten: number;
	kept: number;
	unread: number;
	stuck: { condition: number; amount: number };
	doubtful: number;
	blocked: number;
	/** Notes this rename's first run changed that no longer hold the list's section. */
	gone: number;
	/** Each modifier left because it reads the new name already, in vault-path order. */
	named: { record: string; note: string }[];
	memory: FieldMemory;
}

/**
 * The intent a zone heading's commit carries, or `undefined` where there is
 * nothing to migrate: a field that addresses no heading, or an end with no
 * heading at all. `keyRename`'s sibling, so the editor never decides on its own
 * what a heading address means.
 */
export function headingRename(
	address: 'record' | undefined,
	label: string,
	from: string,
	to: string,
): RenameIntent | undefined {
	if (address === undefined) return undefined;
	if (from.trim() === '' || to.trim() === '' || from === to) return undefined;
	return { kind: 'heading', label, from: from.trim(), to: to.trim() };
}

/**
 * The intent a key field's commit carries, or `undefined` where there is
 * nothing to migrate: a field that addresses no entry, a name that did not
 * change, or an end with no name at all — a list field's blank primary column,
 * which is refused rather than defaulted, so it addresses nothing either way.
 *
 * The one place an `EntryAddress` becomes an intent, so the two editor
 * modules that commit a key cannot disagree about what a fence shape means.
 * **`perRecord` is read off the component's own declaration** rather than
 * decided here: the editor does not know, and must not learn, that Record set
 * is the component whose section holds one fence per record.
 */
export function keyRename(
	address: EntryAddress | undefined,
	label: string,
	from: string,
	to: string,
	/** The component's id, which a record's field is carried into its modifiers by. */
	list?: string,
): RenameIntent | undefined {
	if (address === undefined) return undefined;
	if (from === '' || to === '' || from === to) return undefined;
	return {
		kind: 'key',
		label,
		from,
		to,
		perRecord: address.fence === 'record',
		...(address.fence === 'record' && list !== undefined ? { list } : {}),
	};
}

/**
 * What the scan did, across every note it found for this layout.
 *
 * Five counts rather than two, because four of them are outcomes the author
 * has to be told about and only the first is a success. A summary that carried
 * the renames alone reported an all-clear over a refused record and over a
 * note that could not be read at all, which is the one thing this feature's
 * own reporting exists to prevent: it rewrites files nowhere in view.
 */
export interface MigrationSummary {
	/** Notes rewritten. */
	renamed: number;
	/** Notes left byte-identical because the target name was already taken. */
	collided: number;
	/**
	 * Notes rewritten in part: at least one of a Record set's records was
	 * renamed while another already held the target key and kept the old one.
	 * Counted *alongside* `renamed`, which such a note is also one of.
	 */
	partlyKept: number;
	/**
	 * Notes the scan could not read or parse, left untouched and unrenamed.
	 * A hand-edited note is exactly the population likely to be in this state,
	 * and its data stays under the old name with nothing else to say so.
	 */
	unreadable: number;
	/** Notes the vault would not write, which hold what they held. */
	unsaved: number;
	/** Present for a field's rename, which reaches the modifiers too. */
	field?: FieldTally;
}

/**
 * One note's outcome for this intent: nothing to touch, a refused collision,
 * or new text.
 *
 * `kept` rides along with the new text because a Record set note can be both
 * rewritten and part refused, and the refusal is invisible in the text — the
 * record that kept the old key looks exactly like a record the rename never
 * reached.
 */
type NoteOutcome = (
	| { outcome: 'unaffected' }
	| { outcome: 'collision' }
	| { outcome: 'renamed'; text: string; kept: boolean }
) & {
	/** What a field's rename did in this note, whatever the verdict. */
	field?: FieldRenamed;
	/** True where the note is on the layout and holds no section for the component. */
	sectionless?: true;
};

/**
 * A field rename that carries nothing but its key line: a caller with no layout
 * to work the rest out from.
 */
function keyLineOnly({ from, to }: { from: string; to: string }): FieldRename {
	return {
		from,
		to,
		list: '',
		cells: [],
		others: { from: [], to: [] },
		modifiers: 'leave',
		answered: false,
		answeredBefore: false,
	};
}

/**
 * Apply one rename intent to one note's current source, composing the two
 * `parse/` primitives with `serialiseCharacter` exactly as every other write
 * in this codebase does — so a note this touches round-trips through the same
 * machinery an ordinary sheet edit does.
 *
 * A pure function of `source`, on purpose: it is the callback
 * `app.vault.process` is handed for the note this decides to touch, and
 * `process` may retry it against text that changed underneath — so nothing
 * outside this call may decide what it returns.
 *
 * **The note's own layout line is the authority**, not the candidate filter
 * that got it here: `layoutCandidates` admits a frontmatter value YAML coerced past
 * recognition, and this is what settles it. Checked on every call, so the
 * write's own re-decision honours it too — a note repointed at another layout
 * between the read and the write is left alone rather than migrated on the
 * strength of what it used to say.
 *
 * **One direction only, and deliberately.** This can refuse a note the filter
 * admitted; it cannot admit one the filter refused. So a cache still holding
 * a note's *old* layout name — the real cache lags a write, which
 * `characters.ts`'s own header cites — keeps that note out of the scan
 * entirely, and a rename made in the seconds after a note was repointed does
 * not reach it. That is the posture every `metadataCache` reader in `src/`
 * already has and not this feature's to change; the note reads as an ordinary
 * unmapped section until the next rename, per SPEC §10.
 */
function applyIntent(
	source: string,
	intent: RenameIntent,
	layoutName: string,
	file: TFile,
): NoteOutcome {
	const note = parseCharacter(source);
	if (note.layoutName !== layoutName) return { outcome: 'unaffected' };

	if (intent.kind === 'label') {
		const result = renameSectionLabel(note, intent.from, intent.to);
		if (result.kind === 'absent') return { outcome: 'unaffected' };
		if (result.kind === 'collision') return { outcome: 'collision' };
		return {
			outcome: 'renamed',
			text: serialiseCharacter(result.note),
			kept: false,
		};
	}

	const section = getSection(note, intent.label);
	if (section === undefined) return { outcome: 'unaffected', sectionless: true };

	if (intent.kind === 'heading') {
		/*
		 * Every record's zone headings renamed on their own, on the per-record
		 * key rename's rule below: a record already holding the new heading —
		 * a drift block included — keeps the old one rather than merging, and
		 * the note still counts as renamed where another record moved.
		 */
		const split = splitRecords(section.body);
		let moved = false;
		let refused = false;
		const records = split.records.map((record) => {
			const result = renameZoneHeading(record.rest, intent.from, intent.to);
			if (result.kind === 'absent') return record;
			if (result.kind === 'collision') {
				refused = true;
				return record;
			}
			moved = true;
			return { ...record, rest: result.rest };
		});
		if (!moved) return refused ? { outcome: 'collision' } : { outcome: 'unaffected' };
		const body = joinRecords({ preamble: split.preamble, records });
		return {
			outcome: 'renamed',
			text: serialiseCharacter(setSectionBody(note, intent.label, body)),
			kept: refused,
		};
	}

	if (!intent.perRecord) {
		const result = renameFencedEntry(section.body, intent.from, intent.to);
		if (result.kind === 'absent') return { outcome: 'unaffected' };
		if (result.kind === 'collision') return { outcome: 'collision' };
		return {
			outcome: 'renamed',
			text: serialiseCharacter(
				setSectionBody(note, intent.label, result.body),
			),
			kept: false,
		};
	}

	/*
	 * A Record set's or Stat block's field: one fence per `### ` record, each
	 * renamed on its own, and the modifiers those records hold with it
	 * (`formula/field-rename.ts`).
	 *
	 * **A record that already holds the new key is left alone rather than merged,
	 * and the note is still counted "renamed" where anything else in it changed.**
	 * Refusing the whole note over one record would leave every other record's data
	 * under a key the layout no longer looks for. "Collision" as this note's own
	 * verdict is reserved for the case nothing in it could be renamed at all.
	 *
	 * **The refusal is still reported**, through `kept`, rather than being
	 * swallowed by the aggregate verdict: no other signal would tell the author
	 * that a record kept the old key.
	 */
	const { field: carry } = intent;
	const remembered = carry?.undo === undefined ? undefined : (carry.undo.held.get(file) ?? null);
	const field = renameField(section.body, carry?.rename ?? keyLineOnly(intent), remembered);
	if (!field.changed) return { outcome: field.collided ? 'collision' : 'unaffected', field };
	return {
		outcome: 'renamed',
		text: serialiseCharacter(setSectionBody(note, intent.label, field.body)),
		kept: field.collided,
		field,
	};
}

/**
 * Migrate every character note this layout reaches, and say what happened.
 *
 * **A note not going to change is never handed to `app.vault.process` at
 * all.** The decision is made first against a plain `read`, and only a note
 * whose outcome is `'renamed'` is written — through `process`, whose callback
 * re-applies the same pure decision against whatever the file currently
 * holds, so a write racing this scan is composed with rather than
 * overwritten. A note the initial read cannot parse is left untouched and
 * counted as `unreadable`, which the `Notice` then reports: this scan's job
 * is to migrate data, not to repair a note that is already broken on its own
 * terms — but a note it could not migrate is exactly what the author has to
 * be told about, since its data stays under the old name.
 *
 * **A write the vault refuses is that note's alone.** It is counted and the scan
 * goes on: stopping there would leave the characters split between two names with
 * nothing said, and the layout is on the new one already.
 */
export async function migrateComponentRename(
	app: App,
	layoutName: string,
	intent: RenameIntent,
): Promise<MigrationSummary> {
	let renamed = 0;
	let collided = 0;
	let partlyKept = 0;
	let unreadable = 0;
	let unsaved = 0;
	const field = intent.kind === 'key' && intent.field !== undefined ? new Tally(intent.field.undo) : null;

	for (const { file, certain } of layoutCandidates(app, layoutName)) {
		let source: string;
		try {
			source = await app.vault.read(file);
		} catch {
			field?.unknown(file);
			if (certain) unreadable += 1;
			continue;
		}
		let decision: NoteOutcome;
		try {
			decision = applyIntent(source, intent, layoutName, file);
		} catch {
			field?.unknown(file);
			// Only a note whose frontmatter named this layout exactly: one
			// admitted as undecidable may be nobody's, and an empty
			// `sheet-layout:` is both undecidable and unparseable.
			if (certain) unreadable += 1;
			continue;
		}
		if (decision.outcome !== 'renamed') {
			field?.add(file, decision);
			if (decision.outcome === 'collision') collided += 1;
			continue;
		}
		/*
		 * **What the write did is what gets counted**, not what the read above
		 * predicted. `process` re-applies the decision against whatever the
		 * file currently holds, so a note that became a collision between the
		 * two — another writer adding the target name — is reported as one
		 * rather than as a rename that did not happen.
		 *
		 * `written` is a report channel and not a decision carried across
		 * calls: every invocation of the callback overwrites it from its own
		 * `current` before returning, so a retry reports the attempt that
		 * actually produced the text, which is the caveat
		 * `appendModifierDefinition` names.
		 */
		const attempts: (NoteOutcome | { outcome: 'unreadable' })[] = [];
		try {
			await app.vault.process(file, (current) => {
				try {
					const applied = applyIntent(current, intent, layoutName, file);
					attempts.push(applied);
					return applied.outcome === 'renamed' ? applied.text : current;
				} catch {
					attempts.push({ outcome: 'unreadable' });
					return current;
				}
			});
		} catch {
			field?.unknown(file);
			unsaved += 1;
			continue;
		}
		// The last attempt is the one whose text the file now holds. An empty
		// list is a `process` that never called its callback, which nothing
		// does, and counting it as unread rather than as renamed keeps the
		// count a fact about the write.
		const written = attempts[attempts.length - 1] ?? {
			outcome: 'unreadable' as const,
		};
		if (written.outcome === 'unreadable') field?.unknown(file);
		else field?.add(file, written);
		if (written.outcome === 'renamed') {
			renamed += 1;
			if (written.kept) partlyKept += 1;
		} else if (written.outcome === 'collision') {
			collided += 1;
		} else if (written.outcome === 'unreadable') {
			unreadable += 1;
		}
	}

	return {
		renamed,
		collided,
		partlyKept,
		unreadable,
		unsaved,
		...(field === null ? {} : { field: field.done() }),
	};
}

/** Adds each note's `FieldRenamed` into one `FieldTally`, and gathers the memory. */
class Tally {
	private readonly held = new Map<TFile, Remembered>();
	private readonly changed = new Set<TFile>();
	private readonly named: { record: string; file: TFile }[] = [];
	private readonly sum = { notes: 0, rewritten: 0, kept: 0, unread: 0, doubtful: 0, blocked: 0, gone: 0 };
	private readonly stuck = { condition: 0, amount: 0 };

	constructor(private readonly undo: FieldMemory | undefined) {}

	/** A note nothing could be read of or written to now, so a later Undo is in doubt about all of it. */
	unknown(file: TFile): void {
		this.held.set(file, 'unknown');
	}

	add(file: TFile, outcome: NoteOutcome): void {
		if (outcome.sectionless === true && this.undo?.changed.has(file) === true) this.sum.gone += 1;
		const { field } = outcome;
		if (field === undefined) return;
		if (field.changed) {
			this.sum.notes += 1;
			this.changed.add(file);
		}
		if (field.memory !== null) this.held.set(file, field.memory);
		for (const key of ['rewritten', 'kept', 'unread', 'doubtful', 'blocked'] as const) {
			this.sum[key] += field[key];
		}
		this.stuck.condition += field.stuck.condition;
		this.stuck.amount += field.stuck.amount;
		for (const record of field.named) this.named.push({ record, file });
	}

	done(): FieldTally {
		return {
			...this.sum,
			stuck: this.stuck,
			// Stable, so one note's records keep their own order.
			named: this.named
				.sort((a, b) => (a.file.path < b.file.path ? -1 : a.file.path > b.file.path ? 1 : 0))
				.map(({ record, file }) => ({ record, note: file.basename })),
			memory: { held: this.held, changed: this.changed },
		};
	}
}

/**
 * What a migration did, in the words the `Notice` shows — or null where
 * nothing happened, which is the ordinary case while a layout is still being
 * drafted, before any character exists.
 *
 * A pure function of the summary, so it is tested without an `App`. One head
 * clause and up to two more, joined by semicolons: every clause but the head
 * is an outcome that only appears when its count is not zero, so the ordinary
 * clean rename is still the one sentence the feature doc names verbatim.
 *
 * **The article belongs to the noun, never to the author's key.** "a section"
 * and "an entry" are the only two nouns this sentence has, and both are fixed
 * words; choosing "a"/"an" off the *key's* first letter instead got it wrong
 * in both directions — "an Uses" for a Record set counter, "a hour" for a
 * timekeeping key — which no amount of care in the caller could have fixed.
 */
export function migrationMessage(
	intent: RenameIntent,
	summary: MigrationSummary,
): string | null {
	const { renamed, collided, partlyKept, unreadable, unsaved } = summary;
	const { from, to } = intent;
	const carry = intent.kind === 'key' ? intent.field : undefined;
	if (carry?.undo !== undefined && summary.field !== undefined) {
		return fieldUndoMessage(intent, summary.field, { unreadable, unsaved }, intent.kind === 'key' ? intent.label : '');
	}
	const after = [
		...(unsaved > 0 ? [`${unreadableClause(unsaved, 'saved')}.`] : []),
		...(carry === undefined || summary.field === undefined
			? []
			: fieldRenameSentences(
					carry.rename,
					carry.stuckSaid === true
						? { ...summary.field, stuck: { condition: 0, amount: 0 } }
						: summary.field,
					carry.places,
				)),
	];
	if (renamed === 0 && collided === 0 && unreadable === 0) {
		return after.length === 0 ? null : [`Renamed "${from}" to "${to}".`, ...after].join(' ');
	}
	/** The layout was renamed whatever the notes held, where one of its places was, or stopped for it. */
	const inLayout = (carry?.places.rewritten ?? 0) > 0 || (carry?.places.stuck.length ?? 0) > 0;
	const nothing = inLayout ? `Renamed "${from}" to "${to}" in this layout only` : 'Nothing was renamed';

	const target =
		intent.kind === 'label' ? 'a section' : intent.kind === 'heading' ? 'a heading' : 'an entry';
	const notes = (count: number): string =>
		`${count} character ${count === 1 ? 'note' : 'notes'}`;

	const parts: string[] = [];
	if (renamed > 0) {
		parts.push(`Renamed "${from}" to "${to}" in ${notes(renamed)}`);
		if (collided > 0) {
			// Agreement across the whole clause, not only its verb: the
			// subject is a count, so "it already has" and "they already have"
			// are one choice rather than two.
			//
			// **And it ends on the route**, which is UI.md §10's rule that
			// error text names the fix. Inside the clause rather than as a
			// peer of it, so a Record set rename that both collides on one
			// note and part-keeps another does not strand "move those by
			// hand" between two unrelated counts.
			parts.push(
				`${collided} left as "${from}" because ${
					collided === 1 ? 'it already has' : 'they already have'
				} ${target} called "${to}", so move ${
					collided === 1 ? 'it' : 'those'
				} by hand`,
			);
		}
	} else if (collided > 0) {
		// Stated once. The sentence this replaced said the same thing twice —
		// "was not renamed to X", then "left as Y" — and opened on a quoted
		// string where its two siblings open on a verb. It carries the same
		// route as the clause above, in the shape its own sentence wants.
		parts.push(
			`${nothing}: ${notes(collided)} ${
				collided === 1 ? 'already has' : 'already have'
			} ${target} called "${to}", so ${
				collided === 1 ? 'it keeps' : 'each keeps'
			} "${from}" and needs moving by hand`,
		);
	} else {
		parts.push(nothing);
	}
	if (partlyKept > 0) {
		parts.push(
			`${partlyKept} ${
				partlyKept === 1 ? 'note has' : 'notes have'
			} a record still under "${from}"`,
		);
	}
	if (unreadable > 0) parts.push(unreadableClause(unreadable));
	return [`${parts.join('; ')}.`, ...after].join(' ');
}

/** The open sheets, as the bracket around a migration needs them. */
export interface OpenSheetsBracket {
	/** Every open sheet writes what it holds, before notes are rewritten. */
	flushSheets(): Promise<void>;
	/** Every open sheet re-reads its file, after notes were rewritten. */
	reloadSheets(): Promise<void>;
	/** Redraw every open sheet from what it holds, where nothing was rewritten. */
	refreshSheets(): void;
}

/** What one layout write carries into character notes. */
export interface RenameCarry {
	/** Every rename, in an order that migrates. */
	intents: readonly RenameIntent[];
	/** Labels a component now holds that none did before, for the adoption report. */
	arrivals: readonly string[];
	/** Who shows a kept section, in the adoption's words. */
	subject: AdoptionSubject;
	/**
	 * Sentences the caller says about the same write, after the migration so
	 * they count notes under the labels those now hold: a level list's reorder.
	 */
	after?: () => Promise<readonly string[]>;
	/** How the one notice is shown, where it is more than its text: with an **Undo**. */
	say?: (text: string) => void;
	/** How long the notice stays without a `say`, in milliseconds, or the app's own time. */
	timeout?: number;
}

/** What a carry leaves behind it, for the caller that may take it back. */
export interface Carried {
	/** What each intent's field held before it ran, or null for any other rename. */
	memories: readonly (FieldMemory | null)[];
	/** Whether a notice was shown. */
	said: boolean;
}

/**
 * Carry one layout write's renames into every character note this layout
 * reaches, and say it in one `Notice`, fired only where something happened.
 *
 * **The one bracket both editors run**, the visual pane's `persist` for its one
 * rename and the JSON view's Apply for all of its (`docs/PATTERNS.md` §1's
 * second consumer): flush the open sheets, count the adoptions, migrate, word
 * it, reload. Written twice, the copies disagreed on which note a collision
 * already covered.
 *
 * - **The flush comes first** because a sheet's edits reach disk through
 *   Obsidian's two-second `requestSave` debounce: without it a value typed a
 *   moment ago was not on disk for the scan, which migrated nothing, and the
 *   pending write then landed the old heading under a layout that no longer
 *   named it.
 * - **The adoption is counted between the flush and the migration**, and it has
 *   to be: after the migration a renamed note holds the new label too and cannot
 *   be told from one that already held it. A note holding a renamed label's old
 *   label as well is the migration's collision, counted there, so it is passed
 *   over here (`section-adoption.ts`).
 * - **`reloadSheets` is the return half** wherever a note may have been
 *   rewritten, and it renders from what the migration wrote. Refreshing instead
 *   drew a renamed component off the stale text, blank, and the next edit on
 *   that sheet wrote the migration back out.
 *
 * Runs only after the layout file's own write has resolved, so a layout write
 * that fails leaves every character note untouched.
 */
export async function carryRenames(
	app: App,
	layoutName: string,
	sheets: OpenSheetsBracket,
	carry: RenameCarry,
): Promise<Carried> {
	await sheets.flushSheets();
	const without = new Map<string, string>();
	for (const intent of carry.intents) {
		if (intent.kind === 'label') without.set(intent.to, intent.from);
	}
	const adoption =
		carry.arrivals.length === 0
			? null
			: await adoptionReport(app, layoutName, carry.arrivals, carry.subject, without);
	const sentences: string[] = [];
	const memories: (FieldMemory | null)[] = [];
	for (const intent of carry.intents) {
		const summary = await migrateComponentRename(app, layoutName, intent);
		memories.push(summary.field?.memory ?? null);
		const said = migrationMessage(intent, summary);
		if (said !== null) sentences.push(said);
	}
	if (adoption !== null) sentences.push(adoption);
	if (carry.after !== undefined) sentences.push(...(await carry.after()));
	const said = sentences.length > 0;
	if (said) {
		if (carry.say === undefined) new Notice(sentences.join(' '), carry.timeout);
		else carry.say(sentences.join(' '));
	}
	if (carry.intents.length > 0) await sheets.reloadSheets();
	else sheets.refreshSheets();
	return { memories, said };
}
