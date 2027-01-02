/*
 * Shared component contract (SPEC §4.1).
 *
 * Every component implements ComponentDefinition and nothing more. Nothing
 * outside a component may depend on a specific component type existing.
 */

/**
 * Frontmatter key marking a note as a character sheet and naming its layout.
 * This is the only property Sheetsmith requires on a character note.
 */
export const LAYOUT_KEY = 'sheet-layout';

/**
 * How a component stores its section. Fixed by type, never a user choice.
 *
 * `none` is a container (SPEC §4.1): it holds other components rather than a
 * value, so it has no section in the note, nothing reads it and nothing writes
 * it. Declared rather than left implicit in a `read` that always returns
 * nothing, because that is a claim only a reader of the component could check —
 * and it is what lets the sheet skip `getSection` and `read` for one, so a note
 * holding unmapped prose under a heading that happens to match a container's
 * label is never even looked at (SPEC §10).
 */
export type StorageKind = 'fenced' | 'markdown' | 'none';

/** Grid placement of a component within a layout. */
export interface GridPosition {
	col: number;
	row: number;
	width: number;
	height: number;
}

/**
 * Every key of a placement, in the order a form offers them, keyed on the type
 * so it cannot fall short of it.
 *
 * Two readers walk these four in order and neither can name them itself: the
 * parser validates one number per key, and the editor's panel mints one field
 * per key. A bare list spelled twice is `docs/PATTERNS.md` §1's one-step tier —
 * the only thing a guard test could assert is that the copies still hold the
 * same four — and it went from two spellings in one file to two in two when the
 * panel moved out, which is the drift nothing can see by reading either file.
 *
 * **A `Record` rather than an array, and that is the whole of why it looks like
 * this.** `readonly (keyof GridPosition)[]` is the obvious spelling and it only
 * rejects a typo: a four-element array satisfies it while `GridPosition` holds
 * five keys, so the fifth would be skipped by the parser and absent from the
 * form with nothing saying so. `Record<keyof GridPosition, number>` does not
 * compile until every key is named, which is §1's "where a type can carry the
 * guard instead, prefer that" — the same shape as the editor's
 * `Record<ColumnType, string>`, and for the same reason.
 *
 * The numbers are the order, read rather than assumed: `Object.keys` gives
 * insertion order for string keys, but relying on that would make the order a
 * property of how this object happens to be typed out.
 */
const POSITION_ORDER = {
	col: 1,
	row: 2,
	width: 3,
	height: 4,
} satisfies Record<keyof GridPosition, number>;

/**
 * The four keys of `GridPosition`, in the order a form offers them.
 *
 * `readonly`, like `EDITOR_OWNED_KEYS` below and for the same reason: a shared
 * vocabulary two modules iterate is one that neither may edit. The `satisfies`
 * above guards what the list *contains* at compile time and says nothing about a
 * reader calling `.reverse()` or `.push()` on it, which is a way to drift the one
 * copy this export exists to prevent — measured, not assumed: appending
 * `GRID_POSITION_KEYS.reverse()` to a consumer compiled before this annotation
 * and does not after. It cannot be `as const` where its sibling can, because it
 * is derived from the `Record` rather than written out, and that derivation is
 * what carries the completeness guard.
 */
export const GRID_POSITION_KEYS: readonly (keyof GridPosition)[] = (
	Object.keys(POSITION_ORDER) as (keyof GridPosition)[]
).sort((a, b) => POSITION_ORDER[a] - POSITION_ORDER[b]);

/** Reset behaviour for stateful components (SPEC §6). */
export interface ResetBinding {
	/** Name of the layout-defined trigger this component responds to. */
	trigger: string;
	/**
	 * Which part of the component the trigger acts on, for a component whose
	 * parts have names: a Table's columns and a Record set's fields, each
	 * offered through that component's own `resetColumns`.
	 *
	 * **Still `column` on a component whose parts are fields**, and the key was
	 * kept on purpose rather than left over: it has shipped since 0.3.0, a
	 * rename is a second spelling the parser would accept for ever, and a
	 * Record set's field already is a column in every shared module that reads
	 * one (`docs/features/record-set-reset-field-targeting.md`, Part 1).
	 *
	 * `buffer` below is the precedent — a key on the shared binding that only a
	 * component declaring the matching contract member means anything by, gated
	 * in the editor on that declaration. The difference is that a buffer is one
	 * unnamed thing and a column is one of several that have names, which is why
	 * this carries a string where that carries a literal.
	 *
	 * **It is half of the binding's identity**, which is the part that is not
	 * obvious from its position here: two bindings on one trigger naming
	 * different columns are legal and necessary — a long rest that clears
	 * Conditions and refills Uses on one table — and two naming the same column,
	 * or two on a component that names none, are the duplicate `parseReset`
	 * refuses. A pair the key cannot see — one naming no part beside one naming
	 * a part, on a component that reads the first as the whole of itself — is
	 * `claimsSamePart` below, which the editor and the sheet's plan read.
	 *
	 * The parser never asks whether the string names a column of anything, which
	 * is the same split §6 already draws for the trigger name: whether `reset` is
	 * a binding at all is the file format's business, and whether what it names
	 * exists is contents, reported in the editor while every sheet goes on
	 * rendering.
	 */
	column?: string;
	/**
	 * Which of the component's records this binding reaches: a boolean formula,
	 * evaluated once per record in that record's own scope — its stored fields,
	 * then the sheet — by a component that declares `reset.*.where` among its
	 * `formulaFields`, and by nothing else
	 * (`docs/features/record-set-reset-scope.md`). Absent, or blank, reaches every
	 * record, which is the binding every layout written before this held.
	 *
	 * **Not `visibleWhen`**, although it is written in that key's grammar: a
	 * reset's scope and a field's visibility share a language and nothing else, so
	 * a hidden field resets exactly as a shown one does and `applyReset` never
	 * asks what is shown. **Not `when`** either, which is the modifier part's
	 * clause and already means "this change applies while".
	 *
	 * **Not half of the binding's identity**, unlike `column`: `bindingKey` stays
	 * the trigger and the column, so two bindings on one trigger naming one part,
	 * or none, are still the duplicate `parseReset` refuses, whatever their
	 * conditions say. Whether two conditions overlap depends on the data,
	 * so no check on the file could tell a pair that is safe from one that is not.
	 *
	 * A component that does not declare the path cannot check it, and the sheet
	 * leaves such a component alone at the press rather than resetting it whole —
	 * which is `checksResetCondition` below, read the same way by the editor.
	 */
	where?: string;
	/**
	 * What resetting means for the component's own value. The states are named
	 * rather than numbered because the same three cover a Toggle, where full
	 * and empty are true and false, as readily as a Pool, where they are its
	 * max and zero.
	 *
	 * Optional, because a trigger may be about the buffer alone: 4e clears
	 * temporary hit points at the end of an encounter and touches nothing else.
	 * A binding still has to do something, so one of `action` and `buffer` is
	 * required.
	 */
	action?: 'full' | 'empty' | 'formula';
	/**
	 * The expression, for `action: 'formula'` and nothing else. It is a
	 * formula field like any other, declared as `reset.to`, which is why the
	 * action is a separate key: one string cannot be both an expression the
	 * evaluator reads and a literal word standing in for one.
	 */
	to?: string;
	/**
	 * Clear the component's secondary buffer, independently of `action`.
	 *
	 * Which event empties a buffer is a rule of the system and nothing a pool
	 * could infer: 5e clears temporary hit points on a long rest, 4e at the end
	 * of an encounter, Blades at the next score. All of those are events a
	 * trigger already models, and before this the layout had no way to say so.
	 *
	 * Only components declaring `hasBuffer` honour it, and the editor offers it
	 * only for those — so it is not a key every binding carries the weight of.
	 */
	buffer?: 'clear';
}

/**
 * One part of this component a reset binding may name (SPEC §6).
 *
 * What `resetColumns` answers with, so the layout editor can offer a picker
 * without learning that a Table has columns — `hasBuffer`'s own argument with
 * the answer having names instead of being a boolean, and the member
 * `buffer: 'clear'` would have needed if a component could have had two
 * buffers.
 */
export interface ResetColumn {
	/** What `ResetBinding.column` names. */
	key: string;
	/** What the editor shows, where it differs from the key. */
	label?: string;
	/**
	 * Actions this column cannot take, by action, each with the reason.
	 *
	 * A map rather than a flag because the failure is per action: a number
	 * column with no ceiling refuses `full` and takes `empty` and `formula`
	 * happily. The strings are the component's, so the editor reports a reason
	 * it did not compose and could not have — and `applyReset` reports the same
	 * one, because both read this list.
	 *
	 * **Framed as a `ResetResult` error and not as a standalone line**, which is
	 * the contract a shared string owes its two readers: it continues
	 * `<component label> — `, so it opens lower case and ends in a full stop,
	 * exactly as every other component's reset failure does. The editor draws it
	 * with no prefix and is the reader that adapts, because it is the one with
	 * somewhere to put the difference.
	 */
	refuses?: Partial<Record<NonNullable<ResetBinding['action']>, string>>;
}

/** Properties every component carries, whatever its type (SPEC §4.1). */
export interface ComponentConfig {
	/** Stable identity that survives label renames. What formulas reference. */
	id: string;
	/** Which component this is. */
	type: string;
	/** Display name, and the section heading in the note body. */
	label: string;
	/**
	 * What a tight surface calls the component, beside `label`
	 * (`docs/features/published-name-labels.md`): the vitals strip's *AC* where
	 * the label is *Armor class*. Display text and nothing else — no section,
	 * formula or target keys on it — and never derived from the label, so absent
	 * means every surface draws the label. Shared and owned by the editor, as
	 * `label` is, because the walk reads it off every publishing component.
	 */
	short?: string;
	position: GridPosition;
	/**
	 * The components this one contains, each placed on this component's own
	 * grid, which is this component's `width` in columns by its `height` in
	 * rows — so an inner column is a sheet column and an inner row is a sheet
	 * row, and a child two rows high is the size of the identical component two
	 * rows high outside it (SPEC §4.2, §8).
	 *
	 * Shared config the plugin itself reads, the category `position` and
	 * `reset` are already in: the parser runs over every child for its
	 * position, its id migration and the id-and-label uniqueness that keys note
	 * sections globally, and the sheet has to flatten the tree before its name
	 * table can be complete. A component never declares it in `configFields`.
	 *
	 * A container inside a container may hold only leaves — `parseLayout`
	 * refuses a third — and containment is not addressing: a child publishes
	 * exactly the name it would publish at the top level, at any depth.
	 */
	children?: ComponentConfig[];
	/**
	 * Every trigger this component responds to (SPEC §6), each with its own
	 * action. A list because the triggers a system declares overlap: in 5e
	 * everything a short rest restores is restored by a long rest too, and a
	 * component that could name only one trigger could not say so.
	 *
	 * A layout may write one binding on its own rather than a list of one; the
	 * parser normalises it, so everything downstream sees a list.
	 */
	reset?: ResetBinding[];
}

/**
 * What a snapshot compare draws and marks for one component
 * (`docs/features/snapshot-compare.md` § How a component takes part).
 */
export interface Comparison<TConfig extends ComponentConfig = ComponentConfig, TData = unknown> {
	/** The config to draw with: the frozen one, plus each part only today's has, empty. */
	drawConfig: TConfig;
	/** The data to draw: `then`, plus anything only `now` has, which is drawn struck. */
	draw: TData | null;
	marks: CompareMark[];
}

/** One place a compare marks (`docs/features/snapshot-compare.md` § The marks). */
export interface CompareMark {
	/** The part's key as `stampComparePart` wrote it; null is the whole component. */
	part: string | null;
	/**
	 * `changed`: a stored value differs. `added`: a record only now has (struck).
	 * `removed`: a record only the snapshot has (faint). `layout-added`: a part
	 * only today's config has (dimmed, never counted).
	 */
	kind: 'changed' | 'added' | 'removed' | 'layout-added';
	/** The current value as text, for the tag and the popover; null where there is none to show. */
	now: string | null;
}

/**
 * Outcome of applying a reset (SPEC §6). Shaped like `ReadResult` because it
 * is the same situation: one component's failure, reported on that component
 * while everything else carries on.
 *
 * A result rather than plain data, because a reset has a failure the caller
 * cannot see any other way. `full` on a Pool whose `max` will not resolve
 * produces no new value, and data returned unchanged is indistinguishable
 * from a pool that was already full — so the trigger would report success
 * for a component it never reset. It also spares the component inventing a
 * data object when it was handed null and has nothing to reset.
 */
export type ResetResult<TData> =
	| {
			ok: true;
			data: TData;
			reach?: ResetReach;
			/**
			 * The component's own sentence about parts this binding reached and did
			 * not write, for a reason the reader can fix on the sheet — a record whose
			 * maximum will not work out (`docs/features/record-ceiling-formula.md`).
			 *
			 * **A sentence rather than a count**, because the view does not know the
			 * component's noun, and `resetSummary` teaches its file nothing about
			 * records. Not a failure: the rest of the binding was written, so §6's
			 * per-component error is the wrong channel for it. Absent where nothing
			 * was skipped, so every confirmation that skips nothing reads as it did.
			 */
			skipped?: string;
	  }
	| { ok: false; error: string };

/**
 * How much of a component one binding reaches, where it reaches only some
 * (`docs/features/record-set-reset-scope.md`).
 *
 * **On the result rather than a contract member of its own**, and that is the
 * decision: a `resetReach` beside `applyReset` would evaluate one condition twice,
 * once for the confirmation and once for the write, and the day the two disagree
 * the sheet announces one scope and acts on another. Carried here, the number a
 * reader is shown and the parts the press writes come from one evaluation.
 *
 * Given only where the binding narrows what it reaches. A binding reaching the
 * whole of a component gives none, so its confirmation line stays the bare label
 * rather than gaining "7 of 7" on every rest.
 */
export interface ResetReach {
	/**
	 * The parts this binding reaches: its *scope*, not its writes, so a part
	 * admitted and then left alone — a record with no ceiling for `full` to restore
	 * to — still counts, and the number holds still whether or not it was full.
	 */
	reached: number;
	/** The parts it was checked against, including any it could not read. */
	of: number;
}

/**
 * Outcome of parsing a section body. An error affects that component only.
 * `data: null` means the section exists but holds no data yet — it renders
 * editable, exactly like a missing section, and the first edit writes the
 * data block in place.
 */
export type ReadResult<TData> =
	| { ok: true; data: TData | null }
	| { ok: false; error: string };

/**
 * Values the formula engine resolved for this component's formula fields,
 * keyed by field name. Empty until M3 wires the engine in.
 */
export type ResolvedValues = Readonly<
	Record<string, string | number | boolean | null | undefined>
>;

/**
 * A config key a component may declare a field for: one of its own config
 * properties, and never one the layout editor owns.
 *
 * **`ComponentConfig` is the erased case here, not the narrow one, and the
 * conditional is what says so.** `src/editor/` reads `configFields` back off
 * the registry, where the component's own config type is gone and `TConfig` is
 * `ComponentConfig` — so a plain `keyof TConfig` would hand those readers
 * `'id' | 'type' | 'label' | 'position' | 'reset' | 'children'`, which is close
 * to exactly the set a field may never name: not merely too narrow but
 * inverted. A reader that has lost the type has to be told nothing rather than
 * told the opposite, so the erased case widens back to `string` and only a
 * component's own declaration is checked against anything.
 */
type DeclarableKey<TConfig extends ComponentConfig> =
	ComponentConfig extends TConfig
		? string
		: Exclude<Extract<keyof TConfig, string>, EditorOwnedKey>;

/**
 * The properties one entry of the list under `TConfig[K]` has, for a field of
 * a list kind.
 *
 * **`string` is the fallback, and it is a hole rather than a neutral default.**
 * A key naming no list has no element type for a column to write on, which is
 * the honest case; a key naming a list of *strings*, as a Track's `levels` is,
 * hits the same branch and takes the whole of `string` back, so an
 * `entryColumns` declared against one would be checked against nothing. No
 * component points a two-column field at either, so a test for it would pass
 * vacuously (PATTERNS §10) and the rule is written here instead.
 */
type EntryKeyOf<TConfig extends ComponentConfig, K> = K extends keyof TConfig
	? NonNullable<TConfig[K]> extends readonly (infer TEntry)[]
		? TEntry extends object
			? Extract<keyof TEntry, string>
			: string
		: string
	: string;

/**
 * One `configFields` entry of a component whose config type is `TConfig`: the
 * field spec with its first two key types filled in from the key it names, and
 * its third, the key a `visibleWhen` reads, with every declarable key — a
 * condition names a sibling, which the entry's own key says nothing about.
 *
 * A union over the declarable keys rather than one instantiation, because the
 * two halves have to agree *within one entry* — `entryColumns` names properties
 * of the list `key` points at, and nothing else in the object can say which
 * list that is. `key` is a literal at every declaration site, so it
 * discriminates the union and a typo matches no member.
 */
type ConfigFieldOf<TConfig extends ComponentConfig> = {
	[K in DeclarableKey<TConfig>]: ConfigFieldSpec<
		K,
		EntryKeyOf<TConfig, K>,
		DeclarableKey<TConfig>
	>;
}[DeclarableKey<TConfig>];

/**
 * A config field the layout editor renders for a component.
 *
 * **Parameterised over the three key sets rather than over the component's
 * own config**, so that every parameter is plainly covariant: `keyof TConfig`
 * is contravariant in `TConfig`, and a field type carrying it could not be read
 * back off the registry at all — the argument is at `ComponentDefinition`'s
 * `TField`, which is where it bites. `ConfigFieldOf` above is where a config
 * type becomes these three, and bare this is exactly the type the editor read
 * before any of them existed.
 */
export interface ConfigFieldSpec<
	TKey extends string = string,
	TEntryKey extends string = string,
	TSiblingKey extends string = string,
> {
	/** Key in the component's config object. */
	key: TKey;
	/** Field label shown in the editor. */
	label: string;
	/**
	 * Input kind. 'formula' is a text field holding an expression; 'text-list'
	 * is an ordered list of plain strings, edited as one comma-separated field
	 * and stored as an array, and **read as level names**: their position is
	 * what a note stores, so the editor reports a commit that reorders or
	 * shortens one (`docs/features/level-list-reorder-report.md`) — a list
	 * whose order is not positional would need a flag declared first. The
	 * report also assumes its one owner, a Track: the component's label is the
	 * key it names, and no sibling condition or reset reads the list, so a
	 * second owner with a condition or a per-part reset reading it has to pass
	 * those readers in `config-panel.ts` or its notice drops their clauses. The
	 * last four are ordered lists the editor
	 * renders as a table of their own — 'entries' of the two columns the
	 * field's own `entryColumns` names, 'track-rows' of those two plus a count
	 * and a sense, 'rows' of { label, values? }, and 'columns' of typed column
	 * definitions. 'compendium-kind' is a menu of the kinds the layout's
	 * compendium declares, and 'template' several lines of markdown holding a
	 * kind's fields in braces; both are offered only while the layout names a
	 * compendium or this component still names a kind
	 * (`docs/features/compendium.md`).
	 */
	kind:
		| 'text'
		| 'number'
		| 'boolean'
		| 'formula'
		| 'select'
		| 'text-list'
		| 'entries'
		| 'track-rows'
		| 'rows'
		| 'columns'
		| 'zones'
		| 'groups'
		| 'compendium-kind'
		| 'template';
	/**
	 * Help text shown under the field. Required: a field the layout editor
	 * renders with no explanation is a field the author has to guess at, and
	 * the guess is usually about what the setting does to the note. State the
	 * consequence, not the label.
	 */
	description: string;
	/**
	 * Optional grouping label; consecutive fields sharing one render under
	 * a subheading in the layout editor.
	 */
	group?: string;
	/**
	 * Show this field only while another config key holds a value, e.g.
	 * alignment only when sizing is fixed.
	 *
	 * Matched against the controlling field's effective value, not the stored
	 * one: a key whose value equals its own default is omitted from the
	 * config, so a condition naming that default is satisfied by its absence.
	 * That is what lets a field be visible in the ordinary mode and hidden in
	 * the exceptional one, rather than only the other way round.
	 *
	 * `key` is checked against the component's own declarable keys; a typo
	 * would otherwise find no controlling field, and `conditionMet` would hide
	 * this one for good without a word. `equals` stays `unknown`: its type is a
	 * function of the config, not of a key set, and this spec never sees the
	 * config (see the note on the parameters above).
	 */
	visibleWhen?: { key: TSiblingKey; equals: unknown };
	/** Default for boolean fields; the key is omitted when it matches. */
	default?: boolean;
	/** Choices for 'select' fields. The first is the default and is omitted. */
	options?: readonly string[];
	/**
	 * What the editor's menu shows for each of `options`, where the stored word
	 * is not the one an author chooses by: a picture's Fit stores `contain` and
	 * the menu says Fitted, the word its description uses
	 * (`docs/features/config-field-descriptions.md`). Display only: the stored
	 * value is the option itself, so a layout file reads the same either way.
	 * An option with no entry shows as itself, and every key must be one of
	 * `options` (`contract.test.ts`).
	 */
	optionLabels?: Readonly<Record<string, string>>;
	/**
	 * What one of a 'select' field's `options` is called, where the field says
	 * so in the sheet's own words: a stored value outside them is then reported
	 * as `"brown" is not a tint colour` rather than the generic `is not one of
	 * the choices`, so the editor and the sheet name one fault one way
	 * (`docs/features/form-tint-colour.md`). Read by the editor's select branch
	 * alone, which learns a noun and nothing about the component.
	 */
	optionNoun?: string;
	/**
	 * What a 'columns' list offers, where the component holds fewer than every
	 * column type or refuses a flag the field would otherwise show.
	 *
	 * **Here because a shared list field cannot be right for two components
	 * without it, and the failure was reachable on the first field an author
	 * added.** The field is Table's shape: it offers every type in
	 * `components/column-types.ts`, and it leaves the *shared* default out of the
	 * file — which is `text`. A Record set once refused a text field except as the
	 * one its list is grouped by, so a freshly added field arrived stored as "no
	 * type", read back as text, and the card reported that it cannot hold text:
	 * the author met a configuration error on the first field they created. **It
	 * offers `text`, last, and the Add handler writes the first offered type
	 * out**, so a new field is a number. Since text became a field any record may
	 * hold (`docs/features/record-set-text-fields.md`) the trap is gone, and the
	 * written type keeps the commoner case first.
	 *
	 * **Giving Record set its own default is what this is instead of**, and it is
	 * the drift `column-types.ts` exists to prevent: the editor omits the key when
	 * it equals the shared constant and the component reads a missing key as that
	 * same constant, so two answers to "which type is first" makes one of them
	 * misread stored data. With the first offered type always written out unless it
	 * is the shared default, a Record set's `type` is `number` and the shared
	 * constant keeps one meaning.
	 */
	columnOptions?: ColumnOptionsSpec;
	/**
	 * What an 'entries' or 'track-rows' list calls its two content columns.
	 * Required on those two kinds, which `contract.test.ts` checks: the member
	 * is optional here because no other kind has a use for it, and the editor
	 * draws no table for a list field that declares none.
	 *
	 * A field of these kinds is two columns of one shape — a required name and
	 * an optional second string — under three different vocabularies: a Card
	 * set's entries are a key and a full name, a Track's rows a key and a name,
	 * and a Card's options a value and a label. The words cannot be shared,
	 * because a Card already has a `key` (SPEC §13), and they cannot sit in the
	 * editor either: a shared field holding one caller's words is the thing
	 * PATTERNS §1's worked example is against.
	 */
	entryColumns?: readonly [EntryColumnSpec<TEntryKey>, EntryColumnSpec<TEntryKey>];
	/**
	 * For a `'rows'` field only: the sibling config key whose `'entries'` list
	 * offers each row's choice of what it hangs off — a Roster's `rows`
	 * naming `stats`.
	 *
	 * The editor draws a select over that list's `key`/`name` pairs rather
	 * than a typed field, on Record set's own precedent for offering a closed
	 * list: the field asks the *field* which sibling holds its choices, so
	 * the editor still learns nothing about what a Roster is. Absent is the
	 * ordinary case — a row naming nothing beyond itself, which is every
	 * `'rows'` field before this one.
	 */
	statsField?: string;
	/**
	 * For a `'rows'` field only: a per-row boolean the editor offers as a
	 * checkbox, under `key` and named by `label` — a Roster's `dividerAfter`.
	 *
	 * The field asks the *field* what to call it and where to store it, so
	 * the editor still learns nothing about what a Roster is or what the
	 * flag means. Absent is the ordinary case — every `'rows'` field before
	 * this one had no per-row flag at all.
	 */
	rowFlag?: { key: string; label: string };
	/**
	 * For an 'entries' field only: a per-entry boolean the editor offers as a
	 * checkbox, under `key` and named by `label` — a Passport field's `list`.
	 *
	 * `rowFlag`'s own precedent, read for the other list kind: the field asks
	 * the *field* what to call it and where to store it, so the editor still
	 * learns nothing about what a Passport is. Absent is the ordinary case —
	 * every `'entries'` field before this one had no per-entry flag at all.
	 */
	entryFlag?: { key: string; label: string };
	/**
	 * For a `'rows'` or `'entries'` field only: that each row or entry names the
	 * modifier groups it is in, under `groups`, drawn as the `'groups'` kind's
	 * chips on its detail line (`docs/features/table-row-modifier-target.md` D12).
	 *
	 * `inherit` is what the toggle beside them is called where the component
	 * sets a default for all its rows (**Same groups as the table**), which writes
	 * `inheritGroups: false` when turned off; absent is a list with no default,
	 * a Card set's. On `rowFlag`'s precedent: the field says what to call it, so
	 * the editor learns nothing about which component it is.
	 */
	memberGroups?: MemberGroupsSpec;
	/**
	 * For an `'entries'`, `'rows'` or `'track-rows'` field only: that each item
	 * is a published name, so its detail line takes a **Short** input stored
	 * under `short` (`docs/features/published-name-labels.md`). On
	 * `memberGroups`' precedent — the field says the items take one, so the
	 * editor learns nothing about which component it is drawing — but carrying
	 * no words: the footnote under the list says the same thing on every list,
	 * so it is the editor's one copy rather than six declared copies of one
	 * sentence (`docs/PATTERNS.md` §1). Absent on a list whose items are not
	 * published names, a Card's `options`.
	 *
	 * **One sentence of the component's own may follow it**, `also`, for what is
	 * true of its items alone: a Card set's card draws the key, which a Passport's
	 * or a Roster's list does not, so the editor cannot say it for every list.
	 */
	shortLabel?: true | { also: string };
	/**
	 * That this field's own commit addresses one entry's line inside a
	 * character's `sheet` fence, and where that fence is — Card's `key`,
	 * Passport's `nameKey`, or, for an `'entries'` or `'track-rows'` field,
	 * its primary column (`entryColumns[0]`); for a `'columns'` field, its
	 * `key` column (`docs/features/component-rename-migration.md`'s Model
	 * question).
	 *
	 * Absent is every other field, including a Card's own `options[].value`,
	 * which shares this member's two list kinds but is config only — nothing
	 * in a note is ever keyed by it — and Table's and Roster's own `columns`,
	 * whose key is a markdown-table header rather than a fence entry. A field
	 * declaring it is what tells the editor's commit to carry the old and new
	 * value into the vault-wide migration.
	 */
	addressesEntry?: EntryAddress;
	/**
	 * That each entry's `heading` in this `'zones'` field addresses a `####`
	 * heading inside every `###` record of the section — a Stat block's zones
	 * (`docs/features/stat-block-zones.md`). `addressesEntry`'s pattern one level
	 * down: the component declares where its name lives, so the editor carries a
	 * heading rename into the vault-wide migration without learning what a Stat
	 * block is. A key rename carries nothing: the key is layout identity and
	 * appears in no note.
	 */
	addressesHeading?: 'record';
	/**
	 * For a `'zones'` or a `'columns'` field: the sibling config keys that each
	 * hold one of this list's keys — a Stat block's `briefZone` and `exclusive`, a
	 * Record set's `groupBy` (`docs/features/stat-block-brief-zone.md`,
	 * `docs/features/field-change-conditions.md`). A key commit carries the new
	 * key into each one naming the old, in the same write and so the same undo
	 * step: the id rename's precedent (`editor/id-rename.ts`), one list over.
	 * Removing a zone also clears each one naming it; removing a field does not,
	 * since the component already says the key names nothing. The field asks the
	 * *field* where its keys are read, so the editor learns nothing about briefs
	 * or groups.
	 */
	keyReferences?: readonly TSiblingKey[];
}

/**
 * What a `rows` or `entries` field says about each row's or entry's own modifier
 * groups (`docs/features/table-row-modifier-target.md` D12): the words, which
 * are the component's own, so the editor learns nothing about which component
 * draws them.
 */
export interface MemberGroupsSpec {
	/** What a row's or entry's own groups do, drawn as the list's help text. */
	description: string;
	/**
	 * The toggle beside them where the component sets a default for all its
	 * rows, which writes `inheritGroups: false` when turned off. Absent is a list
	 * with no default, a Card set's.
	 */
	inherit?: {
		/** The toggle's own words: **Same groups as the table**. */
		label: string;
		/** What turning it off does, drawn beside `description`. */
		description: string;
		/** Where the inherited groups come from, ending their names: `the table`. */
		from: string;
	};
}

/**
 * Where a field's committed name addresses a character's stored data, declared
 * by the component that owns the storage rather than worked out by the editor.
 *
 * Both members exist because the editor may not know either fact. `fence`
 * carries what was briefly hardcoded in `editor/list-fields.ts` — that a
 * Record set's section holds one fence per `### ` record while every other
 * keyed component holds one for the whole section — which is a fact about the
 * component and would have made a second such component silently migrate at
 * the wrong granularity. `resetColumns` is the established precedent for the
 * same move (SPEC §8).
 *
 * `whenBlank` is what the field is worth while the author has typed nothing
 * in it. Only a field with a real fallback key declares it — Card's `key`
 * stores under `value` and Passport's `nameKey` under `name` — and it is the
 * difference between a migration that fires on the first naming of a key and
 * one that quietly does not. It is *not* `ConfigFieldSpec.default`, which
 * `contract.test.ts` and `conditionMet` both read as "boolean and select are
 * the only kinds with a knowable default"; widening that member would change
 * `visibleWhen` and the palette-prefill check for a fact only this feature
 * reads.
 */
export interface EntryAddress {
	/**
	 * Which fence the entry sits in: `'section'` for the one fence a section
	 * holds, `'record'` for one fence per `### ` record inside it.
	 */
	fence: 'section' | 'record';
	/**
	 * The key a note is stored under while this field is blank, where the
	 * component falls back to one. Absent where blank is not a value at all —
	 * every list field, whose empty primary column is refused rather than
	 * defaulted.
	 */
	whenBlank?: string;
}

/**
 * What a 'columns' list offers a component that holds fewer than all of it.
 *
 * `readonly string[]` rather than the column-type union, deliberately:
 * `types.ts` is the contract every component imports and
 * `components/column-types.ts` imports it back, so naming the union here would
 * invert the layering for a list of five words. `contract.test.ts` holds every
 * entry against `COLUMN_TYPES`, which is the check a type would have bought.
 */
/**
 * What one entry of a `columns` list is called: the field's own `unit`, or
 * Table's "column" where it says nothing. The one spelling of that default, read
 * by the list field that draws the entries and by the formula vocabulary that
 * names them (`formula/vocabulary.ts`), so a Record set's entry is a "field" in
 * both and never a "column" in one.
 */
export function entryUnit(options: ColumnOptionsSpec | undefined): string {
	return options?.unit ?? 'column';
}

export interface ColumnOptionsSpec {
	/**
	 * The types this component can hold, in the order they are offered.
	 *
	 * **The first is also what a new column is created as**, written out rather
	 * than left absent — which is what keeps the shared default from having to
	 * mean two things (see `columnOptions` above).
	 */
	types: readonly string[];
	/** Whether a per-column total is offered. Defaults to true. */
	total?: boolean;
	/** Whether publishing one column per row is offered. Defaults to true. */
	publish?: boolean;
	/**
	 * Whether the hide-the-heading flag is offered. Defaults to true.
	 *
	 * Off where the component draws no heading for one to hide — which is a
	 * control that does nothing, and a design review found an author offered one.
	 * The *key* is still read and still round-trips, because a hand-edited layout
	 * may carry it; what is withheld is the control.
	 */
	hideHeading?: boolean;
	/**
	 * Whether a `number` entry may say that its maximum belongs to each holder
	 * rather than to the entry. Defaults to false.
	 *
	 * **Offered only where a component asks for it**, unlike `total`, `publish`
	 * and `hideHeading` above, which are existing controls a component may
	 * *withdraw*. A per-holder maximum is a second stored number inside one
	 * entry, and the component has to draw a field for it, restore to it and
	 * clamp against it — so a list whose component does none of that must not
	 * offer the choice. Record set asks; Table does not, which is what keeps
	 * this out of Table by construction.
	 *
	 * **The control's two *labels* are composed from `unit` and `holder` below,
	 * and its two *ids* are neither this field's nor a component's.** Saying only
	 * the first half was how the ids came to be literals in `list-fields.ts` with
	 * the same union spelled again on the component and nothing relating them.
	 * They are `components/column-types.ts`'s `MAX_SOURCES`, which both sides
	 * import, so a Record set reads **The field** / **Each record**, a Table would
	 * read **The column** / **Each row**, and both persist the same two values.
	 * `contract.test.ts` holds a field declaring this to offering `number`,
	 * since a per-holder maximum on a list that cannot hold a number is a
	 * control with nothing to attach to.
	 */
	holderMax?: boolean;
	/**
	 * Whether an entry may be drawn inside its holder once opened rather than on
	 * the holder's own line. Defaults to false.
	 *
	 * **Opt-in on `holderMax`'s precedent**, since a list whose component draws
	 * no body has nowhere for an entry to move to: Record set asks and Table does
	 * not. The control's label is composed from `holder` below, so it names the
	 * component's own word; the id it writes is `components/column-types.ts`'s
	 * `BODY_PLACEMENT`, which both sides import, and unticking writes the default
	 * as absence rather than as a second id.
	 */
	placement?: boolean;
	/**
	 * Whether an entry may carry a condition, a formula in its holder's own
	 * scope, and be drawn only on the holders where it holds. Defaults to false.
	 *
	 * **Opt-in on `placement`'s precedent**, since only a component that draws
	 * each entry per holder can leave one out: Record set asks. A list whose
	 * component draws every column on every row — Table, Roster — is offered no
	 * input, and an entry there carrying the key by hand is *reported* under the
	 * list rather than refused, because the component ignores it and still draws
	 * (`docs/features/conditional-field-visibility.md`).
	 */
	visibleWhen?: boolean;
	/**
	 * Whether an entry may be filled from a compendium field (`from`), and a
	 * toggle be the switch a picked modifier reads (`whileOn`). Defaults to
	 * false, on `placement`'s precedent: only a component that picks records can
	 * honour either (`docs/features/compendium.md`, **Config fields**).
	 */
	compendium?: boolean;
	/**
	 * What one entry of this list is called, and what holds one — "column" and
	 * "row" by default, "field" and "record" for a Record set.
	 *
	 * **Words rather than a component name**, so the editor still knows nothing
	 * about which component it is drawing: the field asks the *field* what its
	 * entries are called. A design review found the one panel where an author
	 * reads about their Record set describing it as cells and rows, which is the
	 * vocabulary the model question freed the word "record" to end (§2).
	 */
	unit?: string;
	holder?: string;
	/**
	 * What one entry's *value* sits in — "cell" by default, and for a Record set
	 * the field itself.
	 *
	 * A third word rather than a reuse of `unit`, because Table needs both: the
	 * list's entry is a **column** and the value is in a **cell** (SPEC §2 defines
	 * "modifier cell" as one of them), so a sentence about what holds a modifier
	 * and a sentence about which entry is redundant say two different nouns.
	 */
	cell?: string;
	/**
	 * The word over the display-name column, and its placeholder. Defaults to
	 * "Heading", which is Table's word for it: a Record set draws no heading
	 * strip, so what that column sets there is the field's own **name**.
	 */
	heading?: string;
}

/**
 * One content column of an 'entries' list: the property each cell writes on
 * the entry, and the word over it.
 *
 * The heading is the column's only name — it is also the input's placeholder
 * and its accessible name, so a screen reader hears what the eye reads
 * (`docs/UI.md` §6).
 */
export interface EntryColumnSpec<TEntryKey extends string = string> {
	key: TEntryKey;
	heading: string;
	/**
	 * This column holds prose rather than an abbreviation, so it takes the
	 * width instead of a fixed narrow track.
	 *
	 * The field was built for a Card set, whose key is `STR` and whose name is
	 * "Strength", so the shape it left behind is a narrow first column and a
	 * wide second one. A Card's options invert it — the value is the word and
	 * the label is usually blank — and a list that moved its vocabulary and
	 * kept its geometry clips "The Dagger Isles" beside an empty box five
	 * times its width. The second column is the remainder in every shape, so
	 * this only ever changes the first.
	 */
	wide?: boolean;
}

/**
 * Shared config the layout editor owns. A component declares none of it, in
 * `configFields` or in a palette entry.
 *
 * Two rules need this list and they are checked at different times. A palette
 * entry's config *is* the shape, so it is `Omit`ted there and only the compiler
 * asks. A `configFields` entry's key is `Exclude`d by `DeclarableKey` *and* the
 * registry contract still asks at runtime, because that exclusion is only as
 * strong as a component's annotation: `DeclarableKey` widens to `string` for a
 * definition typed without its own config, which is the very type the registry
 * holds. So the asymmetry is no longer runtime against compile time — it is one
 * rule the compiler can finish and one it cannot. PATTERNS §1's policy tier is why
 * there is one copy rather than two: a set is where drift is the entire risk,
 * and a guard test over two spellings of six strings could only assert they
 * still agree.
 *
 * **The const is the copy and the type is derived from it**, not the other way
 * round, because the failure is one-directional. A seventh key added to a
 * hand-written type compiles, and the runtime check silently stops covering it —
 * a component could then declare it in `configFields` with the build still
 * green. Derived, a seventh key has nowhere to be added that the check does not
 * see. `column-types.ts` is the same shape for the same reason.
 */
export const EDITOR_OWNED_KEYS = [
	'id',
	'type',
	'label',
	'short',
	'position',
	'reset',
	'children',
] as const;

export type EditorOwnedKey = (typeof EDITOR_OWNED_KEYS)[number];

/**
 * One way the layout editor offers a component, with configuration prefilled
 * (SPEC §4.2, §13).
 *
 * A layout stores the component an entry produced and never the entry itself, so
 * nothing here reaches a file: the entry is a starting point the author then
 * edits like any other component. That is also why an entry may be named for a
 * job where a component may not (SPEC §2) — Table offered as "Inventory" costs
 * the plugin no neutrality, because the type stays generic.
 */
export interface PaletteEntry<TConfig extends ComponentConfig = ComponentConfig> {
	/**
	 * What the palette calls it, and the label the new component starts with.
	 *
	 * One string for both, because they are the same answer: an author who chose
	 * "Checkbox" has a component called Checkbox until they rename it, and a
	 * second name would only be a second thing to keep in step.
	 */
	name: string;
	/**
	 * What the entry is, in one sentence of at most 90 characters: the line the
	 * component picker shows under its name.
	 *
	 * Required on `ConfigFieldSpec.description`'s rule: it is the only
	 * explanation the author is given, and here the name is one or two words.
	 * One sentence, what it is — a consequence for the note belongs in the
	 * description of the config field it concerns, which is where the budget
	 * sends it (`docs/features/component-picker.md` § Copy).
	 */
	description: string;
	/**
	 * Config written into the new component.
	 *
	 * The keys the editor owns are excluded by the type rather than by a check,
	 * because there is no editor field here for a check to hang on. Two of them
	 * are worth the sentence. A `reset` prefill would name a trigger the layout
	 * may not have declared, which SPEC §6 reports in the editor rather than
	 * refusing, so the entry would hand over a binding that reaches nothing. A
	 * `children` prefill would make an entry that produces several components,
	 * which SPEC §13 rules out: a palette entry is one component with its config
	 * filled in, so a job needing two has nothing for one entry to be.
	 */
	config: Partial<Omit<TConfig, EditorOwnedKey>>;
}

/** A value a formula can produce or a scope can hold. */
export type FieldValue = string | number | boolean;

/**
 * What a published name is worth, where the note's own value is not it.
 *
 * An entry takes at most one of the two, and declaring both is refused rather
 * than resolved in some order: an entry saying two things about one name has
 * no right answer.
 *
 * `display` names one of the component's own formula fields, so a reader of
 * the layout can in principle follow the edge from one component to the next,
 * and SPEC §5's save-time cycle check has an edge to see. `compute` is the
 * component's own code, which that check can never see through, so it is for
 * the value nothing else could produce — a Track's filled segments out of its
 * stored marks, a Table row's cell in its published column. `display` stays
 * the one to reach for wherever it will do.
 */
type ScopeEntrySource =
	| {
			/**
			 * The formula field producing the displayed value, and the internal
			 * scope to run it in (one entry's own `value`, later a table row).
			 * Evaluated lazily, because it may reference other components.
			 */
			display?: {
				field: string;
				scope: Readonly<Record<string, FieldValue>>;
				/**
				 * This entry's own rows, resolvable as `self` in an aggregate's
				 * first argument inside `field`'s formula (SPEC §5), for a
				 * component that groups rows under names — a Roster's stat,
				 * reading `count(self, Rating > 0)` over its own band rather
				 * than the whole component's.
				 *
				 * Beside `scope` rather than folded into it: `scope` answers to
				 * `Record<string, FieldValue>`, and a row set is not a
				 * `FieldValue`. Absent everywhere a `display` entry is not one
				 * of a component's own rows.
				 */
				rows?: RowsSource;
			};
			compute?: never;
	  }
	| {
			display?: never;
			/**
			 * The value this component alone can produce, given a resolver bound
			 * to the finished sheet. Called lazily by the name table, inside the
			 * same guard `display` runs under, so a name computed from another
			 * name is memoised and a cycle through one is caught rather than
			 * recursed. Null or undefined publishes nothing.
			 */
			compute?: (
				resolve: FieldResolver,
				/**
				 * The sheet's reader of a level or a flag a modifier may set
				 * (`docs/features/non-number-modifiers.md`), for an entry whose
				 * value is built from a row holding one. Absent where there is no
				 * sheet, which reads every state as stored.
				 */
				state?: StateReader,
				/**
				 * The sheet's reader of a dropdown's chosen option
				 * (`docs/features/text-value-modifiers.md`), for an entry declaring
				 * `choice` whose value is built from the chosen option — a Card's
				 * `derived`. Absent where there is no sheet, which reads every
				 * choice as stored.
				 */
				choice?: ChoiceReader,
			) => FieldValue | null | undefined;
	  };

/**
 * What a stored choice a modifier may set looks like: how many positions it
 * has, what each is called, and what a refusal calls it
 * (`docs/features/non-number-modifiers.md`).
 *
 * **Only the component knows this**, which is why it travels on `ScopeEntry`:
 * that a Table's `Training` column is a three-step level and its `Qty` a number
 * is that component's configuration, and nothing outside it may read that.
 */
export interface StateShape {
	/**
	 * A flag, which is a level with two positions (off 0, on 1) whose amount is
	 * written `true` or `false` (or `1` or `0`) rather than as a position.
	 */
	flag: boolean;
	/** How many positions there are, none included: 2 for a flag. */
	positions: number;
	/**
	 * A word per position, from none upwards, or empty where the positions have
	 * no names — an unnamed level reads as its number. A flag's are `off` and
	 * `on` unless a flag Track names its two levels.
	 */
	words: readonly string[];
	/** What a sentence calls the state: a column's heading, or the value's label. */
	label: string;
	/**
	 * On an entry whose own value is the state, the column that value is read
	 * from, where it is one: so a change naming that column is told it needs none.
	 */
	column?: string;
}

/**
 * A stored choice as the sheet reads it once modifiers have had their say, or
 * the refusal thrown as a `FormulaError` (`docs/features/non-number-modifiers.md`).
 *
 * `column` is null for an entry whose own value is the state. `stored` is what
 * the note holds as the row scope already types it — a level's number, a flag's
 * boolean — and comes back exactly as given wherever nothing addresses it.
 */
export type StateReader = (
	name: string,
	column: string | null,
	stored: FieldValue | undefined,
) => FieldValue | undefined;

/**
 * What a Card dropdown a modifier may choose an option of looks like: its
 * options in list order and what a sentence calls it
 * (`docs/features/text-value-modifiers.md`).
 *
 * **Only the component knows this**, `StateShape`'s argument: that a Card is a
 * dropdown, and which options it offers, is that component's configuration.
 */
export interface ChoiceShape {
	/** What a sentence calls the dropdown: the card's label, `Size`. */
	label: string;
	/**
	 * Every option, in the order the layout lists them, its `label` the word the
	 * card shows (the value where it has none). The order is only ever the order
	 * a sentence lists them in: nothing here reads one option as above another.
	 */
	options: readonly { value: string; label: string }[];
}

/**
 * A dropdown's chosen option as the sheet reads it once modifiers have had
 * their say, or the refusal thrown as a `FormulaError`
 * (`docs/features/text-value-modifiers.md`). `stored` is what the note holds,
 * and comes back exactly as given wherever nothing chooses for it.
 */
export type ChoiceReader = (
	name: string,
	stored: FieldValue | undefined,
) => FieldValue | undefined;

/**
 * One name a component publishes to the rest of the sheet.
 *
 * A bare reference gets what the card shows: the `display` formula's result or
 * the `compute`d one where there is either, and the stored value otherwise.
 * `<name>.value` always gets the stored value, for the formula that wants the
 * raw score rather than the modifier the card puts in large type.
 */
export type ScopeEntry = {
	/** What the note stores. Referenced as `<name>.value`. */
	value?: FieldValue;
	/**
	 * How many of this entry's ceiling remain, referenced as `<name>.left`.
	 * Sits outside `ScopeEntrySource` rather than as a third alternative in
	 * it: `.left` is not a source for what the name itself is worth, so it
	 * coexists with `display` or `compute` or neither, exactly as `value`
	 * already does.
	 *
	 * Optional in a stronger sense than `display` and `compute` are: those
	 * two are how *every* entry says what it is worth, so one of them (or
	 * neither, falling back to `value`) is always live. `left` has no such
	 * universal role — most entries never set it, and `.left` is published
	 * only where this member is present at all (SPEC §5). A row's ceiling is
	 * the motivating case: arithmetic over a config field no formula on the
	 * sheet can see, the same reason `compute`'s own doc comment gives for
	 * existing, so it takes the same lazily-supplied resolver. It returns
	 * `number | undefined` rather than `compute`'s general `FieldValue`,
	 * because "how many are left" is definitionally a count and never a
	 * string or boolean — narrower on purpose, not out of laziness.
	 */
	left?: (resolve: FieldResolver) => number | undefined;
	/**
	 * That this entry's own value is a level or a flag a modifier may set, with
	 * the target alone and no `column` (`docs/features/non-number-modifiers.md`).
	 * The bare name then reads the modified state and `<name>.value` what the
	 * note stores. Only on an entry that publishes its `value`, with neither
	 * `display` nor `compute`.
	 */
	state?: StateShape;
	/**
	 * The levels and flags on this entry's row a modifier may set through a
	 * change's `column`, by column key. The component's own row scope reads each
	 * through the `StateReader` its `compute` is handed, so every reader of the
	 * row sees one state.
	 */
	states?: Readonly<Record<string, StateShape>>;
	/**
	 * That this entry's value is a buffer a grant may raise, with what the note
	 * stores of each grant's spending (`docs/features/granted-temporary-points.md`).
	 * The bare name then reads the effective buffer and `<name>.value` what the
	 * note stores. Only on an entry that publishes its `value`, with neither
	 * `display` nor `compute`; a component declaring one implements `endGrants`.
	 */
	buffer?: BufferShape;
	/**
	 * That this entry's value is a dropdown's chosen option, which a change
	 * carrying `option` may choose (`docs/features/text-value-modifiers.md`).
	 * The bare name then reads the chosen option and `<name>.value` what the
	 * note stores. Only on an entry that publishes its `value`, and in one of
	 * two pairings: alone, with neither `display` nor `compute`, where the name
	 * table folds it; or with `compute`, which is handed the `ChoiceReader` and
	 * folds it itself — a Card whose `derived` reads the chosen option.
	 *
	 * **Reached only by a change carrying `option`** (D1), never by the target
	 * alone, which is why it is not a `state`: every change already aimed at the
	 * card with an amount keeps its meaning.
	 */
	choice?: ChoiceShape;
	/**
	 * The modifier groups this name is in, by group name
	 * (`docs/features/table-row-modifier-target.md` D4). A change aimed at any of
	 * them changes this name exactly as one aimed at it by name would. Absent is
	 * none, which is every entry on a layout declaring no group.
	 *
	 * **Declared by the component, from its configuration alone**, through
	 * `components/member-groups.ts`, so the editor and the sheet read one
	 * membership. Read only by `formula/modifier-targets.ts`'s one walk.
	 */
	groups?: readonly string[];
	/**
	 * The text a reader knows this entry by, from the component's own
	 * configuration — a Card set entry's `name`, a Table row's `label` — or a
	 * fixed word from `src/en.ts` for a name the component builds itself
	 * (`docs/features/published-name-labels.md`). Absent where there is none, and
	 * the key is shown. **Display text, never identity**: nothing resolves
	 * through it, and a surface composes it only through `formula/name-label.ts`.
	 * Meaningful only on a `named` entry; the bare name is the component's own
	 * label.
	 */
	label?: string;
	/**
	 * The author's tight form of `label`, as typed (`STR` for *Strength*). Absent
	 * where none was typed, and a tight surface then draws `label` whole: it is
	 * never computed from the label or the key.
	 */
	short?: string;
	/**
	 * That `label` is a fixed word for a name the component builds itself
	 * (`Maximum`, `Temporary`), which names nothing without its component, so a
	 * surface drawing the entry alone leads it with the component wherever it
	 * draws it. Set by the component that chose the word, never inferred.
	 */
	ownWord?: true;
} & ScopeEntrySource;

/**
 * A value in some modifier group that publishes no name: a declared row with no
 * key, or a row the character added (`docs/features/table-row-modifier-target.md`
 * D5).
 *
 * **Its slot key is its position, never its label**: two rows a character added
 * may share a name, and a slot is never stored, so recomputing it from the rows
 * as they are now can never go stale. The key is `<id>[<n>]`, which no formula
 * can spell because `[` is not a character of the grammar; the row's own
 * published cell reads it through `mod.self` and nothing else can.
 */
export interface UnnamedMember {
	/** The slot key, `attacks[3]`, by the row's place in the order the card draws. */
	key: string;
	/** The row as a reader sees it, for every sentence that has to name it. */
	label: string;
	/** The author's tight form of `label`, as `ScopeEntry.short` is. */
	short?: string;
	/** The groups it is in, by group name. Never empty. */
	groups: readonly string[];
}

/**
 * One part of a published name's display text
 * (`docs/features/published-name-labels.md`). `full` has already fallen back to
 * the key; `short` is the author's text as typed, or absent.
 */
export interface LabelPart {
	full: string;
	short?: string;
	/** An entry's text is its component's own word (`ScopeEntry.ownWord`). */
	ownWord?: true;
}

/**
 * What a published name is called, as parts: never a joined string something
 * later splits. Built only by `formula/modifier-targets.ts`'s walk, and turned
 * into text only by `formula/name-label.ts`.
 */
export interface NameLabel {
	/**
	 * The publishing component: its id, which groups lines and is never shown,
	 * its label (the id where it has none) and its `short`.
	 */
	component: LabelPart & { id: string };
	/** The entry under `named`, absent for the component's own bare name. */
	entry?: LabelPart;
	/** The column a state change names on the entry's row, as its key. */
	column?: string;
}

/**
 * What a buffer a grant may raise carries to the walk
 * (`docs/features/granted-temporary-points.md`).
 *
 * **Only the component knows its spent records' spelling**, which is why they
 * travel here: the walk folds them onto the stored value without learning a
 * Pool's fence, as `StateShape` carries a level's words without the walk
 * learning a Table's columns.
 */
export interface BufferShape {
	/** What a sentence calls the buffer: the component's label, `HP`. */
	label: string;
	/**
	 * What the note stores of each grant's spending, by grant key
	 * (`<source> · <row>`), as the note spells it. Empty where nothing has been
	 * spent, and on the static read the targets are collected from.
	 */
	spent: Readonly<Record<string, string>>;
}

/**
 * What a component publishes to formulas elsewhere on the sheet (SPEC §5).
 *
 * `self` is referenced by the bare component id — an armour class is just
 * `armour_class`. `named` entries are referenced as `<id>.<name>`, which is
 * how a group of entries exposes each one: `abilities.DEX`.
 */
export interface ScopeValues {
	self?: ScopeEntry;
	named?: Readonly<Record<string, ScopeEntry>>;
	/**
	 * The values in a modifier group that publish no name (D5), in the order the
	 * card draws them. Absent is none. A formula cannot read one: only the row's
	 * own cell sees its slot.
	 */
	unnamed?: readonly UnnamedMember[];
	/**
	 * The groups a row the character adds will join, read statically from the
	 * configuration (D7): what lets the editor tell a group with no member from
	 * one whose only members are a character's rows. Absent is none.
	 */
	openGroups?: readonly string[];
}

/**
 * Evaluates one of the component's formula fields against extra names, such
 * as a table row or one ability's value. Returns null when the field has no
 * expression or it cannot be evaluated.
 *
 * `published` is what makes `mod.self` mean anything (SPEC §5): a modifier is
 * pushed at a published name, and a formula reads what was pushed at the name
 * its own result becomes. It is the exact shape `value` already has, read one
 * layer out — `value` is the number this evaluation is about, and `mod.self` is
 * what has been pushed at the name this evaluation becomes.
 *
 * **Optional, and that is a live risk rather than a convenience.** A component
 * that publishes a name and forgets to say so here reads `mod.self` as 0, and
 * nothing reports it: the accepting set is computed from the formula text, so it
 * still claims the name takes a modifier. `contract.test.ts` cannot see it
 * either, since passing an argument is not a member. It is caught only by a test
 * per publishing component, which is why Card, Card set and Table each have one.
 */
export type FieldResolver = (
	field: string,
	scope: Readonly<Record<string, FieldValue>>,
	published?: string,
	/**
	 * Whether this evaluation is for display only rather than the one that
	 * becomes the published name (SPEC §5).
	 *
	 * A component evaluating one name twice — a Card's `derived`, which becomes
	 * the name, and its `effective`, which is a second reading for the value pill
	 * — passes `true` for the second. Both see the value phase; only the one that
	 * publishes takes the result phase and the override, which land on the
	 * published number rather than on a display of what is behind it.
	 *
	 * Absent is `false`, so a component that publishes one number per name says
	 * nothing and means what it always meant.
	 */
	displayOnly?: boolean,
	/**
	 * This evaluation's own rows, resolvable as `self` in an aggregate's first
	 * argument (SPEC §5), for a component that groups rows under names. A
	 * Roster's stat passes its own band here so `count(self, Rating > 0)`
	 * walks that band and not the whole roster's.
	 *
	 * Lazy on `RowsSource`'s own terms — a row may hold a computed column that
	 * reads the rest of the sheet — and re-entry is refused rather than
	 * recursed: a stat's `derived` reading `self` over a column that reads
	 * that same stat back is a ring, caught the same way a table walking its
	 * own rows is (`formula/rows.ts`).
	 */
	self?: RowsSource,
) => FieldValue | null;

/**
 * One row an aggregate walks (SPEC §5).
 *
 * A row, unlike everything else a formula reads, has no name of its own: what
 * an aggregate is for is the rows whose number the layout does not know. So it
 * carries the two things a walk needs and nothing that could identify it.
 */
export interface RowValues {
	/**
	 * The row as a reader sees it, for wherever an error has to name one. Never
	 * as the file spells it: a name cell may hold a wikilink, and a message
	 * reading "[[Sunblade|sword]]" names nothing anybody can find on the card.
	 */
	label: string;
	/**
	 * The names this row's expressions may read. A name that would not resolve
	 * is absent rather than zero, so an expression reading it fails and the
	 * aggregate says which row — publishing a silent zero is the quietly wrong
	 * number SPEC §5 refuses everywhere else.
	 */
	values: Readonly<Record<string, FieldValue>>;
	/**
	 * The names this row declares and gives no value, and why, where a modifier's
	 * condition has to tell them from a name nothing has
	 * (`docs/features/field-change-conditions.md`, 2).
	 *
	 * A sentence's tail where no condition can ever read the field: "a text field,
	 * and no condition can read text". Null where it has a formula that came to
	 * nothing on this row, which is a mistake or a blank somewhere else.
	 */
	unread?: Readonly<Record<string, string | null>>;
}

/**
 * A component's rows, built with a resolver bound to the finished sheet.
 *
 * A factory rather than the rows themselves, and for the same reason
 * `ScopeEntry.compute` is one: a row may hold a computed column, which is a
 * formula that reads the rest of the sheet, and the sheet is the thing being
 * built. Called at most once per sheet.
 */
export type RowsSource = (
	resolve: FieldResolver,
	/** As `ScopeEntry.compute`'s: how a row reads a level or flag a modifier set. */
	state?: StateReader,
) => readonly RowValues[];

/**
 * The three things a modifier definition can do to a number (SPEC §5).
 *
 * Named steps and no priority integer: **an override applies first, an at least
 * (`upgrade`) floors what that came to, and the result-phase additions land on
 * top.** An at least passes the test below the way an override does: several
 * reduce to one number, the highest, so nothing has to be sequenced within the
 * step (`docs/features/character-forms.md`).
 *
 * Each step reducing to one number is the property the whole design rests
 * on — overrides reduce to one number (the highest), at leasts to one number
 * (the highest floor) and additions to one number (typed stacking), so there is
 * nothing to sequence *within* any step and the result cannot depend on the
 * order the enrolments are walked in.
 *
 * **"Step" and not "phase", deliberately, because this file now holds both
 * senses.** `ModifierPhase` above is SPEC §5's word for *where a modifier lands*
 * — inside the formula or on what it came to — and that is the spec's own
 * vocabulary, so it keeps the word. This one is *when the engine resolves it*,
 * overrides, then the floor, then additions, and it is comment text with no type behind it. The
 * two sat fifteen lines apart saying "phase" at each other until a review read
 * them together. "Step" is already this repository's word for it — the override
 * step is what `docs/features/modifier-definitions.md` calls this.

 *
 *
 * Foundry carried a user-facing priority integer for thirteen major versions and
 * added phases in v14 to "avoid priority competition"; its own #14519 is what
 * that fragility costs, an ADD change silently losing to a DOWNGRADE because a
 * default priority read 0. The operator is what an author picks and the phase is
 * what it implies, so naming the phase as well would be a second field saying
 * one thing — which is the priority integer arriving under a new name.
 */
export type ModifierOperator = 'add' | 'override' | 'upgrade';

/**
 * Every operator, in the order an author is offered them: the sheet's modifier
 * form and the layout editor's definitions list both iterate this, and take the
 * words from `src/en.ts`'s `OPERATOR_LABELS`.
 */
export const OPERATORS: readonly ModifierOperator[] = ['add', 'override', 'upgrade'];

/**
 * Which part of a target's arithmetic an addition lands on (SPEC §5).
 *
 * A published name has one slot and its formula decides where the slot's total
 * goes, which is what makes `floor((value + mod.self - 10) / 2)` raise a score
 * and `floor((value - 10) / 2) + mod.self` raise a modifier. That is right for
 * the *layout* and wrong for the *character*: on one ability card a belt raises
 * the score and a blessing adds to the check, and the formula cannot be both.
 *
 * So the slot has two totals and a modifier says which it joins.
 *
 * - `value` — inside the formula, which is what `mod.self` resolves to. The
 *   default, and what every modifier written before this existed is.
 * - `result` — added to the number the formula came to, after it ran. The phase
 *   an override has always been in.
 *
 * **They contest separately**, which falls out of what they are: an item bonus to
 * a score and an item bonus to a check are two different quantities, so the
 * best-of-a-type rule runs once per phase rather than across both.
 *
 * **Only additions carry one.** An override sets the published number and stays
 * where it has always been, in the result phase; a "set your Strength score to
 * 21" would be a value-phase override and needs the *component* to take part,
 * since `value` is passed into the evaluation rather than owned by it.
 */
export type ModifierPhase = 'value' | 'result';

/**
 * Which phase a modifier lands in, from whatever its `applies` holds.
 *
 * **This predicate is the backward-compatibility guarantee, not a convenience.**
 * Every modifier in every layout and every note written before the phase existed
 * says nothing, and all of them must go on meaning what `mod.self` has always
 * meant. So the default is load-bearing in the direction it points: anything but
 * the literal `result` is `value`, which leaves a hand-edited typo doing what it
 * did before rather than silently moving it onto a number the author never aimed
 * at.
 *
 * Beside the type on `operatorOf`'s own terms, and it arrives with that entry's
 * history rather than repeating it: the operator's default was spelled out at
 * four sites after being extracted at one, and this one had reached **five** —
 * twice as a private function of this exact name and body in two files that do
 * not mention each other, each re-arguing the fallback in its own words. `PATTERNS`
 * §1's one-step tier is explicit that a predicate extracts on the *second*
 * consumer, because the only thing a guard test over two copies could assert is
 * that they still agree, and one name says that for free. One copy drifting to
 * `!== 'value'` is the whole risk, and it is silent.
 *
 * `unknown` rather than `ModifierPhase | undefined`, for `operatorOf`'s reason and
 * one more of its own: the parse tier holds a definition straight out of a layout
 * file where every member is still free, and it reads the key **trimmed**, so the
 * trim belongs here or the parser and its four siblings disagree about
 * `" result "`.
 */
export function phaseOf(raw: { applies?: unknown }): ModifierPhase {
	return typeof raw.applies === 'string' && raw.applies.trim() === 'result'
		? 'result'
		: 'value';
}

/**
 * Which step a definition belongs to, from whatever its `operator` holds.
 *
 * **The fact worth naming is the default**: anything but the literal `override`
 * is `add`, which is what a definition that says nothing is — and a misspelt
 * operator adding rather than setting is the safe direction to be wrong in, since
 * an addition of the wrong size is visible in the breakdown where a silent
 * override replaces a number the reader can no longer account for.
 *
 * Beside the type rather than in a reader, on `isContainer`'s own terms: a
 * predicate over a shape is the shape's, and this one was spelled out at four
 * sites after being extracted at one. The drift the one-step tier warns about is
 * concrete here — add a third operator and the editor's
 * `Record<ModifierOperator, string>` stops compiling, deliberately, while four
 * hand-written ternaries silently map it to `add`.
 *
 * `unknown` rather than the declared type, because two of the four callers hold a
 * definition straight out of a layout file where every member is still free.
 */
export function operatorOf(raw: { operator?: unknown }): ModifierOperator {
	return raw.operator === 'override' || raw.operator === 'upgrade'
		? raw.operator
		: 'add';
}

/**
 * Whether an operator contests by value in the result phase, rather than adding
 * in a phase of its own choosing and stacking by type.
 *
 * **Sets** and **At least** (`upgrade`, `docs/features/character-forms.md`) both
 * name a number the published value becomes or is floored at, so neither carries
 * a phase (it is the result phase by construction) nor a bonus type (the highest
 * wins whatever either is called). One predicate rather than `=== 'override'` at
 * every site that asks it, on `operatorOf`'s own argument: a third operator
 * arriving found nine such comparisons, each of which would have read an at least
 * as an addition.
 */
export function contestsByValue(operator: ModifierOperator): boolean {
	return operator !== 'add';
}

/**
 * One change the layout names, which a character's row may enrol in (SPEC §5).
 *
 * **It lives in the layout and never in a note.** A row that enrols in one holds
 * the name and nothing else, so editing a definition moves every character on the
 * layout at once — which is what the named tier is *for*, and every tool surveyed
 * recommends it for whatever repeats.
 *
 * **The other tier is `TypedEffect` below**, and the difference between the two is
 * exactly §7's edge: a definition has a name something else can spell, and a typed
 * effect has none. That is why the two are separate interfaces of the same shape
 * rather than one expressed in terms of the other.
 *
 * **The note holds no derived record of what a modifier did**, either. Everything
 * recomputes from the layout on every render, which is what makes every answer to
 * a layout edit "the cell keeps its text" rather than "the number is stuck at
 * what it was set to" — Sandbox System Builder's issue #15, which caches on the
 * actor what a shared definition did and cannot reverse it once the definition
 * moves.
 */
export interface ModifierDefinition {
	/**
	 * What a cell stores and what the form shows.
	 *
	 * Contains no `;` and reads as no assignment (SPEC §4.2): whatever
	 * separates two parts of a cell, a name containing it breaks, and whatever
	 * discriminates a typed part, a name matching it is read as one.
	 * `parse/modifier-definitions.ts` reports and drops both, through the two
	 * tests `parse/modifier-cell.ts` exports.
	 */
	name: string;
	/**
	 * The flat spelling of one change, for a definition written before a
	 * definition could name several (`docs/features/multi-change-definitions.md`).
	 *
	 * **Optional together with the four below, and only because `changes` may
	 * carry them instead.** A definition holding neither names no value, which is
	 * what a blank `target` already was. A definition holding both is read through
	 * `changes` and told that these are ignored — the author's bytes stay, which is
	 * SPEC §10 applied to a hand-edited layout.
	 */
	target?: string;
	/**
	 * Which level or flag on the target's row this change sets, where it sets one
	 * (`docs/features/non-number-modifiers.md`). Absent is the value itself, which
	 * is what every definition written before this existed means.
	 *
	 * **An address only a modifier uses**, never a published name: `target` stays
	 * the row's own name, so SPEC §5's names gain no third segment.
	 */
	column?: string;
	/** Omitted for 'add', which is what a definition that says nothing is. */
	operator?: ModifierOperator;
	/** An expression, evaluated in the enrolling row's scope. */
	amount?: string;
	/**
	 * Which of a Card dropdown's options this change chooses, by its value
	 * (`docs/features/text-value-modifiers.md`). Absent is an ordinary change,
	 * which is what every definition written before this existed means.
	 *
	 * **A literal and never an expression**: the language has no strings, so no
	 * amount could name `Large`. It is an address the way `column` is, read by
	 * nothing but the modifier walk, and it publishes no name. Present, the
	 * amount is ignored, and only Sets may carry one.
	 */
	option?: string;
	/** One of the layout's `modifierTypes`. Absent is untyped. */
	bonusType?: string;
	/**
	 * Which phase this addition lands in. Omitted for `value`, which is what a
	 * definition that says nothing is, and what every definition written before
	 * the phase existed stays.
	 */
	applies?: ModifierPhase;
	/**
	 * An expression; absent means always.
	 *
	 * **On the definition and never on a change**, so every change a definition
	 * names is on or off together: the condition is a fact about the *thing* — the
	 * ring is worn, the spell is up — and not about each arithmetic clause. A boon
	 * granting one change always and another only sometimes is two definitions,
	 * and the row's cell names both.
	 */
	when?: string;
	/**
	 * A condition on each value a group target reaches, reserved and refused in
	 * v1 (`docs/features/table-row-modifier-target.md` D8). Present, the change
	 * keeps its bytes and changes nothing, and the definitions list says so.
	 */
	where?: string;
	/**
	 * Words shown at the target, behind a note mark, while this applies
	 * (`docs/features/modifier-notes.md`). The flat spelling's, like the four
	 * above it; `changes[].note` where the definition lists its changes.
	 *
	 * **Never an expression**, and nothing reads one: no formula, no condition.
	 * A change carrying a note may leave its amount blank, which is a complete
	 * change rather than an unfinished one.
	 */
	note?: string;
	/**
	 * Every value this definition moves, where it names more than the flat
	 * spelling can.
	 *
	 * Absent is the flat spelling above, which is what every definition written
	 * before this existed is and what one still round-trips as. Present, it is
	 * what the sheet reads and the five members above are ignored.
	 */
	changes?: readonly ModifierChange[];
}

/**
 * The members `ModifierChange` declares, as a list something can walk.
 *
 * **One copy, because the only thing a test over two could assert is that they
 * still agree** (`PATTERNS.md` §1's one-step tier, which extracts a *set* on the
 * second consumer). It had two: `parse/modifier-definitions.ts` reports the flat
 * members it finds beside a `changes` list as ignored, and the layout editor's
 * **Add change** moves and deletes exactly those members when it converts a flat
 * definition. Those are two halves of one contract — add a sixth member to the
 * interface and update only the parser's copy, and **Add change** strands the key
 * while the parser reports a fault the editor just caused.
 *
 * Here rather than in either consumer because it is the *shape's* own fact, and
 * because `contract.test.ts` reads this file's declarations by regex — so the
 * list is [checked] against the interface below rather than held by two comments
 * pointing at each other.
 */
export const MODIFIER_CHANGE_KEYS = [
	'target',
	'column',
	'operator',
	'amount',
	'option',
	'bonusType',
	'applies',
	'where',
	'note',
] as const;

/**
 * One value a modifier definition moves: everything a definition used to carry
 * flat, minus its name and its condition (SPEC §5).
 *
 * **The third of three interfaces of nearly one shape, and it is deliberately
 * not the other two.** `TypedEffect` below is a *nearer* miss than
 * `ModifierDefinition` was — it differs from this only by `when` — which is
 * exactly why `TypedEffect = ModifierChange & { when?: string }` is refused:
 * it would make a typed effect "one change of a definition with no name yet",
 * which is the promotion-in-place §7 forbids. `contract.test.ts` holds the field
 * list once across all three.
 *
 * **Each change is a full, independent contributor.** Two changes of one
 * definition may carry different bonus types and different phases; two landing on
 * the same target contest exactly as two separate definitions would, with no
 * special case for sharing a parent.
 */
export interface ModifierChange {
	/** The published name this changes. */
	target: string;
	/** As `ModifierDefinition.column`: a level or flag on the target's row. */
	column?: string;
	/** Omitted for 'add', which is what a change that says nothing is. */
	operator?: ModifierOperator;
	/** An expression, evaluated in the enrolling row's scope. */
	amount: string;
	/** As `ModifierDefinition.option`: a dropdown's option, by its value. */
	option?: string;
	/** One of the layout's `modifierTypes`. Absent is untyped. */
	bonusType?: string;
	/**
	 * Which phase this addition lands in. Omitted for `value`, which is what a
	 * change that says nothing is.
	 */
	applies?: ModifierPhase;
	/** As `ModifierDefinition.where`: reserved, and refused in v1. */
	where?: string;
	/**
	 * Words shown at the target while this applies. Absent where blank, and a
	 * change with one needs no amount: it moves no number, so it is a note-only
	 * change rather than an unfinished one.
	 */
	note?: string;
}

/**
 * One effect typed on a row: a definition with no name and no home in the layout
 * (SPEC §2, and §13's two-tier entry).
 *
 * **Deliberately the same shape as `ModifierDefinition` minus its name, and
 * deliberately not `Omit<ModifierDefinition, 'name'>`.** The two are the same
 * shape for a reason that will not hold forever: a definition is a thing with a
 * name in a shared file and an effect is an anonymous fact in a note, and §7's
 * edge is precisely that being nameable is what separates them. Naming one in
 * terms of the other invites the next feature to give a typed effect a name in
 * place, which is the thing §7 forbids. Two interfaces, one comment each pointing
 * at the other, and `contract.test.ts` holds the field list once.
 *
 * **It is not a cache of anything**, which is §1's one absolute rule. A cache is a
 * second copy of a fact whose first copy can move underneath it; a typed effect
 * has no first copy, because nothing else holds it. That is also why promotion
 * *converts* the row it promoted (§8) rather than leaving the text behind.
 */
export interface TypedEffect {
	/** The published name this changes. */
	target: string;
	/**
	 * As `ModifierDefinition.column`, spelled in a cell as ` in <column>` after
	 * the amount. Absent spells nothing, so every cell written before this keeps
	 * its bytes.
	 */
	column?: string;
	operator: ModifierOperator;
	/**
	 * An expression, evaluated on the row that typed it.
	 *
	 * **May be blank, which is an unfinished effect: it changes nothing and is not
	 * an error** (SPEC §4.2) — unless the effect carries a note, when it is a
	 * complete note-only effect. That is what makes the form safe to commit one
	 * field at a time — the part exists the moment a target is chosen, and it must
	 * not blank a card while the reader is still typing.
	 */
	amount: string;
	/**
	 * As `ModifierDefinition.option`, spelled in a cell in the amount's place as
	 * `option: Large`. Absent spells nothing, so every cell written before this
	 * keeps its bytes; present and blank is an unfinished option change, which
	 * keeps the address while the reader has not chosen yet.
	 */
	option?: string;
	/**
	 * One of the layout's `modifierTypes`. Absent is untyped.
	 *
	 * **The one thing stored in a note that names the layout's vocabulary**, which
	 * amends SPEC §5's "nothing stored ever names a type" from a construction
	 * guarantee to a rule: a type the layout no longer declares is rendered, not
	 * corrected — the effect applies and contests as its own kind.
	 */
	bonusType?: string;
	/**
	 * Which phase this addition lands in. Omitted for `value`, which is what an
	 * effect that says nothing is — so every cell written before the phase
	 * existed keeps meaning exactly what it meant.
	 */
	applies?: ModifierPhase;
	/** An expression; absent means always. */
	when?: string;
	/**
	 * A condition on each value a group target reaches, spelled in a cell as
	 * ` where: <condition>` before the note (`docs/features/table-row-modifier-target.md`
	 * D8). **Reserved and refused in v1**: present, blank included, the part keeps
	 * its bytes and changes nothing, and the row says why.
	 */
	where?: string;
	/**
	 * Words shown at the target while this applies, spelled last in the cell as
	 * ` note: <text>`. Holds no `;`, which would split the part.
	 */
	note?: string;
}

/**
 * A definition as a sheet shows one: the layout's own words, normalised to one
 * shape, with what to call each value it changes.
 *
 * The label travels with the change rather than being looked up per surface,
 * so the editor's list, the form's line and a breakdown all call the value the
 * same thing: "Armour class" where `armour_class` is the name. A typed effect has
 * no view of its own — the form and the sheet label its target through
 * `ModifierContext.published`, which is the same derivation.
 *
 * **Deliberately not `extends ModifierDefinition`**, which it used to be. The two
 * spellings of a definition are the parser's business and nobody else's, so a
 * view that still carried `target` and `amount` would let a reader downstream ask
 * a question with two answers on a definition naming two values.
 */
export interface ModifierDefinitionView {
	/** The layout's own name for it, which is what a cell stores. */
	name: string;
	/** An expression governing every change below; absent means always. */
	when?: string;
	/**
	 * Every change this definition names, **always present and always
	 * normalised**: a definition still spelled flat arrives here as a one-entry
	 * list, and one holding `changes: []` as a single blank change, which is what
	 * a definition naming no value already was.
	 *
	 * The consequence is the property worth keeping: **nothing downstream of
	 * `parse/modifier-definitions.ts` reads a definition's flat members again.**
	 * The two spellings exist inside `parse/`, and the formula layer, the sheet
	 * and the editor's report all see one shape.
	 */
	changes: readonly ModifierChangeView[];
}

/**
 * One change as a sheet shows one: the layout's own words, plus what to call the
 * value it moves.
 *
 * **The label is here and not on the definition**, which is where it used to be:
 * a definition naming two values has two labels, so one at the top could only
 * ever mean the first. Moving it is what made the compiler find every reader.
 */
export interface ModifierChangeView extends ModifierChange {
	/** The publishing component's own label, or the bare name where none. */
	targetLabel: string;
}

/**
 * One group a modifier may aim at instead of one value
 * (`docs/features/table-row-modifier-target.md` D6).
 *
 * **Two strings and nothing else**, which is what refuses derived membership at
 * the read: a group is a word, and which values are in it is declared on each
 * value. `name` is what a cell spells after `@`; `label` is what every surface
 * shows, the name where it is blank.
 */
export interface ModifierGroup {
	name: string;
	label: string;
}

/**
 * One value a layout mirrors into each character's frontmatter (SPEC §9).
 *
 * **Layout data, and not a component's.** No `ComponentConfig` gains a key and no
 * component learns that it is promoted: the destination is a vault-global property
 * namespace, so the decision is about the destination rather than about any one
 * source, and `SPEC` §3.2 keeps the list in the layout file. A per-component flag
 * could not carry an author-named key for `abilities.DEX` at all
 * (`docs/features/promoted-fields.md`).
 *
 * **Two strings and nothing else, because a promoted field names a value and
 * never an expression.** A formula here would be a second formula surface with no
 * card to report its errors on; the answer to "I want something computed
 * promoted" is to put it on a card, which is also how its author sees it.
 */
export interface PromotedField {
	/**
	 * A published name, exactly as a formula would write it — including the
	 * `.value` and `.left` forms, which is what lets the author rather than the
	 * plugin choose a Track's projection.
	 */
	name: string;
	/**
	 * The frontmatter property the value is written under.
	 *
	 * **Named by the author and never derived from the name above**, which is the
	 * mechanism the whole feature rests on: Obsidian gives every property of one
	 * name the same type everywhere in a vault, so the collision is the author's
	 * to own — and nothing has to invent a key for `slots.L1.count`, in a format
	 * with no object property type to nest one in.
	 */
	property: string;
}

/**
 * The colours a form in play may tint the sheet in
 * (`docs/features/form-tint-colour.md`), accent first, which is the default.
 *
 * **One list with several readers** — a config field's options, a fence value's
 * validation, the push's type, the decoration's attribute and the stylesheet's
 * rules — so it is declared once, on `docs/PATTERNS.md` §1's one-step tier for
 * a set. Here beside `ModifierPush` because the push is the contract that
 * carries one. Each is a theme variable, never a literal: `accent` is
 * `--interactive-accent` and every other is the theme's `--color-<name>`
 * (`docs/UI.md` §1). There is no brown, because the theme has none.
 * `styles.test.ts` holds every entry to a rule in `sheet.css`, and no rule to a
 * colour outside it.
 */
export const TINT_COLOURS = [
	'accent',
	'red',
	'orange',
	'yellow',
	'green',
	'cyan',
	'blue',
	'purple',
	'pink',
] as const;

export type TintColour = (typeof TINT_COLOURS)[number];

/**
 * The attribute naming one of `TINT_COLOURS` on an element, which the
 * stylesheet maps to its theme variable one rule per word, so no element
 * carries an inline colour. Beside the list it carries: the tint pass writes it
 * on each box and tag it paints, and a Stat block on its swatch.
 */
export const TINT_ATTRIBUTE = 'data-sheetsmith-tint';

/**
 * What a control that opens a record's compendium entry says of itself: the tie of
 * that entry, and the record's place in the data. A component stamps both on it, and
 * the way back from the entry finds it by them, whichever component that was.
 */
export const OPENS_TIE_ATTRIBUTE = 'data-sheetsmith-opens-tie';
export const OPENS_RECORD_ATTRIBUTE = 'data-sheetsmith-opens-record';

/**
 * A stored word as a tint, or null where it is none: trimmed and matched
 * without case, so `Green` is green, which is the same word and not a guess.
 * Anything outside the list is null, never its nearest neighbour.
 */
export function tintColourOf(word: string): TintColour | null {
	const wanted = word.trim().toLowerCase();
	return TINT_COLOURS.find((colour) => colour === wanted) ?? null;
}

/**
 * One part of one row's modifier cell (SPEC §5).
 *
 * **A push is one part, as raw text.** The row says what its cell says and hands
 * over its own scope; the formula layer decides whether that text is a name or an
 * assignment and resolves it. So the push holds no operator, no bonus type, no
 * amount column and no failure channel, and **`scopeModifiers` cannot know what a
 * definition is** — which is Sandbox System Builder's actor entry, the one shape
 * in the surveyed category that a shared definition is safe under.
 *
 * **That sentence is true of the push and no longer true of the component**, which
 * this wave has to say rather than leave standing. The form shows and writes a
 * target, an operator, an amount, a bonus type and a condition, so Table knows a
 * modifier has five slots. It still does not resolve one, does not know what a
 * bonus type means arithmetically, and does not know what an operator does: the
 * parse and the spelling are `parse/modifier-cell.ts`'s, the resolution is
 * `formula/`'s, the labels and the option lists are the context's. The honest
 * statement is that the component knows the *shape* of a modifier and none of its
 * meaning.
 *
 * What it publishes is unchanged: nothing. A modifier row publishes no name; a
 * slot is published by the sheet under `mod.<name>`; `<id>.<row name>` still
 * fails as an unknown name. **And a typed effect publishes nothing either**, which
 * is §7's edge read at the contract: it has no name, so there is no spelling by
 * which anything could reach it.
 */
export interface ModifierPush {
	/**
	 * One part of one modifier cell, as the cell spells it: a definition's name,
	 * or an assignment.
	 *
	 * **Raw text rather than a parsed part, deliberately.** That is what keeps
	 * `scopeModifiers` unable to know what a modifier *is*: Table splits a cell on
	 * `;` and pushes each part's own bytes, and nothing in the push says which tier
	 * it is.
	 */
	part: string;
	/**
	 * The component the row lives on, as its label reads.
	 *
	 * Set by the component, which is the only thing holding its own label at
	 * this point. It is here because a row's label is not enough to name a
	 * source: two modifier tables on one sheet, worn items and weapons, can each
	 * hold a row called "Ring", and a breakdown listing both gives the reader two
	 * lines they cannot tell apart. `modifierBreakdown` decides when to show it.
	 */
	source: string;
	/**
	 * The row: its reader-facing label and the names its expressions may read.
	 *
	 * `RowValues` whole rather than its two members spread, because the row is
	 * already a named thing in the contract and an enrolment is a row plus which
	 * definition it enrols in.
	 */
	row: RowValues;
	/**
	 * That the row belongs to a state the character is currently in — a form
	 * that is on — so a value it changes is tinted on the sheet
	 * (`docs/features/character-forms.md`, "The tint").
	 *
	 * **A fact about the row, never about the modifier**, which is what keeps
	 * this interface's opening sentence true: the push still carries no target,
	 * no bonus type, no amount and no reason. Absent is false, which is every
	 * push written before this existed. Nothing here names the component that
	 * sets it; a Table could flag a Conditions row tomorrow.
	 */
	inPlay?: boolean;
	/**
	 * The colour a row in play tints what it changes
	 * (`docs/features/form-tint-colour.md`). **A fact about the row, as `inPlay`
	 * is**, on the same argument. Meaningless without `inPlay`, and ignored there.
	 * Absent is the accent, which is every push written before this; the accent
	 * is written as absence.
	 */
	tint?: TintColour;
}

/**
 * A component's enrolments, built with a resolver bound to the finished sheet.
 *
 * A factory for exactly `RowsSource`'s reason: a row may hold a computed column,
 * which is a formula that reads the rest of the sheet, and the sheet is the
 * thing being built.
 *
 * **The explainer went with the definition.** It was here because a slot refused
 * for an unreadable amount had to name the row *and the reason*, and a resolver
 * returning null could not. The amount is now evaluated in the formula layer,
 * which holds the reason in hand, so the failure channel and its explainer both
 * leave the component.
 */
export type ModifierSource = (resolve: FieldResolver) => readonly ModifierPush[];

/**
 * One contributor to a modified number, as a reader is shown it.
 *
 * A suppressed line is listed rather than dropped, and that is the whole reason
 * a breakdown beats a mark: a reader who bought two rings of protection and
 * watched the number not move will otherwise conclude the plugin is broken.
 */
export interface ModifierLine {
	/** The row as a reader sees it — `RowValues.label`'s rule, one layer out. */
	label: string;
	/** The component the row lives on, for wherever the row alone is ambiguous. */
	source: string;
	/**
	 * The modifier, as the layout spells its name, or absent where it has none.
	 *
	 * **Here because a row is not a contributor once a row can apply two.** While a
	 * cell held one name, an item's row was named after the modifier it applied and
	 * the two words were the same word — so a line naming the row named the change
	 * too, by coincidence. A cell holding a list breaks that: the Bracers of
	 * Defence reach armour class from a row called *Belt of Giant Strength*, and a
	 * line carrying only the row told a player a Strength item was giving them
	 * armour class.
	 *
	 * The layout's own spelling rather than the cell's, so this line, the form's
	 * line and the editor's list all say one thing — a stray never reaches a
	 * breakdown at all, so there is no case where the cell's text is the only
	 * spelling there is.
	 *
	 * **Optional, because a typed effect has no name and §7's edge says it never
	 * will.** The line then falls back to the row's own label, and **the outcome
	 * half is what tells two lines on one row apart** — a row applying a typed
	 * `item +2` and a typed `circumstance +1` reads as two lines with the same label
	 * and two different changes, which is exactly the question the reader is asking.
	 */
	definition?: string;
	/**
	 * Which phase this line belongs to, so a line can read "sets to 18" rather
	 * than "+18". A fact rather than text: the wording is assembled in
	 * `components/modifier-breakdown.ts`, which is where it already is.
	 */
	operator: ModifierOperator;
	/**
	 * The declared stacking type, or null where the modifier is untyped.
	 *
	 * Always null on an override, because overrides do not contest by type: the
	 * highest wins whatever either of them was called.
	 */
	type: string | null;
	amount: number;
	/**
	 * Which phase this addition landed in, so a breakdown can say so where it
	 * matters and stay quiet where it does not.
	 *
	 * Always `result` on an override, whose phase is fixed by construction (SPEC
	 * §5): it replaces the number the formula came to, which is where the result
	 * phase lands. The *line* does not say so — `change()` reads "sets to N" and
	 * never reaches this — but the field carries the phase rather than the wording,
	 * and it read `value` until a review put the two sentences side by side.
	 *
	 * **Optional, and absent means `value`** — the same default `TypedEffect` and
	 * `ModifierDefinition` already carry, for the same reason. `stackModifiers`
	 * always sets it; what the default buys is that a reader constructing a line
	 * to ask a question about something else need not state a phase to do it.
	 */
	applies?: ModifierPhase;
	/** Why this line contributes nothing, or null where it does. */
	suppressed: string | null;
	/**
	 * That the row this line came from is in play (`ModifierPush.inPlay`), which
	 * is what the sheet's tint reads: an applied line carrying it is a value a
	 * form changed. Absent is false.
	 */
	inPlay?: boolean;
	/** The push's own `tint`, carried only beside `inPlay`. Absent is the accent. */
	tint?: TintColour;
	/**
	 * The modifier groups this line reached its value through, where it was
	 * aimed at a group rather than at the value by name
	 * (`docs/features/table-row-modifier-target.md` D9). Absent is aimed by name.
	 * **Never dropped from the line**: nothing else on it says the change was not
	 * aimed here, which is the first thing a reader asks of a number that moved.
	 */
	via?: readonly ModifierGroup[];
}

/**
 * One note pushed at a name, as a reader is shown it
 * (`docs/features/modifier-notes.md`).
 *
 * **Its own type and not a `ModifierLine` with no amount**, because a note is not
 * a contributor: it is never stacked, never contested and never part of a total,
 * so a line type carrying an operator, a bonus type and an amount would invite a
 * reader of the arithmetic to count it. The identifying half is the same three
 * tokens a line has, so a breakdown names both groups one way.
 */
export interface ModifierNote {
	/** The row as a reader sees it, `ModifierLine.label`'s rule. */
	label: string;
	/** The component the row lives on, for wherever the row alone is ambiguous. */
	source: string;
	/** The modifier's own name, or absent for a note typed on the row. */
	definition?: string;
	/** The note as the layout or the cell spells it. */
	text: string;
	/**
	 * Why the note is listed and not applying, or null where it applies: only a
	 * condition that would not resolve. A false condition lists nothing, as an
	 * inactive contributor lists nothing.
	 */
	suppressed: string | null;
}

/**
 * One modifier whose condition is at fault, so it is listed and not applied
 * (`docs/features/field-change-conditions.md`, 3).
 *
 * **Its own type and not a suppressed `ModifierLine`**, on `ModifierNote`'s
 * reason: it contests with nothing, a total never counts it, and its amount may
 * be one nobody could work out. The one line covers a note the same change
 * carries, so one modifier is one line.
 */
export interface StoppedModifier {
	/** The row as a reader sees it, `ModifierLine.label`'s rule. */
	label: string;
	/** The component the row lives on, for wherever the row alone is ambiguous. */
	source: string;
	/** The layout's name for it, or absent for one typed on the row. */
	definition?: string;
	/** The groups that reached this value, as `ModifierLine.via`. */
	via?: readonly ModifierGroup[];
	operator: ModifierOperator;
	type: string | null;
	applies: ModifierPhase;
	/** What it would come to, a position at a level or flag, or null where it would not resolve. */
	amount: number | null;
	/** The option it would choose, where it chooses one. */
	option?: string;
	/** The words it would show. */
	note?: string;
	/** Set where the words are all it does. */
	noteOnly?: true;
	/** Why, as a clause: `its condition reads "Active", and nothing on this sheet is called that`. */
	reason: string;
}

/**
 * What applies at one name, and what it comes to.
 *
 * The total travels with the lines rather than being re-added by whoever draws
 * them. It is `roundSum`'s answer over the pushes, and a second addition of the
 * applied lines could only be held to it by a test asserting the two still agree
 * — which is what one number says for free (PATTERNS §1). The number on the
 * card, the last line of the breakdown and a formula reading the slot all come
 * from the same sum.
 */
export interface ModifierBreakdown {
	lines: readonly ModifierLine[];
	/**
	 * The winning override, or null where nothing overrode the value.
	 *
	 * The total line changes shape on this and on nothing else: with nothing
	 * overriding it is `Total +3`, and with an override it is the value —
	 * `Total 19` — because base-plus-total is no longer the arithmetic and a
	 * signed number there would invite the reader to add it to something.
	 */
	override: number | null;
	/**
	 * The winning at least, or absent or null where none was pushed.
	 *
	 * Whether it raised the number is not a second field: the winning line's
	 * `suppressed` says so (`already higher` where it did not), and that line is
	 * decided where the published evaluation compares the two
	 * (`formula/resolve.ts`), so the total line, the tint and the breakdown read
	 * one fact. Optional on `resultTotal`'s rule.
	 */
	atLeast?: number | null;
	/** The value-phase total, which is what `mod.<name>` itself resolves to. */
	total: number;
	/**
	 * The result-phase total, added to what the target's formula came to.
	 *
	 * Separate from `total` because they are separately contested and land in
	 * different places: a formula reading `mod.self` gets the first, and only the
	 * evaluation that becomes the published name gets the second.
	 *
	 * **Optional, and absent means 0**, on `applies` above's rule: the phase is
	 * what a sheet gains here, and a breakdown built to ask about anything else
	 * does not acquire a second number to state.
	 */
	resultTotal?: number;
	/**
	 * The notes pushed at this name, in walk order, never combined.
	 *
	 * **Optional, and absent means none**, on `resultTotal`'s rule and for a
	 * reason of its own: every breakdown on a sheet with no notes is then the
	 * object it always was, which is what keeps every popover, `title` and
	 * accessible name built from one byte-identical. Present only where there is
	 * at least one, and only at a name whose component draws notes.
	 */
	notes?: readonly ModifierNote[];
	/**
	 * The modifiers stopped by their own condition, in walk order. Optional and
	 * absent means none, on `notes`' rule. They are in no total above.
	 */
	stopped?: readonly StoppedModifier[];
}

/**
 * One name a modifier may be pushed at, and what to show for it.
 *
 * The layout editor's **Value** picker, now that a definition names the values
 * it moves once instead of every row naming one. Foundry's own Active Effects article
 * tells users to press F12 and run a console script to enumerate attribute keys;
 * this is the answer to that, moved from the sheet to the one place a target is
 * chosen.
 */
export interface ModifierTarget {
	/** The published name, as a formula and a definition's target spell it. */
	name: string;
	/** What to show for it: the full breadcrumb, `Abilities · Strength`. */
	label: string;
	/**
	 * The parts `label` was composed from, for a surface that draws another
	 * width (`docs/features/published-name-labels.md`). Set by the walk on every
	 * target it builds; absent only on one built by hand, which reads `label`.
	 */
	parts?: NameLabel;
}

/**
 * What one part of one row's modifier cell comes to, as the cell draws itself.
 *
 * Members rather than a discriminated union, because every consumer reads
 * `applies`, `amount`, `targetLabel` and `suppressed` regardless of tier — so a
 * union would make four common reads a narrow each. Keeping the rule in one
 * boolean is also what stops a component re-deriving it from the nullable members
 * and getting a different answer from the mark on the number.
 */
export interface ModifierOutcome {
	/**
	 * The definition this part names, or null where it names none or is typed.
	 *
	 * **`definition` and `typed` are both nullable and never both set**: a stray
	 * part has neither, a named part has the first, a typed part has the second.
	 */
	definition: ModifierDefinitionView | null;
	/**
	 * Which of that definition's changes this outcome is about, or null where the
	 * part names no definition.
	 *
	 * **One outcome is about one change, which is what a definition naming several
	 * made necessary and what makes every reader below single-valued again.** It
	 * is also the one place the change's own operator, bonus type and raw amount
	 * are reachable from an outcome, so `modifier-breakdown.ts` reads them here
	 * rather than re-deriving them off the definition — which on a definition
	 * naming two values could only ever have meant the first.
	 */
	change: ModifierChangeView | null;
	/** The effect this part spells out, or null where it names a definition. */
	typed: TypedEffect | null;
	/**
	 * What the reader is shown this modifier changes, and its label.
	 *
	 * Both are blank on a stray, where there is no target to name. The label is
	 * the component's own word for the value wherever the sheet publishes it, so a
	 * player reads `Passive perception` and never `passive_perception`.
	 */
	target: string;
	targetLabel: string;
	/**
	 * What the target is called, as parts, wherever `target` is a name this
	 * layout publishes (`docs/features/published-name-labels.md`): a surface
	 * drawing a width other than `targetLabel`'s full one composes from these
	 * through `formula/name-label.ts`. Absent on a stray, on a part aimed at
	 * groups, and on a target the layout does not publish.
	 */
	targetName?: NameLabel;
	/**
	 * Whether this row is changing its target's value. The glyph reads this and
	 * nothing else.
	 */
	applies: boolean;
	/**
	 * What the amount comes to on this row, or null where it could not be worked
	 * out — an unknown definition, an unfinished typed effect, or an expression
	 * that will not resolve.
	 *
	 * Present on a row whose condition is false, deliberately: the form then says
	 * what the row *would* do, which is the question a reader looking at a stowed
	 * item is asking — and it is what a line in the form's `Modifier` select says
	 * about a definition the row does not apply at all.
	 */
	amount: number | null;
	/**
	 * Whether the condition holds on this row, or null where there is none.
	 * Carried rather than folded into `suppressed` because "not right now" and
	 * "not applied" are different facts and the form says them in different words.
	 */
	condition: boolean | null;
	/**
	 * Why it is not applying, where the reason is not the condition: a larger
	 * bonus of its type, a higher override, an amount that will not resolve.
	 * Null where it applies, and null where the condition is what stopped it or
	 * where its row pushed nothing (`unpushed`).
	 */
	suppressed: string | null;
	/**
	 * Set where the one thing stopping this part is that its row pushed nothing,
	 * as a Stat block's form that is off pushes nothing: `applies` is then false
	 * and `suppressed` null, because the part lost no contest it never entered.
	 * Absent on a row that pushed, and on a part something of its own stops — a
	 * false condition, a missing amount, a target that takes no modifiers —
	 * which says that instead. On a part aimed at groups it is set where that is
	 * so of any member, on `applies`' own any-not-every rule: a member with a
	 * reason of its own is then `reach.missed`, and `reach.unpushed` counts the
	 * rest.
	 */
	unpushed?: true;
	/**
	 * What this part's note is doing, where the amount's verdict does not say it
	 * (`docs/features/modifier-notes.md`): why it is not shown, at a name that
	 * cannot show one, or that it still shows, beside an amount that changes
	 * nothing. Absent everywhere else, so an outcome with no note is the object it
	 * always was.
	 *
	 * Separate from `applies` and `suppressed` because those are the *amount's*
	 * verdict, judged exactly as before notes existed, and the note's can differ
	 * from it either way.
	 */
	noteLine?: string;
	/**
	 * The shape of the level or flag this part sets, where it sets one
	 * (`docs/features/non-number-modifiers.md`): `amount` is then a position, and
	 * the words say it as `at least Proficient` rather than as a number. Absent
	 * on every part aimed at a number, so such an outcome is the object it was.
	 */
	state?: StateShape;
	/**
	 * That this part grants temporary points to a buffer
	 * (`docs/features/granted-temporary-points.md`): `amount` is then whole
	 * points, and the words say it as `grants 10`. Absent on every other part.
	 */
	grant?: true;
	/**
	 * The dropdown this part chooses an option of, and the option it names
	 * (`docs/features/text-value-modifiers.md`): the words then say it as `sets
	 * to Large`, in the option's label. Absent on every other part, so such an
	 * outcome is the object it was.
	 */
	choice?: { shape: ChoiceShape; option: string };
	/**
	 * How far a part aimed at modifier groups reached
	 * (`docs/features/table-row-modifier-target.md` D10), where it is aimed at
	 * groups, or carries the reserved member condition: a refused one reaches
	 * no value, and its sentence is the one thing `said` holds. `targetLabel` then names the groups by their labels; this carries
	 * the counts, which `targetLabel` cannot, since it holds one name
	 * (`docs/features/published-name-labels.md`). Absent on every part aimed at
	 * one value, so such an outcome is the object it was.
	 */
	reach?: GroupReach;
}

/** What a group part's reach line says (D10), as facts the words are built from. */
export interface GroupReach {
	/** How many values the part reaches. */
	values: number;
	/** How many of those it is changing now. */
	changed: number;
	/**
	 * How many it would change were its row pushed (`ModifierOutcome.unpushed`),
	 * where that is any: `changed` is then 0, and these are not among `missed`
	 * and `more`. Absent everywhere else.
	 */
	unpushed?: number;
	/**
	 * The first value it reaches and does not change, and why, where its
	 * condition holds and some refused or suppressed it. Null where none did.
	 */
	missed: { parts: NameLabel; reason: string } | null;
	/** How many more it misses past `missed`. */
	more: number;
	/**
	 * Sentences about the groups themselves, said under the reach line: a group
	 * the layout does not declare, or one holding no value (D7).
	 */
	said: readonly string[];
}

/**
 * What a component cannot work out about modifiers for itself (SPEC §5).
 *
 * On `LinkContext`'s terms: sheet-wide knowledge, absent where there is no
 * sheet, and a component draws what it can without it — a modifier cell with no
 * context offers only its stored value, which is the truth where there is no
 * layout to look a definition up in.
 *
 * **`targets`, `published` and `bonusTypes` are a wave-2 deletion undone.** They
 * were removed and the removal was argued as "the model change paying for itself
 * in deleted surface", on the grounds that a target had become layout data. A
 * target can be typed on a row again, so the sheet needs the accepting set to
 * offer, the published set for a label, and the bonus types for a select. That is
 * this wave's cost in added surface, named rather than performed quietly.
 */
export interface ModifierContext {
	/**
	 * Every definition this layout declares, in declaration order.
	 *
	 * What the form's **Modifier** select offers beside `Typed on this row`, and
	 * the same list for every table on the sheet: a definition is the layout's, so
	 * which ones a row may pick has nothing to do with which table it is on.
	 */
	definitions: readonly ModifierDefinitionView[];
	/**
	 * The values a modifier may be aimed at, for the form's **Value** select.
	 *
	 * The accepting set — every published name some formula on the layout reads a
	 * modifier for, through its own `mod.self` or a `mod.<name>` anywhere —
	 * derived once in `formula/modifier-targets.ts` and shared with the layout
	 * editor's own picker, so the sheet and the pane cannot offer different lists.
	 */
	targets: readonly ModifierTarget[];
	/**
	 * Every published name and its label, so a stored target outside the accepting
	 * set still has a word.
	 *
	 * A typed effect's target lives in a note, so the sheet is where that check
	 * happens — and a target the layout publishes but whose formula reads no
	 * modifier has a *label*, which is what keeps `passive_perception` out of a
	 * popover on a player's inventory row.
	 */
	published: readonly ModifierTarget[];
	/**
	 * Every published name a note may be aimed at: the names whose component
	 * draws notes (`noteTargets`). The form's **Value** select offers the ones
	 * outside `targets` under **Notes only**.
	 *
	 * Optional because a context built without a sheet has no layout to ask, and
	 * absent offers none — which is the truth there.
	 */
	noteTargets?: readonly ModifierTarget[];
	/** The layout's bonus types, for the form's **Bonus type** select. */
	bonusTypes: readonly string[];
	/**
	 * Every level and flag a modifier may set, for the form's **Value** select's
	 * **Levels and flags** group (`docs/features/non-number-modifiers.md`).
	 * Optional because a context built without a sheet has no layout to ask, and
	 * absent offers none.
	 */
	states?: readonly StateTarget[];
	/**
	 * What has been pushed at one level or flag, folded onto what the note
	 * stores, or null where no change addresses it — so a ring with nothing
	 * pushed at it draws no door and no description.
	 *
	 * `stored` is the value as the component's row scope types it. Optional on
	 * `notable`'s terms, and absent answers null.
	 */
	state?(
		name: string,
		column: string | null,
		stored: FieldValue | undefined,
	): StateAccount | null;
	/**
	 * Every buffer a grant may raise, for the form's **Value** select's
	 * **Temporary points** group (`docs/features/granted-temporary-points.md`).
	 * Optional on `states`' terms, and absent offers none.
	 */
	buffers?: readonly BufferTarget[];
	/**
	 * What the grants aimed at one buffer come to, folded onto what the note
	 * stores and what each grant has had spent, or null where no grant
	 * addresses it and no spent record is left — so a pill with nothing pushed
	 * at it draws no mark and no door.
	 *
	 * `stored` is the note's own text for the buffer, and `spent` the
	 * component's records as `BufferShape.spent` spells them. Optional on
	 * `state`'s terms, and absent answers null.
	 */
	buffer?(
		name: string,
		stored: string | undefined,
		spent: Readonly<Record<string, string>>,
	): BufferAccount | null;
	/**
	 * Every dropdown a modifier may choose an option of, for the form's
	 * **Value** select's **Dropdowns** group
	 * (`docs/features/text-value-modifiers.md`). Optional on `states`' terms,
	 * and absent offers none.
	 */
	choices?: readonly ChoiceTarget[];
	/**
	 * The layout's declared modifier groups, for the form's **Value** select's
	 * **Modifier groups** group, first (`docs/features/table-row-modifier-target.md`
	 * D11). Optional on `states`' terms, and absent offers none.
	 */
	groups?: readonly ModifierGroup[];
	/**
	 * What the changes choosing one dropdown's option come to, folded onto what
	 * the note stores, or null where no change addresses it — so a dropdown
	 * nothing chooses for draws no door, no rule and no description.
	 *
	 * `stored` is the note's own text for the value. Optional on `state`'s
	 * terms, and absent answers null.
	 */
	choice?(name: string, stored: string | undefined): ChoiceAccount | null;
	/**
	 * What one part of one cell comes to on this row: **one outcome per change**
	 * the part's modifier names, in the definition's own order.
	 *
	 * Takes the part's raw text rather than a name, and the row rather than an
	 * index, so nothing about a row's position leaves the component (SPEC §4.2).
	 *
	 * **Never empty for a part that resolves**, so a caller reading the first entry
	 * reads something: a stray name, a typed effect and a definition naming no
	 * value each give exactly one. Plural because a named part gives one per
	 * change, which is the whole of what a multi-change definition is on the sheet.
	 */
	outcomes(
		part: string,
		row: RowValues,
		/**
		 * The row's component, as its pushes name it (its label): half of a
		 * grant's key, so the popup's verdict on a grant is the walk's
		 * (`docs/features/granted-temporary-points.md` D5). Required, so a new
		 * host cannot leave it out and have the popup disagree with the walk.
		 */
		source: string,
		/**
		 * Whether this row's parts are among what its component pushed. **The
		 * component's to say, since choosing which rows enrol is its job**
		 * (`scopeModifiers`), and the walk keeps no list a row could be looked up
		 * in: two rows may share a component and a label. True for a component that
		 * pushes every row; false judges the part alone (`ModifierOutcome.unpushed`).
		 * Required on `source`'s terms: a host that left it out would give a row it
		 * never pushed a rival's reason.
		 */
		pushed: boolean,
	): readonly ModifierOutcome[];
	/**
	 * What applies at this name, in declaration order, and what it comes to. No
	 * lines where nothing does, and none for a name that accepts no modifier — so
	 * a card can never draw a mark for a modifier that is not being applied.
	 *
	 * **Notes are bounded separately**: they come for every name whose component
	 * draws notes, accepting or not, because a note needs no slot — and never for
	 * any other name, which is what lets a component that draws none stay as it
	 * is.
	 */
	breakdown(name: string): ModifierBreakdown;
	/**
	 * Whether a note could be shown at this name: it is a note target, and some
	 * part on the sheet could carry a note to it, read from text and never by
	 * evaluating anything (`docs/features/modifier-notes.md` F).
	 *
	 * **What a value with no breakdown of its own asks before asking for one.** A
	 * stored cell and a column total never opened a breakdown, so asking at each
	 * of them would move the modifier walk's first entry on a sheet carrying no
	 * note at all; asking this first keeps that entry where it was. Optional, and
	 * absent answers no, which is the truth for a context built without a sheet.
	 */
	notable?(name: string): boolean;
	/**
	 * What a change could never be worked out from, in a branch taken today or
	 * not: a name this sheet does not have, a call it cannot make, or the value it
	 * changes. A sentence or a clause, or null. `own` is the names its record
	 * answers before the sheet. Optional on `notable`'s terms.
	 */
	faultIn?(effect: TypedEffect, own: ReadonlySet<string>): string | null;
	/**
	 * What a modifier's condition comes to on one row, read as the sheet reads it
	 * (`formula/condition.ts`): `no` is off, and `Active && (…)` holds for a
	 * number. A formula field's own reader is stricter, so a component asks this
	 * and never that one. Optional on `notable`'s terms.
	 */
	condition?(when: string, row: RowValues): { holds: boolean } | { reason: string };
	/**
	 * Add one definition to the layout under `name`, then answer whether it landed
	 * (SPEC §7).
	 *
	 * **Additive only**: it appends, it refuses a name the layout already declares,
	 * it never edits a definition and never deletes one. That bound is the whole of
	 * why the first sheet-side layout edit in this plugin is safe under Constraint
	 * 4 — nothing that resolved a moment ago stops resolving.
	 *
	 * **Reported, not performed** (PATTERNS §5: the sheet view owns writing). The
	 * component hands over a name and an effect and awaits an answer; the view does
	 * the layout write *first* and tells the caller, and only then does the caller
	 * rewrite the cell. The reverse order would leave a cell naming a definition
	 * that does not exist.
	 *
	 * The one asynchronous member on this context, because a vault write is.
	 */
	promote(name: string, effect: TypedEffect): Promise<PromoteResult>;
}

/**
 * One level or flag a modifier may set, and what to show for it
 * (`docs/features/non-number-modifiers.md`).
 */
export interface StateTarget {
	/** The published name a change's `target` spells. */
	name: string;
	/** The change's `column`, or absent where the name's own value is the state. */
	column?: string;
	/** What a picker shows: `Skills · Stealth · Training`, or `Inspiration`. */
	label: string;
	/** The parts `label` was composed from, `column` included. */
	parts: NameLabel;
	shape: StateShape;
}

/**
 * What a level or flag comes to once the changes aimed at it are folded onto
 * what the note stores (`docs/features/non-number-modifiers.md`).
 *
 * Positions rather than stored spellings throughout, so one account serves a
 * level and a flag alike: a flag's off is 0 and its on is 1.
 */
export interface StateAccount {
	shape: StateShape;
	/** The position the note stores. */
	stored: number;
	/** The position the sheet draws: the stored one, where the state is refused. */
	drawn: number;
	/**
	 * Every change listed at this address, in walk order, its `amount` a
	 * position and its `suppressed` the verdict against the stored position.
	 */
	lines: readonly ModifierLine[];
	/** The refusal, where one change could not be read; null where none was. */
	error: string | null;
	/** Every modifier stopped here by its own condition (`ModifierBreakdown.stopped`). */
	stopped?: readonly StoppedModifier[];
}

/**
 * One dropdown a modifier may choose an option of, and what to show for it
 * (`docs/features/text-value-modifiers.md`).
 */
export interface ChoiceTarget {
	/** The published name a change's `target` spells. */
	name: string;
	/** What a picker shows: the component's label, `Size`. */
	label: string;
	/** The parts `label` was composed from. */
	parts: NameLabel;
	shape: ChoiceShape;
}

/**
 * One change listed at a dropdown, as the account words it
 * (`docs/features/text-value-modifiers.md`). `ModifierLine`'s identifying
 * half, with the option it chooses in place of an amount.
 */
export interface ChoiceLine {
	/** The row as a reader sees it. */
	label: string;
	/** The component the row lives on. */
	source: string;
	/** The modifier, as the layout names it, or absent for one typed on the row. */
	definition?: string;
	/** The option's value, as the literal names it. */
	option: string;
	/** Null where this line applies, the reason it does not where it ties. */
	suppressed: string | null;
	/** The push's own `inPlay`, which the tint reads (D12). */
	inPlay?: boolean;
	/** The push's own `tint`, carried beside `inPlay` and never without it. */
	tint?: TintColour;
}

/**
 * What a dropdown comes to once the changes choosing its option are folded
 * onto what the note stores (`docs/features/text-value-modifiers.md`).
 *
 * Option values throughout, the stored one as the note spells it: a stray
 * stored value stays itself, and nothing stored is the empty string.
 */
export interface ChoiceAccount {
	shape: ChoiceShape;
	/** The value the note stores, `''` where it stores none. */
	stored: string;
	/** The value the card draws: the stored one, where the choice is refused. */
	drawn: string;
	/** Every change listed at the dropdown, in walk order. */
	lines: readonly ChoiceLine[];
	/** The refusal, where a change could not be read or two disagree; null where none. */
	error: string | null;
	/** Every modifier stopped here by its own condition (`ModifierBreakdown.stopped`). */
	stopped?: readonly StoppedModifier[];
}

/**
 * One buffer a grant may raise, and what to show for it
 * (`docs/features/granted-temporary-points.md`).
 */
export interface BufferTarget {
	/** The published name a grant's `target` spells: `hp.temp`. */
	name: string;
	/** What a picker shows: `HP · Temporary`. */
	label: string;
	/** The parts `label` was composed from. */
	parts: NameLabel;
	/** What a sentence calls the buffer (`BufferShape.label`): `HP`. */
	called: string;
}

/**
 * One grant listed at a buffer, as the account words it
 * (`docs/features/granted-temporary-points.md`).
 */
export interface GrantLine {
	/**
	 * The key its spent record is held under, `<source> · <row>`, or null where
	 * the row's label cannot be one (D5) and the line grants nothing.
	 */
	key: string | null;
	/** The row as a reader sees it. */
	label: string;
	/** The component the row lives on. */
	source: string;
	/** The modifier, as the layout names it, or absent for one typed on the row. */
	definition?: string;
	/**
	 * Whole points, 0 where the amount came out negative. A refused grant keeps
	 * what it asked for where that is whole, and grants none of it.
	 */
	amount: number;
	/** What a refused grant's amount came to, as it was judged (D4: `2.5`, or text). */
	asked?: number | boolean | string;
	/** What the record says has been spent of it, 0 where there is none. */
	spent: number;
	/** What is left of it: `max(0, amount − spent)`. */
	left: number;
	/**
	 * The record as the note spells it, where the rule refuses it and it counts
	 * as none spent: marked in the account, and never rewritten by a read.
	 */
	recordRefused?: string;
	/**
	 * Null where this grant is the buffer in effect, the reason it is not where
	 * it was passed over, or its refusal where it grants nothing (D2, D4, D5).
	 */
	suppressed: string | null;
	/** Set where the line grants nothing, beside the sentence in `suppressed`. */
	refused?: true;
	/** The push's own `inPlay`, which the tint reads (D12). */
	inPlay?: boolean;
	/** The push's own `tint`, carried beside `inPlay` and never without it. */
	tint?: TintColour;
}

/**
 * What a buffer comes to once the grants aimed at it are folded onto what the
 * note stores (`docs/features/granted-temporary-points.md`, D6).
 */
export interface BufferAccount {
	/** What a sentence calls the buffer. */
	label: string;
	/** The note's own points, a refused spelling counting as 0. */
	stored: number;
	/** What the card draws: the highest of `stored` and each grant's remainder. */
	effective: number;
	/** The grant whose remainder the card draws, or null where its own points are. */
	inEffect: GrantLine | null;
	/** Every grant listed at the buffer, in walk order. */
	grants: readonly GrantLine[];
	/** Spent records no listed grant claims (D10), in the note's order. */
	leftovers: readonly { key: string; spent: number; recordRefused?: string }[];
	/** The refusal, where a grant's amount could not be read (D11); null where none was. */
	error: string | null;
	/** Every modifier stopped here by its own condition (`ModifierBreakdown.stopped`). */
	stopped?: readonly StoppedModifier[];
}

/**
 * Whether a promotion landed, or why not.
 *
 * A value and never an exception (PATTERNS §4), because every failure here is one
 * a user can cause: a blank name, a name a cell could not spell, a name the layout
 * already declares, or a vault that refused the write. The form shows the message
 * in the shared `.sheetsmith-field-problems` clothes.
 */
export type PromoteResult = { ok: true } | { error: string };

/**
 * Why a formula field did not resolve, in words, or null where it did. The
 * component asks only about a field it has already seen fail, so the cost of
 * evaluating twice is paid on the error path alone.
 */
export type FieldExplainer = (
	field: string,
	scope: Readonly<Record<string, FieldValue>>,
	/** As `FieldResolver`'s: the name this evaluation publishes, for `mod.self`. */
	published?: string,
) => string | null;

/**
 * What `applyReset` is given beyond the binding itself (SPEC §6).
 *
 * The same resolve/explain pair `render` carries, and for the same reason: a
 * `FieldResolver` returns null both for a field that was never declared and
 * for one whose expression threw, so on its own it can only ever produce
 * some flavour of "could not resolve". Reset is where the difference pays off
 * most — the user has just pressed a button and watched nothing happen, and
 * "max: 'con' is not defined on this sheet" is the gap between a dead control
 * and a fixable one.
 */
export interface ResetContext {
	resolve: FieldResolver;
	explain: FieldExplainer;
	/** As `RenderContext.resolveExpression`, for a reset reading an expression a component holds. */
	resolveExpression?: ExpressionResolver;
}

/**
 * Evaluate an expression a component holds rather than its layout, in a scope
 * the component supplies, against the sheet the host already built
 * (`docs/features/record-ceiling-formula.md`).
 *
 * **`FieldResolver` with the text in place of the path**, because the text is in
 * the *note* — a record's ceiling, `Uses: 1 / prof` — and no config path names
 * it, so `formulaFields` cannot declare it and `FieldResolver` cannot find it.
 * One evaluator behind both: the host builds this from the same reader a formula
 * field goes through (`formula/resolve.ts`), so the name table, the function
 * library and the modifier slots are the sheet's own. It publishes no name, so
 * `mod.self` reads 0.
 */
export type ExpressionResolver = (
	text: string,
	scope: Readonly<Record<string, FieldValue>>,
) => FieldValue | null;

/** Why an expression a component holds did not resolve, or null where it did. */
export type ExpressionExplainer = (
	text: string,
	scope: Readonly<Record<string, FieldValue>>,
) => string | null;

/**
 * What a component needs from the app to make a note reference work.
 *
 * Drawing a link needs none of this — the markup and the classes come out of
 * parsing the text (`parse/wikilink.ts`), which is why a component can render one
 * without importing `obsidian` and a test can assert it under happy-dom.
 * Resolving a target, opening it and previewing it are the parts that are the
 * vault's business, and only the view has the vault.
 */
export interface LinkContext {
	/** Whether the target names a note that exists. Drives `is-unresolved`. */
	resolves(target: string): boolean;
	/** Follow the link. The event carries the modifier that opens a new tab. */
	open(target: string, event: MouseEvent): void;
	/** Offer Obsidian's hover preview for this anchor. */
	preview(target: string, anchor: HTMLElement, event: MouseEvent): void;
}

/** What a game's own file may say a field holds. */
export type KindFieldType = 'text' | 'number' | 'toggle' | 'list' | 'prose';

/** One field a kind of compendium entry holds. */
export interface KindField {
	id: string;
	name: string;
	type: KindFieldType;
	/** Whether the picker offers it as a filter. */
	filter: boolean;
}

/** One kind of thing a compendium holds: a spell, a feat. */
export interface CompendiumKind {
	id: string;
	name: string;
	fields: readonly KindField[];
}

/** An entry's value, as its file holds it. */
export type EntryValue = string | number | boolean | readonly string[];

/** One change an entry makes, read once where its file is and never again. */
export interface EntryModifier {
	effect: TypedEffect;
	/** Whether it applies always, or only while the record's switch is on. */
	applies: 'always' | 'while on';
}

/** A compendium entry as a component is handed one: plain data, and no file. */
export interface PickedEntry {
	/** `book/entry`, which is what the record stores. */
	tie: string;
	name: string;
	/** By field id. A field the entry says nothing for is absent. */
	values: ReadonlyMap<string, EntryValue>;
	/** In this layout's names, since `names` is the layout's to translate by. */
	modifiers: readonly EntryModifier[];
}

/** What a pick reads an entry against: its kind, and this layout's own names. */
export interface PickSource {
	kind: CompendiumKind;
	/** The compendium's names this layout spells differently. */
	names: ReadonlyMap<string, string>;
}

/** What making an entry's text safe changed, each counted (`parse/safe-text.ts`). */
export interface TextChanges {
	/** Code blocks that said a language or started with a query. */
	readonly blocks: number;
	/** Dataview's inline JavaScript, `$=`. */
	readonly scripts: number;
	/** Dataview's inline queries, `=`. */
	readonly queries: number;
	/** Addresses on the web that are links now. */
	readonly web: number;
	/** Pictures and embeds of another scheme, shown as text. */
	readonly pictures: number;
	/** HTML tags shown as text. */
	readonly tags: number;
	/** Math commands that take CSS or load an extension. */
	readonly math: number;
	/** Templater commands. */
	readonly commands: number;
}

/** An entry turned into a record, with everything a reader is told about it. */
export interface PickedRecord {
	tie: string;
	name: string;
	/** What the fence holds, by field key, in the layout's order. */
	fields: Readonly<Record<string, string>>;
	body: string;
	/** The same fields as a preview reads them, in the sheet's words, its modifiers apart. */
	shown: readonly ShownField[];
	/** A sentence for each modifier that was written and does something. */
	does: readonly string[];
	/** A sentence for each thing left out, changed, or written to no effect. */
	said: readonly string[];
	/** What was made safe in the name and the body, which leaves nothing out. */
	changed: TextChanges;
	/** `said` in the few words a row has room for, or null where it has nothing the whole list was not told. */
	mark: string | null;
}

/** One field of a picked record, as a preview draws it. */
export interface ShownField {
	label: string;
	text: string;
	/** Its key in the list, absent for the record's name. */
	key?: string;
}

/** A field's or a value's word on the sheet. */
export interface PickWord {
	text: string;
	/** Where the value comes among the field's own, where it has an order. */
	order?: number;
}

/** An entry chosen to be added, and the record it becomes by itself. */
export interface ChosenEntry {
	entry: PickedEntry;
	record: PickedRecord;
}

/** The group a picked record lands in. */
export interface PickGroup {
	key: string;
	/** What the sheet heads it with. */
	name: string;
	/** Its place among the others. Groups that share one go by their key. */
	order: number;
}

/** How a list groups its records, for a picker that lists entries the same way. */
export interface PickGrouping {
	/** The compendium field that fills the grouped one. */
	field: string;
	/** The key of the field it fills. Another may be filled from the same one. */
	fills: string;
	/** Where a value of it lands, or an entry that has none. */
	of(value: EntryValue | undefined, source: PickSource): PickGroup;
	/** The group to start on, where a reader asked from one. */
	start?: PickGroup;
}

/** One different value of a compendium field, and how many entries hold it. */
export interface ValueTally {
	value: EntryValue;
	entries: number;
}

/** What a list's entries hold between them, counted once from the file and converted by nobody. */
export interface EntryTally {
	/** How many entries there are. */
	entries: number;
	/** Each different value of each field that fills one here, by the compendium field's id. */
	values: ReadonlyMap<string, readonly ValueTally[]>;
	/** How many carry a modifier. */
	carrying: number;
	/** How many carry one that says "while on". */
	switched: number;
	/** By each name a modifier changes, in this layout's names, how many entries change it: with any modifier, and with one that always applies. */
	changed: ReadonlyMap<string, { entries: number; always: number }>;
}

/** What is set up wrongly for every entry of a list, which its rows then leave out. */
export interface PickSetup {
	/** A sentence for each fault of the layout. */
	lines: readonly string[];
	/** Whether the grouped field is one of them, so its groups would say nothing. */
	ungrouped: boolean;
	/** What the lines said, for `convert`. */
	covered: PickCovered;
}

/** What was said once for a whole list. */
export interface PickCovered {
	/** The fields, by their key, whose values do not fit them. */
	fields: ReadonlySet<string>;
	/** Whether the list has no modifier field. */
	modifiers: boolean;
	/** Whether it has no switch for "while on". */
	switched: boolean;
	/** The names a modifier changes that the sheet has no value for. */
	names: ReadonlySet<string>;
}

/** What a component asks for when a reader picks records for it. */
export interface PickRequest {
	/** The kind of entry it takes, by id. */
	kind: string;
	/** What one record is called, as the layout wrote it. */
	noun: string;
	/** The ties its records already hold, one per record. */
	ties: readonly string[];
	/** The names of its records that hold no tie, for a hint that an entry's name is there. */
	names: readonly string[];
	/**
	 * The record an entry becomes here. The preview and the write both use it.
	 * `covered` is what was said once for the whole list, which its mark leaves out.
	 */
	convert(entry: PickedEntry, source: PickSource, covered?: PickCovered): PickedRecord;
	/** How the list groups its records. Absent where it does not, or no compendium field says by what. */
	group?: PickGrouping;
	/** What is set up wrongly for the whole list. */
	check?(tally: EntryTally, source: PickSource): PickSetup;
	/**
	 * What this list calls a compendium field, or a value of one, or null where
	 * it fills nothing here and keeps the compendium's own word.
	 */
	word(field: string, value: EntryValue | undefined, source: PickSource): PickWord | null;
	/**
	 * The records these come to when they are added at once, each judged on the
	 * sheet as the ones before it leave it. `record` is what the entry became alone.
	 */
	together(picks: readonly ChosenEntry[], source: PickSource): readonly PickedRecord[];
	/** Append these records, in order, in one write. */
	add(records: readonly PickedRecord[]): void;
}

/** What is known about the entry a record names, for its source line. */
export type TieSource =
	| { state: 'found'; title: string }
	/** Every entry that replaced it, as `Name (Book)`, and none where none did. */
	| { state: 'gone'; system: string; replacedBy: readonly string[] }
	| { state: 'no system'; system: string };

/**
 * Picking records from a compendium (`docs/features/compendium.md`, **Who asks
 * and who answers**). Absent where the layout names no system, or where there is
 * no vault to read one from.
 */
export interface CompendiumContext {
	/** Open the picker for this list. */
	pick(request: PickRequest): void;
	/** What the compendium knows of a record's tie. Reads it the first time. */
	source(tie: string): Promise<TieSource>;
	/**
	 * Open the entry a record's tie names, to read or to edit. `at` is the record's
	 * place in the data, which the way back finds it by: two records may hold one
	 * tie. Absent where nothing here can open one.
	 */
	open?(tie: string, at: number): void;
	/** A copy of this sheet, for the component with this id to try a record on. */
	trial(id: string): SheetTrial;
}

/**
 * A copy of the sheet as it is drawn now, that nobody sees
 * (`docs/features/compendium.md`, **Q7**). What a pick would come to is worked
 * out on it and never on the live sheet, whose answers depend on what it has
 * been asked already.
 */
export interface SheetTrial extends SheetReaders {
	/**
	 * The sheet's words for every value drawn as `?` where the component holds
	 * `data` and not where it holds `without`. **Draws the sheet**, so a caller
	 * with many to ask about lets a frame through between them.
	 */
	stoppedBy(data: unknown, without: unknown): readonly string[];
	/** A trial of the same sheet where the component holds `data` from the start. **Draws the sheet.** */
	holding(data: unknown): SheetTrial;
	/**
	 * The same sheet where the component holds `data`, worked out and not drawn,
	 * so its values are asked in no particular order: enough to accept an answer
	 * by, and never to refuse one.
	 */
	worked(data: unknown): SheetReaders;
}

/** What a sheet answers a component's formulas with. */
export type SheetReaders = Pick<
	RenderContext,
	'resolveField' | 'resolveExpression' | 'explainExpression' | 'modifiers'
>;

/** What render is given beyond the data itself. */
export interface RenderContext<TData = unknown> {
	resolved: ResolvedValues;
	/** Per-scope formula evaluation for components with internal structure. */
	resolveField: FieldResolver;
	/**
	 * Why a formula field failed. Optional, because a component can always
	 * fall back to saying only that it did — but "ability is not defined on
	 * this sheet" is the difference between a status and a next action.
	 */
	explainField?: FieldExplainer;
	/**
	 * Evaluate an expression the component holds in its data rather than in
	 * the layout (`ExpressionResolver`).
	 *
	 * **Optional in the type, required of every production host**, and
	 * `src/expression-context-coverage.test.ts` holds that: `formulaContext`
	 * supplies both members, so a host spreading it cannot drop one. Absent is
	 * loud rather than silent — a component with no evaluator draws an
	 * expression as `?` with a line saying it could not be worked out, which is
	 * the truth where there is no sheet to ask.
	 */
	resolveExpression?: ExpressionResolver;
	/** Why such an expression failed, on `explainField`'s terms. */
	explainExpression?: ExpressionExplainer;
	/**
	 * Report edited data. The sheet view owns writing it back to the note;
	 * components never touch the file themselves.
	 */
	onChange: (data: TData) => void;
	/**
	 * Resolve, open and preview a note reference a cell holds.
	 *
	 * Optional, and the split is deliberate: a component paints its own anchors
	 * either way, so a unit test and the harness both show a real link. What is
	 * absent without this is the vault — an anchor paints as resolved and a click
	 * does nothing, which is the truth where there is no vault to navigate.
	 */
	link?: LinkContext;
	/**
	 * What has been pushed at the names this component publishes, and which names
	 * anywhere on the sheet accept a modifier (SPEC §5).
	 *
	 * Optional on exactly `link`'s terms: sheet-wide knowledge a component cannot
	 * reach for itself, absent where there is no sheet, and a component draws what
	 * it can without it. A target cell with no context offers only its stored
	 * value, which is the truth where nothing is published, and a number with no
	 * context carries no mark — which is also the truth, since nothing has been
	 * pushed at it.
	 */
	modifiers?: ModifierContext;
	/**
	 * How a formula on this component reads a level or flag a modifier may set,
	 * the same reader the sheet's own names fold through
	 * (`docs/features/non-number-modifiers.md`). Optional on `link`'s terms:
	 * absent reads every state as stored, which is the truth with no sheet.
	 */
	readState?: StateReader;
	/**
	 * Draw markdown into an element, using the app's own renderer.
	 *
	 * Optional on exactly `link`'s terms: without it a component draws what it
	 * can from the text alone, which is the truth where there is no app to ask.
	 * A Rich text block falls back to paragraphs with their wikilinks live, so a
	 * unit test and the harness both show real prose and real links, and what is
	 * absent without this is every other piece of markdown.
	 *
	 * It passes §4.1's rule for an optional member read one level out: the
	 * alternative is `obsidian` inside `src/components/`, which is the boundary
	 * the whole component layer rests on — `MarkdownRenderer` needs an `App`, a
	 * source path and a `Component` for the lifecycle of what it draws, and none
	 * of the three is a component's to hold.
	 *
	 * **Not offered to a table cell**, though the member is on the context and a
	 * cell could reach it. `parse/wikilink.ts`'s header holds the argument: block
	 * markup in a row whose height its neighbours already agreed is the case this
	 * is right for and that is wrong for. A Rich text block's height is its
	 * placement, so markup arriving a frame later cannot move anything.
	 *
	 * The caller owns the lifecycle, so a result landing after its render pass
	 * ended writes nothing (`view/markdown-pass.ts`).
	 *
	 * **`onFailure` fires where the app's renderer rejected**, and it is a required
	 * argument rather than an optional one because a renderer that can fail and a
	 * consumer that ignores it is the defect: the render is asynchronous, so a
	 * component has already returned by then and has no other route to hear about
	 * it. What a component should do with it is what it does without a renderer at
	 * all — draw what it can from the text alone — which is why this is a callback
	 * back into the component rather than an error the view writes into the box.
	 * There is no fix to name in such a message (PATTERNS §4), and the reader would
	 * rather have their prose than be told it exists somewhere else. Not called
	 * where the pass has already ended, since the element is detached by then.
	 */
	renderMarkdown?: (
		markdown: string,
		into: HTMLElement,
		onFailure: () => void,
	) => void;
	/**
	 * A URL an `<img>` can take for a file the vault holds, or null where the
	 * target names no file.
	 *
	 * The third member on `link`'s terms, and the smallest of them: two calls the
	 * app already offers, resolving a linkpath against this note and asking the
	 * vault for a resource URL. A component draws its own frame, its own label and
	 * its own field either way — what is absent without this is the picture, which
	 * is the truth where there is no vault to hold one.
	 *
	 * **Null means "no file", never "not an image".** Nothing here enumerates
	 * image extensions and nothing should: Fantasy Statblocks 455 is webp silently
	 * ceasing to render inside a plugin while the same syntax worked one line
	 * outside it, which is what a resolution path diverging from the app's own
	 * looks like. There is no list here to diverge from, the app answers whether
	 * the file exists, and the browser answers whether it can draw it — so a
	 * component reports what happened rather than predicting it.
	 */
	resource?: (target: string) => string | null;
	/**
	 * Attach a vault file suggester to a picture's reference field.
	 *
	 * Optional on `resource`'s own terms: absent, the field this reaches is the
	 * plain text box it has always been. A component may import nothing from
	 * `obsidian` beyond `setIcon` (`isolation.test.ts`'s `FROM_OBSIDIAN`), and
	 * Obsidian's own `AbstractInputSuggest` is squarely past that line, so this
	 * is the seam SPEC §13's `editMarkdown` entry named in advance — a fourth
	 * member on `link`'s terms, wired the moment a case narrow enough to answer
	 * without a real editing surface turned up
	 * (`docs/features/picture-fit-and-suggest.md`).
	 *
	 * Called once, immediately after the field exists, with the field's own
	 * commit — the second argument, on `interaction/editable.ts`'s
	 * `EditableHandle.set` — so that picking a suggestion writes and announces
	 * the choice exactly as typing it and pressing Enter would, through the
	 * one path every other edit on this field already takes. This module owns
	 * nothing beyond the element and that callback: the caller tracks whatever
	 * it attaches and closes it before the next render, on
	 * `editor/layout-editor.ts`'s own precedent for `FormulaSuggest` — an input
	 * removed mid-focus fires no `blur`, so nothing else would close a popup
	 * left open across a rebuild.
	 */
	suggestFile?: (input: HTMLInputElement, commit: (next: string) => void) => void;
	/**
	 * Attach a type-ahead to a free-text field, offering the names a list already
	 * uses (`docs/features/free-text-group-key.md`).
	 *
	 * **`suggestFile`'s seam and its terms**: optional, so absent — the editor's
	 * canvas and the harness pass none — the field is the plain text box it is; a
	 * component may import nothing from `obsidian` beyond `setIcon`, and the
	 * platform's `AbstractInputSuggest` is past that line; and nothing in
	 * `ComponentDefinition` changes. Called once, immediately after the field
	 * exists, and the caller closes whatever it attaches before the next render.
	 *
	 * `names` is what the *caller* decided is on offer, in the order to show it, so
	 * the view knows nothing about groups: a name is a spelling to put in the
	 * field and nothing else. `commit` is the field's own commit
	 * (`EditableHandle.set`), so a pick runs the refusals, the announcement and
	 * the regroup exactly as typing the name and pressing Enter would. The list
	 * opens on typing and never on focus alone, which `editor/formula-suggest.ts`
	 * argues and `suggestFile`'s field, whose whole value is replaced, may ignore.
	 */
	suggestText?: (
		input: HTMLInputElement,
		names: readonly string[],
		commit: (next: string) => void,
	) => void;
	/**
	 * Attach the formula suggester to a field holding an expression the
	 * component keeps in its data (`docs/features/record-ceiling-formula.md`).
	 *
	 * **`suggestText`'s seam and its terms**: optional, so the canvas and the
	 * harness pass none and the field is the plain text box it is; a component
	 * cannot import `AbstractInputSuggest`; called once, immediately after the
	 * field exists, and the caller closes whatever it attaches before the next
	 * render. `owner` is the component's own id, so the names its rows hold are
	 * offered first, as the layout editor offers them on **Only where**.
	 */
	suggestFormula?: (input: HTMLInputElement, owner: string) => void;
	/**
	 * Picking records from the compendium the layout names, and saying where a
	 * picked one came from.
	 *
	 * Optional on `suggestText`'s terms: a component draws neither the button nor
	 * the source line without it, which is what the canvas, a snapshot, a compare
	 * and a layout naming no system want.
	 */
	compendium?: CompendiumContext;
	/**
	 * True where nobody will ever see this draw: a copy of a sheet drawn to learn
	 * what it would show (`view/sheet-trial.ts`), while the sheet itself stands.
	 *
	 * **A component that keeps something waiting for its next draw must leave it
	 * waiting here**: a field to focus after **Add**, an open panel to take over,
	 * a hold to watch. That state is the module's and is matched by id, so a copy
	 * of the same component would otherwise take what the live one is owed.
	 */
	unseen?: boolean;
	/**
	 * Draw this component's `children` into an element of its own choosing
	 * (SPEC §4.2).
	 *
	 * The view owns the recursion, the inner grid and the cells on it, because
	 * those are the same grid rules the sheet already has one level up. What a
	 * container owns is *where* the region sits inside its own chrome, which is
	 * the one thing the view cannot know: a heading above it, a tab strip above
	 * it, or nothing at all.
	 *
	 * Absent where the layout gave this component no children, so an empty
	 * container can draw its heading over a quiet empty region rather than over
	 * an empty grid.
	 */
	renderChildren?: (into: HTMLElement) => void;
	/**
	 * Each child on its own, in the order the layout wrote them, for a container
	 * that shows one at a time rather than all of them together.
	 *
	 * The sibling of `renderChildren`, and a container uses exactly one of the
	 * two: that one says "put all of my children on a grid inside this element",
	 * which is the only thing a region wants, and this says "draw my *n*th child
	 * inside this element, filling it", which is the only thing a tab strip can
	 * use. One callback answering both would need a second argument changing what
	 * the first means, which is the shape §4.1 already refuses for `display`
	 * against `compute`.
	 *
	 * **File order, not grid order**, because a child drawn this way has no
	 * placement — it fills the element it is given — so there is no grid order to
	 * read and §8's rule stops at this boundary. That is also why the index is
	 * enough to line these up with `config.children`, which is where a container
	 * reads the name to show for each one.
	 *
	 * Absent on the same terms as `renderChildren`: a layout that gave this
	 * component no children.
	 */
	childRegions?: readonly ((into: HTMLElement) => void)[];
	/**
	 * True where the container holding this component is already showing its
	 * name, so drawing it again would say it twice.
	 *
	 * Set for a child reached through `childRegions`: a tab set's strip is drawn
	 * from its children's own labels, so the tab and the region under it carry one
	 * name between them. **A component that draws its own label must honour
	 * this**, and Group is the only one that can be reached this way today.
	 *
	 * The twin of the placement rule, and the same sentence read for chrome rather
	 * than geometry: a child a container shows one at a time has no placement of
	 * its own *and* no heading of its own, because the container supplies both.
	 *
	 * A context flag rather than the author's `hideLabel`, because there is no
	 * configuration in which the duplicate is wanted — and a setting with one
	 * correct value in a context should be supplied by the code rather than
	 * remembered by the author. Both fixtures had it written by hand, which is
	 * exactly why nobody noticed the component was not doing it: the editor's add
	 * row wrote no such flag, so a Group added into a tab set through the settings
	 * tab named itself twice.
	 *
	 * Nothing is lost for assistive tech: the panel carries `aria-labelledby`
	 * pointing at its tab, so the region is still named where a visible heading is
	 * gone.
	 */
	parentShowsLabel?: boolean;
	/**
	 * Which of this component's alternatives the reader has open, and undefined
	 * where they have not chosen.
	 *
	 * Held by the view rather than by the component, because the sheet re-renders
	 * on every committed edit: state in the component's own closure would snap
	 * back to the first alternative the moment a pool inside it was edited. Held
	 * by the view rather than by the note, because it is this reader's posture and
	 * not the character's data — Obsidian keeps its own folds out of markdown for
	 * the same reason, and a container that stored anything would stop being a
	 * container (SPEC §13).
	 *
	 * An index rather than a child's id, because it is the layout's own order that
	 * the strip draws; a component clamps it, since a layout that lost a tab
	 * leaves a reader pointing past the end.
	 *
	 * Named for what it is rather than as a general slot of view state: one
	 * consumer earns no generalisation (PATTERNS §1), which is what made the
	 * collapse's equivalent pair cheap to delete when the collapse went.
	 *
	 * **View-held reader posture is a category now**, and `openRecords` below is
	 * its second member. What the two share is where the state lives and why —
	 * not in the component, because the sheet re-renders on every committed edit,
	 * and not in the note, because a reader's posture is not the character's data.
	 * What they do *not* share is a shape: an index into alternatives and a set of
	 * open records are two different things, and §1 earns a generalisation only
	 * where a second consumer wants the *same* thing. So they are a second pair
	 * rather than one member read two ways.
	 */
	activeTab?: number;
	/** Report the reader opening one of this component's alternatives. */
	onActivateTab?: (index: number) => void;
	/**
	 * Which of this component's records the reader has open, and empty where
	 * they have opened none.
	 *
	 * A set rather than an index, because several records may be open at once —
	 * one at a time would be cheaper state and it loses to the finding the
	 * disclosure has to survive, that hiding content diminishes awareness of it
	 * and scrolling beats deciding which heading to press. With several open the
	 * flat reading is available on demand; with one open it is unreachable at any
	 * price.
	 *
	 * Positions rather than names, because a record's identity is its position
	 * among the note's `###` blocks; a component clamps it, since a layout or a
	 * note that lost a record leaves a reader pointing past the end.
	 */
	openRecords?: readonly number[];
	/** Report the reader opening or closing one of this component's records. */
	onToggleRecord?: (index: number, open: boolean) => void;
	/**
	 * The keys of this component's groups the reader has collapsed, and empty
	 * where they have collapsed none: absence is open, so a group nobody has
	 * touched needs no entry.
	 *
	 * **The third member of the posture category above, and a third pair rather
	 * than a reading of the other two.** An index into alternatives, a set of open
	 * record positions and a set of collapsed keys are three shapes. Keys rather
	 * than positions, because a group is identified by the value its records share
	 * and not by where it is drawn: the key is the stored value as a string, and
	 * the empty string for the group a record with no value goes under.
	 */
	collapsedGroups?: readonly string[];
	/** Report the reader collapsing or expanding one of this component's groups. */
	onToggleGroup?: (key: string, collapsed: boolean) => void;
	/**
	 * The stored value a reader last typed into this component below a grant
	 * still in effect over it, or absent (`docs/features/granted-temporary-points.md`
	 * D8): the sentence saying so is drawn while the note still stores it.
	 *
	 * **The view's, on `collapsedGroups`' terms and for their reason**: the
	 * commit is a write and the write rebuilds the card, so the sentence cannot
	 * live in the closure; and held by the view rather than the module, since the
	 * view is one note and the module is every note on the layout. Cleared when
	 * the leaf moves to another file.
	 */
	heldNotice?: string;
	/** Report the stored value a typed commit left under a grant, or null to clear it. */
	onHoldNotice?: (stored: string | null) => void;
	/**
	 * Whether a finger opened this component's amount control, which stands open
	 * until it is closed, or absent.
	 *
	 * **The view's, on `heldNotice`'s terms**: the tap that opens it takes focus
	 * from another field, whose edit commits as it is left, and that write
	 * rebuilds the card the panel was opened on. A mouse and a pen report
	 * nothing, so theirs closes with the card as it always has.
	 */
	adjusting?: boolean;
	/** Report the amount control opened by a finger, or closed. */
	onAdjusting?: (open: boolean) => void;
	/**
	 * The keys a reader sorted this component's entries by, in precedence, or
	 * absent where they have chosen nothing (`docs/features/sorted-entries.md`).
	 *
	 * **The fourth member of the posture category above, and a fourth pair
	 * rather than a reading of the other three**, on that paragraph's own rule:
	 * the category shares where the state lives and not its shape, and an ordered
	 * list of keys is a fourth shape. It differs from the other three in one way
	 * only: the view keeps it per layout on this device rather than clearing it
	 * on a file change, since a sort is how a reader likes to read every
	 * character on the layout and a collapse is how they read one now (SPEC §13).
	 *
	 * Opaque to the view, which validates its shape and never reads it against a
	 * column: a key naming no sortable column or field of the component is the
	 * component's to ignore when drawing, never to rewrite. An empty list means
	 * the reader chose the note's order (**Clear sort**), which a layout default
	 * will need told apart from never choosing.
	 */
	sortKeys?: readonly SortKey[];
	/**
	 * Report the reader's new sort, every key in precedence. **Present only where
	 * a sort may be drawn**: a component draws its sort, and the button that
	 * changes it, only where this is supplied, so compare, a snapshot, the canvas
	 * and the picker's preview, which pass none, draw the note's order (D14).
	 */
	onSort?: (keys: readonly SortKey[]) => void;
	/**
	 * The entry this component holds last while the reader fills it in, by its
	 * focus key (`row:8`, `record:3`), or absent (D11).
	 *
	 * **The view's, on `heldNotice`'s terms and for its reason**: the entry is
	 * written and the write rebuilds the component, so the hold cannot live in
	 * the closure; and the view is one note where the module is every note on
	 * the layout, so a hold kept in module state would draw another character's
	 * `row:8` last. Ordinary per-note posture, cleared on a file change.
	 */
	heldEntry?: string;
	/** Report the entry to hold last, or null to release it. */
	onHoldEntry?: (key: string | null) => void;
	/**
	 * What the last commit in this component left for the render after it to
	 * say: a move to place, or a release's sentence (D10, D11;
	 * `interaction/placement-notice.ts`). Read once by the next render, which
	 * clears it, so it reaches at most one render.
	 *
	 * **The view's, for `heldEntry`'s reason**: the commit's status region is
	 * replaced by the rebuild the commit causes, so the sentence cannot live in
	 * the closure; and two sheets on one layout share every component id, so
	 * module state keyed by id would let the other sheet's render say this one's
	 * move, or swallow it. Ordinary per-note posture, cleared on a file change.
	 */
	placementNotice?: PlacementNotice;
	/** Leave a notice for the next render, or null to drop it. */
	onPlacementNotice?: (notice: PlacementNotice | null) => void;
}

/**
 * What a sorted list carries across one rebuild (`placementNotice`): a move,
 * as the moved entry's focus key and its drawn index at the commit, which the
 * next render places and says where it moved; or a sentence already composed,
 * a release's, which the next render says as it is.
 */
export type PlacementNotice = { key: string; from: number } | { said: string };

/**
 * One key of a reader's sort (`docs/features/sorted-entries.md` D13): the
 * column's or field's `key`, matched exactly, with the empty string naming the
 * name column or the record name, which no `key` can be; and a direction.
 */
export interface SortKey {
	by: string;
	dir: 'asc' | 'desc';
}

/**
 * The five things a component implements, and the only surface the rest of
 * the system sees.
 *
 * Beyond the five, a member is optional only where the alternative is code
 * outside the component knowing that component's data shape (SPEC §4.1). The
 * rule is the point, not the count: `scopeValues` passes it because the name
 * table cannot publish a value it has no way to read, and `applyReset`
 * because a reset button cannot write "restore to full" into a shape it does
 * not know. Most candidates will not pass it.
 *
 * **`TField` is a third parameter defaulted from `TConfig`, rather than
 * `ConfigFieldOf<TConfig>` written at the property, and that is not a style
 * choice.** `ConfigFieldOf` reaches `keyof TConfig`, which is contravariant in
 * `TConfig`; TypeScript compares two references to one generic type by the
 * variance it measured and does not fall back to structure, so written at the
 * property it makes a `ComponentDefinition<CardConfig, CardData>` unassignable
 * to the bare `ComponentDefinition` the registry and a dozen other call sites
 * hold — reported as `'string' is not assignable to '"card"'`, which names
 * neither the field nor the reason. A parameter is measured on its own, in a
 * `readonly TField[]` and so covariantly. The cost is that it is public: pass
 * `ConfigFieldSpec` as the third argument and the key checking is off again,
 * which is one of the two reasons `contract.test.ts` keeps sweeping the
 * registry for an editor-owned key rather than leaving it to the type.
 */
export interface ComponentDefinition<
	TConfig extends ComponentConfig = ComponentConfig,
	TData = unknown,
	TField extends ConfigFieldSpec = ConfigFieldOf<TConfig>,
> {
	type: string;
	/**
	 * What this type looks like, in one sentence of at most 90 characters: the
	 * line the layout editor's component picker shows under the type's name
	 * (`docs/features/component-picker.md`).
	 *
	 * **A look, never a job.** A job does not name one component across systems —
	 * a row of boxes is stress in one game, death saves in another and a clock in
	 * a third — so a description that named one would be system flavour in the
	 * catalog, which SPEC §4.2's palette rule exists to stop. A job has its place
	 * in a palette entry's name and description, and search reaches it there.
	 *
	 * Required on `ConfigFieldSpec.description`'s rule: it is the only explanation
	 * of the type an author is given. Declared beside `type`, where the name and
	 * its gloss read together. The budget is `contract.test.ts`'s.
	 */
	description: string;
	storage: StorageKind;
	/**
	 * True where this container shows one child at a time rather than all of
	 * them together, so **a child of it has no placement**: it fills the region
	 * the container gives it, and the container's own `width × height` is the box
	 * (SPEC §4.2).
	 *
	 * Declared rather than inferred, for exactly the reason `hasBuffer` is: the
	 * alternative is the layout editor knowing that a Tab set shows one tab and a
	 * Group shows every child. It is the one thing the editor cannot work out —
	 * both containers hold `children`, both take the same context, and which of
	 * `renderChildren` and `childRegions` a component reaches for is not
	 * something anything outside it can see.
	 *
	 * What it decides is all editor-side, and all of it is wrong without it: a
	 * grid schematic of children that all sit at the same position draws them
	 * stacked on one another and reports every one as overlapping every other,
	 * the four position fields on a tab's form edit numbers nothing reads, and
	 * there is no way left to reorder the tabs. So the editor offers an ordered
	 * list instead, and drops the position fields for a child of one.
	 *
	 * Absent is the common case — a container that places its children, which is
	 * what a region is — and only the exception declares it. Meaningless on a
	 * component that holds no children at all, and `contract.test.ts` refuses it
	 * there rather than leaving it as a flag with no reading.
	 */
	showsOneChild?: boolean;
	/**
	 * A configuration for the component picker to draw this type with, where the
	 * empty config an insert writes draws nothing useful: a blank body or an
	 * empty-state message (`docs/features/component-picker.md` §1). Never a
	 * configuration error: a bare type's empty config may not draw one, and the
	 * layout editor's tests insert every type to hold that.
	 *
	 * **Drawn, never inserted.** Choosing the bare type still writes `config: {}`,
	 * so the picker labels a drawing made from this as an example. That is the
	 * whole difference from a palette entry, which is inserted: an example names no
	 * job, has no name, is never written to a layout, and never appears as a line
	 * in the list. Its vocabulary is filler — `Entry 1`, `Row 1` — never a game's.
	 *
	 * **Optional under §4.1's rule, on `palette`'s grounds**: the alternative is a
	 * table in `src/editor/` holding Table's column shape and Track's count. It is
	 * handed to `sample`, so it is declared only beside one, directly before it —
	 * the configuration `sample` is asked about, then the body it produces.
	 * `contract.test.ts` holds it to a non-empty config of fields the form
	 * renders, with no editor-owned key, whose sample reads back and round-trips.
	 */
	example?: Partial<Omit<TConfig, EditorOwnedKey>>;
	/**
	 * What a section of this component would hold, for a config it was handed:
	 * the plausible filler the layout editor's canvas draws in place of an empty
	 * character's blank (`docs/features/preview-sample-values.md`).
	 *
	 * **A body, not data**, and that is the decision this member exists to record.
	 * The alternative — returning `TData` — is compiler-checked and reaches
	 * `render` one step sooner, and it skips the one call that makes a sample
	 * *true*: a body goes through this component's own `read`, so what the preview
	 * draws is exactly what a note holding that text would draw, and a sample that
	 * could not be stored in a note fails loudly instead of drawing a state no
	 * character can be in. It also buys two checks a data-shaped member could not
	 * have — `read(sample(config))` is `ok`, and `write` of what that read produced
	 * returns the sample byte for byte, which is Constraint 3 asserted over one
	 * more body per component.
	 *
	 * Declared directly before `read` because it is the body `read` is handed: the
	 * data path's own first step, in the one context where there is no note.
	 *
	 * **Optional under §4.1's rule**, and it passes squarely — the alternative is
	 * code outside Pool knowing that a Pool's section is a `sheet` fence holding
	 * `current`, `max` and `temp`; that a Card's is one key the author named; that
	 * a Table's is a markdown table whose header is the author's own column keys,
	 * that a `modifier` cell enrols a row in a definition, and that a declared row
	 * is not a row the sample may add. That is the entirety of seven components'
	 * data shapes.
	 *
	 * **Optional rather than required wherever `storage` is not `none`**, and
	 * Image is why: it draws an empty frame whenever `RenderContext.resource` is
	 * absent, and the canvas has no vault to give it one, so an Image sample would
	 * be a body nothing could ever paint. A member every component must implement
	 * and one component can only implement uselessly is a member with a lie in it.
	 * Absent means what it already means everywhere else here — this component has
	 * nothing to say — and a container declaring one is refused by
	 * `contract.test.ts`, since a member with no reading is worse than none.
	 *
	 * The filler vocabulary is `components/sample-values.ts`, shared so the canvas
	 * reads as one system rather than as six authors' idea of a placeholder. A
	 * config that names nothing to fill returns the empty body, which is exactly
	 * what the canvas drew before this existed.
	 *
	 * `reads` is every dotted name the layout's formulas read
	 * (`editor/formula-reads.ts`), for a component whose filler's kind its config
	 * cannot settle: a Passport field samples its own name unless a formula reads
	 * it, and then a number. Absent where there is no layout to ask: the component
	 * picker's preview and the contract tests.
	 */
	sample?(config: TConfig, reads?: ReadonlySet<string>): string;
	/** Parse this component's section body into data. */
	read(body: string, config: TConfig): ReadResult<TData>;
	/**
	 * Serialise data into a section body. `body` is the current body, or null
	 * when the section does not exist yet. Must return `body` byte for byte
	 * when the data is unchanged.
	 */
	write(data: TData, body: string | null, config: TConfig): string;
	/**
	 * Clear the spent records of grants that have just ended, given the
	 * component's data and their keys (`docs/features/granted-temporary-points.md`
	 * D7): the edit `write` is then handed, or null where none of them is
	 * recorded. The sheet view calls it in the same batch as the reader's edit
	 * that ended them, so a grant's end is one write (SPEC §6).
	 *
	 * `hasBuffer`'s argument: the alternative is the view knowing a Pool's fence
	 * keys. Declaring a `buffer` entry obliges it [checked: `contract.test.ts`].
	 */
	endGrants?(data: TData | null, config: TConfig, ended: readonly string[]): TData | null;
	/**
	 * What a snapshot compare draws and marks for this component
	 * (`docs/features/snapshot-compare.md` § How a component takes part): `then`
	 * read through `frozen`, the snapshot's own config, against `now` read through
	 * `today`'s. It returns the config to draw with (the frozen one, with each part
	 * only today's has merged in, empty and formula-free), the data to draw
	 * (`then`, plus anything only `now` has that is drawn struck) and the marks.
	 *
	 * **Optional under §4.1's rule, on `applyReset`'s grounds**: the alternative is
	 * code outside the component knowing its data shape — which card of a Card set
	 * changed, how a Record set's `###` blocks pair across time, what a part of a
	 * config is. A component without it is compared whole, by its section's text,
	 * and draws its frozen config as it stands. `contract.test.ts` holds every
	 * declaring component to `compare(x, x, c, c)` marking nothing and handing `x`
	 * and `c` back.
	 *
	 * Declared after `endGrants`, as the data path's last step: data in and data
	 * out, before the declarations that condition behaviour.
	 */
	compare?(then: TData | null, now: TData | null, frozen: TConfig, today: TConfig): Comparison<TConfig, TData>;
	/**
	 * Display the component. `data` is null when the section is missing or
	 * failed to read.
	 *
	 * The context carries what a component cannot reach for itself: the field
	 * resolver, the change callback, and — for a component whose text may hold a
	 * note reference — the vault side of a link.
	 */
	render(
		container: HTMLElement,
		config: TConfig,
		data: TData | null,
		context: RenderContext<TData>,
	): void;
	/**
	 * Values this component publishes to formulas elsewhere on the sheet.
	 * Optional: a component holding nothing referencable — a heading, an
	 * image, a block of prose — simply leaves it off, and the rest of the
	 * system never learns it exists.
	 */
	scopeValues?(data: TData | null, config: TConfig): ScopeValues;
	/**
	 * The rows an aggregate walks, where this component holds any (SPEC §5).
	 *
	 * Named for its sibling: `scopeValues` publishes this component's *names*,
	 * and this publishes the rows that have none. Optional under §4.1's rule,
	 * and it passes squarely — the alternative is the formula engine knowing
	 * that a Table has columns and rows, that a cell is text mapping to a
	 * number by column type, that a blank number cell is zero, that declared
	 * rows come first and the character's follow in note order, and that a row
	 * carries named expressions layered over its cells. That is the entirety of
	 * one component's data shape, and nothing else could build it.
	 *
	 * Returns undefined where there is nothing to walk, which is how a
	 * misconfigured card declines: an aggregate over it fails rather than
	 * summing rows the card is refusing to show.
	 */
	scopeRows?(data: TData | null, config: TConfig): RowsSource | undefined;
	/**
	 * The changes this component declares against names that are not its own
	 * (SPEC §5), where it declares any.
	 *
	 * The third reading of one job, which is why it sits here: `scopeValues`
	 * publishes this component's names, `scopeRows` the rows that have none, and
	 * this the changes it pushes at names belonging to somebody else.
	 *
	 * Optional under §4.1's rule, and it passes squarely — the alternative is the
	 * formula engine knowing that a Table has a modifier column, that a blank
	 * cell enrols in nothing, that a row may hold several such cells, and that a
	 * row's names are its stored cells layered under its declared values layered
	 * under its computed columns. `scopeRows` cannot be reused for it either:
	 * `RowValues` carries cells by column key with no way to say which of them
	 * names a definition.
	 *
	 * Returns undefined where there is nothing to push, which is how a
	 * misconfigured card declines: a slot must not be filled from a configuration
	 * the card is refusing to draw.
	 */
	scopeModifiers?(
		data: TData | null,
		config: TConfig,
	): ModifierSource | undefined;
	/**
	 * Which parts of this component a reset binding may name, for a component
	 * whose parts have names (SPEC §6).
	 *
	 * Optional under §4.1's rule, and it passes squarely: the alternative is
	 * `src/editor/` reading `config.columns`, filtering on
	 * `type === 'toggle' || type === 'number'`, and knowing that a number
	 * column's ceiling is spelled `max` — Table's data shape, verbatim, in the
	 * editor.
	 *
	 * **One list, two readers.** `applyReset` looks the binding up in the same
	 * list the editor drew its picker from, so the two cannot disagree about
	 * which columns are eligible or about why one refuses an action.
	 *
	 * Absent is the common case — a component that is one value, where a binding
	 * names nothing and acts on the whole of it. Declaring it obliges
	 * `applyReset`, which `contract.test.ts` holds, and a container may declare
	 * neither.
	 */
	resetColumns?(config: TConfig): readonly ResetColumn[];
	/**
	 * What the **Acts on** picker calls a binding that names no part, on a
	 * component that reads one as the whole of itself (SPEC §6). Absent: a
	 * binding naming no part acts on nothing, and the editor asks for one.
	 *
	 * Optional under §4.1's rule. Two components declare `resetColumns` and read
	 * a missing `column` in opposite ways — a Table as a mistake, a Record set as
	 * every field — and the alternative to asking is `src/editor/` knowing which
	 * is which. **A string rather than a flag**, because the words are the
	 * component's: a flag would leave the editor to compose "Every field" or
	 * "Every column", which is naming a component's kind, as a `ResetColumn`'s
	 * `label` exists not to. Declaring it obliges `resetColumns`, which
	 * `contract.test.ts` holds: without a picker there is nowhere to offer it.
	 */
	resetWhole?: string;
	/**
	 * Apply a reset trigger to this component's data (SPEC §6).
	 *
	 * Takes the binding rather than a finished value, because only the
	 * component knows what `full` means for it — a Pool's max, a Track's
	 * count, a Toggle's true — and a caller that knew would be holding the
	 * per-type knowledge the contract exists to keep out of it.
	 *
	 * The context reads any of this component's formula fields, not just
	 * `reset.to`: `full` on a Pool means resolving its `max`, which is a
	 * formula like any other and can fail like one. Returning `{ ok: false }`
	 * with the reason is how a component says so, and the sheet reports that
	 * one while the rest of the trigger still applies (SPEC §6).
	 *
	 * Implementing it is what declares the component stateful: the editor
	 * offers a reset binding only to components that have it, and a trigger
	 * passes over the ones that do not.
	 *
	 * **Called when a trigger is planned, before its confirmation opens**, and
	 * the edits Apply writes are exactly what it returned then
	 * (`view/reset-plan.ts`). A component narrowing what a binding reaches says
	 * how much in `reach`, which the confirmation shows. A binding carrying a
	 * `where` is handed only to a component declaring `reset.*.where`.
	 */
	applyReset?(
		data: TData | null,
		config: TConfig,
		reset: ResetBinding,
		context: ResetContext,
	): ResetResult<TData>;
	/**
	 * True where this component holds a secondary buffer a trigger may clear
	 * on its own, independently of the component's main value.
	 *
	 * Declared rather than inferred, because the alternative is the layout
	 * editor knowing that a Pool has temporary points and a Track does not —
	 * which is the rule in §4.1 that decides what may be an optional member at
	 * all. The editor offers `reset.buffer` exactly where this is set. A
	 * component declaring a `buffer` entry declares this too.
	 */
	hasBuffer?: boolean;
	/**
	 * True where this component draws the notes a modifier pushes at the names it
	 * publishes (`docs/features/modifier-notes.md`).
	 *
	 * Declared rather than inferred for `hasBuffer`'s reason: whether a component
	 * puts a note mark beside a value is a fact about its render, which nothing
	 * outside it can see. **Absent refuses**: every name this component publishes
	 * is reported as not a note target yet, so a component that has not learned to
	 * draw a note cannot drop one silently. Two files hold the two halves:
	 * `note-contract.test.ts` renders each declaring component and checks its DOM
	 * carries every note pushed at its sample's names, and `contract.test.ts`
	 * checks a silent one has none of its names in `noteTargets`.
	 */
	drawsNotes?: true;
	/**
	 * Which config fields accept an expression rather than a literal.
	 *
	 * An entry is normally a config key ('derived'), but it may be a dotted
	 * path into the config with `*` standing for one segment
	 * ('columns.*.formula'). That is what a component with repeating
	 * structure needs: a Table's expressions live one per column and one
	 * per row, so no fixed list could name them all.
	 */
	formulaFields: readonly string[];
	/**
	 * The component-specific config fields the layout editor shows. Shared
	 * fields (label, position) are handled by the editor itself.
	 */
	configFields: readonly TField[];
	/**
	 * Ways the layout editor may offer this component with its configuration
	 * already filled in (SPEC §4.2, §13).
	 *
	 * Optional under §4.1's rule, and §13 settled which side of it this falls:
	 * the alternative is a table in `src/editor/` holding Table's column shape
	 * and Track's count, which is code outside a component knowing what that
	 * component is. A component with nothing worth prefilling leaves it off and
	 * appears in the palette as its bare type, which is what every component did
	 * before this existed.
	 */
	palette?: readonly PaletteEntry<TConfig>[];
	/**
	 * What to call one configuration of this component, where the type's own
	 * name is not the honest answer. `null` means it is.
	 *
	 * The editor shows it wherever it would otherwise show the type, so an
	 * author who chose **Dropdown** from the component picker is not told a
	 * line later that they have a Card. It is derived from the config every time rather
	 * than stored: a layout keeps the component a palette entry produced and
	 * never the entry itself (SPEC §13), so the only honest source for the name
	 * is what the configuration now says — an author who deletes a card's last
	 * option has a Card again, and should be told so.
	 *
	 * Optional under §4.1's rule, and here for the reason `palette` is: the
	 * alternative is the editor asking whether a config has options, which is
	 * code outside a component knowing what that component is.
	 */
	configName?(config: TConfig): string | null;
}

/**
 * Whether this component holds other components rather than a value (SPEC §4.2).
 *
 * One function rather than four comparisons against a string. Where the shared
 * thing is a policy rather than a behaviour it climbs §1's ladder in one step: a
 * guard test over the call sites could only assert that they all still spell
 * `'none'`, which is what one predicate says for free. The four are not
 * interchangeable either — the sheet view and the harness use it to decide
 * whether a section is read at all, and those two disagreeing is invisible in
 * review, because appearance is reviewed in the harness.
 *
 * The equivalence is SPEC §4.1's, in words: "`none` is a container." So it is a
 * consequence of the storage kind rather than a declaration of its own, and a
 * storage-less component that was *not* a container would move the marker —
 * which is the whole reason it is written down once. `contract.test.ts` names
 * the roster, so a second container is a deliberate edit rather than a drift.
 *
 * Takes the definition or nothing, because every caller has just asked the
 * registry for it and a layout may name a type that is not there. An unknown
 * type is not a container: there is no component to say where its region goes.
 *
 * A plain boolean rather than a `component is ComponentDefinition` predicate,
 * which was tried and is wrong: it narrows the *false* branch by excluding the
 * whole type, so the two callers that keep the component when it is not a
 * container were left holding `never`. A non-container is still a component.
 */
export function isContainer(
	component: ComponentDefinition | undefined,
): boolean {
	return component?.storage === 'none';
}

/**
 * The formula path a component declares when it can check a reset binding's
 * `where` (`docs/features/record-set-reset-scope.md`).
 */
export const RESET_CONDITION_FIELD = 'reset.*.where';

/**
 * Whether this component can check a reset binding's `where`, so a trigger may
 * hand it a binding carrying one.
 *
 * **Read off a declaration the component already owes, not a member of its
 * own.** `reset.*.where` has to be in `formulaFields` anyway, for the paste
 * rewrite, the id-rename rewrite and the name suggester, so a `hasBuffer`-style
 * boolean beside it could only come to disagree with it — "one list, two readers",
 * which is `resetColumns`' argument. The sheet's plan and the editor's **Only
 * where** row are the two readers, and a predicate over a declaration is §1's
 * one-step tier: two copies of it could only be tested for still agreeing.
 */
export function checksResetCondition(
	component: Pick<ComponentDefinition, 'formulaFields'> | undefined,
): boolean {
	return component?.formulaFields.includes(RESET_CONDITION_FIELD) === true;
}

/**
 * Whether a binding's `to` is worked out on each part it reaches, in that
 * part's own scope, rather than once for the sheet
 * (`docs/features/record-set-reset-field-targeting.md`, Part 4).
 *
 * **Both halves, and read off declarations already owed rather than a member of
 * its own.** Declaring `reset.*.where` is the component saying it has per-part
 * scopes to evaluate in; naming a part is the settled trigger for using one. A
 * binding naming no part keeps its `to` in sheet scope, so every layout written
 * before a binding could name a field means what it meant — and a Table, which
 * declares no condition, keeps its column `to` once, in sheet scope.
 *
 * One spelling, on §1's one-step tier for a predicate: the editor's **Resets
 * to** row reads it for its suggester and its description, and
 * `contract.test.ts` holds each component declaring both halves to it.
 */
export function resolvesResetPerPart(
	component: Pick<ComponentDefinition, 'formulaFields'> | undefined,
	binding: Pick<ResetBinding, 'column'>,
): boolean {
	return binding.column !== undefined && checksResetCondition(component);
}

/**
 * What identifies one reset binding: the trigger and the column together.
 *
 * Here rather than in `parse/layout.ts`, whose `parseReset` refuses a repeated
 * key, because `claimsSamePart` below is its second reader and this file imports
 * nothing — so the parser, the editor and the sheet's plan read one comparison,
 * and nothing has to hold two copies of it in step. The failure a second copy
 * would allow is the one this guard exists for: an editor that happily writes a
 * layout the plugin then refuses to load. PATTERNS §1 puts a predicate on the
 * one-step tier for exactly this.
 *
 * Keyed through `JSON.stringify` rather than by joining the two strings, because
 * a column may hold whatever a table's header holds and any separator that is
 * legal in a heading is one two different pairs could spell the same way.
 */
export function bindingKey(
	binding: Pick<ResetBinding, 'trigger' | 'column'>,
): string {
	return JSON.stringify([binding.trigger, binding.column ?? null]);
}

/**
 * Whether two bindings on this component would both write one part: the same
 * `bindingKey`, or, on a component that reads a binding naming no part as the
 * whole of itself, one naming no part beside one naming a part
 * (`docs/features/record-set-reset-field-targeting.md`, Part 5).
 *
 * **Whatever their `where`s say**, for `bindingKey`'s own reason: whether two
 * conditions overlap depends on the data, so nothing reading the layout could
 * tell a safe pair from an unsafe one.
 *
 * **Not in the parser**, because only the component can say whether a missing
 * `column` means the whole of it (`resetWhole`), and `src/parse/` imports no
 * registry. A component-agnostic rule there would refuse a Table layout that
 * has loaded since 0.3.0. So three readers ask this instead — the editor's
 * duplicate guard, **Add reset**'s availability, and the sheet's plan at the
 * press — and none of them is a place a layout that loads today stops loading.
 */
export function claimsSamePart(
	component: Pick<ComponentDefinition, 'resetWhole'> | undefined,
	a: Pick<ResetBinding, 'trigger' | 'column'>,
	b: Pick<ResetBinding, 'trigger' | 'column'>,
): boolean {
	if (a.trigger !== b.trigger) return false;
	if (bindingKey(a) === bindingKey(b)) return true;
	return (
		component?.resetWhole !== undefined &&
		(a.column === undefined) !== (b.column === undefined)
	);
}

/**
 * Whether this component gives each of its children a placement of its own,
 * rather than showing one at a time in a region they all fill.
 *
 * The complement of `showsOneChild`, named once rather than negated at each
 * site. It was spelled four times before this, in two complementary pairs —
 * `=== true` where a caller wanted the alternatives case and `!== true` where it
 * wanted the placed one — and §1's policy tier is the argument: a guard test
 * over them could only assert they still spell the same thing, which is what one
 * predicate says for free. Two of the four were far enough apart that a rule
 * growing a second clause would have been added to one and missed on the other,
 * leaving a form that edits numbers nothing reads or an add row that writes a
 * placement the form then hides.
 *
 * True for a leaf, which holds no children to place. Harmless rather than
 * meaningful: every caller has already established it is looking at a container,
 * and answering "yes, placed" for a component with nothing to place is the same
 * answer as for the sheet itself.
 */
/**
 * Whether a component should draw its own visible label.
 *
 * Two reasons not to, and a component that checked only the first drew its name
 * twice: the layout asked for no label, or the container above it has already
 * shown one. The second is `parentShowsLabel` — a tab strip is built from its
 * children's labels, so the tab and the region under it carry one name between
 * them.
 *
 * **One predicate because five components had to remember this and one bug is one
 * of them forgetting.** Group honoured `parentShowsLabel` and Card, Card set,
 * Pool, Track and Table did not, so a Table tab drew its heading under a strip
 * that had just named it — in a different type treatment, which reads as an
 * accident rather than a repeat. Enumerating the obligation in five files is how
 * the sixth misses it, and `contract.test.ts` now holds every component that
 * draws a label to asking this.
 *
 * **Only the visible label.** An `aria-label`, a `title` and a status message are
 * not this: they name a control for someone who cannot see the strip, so they
 * stay in every case. `card-face.ts` has said so about its own `hideTitle` since
 * before there were containers.
 */
export function showsOwnLabel(
	// Intersected rather than the bare optional: `{ hideLabel?: boolean }` is a
	// weak type, so TypeScript refuses a config that has no such key at all —
	// which is Pool, the one component here that never had the setting.
	config: ComponentConfig & { hideLabel?: boolean },
	context: { parentShowsLabel?: boolean },
): boolean {
	return config.hideLabel !== true && context.parentShowsLabel !== true;
}

export function placesChildren(
	component: ComponentDefinition | undefined,
): boolean {
	return component?.showsOneChild !== true;
}
