// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { SHEET_DESTINATION } from './layout-editor';
import { labelTaken, Layout, parseLayout, serialiseLayout } from '../parse/layout';
import { ComponentConfig } from '../types';
import { listComponentTypes } from '../components';
import {
	Harness,
	tick,
	settle,
	open,
	control,
	has,
	type,
	choose,
	toggle,
	checkbox,
	writes,
	furnished,
	nested,
	panelHeading,
} from '../test/layout-editor-pane';

/*
 * The configuration panel (`editor/config-panel.ts`), driven through the pane
 * it is the right-hand region of.
 *
 * A component's form — which edit lands as which key, what is left out, which
 * field is shown and when, what a formula field says about what it holds, and
 * what the panel names and publishes — and the layout's own settings. In the app
 * a form is reached only through a tree row or a schematic block, so each case
 * goes through a real pane (`src/test/layout-editor-pane.ts`) and asserts on the
 * file it wrote.
 *
 * **Moved here from `layout-editor.test.ts` whole**, not one assertion changed.
 * Three cases were added after the panel moved out of `layout-editor.ts` and
 * before they moved here, as coverage the new seam owed — `commitPending` and
 * the errors map are the two members of `ConfigPanelHost` that carry state
 * across a rebuild: `reads the bonus types back without waiting for a change
 * event` and `reads all three fields back, not only the first one that changed`
 * are here; `keeps an inline error on a field the rebuild draws again` is not,
 * because its block is about the editor's rebuild (`layout-editor.test.ts`).
 *
 * Blocks that drive a field module through the panel — a list field, the
 * modifier definitions, the promoted fields, the formula suggestions — stayed
 * with the pane as well: what they assert is that module's, and the panel is
 * only where it is drawn.
 */

let harness: Harness;

/** The subheadings the open component form is divided into. */
function groups(harness: Harness): string[] {
	return Array.from(
		harness.container.querySelectorAll('.sheetsmith-form-group-title'),
	).map((el) => el.textContent ?? '');
}

describe('editing a component', () => {
	beforeEach(async () => {
		harness = await open();
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
	});

	it('renames the label without moving the id', async () => {
		// The id is what formulas reference (SPEC §4.1), so a rename that
		// changed it would break every expression naming this component while
		// looking like a cosmetic edit.
		type(control<HTMLInputElement>(harness, 'label-armour'), 'Defence');
		await settle(harness.pane);

		const component = (await harness.stored()).components[0];
		expect(component?.label).toBe('Defence');
		expect(component?.id).toBe('armour');
	});

	it('writes a config value under the field\'s own key', async () => {
		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
		await settle(harness.pane);
		expect((await harness.stored()).components[0]).toMatchObject({ key: 'AC' });
	});

	it('leaves out a boolean that matches its own default', async () => {
		// `signed` defaults to true. Storing it anyway would make the config
		// carry a key that says nothing, and `visibleWhen` matches effective
		// values precisely so absence can mean the default (PATTERNS §8).
		toggle(checkbox(harness, 'Signed'), true);
		await settle(harness.pane);
		expect((await harness.stored()).components[0]).not.toHaveProperty('signed');

		toggle(checkbox(harness, 'Signed'), false);
		await settle(harness.pane);
		expect((await harness.stored()).components[0]).toMatchObject({ signed: false });
	});

	it('refuses a label another component already uses, and says so', async () => {
		/*
		 * The label keys a section in a flat note, so two components sharing one
		 * would have two forms writing the same heading. Rejected rather than
		 * disambiguated, because the author is renaming something and the name
		 * they typed is the one thing here they meant.
		 *
		 * **Added after the panel moved out.** The branch was the one validation
		 * site in the form that did not put its message in the errors map — the
		 * argument is optional, so nothing said so — and it had no case at all,
		 * which is why no mutation over the seam could reach it.
		 */
		control(harness, 'edit-armour').click();
		await settle(harness.pane);

		const input = control<HTMLInputElement>(harness, 'label-armour');
		type(input, 'Hit points');
		await settle(harness.pane);

		expect(input.classList.contains('sheetsmith-input-invalid')).toBe(true);
		expect(input.parentElement?.textContent).toContain(
			'Another component already uses this label.',
		);
		// The edit is refused, not applied under another name.
		const stored = await harness.stored();
		expect(stored.components[0]?.label).toBe('Armour class');
		expect(stored.components[1]?.label).toBe('Hit points');
	});

	it('keeps that refusal visible when the pane is rebuilt around it', async () => {
		/*
		 * `field-error.ts` states the policy this holds: every message goes
		 * through the errors map, because the pane rebuilds on most changes and
		 * the replay can only put back what the map holds. This is the case that
		 * makes the label field's duplicate branch obey it.
		 *
		 * **What it also pins is a question nobody has asked**, and
		 * `docs/PATTERNS.md` §11 holds it: the rebuild puts the *old, valid* label
		 * back in the field, so the message that survives is standing over text
		 * that no longer earns it. Three cases now assert that it survives. If the
		 * answer is that a refused edit's complaint should go with the text it was
		 * about, all three change together and that is the row's business, not
		 * this case's.
		 */
		// The pool, because a rebuild is what this needs and only a control that
		// may change what the form *offers* asks for one — a select does, and the
		// position fields deliberately do not, since a redraw would take the field
		// the author is typing in down with them.
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);

		type(control<HTMLInputElement>(harness, 'label-hit_points'), 'Armour class');
		choose(
			control<HTMLSelectElement>(harness, 'cfg-hit_points-maxSource'),
			'character',
		);
		await settle(harness.pane);

		const redrawn = control<HTMLInputElement>(harness, 'label-hit_points');
		expect(redrawn.value).toBe('Hit points');
		expect(redrawn.classList.contains('sheetsmith-input-invalid')).toBe(true);
		expect(redrawn.parentElement?.textContent).toContain(
			'Another component already uses this label.',
		);
	});

	it("makes the position fields number inputs, which Obsidian's phone rule does not select", () => {
		/*
		 * `docs/features/layout-editor-narrow-regime.md`: the app's phone rule is
		 * `.is-mobile input[type='text'] { width: 100% }` at (0,2,1), with no
		 * `number` counterpart, so these four keep their 5em on a phone only for
		 * as long as they are not text fields. Pinned, because a change to
		 * `addText` here would bring the backlog row back with nothing reporting it.
		 */
		const fields = (['col', 'row', 'width', 'height'] as const).map((key) =>
			control<HTMLInputElement>(harness, `pos-armour-${key}`),
		);
		expect(fields.map((field) => field.getAttribute('type'))).toEqual([
			'number',
			'number',
			'number',
			'number',
		]);
		expect(fields.every((field) => !field.matches("input[type='text']"))).toBe(true);
	});

	it('never touches the other components', async () => {
		const before = (await harness.stored()).components[1];
		type(control<HTMLInputElement>(harness, 'cfg-armour-key'), 'AC');
		await settle(harness.pane);
		expect((await harness.stored()).components[1]).toEqual(before);
	});
});

/*
 * A formula field says what the parser makes of what it holds
 * (`docs/features/formula-field-errors.md`).
 *
 * Both moments are asserted here because they answer different failures: the
 * render half is what a hand-edited layout file needs, and the commit half is
 * what a blur needs on a panel that persists without redrawing.
 */
describe('a formula field that will not parse', () => {
	/** A card holding an expression a hand edit could have left behind. */
	function broken(): Layout {
		return {
			name: 'Test sheet',
			columns: 12,
			components: [
				{
					id: 'armour',
					type: 'card',
					label: 'Armour class',
					position: { col: 1, row: 1, width: 2, height: 1 },
					derived: 'floor((value - 10) / 2',
					effective: 'value + mod.self',
				},
				{
					id: 'hit_points',
					type: 'pool',
					label: 'Hit points',
					position: { col: 3, row: 1, width: 4, height: 1 },
					reset: [{ trigger: 'Long rest', action: 'formula', to: 'max /' }],
				},
			] as unknown as Layout['components'],
			triggers: ['Long rest'],
		};
	}

	/** The message drawn under one field, or the empty string where there is none. */
	function problem(input: HTMLElement): string {
		return (
			input.parentElement?.querySelector('.sheetsmith-field-error')
				?.textContent ?? ''
		);
	}

	it('says so on the first paint of a stored expression', async () => {
		harness = await open(broken());
		const rewrites = writes(harness);
		control(harness, 'edit-armour').click();
		await settle(harness.pane);

		const input = control<HTMLInputElement>(harness, 'cfg-armour-derived');
		expect(input.classList.contains('sheetsmith-input-invalid')).toBe(true);
		expect(problem(input)).toBe('Expected ")" in formula.');
		// Drawing a form is not an edit: the message came from the model, not
		// from a commit this test provoked.
		expect(rewrites()).toBe(0);
	});

	it('says nothing about the field beside it, which parses', async () => {
		harness = await open(broken());
		control(harness, 'edit-armour').click();
		await settle(harness.pane);

		const input = control<HTMLInputElement>(harness, 'cfg-armour-effective');
		expect(input.classList.contains('sheetsmith-input-invalid')).toBe(false);
		expect(problem(input)).toBe('');
	});

	it('stores what was typed and says what is wrong with it', async () => {
		harness = await open();
		control(harness, 'edit-armour').click();
		await settle(harness.pane);

		const input = control<HTMLInputElement>(harness, 'cfg-armour-derived');
		type(input, '10 + value +');
		await settle(harness.pane);

		expect(problem(input)).toBe('Expected a value in formula.');
		expect(input.value).toBe('10 + value +');
		// The record, not only the DOM: a field that refuses what its own
		// checker refuses is one an author cannot type into, so the commit is
		// unchanged and the text is in the file.
		expect((await harness.stored()).components[0]).toMatchObject({
			derived: '10 + value +',
		});
	});

	it('clears the message when the expression is corrected', async () => {
		harness = await open(broken());
		control(harness, 'edit-armour').click();
		await settle(harness.pane);

		const input = control<HTMLInputElement>(harness, 'cfg-armour-derived');
		type(input, 'floor((value - 10) / 2)');
		await settle(harness.pane);

		expect(input.classList.contains('sheetsmith-input-invalid')).toBe(false);
		expect(problem(input)).toBe('');
		expect((await harness.stored()).components[0]).toMatchObject({
			derived: 'floor((value - 10) / 2)',
		});
	});

	it('clears the message when the field is emptied', async () => {
		// Blank is a state the component reads rather than a hole: a Card with
		// no derived formula publishes its stored value.
		harness = await open(broken());
		control(harness, 'edit-armour').click();
		await settle(harness.pane);

		const input = control<HTMLInputElement>(harness, 'cfg-armour-derived');
		type(input, '   ');
		await settle(harness.pane);

		expect(problem(input)).toBe('');
		expect((await harness.stored()).components[0]).not.toHaveProperty('derived');
	});

	it('reaches a reset binding too, which was this feature\'s largest cut', async () => {
		/*
		 * `reset.*.to` was reserved for the pass over `reset-field.ts` and
		 * `modifier-definitions-field.ts` so that its required rule and its
		 * parse rule would arrive together
		 * (`docs/features/reset-and-modifier-render-validation.md`). This case
		 * asserted the cut and now asserts that it was taken: the pane is what
		 * proves the two fields say the same thing about the same expression,
		 * since each module's own file drives only its own.
		 */
		harness = await open(broken());
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);

		const input = control<HTMLInputElement>(harness, 'reset-to-hit_points-0');
		expect(input.value).toBe('max /');
		expect(input.classList.contains('sheetsmith-input-invalid')).toBe(true);
		expect(problem(input)).toBe('Expected a value in formula.');
	});
});

describe('a field shown only under a condition', () => {
	beforeEach(async () => {
		harness = await open();
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
	});

	it('is shown while the controlling key is absent and defaults to the match', async () => {
		// `max` is visible when maxSource is 'calculated', which is the first
		// option and therefore omitted from the config. The condition has to be
		// met by the absence, or a field could only ever be hidden in the
		// ordinary case — the opposite of what a default is for.
		expect((await harness.stored()).components[1]).not.toHaveProperty('maxSource');
		expect(has(harness, 'cfg-hit_points-max')).toBe(true);
	});

	it('is hidden once the controlling key says otherwise', async () => {
		choose(
			control<HTMLSelectElement>(harness, 'cfg-hit_points-maxSource'),
			'character',
		);
		await settle(harness.pane);
		expect(has(harness, 'cfg-hit_points-max')).toBe(false);
	});
});

describe('the reset binding', () => {
	// Asked of the component through `applyReset`, never inferred from its
	// type. The editor knowing that a Pool can be restored and a Card cannot
	// is exactly the coupling the component contract exists to prevent.

	it('is offered to a component that can act on a reset', async () => {
		harness = await open();
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
		// The heading carries a count badge, so match its start.
		expect(groups(harness).some((t) => t.startsWith('Resets on'))).toBe(true);
	});

	it('is never offered to one that holds no state', async () => {
		// A binding on a component with nothing to restore is a control that
		// does nothing, which is worse than a missing one: it tells the layout
		// author they have configured something.
		harness = await open();
		control(harness, 'edit-armour').click();
		await settle(harness.pane);
		expect(groups(harness).some((t) => t.startsWith('Resets on'))).toBe(false);
	});
});

/*
 * The convention every control on this tab follows, held over the whole catalog
 * rather than one component at a time.
 *
 * `settings.ts` restores focus across a redraw by reading
 * `data-sheetsmith-focus` off whatever was focused, so a control without one is
 * a control focus falls off — and the boolean fields were exactly that for as
 * long as no boolean redrew the tab. Found by hand, on one field, after the
 * redraw arrived. It is mechanically checkable, so it is checked.
 */
describe('every control in a component form is addressable', () => {
	/** One component of every registered type, so a new one is covered on arrival. */
	function everyType(): Layout {
		return {
			name: 'Catalog',
			columns: 12,
			components: listComponentTypes().map((type, index) => ({
				id: `c${index}`,
				type,
				label: `C${index}`,
				position: { col: 1, row: index + 1, width: 2, height: 1 },
			})),
			triggers: ['Long rest'],
		};
	}

	it.each(listComponentTypes().map((type, index) => [type, index] as const))(
		'gives every field of a "%s" form a focus token',
		async (_type, index) => {
			harness = await open(everyType());
			control(harness, `edit-c${index}`).click();
			await settle(harness.pane);

			const form = harness.container.querySelector('.sheetsmith-component-form');
			expect(form).not.toBeNull();
			const fields = Array.from(
				(form as HTMLElement).querySelectorAll('input, select, textarea'),
			);
			// A form the query stopped finding would pass by iterating nothing.
			expect(fields.length).toBeGreaterThan(3);

			const bare = fields.filter((el) => {
				const host = el as HTMLElement;
				// On the control, or on the wrapper that actually takes focus.
				// Obsidian's toggle is a focusable `.checkbox-container` div around
				// an invisible checkbox, and the stub makes the input itself that
				// element — so requiring it on the input would describe the stub
				// rather than the app, and pass while the app kept losing focus.
				return (
					host.dataset.sheetsmithFocus === undefined &&
					host.parentElement?.dataset.sheetsmithFocus === undefined
				);
			});
			expect(
				bare.map(
					(el) =>
						`${el.tagName} ${el.getAttribute('aria-label') ?? el.getAttribute('placeholder') ?? ''}`,
				),
			).toEqual([]);
		},
	);
});

describe("the layout's own settings", () => {
	beforeEach(async () => {
		harness = await open(furnished());
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
	});

	it('draws the grid, the library, the triggers and the bonus types together', () => {
		// The function library's own header asked for this: below the component
		// forms, "the definitions are a scroll away from the formulas calling
		// them, which is a side panel's job to fix". The bonus types sit beside
		// the library because they are the same category — the layout's own
		// vocabulary, shared by every component using it (SPEC §5).
		expect(has(harness, 'layout-columns')).toBe(true);
		expect(
			harness.container.querySelector('.sheetsmith-function-library'),
		).not.toBeNull();
		expect(
			harness.container.querySelector('.sheetsmith-trigger-list'),
		).not.toBeNull();
		expect(
			harness.container.querySelector('.sheetsmith-modifier-types'),
		).not.toBeNull();
	});

	it('reads the bonus types back without waiting for a change event', async () => {
		// The third field on this panel, and `commitPending` has to read all
		// three: `||` over the commits would short-circuit past the later ones
		// whenever an earlier one changed, which is how a list gets lost.
		const types = control<HTMLTextAreaElement>(harness, 'modifier-types');
		types.value = 'item\nstatus';
		await settle(harness.pane);
		expect((await harness.stored()).modifierTypes).toEqual(['item', 'status']);
	});

	it('reads all three fields back, not only the first one that changed', async () => {
		const triggers = control<HTMLTextAreaElement>(harness, 'trigger-list');
		const library = control<HTMLTextAreaElement>(harness, 'function-library');
		const types = control<HTMLTextAreaElement>(harness, 'modifier-types');
		triggers.value = 'Long rest\nShort rest';
		library.value = 'double(n) = n * 2';
		types.value = 'item';
		await settle(harness.pane);

		const stored = await harness.stored();
		expect(stored.triggers).toEqual(['Long rest', 'Short rest']);
		expect(stored.functions).toEqual(['double(n) = n * 2']);
		expect(stored.modifierTypes).toEqual(['item']);
	});

	it('leaves the key absent where the list is cleared', async () => {
		// An absent key stays absent, so a layout that never wanted bonus types
		// does not grow one on first save.
		const types = control<HTMLTextAreaElement>(harness, 'modifier-types');
		types.value = 'item';
		await settle(harness.pane);
		types.value = '';
		types.dispatchEvent(new Event('change'));
		await settle(harness.pane);
		expect('modifierTypes' in (await harness.stored())).toBe(false);
	});

});

describe('a Record set with its field names shown', () => {
	/** One list, with the strip off. */
	function listed(): Layout {
		return {
			name: 'Listed sheet',
			components: [
				{
					id: 'traits',
					type: 'record-set',
					label: 'Traits',
					position: { col: 1, row: 1, width: 7, height: 3 },
					fields: [{ key: 'Uses', type: 'number' }],
				} as unknown as ComponentConfig,
			],
			triggers: [],
		};
	}

	it('offers the setting in Appearance, and writes it only while it is on', async () => {
		const harness = await open(listed());
		control(harness, 'edit-traits').click();
		await settle(harness.pane);

		// Offered beside **Hide the heading**, the other Appearance toggle.
		const name = 'Field names over the list';
		expect(checkbox(harness, name).checked).toBe(false);
		expect(checkbox(harness, 'Hide the heading')).toBeTruthy();

		toggle(checkbox(harness, name), true);
		await settle(harness.pane);
		expect((await harness.stored()).components[0]).toMatchObject({
			fieldHeadings: true,
		});

		// Back to the default: the key goes rather than saying `false`, so an
		// author turning it off leaves a layout the way it was before they turned it on.
		toggle(checkbox(harness, name), false);
		await settle(harness.pane);
		expect((await harness.stored()).components[0]).not.toHaveProperty(
			'fieldHeadings',
		);
	});
});

describe('a layout that omits its column count', () => {
	/** No `columns` key at all, which is a layout the parser accepts. */
	function bare(): Layout {
		return {
			name: 'Bare sheet',
			components: [
				{
					id: 'armour',
					type: 'card',
					label: 'Armour class',
					position: { col: 1, row: 1, width: 2, height: 1 },
				},
			],
			triggers: [],
		};
	}

	beforeEach(async () => {
		harness = await open(bare());
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
	});

	it('still omits it after the field has been shown and set back to the default', async () => {
		// The `options: []` and `children: []` trap a third time. An absent
		// `columns` has to stay absent through a round trip, so a value matching
		// the default deletes the key rather than writing `"columns": 12`.
		expect(control<HTMLInputElement>(harness, 'layout-columns').value).toBe(
			'12',
		);
		type(control<HTMLInputElement>(harness, 'layout-columns'), '12');
		await settle(harness.pane);
		expect(Object.keys(await harness.stored())).not.toContain('columns');
	});

	it('shows an inline error for a count below one, rather than persisting it', async () => {
		// `parseLayout` refuses anything that is not a positive integer, so
		// letting this through would have `persist` refuse the whole file with a
		// notice and drop the edit — an error about the layout, on a keystroke.
		const input = control<HTMLInputElement>(harness, 'layout-columns');
		type(input, '0');
		await settle(harness.pane);

		expect(input.classList.contains('sheetsmith-input-invalid')).toBe(true);
		expect(Object.keys(await harness.stored())).not.toContain('columns');
	});
});

describe('the panel says what it is configuring', () => {
	/*
	 * The one thing tying the two columns together when the tree has scrolled
	 * away. A form under its own row needed no title; a panel beside a tree does,
	 * and without it the identity of what is being edited lives in the contents
	 * of a text field.
	 */
	it('heads a component form with the component, not only the label field', async () => {
		harness = await open(furnished());
		control(harness, 'edit-defences').click();
		await settle(harness.pane);

		const panel = harness.container.querySelector(
			'.sheetsmith-editor-panel',
		) as HTMLElement;
		const heading = panel.querySelector('.setting-item-heading');
		expect(panelHeading(harness)).toBe('Defences');
		// Above the reference line and the fields, which is what makes it a title
		// rather than another row.
		expect(panel.querySelector('.sheetsmith-component-form')?.firstElementChild)
			.toBe(heading);
	});

	it('heads the layout\'s own settings too', async () => {
		harness = await open(furnished());
		expect(panelHeading(harness)).toBe('Layout');
	});

	it('follows a rename, so the title is never the old name', async () => {
		harness = await open(furnished());
		control(harness, 'edit-defences').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'label-defences'), 'Saves');
		await settle(harness.pane);

		expect(panelHeading(harness)).toBe('Saves');
	});
});

describe('the panel says what a component publishes', () => {
	it('lists every name as a chip rather than the bare id', async () => {
		const harness = await open({
			name: 'Test sheet',
			columns: 12,
			components: [
				{
					id: 'abilities',
					type: 'card-set',
					label: 'Abilities',
					entries: [
						{ key: 'STR', name: 'Strength' },
						{ key: 'DEX', name: 'Dexterity' },
					],
					position: { col: 1, row: 1, width: 4, height: 1 },
				} as unknown as ComponentConfig,
			],
			functions: [],
			triggers: [],
		});
		control(harness, 'edit-abilities').click();
		await tick();
		const chips = Array.from(
			harness.container.querySelectorAll('.sheetsmith-published-name code'),
		).map((code) => code.textContent);
		expect(chips).toEqual([
			'abilities.STR',
			'.value',
			'mod.',
			'abilities.DEX',
			'.value',
			'mod.',
		]);
	});

	it('teaches no name as a placeholder pattern anywhere in the pane', async () => {
		/*
		 * The copy budget this feature relieves (`SPEC` §13): the panel used to
		 * spell the grammar as `"<component id>.<column key>"` under the list
		 * where a key is typed, leaving the reader to substitute two placeholders
		 * to get a string they could have copied. The inventory shows the real
		 * names, so the pattern goes.
		 */
		const harness = await open({
			name: 'Test sheet',
			columns: 12,
			components: [
				{
					id: 'inventory',
					type: 'table',
					label: 'Inventory',
					rows: [{ label: 'Sword', key: 'sword' }],
					columns: [
						{ key: 'Weight', type: 'number', total: true },
						{ key: 'Worn', type: 'toggle', publish: true },
					],
					position: { col: 1, row: 1, width: 6, height: 2 },
				} as unknown as ComponentConfig,
			],
			functions: [],
			triggers: [],
		});
		control(harness, 'edit-inventory').click();
		await tick();
		const text = harness.container.textContent ?? '';
		expect(text).not.toContain('"<component id>.');
		// The pattern in *either* spelling now, since the two clauses the guard
		// above cannot see were the last places it appeared as UI copy.
		expect(text).not.toContain('<component id>');
		expect(text).toContain(
			'A total is a name formulas read, so a totalled column\'s key is letters, digits and underscores, where a column without a total may be headed anything.',
		);
		expect(text).toContain(
			'A published column gives every row below a name of its own, so a formula elsewhere on the sheet can read that row.',
		);
		/*
		 * The third trim, and one the `not.toContain` guard above cannot catch: it
		 * removed a `sum(<component id>, <expression>)` clause, which carries
		 * neither the leading quote nor the trailing dot that guard matches on.
		 * Only reading the sentence proves it went, and it now names the functions
		 * bare, as an author types them. The fourth went with the whole clause it
		 * sat in, when the columns help moved its detail to the Table page
		 * (`docs/features/config-field-descriptions.md`).
		 */
		expect(text).toContain(
			'so read those rows with a column total or with sum() and count().',
		);
		expect(text).not.toContain('sum(<');
	});
});

describe('a label another component already holds', () => {
	beforeEach(async () => {
		// `nested()` holds "Armour class" inside a Group, one level down from
		// the Pool the label is typed on.
		harness = await open(nested());
		control(harness, 'edit-hit_points').click();
		await settle(harness.pane);
	});

	it('is refused at the field when a container\'s child holds it, and nothing is written', async () => {
		const wrote = writes(harness);
		const input = control<HTMLInputElement>(harness, 'label-hit_points');
		type(input, 'Armour class');
		await settle(harness.pane);
		expect(wrote()).toBe(0);
		expect(input.parentElement?.querySelector('.sheetsmith-field-error')?.textContent).toBe(
			'Another component already uses this label.',
		);
		expect((await harness.stored()).components[1]?.label).toBe('Hit points');
	});

	it('is the parser\'s own rule, so the field and the parse agree', () => {
		/*
		 * The field asks `labelTaken`, and `parseLayout`'s duplicate check reads
		 * the same walk: one fixture, both answers. The field once checked the top
		 * level alone, which passed this label and left the pane holding a layout
		 * the parse refused (`docs/features/unsaveable-layout.md` §1).
		 */
		const layout = nested();
		const pool = layout.components[1]!;
		expect(labelTaken(layout.components, 'Armour class', pool)).toBe(true);
		expect(labelTaken(layout.components, 'Hit points', pool)).toBe(false);
		pool.label = 'Armour class';
		expect(() => parseLayout(serialiseLayout(layout))).toThrow(
			'Duplicate component label "Armour class".',
		);
	});
});

describe('a select holding a value outside its choices', () => {
	/*
	 * A hand-edited layout can hold a word no select offers. It is shown and
	 * reported rather than snapped to the first choice, which said the layout
	 * held something it did not (`docs/features/form-tint-colour.md`, Errors).
	 */
	const strayLayout = (tint: string, direction = 'horizontal'): Layout =>
		parseLayout(
			JSON.stringify({
				name: 'Stray selects',
				columns: 12,
				components: [
					{
						id: 'forms',
						type: 'stat-block',
						label: 'Wild Shape',
						position: { col: 1, row: 1, width: 6, height: 4 },
						fields: [{ key: 'Active', type: 'toggle' }],
						exclusive: 'Active',
						tint,
					},
					{
						id: 'abilities',
						type: 'card-set',
						label: 'Abilities',
						position: { col: 7, row: 1, width: 6, height: 1 },
						entries: [{ key: 'STR' }],
						direction,
					},
				],
			}),
		);

	// The tint field names its options, so it says so in the sheet's own phrase;
	// a select that names none keeps the generic one (Card set's, below).
	const MESSAGE = '"brown" is not a tint color. Choose one to replace it.';

	it('shows the stored word as a disabled, selected option, with the message under it', async () => {
		harness = await open(strayLayout('brown'));
		const counted = writes(harness);
		control(harness, 'edit-forms').click();
		await settle(harness.pane);

		const select = control<HTMLSelectElement>(harness, 'cfg-forms-tint');
		expect(select.value).toBe('brown');
		const held = Array.from(select.options).find((option) => option.value === 'brown');
		expect(held?.disabled).toBe(true);
		expect(held?.selected).toBe(true);
		expect(select.classList.contains('sheetsmith-input-invalid')).toBe(true);
		expect(select.parentElement?.textContent).toContain(MESSAGE);
		// Nothing is written until the author chooses.
		expect(counted()).toBe(0);
		expect((await harness.stored()).components[0]).toMatchObject({ tint: 'brown' });

		await harness.redraw();
		const again = control<HTMLSelectElement>(harness, 'cfg-forms-tint');
		expect(again.parentElement?.textContent).toContain(MESSAGE);
	});

	it('takes the first choice as a change, removing the key and the message', async () => {
		harness = await open(strayLayout('brown'));
		control(harness, 'edit-forms').click();
		await settle(harness.pane);

		choose(control<HTMLSelectElement>(harness, 'cfg-forms-tint'), 'accent');
		await settle(harness.pane);

		expect((await harness.stored()).components[0]).not.toHaveProperty('tint');
		const select = control<HTMLSelectElement>(harness, 'cfg-forms-tint');
		expect(select.parentElement?.textContent).not.toContain(MESSAGE);
		expect(select.classList.contains('sheetsmith-input-invalid')).toBe(false);
		expect(Array.from(select.options).some((option) => option.disabled)).toBe(false);
	});

	it('shows neither for a value among its choices', async () => {
		harness = await open(strayLayout('green'));
		control(harness, 'edit-forms').click();
		await settle(harness.pane);

		const select = control<HTMLSelectElement>(harness, 'cfg-forms-tint');
		expect(select.value).toBe('green');
		expect(Array.from(select.options).map((option) => option.value)).toEqual([
			'accent',
			'red',
			'orange',
			'yellow',
			'green',
			'cyan',
			'blue',
			'purple',
			'pink',
		]);
		expect(select.parentElement?.querySelector('.sheetsmith-field-error')).toBeNull();
	});

	it('reports a word the choices hold only in another case, as the sheet does', async () => {
		// The editor's copy of the stray predicate; the Stat block's is driven over
		// the same `Green` in `stat-block.test.ts`, so the two cannot drift apart.
		harness = await open(strayLayout('Green'));
		control(harness, 'edit-forms').click();
		await settle(harness.pane);
		const select = control<HTMLSelectElement>(harness, 'cfg-forms-tint');
		expect(select.value).toBe('Green');
		expect(select.parentElement?.textContent).toContain(
			'"Green" is not a tint color. Choose one to replace it.',
		);
	});

	it("reports another component's broken select the same way", async () => {
		harness = await open(strayLayout('green', 'diagonal'));
		const counted = writes(harness);
		control(harness, 'edit-abilities').click();
		await settle(harness.pane);

		const select = control<HTMLSelectElement>(harness, 'cfg-abilities-direction');
		expect(select.value).toBe('diagonal');
		expect(select.parentElement?.textContent).toContain(
			'"diagonal" is not one of the choices. Choose one to replace it.',
		);
		expect(counted()).toBe(0);

		choose(select, 'vertical');
		await settle(harness.pane);
		expect((await harness.stored()).components[1]).toMatchObject({ direction: 'vertical' });
	});
});

describe("a select whose options carry labels (docs/features/config-field-descriptions.md)", () => {
	/*
	 * Fit's menu says the words its description explains, Fitted, Cropped and
	 * Stretched, while the layout keeps storing `contain`, `cover` and `stretch`:
	 * the label is the option's text and the stored word stays its value.
	 */
	const pictures = (fit?: string): Layout =>
		parseLayout(
			JSON.stringify({
				name: 'Pictures',
				columns: 12,
				components: [
					{
						id: 'portrait',
						type: 'image',
						label: 'Portrait',
						position: { col: 1, row: 1, width: 4, height: 4 },
						...(fit === undefined ? {} : { fit }),
					},
					{
						id: 'header',
						type: 'passport',
						label: 'Header',
						position: { col: 5, row: 1, width: 8, height: 2 },
					},
				],
			}),
		);

	it.each([
		['portrait', 'image'],
		['header', 'passport'],
	])('shows %s (%s) Fit as Fitted, Cropped and Stretched', async (id) => {
		harness = await open(pictures());
		control(harness, `edit-${id}`).click();
		await settle(harness.pane);
		const select = control<HTMLSelectElement>(harness, `cfg-${id}-fit`);
		expect(Array.from(select.options).map((option) => [option.value, option.textContent])).toEqual([
			['contain', 'Fitted'],
			['cover', 'Cropped'],
			['stretch', 'Stretched'],
		]);
		expect(select.value).toBe('contain');
	});

	it.each([
		['portrait', 0],
		['header', 1],
	])('stores the option, not its label, on %s', async (id, at) => {
		harness = await open(pictures());
		control(harness, `edit-${id}`).click();
		await settle(harness.pane);
		choose(control<HTMLSelectElement>(harness, `cfg-${id}-fit`), 'cover');
		await settle(harness.pane);
		expect((await harness.stored()).components[at]).toMatchObject({ fit: 'cover' });

		choose(control<HTMLSelectElement>(harness, `cfg-${id}-fit`), 'contain');
		await settle(harness.pane);
		expect((await harness.stored()).components[at]).not.toHaveProperty('fit');
	});

	/*
	 * Every other select that once showed its stored words, each now in the
	 * words its description uses: a value, then the label the menu shows.
	 */
	const menus: Layout = parseLayout(
		JSON.stringify({
			name: 'Menus',
			columns: 12,
			components: [
				{ id: 'hp', type: 'pool', label: 'Hit points', position: { col: 1, row: 1, width: 4, height: 1 } },
				{ id: 'clock', type: 'track', label: 'Clock', count: '4', position: { col: 5, row: 1, width: 4, height: 1 } },
				{
					id: 'abilities',
					type: 'card-set',
					label: 'Abilities',
					entries: [{ key: 'STR' }],
					sizing: 'fixed',
					position: { col: 1, row: 2, width: 6, height: 1 },
				},
				{
					id: 'forms',
					type: 'stat-block',
					label: 'Wild Shape',
					fields: [{ key: 'Active', type: 'toggle' }],
					exclusive: 'Active',
					position: { col: 1, row: 3, width: 6, height: 4 },
				},
			],
		}),
	);
	const capital = (word: string): [string, string] => [word, word.charAt(0).toUpperCase() + word.slice(1)];

	it.each([
		['hp', 'maxSource', ['calculated', 'character']],
		['clock', 'sense', ['progress', 'harm']],
		['abilities', 'direction', ['horizontal', 'vertical']],
		['abilities', 'sizing', ['fill', 'fixed']],
		['abilities', 'align', ['start', 'center', 'end']],
		['abilities', 'labelAlign', ['auto', 'start', 'center', 'end']],
		['forms', 'tint', ['accent', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink']],
	])('shows %s %s in its own words over the stored ones', async (id, key, stored) => {
		harness = await open(menus);
		control(harness, `edit-${id}`).click();
		await settle(harness.pane);
		const select = control<HTMLSelectElement>(harness, `cfg-${id}-${key}`);
		expect(Array.from(select.options).map((option) => [option.value, option.textContent])).toEqual(
			stored.map(capital),
		);
	});

	it("stores a labelled menu's option on a select other than Fit", async () => {
		harness = await open(menus);
		control(harness, 'edit-hp').click();
		await settle(harness.pane);
		choose(control<HTMLSelectElement>(harness, 'cfg-hp-maxSource'), 'character');
		await settle(harness.pane);
		expect((await harness.stored()).components[0]).toMatchObject({ maxSource: 'character' });
	});

	it('shows a stored word outside the choices as itself', async () => {
		harness = await open(pictures('fill'));
		control(harness, 'edit-portrait').click();
		await settle(harness.pane);
		const select = control<HTMLSelectElement>(harness, 'cfg-portrait-fit');
		expect(select.value).toBe('fill');
		expect(select.selectedOptions[0]?.textContent).toBe('fill');
	});
});

describe('modifier groups in the pane (docs/features/table-row-modifier-target.md D12)', () => {
	const at = (col: number) => ({ col, row: 1, width: 2, height: 2 });
	const layout: Layout = {
		name: 'Groups',
		modifierGroups: [
			{ name: 'save', label: 'Saving throws' },
			{ name: 'attack', label: 'Attacks' },
			{ name: 'dc', label: 'Defences' },
		],
		components: [
			{
				id: 'saves',
				type: 'table',
				label: 'Saves',
				position: at(1),
				groups: ['save', 'saves_typo'],
				rows: [
					{ label: 'Strength', key: 'str' },
					{ label: 'Dexterity', key: 'dex' },
				],
				columns: [{ key: 'Bonus', type: 'computed', formula: 'mod.self', publish: true }],
			},
			{
				id: 'attacks',
				type: 'table',
				label: 'Attacks',
				position: at(3),
				openRows: true,
				groups: ['attack'],
				columns: [{ key: 'Hit', type: 'computed', formula: 'mod.self', publish: true }],
			},
			{
				id: 'unpublished',
				type: 'table',
				label: 'Unpublished',
				position: at(5),
				groups: ['save', 'unpublished_typo'],
				rows: [{ label: 'Wisdom' }],
				columns: [{ key: 'Bonus', type: 'number' }],
			},
		] as unknown as ComponentConfig[],
	};

	it('counts each group\'s members, says which have none, and names what only character rows join', async () => {
		harness = await open(layout);
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
		const lines = Array.from(harness.container.querySelectorAll('.sheetsmith-group-members')).map((line) => [
			line.firstElementChild?.textContent,
			line.lastElementChild?.textContent,
			line.lastElementChild?.getAttribute('title') ?? null,
		]);
		expect(lines).toEqual([
			// Each member's full breadcrumb, the row a reader sees, never its key.
			['Saving throws', '2 values', 'Saves · Strength, Saves · Dexterity'],
			['Attacks', 'Only rows a character adds to Attacks are in this group.', null],
			['Defences', 'No value is in this group yet.', null],
		]);
		expect(control<HTMLTextAreaElement>(harness, 'modifier-groups').value).toBe(
			'save: Saving throws\nattack: Attacks\ndc: Defences',
		);
	});

	it('writes the list back as entries, a line with no colon its own label', async () => {
		harness = await open(layout);
		control(harness, `edit-${SHEET_DESTINATION}`).click();
		await settle(harness.pane);
		const field = control<HTMLTextAreaElement>(harness, 'modifier-groups');
		field.value = 'save: Saving throws\ncheck';
		field.dispatchEvent(new Event('change'));
		await settle(harness.pane);
		expect((await harness.stored()).modifierGroups).toEqual([
			{ name: 'save', label: 'Saving throws' },
			{ name: 'check', label: 'check' },
		]);
	});

	it("reports a component's undeclared group, and a table with no published column", async () => {
		harness = await open(layout);
		control(harness, 'edit-saves').click();
		await settle(harness.pane);
		expect(harness.container.textContent).toContain(
			'"saves_typo" is not a modifier group this layout declares. Choose one it does, or add it under Modifier groups.',
		);
		control(harness, 'edit-unpublished').click();
		await settle(harness.pane);
		expect(harness.container.textContent).toContain(
			'Choose a column to publish, so a group has a value on each row to reach.',
		);
		// Read off the configuration, so a table publishing nothing still names its typo.
		expect(harness.container.textContent).toContain('"unpublished_typo" is not a modifier group this layout declares.');
	});
});

describe('a short label (docs/features/published-name-labels.md)', () => {
	const at = (col: number) => ({ col, row: 1, width: 1, height: 2 });
	const layout: Layout = {
		name: 'Shorts',
		components: [
			{ id: 'armour', type: 'card', label: 'Armor class', position: at(1) },
			{ id: 'hp', type: 'pool', label: 'Hit points', position: at(2), max: '10' } as ComponentConfig,
			{
				id: 'abilities',
				type: 'card-set',
				label: 'Abilities',
				position: at(3),
				entries: [{ key: 'STR', name: 'Strength' }],
			} as ComponentConfig,
			{
				id: 'saves',
				type: 'table',
				label: 'Saving throws',
				position: at(4),
				rows: [{ label: 'Strength', key: 'str' }],
				columns: [{ key: 'Bonus', type: 'number', publish: true }],
			} as ComponentConfig,
			{ id: 'about', type: 'group', label: 'About', position: at(5) },
			{ id: 'backstory', type: 'rich-text', label: 'Backstory', position: at(6) },
			{ id: 'portrait', type: 'image', label: 'Portrait', position: at(7) },
		],
	};

	async function select(id: string): Promise<void> {
		harness = await open(layout);
		control(harness, `edit-${id}`).click();
		await settle(harness.pane);
	}

	it.each(['armour', 'hp', 'abilities', 'saves'])('offers Short label under Label on %s, which publishes a name', async (id) => {
		await select(id);
		const names = Array.from(harness.container.querySelectorAll('.setting-item-name')).map((el) => el.textContent);
		expect(names.indexOf('Short label')).toBe(names.indexOf('Label') + 1);
	});

	it.each(['about', 'backstory', 'portrait'])('offers no Short label on %s, which publishes nothing', async (id) => {
		await select(id);
		expect(has(harness, 'short-label-' + id)).toBe(false);
	});

	it('stores what is typed trimmed, and removes the key when it is cleared', async () => {
		await select('armour');
		type(control<HTMLInputElement>(harness, 'short-label-armour'), '  AC ');
		await settle(harness.pane);
		expect((await harness.stored()).components[0]?.short).toBe('AC');
		type(control<HTMLInputElement>(harness, 'short-label-armour'), '   ');
		await settle(harness.pane);
		expect('short' in ((await harness.stored()).components[0] ?? {})).toBe(false);
	});

	it('draws a Short input on each entry and row, with one footnote under the list', async () => {
		await select('abilities');
		const short = harness.container.querySelector<HTMLInputElement>('.sheetsmith-detail-field-short input');
		// Named for the entry as its other controls are, by its key (`Remove STR`).
		expect(short?.getAttribute('aria-label')).toBe('Short label for STR');
		const notes = Array.from(harness.container.querySelectorAll('.sheetsmith-entry-footnote')).filter((note) =>
			note.textContent?.startsWith('Short is'),
		);
		expect(notes).toHaveLength(1);
		// A Card set's card draws the key, so its list says so; a Table's does not.
		expect(notes[0]?.textContent?.endsWith('Formulas and notes never read it. The card shows the key.')).toBe(true);
		if (short === null) throw new Error('no Short input');
		type(short, 'STR');
		await settle(harness.pane);
		const stored = (await harness.stored()).components[2] as unknown as { entries: { short?: string }[] };
		expect(stored.entries[0]?.short).toBe('STR');

		await select('saves');
		expect(harness.container.querySelector('.sheetsmith-detail-field-short input')?.getAttribute('aria-label')).toBe(
			'Short label for Strength',
		);
		expect(harness.container.textContent).not.toContain('The card shows the key.');
	});
});
