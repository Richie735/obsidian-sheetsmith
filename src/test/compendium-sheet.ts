/*
 * The Emberfall layout as a computed sheet, for the tests that turn an entry
 * into a record: the readers a component is handed are the sheet's own, so a
 * test cannot agree with itself about what an amount comes to.
 */

import { PickList, PickReaders } from '../components/picked-record';
import { RecordEntry, RecordList, recordViews } from '../components/record-fields';
import { RecordSetConfig } from '../components/record-set';
import { formulaContext } from '../formula/resolve';
import { translateChange } from '../formula/translate-names';
import { parseCharacter } from '../parse/character';
import { CompendiumEntry, CompendiumSystem, entryFor } from '../parse/compendium';
import { compendiumNames, Layout, parseLayout } from '../parse/layout';
import { PickedEntry, PickSource, ModifierContext, SheetTrial } from '../types';
import { ReaderPosture } from '../view/reader-posture';
import { computeSheet } from '../view/sheet-draw';
import { sheetTrial } from '../view/sheet-trial';
import { EMBERFALL_LAYOUT } from './compendium-example';

/** The example layout, changed by `edit` where a test needs it otherwise. */
export function emberfallLayout(edit: (layout: Layout) => void = () => undefined): Layout {
	const layout = parseLayout(JSON.stringify(EMBERFALL_LAYOUT));
	edit(layout);
	return layout;
}

/** A character on a layout: `Might` and each `## section` given. */
export function character(sections = '', might = 3): string {
	return `---\nsheet-layout: Emberfall\n---\n\n## Abilities\n\n\`\`\`sheet\nMIG: ${might}\n\`\`\`\n${sections}`;
}

/** The trial a sheet view makes of this note, for one component of it. */
export function trialOf(layout: Layout, note: string, id: string): SheetTrial {
	return sheetTrial(
		{ note: parseCharacter(note), layout, posture: new ReaderPosture(), context: () => ({ onChange: () => undefined }) },
		id,
	);
}

/** What one component of a computed sheet is drawn with, and its values. */
export function sheetOf(
	layout: Layout,
	note: string,
	id = 'spells',
): {
	/** What a pick is worked out with: a trial of the sheet, made when first read. */
	readonly readers: PickReaders;
	/** What the component is drawn with. */
	context: ReturnType<typeof formulaContext> & { modifiers: ModifierContext };
	list: PickList;
	/** What a published name comes to, or undefined where it is an error. */
	value: (name: string) => unknown;
	/** Why a card's formula is an error, or null where it is not one. */
	why: (name: string) => string | null;
} {
	const { prepared, env, modifiers } = computeSheet(parseCharacter(note), layout);
	const entry = prepared.find((one) => one.config.id === id);
	if (entry?.component === undefined) throw new Error(`no component "${id}"`);
	const config = entry.config as RecordSetConfig;
	const records = recordViews(entry.data as RecordList | null);
	const holding = (record: RecordEntry) => ({ records: { ...records, [records.length]: record } });
	let readers: PickReaders | null = null;
	const trying = (): PickReaders => {
		const trial = trialOf(layout, note, id);
		return {
			modifiers: trial.modifiers,
			worked: (record) => trial.worked(holding(record)),
			drawn: (record) => trial.holding(holding(record)),
			stoppedBy: (record, without) => trial.stoppedBy(holding(record), holding(without)),
		};
	};
	return {
		get readers() {
			return (readers ??= trying());
		},
		context: { ...formulaContext(entry.component, entry.config, entry.data, env), modifiers },
		list: {
			label: entry.config.label,
			noun: config.recordName ?? 'Record',
			fields: config.fields ?? [],
			template: config.compendiumBody ?? '',
		},
		value: (name) => env.sheet(name),
		why: (name) => {
			const card = prepared.find((one) => one.config.id === name);
			if (card?.component === undefined) return null;
			const { explainField } = formulaContext(card.component, card.config, card.data, env);
			return explainField('derived', {}, name);
		},
	};
}

/** An entry as a component is handed it, its modifiers in the layout's names. */
function pickedEntry(
	entry: CompendiumEntry,
	names: ReadonlyMap<string, string>,
): PickedEntry {
	return {
		tie: entry.tie,
		name: entry.name,
		values: entry.values,
		modifiers: entry.modifiers.map(({ effect, applies }) => ({
			effect: translateChange(effect, names),
			applies,
		})),
	};
}

/** An entry of a system as a component is handed it on `layout`. */
export function entryOn(
	layout: Layout,
	system: CompendiumSystem,
	tie: string,
): { entry: PickedEntry; source: PickSource } {
	const found = entryFor(system, tie);
	const kind = system.kinds.find((one) => one.id === found?.kind);
	if (found === null || kind === undefined) throw new Error(`no entry "${tie}"`);
	const names = compendiumNames(layout);
	return {
		entry: pickedEntry(found, names),
		source: { kind, names },
	};
}
