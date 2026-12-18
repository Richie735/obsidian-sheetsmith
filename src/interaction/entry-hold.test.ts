// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cancel, pressDown } from '../test/pointer';
import { heldKeyOf, holdEntry, holdsIn } from './entry-hold';

/*
 * The hold's watch on its own (`docs/features/sorted-entries.md` D11): the
 * routes the Table and Record set suites do not press, and what keeps two
 * sheets' holds apart. The components' suites drive the pointer, the
 * slide-off and the keyboard routes through a real list.
 *
 * A departure from `docs/PATTERNS.md` §10, which says a gesture module should
 * not grow a test file of its own: a gesture module that owns state shared
 * across views gets one, because the listeners shared per window and the
 * pruning cannot be seen through a component. The routes a reader presses
 * stay in the component suites. `holdsIn` is the seam this file reads.
 */

const tick = () => new Promise<void>((done) => window.setTimeout(done, 0));

/** An entry with two fields, and a field outside it, in the document. */
function list() {
	const entry = document.body.createDiv();
	const inside = entry.createEl('input');
	const second = entry.createEl('input');
	const outside = document.body.createEl('input');
	return { entry, inside, second, outside };
}

afterEach(() => {
	vi.restoreAllMocks();
	document.body.replaceChildren();
});

describe('holdEntry', () => {
	it('lets go at once at a pointercancel, with no click to wait for', async () => {
		const { entry, inside, outside } = list();
		inside.focus();
		const release = vi.fn();
		holdEntry({ entry, release });
		await tick();
		pressDown(outside);
		outside.focus();
		await tick();
		expect(release).not.toHaveBeenCalled();
		cancel(outside);
		expect(release).toHaveBeenCalledTimes(1);
	});

	it('checks once after a render, and lets go where focus is already outside', async () => {
		const { entry, outside } = list();
		outside.focus();
		const release = vi.fn();
		holdEntry({ entry, release });
		expect(release).not.toHaveBeenCalled();
		await tick();
		expect(release).toHaveBeenCalledTimes(1);
	});

	it('turns the check after a render away where focus is in the entry', async () => {
		const { entry, inside } = list();
		inside.focus();
		const release = vi.fn();
		holdEntry({ entry, release });
		await tick();
		expect(release).not.toHaveBeenCalled();
	});

	it('keeps a move between two fields of the entry held', async () => {
		const { entry, inside, second } = list();
		inside.focus();
		const release = vi.fn();
		holdEntry({ entry, release });
		await tick();
		second.focus();
		await tick();
		expect(release).not.toHaveBeenCalled();
	});

	it("keeps two sheets' holds apart: a new hold ends neither the other nor its watch", async () => {
		const one = list();
		const two = list();
		one.inside.focus();
		const releaseOne = vi.fn();
		const releaseTwo = vi.fn();
		holdEntry({ entry: one.entry, release: releaseOne });
		await tick();
		// The other sheet renders, holding its own entry under the same id.
		holdEntry({ entry: two.entry, release: releaseTwo });
		await tick();
		expect(holdsIn(document)).toBe(1);
		expect(releaseTwo).toHaveBeenCalledTimes(1);
		// This sheet's reader leaves its entry: still watched, so let go.
		one.outside.focus();
		await tick();
		expect(releaseOne).toHaveBeenCalledTimes(1);
		expect(holdsIn(document)).toBe(0);
	});

	it('prunes the watch of an entry a rebuild detached, at the next hold', async () => {
		const first = list();
		first.inside.focus();
		holdEntry({ entry: first.entry, release: vi.fn() });
		await tick();
		expect(holdsIn(document)).toBe(1);
		// The rebuild: the old entry gone, the new one drawn and focused.
		first.entry.remove();
		const again = list();
		again.inside.focus();
		holdEntry({ entry: again.entry, release: vi.fn() });
		expect(holdsIn(document)).toBe(1);
	});

	it('prunes it at the next press where no hold comes, and takes its listeners away', async () => {
		const { entry, inside, outside } = list();
		inside.focus();
		holdEntry({ entry, release: vi.fn() });
		await tick();
		const remove = vi.spyOn(document, 'removeEventListener');
		entry.remove();
		pressDown(outside);
		expect(holdsIn(document)).toBe(0);
		// The hold's own: the capture-phase four.
		expect(remove.mock.calls.filter(([, , capture]) => capture === true).map(([type]) => type)).toEqual([
			'pointerdown',
			'pointerup',
			'click',
			'pointercancel',
		]);
	});

	it('adds one set of document listeners however many holds a window has', async () => {
		// From no hold in force: an earlier case's detached watch pruned first.
		pressDown(document.body);
		expect(holdsIn(document)).toBe(0);
		const add = vi.spyOn(document, 'addEventListener');
		const one = list();
		const two = list();
		one.inside.focus();
		holdEntry({ entry: one.entry, release: vi.fn() });
		two.inside.focus();
		holdEntry({ entry: two.entry, release: vi.fn() });
		expect(add.mock.calls.filter(([type]) => type === 'pointerdown')).toHaveLength(1);
		await tick();
	});
});

describe('heldKeyOf', () => {
	it("is the view's hold where the list can be sorted and an entry answers to it", () => {
		const onHoldEntry = vi.fn();
		expect(heldKeyOf({ heldEntry: 'row:4', onHoldEntry }, true, () => true)).toBe('row:4');
		expect(onHoldEntry).not.toHaveBeenCalled();
	});

	it('is nothing on a list that cannot be sorted, and tells the view nothing', () => {
		const onHoldEntry = vi.fn();
		expect(heldKeyOf({ heldEntry: 'row:4', onHoldEntry }, false, () => true)).toBeNull();
		expect(onHoldEntry).not.toHaveBeenCalled();
	});

	it('lets go of a key no entry answers to any more, and tells the view', () => {
		const onHoldEntry = vi.fn();
		expect(heldKeyOf({ heldEntry: 'row:4', onHoldEntry }, true, () => false)).toBeNull();
		expect(onHoldEntry).toHaveBeenCalledWith(null);
	});
});

describe('a rebuild during a press', () => {
	it('keeps the press in progress, so the new hold waits for its click', async () => {
		const first = list();
		first.inside.focus();
		const release = vi.fn();
		holdEntry({ entry: first.entry, release: vi.fn() });
		await tick();
		// The press that takes focus away, whose commit rebuilds before its click.
		pressDown(first.outside);
		first.outside.focus();
		first.entry.remove();
		const again = list();
		holdEntry({ entry: again.entry, release });
		await tick();
		expect(release).not.toHaveBeenCalled();
		again.outside.click();
		await tick();
		expect(release).toHaveBeenCalledTimes(1);
	});
});
