/*
 * Card — one named value on a single card (SPEC §4.2). Covers armour class,
 * initiative, speed, passive perception: the standalone numbers a sheet is
 * littered with, each with a qualifier the number itself cannot carry
 * ("chain mail, shield", "ft.").
 *
 * The card shows the label, the value, and the note line. The storage key is
 * config, not display: it names the entry in the note's sheet block so hand
 * editing reads well, and it never appears on the card.
 *
 * **It is also the dropdown, and that is why there is no Field component**
 * (SPEC §13). A labelled text or number value was already this, with the note
 * line hidden; the only thing Field carried that a Card did not was a closed
 * set of choices, which is the `options` list below. Declaring any is what
 * makes the value a menu, so nothing here says which control to draw — the
 * layout already said it by listing choices or not. Text against number needs
 * no setting either: the arrow keys step a value that is a number and move the
 * caret in one that is not, so the kind is a property of what is stored.
 */

import { referencesName } from '../formula/expression';
import { refoldChoice } from '../formula/modifier-choices';
import { fencedKeyProblem, readFenced, writeFenced } from '../parse/fenced';
import {
	ChoiceShape,
	ComponentConfig,
	ComponentDefinition,
	ReadResult,
	ScopeValues,
	showsOwnLabel,
} from '../types';
import { renderCardFace, toDerived } from './card-face';
import { effectiveReading } from './effective-value';
import { groupsFault, ownGroups, withGroups } from './member-groups';
import {
	choiceAccountText,
	choiceOwnDescription,
	choiceOwnNowLine,
	modifierAccount,
	modifiersOnName,
	stoppedIn,
} from './modifier-breakdown';
import { DoorPart, doorText } from './state-ring';
import { sampleNumber, sampleSeed, sampleText } from './sample-values';
import { wholeMark } from './compare-whole';

/**
 * SPEC §3.1: single-value components store their value under `value`, so
 * hand-editing any of them looks the same. A layout may override it with a
 * key that reads better in the file, e.g. `AC`. It changes the note only;
 * formulas reference the component's id, never its storage key.
 */
const DEFAULT_KEY = 'value';

/** Entry holding the note line. Fixed, so no configured key can collide. */
const NOTE_KEY = 'note';

/**
 * One choice a card's value may hold (SPEC §2).
 *
 * The `value` is what the note stores and what a formula reads; the `label`
 * is what the card shows, and is unreachable from a formula. So a choice
 * worth arithmetic stores the number and shows the word — `2` labelled
 * "Expertise" — and a list of plain words needs no labels at all.
 */
export interface CardOption {
	value: string;
	label?: string;
}

export interface CardConfig extends ComponentConfig {
	type: 'card';
	/** Entry key in the fenced block. Defaults to `value`. Never displayed. */
	key?: string;
	/**
	 * Choices for the value. Declaring any is what makes the card a dropdown
	 * over them rather than a field, so there is no setting saying which
	 * control it wears (SPEC §4.2).
	 */
	options?: CardOption[];
	/** Formula computed from the stored value, which it reads as `value`. */
	derived?: string;
	/**
	 * What the value pill reads once modifiers are applied; `value` is the
	 * stored value, as in `derived`. Blank leaves the pill the stored number,
	 * which is what every card did before this existed.
	 */
	effective?: string;
	/** Hint shown while the note line is empty. */
	notePlaceholder?: string;
	groups?: string[];
	hideLabel?: boolean;
	hideValue?: boolean;
	hideNote?: boolean;
	/** Prefix non-negative derived numbers with "+". Defaults to true. */
	signed?: boolean;
}

export interface CardData {
	/**
	 * Raw stored value. Absent means "not part of this change": an edit is
	 * reported as a delta of the one field the user touched, so a commit
	 * racing a rebuild can never write back a stale sibling field.
	 */
	value?: string;
	/** The note line. Absent follows the same rule; empty clears it. */
	note?: string;
}

/**
 * The fenced entry key for the value, or the reason it cannot be one. Both
 * checks guard the file format rather than taste: a colon is what separates
 * key from value in the block, and `note` is already spoken for.
 */
function valueKey(config: CardConfig): { key: string } | { error: string } {
	const key = (config.key ?? '').trim();
	if (key === '') return { key: DEFAULT_KEY };
	const problem = fencedKeyProblem(key);
	if (problem !== null) {
		return { error: `The key ${problem}. Rename it under Key in the layout editor.` };
	}
	if (key === NOTE_KEY) {
		return { error: `The key "${NOTE_KEY}" is reserved for the note line.` };
	}
	return { key };
}

/**
 * The card's choices, or the reason they cannot be a menu. Same shape as
 * `valueKey` above, and both checks are about the file rather than about
 * taste: a value is what the note stores, and a `<select>` holding one value
 * twice cannot say which line was chosen, so the card could not round-trip
 * its own control.
 *
 * No options is not an error and not a dropdown — it is the field a Card has
 * always been.
 */
function optionList(
	config: CardConfig,
): { options: CardOption[] } | { error: string } {
	const options: CardOption[] = [];
	const seen = new Set<string>();
	for (const option of config.options ?? []) {
		// Trimmed because the fenced block's own values are: a stored value
		// arrives from `readFenced` with its spaces gone, so an option holding
		// them could never match one — the reader would choose it, the note
		// would store it trimmed, and the next render would show it as a value
		// the layout no longer offers.
		const value = (option.value ?? '').trim();
		if (value === '') {
			return {
				error: 'Every option needs a value, because the value is what the note stores. A label may be left blank; an option with none shows its value.',
			};
		}
		if (seen.has(value)) {
			return {
				error: `Two options share the value "${value}". Give each option a value of its own; only the labels may repeat.`,
			};
		}
		seen.add(value);
		options.push(option.label === undefined ? { value } : { value, label: option.label });
	}
	return { options };
}

/**
 * The choices the card draws its value with, or the first reason it cannot be
 * drawn at all. Both faults are the file's rather than taste's, and both are
 * reported on this card alone (SPEC §10).
 *
 * The key is checked first: a card that cannot store its value has nothing for
 * a menu to choose, and one error at a time is what the card has room to say.
 * Held together in one place because `render` and `scopeValues` have to agree
 * about it — a card that cannot draw its own control must not publish a name
 * the rest of the sheet would then be built on.
 */
function drawableCard(
	config: CardConfig,
): { options: CardOption[] } | { error: string } {
	const entry = valueKey(config);
	if ('error' in entry) return entry;
	// A `groups` that is not a list of names refuses the card, on D6 of
	// `docs/features/table-row-modifier-target.md`: derived membership is refused.
	const grouped = groupsFault(config.groups);
	if (grouped !== null) return { error: grouped };
	return optionList(config);
}

/**
 * What a modifier choosing this card's option sees of it, or undefined where it
 * offers nothing to choose (`docs/features/text-value-modifiers.md` D2): a card
 * with options whose value is shown. A hidden-value dropdown draws no control,
 * so it has nowhere to show what was chosen or to carry the door.
 */
function choiceShape(
	config: CardConfig,
	options: readonly CardOption[],
): ChoiceShape | undefined {
	if (options.length === 0 || !valueShown(config)) return undefined;
	return {
		label: config.label,
		options: options.map((option) => ({ value: option.value, label: option.label || option.value })),
	};
}

/**
 * Whether the card draws its stored value. Hiding the value only makes sense
 * while a derived remains to show; otherwise the config would permit a card
 * with nothing in it, so a hidden value with no derived is drawn anyway.
 *
 * One predicate with two readers — `render` draws by it and `configName` names
 * by it — because a card the editor calls Computed while the sheet draws its
 * value would be the name describing a card that is not on the page
 * (PATTERNS §1: a predicate is extracted on its second consumer).
 */
function valueShown(config: CardConfig): boolean {
	return config.hideValue !== true || config.derived === undefined;
}

export const card: ComponentDefinition<CardConfig, CardData> = {
	type: 'card',
	description: 'One labeled value on a card, with an optional derived number and a note line.',
	storage: 'fenced',
	formulaFields: ['derived', 'effective'],
	configFields: [
		{
			key: 'key',
			kind: 'text',
			label: 'Key',
			// `whenBlank` is `DEFAULT_KEY` itself rather than a second spelling of
			// it: a blank field stores under `value`, so that is the name a
			// rename off the default has to move in every note.
			addressesEntry: { fence: 'section', whenBlank: DEFAULT_KEY },
			description:
				'The key the value is stored under in the character note, such as "AC", or "value" when left blank. The card does not show it, and formulas read the component\'s ID instead. Renaming it moves the value in every note on this layout.',
		},
		{
			key: 'options',
			kind: 'entries',
			label: 'Options',
			entryColumns: [
				// The value is the word here and the label is usually blank,
				// which is the opposite of a Card set's key and full name.
				{ key: 'value', heading: 'Value', wide: true },
				{ key: 'label', heading: 'Label' },
			],
			description:
				'Turns the value into a dropdown over these choices. The note stores the value and formulas read it, while the card shows the label where there is one. For arithmetic, store a number and label it, such as 2 labeled "Expertise".',
		},
		{
			key: 'derived',
			kind: 'formula',
			label: 'Derived',
			description:
				'A formula worked out from the stored value, which it reads as "value", such as 10 + value. Its result is the card\'s large number, and the stored value moves to a small field under it.',
		},
		{
			key: 'effective',
			kind: 'formula',
			label: 'Effective value',
			description:
				'What the stored value shows once modifiers apply, such as value + mod.self. Focusing the field shows the stored number again, so typing always changes the stored number. Ignored on a card with "Options".',
		},
		{
			key: 'notePlaceholder',
			kind: 'text',
			label: 'Note hint',
			description:
				'Shown while the note line is empty, such as "ft." on a speed card.',
		},
		{
			key: 'groups',
			kind: 'groups',
			label: 'Modifier groups',
			description:
				"The groups this card's number is in. A modifier aimed at any of them changes this number, and its breakdown names the group.",
		},
		{
			key: 'hideLabel',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Hide label',
			description:
				'Leaves the label off the card. The key is not shown either, so the card has no visible name, which suits only a card under a heading that already names it.',
			default: false,
		},
		{
			key: 'hideValue',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Hide value',
			description: 'Shows only the "Derived" result. Does nothing without it, since the value is then the only number on the card.',
			default: false,
		},
		{
			key: 'hideNote',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Hide note',
			description:
				'Leaves the note line off the card, and keeps its stored text. On a dropdown, the note line holds the detail a choice cannot carry.',
			default: false,
		},
		{
			key: 'signed',
			group: 'Appearance',
			kind: 'boolean',
			label: 'Signed',
			description: 'Shows a "+" before a derived number of 0 or more.',
			default: true,
		},
	],
	/*
	 * A dropdown is this component with a list of options, and it is the entry
	 * that kept Field out of the catalog (SPEC §13). Nobody wanting a dropdown
	 * looks for a component called Card — Checkbox's argument on Track exactly —
	 * while somebody wanting a labelled Name or Race lands here by the
	 * component's own description, which is why *Field* earns no entry and this
	 * does.
	 *
	 * Two placeholder options rather than none, because declaring options is
	 * the only thing that makes the card a dropdown: an entry prefilling an
	 * empty list would produce a plain text card and the menu line would have
	 * lied. Values and no labels, because words are the ordinary case (Race,
	 * Alignment, Heritage) and an author editing one column beats one clearing
	 * two. It does not prefill `hideNote`: the note line is the Blades case —
	 * a heritage is a closed choice plus a written detail — and hiding it is one
	 * checkbox for the cards that do not want it.
	 *
	 * **Computed** is the same argument a second time: a read-only number fed
	 * entirely by a formula is this component with its value hidden, and nobody
	 * wanting a spell save DC looks for it behind **Hide value**, whose own
	 * description only means something once the author knows a derived exists.
	 * It was §4.2's Computed component, withdrawn because every part of it was a
	 * Card (docs/features/computed-palette-entry.md).
	 *
	 * The formula is `0`, and it is the one prefill whose choice matters. It
	 * reads no `value`, since a hidden value a formula reads draws `—` for ever
	 * with nothing to type it into; it resolves on any layout, so the fresh card
	 * and the picker's preview draw a number rather than `?`; and it names no
	 * system's vocabulary and is no system's constant, where `10` or `8` would be
	 * one game's rule. The note is hidden because it is the one control left that
	 * writes, and `signed` is off because a DC or a coin total reads `15`, not
	 * `+15` — a signed number is a modifier, which is a Card with its value shown.
	 */
	palette: [
		{
			name: 'Dropdown',
			description: 'A value chosen from a closed list of options.',
			config: {
				options: [{ value: 'First choice' }, { value: 'Second choice' }],
			},
		},
		{
			name: 'Computed',
			description: 'A read-only number worked out by a formula from values elsewhere on the sheet.',
			config: { derived: '0', hideValue: true, hideNote: true, signed: false },
		},
	],

	/*
	 * A card with options is a dropdown, so the editor says so rather than
	 * telling an author who chose **Dropdown** that they have a Card. Derived
	 * from the config and never stored: clear the last option and it is a Card
	 * again, which is exactly what the card then is.
	 *
	 * Not a second component type. The two share a `read`, a `write`, a
	 * `scopeValues`, a note format and a card face, which is a copy rather than
	 * a component (SPEC §13, PATTERNS §1) — what differs is the control and the
	 * word for it, and this is the word.
	 *
	 * A card whose value is hidden behind a derived is a **Computed**, and
	 * Computed wins where both hold: hiding the value hides the menu with it, so
	 * a card with options and a hidden value draws no dropdown, and the name is
	 * for what the card is on the page. Clear the **Derived** field and the value
	 * comes back, and the name goes back with it. A hidden value over a derived
	 * that reads `value` is still a Computed — the card reads `—`, which is the
	 * configuration the author wrote.
	 */
	configName(config): string | null {
		if (!valueShown(config)) return 'Computed';
		return (config.options?.length ?? 0) > 0 ? 'Dropdown' : null;
	},

	/*
	 * A number under the author's own key, and a note line under the fixed one.
	 *
	 * **A dropdown samples its own first choice** rather than a number, because
	 * the choices are the author's vocabulary and a value the list does not hold
	 * is a state no character can be in — the pill would show a stored value the
	 * menu has no line for, which is a real rendering and the wrong thing to be
	 * looking at while judging a layout. Already trimmed by `optionList`, which is
	 * what the note would store anyway.
	 *
	 * **The note line is filled unless the layout hides it.** A card's note is
	 * usually the widest thing on it, so leaving it empty would hide exactly the
	 * overflow this preview exists to reveal; hiding it is the author saying they
	 * do not want that line, and filling it anyway would be sampling a card the
	 * sheet does not draw.
	 *
	 * A config this component would refuse fills nothing: `read` reports the
	 * config error from the same call either way, and a body written under a key
	 * that cannot be stored would be a second thing wrong on one card.
	 */
	sample(config): string {
		const entry = valueKey(config);
		if ('error' in entry) return '';
		const drawable = optionList(config);
		if ('error' in drawable) return '';
		/*
		 * **The first choice §2 can be read through, and the first choice
		 * otherwise.** Two rules meet on a dropdown and this is where they are
		 * adjudicated: a sample must hold a value the list offers, because a
		 * stored value the menu has no line for is a state no character can be in;
		 * and a sampled number must never be 0 or 1, because a formula reading it
		 * has to visibly be doing arithmetic. A proficiency dropdown offering
		 * `0, 1, 2` under `abilities.DEX + value * 2` breaks the second at its
		 * first option — the multiplication draws as though it were not there.
		 *
		 * So an option worth reading is preferred and the first is the fallback,
		 * which is the right way round: a value the list does not hold is *wrong*,
		 * and a value of 0 is merely uninformative. A list of words skips nothing,
		 * since a word is neither 0 nor 1.
		 */
		const readable = (option: CardOption): boolean => {
			const value = Number(option.value.trim());
			return !(value === 0 || value === 1);
		};
		const chosen = drawable.options.find(readable) ?? drawable.options[0];
		const updates = new Map<string, string>([
			[
				entry.key,
				chosen === undefined
					? // Keyed to this card's own id, because a card sees only its own
						// config: unseeded, every plain Card in a layout holds the first
						// number of the sequence, and six cards all reading 14 is the
						// failure the sequence exists to prevent.
						String(sampleNumber(sampleSeed(config.id)))
					: chosen.value,
			],
		]);
		// The note line stays at the first index, and that is not an oversight:
		// an index counts position within a run, a card's note is a run of one,
		// and "Note 7" on a lone line would be a position in nothing. The
		// distinctness rule is about numbers a formula reads; this is filler text.
		if (config.hideNote !== true) updates.set(NOTE_KEY, sampleText('Note', 0));
		return writeFenced(null, updates);
	},

	read(body, config): ReadResult<CardData> {
		const entry = valueKey(config);
		if ('error' in entry) return { ok: false, error: entry.error };
		const grouped = groupsFault(config.groups);
		if (grouped !== null) return { ok: false, error: grouped };
		const parsed = readFenced(body);
		if (!parsed.ok) return parsed;
		// No fence yet: an editable empty card, not an error.
		if (parsed.values === null) return { ok: true, data: null };
		const data: CardData = {};
		const value = parsed.values.get(entry.key);
		if (value !== undefined) data.value = value;
		const note = parsed.values.get(NOTE_KEY);
		if (note !== undefined) data.note = note;
		// Entries under any other key are left where they are, untouched.
		return { ok: true, data };
	},

	scopeValues(data, config): ScopeValues {
		// A Card is one value, so it answers to its bare id: `armour_class`,
		// carrying what the card shows. The configured key names the entry
		// in the file, not the reference — a formula should not have to know
		// how the note is spelled.
		//
		// A chosen option publishes its value and never its label: the layout
		// wrote the mapping down, so the value is the meaning and the label is
		// its presentation (SPEC §5). Nothing here changes for it.
		const drawable = drawableCard(config);
		if ('error' in drawable) return {};
		const choice = choiceShape(config, drawable.options);
		// The groups this card's number is in, on its one name (D4).
		const groups = ownGroups(config.groups);
		if (choice === undefined) {
			return {
				self: withGroups(
					{
						value: data?.value,
						display:
							config.derived === undefined
								? undefined
								: { field: 'derived', scope: { value: data?.value ?? '' } },
					},
					groups,
				),
			};
		}
		/*
		 * **A dropdown a modifier may choose for** (`docs/features/text-value-modifiers.md`
		 * D2, D6). Its bare name is the chosen option: folded by the name table
		 * where the card has no `derived`, and through `compute` where it has one,
		 * since the derived reads the chosen option as `value` and only this card
		 * knows that. The evaluation is the one `display` ran — the same field,
		 * the same published name, the same phase — so the slot, `accepting` and
		 * `marked` are what they were, and every change aimed at the card with an
		 * amount keeps its meaning (D1).
		 */
		if (config.derived === undefined) {
			return { self: withGroups({ value: data?.value, choice }, groups) };
		}
		return {
			self: withGroups(
				{
					value: data?.value,
					choice,
					compute: (resolve, _state, read) => {
						const chosen = read === undefined ? data?.value : read(config.id, data?.value);
						return resolve('derived', { value: chosen === undefined ? '' : String(chosen) }, config.id, false);
					},
				},
				groups,
			),
		};
	},

	write(data, body, config): string {
		const entry = valueKey(config);
		// An unusable key fails read, so the sheet never offers an edit to
		// report; falling back beats throwing away the value if one arrives.
		const key = 'error' in entry ? DEFAULT_KEY : entry.key;
		const updates = new Map<string, string>();
		if (data.value !== undefined) updates.set(key, data.value);
		if (data.note !== undefined) updates.set(NOTE_KEY, data.note);
		return writeFenced(body, updates);
	},

	/*
	 * A card is one box, so it is marked whole: changed where its value or its
	 * note line differs, and tagged with the current value where only the value
	 * does (`docs/features/snapshot-compare.md` § The marks). It has no parts in
	 * its config to add since, so it draws its frozen config as it stands.
	 */
	compare(then, now, frozen) {
		const valueMoved = (then?.value ?? '') !== (now?.value ?? '');
		const noteMoved = (then?.note ?? '') !== (now?.note ?? '');
		return { drawConfig: frozen, draw: then, marks: wholeMark(valueMoved, noteMoved, now?.value ?? '') };
	},

	// The note mark at the label line's end, through `card-face.ts`
	// (`docs/features/modifier-notes.md`). The card's own note line is untouched.
	drawsNotes: true,

	render(container, config, data, context): void {
		container.replaceChildren();

		const drawable = drawableCard(config);
		if ('error' in drawable) {
			// A misconfigured component reports on itself; SPEC §10 keeps the
			// rest of the sheet rendering and editable.
			const error = container.createDiv('sheetsmith-error');
			error.textContent = drawable.error;
			return;
		}

		const face = container.createDiv('sheetsmith-card-single');

		const signed = config.signed !== false;
		const showValue = valueShown(config);
		const value = data?.value ?? '';
		/*
		 * **What a modifier chose for this dropdown**, or null where nothing did
		 * (`docs/features/text-value-modifiers.md`). Asked only of a card that
		 * declares a choice, so every other card asks nothing new.
		 */
		const chosen =
			choiceShape(config, drawable.options) === undefined
				? null
				: (context.modifiers?.choice?.(config.id, data?.value) ?? null);
		// Only a formula that actually reads this card's own value has
		// nothing to work with while the field is empty. One computed
		// entirely from elsewhere — an armour class off `abilities.DEX` —
		// resolves whether or not anything is stored here, and blanking it
		// would hide a working number.
		const needsValue =
			config.derived !== undefined && referencesName(config.derived, 'value');
		// A Card publishes its `derived` under its bare id, so that id is the name
		// this evaluation *becomes* — and passing it is what makes `mod.self` mean
		// this card's own slot. Forgetting it reads as 0 with nothing saying so
		// (`FieldResolver`), which is why `card.test.ts` drives it.
		/**
		 * The derived, and the number behind it.
		 *
		 * The pair rather than the text alone because two things need the number
		 * and only one of them needs it formatted: the face shows it, and the
		 * breakdown's total line has to *be* it wherever an override applies rather
		 * than recomputing an override the card may not have taken
		 * (`modifier-breakdown.ts`). One evaluation, read twice.
		 */
		const derivedFrom = (raw: string) => {
			// An empty value is a blank, not a broken formula.
			if (needsValue && raw.trim() === '') {
				return { value: null, face: { text: '—', unresolved: false } };
			}
			const resolved = context.resolveField('derived', { value: raw }, config.id);
			return {
				value: typeof resolved === 'number' ? resolved : null,
				face: toDerived(resolved, signed, () =>
					context.explainField?.('derived', { value: raw }, config.id) ?? null,
				),
			};
		};
		/*
		 * **The derived reads the chosen option** (D6): the card's derived is its
		 * bare name, which the rest of the sheet reads as the chosen option, and a
		 * name and the card it came from must not disagree. A refused choice draws
		 * `?` with its sentence, as a formula reading the name does. A choice the
		 * reader makes in the menu moves the stored value and not what a Sets
		 * draws, so the derived holds while a modifier chooses.
		 */
		const refused = chosen?.error ?? null;
		const unresolvable = (reason: string) => ({
			value: null,
			face: { text: '?', unresolved: true, reason },
		});
		const derivedAt = (raw: string) => {
			if (chosen === null) return derivedFrom(raw);
			const account = refoldChoice(chosen, raw.trim());
			return refused !== null ? unresolvable(refused) : derivedFrom(account.drawn);
		};
		/** What the note says, which is what the breakdown is about. */
		const stored = derivedAt(value);
		const deriveFrom = (raw: string) => derivedAt(raw).face;

		/**
		 * What the pill reads at rest, or undefined to leave it the stored number.
		 *
		 * The reading itself is `effective-value.ts`', shared with Card set, because
		 * what the two had in common was four *policies* and drift between two
		 * copies of a policy is the whole risk (PATTERNS §1). This used to say "Card
		 * set's own rule, for its own reason", which is that section's named trap:
		 * an agreement living in a comment is not one the next component can reuse.
		 *
		 * **A dropdown never gets one, and that rule stays here**, on the precedent
		 * `linked-text.ts` set by leaving a clip with its callers: Card set has no
		 * options, so the shared module never learns what one is. Its text is a
		 * label from a closed list, so a computed reading would be a word the list
		 * does not hold — `card-face.ts` ignores `shown` on that branch too, and
		 * this refuses to ask rather than relying on that.
		 */
		const effective =
			drawable.options.length > 0
				? undefined
				: effectiveReading(
						config.effective,
						value,
						config.id,
						context.resolveField,
					);

		/*
		 * **One account, two marks, each owed separately.** The underline and the
		 * derived's press follow the arithmetic alone, so a note-only account
		 * underlines no number nothing moved; the note mark follows the notes. Both
		 * open the same text, so where a value has both marks they open one
		 * popover. The note's number and not the draft's, as before: the breakdown
		 * is fixed for the life of a render.
		 */
		const account = modifierAccount(
			context.modifiers?.breakdown(config.id),
			stored.value,
		);
		/*
		 * **One door per card where a modifier chose its option** (D10): the
		 * read-only account's glyph in the note mark's corner, carrying the
		 * choice's part, the derived's arithmetic where it was pushed at too, and
		 * any note at the card's name — so the card draws no note mark beside it,
		 * since two `info` glyphs would be two doors onto one value's account.
		 * Parts are headed only where there is more than one. The derived keeps
		 * its underline and its own press either way.
		 */
		const door =
			chosen === null
				? undefined
				: {
						name: modifiersOnName(config.label, stoppedIn(chosen) + account.stopped),
						stopped: stoppedIn(chosen) + account.stopped,
						text: (raw: string) => {
							const pushed = context.modifiers?.breakdown(config.id);
							// The arithmetic alone: the notes follow every part, once.
							const arithmetic = account.arithmetic || account.stopped > 0
								? modifierAccount(pushed === undefined ? undefined : { ...pushed, notes: [] }, stored.value).text
								: null;
							const parts: DoorPart[] = [
								{ heading: 'Option', text: () => choiceAccountText(refoldChoice(chosen, raw)) },
								...(arithmetic === null ? [] : [{ heading: 'Total', text: () => arithmetic }]),
							];
							const notes = pushed?.notes ?? [];
							const noted =
								notes.length === 0
									? null
									: modifierAccount({ lines: [], override: null, total: 0, notes }, null).text;
							return noted === null ? doorText(parts) : `${doorText(parts)}\n\n${noted}`;
						},
						description: (raw: string) => choiceOwnDescription(refoldChoice(chosen, raw)),
					};
		renderCardFace(face, {
			title: config.label,
			// The strip of a container showing one child at a time has already
			// named this card, so the title goes while the accessible name stays.
			hideTitle: !showsOwnLabel(config, context),
			// A lone card has no row of siblings to keep on one baseline.
			reserveAbbreviation: false,
			publishes: config.id,
			value: showValue
				? {
						current: value,
						shown: effective,
						// Absent where the layout declared none, which is what
						// leaves the value a field. Hiding the value hides the
						// menu with it, the same trade the field already makes.
						options:
							drawable.options.length === 0 ? undefined : drawable.options,
						choice:
							chosen === null
								? undefined
								: {
										drawn: (raw) => refoldChoice(chosen, raw).drawn,
										marked: chosen.lines.length > 0 || chosen.error !== null,
										own: (raw) => choiceOwnDescription(refoldChoice(chosen, raw)),
										unshown: (raw) => {
											const now = refoldChoice(chosen, raw);
											// A Sets draws its option whatever the note holds, so no
											// choice in the menu moves what is drawn while one applies.
											return now.error === null && now.lines.length > 0 ? choiceOwnNowLine(now) : null;
										},
									},
						// Delta, not snapshot: committing the value cannot
						// revert a note edited moments earlier.
						onCommit: (next) => context.onChange({ value: next }),
					}
				: undefined,
			derived:
				config.derived === undefined
					? undefined
					: {
							...stored.face,
							compute: deriveFrom,
							// The lines and the total come from the sheet, which is
							// the only thing that knows what pushed at this name.
							// Empty where nothing did, and empty where the name
							// accepts no modifier — so a card can never draw a mark
							// for a modifier that is not being applied.
							//
							// The number goes with them, so the total line under an
							// override is the number on the face rather than a second
							// answer to what the override came to. The note's number
							// and not the draft's: the breakdown is fixed for the life
							// of a render, and an override makes the face independent
							// of the stored value anyway.
							modifiers: account.arithmetic ? account.text : null,
						},
			note:
				config.hideNote === true
					? undefined
					: {
							current: data?.note ?? '',
							placeholder: config.notePlaceholder,
							onCommit: (next) => context.onChange({ note: next }),
						},
			// The door carries the notes where there is one (D10).
			notes: door === undefined ? account : undefined,
			door,
		});
	},
};
