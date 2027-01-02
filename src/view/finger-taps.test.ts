// @vitest-environment happy-dom
/*
 * A finger's tap on a Pool's or a Stat block's controls, all the way to the
 * note's text (`interaction/finger-tap.ts`, `interaction/commit-window.ts`).
 *
 * Two promises that only a real `SheetView` can break. **The last tap is
 * saved** whatever the reader does next: its focus is on a button, so no field's
 * blur ends the run. **And the first tap is answered** where another field's
 * edit was still waiting: that edit commits as the tap takes its focus, and the
 * write draws the sheet again under the control just tapped.
 *
 * Each step is read before `GESTURE_COMMIT` runs out, or the timer alone would
 * pass every case.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getComponent } from '../components';
import { GESTURE_COMMIT } from '../interaction/commit-window';
import { POINTER_FOCUS } from '../interaction/pointer-focus';
import { SheetView } from './sheet-view';
import { fingerPass, fingerTap } from '../test/pointer';
import { gestureCommit, note, settle, sheetOn } from '../test/sheet-on-note';
import { App, TextFileView, WorkspaceLeaf } from '../test/obsidian-stub';
import { showFile } from '../test/workspace';

const COMPONENTS = [
	{ id: 'name', type: 'card', label: 'Level' },
	{ id: 'hp', type: 'pool', label: 'Hit points', maxSource: 'calculated', max: '30' },
	{
		id: 'forms',
		type: 'stat-block',
		label: 'Forms',
		recordName: 'Form',
		fields: [{ key: 'HP', type: 'number', maxSource: 'record' }],
	},
];

const TEXT = note(
	['Level', '```sheet\nvalue: 1\n```\n'],
	['Hit points', '```sheet\ncurrent: 5\n```\n'],
	['Forms', '\n### Wolf\n```sheet\nHP: 7 / 11\n```\n'],
);

/** Each control that steps, and the line its step writes. */
const STEPPERS: [name: string, selector: string, at: number, wrote: string][] = [
	['Pool +', '.sheetsmith-pool .sheetsmith-pool-step', 1, 'current: 6'],
	['Pool −', '.sheetsmith-pool .sheetsmith-pool-step', 0, 'current: 4'],
	['Stat block +', '.sheetsmith-stat-block-step', 1, 'HP: 8 / 11'],
	['Stat block −', '.sheetsmith-stat-block-step', 0, 'HP: 6 / 11'],
];

const asFile = (view: SheetView) => view as unknown as TextFileView;
const one = (view: SheetView, selector: string, at = 0): HTMLElement => {
	const el = view.containerEl.querySelectorAll<HTMLElement>(selector)[at];
	if (!el) throw new Error(`no ${selector} on the sheet`);
	return el;
};
/** What the note holds on disk. */
const stored = async (app: App): Promise<string> => {
	const file = app.vault.getFileByPath('Character.md');
	if (file === null) throw new Error('no note');
	return app.vault.read(file);
};
const open = async () => {
	const { view } = await sheetOn(COMPONENTS, TEXT);
	return { view, app: view.app as unknown as App };
};

afterEach(() => document.body.replaceChildren());

describe("a finger's last tap is saved", () => {
	for (const [name, selector, at, wrote] of STEPPERS) {
		it(`when the focus leaves ${name}`, async () => {
			const { view } = await open();
			fingerTap(one(view, selector, at));
			expect(asFile(view).getViewData()).toBe(TEXT);
			one(view, '.sheetsmith-card-input').focus();
			expect(asFile(view).getViewData()).toContain(wrote);
		});

		it(`when another note takes the leaf after ${name}`, async () => {
			const { view, app } = await open();
			await app.vault.create('Other.md', TEXT);
			fingerTap(one(view, selector, at));
			await showFile(view, 'Other.md');
			expect(await stored(app)).toContain(wrote);
			expect(asFile(view).getViewData()).toBe(TEXT);
		});

		it(`when the sheet closes after ${name}`, async () => {
			const { view, app } = await open();
			fingerTap(one(view, selector, at));
			await (view.leaf as unknown as WorkspaceLeaf).detach();
			// The app's debounced save, which outlives the view.
			await asFile(view).runRequestedSave();
			expect(await stored(app)).toContain(wrote);
		});
	}
});

describe("a finger's first tap is answered, with another field's edit still waiting", () => {
	const edited = async () => {
		const { view } = await open();
		const field = one(view, '.sheetsmith-card-input') as HTMLInputElement;
		field.focus();
		field.value = '9';
		field.dispatchEvent(new Event('input'));
		return view;
	};

	for (const [name, selector, at, wrote] of STEPPERS) {
		it(`on ${name}`, async () => {
			const view = await edited();
			fingerTap(one(view, selector, at));
			await settle();
			await settle();
			await gestureCommit();
			expect(asFile(view).getViewData()).toContain('value: 9');
			expect(asFile(view).getViewData()).toContain(wrote);
		});
	}

	it('on Adjust, whose panel stays open on the sheet drawn again', async () => {
		const view = await edited();
		const tapped = one(view, '.sheetsmith-pool-adjust-trigger');
		fingerTap(tapped);
		await settle();
		await settle();
		expect(tapped.isConnected).toBe(false);
		expect(asFile(view).getViewData()).toContain('value: 9');
		const panel = one(view, '.sheetsmith-pool-adjust');
		expect(panel.classList.contains('sheetsmith-pool-adjust-open')).toBe(true);
		expect(panel.contains(document.activeElement)).toBe(true);

		// It closes as any panel does, and a later redraw leaves it closed.
		document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		view.refresh();
		await settle();
		await settle();
		expect(view.containerEl.querySelector('.sheetsmith-pool-adjust-open')).toBeNull();
	});
});

/** A press of one pointer, one event at a time, as a real finger's is spread out. */
const send = (el: EventTarget, type: string, pointerType = 'touch'): void => {
	el.dispatchEvent(
		type === 'click'
			? new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })
			: new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType }),
	);
};
/*
 * Everything below measures in hundreds of milliseconds, so it runs on fake time
 * from the moment the sheet is open.
 */
const onFakeTime = async <T>(opening: Promise<T>): Promise<T> => {
	const opened = await opening;
	vi.useFakeTimers();
	return opened;
};
afterEach(() => {
	vi.useRealTimers();
});
const wait = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
/** What a render started and not awaited needs, and a run its whole window. */
const quiet = async (): Promise<void> => {
	await wait(1);
	await wait(GESTURE_COMMIT + 200);
};
/** Another note in the leaf, which takes a turn of the loop to load. */
const showing = (view: SheetView, path: string): Promise<unknown> => {
	const shown = showFile(view, path);
	return Promise.all([shown, wait(1)]);
};
const PLUS = '.sheetsmith-pool .sheetsmith-pool-step';
const plus = (view: SheetView): HTMLElement => one(view, PLUS, 1);
const held = (view: SheetView): string => asFile(view).getViewData();

/*
 * The run is written 700ms after the last step, and the write redraws the sheet.
 * A press that is down at that moment must neither lose its button nor be saved
 * before it is over.
 */
describe('a press that is down when the run would be written', () => {
	for (const [name, selector, from] of [
		['Pool', PLUS, 5],
		['Stat block', '.sheetsmith-stat-block-step', 7],
	] as const) {
		it(`is counted on ${name}, tap after tap`, async () => {
			const { view } = await onFakeTime(open());
			for (let tap = 0; tap < 3; tap += 1) {
				const button = one(view, selector, 1);
				send(button, 'pointerdown');
				await wait(120);
				send(button, 'pointerup');
				send(button, 'click');
				await wait(630);
			}
			await quiet();
			expect(held(view)).toContain(name === 'Pool' ? `current: ${from + 3}` : `HP: ${from + 3} / 11`);
		});
	}

	for (const pointerType of ['touch', 'pen', 'mouse']) {
		it(`repeats as a hold does, and is one write with the press before it, by a ${pointerType}`, async () => {
			const { view } = await onFakeTime(open());
			const first = plus(view);
			send(first, 'pointerdown', pointerType);
			send(first, 'pointerup', pointerType);
			send(first, 'click', pointerType);
			await wait(450);
			const button = plus(view);
			send(button, 'pointerdown', pointerType);
			await wait(900);
			expect(button.isConnected).toBe(true);
			expect(held(view)).toBe(TEXT);
			send(button, 'pointerup', pointerType);
			await wait(GESTURE_COMMIT - 1);
			expect(held(view)).toBe(TEXT);
			await quiet();
			// One for the first press, and more than one for the hold.
			expect(Number(/current: (\d+)/.exec(held(view))?.[1])).toBeGreaterThan(7);
		});
	}

	it('is counted on another control', async () => {
		const { view } = await onFakeTime(open());
		fingerTap(plus(view));
		await wait(640);
		const other = one(view, '.sheetsmith-stat-block-step', 1);
		send(other, 'pointerdown');
		await wait(120);
		send(other, 'pointerup');
		send(other, 'click');
		await quiet();
		expect(held(view)).toContain('current: 6');
		expect(held(view)).toContain('HP: 8 / 11');
	});

	for (const pointerType of ['touch', 'pen', 'mouse']) {
		it(`is not saved where it is cancelled, by a ${pointerType}`, async () => {
			const { view } = await onFakeTime(open());
			const button = plus(view);
			send(button, 'pointerdown', pointerType);
			send(button, 'pointerup', pointerType);
			send(button, 'click', pointerType);
			await wait(660);
			send(button, 'pointerdown', pointerType);
			await wait(90);
			send(button, 'pointercancel', pointerType);
			await quiet();
			expect(held(view)).toContain('current: 6');
		});
	}

	for (const end of ['lift', 'cancel'] as const) {
		it(`is over when a finger passing by ends in a ${end}`, async () => {
			const { view } = await onFakeTime(open());
			fingerTap(plus(view));
			fingerPass(plus(view), end);
			await quiet();
			expect(held(view)).toContain('current: 6');
		});
	}
});

/*
 * Sheets side by side share the hold, since any write may redraw any of them. Its
 * end is heard on the window, because the control pressed may be gone by then.
 */
describe('a finger down in another sheet', () => {
	const both = async () => {
		const tapped = (await sheetOn(COMPONENTS, TEXT)).view;
		const pane = document.body.firstElementChild;
		const pressed = (await sheetOn(COMPONENTS, TEXT)).view;
		if (pane !== null && !pane.isConnected) document.body.prepend(pane);
		expect(tapped.containerEl.isConnected && pressed.containerEl.isConnected).toBe(true);
		return { tapped, pressed };
	};

	for (const end of ['pointerup', 'pointercancel']) {
		it(`lets the taps in this one be written after its ${end}, though its control was redrawn`, async () => {
			const { tapped, pressed } = await onFakeTime(both());
			fingerTap(plus(tapped));
			const button = plus(pressed);
			send(button, 'pointerdown');
			pressed.refresh();
			await wait(1);
			await wait(1);
			expect(button.isConnected).toBe(false);
			// The browser gives a lost target's events to what is under the finger.
			send(pressed.containerEl, end);
			await quiet();
			expect(held(tapped)).toContain('current: 6');
			expect(held(pressed)).toBe(TEXT);
		});
	}
});

/** What ends a press that turned out to be a pass, on a control with no run of its own. */
describe('a finger passing over a different control', () => {
	for (const end of ['lift', 'cancel'] as const) {
		it(`lets the tap before it be written, where it ends in a ${end}`, async () => {
			const { view } = await onFakeTime(open());
			fingerTap(plus(view));
			fingerPass(one(view, '.sheetsmith-stat-block-step', 1), end);
			await quiet();
			expect(held(view)).toContain('current: 6');
			expect(held(view)).toContain('HP: 7 / 11');
		});
	}
});

/*
 * A run holds the number it reached, so written over text it was not made on it
 * puts an old number over a new one.
 */
describe("a finger's taps are written only over the text they were made on", () => {
	const text = (level: number, hp: number, forms: string) =>
		note(
			['Level', `\`\`\`sheet\nvalue: ${level}\n\`\`\`\n`],
			['Hit points', `\`\`\`sheet\ncurrent: ${hp}\n\`\`\`\n`],
			['Forms', forms],
		);
	const record = (name: string, hp: string) => `\n### ${name}\n\`\`\`sheet\nHP: ${hp}\n\`\`\`\n`;
	for (const [name, selector, at] of STEPPERS) {
		it(`not into the next note, where ${name} is tapped while it loads`, async () => {
			const { view, app } = await onFakeTime(open());
			const other = text(3, 28, record('Bear', '40 / 50'));
			await app.vault.create('Other.md', other);
			const reading = showFile(view, 'Other.md');
			// The app clears nothing here: the last note had nothing to save.
			const tapped = one(view, selector, at);
			fingerTap(tapped);
			await wait(1);
			await reading;
			if (tapped.isConnected) fingerTap(tapped);
			await quiet();
			expect(held(view)).toBe(other);
			expect(await stored(app)).toBe(TEXT);
		});

		for (const order of ['before', 'after'] as const) {
			it(`not over a change from outside, where ${name} was tapped ${order} it`, async () => {
				const outside = text(1, 25, record('Bear', '40 / 50') + record('Wolf', '7 / 11'));
				const { view } = await onFakeTime(open());
				const tapped = one(view, selector, at);
				if (order === 'before') fingerTap(tapped);
				(view as unknown as { setViewData(text: string, clear: boolean): void }).setViewData(outside, false);
				if (order === 'after') fingerTap(tapped);
				// Nor as the focus goes, which ends any other run.
				one(view, '.sheetsmith-card-input').focus();
				await quiet();
				expect(held(view)).toBe(outside);
			});
		}
	}

	it('but still over that text given to the view again, as a save of it is', async () => {
		const { view } = await onFakeTime(open());
		fingerTap(plus(view));
		(view as unknown as { setViewData(text: string, clear: boolean): void }).setViewData(TEXT, false);
		await quiet();
		expect(held(view)).toContain('current: 6');
	});

	it('not as the field they share ends its own edit', async () => {
		const { view } = await onFakeTime(open());
		const field = one(view, '.sheetsmith-pool-current');
		field.focus();
		fingerTap(plus(view));
		const outside = text(1, 25, record('Bear', '40 / 50'));
		(view as unknown as { setViewData(text: string, clear: boolean): void }).setViewData(outside, false);
		one(view, '.sheetsmith-card-input').focus();
		await quiet();
		expect(held(view)).toBe(outside);
	});

	it('not while the next note is slow to read, whose file the view already names', async () => {
		const { view, app } = await onFakeTime(open());
		await app.vault.create('Other.md', text(3, 28, record('Bear', '40 / 50')));
		const read = app.vault.read.bind(app.vault);
		vi.spyOn(app.vault, 'read').mockImplementation(async (file) => {
			if (file.path === 'Other.md') await new Promise((done) => window.setTimeout(done, 5000));
			return read(file);
		});
		const reading = showFile(view, 'Other.md');
		await wait(1);
		fingerTap(plus(view));
		await quiet();
		expect(view.file?.path).toBe('Other.md');
		expect(asFile(view).savesRequested).toBe(0);
		await wait(5000);
		await reading;
	});

	it('onto their own record, where the face is turned and one above it deleted', async () => {
		const { view } = await onFakeTime(sheetOn(COMPONENTS, text(1, 5, record('Bear', '40 / 50') + record('Wolf', '7 / 11') + record('Crow', '2 / 3'))));
		fingerTap(one(view, '.sheetsmith-stat-block-step', 3));
		// A phone gives a tapped button no focus, so no blur ends the run.
		one(view, '.sheetsmith-stat-block .sheetsmith-record-add').click();
		const remove = one(view, '.sheetsmith-record-remove');
		remove.click();
		remove.click();
		await quiet();
		expect(held(view)).not.toContain('Bear');
		expect(held(view)).toContain('### Wolf\n```sheet\nHP: 8 / 11');
		expect(held(view)).toContain('### Crow\n```sheet\nHP: 2 / 3');
	});

	it('before a reset planned over them, whose values win', async () => {
		const { view } = await onFakeTime(open());
		const inside = view as unknown as { applyEdit(component: unknown, config: unknown, data: unknown): void };
		fingerTap(plus(view));
		const config = { ...COMPONENTS[1], position: { col: 1, row: 4, width: 6, height: 3 } };
		inside.applyEdit(getComponent('pool'), config, { current: '30' });
		await quiet();
		expect(held(view)).toContain('current: 30');
	});

	it('and an undo offered before them is refused, not written under them', async () => {
		const { view } = await onFakeTime(open());
		const inside = view as unknown as { restoreDocument(previous: string, expected: { text: string }): void };
		fingerTap(plus(view));
		inside.restoreDocument(text(9, 1, record('Wolf', '7 / 11')), { text: TEXT });
		await quiet();
		expect(held(view)).toContain('current: 6');
		expect(held(view)).toContain('value: 1');
	});
});

describe('a control taken away mid-press', () => {
	it('keeps what its hold reached, and then stops', async () => {
		const { view } = await onFakeTime(open());
		const button = plus(view);
		send(button, 'pointerdown');
		await wait(450);
		view.refresh();
		await wait(1);
		await wait(1);
		expect(button.isConnected).toBe(false);
		const field = one(view, '.sheetsmith-pool-current') as HTMLInputElement;
		const reached = field.value;
		expect(Number(reached)).toBeGreaterThan(5);
		await quiet();
		expect(held(view)).toContain(`current: ${reached}`);
		expect(vi.getTimerCount()).toBe(0);
	});
});

describe('a panel a finger opened', () => {
	it('does not open on the next note', async () => {
		const { view, app } = await onFakeTime(open());
		await app.vault.create('Other.md', TEXT);
		fingerTap(one(view, '.sheetsmith-pool-adjust-trigger'));
		expect(view.containerEl.querySelector('.sheetsmith-pool-adjust-open')).not.toBeNull();
		await showing(view, 'Other.md');
		await wait(1);
		expect(view.containerEl.querySelector('.sheetsmith-pool-adjust-open')).toBeNull();
	});
});

describe('the sheet closing on a tap', () => {
	it('leaves no observer behind', async () => {
		const watching = new Set<Element>();
		class Observer {
			mine = new Set<Element>();
			observe(el: Element) { this.mine.add(el); watching.add(el); }
			unobserve() {}
			disconnect() { for (const el of this.mine) watching.delete(el); this.mine.clear(); }
		}
		vi.stubGlobal('ResizeObserver', Observer);
		try {
			const { view } = await onFakeTime(open());
			expect(watching.size).toBeGreaterThan(0);
			fingerTap(plus(view));
			await (view.leaf as unknown as WorkspaceLeaf).detach();
			await wait(1);
			await wait(1);
			expect(watching.size).toBe(0);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});

describe('the view asked to save at once', () => {
	it('writes the taps still waiting, as a rename needs', async () => {
		const { view, app } = await onFakeTime(open());
		fingerTap(plus(view));
		await view.flushSave();
		expect(await stored(app)).toContain('current: 6');
	});
});

describe('the sheet drawn again with taps still waiting', () => {
	it('is drawn once, from the text they are in, and keeps the button free of a ring', async () => {
		const { view } = await onFakeTime(open());
		fingerTap(plus(view));
		const pool = getComponent('pool');
		if (pool === undefined) throw new Error('no pool');
		const drew = vi.spyOn(pool, 'render');
		view.refresh();
		await wait(1);
		expect(drew.mock.calls.map(([, , data]) => data)).toEqual([expect.objectContaining({ current: '6' })]);
		drew.mockRestore();
		expect(document.activeElement).toBe(plus(view));
		expect(plus(view).classList.contains(POINTER_FOCUS)).toBe(true);
	});
});
