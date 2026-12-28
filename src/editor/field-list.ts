/*
 * The list a Record set's or a Stat block's fields are declared in, read off
 * what the component says of its own config, so the modules that follow a change
 * to one field learn nothing about either component
 * (`docs/features/field-change-conditions.md`).
 */

import { getComponent } from '../components';
import { fallbackColumnType } from '../components/column-types';
import { misconfigured, sheetDeclarations } from '../formula/declared';
import { parseFunctions } from '../formula/functions';
import { modifierTargetSource } from '../formula/modifier-targets';
import { localNames } from '../formula/vocabulary';
import { Layout } from '../parse/layout';
import { ComponentConfig, ConfigFieldSpec } from '../types';
import { walkLayout } from '../view/grid-cells';

/** One field of such a list, as far as these modules look at it. */
export interface ListField {
	key: string;
	/** What it holds, an unset type read as the component reads one. */
	type: string;
	formula?: string;
	/** Whether it is the one that turns picked modifiers on. */
	whileOn: boolean;
}

/** What an edit did to one field of a list, as the edit's two sides show it. */
export type FieldEdit =
	| { kind: 'rename'; was: ListField; to: string }
	| { kind: 'remove'; was: ListField }
	/** `was` holds the key it goes by now, where the same edit renamed it too. */
	| { kind: 'type'; was: ListField; to: string; formula: boolean };

/** The config field declaring each record's own entries, or undefined where none does. */
export function recordFieldsSpec(type: string): ConfigFieldSpec | undefined {
	return getComponent(type)?.configFields.find(
		(field) => field.kind === 'columns' && field.addressesEntry?.fence === 'record',
	);
}

/** The fields of `config`, or none where its component keeps no records. */
export function listFieldsOf(config: ComponentConfig): ListField[] {
	const spec = recordFieldsSpec(config.type);
	if (spec === undefined) return [];
	const held = (config as unknown as Record<string, unknown>)[spec.key];
	if (!Array.isArray(held)) return [];
	const fallback = fallbackColumnType(spec.columnOptions?.types);
	const picked = spec.columnOptions?.compendium === true;
	return held.flatMap((raw: unknown) => {
		if (typeof raw !== 'object' || raw === null) return [];
		const { key, type, formula, whileOn } = raw as Record<string, unknown>;
		if (typeof key !== 'string') return [];
		return [
			{
				key,
				type: typeof type === 'string' ? type : fallback,
				...(typeof formula === 'string' && formula.trim() !== '' ? { formula } : {}),
				whileOn: picked && whileOn === true,
			},
		];
	});
}

/**
 * What an edit from `before` to `after`, two configs of one component, did to each
 * field of its list: a field gone, renamed or made to hold something else.
 *
 * **A rename is read as the migration reads one** (`json-apply.ts`): a new key at the
 * same place that the old list did not hold. Anything else that lost its key is a
 * removal. One Apply can rename a field and change its type, so it can answer both.
 */
export function fieldEdits(before: ComponentConfig, after: ComponentConfig): FieldEdit[] {
	const old = listFieldsOf(before);
	const now = listFieldsOf(after);
	return old.flatMap((was, index): FieldEdit[] => {
		const there = now[index];
		const kept = now.find(({ key }) => key === was.key);
		const renamed =
			kept === undefined && there !== undefined && !old.some(({ key }) => key === there.key);
		const holds = kept ?? (renamed ? there : undefined);
		if (holds === undefined) return [{ kind: 'remove', was }];
		return [
			...(renamed ? [{ kind: 'rename' as const, was, to: holds.key }] : []),
			...(holds.type === was.type
				? []
				: [
						{
							kind: 'type' as const,
							was: { ...was, key: holds.key },
							to: holds.type,
							formula: holds.formula !== undefined,
						},
					]),
		];
	});
}

/** The component `id` in `layout`, at whatever depth. */
export function componentIn(layout: Layout, id: string): ComponentConfig | undefined {
	return walkLayout(layout.components).find(({ config }) => config.id === id)?.config;
}

/** The components other than `id` whose rows hold `name`: a field, a column, a row value. */
export function othersHolding(layout: Layout, id: string, name: string): ComponentConfig[] {
	return walkLayout(layout.components)
		.map(({ config }) => config)
		.filter((config) => config.id !== id && localNames(config, getComponent(config.type)).has(name));
}

/**
 * Whether anything on the sheet answers to `name` besides a record's own field: a
 * value the layout publishes, filled in or not, or a function read with no brackets.
 *
 * Asked of the layout alone, through the same `sheetDeclarations` the sheet asks of
 * a condition at fault, so the two cannot disagree about what is declared.
 */
export function sheetAnswers(layout: Layout, name: string): boolean {
	const walk = walkLayout(layout.components);
	const declares = sheetDeclarations(
		walk.map(({ config }) => modifierTargetSource(config, getComponent(config.type))),
		(id) => walk.some(({ config }) => config.id === id && misconfigured(getComponent(config.type), config)),
		layout.functions ?? [],
		parseFunctions(layout.functions).library,
		() => false,
	);
	return declares.name(name) || declares.call(name);
}
