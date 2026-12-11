// @vitest-environment happy-dom
import type { App as ObsidianApp, Scope as ObsidianScope } from 'obsidian';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, Component, Scope } from '../test/obsidian-stub';
import { CompareHost, SheetCompare } from './compare-session';

/*
 * One sheet's compare at its own boundary (`docs/features/snapshot-compare.md`):
 * what it registers, and through what, and what it does while off. Entering,
 * stepping, Hide marks, Esc and the snapshot's file events are driven through
 * the sheet view, where they are observable, in `snapshot-compare.test.ts`.
 */

afterEach(() => {
	document.body.replaceChildren();
});

function host(app: App, overrides: Partial<CompareHost> = {}): CompareHost & { calls: string[] } {
	const calls: string[] = [];
	const contentEl = document.body.createDiv('sheetsmith-view');
	const scope = new Scope();
	return {
		calls,
		app: app as unknown as ObsidianApp,
		contentEl,
		scope: () => scope as unknown as ObsidianScope,
		path: () => 'Characters/Mira.md',
		flushSave: async () => {
			calls.push('flush');
		},
		renderSheet: async () => {
			calls.push('render');
		},
		paintHistory: (on) => calls.push(`history ${on}`),
		focusHistory: () => calls.push('focus history'),
		say: (sentence) => calls.push(`say ${sentence}`),
		...overrides,
	};
}

describe('SheetCompare', () => {
	it("registers every listener through the view it is handed, so the view's unload removes them", () => {
		const app = new App();
		const view = new Component();
		const registerEvent = vi.spyOn(view, 'registerEvent');
		const registerDomEvent = vi.spyOn(view, 'registerDomEvent');
		const on = host(app);
		new SheetCompare(on).register(view as never);

		// The compared snapshot's modify, delete and rename, and the stuck line's scroll.
		expect(registerEvent).toHaveBeenCalledTimes(3);
		expect(registerDomEvent).toHaveBeenCalledTimes(1);
		expect(registerDomEvent.mock.calls[0]?.[0]).toBe(on.contentEl);
		expect(registerDomEvent.mock.calls[0]?.[1]).toBe('scroll');
		expect(registerDomEvent.mock.calls[0]?.[3]).toEqual({ passive: true });
	});

	it('is off until entered: no file, and drawing or leaving does nothing', async () => {
		const on = host(new App());
		const compare = new SheetCompare(on);
		expect(compare.active).toBe(false);
		expect(compare.file).toBeNull();
		compare.draw({} as never);
		await compare.leave('view');
		expect(on.contentEl.childElementCount).toBe(0);
		expect(on.calls).toEqual([]);
	});

	it('refuses a snapshot it cannot read with its sentence, and enters nothing', async () => {
		const app = new App();
		const on = host(app);
		const compare = new SheetCompare(on);
		const file = await app.vault.create('Snapshot.md', '# Not a snapshot\n');
		const refused = await compare.enter(file as never);
		expect(refused).toBe('This snapshot holds no copy of its layout, so it cannot be compared.');
		expect(compare.active).toBe(false);
		// Refused before the pending edit is written or anything is painted.
		expect(on.calls).toEqual([]);
	});
});
