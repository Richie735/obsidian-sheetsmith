/*
 * What applying a layout's text would do, decided before anything is written
 * (`docs/features/layout-json-view.md` §7, steps 1 to 3).
 *
 * One job: read the author's text against the bytes the file held, and answer
 * either the one sentence saying why it may not be applied, or the plan — the
 * renames to carry into character notes, in the order they can run, the
 * formulas left reading an id the edit removed, the labels that are new, the
 * level lists whose order moved, and what a change to the field turning picked
 * modifiers on did. What the JSON view does with the plan —
 * the write, the migration, the notice — is `json-editor.ts`'s; this never
 * sees a vault, a note or a leaf.
 *
 * **Diffed parsed against parsed, by component id.** Parsed, so `migrateId`'s
 * hyphen rewrite happens to both sides and `hit-points` on both is not an id
 * change. By id, because an id is the one identity a component keeps through a
 * relabel: an id change is indistinguishable from a removal plus an addition,
 * which is why ids are never migrated and only reported. **Never paired by
 * position**, by the owner's ruling: a component deleted and another of the same
 * type added in its place would read as a rename, and move note sections
 * between unrelated components, the silent mix the swap refusal exists to stop.
 * A label and an id changed in one Apply therefore migrate nothing.
 *
 * **A rename is inferred only in the shapes the visual editor's own commits
 * have**, so a text edit migrates exactly what the same edit made field by
 * field would: a label on the same id and type, a scalar entry key, a list's
 * primary key renamed in place, a zone's heading under its key. A reorder, an
 * insert or a type change infers nothing, since a guess would rewrite a note
 * into a shape its new reader does not read. Every fact about where a name is
 * stored comes from what the components declare — `addressesEntry`,
 * `addressesHeading`, `formulaFields` — so nothing here knows a component.
 *
 * **A swap is refused, by the owner's ruling.** Two labels exchanged, or two
 * keys, cannot be migrated in any order: each rename lands on the other's
 * section, and the migration's collision rule refuses every note. Applying
 * anyway deletes nothing and still hands every value to the wrong card.
 */

import { fieldRenameOf, modifierKeys } from './field-carry';
import { fieldPlaces, placesOf } from './field-places';
import { keyRename, headingRename, RenameIntent } from '../component-rename-migration';
import { getComponent } from '../components';
import { pathOffset, syntaxErrorOffset, withoutEnginePosition } from '../parse/json-position';
import { Layout, LayoutParseError, parseLayout, serialiseChecked } from '../parse/layout';
import { ComponentConfig, ConfigFieldSpec } from '../types';
import { walkLayout } from '../view/grid-cells';
import { readsOf, siteName, sitesOf } from './id-rename';
import { levelListsOf, levelReorderNotice } from './level-reorder';
import { FieldChange } from './field-change';
import { componentIn, fieldEdits, listFieldsOf, sheetAnswers } from './field-list';
import { switchChanges, switchNotice } from './switch-change';
import { messageOf } from '../error-message';

/** A formula site in the new layout reading an id the edit removed. */
export interface DanglingRead {
	/** Where it is, as the report names it: `HP (Maximum)`, `the modifier "Bless"`. */
	site: string;
	/** The id it still reads. */
	id: string;
}

/** A place in the layout still naming a field by the key a rename took from it. */
export interface StaleRead {
	/** Where it is: `Spells (Group by)`, `the modifier "Bless"`. */
	place: string;
	name: string;
}

/**
 * A level list whose order or length moved: the section its notes hold, which
 * the view counts, and the visual editor's own sentence for that count.
 */
export interface LevelReorder {
	label: string;
	sentence: (notes: number) => string | null;
}

/** An Apply that may go ahead, and what it carries into the vault. */
export interface ApplyPlan {
	ok: true;
	layout: Layout;
	/** Every rename, in an order that migrates: labels first, each chain tail first. */
	intents: RenameIntent[];
	dangling: DanglingRead[];
	/** Places that name a field this edit renamed by its old key, as the text was typed. */
	stale: StaleRead[];
	/** Labels the new layout holds and the old did not, for the adoption report. */
	newLabels: string[];
	reorders: LevelReorder[];
	/** What each change to a field turning picked modifiers on did, said afterwards. */
	switches: string[];
	/** Every other field removed or made to hold something else, for the notes to be read. */
	fields: FieldChange[];
	/** True where the bytes being replaced did not parse, so nothing was compared. */
	repair: boolean;
}

/** An Apply refused: the sentence, and where in the text it is about, where known. */
export interface ApplyRefusal {
	ok: false;
	message: string;
	/** The offset the fault is at, or null where it belongs to no one place. */
	offset: number | null;
}

/**
 * Where a parse refusal of `text` is: the value its path names, or the first
 * character that is not JSON, or nowhere. Never the engine's message, which
 * carries no position on WebKit (§6).
 */
function locate(text: string, error: unknown): number | null {
	if (error instanceof LayoutParseError && error.path !== undefined) {
		return pathOffset(text, error.path);
	}
	return syntaxErrorOffset(text);
}

/**
 * Whether `text` is a layout the visual editor could go on saving: it parses,
 * and so does its own serialisation, which is what the pane's `persist`
 * checks. A text failing the second would put the visual pane into the
 * unsaveable state on its first write.
 */
export function validateLayoutText(text: string): { layout: Layout } | ApplyRefusal {
	let layout: Layout;
	try {
		layout = parseLayout(text);
	} catch (error) {
		// The engine's own position dropped, since the line leads the message
		// line and WebKit names none (§6).
		return {
			ok: false,
			message: withoutEnginePosition(messageOf(error)),
			offset: locate(text, error),
		};
	}
	try {
		serialiseChecked(layout);
	} catch (error) {
		return { ok: false, message: messageOf(error), offset: null };
	}
	return { layout };
}

/** Every component a layout holds, at every depth, by id. */
function byId(layout: Layout): Map<string, ComponentConfig> {
	return new Map(walkLayout(layout.components).map(({ config }) => [config.id, config]));
}

/** A config value as a string, or `''` where it is not one. */
function text(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

/** Whether a field holds a list of entries rather than one value. */
function isListKind(field: ConfigFieldSpec): boolean {
	return field.kind === 'entries' || field.kind === 'track-rows' || field.kind === 'columns';
}

/**
 * The entry renames between two configs of one component on one id and type,
 * each in the shape the visual editor's own commit would have carried, labelled
 * with the new label since label renames run first.
 */
function keyIntents(
	before: ComponentConfig,
	after: ComponentConfig,
	label: string,
): RenameIntent[] {
	const definition = getComponent(after.type);
	if (definition === undefined) return [];
	const intents: RenameIntent[] = [];
	const old = before as unknown as Record<string, unknown>;
	const now = after as unknown as Record<string, unknown>;
	for (const field of definition.configFields) {
		const address = field.addressesEntry;
		if (address !== undefined && !isListKind(field)) {
			// Blank is worth the field's fallback key, as the field's commit reads it.
			const was = text(old[field.key]) || (address.whenBlank ?? '');
			const is = text(now[field.key]) || (address.whenBlank ?? '');
			const intent = keyRename(address, label, was, is);
			if (intent !== undefined) intents.push(intent);
			continue;
		}
		if (address !== undefined) {
			const primary = field.entryColumns?.[0]?.key ?? 'key';
			const keysOf = (value: unknown): string[] =>
				Array.isArray(value)
					? value.map((entry) =>
							typeof entry === 'object' && entry !== null
								? text((entry as Record<string, unknown>)[primary])
								: '',
						)
					: [];
			const was = keysOf(old[field.key]);
			const is = keysOf(now[field.key]);
			// Only an entry renamed in place: the same index, and neither end
			// present in the other list, so a reorder, an insert or a removal
			// infers nothing.
			for (let index = 0; index < Math.min(was.length, is.length); index++) {
				const from = was[index] ?? '';
				const to = is[index] ?? '';
				if (from === to || is.includes(from) || was.includes(to)) continue;
				const intent = keyRename(address, label, from, to, after.id);
				if (intent !== undefined) intents.push(intent);
			}
			continue;
		}
		if (field.kind === 'zones' && field.addressesHeading !== undefined) {
			const headings = (value: unknown): Map<string, string> =>
				new Map(
					(Array.isArray(value) ? value : []).flatMap((zone) => {
						if (typeof zone !== 'object' || zone === null) return [];
						const record = zone as Record<string, unknown>;
						return typeof record.key === 'string' ? [[record.key, text(record.heading)]] : [];
					}),
				);
			const was = headings(old[field.key]);
			for (const [key, heading] of headings(now[field.key])) {
				const from = was.get(key);
				if (from === undefined) continue;
				const intent = headingRename(field.addressesHeading, label, from, heading);
				if (intent !== undefined) intents.push(intent);
			}
		}
	}
	return intents;
}

/** The namespace an intent renames within: labels, or one section's keys or headings. */
function namespaceOf(intent: RenameIntent): string {
	return intent.kind === 'label' ? 'label' : `${intent.kind}\u0000${intent.label}`;
}

/** The sentence refusing a swap between `a` and `b` in `intent`'s namespace. */
function swapSentence(intent: RenameIntent, a: string, b: string): string {
	if (intent.kind === 'label') {
		return `Not applied, because "${a}" and "${b}" swap labels, and character notes cannot be migrated across a swap. Rename one to a label neither holds, apply, then rename it again.`;
	}
	const noun = intent.kind === 'key' ? 'key' : 'heading';
	return `Not applied, because "${a}" and "${b}" swap ${noun}s in "${intent.label}", and character notes cannot be migrated across a swap. Rename one to a ${noun} neither holds, apply, then rename it again.`;
}

/**
 * The intents in an order that migrates, or the swap sentence.
 *
 * Within each namespace an intent whose `to` is another's `from` runs after
 * it, so `A → B, B → C` runs `B → C` first and `A → B` then lands on a free
 * name. Label intents run before every key and heading intent, since those
 * find their section by the new label. What cannot be ordered is a cycle,
 * which is a swap however many names it passes through.
 */
function ordered(intents: RenameIntent[]): RenameIntent[] | { error: string } {
	const groups = new Map<string, RenameIntent[]>();
	for (const intent of intents) {
		const key = namespaceOf(intent);
		groups.set(key, [...(groups.get(key) ?? []), intent]);
	}
	const keys = [...groups.keys()].sort((a, b) => Number(b === 'label') - Number(a === 'label'));
	const result: RenameIntent[] = [];
	for (const key of keys) {
		const pending = [...(groups.get(key) ?? [])];
		while (pending.length > 0) {
			const free = pending.findIndex(
				(intent) => !pending.some((other) => other !== intent && other.from === intent.to),
			);
			if (free === -1) {
				const first = pending[0] as RenameIntent;
				return { error: swapSentence(first, first.from, first.to) };
			}
			result.push(...pending.splice(free, 1));
		}
	}
	return result;
}

/**
 * Each rename of a record's field with what it carries into the notes, and the
 * places in the text that still name such a field by its old key
 * (`docs/features/field-change-conditions.md`, 7).
 *
 * **The places are reported and never rewritten**, because Apply writes the text
 * exactly as it was typed. One the author has moved already is silent. One that read
 * the new name before this Apply is said in the notice, as the visual editor says it.
 */
function withCarries(
	before: Layout,
	after: Layout,
	intents: readonly RenameIntent[],
): { intents: RenameIntent[]; stale: StaleRead[] } {
	const stale: StaleRead[] = [];
	const carried = intents.map((intent, at): RenameIntent => {
		if (intent.kind !== 'key' || intent.list === undefined) return intent;
		const { list, from, to } = intent;
		// The keys of the cells as the notes hold them when this one runs: the new
		// ones, but for a rename of this list still to come.
		const cells = modifierKeys(after, list).map((key) =>
			[...intents.slice(at)].reverse().reduce(
				(held, one) => (one.kind === 'key' && one.list === list && one.to === held ? one.from : held),
				key,
			),
		);
		const rename = fieldRenameOf(before, after, { list, from, to }, cells);
		if (rename === null) return intent;
		const { renamed, left, stuck, already } = fieldPlaces(after, rename);
		const reading = [
			...placesOf(renamed),
			...placesOf(stuck),
			...placesOf(already.filter(({ both }) => both)),
		];
		for (const place of new Set(reading)) stale.push({ place, name: from });
		// By name or by text, since this Apply may have changed either of a place it left.
		const stood = fieldPlaces(before, rename).already.filter(({ both }) => !both);
		const read = already.filter(
			(one) => !one.both && stood.some(({ place, source }) => place === one.place || source === one.source),
		);
		const config = componentIn(before, list);
		const ticked =
			config !== undefined && listFieldsOf(config).some(({ key, whileOn }) => key === from && whileOn);
		return {
			...intent,
			field: {
				rename,
				// What no formula can move is in the list under the text (`stale`).
				places: { ...left, rewritten: 0, stuck: [], already: placesOf(read) },
				// The switch's own notice says it (`switch-change.ts`).
				...(ticked ? { stuckSaid: true } : {}),
			},
		};
	});
	return { intents: carried, stale };
}

/** Where a component formula site sits, as the report names it. */
function siteLabel(site: ReturnType<typeof sitesOf>[number]): string {
	const where = site.where;
	if (where.kind !== 'component') return siteName(where);
	const head = where.path[0] ?? '';
	const field = getComponent(where.config.type)?.configFields.find(
		(candidate) => candidate.key === head,
	);
	const name = field?.label ?? head;
	return name === '' ? where.config.label : `${where.config.label} (${name})`;
}

/**
 * Plan applying `text` over a file that held `base`, or refuse it.
 *
 * `base` null, or bytes that do not parse, is the repair case: there is no
 * "before" to compare, so the plan carries no intent, no dangling read, no
 * new label and no reorder, and the view said so when it opened.
 */
export function planApply(text: string, base: string | null): ApplyPlan | ApplyRefusal {
	const validated = validateLayoutText(text);
	if ('ok' in validated) return validated;
	const layout = validated.layout;

	let old: Layout | null = null;
	if (base !== null) {
		try {
			old = parseLayout(base);
		} catch {
			old = null;
		}
	}
	if (old === null) {
		return { ok: true, layout, intents: [], dangling: [], stale: [], newLabels: [], reorders: [], switches: [], fields: [], repair: true };
	}

	const before = byId(old);
	const after = byId(layout);
	const intents: RenameIntent[] = [];
	const reorders: LevelReorder[] = [];
	const switches: string[] = [];
	const fields: FieldChange[] = [];
	for (const [id, now] of after) {
		const was = before.get(id);
		// A type change on one id infers nothing: its storage may differ.
		if (was === undefined || was.type !== now.type) continue;
		if (was.label !== now.label) intents.push({ kind: 'label', from: was.label, to: now.label });
		intents.push(...keyIntents(was, now, now.label));
		const edits = fieldEdits(was, now);
		switches.push(
			...switchChanges(edits).map((change) => switchNotice(change, sheetAnswers(layout, change.key))),
		);
		for (const edit of edits) {
			if (edit.kind === 'rename' || edit.was.whileOn) continue;
			fields.push({
				list: id,
				was: edit.was,
				now: edit.kind === 'remove' ? null : { type: edit.to, formula: edit.formula },
			});
		}
		const lists = levelListsOf(was as unknown as Record<string, unknown>);
		for (const reading of levelListsOf(now as unknown as Record<string, unknown>)) {
			// A Track's names are keyed by its label, which may have moved with
			// this edit; one text-list per field, so the field alone matches it.
			const prior = lists.find(
				(candidate) =>
					candidate.field === reading.field &&
					(candidate.key === reading.key ||
						(candidate.key === was.label && reading.key === now.label)),
			);
			if (prior === undefined) continue;
			const label = now.label;
			reorders.push({
				label,
				sentence: (notes) =>
					levelReorderNotice(reading.key, prior.list, reading.list, reading.readers, reading.resets, {
						label,
						notes,
					}),
			});
		}
	}

	const sequence = ordered(intents);
	if ('error' in sequence) return { ok: false, message: sequence.error, offset: null };

	// Only ids this edit removed: a formula reading a name nothing publishes
	// was not an error before, and this is not the place it becomes one.
	const removed = [...before.keys()].filter((id) => !after.has(id));
	const dangling: DanglingRead[] = [];
	for (const site of sitesOf(layout)) {
		for (const id of removed) {
			if (readsOf(site, id).length > 0) dangling.push({ site: siteLabel(site), id });
		}
	}

	const { intents: carried, stale } = withCarries(old, layout, sequence);

	const oldLabels = new Set([...before.values()].map((config) => config.label));
	const newLabels = [...after.values()]
		.map((config) => config.label)
		.filter((label) => !oldLabels.has(label));

	return {
		ok: true,
		layout,
		intents: carried,
		dangling,
		stale,
		newLabels,
		// A list that neither moved nor shortened says nothing whatever the count.
		reorders: reorders.filter((reorder) => reorder.sentence(1) !== null),
		switches,
		fields,
		repair: false,
	};
}
