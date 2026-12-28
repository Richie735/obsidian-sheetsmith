/*
 * The places in a layout that name a Record set's or a Stat block's field by its
 * key, and carrying a rename of it into them
 * (`docs/features/field-change-conditions.md`, 5).
 *
 * Six of them: what the list is grouped by or turned on one at a time by, another
 * field's condition, the list's own computed fields and reset bindings, and the
 * condition and amounts of a modifier definition. **The rest of the sheet's
 * formulas are not followed**, by the owner's ruling: a total or a function that
 * reads the list keeps the old name.
 *
 * Found once and used twice. The visual editor rewrites them in the rename's own
 * write, so one undo takes back both; the JSON view reports them, because Apply
 * writes the text exactly as it was typed (`editor/json-apply.ts`).
 */

import { getComponent } from '../components';
import { expressionProblem } from '../formula/expression';
import { FieldRename } from '../formula/field-rename';
import { ExpressionVerdict, renameInExpression } from '../formula/field-reads';
import { visitFormulaFields } from '../formula/resolve';
import { LayoutPlaces } from '../field-rename-notice';
import { Layout } from '../parse/layout';
import { ComponentConfig, ResetBinding } from '../types';
import { componentIn, othersHolding, recordFieldsSpec } from './field-list';
import { siteName, sitesOf } from './id-rename';

/** Every place that names the field, sorted by what a rename may do with it. */
export interface FieldPlaces {
	/** Each place that takes the new name, and how to give it. */
	renamed: readonly { place: string; replace: () => void }[];
	/** Each definition left on the old name, for A's sentences. */
	left: Pick<LayoutPlaces, 'shared' | 'onSheet'>;
	/**
	 * Each place that reads the old name and cannot be given the new one, which no
	 * formula can read. `elsewhere` is a definition another list's records still
	 * answer, so it goes on working for them.
	 */
	stuck: readonly { place: string; elsewhere: boolean }[];
	/** Each place that reads the new name already, with its text and whether it reads the old one too. */
	already: readonly AlreadyRead[];
}

/** One place that reads the new name already. */
export interface AlreadyRead {
	place: string;
	source: string;
	both: boolean;
}

/** An expression of the list's own, with where it sits and how to replace it. */
interface OwnFormula {
	place: string;
	source: string;
	replace: (next: string) => void;
}

/** What the layout calls a config key: its field's label. */
function labelOf(config: ComponentConfig, key: string): string {
	const field = getComponent(config.type)?.configFields.find((one) => one.key === key);
	return field?.label ?? key;
}

/** The entries of `config` under `key`, as the layout file holds them. */
function entriesUnder(config: ComponentConfig, key: string): Record<string, unknown>[] {
	const held = (config as unknown as Record<string, unknown>)[key];
	return Array.isArray(held) ? (held as Record<string, unknown>[]) : [];
}

/**
 * The list's formulas worked out on each record: its fields' own, and its resets'.
 *
 * A reset's `to` is one of them where its binding names a field, on either component
 * (`fieldReset`, `components/record-fields.ts`). One that names none, or the Stat
 * block's own `uses`, is worked out once with no record to read.
 */
function ownFormulas(config: ComponentConfig, fieldsKey: string, { from }: FieldRename): OwnFormula[] {
	const component = getComponent(config.type);
	if (component === undefined) return [];
	const keys = new Set<unknown>([from, ...entriesUnder(config, fieldsKey).map(({ key }) => key)]);
	const found: OwnFormula[] = [];
	visitFormulaFields(component, config, (source, replace, [head, index, key]) => {
		if (head === fieldsKey) {
			const own = entriesUnder(config, fieldsKey)[Number(index)]?.key;
			found.push({ place: placeIn(config, typeof own === 'string' ? own : fieldsKey), source, replace });
			return;
		}
		if (head !== 'reset') return;
		const binding = entriesUnder(config, 'reset')[Number(index)] as unknown as ResetBinding | undefined;
		if (binding === undefined || (key === 'to' && !keys.has(binding.column))) return;
		found.push({ place: placeIn(config, 'Reset'), source, replace });
	});
	return found;
}

function placeIn(config: ComponentConfig, what: string): string {
	return `${config.label} (${what})`;
}

/** Several verdicts as one: a definition's condition and amounts move together or not at all. */
function together(verdicts: readonly ExpressionVerdict[]): ExpressionVerdict['kind'] {
	const has = (kind: ExpressionVerdict['kind']): boolean => verdicts.some((one) => one.kind === kind);
	if (has('unread')) return 'unread';
	if (has('both') || (has('old') && has('new'))) return 'both';
	return has('old') ? 'old' : has('new') ? 'new' : 'none';
}

/** Find every place in `layout` naming the field `rename` renames. Changes nothing. */
export function fieldPlaces(layout: Layout, rename: FieldRename): FieldPlaces {
	const renamed: { place: string; replace: () => void }[] = [];
	const already: AlreadyRead[] = [];
	const stuck: { place: string; elsewhere: boolean }[] = [];
	const shared = { definitions: [] as string[], lists: new Set<string>() };
	const onSheet: string[] = [];
	const config = componentIn(layout, rename.list);
	const spec = config === undefined ? undefined : recordFieldsSpec(config.type);
	const { from, to } = rename;
	if (config !== undefined && spec !== undefined) {
		// A key held by name can only mean this list's own field.
		const holder = config as unknown as Record<string, unknown>;
		const same = (value: unknown): boolean =>
			typeof value === 'string' && value.trim().toLowerCase() === from.toLowerCase();
		for (const key of spec.keyReferences ?? []) {
			if (!same(holder[key])) continue;
			renamed.push({ place: placeIn(config, labelOf(config, key)), replace: () => (holder[key] = to) });
		}
		for (const binding of entriesUnder(config, 'reset')) {
			if (binding.column !== from) continue;
			renamed.push({ place: placeIn(config, 'Reset'), replace: () => (binding.column = to) });
		}
	}
	const found = { renamed, left: { shared: { definitions: shared.definitions, lists: [] as string[] }, onSheet }, stuck, already };
	// Where the modifiers are left, a formula reads something else by this name.
	if (rename.modifiers === 'leave') return found;

	const judge = (source: string): ExpressionVerdict =>
		expressionProblem(source) === null ? renameInExpression(source, rename) : { kind: 'unread' };
	for (const { place, source, replace } of config === undefined || spec === undefined
		? []
		: ownFormulas(config, spec.key, rename)) {
		const verdict = judge(source);
		if (rename.modifiers === 'stuck') {
			if (verdict.kind === 'old') stuck.push({ place, elsewhere: false });
		} else if (verdict.kind === 'old') renamed.push({ place, replace: () => replace(verdict.text) });
		else if (verdict.kind === 'both' || (verdict.kind === 'new' && rename.answered)) {
			already.push({ place, source, both: verdict.kind === 'both' });
		}
	}

	const carrying = (name: string): ComponentConfig[] =>
		othersHolding(layout, rename.list, name).filter(
			({ type }) => getComponent(type)?.scopeModifiers !== undefined,
		);
	const others = carrying(from);
	const answered = rename.answered || carrying(to).length > 0;
	const definitions = new Map<string, OwnFormula[]>();
	for (const { where, source, replace } of sitesOf(layout)) {
		if (where.kind !== 'definition') continue;
		const held = definitions.get(where.name) ?? [];
		definitions.set(where.name, [...held, { place: siteName(where), source, replace }]);
	}
	for (const [name, sites] of definitions) {
		const verdicts = sites.map(({ source }) => judge(source));
		const kind = together(verdicts);
		if (rename.modifiers === 'stuck') {
			if (kind === 'old') {
				stuck.push({ place: siteName({ kind: 'definition', name }), elsewhere: others.length > 0 });
			}
			continue;
		}
		if (kind === 'old' || kind === 'both') {
			if (others.length > 0) {
				shared.definitions.push(name);
				for (const { label } of others) shared.lists.add(label);
				continue;
			}
			if (rename.answeredBefore) {
				onSheet.push(name);
				continue;
			}
		}
		if (kind === 'old') {
			sites.forEach(({ place, replace }, at) => {
				const verdict = verdicts[at];
				if (verdict?.kind === 'old') renamed.push({ place, replace: () => replace(verdict.text) });
			});
		} else if (kind === 'both' || (kind === 'new' && answered)) {
			const source = sites.map((site) => site.source).join('\n');
			already.push({ place: siteName({ kind: 'definition', name }), source, both: kind === 'both' });
		}
	}
	found.left.shared.lists.push(...shared.lists);
	return found;
}

/** The places alone, each once: a list's resets all go by one. */
export function placesOf(found: readonly { place: string }[]): string[] {
	return [...new Set(found.map(({ place }) => place))];
}

/** Give every place that takes it the new name, in `layout` itself, and say what was done. */
export function renameFieldPlaces(layout: Layout, rename: FieldRename): LayoutPlaces {
	const { renamed, left, stuck, already } = fieldPlaces(layout, rename);
	for (const { replace } of renamed) replace();
	return {
		rewritten: renamed.length,
		...left,
		stuck: placesOf(stuck.filter(({ elsewhere }) => !elsewhere)),
		already: placesOf(already),
	};
}
