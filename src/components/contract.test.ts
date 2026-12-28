import { bufferEntries } from '../formula/modifier-buffers';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
	getComponent,
	listComponentTypes,
	paletteEntries,
	undrawableMessage,
	unknownComponentMessage,
} from './index';
import { COLUMN_TYPES } from './column-types';
import { conditionMet } from '../editor/config-fields';
import {
	checksResetCondition,
	claimsSamePart,
	ColumnOptionsSpec,
	ComponentConfig,
	EDITOR_OWNED_KEYS,
	isContainer,
	MODIFIER_CHANGE_KEYS,
	placesChildren,
	ResetBinding,
	resolvesResetPerPart,
	ScopeEntry,
} from '../types';
import { NO_ENV } from '../formula/resolve';
import { planTrigger } from '../view/reset-plan';
import { buildSheet, ReadComponent } from '../formula/sheet';
import { buildRowTable } from '../formula/rows';
import {
	modifierTargetSource,
	namedGroups,
	noteTargets,
	publishedTargets,
} from '../formula/modifier-targets';
import { Layout } from '../parse/layout';

/*
 * Registry-wide contract checks (SPEC §4.1).
 *
 * These run against every registered component, so adding one to the registry
 * without satisfying the contract fails here rather than at runtime in a view.
 * Behaviour specific to a component, including its read/write round-trip,
 * belongs in that component's own test file.
 */

/**
 * The contract's own source, for the two facts below that no value can carry.
 *
 * A type is gone at runtime, and both of these are *declarations*: which member a
 * push carries, and which members two deliberately parallel interfaces hold. The
 * alternative is a value-level check that cannot be written, or no check at all.
 */
const TYPES = readFileSync(
	new URL('../types.ts', import.meta.url),
	'utf8',
);

/** One interface's body, by name, from a module's source. */
function declaration(source: string, name: string): string {
	const at = source.indexOf(`export interface ${name} {`);
	if (at < 0) throw new Error(`no interface called "${name}"`);
	const from = source.indexOf('{', at) + 1;
	const to = source.indexOf('\n}', from);
	return source.slice(from, to);
}

const KINDS = [
	'text',
	'number',
	'boolean',
	'formula',
	'select',
	'text-list',
	'entries',
	'track-rows',
	'rows',
	'columns',
	'zones',
	'groups',
	'compendium-kind',
	'template',
];

/**
 * The order a component declares its members in (docs/PATTERNS.md §3): the
 * contract first, then the data path in the order it actually runs, then
 * rendering last because it is the longest.
 *
 * Checked rather than left to review because it is invisible in one. A member
 * in the wrong place reads perfectly well on its own — Pool and Track both put
 * `applyReset` before `write` and neither looked wrong — and the cost is only
 * ever paid later, by the reader who learns one component and then cannot find
 * their place in the next.
 */
const MEMBER_ORDER = [
	'type',
	// Directly after `type`, where the name and its gloss read together.
	'description',
	'storage',
	// Beside `storage` because it is the same kind of fact: what this component
	// is structurally, before anything about its data or its drawing.
	'showsOneChild',
	'formulaFields',
	'configFields',
	// After the fields it prefills, because that is the order it reads in:
	// here are the settings, and here is one of them filled in for a job.
	'palette',
	// Beside `palette` because it is the same job read the other way: one
	// offers a configuration under a name, the other names a configuration.
	'configName',
	// Directly before `sample`, because it is the configuration `sample` is
	// asked about, and so it comes before the body it produces.
	'example',
	// Directly before `read`, because it is the body `read` is handed: the data
	// path's own first step, in the one context where there is no note.
	'sample',
	'read',
	'scopeValues',
	'scopeRows',
	// Beside the other two because it is the same job read a third way: one
	// publishes this component's names, one the rows that have none, and this
	// the changes it declares against names that are not its own.
	'scopeModifiers',
	'write',
	// Directly after `write`, because it is the write the sheet adds when a
	// grant ends: the data path's last step, before the declarations below.
	'endGrants',
	// Directly after `endGrants`: data in and data out, the data path read
	// across time, before the declarations that condition behaviour
	// (`docs/features/snapshot-compare.md`).
	'compare',
	'hasBuffer',
	// Beside `hasBuffer` because it is the same kind of declaration: a fact about
	// what this component draws that nothing outside it could infer, read by the
	// layout editor and the sheet before the behaviour it conditions.
	'drawsNotes',
	// Beside `hasBuffer` for the same reason it sits here: both are declarations
	// the layout editor reads to decide what a reset binding may say, and they
	// come before the behaviour they condition.
	'resetColumns',
	// Directly after `resetColumns`, because it is what the same picker calls a
	// binding naming none of those parts: one declaration read the other way.
	'resetWhole',
	'applyReset',
	'render',
];

const types = listComponentTypes();

/**
 * The picker line's budget, in characters and in words
 * (`docs/features/component-picker.md` § Model question, decision 3).
 */
const DESCRIPTION_BUDGET = 90;
const NAME_BUDGET = 3;

/**
 * One sentence: it ends in a full stop, and nothing before that ends one — no
 * `.`, `!` or `?` followed by a space. A decimal point is not followed by one.
 */
function isOneSentence(text: string): boolean {
	return text.endsWith('.') && !/[.!?]\s/.test(text.slice(0, -1));
}

/** A child to place inside another component, for the containment checks. */
function child(): ComponentConfig {
	return bareConfig('card');
}

/** Only what the layout editor owns, so any component will take it. */
function bareConfig(type: string): ComponentConfig {
	return {
		id: 'sample',
		type,
		label: 'Sample',
		position: { col: 1, row: 1, width: 1, height: 1 },
	};
}

/**
 * Every name a component publishes under a config it was given nothing for.
 *
 * That is all a registry-wide sweep can ask for without holding a sample
 * config per component type, which is the one thing this file exists not to
 * do. It reaches a Pool, a Card and a Track, whose entries do not depend on
 * configuration; a Card set with no entries and a Table with no columns
 * correctly publish nothing, so their entries are checked in their own test
 * files against a card that is actually configured.
 */
function publishedEntries(type: string): ScopeEntry[] {
	const component = getComponent(type);
	const values = component?.scopeValues?.(null, bareConfig(type));
	if (values === undefined) return [];
	return [
		...(values.self === undefined ? [] : [values.self]),
		...Object.values(values.named ?? {}),
	];
}

/**
 * A scope entry says one thing about what its name is worth: the stored
 * value, a formula field, or a value the component computes. Two of them is
 * an entry with no right answer, and the type refuses it — so this is what
 * catches the one that got there through a cast.
 */
function saysTwoThings(entry: ScopeEntry): boolean {
	return entry.display !== undefined && entry.compute !== undefined;
}

/**
 * Which of a component's `columns` fields offer a per-holder maximum on a list
 * that cannot hold a number — a control with nothing to attach to.
 *
 * **A named predicate rather than an inline loop, so it can be driven over the
 * shape it forbids.** As a loop it could not fail: one component declares
 * `holderMax` and that one offers `number`, so the case asserted an empty list
 * over an empty list, which is §10's vacuous pass exactly. `styles.test.ts`'s
 * "would catch a field whose focus rule went" is the answer this borrows.
 */
function holderMaxWithoutNumber(
	fields: readonly { key: string; columnOptions?: ColumnOptionsSpec }[],
): string[] {
	return fields
		.filter((field) => field.columnOptions?.holderMax === true)
		.filter((field) => !(field.columnOptions?.types ?? []).includes('number'))
		.map((field) => field.key);
}

describe('component registry', () => {
	it('has at least one component registered', () => {
		expect(types.length).toBeGreaterThan(0);
	});

	it('registers each type exactly once', () => {
		expect(new Set(types).size).toBe(types.length);
	});

	it('would catch a per-holder maximum offered on a list holding no number', () => {
		/*
		 * The per-component case asserts an empty list, so it reads exactly the
		 * same on a registry where nothing declares `holderMax` at all — which is
		 * today's registry but one. This drives the predicate over the shape it
		 * forbids, and over the two shapes it must not report: a list that offers
		 * the control *and* a number, and one that offers neither.
		 */
		expect(
			holderMaxWithoutNumber([
				{ key: 'fields', columnOptions: { types: ['toggle'], holderMax: true } },
			]),
		).toEqual(['fields']);
		expect(
			holderMaxWithoutNumber([
				{
					key: 'fields',
					columnOptions: { types: ['number', 'toggle'], holderMax: true },
				},
				{ key: 'columns', columnOptions: { types: ['toggle'] } },
				{ key: 'plain' },
			]),
		).toEqual([]);
	});

	it('has a component actually exercising the per-holder maximum', () => {
		// And the predicate is only worth its line while something declares the
		// member: a check over a flag nothing sets is a check nobody can break.
		const declaring = types.flatMap((type) =>
			(getComponent(type)?.configFields ?? []).filter(
				(field) => field.columnOptions?.holderMax === true,
			),
		);
		expect(declaring.length).toBeGreaterThan(0);
	});

	it('has a columns field on each side of the condition branch', () => {
		// The per-component case above skips every field that does not offer a
		// condition, so it reads the same on a registry where none does.
		const columns = types.flatMap((type) =>
			(getComponent(type)?.configFields ?? []).filter((field) => field.kind === 'columns'),
		);
		expect(columns.filter((field) => field.columnOptions?.visibleWhen === true).length).toBeGreaterThan(0);
		expect(columns.filter((field) => field.columnOptions?.visibleWhen !== true).length).toBeGreaterThan(0);
	});

	it('has a columns field on each side of the compendium branch', () => {
		// So the per-component case below is not green on a registry where nothing picks.
		const columns = types.flatMap((type) =>
			(getComponent(type)?.configFields ?? []).filter((field) => field.kind === 'columns'),
		);
		expect(columns.filter((field) => field.columnOptions?.compendium === true).length).toBeGreaterThan(0);
		expect(columns.filter((field) => field.columnOptions?.compendium !== true).length).toBeGreaterThan(0);
	});

	it('declares enough config fields for the per-field checks to mean anything', () => {
		// Every config field rule below runs inside a per-component loop over
		// `configFields`. A registry that stopped handing them out would pass
		// all of them by iterating nothing at all, so assert the loops have
		// something to look at before trusting that they looked.
		const fields = types.flatMap(
			(type) => getComponent(type)?.configFields ?? [],
		);
		expect(fields.length).toBeGreaterThan(25);
	});

	/**
	 * The components whose published entries do not depend on configuration, so
	 * this sweep can reach them from the bare config the editor writes.
	 *
	 * Everything else that publishes correctly publishes *nothing* here, because
	 * what it publishes is one entry per key the *layout* named — a Card set's
	 * entries, a Passport's fields, a Table's published columns — and each of
	 * those is covered in its own file against a component that is actually
	 * configured. Naming the reachable half rather than the unreachable one is
	 * deliberate: the assertion below is an equality against this list, so the
	 * list has to be what the sweep produces.
	 *
	 * **Named rather than counted, and that is a correction.** This was
	 * `> publishing.length / 2`, which is a fraction rather than a rule: it
	 * permitted a third of the roster going quietly empty. Passport arriving as a
	 * third component publishing per declared key is what pushed the fraction over
	 * its own line and made the reason visible. A list means a component that
	 * stopped publishing is a line somebody edits.
	 *
	 * **And Passport has since moved onto this list**, which is the list doing its
	 * job: its name became a stored entry under a key it defaults itself, so it
	 * publishes one name from the bare config the editor writes where before it
	 * published nothing until a field was declared.
	 */
	const PUBLISHES_UNCONFIGURED = ['card', 'passport', 'pool', 'track'];

	it('sees published entries from every component that can publish unconfigured', () => {
		// The check below runs inside a per-component loop over what that
		// component publishes, and a component publishing nothing passes it by
		// iterating nothing. So this holds the sweep itself: exactly the
		// components whose entries do not depend on configuration are reached,
		// and if the sweep stopped reaching one every per-component pass below
		// would be worth nothing and nothing else would say so.
		const publishing = types.filter(
			(type) => getComponent(type)?.scopeValues !== undefined,
		);
		// The floor, and it is not about `reached` being empty — the equality below
		// compares against a non-empty literal, so an empty `reached` fails on its
		// own. What it guards is the *registry*: this case is only worth anything
		// while there are publishing components outside the roster, since a roster
		// equal to every publisher would make the equality a tautology and say
		// nothing about which components the sweep can reach.
		expect(publishing.length).toBeGreaterThan(PUBLISHES_UNCONFIGURED.length);
		const reached = publishing.filter((type) => publishedEntries(type).length > 0);
		expect(reached.sort()).toEqual([...PUBLISHES_UNCONFIGURED].sort());
	});

	it('catches an entry that says two things about one name', () => {
		// The rule the per-component check applies, applied to an entry that
		// breaks it. Without this, a check that never fires reads exactly
		// like a rule nothing violates.
		const both = {
			display: { field: 'derived', scope: {} },
			compute: () => 1,
		} as unknown as ScopeEntry;
		expect(saysTwoThings(both)).toBe(true);
	});

	it('names the containers, so a second one is a decision rather than a drift', () => {
		// The same spelling as the row-source check below, and for the same
		// reason: a bound like "not all of them" permits the kind spreading. A
		// container is the one component the sheet treats differently — it skips
		// its section, and the layout editor offers it as a destination — so a
		// second one arriving means somebody edits this line.
		const containers = types.filter((type) => isContainer(getComponent(type)));
		expect(containers).toEqual(['group', 'tab-set']);
	});

	it('leaves the row source off unless a component actually holds rows', () => {
		// `scopeRows` is optional under §4.1's rule — a member exists only where
		// the alternative is code outside the component knowing that
		// component's data shape — so the many must not have it.
		//
		// **Named rather than counted**, which is the only spelling that holds
		// the rule the comment claims: a bound like "fewer than all of them"
		// permits three of five, so the member could spread and this would still
		// pass. Naming it means a second component growing rows does not compile
		// its way past here — somebody edits this line, which is the decision
		// being asked for. It costs a catalog name in a registry-wide file, and
		// that is the smaller price.
		//
		// Each type beside the name a reader knows it by, because the
		// aggregate's refusal names them in a sentence: a fifth type added
		// here without its name in that sentence fails below rather than
		// leaving the sentence false.
		const named: Record<string, string> = {
			'record-set': 'Record set',
			roster: 'Roster',
			'stat-block': 'Stat block',
			table: 'Table',
		};
		const holding = types.filter(
			(type) => getComponent(type)?.scopeRows !== undefined,
		);
		expect(holding).toEqual(Object.keys(named));
		const refusal = buildRowTable([{ id: 'level' }])('level', 'count');
		const sentence = 'error' in refusal ? refusal.error : '';
		for (const name of Object.values(named)) expect(sentence).toContain(name);
	});

	it('leaves the modifier source off unless a component declares any', () => {
		/*
		 * `scopeModifiers` is optional under §4.1's rule and it passes squarely:
		 * the alternative is the formula engine knowing that a Table has a modifier
		 * column, that a blank cell enrols in nothing, that a row may hold several
		 * such cells, and that a row's names are its cells layered under its
		 * computed columns.
		 *
		 * **Named rather than counted**, on the row source's own argument: a bound
		 * like "fewer than all of them" permits the member spreading, so a second
		 * component gaining one means somebody edits this line.
		 */
		const pushing = types.filter(
			(type) => getComponent(type)?.scopeModifiers !== undefined,
		);
		expect(pushing).toEqual(['record-set', 'stat-block', 'table']);
	});

	it('holds a push to one part of a cell, and never to a definition name', () => {
		/*
		 * **`ModifierPush.part` is the whole of wave 3's change to the contract**,
		 * and it is a *narrowing* of what a component knows rather than a widening:
		 * the push carries one part's raw text, so the formula layer decides whether
		 * that text is a definition's name or an effect the row spells out. A member
		 * called `definition` would be the component knowing which tier it is.
		 *
		 * Read off the declaration, because a push is one component's data shape and
		 * this file cannot build one (see the note below). What a *real* push looks
		 * like is `table.test.ts`'s.
		 */
		const declared = declaration(TYPES, 'ModifierPush');
		expect(declared).toMatch(/^\s*part: string;$/m);
		expect(declared).not.toContain('definition:');
	});

	it('lets a component publishing a name either draw its notes or refuse them as a target', () => {
		/*
		 * **The half of the rule that needs no DOM** (`docs/features/
		 * modifier-notes.md` A): a component that has not declared `drawsNotes`
		 * has none of its names in `noteTargets`, so a note aimed at one is
		 * reported as not a note target yet rather than dropped where nothing
		 * draws it. The other half — a declaring component's DOM carries every
		 * note pushed at its names — renders, so it is `note-contract.test.ts`'s.
		 *
		 * Both read the one derivation, so a component cannot pass by declaring
		 * the flag and drawing nothing, nor draw without the check knowing.
		 */
		let refusing = 0;
		for (const type of types) {
			const component = getComponent(type);
			const config = {
				...bareConfig(type),
				...(component?.example ?? {}),
			};
			const source = modifierTargetSource(config, component);
			const published = publishedTargets([source]);
			if (component?.drawsNotes === true) {
				expect(noteTargets([source]), type).toEqual(published);
				continue;
			}
			expect(noteTargets([source]), type).toEqual([]);
			refusing += published.length;
		}
		// The floor: some component that draws no note does publish a name, or
		// this would pass on a registry where every check was an empty list.
		expect(refusing).toBeGreaterThan(0);
	});

	it('compares a reading with itself as nothing changed, for every component declaring compare', () => {
		/*
		 * `docs/features/snapshot-compare.md` § How a component takes part: a
		 * snapshot taken a moment ago marks nothing, draws exactly what it read
		 * and draws with exactly the config it was handed. A member that marked a
		 * value against itself would tint a sheet nothing has happened to.
		 */
		let declaring = 0;
		for (const type of types) {
			const component = getComponent(type);
			if (component?.compare === undefined) continue;
			declaring += 1;
			const config = { ...bareConfig(type), ...(component.example ?? {}) };
			const read = component.read(component.sample?.(config) ?? '', config);
			expect(read.ok, type).toBe(true);
			const data = read.ok ? read.data : null;
			const compared = component.compare(data, data, config, config);
			expect(compared.marks, type).toEqual([]);
			expect(compared.draw, type).toEqual(data);
			expect(compared.drawConfig, type).toEqual(config);
		}
		// Card, Card set, Pool, Record set and Table, so the loop is not empty.
		expect(declaring).toBeGreaterThanOrEqual(5);
	});

	it('declares a typed effect as a change plus a condition, and no more', () => {
		/*
		 * **The field list, held once, across three interfaces now.**
		 * `ModifierChange`, `TypedEffect` and `ModifierDefinition` are deliberately
		 * three of nearly one shape rather than any of them expressed in terms of
		 * another — because §7's edge is precisely that being *nameable* is what
		 * separates a definition from an effect, and `TypedEffect = ModifierChange &
		 * { when?: string }` would make a typed effect "one change of a definition
		 * with no name yet", which is the promotion-in-place §7 forbids.
		 *
		 * The cost of that decision is that they can drift, and this is what stops
		 * them: a member added to one and not the others fails here rather than as a
		 * modifier that behaves differently depending on which file it came out of.
		 *
		 * `changes` is the one member that is a definition's alone, because it is
		 * what *holds* the others — a change with changes of its own is not a shape
		 * this model has.
		 */
		const members = (name: string) =>
			[...declaration(TYPES, name).matchAll(/^\t(\w+)\??:/gm)].map(
				(match) => match[1],
			);
		const change = members('ModifierChange');
		const typed = members('TypedEffect');
		/*
		 * **The floor first**, because without it this case passes on two empty
		 * lists: a regex that stopped matching members would make both sides `[]` and
		 * `toEqual` perfectly happy. §10's rule is that a test which could pass
		 * vacuously must assert it is testing something, and an equality between two
		 * derived lists is the shape most exposed to it.
		 */
		expect(typed).toEqual([
			'target',
			'column',
			'operator',
			'amount',
			'option',
			'bonusType',
			'applies',
			'when',
			'where',
			'note',
		]);
		// A change is the effect minus the condition, which is the one thing a
		// definition holds once for every change it names.
		expect(change).toEqual(typed.filter((one) => one !== 'when'));
		/*
		 * **And the walkable copy of that list is held to the interface**, which is
		 * what stops the parser and the layout editor drifting apart about which
		 * members the flat spelling carries: one reports them as ignored beside a
		 * `changes` list and the other moves and deletes them on **Add change**, so a
		 * sixth member reaching the interface and not this list strands a key in one
		 * surface and reports it in the other.
		 */
		expect([...MODIFIER_CHANGE_KEYS]).toEqual(change);
		expect(
			members('ModifierDefinition').filter(
				(one) => one !== 'name' && one !== 'changes',
			),
		).toEqual(typed);
	});

	/*
	 * **The narrowed signature is the compiler's rather than this file's**, and
	 * saying so here is what stops somebody adding the vacuous version.
	 * `ModifierSource` used to take a `FieldExplainer` beside the resolver, so a
	 * slot refused for an unreadable amount could name the row *and* the reason;
	 * the amount is the definition's now and is evaluated in the formula layer,
	 * which holds the reason in hand, so both left the component. Nothing here can
	 * *call* a source without building a config with a modifier column in it,
	 * which is one component's data shape — so the arity is held where a real one
	 * is built (`table.test.ts`) and by every call site compiling.
	 */

	it('names the types that can hold components when one cannot', () => {
		// `children` is shared config the parser walks without knowing any type,
		// so a hand-edited layout can put cards inside a Card. The fix is a type
		// that holds them, and which those are is the registry's question — the
		// view naming one would be the view knowing a component exists.
		const leaf = types.find((type) => !isContainer(getComponent(type)));
		const config = { ...bareConfig(leaf ?? 'card'), children: [child(), child()] };
		const message = undrawableMessage(config, getComponent(leaf ?? 'card'));
		expect(message).toContain(`"${leaf ?? ''}"`);
		expect(message).toContain('2 components');
		for (const type of types) {
			if (isContainer(getComponent(type))) expect(message).toContain(type);
		}
		// And it counts, rather than saying "components" for one of them.
		expect(
			undrawableMessage(
				{ ...bareConfig(leaf ?? 'card'), children: [child()] },
				getComponent(leaf ?? 'card'),
			),
		).toContain('1 component inside');

		// A container handed the same children is drawable, which is what keeps
		// the check above from reporting every nested layout.
		const holder = types.find((type) => isContainer(getComponent(type)));
		expect(
			undrawableMessage(
				{ ...bareConfig(holder ?? 'group'), children: [child()] },
				getComponent(holder ?? 'group'),
			),
		).toBeNull();
	});

	it('names every shared config key, so the rules that forbid them are not vacuous', () => {
		/*
		 * Both rules below use `EDITOR_OWNED_KEYS` as the *forbidden* set, so an
		 * emptied list passes them by forbidding nothing — and both now reach the
		 * compiler as well, where `Omit<TConfig, never>` would quietly let an
		 * entry prefill an id and `Exclude<…, never>` would let a field declare
		 * one. That became worth checking when the list moved into shipping code
		 * to be the one copy the two types derive from.
		 *
		 * Anchored to the config the editor actually writes rather than to a
		 * second spelling of the six: every key of a bare component is a key the
		 * editor owns, so a seventh shared key on `ComponentConfig` fails here
		 * until it is named.
		 */
		for (const key of Object.keys(bareConfig('card'))) {
			expect(EDITOR_OWNED_KEYS).toContain(key);
		}
		// The two that are optional, and so absent from a bare config: `reset` is
		// a binding the editor renders beside label and position, and `children`
		// is the key it writes when something is put inside a container.
		expect(EDITOR_OWNED_KEYS).toContain('reset');
		expect(EDITOR_OWNED_KEYS).toContain('children');
	});

	it('offers at least one palette entry, so the per-entry checks look at something', () => {
		// Every palette rule below runs inside a loop over one component's
		// entries, and a registry offering none would pass all of them by
		// iterating nothing at all.
		const entries = types.flatMap((type) => [...paletteEntries(type)]);
		expect(entries.length).toBeGreaterThan(0);
	});

	it('gives no two entries on one type the same name', () => {
		/*
		 * Two entries under one type sharing a name are two identical indented
		 * lines in the menu, differing only in an option value nobody sees. That
		 * is not a configuration anyone chooses, so it fails here (SPEC §4.2).
		 *
		 * **Per type, not across the palette.** Global uniqueness was the first
		 * spelling and it forbade something legitimate: the menu is grouped by
		 * type with each entry under its own, so a Table offered as "Inventory"
		 * beside a Card set offered as "Inventory" is two distinguishable lines,
		 * and the deferred prefills (SPEC §13) must not be refused by a rule
		 * nothing needs. The option value is `type:index` and the label goes
		 * through `uniqueLabel`, so neither depends on this either way.
		 */
		for (const type of types) {
			const names = paletteEntries(type).map((entry) => entry.name);
			expect(new Set(names).size).toBe(names.length);
		}
	});

	it('gives every type a description of one sentence within 90 characters', () => {
		/*
		 * The line the component picker shows under a type's name, and the only
		 * explanation of the type an author is given
		 * (`docs/features/component-picker.md` § Copy). The budget is the picker's:
		 * a line that wraps to three rows under every option makes the list a wall.
		 */
		for (const type of types) {
			const description = getComponent(type)?.description ?? '';
			expect(description, `${type} has no description`).not.toBe('');
			expect(description.length, `${type}: "${description}"`).toBeLessThanOrEqual(
				DESCRIPTION_BUDGET,
			);
			expect(isOneSentence(description), `${type}: "${description}"`).toBe(true);
		}
	});

	it('keeps every palette entry description to one sentence within 90 characters', () => {
		// The same budget as a type's, because the two are the same line in the
		// picker. A consequence for the note belongs in the description of the
		// config field it concerns, which is where the rewrite sent each one.
		const entries = types.flatMap((type) => [...paletteEntries(type)]);
		expect(entries.length).toBeGreaterThan(0);
		for (const entry of entries) {
			expect(entry.description.length, `${entry.name}: "${entry.description}"`)
				.toBeLessThanOrEqual(DESCRIPTION_BUDGET);
			expect(isOneSentence(entry.description), `${entry.name}: "${entry.description}"`)
				.toBe(true);
		}
	});

	it('tells one sentence from two, so the budget checks mean something', () => {
		// Driven over what it refuses, since a predicate that had stopped
		// refusing anything would pass every description above.
		expect(isOneSentence('A row of boxes, marked in order.')).toBe(true);
		expect(isOneSentence('A value of 2.5 on a card.')).toBe(true);
		expect(isOneSentence('A row of boxes. Marked in order.')).toBe(false);
		expect(isOneSentence('A row of boxes! Marked in order.')).toBe(false);
		expect(isOneSentence('A row of boxes? Marked in order.')).toBe(false);
		expect(isOneSentence('A row of boxes')).toBe(false);
	});

	it('names every type and palette entry in at most three words', () => {
		// A type's name in the picker is its id with the hyphens spaced out
		// (`editor/component-name.ts`), so its words are its id's parts.
		for (const type of types) {
			expect(type.split('-').length, type).toBeLessThanOrEqual(NAME_BUDGET);
		}
		for (const entry of types.flatMap((type) => [...paletteEntries(type)])) {
			expect(entry.name.trim().split(/\s+/).length, entry.name).toBeLessThanOrEqual(
				NAME_BUDGET,
			);
		}
	});

	it('declares an example only beside a sample, and never on a container', () => {
		// It is drawn through `sample`, so without one it would draw nothing; a
		// container declares no sample, and what a container draws depends on
		// `children`, which an example may not set.
		for (const type of types) {
			const component = getComponent(type);
			if (component?.example === undefined) continue;
			expect(typeof component.sample, `${type} has an example and no sample`).toBe('function');
			expect(isContainer(component), `${type} is a container`).toBe(false);
		}
	});

	it('sets no editor-owned key in an example', () => {
		// The type forbids them, and the registry holds definitions typed without
		// their config, so the `Omit` widens: this asks again at runtime.
		for (const type of types) {
			for (const key of Object.keys(getComponent(type)?.example ?? {})) {
				expect(EDITOR_OWNED_KEYS, `${type} example sets ${key}`).not.toContain(key);
			}
		}
	});

	it('declares every example key as a config field it also renders', () => {
		// An example is a configuration an author could reach through the form,
		// never one they could not — or the preview shows a thing no insert can
		// become. So each key is a declared field, and one the form actually
		// draws under the example's own config: a field whose `visibleWhen` the
		// example does not meet is declared and never on screen.
		for (const type of types) {
			const component = getComponent(type);
			const fields = component?.configFields ?? [];
			const example = (component?.example ?? {}) as Record<string, unknown>;
			for (const key of Object.keys(example)) {
				const field = fields.find((candidate) => candidate.key === key);
				expect(field, `${type} example sets ${key}`).toBeDefined();
				if (field?.visibleWhen === undefined) continue;
				expect(
					conditionMet(field.visibleWhen, fields, example),
					`${type} example sets ${key}, which its form hides`,
				).toBe(true);
			}
		}
	});

	it('names a declared sibling field in every visibleWhen', () => {
		/*
		 * `conditionMet` reads an unset controlling key through the field that
		 * declares it, and finds none for a key no other field declares, so the
		 * condition is never met and the field never renders — with no error, in
		 * the ordinary case of a config that leaves the key at its default.
		 *
		 * The compiler holds only part of this. `ConfigFieldOf` checks
		 * `visibleWhen.key` against `DeclarableKey<TConfig>`, which is a config
		 * *property* and not a declared *field*, and which widens to `string` for
		 * the same annotations that switch off the key check below: a component
		 * typed bare `ComponentDefinition`, as `register` accepts it, or
		 * `ConfigFieldSpec` passed as `ComponentDefinition`'s third argument.
		 * This runs off the live registry however a component was annotated.
		 *
		 * A field may not name itself either: hidden, it could never be set to
		 * the value that would show it.
		 */
		let conditions = 0;
		for (const type of types) {
			const fields = getComponent(type)?.configFields ?? [];
			for (const field of fields) {
				if (field.visibleWhen === undefined) continue;
				conditions++;
				const { key } = field.visibleWhen;
				expect(key, `${type} ${field.key} is shown by itself`).not.toBe(field.key);
				expect(
					fields.some((other) => other.key === key),
					`${type} ${field.key} is shown by ${key}, which no field declares`,
				).toBe(true);
			}
		}
		// Two today, Card set's and Pool's; none would pass this vacuously.
		expect(conditions).toBeGreaterThan(0);
	});

	it('names a declared text field in every keyReferences, and declares it only on a field holding keys', () => {
		/*
		 * A reference the zones field cannot find is silently not carried: a
		 * re-key would leave the sibling naming the old key, which the
		 * component then reports as a configuration error. The compiler holds
		 * the key to a config property where the component is typed, and not to
		 * a declared field, so this runs off the live registry.
		 *
		 * A zones field, whose own editor carries the re-key, or the fields of a
		 * record, whose rename carries it (`editor/field-places.ts`).
		 */
		let references = 0;
		for (const type of types) {
			const fields = getComponent(type)?.configFields ?? [];
			for (const field of fields) {
				if (field.keyReferences === undefined) continue;
				expect(
					field.kind === 'zones' || (field.kind === 'columns' && field.addressesEntry?.fence === 'record'),
					`${type} ${field.key} declares keyReferences`,
				).toBe(true);
				for (const key of field.keyReferences) {
					references++;
					expect(key, `${type} ${field.key} references itself`).not.toBe(field.key);
					expect(
						fields.find((other) => other.key === key)?.kind,
						`${type} ${field.key} references ${key}, which no text field declares`,
					).toBe('text');
				}
			}
		}
		// The Stat block's `briefZone` and `exclusive`, and the Record set's `groupBy`.
		expect(references).toBeGreaterThan(1);
	});

	it('never declares an empty example', () => {
		// `{}` is what the bare type already draws.
		for (const type of types) {
			const example = getComponent(type)?.example;
			if (example === undefined) continue;
			expect(Object.keys(example).length, type).toBeGreaterThan(0);
		}
	});

	it('names the types that declare an example, so a fifth is a decision', () => {
		// `docs/features/component-picker.md` §1's threshold: an example where the
		// empty config draws a blank, an empty-state message, or an error. Adding
		// one means updating that table with its photograph.
		expect(
			types.filter((type) => getComponent(type)?.example !== undefined),
		).toEqual(['card-set', 'roster', 'stat-block', 'table', 'track']);
	});

	it('names the types a layout may use when one is unknown', () => {
		// A stale layout file is the one place a user meets a type id they
		// have to fix by hand, so the message carries the vocabulary rather
		// than only the fault (docs/UI.md §12).
		const message = unknownComponentMessage('skill-card');
		expect(message).toContain('"skill-card"');
		for (const type of types) expect(message).toContain(type);
	});
});

describe('a component that draws a label asks whether it should', () => {
	/*
	 * Two reasons a component must not draw its visible label: the layout asked
	 * for none, or a container above it has already shown one. Group honoured the
	 * second and the other five did not, so a Table tab drew its heading under a
	 * strip that had just named it — in a different type treatment, so it read as
	 * an accident rather than a repeat.
	 *
	 * A source scan rather than a render sweep, because rendering every component
	 * registry-wide needs a DOM this file deliberately does not have (`setIcon`
	 * reaching the stub is what made three node-environment files fail on import
	 * once). What it holds is the obligation itself: if a file declares a
	 * `ComponentDefinition<…>` and reads `config.label`, it asks `showsOwnLabel`.
	 * That is the enumeration the bug came from, checked in the one place that
	 * cannot be forgotten rather than remembered in six.
	 */
	const HERE = dirname(fileURLToPath(import.meta.url));

	/** Files declaring a component, which `index.ts` and the painters do not. */
	function componentFiles(): { name: string; source: string }[] {
		return readdirSync(HERE)
			.filter((name) => name.endsWith('.ts') && !name.includes('.test.'))
			.map((name) => ({
				name,
				source: readFileSync(join(HERE, name), 'utf8'),
			}))
			.filter(({ source }) => source.includes('ComponentDefinition<'));
	}

	it('finds every component file', () => {
		// A filter that stopped matching would pass the check below by iterating
		// nothing, and the count has to keep up with the registry.
		expect(componentFiles()).toHaveLength(types.length);
	});

	it('asks showsOwnLabel wherever it reads its own label', () => {
		const forgetful = componentFiles()
			.filter(({ source }) => source.includes('config.label'))
			.filter(({ source }) => !source.includes('showsOwnLabel'))
			.map(({ name }) => name);
		expect(forgetful).toEqual([]);
	});

	/**
	 * A quoted `aria-pressed`, which is what an attribute is actually set with.
	 *
	 * Narrow on purpose, and the narrowness is the point: `track.ts` names the
	 * attribute in a comment explaining why a flag is one, and
	 * `modifier-breakdown.ts` in a comment about what one already announces, so a
	 * predicate matching the bare word would fail the build on the sentences
	 * explaining the rule. That is `NATIVE_CHECKBOX`'s own lesson below — a guard
	 * whose false positive is the prose about the guard is a guard somebody
	 * deletes.
	 */
	const QUOTED_PRESSED = "'aria-pressed'";

	/** The class every ring on a sheet wears, as a caller spells it. */
	const RING_CLASS = "'sheetsmith-level-ring'";

	it('leaves a two-state ring\'s ARIA to the one control module', () => {
		/*
		 * `docs/UI.md` §9 and `docs/PATTERNS.md` §6: what a two-state mark
		 * announces is one rule, and four components drew one. Each spelled the
		 * ARIA, the tooltip, the touch route and the presses for itself, and
		 * nothing reported it when they disagreed — which they did, in both
		 * directions, until `ring-control.ts`.
		 *
		 * `aria-pressed` is the marker because it is the one thing a two-state
		 * control cannot be written without: ARIA has a word for two states, and a
		 * control declaring it is declaring itself to be one. So a component
		 * setting it is a component that has started wiring its own ring.
		 */
		const hand = componentFiles()
			.filter(({ source }) => source.includes(QUOTED_PRESSED))
			.map(({ name }) => name);
		expect(hand).toEqual([]);
	});

	it('reports a ring that is drawn without being wired', () => {
		/*
		 * The half the check above cannot see. A copy that forgot `aria-pressed`
		 * altogether passes it perfectly, and that is exactly the disagreement
		 * worth catching: a ring measuring the same as every other under one
		 * finger and saying nothing at all to a listener.
		 */
		const unwired = componentFiles()
			.filter(({ source }) => source.includes(RING_CLASS))
			.filter(({ source }) => !source.includes('bindRingControl'))
			.map(({ name }) => name);
		expect(unwired).toEqual([]);
	});

	it('catches a hand-wired ring however it is spelled, so the scans mean something', () => {
		/*
		 * **Both scans above assert an empty list, and neither population can
		 * contain the marker's own proof.** `ring-control.ts` declares no
		 * `ComponentDefinition`, so it is outside `componentFiles()` — and now
		 * that the four callers have handed their ARIA over, it is the only
		 * non-test file in this folder that spells `'aria-pressed'` at all. So
		 * both markers match nothing in the set they are run against, and a
		 * mistyped constant reads exactly like a rule nothing violates.
		 *
		 * `NATIVE_CHECKBOX` below is the model and the one this file already
		 * had: prove the marker against the spellings it must catch and the
		 * prose it must not, asserted against the constant itself rather than
		 * against a filtered list. The narrowness argument was written without
		 * it (`docs/PATTERNS.md` §10, and the open BACKLOG row about a scan
		 * tested in one direction).
		 */
		for (const spelling of [
			"button.setAttribute('aria-pressed', String(level > 0));",
			"el.setAttribute('aria-pressed', String(on));",
		]) {
			expect(spelling).toContain(QUOTED_PRESSED);
		}
		// The prose that exists today, which the backtick spelling keeps out.
		expect(
			'A `<button aria-pressed>` because that is the word ARIA has',
		).not.toContain(QUOTED_PRESSED);
		// And the limit, pinned rather than claimed: a comment that *quotes* the
		// attribute is reported. Nothing in `components/` writes one, and the
		// alternative — a predicate that reads code position — is the shared
		// source reader the BACKLOG row above already waits on.
		expect("// the word is 'aria-pressed'").toContain(QUOTED_PRESSED);

		for (const spelling of [
			"element('button', 'sheetsmith-level-ring', td);",
			"td.createEl('button', { cls: 'sheetsmith-level-ring' });",
			"el.classList.add('sheetsmith-level-ring', 'sheetsmith-track-flag');",
		]) {
			expect(spelling).toContain(RING_CLASS);
		}
		// The painter's own state class is not a ring being drawn, and neither is
		// a comment naming the selector.
		expect(
			"ring.classList.toggle('sheetsmith-level-ring-on', level > 0);",
		).not.toContain(RING_CLASS);
		expect('Named for the mark, the way `.sheetsmith-level-ring` is').not.toContain(
			RING_CLASS,
		);

		// Anchored to real repository text as well as to literals here: the one
		// file that does spell the attribute is the one the four handed it to, so
		// a marker that stopped matching the code fails here too.
		expect(readFileSync(join(HERE, 'ring-control.ts'), 'utf8')).toContain(
			QUOTED_PRESSED,
		);
	});

	it('finds the two-state controls it is meant to be checking', () => {
		// Both checks above are absence assertions, which an empty walk satisfies
		// perfectly (§10). The population they are about is the four components
		// that draw a ring, so that is what is asserted rather than the markers:
		// a marker that stopped matching fails here instead of iterating nothing.
		const wired = componentFiles()
			.filter(({ source }) => source.includes('bindRingControl'))
			.map(({ name }) => name);
		expect(wired.sort()).toEqual([
			'record-set.ts',
			'roster.ts',
			'stat-block.ts',
			'table.ts',
			'track.ts',
		]);
	});

	it('does not report the prose that explains the rule', () => {
		/*
		 * §10's other direction, which the backlog asks of every scan claiming to
		 * be narrow: a case for the spellings it must **not** report, so the claim
		 * is tested both ways rather than only by staying green.
		 *
		 * **What is asserted here is the one near-miss that is real repository
		 * text**: `track.ts` explains in a comment why a flag is a
		 * `<button aria-pressed>`, so the scan runs over a file naming the
		 * attribute and reports nothing. The marker's other direction — the
		 * spellings it must catch, and the limit it has — is the case above,
		 * against the constant itself.
		 *
		 * Two things this case used to assert and no longer does, because each
		 * held under every implementation and so measured nothing. That
		 * `componentFiles()` excludes `modifier-breakdown.ts` is already held by
		 * `finds every component file`, and is a fact about the filter rather than
		 * about this predicate. And Track's run carrying `role="slider"` and
		 * `'aria-valuenow'` was checked by filtering `['track.ts']` out of a set
		 * already shown to contain no match — a subset of a proof, which proves
		 * nothing further. Both remain true and are recorded here rather than
		 * asserted: a run is a different control with ARIA of its own, and
		 * `src/editor/list-fields.ts` draws rings whose two states are a fact
		 * about the *layout* an author is writing rather than about a character's
		 * level, outside the file set by construction and named so the next reader
		 * does not widen the scan to catch it.
		 */
		const prose = componentFiles().filter(({ source }) =>
			source.includes('aria-pressed'),
		);
		expect(prose.map(({ name }) => name)).toEqual(['track.ts']);
		expect(
			prose.filter(({ source }) => source.includes(QUOTED_PRESSED)),
		).toEqual([]);
	});

	/*
	 * A native checkbox, by the two spellings a component could reach it through.
	 *
	 * Narrower than the word, deliberately. Matching `'checkbox'` anywhere failed
	 * the build on any component that so much as quoted it — and one already
	 * nearly did: Track's `count` description says "a plain 1 makes this a
	 * checkbox", which escaped only for want of a pair of quotes. A guard whose
	 * false positive is a sentence explaining the guard is a guard somebody will
	 * delete.
	 *
	 * `components/` builds DOM with the standard API rather than Obsidian's
	 * helpers, so the routes are an assignment or an object literal (`type` set to
	 * it) and `setAttribute('type', 'checkbox')`. `Setting.addToggle` is not one:
	 * a component cannot import it.
	 */
	const NATIVE_CHECKBOX = /type\s*[=:]\s*'checkbox'|'type'\s*,\s*'checkbox'/;

	it('never draws a checkbox where the ring is the control', () => {
		// The other half of §4.2's ruling, and the half a class name cannot
		// carry: a native checkbox has none of the ring's hit target, its
		// coarse-pointer sizing or its press feedback, so reaching for one is the
		// drift rather than an alternative spelling of the same control. It is
		// also the half the `aria-pressed` check above cannot reach, since a
		// native checkbox carries `checked` and declares no ARIA at all.
		const checkboxes = componentFiles()
			.filter(({ source }) => NATIVE_CHECKBOX.test(source))
			.map(({ name }) => name);
		expect(checkboxes).toEqual([]);
	});

	it('catches a checkbox however it is spelled, so the scan above means something', () => {
		// The check above asserts an empty list, so a pattern that had stopped
		// matching anything would read exactly like a rule nothing violates. Same
		// shape as the two-things-about-one-name check: the rule applied to
		// something that breaks it.
		for (const spelling of [
			"input.type = 'checkbox';",
			"createElement('input', { type: 'checkbox' })",
			"el.setAttribute('type', 'checkbox');",
		]) {
			expect(NATIVE_CHECKBOX.test(spelling)).toBe(true);
		}
		// And the prose it must not fire on.
		expect(NATIVE_CHECKBOX.test('A plain 1 makes this a checkbox.')).toBe(false);
	});
});

/*
 * What a component says a sample of itself looks like
 * (`docs/features/preview-sample-values.md`).
 *
 * Registry-wide because every rule here is about the member rather than about
 * any one component's filler: that it reads, that it writes back byte for byte,
 * that it holds no link and enrols in no modifier, and that nothing but the
 * layout editor's canvas ever calls it. What a *particular* sample contains —
 * a Pool below its max, a Track part-marked, a Table's added rows — is that
 * component's own test file, on §10's rule.
 */
describe('a component that says what a sample of itself looks like', () => {
	/**
	 * Every config a registry-wide sweep can hand a component: the bare one the
	 * editor writes, and each palette entry's prefill on top of it.
	 *
	 * The palette entries are what stop this being a check of six empty bodies.
	 * A Card set with no entries and a Table with no columns correctly sample
	 * nothing, and their palette configs are the only configuration this file
	 * can reach without holding a sample config per component type — the one
	 * thing it exists not to do.
	 */
	function configsFor(type: string): ComponentConfig[] {
		const example = getComponent(type)?.example;
		return [
			bareConfig(type),
			...paletteEntries(type).map((entry) => ({
				...bareConfig(type),
				...entry.config,
			})),
			// The picker draws a declared example through `sample`, so it is one
			// more configuration the sweep holds to every rule below.
			...(example === undefined ? [] : [{ ...bareConfig(type), ...example }]),
		];
	}

	interface Sampled {
		type: string;
		/** Which configuration this is, for an assertion that names them. */
		where: string;
		config: ComponentConfig;
		body: string;
	}

	/** Every sample the registry can produce, with the config it came from. */
	function samples(): Sampled[] {
		const out: Sampled[] = [];
		for (const type of types) {
			const component = getComponent(type);
			if (component?.sample === undefined) continue;
			const entries = paletteEntries(type);
			configsFor(type).forEach((config, index) => {
				out.push({
					type,
					where:
						index === 0
							? `${type} bare`
							: index > entries.length
								? `${type} example`
								: `${type} ${entries[index - 1]?.name ?? ''}`,
					config,
					body: component.sample?.(config) ?? '',
				});
			});
		}
		return out;
	}

	/**
	 * The samples with something in them, which is what most rules below are
	 * about — the empty ones are named by the case directly below rather than
	 * silently dropped, so a sample that started returning nothing shows up as a
	 * failure there instead of quietly leaving every loop here.
	 */
	function filled(): Sampled[] {
		return samples().filter((entry) => entry.body !== '');
	}

	/**
	 * Every configuration this sweep reaches, named.
	 *
	 * **Named rather than counted**, on the row-source check's own argument one
	 * file over: a floor like "more than five" permits three of eleven going
	 * quietly empty, and the whole exposure of a sample is that an empty one is
	 * indistinguishable from a component that has nothing to say. Naming them
	 * means a palette entry added or a sample dropped is a line somebody edits,
	 * which is the decision being asked for.
	 */
	const SWEPT = [
		'card bare',
		'card Dropdown',
		'card Computed',
		'card-set bare',
		'card-set Currency',
		'card-set example',
		'passport bare',
		'passport Header',
		'pool bare',
		'record-set bare',
		'record-set Spellbook',
		'record-set Features',
		'rich-text bare',
		'roster bare',
		'roster example',
		'stat-block bare',
		'stat-block Forms',
		'stat-block example',
		'table bare',
		'table Inventory',
		'table Conditions',
		'table example',
		'track bare',
		'track Checkbox',
		'track example',
	];

	/**
	 * The three configurations that name nothing to fill, which is the honest
	 * answer rather than an invented key: a Card set with no entries, a Table with
	 * no rows and no open rows, and a Track with no count, levels or rows, the
	 * last of which is a configuration error the card reports in place.
	 *
	 * **A Passport was the fourth and is not any more**, which is the owner's
	 * reversal showing up here: its name used to be the note's *filename*, so a
	 * passport with no declared fields held nothing a note could store. The name is
	 * an entry in its fence now, so every configuration of it fills at least that.
	 *
	 * **A Roster with no stats is the fourth.** Like Card set's bare config, it
	 * has nothing to fill — a stat or a row, neither declared — and drawing a
	 * layout part-way through being built is Group's own reading rather than
	 * an error (SPEC §10).
	 */
	const EMPTY = ['card-set bare', 'roster bare', 'table bare', 'track bare'];

	it('sweeps every sampled configuration, and fills all but the ones that name nothing', () => {
		expect(samples().map((entry) => entry.where)).toEqual(SWEPT);
		expect(
			samples()
				.filter((entry) => entry.body === '')
				.map((entry) => entry.where),
		).toEqual(EMPTY);
	});

	it('fixes where a sample is declared, between naming a config and reading one', () => {
		// The member order is checked per component below; what it cannot say is
		// *where* this one belongs, since a component that declares it in the
		// wrong place is only caught if `MEMBER_ORDER` holds the right place.
		// `example` sits between the two: the configuration `sample` is asked
		// about, directly before the body it produces.
		expect(MEMBER_ORDER.indexOf('example')).toBe(
			MEMBER_ORDER.indexOf('configName') + 1,
		);
		expect(MEMBER_ORDER.indexOf('sample')).toBe(
			MEMBER_ORDER.indexOf('example') + 1,
		);
		expect(MEMBER_ORDER.indexOf('description')).toBe(
			MEMBER_ORDER.indexOf('type') + 1,
		);
		expect(MEMBER_ORDER.indexOf('read')).toBe(MEMBER_ORDER.indexOf('sample') + 1);
		expect(MEMBER_ORDER.indexOf('compare')).toBe(MEMBER_ORDER.indexOf('endGrants') + 1);
		// And the rule applied to something that breaks it, so an order check
		// that had stopped comparing anything does not read as a rule nothing
		// violates — the same shape as the two-things-about-one-name case above.
		const declared = ['type', 'storage', 'read', 'sample'];
		const known = declared.filter((name) => MEMBER_ORDER.includes(name));
		const expected = MEMBER_ORDER.filter((name) => declared.includes(name));
		expect(known).not.toEqual(expected);
	});

	it('declares every contract member the order names, and no other', () => {
		/*
		 * `MEMBER_ORDER` against the interface itself. The per-component checks
		 * below hold each component to the list; this holds the *list* to the
		 * contract, so a member added to `ComponentDefinition` and not to the
		 * order silently escapes both — it would fall outside the order check and
		 * outside "declares nothing outside the contract" at once.
		 *
		 * The floor first, because an equality between two derived lists is the
		 * shape most exposed to a vacuous pass: a regex that stopped matching
		 * would make both sides agree on nothing at all.
		 */
		const body = TYPES.slice(TYPES.indexOf('export interface ComponentDefinition<'));
		const members = [...body.slice(0, body.indexOf('\n}')).matchAll(/^\t(\w+)\??[(:<]/gm)]
			.map((match) => match[1] as string);
		expect(members.length).toBeGreaterThan(10);
		expect([...members].sort()).toEqual([...MEMBER_ORDER].sort());
	});

	it('reads back every sample it declares, under every config it is offered', () => {
		// The point of the member: a sample is a *body*, so it goes through the
		// component's own `read` and a sample that could not be stored in a note
		// fails here rather than drawing a state no character can be in.
		const seen = filled();
		// The floor, exact rather than approximate: the case above names every
		// configuration this sweep reaches and which of them fill nothing, so
		// there is no reason for this to accept a smaller number than that.
		expect(seen.map((entry) => entry.where)).toEqual(
			SWEPT.filter((where) => !EMPTY.includes(where)),
		);
		for (const { type, config, body } of seen) {
			const result = getComponent(type)?.read(body, config);
			expect(result?.ok, `${type} cannot read its own sample`).toBe(true);
			// A body with something in it that reads as nothing stored is a
			// sample that draws exactly the empty card it was meant to fill.
			if (result?.ok) expect(result.data, `${type} samples nothing`).not.toBeNull();
		}
	});

	it('writes every sample back byte for byte', () => {
		// Constraint 3 over one more body per component, and a round-trip
		// fixture the component did not choose its own config for.
		const seen = filled();
		expect(seen).toHaveLength(SWEPT.length - EMPTY.length);
		for (const { type, config, body } of seen) {
			const component = getComponent(type);
			const result = component?.read(body, config);
			if (!result?.ok || result.data === null) continue;
			expect(
				component?.write(result.data, body, config),
				`${type} does not write its own sample back unchanged`,
			).toBe(body);
		}
	});

	it('links a sample only to a note named as filler', () => {
		// The canvas renders a sample's prose and resolves its links against the
		// open layout file, so a link draws as the theme's unresolved link where
		// the vault holds no such note (`docs/features/canvas-renders-markdown.md`).
		// That is honest for filler and only for filler: a link naming a
		// plausible note would read as a fault in the author's layout, or as
		// somebody's real backstory. So every target says it is a sample, on
		// Rich text's rule that prose names itself as filler.
		const seen = filled();
		expect(seen).toHaveLength(SWEPT.length - EMPTY.length);
		const targets = seen.flatMap(({ where, body }) =>
			[...body.matchAll(/\[\[([^\]|#]+)/g)].map((match) => ({ where, target: match[1] ?? '' })),
		);
		// The floor: Rich text's sample holds one, so a sweep finding none has
		// stopped reading the bodies it was meant to.
		expect(targets.length).toBeGreaterThan(0);
		for (const { where, target } of targets) {
			expect(target, `${where} links a sample to a note not named as one`).toMatch(/^Sample\b/);
		}
	});

	it('builds a sheet from every sample, and enrols none of them in a modifier', () => {
		/*
		 * A modifier cell names one of the *layout's* definitions, and a layout
		 * the author is still building may declare none — so a sample naming one
		 * would put a definition problem on screen that the author did not cause.
		 *
		 * **What this case proves, exactly.** Every sample survives a real
		 * `buildSheet` — the path the canvas takes, read then build — and no
		 * component's `scopeModifiers` yields a push from its own sample. What it
		 * does *not* prove is the case with a cell to leave empty: reaching that
		 * needs a config with a modifier column in it, which is one component's
		 * data shape and the thing this file exists not to hold, so the enrolment
		 * check with teeth in it is `table.test.ts`'s. This is the standing sweep
		 * that no *other* component grows a push quietly, and it is worth what it
		 * is worth rather than more.
		 *
		 * It used to assert `modifiers.definitions` was empty as well. That was
		 * entailed by the fixture — the table is derived from the layout's own
		 * declared definitions and this layout declares none — so it could not
		 * fail, whatever any sample did.
		 */
		const prepared: ReadComponent[] = [];
		for (const { type, config, body } of filled()) {
			const component = getComponent(type);
			const result = component?.read(body, config);
			prepared.push({
				config: { ...config, id: `${type}_${prepared.length}` },
				component,
				data: result?.ok === true ? result.data : null,
				error: null,
			});
		}
		expect(prepared).toHaveLength(SWEPT.length - EMPTY.length);
		const layout: Layout = {
			name: 'Samples',
			components: prepared.map((entry) => entry.config),
		};
		// Built and then read from, so a sample that broke the build fails here
		// rather than in whichever later case happened to touch it first.
		expect(() => buildSheet(layout, prepared)).not.toThrow();
		for (const entry of prepared) {
			const source = entry.component?.scopeModifiers?.(entry.data, entry.config);
			const pushes = source?.(() => null) ?? [];
			expect(pushes, `${entry.config.type} enrols its sample`).toEqual([]);
		}
	});

	it('is called from the editor\'s sample reader and nowhere else', () => {
		/*
		 * A sample is filler, so a path that reached a character note with one in
		 * it would be writing invented data into a file somebody owns. The one
		 * caller is `editor/sample-read.ts`, which the layout editor's canvas and
		 * the component picker's preview both read through, and neither has a note
		 * at all.
		 *
		 * A source scan because there is no seam to assert this at: `read` takes a
		 * body from wherever its caller got one, and every other caller gets one
		 * from the vault.
		 *
		 * It is a scan of what *ships*, so `src/test/` is out of it — the walk
		 * says why. It caught `src/test/sample.ts` the moment that helper was
		 * extracted, which is the scan working rather than the scan being wrong.
		 */
		const CALL = /\.sample\??\.?\(/g;
		/** Everything the plugin ships, which is the whole of `src/`. */
		const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
		const found: string[] = [];
		/**
		 * Files read as well as files matched, because the assertion below is an
		 * absence over a folder and an absence is what an empty walk reports too
		 * (`isolation.test.ts`'s own `scan` says this and every caller of it
		 * asserts the count).
		 */
		let files = 0;
		const walk = (dir: string): void => {
			for (const entry of readdirSync(dir, { withFileTypes: true })) {
				const path = join(dir, entry.name);
				if (entry.isDirectory()) {
					// `src/test/` is scaffolding: `esbuild` bundles from
					// `src/main.ts` and nothing under here is reachable from it, so
					// a helper that hands a sample to a test is not a path a sample
					// could reach a note through. Skipped by name rather than by
					// the `.test.` suffix below, which these files do not carry.
					if (entry.name !== 'test') walk(path);
					continue;
				}
				if (!entry.name.endsWith('.ts') || entry.name.includes('.test.')) continue;
				files += 1;
				// Relative to `src/` rather than sliced at the first "src/" in an
				// absolute path: a clone under `~/src/` would slice at the wrong
				// one and go red for a reason nothing here names.
				if (CALL.test(readFileSync(path, 'utf8'))) found.push(relative(SRC, path));
				// `CALL` is global, so its `lastIndex` survives a `test` that
				// matched and the next file would start reading part-way in.
				CALL.lastIndex = 0;
			}
		};
		walk(SRC);
		// The floor is breadth, not depth: the assertion below is `toEqual` over a
		// list that an unwalked tree satisfies perfectly, and the realistic
		// failure is a walk that narrowed rather than one that found nothing —
		// this file moving one folder down would scan `components/` alone and go
		// on reporting green over the editor it exists to watch.
		expect(files).toBeGreaterThan(60);
		expect(found).toEqual([join('editor', 'sample-read.ts')]);
	});
});

describe.each(types)('component "%s"', (type) => {
	const component = getComponent(type);

	it('is retrievable from the registry', () => {
		expect(component).toBeDefined();
	});

	it('declares a type matching its registry key', () => {
		expect(component?.type).toBe(type);
	});

	it('declares a storage kind fixed by the contract', () => {
		expect(['fenced', 'markdown', 'none']).toContain(component?.storage);
	});

	it('holds nothing at all where it declares no storage', () => {
		// `none` is a container (SPEC §4.1): it holds other components rather
		// than a value. Checked rather than asserted in prose, because that is
		// the whole reason the kind exists — declaring `fenced` for a component
		// with no fence is a statement nothing verifies and a reader would
		// believe, and the sheet skips `getSection` and `read` on the strength
		// of this one.
		if (!component || !isContainer(component)) return;
		// `typeof` rather than the members themselves: reading a method off a
		// definition to assert on it is an unbound method, which the lint rules
		// reject — and every other member check in this file already asks the
		// same question this way.
		expect(typeof component.scopeValues).toBe('undefined');
		expect(typeof component.scopeRows).toBe('undefined');
		// A sample is a *section body*, and a container has no section: the
		// sheet skips `getSection` and `read` for one, so whatever it returned
		// would never be read by anything. `showsOneChild`'s own precedent — a
		// member with no reading is worse than none.
		expect(typeof component.sample).toBe('undefined');
		expect(typeof component.scopeModifiers).toBe('undefined');
		expect(typeof component.applyReset).toBe('undefined');
		expect(typeof component.resetColumns).toBe('undefined');
		expect(component.hasBuffer).toBeUndefined();
		// Containment is not addressing, so there is no name to compute either.
		expect(component.formulaFields).toEqual([]);
	});

	it('implements read, write, and render', () => {
		expect(typeof component?.read).toBe('function');
		expect(typeof component?.write).toBe('function');
		expect(typeof component?.render).toBe('function');
	});

	it('publishes scope values as a function, or not at all', () => {
		// An optional member: a component either publishes values to the rest
		// of the sheet's formulas or it does not, never something in between
		// that the view would have to guard against.
		expect(['function', 'undefined']).toContain(typeof component?.scopeValues);
	});

	it('publishes no name declaring both a display and a computed value', () => {
		// One name, one source. `display` names a formula field the layout
		// can be read for; `compute` is the component's own code and nothing
		// outside it can see through. An entry declaring both would leave the
		// name table picking one, which is a decision it has no business
		// making.
		//
		// The type refuses it outright, so what this catches is one that got
		// there through a cast — and only among the names this component
		// publishes with nothing configured. A component whose entries depend
		// on its config publishes none here and asserts the same rule over a
		// configured card in its own test file.
		expect(publishedEntries(type).filter(saysTwoThings)).toEqual([]);
	});

	it('declares modifiers as a function, or not at all', () => {
		// The same optional-member rule as scopeValues and scopeRows: a component
		// either declares changes against names that are not its own or it does
		// not, never something in between that the formula engine would have to
		// guard against.
		expect(['function', 'undefined']).toContain(typeof component?.scopeModifiers);
	});

	it('publishes rows as a function, or not at all', () => {
		// The same optional-member rule as scopeValues: a component either holds
		// rows an aggregate can walk or it does not, never something in between
		// that the formula engine would have to guard against.
		expect(['function', 'undefined']).toContain(typeof component?.scopeRows);
	});

	it('places its children unless it declares that it shows one', () => {
		// The predicate against the flag, once, so the complement is asserted
		// rather than trusted at four call sites. §1's policy tier is why the four
		// became one: a guard test over them could only say they still spell the
		// same thing.
		expect(placesChildren(component)).toBe(component?.showsOneChild !== true);
	});

	it('declares showing one child only where it can hold children at all', () => {
		// A flag with no reading is worse than no flag: it is `hasBuffer` on a
		// component with no buffer, and the editor would act on it. Only a
		// container has children to show one of.
		if (component?.showsOneChild === undefined) return;
		expect(typeof component.showsOneChild).toBe('boolean');
		expect(isContainer(component)).toBe(true);
	});

	it('applies resets as a function, or not at all', () => {
		expect(['function', 'undefined']).toContain(typeof component?.applyReset);
	});

	it('names the parts a reset may bind to as a function, or not at all', () => {
		expect(['function', 'undefined']).toContain(typeof component?.resetColumns);
	});

	it('applies a reset wherever it says one can name a part of it', () => {
		// The half of the pair that cannot be inferred: the editor draws the
		// picker from `resetColumns` and the trigger writes through
		// `applyReset`, so a component declaring only the first offers an author
		// a column to bind and then passes over the binding when the button is
		// pressed — a dead control with nothing to say so, which is exactly what
		// the `reset.*.to` rule below exists to prevent one step over.
		if (component?.resetColumns === undefined) return;
		expect(typeof component.applyReset).toBe('function');
	});

	it('clears a grant’s records wherever it declares a buffer a grant may raise, and nowhere else', () => {
		// `docs/features/granted-temporary-points.md`: the view clears an ended
		// grant's records through `endGrants`, so a component publishing a
		// buffer without it would keep spent records for ever, and one with it
		// and no buffer could never be asked. And a buffer is a buffer a reset
		// may clear, so it declares `hasBuffer` too. Read over the bare config,
		// the example, each palette entry and every boolean field on, so a buffer
		// behind a toggle is reached.
		if (component === undefined) return;
		const on: Record<string, boolean> = {};
		for (const field of component.configFields) if (field.kind === 'boolean') on[field.key] = true;
		const configs: ComponentConfig[] = [
			bareConfig(type),
			{ ...bareConfig(type), ...(component.example ?? {}) },
			{ ...bareConfig(type), ...on },
			...(component.palette ?? []).map((entry) => ({ ...bareConfig(type), ...entry.config })),
		];
		const declares = configs.some((config) =>
			bufferEntries(config.id, component.scopeValues?.(null, config) ?? {}).length > 0,
		);
		expect(typeof component.endGrants).toBe(declares ? 'function' : 'undefined');
		if (declares) expect(component.hasBuffer).toBe(true);
	});

	it('names the whole only where it names the parts', () => {
		// `docs/features/record-set-reset-field-targeting.md`, Part 2: the whole
		// is offered first in the **Acts on** picker, which is drawn from
		// `resetColumns`, so a component declaring only `resetWhole` offers it
		// nowhere and says it reads a missing part as the whole of nothing.
		if (component?.resetWhole === undefined) return;
		expect(typeof component.resetWhole).toBe('string');
		expect(component.resetWhole.trim()).not.toBe('');
		expect(typeof component.resetColumns).toBe('function');
	});

	it('works a part-naming reset amount out in that part\'s own scope', () => {
		/*
		 * `resolvesResetPerPart`: a component that checks a condition and names
		 * its parts works a part-naming binding's `to` out on each part, and the
		 * editor tells an author so. Held here rather than in each component,
		 * because the editor reads the predicate and not the behaviour, so a
		 * component declaring both halves and resolving `to` once would describe
		 * one thing in the pane and do another at the press.
		 *
		 * Over the component's `example`, or its first palette entry where it has
		 * none, since a bare config names no part; the case asserts it found one.
		 */
		if (!checksResetCondition(component) || component?.resetColumns === undefined) return;
		const config: ComponentConfig = {
			...bareConfig(type),
			...(component.example ?? component.palette?.[0]?.config ?? {}),
		};
		const part = component.resetColumns(config)[0];
		expect(part).toBeDefined();
		if (part === undefined) return;
		const binding: ResetBinding = {
			trigger: 'Rest',
			column: part.key,
			action: 'formula',
			to: part.key,
		};
		expect(resolvesResetPerPart(component, binding)).toBe(true);
		const body = component.sample?.(config) ?? '';
		const read = component.read(body, { ...config, reset: [binding] });
		const data = read.ok ? read.data : null;
		const scopes: Record<string, unknown>[] = [];
		component.applyReset?.(data, { ...config, reset: [binding] }, binding, {
			resolve: (field, scope) => {
				if (field === 'reset.to') scopes.push(scope);
				return 1;
			},
			explain: () => null,
		});
		expect(scopes.length).toBeGreaterThan(0);
		for (const scope of scopes) expect(Object.keys(scope)).toContain(part.key);
	});

	it('declares reset.to as a formula field when it resets', () => {
		// `reset` is shared config, so it is forbidden in configFields and
		// each stateful component has to remember this string for itself —
		// three copies of one truth by the time Pool, Track, and Toggle
		// exist. Forget it and `isDeclared` returns null for reset.to, the
		// resolver hands back nothing, and the reset silently does nothing
		// at all. Cheaper to fail here than to debug a dead button.
		if (component?.applyReset === undefined) return;
		expect(component.formulaFields).toContain('reset.*.to');
	});

	it('honours a reset condition wherever it declares one', () => {
		/*
		 * `docs/features/record-set-reset-scope.md`: the declaration is what the
		 * sheet reads to hand a component a binding carrying `where`, and what the
		 * editor reads to draw **Only where**. Declaring it without honouring it is
		 * the mis-scoped rest exactly — offered a condition, and resetting the
		 * whole thing anyway. Driven over the component's own example with a
		 * condition nothing can satisfy, through the real resolver, so it must
		 * write nothing and say it reached nothing.
		 */
		if (!checksResetCondition(component)) return;
		expect(typeof component?.applyReset).toBe('function');
		const binding: ResetBinding = { trigger: 'Rest', action: 'empty', where: 'false' };
		const config: ComponentConfig = {
			...bareConfig(type),
			...(component?.example ?? {}),
			reset: [binding],
		};
		const body = component?.sample?.(config) ?? '';
		const read = component?.read(body, config);
		expect(read?.ok).toBe(true);
		const data = read?.ok === true ? read.data : null;
		// Through the sheet's own plan, so the rewrite to `reset.0.where` and the
		// published names are the ones a press uses.
		const plan = planTrigger('Rest', [{ config, component, error: null, data }], NO_ENV);
		const result = plan.components[0]?.bindings[0]?.result;
		expect(result?.ok).toBe(true);
		if (!result?.ok) return;
		expect(result.reach?.reached).toBe(0);
		// Checked against something, or "reached nothing" says nothing.
		expect(result.reach?.of).toBeGreaterThan(0);
		expect(component?.write(result.data, body, config)).toBe(body);
	});

	it('publishes the modifier groups it lets a value join, and none it does not', () => {
		/*
		 * `docs/features/table-row-modifier-target.md` D4: a component declaring a
		 * `groups` field, or a list whose rows or entries name their own, puts
		 * those groups on what it publishes — `ScopeEntry.groups`, or an unnamed
		 * member — so a group change can reach it. Driven generically over the
		 * component's own example: every groups key the declarations name set to
		 * one group, and a `columns` field's first publishable column published,
		 * since a row's published value is what a group reaches.
		 */
		const fields = component?.configFields ?? [];
		const joins =
			fields.some((field) => field.kind === 'groups') ||
			fields.some((field) => field.memberGroups !== undefined);
		const base: Record<string, unknown> = { ...bareConfig(type), ...(component?.example ?? {}) };
		for (const field of fields) {
			if (field.kind === 'groups') base[field.key] = ['contract'];
			if (field.memberGroups !== undefined) {
				const list = Array.isArray(base[field.key]) ? (base[field.key] as object[]) : [];
				base[field.key] = list.map((entry) => ({ ...entry, groups: ['contract'] }));
			}
			if (field.kind === 'columns' && Array.isArray(base[field.key])) {
				const columns = base[field.key] as { type?: string; publish?: boolean }[];
				const at = columns.findIndex(
					(column) => column.type !== 'text' && column.type !== 'modifier' && column.type !== undefined,
				);
				base[field.key] = columns.map((column, index) =>
					index === at ? { ...column, publish: true } : column,
				);
			}
		}
		const config = base as unknown as ComponentConfig;
		const named = namedGroups(modifierTargetSource(config, component));
		if (joins) expect(named).toContain('contract');
		else expect(named).toEqual([]);
	});

	it('declares formulaFields and configFields', () => {
		expect(Array.isArray(component?.formulaFields)).toBe(true);
		expect(Array.isArray(component?.configFields)).toBe(true);
	});

	it('gives every config field a key, a label, a known kind, and a description', () => {
		// The description is not decoration: the layout editor renders it as
		// the only explanation of what the setting does to the note, and a
		// field without one is a field the author has to guess at.
		for (const field of component?.configFields ?? []) {
			expect(field.key).toBeTruthy();
			expect(field.label).toBeTruthy();
			expect(KINDS).toContain(field.kind);
			expect(field.description).toBeTruthy();
		}
	});

	it('declares a short label only on a list whose items the editor can give one, and never as a field', () => {
		/*
		 * `docs/features/published-name-labels.md`. The component's own `short`
		 * is shared and the editor's (**Short label**, under **Label**), so a
		 * field redeclaring it would draw a second input writing one key; the
		 * item's is drawn by the two list editors, on the detail line of an
		 * `'entries'`, `'rows'` or `'track-rows'` list, and declared anywhere else
		 * it draws nothing and says nothing.
		 */
		expect(EDITOR_OWNED_KEYS).toContain('short');
		for (const field of component?.configFields ?? []) {
			expect(field.key, `${type} redeclares the shared short label`).not.toBe('short');
			if (field.shortLabel === undefined) continue;
			expect(['entries', 'rows', 'track-rows'], `${field.key} cannot draw a short label`).toContain(field.kind);
		}
	});

	it('gives every two-column list field its own column names', () => {
		/*
		 * The editor's entries table serves three vocabularies — a Card set's
		 * key and full name, a Track row's key and name, a Card option's value
		 * and label — and holds none of them: a default there would be one
		 * caller's words compiled into a shared module, and choosing between two
		 * callers' words would be that module asking which caller it is
		 * (docs/PATTERNS.md §1). So the words live on the field, and a field of
		 * this kind without them draws no table at all. Same shape as the select
		 * rule below, and here for the same reason: the member is optional on
		 * `ConfigFieldSpec` because most kinds have no use for it, so what makes
		 * it required for these two is this check.
		 */
		for (const field of component?.configFields ?? []) {
			if (field.kind !== 'entries' && field.kind !== 'track-rows') continue;
			const columns = field.entryColumns;
			expect(columns, `${field.key} declares no columns`).toBeDefined();
			if (!columns) continue;
			for (const column of columns) {
				expect(column.key).toBeTruthy();
				// The heading is the column's only name: the header, the
				// placeholder, and the accessible name a screen reader hears.
				expect(column.heading).toBeTruthy();
			}
			// Two columns writing one property is one column with two inputs,
			// and the second would silently win every commit.
			expect(columns[0].key).not.toBe(columns[1].key);
		}
	});

	it('offers a per-entry checkbox only on an entries field', () => {
		/*
		 * The same shape as the `columnOptions`-must-be-`'columns'` check above:
		 * a config-shape rule the registry can hold every component to, so a
		 * future field cannot declare a checkbox its own list editor has no
		 * column for. `renderEntriesEditor` draws `entryFlag` on an 'entries'
		 * field only; a 'rows' field's equivalent is `rowFlag`, which this test
		 * has no opinion about.
		 */
		for (const field of component?.configFields ?? []) {
			if (field.entryFlag === undefined) continue;
			expect(field.kind, `${field.key} offers a checkbox its list has no column for`).toBe(
				'entries',
			);
		}
	});

	it('addresses a stored entry only from a field whose commit is a key', () => {
		/*
		 * `entryFlag`'s check one test up, read for the member that carries the
		 * rename migration (`docs/features/component-rename-migration.md`).
		 * Only four kinds commit a name a note is keyed by: a `'text'` field's
		 * own value (Card's `key`, Passport's `nameKey`), an `'entries'` or
		 * `'track-rows'` field's primary column, and a `'columns'` field's key
		 * column. Declared on a `'number'`, `'formula'`, `'select'`, `'rows'`
		 * or `'text-list'` field it compiles, renders and migrates nothing —
		 * no commit site reads it there — so the field would silently promise
		 * a migration that never runs.
		 *
		 * The list kinds are also held to declaring their columns, because the
		 * migration reads the *primary* one: an `'entries'` field addressing an
		 * entry with no `entryColumns` has no key for a rename to come from.
		 */
		for (const field of component?.configFields ?? []) {
			const address = field.addressesEntry;
			if (address === undefined) continue;
			expect(
				['text', 'entries', 'track-rows', 'columns'],
				`${field.key} addresses a stored entry from a ${field.kind} field`,
			).toContain(field.kind);
			expect(
				['section', 'record'],
				`${field.key} names an unknown fence shape`,
			).toContain(address.fence);
			if (field.kind === 'entries' || field.kind === 'track-rows') {
				expect(
					field.entryColumns,
					`${field.key} addresses an entry with no key column`,
				).toBeDefined();
			}
			// A fallback key is what a blank field is worth, so a blank one is
			// not a fallback: it would migrate from or to no name at all.
			if (address.whenBlank !== undefined) {
				expect(
					address.whenBlank.trim(),
					`${field.key} falls back to a blank key`,
				).not.toBe('');
				expect(
					field.kind,
					`${field.key} falls back to a key on a list field, whose blank primary column is refused rather than defaulted`,
				).toBe('text');
			}
		}
	});

	it('names only real column types in a columns field\'s offered list', () => {
		/*
		 * `ColumnOptionsSpec.types` is `readonly string[]` rather than the column
		 * type union, because `types.ts` is the contract every component imports
		 * and `column-types.ts` imports it back — so this is the check that a type
		 * would have bought. A typo there does not fail to compile; it silently
		 * drops a type from the select and, where it drops the *first* one, changes
		 * what a new column is created as.
		 */
		for (const field of component?.configFields ?? []) {
			const offered = field.columnOptions;
			if (offered === undefined) continue;
			expect(field.kind, `${field.key} offers columns it does not hold`).toBe(
				'columns',
			);
			// A list that filtered down to nothing falls back to every type, which
			// is exactly the state this member exists to avoid.
			expect(offered.types.length).toBeGreaterThan(0);
			for (const id of offered.types) {
				expect(COLUMN_TYPES, `${field.key} offers "${id}"`).toContain(id);
			}
			expect(new Set(offered.types).size).toBe(offered.types.length);
		}
	});

	it('declares a condition on its entries a formula wherever its columns field offers one', () => {
		/*
		 * `columnOptions.visibleWhen` is the editor half of a condition on an entry
		 * (`docs/features/conditional-field-visibility.md`); the pattern in
		 * `formulaFields` is the half that makes a paste rewrite an id it reads and
		 * lets the resolver reach it at all. Offering the input without the
		 * pattern is a condition that never evaluates, which fails *open* and so
		 * shows every entry with a problem line nobody could fix. The drawing half —
		 * that such a component hides what its condition names, and that every
		 * other columns list reports one — is driven in `list-fields.test.ts`,
		 * since this file has no DOM.
		 */
		for (const field of component?.configFields ?? []) {
			if (field.kind !== 'columns' || field.columnOptions?.visibleWhen !== true) continue;
			expect(component?.formulaFields, `${field.key} offers a condition`).toContain(
				`${field.key}.*.visibleWhen`,
			);
		}
	});

	it('offers a number wherever a columns field offers a per-holder maximum', () => {
		// A per-holder maximum bounds one number, so a list that cannot hold a
		// number is a control with nothing to attach to. Same class of check as
		// the `types`-against-`COLUMN_TYPES` case above: the member is a flag on
		// a spec the compiler cannot relate to the list beside it. The registry
		// case below drives the predicate over the shape it forbids, because
		// this one reads the same on a registry that declares none.
		expect(holderMaxWithoutNumber(component?.configFields ?? [])).toEqual([]);
	});

	it('picks from a compendium with a kind, a template and a list to fill, or not at all', () => {
		// The three are one feature (`docs/features/compendium.md`): a kind with no
		// field to fill picks blank records, and a field that says what fills it
		// where nothing is picked is never filled. A switch is a toggle, so a list
		// that may hold one has to offer that type.
		const fields = component?.configFields ?? [];
		const kinds = fields.filter((field) => field.kind === 'compendium-kind');
		const templates = fields.filter((field) => field.kind === 'template');
		const lists = fields.filter((field) => field.columnOptions?.compendium === true);
		expect(kinds.length).toBeLessThanOrEqual(1);
		expect([templates.length, lists.length]).toEqual([kinds.length, kinds.length]);
		for (const { key, columnOptions } of lists) {
			expect(columnOptions?.types, `${key} offers a switch`).toContain('toggle');
		}
	});

	it('gives every select field a non-empty options list', () => {
		for (const field of component?.configFields ?? []) {
			if (field.kind === 'select') {
				expect(field.options ?? []).not.toHaveLength(0);
			}
		}
	});

	it('labels every option of a select field or none, and only options it offers', () => {
		// A label keyed by a word the menu does not hold is a label nothing
		// draws, and a typo in a key would leave the menu showing the stored word
		// with nothing to say so (`types.ts`, `optionLabels`).
		for (const field of component?.configFields ?? []) {
			const labelled = Object.keys(field.optionLabels ?? {});
			if (labelled.length === 0) continue;
			expect(field.kind, field.key).toBe('select');
			for (const option of labelled) expect(field.options ?? [], `${field.key}: ${option}`).toContain(option);
			// All or none: an option added later without a label would show its
			// stored word beside the labelled ones, lowercase among capitals.
			for (const option of field.options ?? []) expect(labelled, `${field.key}: ${option} has no label`).toContain(option);
		}
	});

	it('declares its members in the order §3 fixes', () => {
		const declared = Object.keys(component ?? {});
		// Only the ones this component has, in the order it has them. A
		// component omitting scopeValues or applyReset is not a finding; one
		// declaring render before read is.
		const known = declared.filter((name) => MEMBER_ORDER.includes(name));
		const expected = MEMBER_ORDER.filter((name) => declared.includes(name));
		expect(known).toEqual(expected);
	});

	it('declares nothing outside the contract', () => {
		// Otherwise the order check above silently stops covering a member,
		// and the registry grows a field nothing else knows to look for.
		const declared = Object.keys(component ?? {});
		expect(declared.filter((name) => !MEMBER_ORDER.includes(name))).toEqual(
			[],
		);
	});

	it('names a configuration as a string, or not at all', () => {
		// A component that only ever is what its type says leaves it off, and
		// the editor shows the type — which is what every component did before
		// this existed. An empty string is the failure worth catching: it would
		// blank the line rather than falling back to the type.
		if (component?.configName === undefined) return;
		expect(typeof component.configName).toBe('function');
		for (const entry of component.palette ?? []) {
			const named = component.configName(entry.config as never);
			expect(named === null || (typeof named === 'string' && named !== '')).toBe(
				true,
			);
		}
	});

	it('offers palette entries as a list, or not at all', () => {
		// An optional member under §4.1's rule, so a component with nothing worth
		// prefilling leaves it off and appears as its bare type — never as
		// something in between the editor would have to guard against.
		if (component?.palette === undefined) return;
		expect(Array.isArray(component.palette)).toBe(true);
		expect(component.palette.length).toBeGreaterThan(0);
	});

	it('gives every palette entry a name, a description, and some config', () => {
		for (const entry of component?.palette ?? []) {
			expect(entry.name).toBeTruthy();
			// The description is not decoration here either: the menu line is
			// one or two words, and this is the only thing that says what the
			// prefill is for (docs/UI.md, SPEC §13).
			expect(entry.description).toBeTruthy();
			// An entry prefilling nothing is the bare type, which the palette
			// already offers.
			expect(Object.keys(entry.config).length).toBeGreaterThan(0);
		}
	});

	it('prefills no config key the layout editor owns', () => {
		// The type excludes them, so what this catches is one that got there
		// through a cast — and the two worth naming are why it is worth catching:
		// a `reset` prefill would name a trigger the layout may not declare, and
		// a `children` prefill would make an entry that produces several
		// components, which SPEC §13 rules out.
		for (const entry of component?.palette ?? []) {
			for (const key of Object.keys(entry.config)) {
				expect(EDITOR_OWNED_KEYS).not.toContain(key);
			}
		}
	});

	it('declares every prefilled key as a config field it also renders', () => {
		// Otherwise an entry hands the author configuration with no form to edit
		// it in, which is the palette quietly becoming a second way to configure
		// a component.
		const declared = (component?.configFields ?? []).map((field) => field.key);
		for (const entry of component?.palette ?? []) {
			for (const key of Object.keys(entry.config)) {
				expect(declared).toContain(key);
			}
		}
	});

	it('prefills its keys in the order the form shows them', () => {
		/*
		 * An entry reads as the form with some of it filled in, which is the same
		 * reason PATTERNS §3 puts `palette` after `configFields` — here are the
		 * settings, and here is one of them filled in for a job. An entry whose
		 * keys run in some other order still works and still reads perfectly well
		 * on its own, which is exactly why it is checked rather than reviewed:
		 * `MEMBER_ORDER` above is the same rule one level up.
		 *
		 * Positions rather than a spelled-out list, so this says the rule once
		 * instead of once per entry. The check above has already established that
		 * every key is a declared field, so none of these is -1.
		 */
		const declared = (component?.configFields ?? []).map((field) => field.key);
		for (const entry of component?.palette ?? []) {
			const order = Object.keys(entry.config).map((key) => declared.indexOf(key));
			expect(order, `${entry.name} prefills out of form order`).toEqual(
				[...order].sort((a, b) => a - b),
			);
		}
	});

	it('prefills no value a field already defaults to', () => {
		/*
		 * A layout stores what an entry wrote, and a layout is hand-edited and
		 * shared — so an entry that spells out a default writes that noise into
		 * every layout anyone builds from it, and writes a key the editor itself
		 * would have left out. This is what lets Currency be horizontal by saying
		 * nothing and Features hold text columns by declaring no type.
		 *
		 * The two kinds that *have* a knowable default are the two the editor
		 * omits on, and `ConfigFieldSpec` says so on the members themselves:
		 * `default` for a boolean, the first option for a select. The rest have
		 * no default to compare against — a prefilled `count` or `rowHeader` is
		 * the entry's whole content.
		 */
		const fields = component?.configFields ?? [];
		for (const entry of component?.palette ?? []) {
			for (const [key, value] of Object.entries(entry.config)) {
				const field = fields.find((candidate) => candidate.key === key);
				const fallback =
					field?.kind === 'boolean'
						? field.default
						: field?.kind === 'select'
							? field.options?.[0]
							: undefined;
				if (fallback === undefined) continue;
				expect(value, `${entry.name} prefills ${key} at its default`).not.toBe(
					fallback,
				);
			}
		}
	});

	it('declares no duplicate config field keys', () => {
		// Not the compiler's at all: a key is checked against the config it
		// names, and an array may still name one of them twice.
		const keys = (component?.configFields ?? []).map((f) => f.key);
		expect(new Set(keys).size).toBe(keys.length);
	});

	it('does not redeclare a config key the layout editor owns', () => {
		/*
		 * Half of this is the compiler's now, and the half it is not is why the
		 * sweep stays. `ConfigFieldOf<TConfig>` instantiates `ConfigFieldSpec`'s
		 * `TKey` over `DeclarableKey<TConfig>`, which `Exclude`s these six — but
		 * `DeclarableKey` widens to `string` on its erased branch, so the type
		 * asks nothing at all of a component annotated `ComponentDefinition`
		 * with no arguments, which is exactly the type `register` accepts in
		 * `components/index.ts`. Measured: that annotation, and `ConfigFieldSpec`
		 * passed as `ComponentDefinition`'s third argument, both compile with
		 * `key: 'label'` — and both switch off the `visibleWhen.key` check too,
		 * which is why that one has a registry twin as well.
		 *
		 * So the compile-time half is conditional on a file-shape convention —
		 * PATTERNS §3.7's `ComponentDefinition<XConfig, XData>`, prose with no
		 * check behind it — and this is not: it runs off the live registry,
		 * however a component was annotated. Same reading as the palette's twin
		 * below, which is held by `Omit<TConfig, EditorOwnedKey>` and kept.
		 */
		for (const field of component?.configFields ?? []) {
			expect(EDITOR_OWNED_KEYS).not.toContain(field.key);
		}
	});

	it('exposes every formula field as a config field the editor renders', () => {
		// Otherwise the field accepts an expression the editor cannot edit.
		// A formula field may be a dotted path into a list field, where each
		// expression is edited inside that list's own editor rather than as a
		// setting of its own; there, the path's first segment has to be the
		// list field, which is what the editor renders.
		// Unless the path is rooted at a key the editor already owns. `reset.to`
		// is an expression on shared config, rendered beside label and position
		// by the editor itself — and the check above forbids the component from
		// declaring `reset`, so requiring it here would make the two rules
		// unsatisfiable together for every stateful component.
		const fields = component?.configFields ?? [];
		const editable = fields.filter((f) => f.kind === 'formula').map((f) => f.key);
		const declared = fields.map((f) => f.key);
		for (const field of component?.formulaFields ?? []) {
			if (field.includes('.')) {
				const root = field.split('.')[0] as string;
				if (EDITOR_OWNED_KEYS.some((key) => key === root)) continue;
				expect(declared).toContain(root);
			} else {
				expect(editable).toContain(field);
			}
		}
	});

	it('uses "*" only as a whole path segment in a formula field', () => {
		// A partial wildcard would look like it matched and never would.
		for (const field of component?.formulaFields ?? []) {
			for (const segment of field.split('.')) {
				if (segment.includes('*')) expect(segment).toBe('*');
			}
		}
	});
});

describe('which components read a binding naming no part as the whole', () => {
	it('is some of those naming parts and not all of them', () => {
		// Both halves, so the rule under each component cannot pass vacuously and
		// the editor's **Nothing yet** still has a component to draw it for.
		const naming = types
			.map((type) => getComponent(type))
			.filter((component) => component?.resetColumns !== undefined);
		expect(naming.some((component) => component?.resetWhole !== undefined)).toBe(true);
		expect(naming.some((component) => component?.resetWhole === undefined)).toBe(true);
	});
});

describe('two bindings claiming one part', () => {
	const whole = { resetWhole: 'Every field' };
	const PAIRS: [ResetBinding, ResetBinding][] = [
		[{ trigger: 'Short rest', column: 'Uses' }, { trigger: 'Short rest', column: 'Uses' }],
		[{ trigger: 'Short rest' }, { trigger: 'Short rest' }],
		[{ trigger: 'Short rest', column: 'Uses' }, { trigger: 'Short rest', column: 'Used' }],
		[{ trigger: 'Short rest', column: 'Uses' }, { trigger: 'Long rest', column: 'Uses' }],
		[{ trigger: 'Short rest' }, { trigger: 'Short rest', column: 'Uses' }],
		[{ trigger: 'Short rest', column: 'Uses', where: 'Recharges == 1' }, { trigger: 'Short rest', where: 'Recharges == 4' }],
	];

	it("is the parser's key wherever the key can see the pair", () => {
		const [same, none, different, otherTrigger, wholeAndPart] = PAIRS.map(([a, b]) =>
			claimsSamePart(undefined, a, b),
		);
		expect([same, none, different, otherTrigger, wholeAndPart]).toEqual([
			true,
			true,
			false,
			false,
			false,
		]);
	});

	it('adds the whole beside a part, whatever the conditions, only where the component reads one', () => {
		const [, , different, otherTrigger, wholeAndPart, conditioned] = PAIRS.map(
			([a, b]) => claimsSamePart(whole, a, b),
		);
		expect(wholeAndPart).toBe(true);
		expect(conditioned).toBe(true);
		expect(different).toBe(false);
		expect(otherTrigger).toBe(false);
		// A Table reads a missing part as a mistake, not as the whole of it.
		const [a, b] = PAIRS[4] ?? [];
		if (a === undefined || b === undefined) throw new Error('expected a pair');
		expect(claimsSamePart(getComponent('table'), a, b)).toBe(false);
		expect(claimsSamePart(getComponent('record-set'), a, b)).toBe(true);
	});
});

describe('which components can check a reset condition', () => {
	it('is some of the stateful ones and not all of them', () => {
		// Both halves, so the case under each component cannot pass vacuously and
		// the sheet's refusal for the rest has somebody to refuse.
		const stateful = types
			.map((type) => getComponent(type))
			.filter((component) => component?.applyReset !== undefined);
		expect(stateful.some((component) => checksResetCondition(component))).toBe(true);
		expect(stateful.some((component) => !checksResetCondition(component))).toBe(true);
	});
});
