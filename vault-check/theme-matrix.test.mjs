/*
 * The theme matrix without the app: which combinations a check runs in, what
 * their shots are called, which switches load a stylesheet, and that the
 * window is put back as found on every path, a combination that throws and a
 * switch that throws included. The app's own half, `applyInApp`, is what the
 * vault run proves, with the manifest as its witness.
 */

import { describe, expect, it } from 'vitest';

import { Script } from 'node:vm';

import { COMMUNITY_THEME, combinations, readState, restoreStep, shotName, steps, switchExpression, withThemeMatrix } from './theme-matrix.mjs';

const DEFAULT_DARK = { css: '', scheme: 'dark', config: '' };

/** A matrix run against a recording stand-in for the app. */
async function record(found, each = async () => {}, { failApplyAt = null } = {}) {
	const applied = [];
	const seen = [];
	let error = null;
	try {
		await withThemeMatrix(
			{},
			async (combo) => {
				seen.push(combo.name);
				await each(combo);
			},
			{
				read: async () => found,
				apply: async (_ctx, step) => {
					applied.push({ css: step.css, scheme: step.scheme, load: step.load, combo: step.combo?.name ?? null });
					if (applied.length === failApplyAt) throw new Error('switch failed');
				},
			},
		);
	} catch (thrown) {
		error = thrown;
	}
	return { applied, seen, error };
}

describe('the combinations', () => {
	it('are the default theme and ITS Theme, each light then dark, theme by theme', () => {
		expect(combinations().map((combo) => combo.name)).toEqual(['default-light', 'default-dark', 'its-light', 'its-dark']);
		expect(combinations().map((combo) => combo.css)).toEqual(['', '', COMMUNITY_THEME, COMMUNITY_THEME]);
		expect(COMMUNITY_THEME).toBe('ITS Theme');
	});

	it('name a shot by the check, then the combination', () => {
		const [first, , , last] = combinations();
		expect(shotName('compare-list-open', first)).toBe('compare-list-open-default-light');
		expect(shotName('modal', last)).toBe('modal-its-dark');
	});

	it('are distinct, so no shot overwrites another', () => {
		const names = combinations().map((combo) => shotName('x', combo));
		expect(new Set(names).size).toBe(names.length);
	});
});

describe('the switches', () => {
	it('load a stylesheet only where the theme changes', () => {
		expect(steps(DEFAULT_DARK, combinations()).map((step) => step.load)).toEqual([false, false, true, false]);
		const its = { css: COMMUNITY_THEME, scheme: 'light', config: COMMUNITY_THEME };
		expect(steps(its, combinations()).map((step) => step.load)).toEqual([true, false, true, false]);
	});

	it('restore by loading the found theme again unless it is certainly the one loaded', () => {
		expect(restoreStep(DEFAULT_DARK, '').load).toBe(false);
		expect(restoreStep(DEFAULT_DARK, COMMUNITY_THEME).load).toBe(true);
		expect(restoreStep(DEFAULT_DARK, null).load).toBe(true);
		expect(restoreStep(DEFAULT_DARK, '')).toMatchObject({ css: '', scheme: 'dark', combo: null });
	});
});

describe('one switch in the app', () => {
	/** Where each of `marks` first appears in the switch's script, in order. */
	const order = (step, marks) => {
		const script = switchExpression(step);
		return marks.map((mark) => script.indexOf(mark));
	};
	const MARKS = [
		'app.disableCssTransition()',
		'await css.loadTheme()',
		'document.body.addClass("theme-light")',
		"app.workspace.trigger('css-change')",
		'setTimeout(resolve, 200)',
		'app.enableCssTransition()',
		'config: app.vault.getConfig',
	];

	it('turns transitions off, loads, sets the scheme, says css-change, waits, turns them on, then reads', () => {
		const at = order({ css: COMMUNITY_THEME, scheme: 'light', load: true }, MARKS);
		expect(at.every((one) => one >= 0)).toBe(true);
		expect([...at].sort((a, b) => a - b)).toEqual(at);
	});

	it('turns transitions back on in a finally, whatever the switch threw', () => {
		const script = switchExpression({ css: '', scheme: 'dark', load: false });
		expect(script.indexOf('finally')).toBeLessThan(script.indexOf('app.enableCssTransition()'));
		expect(script.indexOf('try {')).toBeGreaterThan(script.indexOf('app.disableCssTransition()'));
	});

	it('puts back a body with no scheme class without adding one', () => {
		const script = switchExpression({ css: '', scheme: 'neither', load: false });
		expect(script).toContain("removeClass('theme-light', 'theme-dark')");
		expect(script).not.toContain('addClass');
		expect(() => new Script(script)).not.toThrow();
	});

	it('loads no stylesheet on a step that keeps the theme, and compiles', () => {
		const script = switchExpression({ css: '', scheme: 'dark', load: false });
		expect(script).toContain('if (false)');
		expect(() => new Script(script)).not.toThrow();
	});
});

describe('readState', () => {
	it("reads a body with no scheme class as neither, never as light", () => {
		let sent = '';
		readState({ evaluate: (expression) => ((sent = expression), null) });
		expect(sent).toContain("hasClass('theme-light') ? 'light' : 'neither'");
		expect(() => new Script(`(${sent})`)).not.toThrow();
	});
});

describe('a matrix run', () => {
	it('runs each combination once, in order, and ends by putting back what it found', async () => {
		const { applied, seen, error } = await record(DEFAULT_DARK);
		expect(error).toBeNull();
		expect(seen).toEqual(['default-light', 'default-dark', 'its-light', 'its-dark']);
		expect(applied.at(-1)).toEqual({ css: '', scheme: 'dark', load: true, combo: null });
		expect(applied).toHaveLength(5);
	});

	it('puts the window back when a combination throws, and reports that throw', async () => {
		const { applied, seen, error } = await record(DEFAULT_DARK, async (combo) => {
			if (combo.name === 'its-light') throw new Error('contrast too low');
		});
		expect(error?.message).toBe('contrast too low');
		expect(seen).toEqual(['default-light', 'default-dark', 'its-light']);
		// ITS Theme was loaded when it threw, so the restore loads the default back.
		expect(applied.at(-1)).toEqual({ css: '', scheme: 'dark', load: true, combo: null });
	});

	it('restores without reloading where it threw before leaving the found theme', async () => {
		const { applied, error } = await record(DEFAULT_DARK, async () => {
			throw new Error('first');
		});
		expect(error?.message).toBe('first');
		expect(applied).toEqual([
			{ css: '', scheme: 'light', load: false, combo: 'default-light' },
			{ css: '', scheme: 'dark', load: false, combo: null },
		]);
	});

	it('reloads the found theme when a switch itself threw partway', async () => {
		const its = { css: COMMUNITY_THEME, scheme: 'light', config: COMMUNITY_THEME };
		// The first switch loads the default over ITS Theme, and throws.
		const { applied, seen, error } = await record(its, async () => {}, { failApplyAt: 1 });
		expect(error?.message).toBe('switch failed');
		expect(seen).toEqual([]);
		expect(applied.at(-1)).toEqual({ css: COMMUNITY_THEME, scheme: 'light', load: true, combo: null });
	});
});
