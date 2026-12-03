import { describe, expect, it } from 'vitest';
import {
	fieldWidthPx,
	fitTier,
	lineFitPx,
	MAX_FIT_TIER,
	MIN_FIT_TIER,
	STEP_PX,
	STRIP_STEP_TRACK_PX,
	stripPricedFields,
	TEXT_PX,
	TEXT_TRACK_PX,
	type LineField,
} from './record-line-fit';
import { MAX_TABULATED_FIELDS } from './record-set';

/*
 * `docs/features/record-set-stacking-tiers.md`, with the fit made a plain sum by
 * `docs/features/record-summary-fields-first.md`. The estimate is held against
 * what the harness measured, at a 16px container, so a change to a constant
 * that would size a sample short is red here rather than a wrap in a review.
 */

/** Each sample field, and the width the harness drew it at. */
const MEASURED: [string, LineField, number][] = [
	['a toggle', { kind: 'mark' }, 20.8],
	['a computed `-2`', { kind: 'computed' }, 14.2],
	['`Level` with no ceiling', { kind: 'number', name: 'Level', ceiling: 'none' }, 76.1],
	['`Level / 9`', { kind: 'number', name: 'Level', ceiling: { fixed: '9' } }, 92.1],
	['`Uses / 3`', { kind: 'number', name: 'Uses', ceiling: { fixed: '3' } }, 90.4],
	['`Uses` with a typed ceiling', { kind: 'number', name: 'Uses', ceiling: 'typed' }, 100.7],
	['`Class` as text', { kind: 'text', name: 'Class' }, 146.3],
	[
		'Spells’ school dropdown',
		{ kind: 'select', options: ['None', 'Evocation', 'Abjuration'] },
		85,
	],
	[
		'a rest dropdown',
		{ kind: 'select', options: ['None', 'Short rest', 'Long rest', 'Always-on'] },
		86,
	],
];

const TYPED: LineField = { kind: 'number', name: 'Uses', ceiling: 'typed' };
const MARK: LineField = { kind: 'mark' };
const REST: LineField = {
	kind: 'select',
	options: ['None', 'Short rest', 'Long rest', 'Always-on', 'One back'],
};

/**
 * Every sample list's declared summary line, the narrowest container the
 * harness drew it on one row at (swept in half pixels, every declared field
 * shown, with the name at six ems: `harness/measure-groups.mjs` check 7 prints
 * it), and for a headed list the width its strip comes in at, where the stacked
 * line stops whatever its tier says. Every list in the `populated`,
 * `text-groups`, `record-groups` and `pinned-add` states.
 */
const LISTS: [string, LineField[], number, number?][] = [
	['Known spells', [{ kind: 'number', name: 'Level', ceiling: 'none' }, MARK], 308.5, 424],
	['Traits', [TYPED, MARK, MARK, { kind: 'computed' }, MARK], 449, 712],
	[
		'Spells',
		[
			{ kind: 'number', name: 'Level', ceiling: { fixed: '9' } },
			MARK,
			{ kind: 'select', options: ['None', 'Evocation', 'Abjuration'] },
		],
		430,
	],
	['Recharging features', [REST, TYPED, MARK, MARK], 480, 616],
	['Rest features', [REST, TYPED], 398.5, 424],
	[
		'Homebrew features',
		[
			{ kind: 'text', name: 'Class' },
			{ kind: 'number', name: 'Uses', ceiling: { fixed: '3' } },
		],
		448.5,
	],
	['Homebrew strip', [{ kind: 'text', name: 'Class' }, MARK], 379, 424],
	['Homebrew in the body', [{ kind: 'number', name: 'Uses', ceiling: { fixed: '3' } }], 282.5],
	['Rituals', [], 192],
	// The `pinned-add` state: one `Level / 9` each.
	['Few records, tall', [{ kind: 'number', name: 'Level', ceiling: { fixed: '9' } }], 284],
	['Many records, short', [{ kind: 'number', name: 'Level', ceiling: { fixed: '9' } }], 284],
	// The `record-groups` state.
	['Class features', [{ kind: 'number', name: 'Uses', ceiling: { fixed: '3' } }], 282.5],
	['Grouped spells', [{ kind: 'number', name: 'Level', ceiling: 'none' }, MARK], 308.5, 424],
	[
		'Spells by name',
		[{ kind: 'select', options: ['Cantrip', '1st', '2nd', '3rd'] }, MARK],
		299.5,
	],
	['Group by nothing', [{ kind: 'number', name: 'Level', ceiling: 'none' }, MARK], 308.5],
	['Group by a toggle', [{ kind: 'number', name: 'Level', ceiling: 'none' }, MARK], 308.5],
	['Tabbed features (record-groups)', [{ kind: 'number', name: 'Uses', ceiling: { fixed: '3' } }], 282.5],
];

describe('a summary field’s estimated width', () => {
	it.each(MEASURED)('never sizes %s short of the harness', (_, field, drawn) => {
		expect(fieldWidthPx(field)).toBeGreaterThanOrEqual(drawn - 0.05);
	});

	it('sizes a longer name wider, by its characters', () => {
		const short = fieldWidthPx({ kind: 'number', name: 'Uses', ceiling: 'none' });
		const long = fieldWidthPx({ kind: 'number', name: 'Uses left', ceiling: 'none' });
		expect(long - short).toBeCloseTo(5 * 6.73, 5);
	});

	it('sizes a dropdown by its longest option, not its first', () => {
		expect(fieldWidthPx({ kind: 'select', options: ['A', 'Abjuration'] })).toBe(
			fieldWidthPx({ kind: 'select', options: ['Abjuration', 'A'] }),
		);
	});
});

describe('the line’s fit', () => {
	it('is the fields beside a name at its floor, measured to within a pixel on widths as drawn', () => {
		// Traits as drawn, its widest record: 100.7, 20.8, 20.8, 14.2, 20.8. The
		// harness sweep measured its fit at 449px with the fields' track at
		// `max-content` (`docs/features/record-summary-fields-first.md`).
		const drawn = [100.7, 20.8, 20.8, 14.2, 20.8];
		expect(Math.abs(lineFitPx(drawn) - 449)).toBeLessThanOrEqual(1);
		// A line with no fields keeps its name at its floor and nothing else.
		expect(lineFitPx([])).toBe(192);
	});

	it.each(LISTS)('estimates %s at or above its measured fit', (_, fields, fit) => {
		expect(lineFitPx(fields.map(fieldWidthPx))).toBeGreaterThanOrEqual(fit - 0.05);
	});

	it.each(LISTS)(
		'stacks %s no more than two ems past its measured fit',
		(_, fields, fit, strip = Infinity) => {
			// Tier N stacks up to N × 16px (`sheet.css`), and a headed list's strip
			// turns the stacked line off where it comes in. Two ems at 16px.
			const stackedTo = Math.min(fitTier(fields) * STEP_PX, strip);
			expect(stackedTo).toBeGreaterThanOrEqual(fit);
			expect(stackedTo - fit).toBeLessThanOrEqual(32);
		},
	);
});

describe('the tier', () => {
	it('is the fit rounded up to a step of 16px', () => {
		// Traits: 449.3px is 28.08 steps.
		expect(fitTier([TYPED, MARK, MARK, { kind: 'computed' }, MARK])).toBe(29);
	});

	it('stays inside the table the stylesheet holds', () => {
		expect(fitTier([])).toBe(MIN_FIT_TIER);
		const many = Array.from({ length: 40 }, () => TYPED);
		expect(fitTier(many)).toBe(MAX_FIT_TIER);
	});
});

/*
 * `docs/features/record-set-text-fields.md`: any number of text fields per
 * record, so a summary line can reach past the table's top tier. Such a line
 * takes that tier by design rather than growing the table.
 */
describe('a line of several text fields', () => {
	const text = (name: string): LineField => ({ kind: 'text', name });
	const LEVEL: LineField = { kind: 'number', name: 'Level', ceiling: { fixed: '9' } };
	const fit = (fields: LineField[]) => lineFitPx(fields.map(fieldWidthPx));

	it('takes the top tier past 1600px: five text fields on a spell line', () => {
		const line = [
			LEVEL,
			text('Casting time'),
			text('Range'),
			text('Duration'),
			text('Material'),
			text('School'),
			MARK,
			MARK,
			MARK,
			MARK,
			MARK,
			MARK,
			TYPED,
		];
		expect(fit(line)).toBeGreaterThan(1600);
		expect(fit(line)).toBeCloseTo(1600.3, 1);
		expect(fitTier(line)).toBe(MAX_FIT_TIER);
	});

	it('takes the top tier past 1600px: three four-letter text fields beside eight typed counters', () => {
		const line = [
			text('Cast'),
			text('Rang'),
			text('Dura'),
			...Array.from({ length: 8 }, () => TYPED),
		];
		expect(fit(line)).toBeGreaterThan(1600);
		expect(fit(line)).toBeCloseTo(1628.3, 1);
		expect(fitTier(line)).toBe(MAX_FIT_TIER);
	});

	it('tiers a realistic three-text spell line well under the top', () => {
		const line = [
			LEVEL,
			text('Casting time'),
			text('Range'),
			text('Duration'),
			MARK,
			MARK,
			MARK,
			MARK,
			MARK,
			MARK,
			TYPED,
		];
		expect(fit(line)).toBeCloseTo(1232.8, 1);
		expect(fitTier(line)).toBe(78);
	});
});

/*
 * The strip's price for a text field, held to the width a text field draws at
 * (`docs/features/record-set-text-fields.md`, "The heading strip turns on
 * before two text fields fit under it"). The threshold is `232 + 96 × priced`,
 * measured with every field a typed ceiling's 88px track; the floor where the
 * name holds 96px with every field that wide is `188 + 92N`. Each text field's
 * track is wider by `TEXT_TRACK_PX − 88`, so the strip needs
 * `188 + 92N + (TEXT_TRACK_PX − 88) × T`, and the price must clear that for
 * every list the table tabulates. Moving `TEXT_PX` past what one and a half
 * fields covers fails here.
 */
describe('the strip’s price for a text field', () => {
	const threshold = (priced: number): number => 232 + 96 * priced;
	const need = (fields: number, texts: number, track: number): number =>
		188 + 92 * fields + (track - STRIP_STEP_TRACK_PX) * texts;
	/** Every tabulated list with at least one text field, with its margin. */
	const margins = (price: (fields: number, texts: number) => number, track: number) => {
		const out: { fields: number; texts: number; margin: number }[] = [];
		for (let fields = 1; fields <= MAX_TABULATED_FIELDS; fields++) {
			for (let texts = 1; texts <= fields; texts++) {
				const priced = price(fields, texts);
				if (priced > MAX_TABULATED_FIELDS) continue;
				out.push({ fields, texts, margin: threshold(priced) - need(fields, texts, track) });
			}
		}
		return out;
	};

	it('derives the text track from TEXT_PX: its 14ch less its gap, plus the margins', () => {
		expect(TEXT_TRACK_PX).toBeCloseTo(TEXT_PX - 4 + 12, 6);
		expect(TEXT_TRACK_PX).toBeCloseTo(124.6, 6);
	});

	it('prices one text field as one and two as three, floored', () => {
		expect(stripPricedFields(1, 1)).toBe(1);
		expect(stripPricedFields(2, 1)).toBe(2);
		expect(stripPricedFields(2, 2)).toBe(3);
		expect(stripPricedFields(3, 3)).toBe(4);
		expect(stripPricedFields(4, 3)).toBe(5);
		expect(stripPricedFields(5, 0)).toBe(5);
	});

	it('clears what every tabulated list with text fields needs at today’s TEXT_PX', () => {
		const all = margins(stripPricedFields, TEXT_TRACK_PX);
		expect(all.length).toBeGreaterThan(20);
		expect(all.filter((one) => one.margin < 0)).toEqual([]);
		// The tightest case is one text field, the threshold that shipped with the
		// group key: 7.4 + 4N, so 11.4 at a lone Class.
		expect(Math.min(...all.map((one) => one.margin))).toBeCloseTo(11.4, 6);
	});

	it('bites: unweighted, two text fields fail, and so does a text track 12px wider', () => {
		expect(
			margins((fields) => fields, TEXT_TRACK_PX).some((one) => one.margin < 0),
		).toBe(true);
		expect(
			margins(stripPricedFields, TEXT_TRACK_PX + 12).some((one) => one.margin < 0),
		).toBe(true);
	});
});
