// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { ListContext } from './list-fields';
import {
	ModifierDefinitionsContext,
	ModifierDefinitionsField,
	renderModifierDefinitions,
	ReportRow,
} from './modifier-definitions-field';
import { NoteEnrolments } from '../undeclared-modifier-report';
import { ModifierTargetSource } from '../formula/modifier-targets';
import { Layout } from '../parse/layout';
import { ModifierChange, ModifierDefinition } from '../types';

/*
 * The layout's modifier definitions, as a field, driven directly.
 *
 * **Its own file because `docs/PATTERNS.md` §11 settled the rule this pass would
 * otherwise have guessed at for a third time**: a module in `editor/` with its own
 * entry point *and* its own reportable output earns a test file, and the five
 * fixtures reached only by pressing something the editor drew do not. This one has
 * both — `renderModifierDefinitions`, and a problems report under the list — so it
 * gets one, on `modifier-types-field.test.ts`'s terms.
 *
 * What stays in `layout-editor.test.ts` is what needs the pane: that the Layout
 * panel draws this at all, that the target picker reflects a real layout's
 * accepting set, and that an edit survives a rebuild and reaches the file. What is
 * here is what the field owns on its own — the report, the count, the empty state,
 * the operator taking the bonus type away, and the two rules about what is written
 * to the layout.
 */

interface Recorded {
	persists: number;
	redraws: number;
	confirms: string[];
	/** Every token the field asked to be focused once the pane had redrawn. */
	focused: string[];
	/** Every token the field asked to be marked once the pane had redrawn. */
	flashed: string[];
}

let recorded: Recorded;
let list: ListContext;

beforeEach(() => {
	recorded = {
		persists: 0,
		redraws: 0,
		confirms: [],
		focused: [],
		flashed: [],
	};
	list = {
		persist: () => {
			recorded.persists++;
		},
		redraw: () => {
			recorded.redraws++;
		},
		focusAfterRedraw: (token) => {
			recorded.focused.push(token);
		},
		flashAfterRedraw: (token) => {
			recorded.flashed.push(token);
		},
		confirm: (message, _cta, onConfirm) => {
			recorded.confirms.push(message);
			onConfirm();
		},
		errors: new Map(),
		drag: { index: null },
	};
});

/**
 * A layout publishing `armour_class`, which reads a modifier, and
 * `passive_perception`, which does not.
 *
 * The sources rather than the components, because that is what the field takes and
 * what every caller already has in hand: whether a name is published, and whether
 * its own formula reads a slot, is a question about the registry that a pure
 * module may not reach.
 */
const SOURCES: readonly ModifierTargetSource[] = [
	{
		id: 'armour_class',
		label: 'Armour class',
		values: { self: {} },
		formulas: ['10 + abilities.DEX + mod.self'],
	},
	{
		id: 'passive_perception',
		label: 'Passive perception',
		values: { self: {} },
		formulas: ['10 + abilities.WIS'],
	},
];

/**
 * A definition as a *file* may hold one, which is what this field reads.
 *
 * Every member free to be absent, including a change's own two required ones: an
 * author presses **Add change** and gets an entry with nothing in it, and a hand
 * edit can leave anything out. The declared types are what the parser produces,
 * not what it is handed.
 */
type Declared = Omit<Partial<ModifierDefinition>, 'changes'> & {
	changes?: readonly Partial<ModifierChange>[];
};

function layout(modifiers?: Declared[]): Layout {
	return {
		name: 'Sheet',
		columns: 12,
		components: [],
		modifierTypes: ['item', 'status'],
		...(modifiers ? { modifiers: modifiers as ModifierDefinition[] } : {}),
	};
}

function render(from: Layout): HTMLElement {
	const container = document.createElement('div');
	document.body.replaceChildren(container);
	renderModifierDefinitions(container, from, {
		persist: () => {
			recorded.persists++;
		},
		redraw: () => {
			recorded.redraws++;
		},
		list,
		sources: SOURCES,
	});
	return container;
}

/** Every problem the report holds, message text only. */
function problems(el: HTMLElement): string[] {
	return Array.from(el.querySelectorAll('.sheetsmith-field-problem')).map(
		(one) => one.textContent ?? '',
	);
}

/** The count line, which is the only confirmation a working list gets. */
function count(el: HTMLElement): string | null {
	return (
		el.querySelector('.sheetsmith-field-problems .setting-item-description')
			?.textContent ?? null
	);
}

/** One control by the focus token the pane restores it through. */
function control<T extends HTMLElement = HTMLElement>(
	el: HTMLElement,
	token: string,
): T {
	const found = el.querySelector(`[data-sheetsmith-focus="${token}"]`);
	if (!found) throw new Error(`no control for "${token}"`);
	return found as T;
}

/** The inline message under one field, addressed by its own focus token. */
function fieldError(el: HTMLElement, token: string): string | null {
	return (
		el.querySelector(
			`.sheetsmith-field-error[data-sheetsmith-for="${token}"]`,
		)?.textContent ?? null
	);
}

const RING: ModifierDefinition = {
	name: 'Ring of Protection',
	target: 'armour_class',
	amount: '1',
	bonusType: 'item',
};

describe('the empty state', () => {
	it('says so, and offers an add control', () => {
		const el = render(layout());
		expect(el.textContent).toContain('No modifiers yet.');
		expect(
			Array.from(el.querySelectorAll('button')).map(
				(one) => one.textContent,
			),
		).toContain('Add modifier');
	});

	it('reports nothing and counts nothing', () => {
		// Which is every layout by default. A sheet full of notices about absent
		// things is worse than a quiet one.
		const el = render(layout());
		expect(problems(el)).toEqual([]);
		expect(count(el)).toBeNull();
	});

	it('does not write the key from a field that was only drawn', () => {
		// `parse/layout.ts`'s recorded trap, and the `options: []` one again: a
		// layout that never wanted definitions must not grow the key from a pane
		// that was merely opened.
		const from = layout();
		render(from);
		expect('modifiers' in from).toBe(false);
	});

	it('attaches the key on the first add, and names the new one for what it is', () => {
		const from = layout();
		const el = render(from);
		const add = Array.from(el.querySelectorAll('button')).find(
			(one) => one.textContent === 'Add modifier',
		);
		add?.click();
		expect(from.modifiers?.map((one) => one.name)).toEqual([
			'New modifier',
		]);
		expect(recorded.persists).toBe(1);
	});
});

describe('what the list writes to the layout', () => {
	it('leaves the default operator out of the file', () => {
		// The rule every select in this pane follows: a definition that adds reads
		// as one that never said which it was.
		const from = layout([{ ...RING }]);
		const el = render(from);
		const operator = control<HTMLSelectElement>(
			el,
			'modifier-Ring of Protection-0-operator',
		);
		operator.value = 'override';
		operator.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]?.operator).toBe('override');
		operator.value = 'add';
		operator.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]).not.toHaveProperty('operator');
	});

	it('takes the phase with the operator when a definition becomes a Sets', () => {
		/*
		 * **The key the pane could otherwise not clear.** An override is in the
		 * result phase by construction, so `parseModifierDefinitions` reports an
		 * `applies` beside one and says *"Clear it, or make this modifier add to the
		 * value instead"* — and on this branch the phase field is reserved and inert,
		 * so this handler is the only thing left that writes the key. Without this
		 * the author reads an instruction the surface cannot satisfy.
		 *
		 * **Not "rendered, not corrected."** That rule protects character data a
		 * layout no longer declares; this is the author's own layout file, one
		 * keystroke after they wrote the key, edited through the pane that just took
		 * the control away.
		 */
		const from = layout([{ ...RING, applies: 'result' }]);
		const el = render(from);
		const phase = control<HTMLSelectElement>(
			el,
			'modifier-Ring of Protection-0-applies',
		);
		expect(phase.value).toBe('result');
		const operator = control<HTMLSelectElement>(
			el,
			'modifier-Ring of Protection-0-operator',
		);
		operator.value = 'override';
		operator.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]).not.toHaveProperty('applies');
		// And the parser therefore has nothing to report about it, which is the
		// point rather than a second assertion about the same fact.
		expect(from.modifiers?.[0]?.operator).toBe('override');
	});

	it('writes the phase only where it is not the default', () => {
		// The value phase is the absent key, so choosing it clears rather than
		// stores: one spelling per meaning (PATTERNS §8).
		const from = layout([{ ...RING }]);
		const el = render(from);
		const phase = control<HTMLSelectElement>(
			el,
			'modifier-Ring of Protection-0-applies',
		);
		expect(phase.value).toBe('value');
		phase.value = 'result';
		phase.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]?.applies).toBe('result');
		phase.value = 'value';
		phase.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]).not.toHaveProperty('applies');
	});

	it('deletes a key an empty field clears rather than storing ""', () => {
		const from = layout([{ ...RING, when: 'Worn' }]);
		const el = render(from);
		const when = control<HTMLInputElement>(
			el,
			'modifier-Ring of Protection-when',
		);
		expect(when.value).toBe('Worn');
		when.value = '   ';
		when.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]).not.toHaveProperty('when');
	});

	it('refuses a blank name and puts the stored one back', () => {
		// A refusal that left the typed text in the field would make the field lie
		// about what the file holds the moment focus moved on.
		const from = layout([{ ...RING }]);
		const el = render(from);
		const name = control<HTMLInputElement>(el, 'modifier-0-name');
		name.value = '  ';
		name.dispatchEvent(new Event('change'));
		expect(name.value).toBe('Ring of Protection');
		expect(from.modifiers?.[0]?.name).toBe('Ring of Protection');
		// The revert clause is what a typed refusal says and a stored one does
		// not: this one describes an edit that happened.
		expect(fieldError(el, 'modifier-0-name')).toBe(
			'A name is required, so it was left as "Ring of Protection".',
		);
	});

	it('refuses a duplicate on the trimmed name, which is what the parser dedupes on', () => {
		// A field that accepts what the parser then rejects is the instrument
		// disagreeing with itself: the parser would report the pair as declared
		// twice with no error on the field that had just taken it.
		const from = layout([
			{ ...RING, name: 'Ring ' },
			{ ...RING, name: 'Belt' },
		]);
		const el = render(from);
		const name = control<HTMLInputElement>(el, 'modifier-1-name');
		name.value = 'Ring';
		name.dispatchEvent(new Event('change'));
		expect(name.value).toBe('Belt');
		expect(from.modifiers?.[1]?.name).toBe('Belt');
		expect(fieldError(el, 'modifier-1-name')).toBe(
			'"Ring" is already used by another modifier, so this one was left as "Belt".',
		);
	});

	it('refuses a name a later definition holds, not only an earlier one', () => {
		// The commit checks every other definition, where a render checks only
		// the ones before it: typing a name the list already holds is refused
		// whichever side of this row it is on.
		const from = layout([
			{ ...RING, name: 'Ring' },
			{ ...RING, name: 'Belt' },
		]);
		const el = render(from);
		const name = control<HTMLInputElement>(el, 'modifier-0-name');
		name.value = 'Belt';
		name.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]?.name).toBe('Ring');
	});

	it('asks before removing a definition that has been written', () => {
		/*
		 * There is no undo behind any of this — `persist` writes the file on the
		 * spot — and the confirmation names the cost the editor cannot see: every
		 * row on every character that enrolled in this definition goes inert, and no
		 * count of them is reachable from here.
		 */
		const from = layout([{ ...RING }]);
		const el = render(from);
		const remove = control(el, 'modifier-Ring of Protection-remove');
		remove.click();
		expect(recorded.confirms).toHaveLength(1);
		expect(recorded.confirms[0]).toContain('changes nothing');
		expect(from.modifiers).toEqual([]);
	});

	it('asks nothing before removing one that is still empty', () => {
		// The confirmation belongs on the definition carrying an author's own
		// writing, not on the one just added.
		const from = layout([{ name: 'New modifier' }]);
		const el = render(from);
		control(el, 'modifier-New modifier-remove').click();
		expect(recorded.confirms).toEqual([]);
		expect(from.modifiers).toEqual([]);
	});
});

describe('a stored name the list already refuses', () => {
	it('marks a blank one as it renders, with no revert clause', () => {
		/*
		 * `parseLayout` takes `modifiers` as an array of objects and no more, so
		 * a definition with no name loads and draws a clean-looking field. The
		 * report under the list says one of them has no name and cannot say
		 * which, because there is no name to locate it by.
		 */
		const el = render(layout([{ ...RING, name: '   ' }]));
		expect(fieldError(el, 'modifier-0-name')).toBe(
			'A modifier needs a name.',
		);
		expect(recorded.persists).toBe(0);
		expect(recorded.redraws).toBe(0);
	});

	it('marks the later of two definitions sharing a name, and not the first', () => {
		// `parseModifierDefinitions` keeps the first appearance and drops the
		// second, and says so under the list. Marking the first would put a red
		// field on the definition that works.
		const el = render(
			layout([
				{ ...RING, name: 'Ring' },
				{ ...RING, name: 'Ring ' },
			]),
		);
		expect(fieldError(el, 'modifier-0-name')).toBe(null);
		expect(fieldError(el, 'modifier-1-name')).toBe(
			'"Ring" is declared more than once.',
		);
	});

	it("says what the report says, in the report's own words", () => {
		/*
		 * Both are on screen from the same paint, so two wordings for one fault
		 * would be two answers to one question (`docs/UI.md` §9). Asserted
		 * against the *rendered* report rather than against a literal, so
		 * rewording either surface alone fails here: the field's sentence is
		 * the parser's, truncated where the parser's continues.
		 */
		const el = render(
			layout([
				{ ...RING, name: 'Ring' },
				{ ...RING, name: 'Ring' },
				{ ...RING, name: '' },
			]),
		);
		for (const token of ['modifier-1-name', 'modifier-2-name']) {
			const message = fieldError(el, token);
			expect(message).not.toBe(null);
			expect(
				problems(el).some((problem) => problem.includes(message ?? '')),
			).toBe(true);
		}
	});

	it('says nothing about a name the parser is happy with', () => {
		const el = render(layout([{ ...RING }]));
		expect(fieldError(el, 'modifier-0-name')).toBe(null);
		expect(list.errors.size).toBe(0);
	});

	it('clears a remembered message once the name is corrected', () => {
		// The check is unconditional on every render, which is what makes a
		// corrected fault clear itself rather than outliving its own text.
		const from = layout([{ ...RING, name: '' }]);
		render(from);
		expect(list.errors.get('modifier-0-name')).toBe(
			'A modifier needs a name.',
		);
		from.modifiers = [{ ...RING, name: 'Ring' }];
		render(from);
		expect(list.errors.size).toBe(0);
	});
});

describe('the controls a definition offers', () => {
	it('offers the accepting targets by their labels, and nothing else', () => {
		/*
		 * Foundry's own Active Effects article tells users to press F12 and run a
		 * console script to enumerate attribute keys. This is the answer to that,
		 * and it is the *accepting* set rather than every published name — so
		 * `passive_perception`, which reads no modifier, is not offered.
		 *
		 * By label rather than by name: labels are unique on a layout by
		 * construction, so the name adds nothing a reader can use and cost the
		 * option most of its width to a truncation.
		 */
		const el = render(layout([{ ...RING }]));
		const picker = control<HTMLSelectElement>(
			el,
			'modifier-Ring of Protection-0-target',
		);
		expect(
			Array.from(picker.options).map((one) => one.textContent),
		).toEqual(['—', 'Armour class']);
	});

	it('carries a stored target the picker no longer offers, rather than snapping it', () => {
		// §4.2's rule for a Card's stray option: silently retyping an author's
		// definition would move every sheet on the layout.
		const el = render(layout([{ ...RING, target: 'passive_perception' }]));
		const picker = control<HTMLSelectElement>(
			el,
			'modifier-Ring of Protection-0-target',
		);
		/*
		 * **Its bare name, with no qualifier.** It read `passive_perception (not
		 * offered)` and a `<select>` this width drew `passive_perception (n…` — the
		 * parenthetical clipped away, and it was the diagnosis. The report under the
		 * list carries that in full and unclipped, so this option carries identity
		 * only.
		 */
		expect(
			Array.from(picker.options).map((one) => one.textContent),
		).toContain('passive_perception');
		expect(picker.value).toBe('passive_perception');
		// And the diagnosis is still said, where it has room to be read.
		expect(el.textContent).toContain('reads no modifier');
	});

	it('offers Adds to, Sets and At least, in that order', () => {
		const el = render(layout([{ ...RING }]));
		const operator = control<HTMLSelectElement>(
			el,
			'modifier-Ring of Protection-0-operator',
		);
		expect(
			Array.from(operator.options).map((one) => one.textContent),
		).toEqual(['Adds to', 'Sets', 'At least']);
	});

	/**
	 * The reserved slot standing in for one named control, by its own label.
	 *
	 * **By label and not by class**, because a Sets row now reserves *two* — the
	 * phase and the bonus type — and a bare `querySelector` would hand every case
	 * the first one in the DOM. That is not hypothetical: this file's bonus-type
	 * case went on passing while it was actually asserting about the phase field
	 * built above it, which is a check quietly changing what it is a check of.
	 */
	function reservedField(el: HTMLElement, label: string): HTMLElement | null {
		return (
			Array.from(
				el.querySelectorAll<HTMLElement>(
					'.sheetsmith-detail-field-reserved',
				),
			).find((field) => field.textContent?.startsWith(label)) ?? null
		);
	}

	it('offers the bonus type on Adds to and not on Sets', () => {
		// An override is not contested by type, so the control goes rather than
		// standing there meaning nothing — the same call **Publish per row** makes
		// in the columns list.
		const adds = render(layout([{ ...RING }]));
		expect(
			adds.querySelector(
				'[data-sheetsmith-focus="modifier-Ring of Protection-0-bonus-type"]',
			),
		).not.toBeNull();
		const sets = render(layout([{ ...RING, operator: 'override' }]));
		expect(
			sets.querySelector(
				'[data-sheetsmith-focus="modifier-Ring of Protection-0-bonus-type"]',
			),
		).toBeNull();
		/*
		 * **And the slot it left is reserved rather than empty.** The field is still
		 * built, hidden and out of the accessibility tree, because its width is the
		 * widest bonus type *this layout declares* and a spacer cannot know it — a
		 * bare `.sheetsmith-detail-field` is `flex: 1` where the real field is
		 * `flex: 0 0 auto`, and the 31px difference went back to the line's grow and
		 * moved `Changes`, `Operator` and `Amount` on every Sets row.
		 */
		const reserved = reservedField(sets, 'Bonus type');
		expect(reserved).not.toBeNull();
		expect(reserved?.getAttribute('aria-hidden')).toBe('true');
		expect(reserved?.querySelector('select')).not.toBeNull();
		// And no such slot where the control is real.
		expect(
			adds.querySelector('.sheetsmith-detail-field-reserved'),
		).toBeNull();
	});

	it('offers the phase on Adds to and not on Sets, reserving its slot too', () => {
		/*
		 * **The same rule and the same reason, and it shipped as the other answer.**
		 * An override is in the result phase by construction, so the control goes —
		 * but the field was wrapped in an `if` rather than built and hidden, under a
		 * comment claiming it did what the bonus type does. A field that is not
		 * created gives its width back to the line's grow, which is the defect the
		 * bonus type's own reservation was measured and added to fix.
		 */
		const adds = render(layout([{ ...RING }]));
		expect(
			adds.querySelector(
				'[data-sheetsmith-focus="modifier-Ring of Protection-0-applies"]',
			),
		).not.toBeNull();
		const sets = render(layout([{ ...RING, operator: 'override' }]));
		expect(
			sets.querySelector(
				'[data-sheetsmith-focus="modifier-Ring of Protection-0-applies"]',
			),
		).toBeNull();
		const reserved = reservedField(sets, 'Applies to');
		expect(reserved).not.toBeNull();
		expect(reserved?.getAttribute('aria-hidden')).toBe('true');
		expect(reserved?.querySelector('select')).not.toBeNull();
	});

	it("offers the layout's own bonus types over an untyped first line", () => {
		const el = render(layout([{ ...RING }]));
		const type = control<HTMLSelectElement>(
			el,
			'modifier-Ring of Protection-0-bonus-type',
		);
		expect(Array.from(type.options).map((one) => one.textContent)).toEqual([
			'Untyped',
			'item',
			'status',
		]);
	});

	it('carries a stored bonus type the layout no longer declares', () => {
		// It loses no character data — a type the layout does not declare is
		// rendered, not corrected, and the arithmetic contests by the string a
		// modifier carries (feature doc §1's amendment to SPEC §5, which no longer
		// says nothing stored ever names a type) — but silently retyping an author's
		// definition would change the arithmetic on every sheet using the layout.
		const el = render(layout([{ ...RING, bonusType: 'circumstance' }]));
		const type = control<HTMLSelectElement>(
			el,
			'modifier-Ring of Protection-0-bonus-type',
		);
		expect(
			Array.from(type.options).map((one) => one.textContent),
		).toContain('circumstance (not declared)');
		expect(type.value).toBe('circumstance');
	});
});

describe('what the field reports under itself', () => {
	it('says nothing about a usable definition, and counts it', () => {
		const el = render(layout([{ ...RING }]));
		expect(problems(el)).toEqual([]);
		expect(count(el)).toBe('1 modifier defined.');
	});

	it('counts more than one in the plural', () => {
		const el = render(layout([{ ...RING }, { ...RING, name: 'Belt' }]));
		expect(count(el)).toBe('2 modifiers defined.');
	});

	it('names the definition a problem belongs to, in its own locator', () => {
		// So the reader knows which one, the way a component's label locates a
		// dangling reset binding.
		const el = render(layout([{ ...RING, target: 'passive_perception' }]));
		expect(
			el.querySelector('.sheetsmith-field-problem-line')?.textContent,
		).toBe('Ring of Protection');
	});

	it('reports a target that reads no modifier, with the fix in it', () => {
		// dnd5e#3900 caught in the editor, and complete rather than half of it: a
		// target is layout data, so every change on the layout is visible here.
		const said = problems(
			render(layout([{ ...RING, target: 'passive_perception' }])),
		);
		expect(said).toHaveLength(1);
		expect(said[0]).toContain('reads no modifier');
		expect(said[0]).toContain('+ mod.self');
	});

	it('reports a name holding the separator, and stops counting it', () => {
		/*
		 * The one rule about a *name* the cell format imposes: a cell separates the
		 * modifiers a row applies with a semicolon, so a name holding one is a name
		 * no cell could spell unambiguously. Dropped as well as reported, on the
		 * parser's own argument for a nameless one — and reported here rather than
		 * refused on the field, because refusing inline would leave a hand-edited
		 * layout's own text unreachable while the reader tried to correct it.
		 */
		const el = render(
			layout([{ ...RING, name: 'Boots; gloves' }, { ...RING }]),
		);
		expect(problems(el)[0]).toContain('cannot be a name');
		expect(problems(el)[0]).toContain('Rename it without one');
		// And it stops being offered anywhere: the count is the usable list's.
		expect(count(el)).toBe('1 modifier defined.');
	});

	it('reports a name declared twice, and still counts the survivor', () => {
		const el = render(layout([{ ...RING }, { ...RING }]));
		expect(problems(el)[0]).toContain('declared more than once');
		expect(count(el)).toBe('1 modifier defined.');
	});

	it('goes on reporting after a bad definition', () => {
		// One typo must not stop the list being read, which is the whole of the
		// shape-refuses / contents-are-reported split.
		const el = render(
			layout([
				{ name: '' },
				{ ...RING },
				{ ...RING, name: 'Belt', target: 'nowhere' },
			]),
		);
		expect(problems(el)).toHaveLength(2);
		expect(count(el)).toBe('2 modifiers defined.');
	});

	it('hands what it reports to the pane to be said, so a screen reader is told', () => {
		// Blurring a field is the moment a definition is judged, and a screen
		// reader is looking elsewhere by then. Said through the pane's own live
		// region, which outlives the redraw that judgement causes; this node is
		// built again by it, so it is not a region itself
		// (`docs/features/undeclared-modifier-report.md` §6).
		const said: (readonly ReportRow[])[] = [];
		const el = document.createElement('div');
		renderModifierDefinitions(el, layout([{ ...RING, name: 'Belt', target: 'nowhere' }]), {
			persist: () => undefined,
			redraw: () => undefined,
			list,
			sources: SOURCES,
			announce: (rows) => {
				said.push(rows);
			},
		});
		expect(said).toHaveLength(1);
		expect(said[0]?.map((row) => row.kind)).toEqual(['line', 'count']);
		expect(said[0]?.[0]?.text).toMatch(/^Belt .*nowhere/);
		expect(el.querySelector('.sheetsmith-field-problems')?.hasAttribute('role')).toBe(false);
	});
});

/*
 * The changes list (`docs/features/multi-change-definitions.md`).
 *
 * A definition's **Changes** stopped being one picker and became a small list of
 * them, each with its own operator, amount, phase and bonus type, with the
 * definition's **Only when** kept once beneath.
 */
describe('a definition naming several changes', () => {
	/** Every change line the list drew, in order. */
	function lines(el: HTMLElement): HTMLElement[] {
		return Array.from(el.querySelectorAll('.sheetsmith-nested-line'));
	}

	/** The **Add change** button of the one definition on screen. */
	function addChange(el: HTMLElement): HTMLButtonElement {
		const found = Array.from(el.querySelectorAll('button')).find(
			(one) => one.textContent === 'Add change',
		);
		if (!found) throw new Error('no Add change button');
		return found;
	}

	it('draws exactly one change line for a flat definition, with its remove reserved', () => {
		/*
		 * The one-change case is the overwhelming majority of every layout in
		 * existence, and it must not be made to look like a new kind of thing to
		 * accommodate the rare one. The remove is built and hidden rather than
		 * skipped, on `.sheetsmith-detail-field-reserved`'s own argument: a control
		 * that is not created gives its width back to the line's grow.
		 */
		const el = render(layout([{ ...RING }]));
		expect(lines(el)).toHaveLength(1);
		const track = el.querySelector('.sheetsmith-nested-controls');
		expect(
			track?.classList.contains('sheetsmith-nested-controls-reserved'),
		).toBe(true);
		expect(track?.getAttribute('aria-hidden')).toBe('true');
		// And **Only when** is on the definition's own line, under the whole list.
		expect(control(el, 'modifier-Ring of Protection-when')).not.toBeNull();
	});

	it('draws a line per change, each with its own five controls', () => {
		const el = render(
			layout([
				{
					name: 'Ring',
					changes: [
						{
							target: 'armour_class',
							amount: '1',
							bonusType: 'item',
						},
						{ target: 'armour_class', amount: '2' },
					],
				},
			]),
		);
		expect(lines(el)).toHaveLength(2);
		expect(
			control<HTMLSelectElement>(el, 'modifier-Ring-1-target').value,
		).toBe('armour_class');
		expect(
			control<HTMLInputElement>(el, 'modifier-Ring-1-amount').value,
		).toBe('2');
		// And one **Only when** for the definition, not one per change.
		expect(
			el.querySelectorAll('[data-sheetsmith-focus="modifier-Ring-when"]'),
		).toHaveLength(1);
	});

	it('names each control by the value it belongs to, where a definition has several', () => {
		/*
		 * Four identical accessible names down one entry is exactly what a screen
		 * reader cannot tell apart while a sighted reader can — the columns line up
		 * and the labels are above them. A one-change definition announces what it
		 * always did, which is the other half of the same rule.
		 */
		const el = render(
			layout([
				{
					name: 'Ring',
					changes: [
						{ target: 'armour_class', amount: '1' },
						{ target: 'passive_perception', amount: '1' },
					],
				},
			]),
		);
		expect(
			control(el, 'modifier-Ring-0-operator').getAttribute('aria-label'),
		).toBe('Ring operator, Armour class');
		expect(
			control(el, 'modifier-Ring-1-target').getAttribute('aria-label'),
			// The bare name, because that is what the select shows for a target the
			// picker does not offer: a name announcing a word that appears nowhere in
			// the control fails WCAG 2.5.3 and leaves voice control nothing to match
			// (`docs/UI.md` §6).
		).toBe('Ring value, passive_perception');
		const one = render(layout([{ ...RING }]));
		expect(
			control(one, 'modifier-Ring of Protection-0-operator').getAttribute(
				'aria-label',
			),
		).toBe('Ring of Protection operator');
	});

	it('converts a flat definition on Add change, moving its members into the first entry', () => {
		/*
		 * **A write the author asked for, in the author's own layout, through the
		 * editor that is taking the flat spelling away** — the same distinction the
		 * operator handler already draws when it deletes `applies`. Removing the
		 * second change does not convert back, which is named rather than hidden.
		 */
		const from = layout([{ ...RING }]);
		const el = render(from);
		addChange(el).click();
		const definition = from.modifiers?.[0];
		expect(definition?.changes).toEqual([
			{ target: 'armour_class', amount: '1', bonusType: 'item' },
			{},
		]);
		/*
		 * **And focus lands on the new change's own Value select**, which is the
		 * rule every add in this pane follows and was the half nothing asserted: the
		 * field asks for a token and the pane restores it after the redraw, so a
		 * token naming the wrong index leaves the hand on another change's control
		 * — invisible to a test that only reads the layout.
		 */
		expect(recorded.focused).toEqual([
			'modifier-Ring of Protection-1-target',
		]);
		// And the new line is marked, so the reader can see which one the press made.
		expect(recorded.flashed).toEqual([
			'modifier-Ring of Protection-1-detail',
		]);
		expect('target' in (definition ?? {})).toBe(false);
		expect('amount' in (definition ?? {})).toBe(false);
		expect('bonusType' in (definition ?? {})).toBe(false);
		expect(recorded.persists).toBeGreaterThan(0);
	});

	it('appends to a list that already exists, rather than converting again', () => {
		const from = layout([
			{
				name: 'Ring',
				changes: [{ target: 'armour_class', amount: '1' }],
			},
		]);
		const el = render(from);
		addChange(el).click();
		expect(from.modifiers?.[0]?.changes).toEqual([
			{ target: 'armour_class', amount: '1' },
			{},
		]);
	});

	it('removes one change and leaves the definition applying the rest', () => {
		const from = layout([
			{
				name: 'Ring',
				changes: [
					{ target: 'armour_class', amount: '1' },
					{ target: 'passive_perception', amount: '2' },
				],
			},
		]);
		const el = render(from);
		control(el, 'modifier-Ring-1-remove').click();
		expect(recorded.confirms[0]).toBe(
			'Remove the change to passive_perception? Its amount, bonus type and phase are lost. "Ring" goes on applying its other changes.',
		);
		expect(from.modifiers?.[0]?.changes).toEqual([
			{ target: 'armour_class', amount: '1' },
		]);
	});

	it('asks nothing before removing a change with no amount', () => {
		// The confirmation belongs on the change that has been written, not on the
		// one just added and still empty — `addControls`' own rule one level down.
		const from = layout([
			{
				name: 'Ring',
				changes: [{ target: 'armour_class', amount: '1' }, {}],
			},
		]);
		const el = render(from);
		control(el, 'modifier-Ring-1-remove').click();
		expect(recorded.confirms).toEqual([]);
		expect(from.modifiers?.[0]?.changes).toHaveLength(1);
	});

	it("keeps the one-change confirmation word for word", () => {
		// The case the feature said must not move: a definition naming one value is
		// what almost every layout holds, and its confirmation is the shipped
		// sentence. Nothing asserted it before, which is how half a clause was
		// reworded without anything noticing.
		const from = layout([{ ...RING, when: 'Worn' }]);
		const el = render(from);
		control(el, 'modifier-Ring of Protection-remove').click();
		expect(recorded.confirms[0]).toBe(
			'Remove the modifier "Ring of Protection"? Its target, amount and condition are lost. Every character\'s row that names it keeps the name and changes nothing until it is pointed at another modifier.',
		);
	});

	it("names the count in the definition's own remove confirmation", () => {
		const from = layout([
			{
				name: 'Ring',
				when: 'Worn',
				changes: [
					{ target: 'armour_class', amount: '1' },
					{ target: 'passive_perception', amount: '2' },
				],
			},
		]);
		const el = render(from);
		control(el, 'modifier-Ring-remove').click();
		expect(recorded.confirms[0]).toContain(
			'Its 2 changes and its condition are lost.',
		);
		// The sentence about the cost the editor cannot see is unchanged, and is
		// the load-bearing half.
		expect(recorded.confirms[0]).toContain(
			"Every character's row that names it keeps the name and changes nothing",
		);
	});

	it('asks nothing before removing a definition no change of which carries an amount', () => {
		const from = layout([{ name: 'Ring', changes: [{}, {}] }]);
		const el = render(from);
		control(el, 'modifier-Ring-remove').click();
		expect(recorded.confirms).toEqual([]);
		expect(from.modifiers).toEqual([]);
	});

	it('leaves a hand-written empty list empty until something on its line commits', () => {
		/*
		 * The restraint this field already shows in not materialising
		 * `"modifiers": []`, read one level down. Nothing persists at render, but
		 * the *next* commit anywhere in the pane serialises the whole layout — so an
		 * entry pushed in at render time would come back in the file after an edit
		 * to an unrelated field, which is the editor rewriting a file it was only
		 * asked to show.
		 */
		const from = layout([{ name: 'Ring', changes: [] }, { ...RING }]);
		render(from);
		expect(from.modifiers?.[0]?.changes).toEqual([]);
		// An unrelated commit — another definition's condition — still leaves it.
		const again = render(from);
		const when = control<HTMLInputElement>(
			again,
			'modifier-Ring of Protection-when',
		);
		when.value = 'Worn';
		when.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]?.changes).toEqual([]);
	});

	it('draws a line for a definition holding an empty list, rather than none', () => {
		// A hand edit can leave `changes: []`, the parser reads that as a definition
		// naming no value, and a line with nowhere to write would take an edit and
		// drop it.
		const from = layout([{ name: 'Ring', changes: [] }]);
		const el = render(from);
		expect(lines(el)).toHaveLength(1);
		const value = control<HTMLSelectElement>(el, 'modifier-Ring-0-target');
		value.value = 'armour_class';
		value.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]?.changes).toEqual([
			{ target: 'armour_class' },
		]);
	});

	it('says every new problem in the words the parser uses, so the two cannot be reworded apart', () => {
		/*
		 * The rule this file already holds for the two name faults, read on **every**
		 * message a definition naming several changes can earn — which is the point
		 * of the pairing: the parser is where the sentences live, this is where a
		 * reader sees them, and a reword on either side alone fails here.
		 *
		 * One definition earns all of them, because each is per change and a
		 * definition has as many changes as it needs. The flat members beside the
		 * list are what make the first one fire.
		 */
		const el = render(
			layout([
				{
					name: 'Ring',
					target: 'armour_class',
					amount: '1',
					when: 'Attuned &&',
					changes: [
						{ target: 'armour_class', amount: '1' },
						{ target: '', amount: '' },
						{ target: 'armour_class', amount: '' },
						{ target: 'passive_perception', amount: '2' },
						{ target: 'armour_class', amount: '1 +' },
						{ target: 'armour_class', amount: '1', applies: 'sideways' },
						{
							target: 'armour_class',
							operator: 'override',
							amount: '18',
							applies: 'result',
						},
						{
							target: 'armour_class',
							operator: 'override',
							amount: '18',
							bonusType: 'item',
						},
					],
				},
			] as Declared[]),
		);
		const report = problems(el).join('\n');
		for (const said of [
			'"Ring" lists its changes, so "target" and "amount" beside the list are ignored. Delete them, or delete the list.',
			'"Ring" has a change that names no value. Choose one under Value, or remove the change.',
			'"Ring" changes "passive_perception", which reads no modifier, so that change does nothing. Add "+ mod.self" to that value\'s own formula.',
			'"Ring" has no amount for "armour_class", so that change does nothing. Give it an expression under Amount.',
			'"Ring" has an amount for "armour_class" that is not an expression: "1 +".',
			'"Ring" has a condition that is not an expression: "Attuned &&".',
			'"Ring" applies "armour_class" to "sideways", which is not a phase. Use "value" to change the number behind the formula, or "result" to change what the formula came to.',
			'"Ring" sets "armour_class", so it always applies to the result and "applies" is ignored. Clear it, or make that change add to the value instead.',
			'"Ring" sets "armour_class", so its bonus type "item" is ignored: overrides are not contested by type. Clear it, or make that change add to the value instead.',
			'"Ring" changes "armour_class" twice. Both apply and contest as two separate modifiers would. Remove one, or point it at a different value.',
		]) {
			expect(report, said).toContain(said);
		}
	});

	it("names the row's first control Value and the list Changes, and never the same word twice", () => {
		// `Changes` over rows whose first control also read `Changes` said the word
		// twice for two different things; the row's control is the narrower of the
		// two — one value, where the list is every value this modifier moves. So
		// both words are on screen and neither is on the other's element.
		const el = render(layout([{ ...RING }]));
		const list = el.querySelector('.sheetsmith-nested-list');
		expect(list?.querySelector('.sheetsmith-nested-label')?.textContent).toBe(
			'Changes',
		);
		// The group carries the same word as its own name, so a reader arrowing
		// into it is told what the lines belong to.
		expect(list?.getAttribute('role')).toBe('group');
		expect(list?.getAttribute('aria-label')).toBe('Changes');
		const labels = Array.from(
			el.querySelectorAll('.sheetsmith-position-label'),
		).map((one) => one.textContent);
		expect(labels).toContain('Value');
		expect(labels).not.toContain('Changes');
	});
});

describe('a change carrying a note (docs/features/modifier-notes.md)', () => {
	/** `SOURCES`, both cards drawing notes, plus a card set that draws none. */
	const NOTING: readonly ModifierTargetSource[] = [
		...SOURCES.map((source) => ({ ...source, drawsNotes: true as const })),
		{
			id: 'abilities',
			label: 'Abilities',
			values: { named: { STR: {} } },
			formulas: ['floor((value - 10) / 2) + mod.self'],
		},
	];
	function noted(from: Layout): HTMLElement {
		const container = document.createElement('div');
		document.body.replaceChildren(container);
		renderModifierDefinitions(container, from, {
			persist: () => {
				recorded.persists++;
			},
			redraw: () => {
				recorded.redraws++;
			},
			list,
			sources: NOTING,
		});
		return container;
	}
	const commit = (input: HTMLInputElement, value: string) => {
		input.value = value;
		input.dispatchEvent(new Event('change'));
	};

	it('writes nothing for a layout with definitions and no note, opened and left', () => {
		const declared: Declared[] = [
			{ ...RING },
			{ name: 'Cloak', target: 'passive_perception', amount: '2' },
			{
				name: 'Bear',
				changes: [
					{ target: 'armour_class', amount: '1' },
					{ target: 'abilities.STR', amount: '1', bonusType: 'item' },
				],
			},
		];
		const from = layout(declared);
		const before = JSON.parse(JSON.stringify(from)) as Layout;
		noted(from);
		expect(recorded.persists).toBe(0);
		expect(from).toEqual(before);
	});

	it('disables Operator, Applies to and Bonus type on a note-only change, writing nothing', () => {
		const declared: Declared[] = [
			{ name: 'Boots', target: 'armour_class', bonusType: 'item', note: 'Quiet' },
		];
		const from = layout(declared);
		const before = JSON.parse(JSON.stringify(from)) as Layout;
		const el = noted(from);
		const selects = ['operator', 'applies', 'bonus-type'].map((key) =>
			control<HTMLSelectElement>(el, `modifier-Boots-0-${key}`),
		);
		expect(selects.map((one) => one.disabled)).toEqual([true, true, true]);
		// The field is the stack's parent: each select sits in its face's stack
		// (`ui/select-face.ts`).
		expect(selects.map((one) => one.closest('.sheetsmith-detail-field')?.classList.contains('sheetsmith-detail-field-disabled'))).toEqual([true, true, true]);
		// The hand-written bonus type keeps its bytes and is still reported.
		expect(selects[2]?.value).toBe('item');
		expect(recorded.persists).toBe(0);
		expect(from).toEqual(before);
		expect(problems(el).join('\n')).toContain('so its bonus type is ignored');
		// Typing an amount gives them back before it commits.
		const amount = control<HTMLInputElement>(el, 'modifier-Boots-0-amount');
		amount.value = '1';
		amount.dispatchEvent(new Event('input'));
		expect(selects.map((one) => one.disabled)).toEqual([false, false, false]);
		expect(recorded.persists).toBe(0);
	});

	it('leaves a change with an amount, or with neither, enabled', () => {
		const el = noted(layout([{ ...RING }, { name: 'Bare', target: 'armour_class' }]));
		for (const name of ['Ring of Protection', 'Bare']) {
			expect(control<HTMLSelectElement>(el, `modifier-${name}-0-operator`).disabled).toBe(false);
		}
	});

	it('offers Takes modifiers, then Notes only, with the accepting list unchanged in the first', () => {
		const el = noted(layout([{ ...RING }]));
		const picker = control<HTMLSelectElement>(el, 'modifier-Ring of Protection-0-target');
		const groups = Array.from(picker.querySelectorAll('optgroup')).map((group) => [
			group.label,
			Array.from(group.querySelectorAll('option')).map((one) => one.textContent),
		]);
		expect(groups).toEqual([
			['Takes modifiers', ['Armour class', 'Abilities · STR']],
			['Notes only', ['Passive perception']],
		]);
		// A card set draws no note, so none of its names is offered for one.
		expect(Array.from(picker.options).map((one) => one.value)).not.toContain(
			'abilities',
		);
	});

	it('draws today’s flat list where nothing outside the accepting set can show a note', () => {
		const el = render(layout([{ ...RING }]));
		const picker = control<HTMLSelectElement>(el, 'modifier-Ring of Protection-0-target');
		expect(picker.querySelector('optgroup')).toBeNull();
	});

	it('commits a note on change, and deletes the key for a blank one', () => {
		const from = layout([{ ...RING }]);
		const el = noted(from);
		const note = control<HTMLInputElement>(el, 'modifier-Ring of Protection-0-note');
		commit(note, '  Resistance to cold  ');
		expect(from.modifiers?.[0]?.note).toBe('Resistance to cold');
		expect(recorded.persists).toBe(1);
		commit(note, '   ');
		expect('note' in (from.modifiers?.[0] ?? {})).toBe(false);
	});

	it('refuses a semicolon inline and leaves the stored note as it was', () => {
		const from = layout([{ ...RING, note: 'Warm' }]);
		const el = noted(from);
		const note = control<HTMLInputElement>(el, 'modifier-Ring of Protection-0-note');
		commit(note, 'Warm; dry');
		expect(from.modifiers?.[0]?.note).toBe('Warm');
		// The typed text stays, so the complaint is about what is on screen.
		expect(note.value).toBe('Warm; dry');
		// And it is not replayed over a redraw that puts the stored note back.
		expect(list.errors.size).toBe(0);
		expect(recorded.persists).toBe(0);
		expect(fieldError(el, 'modifier-Ring of Protection-0-note')).toBe(
			'A note cannot hold a semicolon, because a row separates the modifiers it applies with one. Reword it without one.',
		);
	});

	it('says every new report sentence in the report it draws', () => {
		const el = noted(
			layout([
				{ name: 'Belt', target: 'abilities.STR', note: 'Strong' },
				{ name: 'Boots', target: 'passive_perception', amount: '1', note: 'Sharp' },
				{ name: 'Sets', target: 'armour_class', operator: 'override', note: 'Plate' },
				{ name: 'Torn', target: 'armour_class', note: 'One; two' },
			]),
		);
		const said = problems(el).join('\n');
		for (const sentence of [
			'"Belt" notes "abilities.STR", which cannot show a note yet, because the component publishing it draws none. Choose a value on a component that does, or correct the spelling.',
			'"Boots" changes "passive_perception", which reads no modifier, so its amount does nothing. Its note still shows. Add "+ mod.self" to that value\'s own formula for the amount.',
			'"Sets" has a note and no amount, so its operator is ignored: a note alone changes no number. Clear it, or give it an amount.',
			'A note cannot hold a semicolon, because a row separates the modifiers it applies with one. Reword it without one.',
		]) {
			expect(said).toContain(sentence);
		}
	});

	it('reports nothing for a note-only change at a value that reads no modifier', () => {
		const el = noted(
			layout([{ name: 'Keen', target: 'passive_perception', note: 'Sharp' }]),
		);
		expect(problems(el)).toEqual([]);
	});

	it('asks before removing a definition whose only content is a note', () => {
		const from = layout([{ name: 'Keen', target: 'passive_perception', note: 'Sharp' }]);
		const el = noted(from);
		control(el, 'modifier-Keen-remove').click();
		expect(recorded.confirms).toEqual([
			"Remove the modifier \"Keen\"? Its target, note and condition are lost. Every character's row that names it keeps the name and changes nothing until it is pointed at another modifier.",
		]);
	});

	it('moves the note with the other flat members on Add change', () => {
		const from = layout([{ ...RING, note: 'Warm' }]);
		const el = noted(from);
		const add = Array.from(el.querySelectorAll('button')).find(
			(button) => button.textContent === 'Add change',
		) as HTMLButtonElement;
		add.click();
		expect(from.modifiers?.[0]).toEqual({
			name: 'Ring of Protection',
			changes: [
				{ target: 'armour_class', amount: '1', bonusType: 'item', note: 'Warm' },
				{},
			],
		});
	});
});

describe('a change that sets a level or a flag (docs/features/non-number-modifiers.md)', () => {
	const TRAINING = {
		flag: false,
		positions: 3,
		words: ['Untrained', 'Proficient', 'Expertise'],
		label: 'Training',
	};
	const STATES: readonly ModifierTargetSource[] = [
		{
			id: 'abilities',
			label: 'Abilities',
			values: { named: { stealth: { states: { Training: TRAINING } } } },
			formulas: ['stat + Training * pb + mod.self'],
		},
		{
			id: 'skills',
			label: 'Skills',
			values: { named: { stealth: { value: 0, state: { ...TRAINING, column: 'Training' } } } },
		},
	];

	function drawn(modifiers: Declared[]): HTMLElement {
		const container = document.createElement('div');
		document.body.replaceChildren(container);
		renderModifierDefinitions(container, layout(modifiers), {
			persist: () => {
				recorded.persists++;
			},
			redraw: () => {
				recorded.redraws++;
			},
			list,
			sources: STATES,
		});
		return container;
	}

	const valueSelect = (el: HTMLElement) =>
		el.querySelector<HTMLSelectElement>('select[aria-label*="value"], select[aria-label*="Value"]');

	it('offers the state under Levels and flags, restricts the operator, and draws the legend', () => {
		const el = drawn([
			{ name: 'Cat Form', target: 'abilities.stealth', column: 'Training', operator: 'upgrade', amount: '1' },
		]);
		const value = valueSelect(el);
		expect(Array.from(el.querySelectorAll('optgroup')).map((group) => group.label)).toContain(
			'Levels and flags',
		);
		expect(value?.selectedOptions[0]?.textContent).toBe('Abilities · stealth · Training');
		const operator = el.querySelector<HTMLSelectElement>('select[aria-label*="perator"]');
		expect(Array.from(operator?.options ?? []).map((one) => one.textContent)).toEqual(['Sets', 'At least']);
		expect(el.textContent).toContain('0 Untrained · 1 Proficient · 2 Expertise');
	});

	it('writes the column straight after the target, and turns an Adds to into a Sets', () => {
		const modifiers: Declared[] = [{ name: 'Cat Form', target: 'armour_class', amount: '1' }];
		const el = drawn(modifiers);
		const value = valueSelect(el) as HTMLSelectElement;
		const option = Array.from(value.options).find((one) => one.textContent === 'Abilities · stealth · Training');
		value.value = option?.value ?? '';
		value.dispatchEvent(new Event('change'));
		expect(JSON.stringify(modifiers[0])).toBe(
			'{"name":"Cat Form","target":"abilities.stealth","column":"Training","amount":"1","operator":"override"}',
		);
	});

	it('reports an Adds to at a state and both stray columns, and nothing for a sound one', () => {
		expect(
			problems(
				drawn([
					{ name: 'Adds', target: 'abilities.stealth', column: 'Training', amount: '1' },
					{ name: 'Typo', target: 'abilities.stealth', column: 'Trainig', operator: 'upgrade', amount: '1' },
					{ name: 'Twice', target: 'skills.stealth', column: 'Training', operator: 'upgrade', amount: '1' },
				]),
			),
		).toEqual([
			'AddsAdds to cannot change a level or a flag. Choose Sets or At least.',
			'TypoAbilities · stealth has no level or flag called "Trainig".',
			'TwiceSkills · stealth already is "Training", so this change needs no column. Clear it.',
		]);
		expect(
			problems(
				drawn([
					{ name: 'Cat Form', target: 'abilities.stealth', column: 'Training', operator: 'upgrade', amount: '1' },
				]),
			),
		).toEqual([]);
	});
});

describe('a change that grants temporary points (docs/features/granted-temporary-points.md)', () => {
	const SOURCES: readonly ModifierTargetSource[] = [
		{
			id: 'hp',
			label: 'HP',
			values: { self: { value: '22' }, named: { temp: { value: '0', buffer: { label: 'HP', spent: {} } } } },
		},
		{ id: 'armour_class', label: 'Armour class', values: { self: { display: { field: 'derived', scope: {} } } }, formulas: ['10 + mod.self'] },
	];

	function drawn(modifiers: Declared[], sources = SOURCES): HTMLElement {
		const container = document.createElement('div');
		document.body.replaceChildren(container);
		renderModifierDefinitions(container, layout(modifiers), {
			persist: () => {
				recorded.persists++;
			},
			redraw: () => {
				recorded.redraws++;
			},
			list,
			sources,
		});
		return container;
	}

	const valueSelect = (el: HTMLElement) =>
		el.querySelector<HTMLSelectElement>('select[aria-label*="value"], select[aria-label*="Value"]');

	it('offers HP · temp under Temporary points, At least only, with the legend', () => {
		const el = drawn([{ name: 'Vitality', target: 'hp.temp', operator: 'upgrade', amount: '5' }]);
		expect(Array.from(el.querySelectorAll('optgroup')).map((group) => group.label)).toContain('Temporary points');
		expect(valueSelect(el)?.selectedOptions[0]?.textContent).toBe('HP · temp');
		const operator = el.querySelector<HTMLSelectElement>('select[aria-label*="perator"]');
		expect(Array.from(operator?.options ?? []).map((one) => one.textContent)).toEqual(['At least']);
		expect(el.textContent).toContain("Whole points. The highest grant, or the pool's own, applies.");
	});

	it('turns a change moved onto a buffer into an At least', () => {
		const modifiers: Declared[] = [{ name: 'Vitality', target: 'armour_class', amount: '5' }];
		const el = drawn(modifiers);
		const value = valueSelect(el) as HTMLSelectElement;
		value.value = 'hp.temp';
		value.dispatchEvent(new Event('change'));
		expect(modifiers[0]).toMatchObject({ target: 'hp.temp', operator: 'upgrade' });
	});

	it('reports an Adds to and a Sets aimed at a buffer, and nothing for an At least', () => {
		expect(
			problems(
				drawn([
					{ name: 'Adds', target: 'hp.temp', amount: '5' },
					{ name: 'Sets', target: 'hp.temp', operator: 'override', amount: '5' },
					{ name: 'Grant', target: 'hp.temp', operator: 'upgrade', amount: '5' },
				]),
			),
		).toEqual([
			'AddsTemporary points do not add up, so only the highest grant applies. Choose At least.',
			'SetsTemporary points do not add up, so only the highest grant applies. Choose At least.',
		]);
	});

	it('draws today’s groups for a layout with no buffer', () => {
		const el = drawn([{ name: 'Ring', target: 'armour_class', amount: '1' }], [SOURCES[1] as ModifierTargetSource]);
		expect(el.querySelector('optgroup')).toBeNull();
	});
});

describe('a change that chooses a dropdown\'s option (docs/features/text-value-modifiers.md)', () => {
	const TYPES = ['Aberration', 'Beast', 'Humanoid'];
	const SOURCES: readonly ModifierTargetSource[] = [
		{
			id: 'creature_type',
			label: 'Creature type',
			values: { self: { value: 'Humanoid', choice: { label: 'Creature type', options: TYPES.map((value) => ({ value, label: value })) } } },
		},
		{ id: 'armour_class', label: 'Armour class', values: { self: { display: { field: 'derived', scope: {} } } }, formulas: ['10 + mod.self'] },
	];

	function drawn(modifiers: Declared[], sources = SOURCES): HTMLElement {
		const container = document.createElement('div');
		document.body.replaceChildren(container);
		renderModifierDefinitions(container, layout(modifiers), {
			persist: () => {
				recorded.persists++;
			},
			redraw: () => {
				recorded.redraws++;
			},
			list,
			sources,
		});
		return container;
	}

	const valueSelect = (el: HTMLElement) =>
		el.querySelector<HTMLSelectElement>('select[aria-label*="value"], select[aria-label*="Value"]');
	const optionSelect = (el: HTMLElement) => el.querySelector<HTMLSelectElement>('select[aria-label*="option"]');

	it('offers the dropdown under Dropdowns, Sets only, and Option in Amount\'s place', () => {
		const el = drawn([{ name: 'Beast shape', target: 'creature_type', operator: 'override', option: 'Beast' }]);
		expect(Array.from(el.querySelectorAll('optgroup')).map((group) => group.label)).toContain('Dropdowns');
		expect(valueSelect(el)?.selectedOptions[0]?.textContent).toBe('Creature type');
		const operator = el.querySelector<HTMLSelectElement>('select[aria-label*="perator"]');
		expect(Array.from(operator?.options ?? []).map((one) => one.textContent)).toEqual(['Sets']);
		expect(el.querySelector('input[aria-label*="amount"]')).toBeNull();
		expect(Array.from(optionSelect(el)?.options ?? []).map((one) => one.textContent)).toEqual(['—', ...TYPES]);
		expect(optionSelect(el)?.value).toBe('Beast');
	});

	it('turns a change moved onto a dropdown into a Sets with a blank option, and writes the option chosen', () => {
		const modifiers: Declared[] = [{ name: 'Beast shape', target: 'armour_class', amount: '5' }];
		const el = drawn(modifiers);
		const value = valueSelect(el) as HTMLSelectElement;
		value.value = Array.from(value.options).find((one) => one.textContent === 'Creature type')?.value ?? '';
		value.dispatchEvent(new Event('change'));
		expect(modifiers[0]).toEqual({ name: 'Beast shape', target: 'creature_type', operator: 'override', option: '' });
		const again = drawn(modifiers);
		const picker = optionSelect(again) as HTMLSelectElement;
		picker.value = 'Beast';
		picker.dispatchEvent(new Event('change'));
		expect(modifiers[0]?.option).toBe('Beast');
	});

	it('reports the operator, the literal and the stray, and nothing for a sound one', () => {
		expect(
			problems(
				drawn([
					{ name: 'Adds', target: 'creature_type', option: 'Beast' },
					{ name: 'Floor', target: 'creature_type', operator: 'upgrade', option: 'Beast' },
					{ name: 'Case', target: 'creature_type', operator: 'override', option: 'beast' },
					{ name: 'Stray', target: 'armour_class', operator: 'override', option: 'Beast' },
					{ name: 'Column', target: 'creature_type', column: 'Kind', operator: 'override', option: 'Beast' },
					{ name: 'Both', target: 'creature_type', operator: 'override', amount: '3', option: 'Beast' },
				]),
			),
		).toEqual([
			'AddsAdds to cannot choose an option. Choose Sets.',
			'FloorAt least cannot choose an option. Choose Sets.',
			'Case"beast" is not an option of Creature type, so the modifier "Case" chooses nothing. Choose Aberration, Beast or Humanoid.',
			'StrayArmour class shows no options, so this change has none to choose. Give it an amount instead.',
			'ColumnCreature type is a dropdown, so this change needs no column. Clear it.',
			'BothThis change has both an amount and an option, so the amount is ignored. Clear one.',
		]);
		expect(problems(drawn([{ name: 'Beast shape', target: 'creature_type', operator: 'override', option: 'Beast' }]))).toEqual([]);
	});

	it('carries a literal naming no option as a titled last line, as the sheet form does', () => {
		const el = drawn([{ name: 'Beast shape', target: 'creature_type', operator: 'override', option: 'Dragon' }]);
		const picker = optionSelect(el) as HTMLSelectElement;
		const last = picker.options[picker.options.length - 1];
		expect(last?.textContent).toBe('Dragon');
		expect(last?.title).toBe("Not one of this dropdown's options. The change keeps it until something else is chosen.");
		expect(picker.value).toBe('Dragon');
	});

	it('draws today’s groups for a layout with no dropdown', () => {
		const el = drawn([{ name: 'Ring', target: 'armour_class', amount: '1' }], [SOURCES[1] as ModifierTargetSource]);
		expect(el.querySelector('optgroup')).toBeNull();
	});
});

describe('a change aimed at modifier groups (docs/features/table-row-modifier-target.md D11)', () => {
	const grouped = (target: string): Layout => ({
		...layout([{ name: 'Cloak', changes: [{ target, amount: '1' }] }]),
		modifierGroups: [
			{ name: 'save', label: 'Saving throws' },
			{ name: 'skill', label: 'Skills' },
		],
	});
	const chips = (el: HTMLElement) =>
		Array.from(el.querySelectorAll('.sheetsmith-group-chip')).map((chip) => chip.firstElementChild?.textContent);

	it('offers the groups first, shows the first chosen, and every chosen group as a chip under Modifier groups', () => {
		const el = render(grouped('@save, @skill'));
		const value = control<HTMLSelectElement>(el, 'modifier-Cloak-0-target');
		expect(value.querySelector('optgroup')?.label).toBe('Modifier groups');
		expect(value.value).toBe('@save');
		expect(chips(el)).toEqual(['Saving throws', 'Skills']);
		const field = el.querySelector('.sheetsmith-group-chips')?.closest('.sheetsmith-detail-field');
		expect(field?.querySelector('.sheetsmith-position-label')?.textContent).toBe('Modifier groups');
	});

	it('writes the list back as the cell would spell it, and onto a group makes the list that one group', () => {
		const from = grouped('@save');
		let el = render(from);
		const add = el.querySelector<HTMLSelectElement>('.sheetsmith-group-chips-add');
		if (add === null) throw new Error('no add select');
		add.value = 'skill';
		add.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]?.changes?.[0]?.target).toBe('@save, @skill');
		el = render(from);
		const value = control<HTMLSelectElement>(el, 'modifier-Cloak-0-target');
		value.value = '@skill';
		value.dispatchEvent(new Event('change'));
		expect(from.modifiers?.[0]?.changes?.[0]?.target).toBe('@skill');
	});

	it('carries a group nothing declares as an option and a chip saying so', () => {
		const el = render(grouped('@saves'));
		const value = control<HTMLSelectElement>(el, 'modifier-Cloak-0-target');
		expect(value.selectedOptions[0]?.textContent).toBe('saves (not declared)');
		expect(chips(el)).toEqual(['saves (not declared)']);
	});
});

/*
 * The names the notes on this layout use and the layout does not declare
 * (`docs/features/undeclared-modifier-report.md`).
 *
 * The scan itself is `undeclared-modifier-report.test.ts`'s, and when it runs
 * is the pane's. What the field owns is where the lines go in its report, the
 * count line under them, the two moments it asks for a rescan, and that the
 * report is refilled in the node it is handed rather than built again.
 */
describe('names the notes use and the layout does not declare', () => {
	const enrolments = (
		enrolled: Record<string, string[]>,
		unreadable = 0,
	): NoteEnrolments => ({ enrolled: new Map(Object.entries(enrolled)), unreadable });

	/** Render with the report's extra context, and say what it handed back. */
	function renderWith(
		from: Layout,
		extra: Partial<ModifierDefinitionsContext>,
	): { el: HTMLElement; field: ModifierDefinitionsField } {
		const el = document.createElement('div');
		document.body.replaceChildren(el);
		const field = renderModifierDefinitions(el, from, {
			persist: () => {
				recorded.persists++;
			},
			redraw: () => {
				recorded.redraws++;
			},
			list,
			sources: SOURCES,
			...extra,
		});
		return { el, field };
	}

	const report = (el: HTMLElement): HTMLElement =>
		el.querySelector('.sheetsmith-field-problems') as HTMLElement;

	it('draws the report it drew before the notes were read, where none were, as plain text', () => {
		// Byte for byte, written out, so the null case cannot drift along with
		// the code it is compared against. No `role`: the pane says the words in
		// a region of its own (§6), so this node is not one.
		const { el } = renderWith(layout([{ ...RING }]), { enrolments: null });
		expect(report(el).outerHTML).toBe(
			'<div class="sheetsmith-field-problems"><div class="setting-item-description">1 modifier defined.</div></div>',
		);
		const empty = renderWith(layout(), { enrolments: null }).el;
		expect(report(empty).outerHTML).toBe('<div class="sheetsmith-field-problems"></div>');
	});

	it('puts a line per undeclared name after the definitions\' own problems, before the count', () => {
		const { el } = renderWith(
			layout([{ ...RING, target: 'passive_perception' }]),
			{
				enrolments: enrolments({
					'War Caster': ['Ilona', 'Sera'],
					'Ring of Protection': ['Ilona'],
				}),
			},
		);
		const lines = problems(el);
		expect(lines).toHaveLength(2);
		expect(lines[0]).toContain('reads no modifier');
		expect(lines[1]).toBe(
			'From character notes"War Caster" is not a modifier this layout declares, and 2\u00a0character\u00a0notes name it in modifier cells: Ilona, Sera. Add a modifier with that name, or change those notes by hand.',
		);
		// A locator of its own, worded for where the line comes from, in the
		// definitions' locator style, and hidden from a screen reader, which the
		// sentence already tells which notes.
		const locator = el
			.querySelectorAll('.sheetsmith-field-problem')[1]
			?.querySelector('.sheetsmith-field-problem-line');
		expect(locator?.textContent).toBe('From character notes');
		expect(locator?.getAttribute('aria-hidden')).toBe('true');
		expect(report(el).lastElementChild?.textContent).toBe('1 modifier defined.');
	});

	it('keeps the count line\'s words, and draws it under the lines where nothing is declared', () => {
		const { el } = renderWith(layout(), {
			enrolments: enrolments({ 'War Caster': ['Ilona'] }),
		});
		expect(problems(el)).toHaveLength(1);
		expect(count(el)).toBe('0 modifiers defined.');
	});

	it('asks for a rescan on a rename and a removal, never on an add or an unchanged name', () => {
		let rescans = 0;
		const namesChanged = () => {
			rescans++;
		};
		const from = layout([{ ...RING }, { ...RING, name: 'Belt' }]);
		const { el } = renderWith(from, { namesChanged });
		const name = control<HTMLInputElement>(el, 'modifier-0-name');
		name.value = '  Ring of Protection  ';
		name.dispatchEvent(new Event('change'));
		expect(rescans).toBe(0);
		name.value = 'Amulet';
		name.dispatchEvent(new Event('change'));
		expect(rescans).toBe(1);

		const again = renderWith(from, { namesChanged }).el;
		const add = Array.from(again.querySelectorAll('button')).find(
			(one) => one.textContent === 'Add modifier',
		);
		add?.click();
		expect(rescans).toBe(1);

		const removing = renderWith(from, { namesChanged }).el;
		control<HTMLButtonElement>(removing, 'modifier-Belt-remove').click();
		expect(rescans).toBe(2);
		expect(from.modifiers?.map((one) => one.name)).toEqual(['Amulet', 'New modifier']);
	});

	it('refills its own node in place, leaving the rest of the field alone', () => {
		const from = layout([{ ...RING }]);
		const { el, field } = renderWith(from, { enrolments: null });
		const node = report(el);
		const name = control<HTMLInputElement>(el, 'modifier-0-name');
		field.refill(enrolments({ 'War Caster': ['Ilona'] }));
		expect(report(el)).toBe(node);
		expect(problems(el)).toHaveLength(1);
		expect(control<HTMLInputElement>(el, 'modifier-0-name')).toBe(name);
	});

	it('hands its rows to announce on every draw and refill, locator and message apart', () => {
		const said: (readonly ReportRow[])[] = [];
		const announce = (rows: readonly ReportRow[]) => {
			said.push(rows);
		};
		const from = layout([{ ...RING, target: 'passive_perception' }]);
		const { field } = renderWith(from, { enrolments: null, announce });
		field.refill(enrolments({ Bless: ['Ilona'] }));
		field.refill(enrolments({ Bless: ['Ilona'] }));
		expect(said).toHaveLength(3);
		expect(said[0]?.map((row) => row.kind)).toEqual(['line', 'count']);
		expect(said[0]?.[0]?.text).toMatch(/^Ring of Protection ".+reads no modifier/);
		expect(said[1]).toEqual([
			said[0]?.[0],
			{
				kind: 'line',
				text: '"Bless" is not a modifier this layout declares, and 1\u00a0character\u00a0note names it in modifier cells: Ilona. Add a modifier with that name, or change that note by hand.',
			},
			{ kind: 'count', text: '1 modifier defined.' },
		]);
		// Unchanged rows are handed on again; which to say is the pane's.
		expect(said[2]).toEqual(said[1]);
	});
});
