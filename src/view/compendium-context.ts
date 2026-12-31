/*
 * What a sheet answers a component that asks for its compendium
 * (`docs/features/compendium.md`, **Who asks and who answers**): the picker, where
 * a picked record came from, and the way to that entry.
 *
 * **The component never sees a file and this never sees a component**: an entry
 * crosses as plain data, its modifiers already in the layout's names, and a pick
 * comes back as records the component appends through its ordinary edit.
 *
 * **What changed while the picker was open decides whether the pick is
 * written**, and only the view knows, so it is asked at the moment of adding. A
 * pick was previewed against one layout, so another layout refuses it; the note's
 * own text moving under it does not, since an append lands after whatever is
 * there.
 */

import { App, Notice } from 'obsidian';
import type { Compendiums } from '../compendiums';
import { CompendiumPicker, PickerEdit } from '../compendium-picker';
import { messageOf } from '../error-message';
import {
	CompendiumSystem,
	entryFor,
	entryTitle,
	replacementsOf,
} from '../parse/compendium';
import { nounInSentence } from '../ui/noun-in-sentence';
import { CompendiumContext, PickedRecord, SheetTrial, TieSource } from '../types';

/** Why a pick may no longer be written. */
export type PickRefusal = 'closed' | 'layout';

/** What the compendium knows of the entry a record's tie names. */
export function tieSource(
	tie: string,
	id: string,
	system: CompendiumSystem | null,
): TieSource {
	if (system === null) return { state: 'no system', system: id };
	const entry = entryFor(system, tie);
	if (entry !== null) return { state: 'found', title: entryTitle(entry) };
	return {
		state: 'gone',
		system: system.name,
		replacedBy: replacementsOf(system, tie).map(entryTitle),
	};
}

/** The sentence a refused pick is told in, naming what was not added. */
export function refusalSentence(why: PickRefusal, noun: string): string {
	const what = `No ${nounInSentence(noun)} was added`;
	return why === 'closed'
		? `${what}: that character is no longer open.`
		: `${what}: the layout changed while the picker was open. Open it again to pick from the layout as it is now.`;
}

/**
 * What a pick left out or changed, by record, or null where it wrote everything.
 * A fragment, since a notice's own string runs its lines together.
 */
export function leftOut(records: readonly PickedRecord[]): DocumentFragment | null {
	const short = records.filter((record) => record.said.length > 0);
	if (short.length === 0) return null;
	return createFragment((fragment) => {
		const list = fragment.createDiv('sheetsmith-picked-notice');
		for (const { name, said } of short) {
			list.createDiv({ text: `${name}: ${said.join(' ')}` });
		}
	});
}

/** A picked record on a sheet: its place in the component's data, and the entry it names. */
export interface PickedPlace {
	at: number;
	tie: string;
}

export interface CompendiumHost {
	app: App;
	compendiums: Compendiums;
	/** The id of the system the layout names. */
	system: string;
	names: ReadonlyMap<string, string>;
	/** A copy of the sheet this was drawn on (`sheet-trial.ts`). */
	trial: (id: string) => SheetTrial;
	/** Why a pick made on this render may not be written now, or null where it may. */
	refusal: () => Promise<PickRefusal | null>;
	/** Open the compendium editor, on what a picker opened here asks for or on the entry of `record`, which the way back leads to. */
	edit?: (target: PickerEdit, record?: PickedPlace) => void;
	/** Open the layout editor on the list a picker was opened from. */
	editList?: () => (() => void) | null;
}

export function compendiumContext(host: CompendiumHost): CompendiumContext {
	const { app, compendiums, system, names } = host;
	return {
		pick: (request) =>
			new CompendiumPicker(app, {
				request: {
					...request,
					add: (records) => {
						host.refusal().then((why) => {
							if (why !== null) {
								new Notice(refusalSentence(why, request.noun));
								return;
							}
							request.add(records);
							// Until it is dismissed: it is the only record of what is missing.
							const said = leftOut(records);
							if (said !== null) new Notice(said, 0);
						}).catch((error: unknown) => {
							new Notice(`No ${nounInSentence(request.noun)} was added: ${messageOf(error)}`);
						});
					},
				},
				system,
				names,
				folder: compendiums.folder,
				open: () => compendiums.open(system),
				...(host.edit === undefined ? {} : { edit: host.edit }),
				...(host.editList === undefined ? {} : { editList: host.editList }),
			}).open(),
		source: async (tie) => tieSource(tie, system, await compendiums.open(system)),
		...(host.edit === undefined ? {} : { open: (tie, at) => host.edit?.({ entry: tie }, { at, tie }) }),
		trial: host.trial,
	};
}
