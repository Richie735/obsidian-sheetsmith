/*
 * A copy of the sheet to try a record on, drawn where nobody sees it
 * (`docs/features/compendium.md`, **Q7**).
 *
 * **Drawn, and not only worked out**, because whether a value resolves can turn
 * on which one is asked for first (SPEC §5): a modifier total read by another
 * modifier is refused in one order and found in the next. The order a sheet asks
 * in is the order it draws in, so the one way to know what a draw would show is
 * to draw it, through `drawSheetGrid` like every other sheet. Working the names
 * out in an order of its own both wrote modifiers that broke the sheet and
 * refused ones that did not.
 *
 * **The draw answers and does nothing else.** A page of the picker draws a
 * hundred of these over a layout and a note somebody else may have written, so
 * one asks the vault for nothing, renders no markdown and reports nothing back:
 * `HOST_MEMBERS` says what each of the host's own members comes to. What a
 * module keeps waiting for its component's next draw stays waiting, which is
 * `RenderContext.unseen`.
 */

import { formulaContext } from '../formula/resolve';
import { SheetReaders, SheetTrial } from '../types';
import { FOCUS_KEY_ATTRIBUTE } from '../ui/focus-key';
import { COMPONENT_ATTRIBUTE } from './placement-decorations';
import { computeSheet, DrawnSheet, drawSheetGrid, HostContext, PreparedComponent, SheetDrawOptions } from './sheet-draw';

/** What a live sheet's draw is given, as far as a trial needs it. */
export type TrialOptions = Pick<SheetDrawOptions, 'note' | 'layout' | 'posture' | 'context'>;

/**
 * What a trial makes of everything a host may add to a component's context.
 *
 * - `kept`: how the reader has the sheet, which decides what is drawn and in
 *   what order, so what is asked first.
 * - `still`: called to no effect. Given at all because a component draws a
 *   control, or a sort, only where its callback is there.
 * - `absent`: reaches the app, or belongs to one live draw. A component draws
 *   without each of these by contract, and an absent `resource` is what keeps a
 *   picture from loading, which a detached one does as readily.
 *
 * Whole by type, so a member added to the context is decided on here.
 */
const HOST_MEMBERS: Readonly<Record<keyof ReturnType<HostContext>, 'kept' | 'still' | 'absent'>> = {
	activeTab: 'kept',
	openRecords: 'kept',
	collapsedGroups: 'kept',
	heldNotice: 'kept',
	heldEntry: 'kept',
	adjusting: 'kept',
	sortKeys: 'kept',
	parentShowsLabel: 'kept',
	onChange: 'still',
	onActivateTab: 'still',
	onToggleRecord: 'still',
	onToggleGroup: 'still',
	onHoldNotice: 'still',
	onAdjusting: 'still',
	onHoldEntry: 'still',
	onSort: 'still',
	placementNotice: 'absent',
	onPlacementNotice: 'absent',
	resource: 'absent',
	suggestFile: 'absent',
	suggestText: 'absent',
	suggestFormula: 'absent',
	compendium: 'absent',
	unseen: 'absent',
	// The draw's own, which a host adds none of.
	resolved: 'absent',
	resolveField: 'absent',
	explainField: 'absent',
	resolveExpression: 'absent',
	explainExpression: 'absent',
	readState: 'absent',
	modifiers: 'absent',
	link: 'absent',
	renderMarkdown: 'absent',
};

const nothing = (): undefined => undefined;

/** The members a trial's components are given, of the ones the live sheet's are. */
function answering<T extends object>(members: T): T {
	const fates: Readonly<Record<string, string>> = HOST_MEMBERS;
	return Object.fromEntries(
		Object.entries(members).flatMap(([key, value]: [string, unknown]) => {
			const fate = fates[key];
			if (fate === 'kept') return [[key, value]];
			return fate === 'still' && value !== undefined ? [[key, nothing]] : [];
		}),
	) as T;
}

/** What marks a value a component could not work out: the mark itself, or its class where it draws none. */
const UNRESOLVED = '[class*="-unresolved"]';

/**
 * Where in a component each value it drew as unresolved is, by the component's
 * id. **By place and not only by count**, or one that breaks as another in the
 * same component heals would not be seen. A place is a path of elements, each
 * numbered among its siblings of one class, so a line that comes or goes with an
 * error moves nothing beside it. An entry of a list is known by the identity it
 * is stamped with, since a sort or a new group above it can move it.
 */
function unresolvedIn(grid: HTMLElement): ReadonlyMap<string, ReadonlySet<string>> {
	const found = new Map<string, Set<string>>();
	for (const el of Array.from(grid.querySelectorAll<HTMLElement>('*'))) {
		const marked = el.childElementCount === 0 && el.textContent === '?';
		// One value wears both where the class is on the element holding the mark.
		if (!marked && !(el.matches(UNRESOLVED) && !holdsMark(el))) continue;
		const cell = el.closest(`[${COMPONENT_ATTRIBUTE}]`);
		const id = cell?.getAttribute(COMPONENT_ATTRIBUTE) ?? '';
		const places = found.get(id) ?? new Set<string>();
		found.set(id, places.add(placeIn(el, cell)));
	}
	return found;
}

function holdsMark(el: HTMLElement): boolean {
	return Array.from(el.querySelectorAll('*')).some((one) => one.childElementCount === 0 && one.textContent === '?');
}

function placeIn(el: Element, cell: Element | null): string {
	const path: string[] = [];
	for (let at: Element | null = el; at !== null && at !== cell; at = at.parentElement) {
		const entry = at.getAttribute(FOCUS_KEY_ATTRIBUTE);
		if (entry !== null) {
			path.push(entry);
			break;
		}
		const kind = kindOf(at);
		let before = 0;
		for (let one = at.previousElementSibling; one !== null; one = one.previousElementSibling) {
			if (kindOf(one) === kind) before++;
		}
		path.push(`${kind}:${before}`);
	}
	return path.join(' ');
}

const kindOf = (el: Element): string => el.classList[0] ?? el.tagName;

/** The components drawing a value as unresolved that `than` does not. */
function worse(
	drawn: ReadonlyMap<string, ReadonlySet<string>>,
	than: ReadonlyMap<string, ReadonlySet<string>>,
): readonly string[] {
	return [...drawn]
		.filter(([one, places]) => [...places].some((place) => than.get(one)?.has(place) !== true))
		.map(([one]) => one);
}

/** A trial of the sheet these options draw, for the component with this id. */
export function sheetTrial({ note, layout, posture, context }: TrialOptions, id: string): SheetTrial {
	const draw = (read?: readonly PreparedComponent[]): DrawnSheet =>
		drawSheetGrid(createDiv(), {
			note,
			layout,
			link: { resolves: () => true, open: nothing, preview: nothing },
			renderMarkdown: nothing,
			headlineFit: { watch: nothing },
			posture: { contextFor: (one) => answering(posture.contextFor(one)) },
			context: (entry, drawn) => ({ ...answering(context(entry, drawn)), unseen: true }),
			read,
		});
	const compute = (read: readonly PreparedComponent[]) => computeSheet(note, layout, undefined, undefined, read);
	return trialOn(draw(), { draw, compute }, id);
}

/** The same sheet over other data. */
interface Again {
	draw: (read: readonly PreparedComponent[]) => DrawnSheet;
	compute: (read: readonly PreparedComponent[]) => Pick<DrawnSheet, 'env' | 'modifiers'>;
}

/** The trial of a sheet already drawn. */
function trialOn(now: DrawnSheet, again: Again, id: string): SheetTrial {
	const over = (data: unknown): readonly PreparedComponent[] =>
		now.prepared.map((entry) => (entry.config.id === id ? { ...entry, data, error: null } : entry));
	const holding = (data: unknown): DrawnSheet => again.draw(over(data));
	const before = unresolvedIn(now.grid);

	const works = (sheet: DrawnSheet, name: string): boolean => {
		try {
			return sheet.env.sheet(name) !== undefined;
		} catch {
			return false;
		}
	};
	/** What to call what broke in a component: the values it publishes that no longer work out, or its own name. */
	const words = (tried: DrawnSheet, one: string): readonly string[] => {
		const names = now.modifiers.published.filter(({ name }) => name === one || name.startsWith(`${one}.`));
		const broken = names.filter(({ name }) => !works(tried, name) && works(now, name));
		if (broken.length > 0) return broken.map(({ label }) => label);
		return now.prepared.filter(({ config }) => config.id === one).map(({ config }) => config.label);
	};

	const target = now.prepared.find((entry) => entry.config.id === id);
	const component = target?.component;
	if (target === undefined || component === undefined) throw new Error(`No component "${id}" on this sheet.`);
	const readersOf = ({ env, modifiers }: Pick<DrawnSheet, 'env' | 'modifiers'>, data: unknown): SheetReaders => {
		const { resolveField, resolveExpression, explainExpression } = formulaContext(component, target.config, data, env);
		return { resolveField, resolveExpression, explainExpression, modifiers };
	};
	return {
		...readersOf(now, target.data),
		stoppedBy: (data, without) => {
			const tried = holding(data);
			const marks = unresolvedIn(tried.grid);
			if (worse(marks, before).length === 0) return [];
			// The record may bring a `?` of its own, which is no fault of the change.
			const broken = worse(marks, unresolvedIn(holding(without).grid));
			return broken.flatMap((one) => words(tried, one));
		},
		holding: (data) => trialOn(holding(data), again, id),
		worked: (data) => readersOf(again.compute(over(data)), data),
	};
}
