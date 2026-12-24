/*
 * Layout file parsing (SPEC §3.2).
 *
 * A layout is a JSON file in the configured layout folder. Until the layout
 * editor exists (M4), layouts are written by hand, so errors name what is
 * wrong rather than failing silently.
 */

import { isName, SELF_KEYWORD } from '../formula/expression';
import { MODIFIER_NAMESPACE } from '../formula/modifiers';
import { everyLevelPlaced, walkComponents } from './layout-walk';
import {
	bindingKey,
	ComponentConfig,
	GRID_POSITION_KEYS,
	GridPosition,
	ModifierDefinition,
	ModifierGroup,
	PromotedField,
	ResetBinding,
} from '../types';

/** A JSON path into a layout file: object keys and array indices, from the root. */
export type JsonPath = readonly (string | number)[];

export class LayoutParseError extends Error {
	/**
	 * Where in the file the value at fault sits, where the parser knows
	 * (`docs/features/layout-json-view.md` §6): at least down to the component,
	 * `['components', 1]` or through `children`. Absent where the fault is not
	 * one value's, such as text that is not JSON at all, whose position a
	 * scanner finds instead (`parse/json-position.ts`).
	 *
	 * **Beside the message, never inside it**, so every existing sentence reads
	 * exactly as it did: import, paste and the pane quote them verbatim.
	 */
	path?: JsonPath;

	constructor(message: string, path?: JsonPath) {
		super(message);
		this.name = 'LayoutParseError';
		if (path !== undefined) this.path = path;
	}
}

/**
 * Run `parse`, and give a refusal raised inside it `path` where it carries
 * none yet. The innermost caller to know a path sets it, so a fault inside a
 * child names the child rather than the container holding it.
 */
function atPath<T>(path: JsonPath, parse: () => T): T {
	try {
		return parse();
	} catch (error) {
		if (error instanceof LayoutParseError && error.path === undefined) {
			error.path = path;
		}
		throw error;
	}
}

/**
 * Words a component id may not be, because the sheet reserves them for
 * something a formula reads instead — imported rather than spelled out, so
 * a third reservation is one line added to this set and not a second copy of
 * either string.
 *
 * `mod` is the modifier namespace (SPEC §5): `mod.<name>` is a slot in the
 * same flat table a component's own name lives in. `self` is a Roster's own
 * rows in an aggregate's first argument (also SPEC §5): `sum(self, …)` inside
 * a component's own formula has to mean that component's rows and never a
 * lookup by id, whichever component the layout happens to have called `self`.
 */
const RESERVED_IDS: ReadonlySet<string> = new Set([
	MODIFIER_NAMESPACE,
	SELF_KEYWORD,
]);

/**
 * Grid width for a layout that does not name one.
 *
 * Applied where a layout is read rather than filled in when it is parsed: an
 * absent `columns` has to stay absent through a round trip, or every
 * hand-authored layout grows a key it never asked for on first save.
 */
export const DEFAULT_COLUMNS = 12;

/**
 * Which compendium a layout's Record sets pick from
 * (`docs/features/compendium.md`, **The layout**), held as written: `system` may
 * name one the vault does not have, and `names` may hold anything, since what
 * they say is reported in the editor and never refuses the file.
 */
export interface LayoutCompendium {
	/** The system's id. */
	system?: unknown;
	/** The compendium's names for values, each with this layout's own. */
	names?: unknown;
	[key: string]: unknown;
}

export interface Layout {
	name: string;
	/** Grid column count. Defaults to `DEFAULT_COLUMNS`. */
	columns?: number;
	components: ComponentConfig[];
	/**
	 * The layout's own functions (SPEC §5), one definition per line. Held as
	 * written rather than parsed: a definition with a typo in it is a problem
	 * to show in the editor, not a reason to refuse the whole layout, so the
	 * text survives the round trip and `parseFunctions` reads it.
	 */
	functions?: string[];
	/**
	 * The layout's named reset triggers (SPEC §6), in the order their buttons
	 * appear. Held as written for the same reason `functions` is: whether a
	 * name is usable — blank, repeated, or bound by nothing — is contents to
	 * report in the editor, not a reason to refuse the file.
	 */
	triggers?: string[];
	/**
	 * The bonus types this layout's modifiers may declare (SPEC §5), such as
	 * item, status and circumstance.
	 *
	 * The layout's own vocabulary rather than a per-table list, and that is the
	 * arithmetic rather than tidiness: one table's "item" and another table's
	 * "item" have to be the *same* type, or two item bonuses stack for a reason
	 * nothing on screen shows.
	 *
	 * Held as written, like `functions` and `triggers`, and safer than either:
	 * a modifier column names one of these and **nothing stored ever names a
	 * type**, so a layout edit that drops one cannot orphan a character note.
	 */
	modifierTypes?: string[];
	/**
	 * The changes this layout's items can make (SPEC §5), each with a name a
	 * character's row enrols in.
	 *
	 * The layout's own vocabulary, beside the function library, the triggers and
	 * the bonus types — and the reason the authoring surface is a reference
	 * rather than a target column and an amount column: a target, an operator, an
	 * expression and a condition in a character note would be structure in
	 * character data, against SPEC §2's "holds values only, never structure".
	 *
	 * Held as written, like the three keys above: whether `modifiers` is an array
	 * of objects at all is the file format's business and refuses the layout
	 * below, while whether a definition is usable — no name, a name twice, a
	 * target this layout does not publish, an amount that will not parse — is
	 * contents, reported in the editor while every sheet on the layout goes on
	 * rendering (`parse/modifier-definitions.ts`).
	 *
	 * **Editing one changes every character on the layout, silently**, which is
	 * the point of the model and also its exposure: nothing is cached, so the
	 * change is visible the moment a sheet is opened rather than fossilised in
	 * notes, and there is no undo in the editor (SPEC §7).
	 */
	modifiers?: ModifierDefinition[];
	/**
	 * The values this layout copies into each character's frontmatter (SPEC §9),
	 * each under a property its author names. Absent where nothing is promoted,
	 * which is the off-by-default promise: a layout with no key here causes no
	 * frontmatter read and no write at all.
	 *
	 * Held as written, on `modifiers`' own terms and as the fifth key on them:
	 * whether `promotedFields` is an array of objects is the file format's
	 * business and refuses the layout below, while what each row *says* — no
	 * value, no property, a property twice, a value this layout does not publish
	 * — is contents, reported in the editor with every sheet on the layout still
	 * rendering (`parse/promoted-fields.ts`).
	 *
	 * Safer than `modifiers` in the one direction that matters: nothing a
	 * character note *stores* names a promoted field, so a row edited or dropped
	 * cannot orphan character data. What it can do is stop a property being
	 * written, which the field's own description says out loud.
	 */
	promotedFields?: PromotedField[];
	/**
	 * The groups a modifier may aim at instead of one value
	 * (`docs/features/table-row-modifier-target.md` D6), each a `name` a cell
	 * spells after `@` and a `label` every surface shows.
	 *
	 * Held as written, on the bonus types' terms: whether the key is a list of
	 * objects is the file format's business and refuses the layout below, while
	 * whether an entry is usable — a blank, repeated or unspellable name — is
	 * contents, reported in the editor (`parse/modifier-groups.ts`). Membership is
	 * declared on each value, never here, so dropping a group orphans no
	 * character data: a cell naming it keeps its bytes and says so.
	 */
	modifierGroups?: ModifierGroup[];
	/**
	 * The compendium this layout's Record sets pick from. Absent where they pick
	 * from none, and then nothing on the sheet reads a compendium file. No
	 * character note names it, so changing it changes no note.
	 */
	compendium?: LayoutCompendium;
	/**
	 * Top-level keys this version does not understand are preserved verbatim, so
	 * editing a layout never strips them from the file.
	 */
	[key: string]: unknown;
}

/**
 * Rewrite an id no formula could reference into one that can.
 *
 * This plugin's own editor emitted hyphenated ids until the clash with the
 * expression parser was understood, so rejecting them would blank the whole
 * sheet — over a name that, being unreferencable, nothing can be pointing
 * at. That is exactly why the rewrite is safe: sections key on the label,
 * and no formula can have depended on the old form. Layout files carry no
 * byte-identical promise, so the new id persists on the next save.
 *
 * **Exported for a pasted copy** (`docs/features/component-copy-paste.md`,
 * decision 2), which needs exactly this shape for a different reason: an id
 * that is already a name comes back exactly as written, and only a taken one
 * is suffixed `_2`, `_3`. The layout editor's own `uniqueId` builds an id from
 * a *label* and would turn a free `STR` into `str`.
 */
export function migrateId(raw: string, taken: ReadonlySet<string>): string {
	let base = raw.replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
	if (base === '' || /^[0-9]/.test(base)) base = `_${base}`;
	let id = base;
	let counter = 2;
	while (taken.has(id)) id = `${base}_${counter++}`;
	return id;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(
	record: Record<string, unknown>,
	key: string,
	where: string,
): string {
	const value = record[key];
	if (typeof value !== 'string' || value.trim() === '') {
		throw new LayoutParseError(`${where} needs a non-empty "${key}" string.`);
	}
	// Trimmed at the gate: the character parser trims section labels, so an
	// untrimmed layout label would never match its own section and every
	// edit would append a duplicate.
	return value.trim();
}

function parsePosition(value: unknown, where: string): GridPosition {
	if (!isRecord(value)) {
		throw new LayoutParseError(`${where} needs a "position" object.`);
	}
	const position: Partial<GridPosition> = {};
	for (const key of GRID_POSITION_KEYS) {
		const raw = value[key];
		if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) {
			throw new LayoutParseError(
				`${where} position needs a positive integer "${key}".`,
			);
		}
		position[key] = raw;
	}
	return position as GridPosition;
}

/**
 * A component's reset bindings (SPEC §6), or undefined where it has none.
 *
 * Checked rather than carried through untouched like the rest of a
 * component's config, because `reset` is shared config the plugin itself acts
 * on — the same category as `position`, so §5's rule that a wrong shape
 * refuses the file applies to it and not merely to `columns` and `functions`.
 * Without this the type's `action` would be a guarantee nothing enforced: a
 * binding arriving without one parses clean, and choosing its trigger silently
 * does nothing.
 *
 * One binding may be written on its own instead of a list of one, and that is
 * a shorthand rather than a leniency — the same accommodation §5 makes for
 * `prof` beside `prof()`. Most components answer to a single trigger, and
 * making every one of them carry a one-element list would be punctuation for
 * its own sake. Both normalise to a list here so nothing downstream has to
 * ask which form was used.
 *
 * The pre-split shape, `{ trigger, to: "max" }`, is refused rather than
 * migrated. The `migrateId` precedent above exists because this plugin's own
 * editor emitted the ids it rewrites; nothing has ever written a `reset`, so
 * there is no file in the wild to protect, and quietly blessing a shape the
 * spec no longer has would be worse than naming it.
 */
function parseBinding(value: unknown, where: string): ResetBinding {
	if (!isRecord(value)) {
		throw new LayoutParseError(`${where} must be an object.`);
	}
	const trigger = requireString(value, 'trigger', where);
	// Which part of the component the trigger acts on, where the component has
	// named parts. A blank one refuses rather than reading as absent: absence is
	// the binding that deliberately names none, and a blank string would collide
	// with it in the duplicate check below while looking like a typo in the file.
	const column = value.column;
	if (column !== undefined && typeof column !== 'string') {
		throw new LayoutParseError(`${where} "column" must be a string.`);
	}
	if (column !== undefined && column.trim() === '') {
		throw new LayoutParseError(`${where} "column" cannot be blank.`);
	}
	// Which records the binding reaches, on a component that has records. Its
	// shape is the file format's business and its text is contents: an
	// expression that will not parse is reported in the editor and fails at the
	// press, like every formula field. A blank one is carried and reads as absent,
	// as every optional formula key does — unlike `column` above, where blank would
	// collide with the binding that deliberately names none.
	const condition = value.where;
	if (condition !== undefined && typeof condition !== 'string') {
		throw new LayoutParseError(`${where} "where" must be a string.`);
	}
	const action = value.action;
	if (
		action !== undefined &&
		action !== 'full' &&
		action !== 'empty' &&
		action !== 'formula'
	) {
		throw new LayoutParseError(
			`${where} "action" must be "full", "empty", or "formula".`,
		);
	}
	const buffer = value.buffer;
	if (buffer !== undefined && buffer !== 'clear') {
		throw new LayoutParseError(`${where} "buffer" must be "clear".`);
	}
	// A binding that does nothing is not a shape the file format has a reading
	// for: the trigger would list the component and pass over it.
	if (action === undefined && buffer === undefined) {
		throw new LayoutParseError(
			`${where} needs an "action", a "buffer" of "clear", or both.`,
		);
	}
	const to = value.to;
	if (to !== undefined && typeof to !== 'string') {
		throw new LayoutParseError(`${where} "to" must be a string.`);
	}
	if (action === 'formula' && (to === undefined || to.trim() === '')) {
		throw new LayoutParseError(
			`${where} action "formula" needs a "to" expression.`,
		);
	}
	// A `to` left beside `full` or `empty` is kept, not dropped: it does not
	// run, but switching the action in the editor and back must not throw the
	// expression away.
	return {
		trigger,
		...(column !== undefined ? { column } : {}),
		...(condition !== undefined ? { where: condition } : {}),
		...(action !== undefined ? { action } : {}),
		...(to !== undefined ? { to } : {}),
		...(buffer !== undefined ? { buffer } : {}),
	};
}

function parseReset(value: unknown, where: string): ResetBinding[] | undefined {
	if (value === undefined) return undefined;
	const raw = Array.isArray(value) ? value : [value];
	const bindings = raw.map((entry, index) =>
		parseBinding(
			entry,
			raw.length === 1
				? `${where} "reset"`
				: `${where} reset ${index + 1}`,
		),
	);
	/*
	 * **The duplicate is the trigger-and-column pair, not the trigger.**
	 *
	 * Two bindings on one trigger naming *different* columns is legal and
	 * necessary: a long rest that clears Conditions and refills Uses on one
	 * table is one trigger reaching two columns. Two naming the *same* column,
	 * or two on a component that names none, keep the refusal for the reason
	 * they always had — the button would apply both in file order and the
	 * second would win unannounced.
	 *
	 * What counts as the same pair is `bindingKey` (`types.ts`), which the
	 * layout editor refuses on too, through `claimsSamePart`.
	 */
	const seen = new Set<string>();
	for (const binding of bindings) {
		const key = bindingKey(binding);
		if (seen.has(key)) {
			throw new LayoutParseError(
				binding.column === undefined
					? `${where} binds to "${binding.trigger}" more than once.`
					: `${where} binds "${binding.column}" to "${binding.trigger}" more than once.`,
			);
		}
		seen.add(key);
	}
	return bindings.length > 0 ? bindings : undefined;
}

/**
 * How many containers a component may sit inside (SPEC §13).
 *
 * Two, so `Group(Group(Card))` renders and a fourth level does not: a component
 * this far in may not itself hold children. The bound is the whole reason this
 * is buildable before the grid canvas — `preview-grid.ts` takes a flat list plus
 * a column count, and a container's children *are* a flat list plus a column
 * count, so the schematic is that module called once per open container rather
 * than a tree-aware rewrite of it.
 */
const MAX_CONTAINER_DEPTH = 2;

/**
 * Whether a component this many containers deep may hold components of its own.
 *
 * Exported so the layout editor offers a destination exactly where the parser
 * would accept one: the rule lives here, and the alternative is the editor
 * carrying its own copy of the comparison and getting it the wrong way round
 * once. `depth` is how many containers enclose the candidate parent, which is
 * what `walkComponents` reports.
 */
export function mayHoldChildren(depth: number): boolean {
	return depth < MAX_CONTAINER_DEPTH;
}

/**
 * The components a container holds, each parsed exactly as a top-level one is.
 *
 * Checked here rather than by the component, for the reason `parseReset` is:
 * `children` is shared config the plugin itself acts on, so §5's rule applies —
 * the shape of the key is not forgiven the way its contents are. The parser has
 * to walk it anyway, for each child's position, its id migration and the
 * id-and-label uniqueness that keys note sections *globally*; and a refusal
 * raised by the component would arrive after the parser had already accepted
 * and walked the depth it was refusing.
 *
 * The depth check is **structural rather than type-aware** — a `children` key on
 * a component already two containers deep, whatever its `type` — so this file
 * still imports nothing from `src/components/` and the rule holds for a
 * container type nobody has written yet.
 */
function parseChildren(
	value: unknown,
	where: string,
	depth: number,
	path: JsonPath,
): ComponentConfig[] | undefined {
	if (value === undefined) return undefined;
	if (!Array.isArray(value)) {
		throw new LayoutParseError(`${where} "children" must be an array.`);
	}
	if (!mayHoldChildren(depth)) {
		// An empty list holds nothing to move up, so it names the key instead.
		if (value.length === 0) {
			throw new LayoutParseError(
				`${where} cannot have a "children" list: it already sits inside ${MAX_CONTAINER_DEPTH} containers, and a container may hold containers only one level deep. Remove its empty "children" list.`,
			);
		}
		throw new LayoutParseError(
			`${where} cannot hold components: it already sits inside ${MAX_CONTAINER_DEPTH} containers, and a container may hold containers only one level deep. Move these components up a level.`,
		);
	}
	return value.map((child, index) =>
		parseComponent(child, index, depth + 1, where, [...path, 'children', index]),
	);
}

/**
 * `depth` is how many containers enclose this component, and `inside` names the
 * one holding it, so a message about a child reads as a path rather than as
 * "component 1" of a list the author cannot see. `path` is the same place as a
 * JSON path, which a refusal raised anywhere inside carries out.
 */
function parseComponent(
	value: unknown,
	index: number,
	depth = 0,
	inside?: string,
	path: JsonPath = ['components', index],
): ComponentConfig {
	return atPath(path, () => parseComponentAt(value, index, depth, inside, path));
}

function parseComponentAt(
	value: unknown,
	index: number,
	depth: number,
	inside: string | undefined,
	path: JsonPath,
): ComponentConfig {
	const where =
		inside === undefined
			? `Component ${index + 1}`
			: `${inside} component ${index + 1}`;
	if (!isRecord(value)) {
		throw new LayoutParseError(`${where} is not an object.`);
	}
	const id = requireString(value, 'id', where);
	const type = requireString(value, 'type', where);
	const label = requireString(value, 'label', where);
	if (/[\r\n]/.test(label)) {
		throw new LayoutParseError(
			`${where} label cannot contain a line break, because it becomes a section heading.`,
		);
	}
	const named = `${where} ("${label}")`;
	// A tight label is display text the walk reads off every publishing
	// component, so a value it cannot draw is refused here, as a label is,
	// rather than by each surface. Blank is absent, not a fault.
	if (value.short !== undefined && typeof value.short !== 'string') {
		throw new LayoutParseError(`${named} needs its "short" to be a string, or no "short" at all.`);
	}
	const position = parsePosition(value.position, named);
	const reset = parseReset(value.reset, named);
	const children = parseChildren(value.children, named, depth, path);
	// Carry component-specific config fields (derived, max, columns, …)
	// through untouched; each component validates its own.
	return {
		...value,
		id,
		type,
		label,
		position,
		...(reset ? { reset } : {}),
		...(children ? { children } : {}),
	};
}

/**
 * Every component a layout holds, at every depth, in the walk the parser checks
 * uniqueness over.
 *
 * Containment scopes neither an id nor a label: a label still keys a section in
 * a flat note, and an id is still what a formula writes. So "every component"
 * for either question is this list and never one level of it.
 */
function everyComponent(components: ComponentConfig[]): ComponentConfig[] {
	return walkComponents(components, everyLevelPlaced).map((entry) => entry.config);
}

/**
 * Where each parsed component sits in the file, by identity: the path a
 * duplicate id or label refusal carries, since that check runs over the
 * flattened walk after every component has parsed.
 */
function componentPaths(
	components: ComponentConfig[],
	at: JsonPath = ['components'],
	paths = new Map<ComponentConfig, JsonPath>(),
): Map<ComponentConfig, JsonPath> {
	components.forEach((component, index) => {
		const path = [...at, index];
		paths.set(component, path);
		if (Array.isArray(component.children)) {
			componentPaths(component.children, [...path, 'children'], paths);
		}
	});
	return paths;
}

/**
 * Whether a component other than `self` already carries `label`, at any depth.
 *
 * **The parser's own rule, exported so a field can ask it** rather than keep a
 * second copy: the layout editor's **Label** field once checked the top level
 * only, so a label a container's child held passed the field and was refused by
 * the parse, which left the pane holding a layout it could not save
 * (`docs/features/unsaveable-layout.md` §1). `parseLayout`'s duplicate check
 * reads the same `everyComponent` walk, so the two cannot come to disagree.
 */
export function labelTaken(
	components: ComponentConfig[],
	label: string,
	self: ComponentConfig | null = null,
): boolean {
	return everyComponent(components).some(
		(other) => other !== self && other.label === label,
	);
}

/**
 * Whether `id` is one a formula could reference and the sheet has not reserved
 * (SPEC §4.1): a name the expression parser accepts, and neither `mod` nor
 * `self`.
 *
 * **The parser's migrate rule, named so a field can ask it** — the layout
 * editor's **Id** field (`docs/features/component-id-rename.md` §2) — the way
 * `labelTaken` names the label's. `parseLayout` rewrites an id failing this and
 * the field refuses one, so the file and the field cannot disagree about what
 * an id may be.
 */
export function usableId(id: string): boolean {
	return isName(id) && !RESERVED_IDS.has(id);
}

/**
 * Whether a component other than `self` already carries `id`, at any depth:
 * `labelTaken`'s rule for the other half of what the parser holds unique.
 */
export function idTaken(
	components: ComponentConfig[],
	id: string,
	self: ComponentConfig | null = null,
): boolean {
	return everyComponent(components).some(
		(other) => other !== self && other.id === id,
	);
}

/**
 * Which of the parser's own rules an id breaks, or null where it breaks none.
 *
 * Kinds rather than sentences: the parser migrates a bad id where the field
 * refuses one, so each says it in its own words, and `reserved` is one kind
 * because the field's sentence names the word itself. Literals and capture are
 * not here, since they depend on the layout's expressions and not on the id
 * alone (`editor/id-rename.ts`).
 */
export function idProblem(
	components: ComponentConfig[],
	id: string,
	self: ComponentConfig | null = null,
): 'blank' | 'name' | 'reserved' | 'taken' | null {
	if (id.trim() === '') return 'blank';
	if (!isName(id)) return 'name';
	if (!usableId(id)) return 'reserved';
	if (idTaken(components, id, self)) return 'taken';
	return null;
}

export function parseLayout(source: string): Layout {
	let raw: unknown;
	try {
		raw = JSON.parse(source);
	} catch (error) {
		throw new LayoutParseError(
			`Layout file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
	if (!isRecord(raw)) {
		throw new LayoutParseError('Layout file must contain a JSON object.');
	}
	const name = atPath(['name'], () => requireString(raw, 'name', 'The layout'));
	if (!Array.isArray(raw.components)) {
		throw new LayoutParseError('The layout needs a "components" array.', ['components']);
	}
	const columns = raw.columns;
	if (
		columns !== undefined &&
		(typeof columns !== 'number' || !Number.isInteger(columns) || columns < 1)
	) {
		throw new LayoutParseError('"columns" must be a positive integer.', ['columns']);
	}

	// Only the shape is checked here. What each line says is the function
	// library's business, and it reports a bad definition rather than
	// throwing: one typo must not stop every sheet on this layout rendering.
	const functions = raw.functions;
	if (
		functions !== undefined &&
		(!Array.isArray(functions) ||
			functions.some((line) => typeof line !== 'string'))
	) {
		throw new LayoutParseError(
			'"functions" must be an array of strings, one definition per line.',
			['functions'],
		);
	}

	// Same rule as the function library: the shape of the key is the file
	// format's business and refuses the layout, while what the names say is
	// reported where it can be fixed. See parseTriggers.
	const triggers = raw.triggers;
	if (
		triggers !== undefined &&
		(!Array.isArray(triggers) ||
			triggers.some((name) => typeof name !== 'string'))
	) {
		throw new LayoutParseError(
			'"triggers" must be an array of strings, one trigger name per entry.',
			['triggers'],
		);
	}

	// The third key on the same terms as the two above: the shape of the key is
	// the file format's business and refuses the layout, while what the names say
	// is reported where it can be fixed. A type nothing declares is nothing
	// stored, so an unusable name here cannot orphan character data.
	const modifierTypes = raw.modifierTypes;
	if (
		modifierTypes !== undefined &&
		(!Array.isArray(modifierTypes) ||
			modifierTypes.some((name) => typeof name !== 'string'))
	) {
		throw new LayoutParseError(
			'"modifierTypes" must be an array of strings, one bonus type per entry.',
			['modifierTypes'],
		);
	}

	/*
	 * The fourth key on the same terms, and the one where the shape check earns
	 * its place: a `modifiers` holding strings, or numbers, or one object rather
	 * than a list of them, is a file nothing downstream can read a `name` or a
	 * `target` off, exactly as a `columns` that is not an array is. What each
	 * definition *says* is contents and is reported in the editor.
	 */
	const modifiers = raw.modifiers;
	if (
		modifiers !== undefined &&
		(!Array.isArray(modifiers) ||
			modifiers.some(
				(entry) =>
					typeof entry !== 'object' || entry === null || Array.isArray(entry),
			))
	) {
		throw new LayoutParseError(
			'"modifiers" must be an array of objects, one modifier definition per entry.',
			['modifiers'],
		);
	}

	/*
	 * The fifth key on exactly `modifiers`' terms (SPEC §9): a `promotedFields`
	 * that is not an array of objects has no `name` or `property` to read off,
	 * so the file refuses here, while what each row says is reported in the
	 * editor. This key was already round-tripping through the index signature
	 * above — whose own comment named promoted fields as the case it was written
	 * for — so a hand-written list survived before this check existed; what is
	 * added is the type and the shape.
	 */
	const promotedFields = raw.promotedFields;
	if (
		promotedFields !== undefined &&
		(!Array.isArray(promotedFields) ||
			promotedFields.some(
				(entry) =>
					typeof entry !== 'object' || entry === null || Array.isArray(entry),
			))
	) {
		throw new LayoutParseError(
			'"promotedFields" must be an array of objects, one promoted field per entry.',
			['promotedFields'],
		);
	}

	// The sixth key on the same terms: a list of objects or the layout is
	// refused, and what each entry says is reported in the editor.
	const modifierGroups = raw.modifierGroups;
	if (
		modifierGroups !== undefined &&
		(!Array.isArray(modifierGroups) ||
			modifierGroups.some(
				(entry) =>
					typeof entry !== 'object' || entry === null || Array.isArray(entry),
			))
	) {
		throw new LayoutParseError(
			'"modifierGroups" must be an array of objects, one modifier group per entry.',
			['modifierGroups'],
		);
	}

	// The seventh key: an object or the layout is refused, and what its members
	// say is reported in the editor.
	const compendium = raw.compendium;
	if (compendium !== undefined && !isRecord(compendium)) {
		throw new LayoutParseError(
			'"compendium" must be an object naming the system this layout picks from.',
			['compendium'],
		);
	}

	const components = raw.components.map((component, index) =>
		parseComponent(component, index),
	);

	// Over the flattened walk, not the top level: containment scopes neither an
	// id nor a label, because a label still keys a section in a flat note and an
	// id is still what a formula writes. A child sharing a label with a
	// component in another container is the same collision it has always been.
	//
	// The walk's order decides only which of two clashing ids takes the `_2`
	// suffix below, and grid order is the order the reader would name them in.
	const flattened = everyComponent(components);

	// Migrate before the duplicate check, and only ids that fail: two
	// components genuinely sharing a usable id is an authoring error worth
	// reporting, not something to quietly rename apart.
	const usable = new Set(
		flattened.filter((c) => isName(c.id)).map((c) => c.id),
	);
	for (const component of flattened) {
		// A component id is what formulas reference (SPEC §4.1), so it has to be
		// a name the expression parser accepts. `isName` owns that question and
		// carries the hyphen trap that made this rewrite necessary.
		//
		// **And it has to be a name the sheet has not reserved.** `mod` is the
		// modifier namespace (SPEC §5): `buildSheetScope` registers `${id}` and
		// `${id}.${name}` into the same flat table the slots go into, so a
		// component called `mod` would register `mod.DEX` beside
		// `mod.armour_class` and one name would mean two things. `self` joined it
		// once a component could group rows under names of its own: it is a
		// Roster's own rows inside an aggregate's first argument
		// (`sum(self, …)`), and a component actually called that would make
		// every roster on the sheet ambiguous between its own rows and a lookup
		// by id. Rewritten rather than refused on the same argument the hyphen
		// gets, and it is the safe half of the choice three times over: a note is
		// keyed by `label` and not by `id`, so no character data moves
		// (Constraint 4); a formula that said `mod` or `self` was already
		// ambiguous between a component and the reserved word, so nothing
		// well-formed breaks; and both constants are imported from beside the
		// thing they protect rather than spelled twice.
		//
		// It becomes `mod_2` or `self_2` rather than the bare word, because
		// `usable` holds every id that already reads as a name and this
		// component's own is one of them.
		if (usableId(component.id)) continue;
		component.id = migrateId(component.id, usable);
		usable.add(component.id);
	}

	// Through the rules the field asks too (`idTaken`, `labelTaken`), so the two
	// cannot come to disagree. In walk order and against every *other*
	// component, so the first of a pair is the one reported, as the set this
	// replaced reported the second: the message names the id, not which one.
	const paths = componentPaths(components);
	for (const component of flattened) {
		if (idTaken(components, component.id, component)) {
			throw new LayoutParseError(
				`Duplicate component id "${component.id}".`,
				paths.get(component),
			);
		}
		if (labelTaken(components, component.label, component)) {
			throw new LayoutParseError(
				`Duplicate component label "${component.label}". Labels key note sections, so they must be unique.`,
				paths.get(component),
			);
		}
	}

	// Spread first so unknown top-level keys survive the round trip, the
	// same way parseComponent preserves unknown component keys.
	return {
		...raw,
		name,
		...(columns !== undefined ? { columns } : {}),
		...(functions !== undefined ? { functions: functions as string[] } : {}),
		...(triggers !== undefined ? { triggers: triggers as string[] } : {}),
		...(modifierTypes !== undefined
			? { modifierTypes: modifierTypes as string[] }
			: {}),
		...(modifiers !== undefined
			? { modifiers: modifiers as ModifierDefinition[] }
			: {}),
		...(promotedFields !== undefined
			? { promotedFields: promotedFields as PromotedField[] }
			: {}),
		...(modifierGroups !== undefined
			? { modifierGroups: modifierGroups as ModifierGroup[] }
			: {}),
		...(compendium !== undefined ? { compendium } : {}),
		components,
	};
}

/**
 * Serialise a layout to file content. Layout files are plugin-managed, so
 * unlike character notes they carry no byte-identical promise; this is the
 * one canonical formatting.
 */
export function serialiseLayout(layout: Layout): string {
	return JSON.stringify(layout, null, '\t') + '\n';
}

/**
 * Serialise a layout and prove it opens again: the text a save would write, or
 * the `LayoutParseError` that text would raise on its next read.
 *
 * **The one spelling of "this layout saves as it stands"**, which the visual
 * pane checks before every write, the JSON view's Apply checks so an applied
 * text never puts the pane into its unsaveable state on its first write, and
 * the pane's canonical reading of a file uses so its no-op rule compares like
 * with like (`docs/PATTERNS.md` §1, a predicate is the same case again).
 */
export function serialiseChecked(layout: Layout): string {
	const text = serialiseLayout(layout);
	parseLayout(text);
	return text;
}

/** The id of the system this layout picks from, or `''` where it names none. */
export function compendiumSystem(layout: Pick<Layout, 'compendium'>): string {
	const system = layout.compendium?.system;
	return typeof system === 'string' ? system.trim() : '';
}

/**
 * The compendium's names this layout spells differently, each with this layout's
 * own. An entry that is not a pair of texts is left out and reported in the
 * editor.
 */
export function compendiumNames(
	layout: Pick<Layout, 'compendium'>,
): ReadonlyMap<string, string> {
	const names = layout.compendium?.names;
	const found = new Map<string, string>();
	if (!isRecord(names)) return found;
	for (const [from, to] of Object.entries(names)) {
		if (typeof to !== 'string' || from.trim() === '' || to.trim() === '') continue;
		found.set(from.trim(), to.trim());
	}
	return found;
}
