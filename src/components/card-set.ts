/*
 * Card set — an ordered set of named entries rendered as a strip of
 * cards (SPEC §4.2). Covers the six D&D abilities or Call of Cthulhu
 * characteristics, and a coin purse under the Currency entry; a single-entry
 * set is a lone card. One fenced block holds one entry per declared key,
 * matching the file model example in SPEC §3.1.
 */

import { referencesName } from '../formula/expression';
import { entryLabel } from '../formula/name-label';
import { readFenced, writeFenced } from '../parse/fenced';
import {
	CompareMark,
	ComponentConfig,
	ComponentDefinition,
	ReadResult,
	ScopeEntry,
	ScopeValues,
	showsOwnLabel,
} from '../types';
import { renderCardFace, toDerived } from './card-face';
import { mergeAddedParts } from './compare-merge';
import { stampComparePart } from './compare-part';
import { effectiveReading } from './effective-value';
import {
	memberGroupsFault,
	ownGroups,
	withGroups,
} from './member-groups';
import { modifierAccount } from './modifier-breakdown';
import { sampleNumber, sampleSeed } from './sample-values';

export interface CardSetEntry {
	/** Entry key in the fenced block, and the abbreviation on the card. */
	key: string;
	/** Full display name, e.g. "Strength" over "STR". */
	name?: string;
	/**
	 * The author's tight form of the name, as typed (`docs/features/published-name-labels.md`).
	 * Display text only, and never derived: absent, a tight surface draws the name whole.
	 */
	short?: string;
	/**
	 * The modifier groups this entry's number is in
	 * (`docs/features/table-row-modifier-target.md` D4). A set has no default:
	 * ruling 2 names only Table and Roster.
	 */
	groups?: string[];
}

export interface CardSetConfig extends ComponentConfig {
	type: 'card-set';
	/** The entries, in display order. */
	entries?: CardSetEntry[];
	/** Formula computed per entry; `value` is that entry's value. */
	derived?: string;
	/**
	 * What the value pill reads once modifiers are applied; `value` is the
	 * entry's stored value, as in `derived`. Blank leaves the pill the stored
	 * number, which is what every card did before this existed.
	 */
	effective?: string;
	/** Card flow. Defaults to horizontal. */
	direction?: 'horizontal' | 'vertical';
	hideLabel?: boolean;
	/** Where the set's name sits. Defaults to start. */
	labelAlign?: 'auto' | 'start' | 'center' | 'end';
	/**
	 * Card sizing: 'fill' (default) spreads cards across the width; 'fixed'
	 * sizes them one per grid unit of the component's width.
	 */
	sizing?: 'fill' | 'fixed';
	/**
	 * How fixed-width cards align. 'stretch' is a legacy value from when
	 * this field also carried the sizing choice; it reads as fill sizing.
	 */
	align?: 'stretch' | 'start' | 'center' | 'end';
	hideValue?: boolean;
	/** Prefix non-negative derived numbers with "+". Defaults to true. */
	signed?: boolean;
}

export interface CardSetData {
	/**
	 * Raw values by fenced key. On read this holds every entry; on write
	 * only the entries present are touched, so an edit reported as a
	 * single-key delta can never clobber sibling values with a stale
	 * snapshot — even if two commits race one rebuild.
	 */
	values: Record<string, string>;
}

/**
 * What Alignment's and Label position's menus call the three edges, one map for
 * both so the two menus cannot name the same edge two ways.
 */
const ALIGN_LABELS = { start: 'Start', center: 'Center', end: 'End' } as const;

export const cardSet: ComponentDefinition<CardSetConfig, CardSetData> = {
	type: 'card-set',
	description: 'A row of cards, one per named value, under one heading and one shared formula.',
	storage: 'fenced',
	formulaFields: ['derived', 'effective'],
	configFields: [
		{
			key: 'entries',
			kind: 'entries',
			// The card draws the entry's key as its abbreviation, which is not
			// the Short: said here, since only this list's items have a card.
			shortLabel: { also: 'The card shows the key.' },
			label: 'Entries',
			// The set's own words for its two columns. Held here rather than in
			// the editor's list field, which serves three vocabularies now and
			// must not know which one it is drawing (docs/PATTERNS.md §1).
			entryColumns: [
				{ key: 'key', heading: 'Key' },
				{ key: 'name', heading: 'Full name' },
			],
			addressesEntry: { fence: 'section' },
			memberGroups: {
				description:
					"An entry's own groups are the ones its number is in. A modifier aimed at any of them changes that entry, and its breakdown names the group.",
			},
			description:
				'Each key is the entry\'s name in the note and is shown on its card, as an abbreviation where the entry has a "Full name". Order is display order. Renaming a key moves that entry in every note on this layout.',
		},
		{
			key: 'derived',
			kind: 'formula',
			label: 'Derived',
			description:
				'A formula worked out for each entry, reading that entry\'s value as "value", such as floor((value - 10) / 2). Its result is each card\'s large number, and the value moves to a small field under it.',
		},
		{
			key: 'effective',
			kind: 'formula',
			label: 'Effective value',
			description:
				'What each stored value shows once modifiers apply, such as value + mod.self. Focusing a field shows the stored number again, so typing always changes the stored number.',
		},
		{
			key: 'direction',
			group: 'Appearance',
			kind: 'select',
			label: 'Direction',
			description: '"Horizontal" sets the cards side by side, and "Vertical" stacks them one above another.',
			options: ['horizontal', 'vertical'],
			optionLabels: { horizontal: 'Horizontal', vertical: 'Vertical' },
		},
		{
			key: 'sizing',
			group: 'Appearance',
			kind: 'select',
			label: 'Card sizing',
			description:
				'"Fill" spreads the cards across the component\'s width. "Fixed" gives each card one grid column\'s width, or 110px in a vertical set, and "Alignment" places them.',
			options: ['fill', 'fixed'],
			optionLabels: { fill: 'Fill', fixed: 'Fixed' },
		},
		{
			key: 'align',
			group: 'Appearance',
			kind: 'select',
			label: 'Alignment',
			description: 'Where in the component the fixed-width cards gather: at the "Start", "Center" or "End". The set\'s name follows it while "Label position" is "Auto".',
			options: ['start', 'center', 'end'],
			optionLabels: ALIGN_LABELS,
			visibleWhen: { key: 'sizing', equals: 'fixed' },
		},
		{
			key: 'hideLabel',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Hide label',
			description: "Leaves the set's name off the sheet.",
			default: false,
		},
		{
			key: 'labelAlign',
			group: 'Appearance',
			kind: 'select',
			label: 'Label position',
			description:
				'Where the set\'s name sits above the cards. "Auto" follows the cards\' "Alignment", or the start while the cards fill the width.',
			// "auto" is the first option, and the editor stores a config key
			// only when it differs from the first — so the absent key means
			// "follow the cards", and picking "start" stores "start" and
			// pins it there. Without a name for the default, choosing start
			// would delete the key and render as auto, leaving the dropdown
			// reading one thing and the sheet showing another.
			options: ['auto', 'start', 'center', 'end'],
			optionLabels: { auto: 'Auto', ...ALIGN_LABELS },
		},
		{
			key: 'hideValue',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Hide values',
			description: 'Shows only the "Derived" results. Does nothing without it, since the values are then the only numbers on the cards.',
			default: false,
		},
		{
			key: 'signed',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Signed',
			description: 'Shows a "+" before each derived number of 0 or more.',
			default: true,
		},
	],
	/*
	 * A currency block is this component with its denominations as entries,
	 * and SPEC §13 checked it against Table before settling there. Five declared
	 * rows with a number column store and publish the same five numbers and are
	 * the wrong shape for them: a row's apparatus buys nothing where a
	 * denomination is a name and a count, and a name column would only repeat the
	 * abbreviation the card already is. The one thing Table adds is a total, and
	 * a total is the wrong arithmetic — copper plus gold is a quantity of nothing.
	 *
	 * Nothing here says `direction: 'horizontal'`. Horizontal is what the absent
	 * key already means, and PATTERNS §8 leaves a value matching its default out
	 * of the config; a layout file is hand-edited and shared, so an entry that
	 * writes down defaults writes noise into every layout that uses it. `derived`
	 * is absent for the same kind of reason and a stronger one: a coin is a
	 * count, not a score with a modifier under it.
	 */
	palette: [
		{
			name: 'Currency',
			description: 'Coins as one card per denomination, each a value a formula can read.',
			config: {
				entries: [
					{ key: 'CP', name: 'Copper' },
					{ key: 'SP', name: 'Silver' },
					{ key: 'EP', name: 'Electrum' },
					{ key: 'GP', name: 'Gold' },
					{ key: 'PP', name: 'Platinum' },
				],
			},
		},
	],

	/*
	 * What the component picker draws for a bare Card set, whose empty config
	 * holds no entries and so draws its heading over nothing. Filler keys rather
	 * than a game's — `STR` here would put a D&D sheet in the catalog — and three
	 * of them, so the strip reads as a row of cards. Never inserted: choosing the
	 * type still writes an empty config, which is why the picker labels this.
	 */
	example: {
		entries: [{ key: 'Entry 1' }, { key: 'Entry 2' }, { key: 'Entry 3' }],
	},

	/*
	 * One number per declared entry, under the layout's own keys, each different
	 * from its neighbour — six abilities all reading 10 make
	 * `floor((value - 10) / 2)` look broken, which is the one thing an author
	 * looking at a strip of cards is checking.
	 *
	 * A key the fenced block cannot hold is left out rather than written and lost.
	 * This component has no config guard of its own — an unmapped entry simply
	 * does not render — so the check the file format needs is made here, where a
	 * body is about to be written: a colon separates key from value in the block,
	 * so a key holding one would round-trip as a different entry.
	 *
	 * No entries names nothing to fill, so the body is empty and the strip draws
	 * exactly as it does today.
	 */
	sample(config): string {
		const updates = new Map<string, string>();
		// From this component's own seed rather than from zero, so two strips in
		// one layout do not hold the same six numbers. The run is consecutive
		// either way, which is what keeps neighbouring cards unequal.
		const seed = sampleSeed(config.id);
		(config.entries ?? []).forEach((entry, index) => {
			const key = (entry.key ?? '').trim();
			if (key === '' || /[:\r\n]/.test(key)) return;
			updates.set(key, String(sampleNumber(seed + index)));
		});
		return updates.size === 0 ? '' : writeFenced(null, updates);
	},

	read(body, config): ReadResult<CardSetData> {
		// An entry's `groups` that is not a list of names refuses the set (D6).
		const grouped = memberGroupsFault(config.entries);
		if (grouped !== null) return { ok: false, error: grouped };
		const parsed = readFenced(body);
		if (!parsed.ok) return parsed;
		// No fence yet: editable empty cards, not an error.
		if (parsed.values === null) return { ok: true, data: null };
		return { ok: true, data: { values: Object.fromEntries(parsed.values) } };
	},

	scopeValues(data, config): ScopeValues {
		// One name per entry, `abilities.DEX`, carrying what the card
		// shows — the modifier where a `derived` exists, the score where it
		// does not. The score stays reachable as `abilities.DEX.value`.
		//
		// Only the entries the layout declares are published: an entry
		// the layout does not map does not render either, and a formula
		// should not be able to reach what the sheet cannot show.
		const named: Record<string, ScopeEntry> = {};
		for (const entry of config.entries ?? []) {
			const raw = data?.values[entry.key];
			named[entry.key] = withGroups(
				{
					// The entry's name for a reader, never its key: the key is
					// the card's abbreviation and stays so (published-name-labels).
					...entryLabel(entry.name, entry.short),
					value: raw,
					display:
						config.derived === undefined
							? undefined
							: { field: 'derived', scope: { value: raw ?? '' } },
				},
				ownGroups(entry.groups),
			);
		}
		return { named };
	},

	write(data, body): string {
		return writeFenced(body, new Map(Object.entries(data.values)));
	},

	/*
	 * Each card is a box of its own, so a compare marks only the cards whose
	 * stored value differs, keyed by the fenced key they are stamped with, and
	 * never a derived number (`docs/features/snapshot-compare.md` § The marks).
	 * **A card only today's layout declares is merged in**, empty and dimmed,
	 * where today's list puts it: a card set has no per-card formula, so there
	 * is nothing of it to take off, and its value is absent from the snapshot,
	 * so it draws empty with no special case.
	 */
	compare(then, now, frozen, today) {
		const marks: CompareMark[] = [];
		for (const entry of frozen.entries ?? []) {
			const was = then?.values[entry.key] ?? '';
			const is = now?.values[entry.key] ?? '';
			if (was !== is) marks.push({ part: entry.key, kind: 'changed', now: is });
		}
		const { merged, added } = mergeAddedParts(
			frozen.entries ?? [],
			today.entries ?? [],
			(entry) => entry.key,
			(entry) => entry,
		);
		for (const key of added) marks.push({ part: key, kind: 'layout-added', now: null });
		return {
			drawConfig: added.length === 0 ? frozen : { ...frozen, entries: merged },
			draw: then,
			marks,
		};
	},

	render(container, config, data, context): void {
		container.replaceChildren();
		// The box this set was placed in becomes a column the strip can take the
		// rest of, so the cards reach the cell's foot when a neighbour makes the
		// row taller than they need (SPEC §8). A class on the container, as an
		// open Table stamps one, because the strip is not the container's only
		// child: the label sits above it.
		container.classList.add('sheetsmith-card-set-host');

		// Legacy layouts carried sizing inside align ('stretch' meant fill,
		// any alignment meant fixed); an explicit sizing wins when present.
		const sizing =
			config.sizing ??
			(config.align === 'start' ||
			config.align === 'center' ||
			config.align === 'end'
				? 'fixed'
				: 'fill');
		const alignment =
			sizing === 'fixed' &&
			(config.align === 'center' || config.align === 'end')
				? config.align
				: 'start';

		// The set's name is authored data; the sheet drops it only where the
		// layout said to, or where a container above has already shown it.
		if (showsOwnLabel(config, context)) {
			const label = container.createDiv('sheetsmith-card-set-label');
			// A heading belongs over the thing it heads. Left unset it follows
			// the cards, so centred cards do not sit under a name pinned to the
			// far left; setting it explicitly overrides that. Only a non-default
			// position carries a class, as with the cards.
			// Absent or explicitly auto follows the cards; anything else pins
			// the heading where the layout put it, "start" included.
			const labelAlign =
				config.labelAlign === undefined || config.labelAlign === 'auto'
					? alignment
					: config.labelAlign;
			if (labelAlign === 'center' || labelAlign === 'end') {
				label.classList.add(`sheetsmith-card-set-label-${labelAlign}`);
			}
			label.textContent = config.label;
		}

		const strip = container.createDiv('sheetsmith-card-set');
		// Aligned modes size cards so one card spans one grid unit, keeping
		// rows in step with the sheet grid whatever the pane width is.
		strip.style.setProperty(
			'--sheetsmith-card-set-per-row',
			String(config.position.width),
		);
		if (config.direction === 'vertical') {
			strip.classList.add('sheetsmith-card-set-vertical');
		}
		if (sizing === 'fixed') {
			strip.classList.add(`sheetsmith-card-set-align-${alignment}`);
		}

		const values = data?.values ?? {};
		const signed = config.signed !== false;
		// Hiding the value only makes sense when a derived remains to show;
		// otherwise the config would permit a card with nothing in it.
		const showValue = config.hideValue !== true || config.derived === undefined;
		// See Card: only a formula reading the entry's own value goes
		// blank when that value is missing.
		const needsValue =
			config.derived !== undefined && referencesName(config.derived, 'value');
		/*
		 * One formula per entry, so the name it becomes is per entry too:
		 * `abilities.DEX`, which is what makes `mod.self` mean DEX's own slot and
		 * not the strip's. This is the case that needed a relative spelling at
		 * all — no name inside `derived` can say which entry it is running for, so
		 * without `mod.self` the six ability scores could not be modified.
		 */
		/**
		 * One entry's derived, and the number behind it. Card's own pair, per entry
		 * and for its reason: the face shows the number and the breakdown's total
		 * line has to *be* it wherever an override applies, rather than recomputing
		 * an override this entry may not have taken.
		 */
		const derivedFor = (key: string) => (raw: string) => {
			const name = `${config.id}.${key}`;
			// An empty value is a blank, not a broken formula.
			if (needsValue && raw.trim() === '') {
				return { value: null, face: { text: '—', unresolved: false } };
			}
			const resolved = context.resolveField('derived', { value: raw }, name);
			return {
				value: typeof resolved === 'number' ? resolved : null,
				face: toDerived(resolved, signed, () =>
					context.explainField?.('derived', { value: raw }, name) ?? null,
				),
			};
		};
		const deriveFor = (key: string) => (raw: string) =>
			derivedFor(key)(raw).face;
		/**
		 * What an entry's pill reads at rest, or undefined to leave it the stored
		 * number.
		 *
		 * The reading is `effective-value.ts`', shared with Card — four policies
		 * rather than one behaviour, so §1's one-step tier extracts on the second
		 * consumer. What is this component's own is the *name*: an entry publishes
		 * under `<id>.<key>`, which is what a formula's `mod.self` resolves against,
		 * and no absolute name inside one formula run per entry could say which
		 * entry it is running for (SPEC §5).
		 */
		const effectiveFor = (key: string, raw: string): string | undefined =>
			effectiveReading(
				config.effective,
				raw,
				`${config.id}.${key}`,
				context.resolveField,
			);
		for (const entry of config.entries ?? []) {
			/** What the note says for this entry, which is what its breakdown is about. */
			const stored = derivedFor(entry.key)(values[entry.key] ?? '');
			const account = modifierAccount(
				context.modifiers?.breakdown(`${config.id}.${entry.key}`),
				stored.value,
			);
			const card = strip.createDiv();
			// The place a compare marks this card by, and where its name sits.
			stampComparePart(card, entry.key);
			renderCardFace(card, {
				title: entry.name ?? entry.key,
				publishes: `${config.id}.${entry.key}`,
				abbreviation:
					entry.name !== undefined && entry.name !== entry.key
						? entry.key
						: undefined,
				value: showValue
					? {
							current: values[entry.key] ?? '',
							shown: effectiveFor(entry.key, values[entry.key] ?? ''),
							// Delta, not snapshot: writing only this key
							// cannot revert a sibling's fresher edit.
							onCommit: (next) =>
								context.onChange({
									values: { [entry.key]: next },
								}),
						}
					: undefined,
				derived:
					config.derived === undefined
						? undefined
						: {
								...stored.face,
								compute: deriveFor(entry.key),
								// Per entry, like the formula above it: pushing at
								// `abilities.DEX` moves DEX and leaves STR alone, and
								// the breakdown on DEX's card lists DEX's own rows.
								// The entry's own number goes with it, so the total
								// line under an override is the number on that card's
								// face rather than a second answer to it.
								modifiers: account.arithmetic ? account.text : null,
							},
				// For a stopped modifier alone: a Card set draws no notes, so none is
				// ever listed here and every other entry keeps its face.
				notes: account,
			});
		}
	},
};
