/*
 * What the list a reader picks for already says of an entry
 * (`docs/features/compendium.md`, **Entries on the sheet**): that it is there, that
 * a record typed by hand has its name, or that an entry it replaced is there.
 *
 * **A hint and never a rule.** Nothing here stops a pick, writes a tie or changes a
 * record, since some entries are taken more than once.
 *
 * What a row shows and what a reader hears are both here, so neither can say more
 * than the other knows. The row's label is short, having the row beside it; what is
 * heard stands alone.
 */

import { type CompendiumEntry, type CompendiumSystem, entryFor, entryTitle, replacedTies, tieKey } from './parse/compendium';
import { series } from './parse/spelled';

/** An icon and its words. */
export interface Mark {
	icon: string;
	said: string;
	/** The start of its words that says enough in a narrow window, where that is less than all of them. */
	brief?: string;
}

/** What the list says of one entry. */
export interface SheetMarks {
	/** The label beside its name, where it is there itself or by its name. */
	label: Mark | null;
	/** Which entries it replaced are there, on a line of their own. */
	earlier: Mark | null;
	/** Both, as they are heard while the row rests. */
	heard: readonly string[];
	/** The same once the row is ticked, saying what that adds. */
	warned: readonly string[];
}

/** What a ticked row's label becomes, whichever it was. */
export const ADDS_ANOTHER: Mark = { icon: 'plus', said: 'Adds another' };

export class OnTheSheet {
	/** How many records of the list hold each tie. */
	private readonly held = new Map<string, number>();
	/** The names of the list's records that hold no tie, folded as a tie is. */
	private readonly untied: ReadonlySet<string>;

	constructor(ties: readonly string[], names: readonly string[]) {
		for (const tie of ties) {
			const key = tieKey(tie);
			this.held.set(key, (this.held.get(key) ?? 0) + 1);
		}
		this.untied = new Set(names.map(tieKey));
	}

	/** Whether the list has this entry already, or a record typed by hand with its name. */
	has({ tie, name }: CompendiumEntry): boolean {
		return this.held.has(tieKey(tie)) || this.untied.has(tieKey(name));
	}

	marks(entry: CompendiumEntry, system: CompendiumSystem): SheetMarks {
		const times = this.held.get(tieKey(entry.tie)) ?? 0;
		const here = times > 1 ? `On the sheet ${times} times` : 'On the sheet';
		const old = replacedTies(system, entry.tie)
			.filter((tie) => this.held.has(tieKey(tie)))
			.map((tie) => {
				const found = entryFor(system, tie);
				return found === null ? tie : entryTitle(found);
			});
		const as = old.length === 0 ? null : `as ${series(old)}`;
		const label =
			times > 0 ? { icon: 'check', said: here } : this.has(entry) ? { icon: 'equal', said: 'Same name on the sheet', brief: 'Same name' } : null;
		// An earlier one alone may be what this replaces, so it is no warning by itself.
		const apart = as !== null && times === 0 ? [`On the sheet ${as}`] : [];
		const itself = label === null ? [] : [as !== null && times > 0 ? `${here}, and ${as}` : label.said];
		return {
			label,
			earlier: as === null ? null : { icon: 'history', said: `On the sheet ${as}` },
			heard: [...apart, ...itself],
			warned: [...apart, ...itself.map((said) => `${said}, adds another`)],
		};
	}
}
