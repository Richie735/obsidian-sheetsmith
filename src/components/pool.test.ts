// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POINTER_FOCUS } from '../interaction/pointer-focus';
import { cancel, fingerPass, fingerTap, hold, press, pressDown, pressToFocus, release } from '../test/pointer';
import { FOCUSABLE } from '../view/cell-focus';
import { expectSpokenChildrenLast } from '../test/spoken-order';
import { pool, PoolConfig, PoolData } from './pool';
import { table, TableConfig } from './table';
import { buildSheet, ReadComponent } from '../formula/sheet';
import {
	makeFieldExplainer,
	makeFieldResolver,
	resolveFormulaFields,
} from '../formula/resolve';
import { closePopover } from '../ui/popover';
import { refitHeadline } from '../ui/headline-fit';
import { setClip } from '../test/clipped';
import { modifierBreakdown } from './modifier-breakdown';
import { Layout } from '../parse/layout';
import { RenderContext } from '../types';
import { sampleOf } from '../test/sample';

const config: PoolConfig = {
	id: 'hp',
	type: 'pool',
	label: 'HP',
	position: { col: 1, row: 1, width: 2, height: 1 },
	max: '31',
};

const BODY = '\n```sheet\ncurrent: 22\ntemp: 4\n```\n';

const context: RenderContext = {
	resolved: { max: 31 },
	resolveField: () => null,
	onChange: () => undefined,
};

/**
 * Render into the document, not a detached div. The card refuses to commit
 * from inputs that are not connected — a rebuild replaces it, and a commit
 * arriving after that would write values read out of dead nodes — so a
 * detached fixture silently exercises none of the commit paths.
 */
const render = (
	overrides: Partial<PoolConfig> = {},
	data: PoolData | null = { current: '22' },
	ctx: Partial<RenderContext> = {},
) => {
	const el = document.createElement('div');
	document.body.appendChild(el);
	pool.render(el, { ...config, ...overrides }, data, { ...context, ...ctx });
	return el;
};

afterEach(() => {
	document.body.replaceChildren();
});

/**
 * Flush the debounced write, the way leaving the card does. Adjustments are
 * coalesced into one gesture, so a press no longer writes on release.
 */
const settle = (el: HTMLElement) => {
	parts(el).current?.dispatchEvent(new Event('blur'));
};

const parts = (el: HTMLElement) => ({
	current: el.querySelector<HTMLInputElement>('.sheetsmith-pool-current'),
	temp: el.querySelector<HTMLInputElement>('.sheetsmith-pool-temp-input'),
	max: el.querySelector<HTMLElement>('.sheetsmith-pool-max'),
	maxInput: el.querySelector<HTMLInputElement>('.sheetsmith-pool-max-input'),
	track: el.querySelector<HTMLElement>('.sheetsmith-pool-track'),
	steps: el.querySelectorAll<HTMLButtonElement>('.sheetsmith-pool-step'),
	status: el.querySelector<HTMLElement>('[aria-live]'),
	adjust: el.querySelector<HTMLElement>('.sheetsmith-pool-adjust'),
	trigger: el.querySelector<HTMLButtonElement>('.sheetsmith-pool-adjust-trigger'),
	direction: el.querySelector<HTMLButtonElement>('.sheetsmith-pool-adjust-direction'),
	amount: el.querySelector<HTMLInputElement>('.sheetsmith-pool-adjust-amount'),
	preview: el.querySelector<HTMLElement>('.sheetsmith-pool-preview'),
});

describe('pool.read', () => {
	it('reads current and temp', () => {
		expect(pool.read(BODY, config)).toEqual({
			ok: true,
			data: { current: '22', temp: '4' },
		});
	});

	it('treats a section with no fence as empty, not malformed', () => {
		expect(pool.read('\nSome prose.\n', config)).toEqual({ ok: true, data: null });
	});

	it('reports a malformed block as an error on this component', () => {
		const result = pool.read('\n```sheet\nnot an entry\n```\n', config);
		expect(result.ok).toBe(false);
	});

	it('reads a stored max, and lets the layout decide whether it means anything', () => {
		// `read` has no config, so it cannot know which mode this pool is in —
		// and it does not need to: a calculated pool never writes the key and
		// never renders it, so an entry from another layout survives untouched
		// (the write test below proves it), while a pool whose max the character
		// owns finds the number already there.
		expect(pool.read('\n```sheet\ncurrent: 9\nmax: 12\n```\n', config)).toEqual({
			ok: true,
			data: { current: '9', max: '12' },
		});
	});
});

describe('pool.write', () => {
	it('round-trips an unchanged section byte for byte', () => {
		const read = pool.read(BODY, config);
		if (!read.ok || !read.data) throw new Error('expected data');
		expect(pool.write(read.data, BODY, config)).toBe(BODY);
	});

	it('writes only the field that changed', () => {
		expect(pool.write({ current: '18' }, BODY, config)).toBe(
			'\n```sheet\ncurrent: 18\ntemp: 4\n```\n',
		);
	});

	it('preserves entries it does not map, including a stored max', () => {
		const body = '\n```sheet\ncurrent: 9\nmax: 12\nnotes: bloodied\n```\n';
		expect(pool.write({ current: '10' }, body, config)).toBe(
			'\n```sheet\ncurrent: 10\nmax: 12\nnotes: bloodied\n```\n',
		);
	});

	it('creates a fresh block for a section that has none', () => {
		expect(pool.write({ current: '5' }, null, config)).toBe(
			'\n```sheet\ncurrent: 5\n```\n',
		);
	});
});

describe('pool.scopeValues', () => {
	it('publishes the current value under the bare id', () => {
		const published = pool.scopeValues?.({ current: '22' }, config);
		expect(published?.self).toEqual({ value: '22' });
	});

	it('publishes the max as a lazily evaluated display', () => {
		const published = pool.scopeValues?.({ current: '22' }, config);
		// Under its fixed word, `src/en.ts`'s, since the name is the Pool's own.
		expect(published?.named?.max).toEqual({
			label: 'Maximum',
			ownWord: true,
			display: { field: 'max', scope: {} },
		});
	});

	it('publishes no max where the layout configures none', () => {
		const { max: _max, ...unbounded } = config;
		const published = pool.scopeValues?.({ current: '1' }, unbounded);
		expect(published?.named?.max).toBeUndefined();
	});

	it('publishes temp only when the layout asks for it', () => {
		expect(
			pool.scopeValues?.({ temp: '4' }, { ...config, hasTemp: true })?.named?.temp,
		).toEqual({ label: 'Temporary', ownWord: true, value: '4', buffer: { label: 'HP', spent: {} } });
		expect(pool.scopeValues?.({ temp: '4' }, config)?.named?.temp).toBeUndefined();
	});

	it('declares temp a buffer a grant may raise, carrying its spent records', () => {
		const published = pool.scopeValues?.(
			{ temp: '3', spent: { 'Gear · Ring': '1', 'Gear · Gone': null } },
			{ ...config, hasTemp: true },
		);
		// A record an edit removes is not one the note holds.
		expect(published?.named?.temp?.buffer).toEqual({ label: 'HP', spent: { 'Gear · Ring': '1' } });
	});
});

describe('pool.sample', () => {
	/** The entries a sample body holds, by key. */
	function entries(body: string): Record<string, string> {
		const read = pool.read(body, config);
		if (!read.ok || read.data === null) throw new Error('expected data');
		return read.data as Record<string, string>;
	}

	it('sits below a ceiling the layout states, rather than at either end', () => {
		// A full bar and an empty bar look alike at a glance; a partial one
		// does not, and the fill is the thing an author is looking at.
		const { current } = entries(sampleOf(pool, config));
		expect(Number(current)).toBeGreaterThan(0);
		expect(Number(current)).toBeLessThan(31);
	});

	it('stays a plausible number where the ceiling is a formula it cannot resolve', () => {
		// A component never sees the formula environment, so the filler number
		// stands in for the ceiling — small enough to fit a card, and never 0.
		const { current } = entries(sampleOf(pool, { ...config, max: '8 + con * level' }));
		expect(Number(current)).toBeGreaterThan(1);
		expect(Number(current)).toBeLessThan(20);
	});

	it('fills the buffer only where the layout declares one', () => {
		expect(sampleOf(pool, config)).not.toContain('temp:');
		const withTemp = entries(sampleOf(pool, { ...config, hasTemp: true }));
		// Smaller than the pool under it, so the two read as two quantities.
		expect(Number(withTemp.temp)).toBeGreaterThan(0);
		expect(Number(withTemp.temp)).toBeLessThan(Number(withTemp.current));
	});

	it('writes a max only where the character owns it', () => {
		// The same rule `write` follows: a calculated pool never stores a max,
		// so a sample that did would be a body no edit could produce.
		expect(sampleOf(pool, config)).not.toContain('max:');
		const owned = entries(sampleOf(pool, { ...config, maxSource: 'character' }));
		expect(Number(owned.max)).toBeGreaterThan(Number(owned.current));
	});
});

describe('pool.render', () => {
	it('shows the current value, the max, and both step buttons', () => {
		const { current, max, steps } = parts(render());
		expect(current?.value).toBe('22');
		expect(max?.textContent).toBe('31');
		expect(steps).toHaveLength(2);
	});

	it('shows an em dash placeholder for an empty pool', () => {
		const { current } = parts(render({}, null));
		expect(current?.value).toBe('');
		expect(current?.placeholder).toBe('—');
	});

	it('leaves the max off entirely where the layout configures none', () => {
		const el = render({ max: undefined });
		expect(parts(el).max).toBeNull();
		expect(el.querySelector('.sheetsmith-pool-separator')).toBeNull();
	});

	it('shows "?" and the reason where the max does not resolve', () => {
		const el = render({}, { current: '22' }, {
			resolved: { max: null },
			explainField: () => "'con' is not defined on this sheet.",
		});
		const { max } = parts(el);
		expect(max?.textContent).toBe('?');
		expect(max?.getAttribute('title')).toBe("'con' is not defined on this sheet.");
	});

	it('shows the temp field only when the layout asks for it', () => {
		expect(parts(render()).temp).toBeNull();
		expect(parts(render({ hasTemp: true }, { current: '22', temp: '4' })).temp?.value).toBe(
			'4',
		);
	});

	it('commits an edit as a delta of the field touched', () => {
		const onChange = vi.fn();
		const { current } = parts(render({}, { current: '22' }, { onChange }));
		if (!current) throw new Error('expected the current field');
		current.value = '18';
		current.dispatchEvent(new Event('blur'));
		expect(onChange).toHaveBeenCalledWith({ current: '18' });
	});

	it('commits a temp edit without touching current', () => {
		const onChange = vi.fn();
		const { temp } = parts(
			render({ hasTemp: true }, { current: '22', temp: '4' }, { onChange }),
		);
		if (!temp) throw new Error('expected the temp field');
		temp.value = '7';
		temp.dispatchEvent(new Event('blur'));
		expect(onChange).toHaveBeenCalledWith({ temp: '7' });
	});
});

describe('pool step buttons', () => {
	it('steps down and up by one', () => {
		const el = render({}, { current: '22' });
		const { current, steps } = parts(el);
		press(steps[0]);
		expect(current?.value).toBe('21');
		press(steps[1]);
		expect(current?.value).toBe('22');
	});

	it('writes one change for a press, once the run ends', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		press(parts(el).steps[0]);
		expect(onChange).not.toHaveBeenCalled();
		settle(el);
		expect(onChange).toHaveBeenCalledWith({ current: '21' });
	});

	it('writes nothing at all for a run that cancels itself out', () => {
		// Down then up is one gesture measured from where it began, so it ends
		// where it started and there is nothing to save.
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		press(parts(el).steps[0]);
		press(parts(el).steps[1]);
		settle(el);
		expect(onChange).not.toHaveBeenCalled();
	});

	it('coalesces a run of taps into one write', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		press(parts(el).steps[0]);
		press(parts(el).steps[0]);
		press(parts(el).steps[0]);
		settle(el);
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(onChange).toHaveBeenCalledWith({ current: '19' });
	});

	it('steps by ten with shift, matching the arrow keys', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		const { steps } = parts(el);
		press(steps[0], { shiftKey: true });
		settle(el);
		expect(onChange).toHaveBeenLastCalledWith({ current: '12' });
	});

	it('steps from zero on an empty pool rather than being a dead key', () => {
		const onChange = vi.fn();
		const el = render({}, null, { onChange });
		press(parts(el).steps[0]);
		settle(el);
		expect(onChange).toHaveBeenLastCalledWith({ current: '-1' });
	});

	it('steps the draft under the eye, not the value last rendered', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		const { current, steps } = parts(el);
		if (!current) throw new Error('expected the current field');
		// Typed but not committed. The button must move what is on screen.
		current.value = '10';
		press(steps[1]);
		settle(el);
		expect(onChange).toHaveBeenLastCalledWith({ current: '11' });
	});

	it('commits once per press, leaving no change for a later blur', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		const { current, steps } = parts(el);
		press(steps[1]);
		current?.dispatchEvent(new Event('blur'));
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it('does not step a pool holding text that is not a number', () => {
		// The arrow keys leave such a field alone; a button that replaced
		// "lots" with 1 would be the same control disagreeing with itself.
		const onChange = vi.fn();
		const el = render({}, { current: 'lots' }, { onChange });
		press(parts(el).steps[1]);
		expect(onChange).not.toHaveBeenCalled();
	});

	it('steps once per keyboard activation', () => {
		// A keyboard click arrives with detail 0 and no pointerdown before it.
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		parts(el).steps[1]?.dispatchEvent(new MouseEvent('click', { detail: 0 }));
		settle(el);
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(onChange).toHaveBeenCalledWith({ current: '23' });
	});

	it('writes the note once for a press, not once per repeat', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		press(parts(el).steps[0]);
		settle(el);
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	it('announces the new value against the max', () => {
		const el = render({}, { current: '22' });
		press(parts(el).steps[0]);
		settle(el);
		expect(parts(el).status?.textContent).toBe('HP 21 of 31');
	});
});

describe('pool step button held', () => {
	/*
	 * The repeat itself, which nothing drove until now.
	 *
	 * Every test above releases the button on the same tick it pressed it, so
	 * the hold's timing — when it starts repeating, how it accelerates, the
	 * floor it accelerates to, and Shift read per tick rather than captured on
	 * the press — never ran. "Writes the note once for a press, not once per
	 * repeat" passed on a press that had not repeated.
	 *
	 * That timing is the whole of what `hold-repeat.ts` owns, and it is exactly
	 * the kind of failure a review cannot see: a ramp that stopped accelerating
	 * still steps, still commits once, and still passes every assertion above.
	 * Nothing would say so until someone held the button (§10).
	 */
	it('steps once and then waits, so a tap is not a repeat', () => {
		vi.useFakeTimers();
		try {
			const el = render({}, { current: '22' });
			const { current, steps } = parts(el);
			hold(steps[0], 399);
			// The press itself landed; the first repeat has not.
			expect(current?.value).toBe('21');
			release(steps[0]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('repeats while it is held', () => {
		vi.useFakeTimers();
		try {
			const el = render({}, { current: '22' });
			const { current, steps } = parts(el);
			hold(steps[0], 400);
			expect(current?.value).toBe('20');
			release(steps[0]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('accelerates, so a long press covers real ground', () => {
		vi.useFakeTimers();
		try {
			const el = render({ max: '400' }, { current: '400' });
			const { current, steps } = parts(el);
			// The second of the hold against the first, rather than either
			// against a number: a ramp that flattened out would move the same
			// distance in both, and this says which property is being checked
			// without pinning the constants that produce it.
			hold(steps[0], 1000);
			const first = 400 - Number(current?.value);
			vi.advanceTimersByTime(1000);
			const second = 400 - Number(current?.value) - first;
			expect(second).toBeGreaterThan(first * 2);
			release(steps[0]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('accelerates to a floor rather than without bound', () => {
		vi.useFakeTimers();
		try {
			const el = render({ max: '4000' }, { current: '4000' });
			const { current, steps } = parts(el);
			// Bounded by the floor: at 40ms a step, ten seconds cannot move
			// more than 250. A ramp that lost its floor would run at one step
			// per frame and empty the pool instead.
			hold(steps[0], 10_000);
			expect(4000 - Number(current?.value)).toBeLessThanOrEqual(250);
			release(steps[0]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('takes Shift pressed part-way through the hold', () => {
		vi.useFakeTimers();
		try {
			const el = render({ max: '400' }, { current: '400' });
			const { current, steps } = parts(el);
			hold(steps[0], 400);
			// Read per tick, not captured on the press: the key went down after
			// the gesture began, and the rest of the run has to answer to it.
			// Captured once, Shift was inert for the whole hold.
			const beforeShift = Number(current?.value);
			document.dispatchEvent(
				new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true }),
			);
			vi.advanceTimersByTime(400);
			const shifted = beforeShift - Number(current?.value);
			document.dispatchEvent(
				new KeyboardEvent('keyup', { key: 'Shift', shiftKey: false }),
			);
			const afterRelease = Number(current?.value);
			vi.advanceTimersByTime(400);
			const unshifted = afterRelease - Number(current?.value);
			expect(shifted).toBeGreaterThan(unshifted);
			release(steps[0]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('writes the note once for the whole hold, not once per repeat', () => {
		vi.useFakeTimers();
		try {
			const onChange = vi.fn();
			const el = render({ max: '400' }, { current: '400' }, { onChange });
			const { steps } = parts(el);
			hold(steps[0], 1000);
			expect(onChange).not.toHaveBeenCalled();
			release(steps[0]);
			vi.advanceTimersByTime(800);
			// Feedback continuous, persistence discrete (SPEC §4.2). A hold
			// that committed per repeat would rebuild the card under the finger
			// a dozen times.
			expect(onChange).toHaveBeenCalledTimes(1);
		} finally {
			vi.useRealTimers();
		}
	});

	it('stops repeating and keeps what it reached when the capture is lost', () => {
		vi.useFakeTimers();
		try {
			const onChange = vi.fn();
			const el = render({ max: '400' }, { current: '400' }, { onChange });
			const { current, steps } = parts(el);
			hold(steps[0], 1000);
			const reached = current?.value;
			cancel(steps[0]);
			vi.advanceTimersByTime(2000);
			// Cancelled, not abandoned: the repeat stops where it was and the
			// value it reached is still what gets written.
			expect(current?.value).toBe(reached);
			expect(onChange).toHaveBeenCalledTimes(1);
			expect(onChange).toHaveBeenCalledWith({ current: reached });
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('a finger that only passes over a pool', () => {
	// A scroll ends in `pointercancel` and a sidebar swipe in `pointerup`, and
	// neither is a tap: nothing is written, focused (which is the keyboard) or
	// opened. What shows while the finger is down is not asserted here.
	const controls: [name: string, of: (el: HTMLElement) => Element | null | undefined][] = [
		['its number', (el) => parts(el).current],
		['its card', (el) => el.querySelector('.sheetsmith-pool')],
		['Adjust', (el) => parts(el).trigger],
		['+', (el) => parts(el).steps[1]],
		['−', (el) => parts(el).steps[0]],
	];
	for (const [name, of] of controls) {
		for (const end of ['cancel', 'lift'] as const) {
			it(`changes nothing from ${name}, on a ${end}`, () => {
				vi.useFakeTimers();
				try {
					const onChange = vi.fn();
					const el = render({ hasTemp: true }, { current: '22', temp: '4' }, { onChange });
					const target = of(el);
					if (!target) throw new Error(`expected ${name}`);
					fingerPass(target, end);
					// Past the commit window, a repeat and any throw.
					vi.advanceTimersByTime(3000);
					expect({
						written: onChange.mock.calls,
						current: parts(el).current?.value,
						temp: parts(el).temp?.value,
						focused: el.contains(document.activeElement),
						open: parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open'),
					}).toEqual({ written: [], current: '22', temp: '4', focused: false, open: false });
				} finally {
					vi.useRealTimers();
				}
			});
		}
	}
});

describe("a finger's tap on a pool", () => {
	const timed = (name: string, run: () => void) =>
		it(name, () => {
			vi.useFakeTimers();
			try {
				run();
			} finally {
				vi.useRealTimers();
			}
		});
	const drawn = (config: Partial<PoolConfig>, data: PoolData) => {
		const onChange = vi.fn();
		const el = render(config, data, { onChange });
		const { current, steps, trigger } = parts(el);
		const [minus, plus] = Array.from(steps);
		if (!current || !minus || !plus || !trigger) throw new Error('expected the pool and its controls');
		return { el, onChange, current, minus, plus, trigger };
	};

	/** The browser's own `click`, apart from the press that earned it. */
	const clickOf = (el: Element, init: MouseEventInit = {}): void => {
		el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...init }));
	};

	timed('is prevented on the way down, so it moves no focus before it ends', () => {
		const { plus } = drawn({}, { current: '22' });
		let prevented = false;
		document.addEventListener('pointerdown', (event) => (prevented = event.defaultPrevented), { once: true });
		pressDown(plus, { pointerType: 'touch', bubbles: true, cancelable: true });
		expect(prevented).toBe(true);
	});

	for (const [travel, repeats] of [[9, true], [11, false]] as const) {
		timed(`${repeats ? 'repeats' : 'does not repeat'} once the finger has drifted ${travel}px`, () => {
			const { current, plus } = drawn({}, { current: '5' });
			pressDown(plus, { pointerType: 'touch' });
			vi.advanceTimersByTime(200);
			plus.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'touch', clientX: travel }));
			vi.advanceTimersByTime(2000);
			expect(Number(current.value) > 5).toBe(repeats);
		});
	}

	timed('goes on repeating as the finger drifts, once it repeats', () => {
		const { current, plus } = drawn({}, { current: '5' });
		hold(plus, 450, { pointerType: 'touch' });
		const reached = Number(current.value);
		plus.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 30 }));
		vi.advanceTimersByTime(1000);
		expect(Number(current.value)).toBeGreaterThan(reached + 1);
	});

	timed('steps ten with Shift', () => {
		const { current, plus } = drawn({}, { current: '5' });
		pressDown(plus, { pointerType: 'touch' });
		release(plus, { pointerType: 'touch' });
		clickOf(plus, { shiftKey: true });
		expect(current.value).toBe('15');
	});

	timed('is not answered by a click after the press was taken away', () => {
		const { current, plus } = drawn({}, { current: '5' });
		pressDown(plus, { pointerType: 'touch' });
		cancel(plus, { pointerType: 'touch' });
		clickOf(plus);
		expect(current.value).toBe('5');
	});

	timed('keeps the run open as the focus moves to its field or its opposite', () => {
		for (const to of ['current', 'minus'] as const) {
			const made = drawn({}, { current: '22' });
			fingerTap(made.plus);
			made[to].focus();
			expect(made.onChange, to).not.toHaveBeenCalled();
			vi.advanceTimersByTime(800);
			expect(made.onChange, to).toHaveBeenCalledTimes(1);
		}
	});

	timed("leaves a key's run its whole window when the button loses focus", () => {
		const { onChange, plus } = drawn({}, { current: '22' });
		plus.focus();
		plus.click();
		plus.blur();
		expect(onChange).not.toHaveBeenCalled();
		vi.advanceTimersByTime(800);
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	timed('leaves a button it focused no ring, until a key is pressed on it', () => {
		const { minus, plus } = drawn({}, { current: '22' });
		const marked = () => [minus, plus].map((button) => button.classList.contains(POINTER_FOCUS));
		fingerTap(plus);
		expect(marked()).toEqual([false, true]);
		plus.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
		expect(marked()).toEqual([false, false]);
		// The focus is where the run began, and so is the mark.
		fingerTap(minus);
		expect(marked()).toEqual([false, true]);
		plus.blur();
		expect(marked()).toEqual([false, false]);
	});

	timed('says nothing of a panel left behind by a rebuild', () => {
		const onAdjusting = vi.fn();
		const el = render({}, { current: '22' }, { onAdjusting });
		const { trigger, amount } = parts(el);
		fingerTap(trigger);
		expect(onAdjusting.mock.calls).toEqual([[true]]);
		el.remove();
		amount?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(onAdjusting.mock.calls).toEqual([[true]]);
	});

	timed('steps once as it ends, onto the button and not the field', () => {
		const { onChange, current, plus } = drawn({}, { current: '22' });
		pressDown(plus, { pointerType: 'touch' });
		expect(current.value).toBe('22');
		expect(document.activeElement).not.toBe(plus);
		release(plus, { pointerType: 'touch' });
		expect(current.value).toBe('22');
		fingerTap(plus);
		expect(current.value).toBe('23');
		// The field's focus is the keyboard.
		expect(document.activeElement).toBe(plus);
		vi.advanceTimersByTime(800);
		expect(onChange.mock.calls).toEqual([[{ current: '23' }]]);
	});

	timed('leaves the focus in the number where the number has it', () => {
		const { current, plus } = drawn({}, { current: '22' });
		current.focus();
		const left = vi.fn();
		current.addEventListener('blur', left);
		fingerTap(plus);
		expect(current.value).toBe('23');
		expect(document.activeElement).toBe(current);
		expect(left).not.toHaveBeenCalled();
	});

	timed('writes several quick taps once, a correction included', () => {
		const { onChange, minus, plus } = drawn({}, { current: '22' });
		for (const button of [minus, minus, minus, plus]) {
			fingerTap(button);
			vi.advanceTimersByTime(200);
		}
		expect(onChange).not.toHaveBeenCalled();
		vi.advanceTimersByTime(800);
		expect(onChange.mock.calls).toEqual([[{ current: '20' }]]);
	});

	timed('writes at once when the focus leaves the card', () => {
		const { onChange, plus } = drawn({}, { current: '22' });
		fingerTap(plus);
		plus.blur();
		expect(onChange.mock.calls).toEqual([[{ current: '23' }]]);
		vi.advanceTimersByTime(3000);
		expect(onChange).toHaveBeenCalledTimes(1);
	});

	timed('repeats once held still for the delay, and the click after it adds nothing', () => {
		const { onChange, current, plus } = drawn({}, { current: '2' });
		pressDown(plus, { pointerType: 'touch' });
		vi.advanceTimersByTime(399);
		expect(current.value).toBe('2');
		vi.advanceTimersByTime(1);
		expect(current.value).toBe('3');
		cancel(plus);
		vi.advanceTimersByTime(800);
		onChange.mockClear();

		hold(plus, 1000, { pointerType: 'touch' });
		const reached = Number(current.value);
		expect(reached).toBeGreaterThan(4);
		release(plus, { pointerType: 'touch' });
		clickOf(plus);
		expect(Number(current.value)).toBe(reached);
		expect(document.activeElement).toBe(plus);
		vi.advanceTimersByTime(3000);
		expect(Number(current.value)).toBe(reached);
		expect(onChange.mock.calls).toEqual([[{ current: String(reached) }]]);
	});

	timed('opens Adjust once, and a tap on an open one does not shut it', () => {
		const { el, trigger } = drawn({}, { current: '22' });
		fingerTap(trigger);
		expect(parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(true);
		expect(document.activeElement?.className).toContain('sheetsmith-pool-adjust-amount');
	});

	timed('focuses the number from the card, as its tap ends', () => {
		const { el, current } = drawn({}, { current: '22' });
		const card = el.querySelector('.sheetsmith-pool');
		if (!card) throw new Error('expected the card');
		pressDown(card, { pointerType: 'touch' });
		expect(document.activeElement).not.toBe(current);
		fingerTap(card);
		expect(document.activeElement).toBe(current);
	});

	timed('leaves a screen reader one step, after a finger has been on the button', () => {
		const { current, plus } = drawn({}, { current: '22' });
		fingerPass(plus, 'lift');
		plus.click();
		expect(current.value).toBe('23');
	});
});

describe('a cancelled press on a pool', () => {
	for (const pointerType of ['mouse', 'pen', 'touch']) {
		it(`changes and writes nothing before it repeats, and keeps the taps before it, on ${pointerType}`, () => {
			vi.useFakeTimers();
			try {
				const onChange = vi.fn();
				const el = render({ hasTemp: true }, { current: '22', temp: '2' }, { onChange });
				const { current, temp, steps } = parts(el);
				const reading = () => [current?.value, temp?.value];
				pressDown(steps[0], { pointerType });
				cancel(steps[0], { pointerType });
				vi.advanceTimersByTime(3000);
				expect(reading()).toEqual(['22', '2']);
				expect(onChange).not.toHaveBeenCalled();

				// Three spent, the buffer first, and then one that is taken away.
				for (let at = 0; at < 3; at++) {
					if (pointerType === 'touch') fingerTap(steps[0]);
					else press(steps[0], { pointerType });
				}
				expect(reading()).toEqual(['21', '0']);
				pressDown(steps[0], { pointerType });
				cancel(steps[0], { pointerType });
				expect(reading()).toEqual(['21', '0']);
				vi.advanceTimersByTime(3000);
				expect(onChange).toHaveBeenCalledTimes(1);
				expect(reading()).toEqual(['21', '0']);
			} finally {
				vi.useRealTimers();
			}
		});
	}

	it('is not where the next press measures from', () => {
		const { current, steps } = parts(render({}, { current: '22' }));
		if (!current) throw new Error('expected the value');
		pressDown(steps[1]);
		cancel(steps[1]);
		current.value = '9';
		pressDown(steps[1]);
		expect(current.value).toBe('10');
	});

	it('keeps and writes what a hold under a finger had reached', () => {
		vi.useFakeTimers();
		try {
			const onChange = vi.fn();
			const el = render({}, { current: '5' }, { onChange });
			const { current, steps } = parts(el);
			hold(steps[1], 1000, { pointerType: 'touch' });
			const reached = current?.value;
			expect(Number(reached)).toBeGreaterThan(6);
			cancel(steps[1], { pointerType: 'touch' });
			vi.advanceTimersByTime(3000);
			expect(onChange.mock.calls).toEqual([[{ current: reached }]]);
		} finally {
			vi.useRealTimers();
		}
	});

	it('puts a scrub back, and throws nothing', () => {
		vi.useFakeTimers();
		try {
			const onChange = vi.fn();
			const el = render({}, { current: '5' }, { onChange });
			const { current } = parts(el);
			pressDown(current, { pointerType: 'pen', clientX: 0 });
			for (const x of [12, 24, 36, 48]) {
				current?.dispatchEvent(
					new PointerEvent('pointermove', { pointerId: 1, pointerType: 'pen', clientX: x, cancelable: true }),
				);
			}
			expect(Number(current?.value)).toBeGreaterThan(5);
			cancel(current, { pointerType: 'pen' });
			vi.advanceTimersByTime(3000);
			expect(current?.value).toBe('5');
			expect(onChange).not.toHaveBeenCalled();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('pool.applyReset', () => {
	const reset = (
		action: 'full' | 'empty' | 'formula',
		resolve: (field: string) => number | null,
		to?: string,
	) =>
		pool.applyReset?.(
			{ current: '3', temp: '4' },
			config,
			{ trigger: 'Long rest', action, ...(to !== undefined ? { to } : {}) },
			{ resolve: (field) => resolve(field), explain: () => null },
		);

	it('restores to the max on a full reset', () => {
		expect(reset('full', (field) => (field === 'max' ? 31 : null))).toEqual({
			ok: true,
			data: { current: '31' },
		});
	});

	it('sets zero on an empty reset without resolving anything', () => {
		const resolve = vi.fn(() => null);
		expect(
			pool.applyReset?.(
				{ current: '3' },
				config,
				{ trigger: 'Long rest', action: 'empty' },
				{ resolve, explain: () => null },
			),
		).toEqual({ ok: true, data: { current: '0' } });
		// A pool whose max is broken can still be spent.
		expect(resolve).not.toHaveBeenCalled();
	});

	it('evaluates the binding expression on a formula reset', () => {
		expect(
			reset('formula', (field) => (field === 'reset.to' ? 7 : null), 'mod(con)'),
		).toEqual({ ok: true, data: { current: '7' } });
	});

	it('leaves temporary points where they are', () => {
		// Which rest clears temp is a rule of the game, not of a pool.
		const result = reset('full', () => 31);
		expect(result).toEqual({ ok: true, data: { current: '31' } });
		expect(result && 'data' in result && 'temp' in result.data).toBe(false);
	});

	it('reports a failure rather than a value when the max will not resolve', () => {
		const result = reset('full', () => null);
		expect(result?.ok).toBe(false);
	});

	it('reports why, where the engine can say', () => {
		const result = pool.applyReset?.(
			{ current: '3' },
			config,
			{ trigger: 'Long rest', action: 'full' },
			{
				resolve: () => null,
				explain: () => "'con' is not defined on this sheet.",
			},
		);
		expect(result).toEqual({
			ok: false,
			error: "'con' is not defined on this sheet.",
		});
	});

	it('falls back to naming the field where there is nothing to explain', () => {
		const result = reset('full', () => null);
		expect(result && !result.ok && result.error).toContain('no max');
	});

	it('resets from null data without inventing one', () => {
		expect(
			pool.applyReset?.(
				null,
				config,
				{ trigger: 'Long rest', action: 'full' },
				{ resolve: () => 31, explain: () => null },
			),
		).toEqual({ ok: true, data: { current: '31' } });
	});
});

describe('pool Enter', () => {
	const enter = (input: HTMLInputElement) =>
		input.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
		);

	it('moves to the temporary field, as a card moves to its note', () => {
		const el = render({ hasTemp: true }, { current: '22', temp: '4' });
		document.body.appendChild(el);
		const { current, temp } = parts(el);
		if (!current || !temp) throw new Error('expected both fields');
		current.focus();
		enter(current);
		expect(document.activeElement).toBe(temp);
		el.remove();
	});

	it('commits in place where there is no second field to move to', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		document.body.appendChild(el);
		const { current } = parts(el);
		if (!current) throw new Error('expected the current field');
		current.focus();
		current.value = '18';
		enter(current);
		expect(onChange).toHaveBeenCalledWith({ current: '18' });
		// Enter commits without dropping focus out of the sheet.
		expect(document.activeElement).toBe(current);
		el.remove();
	});
});

describe('pool card', () => {
	it('renders the card as a child of the cell, not as the cell', () => {
		// The cell is grid placement; the card is the object. A lone card
		// works the same way, which is what lets both take one width cap.
		const el = render();
		expect(el.classList.contains('sheetsmith-pool')).toBe(false);
		expect(el.querySelector(':scope > .sheetsmith-pool')).not.toBeNull();
	});

	it('keeps the value and its max in one reading', () => {
		const reading = render().querySelector('.sheetsmith-pool-reading');
		expect(reading?.querySelector('.sheetsmith-pool-current')).not.toBeNull();
		expect(reading?.querySelector('.sheetsmith-pool-max')).not.toBeNull();
	});

	it('routes a press on the card to the value, on the way down', () => {
		// On release is too late: a tablet has no hover, so the focus ring
		// landing on pointerdown is the only pre-commit signal there is.
		const el = render();
		document.body.appendChild(el);
		el.querySelector<HTMLElement>('.sheetsmith-pool')?.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, clientY: 0 }),
		);
		expect(document.activeElement).toBe(parts(el).current);
		el.remove();
	});

	it('does not route a press that landed on a step button', () => {
		// The button has already done the work, and stealing focus to the field
		// would undo the reason the press keeps focus where it is.
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		// The press takes focus deliberately — it is the field the buttons
		// adjust, and it gives the run a blur to flush on.
		press(parts(el).steps[1]);
		expect(document.activeElement).toBe(parts(el).current);
		settle(el);
		expect(onChange).toHaveBeenCalledWith({ current: '23' });
		el.remove();
	});
});

describe('pool proportional fill', () => {
	const fill = (el: HTMLElement) =>
		el.querySelector<HTMLElement>('.sheetsmith-pool')?.style.getPropertyValue(
			'--sheetsmith-pool-fill',
		);

	it('publishes the ratio of current to max', () => {
		// 12 of 54. The bar is the shape of the numbers, so the reader is not
		// doing the division mid-fight.
		const el = render({}, { current: '27' }, { resolved: { max: 54 } });
		expect(Number(fill(el))).toBeCloseTo(0.5);
		expect(el.querySelector('.sheetsmith-pool-track')).not.toBeNull();
	});

	it('clamps the bar without clamping the value', () => {
		// Whether a pool may run past its ceiling is the game's rule, not the
		// plugin's; the bar simply has nowhere further to go.
		expect(Number(fill(render({}, { current: '99' }, { resolved: { max: 54 } })))).toBe(1);
		expect(Number(fill(render({}, { current: '-9' }, { resolved: { max: 54 } })))).toBe(0);
	});

	it('draws no track where there is no proportion to show', () => {
		expect(render({ max: undefined }).querySelector('.sheetsmith-pool-track')).toBeNull();
		expect(
			render({}, { current: '1' }, { resolved: { max: null } }).querySelector(
				'.sheetsmith-pool-track',
			),
		).toBeNull();
	});

	it('follows the draft, not the last saved value', () => {
		const el = render({}, { current: '54' }, { resolved: { max: 54 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		current.value = '27';
		current.dispatchEvent(new Event('input'));
		expect(Number(fill(el))).toBeCloseTo(0.5);
	});

	it('marks a spent pool and one above its ceiling', () => {
		const spent = parts(render({}, { current: '0' }, { resolved: { max: 54 } })).current;
		expect(spent?.classList.contains('sheetsmith-pool-spent')).toBe(true);
		const over = parts(render({}, { current: '60' }, { resolved: { max: 54 } })).current;
		expect(over?.classList.contains('sheetsmith-pool-over')).toBe(true);
	});
});

/**
 * Run animation frames synchronously for the duration of `body`. A throw
 * coasts over successive frames now, so a test that only dispatches pointerup
 * sees the drag and none of the throw.
 */
const withFrames = (body: () => void): void => {
	const original = window.requestAnimationFrame.bind(window);
	window.requestAnimationFrame = (callback: FrameRequestCallback) => {
		callback(0);
		return 0;
	};
	try {
		body();
	} finally {
		window.requestAnimationFrame = original;
	}
};

describe('pool scrub', () => {
	const drag = (input: HTMLInputElement, points: number[], stamp = 16) => {
		// The timeStamp has to be set here too: the velocity window compares
		// pointerdown's clock against the moves', and leaving this one on the
		// real clock makes every sample look older than the window, which
		// silently skips the throw and lets a flick test pass on the drag alone.
		const down = new PointerEvent('pointerdown', {
			pointerId: 1,
			button: 0,
			clientX: 0,
		});
		Object.defineProperty(down, 'timeStamp', { value: 0 });
		input.dispatchEvent(down);
		let t = 0;
		for (const x of points) {
			t += stamp;
			const move = new PointerEvent('pointermove', { pointerId: 1, clientX: x });
			Object.defineProperty(move, 'timeStamp', { value: t });
			input.dispatchEvent(move);
		}
		const up = new PointerEvent('pointerup', { pointerId: 1, clientX: points.at(-1) ?? 0 });
		Object.defineProperty(up, 'timeStamp', { value: t });
		input.dispatchEvent(up);
	};

	it('leaves a press below the threshold alone, so tapping still types', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '22' }, { onChange });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		drag(current, [3, 6]);
		expect(onChange).not.toHaveBeenCalled();
		expect(current.value).toBe('22');
	});

	it('tracks the pointer once the drag is unambiguous', () => {
		const onChange = vi.fn();
		// A ceiling far enough away that the whole drag stays inside it, so this
		// measures tracking rather than resistance.
		const el = render({}, { current: '22' }, { onChange, resolved: { max: 200 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		// 60px right at six pixels per unit is ten up, and slowly enough that
		// momentum adds nothing.
		drag(current, [12, 24, 36, 48, 60], 200);
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(Number(current.value)).toBe(32);
	});

	it('throws further than the finger travelled on a flick', () => {
		const el = render({}, { current: '0' });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		withFrames(() => drag(current, [40, 90, 150, 220], 8));
		// The drag itself covers 220px, which is 37 units. Anything past that
		// is the projection, so the bound has to sit above 37 or the test
		// passes on the drag alone and says nothing about the throw.
		expect(Number(current.value)).toBeGreaterThan(37);
	});
});

describe('pool throw calibration', () => {
	const flick = (input: HTMLInputElement) => {
		// The timeStamp has to be set here too: the velocity window compares
		// pointerdown's clock against the moves', and leaving this one on the
		// real clock makes every sample look older than the window, which
		// silently skips the throw and lets a flick test pass on the drag alone.
		const down = new PointerEvent('pointerdown', {
			pointerId: 1,
			button: 0,
			clientX: 0,
		});
		Object.defineProperty(down, 'timeStamp', { value: 0 });
		input.dispatchEvent(down);
		let t = 0;
		for (const x of [40, 90, 150, 220]) {
			t += 8;
			const move = new PointerEvent('pointermove', { pointerId: 1, clientX: x });
			Object.defineProperty(move, 'timeStamp', { value: t });
			input.dispatchEvent(move);
		}
		const up = new PointerEvent('pointerup', { pointerId: 1, clientX: 220 });
		Object.defineProperty(up, 'timeStamp', { value: t });
		input.dispatchEvent(up);
	};

	it('caps a throw at a quarter of the ceiling', () => {
		// However hard it is thrown, one flick must not cross a whole pool: the
		// gesture is worth having because it covers ground, not because it can
		// empty a character in one movement.
		const el = render({}, { current: '0' }, { resolved: { max: 40 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		withFrames(() => flick(current));
		// 220px of drag is 37 units; the throw may add at most a quarter of the
		// 40-point ceiling. Both bounds, so neither a missing throw nor an
		// unclamped one can pass.
		expect(Number(current.value)).toBeGreaterThan(37);
		expect(Number(current.value)).toBeLessThanOrEqual(37 + 10);
	});

	it('still throws where the pool has no ceiling to measure against', () => {
		const el = render({ max: undefined }, { current: '0' });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		withFrames(() => flick(current));
		expect(Number(current.value)).toBeGreaterThan(37);
	});
});

describe('pool boundary is not colour alone', () => {
	const announced = (el: HTMLElement) =>
		el.querySelector<HTMLElement>('[aria-live]')?.textContent;

	it('says so when the pool is empty', () => {
		const el = render({}, { current: '5' }, { resolved: { max: 54 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		current.value = '0';
		current.dispatchEvent(new Event('blur'));
		expect(announced(el)).toContain('empty');
	});

	it('says so when the pool is above its maximum', () => {
		const el = render({}, { current: '5' }, { resolved: { max: 54 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		current.value = '60';
		current.dispatchEvent(new Event('blur'));
		expect(announced(el)).toContain('above maximum');
	});
});

describe('pool hideFill', () => {
	const track = (el: HTMLElement) => el.querySelector('.sheetsmith-pool-track');

	it('draws the bar by default, so an existing layout keeps it', () => {
		expect(track(render({}, { current: '5' }, { resolved: { max: 54 } }))).not.toBeNull();
	});

	it('leaves the bar off when the layout asks', () => {
		expect(
			track(render({ hideFill: true }, { current: '5' }, { resolved: { max: 54 } })),
		).toBeNull();
	});

	it('keeps the numbers and the boundary colour without the bar', () => {
		// The bar is the shape of the value; hiding it must not take the value's
		// status with it.
		const el = render({ hideFill: true }, { current: '0' }, { resolved: { max: 54 } });
		const { current, max } = parts(el);
		expect(current?.value).toBe('0');
		expect(max?.textContent).toBe('54');
		expect(current?.classList.contains('sheetsmith-pool-spent')).toBe(true);
	});

	it('is offered as a config field the editor can render', () => {
		const field = pool.configFields.find((f) => f.key === 'hideFill');
		expect(field?.kind).toBe('boolean');
		expect(field?.default).toBe(false);
	});
});

describe('pool temporary points absorb a spend', () => {
	const withTemp = (current: string, temp: string, onChange = vi.fn()) => {
		const el = render({ hasTemp: true }, { current, temp }, { onChange, resolved: { max: 54 } });
		return { el, onChange, ...parts(el) };
	};

	it('takes the buffer first and leaves the pool alone', () => {
		// This is what makes hasTemp a buffer rather than a second number
		// parked beside the pool.
		const { el, onChange, steps, current, temp } = withTemp('20', '5');
		press(steps[0]);
		expect(temp?.value).toBe('4');
		expect(current?.value).toBe('20');
		settle(el);
		expect(onChange).toHaveBeenCalledWith({ temp: '4' });
	});

	it('crosses into the pool once the buffer runs out, in one change', () => {
		// Seven damage against three temporary points: the buffer goes, and the
		// remaining four come off the pool — reported together, because writing
		// them separately would be two saves for one press.
		const { el, onChange, steps, current, temp } = withTemp('20', '3');
		press(steps[0], { shiftKey: true });
		expect(temp?.value).toBe('0');
		expect(current?.value).toBe('13');
		settle(el);
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(onChange).toHaveBeenCalledWith({ current: '13', temp: '0' });
	});

	it('does not refill the buffer when healing', () => {
		// A buffer healing restored would be an extension of the maximum, and
		// that is what max is for.
		const { steps, current, temp } = withTemp('20', '3');
		press(steps[1]);
		expect(current?.value).toBe('21');
		expect(temp?.value).toBe('3');
	});

	it('spends through the buffer on the arrow keys too', () => {
		// The gesture that would otherwise have walked past it.
		const { current, temp } = withTemp('20', '2');
		current?.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
		);
		expect(temp?.value).toBe('1');
		expect(current?.value).toBe('20');
	});

	it('spends the pool directly where there is no buffer', () => {
		const { current, temp } = withTemp('20', '0');
		current?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
		expect(current?.value).toBe('19');
		expect(temp?.value).toBe('0');
	});

	it('leaves the buffer out of it when the layout has none', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '20' }, { onChange });
		press(parts(el).steps[0]);
		settle(el);
		expect(onChange).toHaveBeenCalledWith({ current: '19' });
	});

	it('announces the buffer when that is what moved', () => {
		const { el, steps } = withTemp('20', '5');
		press(steps[0]);
		settle(el);
		expect(el.querySelector('[aria-live]')?.textContent).toContain('4 temporary');
	});

	it("leaves the fill bar alone while only the buffer drains", () => {
		// Correct rather than incidental: the pool has not been touched, and the
		// bar is the pool's proportion. The buffer sits above the maximum.
		const { el, steps } = withTemp('27', '5');
		const before = el
			.querySelector<HTMLElement>('.sheetsmith-pool')
			?.style.getPropertyValue('--sheetsmith-pool-fill');
		press(steps[0]);
		expect(
			el.querySelector<HTMLElement>('.sheetsmith-pool')?.style.getPropertyValue(
				'--sheetsmith-pool-fill',
			),
		).toBe(before);
	});
});

describe('pool boundary resistance', () => {
	const dragBy = (input: HTMLInputElement, px: number) => {
		const down = new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: 0 });
		Object.defineProperty(down, 'timeStamp', { value: 0 });
		input.dispatchEvent(down);
		// One slow move, so no momentum is projected.
		const move = new PointerEvent('pointermove', { pointerId: 1, clientX: px });
		Object.defineProperty(move, 'timeStamp', { value: 5000 });
		input.dispatchEvent(move);
		const up = new PointerEvent('pointerup', { pointerId: 1, clientX: px });
		Object.defineProperty(up, 'timeStamp', { value: 5000 });
		input.dispatchEvent(up);
	};

	it('costs one unit per six pixels inside the pool', () => {
		const el = render({}, { current: '30' }, { resolved: { max: 54 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		dragBy(current, -60);
		expect(Number(current.value)).toBe(20);
	});

	it('stiffens once the pool runs past zero', () => {
		// 30 units of room, then resistance. 180px reaches zero; the next 120px
		// buys five more rather than twenty, so crossing is a decision.
		const el = render({}, { current: '30' }, { resolved: { max: 54 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		dragBy(current, -300);
		expect(Number(current.value)).toBe(-5);
	});

	it('stiffens above the ceiling too', () => {
		const el = render({}, { current: '50' }, { resolved: { max: 54 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		// 24px to reach 54, then 96px more buys four instead of sixteen.
		dragBy(current, 120);
		expect(Number(current.value)).toBe(58);
	});

	it('does not stiffen where the pool has no ceiling', () => {
		const el = render({ max: undefined }, { current: '10' });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		dragBy(current, 60);
		expect(Number(current.value)).toBe(20);
	});
});

describe('pool throw coasts and can be caught', () => {
	const flick = (input: HTMLInputElement) => {
		const down = new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: 0 });
		Object.defineProperty(down, 'timeStamp', { value: 0 });
		input.dispatchEvent(down);
		let t = 0;
		for (const x of [40, 90, 150, 220]) {
			t += 8;
			const move = new PointerEvent('pointermove', { pointerId: 1, clientX: x });
			Object.defineProperty(move, 'timeStamp', { value: t });
			input.dispatchEvent(move);
		}
		const up = new PointerEvent('pointerup', { pointerId: 1, clientX: 220 });
		Object.defineProperty(up, 'timeStamp', { value: t });
		input.dispatchEvent(up);
	};

	it('does not land the whole projection in one frame', () => {
		// The teleport this replaced: the finger lifts and the number jumps.
		const el = render({ max: undefined }, { current: '0' });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		flick(current);
		// Only the drag has landed; the throw is still in flight.
		expect(Number(current.value)).toBe(37);
	});

	it('commits only once the throw has settled', () => {
		const onChange = vi.fn();
		const el = render({ max: undefined }, { current: '0' }, { onChange });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		flick(current);
		expect(onChange).not.toHaveBeenCalled();
	});

	it('is caught by a press on the card, keeping where it reached', () => {
		// The undo this gesture had none of: the throw was over and committed
		// before it could be perceived.
		const onChange = vi.fn();
		const el = render({ max: undefined }, { current: '0' }, { onChange });
		document.body.appendChild(el);
		const current = parts(el).current;
		const card = el.querySelector<HTMLElement>('.sheetsmith-pool');
		if (!current || !card) throw new Error('expected the card');
		flick(current);
		const caught = Number(current.value);
		card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientY: 0 }));
		expect(Number(current.value)).toBe(caught);
		expect(onChange).toHaveBeenCalledWith({ current: String(caught) });
		el.remove();
	});

	it('is caught as a finger lands on the card, before its tap is over', () => {
		const onChange = vi.fn();
		const el = render({ max: undefined }, { current: '0' }, { onChange });
		const { current } = parts(el);
		if (!current) throw new Error('expected the value');
		flick(current);
		pressDown(el.querySelector('.sheetsmith-pool'), { pointerType: 'touch', bubbles: true });
		expect(onChange).toHaveBeenCalledWith({ current: current.value });
	});

	it('holds the scrubbing class until it settles, so the bar keeps pace', () => {
		const el = render({ max: undefined }, { current: '0' });
		const current = parts(el).current;
		const card = el.querySelector<HTMLElement>('.sheetsmith-pool');
		if (!current || !card) throw new Error('expected the card');
		flick(current);
		expect(card.classList.contains('sheetsmith-pool-scrubbing')).toBe(true);
		withFrames(() => card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
		expect(card.classList.contains('sheetsmith-pool-scrubbing')).toBe(false);
	});
});

describe('pool card foot', () => {
	it('routes a press on the fill bar to the pool, not the buffer', () => {
		// The bar is a picture of the pool. Nearest-by-distance handed it to
		// temp, which is merely the lowest control.
		const el = render({ hasTemp: true }, { current: '20', temp: '3' }, {
			resolved: { max: 54 },
		});
		document.body.appendChild(el);
		const track = el.querySelector<HTMLElement>('.sheetsmith-pool-track');
		if (!track) throw new Error('expected the track');
		track.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, clientY: 9999 }),
		);
		expect(document.activeElement).toBe(parts(el).current);
		el.remove();
	});
});

describe('pool buffer feedback', () => {
	it('lights the pill when it absorbs a step', () => {
		// The big number does not move, so the feedback has to be where the
		// change actually happened.
		const el = render({ hasTemp: true }, { current: '20', temp: '4' });
		const step = parts(el).steps[0];
		pressDown(step);
		expect(
			el.querySelector('.sheetsmith-pool-temp')?.classList.contains(
				'sheetsmith-pool-absorbed',
			),
		).toBe(true);
	});

	it('does not light it when the spend reaches the pool', () => {
		const el = render({ hasTemp: true }, { current: '20', temp: '0' });
		const step = parts(el).steps[0];
		pressDown(step);
		expect(
			el.querySelector('.sheetsmith-pool-temp')?.classList.contains(
				'sheetsmith-pool-absorbed',
			),
		).toBe(false);
	});
});

describe('pool discoverability', () => {
	it('announces every route to a number', () => {
		// The drag, the hold and Shift were all undiscoverable at various
		// points. The amount is the only one that no longer needs announcing at
		// all, because it is a labelled control rather than a typing convention.
		const el = render();
		const current = parts(el).current;
		expect(current?.title).toContain('drag sideways');
		const describedBy = current?.getAttribute('aria-describedby');
		expect(describedBy).toBeTruthy();
		const hint = el.querySelector(`#${describedBy}`);
		expect(hint?.textContent).toContain('43-7');
		expect(hint?.textContent).toContain('Drag sideways');
		expect(hint?.textContent).toContain('repeat while held');
		expect(hint?.textContent).toContain('Shift');
		expect(hint?.textContent).toContain('adjust button');
	});

	it('no longer teaches a sign convention the field does not have', () => {
		// The regression guard for the hint as much as for the behaviour: two of
		// its sentences existed only to teach that a leading minus meant
		// something other than a minus, and then to teach the escape hatch for
		// what a minus no longer did.
		const el = render();
		const current = parts(el).current;
		const hint = el.querySelector(`#${current?.getAttribute('aria-describedby')}`);
		expect(hint?.textContent).not.toContain('0-17');
		expect(current?.title).not.toContain('-17');
	});

	it('names the amount control where a glyph cannot', () => {
		// `± ` is one mark in a set with the `−` and `+` beside it, which is what
		// it buys and also what it cannot say. The name and the tooltip carry the
		// words instead, so the glyph is never the only thing that explains it.
		const el = render();
		const { trigger } = parts(el);
		expect(trigger?.textContent).toBe('±');
		expect(trigger?.getAttribute('aria-label')).toBe('Adjust HP by an amount');
		expect(trigger?.title).toContain('Spend or restore');
	});

	it('keeps the direction in words for anyone the arrow does not reach', () => {
		const el = render();
		pressDown(parts(el).trigger);
		const { direction } = parts(el);
		expect(direction?.textContent).toBe('−');
		expect(direction?.getAttribute('aria-label')).toContain('Spending from HP');
		expect(direction?.title).toContain('Select to restore instead');
	});
});

describe('pool throw under reduced motion', () => {
	it('arrives without coasting', () => {
		// The destination is the same either way, so someone who asked for less
		// movement gets the value and not the journey.
		const original = window.matchMedia.bind(window);
		window.matchMedia = (query: string) =>
			({
				matches: query.includes('reduced-motion'),
				media: query,
				addEventListener: () => undefined,
				removeEventListener: () => undefined,
			}) as unknown as MediaQueryList;
		try {
			const el = render({ max: undefined }, { current: '0' });
			const current = parts(el).current;
			if (!current) throw new Error('expected the value');
			const down = new PointerEvent('pointerdown', {
				pointerId: 1,
				button: 0,
				clientX: 0,
			});
			Object.defineProperty(down, 'timeStamp', { value: 0 });
			current.dispatchEvent(down);
			let t = 0;
			for (const x of [40, 90, 150, 220]) {
				t += 8;
				const move = new PointerEvent('pointermove', { pointerId: 1, clientX: x });
				Object.defineProperty(move, 'timeStamp', { value: t });
				current.dispatchEvent(move);
			}
			const up = new PointerEvent('pointerup', { pointerId: 1, clientX: 220 });
			Object.defineProperty(up, 'timeStamp', { value: t });
			// No frames run: the whole throw has to have landed already.
			current.dispatchEvent(up);
			expect(Number(current.value)).toBeGreaterThan(37);
		} finally {
			window.matchMedia = original;
		}
	});
});

describe('pool arithmetic on commit', () => {
	const commit = (input: HTMLInputElement, typed: string) => {
		input.value = typed;
		input.dispatchEvent(new Event('blur'));
	};

	it('subtracts, which is how damage is said at a table', () => {
		// The alternative was the user doing the arithmetic and typing 36.
		const onChange = vi.fn();
		const el = render({}, { current: '43' }, { onChange });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		commit(current, '43-7');
		expect(onChange).toHaveBeenCalledWith({ current: '36' });
		// The field shows the answer, not the sum.
		expect(current.value).toBe('36');
	});

	it('handles a whole expression, through the real parser', () => {
		const el = render({}, { current: '10' });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		commit(current, '10 + 2 * 3');
		expect(current.value).toBe('16');
	});

	it('sets a negative through arithmetic, since a bare sign is now a change', () => {
		// The cost of the delta rule, and its escape hatch. The hint says so.
		const onChange = vi.fn();
		const el = render({}, { current: '43' }, { onChange });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		commit(current, '0-7');
		expect(onChange).toHaveBeenCalledWith({ current: '-7' });
	});

	it('leaves text that is not arithmetic exactly as typed', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '43' }, { onChange });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		commit(current, 'lots');
		expect(onChange).toHaveBeenCalledWith({ current: 'lots' });
	});

	it('leaves a half-typed expression alone rather than guessing', () => {
		const el = render({}, { current: '43' });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		commit(current, '43-');
		expect(current.value).toBe('43-');
	});

	it('repaints the fill from the computed value', () => {
		const el = render({}, { current: '54' }, { resolved: { max: 54 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		commit(current, '54-27');
		expect(
			Number(
				el.querySelector<HTMLElement>('.sheetsmith-pool')?.style.getPropertyValue(
					'--sheetsmith-pool-fill',
				),
			),
		).toBeCloseTo(0.5);
	});
});

describe('pool refuses a step it cannot make', () => {
	it('marks the field rather than doing nothing at all', () => {
		const el = render({}, { current: 'lots' });
		const current = parts(el).current;
		pressDown(parts(el).steps[1]);
		expect(current?.classList.contains('sheetsmith-pool-refused')).toBe(true);
	});

	it('marks it on the arrow keys too, which were equally silent', () => {
		const el = render({}, { current: 'lots' });
		const current = parts(el).current;
		current?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
		expect(current?.classList.contains('sheetsmith-pool-refused')).toBe(true);
	});
});

describe('pool throw with no ceiling', () => {
	it('is bounded even without a max to take a share of', () => {
		const el = render({ max: undefined }, { current: '0' });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		const down = new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: 0 });
		Object.defineProperty(down, 'timeStamp', { value: 0 });
		current.dispatchEvent(down);
		let t = 0;
		// A hard release: 4000px/s would project some sixty units unbounded.
		for (const x of [100, 250, 450, 700]) {
			t += 4;
			const move = new PointerEvent('pointermove', { pointerId: 1, clientX: x });
			Object.defineProperty(move, 'timeStamp', { value: t });
			current.dispatchEvent(move);
		}
		const up = new PointerEvent('pointerup', { pointerId: 1, clientX: 700 });
		Object.defineProperty(up, 'timeStamp', { value: t });
		withFrames(() => current.dispatchEvent(up));
		// 700px of drag is ~117 units; the throw may add at most 25.
		expect(Number(current.value)).toBeLessThanOrEqual(117 + 25);
	});
});

describe('pool gesture is derived from its origin', () => {
	/**
	 * A run of `ticks` steps on one button, then a release.
	 *
	 * Each further `pointerdown` stands in for a repeat tick without waiting,
	 * so this is not `hold`: it counts steps where that one counts milliseconds,
	 * and what is under test here is where the points came from rather than the
	 * ramp that asked for them.
	 */
	const repeat = (button: HTMLButtonElement | undefined, ticks: number) => {
		for (let i = 0; i < ticks; i++) pressDown(button);
		release(button);
	};

	it('refunds the buffer when a gesture reverses to nothing', () => {
		// Incrementally this took a point off the buffer and handed it to the
		// pool, so a press and its reversal left a third state that was neither.
		const el = render({ hasTemp: true }, { current: '43', temp: '8' }, {
			resolved: { max: 54 },
		});
		const { current, temp, steps } = parts(el);
		repeat(steps[0], 1);
		expect(temp?.value).toBe('7');
		// Same gesture, reversed: back to exactly where it started.
		repeat(steps[1], 1);
		expect(temp?.value).toBe('8');
		expect(current?.value).toBe('43');
	});

	it('crosses into the pool and back out again cleanly', () => {
		const el = render({ hasTemp: true }, { current: '43', temp: '2' }, {
			resolved: { max: 54 },
		});
		const { current, temp, steps } = parts(el);
		// Four down: the buffer covers two, the pool takes two.
		repeat(steps[0], 4);
		expect(temp?.value).toBe('0');
		expect(current?.value).toBe('41');
		// Two up within the same gesture: the pool is repaid before the buffer.
		repeat(steps[1], 2);
		expect(current?.value).toBe('43');
		expect(temp?.value).toBe('0');
	});

	it('never drives the buffer below nothing', () => {
		// The pool may run negative because the game decides; the buffer may not,
		// because this component is what defines it.
		const el = render({ hasTemp: true }, { current: '43', temp: '1' }, {
			resolved: { max: 54 },
		});
		const { temp } = parts(el);
		repeat(parts(el).steps[0], 5);
		expect(Number(temp?.value)).toBe(0);
	});

	it('floors a typed buffer value too', () => {
		// The floor has to hold however the value arrived, and typing is the
		// only way in now that the pill has no steppers.
		const onChange = vi.fn();
		const el = render({ hasTemp: true }, { current: '43', temp: '3' }, { onChange });
		const temp = parts(el).temp;
		if (!temp) throw new Error('expected the buffer');
		temp.value = '-5';
		temp.dispatchEvent(new Event('blur'));
		expect(temp.value).toBe('0');
		expect(onChange).toHaveBeenCalledWith({ temp: '0' });
	});

	it('starts a fresh gesture after typing', () => {
		// Typing sets a value outright, so an earlier press is no longer the
		// measure for what comes next.
		const el = render({ hasTemp: true }, { current: '43', temp: '5' }, {
			resolved: { max: 54 },
		});
		const { current, temp, steps } = parts(el);
		if (!current) throw new Error('expected the value');
		repeat(steps[0], 1);
		expect(temp?.value).toBe('4');
		current.value = '30';
		current.dispatchEvent(new Event('blur'));
		repeat(steps[0], 1);
		expect(temp?.value).toBe('3');
		expect(current.value).toBe('30');
	});

	it('retraces a reversed drag exactly', () => {
		const el = render({ hasTemp: true }, { current: '30', temp: '4' }, {
			resolved: { max: 54 },
		});
		const { current, temp } = parts(el);
		if (!current) throw new Error('expected the value');
		const down = new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: 0 });
		Object.defineProperty(down, 'timeStamp', { value: 0 });
		current.dispatchEvent(down);
		const move = (x: number, t: number) => {
			const event = new PointerEvent('pointermove', { pointerId: 1, clientX: x });
			Object.defineProperty(event, 'timeStamp', { value: t });
			current.dispatchEvent(event);
		};
		move(-60, 1000);
		expect(temp?.value).toBe('0');
		expect(current.value).toBe('24');
		// Back to the grab point: the buffer is whole again.
		move(0, 2000);
		expect(temp?.value).toBe('4');
		expect(current.value).toBe('30');
	});
});

describe('pool write coalescing', () => {
	it('writes on its own once the run goes quiet', async () => {
		// The flush paths cover leaving the card; this is the one that covers
		// walking away from it entirely.
		vi.useFakeTimers();
		try {
			const onChange = vi.fn();
			const el = render({}, { current: '22' }, { onChange });
			press(parts(el).steps[0]);
			expect(onChange).not.toHaveBeenCalled();
			vi.advanceTimersByTime(800);
			expect(onChange).toHaveBeenCalledWith({ current: '21' });
		} finally {
			vi.useRealTimers();
		}
	});

	it('does not write from a card that has been replaced', () => {
		// A rebuild detaches the inputs, and a pending write would be reading
		// values out of dead nodes.
		vi.useFakeTimers();
		try {
			const onChange = vi.fn();
			const el = render({}, { current: '22' }, { onChange });
			press(parts(el).steps[0]);
			el.remove();
			vi.advanceTimersByTime(800);
			expect(onChange).not.toHaveBeenCalled();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('pool fill bar press', () => {
	it('routes to the pool by target, whatever the layout geometry', () => {
		const el = render({ hasTemp: true }, { current: '20', temp: '3' }, {
			resolved: { max: 54 },
		});
		const track = el.querySelector<HTMLElement>('.sheetsmith-pool-track');
		if (!track) throw new Error('expected the track');
		track.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		expect(document.activeElement).toBe(parts(el).current);
	});
});

describe('pool buffer pill', () => {
	it('has no steppers: a buffer is replaced, never incremented', () => {
		// Nothing adds temporary points to temporary points, and a second minus
		// on the card meaning something different from the first is a mapping
		// the reader would have to learn.
		const el = render({ hasTemp: true }, { current: '20', temp: '4' });
		const pill = el.querySelector('.sheetsmith-pool-temp');
		expect(pill?.querySelector('.sheetsmith-pool-step')).toBeNull();
		// And the pool's own two are untouched.
		expect(parts(el).steps).toHaveLength(2);
	});

	it('quietens when it holds nothing', () => {
		const empty = render({ hasTemp: true }, { current: '20', temp: '0' });
		expect(
			empty.querySelector('.sheetsmith-pool-temp')?.classList.contains(
				'sheetsmith-pool-temp-empty',
			),
		).toBe(true);
		const held = render({ hasTemp: true }, { current: '20', temp: '4' });
		expect(
			held.querySelector('.sheetsmith-pool-temp')?.classList.contains(
				'sheetsmith-pool-temp-empty',
			),
		).toBe(false);
	});

	it('quietens as the last point is absorbed', () => {
		const el = render({ hasTemp: true }, { current: '20', temp: '1' });
		pressDown(parts(el).steps[0]);
		expect(
			el.querySelector('.sheetsmith-pool-temp')?.classList.contains(
				'sheetsmith-pool-temp-empty',
			),
		).toBe(true);
	});
});

describe('pool applyReset clears the buffer', () => {
	const reset = (
		binding: { action?: 'full' | 'empty' | 'formula'; buffer?: 'clear'; to?: string },
		resolve: (field: string) => number | null = () => 31,
	) =>
		pool.applyReset?.(
			{ current: '3', temp: '7' },
			{ ...config, hasTemp: true },
			{ trigger: 'Long rest', ...binding },
			{ resolve: (field) => resolve(field), explain: () => null },
		);

	it('clears the buffer alongside restoring the pool', () => {
		expect(reset({ action: 'full', buffer: 'clear' })).toEqual({
			ok: true,
			data: { temp: '0', current: '31' },
		});
	});

	it('clears the buffer and leaves the pool alone', () => {
		// The 4e shape: an encounter ends, the buffer goes, hit points stay.
		expect(reset({ buffer: 'clear' })).toEqual({
			ok: true,
			data: { temp: '0' },
		});
	});

	it('leaves the buffer alone unless the binding says to clear it', () => {
		// Which rest clears temporary points is the system's rule, so silence
		// means "do not touch it".
		expect(reset({ action: 'full' })).toEqual({
			ok: true,
			data: { current: '31' },
		});
	});

	it('does not invent a buffer on a pool that has none', () => {
		expect(
			pool.applyReset?.(
				{ current: '3' },
				config,
				{ trigger: 'Long rest', buffer: 'clear' },
				{ resolve: () => 31, explain: () => null },
			),
		).toEqual({ ok: true, data: {} });
	});

	it('still reports a failure when the action cannot resolve', () => {
		const result = reset({ action: 'full', buffer: 'clear' }, () => null);
		expect(result?.ok).toBe(false);
	});

	it('declares that it holds a buffer, so the editor can offer the option', () => {
		expect(pool.hasBuffer).toBe(true);
	});
});


describe('pool value field holds only values', () => {
	/** Typing, as a person does it: keystrokes, then leaving the field. */
	const type = (input: HTMLInputElement, text: string) => {
		input.value = text;
		input.dispatchEvent(new Event('input'));
		input.dispatchEvent(new Event('blur'));
	};

	it('sets a negative rather than reading it as an amount', () => {
		// The convention this replaces. A field cannot tell `-17` the value from
		// `-17` the change, and the ambiguity cost three defects: everything
		// painted from the field read the amount as the value, a caret landing
		// left of the digits turned a spend of two into a value of minus twenty,
		// and a press arriving before the commit took the amount as its origin.
		const onChange = vi.fn();
		const el = render({}, { current: '62' }, { onChange, resolved: { max: 62 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		type(current, '-17');
		expect(current.value).toBe('-17');
		expect(onChange).toHaveBeenCalledWith({ current: '-17' });
	});

	it('cannot be made to write a value the caret invented', () => {
		// What a tap on the left half of the digit used to produce: the caret
		// lands at offset zero, so typing an amount prepends it. As a value this
		// is simply what it says, and the amount control has no caret to land in
		// the wrong place because it starts empty.
		const el = render({}, { current: '5' }, { resolved: { max: 10 } });
		const current = parts(el).current;
		if (!current) throw new Error('expected the value');
		type(current, '-25');
		expect(current.value).toBe('-25');
	});

	it('still settles arithmetic, which is unambiguous', () => {
		// The rule that can live on a value field: it differs from a plain
		// number only when an operator follows one.
		const el = render({ hasTemp: true }, { current: '62', temp: '5' }, {
			resolved: { max: 62 },
		});
		const { current, temp } = parts(el);
		if (!current) throw new Error('expected the value');
		type(current, '62-17');
		expect(current.value).toBe('45');
		// A set, so the buffer is not spent: only the amount control spends.
		expect(temp?.value).toBe('5');
	});

	it('shows no false state while an amount is being entered elsewhere', () => {
		// Finding one, and the reason the amount moved off this field. Typing
		// "-2" here used to drain the fill bar to nothing and mark the number
		// spent for as long as the draft sat there, then snap back to 3. The
		// value and the boundary colour are what must not move; the bar shows
		// the pending amount deliberately, and says so as a preview.
		const el = render({ hasTemp: true }, { current: '5', temp: '0' }, {
			resolved: { max: 10 },
		});
		const { current, trigger, amount } = parts(el);
		if (!current || !amount) throw new Error('expected the fields');
		pressDown(trigger);
		amount.value = '2';
		amount.dispatchEvent(new Event('input'));
		expect(current.value).toBe('5');
		expect(current.classList.contains('sheetsmith-pool-spent')).toBe(false);
	});
});

describe('pool amount control', () => {
	const open = (el: HTMLElement) => {
		const { trigger, amount } = parts(el);
		pressDown(trigger);
		if (!amount) throw new Error('expected the amount field');
		return amount;
	};

	const enter = (amount: HTMLInputElement) => {
		amount.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
	};

	const put = (amount: HTMLInputElement, text: string) => {
		amount.value = text;
		amount.dispatchEvent(new Event('input'));
	};

	it('is closed until it is asked for, so the common path stays a press', () => {
		const el = render();
		const { adjust } = parts(el);
		expect(adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(false);
		expect(el.querySelector('.sheetsmith-pool-controls-adjusting')).toBeNull();
	});

	it('claims no aria-expanded, because it is not a disclosure', () => {
		// The trigger is replaced by the form rather than sitting above it, so
		// the state would be announced on an element nobody can reach. What says
		// the mode changed is focus arriving in a field that names the direction.
		const el = render();
		expect(parts(el).trigger?.hasAttribute('aria-expanded')).toBe(false);
	});

	it('opens on the press and takes the caret, rather than waiting for release', () => {
		const el = render();
		const amount = open(el);
		expect(parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(true);
		expect(document.activeElement).toBe(amount);
	});

	it('stands the steppers down while it is open, so nothing shoves', () => {
		// The panel is wider than the glyph it replaces, and a centred row
		// answers that by pushing the steppers outwards — instantly, on
		// pointer-down, under a finger still on the card. The row's class is what
		// takes them out of the layout for the duration.
		const el = render();
		const controls = el.querySelector('.sheetsmith-pool-controls');
		expect(controls?.classList.contains('sheetsmith-pool-controls-adjusting')).toBe(false);
		open(el);
		expect(controls?.classList.contains('sheetsmith-pool-controls-adjusting')).toBe(true);
		parts(el).amount?.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
		);
		expect(controls?.classList.contains('sheetsmith-pool-controls-adjusting')).toBe(false);
	});

	it('opens from the keyboard too', () => {
		// Activation fires click on the focused trigger, and it bubbles — which
		// is the only reason the listener can live on the wrapper instead. It has
		// to live there: by the time a *pointer* click is dispatched the trigger
		// is already display:none, so the event is delivered to the common
		// ancestor of the press and the release, and a listener on the button
		// would never have run for a pointer at all.
		const el = render();
		parts(el).trigger?.dispatchEvent(
			new MouseEvent('click', { detail: 0, bubbles: true }),
		);
		expect(parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(true);
	});

	it('asks for focus again on the click that follows the press', () => {
		// iOS may decline to raise a keyboard for a focus() made under a
		// prevented pointerdown. The click is a second user gesture, and asking
		// again costs nothing when the first attempt worked — the field already
		// has focus then, so nothing happens.
		const el = render();
		const amount = open(el);
		amount.blur();
		expect(document.activeElement).not.toBe(amount);
		parts(el).adjust?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(document.activeElement).toBe(amount);
	});

	it('does not disturb the entry when the click was aimed at the direction', () => {
		// The toggle hands focus back to the field itself, so the wrapper must
		// keep its hands off a click headed there — and the amount already typed
		// has to survive a change of mind about which way it goes.
		const el = render({}, { current: '62' }, { resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		const { direction } = parts(el);
		direction?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(direction?.textContent).toBe('+');
		expect(amount.value).toBe('17');
		expect(document.activeElement).toBe(amount);
	});

	it('spends a bare amount, so the common path never types a sign', () => {
		// No sign is typed anywhere: the direction is a button, so a spend is
		// press, type the digits, Enter.
		const onChange = vi.fn();
		const el = render({}, { current: '62' }, { onChange, resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		enter(amount);
		expect(parts(el).current?.value).toBe('45');
		expect(onChange).toHaveBeenCalledWith({ current: '45' });
	});

	it('restores when the direction says so', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '45' }, { onChange, resolved: { max: 62 } });
		const amount = open(el);
		const { direction } = parts(el);
		expect(direction?.textContent).toBe('−');
		direction?.dispatchEvent(new MouseEvent('click'));
		expect(direction?.textContent).toBe('+');
		// The default being unmarked is what makes the exception visible.
		expect(direction?.classList.contains('sheetsmith-pool-adjust-restoring')).toBe(true);
		put(amount, '17');
		enter(amount);
		expect(parts(el).current?.value).toBe('62');
		expect(onChange).toHaveBeenCalledWith({ current: '62' });
	});

	it('lets an explicit sign win, and moves the direction to match it', () => {
		// Two sources for one sign is the ambiguity this control exists to
		// remove, so the toggle follows what was typed: the control can never
		// show a direction its own outcome contradicts.
		const el = render({}, { current: '45' }, { resolved: { max: 62 } });
		const amount = open(el);
		const { direction } = parts(el);
		direction?.dispatchEvent(new MouseEvent('click'));
		expect(direction?.textContent).toBe('+');
		put(amount, '-17');
		expect(direction?.textContent).toBe('−');
		expect(direction?.getAttribute('aria-label')).toContain('Spending from HP');
		enter(amount);
		expect(parts(el).current?.value).toBe('28');
	});

	describe('reads the direction from the amount’s value, not its first character', () => {
		// One reading gives the size and the direction, so the toggle, the
		// preview and the write cannot disagree. The first character used to
		// set the toggle while the value set the size, so `-2+5` showed a spend
		// and spent three. Each case asserts what the note holds after Enter.
		const at45 = () => {
			const onChange = vi.fn();
			const el = render({}, { current: '45' }, { onChange, resolved: { max: 62 } });
			const amount = open(el);
			const direction = parts(el).direction;
			if (!direction) throw new Error('expected the direction toggle');
			return { el, amount, direction, onChange };
		};
		// What the note holds after the apply: the reported delta carried
		// through the component's own `write`, since a delta says only what was
		// sent (docs/BACKLOG.md § Patterns).
		const NOTE_AT_45 = '\n```sheet\ncurrent: 45\n```\n';
		const noteAfter = (onChange: ReturnType<typeof vi.fn>) => {
			expect(onChange).toHaveBeenCalledTimes(1);
			const [delta] = onChange.mock.calls[0] as [PoolData];
			return pool.write(delta, NOTE_AT_45, config);
		};
		const holding = (current: string) => NOTE_AT_45.replace('45', current);
		const flip = (direction: HTMLElement) => {
			direction.dispatchEvent(new MouseEvent('click'));
		};
		const fromRestore = () => {
			const opened = at45();
			flip(opened.direction);
			expect(opened.direction.textContent).toBe('+');
			return opened;
		};

		it('restores when a leading minus comes to more than zero', () => {
			const { el, amount, direction, onChange } = at45();
			expect(direction.textContent).toBe('−');
			put(amount, '-2+5');
			expect(direction.textContent).toBe('+');
			expect(direction.getAttribute('aria-label')).toContain('Restoring HP');
			expect(parts(el).preview?.textContent).toBe('+3 → 48');
			enter(amount);
			expect(noteAfter(onChange)).toBe(holding('48'));
			expect(parts(el).current?.value).toBe('48');
		});

		it('spends when a leading plus comes to less than zero', () => {
			const { el, amount, direction, onChange } = fromRestore();
			put(amount, '+2-5');
			expect(direction.textContent).toBe('−');
			expect(parts(el).preview?.textContent).toBe('−3 → 42');
			enter(amount);
			expect(noteAfter(onChange)).toBe(holding('42'));
		});

		it('spends an unsigned amount that comes out negative, whichever way it was set', () => {
			// `2-5` and `-3` are one number typed two ways, so they go one way.
			const { amount, direction, onChange } = fromRestore();
			put(amount, '2-5');
			expect(direction.textContent).toBe('−');
			enter(amount);
			expect(noteAfter(onChange)).toBe(holding('42'));
		});

		it('leaves the direction alone for an unsigned positive amount', () => {
			const { amount, direction, onChange } = fromRestore();
			put(amount, '2+3');
			expect(direction.textContent).toBe('+');
			enter(amount);
			expect(noteAfter(onChange)).toBe(holding('50'));
		});

		it.each(['-2+2', '-0'])(
			'holds the direction and applies nothing for %s, which is zero',
			(text) => {
				const { el, amount, direction, onChange } = fromRestore();
				put(amount, text);
				expect(direction.textContent).toBe('+');
				expect(parts(el).preview?.textContent).toBe('');
				enter(amount);
				expect(onChange).not.toHaveBeenCalled();
				expect(parts(el).current?.value).toBe('45');
				expect(parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(false);
			},
		);

		it('holds still while the amount is being typed, and empties the preview', () => {
			const { el, amount, direction, onChange } = fromRestore();
			put(amount, '-');
			expect(direction.textContent).toBe('+');
			expect(parts(el).preview?.textContent).toBe('');
			put(amount, '-2');
			expect(direction.textContent).toBe('−');
			put(amount, '-2+');
			expect(direction.textContent).toBe('−');
			// An outcome, so it must not hold a stale one: Enter applies nothing.
			expect(parts(el).preview?.textContent).toBe('');
			enter(amount);
			expect(onChange).not.toHaveBeenCalled();
			expect(parts(el).current?.value).toBe('45');
		});

		it('lets a press on the toggle overrule the typed sign until the text changes', () => {
			const { el, amount, direction, onChange } = at45();
			put(amount, '-17');
			flip(direction);
			expect(direction.textContent).toBe('+');
			expect(parts(el).preview?.textContent).toBe('+17 → 62');
			enter(amount);
			expect(noteAfter(onChange)).toBe(holding('62'));
		});

		it('lets the latest edit to the text overrule an earlier press', () => {
			// The pool runs free below zero, so the spend is observable and differs
			// from what a restore would write (215).
			const { el, amount, direction, onChange } = at45();
			put(amount, '-17');
			flip(direction);
			expect(direction.textContent).toBe('+');
			put(amount, '-170');
			expect(direction.textContent).toBe('−');
			expect(parts(el).preview?.textContent).toBe('−170 → -125');
			enter(amount);
			expect(noteAfter(onChange)).toBe(holding('-125'));
		});
	});

	it('asks a phone for the full keyboard, since the amount may be arithmetic', () => {
		// iOS's `numeric` keypad is digits alone, so `2*3` and a typed sign
		// could not be entered there (docs/UI.md §7).
		const el = render({}, { current: '30' }, { resolved: { max: 62 } });
		expect(open(el).inputMode).toBe('text');
	});

	it('takes an expression as the amount', () => {
		const el = render({}, { current: '30' }, { resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '2*3');
		enter(amount);
		expect(parts(el).current?.value).toBe('24');
	});

	it('spends the buffer first, and writes both fields as one change', () => {
		// No route to a number on this card walks past the buffer, and a spend
		// that crossed from it into the pool is one save rather than two.
		const onChange = vi.fn();
		const el = render({ hasTemp: true }, { current: '62', temp: '5' }, {
			onChange,
			resolved: { max: 62 },
		});
		const amount = open(el);
		put(amount, '17');
		enter(amount);
		expect(parts(el).current?.value).toBe('50');
		expect(parts(el).temp?.value).toBe('0');
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(onChange).toHaveBeenCalledWith({ current: '50', temp: '0' });
	});

	it('previews where the amount lands, including the buffer split', () => {
		// The sentence the card had nowhere to put: a spend the buffer covers
		// whole leaves the big number exactly where it was, which the flash on
		// the pill could only report after the fact.
		const el = render({ hasTemp: true }, { current: '62', temp: '5' }, {
			resolved: { max: 62 },
		});
		const amount = open(el);
		put(amount, '17');
		expect(parts(el).preview?.textContent).toBe('−17 → 50 · temp 0');
		put(amount, '3');
		expect(parts(el).preview?.textContent).toBe('−3 → 62 · temp 2');
	});

	it('speaks the pending outcome, for the reader the line cannot reach', () => {
		// The written line is aria-hidden and the bar is a shape, so the rule the
		// card is built on — the outcome on screen before it is applied — was
		// being kept for the eye alone. Debounced, or it narrates every digit.
		vi.useFakeTimers();
		try {
			const el = render({ hasTemp: true }, { current: '62', temp: '5' }, {
				resolved: { max: 62 },
			});
			const amount = open(el);
			put(amount, '1');
			put(amount, '17');
			expect(parts(el).status?.textContent).toBe('');
			vi.advanceTimersByTime(700);
			// Said for speech rather than drawn: the arrow and the middle dot are
			// a shape on a screen and a mess read aloud.
			expect(parts(el).status?.textContent).toBe(
				'Spend 17, 5 from temporary, HP 50, 0 temporary',
			);
		} finally {
			vi.useRealTimers();
		}
	});

	it('never lets a stale preview land on top of a commit', () => {
		vi.useFakeTimers();
		try {
			const el = render({}, { current: '62' }, { resolved: { max: 62 } });
			const amount = open(el);
			put(amount, '17');
			amount.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
			vi.advanceTimersByTime(2000);
			expect(parts(el).status?.textContent).toContain('45');
		} finally {
			vi.useRealTimers();
		}
	});

	it('previews a plain outcome where no buffer is involved', () => {
		const el = render({}, { current: '62' }, { resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		expect(parts(el).preview?.textContent).toBe('−17 → 45');
	});

	it('draws the pending amount on the bar, in the card’s own language', () => {
		// The preview says the outcome as a number; the bar says it as a shape,
		// and the two halves of one piece of feedback should not arrive at
		// different times. The solid bar is always the smaller of the two, so a
		// spend reads as "this stays, this goes" and a restore as "you have this,
		// this arrives" — one rule for both directions.
		const el = render({}, { current: '5' }, { resolved: { max: 10 } });
		const card = el.querySelector<HTMLElement>('.sheetsmith-pool');
		const amount = open(el);
		expect(card?.style.getPropertyValue('--sheetsmith-pool-fill')).toBe('0.5');

		put(amount, '2');
		expect(card?.style.getPropertyValue('--sheetsmith-pool-fill')).toBe('0.3');
		expect(card?.style.getPropertyValue('--sheetsmith-pool-ghost')).toBe('0.5');

		parts(el).direction?.dispatchEvent(new MouseEvent('click'));
		expect(card?.style.getPropertyValue('--sheetsmith-pool-fill')).toBe('0.5');
		expect(card?.style.getPropertyValue('--sheetsmith-pool-ghost')).toBe('0.7');
	});

	it('takes the pending bar back when the amount is abandoned', () => {
		const el = render({}, { current: '5' }, { resolved: { max: 10 } });
		const card = el.querySelector<HTMLElement>('.sheetsmith-pool');
		const amount = open(el);
		put(amount, '2');
		amount.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(card?.style.getPropertyValue('--sheetsmith-pool-fill')).toBe('0.5');
		expect(card?.style.getPropertyValue('--sheetsmith-pool-ghost')).toBe('0');
	});

	it('says which way, not just where it lands', () => {
		// `→ 45` distinguishes a spend from a restore only if the reader
		// remembers they were at 62. The sign is on the line the eye is on.
		const el = render({}, { current: '45' }, { resolved: { max: 62 } });
		const amount = open(el);
		parts(el).direction?.dispatchEvent(new MouseEvent('click'));
		put(amount, '17');
		expect(parts(el).preview?.textContent).toBe('+17 → 62');
	});

	it('names the direction on the field a screen reader is taken to', () => {
		// The preview is aria-hidden and the announcement arrives after the
		// fact, so the field's own name was the only place the direction could
		// be checked before it applied — and it did not mention it.
		const el = render({}, { current: '45' }, { resolved: { max: 62 } });
		const amount = open(el);
		expect(amount.getAttribute('aria-label')).toBe('Amount to spend from HP');
		parts(el).direction?.dispatchEvent(new MouseEvent('click'));
		expect(amount.getAttribute('aria-label')).toBe('Amount to restore to HP');
	});

	it('reserves the outcome line, so typing moves nothing', () => {
		// It used to sit in the row between the direction and nothing, competing
		// for width with a button either side: on a narrow card it wrapped, which
		// grew the card, which grew every card in the grid row beside it. On its
		// own line, always present, the row cannot change shape as the text does.
		const el = render();
		const line = el.querySelector('.sheetsmith-pool-preview');
		expect(line).not.toBeNull();
		// The card, whatever state classes it carries (a ceiling stamps one).
		expect(line?.parentElement).toBe(el.querySelector('.sheetsmith-pool'));
		expect(line?.nextElementSibling?.className).toBe('sheetsmith-pool-controls');
		expect(line?.textContent).toBe('');
	});

	it('says nothing until there is an amount to say it about', () => {
		const el = render({}, { current: '62' }, { resolved: { max: 62 } });
		const amount = open(el);
		expect(parts(el).preview?.textContent).toBe('');
		put(amount, '0');
		expect(parts(el).preview?.textContent).toBe('');
	});

	it('closes and clears once applied, ready for the next amount', () => {
		const el = render({}, { current: '62' }, { resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		enter(amount);
		expect(amount.value).toBe('');
		expect(parts(el).preview?.textContent).toBe('');
		expect(parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(false);
	});

	it('abandons on Escape, as every field on the card does', () => {
		const onChange = vi.fn();
		const el = render({}, { current: '62' }, { onChange, resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		amount.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
		);
		expect(parts(el).current?.value).toBe('62');
		expect(onChange).not.toHaveBeenCalled();
		expect(parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(false);
	});

	it('abandons on the way out rather than spending unasked', async () => {
		// Every field on this card commits on the way out, and that rule is
		// right for a field holding a value and wrong for a control issuing a
		// command. A value can be re-read and retyped because it is still on
		// screen; a stray tap here used to spend seventeen points silently and
		// leave nothing behind to say what did it. A mode dismisses.
		const onChange = vi.fn();
		const el = render({}, { current: '62' }, { onChange, resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		parts(el).current?.focus();
		await new Promise((resolve) => window.setTimeout(resolve, 0));
		expect(parts(el).current?.value).toBe('62');
		expect(onChange).not.toHaveBeenCalled();
		expect(parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(false);
	});

	it('cancels from the direction toggle too, where Escape had a hole', () => {
		// The toggle is a tab stop, and Escape was bound to the field alone.
		const onChange = vi.fn();
		const el = render({}, { current: '62' }, { onChange, resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		const { direction } = parts(el);
		direction?.focus();
		direction?.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
		);
		expect(parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(false);
		expect(amount.value).toBe('');
		expect(onChange).not.toHaveBeenCalled();
	});

	it('does not spend twice when a stepper takes over mid-entry', async () => {
		// It used to: focusing the value field flushed the pending amount, then
		// the step applied on top of the already-spent draft, so 62 with 17
		// typed and one press of minus committed 44. Leaving now abandons the
		// amount, so the press is worth exactly the one point it says.
		const onChange = vi.fn();
		const el = render({}, { current: '62' }, { onChange, resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		const steps = parts(el).steps;
		press(steps[0]);
		await new Promise((resolve) => window.setTimeout(resolve, 0));
		parts(el).current?.dispatchEvent(new Event('blur'));
		expect(onChange).toHaveBeenCalledWith({ current: '61' });
	});

	it('returns focus to the trigger, which survives the rebuild', () => {
		// A commit re-renders the sheet, and the view restores focus by
		// (cell, control index) — see SheetView.captureFocus. The panel's
		// children are in the DOM whether it is open or closed, so the trigger
		// keeps its index and a run of amounts costs one press of ± between
		// them rather than a hunt for a 24px glyph.
		const el = render({}, { current: '62' }, { resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		amount.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
		expect(document.activeElement).toBe(parts(el).trigger);
		const controls = Array.from(el.querySelectorAll(FOCUSABLE));
		const openIndex = controls.indexOf(parts(el).trigger as Element);
		open(el);
		const whileOpen = Array.from(el.querySelectorAll(FOCUSABLE));
		expect(whileOpen.indexOf(parts(el).trigger as Element)).toBe(openIndex);
	});

	it('stays open while focus moves within it', async () => {
		// The direction toggle takes focus off the field, and that must not read
		// as leaving mid-entry.
		const el = render({}, { current: '62' }, { resolved: { max: 62 } });
		const amount = open(el);
		put(amount, '17');
		parts(el).direction?.dispatchEvent(new MouseEvent('click'));
		await new Promise((resolve) => window.setTimeout(resolve, 0));
		expect(parts(el).adjust?.classList.contains('sheetsmith-pool-adjust-open')).toBe(true);
		expect(amount.value).toBe('17');
	});

	it('refuses an amount when there is no number to take it off', () => {
		// Refusing is right, and refusing in silence is a dead control: the mark
		// says the amount was heard and had nothing to apply to.
		const onChange = vi.fn();
		const el = render({}, { current: 'lots' }, { onChange });
		const amount = open(el);
		put(amount, '17');
		expect(parts(el).preview?.textContent).toBe('');
		enter(amount);
		expect(parts(el).current?.value).toBe('lots');
		expect(parts(el).current?.classList.contains('sheetsmith-pool-refused')).toBe(true);
		expect(onChange).not.toHaveBeenCalled();
	});

	it('keeps its own presses, rather than handing them to the value', () => {
		// The card routes a press anywhere on it to the nearest field, and the
		// amount field is not one of those. Without an exemption the control
		// would lose focus to the value the moment it was touched.
		const el = render();
		const amount = open(el);
		pressDown(amount, { bubbles: true });
		expect(document.activeElement).toBe(amount);
	});
});

describe('pool controls sit together under the reading', () => {
	it('gives the number the row to itself', () => {
		// The card divides into what the pool is and what changes it. The value
		// takes the full width and the card's centre line, so a sheet of pools
		// reads as a column of numbers rather than numbers wrapped in chrome.
		const el = render();
		const row = el.querySelector('.sheetsmith-pool-row');
		expect(row?.querySelectorAll('.sheetsmith-pool-step')).toHaveLength(0);
		expect(row?.querySelector('.sheetsmith-pool-adjust')).toBeNull();
		expect(row?.querySelector('.sheetsmith-pool-current')).not.toBeNull();
	});

	it('orders the controls as minus, amount, plus', () => {
		// The two directions either side of "by how much", which is what makes
		// the middle control read as belonging with the two beside it.
		const el = render();
		const controls = el.querySelector('.sheetsmith-pool-controls');
		const order = Array.from(controls?.children ?? []).map((child) => child.className);
		expect(order).toEqual([
			'sheetsmith-pool-step',
			'sheetsmith-pool-adjust',
			'sheetsmith-pool-step',
		]);
		expect(controls?.children[0]?.textContent).toBe('−');
		expect(controls?.children[2]?.textContent).toBe('+');
	});

	it('keeps the fill bar the last thing on the card', () => {
		// The bar bleeds onto the border and reads as the card's own edge, which
		// only holds while there is nothing beneath it to divide from.
		const el = render({ hasTemp: true }, { current: '22', temp: '4' });
		const card = el.querySelector('.sheetsmith-pool');
		const visible = Array.from(card?.children ?? []).filter(
			(child) => !child.classList.contains('sheetsmith-sr-only'),
		);
		// Named by this component's own class rather than by the whole `className`,
		// which is what this case used to read: the claim is about *order*, and a
		// child gaining an unrelated class — the shared label rank did — is not a
		// change to the order it asserts.
		const named = (child: Element) =>
			Array.from(child.classList).find((name) => name.startsWith('sheetsmith-pool-'));
		expect(visible.map(named)).toEqual([
			'sheetsmith-pool-label',
			'sheetsmith-pool-row',
			'sheetsmith-pool-temp',
			// The outcome sits above the controls rather than inside the row, so
			// the row never changes shape as the text does.
			'sheetsmith-pool-preview',
			'sheetsmith-pool-controls',
			'sheetsmith-pool-track',
		]);
	});

	it('keeps the spoken-only children after every visible one', () => {
		// The half the case above filters out, and the half nothing else can see:
		// it drops `sheetsmith-sr-only` on the way past, so the position of the
		// live region and the keyboard hint is asserted by neither it nor the
		// harness. `src/test/spoken-order.ts` holds the reason and the rule.
		//
		// Two here: the announcement region and the hint that describes the hold
		// and drag gestures. Both are built at the top of the render and appended
		// at the very bottom, which is why this component keeps `createElement`
		// (`PATTERNS.md` §5).
		const el = render({ hasTemp: true }, { current: '22', temp: '4' });
		expectSpokenChildrenLast(el.querySelector('.sheetsmith-pool'), 2);
	});
});


/*
 * A max the character owns rather than the layout computing it.
 *
 * The two modes are exclusive, and that is what keeps §4.2's rule against
 * storing a derived value intact: a calculated max is never written to a note,
 * a character's max is never computed from one, and so there is only ever one
 * answer to "what is this character's maximum".
 */
describe('a pool whose max the character owns', () => {
	const owned: Partial<PoolConfig> = { maxSource: 'character', max: undefined };

	it('offers the choice, and calculated is what a layout gets by saying nothing', () => {
		const fields = pool.configFields;
		const source = fields.find((field) => field.key === 'maxSource');
		expect(source?.kind).toBe('select');
		// The first option is the one the editor omits, so every layout written
		// before this reads exactly as it did.
		expect(source?.options?.[0]).toBe('calculated');
		expect(source?.options).toContain('character');
	});

	it('hides the formula in the mode that has no formula', () => {
		const formula = pool.configFields.find((field) => field.key === 'max');
		expect(formula?.visibleWhen).toEqual({
			key: 'maxSource',
			equals: 'calculated',
		});
	});

	it('renders the ceiling as a field rather than a reading', () => {
		const el = render(owned, { current: '22', max: '31' });
		expect(parts(el).maxInput?.value).toBe('31');
		// Still inside the reading, so `22 / 31` is one line and not a form.
		expect(
			el.querySelector('.sheetsmith-pool-ceiling .sheetsmith-pool-max-input'),
		).not.toBeNull();
	});

	it('stays a reading where the layout computes it', () => {
		const el = render({}, { current: '22' });
		expect(parts(el).maxInput).toBeNull();
		expect(parts(el).max?.textContent).toBe('31');
	});

	it('invites the first one to be typed, rather than showing nothing', () => {
		// With no ceiling there is no bar and nothing else to press, so a pool
		// nobody has given a max yet has to show the field or it is a dead end.
		const el = render(owned, { current: '22' });
		expect(parts(el).maxInput?.value).toBe('');
		expect(parts(el).maxInput?.placeholder).toBe('—');
		expect(parts(el).track).toBeNull();
	});

	it('writes the ceiling and the value as one change', () => {
		const onChange = vi.fn();
		const el = render(owned, { current: '22', max: '31' }, { onChange });
		const { maxInput } = parts(el);
		if (!maxInput) throw new Error('expected a max field');
		maxInput.value = '38';
		maxInput.dispatchEvent(new Event('input'));
		maxInput.dispatchEvent(new Event('blur'));
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(onChange).toHaveBeenCalledWith({ max: '38' });
	});

	it('settles arithmetic, which is how a max is actually arrived at', () => {
		// A roll plus a modifier, typed as said.
		const onChange = vi.fn();
		const el = render(owned, { current: '22', max: '31' }, { onChange });
		const { maxInput } = parts(el);
		if (!maxInput) throw new Error('expected a max field');
		maxInput.value = '31+7';
		maxInput.dispatchEvent(new Event('input'));
		maxInput.dispatchEvent(new Event('blur'));
		expect(maxInput.value).toBe('38');
		expect(onChange).toHaveBeenCalledWith({ max: '38' });
	});

	it('repaints the proportion from the max being typed, before it is committed', () => {
		// The ceiling is read rather than captured, which is the whole reason
		// the fill, the boundary colour and the throw's bound go through one
		// function: a max on its way to a new number moves all three.
		const el = render(owned, { current: '22', max: '31' });
		const card = el.querySelector<HTMLElement>('.sheetsmith-pool');
		expect(card?.style.getPropertyValue('--sheetsmith-pool-fill')).toBe(
			String(22 / 31),
		);
		const { maxInput } = parts(el);
		if (!maxInput) throw new Error('expected a max field');
		maxInput.value = '44';
		maxInput.dispatchEvent(new Event('input'));
		expect(card?.style.getPropertyValue('--sheetsmith-pool-fill')).toBe(
			String(22 / 44),
		);
	});

	it('marks the value above a ceiling the reader just lowered', () => {
		const el = render(owned, { current: '22', max: '31' });
		const { current, maxInput } = parts(el);
		expect(current?.classList.contains('sheetsmith-pool-over')).toBe(false);
		if (!maxInput) throw new Error('expected a max field');
		maxInput.value = '20';
		maxInput.dispatchEvent(new Event('input'));
		expect(current?.classList.contains('sheetsmith-pool-over')).toBe(true);
	});

	it('never drains the buffer to raise a ceiling', () => {
		// The arrow keys step it plainly. Spending through the buffer is a rule
		// about the pool, and a max is not the pool.
		const el = render(
			{ ...owned, hasTemp: true },
			{ current: '22', temp: '4', max: '31' },
		);
		const { maxInput, temp } = parts(el);
		maxInput?.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
		);
		expect(maxInput?.value).toBe('30');
		expect(temp?.value).toBe('4');
	});

	it('keeps its own presses, rather than handing them to the value', () => {
		// The card routes a press to the nearest field, and the max sits on the
		// value's own line — so it has to be one of the fields the router knows.
		const el = render(owned, { current: '22', max: '31' });
		const { maxInput } = parts(el);
		maxInput?.focus();
		pressDown(maxInput, { bubbles: true });
		expect(document.activeElement).toBe(maxInput);
	});

	it('publishes the stored ceiling under the same name a formula would', () => {
		// `hp.max` reads the same from either mode: a formula elsewhere asks a
		// pool for its ceiling without knowing where that pool keeps it.
		expect(
			pool.scopeValues?.({ current: '22', max: '31' }, { ...config, ...owned }),
		).toEqual({
			self: { value: '22' },
			named: { max: { label: 'Maximum', ownWord: true, value: '31' } },
		});
	});

	it('restores to the number in the note, with nothing to resolve', () => {
		const result = pool.applyReset?.(
			{ current: '4', max: '31' },
			{ ...config, ...owned },
			{ trigger: 'Long rest', action: 'full' },
			{
				resolve: () => {
					throw new Error('a stored max resolves nothing');
				},
				explain: () => null,
			},
		);
		expect(result).toEqual({ ok: true, data: { current: '31' } });
	});

	it('reports a pool nobody has given a max yet, rather than resetting to nothing', () => {
		const result = pool.applyReset?.(
			{ current: '4' },
			{ ...config, ...owned },
			{ trigger: 'Long rest', action: 'full' },
			{ resolve: () => null, explain: () => null },
		);
		expect(result).toEqual({
			ok: false,
			error: 'it has no max to restore to.',
		});
	});

	it('empties without a max, because zero is zero either way', () => {
		const result = pool.applyReset?.(
			{ current: '4' },
			{ ...config, ...owned },
			{ trigger: 'Long rest', action: 'empty' },
			{ resolve: () => null, explain: () => null },
		);
		expect(result).toEqual({ ok: true, data: { current: '0' } });
	});

	it('stores the ceiling in the note, beside the value it bounds', () => {
		expect(pool.write({ max: '38' }, BODY, config)).toBe(
			'\n```sheet\ncurrent: 22\ntemp: 4\nmax: 38\n```\n',
		);
	});
});

/*
 * **The same split, on the component it was reported against**
 * (`docs/features/modifier-granted-track-segments.md`). A Pool's `max` is a
 * formula that becomes `hp.max`, so `mod.self` inside it meant one number to
 * `env.sheet('hp.max')` and zero to the card: the numeral, the bar's
 * proportion and the throw's bound were all held to a ceiling nothing else on
 * the sheet agreed with. The generic fix corrects it in the same pass, which is
 * the one thing Pool gets out of a Track feature.
 *
 * Driven through a real sheet rather than a stubbed `resolved`, because a
 * fixture that states the ceiling cannot show the card and the published name
 * arriving at the same one.
 */
describe('a modifier pushed at the ceiling', () => {
	const bounded: PoolConfig = { ...config, max: '10 + mod.self' };
	const gear: TableConfig = {
		id: 'worn',
		type: 'table',
		label: 'Worn items',
		position: { col: 3, row: 1, width: 4, height: 2 },
		rowHeader: 'Item',
		rows: [{ label: 'Amulet' }],
		columns: [{ key: 'Modifiers', type: 'modifier' }],
	};

	const sheetOf = (current = '7') => {
		const body = `\n\`\`\`sheet\ncurrent: ${current}\n\`\`\`\n`;
		const gearBody = [
			'| Item | Modifiers |',
			'| --- | --- |',
			'| Amulet | hp.max += 4 as item |',
		].join('\n');
		const poolRead = pool.read(body, bounded);
		const gearRead = table.read(gearBody, gear);
		if (!poolRead.ok || !gearRead.ok) throw new Error('read failed');
		const layout: Layout = { name: 'Test', components: [bounded, gear] };
		const prepared: ReadComponent[] = [
			{ config: bounded, component: pool, data: poolRead.data, error: null },
			{ config: gear, component: table, data: gearRead.data, error: null },
		];
		const { env, modifiers } = buildSheet(layout, prepared);
		const el = document.createElement('div');
		document.body.appendChild(el);
		pool.render(el, bounded, poolRead.data, {
			resolved: resolveFormulaFields(pool, bounded, poolRead.data, env),
			resolveField: makeFieldResolver(pool, bounded, poolRead.data, env),
			onChange: () => undefined,
			modifiers,
		});
		return { el, env };
	};

	it('draws the ceiling the sheet publishes', () => {
		const { el, env } = sheetOf();
		// Both halves in one case: they used to be 10 and 14.
		expect(parts(el).max?.textContent).toBe('14');
		expect(env.sheet('hp.max')).toBe(14);
	});

	it('takes the bar proportion against it', () => {
		// 7 of 14, not 7 of 10: the bar was the most visible half of the split.
		const { el } = sheetOf();
		expect(
			el.querySelector<HTMLElement>('.sheetsmith-pool')?.style.getPropertyValue(
				'--sheetsmith-pool-fill',
			),
		).toBe('0.5');
	});

	it('holds the boundary state to it, so 12 is not over the top', () => {
		// The state the card paints when a value has passed its ceiling. At 12
		// the answer is no against 14 and yes against the 10 the card used to
		// draw, which is what makes this case about the fix rather than about
		// the class.
		const { el } = sheetOf('12');
		expect(parts(el).current?.classList.contains('sheetsmith-pool-over')).toBe(
			false,
		);
		const past = sheetOf('15');
		expect(
			parts(past.el).current?.classList.contains('sheetsmith-pool-over'),
		).toBe(true);
	});
});

/*
 * **The mark and the door on a ceiling a modifier moved**
 * (`docs/features/pool-ceiling-modifier-door.md`).
 *
 * Through a real sheet, as the ceiling suite above is, because the gate is a
 * fact `scopeValues` decides — whether `max` publishes as a formula field — and
 * a stubbed `modifiers` could not show the typed ceiling losing its name.
 */
describe('the door onto a ceiling a modifier moved', () => {
	const gear: TableConfig = {
		id: 'worn',
		type: 'table',
		label: 'Worn items',
		position: { col: 3, row: 1, width: 4, height: 2 },
		rowHeader: 'Item',
		rows: [{ label: 'Amulet' }],
		columns: [{ key: 'Modifiers', type: 'modifier' }],
	};

	const sheetOf = (
		poolConfig: PoolConfig,
		cell: string | null = 'hp.max += 4 as item',
		body = '\n```sheet\ncurrent: 7\n```\n',
	) => {
		const gearBody = [
			'| Item | Modifiers |',
			'| --- | --- |',
			`| Amulet | ${cell ?? ''} |`,
		].join('\n');
		const poolRead = pool.read(body, poolConfig);
		const gearRead = table.read(gearBody, gear);
		if (!poolRead.ok || !gearRead.ok) throw new Error('read failed');
		const layout: Layout = { name: 'Test', components: [poolConfig, gear] };
		const prepared: ReadComponent[] = [
			{ config: poolConfig, component: pool, data: poolRead.data, error: null },
			{ config: gear, component: table, data: gearRead.data, error: null },
		];
		const { env, modifiers } = buildSheet(layout, prepared);
		const el = document.createElement('div');
		document.body.appendChild(el);
		pool.render(el, poolConfig, poolRead.data, {
			resolved: resolveFormulaFields(pool, poolConfig, poolRead.data, env),
			resolveField: makeFieldResolver(pool, poolConfig, poolRead.data, env),
			explainField: makeFieldExplainer(pool, poolConfig, poolRead.data, env),
			onChange: () => undefined,
			modifiers,
		});
		return { el, env, modifiers };
	};

	const derived: PoolConfig = { ...config, max: '10 + mod.self' };
	const doorOf = (el: HTMLElement) =>
		el.querySelectorAll<HTMLButtonElement>('button.sheetsmith-pool-modifier-button');

	afterEach(() => closePopover());

	it('marks the numeral, which reads the pushed ceiling, as the fill does', () => {
		const { el } = sheetOf(derived);
		const max = parts(el).max;
		expect(max?.textContent).toBe('14');
		expect(max?.classList.contains('sheetsmith-pool-max-modified')).toBe(true);
		// 7 of 14: the fill reads the same number the mark sits under.
		expect(
			el.querySelector<HTMLElement>('.sheetsmith-pool')?.style.getPropertyValue(
				'--sheetsmith-pool-fill',
			),
		).toBe('0.5');
	});

	it('marks a lowered ceiling too, since the mark says moved and not granted', () => {
		const { el } = sheetOf(derived, 'hp.max += -3 as item');
		expect(parts(el).max?.textContent).toBe('7');
		expect(parts(el).max?.classList.contains('sheetsmith-pool-max-modified')).toBe(
			true,
		);
		expect(doorOf(el)).toHaveLength(1);
	});

	it('leaves a ceiling unmarked where its one modifier was already met, and lists it', () => {
		const { el } = sheetOf(derived, 'hp.max >= 3');
		expect(parts(el).max?.textContent).toBe('10');
		expect(el.querySelector('.sheetsmith-pool-max-modified')).toBeNull();
		expect(doorOf(el)).toHaveLength(1);
	});

	it('draws one info door named for the pool, described by a twin holding the breakdown', () => {
		const { el, modifiers } = sheetOf(derived);
		const doors = doorOf(el);
		expect(doors).toHaveLength(1);
		const door = doors[0] as HTMLButtonElement;
		expect(door.type).toBe('button');
		expect(door.getAttribute('aria-label')).toBe('Modifiers on HP');
		expect(door.querySelector('svg.lucide-info')).not.toBeNull();
		const expected = modifierBreakdown(modifiers.breakdown('hp.max'), 14);
		expect(expected).toContain('Amulet — item +4');
		const twin = el.ownerDocument.getElementById(
			door.getAttribute('aria-describedby') ?? '',
		);
		expect(twin?.classList.contains('sheetsmith-sr-only')).toBe(true);
		expect(twin?.textContent).toBe(expected);
		expect(
			el.querySelector('.sheetsmith-pool')?.classList.contains('sheetsmith-pool-has-door'),
		).toBe(true);
	});

	it('opens the same text in the shared popover, and keeps the twin after it closes', () => {
		const { el, modifiers } = sheetOf(derived);
		const door = doorOf(el)[0] as HTMLButtonElement;
		door.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(document.querySelector('.sheetsmith-popover')?.textContent).toBe(
			modifierBreakdown(modifiers.breakdown('hp.max'), 14),
		);
		closePopover();
		// The popover points the door at itself while open and gives the twin
		// back on close, so a press does not cost a listener the account.
		expect(door.getAttribute('aria-describedby')).toBe('sheetsmith-pool-modified-hp');
	});

	it('keeps its spoken children last, the twin among them', () => {
		const { el } = sheetOf(derived);
		expectSpokenChildrenLast(el.querySelector('.sheetsmith-pool'), 3);
	});

	it('draws nothing at all where nothing is pushed', () => {
		const { el } = sheetOf(derived, null);
		expect(parts(el).max?.textContent).toBe('10');
		expect(el.querySelector('.sheetsmith-pool-max-modified')).toBeNull();
		expect(doorOf(el)).toHaveLength(0);
		expect(el.querySelector('[id^="sheetsmith-pool-modified-"]')).toBeNull();
		expect(el.querySelector('.sheetsmith-pool-has-door')).toBeNull();
	});

	it('draws neither on a typed ceiling, even with a leftover formula that reads the slot', () => {
		const typed: PoolConfig = {
			...config,
			maxSource: 'character',
			max: '10 + mod.self',
		};
		const { el } = sheetOf(typed, undefined, '\n```sheet\ncurrent: 7\nmax: 20\n```\n');
		// The typed number is the ceiling, untouched by the push.
		expect(parts(el).maxInput?.value).toBe('20');
		expect(el.querySelector('.sheetsmith-pool-max-modified')).toBeNull();
		expect(doorOf(el)).toHaveLength(0);
		expect(el.querySelector('.sheetsmith-pool-has-door')).toBeNull();
	});

	it('leaves a "?" unmarked and leads its door with the sentence the "?" carries', () => {
		const broken: PoolConfig = { ...config, max: 'nowhere + mod.self' };
		const { el } = sheetOf(broken);
		const max = parts(el).max;
		expect(max?.textContent).toBe('?');
		expect(max?.classList.contains('sheetsmith-pool-max-modified')).toBe(false);
		const door = doorOf(el)[0];
		if (door === undefined) throw new Error('no door');
		const twin = el.ownerDocument.getElementById(
			door.getAttribute('aria-describedby') ?? '',
		);
		const sentence = max?.getAttribute('title') ?? '';
		expect(sentence).not.toBe('');
		expect(twin?.textContent?.startsWith(`${sentence}\n\n`)).toBe(true);
		expect(twin?.textContent).toContain('Amulet — item +4');
	});

	it('lights itself rather than the card under a hover or a press', () => {
		const { el } = sheetOf(derived);
		const card = el.querySelector('.sheetsmith-pool') as HTMLElement;
		const door = doorOf(el)[0] as HTMLButtonElement;
		door.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
		expect(card.classList.contains('sheetsmith-pool-control-hot')).toBe(true);
		pressDown(door, { bubbles: true });
		expect(card.classList.contains('sheetsmith-pool-control-pressed')).toBe(true);
		// And stops on a release anywhere, the pointer having left the card.
		release(document.body, { bubbles: true });
		expect(card.classList.contains('sheetsmith-pool-control-pressed')).toBe(false);
		// The label beside it is the card's own surface, so it lights the card.
		el.querySelector('.sheetsmith-pool-label')?.dispatchEvent(
			new PointerEvent('pointerover', { bubbles: true }),
		);
		expect(card.classList.contains('sheetsmith-pool-control-hot')).toBe(false);
	});

	it.each([
		['released', release],
		['canceled', cancel],
	] as const)('leaves the window hearing nothing once a press is %s', (_how, end) => {
		const adds = vi.spyOn(window, 'addEventListener');
		const removes = vi.spyOn(window, 'removeEventListener');
		const { el } = sheetOf(derived);
		// Drawn, and nothing pressed: a sheet nobody sees is drawn too.
		expect(adds).not.toHaveBeenCalled();
		const card = el.querySelector('.sheetsmith-pool') as HTMLElement;
		const door = doorOf(el)[0] as HTMLButtonElement;
		for (let press = 0; press < 2; press++) {
			pressDown(door, { bubbles: true });
			expect(card.classList.contains('sheetsmith-pool-control-pressed')).toBe(true);
			end(document.body, { bubbles: true });
			expect(card.classList.contains('sheetsmith-pool-control-pressed')).toBe(false);
		}
		const pairs = (calls: readonly (readonly unknown[])[]) => calls.map(([type, listener]) => ({ type, listener }));
		expect(adds).toHaveBeenCalledTimes(4);
		expect(pairs(removes.mock.calls)).toEqual(pairs(adds.mock.calls));
		adds.mockRestore();
		removes.mockRestore();
	});

	it('takes a press on the door without handing focus to a field', () => {
		const { el } = sheetOf(derived);
		const door = doorOf(el)[0] as HTMLButtonElement;
		const before = document.activeElement;
		pressDown(door, { bubbles: true });
		expect(document.activeElement).toBe(before);
		expect(document.activeElement).not.toBe(parts(el).current);
		// The same press on the label beside it does reach the field, so the
		// case above is about the door and not about a router that never runs.
		pressDown(el.querySelector('.sheetsmith-pool-label'), { bubbles: true });
		expect(document.activeElement).toBe(parts(el).current);
	});
});

/**
 * Which keyboard each of the card's fields asks a phone for (docs/UI.md §7).
 * iOS's `numeric` keypad is digits alone, so a field that accepts a sign or
 * settles arithmetic takes `text`, and only a field whose every valid value is a
 * non-negative whole number keeps the keypad.
 */
describe('the keyboard a pool asks a phone for', () => {
	it('gives the value the full keyboard, for its arithmetic and its minus', () => {
		expect(parts(render()).current?.inputMode).toBe('text');
	});

	it('gives a character-owned max the full keyboard, for its arithmetic', () => {
		const el = render({ maxSource: 'character', max: undefined }, { current: '22', max: '31' });
		expect(parts(el).maxInput?.inputMode).toBe('text');
	});

	it('keeps the keypad on the buffer, whose every valid value is a non-negative whole number', () => {
		const el = render({ hasTemp: true }, { current: '22', temp: '4' });
		expect(parts(el).temp?.inputMode).toBe('numeric');
	});
});

/*
 * docs/features/number-field-focus-select.md: the value focused without an
 * aimed caret selects its number, so `27`, a tap and `-5` settles `-5`.
 */
describe('pool: focusing the value selects its number', () => {
	const value = (ctx: Partial<RenderContext> = {}) => {
		const current = parts(render({}, { current: '27' }, ctx)).current;
		if (!current) throw new Error('expected the value');
		return current;
	};

	const selected = (input: HTMLInputElement) => [input.selectionStart, input.selectionEnd];

	it('selects the whole number on a touch press', () => {
		const current = value();
		current.setSelectionRange(1, 1);
		pressToFocus(current, 'touch');
		expect(selected(current)).toEqual([0, 2]);
	});

	it('leaves the caret where a mouse press aimed it', () => {
		const current = value();
		current.setSelectionRange(1, 1);
		pressToFocus(current, 'mouse');
		expect(selected(current)).toEqual([1, 1]);
	});

	it('selects the whole number on keyboard or programmatic focus', () => {
		const current = value();
		current.setSelectionRange(1, 1);
		current.focus();
		expect(selected(current)).toEqual([0, 2]);
	});

	it('collapses the selection when a second touch press lands on it', () => {
		// A tap on selected text opens iOS's edit menu, so the press clears it
		// on the way down and the platform places the caret.
		const current = value();
		if (!current) throw new Error('expected the field');
		pressToFocus(current, 'touch');
		expect(selected(current)).toEqual([0, 2]);
		pressDown(current, { pointerType: 'touch' });
		expect(current.selectionStart).toBe(current.selectionEnd);
	});

	for (const pointerType of ['mouse', 'pen']) {
		it(`keeps the selection when a second ${pointerType} press lands on it`, () => {
			const current = value();
			if (!current) throw new Error('expected the field');
			current.focus();
			expect(selected(current)).toEqual([0, 2]);
			pressDown(current, { pointerType });
			expect(selected(current)).toEqual([0, 2]);
		});
	}

	for (const end of ['cancel', 'lift'] as const) {
		it(`keeps the number selected under a finger that only passes over it, on a ${end}`, () => {
			const { current } = parts(render());
			if (!current) throw new Error('expected the value');
			pressToFocus(current, 'touch');
			fingerPass(current, end);
			// Or the next digit would be added to the number, not take its place.
			expect([current.selectionStart, current.selectionEnd]).toEqual([0, 2]);
		});
	}

	it('does not reselect on a second touch press into the focused value', () => {
		const current = value();
		pressToFocus(current, 'touch');
		current.setSelectionRange(1, 1);
		pressToFocus(current, 'touch');
		expect(selected(current)).toEqual([1, 1]);
	});

	it('replaces the number with what is typed after a tap', () => {
		const onChange = vi.fn();
		const current = value({ onChange });
		pressToFocus(current, 'touch');
		current.setRangeText('-5', current.selectionStart ?? 0, current.selectionEnd ?? 0, 'end');
		current.blur();
		expect(current.value).toBe('-5');
		expect(JSON.stringify(onChange.mock.calls)).toContain('-5');
	});

	it('commits nothing when a touch focus is followed by a blur', () => {
		const onChange = vi.fn();
		const current = value({ onChange });
		pressToFocus(current, 'touch');
		current.blur();
		expect(onChange).not.toHaveBeenCalled();
	});

	it('still scrubs under a pen from a focused value a tap had selected', () => {
		const onChange = vi.fn();
		const current = value({ onChange, resolved: { max: 200 } });
		pressToFocus(current, 'touch');
		expect(selected(current)).toEqual([0, 2]);
		pressDown(current, { pointerType: 'pen', clientX: 0 });
		for (const x of [12, 24, 36, 48, 60]) {
			const move = new PointerEvent('pointermove', {
				pointerId: 1,
				pointerType: 'pen',
				clientX: x,
				cancelable: true,
			});
			Object.defineProperty(move, 'timeStamp', { value: x * 20 });
			current.dispatchEvent(move);
		}
		release(current, { pointerType: 'pen', clientX: 60 });
		current.click();
		expect(Number(current.value)).toBeGreaterThan(27);
		expect(current.selectionStart).toBe(current.selectionEnd);
	});

	it('leaves no selection after a scrub a pen began before the focus', () => {
		const current = value({ resolved: { max: 200 } });
		pressDown(current, { pointerType: 'pen', clientX: 0 });
		current.focus();
		for (const x of [12, 24, 36]) {
			current.dispatchEvent(
				new PointerEvent('pointermove', {
					pointerId: 1,
					pointerType: 'pen',
					clientX: x,
					cancelable: true,
				}),
			);
		}
		release(current, { pointerType: 'pen', clientX: 36 });
		current.click();
		// The scrub stepped the value, and the end of the press brought no
		// selection back.
		expect(Number(current.value)).toBeGreaterThan(27);
		expect(current.selectionStart).toBe(current.selectionEnd);
	});
});

/*
 * docs/features/pool-temp-refuses.md: every valid buffer is a non-negative whole
 * number of points (SPEC §4.2, docs/UI.md §7). A fraction or a word is refused
 * — the draft stays, the note is not written — and a negative is still settled
 * to the floor rather than refused.
 */
describe('a buffer its rule refuses', () => {
	const withTemp = (temp: string, onChange = vi.fn()) => {
		const el = render({ hasTemp: true }, { current: '20', temp }, {
			onChange,
			resolved: { max: 54 },
		});
		const found = parts(el);
		if (!found.temp || !found.current) throw new Error('expected both fields');
		return { el, onChange, ...found, temp: found.temp, current: found.current };
	};
	const notice = (el: HTMLElement) =>
		el.querySelector<HTMLElement>('.sheetsmith-pool > .sheetsmith-error');
	const pill = (el: HTMLElement) => el.querySelector('.sheetsmith-pool-temp');
	const commit = (field: HTMLInputElement, text: string) => {
		field.focus();
		field.value = text;
		field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
	};

	it.each(['2.5', 'abc'])('refuses a typed %s, keeps the draft and writes nothing', (text) => {
		const { el, onChange, temp, status } = withTemp('4');
		commit(temp, text);
		temp.dispatchEvent(new Event('blur'));
		expect(onChange).not.toHaveBeenCalled();
		expect(temp.value).toBe(text);
		const said = `Not saved. Temporary points are a whole number of 0 or more, so "${text}" cannot be stored. Type a whole number, or clear the field.`;
		expect(notice(el)?.textContent).toBe(said);
		expect(status?.textContent).toBe(said);
		expect(pill(el)?.classList.contains('sheetsmith-pool-temp-refused')).toBe(true);
		expect(temp.getAttribute('aria-invalid')).toBe('true');
		expect(temp.getAttribute('aria-describedby')).toBe(notice(el)?.id);
	});

	it('puts the stored buffer back on Escape after a refusal', () => {
		const { el, temp } = withTemp('4');
		commit(temp, '2.5');
		temp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		temp.dispatchEvent(new Event('blur'));
		expect(temp.value).toBe('4');
		expect(notice(el)).toBeNull();
		expect(temp.hasAttribute('aria-invalid')).toBe(false);
	});

	it('clears the refusal once a whole number commits', () => {
		const { el, onChange, temp } = withTemp('4');
		commit(temp, 'abc');
		commit(temp, '6');
		expect(onChange).toHaveBeenCalledWith({ temp: '6' });
		expect(notice(el)).toBeNull();
		expect(pill(el)?.classList.contains('sheetsmith-pool-temp-refused')).toBe(false);
		expect(temp.hasAttribute('aria-describedby')).toBe(false);
	});

	it('still settles a negative to the floor rather than refusing it', () => {
		const { el, onChange, temp } = withTemp('4');
		commit(temp, '-3');
		expect(onChange).toHaveBeenCalledWith({ temp: '0' });
		expect(temp.value).toBe('0');
		expect(notice(el)).toBeNull();
	});

	it('does not carry a refused draft into another field\'s commit', () => {
		// The value's commit reads every field on the card, so a refused buffer
		// beside it would otherwise ride into the note with the value's change.
		const { onChange, temp, current } = withTemp('4');
		commit(temp, 'abc');
		current.value = '18';
		current.dispatchEvent(new Event('blur'));
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(onChange).toHaveBeenCalledWith({ current: '18' });
		expect(temp.value).toBe('abc');
	});

	it('stops a step down on an empty buffer at zero', () => {
		const { temp } = withTemp('');
		temp.focus();
		temp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
		expect(temp.value).toBe('0');
		temp.value = '0';
		temp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true }));
		expect(temp.value).toBe('0');
	});

	describe('already in the note', () => {
		it.each(['2.5', 'abc'])('marks a stored %s on first paint, unannounced', (stored) => {
			const { el, temp, status } = withTemp(stored);
			expect(temp.value).toBe(stored);
			expect(notice(el)?.textContent).toBe(
				`Temporary points are a whole number of 0 or more, so the note's "${stored}" counts as none. Type a whole number, or clear the field.`,
			);
			expect(pill(el)?.classList.contains('sheetsmith-pool-temp-refused')).toBe(true);
			expect(temp.getAttribute('aria-invalid')).toBe('true');
			expect(status?.textContent).toBe('');
		});

		it('marks nothing for a whole number, an empty buffer or a negative', () => {
			for (const stored of ['4', '', '0', '-2']) {
				const { el, temp } = withTemp(stored);
				expect(notice(el)).toBeNull();
				expect(temp.hasAttribute('aria-invalid')).toBe(false);
				document.body.replaceChildren();
			}
		});

		it('keeps the mark through a blur that changed nothing', () => {
			const { el, onChange, temp } = withTemp('2.5');
			temp.focus();
			temp.dispatchEvent(new Event('blur'));
			expect(onChange).not.toHaveBeenCalled();
			expect(notice(el)?.textContent).toContain('the note\'s "2.5" counts as none');
		});

		it('spends nothing from it, and never rewrites it', () => {
			// The card acts on what the mark says, and the note keeps what it has:
			// a step down comes off the pool, and the buffer is not written as 0.
			const { el, onChange, steps, current, temp } = withTemp('2.5');
			press(steps[0]);
			expect(current.value).toBe('19');
			expect(temp.value).toBe('2.5');
			settle(el);
			expect(onChange).toHaveBeenCalledWith({ current: '19' });
			expect(JSON.stringify(onChange.mock.calls)).not.toContain('temp');
		});

		it('takes a whole number typed over it, which clears the mark', () => {
			const { el, onChange, temp } = withTemp('abc');
			commit(temp, '3');
			expect(onChange).toHaveBeenCalledWith({ temp: '3' });
			expect(notice(el)).toBeNull();
		});

		it('widens the field to what it holds while marked, and only then', () => {
			// Three digits is a box for points, and the mark is by definition
			// about text that is not points: at that width `2.5` showed `2.`.
			const { temp } = withTemp('abc');
			expect(temp.style.getPropertyValue('--sheetsmith-pool-temp-chars')).toBe('3');
			// Typing does not move it: the count is taken when the mark is drawn.
			temp.value = 'abcdef';
			temp.dispatchEvent(new Event('input'));
			expect(temp.style.getPropertyValue('--sheetsmith-pool-temp-chars')).toBe('3');
			commit(temp, '1.25');
			expect(temp.style.getPropertyValue('--sheetsmith-pool-temp-chars')).toBe('4');
			commit(temp, '6');
			expect(temp.style.getPropertyValue('--sheetsmith-pool-temp-chars')).toBe('');
		});

		it('keeps the mark under the pill and the fill bar last', () => {
			const { el } = withTemp('abc');
			const card = el.querySelector('.sheetsmith-pool');
			const visible = Array.from(card?.children ?? []).filter(
				(child) => !child.classList.contains('sheetsmith-sr-only'),
			);
			const at = visible.findIndex((child) => child.classList.contains('sheetsmith-error'));
			expect(visible[at - 1]?.classList.contains('sheetsmith-pool-temp')).toBe(true);
			expect(visible.at(-1)?.classList.contains('sheetsmith-pool-track')).toBe(true);
		});
	});
});

/*
 * **Temporary points a modifier grants** (`docs/features/granted-temporary-points.md`).
 *
 * Through a real sheet, as the ceiling's door is: the buffer is a fact
 * `scopeValues` declares and the walk folds, and a stubbed `modifiers` could
 * not show a grant ending with its row.
 */
describe('temporary points a modifier grants', () => {
	const hp: PoolConfig = { ...config, max: '30', hasTemp: true };
	const gear: TableConfig = {
		id: 'gear',
		type: 'table',
		label: 'Gear',
		position: { col: 3, row: 1, width: 4, height: 2 },
		rowHeader: 'Item',
		openRows: true,
		columns: [
			{ key: 'Worn', type: 'toggle' },
			{ key: 'Modifiers', type: 'modifier' },
		],
	};
	const fence = (...lines: string[]) => `\n\`\`\`sheet\n${lines.join('\n')}\n\`\`\`\n`;
	const gearOf = (...rows: [string, boolean, string][]) =>
		[
			'| Item | Worn | Modifiers |',
			'| --- | --- | --- |',
			...rows.map(([item, worn, cell]) => `| ${item} | ${worn ? 'yes' : ''} | ${cell} |`),
		].join('\n');

	/** The view's held notices, one map per open note, as `SheetView` holds them. */
	let held = new Map<string, string>();
	afterEach(() => {
		held = new Map();
	});
	const sheetOf = (
		poolBody: string,
		gearBody: string,
		onChange = vi.fn(),
		poolConfig: PoolConfig = hp,
		notices: Map<string, string> = held,
		gearConfig: TableConfig = gear,
	) => {
		const poolRead = pool.read(poolBody, poolConfig);
		const gearRead = table.read(gearBody, gearConfig);
		if (!poolRead.ok || !gearRead.ok) throw new Error('read failed');
		const layout: Layout = { name: 'Test', components: [poolConfig, gearConfig] };
		const prepared: ReadComponent[] = [
			{ config: poolConfig, component: pool, data: poolRead.data, error: null },
			{ config: gearConfig, component: table, data: gearRead.data, error: null },
		];
		const { env, modifiers } = buildSheet(layout, prepared);
		const el = document.createElement('div');
		document.body.appendChild(el);
		pool.render(el, poolConfig, poolRead.data, {
			resolved: resolveFormulaFields(pool, poolConfig, poolRead.data, env),
			resolveField: makeFieldResolver(pool, poolConfig, poolRead.data, env),
			explainField: makeFieldExplainer(pool, poolConfig, poolRead.data, env),
			onChange,
			modifiers,
			heldNotice: notices.get(poolConfig.id),
			onHoldNotice: (stored) => {
				if (stored === null) notices.delete(poolConfig.id);
				else notices.set(poolConfig.id, stored);
			},
		});
		return { el, env, onChange, data: poolRead.data, ...parts(el) };
	};

	describe('the note', () => {
		it('round-trips spent records byte for byte, a hand-spaced one included', () => {
			const body = fence('current: 22', 'temp: 3', 'spent · Gear · Ring:    1', 'spent · Wild Shape · Brown Bear: 4');
			const read = pool.read(body, hp);
			if (!read.ok || read.data === null) throw new Error('read failed');
			expect(read.data.spent).toEqual({ 'Gear · Ring': '1', 'Wild Shape · Brown Bear': '4' });
			expect(pool.write({}, body, hp)).toBe(body);
			expect(pool.write(read.data, body, hp)).toBe(body);
		});

		it('counts a record the rule refuses as none, marks it, and never rewrites it', () => {
			const body = fence('current: 22', 'temp: 0', 'spent · Gear · Ring: x');
			const { temp, onChange, el } = sheetOf(body, gearOf(['Ring', true, 'hp.temp >= 5 when Worn']));
			expect(temp?.value).toBe('5');
			expect(el.querySelector('.sheetsmith-sr-only')?.textContent).toContain(
				'The note\'s "x" is not a whole number, so it counts as none spent',
			);
			settle(el);
			expect(onChange).not.toHaveBeenCalled();
		});

		it('writes temp and every drained record in one change', () => {
			const body = fence('current: 22', 'temp: 4');
			const { el, steps, onChange, temp } = sheetOf(
				body,
				gearOf(['Ring', true, 'hp.temp >= 5 when Worn'], ['Amulet', true, 'hp.temp >= 3 when Worn']),
			);
			expect(temp?.value).toBe('5');
			press(steps[0], { shiftKey: true });
			expect(temp?.value).toBe('0');
			expect(parts(el).current?.value).toBe('17');
			settle(el);
			expect(onChange).toHaveBeenCalledTimes(1);
			expect(onChange).toHaveBeenCalledWith({
				current: '17',
				temp: '0',
				spent: { 'Gear · Ring': '5', 'Gear · Amulet': '3' },
			});
			// The record's line lands after the fence's other entries.
			expect(pool.write(onChange.mock.calls[0]?.[0] as PoolData, body, hp)).toBe(
				fence('current: 17', 'temp: 0', 'spent · Gear · Ring: 5', 'spent · Gear · Amulet: 3'),
			);
		});

		it('the owner’s case: stored 5 and a grant of 10 take a spend of 7, then of 4, through the pool', () => {
			const gearBody = gearOf(['Ring', true, 'hp.temp >= 10 when Worn']);
			const first = sheetOf(fence('current: 22', 'temp: 5'), gearBody);
			expect(first.temp?.value).toBe('10');
			pressDown(first.trigger);
			if (first.amount === null) throw new Error('no amount');
			first.amount.value = '7';
			first.amount.dispatchEvent(new Event('input'));
			first.amount.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
			expect(first.onChange).toHaveBeenCalledTimes(1);
			const spent = first.onChange.mock.calls[0]?.[0] as PoolData;
			// The pool loses nothing: the buffer took all seven.
			expect(spent).toEqual({ temp: '0', spent: { 'Gear · Ring': '7' } });
			expect(first.temp?.value).toBe('3');
			// The rebuilt sheet, from what that wrote.
			const written = pool.write(spent, fence('current: 22', 'temp: 5'), hp);
			document.body.replaceChildren();
			const second = sheetOf(written, gearBody);
			expect(second.temp?.value).toBe('3');
			pressDown(second.trigger);
			if (second.amount === null) throw new Error('no amount');
			second.amount.value = '4';
			second.amount.dispatchEvent(new Event('input'));
			second.amount.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
			// Three from the grant, one from the pool.
			expect(second.onChange).toHaveBeenCalledWith({ current: '21', spent: { 'Gear · Ring': '10' } });
			expect(second.temp?.value).toBe('0');
		});

		it('refunds every grant a step down drained, on the step back up', () => {
			const body = fence('current: 22', 'temp: 4', 'spent · Gear · Ring: 1');
			const { el, steps, onChange, temp } = sheetOf(
				body,
				gearOf(['Ring', true, 'hp.temp >= 5 when Worn'], ['Amulet', true, 'hp.temp >= 3 when Worn']),
			);
			press(steps[0]);
			press(steps[0]);
			expect(temp?.value).toBe('2');
			press(steps[1]);
			press(steps[1]);
			expect(temp?.value).toBe('4');
			settle(el);
			expect(onChange).not.toHaveBeenCalled();
		});

		it('puts back everything a press it then loses had drained', () => {
			const body = fence('current: 22', 'temp: 3', 'spent · Gear · Ring: 1');
			const ring = gearOf(['Ring', true, 'hp.temp >= 5 when Worn']);
			const alone = sheetOf(body, ring);
			expect(alone.temp?.value).toBe('4');
			pressDown(alone.steps[0]);
			expect(alone.temp?.value).toBe('3');
			cancel(alone.steps[0]);
			expect(alone.temp?.value).toBe('4');
			settle(alone.el);
			expect(alone.onChange).not.toHaveBeenCalled();
			// The next press starts from there, and not from what was drained.
			press(alone.steps[0]);
			settle(alone.el);
			expect(alone.onChange.mock.calls).toEqual([[{ temp: '2', spent: { 'Gear · Ring': '2' } }]]);

			// And in a run already going, the steps before it stand.
			const run = sheetOf(body, ring);
			press(run.steps[0]);
			pressDown(run.steps[0]);
			cancel(run.steps[0]);
			press(run.steps[1]);
			expect(run.temp?.value).toBe('4');
			settle(run.el);
			expect(run.onChange).not.toHaveBeenCalled();
		});

		it('drains the stored part alone where the buffer is refused, writing no record (D11)', () => {
			const body = fence('current: 22', 'temp: 4');
			const { el, steps, onChange, temp } = sheetOf(body, gearOf(['Ring', true, 'hp.temp >= nowhere']));
			expect(temp?.value).toBe('4');
			press(steps[0]);
			settle(el);
			expect(onChange).toHaveBeenCalledWith({ temp: '3' });
		});
	});

	describe('the pill', () => {
		it('draws the effective buffer, marked, with whose grant it is', () => {
			const { temp } = sheetOf(
				fence('current: 22', 'temp: 3', 'spent · Gear · Ring: 1'),
				gearOf(['Ring', true, 'hp.temp >= 5 when Worn']),
			);
			expect(temp?.value).toBe('4');
			expect(temp?.classList.contains('sheetsmith-pool-temp-granted')).toBe(true);
			expect(temp?.getAttribute('aria-description')).toBe('Granted by Gear · Ring; your own: 3.');
			expect(temp?.title).toBe('Granted by Gear · Ring; your own: 3.');
		});

		it('keeps the mark and drops the description where the pool’s own points beat the grant', () => {
			const { temp } = sheetOf(fence('current: 22', 'temp: 6'), gearOf(['Ring', true, 'hp.temp >= 5 when Worn']));
			expect(temp?.value).toBe('6');
			expect(temp?.classList.contains('sheetsmith-pool-temp-granted')).toBe(true);
			expect(temp?.hasAttribute('aria-description')).toBe(false);
		});

		it('is exactly today’s pill where no grant is listed', () => {
			const { temp, el } = sheetOf(fence('current: 22', 'temp: 6'), gearOf(['Ring', false, 'hp.temp >= 5 when Worn']));
			expect(temp?.value).toBe('6');
			expect(temp?.classList.contains('sheetsmith-pool-temp-granted')).toBe(false);
			expect(el.querySelector('.sheetsmith-pool-modifier-button')).toBeNull();
		});

		it('draws a spent grant at 0 in its drained colour, still marked', () => {
			const { temp } = sheetOf(
				fence('current: 22', 'temp: 0', 'spent · Gear · Ring: 5'),
				gearOf(['Ring', true, 'hp.temp >= 5 when Worn']),
			);
			expect(temp?.value).toBe('0');
			expect(temp?.parentElement?.classList.contains('sheetsmith-pool-temp-empty')).toBe(true);
			expect(temp?.classList.contains('sheetsmith-pool-temp-granted')).toBe(true);
		});

		it('writes nothing for a focus and a blur that changed nothing', () => {
			const { temp, onChange } = sheetOf(fence('current: 22', 'temp: 3'), gearOf(['Ring', true, 'hp.temp >= 10 when Worn']));
			temp?.focus();
			temp?.dispatchEvent(new Event('blur'));
			expect(onChange).not.toHaveBeenCalled();
		});

		it('writes a value typed under a grant as the stored part, and says so under the pill', () => {
			const { el, temp, onChange, status } = sheetOf(
				fence('current: 22', 'temp: 5'),
				gearOf(['Ring', true, 'hp.temp >= 10 when Worn']),
			);
			const sentence = 'HP temporary 10, granted by Gear · Ring; your own is now 3.';
			if (temp === null) throw new Error('no pill');
			temp.value = '3';
			temp.dispatchEvent(new Event('input'));
			temp.dispatchEvent(new Event('blur'));
			expect(onChange).toHaveBeenCalledWith({ temp: '3' });
			expect(temp.value).toBe('10');
			const notice = el.querySelector<HTMLElement>('.sheetsmith-pool-temp-notice');
			expect(notice?.textContent).toBe(sentence);
			expect(temp.getAttribute('aria-describedby')).toBe(notice?.id);
			expect(temp.hasAttribute('aria-invalid')).toBe(false);
			expect(el.querySelector('.sheetsmith-pool-temp-refused')).toBeNull();
			expect(status?.textContent).toBe(sentence);
			// The next edit of the pill clears it.
			temp.value = '4';
			temp.dispatchEvent(new Event('input'));
			expect(el.querySelector('.sheetsmith-pool-temp-notice')).toBeNull();
		});

		it('keeps the sentence across the rebuild its own write starts', () => {
			const gearBody = gearOf(['Ring', true, 'hp.temp >= 10 when Worn']);
			const first = sheetOf(fence('current: 22', 'temp: 5'), gearBody);
			if (first.temp === null) throw new Error('no pill');
			first.temp.value = '3';
			first.temp.dispatchEvent(new Event('input'));
			first.temp.dispatchEvent(new Event('blur'));
			document.body.replaceChildren();
			const rebuilt = sheetOf(fence('current: 22', 'temp: 3'), gearBody);
			expect(rebuilt.el.querySelector('.sheetsmith-pool-temp-notice')?.textContent).toBe(
				'HP temporary 10, granted by Gear · Ring; your own is now 3.',
			);
			// Not on another note of the same layout, whose own view holds none,
			// though it stores the same value under the same grant.
			document.body.replaceChildren();
			const other = sheetOf(fence('current: 22', 'temp: 3'), gearBody, vi.fn(), hp, new Map());
			expect(other.el.querySelector('.sheetsmith-pool-temp-notice')).toBeNull();
			// And goes once the grant it is about has.
			document.body.replaceChildren();
			const ended = sheetOf(fence('current: 22', 'temp: 3'), gearOf(['Ring', false, 'hp.temp >= 10 when Worn']));
			expect(ended.el.querySelector('.sheetsmith-pool-temp-notice')).toBeNull();
		});

		it('refuses 2.5 under a grant with the existing sentence, in the same slot', () => {
			const { el, temp, onChange } = sheetOf(fence('current: 22', 'temp: 5'), gearOf(['Ring', true, 'hp.temp >= 10 when Worn']));
			if (temp === null) throw new Error('no pill');
			temp.value = '2.5';
			temp.dispatchEvent(new Event('input'));
			temp.dispatchEvent(new Event('blur'));
			expect(onChange).not.toHaveBeenCalled();
			expect(el.querySelector('.sheetsmith-pool > .sheetsmith-error')?.textContent).toBe(
				'Not saved. Temporary points are a whole number of 0 or more, so "2.5" cannot be stored. Type a whole number, or clear the field.',
			);
			expect(temp.getAttribute('aria-invalid')).toBe('true');
		});

		it('previews a spend against the effective buffer', () => {
			const { trigger, amount, preview } = sheetOf(fence('current: 22', 'temp: 0'), gearOf(['Ring', true, 'hp.temp >= 5 when Worn']));
			pressDown(trigger);
			if (amount === null) throw new Error('no amount');
			amount.value = '7';
			amount.dispatchEvent(new Event('input'));
			expect(preview?.textContent).toBe('−7 → 20 · temp 0');
		});
	});

	describe('the door', () => {
		const doorText = (el: HTMLElement) =>
			el.querySelector('.sheetsmith-pool-modifier-button')?.getAttribute('aria-describedby') === undefined
				? null
				: el.querySelector<HTMLElement>(
						`#${el.querySelector('.sheetsmith-pool-modifier-button')?.getAttribute('aria-describedby') ?? ''}`,
					)?.textContent;

		it('opens the buffer’s account, its own first and what it draws last', () => {
			const { el } = sheetOf(
				fence('current: 22', 'temp: 5', 'spent · Gear · Bear: 3', 'spent · Gear · Ring: 2', 'spent · Gear · Old ring: 4'),
				gearOf(['Bear', true, 'hp.temp >= 10 when Worn'], ['Ring', true, 'hp.temp >= 5 when Worn']),
			);
			expect(doorText(el)).toBe(
				[
					'Your own: 5',
					'',
					'Gear · Bear — grants 10, 7 left',
					'Gear · Ring — grants 5, 3 left (not applied: a higher grant applies)',
					'',
					'Not granting now: Gear · Old ring, 4 spent',
					'',
					'Now 7',
				].join('\n'),
			);
		});

		it('keeps a refused grant’s amount, swaps its verdict for the sentence, and carries no remainder', () => {
			const { el } = sheetOf(
				fence('current: 22', 'temp: 0', 'spent · Gear · Ring: 1'),
				gearOf(['Ring', true, 'hp.temp += 5 when Worn'], ['Charm', true, 'hp.temp >= 2.5 when Worn']),
			);
			expect(doorText(el)).toBe(
				[
					'Gear · Ring — grants 5 (not applied: Temporary points do not add up, so only the highest grant applies. Choose At least.)',
					'Gear · Charm — grants 2.5 (not applied: "2.5" is not a whole number of points, so this row\'s own modifier grants nothing. Give it a whole number, for example with floor().)',
					'',
					'Now 0',
				].join('\n'),
			);
		});

		it('refuses a text amount for that grant alone, and the next grant still raises the pill (D4)', () => {
			// A text column for the amount to read, which the shared table lacks.
			const kinds: TableConfig = { ...gear, columns: [...(gear.columns ?? []), { key: 'Kind', type: 'text' }] };
			const body = [
				'| Item | Worn | Modifiers | Kind |',
				'| --- | --- | --- | --- |',
				'| Charm | yes | hp.temp >= Kind when Worn | lucky |',
				'| Ring | yes | hp.temp >= 5 when Worn | plain |',
			].join('\n');
			const { el, temp } = sheetOf(fence('current: 22', 'temp: 1'), body, vi.fn(), hp, held, kinds);
			expect(temp?.value).toBe('5');
			expect(doorText(el)).toBe(
				[
					'Your own: 1',
					'',
					'Gear · Charm — grants lucky (not applied: "lucky" is not a whole number of points, so this row\'s own modifier grants nothing.)',
					'Gear · Ring — grants 5, 5 left',
					'',
					'Now 5',
				].join('\n'),
			);
		});

		it('is drawn for a leftover alone, and the pill carries no mark', () => {
			const { el, temp } = sheetOf(
				fence('current: 22', 'temp: 3', 'spent · Gear · Old ring: 4'),
				gearOf(['Ring', false, 'hp.temp >= 5 when Worn']),
			);
			expect(doorText(el)).toBe(['Not granting now: Gear · Old ring, 4 spent', '', 'Now 3'].join('\n'));
			expect(temp?.classList.contains('sheetsmith-pool-temp-granted')).toBe(false);
		});

		it('opens on a refused buffer’s sentence (D11)', () => {
			const { el } = sheetOf(fence('current: 22', 'temp: 4'), gearOf(['Ring', true, 'hp.temp >= nowhere']));
			expect(doorText(el)).toMatch(/^Row "Ring": [^\n]*\n\nNow 4$/);
		});

		it('carries the ceiling and the buffer as two parts, one door, where both are pushed', () => {
			const bounded: PoolConfig = { ...hp, max: '10 + mod.self' };
			const { el } = sheetOf(
				fence('current: 7', 'temp: 0'),
				gearOf(['Ring', true, 'hp.temp >= 5 when Worn'], ['Amulet', true, 'hp.max += 4 as item']),
				vi.fn(),
				bounded,
			);
			expect(el.querySelectorAll('.sheetsmith-pool-modifier-button')).toHaveLength(1);
			const text = doorText(el) ?? '';
			expect(text.startsWith('Max\n')).toBe(true);
			expect(text).toContain('\n\nTemporary\nYour own: 0\n\nGear · Ring — grants 5, 5 left\n\nNow 5');
		});
	});

	describe('the data path', () => {
		it('clears the stored points on buffer: clear and leaves every record', () => {
			const read = pool.read(fence('current: 2', 'temp: 4', 'spent · Gear · Ring: 1'), hp);
			if (!read.ok) throw new Error('read failed');
			const reset = pool.applyReset?.(read.data, hp, { trigger: 'Long rest', buffer: 'clear' }, {
				resolve: () => null,
				explain: () => null,
			});
			expect(reset).toEqual({ ok: true, data: { temp: '0' } });
		});

		it('ends exactly the recorded grants it is handed, and answers null for none', () => {
			const data: PoolData = { temp: '0', spent: { 'Gear · Ring': '1', 'Gear · Bear': '4' } };
			expect(pool.endGrants?.(data, hp, ['Gear · Ring', 'Gear · Unrecorded'])).toEqual({
				spent: { 'Gear · Ring': null },
			});
			expect(pool.endGrants?.(data, hp, ['Gear · Unrecorded'])).toBeNull();
			expect(pool.endGrants?.(null, hp, ['Gear · Ring'])).toBeNull();
			const body = fence('current: 22', 'temp: 0', 'spent · Gear · Ring: 1', 'spent · Gear · Bear: 4');
			expect(pool.write({ spent: { 'Gear · Ring': null } }, body, hp)).toBe(
				fence('current: 22', 'temp: 0', 'spent · Gear · Bear: 4'),
			);
		});
	});
});

/*
 * A Pool's number that does not fit its card
 * (`docs/features/headline-narrow-cell.md`). happy-dom lays nothing out, so a
 * cut field is staged the way `ui/truncation.test.ts` stages a clipped one, and
 * measured by the module the view's observer calls.
 */
describe('a pool headline that does not fit', () => {
	const fieldOf = (el: HTMLElement) =>
		el.querySelector<HTMLInputElement>('.sheetsmith-pool-current') as HTMLInputElement;

	it('is marked over its reading, with the whole value where assistive tech reads it', () => {
		const el = render({}, { current: '355000' });
		const field = fieldOf(el);
		const reading = el.querySelector('.sheetsmith-pool-reading') as HTMLElement;
		const name = field.getAttribute('aria-label');
		const described = field.getAttribute('aria-describedby');
		expect(field.classList.contains('sheetsmith-headline')).toBe(true);
		setClip(field, 200, 50);
		refitHeadline(field);
		expect(field.classList.contains('sheetsmith-headline-cut')).toBe(true);
		expect(reading.classList.contains('sheetsmith-headline-cut')).toBe(true);
		expect(field.value).toBe('355000');
		const mark = reading.querySelector('.sheetsmith-headline-mark');
		expect(mark?.getAttribute('aria-hidden')).toBe('true');
		expect(field.getAttribute('aria-label')).toBe(name);
		expect(field.getAttribute('aria-describedby')).toBe(described);
		expect(field.hasAttribute('tabindex')).toBe(false);
	});

	it('is measured again when a step sets its value in code', () => {
		const el = render({}, { current: '22' });
		const field = fieldOf(el);
		setClip(field, 50, 50);
		refitHeadline(field);
		expect(field.classList.contains('sheetsmith-headline-cut')).toBe(false);
		// The step paints optimistically; the clip the new digits would cause is
		// staged before the press, since happy-dom measures nothing.
		setClip(field, 200, 50);
		press(el.querySelectorAll<HTMLButtonElement>('.sheetsmith-pool-step')[1]);
		expect(field.value).not.toBe('22');
		expect(field.classList.contains('sheetsmith-headline-cut')).toBe(true);
	});
});

describe('the card says when it draws a ceiling', () => {
	/*
	 * `docs/features/pool-value-hugs-ceiling.md`: the stylesheet sizes the value
	 * to its digits, against its slash, only under `sheetsmith-pool-has-ceiling`,
	 * because `:has()` is refused (`docs/PATTERNS.md` §5). A stamped class can go
	 * stale where a selector could not, so every kind of ceiling is driven here,
	 * and the class is held to the ceiling being drawn.
	 */
	const stamped = (el: HTMLElement) =>
		el.querySelector('.sheetsmith-pool')?.classList.contains('sheetsmith-pool-has-ceiling');
	const drawsCeiling = (el: HTMLElement) => el.querySelector('.sheetsmith-pool-ceiling') !== null;

	it('stamps a calculated ceiling', () => {
		const el = render({ max: 'level' }, { current: '3' }, { resolved: { max: 5 } });
		expect(drawsCeiling(el)).toBe(true);
		expect(stamped(el)).toBe(true);
	});

	it('stamps a ceiling that does not resolve, drawn as "?"', () => {
		const el = render({ max: 'nowhere' }, { current: '3' }, { resolved: { max: null } });
		expect(el.querySelector('.sheetsmith-pool-max-unresolved')?.textContent).toBe('?');
		expect(stamped(el)).toBe(true);
	});

	it("stamps a character's max, held or not yet typed", () => {
		const held = render({ max: undefined, maxSource: 'character' }, { current: '7', max: '12' });
		expect(held.querySelector<HTMLInputElement>('.sheetsmith-pool-max-input')?.value).toBe('12');
		expect(stamped(held)).toBe(true);
		document.body.replaceChildren();
		const empty = render({ max: undefined, maxSource: 'character' }, { current: '7' });
		expect(empty.querySelector('.sheetsmith-pool-max-input')).not.toBeNull();
		expect(stamped(empty)).toBe(true);
	});

	it('leaves an uncapped pool unstamped', () => {
		const el = render({ max: undefined }, { current: '3' });
		expect(drawsCeiling(el)).toBe(false);
		expect(stamped(el)).toBe(false);
	});
});

describe("the value field is sized to its characters beside a ceiling", () => {
	/*
	 * `docs/features/pool-value-hugs-ceiling.md`: `pool.ts` writes the count and
	 * the stylesheet turns it into a `ch` width, so WebKit, with no
	 * field-sizing, draws the box Chromium does. Every route that changes the
	 * text has to reach the count, or the box keeps the last value's width.
	 */
	const field = (el: HTMLElement) => el.querySelector<HTMLInputElement>('.sheetsmith-pool-current')!;
	const chars = (el: HTMLElement) => field(el).style.getPropertyValue('--sheetsmith-pool-chars');
	const key = (el: HTMLElement, name: string) =>
		field(el).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));

	it('counts the digits on render, for a calculated and a typed ceiling', () => {
		expect(chars(render({ max: 'level' }, { current: '3' }, { resolved: { max: 5 } }))).toBe('1');
		document.body.replaceChildren();
		expect(chars(render({ max: undefined, maxSource: 'character' }, { current: '120', max: '150' }))).toBe('3');
	});

	it('counts two for an empty field, whose placeholder is wider than a digit', () => {
		const el = render({}, null);
		expect(field(el).value).toBe('');
		expect(chars(el)).toBe('2');
	});

	it('follows a typed draft, a step across a digit count, and an Escape', () => {
		const el = render({}, { current: '9' });
		expect(chars(el)).toBe('1');
		field(el).focus();
		key(el, 'ArrowUp');
		expect(field(el).value).toBe('10');
		expect(chars(el)).toBe('2');
		field(el).value = '120';
		field(el).dispatchEvent(new Event('input', { bubbles: true }));
		expect(chars(el)).toBe('3');
		key(el, 'Escape');
		expect(field(el).value).toBe('9');
		expect(chars(el)).toBe('1');
	});

	it('writes no count on an uncapped field, which keeps its 4ch box', () => {
		const el = render({ max: undefined }, { current: '3' });
		expect(chars(el)).toBe('');
	});
});

describe('compare with a snapshot (docs/features/snapshot-compare.md)', () => {
	const hp: PoolConfig = { id: 'hp', type: 'pool', label: 'Hit points', position: { col: 1, row: 1, width: 3, height: 1 }, max: '52', hasTemp: true };

	it('marks nothing when nothing changed', () => {
		const data: PoolData = { current: '30', temp: '0' };
		expect(pool.compare?.(data, data, hp, hp)).toEqual({ drawConfig: hp, draw: data, marks: [] });
	});

	it('reads Now 52 where only the current moved', () => {
		expect(pool.compare?.({ current: '30', temp: '0' }, { current: '52', temp: '0' }, hp, hp).marks).toEqual([
			{ part: null, kind: 'changed', now: '52' },
		]);
	});

	it('says nothing of the current where the temporary points moved too', () => {
		expect(pool.compare?.({ current: '30', temp: '0' }, { current: '52', temp: '5' }, hp, hp).marks).toEqual([
			{ part: null, kind: 'changed', now: null },
		]);
	});
});
