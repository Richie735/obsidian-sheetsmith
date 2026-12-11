// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { COMPARE_NAME_ATTRIBUTE, COMPARE_PART_ATTRIBUTE } from './compare-part';
import { getComponent, listComponentTypes } from './index';
import { CompareMark, ComponentConfig, ComponentDefinition, RenderContext } from '../types';

/*
 * **Every part a compare marks is a place its own render stamped**
 * (`docs/features/snapshot-compare.md` § How a component takes part): a mark's
 * `part` is found on the sheet by `[data-sheetsmith-compare-part]` alone, so a
 * key the render spells differently, or stamps nowhere, is a mark the view
 * silently drops. And a mark whose words go beside a name (a record only now
 * has, a part added since) finds a name stamp, or the words land on the box.
 *
 * Here rather than in `contract.test.ts` for `note-contract.test.ts`'s reason:
 * that file deliberately runs without a DOM, and the only honest check is to
 * render `drawConfig` and look. It holds no configuration per type: each
 * component is drawn from its own example and sample, as the layout editor's
 * picker draws it, with a part added to today's config and its stored values
 * changed, both derived from the config and the sample rather than spelled.
 */

/** Only what the layout editor owns, so any component will take it. */
function bareConfig(type: string): ComponentConfig {
	return { id: 'sample', type, label: 'Sample', position: { col: 1, row: 1, width: 1, height: 1 } };
}

/** The keys a part is known by, renamed so the copy is a part of its own. */
const IDENTITY = ['key', 'label', 'name'];

/**
 * Today's config: every list of parts in `config` with one more, a copy of its
 * first renamed. A list of parts is an array of plain objects that each carry
 * one of `IDENTITY`, which is what a Card set's entries, a Record set's fields
 * and a Table's columns and rows are.
 */
function withPartAdded(config: ComponentConfig): ComponentConfig {
	const today: Record<string, unknown> = { ...config };
	for (const [key, value] of Object.entries(config)) {
		if (!Array.isArray(value) || value.length === 0) continue;
		const parts = value as unknown[];
		const first = parts[0];
		if (typeof first !== 'object' || first === null || Array.isArray(first)) continue;
		const copy: Record<string, unknown> = { ...(first as Record<string, unknown>) };
		const named = IDENTITY.filter((identity) => typeof copy[identity] === 'string');
		if (named.length === 0) continue;
		for (const identity of named) copy[identity] = `${String(copy[identity])}added`;
		today[key] = [...parts, copy];
	}
	return today as unknown as ComponentConfig;
}

/** A sample's stored values changed: every digit stepped, so every number differs. */
const stepped = (body: string): string => body.replace(/\d/g, (digit) => String((Number(digit) + 1) % 10));

const CONTEXT: RenderContext = { resolved: {}, resolveField: () => null, onChange: () => {} };

interface Drawn {
	marks: CompareMark[];
	container: HTMLElement;
}

/** One component compared against itself with its values changed and a part added, and drawn. */
function drawn(component: ComponentDefinition, type: string): Drawn {
	const frozen = { ...bareConfig(type), ...(component.example ?? {}) };
	const body = component.sample?.(frozen) ?? '';
	const then = component.read(body, frozen);
	const now = component.read(stepped(body), frozen);
	if (!then.ok || !now.ok) throw new Error(`${type}: its sample does not read`);
	const today = withPartAdded(frozen);
	const compared = component.compare?.(then.data, now.data, frozen, today);
	if (compared === undefined) throw new Error(`${type} declares no compare`);
	const container = document.body.createDiv();
	component.render(container, compared.drawConfig, compared.draw, CONTEXT);
	return { marks: compared.marks, container };
}

/** The elements stamped with `part`. */
function stampedAs(container: HTMLElement, part: string): HTMLElement[] {
	return Array.from(container.querySelectorAll<HTMLElement>(`[${COMPARE_PART_ATTRIBUTE}]`)).filter(
		(el) => el.getAttribute(COMPARE_PART_ATTRIBUTE) === part,
	);
}

/** Whether a part's name is stamped on or inside one of its boxes. */
function named(boxes: readonly HTMLElement[]): boolean {
	return boxes.some((box) => box.hasAttribute(COMPARE_NAME_ATTRIBUTE) || box.querySelector(`[${COMPARE_NAME_ATTRIBUTE}]`) !== null);
}

describe('every part a compare marks is stamped by its render', () => {
	const comparing = listComponentTypes().filter((type) => getComponent(type)?.compare !== undefined);

	it('finds the components that declare compare', () => {
		expect(comparing).toEqual(['card', 'card-set', 'pool', 'record-set', 'table']);
	});

	it.each(comparing)('"%s" stamps every part it marks, and names one whose words sit by its name', (type) => {
		const { marks, container } = drawn(getComponent(type) as ComponentDefinition, type);
		const unstamped = marks.filter((mark) => mark.part !== null && stampedAs(container, mark.part).length === 0);
		expect(unstamped).toEqual([]);
		const nameless = marks.filter(
			(mark) =>
				mark.part !== null &&
				(mark.kind === 'added' || mark.kind === 'layout-added') &&
				!named(stampedAs(container, mark.part)),
		);
		expect(nameless).toEqual([]);
	});

	it('is testing something: changed parts and parts added since are marked across the registry', () => {
		const marks = comparing.flatMap((type) => drawn(getComponent(type) as ComponentDefinition, type).marks);
		const parted = marks.filter((mark) => mark.part !== null);
		expect(parted.filter((mark) => mark.kind === 'changed').length).toBeGreaterThan(0);
		expect(parted.filter((mark) => mark.kind === 'layout-added').length).toBeGreaterThan(0);
	});

	it('fails a compare whose mark names a part its render never stamped', () => {
		const table = getComponent('table') as ComponentDefinition;
		const forced = {
			...table,
			compare: (...args: Parameters<NonNullable<ComponentDefinition['compare']>>) => {
				const compared = table.compare?.(...args);
				if (compared === undefined) throw new Error('table declares no compare');
				return { ...compared, marks: [...compared.marks, { part: 'column:nowhere', kind: 'changed' as const, now: null }] };
			},
		} as ComponentDefinition;
		const { marks, container } = drawn(forced, 'table');
		expect(marks.filter((mark) => mark.part !== null && stampedAs(container, mark.part).length === 0)).toHaveLength(1);
	});
});
