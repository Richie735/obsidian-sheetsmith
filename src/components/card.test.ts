// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { card, CardConfig, CardOption } from './card';
import { outcomeView } from '../test/modifier-views';
import {
	FieldValue,
	ModifierBreakdown,
	ModifierLine,
	ModifierOutcome,
	RenderContext,
} from '../types';
import { sampleOf } from '../test/sample';
import { hoverClip, setClip } from '../test/clipped';
import { closePopover } from '../ui/popover';
import { refitHeadline } from '../ui/headline-fit';
import { cancel, fingerPass, fingerTap, pressDown, pressToFocus, release } from '../test/pointer';
import { table, TableConfig } from './table';
import { buildSheet, ReadComponent } from '../formula/sheet';
import {
	makeFieldExplainer,
	makeFieldResolver,
	resolveFormulaFields,
} from '../formula/resolve';
import { Layout } from '../parse/layout';
import { faceOf } from '../test/select-face';
import { PUBLISHED_ATTRIBUTE } from './compare-part';
import { NAME_ATTRIBUTE } from './modifier-breakdown';

const config: CardConfig = {
	id: 'armour-class',
	type: 'card',
	label: 'Armour class',
	position: { col: 1, row: 1, width: 2, height: 1 },
	key: 'AC',
};

const BODY = '\n```sheet\nAC: 15\nnote: chain mail, shield\n```\n';

/**
 * Stub resolver behaving like "10 + value", including the engine's refusal
 * to hand back NaN or Infinity: a draft that is not a number fails to
 * resolve rather than resolving to nonsense.
 */
const tenPlus = (field: string, scope: Readonly<Record<string, FieldValue>>) => {
	if (field !== 'derived' || typeof scope.value !== 'string') return null;
	const parsed = Number(scope.value);
	return Number.isFinite(parsed) ? 10 + parsed : null;
};

const context: RenderContext = {
	resolved: {},
	resolveField: tenPlus,
	onChange: () => undefined,
};

const render = (
	overrides: Partial<CardConfig> = {},
	data: { value?: string; note?: string } | null = { value: '15' },
	ctx: Partial<RenderContext> = {},
) => {
	const el = document.createElement('div');
	card.render(el, { ...config, ...overrides }, data, { ...context, ...ctx });
	return el;
};

const inputs = (el: HTMLElement) => ({
	value: el.querySelector<HTMLInputElement>('.sheetsmith-card-input'),
	note: el.querySelector<HTMLInputElement>('.sheetsmith-card-note-input'),
});

describe('card.read', () => {
	it('reads the value under the configured key, and the note', () => {
		expect(card.read(BODY, config)).toEqual({
			ok: true,
			data: { value: '15', note: 'chain mail, shield' },
		});
	});

	it('defaults to the "value" key when the layout names none', () => {
		const { key: _key, ...unkeyed } = config;
		expect(card.read('\n```sheet\nvalue: 30\n```\n', unkeyed as CardConfig)).toEqual({
			ok: true,
			data: { value: '30' },
		});
	});

	it('treats a section with no sheet block as empty, not malformed', () => {
		expect(card.read('\nProse only.\n', config)).toEqual({
			ok: true,
			data: null,
		});
	});

	it('reports a key it cannot store, rather than writing a broken block', () => {
		for (const key of ['a: b', 'note']) {
			const result = card.read(BODY, { ...config, key });
			expect(result.ok).toBe(false);
		}
	});

	it('leaves entries under other keys alone', () => {
		const body = '\n```sheet\nAC: 15\nLUCK: 3\n```\n';
		const read = card.read(body, config);
		if (!read.ok || read.data === null) throw new Error('expected data');
		expect(card.write(read.data, body, config)).toBe(body);
	});
});

describe('card.write', () => {
	it('round-trips unchanged data byte for byte', () => {
		const read = card.read(BODY, config);
		if (!read.ok || read.data === null) throw new Error('expected data');
		expect(card.write(read.data, BODY, config)).toBe(BODY);
	});

	it('rewrites only the field the edit reported', () => {
		expect(card.write({ value: '17' }, BODY, config)).toBe(
			BODY.replace('AC: 15', 'AC: 17'),
		);
		expect(card.write({ note: 'plate' }, BODY, config)).toBe(
			BODY.replace('note: chain mail, shield', 'note: plate'),
		);
	});

	it('creates a fresh section body when none exists', () => {
		expect(card.write({ value: '15' }, null, config)).toBe(
			'\n```sheet\nAC: 15\n```\n',
		);
	});
});

describe('card.sample', () => {
	it('fills the author\'s own key, and the note line under it', () => {
		const body = sampleOf(card, config);
		const read = card.read(body, config);
		if (!read.ok || read.data === null) throw new Error('expected data');
		// The key is the layout's; only the value is this component's (§2).
		expect(body).toContain('AC: ');
		expect(Number(read.data.value)).toBeGreaterThan(1);
		expect(read.data.note).toBeTruthy();
		// Filler at a glance, so nobody mistakes a preview for their own data.
		expect(read.data.note).toMatch(/^Note \d+$/);
	});

	it('gives two cards under different ids two different numbers', () => {
		/*
		 * A card sees only its own config, so an unseeded sample makes every plain
		 * Card in a layout hold the first number of the sequence — and six cards
		 * all reading 14 is exactly what `floor((value - 10) / 2)` cannot be judged
		 * against. Keyed to `id` rather than `label`, so renaming a component does
		 * not repaint the canvas under an author mid-edit.
		 */
		const one = sampleOf(card, { ...config, id: 'armour_class' });
		const two = sampleOf(card, { ...config, id: 'initiative' });
		expect(one).not.toBe(two);
		// Renaming is not a repaint: same id, same filler.
		expect(sampleOf(card, { ...config, id: 'armour_class', label: 'AC' })).toBe(one);
	});

	it('leaves the note out where the layout hides it', () => {
		// Filling a line the sheet does not draw would be sampling a card
		// nobody sees; the card's own note is usually its widest thing, so
		// where it *is* drawn the sample has to fill it.
		expect(sampleOf(card, { ...config, hideNote: true })).not.toContain('note:');
		expect(sampleOf(card, config)).toContain('note:');
	});

	it('samples a dropdown\'s own choice rather than a number', () => {
		const options: CardOption[] = [{ value: 'lawful' }, { value: 'neutral' }];
		const body = sampleOf(card, { ...config, options });
		expect(body).toContain('AC: lawful');
		// And it is a value the menu can round-trip: a stored value the list
		// has no line for is a state no character can be in.
		const read = card.read(body, { ...config, options });
		expect(read.ok && read.data?.value).toBe('lawful');
	});

	it('skips a choice a formula could not be read through', () => {
		/*
		 * The harness's own proficiency dropdown: `0, 1, 2` under
		 * `abilities.DEX + value * 2`. Taking the first option draws the card with
		 * the multiplication invisible, which is the one thing §2's number rule
		 * exists to prevent — so the first *readable* option is preferred, while
		 * the value stays one the menu actually offers.
		 */
		const graded: CardOption[] = [
			{ value: '0', label: 'Untrained' },
			{ value: '1', label: 'Proficient' },
			{ value: '2', label: 'Expertise' },
		];
		expect(sampleOf(card, { ...config, options: graded })).toContain('AC: 2');
	});

	it('falls back to the first choice where every option is 0 or 1', () => {
		// A two-state dropdown has nothing better to offer, and a value the list
		// does not hold would be worse than an uninformative one.
		const flag: CardOption[] = [{ value: '0' }, { value: '1' }];
		expect(sampleOf(card, { ...config, options: flag })).toContain('AC: 0');
	});

	it('fills nothing for a config this card would refuse', () => {
		// `read` reports the configuration from the same call either way, and a
		// body under a key that cannot be stored would be a second fault on one
		// card.
		expect(sampleOf(card, { ...config, key: 'A: B' })).toBe('');
	});
});

describe('card.render', () => {
	it('shows the label, the value, and the note', () => {
		const el = render({}, { value: '15', note: 'chain mail' });
		expect(el.querySelector('.sheetsmith-card-label')?.textContent).toBe(
			'Armour class',
		);
		expect(inputs(el).value?.value).toBe('15');
		expect(inputs(el).note?.value).toBe('chain mail');
	});

	it('never shows the key, and reserves no slot for it', () => {
		const el = render();
		expect(el.textContent).not.toContain('AC');
		expect(el.querySelector('.sheetsmith-card-abbreviation')).toBeNull();
	});

	it('hides the label on request, keeping it as the accessible name', () => {
		const el = render({ hideLabel: true });
		expect(el.querySelector('.sheetsmith-card-label')).toBeNull();
		expect(inputs(el).value?.getAttribute('aria-label')).toBe('Armour class');
	});

	it('gives the value the full keyboard, derived or not', () => {
		// A derived implies a number, and a number may be negative or a
		// fraction, which iOS's digits-only `numeric` keypad cannot type
		// (docs/UI.md §7).
		expect(inputs(render({ derived: '10 + value' })).value?.inputMode).toBe('text');
		expect(inputs(render()).value?.inputMode).toBe('text');
	});

	it('computes the derived value, and updates it live while typing', () => {
		const el = render({ derived: '10 + value' });
		const derived = el.querySelector('.sheetsmith-card-derived');
		expect(derived?.textContent).toBe('+25');
		const value = inputs(el).value as HTMLInputElement;
		value.value = '5';
		value.dispatchEvent(new Event('input'));
		expect(derived?.textContent).toBe('+15');
	});

	it('names the derived number by the name it publishes, never as modified', () => {
		const derived = render({ derived: '10 + value' }).querySelector('.sheetsmith-card-derived');
		expect(derived?.getAttribute(PUBLISHED_ATTRIBUTE)).toBe('armour-class');
		expect(derived?.hasAttribute(NAME_ATTRIBUTE)).toBe(false);
	});

	it('shows an empty value as a blank, not a broken formula', () => {
		const el = render({ derived: '10 + value' }, null);
		const derived = el.querySelector('.sheetsmith-card-derived');
		expect(derived?.textContent).toBe('—');
		expect(
			derived?.classList.contains('sheetsmith-card-derived-unresolved'),
		).toBe(false);
	});

	it('reports each field as its own delta, never a snapshot', () => {
		const edits: unknown[] = [];
		const el = render({}, { value: '15', note: 'chain mail' }, {
			onChange: (data) => edits.push(data),
		});
		const { value, note } = inputs(el);
		(value as HTMLInputElement).value = '17';
		value?.dispatchEvent(new Event('blur'));
		(note as HTMLInputElement).value = 'plate';
		note?.dispatchEvent(new Event('blur'));
		expect(edits).toEqual([{ value: '17' }, { note: 'plate' }]);
	});

	it('commits an emptied note as a clear, not as no change', () => {
		const edits: unknown[] = [];
		const el = render({}, { value: '15', note: 'chain mail' }, {
			onChange: (data) => edits.push(data),
		});
		const note = inputs(el).note as HTMLInputElement;
		note.value = '';
		note.dispatchEvent(new Event('blur'));
		expect(edits).toEqual([{ note: '' }]);
	});

	it('does not commit either field when nothing changed', () => {
		const edits: unknown[] = [];
		const el = render({}, { value: '15', note: 'chain mail' }, {
			onChange: (data) => edits.push(data),
		});
		const { value, note } = inputs(el);
		value?.dispatchEvent(new Event('blur'));
		note?.dispatchEvent(new Event('blur'));
		expect(edits).toEqual([]);
	});

	it('reveals a clipped note on hover, and only while it clips', () => {
		/*
		 * The note ellipsises in a narrow card — "chain mail, shield" is 101px of
		 * text in a 73px field at a 620px container — so its whole value has to
		 * stay reachable. The metrics are faked because happy-dom reports 0 for
		 * both, which is `ui/truncation.ts`'s own reason for existing; what this
		 * asserts is that the painter binds the note to it. Card and Card set both
		 * draw the note through `card-face.ts`, so this holds for both.
		 */
		const el = render({}, { value: '15', note: 'chain mail, shield' });
		const note = inputs(el).note as HTMLInputElement;
		setClip(note, 101, 73);
		hoverClip(note);
		expect(note.getAttribute('title')).toBe('chain mail, shield');

		setClip(note, 101, 200);
		hoverClip(note);
		expect(note.hasAttribute('title')).toBe(false);
	});

	it('restores the note on Escape without reporting an edit', () => {
		const edits: unknown[] = [];
		const el = render({}, { value: '15', note: 'chain mail' }, {
			onChange: (data) => edits.push(data),
		});
		const note = inputs(el).note as HTMLInputElement;
		note.value = 'plate';
		note.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		expect(note.value).toBe('chain mail');
		expect(edits).toEqual([]);
	});

	it('steps the value with arrow keys, but leaves the note alone', () => {
		const el = render({}, { value: '15', note: '20' });
		const { value, note } = inputs(el);
		value?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
		expect(value?.value).toBe('16');
		note?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
		expect(note?.value).toBe('20');
	});

	it('hides the note line on request', () => {
		expect(inputs(render({ hideNote: true })).note).toBeNull();
	});

	it('shows the note hint while the note is empty', () => {
		expect(inputs(render({ notePlaceholder: 'ft.' })).note?.placeholder).toBe(
			'ft.',
		);
	});

	it('hides the value only when a derived remains to show', () => {
		expect(inputs(render({ hideValue: true })).value).not.toBeNull();
		expect(
			inputs(render({ hideValue: true, derived: '10 + value' })).value,
		).toBeNull();
	});

	it('refuses a key holding a colon, naming the layout editor field that fixes it', () => {
		// A layout refusal, so the fix is the layout's field: nothing in the note
		// can repair a key the layout declares.
		const el = render({ key: 'Armour: class' }, null);
		expect(el.querySelector('.sheetsmith-error')?.textContent).toBe(
			'The key cannot contain a colon or a line break, because the sheet block separates key from value with a colon. Rename it under Key in the layout editor.',
		);
	});

	it('reports a key it cannot store, even with no section to read', () => {
		const el = render({ key: 'note' }, null);
		expect(el.querySelector('.sheetsmith-error')).not.toBeNull();
		expect(el.querySelector('.sheetsmith-card')).toBeNull();
	});

	it('promises an edit only when it has one to give', () => {
		const editable = (el: HTMLElement) =>
			el
				.querySelector('.sheetsmith-card')
				?.classList.contains('sheetsmith-card-editable');
		expect(editable(render())).toBe(true);
		// No value and no note: the card is a read-only display, and must
		// not wear a text cursor over a hit target that does nothing.
		expect(
			editable(render({ hideNote: true, hideValue: true, derived: '10 + value' })),
		).toBe(false);
	});

	it('drops the em dash placeholder when a derived already shows one', () => {
		expect(inputs(render({}, null)).value?.placeholder).toBe('—');
		expect(inputs(render({ derived: '10 + value' }, null)).value?.placeholder).toBe(
			'',
		);
	});
});

describe('card.render: drafts in flight', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('holds the last resolved display while a draft cannot resolve', () => {
		vi.useFakeTimers();
		const el = render({ derived: '10 + value' });
		const derived = el.querySelector('.sheetsmith-card-derived');
		const value = inputs(el).value as HTMLInputElement;
		expect(derived?.textContent).toBe('+25');

		// "-" on the way to "-1" is not wrong yet, so it earns no warning.
		value.value = '-';
		value.dispatchEvent(new Event('input'));
		expect(derived?.textContent).toBe('+25');
		expect(
			derived?.classList.contains('sheetsmith-card-derived-unresolved'),
		).toBe(false);

		// Finish the number before the delay is up: nothing ever flashed.
		vi.advanceTimersByTime(200);
		value.value = '-1';
		value.dispatchEvent(new Event('input'));
		expect(derived?.textContent).toBe('+9');
		vi.advanceTimersByTime(1000);
		expect(derived?.textContent).toBe('+9');
	});

	it('shows the unresolved glyph once a bad draft settles', () => {
		vi.useFakeTimers();
		const el = render({ derived: '10 + value' }, { value: '15' }, {
			resolveField: () => null,
		});
		const derived = el.querySelector('.sheetsmith-card-derived');
		const value = inputs(el).value as HTMLInputElement;
		value.value = 'wat';
		value.dispatchEvent(new Event('input'));
		expect(derived?.textContent).toBe('?');

		vi.advanceTimersByTime(300);
		expect(derived?.textContent).toBe('?');
		expect(
			derived?.classList.contains('sheetsmith-card-derived-unresolved'),
		).toBe(true);
	});

	it('settles the display before quoting it in the commit announcement', () => {
		vi.useFakeTimers();
		const el = render({ derived: '10 + value' }, { value: '15' }, {
			resolveField: () => null,
		});
		const value = inputs(el).value as HTMLInputElement;
		value.value = 'wat';
		value.dispatchEvent(new Event('input'));
		// Commit while the unresolved display is still being held back.
		value.dispatchEvent(new Event('blur'));
		expect(el.querySelector('.sheetsmith-sr-only')?.textContent).toBe(
			'Armour class wat, ?',
		);
	});
});

describe('card.render: keyboard', () => {
	const pressKey = (input: HTMLInputElement, key: string, shiftKey = false) =>
		input.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey }));

	it('steps an empty value from zero rather than doing nothing', () => {
		const el = render({}, null);
		const value = inputs(el).value as HTMLInputElement;
		pressKey(value, 'ArrowUp');
		expect(value.value).toBe('1');
	});

	it('steps by ten with shift, for the numbers that move in tens', () => {
		const el = render();
		const value = inputs(el).value as HTMLInputElement;
		pressKey(value, 'ArrowUp', true);
		expect(value.value).toBe('25');
		pressKey(value, 'ArrowDown', true);
		expect(value.value).toBe('15');
	});

	it('leaves the arrows as caret movement on text that is not a number', () => {
		const el = render({}, { value: 'see below' });
		const value = inputs(el).value as HTMLInputElement;
		pressKey(value, 'ArrowUp');
		expect(value.value).toBe('see below');
	});

	it('commits on Enter and advances to the note, keeping focus on the card', () => {
		const edits: unknown[] = [];
		const el = render({}, { value: '15', note: 'chain mail' }, {
			onChange: (data) => edits.push(data),
		});
		const { value, note } = inputs(el);
		const focused: string[] = [];
		if (note) note.focus = () => focused.push('note');
		(value as HTMLInputElement).value = '17';
		pressKey(value as HTMLInputElement, 'Enter');
		expect(edits).toEqual([{ value: '17' }]);
		expect(focused).toEqual(['note']);
	});

	it('announces an Escape restore, since a silent undo reads as nothing', () => {
		const el = render({}, { value: '15', note: 'chain mail' });
		const value = inputs(el).value as HTMLInputElement;
		value.value = '99';
		pressKey(value, 'Escape');
		expect(el.querySelector('.sheetsmith-sr-only')?.textContent).toBe(
			'Armour class restored to 15',
		);
	});

	it('stays silent on an Escape that abandoned nothing', () => {
		const el = render();
		pressKey(inputs(el).value as HTMLInputElement, 'Escape');
		expect(el.querySelector('.sheetsmith-sr-only')?.textContent).toBe('');
	});
});

describe('card.render: hit target', () => {
	/** happy-dom reports zero rects; the card routes clicks by geometry. */
	const stubRect = (el: HTMLElement, top: number, height: number) => {
		el.getBoundingClientRect = () => ({
			top,
			height,
			bottom: top + height,
			left: 0,
			right: 0,
			width: 0,
			x: 0,
			y: top,
			toJSON: () => ({}),
		});
	};

	it('routes a click to the nearest field, not always to the value', () => {
		const el = render({}, { value: '15', note: 'chain mail' });
		const card = el.querySelector('.sheetsmith-card') as HTMLElement;
		const { value, note } = inputs(el);
		if (!value || !note) throw new Error('expected both fields');
		stubRect(value, 0, 20);
		stubRect(note, 40, 20);
		const focused: string[] = [];
		value.focus = () => focused.push('value');
		note.focus = () => focused.push('note');

		// Padding below the note belongs to the note, not to the number at
		// the top of the card.
		card.dispatchEvent(new MouseEvent('click', { clientY: 70 }));
		card.dispatchEvent(new MouseEvent('click', { clientY: 5 }));
		expect(focused).toEqual(['note', 'value']);
	});
});

describe('card.render: a menu takes the whole card as its hit target', () => {
	/** happy-dom reports zero rects; the card routes clicks by geometry. */
	const stubRect = (el: HTMLElement, top: number, height: number) => {
		el.getBoundingClientRect = () => ({
			top,
			height,
			bottom: top + height,
			left: 0,
			right: 0,
			width: 0,
			x: 0,
			y: top,
			toJSON: () => ({}),
		});
	};

	const races: CardConfig = {
		...config,
		key: 'race',
		options: [{ value: 'Elf' }, { value: 'Dwarf' }],
	};

	it('opens the menu on a press the card routed to it', () => {
		// A field only needed focus, because focus on an input *is* the edit
		// gesture. Focus on a select shows a ring on a desktop and nothing at
		// all under a finger, so the card's own hit target was answering with
		// silence — and a menu's box is only as wide as the chosen option, so
		// that target is a fraction of the same card as a field (docs/UI.md §7).
		const el = render(races, { value: 'Elf', note: 'ancestry' });
		const card = el.querySelector('.sheetsmith-card') as HTMLElement;
		const menu = el.querySelector('select') as HTMLSelectElement;
		const note = el.querySelector('.sheetsmith-card-note-input') as HTMLInputElement;
		stubRect(menu, 0, 20);
		stubRect(note, 40, 20);
		const acted: string[] = [];
		menu.focus = () => acted.push('focus');
		menu.showPicker = () => acted.push('picker');

		card.dispatchEvent(new MouseEvent('click', { clientY: 5 }));
		// Focused as well, so a dismissed picker leaves the keyboard where the
		// press aimed it.
		expect(acted).toEqual(['focus', 'picker']);
	});

	it('falls back to focus where the platform refuses the picker', () => {
		const el = render(races, { value: 'Elf' });
		const card = el.querySelector('.sheetsmith-card') as HTMLElement;
		const menu = el.querySelector('select') as HTMLSelectElement;
		stubRect(menu, 0, 20);
		const acted: string[] = [];
		menu.focus = () => acted.push('focus');
		menu.showPicker = () => {
			throw new Error('NotAllowedError');
		};
		expect(() =>
			card.dispatchEvent(new MouseEvent('click', { clientY: 5 })),
		).not.toThrow();
		expect(acted).toEqual(['focus']);
	});

	it('leaves a press nearest the note as a press on the note', () => {
		// The routing still means what it meant: proximity picks the control,
		// and only a menu gets the second half.
		const el = render(races, { value: 'Elf', note: 'ancestry' });
		const card = el.querySelector('.sheetsmith-card') as HTMLElement;
		const menu = el.querySelector('select') as HTMLSelectElement;
		const note = el.querySelector('.sheetsmith-card-note-input') as HTMLInputElement;
		stubRect(menu, 0, 20);
		stubRect(note, 40, 20);
		const acted: string[] = [];
		note.focus = () => acted.push('note');
		menu.showPicker = () => acted.push('picker');

		card.dispatchEvent(new MouseEvent('click', { clientY: 70 }));
		expect(acted).toEqual(['note']);
	});
});

describe('card.scopeValues', () => {
	it('publishes its stored value under the bare component id', () => {
		expect(card.scopeValues?.({ value: '18' }, config)).toEqual({
			self: { value: '18', display: undefined },
		});
	});

	it('publishes the derived display when the card computes one', () => {
		const published = card.scopeValues?.(
			{ value: '18' },
			{ ...config, derived: '10 + value' },
		);
		// The reference gets what the card shows; the scope builder runs it.
		expect(published?.self?.display).toEqual({
			field: 'derived',
			scope: { value: '18' },
		});
		expect(published?.self?.value).toBe('18');
	});

	it('publishes nothing it cannot store, and nothing it does not have', () => {
		expect(card.scopeValues?.(null, config)?.self?.value).toBeUndefined();
		expect(card.scopeValues?.({ value: '18' }, { ...config, key: 'note' })).toEqual(
			{},
		);
	});

	it('does not publish the note: prose is not a value to compute with', () => {
		const published = card.scopeValues?.({ value: '18', note: 'plate' }, config);
		expect(JSON.stringify(published)).not.toContain('plate');
	});
});

describe('card.render: computed from elsewhere on the sheet', () => {
	// "AC is 10 + the Dex modifier": nothing stored on this card at all.
	const computed: CardConfig = {
		...config,
		derived: '10 + floor((abilities.DEX - 10) / 2)',
		signed: false,
		hideValue: true,
	};
	// Stands in for the sheet scope the view builds from every component.
	const fromSheet = (_field: string, _scope: Readonly<Record<string, FieldValue>>) =>
		16;

	it('shows the number with no value of its own to compute from', () => {
		const el = render(computed, null, { resolveField: fromSheet });
		expect(el.querySelector('.sheetsmith-card-derived')?.textContent).toBe('16');
		// A computed value is read-only (SPEC §5); there is no field to edit.
		expect(inputs(el).value).toBeNull();
	});

	it('does not blank a formula that never reads its own value', () => {
		// The em dash means "nothing here to compute from". A formula that
		// reads only other components is not waiting on this card, so it
		// must not be blanked by an empty one.
		const el = render(computed, { value: '' }, { resolveField: fromSheet });
		expect(el.querySelector('.sheetsmith-card-derived')?.textContent).toBe('16');
	});

	it('still blanks a formula that does read its own empty value', () => {
		const el = render({ ...computed, derived: '10 + value' }, null, {
			resolveField: fromSheet,
		});
		expect(el.querySelector('.sheetsmith-card-derived')?.textContent).toBe('—');
	});
});

describe('card.render: why a formula failed', () => {
	const broken: Partial<CardConfig> = { derived: 'mod(value, 2)' };
	const failing = () => null;

	it('hovers the reason, not the fact', () => {
		// The engine's messages are the payoff of a formula library —
		// "mod() takes 1 argument, got 2" is a next action. A card that only
		// says "did not resolve" throws that away at the last step.
		const el = render(broken, { value: '15' }, {
			resolveField: failing,
			explainField: () => 'mod() takes 1 argument, got 2.',
		});
		const derived = el.querySelector('.sheetsmith-card-derived');
		expect(derived?.textContent).toBe('?');
		expect(derived?.getAttribute('title')).toBe('mod() takes 1 argument, got 2.');
	});

	it('falls back when nothing can explain it', () => {
		const el = render(broken, { value: '15' }, { resolveField: failing });
		expect(el.querySelector('.sheetsmith-card-derived')?.getAttribute('title')).toBe(
			'The formula did not resolve.',
		);
	});

	it('asks for no explanation while the formula resolves', () => {
		let asked = 0;
		const el = render({ derived: '10 + value' }, { value: '5' }, {
			explainField: () => {
				asked++;
				return 'never';
			},
		});
		expect(asked).toBe(0);
		expect(el.querySelector('.sheetsmith-card-derived')?.hasAttribute('title')).toBe(
			false,
		);
	});
});

describe('card contract', () => {
	it('declares fenced storage, formula fields, and config fields', () => {
		expect(card.storage).toBe('fenced');
		expect(card.formulaFields).toEqual(['derived', 'effective']);
		expect(card.configFields.map((field) => field.key)).toEqual([
			'key',
			'options',
			'derived',
			'effective',
			'notePlaceholder',
			'groups',
			'hideLabel',
			'hideValue',
			'hideNote',
			'signed',
		]);
	});
});

/*
 * A card whose layout declares options (SPEC §4.2). The whole feature is a
 * control and a config key: nothing in `read`, `write` or the note changes, so
 * what these drive is the menu, what a choice stores, and the one case the
 * prior art documents nowhere — a stored value the layout no longer offers.
 */
describe('card.render: a value chosen from a list', () => {
	const races: CardConfig = {
		...config,
		key: 'race',
		options: [{ value: 'Elf' }, { value: 'Dwarf' }, { value: 'Half-elf' }],
	};

	const menu = (el: HTMLElement) =>
		el.querySelector<HTMLSelectElement>('.sheetsmith-card-select');

	/** Every line of the menu, in the order the reader meets them. */
	const lines = (el: HTMLElement) =>
		Array.from(menu(el)?.options ?? []).map((option) => [
			option.value,
			option.textContent,
		]);

	const choose = (el: HTMLElement, value: string) => {
		const select = menu(el) as HTMLSelectElement;
		select.value = value;
		select.dispatchEvent(new Event('change'));
	};

	it('draws a menu in the value slot, and no field', () => {
		const el = render(races, { value: 'Elf' });
		expect(menu(el)).not.toBeNull();
		expect(inputs(el).value).toBeNull();
		// The slot is the same one, so the card's typography and the pill
		// treatment reach the menu without a second layout.
		// One element in: the select sits in its face's stack (`ui/select-face.ts`).
		expect(menu(el)?.parentElement?.classList.contains('sheetsmith-select-stack')).toBe(true);
		expect(
			menu(el)?.parentElement?.parentElement?.classList.contains('sheetsmith-card-value'),
		).toBe(true);
	});

	it('draws a long chosen option in a face beside the select', async () => {
		// `ui/select-face.ts`: the plugin ellipsises the value, since WebKit does
		// not ellipsise a select's own text.
		const long = 'Sleight of hand expertise (double proficiency)';
		const el = render(
			{ ...races, options: [...(races.options ?? []), { value: long }] },
			{ value: long },
		);
		const face = faceOf(menu(el));
		expect(face?.textContent).toBe(long);
		expect(face?.getAttribute('aria-hidden')).toBe('true');
		const select = menu(el) as HTMLSelectElement;
		select.value = 'Dwarf';
		select.dispatchEvent(new Event('change'));
		// The face reads a microtask after the change (`ui/select-face.ts`).
		await Promise.resolve();
		expect(face?.textContent).toBe('Dwarf');
	});

	it('offers the em dash first, then the layout\'s options in its order', () => {
		expect(lines(render(races, { value: 'Elf' }))).toEqual([
			['', '—'],
			['Elf', 'Elf'],
			['Dwarf', 'Dwarf'],
			['Half-elf', 'Half-elf'],
		]);
	});

	it('shows a label where an option has one, and its value where it has none', () => {
		const training: CardConfig = {
			...config,
			options: [{ value: '0', label: 'Untrained' }, { value: '2' }],
		};
		expect(lines(render(training, null))).toEqual([
			['', '—'],
			['0', 'Untrained'],
			// A blank label is not an error: it shows the value, which is the
			// default and the ordinary case.
			['2', '2'],
		]);
	});

	it('stores the chosen option\'s value, not its label and not its index', () => {
		const edits: unknown[] = [];
		const el = render(
			{ ...config, options: [{ value: '0', label: 'Untrained' }, { value: '2', label: 'Expertise' }] },
			null,
			{ onChange: (data) => edits.push(data) },
		);
		choose(el, '2');
		expect(edits).toEqual([{ value: '2' }]);
	});

	it('clears the value when the em dash is chosen', () => {
		const edits: unknown[] = [];
		const el = render(races, { value: 'Elf' }, {
			onChange: (data) => edits.push(data),
		});
		choose(el, '');
		expect(edits).toEqual([{ value: '' }]);
	});

	it('selects the em dash with nothing stored, and writes nothing to say so', () => {
		const edits: unknown[] = [];
		const el = render(races, null, { onChange: (data) => edits.push(data) });
		expect(menu(el)?.value).toBe('');
		// No option is a default: rendering an unset card must not write one,
		// which is the trap this control is best known for.
		expect(edits).toEqual([]);
	});

	it('publishes nothing while nothing is chosen', () => {
		expect(card.scopeValues?.(null, races)?.self?.value).toBeUndefined();
	});

	it('publishes the stored value, which is what a formula reads', () => {
		// Never the label: the layout wrote the mapping down, so the value is
		// the meaning and the label is its presentation (SPEC §5).
		const published = card.scopeValues?.({ value: '2' }, {
			...config,
			options: [{ value: '2', label: 'Expertise' }],
		});
		expect(published?.self?.value).toBe('2');
		// The choice's shape carries the labels for the pickers and the account
		// (`docs/features/text-value-modifiers.md`); nothing a formula reads does.
		expect(JSON.stringify({ ...published?.self, choice: undefined })).not.toContain('Expertise');
	});

	it('keeps one tab stop for the value, named by the card\'s label', () => {
		const el = render(races, { value: 'Elf' });
		expect(el.querySelectorAll('select, input')).toHaveLength(
			// The menu and the note line, exactly as the field and the note.
			2,
		);
		expect(menu(el)?.getAttribute('aria-label')).toBe('Armour class');
	});
});

describe('card.render: a stored value the layout no longer offers', () => {
	const races: CardConfig = {
		...config,
		key: 'race',
		options: [{ value: 'Elf' }, { value: 'Dwarf' }],
	};
	const STRAY = '\n```sheet\nrace: Tiefling\n```\n';

	const menu = (el: HTMLElement) =>
		el.querySelector<HTMLSelectElement>('.sheetsmith-card-select');

	it('carries it as the last line, selected, and says what it is', () => {
		const el = render(races, { value: 'Tiefling' });
		const options = Array.from(menu(el)?.options ?? []);
		expect(options.map((option) => option.value)).toEqual([
			'',
			'Elf',
			'Dwarf',
			'Tiefling',
		]);
		expect(menu(el)?.value).toBe('Tiefling');
		// `title` rather than `aria-label`: the control's visible content is
		// words, so the explanation adds to the name (docs/UI.md §6).
		expect(menu(el)?.getAttribute('title')).toContain('Not one of this card\'s options');
		expect(menu(el)?.hasAttribute('aria-label')).toBe(true);
	});

	it('renders it rather than correcting it, and rewrites no note', () => {
		const edits: unknown[] = [];
		render(races, { value: 'Tiefling' }, { onChange: (data) => edits.push(data) });
		expect(edits).toEqual([]);
		const read = card.read(STRAY, races);
		if (!read.ok || read.data === null) throw new Error('expected data');
		expect(card.write(read.data, STRAY, races)).toBe(STRAY);
	});

	it('drops the line as soon as anything else is chosen', () => {
		const el = render(races, { value: 'Tiefling' });
		const select = menu(el) as HTMLSelectElement;
		select.value = 'Elf';
		select.dispatchEvent(new Event('change'));
		expect(Array.from(select.options).map((option) => option.value)).toEqual([
			'',
			'Elf',
			'Dwarf',
		]);
		expect(select.hasAttribute('title')).toBe(false);
	});

	it('matches exactly: a stored "elf" is not the option "Elf"', () => {
		// Table's claim rule is case-insensitive because it matches a row name
		// a human typed into a note. An option's value is layout configuration,
		// and forgiving case here would let two options differing only in case
		// both claim one stored value.
		const el = render(races, { value: 'elf' });
		expect(Array.from(menu(el)?.options ?? []).map((o) => o.value)).toEqual([
			'',
			'Elf',
			'Dwarf',
			'elf',
		]);
		expect(menu(el)?.value).toBe('elf');
	});

	it('leaves the stored value untouched through every edit to the list', () => {
		// The five edits an author can make, minus the one that changes nothing
		// about this note: renaming a label. None of them writes.
		const stored = '\n```sheet\nrace: Dwarf\n```\n';
		const lists: Record<string, CardOption[]> = {
			reordered: [{ value: 'Dwarf' }, { value: 'Elf' }],
			added: [{ value: 'Elf' }, { value: 'Dwarf' }, { value: 'Gnome' }],
			renamed: [{ value: 'Elf' }, { value: 'Dwarven' }],
			deleted: [{ value: 'Elf' }],
		};
		for (const [edit, options] of Object.entries(lists)) {
			const after = { ...races, options };
			const read = card.read(stored, after);
			if (!read.ok || read.data === null) throw new Error('expected data');
			expect(read.data.value, edit).toBe('Dwarf');
			expect(card.write(read.data, stored, after), edit).toBe(stored);
		}
	});
});

describe('card.render: a menu under a derived', () => {
	const training: CardConfig = {
		...config,
		key: 'training',
		derived: '10 + value',
		options: [
			{ value: '0', label: 'Untrained' },
			{ value: '2', label: 'Expertise' },
		],
	};

	const menu = (el: HTMLElement) =>
		el.querySelector<HTMLSelectElement>('.sheetsmith-card-select');

	it('reads the stored value as "value", and recomputes on the change', () => {
		const el = render(training, { value: '0' });
		const derived = el.querySelector('.sheetsmith-card-derived');
		expect(derived?.textContent).toBe('+10');
		const select = menu(el) as HTMLSelectElement;
		select.value = '2';
		select.dispatchEvent(new Event('change'));
		// A menu has no draft, so there is nothing to hold back: the number
		// settles with the choice.
		expect(derived?.textContent).toBe('+12');
	});

	it('blanks on an empty value, exactly as a text card does', () => {
		const el = render(training, null);
		expect(el.querySelector('.sheetsmith-card-derived')?.textContent).toBe('—');
	});

	it('shows the card one em dash, not two', () => {
		// The field drops its placeholder where a derived owns the headline, or
		// the card draws the same nothing twice and the smaller copy is the
		// control. The menu takes the same branch: the line stays, because it is
		// what clears the value, and the chevron is what says it is a menu.
		const el = render(training, null);
		expect(menu(el)?.value).toBe('');
		expect(Array.from(menu(el)?.options ?? []).map((o) => o.textContent)).toEqual([
			'',
			'Untrained',
			'Expertise',
		]);
		// One em dash on the card, and it is the headline.
		expect(el.textContent?.match(/—/g) ?? []).toHaveLength(1);
	});

	it('keeps the em dash on a card with no derived to own the headline', () => {
		const { derived: _derived, ...plain } = training;
		const el = render(plain, null);
		expect(
			Array.from(
				el.querySelector<HTMLSelectElement>('.sheetsmith-card-select')?.options ?? [],
			).map((option) => option.textContent),
		).toEqual(['—', 'Untrained', 'Expertise']);
	});

	it('hides the menu with the value, since the trade is the field\'s own', () => {
		expect(menu(render({ ...training, hideValue: true }, { value: '2' }))).toBeNull();
	});
});

describe('card.render: an options list that cannot be a menu', () => {
	it('reports an option with no value, on that card alone', () => {
		const el = render({ ...config, options: [{ value: 'Elf' }, { value: ' ' }] }, null);
		expect(el.querySelector('.sheetsmith-error')?.textContent).toContain(
			'Every option needs a value',
		);
		expect(el.querySelector('.sheetsmith-card')).toBeNull();
	});

	it('reports two options sharing a value, which no select could tell apart', () => {
		const el = render(
			{
				...config,
				options: [
					{ value: '2', label: 'Proficient' },
					{ value: '2', label: 'Expertise' },
				],
			},
			null,
		);
		expect(el.querySelector('.sheetsmith-error')?.textContent).toContain(
			'Two options share the value "2"',
		);
	});

	it('publishes nothing it cannot draw', () => {
		// Both faults, because both reach the same guard and only one of them
		// was ever driven through it: a card that cannot draw its own control
		// must not publish a name the sheet is then built on.
		expect(
			card.scopeValues?.({ value: '2' }, {
				...config,
				options: [{ value: '2' }, { value: '2' }],
			}),
		).toEqual({});
		expect(
			card.scopeValues?.({ value: 'Elf' }, {
				...config,
				options: [{ value: 'Elf' }, { value: ' ' }],
			}),
		).toEqual({});
	});

	it('trims a declared value, so a card can round-trip its own choice', () => {
		// `readFenced` trims, so an option carrying surrounding space could
		// never match a stored value — and choosing it would write a value that
		// came back as a stray on the very next render.
		const el = render({ ...config, options: [{ value: ' Elf ' }] }, { value: 'Elf' });
		const menu = el.querySelector<HTMLSelectElement>('.sheetsmith-card-select');
		expect(Array.from(menu?.options ?? []).map((option) => option.value)).toEqual([
			'',
			'Elf',
		]);
		// Matched, so there is no stray line and nothing to explain.
		expect(menu?.value).toBe('Elf');
		expect(menu?.hasAttribute('title')).toBe(false);
	});

	it('reports two options that differ only in space as one value', () => {
		// The same trim the match rests on is what the duplicate check compares,
		// or the two would be one value in the note and two lines in the menu.
		const el = render(
			{ ...config, options: [{ value: 'Elf' }, { value: 'Elf ' }] },
			null,
		);
		expect(el.querySelector('.sheetsmith-error')?.textContent).toContain(
			'Two options share the value "Elf"',
		);
	});

	it('takes a blank label as the value, not as an error', () => {
		const el = render({ ...config, options: [{ value: 'Elf', label: '' }] }, null);
		expect(el.querySelector('.sheetsmith-error')).toBeNull();
		expect(
			Array.from(
				el.querySelector<HTMLSelectElement>('.sheetsmith-card-select')?.options ?? [],
			).map((option) => option.textContent),
		).toEqual(['—', 'Elf']);
	});
});

describe('card palette', () => {
	it('offers a dropdown and a computed card, because nobody looks for either under Card', () => {
		expect(card.palette?.map((entry) => entry.name)).toEqual(['Dropdown', 'Computed']);
	});

	it('prefills options, which is the only thing that makes it a dropdown', () => {
		// An entry prefilling an empty list would produce a plain text card,
		// and the menu line would have lied.
		const entry = card.palette?.[0];
		expect(entry?.config.options).toEqual([
			{ value: 'First choice' },
			{ value: 'Second choice' },
		]);
		// Not `hideNote`: a heritage is a closed choice plus a written detail,
		// and the line is the half the choice cannot carry.
		expect(entry?.config).not.toHaveProperty('hideNote');
	});

	it('prefills a computed card as a hidden value over a formula that reads none', () => {
		const entry = card.palette?.find((candidate) => candidate.name === 'Computed');
		expect(entry?.description).toBe(
			'A read-only number worked out by a formula from values elsewhere on the sheet.',
		);
		// Key order too: the editor writes the prefill as it is spelled here.
		expect(Object.entries(entry?.config ?? {})).toEqual([
			['derived', '0'],
			['hideValue', true],
			['hideNote', true],
			['signed', false],
		]);
	});

	it('draws the computed prefill as a plain 0 with no control on the card', () => {
		const entry = card.palette?.find((candidate) => candidate.name === 'Computed');
		const el = render({ ...entry?.config }, null, { resolveField: () => 0 });
		expect(el.querySelector('.sheetsmith-card-derived')?.textContent).toBe('0');
		expect(el.querySelector('input, select, textarea')).toBeNull();
	});

	it('names a card with options and its value shown a dropdown', () => {
		expect(card.configName?.({ ...config, options: [{ value: 'Elf' }] })).toBe('Dropdown');
	});

	it('names a plain card nothing, so the editor calls it a Card', () => {
		expect(card.configName?.({ ...config })).toBeNull();
	});

	it('names a card whose value is hidden behind a derived a computed card', () => {
		expect(card.configName?.({ ...config, hideValue: true, derived: '0' })).toBe('Computed');
	});

	it('names it computed over dropdown, since a hidden value hides the menu with it', () => {
		expect(
			card.configName?.({
				...config,
				options: [{ value: 'Elf' }],
				hideValue: true,
				derived: '0',
			}),
		).toBe('Computed');
	});

	it('does not name a hidden value with no derived computed, since the card then shows it', () => {
		expect(card.configName?.({ ...config, hideValue: true })).toBeNull();
	});
});

/*
 * Modifiers (SPEC §5): the card's own name, and the mark over the number.
 *
 * The first case is the one `docs/features/item-modifiers.md` calls Risk 1 and
 * accepts: `FieldResolver`'s third argument is optional, so a component that
 * forgets to pass its published name reads `mod.self` as 0 with nothing
 * reporting it — the static accepting set still claims the name takes a
 * modifier, and `contract.test.ts` cannot see a missing argument. A test per
 * publishing component is the only thing that catches it, so this one is
 * load-bearing rather than routine.
 */
/**
 * What a modifier cell's outcome is where a case is not about one.
 *
 * A Card never asks for one — `outcome` is the modifier *cell's* question — so a
 * stub context needs a member it can hand back and nothing more.
 */
const NO_OUTCOME: ModifierOutcome = outcomeView();

/**
 * The three members a Card never reaches, so a stub context can declare them
 * once.
 *
 * `targets`, `published` and `bonusTypes` are the form's option lists and
 * `promote` is §8's layout write: all four are the modifier *cell's* business,
 * and a Card is the thing being modified rather than the thing modifying.
 */
const NO_AUTHORING = {
	targets: [],
	published: [],
	bonusTypes: [],
	promote: () =>
		Promise.resolve({
			error: 'This sheet cannot save a modifier to its layout.',
		}),
};

describe('card and its modifier slot', () => {
	/** A resolver that only answers when told which name it is producing. */
	const slotAware = vi.fn(
		(
			field: string,
			scope: Readonly<Record<string, FieldValue>>,
			published?: string,
		) => {
			if (field !== 'derived' || typeof scope.value !== 'string') return null;
			const parsed = Number(scope.value);
			if (!Number.isFinite(parsed)) return null;
			return published === 'armour-class' ? parsed + 2 : parsed;
		},
	);

	afterEach(() => slotAware.mockClear());

	it('passes its own published name to the resolver', () => {
		const el = render({ derived: 'value + mod.self' }, { value: '15' }, {
			resolveField: slotAware,
		});
		// 17 rather than 15: the card told the resolver which name this
		// evaluation becomes, so `mod.self` had a slot to read.
		expect(
			el.querySelector('.sheetsmith-card-derived')?.textContent,
		).toBe('+17');
		expect(slotAware).toHaveBeenCalledWith(
			'derived',
			{ value: '15' },
			'armour-class',
		);
	});

	it('passes it on every re-derive, not only the first', () => {
		// The draft path is a second call site, and one that forgot the name
		// would make the number jump while the value was being typed.
		const el = render({ derived: 'value + mod.self' }, { value: '15' }, {
			resolveField: slotAware,
		});
		const input = inputs(el).value as HTMLInputElement;
		input.value = '16';
		input.dispatchEvent(new Event('input'));
		expect(
			el.querySelector('.sheetsmith-card-derived')?.textContent,
		).toBe('+18');
	});

	it('marks the number and puts the breakdown one press away', () => {
		const el = render({ derived: 'value + mod.self' }, { value: '15' }, {
			modifiers: {
				definitions: [],
				...NO_AUTHORING,
				outcomes: () => [NO_OUTCOME],
				breakdown: () => ({
					override: null,
					total: 2,
					lines: [
						{
							applies: 'value',
							label: 'Ring of Protection',
							source: 'Magic items',
							definition: 'Ring of Protection',
							operator: 'add',
							type: 'item',
							amount: 2,
							suppressed: null,
						},
						{
							applies: 'value',
							label: 'Cloak',
							source: 'Magic items',
							definition: 'Cloak',
							operator: 'add',
							type: 'item',
							amount: 1,
							suppressed: 'a larger item bonus applies',
						},
					],
				}),
			},
		});
		const derived = el.querySelector('.sheetsmith-card-derived') as HTMLElement;
		expect(derived.classList.contains('sheetsmith-modified')).toBe(true);
		// Named beside the mark, so the sheet's form tint can find the number.
		expect(derived.getAttribute('data-sheetsmith-name')).toBe(config.id);
		// And its box is the card, which the tint fills.
		expect(derived.closest('[data-sheetsmith-box]')).toBe(el.querySelector('.sheetsmith-card'));
		derived.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		const bubble = document.querySelector('.sheetsmith-popover');
		expect(bubble?.textContent).toContain('Ring of Protection — item +2');
		// The suppressed line is listed and says why, which is the whole reason
		// the breakdown beats a mark.
		expect(bubble?.textContent).toContain(
			'Cloak — item +1 (not applied: a larger item bonus applies)',
		);
		expect(bubble?.textContent).toContain('Total +2');
		bubble?.remove();
	});

	it('carries the same text for a reader with no pointer', () => {
		// One builder, two carriers, so the two cannot say different things.
		const el = render({ derived: 'value + mod.self' }, { value: '15' }, {
			modifiers: {
				definitions: [],
				...NO_AUTHORING,
				outcomes: () => [NO_OUTCOME],
				breakdown: () => ({
					override: null,
					total: 2,
					lines: [
						{
							applies: 'value',
							label: 'Ring',
							source: 'Magic items',
							definition: 'Ring',
							operator: 'add',
							type: null,
							amount: 2,
							suppressed: null,
						},
					],
				}),
			},
		});
		const twin = el.querySelector('.sheetsmith-sr-only[id]') as HTMLElement;
		expect(twin.textContent).toBe('Ring — +2\n\nTotal +2');
		expect(
			inputs(el).value?.getAttribute('aria-describedby'),
		).toBe(twin.id);
	});

	/*
	 * That the face and its own breakdown's total line cannot disagree.
	 *
	 * Two predicates answer "does this override reach this name": a lazy-proof text
	 * scan decides whether a breakdown is offered at all, and the slot actually
	 * having been read decides whether the arithmetic applies. Both are right —
	 * `modifier-targets.ts` argues the first at length and `resolve.ts` argues the
	 * second — and while the popover did its own `override + total` they printed
	 * `Total 19` over the number 10.
	 *
	 * Driven over the two shapes that reach it, because neither is exotic: a lazy
	 * `if` on a stowed item, and a name that reaches the accepting set through some
	 * *other* formula's `mod.<name>` while an override only ever arrives via
	 * `mod.self` — which needs no `if` at all and is offered by the editor's own
	 * target picker.
	 */
	describe('the face and its breakdown agree about the value', () => {
		/*
		 * **One of three drawers, and the other two now hold the same rule.**
		 * `modifierBreakdown`'s `shown` argument is passed by Card, Card set and
		 * Table, and this pair was the only thing holding it — so dropping the
		 * argument in either of the other two passed the whole suite. The
		 * equivalents are 'prints the entry's own number in the total line, under
		 * an override' in `card-set.test.ts` and 'prints the cell's own number in
		 * the total line, under an override' in `table.test.ts`. Three cases rather
		 * than one parameterised over three components, because a component's rules
		 * live in its own test file and a test importing three of them would be the
		 * sibling coupling `contract.test.ts` is the one exception to.
		 */
		/** The lines an override plus an addition produce at one name. */
		const OVERRIDDEN: ModifierBreakdown = {
			override: 18,
			total: 1,
			lines: [
				{
					applies: 'value',
					label: 'Plate armour',
					source: 'Magic items',
					definition: 'Plate armour',
					operator: 'override',
					type: null,
					amount: 18,
					suppressed: null,
				},
				{
					applies: 'value',
					label: 'Ring',
					source: 'Magic items',
					definition: 'Ring',
					operator: 'add',
					type: 'item',
					amount: 1,
					suppressed: null,
				},
			],
		};

		/** The face, and the total line of its own popover. */
		function drawn(resolved: number) {
			const el = render({ derived: 'anything' }, { value: '15' }, {
				resolveField: () => resolved,
				modifiers: {
					definitions: [],
					...NO_AUTHORING,
					outcomes: () => [NO_OUTCOME],
					breakdown: () => OVERRIDDEN,
				},
			});
			const twin = el.querySelector('.sheetsmith-sr-only[id]');
			return {
				face: el.querySelector('.sheetsmith-card-derived')?.textContent ?? '',
				total: (twin?.textContent ?? '').split('\n').at(-1) ?? '',
			};
		}

		it('prints the number the card drew, where the override applied', () => {
			// The ordinary case: `resolve.ts` returned `override + total`, so the
			// two agree because they are the same number rather than because two
			// sums happened to match.
			const { face, total } = drawn(19);
			expect(face).toBe('+19');
			expect(total).toBe('Total 19');
		});

		it('prints the number the card drew, where the override did not apply', () => {
			// The finding. The card's formula never read its slot on the path it
			// took, so the override is inert and the face is 10 — and the total line
			// used to say 19, which is a false statement about the number under the
			// cursor rather than a confusing delta.
			const { face, total } = drawn(10);
			expect(face).toBe('+10');
			expect(total).toBe('Total 10');
		});
	});

	it('draws no mark where nothing has been pushed', () => {
		// The empty state of every new character: a sheet full of marks for
		// modifiers that do not exist is worse than a quiet one.
		const el = render({ derived: 'value + mod.self' }, { value: '15' }, {
			modifiers: {
				definitions: [],
				...NO_AUTHORING,
				outcomes: () => [NO_OUTCOME],
				breakdown: () => ({ override: null, total: 0, lines: [] }),
			},
		});
		expect(
			el.querySelector('.sheetsmith-card-derived')?.classList.contains(
				'sheetsmith-modified',
			),
		).toBe(false);
	});

	it('leaves the press on the rest of the card alone', () => {
		/*
		 * A press on the derived opens the breakdown; a press anywhere else still
		 * routes to a control, which is the card's existing region rule. Asserted
		 * on *which* press opens a bubble rather than on where focus landed:
		 * proximity is decided by `getBoundingClientRect`, which is all zeroes
		 * under happy-dom, so a landing position here would be the stub's answer
		 * rather than the card's.
		 */
		const el = render({ derived: 'value + mod.self' }, { value: '15' }, {
			modifiers: {
				definitions: [],
				...NO_AUTHORING,
				outcomes: () => [NO_OUTCOME],
				breakdown: () => ({
					override: null,
					total: 2,
					lines: [
						{
							applies: 'value',
							label: 'Ring',
							source: 'Magic items',
							definition: 'Ring',
							operator: 'add',
							type: null,
							amount: 2,
							suppressed: null,
						},
					],
				}),
			},
		});
		const note = el.querySelector('.sheetsmith-card-note') as HTMLElement;
		note.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(document.querySelector('.sheetsmith-popover')).toBeNull();
		const derived = el.querySelector('.sheetsmith-card-derived') as HTMLElement;
		derived.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(document.querySelector('.sheetsmith-popover')).not.toBeNull();
		document.querySelector('.sheetsmith-popover')?.remove();
	});
});

/*
 * A Card's own half of the effective value. Card set carries the gesture tests —
 * the swap on focus is one implementation in `card-face.ts` and proving it twice
 * proves nothing new — so what is here is the two rules that are Card's alone.
 */
describe('card.render: an effective value over a stored one', () => {
	const boosted: CardConfig = {
		id: 'strength',
		type: 'card',
		label: 'Strength',
		position: { col: 1, row: 1, width: 2, height: 1 },
		derived: 'floor((value + mod.self - 10) / 2)',
		effective: 'value + mod.self',
	};

	const withModifier: RenderContext['resolveField'] = (field, scope) => {
		const raw = typeof scope.value === 'string' ? Number(scope.value) : NaN;
		if (Number.isNaN(raw)) return null;
		if (field === 'effective') return raw + 2;
		if (field === 'derived') return Math.floor((raw + 2 - 10) / 2);
		return null;
	};

	it('reads the effective number in the pill and the derived above it', () => {
		const el = document.createElement('div');
		card.render(el, boosted, { value: '15' }, {
			...context,
			resolveField: withModifier,
		});
		const input = el.querySelector('.sheetsmith-card-input') as HTMLInputElement;
		// The pair the feature is for: a 15 with an item +2 is a 17 reading +3.
		expect(input.value).toBe('17');
		expect(el.querySelector('.sheetsmith-card-derived')?.textContent).toBe('+3');
		// Card's own half of card-set.test.ts's mark case: the shared dotted
		// underline, not a colour of its own (docs/UI.md §9).
		expect(input.classList.contains('sheetsmith-modified')).toBe(true);
	});

	it('asks for the pill display-only, and for the derived number not', () => {
		/*
		 * Card set's own case, for the reason it is written out twice rather than
		 * proved once: this is the *call site*, and there are two of them. Both
		 * stubs in this file answer `resolveField` without reading its fourth
		 * argument, so removing `true` from `card.ts` is invisible to every other
		 * assertion here — and what it ships is the pill taking the override and
		 * the result phase, which are the published number's and not the value's
		 * (SPEC §5).
		 */
		const asked: { field: string; displayOnly: boolean }[] = [];
		const el = document.createElement('div');
		card.render(el, boosted, { value: '15' }, {
			...context,
			resolveField: (field, scope, published, displayOnly) => {
				asked.push({ field, displayOnly: displayOnly === true });
				return withModifier(field, scope, published);
			},
		});
		expect(asked.filter((one) => one.field === 'effective')).not.toHaveLength(0);
		expect(
			asked
				.filter((one) => one.field === 'effective')
				.every((one) => one.displayOnly),
		).toBe(true);
		expect(
			asked
				.filter((one) => one.field === 'derived')
				.every((one) => !one.displayOnly),
		).toBe(true);
	});

	it('ignores it on a card with options, whose pill shows a label', () => {
		/*
		 * A dropdown's text is a *label* for the stored value, chosen from a closed
		 * list, so a computed reading would be a word the list does not contain —
		 * and the control could not round-trip its own choice. The rule is here
		 * rather than only in `card-face.ts` so a Card never asks for one.
		 */
		const el = document.createElement('div');
		card.render(
			el,
			{ ...boosted, options: [{ value: '15' }, { value: '16' }] },
			{ value: '15' },
			{ ...context, resolveField: withModifier },
		);
		const select = el.querySelector('.sheetsmith-card-select') as HTMLSelectElement;
		expect(select.value).toBe('15');
	});
});

describe('a card something has noted (docs/features/modifier-notes.md)', () => {
	const NOTE = {
		label: 'Cloak of Warding',
		source: 'Magic items',
		text: 'Resistance to cold',
		suppressed: null,
	};
	const noting = (lines: ModifierLine[] = []): Partial<RenderContext> => ({
		modifiers: {
			definitions: [],
			...NO_AUTHORING,
			outcomes: () => [NO_OUTCOME],
			breakdown: () => ({
				override: null,
				total: lines.reduce((sum, one) => sum + one.amount, 0),
				lines,
				notes: [NOTE],
			}),
		},
	});
	const mark = (el: HTMLElement) =>
		el.querySelector<HTMLButtonElement>('.sheetsmith-note-mark');

	it('draws the mark, names its count, and opens the notes on a press', () => {
		const el = render({ derived: 'value' }, { value: '15' }, noting());
		const button = mark(el) as HTMLButtonElement;
		expect(button.getAttribute('aria-label')).toBe('1 note');
		expect(button.dataset.icon).toBe('info');
		// The SVG is the button's own child, so the button's flex centring centres
		// the glyph itself rather than a line box holding it on a baseline.
		expect(button.firstElementChild?.tagName.toLowerCase()).toBe('svg');
		const twin = el.querySelector(
			`#${button.getAttribute('aria-describedby') ?? ''}`,
		);
		expect(twin?.textContent).toBe('Cloak of Warding — "Resistance to cold"');
		button.click();
		expect(document.querySelector('.sheetsmith-popover')?.textContent).toBe(
			'Cloak of Warding — "Resistance to cold"',
		);
		document.querySelector('.sheetsmith-popover')?.remove();
	});

	it('keeps a press on the mark the mark’s, so the card does not focus its field', () => {
		// The card routes every press on it to its nearest field; the mark stops
		// its own click from reaching that routing.
		const el = render({}, { value: '15', note: 'chain mail' }, noting());
		document.body.appendChild(el);
		(mark(el) as HTMLButtonElement).click();
		expect(document.activeElement?.tagName).not.toBe('INPUT');
		expect(document.querySelectorAll('.sheetsmith-popover')).toHaveLength(1);
		document.querySelector('.sheetsmith-popover')?.remove();
		el.remove();
	});

	it('points the mark at its twin again after the popover has had the attribute', () => {
		const el = render({ derived: 'value' }, { value: '15' }, noting());
		document.body.appendChild(el);
		const button = mark(el) as HTMLButtonElement;
		const twin = button.getAttribute('aria-describedby');
		expect(twin).not.toBeNull();
		button.click();
		// The popover points its anchor at itself while open, and gives the
		// anchor's own description back when it closes (`ui/popover.ts`).
		expect(button.getAttribute('aria-describedby')).not.toBe(twin);
		closePopover();
		expect(button.getAttribute('aria-describedby')).toBe(twin);
		el.remove();
	});

	it('draws no underline on a number only a note reached', () => {
		const el = render({ derived: 'value' }, { value: '15' }, noting());
		expect(el.querySelector('.sheetsmith-modified')).toBeNull();
	});

	it('draws both marks where an amount and a note reach it, and both open one account', () => {
		const el = render(
			{ derived: 'value + mod.self' },
			{ value: '15' },
			noting([
				{
					applies: 'value',
					label: 'Cloak of Warding',
					source: 'Magic items',
					definition: 'Cloak of Warding',
					operator: 'add',
					type: 'item',
					amount: 1,
					suppressed: null,
				},
			]),
		);
		const derived = el.querySelector('.sheetsmith-card-derived') as HTMLElement;
		expect(derived.classList.contains('sheetsmith-modified')).toBe(true);
		derived.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		const fromNumber = document.querySelector('.sheetsmith-popover')?.textContent;
		(mark(el) as HTMLButtonElement).click();
		const fromMark = document.querySelector('.sheetsmith-popover')?.textContent;
		expect(fromNumber).toBe(fromMark);
		expect(fromMark).toContain('\n\nNotes\nCloak of Warding — "Resistance to cold"');
		document.querySelector('.sheetsmith-popover')?.remove();
	});

	it("leaves the card's own note line the character's, editable and unchanged", () => {
		const el = render({}, { value: '+2', note: 'advantage' }, noting());
		const note = inputs(el).note as HTMLInputElement;
		expect(note.value).toBe('advantage');
		expect(note.readOnly).toBe(false);
		expect(mark(el)).not.toBeNull();
	});

	it('keeps the mark with the label hidden, out of the number’s flow', () => {
		const el = render({ hideLabel: true }, { value: '15' }, noting());
		expect(el.querySelector('.sheetsmith-card-label')).toBeNull();
		const button = mark(el) as HTMLButtonElement;
		// Last in the face, after the controls, so the face's own first and last
		// flex items are still the label and the value.
		expect(button.parentElement?.classList.contains('sheetsmith-card-has-note')).toBe(
			true,
		);
	});

	it('draws nothing at all where there are no notes', () => {
		const el = render({ derived: 'value' }, { value: '15' }, {
			modifiers: {
				definitions: [],
				...NO_AUTHORING,
				outcomes: () => [NO_OUTCOME],
				breakdown: () => ({ override: null, total: 0, lines: [] }),
			},
		});
		expect(mark(el)).toBeNull();
		expect(el.querySelector('.sheetsmith-card-has-note')).toBeNull();
	});
});

/*
 * Which card a push draws the mark on, through the real assembly rather than a
 * stubbed breakdown (SPEC §13, settled): the mark follows the names whose *own*
 * formula reads a modifier for them, and a name some other card reads through
 * `mod.<name>` is not one of them.
 */
describe('the mark follows the card\'s own formula', () => {
	const gear: TableConfig = {
		id: 'worn',
		type: 'table',
		label: 'Worn items',
		position: { col: 1, row: 2, width: 4, height: 2 },
		rowHeader: 'Item',
		rows: [{ label: 'Ring' }],
		columns: [{ key: 'Modifiers', type: 'modifier' }],
	};

	/**
	 * Two cards and a push at the first; returns both rendered, the target as
	 * `el` and the card reading it as `readerEl`.
	 */
	const sheetOf = (own: string, other: string) => {
		const target: CardConfig = { ...config, id: 'armour_class', derived: own };
		const reader: CardConfig = {
			...config,
			id: 'shield',
			label: 'Shield',
			position: { col: 3, row: 1, width: 2, height: 1 },
			derived: other,
		};
		const gearBody = [
			'| Item | Modifiers |',
			'| --- | --- |',
			'| Ring | armour_class += 2 as item |',
		].join('\n');
		const data = { value: '15' };
		const gearRead = table.read(gearBody, gear);
		if (!gearRead.ok) throw new Error('read failed');
		const layout: Layout = { name: 'Test', components: [target, reader, gear] };
		const prepared: ReadComponent[] = [
			{ config: target, component: card, data, error: null },
			{ config: reader, component: card, data, error: null },
			{ config: gear, component: table, data: gearRead.data, error: null },
		];
		const { env, modifiers } = buildSheet(layout, prepared);
		const drawn = (one: CardConfig) => {
			const el = document.createElement('div');
			card.render(el, one, data, {
				resolved: resolveFormulaFields(card, one, data, env),
				resolveField: makeFieldResolver(card, one, data, env),
				explainField: makeFieldExplainer(card, one, data, env),
				onChange: () => undefined,
				modifiers,
			});
			return el;
		};
		return { el: drawn(target), readerEl: drawn(reader), env };
	};

	it('marks a number whose own formula reads the push', () => {
		const { el } = sheetOf('value + mod.self', 'value');
		expect(el.querySelector('.sheetsmith-modified')).not.toBeNull();
	});

	it('marks it under the absolute spelling of its own name too', () => {
		const { el } = sheetOf('value + mod.armour_class', 'value');
		expect(el.querySelector('.sheetsmith-modified')).not.toBeNull();
	});

	it('draws no mark where only another card reads the push', () => {
		const { el, env } = sheetOf('value', 'value + mod.armour_class');
		// The push is real and moves the card that reads it, which is why the
		// name stays in the wide set: it is the target's own number that does
		// not move, so nothing on it may say it did.
		expect(env.sheet('shield')).toBe(17);
		expect(env.sheet('armour_class')).toBe(15);
		expect(el.querySelector('.sheetsmith-modified')).toBeNull();
	});

	it('draws no mark on the card that reads the push absolutely, though it moved', () => {
		/*
		 * Left on purpose and pinned at the surface (`docs/BACKLOG.md` § UI): a
		 * push at armour_class moves shield, and no set marks shield. A change to
		 * this is a ruling, not a drift.
		 */
		const { readerEl, env } = sheetOf('value', 'value + mod.armour_class');
		expect(env.sheet('shield')).toBe(17);
		expect(
			readerEl.querySelector('.sheetsmith-card-derived')?.textContent,
		).toContain('17');
		expect(readerEl.querySelector('.sheetsmith-modified')).toBeNull();
	});
});

/*
 * docs/features/number-field-focus-select.md: a finger cannot aim a caret, so
 * a focus nobody aimed selects the number and typing replaces it.
 */
describe('card.render: focusing the value selects its number', () => {
	afterEach(() => {
		document.body.replaceChildren();
	});

	const mounted = (
		overrides: Partial<CardConfig> = {},
		data: { value?: string; note?: string } | null = { value: '27' },
		ctx: Partial<RenderContext> = {},
	) => {
		const el = render(overrides, data, ctx);
		document.body.appendChild(el);
		return el;
	};

	const selected = (input: HTMLInputElement | null) => [
		input?.selectionStart,
		input?.selectionEnd,
	];

	it('selects the whole number on a touch press', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		value.setSelectionRange(1, 1);
		pressToFocus(value, 'touch');
		expect(selected(value)).toEqual([0, 2]);
	});

	it('leaves the caret where a mouse press aimed it', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		value.setSelectionRange(1, 1);
		pressToFocus(value, 'mouse');
		expect(selected(value)).toEqual([1, 1]);
	});

	it('leaves the caret where a pen press aimed it', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		value.setSelectionRange(1, 1);
		pressToFocus(value, 'pen');
		expect(selected(value)).toEqual([1, 1]);
	});

	it('selects the whole number on keyboard or programmatic focus', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		value.setSelectionRange(1, 1);
		value.focus();
		expect(selected(value)).toEqual([0, 2]);
	});

	it('collapses the selection when a second touch press lands on it', () => {
		// A tap on selected text opens iOS's edit menu, so the press clears it
		// on the way down and the platform places the caret.
		const value = inputs(mounted()).value;
		if (!value) throw new Error('expected the field');
		pressToFocus(value, 'touch');
		expect(selected(value)).toEqual([0, 2]);
		pressDown(value, { pointerType: 'touch' });
		expect(value.selectionStart).toBe(value.selectionEnd);
	});

	for (const pointerType of ['mouse', 'pen']) {
		it(`keeps the selection when a second ${pointerType} press lands on it`, () => {
			const value = inputs(mounted()).value;
			if (!value) throw new Error('expected the field');
			value.focus();
			expect(selected(value)).toEqual([0, 2]);
			pressDown(value, { pointerType });
			expect(selected(value)).toEqual([0, 2]);
		});
	}

	it('leaves the caret to the platform when a second touch lifts where it landed', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		value.focus();
		expect(selected(value)).toEqual([0, 2]);
		pressDown(value, { pointerType: 'touch', clientX: 10 });
		// iOS reads the selection as the finger lifts, and opens its menu on one.
		release(value, { pointerType: 'touch', clientX: 14 });
		expect(selected(value)).toEqual([2, 2]);
	});

	it('does not reselect on a second touch press into the focused field', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		pressToFocus(value, 'touch');
		expect(selected(value)).toEqual([0, 2]);
		// Where the platform put the caret for the second tap.
		value.setSelectionRange(1, 1);
		pressToFocus(value, 'touch');
		expect(selected(value)).toEqual([1, 1]);
	});

	it('selects again at the end of a touch press, after the tap placed a caret', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		pressDown(value, { pointerType: 'touch' });
		value.focus();
		// WebKit places the caret when the tap ends, after focus.
		value.setSelectionRange(1, 1);
		release(value, { pointerType: 'touch' });
		value.click();
		expect(selected(value)).toEqual([0, 2]);
	});

	it('forgets a cancelled touch, so the focus after it does not reselect', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		pressDown(value, { pointerType: 'touch' });
		cancel(value);
		value.focus();
		// A caret placed after the focus, then a click that is no tap's end.
		value.setSelectionRange(1, 1);
		value.click();
		expect(selected(value)).toEqual([1, 1]);
	});

	it('drops a touch reselect left pending when a mouse press refocuses', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		// A touch focus whose tap end never arrived, then the field left.
		pressDown(value, { pointerType: 'touch' });
		value.focus();
		value.blur();
		value.setSelectionRange(1, 1);
		pressToFocus(value, 'mouse');
		expect(selected(value)).toEqual([1, 1]);
	});

	it('drops a stale touch reselect on the next press into the focused field', () => {
		const { value } = inputs(mounted());
		if (!value) throw new Error('expected the value');
		// A touch that slid off: down and up, no click, no focus.
		pressDown(value, { pointerType: 'touch' });
		release(value, { pointerType: 'touch' });
		// Tab reads the stale touch and selects, as a Tab does anyway.
		value.focus();
		expect(selected(value)).toEqual([0, 2]);
		// A mouse press into the focused field, its caret placed by the platform.
		pressDown(value, { pointerType: 'mouse' });
		value.setSelectionRange(1, 1);
		release(value, { pointerType: 'mouse' });
		value.click();
		expect(selected(value)).toEqual([1, 1]);
	});

	it('selects the value when a press on the card padding routes focus to it', () => {
		const el = mounted();
		const face = el.querySelector('.sheetsmith-card') as HTMLElement;
		const { value } = inputs(el);
		if (!value) throw new Error('expected the value');
		value.setSelectionRange(1, 1);
		face.dispatchEvent(new MouseEvent('click', { bubbles: true, clientY: 5 }));
		expect(value.ownerDocument.activeElement).toBe(value);
		expect(selected(value)).toEqual([0, 2]);
	});

	it('selects the stored number, not the effective one the pill reads', () => {
		const el = mounted(
			{
				derived: 'floor((value + mod.self - 10) / 2)',
				effective: 'value + mod.self',
			},
			{ value: '15' },
			{
				resolveField: (field, scope) => {
					const raw = typeof scope.value === 'string' ? Number(scope.value) : NaN;
					if (Number.isNaN(raw)) return null;
					if (field === 'effective') return raw + 102;
					if (field === 'derived') return Math.floor((raw + 2 - 10) / 2);
					return null;
				},
			},
		);
		const { value } = inputs(el);
		if (!value) throw new Error('expected the value');
		// Three digits at rest, two stored, so a selection of the pill's
		// reading would end at 3 and this one ends at 2.
		expect(value.value).toBe('117');
		pressToFocus(value, 'touch');
		expect(value.value).toBe('15');
		expect(selected(value)).toEqual([0, 2]);
		value.blur();
		value.focus();
		expect(value.value).toBe('15');
		expect(selected(value)).toEqual([0, 2]);
	});

	it('does not select a word in the value field', () => {
		const { value } = inputs(mounted({}, { value: 'Lawful' }));
		if (!value) throw new Error('expected the value');
		value.setSelectionRange(2, 2);
		pressToFocus(value, 'touch');
		expect(selected(value)).toEqual([2, 2]);
	});

	it('does not select the note on a touch press', () => {
		const { note } = inputs(mounted({}, { value: '27', note: '42' }));
		if (!note) throw new Error('expected the note');
		note.setSelectionRange(1, 1);
		pressToFocus(note, 'touch');
		expect(selected(note)).toEqual([1, 1]);
	});

	it('commits nothing when a touch focus is followed by a blur', () => {
		const onChange = vi.fn();
		const { value } = inputs(mounted({}, { value: '27' }, { onChange }));
		if (!value) throw new Error('expected the value');
		pressToFocus(value, 'touch');
		value.blur();
		expect(onChange).not.toHaveBeenCalled();
		expect(value.value).toBe('27');
	});
});

/*
 * A dropdown a modifier chose an option for (`docs/features/text-value-modifiers.md`
 * D9, D10, D11): the menu draws the chosen option at rest and the stored one
 * under a hand, the door in the note mark's corner opens the account, and a
 * choice the face does not plainly show is said.
 */
describe('card.render: a dropdown a modifier chose', () => {
	const SIZE: CardConfig = {
		id: 'size',
		type: 'card',
		label: 'Size',
		position: { col: 1, row: 1, width: 2, height: 1 },
		options: ['Tiny', 'Small', 'Medium', 'Large', 'Huge'].map((value) => ({ value })),
		hideNote: true,
	};

	afterEach(() => closePopover());

	/** The card rendered on a real sheet whose Wild Shape row pushes `parts`. */
	function drawn(
		parts: readonly string[],
		stored: string | null = 'Medium',
		over: Partial<CardConfig> = {},
		edits: unknown[] = [],
	) {
		const placed = { ...SIZE, ...over };
		const data = stored === null ? {} : { value: stored };
		const layout = {
			name: 'L',
			components: [
				placed,
				{
					id: 'notes',
					type: 'card',
					label: 'Notes',
					position: { col: 3, row: 1, width: 2, height: 1 },
				},
			],
		} as unknown as Layout;
		const forms: ReadComponent = {
			config: { id: 'forms', type: 'stub', label: 'Wild Shape', position: { col: 1, row: 2, width: 1, height: 1 } },
			component: {
				type: 'stub',
				description: '',
				storage: 'none',
				formulaFields: [],
				configFields: [],
				read: () => ({ ok: true, data: null }),
				write: (_data, body) => body ?? '',
				render: () => undefined,
				scopeModifiers: () => () =>
					parts.map((part) => ({ part, source: 'Wild Shape', row: { label: 'Brown bear', values: {} } })),
			},
			data: null,
			error: null,
		};
		const { env, modifiers } = buildSheet(layout, [
			{ config: placed, component: card, data, error: null },
			forms,
		]);
		const el = document.createElement('div');
		document.body.appendChild(el);
		card.render(el, placed, data, {
			...context,
			resolveField: makeFieldResolver(card, placed, data, env),
			modifiers,
			onChange: (delta) => edits.push(delta),
		});
		return el;
	}

	const select = (el: HTMLElement) => el.querySelector<HTMLSelectElement>('.sheetsmith-card-select') as HTMLSelectElement;
	const door = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('.sheetsmith-state-door');

	it('draws the chosen option at rest and the stored one on focus, then the chosen one on blur', () => {
		const el = drawn(['size = option: Large']);
		const menu = select(el);
		expect(menu.value).toBe('Large');
		menu.dispatchEvent(new Event('focus'));
		expect(menu.value).toBe('Medium');
		menu.dispatchEvent(new Event('blur'));
		expect(menu.value).toBe('Large');
	});

	it('shows the stored choice under a press and a key, before the menu opens or the value steps', () => {
		const menu = select(drawn(['size = option: Large']));
		menu.dispatchEvent(new Event('pointerdown'));
		expect(menu.value).toBe('Medium');
		menu.dispatchEvent(new Event('blur'));
		menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
		expect(menu.value).toBe('Medium');
	});

	for (const end of ['cancel', 'lift'] as const) {
		it(`keeps the modifier's choice under a finger that only passes over it, on a ${end}`, () => {
			const menu = select(drawn(['size = option: Large']));
			fingerPass(menu, end);
			expect(menu.value).toBe('Large');
			// A tap sends the browser's own press, which is what opens the menu.
			fingerTap(menu);
			expect(menu.value).toBe('Medium');
		});
	}

	it('shows `—` on focus where nothing is stored, and the stray line where the stored value is a stray', () => {
		const empty = select(drawn(['size = option: Large'], null));
		expect(empty.value).toBe('Large');
		empty.dispatchEvent(new Event('focus'));
		expect(empty.value).toBe('');
		const stray = select(drawn(['size = option: Large'], 'Huge-ish'));
		expect(stray.value).toBe('Large');
		expect(Array.from(stray.options).map((one) => one.value)).toContain('Huge-ish');
		stray.dispatchEvent(new Event('focus'));
		expect(stray.value).toBe('Huge-ish');
		expect(stray.getAttribute('title')).toBe(
			"Not one of this card's options. The note keeps it until something else is chosen.\nSet by a modifier; your own: Huge-ish",
		);
	});

	it('reports the line chosen as the stored choice, draws the chosen option again, and says so', async () => {
		const edits: unknown[] = [];
		const el = drawn(['size = option: Large'], 'Medium', {}, edits);
		const menu = select(el);
		menu.dispatchEvent(new Event('focus'));
		menu.value = 'Small';
		menu.dispatchEvent(new Event('change'));
		expect(edits).toEqual([{ value: 'Small' }]);
		await Promise.resolve();
		expect(menu.value).toBe('Large');
		// The face follows the swap back, which fires no \`change\`.
		expect(faceOf(menu)?.textContent).toBe('Large');
		expect(el.querySelector('[aria-live]')?.textContent).toBe('Your own is now Small');
		expect(menu.getAttribute('aria-description')).toBe('Set by a modifier; your own: Small');
	});

	it('says the reader\'s own only while the two differ', () => {
		const menu = select(drawn(['size = option: Large']));
		expect(menu.getAttribute('aria-description')).toBe('Set by a modifier; your own: Medium');
		expect(menu.getAttribute('title')).toBe('Set by a modifier; your own: Medium');
		const same = select(drawn(['size = option: Medium']));
		expect(same.hasAttribute('aria-description')).toBe(false);
		expect(same.hasAttribute('title')).toBe(false);
		expect(same.classList.contains('sheetsmith-card-select-chosen')).toBe(true);
		const empty = select(drawn(['size = option: Large'], null));
		expect(empty.getAttribute('aria-description')).toBe('Set by a modifier; your own: nothing chosen');
	});

	it('draws the rule wherever a line is listed, a refusal included, and the door opens the account', () => {
		const el = drawn(['size = option: Large']);
		expect(select(el).classList.contains('sheetsmith-card-select-chosen')).toBe(true);
		const button = door(el) as HTMLButtonElement;
		expect(button.getAttribute('aria-label')).toBe('Modifiers on Size');
		expect(button.getAttribute('aria-description')).toBe('Set by a modifier; your own: Medium');
		const twin = document.getElementById(button.getAttribute('aria-describedby') ?? '');
		expect(twin?.textContent).toBe('Your own: Medium\n\nWild Shape · Brown bear — sets to Large\n\nNow Large');
		expect(el.querySelector('.sheetsmith-card-single')?.classList.contains('sheetsmith-card-has-note')).toBe(true);
		button.click();
		expect(document.querySelector('.sheetsmith-popover')?.textContent).toBe(twin?.textContent);
	});

	it('puts a note at the card\'s name into the door\'s account, and draws no note mark', () => {
		const el = drawn(['size = option: Large', 'size += note: Squeezes through gaps']);
		expect(el.querySelector('.sheetsmith-note-mark')).toBeNull();
		expect(el.querySelectorAll('.sheetsmith-state-door')).toHaveLength(1);
		const twin = document.getElementById(door(el)?.getAttribute('aria-describedby') ?? '');
		expect(twin?.textContent).toBe(
			'Your own: Medium\n\nWild Shape · Brown bear — sets to Large\n\nNow Large\n\nBrown bear — "Squeezes through gaps"',
		);
	});

	it('opens a refused choice\'s door on its sentence, drawing the stored choice', () => {
		const el = drawn(['size = option: large']);
		expect(select(el).value).toBe('Medium');
		expect(select(el).classList.contains('sheetsmith-card-select-chosen')).toBe(true);
		const twin = document.getElementById(door(el)?.getAttribute('aria-describedby') ?? '');
		expect(twin?.textContent).toBe(
			'Row "Brown bear": "large" is not an option of Size, so this row\'s own modifier chooses nothing. Choose Tiny, Small, Medium, Large or Huge.\n\nNow Medium',
		);
	});

	it('draws exactly today\'s DOM for a dropdown nothing chooses', () => {
		const el = drawn([]);
		expect(door(el)).toBeNull();
		expect(select(el).value).toBe('Medium');
		// The face's class aside, which every dropdown takes (`ui/select-face.ts`).
		expect(select(el).className).toBe('sheetsmith-card-select sheetsmith-select-faced');
		expect(select(el).hasAttribute('title')).toBe(false);
		expect(select(el).hasAttribute('aria-description')).toBe(false);
	});

	it('reads the chosen option in the derived, and a refusal draws `?`', () => {
		const numbered: Partial<CardConfig> = {
			options: ['Tiny', 'Small', 'Medium', 'Large'].map((label, at) => ({ value: String(at), label })),
			derived: 'value * 10',
			signed: false,
		};
		const el = drawn(['size = option: 3'], '2', numbered);
		expect(el.querySelector('.sheetsmith-card-derived')?.textContent).toBe('30');
		const refused = drawn(['size += option: 3'], '2', numbered);
		expect(refused.querySelector('.sheetsmith-card-derived')?.textContent).toBe('?');
	});
});

/*
 * A headline that does not fit its card (`docs/features/headline-narrow-cell.md`).
 *
 * happy-dom lays nothing out, so a cut number is staged the way
 * `ui/truncation.test.ts` stages a clipped one: its `scrollWidth` set past its
 * `clientWidth`, then measured by the module the view's observer calls.
 */
describe('a card headline that does not fit', () => {
	afterEach(() => {
		closePopover();
		document.body.replaceChildren();
	});

	/** Rendered into the document, so focus and presses behave. */
	const attached = (...args: Parameters<typeof render>): HTMLElement => {
		const el = render(...args);
		document.body.appendChild(el);
		return el;
	};
	const derivedOf = (el: HTMLElement) =>
		el.querySelector<HTMLElement>('.sheetsmith-card-derived') as HTMLElement;
	/** Stage `el` as clipping, or as fitting, and measure it. */
	const cut = (el: HTMLElement, clipped = true) => {
		setClip(el, clipped ? 200 : 50, 50);
		refitHeadline(el);
	};
	const bubble = () => document.querySelector('.sheetsmith-popover')?.textContent ?? null;
	const press = (el: HTMLElement) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
	const key = (el: HTMLElement, name: string) =>
		el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));

	const BREAKDOWN = {
		modifiers: {
			definitions: [],
			...NO_AUTHORING,
			outcomes: () => [NO_OUTCOME],
			breakdown: () => ({
				override: null,
				total: 2,
				lines: [
					{
						applies: 'value',
						label: 'Ring of Protection',
						source: 'Magic items',
						definition: 'Ring of Protection',
						operator: 'add' as const,
						type: 'item',
						amount: 2,
						suppressed: null,
					},
				],
			}),
		},
	} as Partial<RenderContext>;

	it('opens the whole value on a press, and focuses no field', () => {
		const el = attached({ derived: 'value + 10' }, { value: '15' });
		const derived = derivedOf(el);
		cut(derived);
		press(derived);
		expect(bubble()).toBe('+25');
		expect(document.activeElement).not.toBe(inputs(el).value);
	});

	it('opens the value, a blank line, then the breakdown where the number has one', () => {
		const el = attached({ derived: 'value + mod.self' }, { value: '15' }, BREAKDOWN);
		const derived = derivedOf(el);
		const breakdown = el.querySelector('.sheetsmith-sr-only[id^="sheetsmith-breakdown-"]')?.textContent;
		expect(breakdown).toContain('Ring of Protection — item +2');
		cut(derived);
		press(derived);
		expect(bubble()).toBe(`${derived.firstChild?.textContent ?? ''}\n\n${breakdown ?? ''}`);
	});

	it('still routes a press on an uncut derived with no breakdown to the nearest control', () => {
		const el = attached({ derived: 'value + 10' }, { value: '15' });
		const derived = derivedOf(el);
		cut(derived, false);
		press(derived);
		expect(bubble()).toBeNull();
		expect(document.activeElement).toBe(inputs(el).value);
	});

	it('leaves the pill under a cut derived its own press', () => {
		const el = attached({ derived: 'value + 10' }, { value: '15' });
		cut(derivedOf(el));
		const pill = inputs(el).value as HTMLInputElement;
		pill.focus();
		press(pill);
		expect(bubble()).toBeNull();
		expect(document.activeElement).toBe(pill);
		// And the pill is a qualifier, never a headline.
		expect(pill.classList.contains('sheetsmith-headline')).toBe(false);
	});

	it('is a tab stop only while cut, and Enter and Space open the value', () => {
		const el = attached({ derived: 'value + 10' }, { value: '15' });
		const derived = derivedOf(el);
		expect(derived.hasAttribute('tabindex')).toBe(false);
		cut(derived);
		expect(derived.getAttribute('tabindex')).toBe('0');
		derived.focus();
		// Focus alone opens nothing.
		expect(bubble()).toBeNull();
		key(derived, 'Enter');
		expect(bubble()).toBe('+25');
		closePopover();
		key(derived, ' ');
		expect(bubble()).toBe('+25');
		derived.blur();
		cut(derived, false);
		expect(derived.hasAttribute('tabindex')).toBe(false);
	});

	it('keeps its stop and focus through a refit that makes it fit, and drops the stop on blur', () => {
		const el = attached({ derived: 'value + 10' }, { value: '15' });
		const derived = derivedOf(el);
		cut(derived);
		derived.focus();
		cut(derived, false);
		expect(derived.classList.contains('sheetsmith-headline-cut')).toBe(false);
		expect(derived.getAttribute('tabindex')).toBe('0');
		expect(document.activeElement).toBe(derived);
		derived.blur();
		expect(derived.hasAttribute('tabindex')).toBe(false);
	});

	it('keeps the whole value where assistive tech reads it, with the mark hidden from it', () => {
		// A computed card with no field: the derived carries the card's name.
		const el = attached({ derived: 'value + 10', hideValue: true }, { value: '15' });
		const derived = derivedOf(el);
		const label = derived.getAttribute('aria-label');
		const described = derived.getAttribute('aria-describedby');
		cut(derived);
		const mark = derived.querySelector('.sheetsmith-headline-mark');
		expect(mark?.getAttribute('aria-hidden')).toBe('true');
		expect(mark?.textContent).toBe('⋯');
		// Every node but the hidden mark is the value, whole.
		const spoken = Array.from(derived.childNodes)
			.filter((node) => node !== mark)
			.map((node) => node.textContent)
			.join('');
		expect(spoken).toBe('+25');
		// Fitting again, the mark goes, and the name and description are what
		// they were before it was ever cut.
		cut(derived, false);
		expect(derived.textContent).toBe('+25');
		expect(derived.getAttribute('aria-label')).toBe(label);
		expect(derived.getAttribute('aria-describedby')).toBe(described);
		expect(derived.hasAttribute('role')).toBe(false);
	});

	it('is a button named by its title and its whole value while it holds its stop', () => {
		const el = attached({ derived: 'value + 10', hideValue: true }, { value: '15' });
		const derived = derivedOf(el);
		cut(derived);
		expect(derived.getAttribute('role')).toBe('button');
		expect(derived.getAttribute('aria-label')).toBe('Armour class, +25');
		// No breakdown, so nothing to describe it by.
		expect(derived.hasAttribute('aria-describedby')).toBe(false);
	});

	it('is described by the breakdown twin while it holds its stop, and by nothing once it gives it up', () => {
		const el = attached({ derived: 'value + mod.self' }, { value: '15' }, BREAKDOWN);
		const derived = derivedOf(el);
		const twin = el.querySelector('.sheetsmith-sr-only[id^="sheetsmith-breakdown-"]') as HTMLElement;
		// Uncut, the field carries the breakdown and the derived carries nothing.
		expect(inputs(el).value?.getAttribute('aria-describedby')).toBe(twin.id);
		expect(derived.hasAttribute('aria-describedby')).toBe(false);
		expect(derived.hasAttribute('aria-label')).toBe(false);
		cut(derived);
		expect(derived.getAttribute('aria-describedby')).toBe(twin.id);
		expect(derived.getAttribute('aria-label')).toBe(`Armour class, ${derived.firstChild?.textContent ?? ''}`);
		cut(derived, false);
		expect(derived.hasAttribute('aria-describedby')).toBe(false);
		expect(derived.hasAttribute('aria-label')).toBe(false);
		// The field's own description never moved.
		expect(inputs(el).value?.getAttribute('aria-describedby')).toBe(twin.id);
	});

	it('names the held stop by the value a repaint drew, not the one it was cut at', () => {
		const el = attached({ derived: 'value + 10' }, { value: '15' });
		const derived = derivedOf(el);
		cut(derived);
		expect(derived.getAttribute('aria-label')).toBe('Armour class, +25');
		// A draft in the pill repaints the derived, which stays cut.
		const pill = inputs(el).value as HTMLInputElement;
		pill.value = '16';
		pill.dispatchEvent(new Event('input'));
		expect(derived.classList.contains('sheetsmith-headline-cut')).toBe(true);
		expect(derived.getAttribute('aria-label')).toBe('Armour class, +26');
	});

	it('opens nothing on a key once a focused number has come to fit and has no breakdown', () => {
		const el = attached({ derived: 'value + 10' }, { value: '15' });
		const derived = derivedOf(el);
		cut(derived);
		derived.focus();
		cut(derived, false);
		key(derived, 'Enter');
		expect(bubble()).toBeNull();
	});

	it('opens the breakdown on a key once a focused number with one has come to fit', () => {
		const el = attached({ derived: 'value + mod.self' }, { value: '15' }, BREAKDOWN);
		const derived = derivedOf(el);
		cut(derived);
		derived.focus();
		cut(derived, false);
		key(derived, 'Enter');
		expect(bubble()).toContain('Ring of Protection — item +2');
		expect(bubble()).not.toMatch(/^\+/);
	});

	it('marks a card\'s own field as its headline, and leaves its name and description as they were', () => {
		const el = attached({}, { value: '355000' });
		const input = inputs(el).value as HTMLInputElement;
		const slot = el.querySelector('.sheetsmith-card-value') as HTMLElement;
		const name = input.getAttribute('aria-label');
		const described = input.getAttribute('aria-describedby');
		expect(input.classList.contains('sheetsmith-headline')).toBe(true);
		cut(input);
		expect(input.classList.contains('sheetsmith-headline-cut')).toBe(true);
		expect(slot.classList.contains('sheetsmith-headline-cut')).toBe(true);
		expect(input.value).toBe('355000');
		expect(slot.querySelector('.sheetsmith-headline-mark')?.getAttribute('aria-hidden')).toBe('true');
		expect(input.getAttribute('aria-label')).toBe(name);
		expect(input.getAttribute('aria-describedby')).toBe(described);
		// A field is a tab stop already, and never gains a `tabindex`.
		expect(input.hasAttribute('tabindex')).toBe(false);
	});

	it('brings the mark back after a repaint replaces the derived\'s text', () => {
		const el = attached({ derived: 'value + 10' }, { value: '15' });
		const derived = derivedOf(el);
		setClip(derived, 200, 50);
		refitHeadline(derived);
		const pill = inputs(el).value as HTMLInputElement;
		pill.value = '16';
		pill.dispatchEvent(new Event('input'));
		expect(derived.firstChild?.textContent).toBe('+26');
		expect(derived.querySelector('.sheetsmith-headline-mark')).not.toBeNull();
	});
});

describe('compare with a snapshot (docs/features/snapshot-compare.md)', () => {
	const level: CardConfig = { id: 'level', type: 'card', label: 'Level', position: { col: 1, row: 1, width: 2, height: 1 } };

	it('marks nothing when nothing changed, and draws what it was given', () => {
		const data = { value: '5', note: '' };
		expect(card.compare?.(data, data, level, level)).toEqual({ drawConfig: level, draw: data, marks: [] });
	});

	it('tags the current value where only the value moved', () => {
		expect(card.compare?.({ value: '5' }, { value: '7' }, level, level).marks).toEqual([
			{ part: null, kind: 'changed', now: '7' },
		]);
	});

	it('says nothing of the value where the note line moved too', () => {
		expect(card.compare?.({ value: '5', note: 'a' }, { value: '7', note: 'b' }, level, level).marks).toEqual([
			{ part: null, kind: 'changed', now: null },
		]);
	});
});
