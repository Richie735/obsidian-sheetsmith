/*
 * What a sheet draws while it compares with a snapshot: today's layout draws,
 * and the snapshot's frozen layout computes (`docs/features/snapshot-compare.md`
 * § What the sheet draws).
 *
 * **One pure function over two notes and two layouts**, writing nothing. It
 * matches components by `id` alone — the stable identity, never a label or a
 * position (SPEC §3) — and answers, for every component today's layout walks,
 * what is drawn in its place and what is marked on it:
 *
 * - **matched**, the same id with the same type in the frozen layout: drawn with
 *   the frozen config at today's position and under today's label, since the
 *   frozen config is what stands for what was there — a component works its
 *   derived numbers out from the formula text in the config it is handed, so
 *   drawn with today's it would show today's formula over old values, a number
 *   the sheet never showed. Where the component declares `compare`, the config
 *   is the one that returns, with today's parts added since merged in, empty.
 *   Its data is the snapshot's section, read under the frozen label.
 * - **added since**, a leaf id the frozen layout does not have, or has as
 *   another type: a placeholder in its place (`grid-cells.ts`). **A container
 *   is never added since**: it stores nothing, so it draws today's children
 *   wherever today's layout puts them, matched or added.
 *
 * **It rebuilds today's tree rather than only walking it.** `renderGrid` finds a
 * container's children by config identity, through `config.children`, so a
 * substituted config that is not the very object in its parent's list is never
 * drawn. Every container is copied with its children replaced, and today's
 * parsed layout is never touched.
 *
 * The strip under the banner is the plan's too: what has nowhere to draw
 * (removed components, a component whose settings changed in a way it cannot
 * draw) and what a number cannot say for itself (a formula changed since).
 *
 * In `view/` beside the other passes over a drawn sheet, importing nothing from
 * `obsidian` and naming no component: what a part is, and how two readings of
 * one component differ, are the component's `compare`.
 */

import { getComponent } from '../components';
import { formulaTexts } from '../formula/resolve';
import { CharacterNote, getSection } from '../parse/character';
import { Layout, parseLayout } from '../parse/layout';
import { readSnapshot, readSnapshotFields, SnapshotFields, snapshotNote } from '../parse/snapshot';
import { CompareMark, ComponentConfig, ComponentDefinition, isContainer } from '../types';
import { GridComponent, walkLayout } from './grid-cells';
import { readComponents } from './read-components';

/** A snapshot read for comparing, or why it cannot be compared. */
export type ComparableSnapshot =
	| { ok: true; frozen: Layout; then: CharacterNote; fields: Partial<SnapshotFields> }
	| { ok: false; error: string };

/**
 * Read a snapshot file for a compare: its body and its frozen layout, parsed,
 * or the sentence the snapshots window says under its row where either will
 * not read (`docs/features/snapshot-compare.md` § Entering compare).
 */
export function readComparable(text: string): ComparableSnapshot {
	const read = readSnapshot(text);
	if (!read.ok) return { ok: false, error: 'This snapshot holds no copy of its layout, so it cannot be compared.' };
	let frozen: Layout;
	try {
		frozen = parseLayout(read.parts.layoutText);
	} catch {
		return {
			ok: false,
			error: "This snapshot's copy of its layout does not parse, so it cannot be compared. Open it to read its sections.",
		};
	}
	return {
		ok: true,
		frozen,
		then: snapshotNote(read.parts, frozen.name),
		fields: readSnapshotFields(read.parts.frontmatter),
	};
}

/** What a compare is planned from: the two layouts and the two notes. */
export interface CompareInput {
	/** Today's layout, which draws. */
	today: Layout;
	/** The snapshot's frozen copy of its layout, which computes. */
	frozen: Layout;
	/** The character's note as it is now. */
	now: CharacterNote;
	/** The snapshot's body, as `snapshotNote` reads it. */
	then: CharacterNote;
}

/** What one placement of today's layout draws and marks while comparing. */
export interface ComparedComponent {
	/** The component's id, which is how both layouts name it. */
	id: string;
	/** Today's label, which is what the sheet calls it. */
	label: string;
	marks: CompareMark[];
}

/** What a sheet draws while comparing. */
export interface ComparePlan {
	/** Today's component tree, rebuilt with the configs to draw. */
	components: ComponentConfig[];
	/** One entry per config in `components`' walk, by identity, for `renderGrid`. */
	drawn: GridComponent[];
	/** Every compared leaf in today's reading order, with its marks. */
	compared: ComparedComponent[];
	/** The **Layout changed since** strip's lines, in order. */
	strip: string[];
}

/** The keys every component shares and the plugin owns (SPEC §4.1), set aside by "settings changed". */
const SHARED_KEYS: ReadonlySet<string> = new Set(['id', 'type', 'label', 'short', 'position', 'children', 'reset']);

/**
 * Plan a compare: the tree to draw, the entry each config draws with, every
 * compared component's marks and the strip's lines.
 *
 * `placeholder` is the line an added component's placeholder says.
 */
export function planCompare(input: CompareInput, placeholder: string): ComparePlan {
	const { today, frozen, now, then } = input;
	const frozenWalk = walkLayout(frozen.components);
	const thenRead = new Map(readComponents(then, frozenWalk).map((entry) => [entry.config.id, entry]));
	const nowRead = new Map(readComponents(now, walkLayout(today.components)).map((entry) => [entry.config.id, entry]));

	/** What each rebuilt config draws with, keyed by the rebuilt config itself. */
	const entries = new Map<ComponentConfig, GridComponent>();
	/** Marks and today's label per compared leaf id. */
	const marksOf = new Map<string, CompareMark[]>();
	/** Per-component strip lines, by id, put in reading order once the tree is walked. */
	const notes = new Map<string, string[]>();
	const note = (id: string, line: string): void => {
		notes.set(id, [...(notes.get(id) ?? []), line]);
	};

	const rebuild = (config: ComponentConfig): ComponentConfig => {
		const component = getComponent(config.type);
		const nowEntry = nowRead.get(config.id);
		if (isContainer(component)) {
			const copy: ComponentConfig = {
				...config,
				...(config.children === undefined ? {} : { children: config.children.map(rebuild) }),
			};
			entries.set(copy, { config: copy, component, data: null, error: null });
			return copy;
		}
		const thenEntry = thenRead.get(config.id);
		if (thenEntry === undefined || thenEntry.config.type !== config.type || component === undefined) {
			// Added since: today's config, so the placeholder is today's size.
			entries.set(config, { config, component, data: null, error: null, placeholder });
			return config;
		}
		const base: ComponentConfig = { ...thenEntry.config, position: config.position, label: config.label };
		const changedFormula =
			JSON.stringify(formulaTexts(component, thenEntry.config)) !== JSON.stringify(formulaTexts(component, config));
		if (changedFormula) note(config.id, `${config.label}: formula changed`);

		if (thenEntry.error !== null) {
			// Its own error in its own cell, exactly as the snapshot view draws it,
			// and not compared.
			entries.set(base, { config: base, component, data: null, error: thenEntry.error });
			return base;
		}
		if (nowEntry === undefined || nowEntry.error !== null) {
			entries.set(base, { config: base, component, data: thenEntry.data, error: null });
			marksOf.set(config.id, []);
			note(config.id, `${config.label}: cannot be compared now`);
			return base;
		}
		if (component.compare !== undefined) {
			const compared = component.compare(thenEntry.data, nowEntry.data, base, config);
			const drawn = compared.drawConfig;
			entries.set(drawn, { config: drawn, component, data: compared.draw, error: null });
			marksOf.set(config.id, compared.marks);
			return drawn;
		}
		// No `compare`: the whole placement, by its section's text, and the
		// frozen config drawn as it stands, so a setting changed since is named.
		if (settingsChanged(component, thenEntry.config, config)) {
			note(config.id, `${config.label}: settings changed, shown as they were`);
		}
		entries.set(base, { config: base, component, data: thenEntry.data, error: null });
		const was = getSection(then, thenEntry.config.label)?.body;
		const is = getSection(now, config.label)?.body;
		marksOf.set(config.id, sameSection(was, is) ? [] : [{ part: null, kind: 'changed', now: null }]);
		return base;
	};

	const components = today.components.map(rebuild);
	const walk = walkLayout(components);
	const drawn: GridComponent[] = [];
	const compared: ComparedComponent[] = [];
	const strip: string[] = [];
	for (const { config } of walk) {
		const entry = entries.get(config);
		if (entry !== undefined) drawn.push(entry);
		const marks = marksOf.get(config.id);
		if (marks !== undefined) compared.push({ id: config.id, label: config.label, marks });
		strip.push(...(notes.get(config.id) ?? []));
	}

	// Removed since: a frozen leaf whose id today's layout lacks, or has as
	// another type, in the frozen layout's order and under its frozen label.
	const todayTypes = new Map(walkLayout(today.components).map(({ config }) => [config.id, config.type]));
	for (const { config } of frozenWalk) {
		if (isContainer(getComponent(config.type))) continue;
		if (todayTypes.get(config.id) !== config.type) strip.push(`${config.label}: removed`);
	}
	if (JSON.stringify(frozen.functions ?? []) !== JSON.stringify(today.functions ?? [])) {
		strip.push('Functions changed');
	}
	if (canonical(frozen.modifiers ?? []) !== canonical(today.modifiers ?? [])) {
		strip.push('Modifier definitions changed');
	}
	return { components, drawn, compared, strip };
}

/**
 * Whether two section bodies differ, after `\r\n` is read as `\n` and trailing
 * whitespace is stripped from each line and from the end. No section on either
 * side is unchanged; a section on one side only is changed
 * (`docs/features/snapshot-compare.md` § Data and file model).
 */
export function sameSection(was: string | undefined, is: string | undefined): boolean {
	if (was === undefined || is === undefined) return was === is;
	return normalised(was) === normalised(is);
}

function normalised(body: string): string {
	return body
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((line) => line.replace(/\s+$/, ''))
		.join('\n')
		.replace(/\s+$/, '');
}

/**
 * Whether a component without `compare` changed a setting it cannot draw
 * (`docs/features/snapshot-compare.md` § The **Layout changed since** strip).
 *
 * **Generic, with no new member**: the shared keys the plugin owns are set
 * aside, and so is every formula field, read through the component's own
 * `formulaFields` (already reported as *formula changed*). What is left is
 * compared as plain JSON values, key order ignored. It reads no component's
 * config key by name, and cannot tell a row added from an option flipped,
 * which is why the line it gives says only *settings changed*.
 */
export function settingsChanged(
	component: Pick<ComponentDefinition, 'formulaFields'>,
	frozen: ComponentConfig,
	today: ComponentConfig,
): boolean {
	return canonical(settingsOf(component, frozen)) !== canonical(settingsOf(component, today));
}

/** A config with the shared keys and every formula field taken off. */
function settingsOf(component: Pick<ComponentDefinition, 'formulaFields'>, config: ComponentConfig): unknown {
	const copy = JSON.parse(JSON.stringify(config)) as Record<string, unknown>;
	for (const key of SHARED_KEYS) delete copy[key];
	for (const path of component.formulaFields) removePath(copy, path.split('.'));
	return copy;
}

/** Delete what a formula-field path names, `*` standing for any one segment. */
function removePath(into: unknown, segments: readonly string[]): void {
	if (into === null || typeof into !== 'object' || segments.length === 0) return;
	const [head, ...rest] = segments;
	if (head === undefined) return;
	const holder = into as Record<string, unknown>;
	const keys = head === '*' ? Object.keys(holder) : [head];
	for (const key of keys) {
		if (rest.length === 0) delete holder[key];
		else removePath(holder[key], rest);
	}
}

/** JSON with every object's keys sorted, so key order never reads as a difference. */
function canonical(value: unknown): string {
	return JSON.stringify(value, (_key, held: unknown) =>
		held !== null && typeof held === 'object' && !Array.isArray(held)
			? Object.fromEntries(Object.entries(held as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
			: held,
	);
}
