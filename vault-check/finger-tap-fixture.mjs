/*
 * What the finger tap check draws, and where on it a finger goes down
 * (`docs/features/vault-check.md`, **Issue 8's check**).
 *
 * **Written over the Pool fixture for the length of a check** and put back by the
 * runner, so no clone needs another file in its vault. That pair is
 * `docs/features/pool-value-hugs-ceiling.md`'s, which has the Pool and the Stat
 * block but no Track, and is too short for a phone to scroll.
 *
 * The three cards stand between two runs of plain ones, so that each has the
 * length of a screen above it and below it, and a scroll that starts on it has
 * somewhere to go.
 *
 * **The Stat block is as tall as what it holds**, at a phone's width. Its records scroll
 * in an area of their own where they do not fit, and that area takes the first scroll
 * that starts in it. The check looks that no such area is on the way.
 */

export const LAYOUT = 'Sheetsmith layouts/Pool variations.sheetsmith';
export const NOTE = 'Characters/Pools.md';

/** The note a tap is followed to, written over `field-change-conditions-fixture.mjs`'s second. */
export const SECOND = 'Characters/Bran of the lanterns.md';

/** How many taps in a row a check counts, which no maximum below may stop. */
export const TAPS = 6;

/** How many plain cards stand before the three, and after them. */
const FILLERS = 8;

const fillers = (word) => Array.from({ length: FILLERS }, (_, at) => ({ id: `${word.toLowerCase()}_${at + 1}`, type: 'card', label: `${word} ${at + 1}` }));

/** The card whose edit is left waiting while a finger taps another. */
export const EDITED = 'Level';

const COMPONENTS = [
	...fillers('Before'),
	{ id: 'level', type: 'card', label: EDITED },
	{ id: 'stress', type: 'track', label: 'Stress', count: '5' },
	{ id: 'hp', type: 'pool', label: 'Hit points', max: '30' },
	{
		id: 'forms',
		type: 'stat-block',
		label: 'Forms',
		recordName: 'Form',
		fields: [{ key: 'HP', type: 'number', maxSource: 'record' }],
		rows: 5,
	},
	...fillers('After'),
];

/** Each component below the last, two rows tall unless it says otherwise. */
function placed(components) {
	let row = 1;
	return components.map(({ rows = 2, ...component }) => {
		const position = { col: 1, row, width: 12, height: rows };
		row += rows;
		return { ...component, position };
	});
}

const fence = (line) => `\`\`\`sheet\n${line}\n\`\`\`\n`;

const noteOf = (level, stress, points, record) => `---
sheet-layout: Pool variations
---

## ${EDITED}

${fence(`value: ${level}`)}
## Stress

${fence(`value: ${stress}`)}
## Hit points

${fence(`current: ${points}`)}
## Forms

### ${record[0]}

${fence(`HP: ${record[1]}`)}`;

/** Every file by its vault path. */
export const FILES = {
	[LAYOUT]: `${JSON.stringify(
		{
			name: 'Pool variations',
			components: placed(COMPONENTS),
		},
		null,
		'\t',
	)}\n`,
	[NOTE]: noteOf(1, 2, 5, ['Wolf', '7 / 60']),
	// On the same layout, and not one value the same, so a tap written here shows.
	[SECOND]: noteOf(3, 4, 28, ['Bear', '40 / 80']),
};

/**
 * Where a finger goes down: what it is called, the selector on the sheet and
 * which of its matches, and the line a tap there changes, from and to. Without
 * one a tap writes nothing, and what it does is the check's own to say.
 */
export const TARGETS = {
	track: { what: 'the Track', selector: '.sheetsmith-track-segment', at: 2, writes: ['value: 2', 'value: 3'] },
	number: { what: "the Pool's number", selector: '.sheetsmith-pool-current', at: 0 },
	card: { what: "the Pool's card", selector: '.sheetsmith-pool .sheetsmith-component-label', at: 0 },
	adjust: { what: 'Adjust', selector: '.sheetsmith-pool-adjust-trigger', at: 0 },
	plus: { what: "the Pool's +", selector: '.sheetsmith-pool .sheetsmith-pool-step', at: 1, writes: ['current: 5', 'current: 6'] },
	minus: { what: "the Pool's −", selector: '.sheetsmith-pool .sheetsmith-pool-step', at: 0, writes: ['current: 5', 'current: 4'] },
	formPlus: { what: "the Stat block's +", selector: '.sheetsmith-stat-block-step', at: 1, writes: ['HP: 7 / 60', 'HP: 8 / 60'] },
	formMinus: { what: "the Stat block's −", selector: '.sheetsmith-stat-block-step', at: 0, writes: ['HP: 7 / 60', 'HP: 6 / 60'] },
};
