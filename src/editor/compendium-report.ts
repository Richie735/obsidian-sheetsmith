/*
 * What a layout's compendium settings get wrong, as sentences
 * (`docs/features/compendium.md`, **Q7** and **Q8**).
 *
 * **Reported, and nothing cleared.** A missing name may be a folder that has not
 * synced yet, so the stored value stays and putting the file back repairs the
 * layout. None of it is a configuration error: the list always draws.
 *
 * Pure: a system already read and a layout go in, sentences come out. Drawing
 * them, and reading the files, are `compendium-field.ts`'s and
 * `compendium-reading.ts`'s.
 */

import { getComponent } from '../components';
import {
	PickedField,
	switchesOf,
	switchOf,
	takesEntryValue,
	workedExample,
} from '../components/picked-record';
import { modifiersUnheld } from '../components/picked-setup';
import { fieldLabel, fieldType } from '../components/record-fields';
import { carriersOf } from '../compendium-tally';
import { isName } from '../formula/expression';
import {
	modifierTargetSource,
	publishedEntries,
	publishedSuffixes,
} from '../formula/modifier-targets';
import { namesRead, translateChange } from '../formula/translate-names';
import { CompendiumEntry, CompendiumSystem, isReplaced, tieKey } from '../parse/compendium';
import { templateFields } from '../parse/entry-template';
import { compendiumNames, Layout } from '../parse/layout';
import { groupTargetOf } from '../parse/modifier-cell';
import { parseModifierGroups } from '../parse/modifier-groups';
import { series } from '../parse/spelled';
import { CompendiumKind, ComponentConfig, EntryValue } from '../types';
import { walkLayout } from '../view/grid-cells';

/** The text a component holds in its one field of this sort, or `''` where it holds none. */
function heldText(config: ComponentConfig, sort: 'compendium-kind' | 'template'): string {
	const field = getComponent(config.type)?.configFields.find(({ kind }) => kind === sort);
	const held = field === undefined ? undefined : (config as unknown as Record<string, unknown>)[field.key];
	return typeof held === 'string' ? held : '';
}

/** The kind a component picks, by id, or `''` where it picks none. */
export const pickedKind = (config: ComponentConfig): string => heldText(config, 'compendium-kind').trim();

/** What a component writes under a picked record's fields, or `''` for every long text in order. */
export const pickedTemplate = (config: ComponentConfig): string => heldText(config, 'template');

/** The fields of a component's records that a compendium may fill. */
export function filledFields(config: ComponentConfig): readonly PickedField[] {
	return (getComponent(config.type)?.configFields ?? [])
		.filter((field) => field.columnOptions?.compendium === true)
		.flatMap((field) => {
			const held = (config as unknown as Record<string, unknown>)[field.key];
			return Array.isArray(held) ? (held as PickedField[]) : [];
		});
}

/** The entries of one kind a picker offers first: every one nothing replaced. */
export function offeredEntries(
	system: CompendiumSystem,
	kind: string,
): readonly CompendiumEntry[] {
	return system.entries.filter(
		(entry) => tieKey(entry.kind) === tieKey(kind) && !isReplaced(system, entry.tie),
	);
}

/** A sentence for each field a template names and its kind does not have. */
export function missingTemplateFields(kind: CompendiumKind, template: string): readonly string[] {
	return templateFields(template)
		.filter((id) => !kind.fields.some((field) => field.id === id))
		.map(
			(id) =>
				`This text names "{${id}}", which ${kind.name} does not have, so that line is never written. Correct the name, or take the line out.`,
		);
}

/** What is wrong with the switch a list's picked modifiers read. */
export function switchProblems(fields: readonly PickedField[]): readonly string[] {
	const ticked = switchesOf(fields);
	const used = switchOf(fields);
	const toggles = ticked.filter((field) => fieldType(field) === 'toggle');
	const said: string[] = [];
	if (used !== undefined && toggles.length > 1) {
		const all = toggles.length === 2 ? 'both' : 'all';
		said.push(
			`${series(toggles.map(fieldLabel))} ${all} turn picked modifiers on. Only ${fieldLabel(used)} is used, so untick ${series(toggles.filter((field) => field !== used).map(fieldLabel))}.`,
		);
	}
	for (const field of ticked) {
		if (fieldType(field) === 'toggle') continue;
		said.push(
			`${fieldLabel(field)} turns picked modifiers on, but it is not a toggle. Make it one again, or tick another field.`,
		);
	}
	if (used !== undefined && !isName(used.key)) {
		said.push(
			`No formula can read "${used.key}", so a picked modifier that applies while on is left out. Give this field a key of letters, digits and underscores.`,
		);
	}
	return said;
}

/** How many of these entries carry a modifier a list of these fields cannot take, or null where it takes each. */
export function modifierCount(
	kind: CompendiumKind,
	entries: readonly CompendiumEntry[],
	fields: readonly PickedField[],
): string | null {
	return modifiersUnheld(kind, carriersOf(entries), fields);
}

/** Where a value comes when the most telling one is wanted first. */
function rank(value: EntryValue): number {
	const read = typeof value === 'number' ? value : Number.NaN;
	return Number.isNaN(read) ? Number.POSITIVE_INFINITY : read;
}

/**
 * What a field becomes, shown on one real entry, or null where the value is
 * stored as it stands.
 *
 * **The lowest number the kind holds**, since a level list one name short is only
 * visible at its bottom: `Ember lash: 0 becomes Spark.`
 */
export function exampleOf(
	entries: readonly CompendiumEntry[],
	field: PickedField,
): string | null {
	const { from } = field;
	if (from === undefined || !takesEntryValue(field)) return null;
	let best: { entry: CompendiumEntry; value: EntryValue } | null = null;
	for (const entry of entries) {
		const value = entry.values.get(from);
		if (value === undefined) continue;
		if (best === null || rank(value) < rank(best.value)) best = { entry, value };
	}
	return best === null ? null : workedExample(field, best.entry.name, best.value);
}

/** Every name a formula on this layout may read, and every one a modifier may change. */
function answeredBy(layout: Layout): (name: string) => boolean {
	const components = walkLayout(layout.components).map(({ config }) => config);
	const sources = components.map((config) =>
		modifierTargetSource(config, getComponent(config.type)),
	);
	const groups = new Set(parseModifierGroups(layout).groups.map((group) => group.name));
	const names = new Set(
		sources.flatMap((source) =>
			publishedEntries(source).flatMap(({ name, entry }) => [
				name,
				...publishedSuffixes(entry).map((suffix) => `${name}.${suffix}`),
			]),
		),
	);
	// A type this version does not know may publish anything under its id.
	const unknown = sources.filter((source) => source.unknownType === true).map(({ id }) => id);
	return (name) => {
		const grouped = groupTargetOf(name);
		if (grouped !== null) return grouped.groups.every((group) => groups.has(group));
		return names.has(name) || unknown.some((id) => name === id || name.startsWith(`${id}.`));
	};
}

/**
 * A sentence for each name the compendium's modifiers use that this layout has
 * no value for, in the compendium's own spelling, since that is what a line
 * under **Names** starts with.
 *
 * **Of the kinds this layout picks**, or of every kind while it picks none yet:
 * a name only a kind nobody here can pick uses changes nothing on this sheet. A
 * name an amount or a condition reads may also be a field of the record the
 * modifier lands on; the value it changes never is.
 */
export function unansweredNames(
	layout: Layout,
	system: CompendiumSystem,
): readonly string[] {
	const answers = answeredBy(layout);
	const translate = compendiumNames(layout);
	const lists = walkLayout(layout.components)
		.map(({ config }) => ({ config, kind: pickedKind(config) }))
		.filter(({ kind }) => kind !== '');
	const found = new Set<string>();
	for (const { id } of system.kinds) {
		const picking = lists.filter(({ kind }) => tieKey(kind) === tieKey(id));
		if (lists.length > 0 && picking.length === 0) continue;
		const own = new Set(
			picking.flatMap(({ config }) => filledFields(config)).map((field) => field.key),
		);
		for (const { modifiers } of offeredEntries(system, id)) {
			for (const { effect } of modifiers) {
				const here = (name: string): string =>
					translateChange({ ...effect, target: name }, translate).target;
				if (!answers(here(effect.target))) found.add(effect.target);
				for (const name of namesRead(effect)) {
					if (!answers(here(name)) && !own.has(here(name))) found.add(name);
				}
			}
		}
	}
	return [...found].map(
		(name) =>
			`${system.name}'s modifiers use "${name}", which this layout has no value for. Match it to one under Names.`,
	);
}
