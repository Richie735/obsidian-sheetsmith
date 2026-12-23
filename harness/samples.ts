/*
 * The sheet the harness renders: one layout exercising every registered
 * component, plus the note body each section starts from.
 *
 * A 5e-flavoured sheet on purpose. The plugin knows no system, but a reviewer
 * judging whether a card reads correctly needs values that mean something, and
 * an ability score is the one vocabulary every reader already has.
 *
 * Adding a component means adding it here too, or the harness will not show it.
 */

import { encodeComponentCopy } from '../src/parse/component-clipboard';
import type { ComponentConfig } from '../src/types';
import type { Sample } from '../src/standalone/sample';
import { entryConfig } from '../src/test/palette-entry';

export type { Sample };

/** The populated sheet: every component holding plausible values. */
export const SAMPLES: Sample[] = [
	{
		config: {
			id: 'abilities',
			type: 'card-set',
			label: 'Abilities',
			position: { col: 1, row: 1, width: 12, height: 1 },
			entries: [
				{ key: 'STR', name: 'Strength' },
				{ key: 'DEX', name: 'Dexterity' },
				{ key: 'CON', name: 'Constitution' },
				{ key: 'INT', name: 'Intelligence' },
				{ key: 'WIS', name: 'Wisdom' },
				{ key: 'CHA', name: 'Charisma' },
			],
			// `mod.self` is what makes the six abilities modifiable, and it is the
			// case the relative spelling exists for: one formula runs per entry,
			// and no absolute name inside it could say which entry it is running
			// for. Watch the Magic items table below move STR and leave DEX alone.
			//
			// **Inside the parenthesis, not after it**, which is where a `+2 Str`
			// item belongs: a belt raises the *score* and the ability modifier is
			// derived from the raised score, so 15 with an item +2 is a 17 reading
			// +3. Added to the result instead, the same belt moved the modifier by
			// a whole +2 — twice what the item says it does.
			derived: 'floor((value + mod.self - 10) / 2)',
		} as ComponentConfig,
		body: '```sheet\nSTR: 15\nDEX: 14\nCON: 13\nINT: 12\nWIS: 10\nCHA: 8\n```',
	},
	{
		config: {
			id: 'armour_class',
			type: 'card',
			label: 'Armour class',
			position: { col: 1, row: 2, width: 2, height: 1 },
			key: 'AC',
			// The absolute half of the same rule: a Card publishes under its bare
			// id, so `mod.armour_class` would work too — `mod.self` is the one to
			// reach for, exactly as `value` is over `<name>.value`.
			derived: '10 + abilities.DEX + mod.self',
			notePlaceholder: 'armour worn',
			signed: false,
		} as ComponentConfig,
		body: '```sheet\nAC: 16\nnote: chain mail, shield\n```',
	},
	{
		config: {
			id: 'passive_perception',
			type: 'card',
			label: 'Passive perception',
			position: { col: 3, row: 2, width: 2, height: 1 },
			// Nothing stored: the number is the skills card's own Perception
			// row, read by name. The card the whole feature was written for.
			derived: '10 + skills.perception',
			signed: false,
			hideValue: true,
			hideNote: true,
		} as ComponentConfig,
		body: null,
	},
	{
		config: {
			id: 'hit_points',
			type: 'pool',
			label: 'Hit points',
			position: { col: 5, row: 2, width: 4, height: 1 },
			maxSource: 'calculated',
			max: '8 + abilities.CON',
			hasTemp: true,
		} as ComponentConfig,
		body: '```sheet\ncurrent: 6\nmax: 9\ntemp: 3\n```',
	},
	{
		config: {
			id: 'death_saves',
			type: 'track',
			label: 'Death saves',
			position: { col: 9, row: 2, width: 4, height: 1 },
			count: 3,
			rows: [
				{ key: 'successes', name: 'Successes', sense: 'progress' },
				{ key: 'failures', name: 'Failures', sense: 'harm' },
			],
		} as ComponentConfig,
		body: '```sheet\nsuccesses: 1\nfailures: 2\n```',
	},
	{
		config: {
			id: 'skills',
			type: 'table',
			label: 'Skills',
			position: { col: 1, row: 3, width: 12, height: 2 },
			rowHeader: 'Skill',
			namePosition: 1,
			columns: [
				{
					key: 'Training',
					hideHeading: true,
					type: 'level',
					levels: ['Untrained', 'Proficient:P', 'Expertise:E'],
				},
				{
					key: 'Bonus',
					type: 'computed',
					// `+ mod.self` on a *published* column, which is the third
					// surface a modifier reaches and the only one that is a table
					// cell: the Perception row carries a key, so it has a slot, and
					// the rows that carry none read the slot as 0 rather than "?".
					formula: 'ability + Training * 2 + mod.self',
					// The published column: every row carrying a key answers to
					// `skills.<key>`, which is what the passive perception card
					// above reads.
					publish: true,
				},
				{ key: 'Notes', type: 'text' },
			],
			rows: [
				{ label: 'Acrobatics', values: { ability: 'abilities.DEX' } },
				{ label: 'Athletics', values: { ability: 'abilities.STR' } },
				{
					label: 'Perception',
					key: 'perception',
					values: { ability: 'abilities.WIS' },
				},
				{ label: 'Persuasion', values: { ability: 'abilities.CHA' } },
			],
		} as ComponentConfig,
		body: [
			'| Skill | Training | Bonus | Notes |',
			'| --- | --- | --- | --- |',
			'| Acrobatics | 1 | | |',
			'| Athletics | 0 | | |',
			'| Perception | 2 | | keen senses |',
			'| Persuasion | 0 | | |',
		].join('\n'),
	},
	{
		config: {
			id: 'inventory',
			type: 'table',
			label: 'Inventory',
			position: { col: 1, row: 5, width: 8, height: 2 },
			rowHeader: 'Item',
			// The open-row card: the layout declares the gear every character
			// starts with, and the player adds the rest. A Blades load list is
			// the case that needs both on one list at once.
			openRows: true,
			rows: [{ label: 'Adventurer\'s pack' }],
			columns: [
				{ key: 'Qty', type: 'number', min: 0 },
				// A condition written by hand on a Table column, which a Table does
				// not honour: the column draws on every row and the editor reports it
				// (`docs/features/conditional-field-visibility.md`).
				{ key: 'Weight', type: 'number', total: true, visibleWhen: 'Qty > 0' },
				{ key: 'Worn', type: 'toggle', hideHeading: true, total: true },
				{ key: 'Notes', type: 'text' },
			],
		} as ComponentConfig,
		body: [
			'| Item | Qty | Weight | Worn | Notes |',
			'| --- | --- | --- | --- | --- |',
			"| Adventurer's pack | 1 | 12 | no | bedroll, rations |",
			'| [[Sunblade\\|sword]] | 1 | 3 | yes | attuned |',
			'| Dagger | 2 | 1 | yes | in [[Bag of Holding]] |',
			'| Dagger | 1 | 1 | no | thrown |',
			'| [[Torch of Revealing]] | 1 |  | no | not written up yet |',
			'| Chalk \\| charcoal | 1 |  | no |  |',
		].join('\n'),
	},
	{
		config: {
			id: 'attacks',
			type: 'table',
			label: 'Attacks',
			position: { col: 9, row: 5, width: 4, height: 2 },
			rowHeader: 'Attack',
			// Nothing declared: every row is the character's. The card the empty
			// state was written for, since "rows come from the layout" is
			// precisely wrong here.
			openRows: true,
			columns: [
				{ key: 'Hit', type: 'number' },
				{ key: 'Damage', type: 'text' },
			],
		} as ComponentConfig,
		body: [
			'| Attack | Hit | Damage |',
			'| --- | --- | --- |',
			'| Longsword | 5 | 1d8+2 |',
			'| Dagger | 5 | 1d4+2 |',
		].join('\n'),
	},
	/*
	 * A row of aggregates under the two open tables, which is the whole of the
	 * feature's visible surface: there is no control for one, so the way to
	 * look at it is a readout beside the rows it reads. Watch these while
	 * adding, editing and deleting an inventory row — each follows on commit,
	 * not per keystroke, which is a published name reading the note.
	 */
	{
		config: {
			id: 'encumbrance',
			type: 'card',
			label: 'Weight carried',
			position: { col: 1, row: 7, width: 3, height: 1 },
			// Quantity times weight summed down the list, over rows the layout
			// never declared. The number §13 said could not be written.
			derived: 'sum(inventory, Qty * Weight)',
			signed: false,
			hideValue: true,
			hideNote: true,
		} as ComponentConfig,
		body: null,
	},
	{
		config: {
			id: 'worn_weight',
			type: 'card',
			label: 'Weight worn',
			position: { col: 4, row: 7, width: 3, height: 1 },
			derived: 'sum(inventory, Weight, Worn)',
			signed: false,
			hideValue: true,
			hideNote: true,
		} as ComponentConfig,
		body: null,
	},
	{
		config: {
			id: 'worn_count',
			type: 'card',
			label: 'Things worn',
			position: { col: 7, row: 7, width: 3, height: 1 },
			// count() rather than sum(), because a toggle cell is true to a
			// formula where the totals row maps it to 1.
			derived: 'count(inventory, Worn)',
			signed: false,
			hideValue: true,
			hideNote: true,
		} as ComponentConfig,
		body: null,
	},
	/*
	 * A container holding containers, which is as deep as a layout may go: the
	 * six-up "card beside its skills" arrangement in miniature, an outer Group
	 * of Groups each holding a Card and a Table.
	 *
	 * Two things to watch. The inner groups sit on the outer group's own grid,
	 * so a card inside lines up column for column with a card outside it at the
	 * same declared width. And "Weapons" keeps its heading where "Tools" hides
	 * one, side by side at the same width, which is the comparison `hideLabel`
	 * is worth looking at.
	 */
	{
		config: {
			id: 'proficiencies',
			type: 'group',
			label: 'Proficiencies',
			position: { col: 1, row: 8, width: 8, height: 4 },
			children: [
				{
					id: 'weapons',
					type: 'group',
					label: 'Weapons',
					position: { col: 1, row: 1, width: 4, height: 3 },
					children: [
						/*
						 * Two cards side by side on the group's own grid, which
						 * is what makes the container query visible: the group is
						 * four columns wide, so inside a 1400px pane it is about
						 * 450px and these stack — while the sheet around it stays
						 * a grid. One threshold rather than two is the decision
						 * being looked at here, so look at whether stacking two
						 * cards this wide is the right answer.
						 */
						{
							id: 'weapon_bonus',
							type: 'card',
							label: 'Attack bonus',
							position: { col: 1, row: 1, width: 2, height: 1 },
							// Reads a card two containers away, which is the
							// point: containment adds no segment, so this is the
							// expression it would be at the top level.
							derived: '2 + abilities.STR',
							signed: true,
							hideValue: true,
							hideNote: true,
						},
						{
							id: 'weapon_damage',
							type: 'card',
							label: 'Damage bonus',
							position: { col: 3, row: 1, width: 2, height: 1 },
							derived: 'abilities.STR',
							signed: true,
							hideValue: true,
							hideNote: true,
						},
						{
							id: 'weapon_training',
							type: 'table',
							label: 'Weapon training',
							position: { col: 1, row: 2, width: 4, height: 2 },
							rowHeader: 'Weapon',
							columns: [
								{
									key: 'Training',
									hideHeading: true,
									type: 'level',
									levels: ['Untrained', 'Trained:T'],
								},
							],
							rows: [{ label: 'Simple' }, { label: 'Martial' }],
						},
					],
				},
				{
					id: 'tools',
					type: 'group',
					label: 'Tools',
					position: { col: 5, row: 1, width: 4, height: 3 },
					// Pure arrangement: the cards inside say what they are. The
					// cost is on screen and is a known gap (docs/UI.md §12): with
					// no heading to occupy it, this group's first card sits a
					// heading's height above its labelled sibling's.
					hideLabel: true,
					children: [
						{
							id: 'tool_bonus',
							type: 'card',
							label: 'Tool bonus',
							position: { col: 1, row: 1, width: 4, height: 1 },
							derived: '2 + abilities.INT',
							signed: true,
							hideValue: true,
							hideNote: true,
						},
						{
							id: 'tool_training',
							type: 'table',
							label: 'Tool training',
							position: { col: 1, row: 2, width: 4, height: 2 },
							rowHeader: 'Tool',
							columns: [
								{
									key: 'Training',
									hideHeading: true,
									type: 'level',
									levels: ['Untrained', 'Trained:T'],
								},
							],
							rows: [{ label: "Thieves' tools" }, { label: 'Herbalism kit' }],
						},
					],
				},
			],
		} as unknown as ComponentConfig,
		body: null,
		children: {
			weapon_training: [
				'| Weapon | Training |',
				'| --- | --- |',
				'| Simple | 1 |',
				'| Martial | 0 |',
			].join('\n'),
			tool_training: [
				'| Tool | Training |',
				'| --- | --- |',
				"| Thieves' tools | 1 |",
				'| Herbalism kit | 0 |',
			].join('\n'),
		},
	},
	/*
	 * A one-card group beside a much taller one, which is the placement that
	 * ended the collapse (SPEC §13): the grid rows here are sized by
	 * "Proficiencies" spanning four of them, so this cell is far taller than the
	 * card in it and the slack below is unreclaimable. Worth keeping on screen
	 * for exactly that reason — a control that promised to close that gap and
	 * could not is the thing not to re-add.
	 */
	{
		config: {
			id: 'background',
			type: 'group',
			label: 'Background',
			position: { col: 9, row: 8, width: 4, height: 2 },
			children: [
				{
					id: 'origin',
					type: 'card',
					label: 'Origin',
					position: { col: 1, row: 1, width: 4, height: 1 },
					key: 'origin',
					notePlaceholder: 'where from',
				},
			],
		} as unknown as ComponentConfig,
		body: null,
		children: {
			origin: '```sheet\norigin: Neverwinter\nnote: guild artisan\n```',
		},
	},
	/*
	 * The composite pattern `docs/SPEC.md` §4.3 now names: a Record set of
	 * spells beside a Track row set publishing how many slots of each level
	 * remain, and a card elsewhere on the same sheet reading one of those
	 * counts by name through `.left` (SPEC §5, §13). Self-contained on
	 * purpose — the `spells` record set further down is a bare demonstration
	 * of the Spellbook palette entry with nothing beside it, and this group is
	 * the arrangement, so neither borrows the other's rows.
	 *
	 * `slots` and its rows are the exact fixture `track.test.ts` already
	 * verifies `.left` against (`L1` with its own `count: 5`, `L2` with
	 * `count: 3`, `L3` falling back to the component's `count: 1`), kept
	 * identical here rather than invented afresh: the same numbers this
	 * composite shows are the ones already proven against `scope('slots.L1.left')`
	 * and its siblings.
	 */
	{
		config: {
			id: 'spellbook',
			type: 'group',
			label: 'Spellbook',
			position: { col: 9, row: 10, width: 4, height: 4 },
			children: [
				{
					id: 'known_spells',
					type: 'record-set',
					label: 'Known spells',
					position: { col: 1, row: 1, width: 2, height: 4 },
					recordName: 'Spell',
					// Two columns wide, so this list is under every threshold at any
					// pane width the harness draws: the flag is on to photograph the
					// strip *dropping* — no strip, each number with its name back —
					// where `spells` beside it is the unheaded control.
					fieldHeadings: true,
					fields: [
						{ key: 'Level', type: 'number' },
						{ key: 'Prepared', type: 'toggle' },
					],
				},
				{
					id: 'slots',
					type: 'track',
					label: 'Spell slots',
					position: { col: 3, row: 1, width: 2, height: 3 },
					rows: [
						{ key: 'L1', name: '1st', count: 5 },
						{ key: 'L2', name: '2nd', count: 3 },
						{ key: 'L3', name: '3rd' },
					],
					count: 1,
				},
				{
					id: 'l1_slots_left',
					type: 'card',
					label: 'Slots left',
					position: { col: 3, row: 4, width: 2, height: 1 },
					// The consumer §13 deferred: an ordinary card reading a name
					// `.left` publishes, exactly as `passive_perception` above reads
					// `skills.perception` — nothing about this card knows it is
					// reading a Track's row rather than any other published name.
					derived: 'slots.L1.left',
					signed: false,
					hideValue: true,
					hideNote: true,
				},
			],
		} as unknown as ComponentConfig,
		body: null,
		children: {
			known_spells: [
				'',
				'### Magic Missile',
				'```sheet',
				'Level: 1',
				'Prepared: yes',
				'```',
				'Three glowing darts of magical force strike unerringly.',
				'',
				'### Fireball',
				'```sheet',
				'Level: 3',
				'Prepared: no',
				'```',
				'A bright streak flashes to a point you choose, then blossoms with a low roar into an explosion of flame.',
				'',
			].join('\n'),
			slots: '```sheet\nL1: 2\nL2: 1\nL3: 0\n```',
			l1_slots_left: null,
		},
	},
	{
		config: {
			id: 'attack_count',
			// Labels key note sections, so this cannot be "Attacks": the table
			// beside it already is.
			type: 'card',
			label: 'Attacks known',
			position: { col: 10, row: 7, width: 3, height: 1 },
			// Over the card that declares no rows at all: every row is the
			// character's, and the count is what the layout cannot know.
			derived: 'count(attacks)',
			signed: false,
			hideValue: true,
			hideNote: true,
		} as ComponentConfig,
		body: null,
	},
	/*
	 * A tab set, which is the component containment exists for. Three things to
	 * watch and only one of them is about the tabs.
	 *
	 * **Switch tabs and watch the two components below.** Nothing outside the set
	 * may move: every panel stays laid out in one grid cell, so the set is the box
	 * its placement declared whichever tab is showing. That is the promise Group's
	 * withdrawn collapse could not make, and the only way to check it is to press
	 * a tab and look at something else.
	 *
	 * **The tabs are three different shapes.** A Group of two cards over a table,
	 * a bare table, and a Group holding a pool — so a tab that is a container and
	 * a tab that is one card sit in the same strip. A card inside the first tab
	 * should be the size of the identical card outside the set, because a container
	 * tab opens its grid at the *tab set's* placement rather than its own.
	 *
	 * **The pool on the third tab resets on a long rest from a tab nobody opened.**
	 * Hiding is never a way to make a formula not run.
	 */
	{
		config: {
			id: 'pages',
			type: 'tab-set',
			label: 'Pages',
			position: { col: 1, row: 12, width: 8, height: 3 },
			children: [
				{
					id: 'tab_combat',
					type: 'group',
					label: 'Combat',
					// No `hideLabel`, on purpose. The strip is drawn from this
					// label, so the grid tells the group its name is already on
					// screen and the group draws no heading. Written by hand here
					// once, which is exactly what hid the fact that the component
					// was not doing it.
					position: { col: 1, row: 1, width: 8, height: 3 },
					children: [
						{
							id: 'tab_attack',
							type: 'card',
							// Not "Attack bonus": the Weapons group already has one,
							// and a label keys a note section so the whole layout
							// shares one namespace. The settings tab refuses a
							// duplicate outright, which is how this was found — the
							// sheet renders from the samples without parsing them,
							// so the collision was invisible there.
							label: 'Strike bonus',
							derived: '2 + abilities.STR',
							signed: true,
							hideValue: true,
							hideNote: true,
							position: { col: 1, row: 1, width: 4, height: 1 },
						},
						{
							id: 'tab_defence',
							type: 'card',
							label: 'Defence',
							derived: '10 + abilities.DEX',
							hideValue: true,
							hideNote: true,
							position: { col: 5, row: 1, width: 4, height: 1 },
						},
					],
				},
				{
					// A tab that is one card rather than a region: requiring a
					// container here would be ceremony on the commonest case.
					id: 'tab_spells',
					type: 'table',
					// The Group further down already carries "Spellbook".
					label: 'Spell list',
					position: { col: 1, row: 1, width: 8, height: 3 },
					rowHeader: 'Spell',
					openRows: true,
					columns: [
						{ key: 'Level', type: 'number' },
						{ key: 'Prepared', type: 'toggle' },
					],
					// A trigger reaching one column of a table, which is the only
					// place in this layout the **Acts on** row is drawn — select
					// this component in the editor pane to see it. It is also the
					// only thing **Long rest** reaches, so the button was inert
					// before it: press it on the sheet and every tick in Prepared
					// clears while every number in Level stays exactly as it was.
					reset: [{ trigger: 'Long rest', column: 'Prepared', action: 'empty' }],
				},
				{
					id: 'tab_rest',
					type: 'group',
					label: 'Rest',
					position: { col: 1, row: 1, width: 8, height: 3 },
					children: [
						{
							id: 'tab_ki',
							type: 'pool',
							label: 'Ki',
							max: 'abilities.WIS + 2',
							reset: [{ trigger: 'Short rest', action: 'full' }],
							position: { col: 1, row: 1, width: 8, height: 1 },
						},
					],
				},
			],
		} as unknown as ComponentConfig,
		body: null,
		children: {
			tab_spells: [
				'| Spell | Level | Prepared |',
				'| --- | --- | --- |',
				'| Cure wounds | 1 | true |',
				'| Fireball | 3 | false |',
			].join('\n'),
			tab_ki: '```sheet\ncurrent: 2\n```',
		},
	},
	/*
	 * The flag row: a track of one segment is a checkbox, which is where Toggle
	 * went (SPEC §13). Three cards, and each is a different claim to look at.
	 *
	 * **"Inspiration" is the plain case.** Its ring has to be the same object as
	 * a level ring in the Skills table above, at the same size — one painter,
	 * because a flag on a card must not measure differently from the same flag
	 * in a cell (`docs/UI.md` §9). Compare the two directly.
	 *
	 * **"Afflictions" is a checklist**, which is what rows gain from the fold.
	 * The rings line up into a column beside their names, and the rows are
	 * spaced further apart than a set of runs would be — the ring's hit target
	 * reaches past its own box, so press the top edge of the second ring and
	 * check which one changes. It was labelled "Conditions" until the Table entry
	 * of that name arrived: two components sharing a label would be two
	 * `## Conditions` sections in one note, and the entry is the one the word
	 * belongs to.
	 *
	 * **"Bloodied" is a named flag whose ring carries a mark**, and it is `harm`
	 * where the other two are progress. They are *expected* to look identical:
	 * `sense` grades a run from its first segment to its last, and a run of one
	 * is its own last, so there is nothing to grade. Confirm that rather than
	 * discovering it.
	 */
	{
		config: {
			id: 'inspiration',
			type: 'track',
			label: 'Inspiration',
			position: { col: 1, row: 15, width: 3, height: 1 },
			count: 1,
		} as ComponentConfig,
		body: '```sheet\nvalue: yes\n```',
	},
	{
		config: {
			id: 'afflictions',
			type: 'track',
			label: 'Afflictions',
			position: { col: 4, row: 15, width: 4, height: 1 },
			count: 1,
			rows: [
				{ key: 'prone', name: 'Prone' },
				{ key: 'grappled', name: 'Grappled' },
				{ key: 'frightened', name: 'Frightened' },
			],
		} as ComponentConfig,
		body: '```sheet\nprone: no\ngrappled: yes\nfrightened: no\n```',
	},
	{
		config: {
			id: 'bloodied',
			type: 'track',
			label: 'Bloodied',
			position: { col: 8, row: 15, width: 2, height: 1 },
			levels: ['Fine', 'Bloodied:!'],
			sense: 'harm',
		} as ComponentConfig,
		body: '```sheet\nvalue: yes\n```',
	},
	{
		config: {
			id: 'inspired_bonus',
			type: 'card',
			label: 'Inspired bonus',
			position: { col: 10, row: 15, width: 3, height: 1 },
			// A flag publishes a boolean, which is what Toggle promised and what
			// makes `if()` the expression an author reaches for. 1 and 0 would
			// have made this an error.
			derived: 'if(inspiration, 1, 0)',
			signed: true,
			hideValue: true,
			hideNote: true,
		} as ComponentConfig,
		body: null,
	},
	/* Three of the four palette prefills whose *rendering* nothing else here
	   reaches, which is the whole reason they are in the sample rather than only
	   in the vault: Currency, the Computed card reading it, and Features. The
	   fourth is Conditions, further down beside the modifier tables, because what
	   it has to be read against is a glyph rather than a card. Inventory is the
	   one entry with no sample of its own: the `inventory` card above is already
	   that entry's config with three extras on top, so a fourth open table would
	   be a longer sheet showing nothing new. */
	{
		config: {
			id: 'currency',
			type: 'card-set',
			label: 'Currency',
			position: { col: 1, row: 16, width: 5, height: 1 },
			// What the Currency entry writes. The card with **no** `derived` is
			// the path this covers: Abilities above carries one, so until this
			// existed nothing in the harness drew a card that is a name and
			// a number with no modifier line under it — which is every card this
			// entry produces.
			entries: [
				{ key: 'CP', name: 'Copper' },
				{ key: 'SP', name: 'Silver' },
				{ key: 'EP', name: 'Electrum' },
				{ key: 'GP', name: 'Gold' },
				{ key: 'PP', name: 'Platinum' },
			],
		} as ComponentConfig,
		// EP left out on purpose: a denomination the note has never held renders
		// beside four that have.
		body: '```sheet\nCP: 42\nSP: 18\nGP: 7\nPP: 1\n```',
	},
	{
		/*
		 * The **Computed** entry on Card, reading the purse beside it: `GP: 7` and
		 * `SP: 18` make 8.8. Its config is the entry's own, spread rather than
		 * retyped, with only the formula the author would write in place of the
		 * entry's `0`. Beside Currency rather than anywhere else because the two
		 * cells it takes are the ones that row leaves free, and because the
		 * number is only checkable against the coins it is made of.
		 *
		 * `Inspired bonus` above draws the same face — a label over one number,
		 * no pill, no note line — from a hand-built config; this one is what the
		 * picker actually writes, which is the thing under review.
		 *
		 * **No section in the body**, and the null is the claim: a hidden value
		 * over a formula that reads none stores nothing.
		 */
		config: {
			id: 'gold_value',
			type: 'card',
			label: 'Gold value',
			position: { col: 6, row: 16, width: 2, height: 1 },
			...entryConfig('card', 'Computed'),
			derived: 'currency.GP + currency.SP / 10',
		} as ComponentConfig,
		body: null,
	},
	{
		config: {
			id: 'features',
			type: 'table',
			label: 'Features',
			// Its own row at full width: at seven columns the Notes cells clipped
			// on three rows of four, and a sample that is mostly ellipses does not
			// show the treatment it exists to show.
			position: { col: 1, row: 17, width: 12, height: 2 },
			rowHeader: 'Feature',
			openRows: true,
			// `secondary` had no harness coverage at all before this: it is
			// implemented, it is styled at §5's quieter treatment, and nothing
			// drew it. The Features entry turns it on, so shipping that entry
			// without a sample would be shipping an appearance nobody looked at.
			columns: [
				{ key: 'Source', secondary: true },
				{ key: 'Notes' },
			],
		} as ComponentConfig,
		body: [
			'| Feature | Source | Notes |',
			'| --- | --- | --- |',
			'| Darkvision | Elf | 60 ft. |',
			'| Fey Ancestry | Elf | advantage against being charmed |',
			'| [[Second Wind]] | Fighter | once per short rest |',
			'| Lucky | Feat | three rerolls a day |',
		].join('\n'),
	},
	/*
	 * A card whose value is chosen from a list, which is what folded Field out
	 * of the catalog (SPEC §13). Four cards, because the four things worth
	 * looking at are four different cards:
	 *
	 * 1. **A choice plus a written line.** Blades in the Dark asks for exactly
	 *    this — "choose a heritage, write a detail about your family life on the
	 *    line above" — and it is the argument for the fold: the component that
	 *    already holds a value and a note line is Card, so the choice went where
	 *    the line already is.
	 * 2. **Numeric values under a derived.** The choice drops into the small pill
	 *    and the arithmetic runs off it. Check that the word stays legible at the
	 *    pill's size, and that the headline is the number.
	 * 3. **A long label in a narrow card.** It has to clip inside the card rather
	 *    than widen it, on the two columns the layout gave it.
	 * 4. **A stored value the layout no longer offers.** The last line of the
	 *    menu, selected, showing what the note actually holds. It must read as
	 *    data rather than as a warning: no status colour, no "?", and the note is
	 *    not rewritten to fix it (Constraint 4).
	 */
	{
		config: {
			id: 'heritage',
			type: 'card',
			label: 'Heritage',
			position: { col: 1, row: 19, width: 3, height: 1 },
			options: [
				{ value: 'Akoros' },
				{ value: 'The Dagger Isles' },
				{ value: 'Iruvia' },
				{ value: 'Severos' },
				{ value: 'Tycheros' },
			],
			notePlaceholder: 'a detail',
		} as ComponentConfig,
		body: '```sheet\nvalue: Iruvia\nnote: ore miners, now war refugees\n```',
	},
	{
		config: {
			id: 'stealth',
			type: 'card',
			label: 'Stealth',
			position: { col: 4, row: 19, width: 3, height: 1 },
			// The arithmetic is in the value and the word is in the label, which
			// is the whole of what the split buys: a formula cannot read
			// "Expertise", so the layout writes the number it is worth.
			options: [
				{ value: '0', label: 'Untrained' },
				{ value: '1', label: 'Proficient' },
				{ value: '2', label: 'Expertise' },
			],
			derived: 'abilities.DEX + value * 2',
		} as ComponentConfig,
		body: '```sheet\nvalue: 2\n```',
	},
	{
		config: {
			id: 'vice',
			type: 'card',
			label: 'Vice',
			position: { col: 7, row: 19, width: 2, height: 1 },
			options: [
				{ value: 'luxury', label: 'Luxury — silk, fine wine and better company' },
				{ value: 'obligation', label: 'Obligation — family in Charterhall' },
				{ value: 'weird', label: 'Weird — esoteric interests and experiments' },
			],
			hideNote: true,
		} as ComponentConfig,
		body: '```sheet\nvalue: weird\n```',
	},
	{
		config: {
			id: 'alignment',
			type: 'card',
			label: 'Alignment',
			position: { col: 9, row: 19, width: 4, height: 1 },
			options: [
				{ value: 'Lawful good' },
				{ value: 'Neutral good' },
				{ value: 'Chaotic good' },
			],
			hideNote: true,
		} as ComponentConfig,
		// A value the list above does not offer, which is what a note holds
		// after its author edited the layout.
		body: '```sheet\nvalue: Chaotic neutral\n```',
	},
	/*
	 * Rich text, four ways, and the thing to look at is the **box** rather than
	 * the prose in it.
	 *
	 * The prior art is why: on the closest analogue a prose block with no vertical
	 * size has been open since 2022 — "it grows according to its content which does
	 * not allow to control its position in the sheet in a stable way" — beside
	 * three siblings for the same box rendering at zero height, squished, or
	 * absent. So the four here are chosen to make the box's independence from its
	 * text visible side by side:
	 *
	 * 1. **Backstory**, 8×3, holding far more than fits. It has to scroll inside
	 *    its own box, and the two one-row blocks under it must sit exactly where
	 *    the grid put them however far the backstory is scrolled.
	 * 2. **Appearance**, 4×3, holding two short lines. Identical box, a third of
	 *    the content: the two must be the same height, and the short one must not
	 *    have shrunk to its text.
	 * 3. **A creed**, 6×1, unlabelled — prose that reads as prose, and the
	 *    thinnest box the grid can give. Check it is one row of a card tall and
	 *    that the label's absence has not left the box floating.
	 * 4. **Session notes**, 6×1, labelled and empty. The placeholder is the whole
	 *    empty state: one click from typing, and no error anywhere.
	 *
	 * **The harness draws this prose through the plugin's own markdown pass**,
	 * over a stand-in for the app's renderer installed where that renderer sits
	 * (`harness/stand-in-markdown.ts`), so the backstory's list below draws as a
	 * list and its bold as bold, on the sheet and on the canvas alike. **The
	 * stand-in is not Obsidian's renderer**: it knows paragraphs, `- ` lists,
	 * emphasis and wikilinks and nothing else, so how a *rendered* heading,
	 * embed or callout sits inside the box is reviewed in Obsidian only. The
	 * fallback, with its hyphens showing, is what `renderer=none` draws, which is
	 * what a render the app rejected draws too.
	 */
	{
		config: {
			id: 'backstory',
			type: 'rich-text',
			label: 'Backstory',
			position: { col: 1, row: 20, width: 8, height: 3 },
		},
		body: [
			'',
			'Born in [[Neverwinter]] to a family of ore miners, and apprenticed young to [[Sildar Hallwinter|Sildar]], who taught the sword and very little else.',
			'',
			// The one target the harness refuses to resolve, in prose rather than in
			// a cell: an unresolved link mid-paragraph is a state worth looking at
			// on its own, since what has to read as faint here sits between two
			// words rather than alone in a column.
			//
			// **Second paragraph because a review found it was in the twelfth**, and
			// this body is deliberately longer than its box — so the one sample
			// written to show an unresolved link was scrolled out of every shot the
			// harness takes, and every link a reviewer could actually see resolved.
			// It sits between the two paragraphs with the most resolved links in
			// them, which is the comparison it exists for. Moved rather than
			// shortened: the body has to stay longer than the box, because the
			// scroll is another criterion judged from this same sample.
			'There is also the matter of the [[Torch of Revealing]], which nobody has written up and which two people have now died over. That is a problem for a later road.',
			'',
			'The debt to the [[Zhentarim]] is not settled and will not be settled by talking. Three of them know the face; one of them knows the name, and none of them has been seen south of the coast road in a year.',
			'',
			'- Owes a debt to the [[Zhentarim]]',
			'- Cannot swim, and will not say why',
			'- Carries a letter from [[Sildar Hallwinter|Sildar]], unopened',
			'',
			'Left the city the winter the docks burned, walked south along the coast road for eleven days, and has not written home since. Whatever is in the letter has kept until now and can keep a while longer.',
			'',
			'Wintered at [[Phandalin]] doing work nobody writes down, and came out of it with a name that is not the one on the letter. There is a woman there who would say where the money went, if she were asked in the right room and not the wrong one.',
			'',
			'What is left is the road, the debt, and the sword. In that order on a good day, and in the reverse order on most of them.',
			'',
			'The plan, such as it is: south to the coast, sell the sword if it comes to that, and be somewhere the [[Zhentarim]] have no reason to look before the thaw.',
			'',
		].join('\n'),
	},
	{
		config: {
			id: 'appearance',
			type: 'rich-text',
			label: 'Appearance',
			position: { col: 9, row: 20, width: 4, height: 3 },
		},
		// Two short lines beside a box of the same size holding fifteen: the pair
		// is the comparison, so this one is deliberately not filled.
		body: '\nTall, and stooped from it. A miner\u2019s hands.\n\nGrey at the temples, earlier than it should be.\n',
	},
	{
		config: {
			id: 'creed',
			type: 'rich-text',
			label: 'Creed',
			position: { col: 1, row: 23, width: 6, height: 1 },
			hideLabel: true,
		} as ComponentConfig,
		body: '\nHold the line. Pay the debt. Do not open the letter.\n',
	},
	{
		config: {
			id: 'session_notes',
			type: 'rich-text',
			label: 'Session notes',
			position: { col: 7, row: 23, width: 6, height: 1 },
		},
		// Empty in the *populated* view, which no other component here is: an
		// author's notes block is empty at the start of every session, so its
		// placeholder is a resting state rather than a state the empty view
		// reaches for.
		body: null,
	},
	{
		config: {
			id: 'below_the_prose',
			type: 'card',
			label: 'Below the prose',
			position: { col: 1, row: 24, width: 3, height: 1 },
			hideNote: true,
		} as ComponentConfig,
		// A known neighbour under the blocks, so "the content scrolls and nothing
		// on the sheet moves" is something a shot can actually show rather than a
		// claim about the CSS.
		body: '```sheet\nvalue: still here\n```',
	},
	/*
	 * Image, seven placements over four files, and most of them are about a
	 * *failure* — because every image failure in the prior art is silent. An empty
	 * div with the diagnosis in the console; a broken-image icon; a value reverting
	 * with "console is not outputing any warning nor error". So what these rows are
	 * for is checking that each of those states says something on the sheet:
	 *
	 * 1. **Portrait**, 2×3, a tall picture in a box of about its own shape. The
	 *    ordinary case, and the one that says whether the frame reads as a portrait
	 *    rather than as a card with a picture in it.
	 * 2. **The two sizing pairs**, which are what `object-fit: contain` is
	 *    reviewable through, since a still cannot resize anything. **Crest**, 4×3, a
	 *    wide picture in a wide box, against **Symbol**, 2×3, the *same file* in a
	 *    tall one. And **Portrait** above against **Portrait in a wide box**, 4×3,
	 *    the same tall file in a box wider than its ratio at every width these shots
	 *    are taken at. Both must be whole, centred and undistorted, with the slack
	 *    left as the frame's own surface. A disc in the sample is what makes a
	 *    stretch visible — it becomes an ellipse — and nothing else in the shape
	 *    would say so.
	 *
	 *    **The second pair was missing and a review found it**: the wide file was in
	 *    both shapes of box and the tall file was only ever in a tall one, so half of
	 *    "a tall picture in a wide box and a wide picture in a tall box" rested on
	 *    the difference between a 0.71 file and a 1.04 box — and vanished altogether
	 *    at `text=24`, where the taller rows make a 2×3 frame *taller* than it is
	 *    wide and Sildar all but fills it. The new frame is 4 columns by 3 rows for
	 *    that reason: it stays wider than 0.71 at 1400, at 1900, at `text=24`, and in
	 *    the one-column reflow at 380, where a full-width block is still about half
	 *    again as wide as three rows are tall.
	 * 3. **A 48px sigil**, 2×3, the small-file case: it has to scale *up* to its
	 *    placement, because the grid is the sizing control and a file's pixel count
	 *    is not (SPEC §8).
	 * 4. **Missing portrait**, 2×3, naming a file the vault does not hold. It must
	 *    name the file it cannot find, in the frame, under its own label. This is
	 *    the state the closest analogue rendered as `<div class="statblock-inline-
	 *    item group-container"></div>` with the explanation in the console.
	 * 5. **Not a picture**, 2×3, naming a file that resolves and that the browser
	 *    cannot draw. It must say so *after* trying, because the plugin holds no
	 *    list of formats — which is the one shape of the webp report that cannot be
	 *    written here.
	 *
	 * The empty state is the `Empty` view's, as everything else here is, and the two
	 * refusals over a body this component cannot use are `brokenSamples`'.
	 */
	{
		config: {
			id: 'portrait',
			type: 'image',
			label: 'Portrait',
			position: { col: 1, row: 25, width: 2, height: 3 },
		},
		body: '\n![[Sildar Hallwinter.png]]\n',
	},
	{
		config: {
			id: 'crest',
			type: 'image',
			label: 'Crest',
			position: { col: 3, row: 25, width: 4, height: 3 },
		},
		// A size hint the sheet ignores and the file keeps, which is SPEC §8's rule
		// on a value out of the character's note: markdown view goes on honouring
		// it and the placement decides the box here. If the crest is 200px wide on
		// screen, that rule has broken.
		body: '\n![[Crest.png|200x120]]\n',
	},
	{
		config: {
			id: 'symbol',
			type: 'image',
			label: 'Symbol',
			hideLabel: true,
			position: { col: 7, row: 25, width: 2, height: 3 },
		} as ComponentConfig,
		// The *same file* as the crest, in a box of the opposite shape. The two
		// together are the only way `object-fit: contain` is reviewable in a still.
		body: '\n![[Crest.png]]\n',
	},
	{
		config: {
			id: 'sigil',
			type: 'image',
			label: 'A 48px sigil',
			position: { col: 9, row: 25, width: 2, height: 3 },
		},
		// The small-file case, which nothing showed while the samples were sizeless
		// SVGs stretching to fill: it has to scale *up* to its placement, because
		// the grid is the sizing control and a file's pixel count is not (SPEC §8).
		body: '\n![[Tiny sigil.png]]\n',
	},
	{
		config: {
			id: 'missing_portrait',
			type: 'image',
			label: 'Missing portrait',
			position: { col: 1, row: 28, width: 2, height: 3 },
		},
		body: '\n![[Portrait of Sera.png]]\n',
	},
	{
		config: {
			id: 'not_a_picture',
			type: 'image',
			label: 'Not a picture',
			position: { col: 3, row: 28, width: 2, height: 3 },
		},
		body: '\n![[Notes.md]]\n',
	},
	{
		config: {
			id: 'wide_portrait',
			type: 'image',
			label: 'Portrait in a wide box',
			position: { col: 5, row: 28, width: 4, height: 3 },
		},
		// The *same file* as the portrait above, in a box wider than the file is:
		// 300×420 at a ratio of 0.71, in a frame that measures about 450×209 at
		// 1400px. It has to pillarbox — whole, centred, its disc a circle, with the
		// slack left and right as the frame's own surface — and it is the only
		// placement here that can show the tall-file-in-a-wide-box half of
		// `object-fit: contain`.
		//
		// On this row rather than beside the portrait because the row above is full
		// at ten of twelve columns, and this row's two frames are three rows tall
		// already, so nothing on the sheet moves to make room for it.
		body: '\n![[Sildar Hallwinter.png]]\n',
	},
	/*
	 * The **Conditions** palette entry, rendered (SPEC §4.2), and the fourth of the
	 * four prefills here for that reason — the other three are Currency, the
	 * Computed card beside it, and Features, below the flag row: the *rendering*
	 * of an entry is a thing a
	 * reviewer has to be able to look at, and this one nothing else on the sheet
	 * reaches.
	 *
	 * **Its config is the entry's own**, spread rather than retyped, so a key
	 * renamed on the entry renames it here. The *body* below cannot be: a note is
	 * markdown text and has to spell its own column headings, so that half is a
	 * copy and would need editing by hand — which is the ordinary state of every
	 * body in this file rather than something this sample introduces.
	 *
	 * What only this component shows is a modifier conditioned on a flag in its
	 * **own row**, both ways at once. The two effects are spelled identically, so
	 * the only difference between the rows is the `Active` cell: the first draws
	 * `zap` and the second `zap-off`, one above the other, which is the whole of
	 * why the entry pairs a toggle with a modifier column. Compare them with the
	 * `Cloak of Elvenkind` row in Magic items below, whose condition reads a flag
	 * in the same way — the mechanism is one mechanism, and this is what it looks
	 * like when the flag is what the list is *about*.
	 *
	 * **Typed on the row rather than named, and untyped rather than typed.** A
	 * named definition would have to be declared in `stub-app.ts`, whose ten
	 * definitions are each one state worth looking at; and every bonus type at
	 * `armour_class` there is already carrying a suppression the comments below
	 * describe. An untyped bonus contests with nothing, so this adds a line to the
	 * armour class breakdown and changes not one of them.
	 *
	 * Both are +2 to armour class in the system the rest of this sheet is written
	 * in, so the pair is a real one rather than two rows made equal to make a
	 * point; and neither name is one Magic items below already uses, so a
	 * breakdown line naming the component is naming two different rows.
	 *
	 * The third row is the ordinary case — a condition with nothing hanging off it
	 * — and it holds `x`, a hand-written spelling of yes that the sheet reads as
	 * set and never rewrites.
	 *
	 * **No trigger is bound to `Active`**, deliberately: the entry prefills no
	 * binding, and the author makes one after placing it. The **Acts on** row and
	 * a column reset actually running are already drawn by the Spell list tab
	 * above.
	 */
	{
		config: {
			id: 'conditions',
			type: 'table',
			label: 'Conditions',
			// Beside the pictures and directly above the two modifier tables, so the
			// glyphs can be read against theirs without scrolling. It takes the four
			// columns that row leaves free, so nothing already on the sheet moves.
			position: { col: 9, row: 28, width: 4, height: 3 },
			...entryConfig('table', 'Conditions'),
			// The one sample here with no `as ComponentConfig`, and the absence is
			// the point rather than an oversight: every other config writes keys
			// `ComponentConfig` does not declare — `entries`, `columns`, `derived`
			// — so the cast is what gets them past the excess-property check. This
			// one's arrive through a typed spread, so the literal already *is* a
			// `ComponentConfig` and the cast lints as unnecessary. Putting it back
			// means loosening `entryConfig`'s return type, which is the checking
			// the spread was added for.
		},
		body: [
			'| Condition | Active | Modifiers |',
			'| --- | --- | --- |',
			'| Shield of Faith | yes | armour_class += 2 when Active |',
			'| Haste | no | armour_class += 2 when Active |',
			'| Poisoned | x |  |',
		].join('\n'),
	},
	/*
	 * Modifier definitions (SPEC §5): one row enrolling in as many changes as it
	 * needs, each named in **one** cell that draws as **one** glyph.
	 *
	 * Ten rows, one per state worth looking at, counted against the body below
	 * rather than remembered:
	 *
	 * - **one row whose cell names two modifiers that both apply, to two
	 *   different values** — one glyph, two numbers moving. This is what one
	 *   modifier column per table is *for*;
	 * - **the mixed cell**, `Ring of Protection; armour_class += 2 as item when
	 *   Worn`: a name and an effect typed on the row, both item bonuses at armour
	 *   class, the typed `+2` winning and the named `+1` on the same row suppressed.
	 *   It is the row `&press=` opens the form on, and the row this wave exists for.
	 *   Its own name carries a `+2`, and `Bracers of Defence +1` is a *definition*
	 *   name carrying arithmetic that is deliberately not read as arithmetic;
	 * - **a typed override**, `armour_class = 16`, contesting with two named ones
	 *   and losing, so a push carrying no tier is on the sheet rather than in a
	 *   test;
	 * - **a typed effect naming a bonus type the layout does not declare**,
	 *   `abilities.STR += 1 as luck`: it applies and contests as its own kind, and
	 *   the form says `luck (not declared)`;
	 * - **a typed effect with no amount**, `armour_class +=`, which changes nothing,
	 *   refuses nothing and draws `zap-off` — the sixth `zap-off` reason;
	 * - **and that cell is spelled `A ;B`, by hand**, so the tolerant read is
	 *   visible in the sample rather than only in a test — the Cloak row below
	 *   carries the canonical `'; '` and the two read identically;
	 * - **one row naming two of which one applies**, which is the state the old
	 *   three glyph shapes could not describe: the glyph reads the *row*, so it is
	 *   `zap`, and the popup is where the second line says it changes nothing;
	 * - **an item bonus suppressed by a larger one of its type**, whose glyph is
	 *   `zap-off` and whose popup says which wording is true, and **a status bonus
	 *   at that same target** beside it, so two types adding over one name is on
	 *   the sheet rather than something a reader has to build;
	 * - a **wikilink** in the row name, which is what says a modifier cell reaches
	 *   Constraint 2 not at all: the table is markdown storage, the link is real,
	 *   and the breakdown names the row "as a reader sees it" rather than as the
	 *   file spells it (`rowLabel`);
	 * - an **override**, and a **lower override** beside it, so the breakdown
	 *   carries a "sets to" line, a suppressed one, and a total that reads as a
	 *   value;
	 * - a **conditional row switched off**, its `Worn` cell unticked, which is one
	 *   of the five `zap-off` reasons and the one that leaves no line in the
	 *   breakdown at all — the breakdown is the number's story and the row is the
	 *   item's;
	 * - **one cell naming the same modifier twice**, `Bracers of Defence +1;
	 *   Bracers of Defence +1`: two lines drawn for **one** enrolment, so the
	 *   second carries `Already applied above; removing either takes both` and both
	 *   lines' **Remove** reads `Remove all 2`. It is here because that pair is the
	 *   fix for the owner's only real defect in this feature — a **Remove** that
	 *   took one of the two byte ranges and left the row still applying the
	 *   modifier — and until now no sample spelled a name twice, so neither the
	 *   sentence nor the button had ever been rendered anywhere but a test;
	 * - a modifier aimed at a **table cell** rather than a card, the skills card's
	 *   published Perception row;
	 * - a cell naming a definition **the layout does not declare**, which is what
	 *   a hand-edited note arrives holding and what a renamed definition leaves
	 *   behind: rendered, not corrected;
	 * - and **a blank cell**, which now draws a faint `plus` rather than nothing,
	 *   because it is the entry point for adding a modifier.
	 *
	 * The `Worn` toggle is here rather than as a second modifier column, because
	 * the condition lives on the definition and the flag it reads is an ordinary
	 * cell — which is the whole of what the condition mechanism is.
	 */
	{
		config: {
			id: 'magic_items',
			type: 'table',
			label: 'Magic items',
			position: { col: 1, row: 31, width: 8, height: 2 },
			rowHeader: 'Item',
			openRows: true,
			columns: [
				// `hideHeading`, which is what a column drawing as one glyph is for:
				// the glyph names itself, and a word above it several times its width
				// sets the column's width against a control that needs none of it.
				// The key is plural because it is what the cell's accessible name
				// reads — "Modifiers: 2 applying".
				{ key: 'Modifiers', type: 'modifier', hideHeading: true },
				{ key: 'Worn', type: 'toggle' },
				{ key: 'Notes' },
			],
		} as ComponentConfig,
		body: [
			'| Item | Modifiers | Worn | Notes |',
			'| --- | --- | --- | --- |',
			'| Belt of Giant Strength | Belt of Giant Strength ;Bracers of Defence +1 | yes | two values from one glyph |',
			'| Gauntlets of Ogre Power | Gauntlets of Ogre Power | yes | the smaller item bonus |',
			"| Bull's Strength | Bull's Strength |  | a different type, so it adds |",
			'| [[Ring of Protection]] | Ring of Protection | yes |  |',
			'| Bracers of Warding +2 | Ring of Protection; armour_class += 2 as item when Worn | yes | a name and a typed effect in one cell |',
			'| Plate armour | Plate armour | yes | sets it, and the bonuses land on top |',
			'| Barkskin | armour_class = 16 | yes | a typed override, losing to a named one |',
			'| Mage armour | Mage armour |  | the lowest override |',
			'| Cloak of Elvenkind | Cloak of Elvenkind; Cloak of Displacement | yes | two named, one applying |',
			'| Warded bracers | Bracers of Defence +1; Bracers of Defence +1 | yes | one name, twice: two lines, one enrolment |',
			'| Lucky charm | abilities.STR += 1 as luck | yes | a bonus type the layout does not declare |',
			'| Girdle of Giant Strength | stat_roster.STR += 2 as item | yes | pushes at a roster\'s stat, not a card\'s |',
			'| Unfinished ward | armour_class += | yes | typed, with no amount yet |',
			'| Eyes of the Eagle | Eyes of the Eagle |  | a table cell, not a card |',
			// The row that exists so a *multi-change* modifier can be photographed
			// in the form, on `Warded bracers`' own precedent — a row added purely
			// so one panel state has a picture. **Worn is off deliberately**:
			// `Blessing of the Bear` carries `when: 'Worn'`, so this row applies
			// nothing and moves no number on the sheet, while its panel still draws
			// the two-line part, each change's own second line, the fields-block
			// sentence and the `(2 values)` the Modifier picker hangs on the name.
			'| Bear charm | Blessing of the Bear |  | one modifier, two values |',
			'| Ring of Nonexistence | Ring of Nonexistence |  | no such modifier |',
			'| Chalk |  |  | nothing on this row yet |',
		].join('\n'),
	},
	/*
	 * A *second* modifier table, and it is here for one reason: a breakdown
	 * drawing on two components is the only state in which a contributor line
	 * carries the component's label, so without this the qualified form could not
	 * be looked at.
	 *
	 * Its row enrols in the same definition as one in Magic items, on purpose.
	 * That is the failure the row label alone cannot carry — two lines a reader
	 * cannot tell apart — so the armour class breakdown reads
	 * `Worn items · Ring of Protection` beside `Magic items · Ring of Protection`,
	 * while the STR card one table over reads `Belt of Giant Strength` with no
	 * prefix at all. Both forms on one sheet is the comparison the rule is worth
	 * judging on. It is also the *tie* that puts the second suppression wording
	 * there, and the one row on the sheet whose glyph says it is applying while
	 * the breakdown attributes the number to the other half of the pair.
	 */
	{
		config: {
			id: 'worn_items',
			type: 'table',
			label: 'Worn items',
			position: { col: 9, row: 31, width: 4, height: 2 },
			rowHeader: 'Worn',
			openRows: true,
			columns: [{ key: 'Modifiers', type: 'modifier', hideHeading: true }],
		} as ComponentConfig,
		body: [
			'| Worn | Modifiers |',
			'| --- | --- |',
			'| Ring of Protection | Ring of Protection |',
			// The pushes every run below is drawn against. Here rather than in
			// Magic items so the ten states that table is counted against stay
			// exactly ten, and untyped because what is being looked at is the
			// segments rather than the bonus-type contest one table over. Two
			// rows rather than five, each naming several targets, because one
			// item lengthening three runs is also the shape a reader meets.
			// The pools' ceilings ride on the same two rows, for the same reason:
			// one item raising a run and a maximum is the shape a reader meets
			// (`docs/features/pool-ceiling-modifier-door.md`). `rolled_health.max`
			// is the push that moves nothing — a typed ceiling has no formula to
			// read its slot — and the row's own line says so.
			'| Talisman of Endurance | endurance.count += 2; endurance_low.count += 2; all_granted.count += 2; stamina.max += 3; grit.count += 2; carried += 3; halved.count += 2; reservoir.max += 3 |',
			'| Shackles | vigour.count += -2; cursed_run.count += -5; unmade.count += -1; overfull_shackled.count += -2; ward.max += -2; rolled_health.max += -4 |',
		].join('\n'),
	},
	/*
	 * **A modifier that lengthens a run, and one that shortens it**
	 * (`docs/features/modifier-granted-track-segments.md`). Directly under the
	 * table pushing at them, because what has to be read is the granted tail
	 * against the row that granted it.
	 *
	 * **Five cards, and the split is forced rather than chosen.** The second
	 * channel has to hold across four states — base filled, base empty, granted
	 * filled, granted empty — and **no single run can show all four**: a run
	 * fills contiguously from the near end, so the moment any granted segment is
	 * filled every base segment is too. The two comparisons that matter are
	 * therefore on two cards, each with its pair side by side and one segment
	 * apart.
	 *
	 * - **Endurance** is four granted two at five marks: base filled beside
	 *   granted *filled* beside granted empty. The filled-granted segment is the
	 *   one the channel was rebuilt for — a dashed border's gaps show the card
	 *   rather than the fill, so this is where a bitten-out edge would appear.
	 * - **Endurance (low)** is the same run standing at two: base filled, base
	 *   *empty*, granted empty. That is the harder pair, since an empty granted
	 *   segment differs from an empty base one by the dash alone.
	 * - **Vigour** is the other direction on a `harm` run, and it draws **six**
	 *   slots rather than four: the two the shackles took are still there, with a
	 *   slash through them. That is the owner's rule — a slot a feature takes
	 *   should look blocked rather than disappear — and it is the third state this
	 *   row has to separate, against a plain square and a granted ring. The grade
	 *   runs to the *fourth* slot rather than the sixth, because a blocked one
	 *   never fills.
	 * - **Fettle** is `count: "mod.self"` — every segment granted, which the
	 *   feature names and which nothing else here draws. Its own risk is the
	 *   join: a leading margin inside a centred row would push the whole run off
	 *   centre, so the first segment of a run is exempt from it and this is the
	 *   card that shows the exemption working.
	 * - **Cursed vigour** is the whole run taken: `2 + mod.self` with a −5, so both
	 *   its slots are shut. It used to draw `?`, and the change is what returns
	 *   `?` to meaning what `SPEC` §5 reserves it for — a count that did not
	 *   *resolve*, where this one resolved perfectly well to nothing. Its note
	 *   holds one mark, so its first slot draws **over** — shut and still holding
	 *   the mark, the slash on a filled box — and its second blocked and empty;
	 *   `aria-valuemax` is 1, and the one press it answers steps that mark down
	 *   (`docs/features/track-stored-value-past-shortened-run.md`). The block of
	 *   **Overfull** cards at the foot of the sheet is the rest of that feature.
	 * - **Unmade** is where `?` still lives, and it is here because the card above
	 *   took its old job: `count: "mod.self"` with a penalty has no unmodified run
	 *   to hold open either, so there are no slots to block and nothing to draw.
	 *   The sentence it carries — what the count worked out to, and the breakdown
	 *   behind it — is a `title` no still can hold, so what this shows is the glyph
	 *   and that the card is not taken down by it.
	 */
	{
		config: {
			id: 'endurance',
			type: 'track',
			label: 'Endurance',
			position: { col: 1, row: 33, width: 4, height: 1 },
			count: '4 + mod.self',
		} as ComponentConfig,
		body: '```sheet\nvalue: 5\n```',
	},
	{
		config: {
			id: 'endurance_low',
			type: 'track',
			label: 'Endurance (low)',
			position: { col: 5, row: 33, width: 4, height: 1 },
			count: '4 + mod.self',
		} as ComponentConfig,
		body: '```sheet\nvalue: 2\n```',
	},
	{
		config: {
			id: 'vigour',
			type: 'track',
			label: 'Vigour',
			position: { col: 9, row: 33, width: 4, height: 1 },
			count: '6 + mod.self',
			sense: 'harm',
		} as ComponentConfig,
		body: '```sheet\nvalue: 3\n```',
	},
	{
		config: {
			id: 'all_granted',
			type: 'track',
			label: 'Fettle',
			position: { col: 1, row: 34, width: 4, height: 1 },
			count: 'mod.self',
		} as ComponentConfig,
		body: '```sheet\nvalue: 1\n```',
	},
	{
		config: {
			id: 'cursed_run',
			type: 'track',
			label: 'Cursed vigour',
			position: { col: 5, row: 34, width: 4, height: 1 },
			count: '2 + mod.self',
			sense: 'harm',
		} as ComponentConfig,
		body: '```sheet\nvalue: 1\n```',
	},
	{
		config: {
			id: 'unmade',
			type: 'track',
			label: 'Unmade',
			position: { col: 9, row: 34, width: 4, height: 1 },
			count: 'mod.self',
		} as ComponentConfig,
		body: '```sheet\nvalue: 1\n```',
	},
	/*
	 * Two record sets, directly under the two modifier tables — which is the
	 * pairing the model question is worth judging by looking at. A Table and a
	 * Record set holding the same kind of list have to be visibly different
	 * things at a glance, or the catalog has grown an entry nobody can choose.
	 *
	 * **Traits is the wide one and it is deliberately over-full**: six records
	 * in a three-row placement, so the box has to hold its height and the list
	 * has to scroll inside it. That is the load-bearing claim the disclosure
	 * rests on — SPEC §8 forbids a component ceasing to fill its placement, and
	 * `docs/UI.md` §9 forbids a box sized by its content — and neither is
	 * reachable here however much is open.
	 *
	 * Its records cover what a reviewer has to be able to see side by side: a
	 * body far longer than the box, a record with none at all, a name that is a
	 * resolved wikilink and one that is not, a uses counter at its ceiling and
	 * one below it, a typed modifier that applies and one that does not, and an
	 * empty modifier field. The typed effects reach the armour class card above,
	 * so the ` when ` clause is a number moving rather than a claim.
	 *
	 * **And every state a reader-set ceiling has**, since `Uses` is this
	 * component's `maxSource: 'record'` subject: a ceiling above the value, one
	 * the value has passed, one written with no spaces around the slash, one at
	 * its ceiling, and a record with none at all showing the `—` placeholder —
	 * and a ceiling that is a formula, beside typed ones, and one that will not
	 * work out (`docs/features/record-ceiling-formula.md`).
	 */
	{
		config: {
			// Not "Features": the Table above already carries that id and that
			// label, and a label keys a note section. Keeping both on one sheet is
			// the point — a Table of features beside a Record set of traits is the
			// model question's own claim, put where a reviewer can look at it.
			id: 'traits',
			type: 'record-set',
			label: 'Traits',
			position: { col: 1, row: 35, width: 7, height: 3 },
			recordName: 'Feature',
			// The wide case: seven columns and five fields of every kind, so the
			// strip is over a per-record ceiling, a toggle, a named level, a computed
			// value and a modifier. `spells` beside it stays off, as the control.
			fieldHeadings: true,
			/*
			 * **All five offered field types on one subject**, because a design
			 * review found `level` and `computed` drawn on no shot at all: the axis
			 * had to rule on the ring's touch route from the `toggle`'s behaviour,
			 * and the `level` field is the one that instantiates a `<select>` beside
			 * the ring — the arrangement `docs/UI.md` §9 records Table being
			 * corrected away from — so it is the field most worth photographing.
			 * `Rank` is a *named* level with a mark of its own, which is the branch
			 * that earns a tooltip carrying the level's word; `Left` is computed from
			 * the record's own scope.
			 */
			fields: [
				/*
				 * **The ceiling is each record's here and the layout's on `spells`
				 * below**, which is the comparison a design review needs and which no
				 * second subject could give as cheaply: a reader-set ceiling and a
				 * declared one on one sheet at one width. It also holds the field
				 * count constant, so `docs/UI.md` §12's field-wrap measurement stays
				 * comparable to the one already recorded.
				 */
				{ key: 'Uses', type: 'number', maxSource: 'record' },
				{ key: 'Attuned', type: 'toggle' },
				{
					key: 'Rank',
					type: 'level',
					levels: ['Untrained', 'Trained:', 'Expert:★'],
				},
				{ key: 'Left', type: 'computed', formula: '3 - Uses' },
				// `hideHeading` and `secondary` are the two settings the shared
				// columns field offers and this component ignores; neither is set
				// here, because a record's fields draw their own names.
				{ key: 'Modifiers', type: 'modifier' },
				/*
				 * **Two fields inside the opened record**
				 * (`docs/features/record-set-body-fields.md`): a reference value
				 * read once and changed rarely, which is what the placement is for.
				 * A select and a number, so the block holds both a menu and a field
				 * beside its own name. Declared last, so the strip above still names
				 * the same five fields over the same tracks — the body fields add no
				 * column. Ring of Protection (open) holds both, Torch of Revealing
				 * (open) neither, and Second Wind (closed) a Recharge nothing on its
				 * summary line mentions.
				 */
				{
					key: 'Recharge',
					type: 'level',
					input: 'select',
					levels: ['None', 'Short rest', 'Long rest'],
					placement: 'body',
				},
				{ key: 'DC', name: 'Save DC', type: 'number', placement: 'body' },
			],
		} as ComponentConfig,
		body: [
			'',
			'Anything above the first record is a preamble, and it is kept untouched.',
			'',
			'### Second Wind',
			'```sheet',
			'Uses: 1 / 3',
			'Attuned: no',
			'Rank: 1',
			'Recharge: 1',
			'```',
			'Once per short rest, you can use a bonus action to regain hit points equal to 1d10 + your fighter level. This one is deliberately the longest body on the sheet, so it is longer than the box that holds it and has to scroll inside the list rather than growing it. A second paragraph follows, because the space between two of them is part of what an open record has to get right.',
			'',
			'Once you use this feature, you must finish a short or long rest before you can use it again.',
			'',
			'### [[Ring of Protection]]',
			'```sheet',
			// **A ceiling that is a formula** (`docs/features/record-ceiling-formula.md`):
			// `abilities.CON` is 1 on this sheet, so the slot reads `0 / 1` exactly
			// as a typed 1 would, between two records whose ceilings are typed.
			'Uses: 0 / abilities.CON',
			'Attuned: yes',
			'Rank: 2',
			// Untyped on purpose. `as item` would contest with the Magic items
			// table's own item bonuses and lose to the larger of them, which is a
			// true state and the wrong one to sample here: what this record is for
			// is the glyph that says a record *is* changing something.
			'Modifiers: armour_class += 1 when Attuned',
			'Recharge: 2',
			'DC: 15',
			'```',
			'A resolved wikilink as a name, and a typed effect that is applying: the armour class card above moves by one while Attuned is set.',
			'',
			'### [[Torch of Revealing]]',
			'```sheet',
			// **No ceiling at all**, which is the ordinary state rather than an
			// error: most records on a features list are not counters. It is on the
			// third record on purpose, because the box shows three at a time and
			// the `—` placeholder has to be photographed *beside* two records that
			// have one.
			'Uses: 3',
			'Attuned: no',
			'Rank: 0',
			'Modifiers: armour_class += 2 as item when Attuned',
			'```',
			'A name pointing at a note the vault does not hold, so the link is faint, a modifier whose condition is false, so the glyph reads as changing nothing, and no ceiling of its own, so the slot shows a placeholder waiting to be filled.',
			'',
			'### Action Surge',
			'```sheet',
			// The reader's own spelling of the slash, kept verbatim through every
			// edit to the value beside it.
			'Uses: 1/2',
			'Attuned: no',
			'```',
			'',
			'### Lucky',
			'```sheet',
			// A value above the ceiling it is read against, drawn as it is stored:
			// there is no warning treatment, and `5 / 3` is what says it.
			'Uses: 5 / 3',
			'Attuned: yes',
			'Retired: 4',
			'```',
			'A record carrying an entry under a key the layout no longer declares. It is kept in the note untouched and nothing on the sheet reports it, which is SPEC §10 working.',
			'',
			'### Fey Ancestry',
			'```sheet',
			'Uses: 3 / 3',
			'```',
			'A record with no modifier field filled in, which is the ordinary state on a list like this, and a counter sitting at its own ceiling.',
			'',
			'### Dragon’s Breath',
			'```sheet',
			// A formula naming nothing the sheet publishes: `?` in the slot and the
			// line under the record. Last, so every record above keeps its place.
			'Uses: 2 / prfo',
			'```',
			'A ceiling that cannot be worked out, which says so on its own record and nowhere else.',
			'',
			// **A name wider than the name's track at every width**
			// (`docs/features/record-summary-fields-first.md`): 24 W's are about
			// 312px against a 169px cap, and `W` is the widest letter the estimate
			// undercounts. On a fields-first line the name is the track that gives,
			// so this is the record that shows it clipping with an ellipsis and
			// revealing on hover, never overlapping its fields. Last, so every record
			// above keeps its place.
			'### WWWWWWWWWWWWWWWWWWWWWWWW',
			'```sheet',
			'Uses: 1 / 1',
			'```',
			'A name of 24 W’s, so a reviewer can see the name clip beside fields that keep their full width.',
			'',
		].join('\n'),
	},
	/*
	 * The narrow one, and the palette entry's own shape: a spell's level and
	 * whether it is prepared, with the description under it. Five records in a
	 * three-row box, closed, so a shot holds both dispositions at once — this
	 * list as a reader first meets it, and Features with two of its records open.
	 */
	{
		config: {
			// `spellbook` further up is a different demonstration — the composite
			// pattern, with its own `known_spells` record set beside a slots
			// track — and a label keys a note section, so this one's has to
			// differ from both that record set's label and its own.
			id: 'spells',
			type: 'record-set',
			label: 'Spells',
			position: { col: 8, row: 35, width: 5, height: 3 },
			recordName: 'Spell',
			fields: [
				{ key: 'Level', type: 'number', max: 9 },
				{ key: 'Prepared', type: 'toggle' },
				/*
				 * **A level drawn as a `<select>` rather than a ring**, which is the
				 * one control kind of this component's five that nothing drew — and
				 * the kind worth a picture, because it is a native menu beside a ring
				 * in one line and `docs/UI.md` §9 records Table being corrected away
				 * from a *stacked* select. This one is the alternative rather than the
				 * overlay: the component returns before it builds the ring, so there
				 * is exactly one control and nothing is transparent.
				 */
				{
					key: 'School',
					type: 'level',
					input: 'select',
					levels: ['None', 'Evocation', 'Abjuration'],
				},
			],
		} as ComponentConfig,
		body: [
			'',
			'### Fireball',
			'```sheet',
			'Level: 3',
			'Prepared: yes',
			'School: 1',
			'```',
			'A bright streak flashes to a point you choose, then blossoms with a low roar into an explosion of flame.',
			'',
			'### Shield',
			'```sheet',
			'Level: 1',
			'Prepared: yes',
			'School: 2',
			'```',
			'An invisible barrier of magical force appears and protects you.',
			'',
			'### Mage Armour',
			'```sheet',
			'Level: 1',
			'Prepared: no',
			'```',
			'A protective magical force surrounds a willing creature you touch.',
			'',
			'### Counterspell',
			'```sheet',
			'Level: 3',
			'Prepared: no',
			'```',
			'You attempt to interrupt a creature in the process of casting a spell.',
			'',
			'### Prestidigitation',
			'```sheet',
			'Level: 0',
			'Prepared: yes',
			'```',
			'A minor magical trick that novice spellcasters use for practice.',
			'',
		].join('\n'),
	},
	/*
	 * **The empty state, on the populated view.** Both lists above hold records,
	 * so look criterion 5 — "a label, and one add control, reading as a list
	 * waiting rather than as a broken component" — had nothing to look at here:
	 * `state=empty` empties *every* component, which is a different picture and
	 * not the one that criterion is about. A new character's spell list is empty
	 * beside a filled feature list, which is the pairing worth a shot.
	 */
	{
		config: {
			id: 'rituals',
			type: 'record-set',
			label: 'Rituals',
			position: { col: 1, row: 38, width: 4, height: 1 },
			recordName: 'Ritual',
			fields: [{ key: 'Level', type: 'number', max: 9 }],
		} as ComponentConfig,
		body: null,
	},
	/*
	 * **A Pool's ceiling a modifier moved** (`docs/features/pool-ceiling-modifier-door.md`),
	 * pushed at from the Worn items table above, on the row the record sets
	 * left free, the nearest free row to that table, so no placement above moves.
	 *
	 * - **Stamina reserve** is raised by the talisman: the numeral after the slash takes
	 *   the dotted rule and the card its corner door.
	 * - **Ward** is lowered by the shackles, because the mark says *moved* in
	 *   either direction — dotted, not a Track's dashed "granted".
	 * - **Rolled HP** is a typed ceiling the shackles also push at, and draws
	 *   neither: no formula reads its slot, so the number the character typed is
	 *   the ceiling, and a mark on it would claim otherwise. It sits in the free
	 *   three columns beside the six-field Passport rather than in this row,
	 *   because two columns is all this row has left and a two-column pool clips
	 *   its own reading at a 520px container, which is a pool's width limit and
	 *   not this feature's to photograph.
	 */
	{
		config: {
			id: 'stamina',
			type: 'pool',
			// Two words, so at a 520px container — a 115px card, under the 200px
			// the label's reserve gives way at — it wraps under the door rather
			// than running beneath it, which a one-word label could not show.
			label: 'Stamina reserve',
			position: { col: 5, row: 38, width: 3, height: 1 },
			max: '12 + mod.self',
		} as ComponentConfig,
		body: '```sheet\ncurrent: 9\n```',
	},
	{
		config: {
			id: 'ward',
			type: 'pool',
			label: 'Ward',
			position: { col: 8, row: 38, width: 3, height: 1 },
			max: '8 + mod.self',
		} as ComponentConfig,
		body: '```sheet\ncurrent: 5\n```',
	},
	/*
	 * **A run whose formula transforms its push**
	 * (`docs/features/breakdown-measured-effect.md`). `floor((3 + mod.self) / 2)`
	 * with the talisman's `+2` draws two segments where it would draw one, so one
	 * is granted, and the door's total reads `Total +2, run +1`: the push, then
	 * what it did to the run on screen. The two columns this row had left after
	 * the pools, the nearest free placement to the granted runs above, so no
	 * placement moves; a two-segment run fits two columns where a pool's reading
	 * does not.
	 */
	{
		config: {
			id: 'halved',
			type: 'track',
			label: 'Halved',
			position: { col: 11, row: 38, width: 2, height: 1 },
			count: 'floor((3 + mod.self) / 2)',
		} as ComponentConfig,
		body: '```sheet\nvalue: 1\n```',
	},
	{
		config: {
			id: 'rolled_health',
			type: 'pool',
			label: 'Rolled HP',
			position: { col: 10, row: 48, width: 3, height: 1 },
			maxSource: 'character',
		} as ComponentConfig,
		body: '```sheet\ncurrent: 14\nmax: 22\n```',
	},
	/*
	 * **Three digits over a three-digit ceiling a modifier moved**
	 * (`docs/features/pool-headline-narrow-fit.md`). Every other calculated
	 * ceiling here is one or two digits and every current under a hundred, so
	 * the widest reading a Pool can draw was on no sample: `100 / 120`, with the
	 * talisman's `+3` putting the dotted rule under the `120`. Three columns, so
	 * at a 520px container it is the narrow card where that reading has to wrap
	 * its ceiling at `text=24`. Under Rolled HP, in the row the six-field
	 * Passport beside it already spans, so no placement above or below moves.
	 */
	{
		config: {
			id: 'reservoir',
			type: 'pool',
			label: 'Reservoir',
			position: { col: 10, row: 49, width: 3, height: 1 },
			max: '117 + mod.self',
		} as ComponentConfig,
		body: '```sheet\ncurrent: 100\n```',
	},
	/*
	 * **Fields shown only for some values of another**
	 * (`docs/features/conditional-field-visibility.md`), in three copies of one
	 * body: headed, so a field after a hidden one has to stay under its heading;
	 * unheaded, so a hidden field has to leave no gap; and broken, so the fail-open
	 * line and the self-naming refusal are on screen. Placed at the foot of the
	 * sheet, the first rows nothing else holds, so every placement above keeps
	 * the row it had — `traits` above is the no-conditions control and must not
	 * move by a pixel.
	 *
	 * `Recharges` is the board card's level: `Uses` shows for a short or long
	 * rest, `Active` for always-on, and `Save DC` inside the opened record for
	 * anything but none. Aura of Protection holds a stale `Uses` and Rage an
	 * `Active` stored while hidden, which is the whole of Part 2: nothing is
	 * cleared. Second Wind and Aura are open; Darkvision is closed, and a shot
	 * opens it to show that a body whose every field is hidden has no block.
	 */
	...((): Sample[] => {
		const fields = (broken: boolean) => [
			{
				key: 'Recharges',
				type: 'level',
				input: 'select',
				levels: ['None', 'Short rest', 'Long rest', 'Always-on'],
			},
			{
				key: 'Uses',
				type: 'number',
				maxSource: 'record',
				// The rename trap: a key renamed in the editor, every note migrated,
				// and the condition still reading the old one.
				visibleWhen: broken ? 'Recharge == 1' : 'Recharges == 1 || Recharges == 2',
			},
			{
				key: 'Active',
				type: 'toggle',
				// Self-naming, so refused: shown on every record, and no line.
				visibleWhen: broken ? 'Active || Recharges == 3' : 'Recharges == 3',
			},
			{
				key: 'DC',
				name: 'Save DC',
				type: 'number',
				placement: 'body',
				visibleWhen: 'Recharges != 0',
			},
			{ key: 'Modifiers', type: 'modifier' },
		];
		const body = [
			'',
			'### Second Wind',
			'```sheet',
			'Recharges: 1',
			'Uses: 1 / 1',
			'DC: 13',
			'```',
			'Once per short rest, regain hit points equal to 1d10 + your fighter level.',
			'',
			'### Aura of Protection',
			'```sheet',
			'Recharges: 3',
			'Active: yes',
			// Stale: kept from when this was a rest feature, and still counted.
			'Uses: 2 / 2',
			'DC: 15',
			'```',
			'Allies within ten feet add your Charisma modifier to their saving throws.',
			'',
			'### Darkvision',
			'```sheet',
			'Recharges: 0',
			'```',
			'You see in dim light within sixty feet as if it were bright light.',
			'',
			'### Rage',
			'```sheet',
			'Recharges: 2',
			'Uses: 0 / 3',
			// Stored while hidden, and still there when Rage becomes always-on.
			'Active: yes',
			'```',
			'Advantage on Strength checks, and bonus damage while it lasts.',
			'',
		].join('\n');
		return [
			{
				config: {
					id: 'recharging',
					type: 'record-set',
					label: 'Recharging features',
					position: { col: 1, row: 80, width: 7, height: 3 },
					recordName: 'Feature',
					fieldHeadings: true,
					fields: fields(false),
				} as ComponentConfig,
				body,
			},
			{
				config: {
					id: 'recharging_plain',
					type: 'record-set',
					label: 'Recharging features, unheaded',
					position: { col: 8, row: 80, width: 4, height: 3 },
					recordName: 'Feature',
					fields: fields(false),
					// A binding naming no field, which is **Every field**: the one
					// sample of what every Record set binding meant before one could
					// name a field (`docs/features/record-set-reset-field-targeting.md`).
					// `empty`, because this list's DC declares no maximum for `full`.
					reset: [{ trigger: 'Long rest', action: 'empty' }],
				} as ComponentConfig,
				body,
			},
			{
				config: {
					id: 'recharging_broken',
					type: 'record-set',
					label: 'Recharging features, broken',
					position: { col: 1, row: 83, width: 7, height: 3 },
					recordName: 'Feature',
					fieldHeadings: true,
					fields: fields(true),
				} as ComponentConfig,
				body,
			},
		];
	})(),
	/*
	 * **A reset that reaches only some records**
	 * (`docs/features/record-set-reset-scope.md`), in the first free rows after
	 * the conditioned lists so every placement above keeps its row. Short rest
	 * gives one `Uses` back to the features whose `Recharges` is 1 or 4, Long rest
	 * refills those at 1, 2 or 4, and `confirm=` opens the confirmation that counts
	 * them: `Uses 3 of 6` and `Uses 4 of 6`. Both bindings name the field they
	 * write (`docs/features/record-set-reset-field-targeting.md`).
	 *
	 * **`Save DC` is here on purpose, and it is what the write now leaves alone.**
	 * A binding naming no field writes every `number` field of each record it
	 * reaches, so a scoped `full` would set a reached record's DC to 20; naming
	 * `Uses` is what keeps it. A sample holding one number field could not show
	 * the difference.
	 *
	 * **Short rest is one binding, `Uses + 1` worked out on each record**, because
	 * Second Wind and Action Surge each hold one use, so one back is a refill held
	 * to the ceiling, and Channel Divinity gets exactly one of its two back. A
	 * short-rest feature holding more than one use would need the mixed rest on
	 * one field, which is deferred: two bindings on one trigger naming one field
	 * are refused whatever their conditions say.
	 *
	 * Under `state=broken` the Short rest condition reads `Recharge`, which is the
	 * rename trap. The pool beside it carries a hand-written `where` it cannot
	 * check, which is the Part 4 refusal in the confirmation and in the editor.
	 */
	{
		config: {
			id: 'rest_features',
			type: 'record-set',
			label: 'Rest features',
			position: { col: 1, row: 86, width: 7, height: 3 },
			recordName: 'Feature',
			fieldHeadings: true,
			fields: [
				{
					key: 'Recharges',
					type: 'level',
					input: 'select',
					// The fifth is appended, so no stored position moves.
					levels: [
						'None',
						'Short rest',
						'Long rest',
						'Always-on',
						'One back',
					],
				},
				{ key: 'Uses', type: 'number', maxSource: 'record' },
				{
					key: 'DC',
					name: 'Save DC',
					type: 'number',
					max: 20,
					placement: 'body',
				},
			],
			reset: [
				{
					trigger: 'Short rest',
					column: 'Uses',
					action: 'formula',
					to: 'Uses + 1',
					where: 'Recharges == 1 || Recharges == 4',
				},
				{
					trigger: 'Long rest',
					column: 'Uses',
					action: 'full',
					where: 'Recharges == 1 || Recharges == 2 || Recharges == 4',
				},
			],
		} as ComponentConfig,
		body: [
			'',
			'### Second Wind',
			'```sheet',
			'Recharges: 1',
			'Uses: 0 / 1',
			'DC: 13',
			'```',
			'Regain hit points equal to 1d10 + your fighter level.',
			'',
			'### Action Surge',
			'```sheet',
			'Recharges: 1',
			'Uses: 0 / 1',
			'```',
			'Take one additional action on your turn.',
			'',
			'### Rage',
			'```sheet',
			'Recharges: 2',
			'Uses: 1 / 3',
			'DC: 15',
			'```',
			'Advantage on Strength checks, and bonus damage while it lasts.',
			'',
			'### Darkvision',
			'```sheet',
			'Recharges: 0',
			'```',
			'You see in dim light within sixty feet as if it were bright light.',
			'',
			'### Aura of Protection',
			'```sheet',
			'Recharges: 3',
			'DC: 15',
			'```',
			'Allies within ten feet add your Charisma modifier to their saving throws.',
			'',
			'### Channel Divinity',
			'```sheet',
			'Recharges: 4',
			'Uses: 0 / 2',
			'DC: 14',
			'```',
			'Channel divine energy to turn the undead or fuel a sacred effect.',
			'',
		].join('\n'),
	},
	{
		config: {
			id: 'rest_pool',
			type: 'pool',
			label: 'Focus points',
			position: { col: 8, row: 86, width: 4, height: 1 },
			max: '4',
			// Hand-written: a Pool resets as a whole and cannot check this, so the
			// trigger leaves it alone and says why.
			reset: [{ trigger: 'Short rest', action: 'full', where: 'Recharges == 1' }],
		} as ComponentConfig,
		body: '```sheet\ncurrent: 1\n```',
	},
	/* Beside the set rather than inside it, so a tab press has something to not
	   move. Row 14 rather than 12: the Spellbook group above grew to hold its
	   composite pattern and now spans rows 10-13 in this column, so this
	   moved to the tab set's last row instead — still outside its col1-8
	   footprint, which is the only thing its position has to be true. */
	{
		config: {
			id: 'tab_witness',
			type: 'card',
			label: 'Ki from a hidden tab',
			derived: 'tab_ki',
			hideValue: true,
			hideNote: true,
			position: { col: 9, row: 14, width: 4, height: 1 },
		} as ComponentConfig,
		body: null,
	},
	/*
	 * The full six-up `docs/SPEC.md` §4.3 names beside the spellbook: an outer
	 * Group of six inner Groups, each an inner Group holding one Card beside one
	 * Table of declared rows — the exact shape "Proficiencies" above already
	 * called itself "in miniature" of, and the worked example §2's own Group
	 * entry gives: "six ability cards each beside their own skills table."
	 *
	 * Six abilities rather than two disciplines, so this is the arrangement at
	 * the count the resolved bullet actually names, and "beside" rather than
	 * "above" is the thing "Proficiencies" did not show — its own children
	 * stack a card over a table, this pairs them left and right. Each inner
	 * group's Card reads its ability's modifier from the `abilities` card set
	 * two containers up — `abilities.STR` is already what that entry shows, so
	 * nothing here stores a second copy of a score, the same move
	 * `l1_slots_left` makes on a bare published name above. Each Table declares
	 * the checks that ability actually governs in 5e, at whatever count is true
	 * rather than padded to match: Strength and Constitution have one each, the
	 * rest two — and none of the six repeats a skill the flat Skills table
	 * above already names, so the two views never disagree about one cell.
	 */
	{
		config: {
			id: 'ability_checks',
			type: 'group',
			label: 'Ability checks',
			position: { col: 1, row: 39, width: 12, height: 6 },
			children: [
				{
					id: 'str_group',
					type: 'group',
					label: 'Strength',
					position: { col: 1, row: 1, width: 6, height: 2 },
					children: [
						{
							id: 'str_modifier',
							type: 'card',
							label: 'Strength modifier',
							position: { col: 1, row: 1, width: 2, height: 2 },
							derived: 'abilities.STR',
							signed: true,
							hideValue: true,
							hideNote: true,
						},
						{
							id: 'str_checks',
							type: 'table',
							label: 'Strength checks',
							position: { col: 3, row: 1, width: 4, height: 2 },
							rowHeader: 'Check',
							columns: [
								{
									key: 'Training',
									hideHeading: true,
									type: 'level',
									levels: ['Untrained', 'Proficient:P'],
								},
							],
							rows: [{ label: 'Athletics' }],
						},
					],
				},
				{
					id: 'dex_group',
					type: 'group',
					label: 'Dexterity',
					position: { col: 7, row: 1, width: 6, height: 2 },
					children: [
						{
							id: 'dex_modifier',
							type: 'card',
							label: 'Dexterity modifier',
							position: { col: 1, row: 1, width: 2, height: 2 },
							derived: 'abilities.DEX',
							signed: true,
							hideValue: true,
							hideNote: true,
						},
						{
							id: 'dex_checks',
							type: 'table',
							label: 'Dexterity checks',
							position: { col: 3, row: 1, width: 4, height: 2 },
							rowHeader: 'Check',
							columns: [
								{
									key: 'Training',
									hideHeading: true,
									type: 'level',
									levels: ['Untrained', 'Proficient:P'],
								},
							],
							rows: [{ label: 'Stealth' }, { label: 'Sleight of Hand' }],
						},
					],
				},
				{
					id: 'con_group',
					type: 'group',
					label: 'Constitution',
					position: { col: 1, row: 3, width: 6, height: 2 },
					children: [
						{
							id: 'con_modifier',
							type: 'card',
							label: 'Constitution modifier',
							position: { col: 1, row: 1, width: 2, height: 2 },
							derived: 'abilities.CON',
							signed: true,
							hideValue: true,
							hideNote: true,
						},
						{
							id: 'con_checks',
							type: 'table',
							label: 'Constitution checks',
							position: { col: 3, row: 1, width: 4, height: 2 },
							rowHeader: 'Check',
							columns: [
								{
									key: 'Training',
									hideHeading: true,
									type: 'level',
									levels: ['Untrained', 'Proficient:P'],
								},
							],
							rows: [{ label: 'Concentration' }],
						},
					],
				},
				{
					id: 'int_group',
					type: 'group',
					label: 'Intelligence',
					position: { col: 7, row: 3, width: 6, height: 2 },
					children: [
						{
							id: 'int_modifier',
							type: 'card',
							label: 'Intelligence modifier',
							position: { col: 1, row: 1, width: 2, height: 2 },
							derived: 'abilities.INT',
							signed: true,
							hideValue: true,
							hideNote: true,
						},
						{
							id: 'int_checks',
							type: 'table',
							label: 'Intelligence checks',
							position: { col: 3, row: 1, width: 4, height: 2 },
							rowHeader: 'Check',
							columns: [
								{
									key: 'Training',
									hideHeading: true,
									type: 'level',
									levels: ['Untrained', 'Proficient:P'],
								},
							],
							rows: [{ label: 'Arcana' }, { label: 'Investigation' }],
						},
					],
				},
				{
					id: 'wis_group',
					type: 'group',
					label: 'Wisdom',
					position: { col: 1, row: 5, width: 6, height: 2 },
					children: [
						{
							id: 'wis_modifier',
							type: 'card',
							label: 'Wisdom modifier',
							position: { col: 1, row: 1, width: 2, height: 2 },
							derived: 'abilities.WIS',
							signed: true,
							hideValue: true,
							hideNote: true,
						},
						{
							id: 'wis_checks',
							type: 'table',
							label: 'Wisdom checks',
							position: { col: 3, row: 1, width: 4, height: 2 },
							rowHeader: 'Check',
							columns: [
								{
									key: 'Training',
									hideHeading: true,
									type: 'level',
									levels: ['Untrained', 'Proficient:P'],
								},
							],
							rows: [{ label: 'Insight' }, { label: 'Survival' }],
						},
					],
				},
				{
					id: 'cha_group',
					type: 'group',
					label: 'Charisma',
					position: { col: 7, row: 5, width: 6, height: 2 },
					children: [
						{
							id: 'cha_modifier',
							type: 'card',
							label: 'Charisma modifier',
							position: { col: 1, row: 1, width: 2, height: 2 },
							derived: 'abilities.CHA',
							signed: true,
							hideValue: true,
							hideNote: true,
						},
						{
							id: 'cha_checks',
							type: 'table',
							label: 'Charisma checks',
							position: { col: 3, row: 1, width: 4, height: 2 },
							rowHeader: 'Check',
							columns: [
								{
									key: 'Training',
									hideHeading: true,
									type: 'level',
									levels: ['Untrained', 'Proficient:P'],
								},
							],
							rows: [{ label: 'Deception' }, { label: 'Intimidation' }],
						},
					],
				},
			],
		} as unknown as ComponentConfig,
		body: null,
		children: {
			str_checks: ['| Check | Training |', '| --- | --- |', '| Athletics | 0 |'].join(
				'\n',
			),
			dex_checks: [
				'| Check | Training |',
				'| --- | --- |',
				'| Stealth | 1 |',
				'| Sleight of Hand | 0 |',
			].join('\n'),
			con_checks: [
				'| Check | Training |',
				'| --- | --- |',
				'| Concentration | 1 |',
			].join('\n'),
			int_checks: [
				'| Check | Training |',
				'| --- | --- |',
				'| Arcana | 0 |',
				'| Investigation | 1 |',
			].join('\n'),
			wis_checks: [
				'| Check | Training |',
				'| --- | --- |',
				'| Insight | 1 |',
				'| Survival | 0 |',
			].join('\n'),
			cha_checks: [
				'| Check | Training |',
				'| --- | --- |',
				'| Deception | 0 |',
				'| Intimidation | 1 |',
			].join('\n'),
		},
	},
	/*
	 * Passport, twice, and at the foot of the sheet rather than the top.
	 *
	 * **Position is the one thing these two are not about.** A header belongs
	 * above everything, and putting it there would renumber every row in this
	 * file and every comment that names one — for no gain, since what a reviewer
	 * judges here is the *face*: the name against the picture, the dotted line
	 * against the name, and what both do when the sheet collapses. Row 45 is the
	 * first free row under the six-up group above, which spans rows 39 to 44
	 * since `cacbe54` moved it down two; everything below moved with it.
	 *
	 * 1. **A header**, the acceptance criterion's own configuration: a picture,
	 *    three fields and a hidden label, two rows tall. It is the one shot that
	 *    says whether the face reads as a passport rather than as a card with a
	 *    photo in it — and whether "Thora · Half-elf · Bard · 5" reads as a
	 *    sentence about a person rather than as four fields in a row.
	 *
	 *    Its `level` is what the proficiency card below reads, so the published
	 *    name is a number moving on the sheet rather than a claim in a test.
	 *
	 * 2. **A passport with no picture and its label showing**, which is the other
	 *    branch of both settings and the shape a system whose sheets carry no
	 *    portrait gets. Beside the first rather than in a state of its own,
	 *    because the two are a *pair*: the whole question `hidePicture` asks is
	 *    whether the text alone still reads as a face, and that is only answerable
	 *    against one that has a picture.
	 *
	 * **The name is an ordinary entry in each fence**, which is the owner's
	 * reversal: it was `RenderContext.noteName`, the note's own filename, and a
	 * note called `Thora.md` holding a character called *Thora Ironhelm of
	 * Mirabar* is the case that ended that. So it needs no plumbing here at all —
	 * it is a value like `class`, and the header's is long on purpose so the
	 * headline's ellipsis is photographed somewhere. `sheet-large-text` is the
	 * shot where it clips, measured rather than assumed.
	 */
	{
		config: {
			id: 'header',
			type: 'passport',
			label: 'Passport',
			hideLabel: true,
			position: { col: 1, row: 45, width: 6, height: 2 },
			fields: [
				{ key: 'species', name: 'Species' },
				{ key: 'class', name: 'Class' },
				{ key: 'level', name: 'Level' },
			],
		} as ComponentConfig,
		// The embed first and the fence second, which is the order a reader who
		// pasted a portrait into the section would produce.
		body: [
			'',
			'![[Sildar Hallwinter.png]]',
			'',
			'```sheet',
			'name: Thora Ironhelm of Mirabar',
			'species: Half-elf',
			'class: Bard',
			'level: 5',
			'```',
			'',
		].join('\n'),
	},
	{
		config: {
			id: 'playbook',
			type: 'passport',
			label: 'Playbook',
			hidePicture: true,
			position: { col: 7, row: 45, width: 6, height: 2 },
			fields: [
				{ key: 'playbook', name: 'Playbook' },
				{ key: 'heritage', name: 'Heritage' },
				{ key: 'background', name: 'Background' },
				{ key: 'vice', name: 'Vice' },
			],
		} as ComponentConfig,
		// A Blades sheet on the same component with nothing changed but the field
		// list, and one field left empty so the placeholder rank is on screen
		// beside three populated values.
		body: [
			'',
			'```sheet',
			'name: Silver',
			'playbook: Whisper',
			'heritage: Akoros',
			'background: Academic',
			'vice: ',
			'```',
			'',
		].join('\n'),
	},
	/*
	 * **Six fields, which is the wrap case and the only one that finds a defect.**
	 *
	 * The vault fixture found it and no harness view had it: with the values drawn
	 * as a sentence, six of them wrapped after a middle dot and stranded it at the
	 * end of a row. The dots are gone now — the owner's reading of the values as
	 * tags took them — so what this view is for is the *replacement* claim, that a
	 * wrapped row of chips reads as a row of chips rather than as a paragraph that
	 * has broken.
	 *
	 * The 5e header the vault fixture actually uses, field for field, so the
	 * harness and the fixture are looking at one thing. Six columns and two rows,
	 * on its own row so nothing reflows around it.
	 */
	{
		config: {
			id: 'six_fields',
			type: 'passport',
			label: 'Six fields',
			hideLabel: true,
			position: { col: 4, row: 48, width: 6, height: 2 },
			fields: [
				{ key: 'class', name: 'Class' },
				{ key: 'subclass', name: 'Subclass' },
				{ key: 'species', name: 'Species' },
				{ key: 'background', name: 'Background' },
				{ key: 'alignment', name: 'Alignment' },
				{ key: 'level', name: 'Level' },
			],
		} as ComponentConfig,
		body: [
			'',
			'![[Sildar Hallwinter.png]]',
			'',
			'```sheet',
			'name: Thora Ironhelm of Mirabar',
			'class: Bard',
			'subclass: College of Lore',
			'species: Half-elf',
			'background: Entertainer',
			'alignment: Chaotic good',
			'level: 5',
			'```',
			'',
		].join('\n'),
	},
	/*
	 * **The narrowest placements, which §11 asks for and which no sample had.**
	 * One column is about 100px and two about 210px at 1400, and a face holding a
	 * square frame beside a headline and a dotted line is the shape most likely to
	 * break there — so it is placed rather than reasoned about.
	 *
	 * The one-column face carries a picture and one field, because that is the
	 * hardest thing to ask of it: at 100px the square frame takes most of the
	 * width and whatever is left has to hold a name. The two-column face turns the
	 * picture off and takes two fields, which is the other end of the same
	 * question — how narrow the *text* can get before the line stops reading as a
	 * sentence. Both hide their labels, since at these widths a label would be the
	 * widest thing on the card.
	 *
	 * On their own row rather than beside the two above: those are six columns
	 * each and fill the row, and a shot has to be able to show these two without
	 * anything reflowing around them.
	 */
	{
		config: {
			id: 'narrow_one',
			type: 'passport',
			label: 'One column',
			hideLabel: true,
			position: { col: 1, row: 48, width: 1, height: 2 },
			fields: [{ key: 'class', name: 'Class' }],
		} as ComponentConfig,
		body: [
			'',
			'![[Sildar Hallwinter.png]]',
			'',
			'```sheet',
			'name: Thora',
			'class: Bard',
			'```',
			'',
		].join('\n'),
	},
	{
		config: {
			id: 'narrow_two',
			type: 'passport',
			label: 'Two columns',
			hideLabel: true,
			hidePicture: true,
			position: { col: 2, row: 48, width: 2, height: 2 },
			fields: [
				{ key: 'species', name: 'Species' },
				{ key: 'level', name: 'Level' },
			],
		} as ComponentConfig,
		body: '\n```sheet\nname: Thora\nspecies: Half-elf\nlevel: 5\n```\n',
	},
	/*
	 * What the passport publishes, read by something else on the sheet: a
	 * proficiency bonus off the level in the header above. It is the only place a
	 * reviewer can see that a passport field is a *number* to the formula
	 * language rather than a word — 5 gives +3, and a level typed into the face
	 * moves this card on commit.
	 */
	{
		config: {
			id: 'passport_prof',
			type: 'card',
			label: 'Proficiency',
			derived: 'ceil(header.level / 4) + 1',
			hideValue: true,
			hideNote: true,
			position: { col: 1, row: 47, width: 2, height: 1 },
		} as ComponentConfig,
		body: null,
	},
	/*
	 * Roster, in both directions, on the same six abilities `skills` above
	 * already reads — the comparison settled answer 2 asks for: a card beside
	 * a table (row 1), the six-up (`ability_checks`, row 39), and now one
	 * grouped table holding all six at once. `skills.perception` moving to
	 * `stat_roster.perception` on the day a layout converts is the measured
	 * cost of the flat arrangement, so this reuses `skills`' own rows and
	 * arithmetic rather than inventing new ones — `ability + Training * 2`
	 * there is `stat + Training * 2` here, with no `values: { ability: … }`
	 * on a single row.
	 *
	 * **Appended here rather than placed beside `ability_checks`.** The two
	 * are still in one shot — the harness draws the whole growing page rather
	 * than a fixed viewport (`docs/UI.md` §11) — and inserting earlier would
	 * renumber every row below it along with the comments that cite one.
	 *
	 * Six stats and four published rows (Athletics, Stealth, Perception,
	 * Persuasion) is the exact count `docs/BACKLOG.md`'s inventory-sizing row
	 * asks for: ten chips in the panel's published-name inventory, each with
	 * its `.value` and `mod.` forms, plus this component's own two aggregate
	 * calls. Constitution carries no row at all, which is the empty-band
	 * state (Design's own "a layout with stats and no rows draws its bands
	 * with nothing under them") arriving for free rather than staged.
	 */
	{
		config: {
			id: 'stat_roster',
			type: 'roster',
			label: 'Abilities, as a roster',
			position: { col: 1, row: 51, width: 8, height: 7 },
			stats: [
				{ key: 'STR', name: 'Strength' },
				{ key: 'DEX', name: 'Dexterity' },
				{ key: 'CON', name: 'Constitution' },
				{ key: 'INT', name: 'Intelligence' },
				{ key: 'WIS', name: 'Wisdom' },
				{ key: 'CHA', name: 'Charisma' },
			],
			derived: 'floor((value - 10) / 2)',
			effective: 'value + mod.self',
			signed: true,
			rowHeader: 'Skill',
			namePosition: 1,
			columns: [
				{
					key: 'Training',
					hideHeading: true,
					type: 'level',
					levels: ['Untrained', 'Proficient:P', 'Expertise:E'],
				},
				{
					key: 'Total',
					type: 'computed',
					formula: 'stat + Training * 2',
					signed: true,
					publish: true,
				},
			],
			rows: [
				{ label: 'Athletics', stat: 'STR', key: 'athletics' },
				// `dividerAfter`, on the owner's own call: it applies in the
				// shared table exactly as it does in `roster_card_layout` below,
				// so this is its one appearance outside card layout — a rule
				// between Acrobatics and Stealth, inside Dexterity's own band.
				{ label: 'Acrobatics', stat: 'DEX', dividerAfter: true },
				{ label: 'Stealth', stat: 'DEX', key: 'stealth' },
				{ label: 'Investigation', stat: 'INT' },
				{ label: 'Perception', stat: 'WIS', key: 'perception' },
				{ label: 'Insight', stat: 'WIS' },
				{ label: 'Persuasion', stat: 'CHA', key: 'persuasion' },
			],
		} as ComponentConfig,
		body: [
			'```sheet',
			'STR: 15',
			'DEX: 14',
			'CON: 13',
			'INT: 12',
			'WIS: 10',
			'CHA: 8',
			'```',
			'',
			'| Skill | Training | Total |',
			'| --- | --- | --- |',
			'| Athletics | 1 | |',
			'| Acrobatics | 0 | |',
			'| Stealth | 2 | |',
			'| Investigation | 0 | |',
			'| Perception | 1 | |',
			'| Insight | 0 | |',
			'| Persuasion | 1 | |',
		].join('\n'),
	},
	/*
	 * The other direction, narrow beside the first so both pictures are in
	 * one shot without scrolling sideways: a Blades playbook's attributes,
	 * each read as the count of its own actions with a dot in them —
	 * `count(self, Rating > 0)`, aggregating one band and never the whole
	 * roster. `hideValue` because an attribute is not typed in directly; the
	 * reading is all there is, which is the other branch of that setting from
	 * `passive_perception` above.
	 */
	{
		config: {
			id: 'attributes_roster',
			type: 'roster',
			label: 'Attributes',
			position: { col: 9, row: 51, width: 4, height: 7 },
			stats: [{ key: 'insight' }, { key: 'prowess' }, { key: 'resolve' }],
			hideValue: true,
			derived: 'count(self, Rating > 0)',
			rowHeader: 'Action',
			columns: [{ key: 'Rating', type: 'level', max: 4 }],
			rows: [
				{ label: 'Hunt', stat: 'insight' },
				{ label: 'Study', stat: 'insight' },
				{ label: 'Survey', stat: 'insight' },
				{ label: 'Skirmish', stat: 'prowess' },
				{ label: 'Wreck', stat: 'prowess' },
				{ label: 'Sway', stat: 'resolve' },
				{ label: 'Consort', stat: 'resolve' },
			],
		} as ComponentConfig,
		// No fence at all: hideValue never writes one, and a roster's two
		// halves are found rather than positioned, so a section holding only
		// a table is the honest state rather than an empty one standing in.
		body: [
			'| Action | Rating |',
			'| --- | --- |',
			'| Hunt | 2 |',
			'| Study | 0 |',
			'| Survey | 1 |',
			'| Skirmish | 3 |',
			'| Wreck | 0 |',
			'| Sway | 1 |',
			'| Consort | 0 |',
		].join('\n'),
	},
	/*
	 * Fit (`docs/features/picture-fit-and-suggest.md`), on the same file and the
	 * same box shape as **Portrait in a wide box** above so the only variable is
	 * the setting: `Sildar Hallwinter.png` is 300×420, tall, in a 4×3 box that is
	 * wider than it is — the exact case `contain` pillarboxes. `cover` crops it to
	 * fill instead, centred, and `stretch` fills it exactly, which the picture's
	 * own disc draws as an ellipse. Both on Image and on Passport, since the two
	 * share one painter and a review of one is not a review of the other's chrome
	 * — `contain` on Passport is already on screen above (**Passport**, row 45),
	 * so this is the two settings that block adds rather than all three again.
	 */
	{
		config: {
			id: 'portrait_cover',
			type: 'image',
			label: 'Cover',
			position: { col: 1, row: 58, width: 4, height: 3 },
			fit: 'cover',
		} as ComponentConfig,
		body: '\n![[Sildar Hallwinter.png]]\n',
	},
	{
		config: {
			id: 'portrait_stretch',
			type: 'image',
			label: 'Stretch',
			position: { col: 5, row: 58, width: 4, height: 3 },
			fit: 'stretch',
		} as ComponentConfig,
		body: '\n![[Sildar Hallwinter.png]]\n',
	},
	{
		config: {
			id: 'passport_cover',
			type: 'passport',
			label: 'Passport, cover',
			position: { col: 9, row: 58, width: 4, height: 3 },
			fit: 'cover',
			fields: [{ key: 'class', name: 'Class' }],
		} as ComponentConfig,
		body: [
			'',
			'![[Sildar Hallwinter.png]]',
			'',
			'```sheet',
			'name: Thora Ironhelm of Mirabar',
			'class: Bard',
			'```',
			'',
		].join('\n'),
	},
	{
		config: {
			id: 'passport_stretch',
			type: 'passport',
			label: 'Passport, stretch',
			position: { col: 1, row: 61, width: 4, height: 3 },
			fit: 'stretch',
			fields: [{ key: 'class', name: 'Class' }],
		} as ComponentConfig,
		body: [
			'',
			'![[Sildar Hallwinter.png]]',
			'',
			'```sheet',
			'name: Thora Ironhelm of Mirabar',
			'class: Bard',
			'```',
			'',
		].join('\n'),
	},
	/*
	 * A list field (`docs/features/passport-field-lists.md`): one declared
	 * field holding several values, drawn as one chip per part rather than a
	 * forked layout or a second field for a multiclass character. Beside the
	 * fit row above rather than beside the header at row 45, on that block's
	 * own reasoning: inserting earlier renumbers every row below it and every
	 * comment that cites one.
	 *
	 * Two parts is the board card's own case — "Fighter 1" and "Bladesinger
	 * Wizard 4" — and `species` stays an ordinary scalar field beside it so a
	 * reviewer sees both kinds on one face at once, which is what shows a chip
	 * is not just a differently-drawn tag.
	 */
	{
		config: {
			id: 'multiclass',
			type: 'passport',
			label: 'Multiclass',
			position: { col: 5, row: 61, width: 6, height: 2 },
			fields: [
				{ key: 'class', name: 'Class', list: true },
				{ key: 'species', name: 'Species' },
			],
		} as ComponentConfig,
		body: [
			'',
			'![[Sildar Hallwinter.png]]',
			'',
			'```sheet',
			'name: Thora Ironhelm of Mirabar',
			'class: Fighter 1; Bladesinger Wizard 4',
			'species: Half-elf',
			'```',
			'',
		].join('\n'),
	},
	/*
	 * A Track row the character adds and removes
	 * (`docs/features/track-row-length.md`): one row per hit die size, so a
	 * fighter/wizard multiclass with a d10 and four d6 and a straight
	 * fighter with eleven d8 read off the same layout. `d8` and `d12` have
	 * no entry at all here, drawing nothing of their own — the ordinary
	 * state of a die type this character does not have, not an error — and
	 * `d6` and `d10` draw their runs at the length this character gave
	 * them. One **Add** icon offers `d8` and `d12` from a panel; one
	 * **Remove** icon offers `d6` and `d10` from another, rather than a
	 * button or a bin icon per row. Appended at the end rather than beside
	 * the spell-slot row set above, on this file's own rule: inserting
	 * earlier renumbers every row below it.
	 */
	{
		config: {
			id: 'hit_dice',
			type: 'track',
			label: 'Hit dice',
			position: { col: 1, row: 64, width: 4, height: 2 },
			rows: [
				{ key: 'd6', name: 'd6', maxSource: 'character' },
				{ key: 'd8', name: 'd8', maxSource: 'character' },
				{ key: 'd10', name: 'd10', maxSource: 'character' },
				{ key: 'd12', name: 'd12', maxSource: 'character' },
			],
		} as unknown as ComponentConfig,
		// d8 and d12 have no entry at all, so the card draws only d6 and
		// d10 plus the row set's own Add and Remove icons — the design's
		// own look criterion, not just the length field's empty state.
		body: '```sheet\nd6: 1 / 4\nd10: 0 / 1\n```',
	},
	/*
	 * The mixed case the third grid column exists for: a calculated row
	 * beside a character-owned one, on one card, with the character-owned
	 * row **not added** — the harder half of the look criterion, since a
	 * not-added row contributes no grid row at all rather than an empty
	 * cell. `bonus_die` is the layout's own count, a plain 6; `inspiration_die`
	 * has no entry, so the card draws one run and one **Add** icon (no
	 * **Remove**, since nothing is added yet), and `bonus_die`'s run must
	 * stay in the same column whichever state `inspiration_die` is in.
	 */
	{
		config: {
			id: 'mixed_dice',
			type: 'track',
			label: 'Mixed dice',
			position: { col: 5, row: 64, width: 4, height: 2 },
			rows: [
				{ key: 'bonus_die', name: 'Bonus die', count: 6 },
				{ key: 'inspiration_die', name: 'Inspiration die', maxSource: 'character' },
			],
		} as unknown as ComponentConfig,
		body: '```sheet\nbonus_die: 1\n```',
	},
	/*
	 * `cardLayout`: the same job `stat_roster` above draws as one grouped
	 * table, drawn instead as one card per stat — Card set's own chrome
	 * (`.sheetsmith-card`, `.sheetsmith-card-set`), borrowed rather than
	 * invented — with a small table of that stat's own rows beneath each.
	 * `dividerAfter` draws the identical rule here as it does in
	 * `stat_roster`'s shared table above: Athletics and Sleight of hand both
	 * carry one and draw it, Stealth carries one too but is Dexterity's own
	 * last row, so it draws none — the same last-row rule either layout
	 * carries. Appended at the end rather than beside `stat_roster`, on this
	 * file's own rule against renumbering.
	 */
	{
		config: {
			id: 'roster_card_layout',
			type: 'roster',
			label: 'Abilities, as cards',
			cardLayout: true,
			position: { col: 1, row: 67, width: 6, height: 8 },
			stats: [
				{ key: 'STR', name: 'Strength' },
				{ key: 'DEX', name: 'Dexterity' },
			],
			derived: 'floor((value - 10) / 2)',
			signed: true,
			rowHeader: 'Skill',
			columns: [
				{
					key: 'Training',
					type: 'level',
					levels: ['Untrained', 'Proficient:P', 'Expertise:E'],
				},
			],
			rows: [
				{ label: 'Athletics', stat: 'STR', dividerAfter: true },
				{ label: 'Intimidation', stat: 'STR' },
				{ label: 'Acrobatics', stat: 'DEX' },
				{ label: 'Sleight of hand', stat: 'DEX', dividerAfter: true },
				{ label: 'Stealth', stat: 'DEX', dividerAfter: true },
			],
		} as ComponentConfig,
		body: [
			'```sheet',
			'STR: 15',
			'DEX: 16',
			'```',
			'',
			'| Skill | Training |',
			'| --- | --- |',
			'| Athletics | 1 |',
			'| Intimidation | 0 |',
			'| Acrobatics | 2 |',
			'| Sleight of hand | 1 |',
			'| Stealth | 0 |',
		].join('\n'),
	},
	/*
	 * Rows the character added, beside rows the layout declared
	 * (`docs/features/character-added-track-rows.md`). The look criterion is
	 * that this card reads as "these two are the sheet's and these two are
	 * mine" from the **name treatment alone** — a declared row's name is
	 * static text and a character-added one's is a field — with no badge and
	 * no glyph saying it, and with every run staying in one column across
	 * both kinds. `Homebrew d4` and `Kills` are entries under keys no
	 * declared row spells, which is the whole of what makes them the
	 * character's: nothing in the note records the mode.
	 */
	{
		config: {
			id: 'open_dice',
			type: 'track',
			label: 'Open hit dice',
			position: { col: 1, row: 75, width: 4, height: 2 },
			openRows: true,
			rows: [
				{ key: 'd6', name: 'd6', maxSource: 'character' },
				{ key: 'd10', name: 'd10', maxSource: 'character' },
				// Declared and not added, so the **Add** panel has a line to
				// draw above the form and the rule between them is on screen.
				{ key: 'd20', name: 'd20', maxSource: 'character' },
			],
		} as unknown as ComponentConfig,
		body: '```sheet\nd6: 1 / 4\nd10: 0 / 1\nHomebrew d4: 1 / 2\nKills: 3 / 8\n```',
	},
	/*
	 * The same toggle on a card that declares nothing at all, which is the
	 * other look criterion: filled, it is entirely the character's, and its
	 * empty state — `emptySamples()` below draws every component with nothing
	 * stored — has to read as a label and one **Add** trigger rather than as
	 * something broken. `count` is here to be a *seed* for the **Add** form's
	 * **Length** field and is consulted nowhere else on the card.
	 */
	{
		config: {
			id: 'clocks',
			type: 'track',
			label: 'Clocks',
			count: 6,
			openRows: true,
			position: { col: 5, row: 75, width: 4, height: 2 },
		} as unknown as ComponentConfig,
		body: '```sheet\nRescue the miners: 2 / 8\nHeat: 4\n```',
	},
	/*
	 * **A multi-mark run in every state a segment's dividers can sit in**: four
	 * marks a segment, five held, so the first segment is wholly lit, the second
	 * lit for one mark of four, and the third unlit. The third is what
	 * `sheet-forced-colors` needs and no other run here has: a divider on an unlit
	 * multi-mark segment is the only count of the targets left in it, and while
	 * dividers were a fill that mode repainted them `Canvas` and they vanished
	 * (`docs/features/forced-colors-track-and-table.md`). Overfull (marks) below
	 * has dividers only on lit or half-lit segments. In the cell row 75 leaves
	 * free beside Clocks, so nothing on the sheet moves at 1400.
	 */
	{
		config: {
			id: 'quartered',
			type: 'track',
			label: 'Quartered',
			position: { col: 9, row: 75, width: 4, height: 1 },
			count: 3,
			marks: 4,
		} as ComponentConfig,
		body: '```sheet\nvalue: 5\n```',
	},
	/*
	 * **Tracks holding more than their run**
	 * (`docs/features/track-stored-value-past-shortened-run.md`). The part of a
	 * stored value past the live run is drawn, so no step starts from a value the
	 * reader cannot see: an **over** segment is the blocked slash on a filled box,
	 * reached by the blocked rule's own selector list, and what has to be read is
	 * that it differs from a lit base segment, from an empty blocked slot and from
	 * a granted ring. Cursed vigour, up in the modifier block, is the whole run
	 * taken over one held mark.
	 *
	 * - **Overfull** is a count lowered under its note: three live, two over.
	 * - **Overfull (named)** is a named `harm` run past its last name: no glyph on
	 *   the over segments, the grade held at the worst end, and a step line
	 *   reading `Lost, 2 over`.
	 * - **Overfull (marks)** is a half-filled over segment, two marks to one.
	 * - **Overfull (shackled)** is the comparison the figure has to survive: the
	 *   Shackles row takes two of six, the note holds five, so one shut slot is
	 *   over and one blocked and empty, side by side.
	 * - **Overfull (far)** is past `MAX_SEGMENTS`, where the over part is one box
	 *   holding its count in marks, `+147`.
	 * - **Overfull (row)** is a character's row shortened under its marks,
	 *   `d6: 5 / 3`, beside a row that is not.
	 * - **Overfull (long)** is six live and twenty-four over, under the
	 *   `MAX_SEGMENTS` bound and so drawn segment by segment: long enough to wrap
	 *   in a one-column card, which is what `sheet-narrow` has to show — the over
	 *   part carried onto a second line.
	 */
	{
		config: {
			id: 'overfull',
			type: 'track',
			label: 'Overfull',
			position: { col: 1, row: 77, width: 4, height: 1 },
			count: 3,
		} as ComponentConfig,
		body: '```sheet\nvalue: 5\n```',
	},
	{
		config: {
			id: 'overfull_named',
			type: 'track',
			label: 'Overfull (named)',
			position: { col: 5, row: 77, width: 4, height: 1 },
			levels: ['Clear', 'Touched', 'Marked', 'Lost:☠'],
			sense: 'harm',
		} as ComponentConfig,
		body: '```sheet\nvalue: 5\n```',
	},
	{
		config: {
			id: 'overfull_marks',
			type: 'track',
			label: 'Overfull (marks)',
			position: { col: 9, row: 77, width: 4, height: 1 },
			count: 3,
			marks: 2,
		} as ComponentConfig,
		body: '```sheet\nvalue: 7\n```',
	},
	{
		config: {
			id: 'overfull_shackled',
			type: 'track',
			label: 'Overfull (shackled)',
			position: { col: 1, row: 78, width: 4, height: 1 },
			count: '6 + mod.self',
		} as ComponentConfig,
		body: '```sheet\nvalue: 5\n```',
	},
	{
		config: {
			id: 'overfull_far',
			type: 'track',
			label: 'Overfull (far)',
			position: { col: 5, row: 78, width: 4, height: 1 },
			count: 3,
		} as ComponentConfig,
		body: '```sheet\nvalue: 150\n```',
	},
	{
		config: {
			id: 'overfull_row',
			type: 'track',
			label: 'Overfull (row)',
			position: { col: 9, row: 78, width: 4, height: 1 },
			rows: [
				{ key: 'd6', name: 'd6', maxSource: 'character' },
				{ key: 'd8', name: 'd8', maxSource: 'character' },
			],
		} as unknown as ComponentConfig,
		body: '```sheet\nd6: 5 / 3\nd8: 2 / 3\n```',
	},
	{
		config: {
			id: 'overfull_long',
			type: 'track',
			label: 'Overfull (long)',
			position: { col: 1, row: 79, width: 4, height: 1 },
			count: 6,
		} as ComponentConfig,
		body: '```sheet\nvalue: 30\n```',
	},
	/*
	 * **Which number a push marks: the one whose own formula reads it**
	 * (SPEC §13, settled). All three are pushed at by the Talisman of Endurance
	 * row in Worn items.
	 *
	 * - **Grit** reads its slot by the absolute spelling in its own field,
	 *   `3 + mod.grit.count`, and keeps its door: the run really is two longer,
	 *   with no granted dashes, since the dashes are `mod.self`'s alone.
	 * - **Carried** is pushed at and draws **no** underline: its own formula reads
	 *   no slot, so its number does not move. It accepts a modifier only because
	 *   Load, beside it, reads `mod.carried` — which used to be enough to draw the
	 *   mark and list the Talisman over a 10 that stayed 10.
	 * - **Load** is the number that did move, 10 + 3, and draws no mark either.
	 *   That one is deliberate and not settled here: no set marks a component for
	 *   a push aimed at another name it reads.
	 */
	{
		config: {
			id: 'grit',
			type: 'track',
			label: 'Grit',
			position: { col: 5, row: 79, width: 4, height: 1 },
			count: '3 + mod.grit.count',
		} as ComponentConfig,
		body: '```sheet\nvalue: 2\n```',
	},
	{
		config: {
			id: 'carried',
			type: 'card',
			label: 'Carried',
			position: { col: 9, row: 79, width: 2, height: 1 },
			key: 'Carried',
			derived: 'value',
			signed: false,
		} as ComponentConfig,
		body: '```sheet\nCarried: 10\n```',
	},
	{
		config: {
			id: 'load',
			type: 'card',
			label: 'Load',
			position: { col: 11, row: 79, width: 2, height: 1 },
			key: 'Load',
			derived: 'carried + mod.carried',
			signed: false,
		} as ComponentConfig,
		body: '```sheet\nLoad: 0\n```',
	},
	/*
	 * **A Table's level drawn as a select** (`docs/UI.md` §9's one chevron), which
	 * no sample staged until a select in a cell had to be looked at: every other
	 * menu on this sheet is a card's or a record's. Beside `roster_card_layout`,
	 * in the six columns it leaves empty, so no default frame grows by it, and
	 * appended at the end on this file's rule against renumbering. Three option
	 * lengths, so the column's width is its longest option's and a shorter one
	 * shows the chevron's inset holding.
	 */
	{
		config: {
			id: 'languages',
			type: 'table',
			label: 'Languages',
			position: { col: 7, row: 67, width: 6, height: 2 },
			rowHeader: 'Language',
			columns: [
				{
					key: 'Fluency',
					type: 'level',
					levels: ['None', 'Understands', 'Fluent'],
					input: 'select',
				},
			],
			rows: [{ label: 'Common' }, { label: 'Elvish' }, { label: 'Dwarvish' }],
		} as ComponentConfig,
		body: [
			'| Language | Fluency |',
			'| --- | --- |',
			'| Common | 2 |',
			'| Elvish | 1 |',
			'| Dwarvish | 0 |',
		].join('\n'),
	},
];

/** The same layout with nothing stored: every component's empty state. */
export function emptySamples(): Sample[] {
	return SAMPLES.map((sample) => ({ config: sample.config, body: null }));
}

/**
 * The populated sheet with **`effective` declared where a modifier lands**, so
 * the value pill reads what the note's items come to rather than what it stores.
 *
 * A state of its own, and for `unmodifiedSamples`' reason rather than for
 * tidiness: no view rendered a card declaring `effective` at all, so its accent
 * and its focus swap had never been looked at — and `docs/UI.md` §11 is the
 * standing argument against ruling on a surface by reading its stylesheet. It is
 * a state rather than a change to `SAMPLES` because `effective` is *opt-in*
 * (SPEC §4.2), and the populated sheet is the layout that does not opt in: every
 * other shot would otherwise show a Strength pill reading 19, which is a
 * different sheet from the one every look criterion above was settled against.
 *
 * Three cards, one per rule the state exists to show.
 */
export function effectiveSamples(): Sample[] {
	/**
	 * How many samples this transform actually reached.
	 *
	 * **Counted and checked, because the function directly below argues against
	 * exactly what this one does.** `unmodifiedSamples` clears cells *by column
	 * position* rather than by matching names, on the ground that "a transform that
	 * searched for definition names would quietly stop clearing the column the day
	 * a sample gained a modifier this file does not spell." Three hard-coded ids
	 * are that same trap: rename `armour_class` and this state silently becomes the
	 * populated sheet — and the three shots would go on being taken, with their own
	 * comments describing an accented pill that is no longer in the frame. A shot
	 * cannot notice; nothing else looks. So the count is the guard, and it throws
	 * rather than warns because a harness state that is not the state it claims is
	 * worth more than a picture.
	 */
	let reached = 0;
	const transformed = SAMPLES.map((sample) => {
		/*
		 * **The Card set, and it is the canonical case.** `derived` is already
		 * `floor((value + mod.self - 10) / 2)` — the spelling that raises the
		 * *score* — so the pill has an effective stored value to read: STR is 15
		 * with an item +2, a status +1 and an undeclared `luck +1` on it, which is
		 * a 19 reading +4. The five entries nothing pushes at read what they store
		 * and carry no mark, which is the comparison the accent has to survive: one
		 * accented pill among six, not six markers competing with the derived
		 * numbers above them.
		 */
		if (sample.config.id === 'abilities') {
			reached += 1;
			return {
				...sample,
				config: { ...sample.config, effective: 'value + mod.self' } as ComponentConfig,
			};
		}
		/*
		 * **The Card, and its `derived` is respelled because the sample's own is
		 * SPEC §4.2's counter-example.** `10 + abilities.DEX + mod.self` reads no
		 * `value` at all, so there is no effective *stored* number for a pill to
		 * show and a card declaring one would print a confident wrong figure. The
		 * other legitimate arithmetic — a card that stores its armour class and
		 * takes its modifiers on that — is what this state spells instead.
		 *
		 * **Three numbers, deliberately**, and what to read is the *distance*
		 * between them rather than the digits. The card stores one; the pill reads
		 * that stored number plus the value-phase total, so it sits above it by
		 * whatever the sheet's items come to; and the number above the pill sits
		 * higher again, because only the evaluation that *becomes* the published
		 * name takes the override (`Plate armour`'s 18) and the result phase
		 * (SPEC §5). The pill is a second reading of the value, so it takes neither
		 * — which is the rule `displayOnly` exists for and the one thing about it
		 * that cannot be checked by looking at a card whose formula has no override
		 * on it.
		 *
		 * **The digits were here and are gone on purpose.** They read 20 and 22,
		 * measured 21 and 23, and nothing noticed — a definition had arrived and a
		 * comment cannot be told. A number here is a fact about how many items
		 * happen to be on this sheet today, and the state does not exist to show
		 * that; the relationship above is what it exists to show, and it survives
		 * the next contributor. Asserting them instead would be the right answer if
		 * anything under `npm test` read this file at all, and nothing does.
		 */
		if (sample.config.id === 'armour_class') {
			reached += 1;
			return {
				...sample,
				config: {
					...sample.config,
					derived: 'value + mod.self',
					effective: 'value + mod.self',
				} as ComponentConfig,
			};
		}
		/*
		 * **The dropdown, which never takes one.** Its text is a *label* from a
		 * closed list, so a computed reading would be a word the list does not
		 * contain and the control could not round-trip its own choice. Declared
		 * here precisely so the state shows it being ignored: the pill stays the
		 * menu reading `Expertise`, with no accent and no title.
		 */
		if (sample.config.id === 'stealth') {
			reached += 1;
			return {
				...sample,
				config: { ...sample.config, effective: 'value + mod.self' } as ComponentConfig,
			};
		}
		return sample;
	});
	if (reached !== 3) {
		throw new Error(
			`The effective-value state expects three samples — abilities, armour_class and stealth — and matched ${reached}. An id was renamed; fix the names above, or this state is the populated sheet wearing its label.`,
		);
	}
	return transformed;
}

/**
 * The populated sheet with **every modifier cell cleared and every row kept**.
 *
 * A state of its own because it is the one `sheet-empty` cannot reach: that view
 * drops the bodies, so both modifier tables draw `No rows yet.` and the modifier
 * column is never photographed at all. This is a fresh character — rows entered,
 * no modifiers named yet — and it is the state where an empty cell's `plus` is the
 * *only* mark in its column, with no bolt anywhere to read the absence against.
 *
 * That is what the design axis needed to see to rule on the glyph's contrast, and
 * a review cannot rule on a state no shot contains.
 */
/**
 * **A row with three parts in one modifier cell**, for the one panel state the
 * populated sample has no row for: `sheet-modifier-form-three-parts-viewport-380`.
 * Open on its typed part it is the tallest form the panel draws — two closed
 * lines with their reasons over the fields and the promote row — and the one
 * `shared.css`'s `570px` cap says still scrolls (`docs/UI.md` §9).
 *
 * **A state of its own rather than a row in `SAMPLES`**, because a row there
 * shifts every full-sheet shot by its height for the sake of one view. Every
 * part waits on Worn and Worn is off, so even here it moves no number and adds
 * no line to a breakdown. Appended as the table's last row, after `Chalk`.
 */
export function threePartSamples(): Sample[] {
	let reached = 0;
	const samples = SAMPLES.map((sample) => {
		if (sample.config.id !== 'magic_items' || sample.body === null) return sample;
		reached += 1;
		const row =
			'| Charm bracelet | Cloak of Elvenkind; Blessing of the Bear; armour_class += 3 as item when Worn |  | three parts, none applying |';
		return { ...sample, body: `${sample.body}\n${row}` };
	});
	// `effectiveSamples`' guard: a renamed table must not leave this state
	// silently drawing the populated sheet under its own name.
	if (reached !== 1) throw new Error('threePartSamples: no magic_items table to extend');
	return samples;
}

/**
 * The longest label any bundled starter puts in a select, *Saves and Perception
 * · Perception · Rank* (Starter PF2e's), staged on every family that draws one
 * (`docs/features/select-long-value.md`). It is too long for its box at a
 * phone's 380 and at 1400, so every select below ends it in its face's `…`.
 */
export const LONG_VALUE_LABEL = 'Saves and Perception · Perception · Rank';

/**
 * The definition the `long-values` sheet's layout enrols ahead of its own, so
 * the editor's Modifiers list opens on a **Changes** select holding the long
 * label (the detail-field family).
 */
export const LONG_VALUE_DEFINITIONS = [
	{
		name: 'Circlet of the sage',
		changes: [{ target: 'skills.perception', column: 'Rank', operator: 'upgrade', amount: '1' }],
	},
];

/** The menu levels `longValueSamples` lengthens, by their populated name. */
const LONG_LEVELS: Readonly<Record<string, string>> = {
	'Long rest': 'Long rest, or a full day of downtime',
	Understands: 'Understands, but cannot speak or write it',
};

/**
 * The populated sheet with one published name whose full label is
 * `LONG_VALUE_LABEL`, and three selects choosing it.
 *
 * - **The skills Table is respelled** as PF2e's *Saves and Perception*, its
 *   level column *Rank*, so the Perception row's level answers to that label.
 *   The column's formula and the body's heading follow the key, so the sheet
 *   reads exactly as the populated one does otherwise.
 * - **A Table row carries a modifier typed at it**, `Circlet of the sage`, the
 *   last row of the magic items, whose one typed part the form opens on.
 * - **A Card's dropdown has it as the chosen option**: Heritage, one option
 *   longer.
 * - **The two menu families on this sheet take one long level each**: the
 *   Recharging features' *Long rest* and the Languages table's *Understands*.
 *   Both menus size to their content, so the longer level still fits and no
 *   picture shows it clipped; what it stages is a long face for
 *   `measure-select-face.mjs` to squeeze. Stored by position, so no note
 *   changes with the name.
 *
 * The promoted field (whose picker offers published names, never a level) is
 * the layout's, in `harness.ts`' `layoutFor`. **A state of its own**, so every
 * other shot is unchanged.
 */
export function longValueSamples(): Sample[] {
	let reached = 0;
	const samples = SAMPLES.map((sample) => {
		if (sample.config.id === 'skills' && sample.body !== null) {
			reached += 1;
			const config = sample.config as ComponentConfig & {
				columns: { key: string; formula?: string }[];
			};
			return {
				config: {
					...config,
					label: 'Saves and Perception',
					columns: config.columns.map((column) =>
						column.key === 'Training'
							? { ...column, key: 'Rank' }
							: column.formula === undefined
								? column
								: { ...column, formula: column.formula.replace('Training', 'Rank') },
					),
				} as ComponentConfig,
				body: sample.body.replace('| Skill | Training |', '| Skill | Rank |'),
			};
		}
		if (sample.config.id === 'magic_items' && sample.body !== null) {
			reached += 1;
			const row = '| Circlet of the sage | skills.perception >= 1 in Rank | yes | a level, at the longest label |';
			return { ...sample, body: `${sample.body}\n${row}` };
		}
		if (sample.config.id === 'recharging' || sample.config.id === 'languages') {
			reached += 1;
			const config = sample.config as ComponentConfig & {
				fields?: { levels?: string[] }[];
				columns?: { levels?: string[] }[];
			};
			// Only an entry that has levels gains the key, so nothing else changes.
			const longer = <T extends { levels?: string[] }>(entry: T): T =>
				entry.levels === undefined
					? entry
					: { ...entry, levels: entry.levels.map((level) => LONG_LEVELS[level] ?? level) };
			return {
				...sample,
				config: {
					...config,
					...(config.fields === undefined
						? {}
						: { fields: config.fields.map(longer) }),
					...(config.columns === undefined
						? {}
						: { columns: config.columns.map(longer) }),
				},
			};
		}
		if (sample.config.id === 'heritage') {
			reached += 1;
			const config = sample.config as ComponentConfig & { options: { value: string }[] };
			return {
				config: { ...config, options: [...config.options, { value: LONG_VALUE_LABEL }] } as ComponentConfig,
				body: '```sheet\nvalue: ' + LONG_VALUE_LABEL + '\nnote: ore miners, now war refugees\n```',
			};
		}
		return sample;
	});
	// `effectiveSamples`' guard: a renamed sample must not leave this state
	// silently drawing the populated sheet under its own name.
	if (reached !== 5) throw new Error(`longValueSamples: reached ${reached} of 5 samples`);
	return samples;
}

export function unmodifiedSamples(): Sample[] {
	return SAMPLES.map((sample) => {
		const columns = (sample.config as { columns?: { type?: string }[] }).columns;
		if (sample.body === null || columns === undefined) return sample;
		const blank = columns
			.map((column, index) => (column.type === 'modifier' ? index + 1 : -1))
			.filter((index) => index >= 0);
		if (blank.length === 0) return sample;
		/*
		 * By the column's position rather than by matching the names, because what
		 * this state means is "this cell holds nothing" — and a transform that
		 * searched for definition names would quietly stop clearing the column the
		 * day a sample gained a modifier this file does not spell. `+ 1` for the row
		 * header, which is a column in the markdown and not in `columns`.
		 */
		const body = sample.body
			.split('\n')
			.map((line, row) => {
				if (!line.startsWith('|') || row === 1) return line;
				// The heading row keeps its text: what this state clears is values.
				if (row === 0) return line;
				const cells = line.split('|');
				for (const index of blank) {
					if (cells[index + 1] !== undefined) cells[index + 1] = ' ';
				}
				return cells.join('|');
			})
			.join('\n');
		return { config: sample.config, body };
	});
}

/**
 * A misconfiguration per component where one is reachable, so the reviewer can
 * see the in-place error state (SPEC §10) rather than only the happy path.
 */
export function brokenSamples(): Sample[] {
	return SAMPLES.map((sample) => {
		const config = { ...sample.config } as ComponentConfig & {
			key?: string;
			derived?: string;
			openRows?: boolean;
			options?: { value: string; label?: string }[];
			rows?: { label: string; key?: string }[];
			columns?: { key?: string; type?: string; total?: boolean; formula?: string }[];
			fields?: { key: string; type?: string }[];
		};
		// Nothing for a container itself: with the collapse gone a group has one
		// setting left and no combination of settings without a reading, so there
		// is no `configError` for this view to show, and a container nested too
		// deep is refused by `parseLayout` before this view sees a layout at all.
		//
		// **The containment error that *is* reachable is the registry's**, and it
		// has to be staged here or it is never drawn: a leaf handed components to
		// hold. An earlier version of this comment claimed the error view already
		// reached it, which was simply false — `brokenSamples` rewrote keys,
		// columns and rows and nothing else, so the longest error string the
		// containment work added had never been rendered anywhere. It wraps inside
		// a three-column cell, which is the reason to look at it rather than trust
		// it (`docs/UI.md` §11).
		// The rename trap on a scoped reset: `Recharges` renamed and every note
		// migrated, while the Short rest condition still reads the old key.
		if (config.id === 'rest_features') {
			config.reset = (config.reset ?? []).map((binding) =>
				binding.trigger === 'Short rest'
					? { ...binding, where: (binding.where ?? '').replaceAll('Recharges', 'Recharge') }
					: binding,
			);
		}
		if (config.id === 'worn_count') {
			config.children = [
				{
					id: 'stranded',
					type: 'card',
					label: 'Stranded card',
					position: { col: 1, row: 1, width: 3, height: 1 },
				},
			];
		}
		// A misspelled table, on the one readout that gets it: the aggregate's
		// own error state, which is a formula naming something that is not on
		// the sheet. The other readouts are left as they are and show the other
		// half — an aggregate over a table that will not configure, which says
		// the component holds no rows rather than that it does not exist.
		if (config.id === 'encumbrance') {
			config.derived = 'sum(inventroy, Qty * Weight)';
		} else if (config.id === 'worn_weight') {
			/*
			 * An expression that will not *parse*, which is the state the pane
			 * now reports in the field itself
			 * (`docs/features/formula-field-errors.md`). A truncated call, which
			 * is what a formula looks like for most of the time it is being
			 * written — and the card is the surface it is *not* photographed on:
			 * the sheet draws the same "?" it draws for `encumbrance` beside it,
			 * because an expression that cannot be parsed and one that cannot be
			 * resolved are one thing to a card and two things to an author.
			 *
			 * On a keyless derived-only card, so the accounting above is
			 * untouched: this one already showed "?" in this state, and it shows
			 * the same "?" for a new reason.
			 */
			config.derived = 'sum(inventory, Weight, Worn';
		} else if (sample.config.type === 'card' && config.key !== undefined) {
			// A key holding a colon is refused by every fenced component,
			// because a colon is what separates key from value in the block.
			//
			// **Only a card that already has one**, and the narrowing is a
			// decision rather than a side effect of the readouts arriving. It
			// used to break every card, which put five copies of one config
			// error on a view whose whole job is showing the error states side by
			// side — and none of the derived-only cards could then show the
			// other state a Card has, a formula that will not resolve. Now
			// `armour_class` carries the config error and the five keyless cards
			// show `?`, so both states are on screen at once instead of one of
			// them five times. Adding a keyless card therefore adds a `?` here,
			// which is the intent; taking the last keyed one away would lose the
			// config error, and that is what to watch for.
			config.key = 'bad:key';
		}
		/*
		 * Two options sharing a value, on the one dropdown that can spare it: a
		 * `<select>` holding one value twice cannot say which line was chosen,
		 * so the card refuses to draw rather than round-tripping a choice it
		 * cannot read back.
		 *
		 * On `alignment` and not on every card with options, for the reason the
		 * key error above is narrowed: breaking all four would put one error
		 * four times on a view whose whole job is showing the states side by
		 * side, and the other three still have something to show here — a menu
		 * whose stored value is now the layout's own first option, a choice in
		 * a pill, and a long label in a narrow card.
		 */
		if (config.id === 'alignment' && config.options !== undefined) {
			const [first] = config.options;
			if (first) {
				config.options = [first, { value: first.value, label: 'Neutral good' }];
			}
		}
		// A total on a text column, which is the misconfiguration the open-row
		// card can actually be given: a total is what it publishes, and a text
		// column has nothing to add up. Only the open card, so the fixed one
		// stays rendered beside it for comparison.
		if (config.openRows === true) {
			config.columns = (config.columns ?? []).map((column) =>
				column.type === undefined || column.type === 'text'
					? { ...column, total: true }
					: column,
			);
		}
		/*
		 * A column formula that will not parse, on the one table the editor views
		 * already open (`state=broken&open=skills`). The message is the longest
		 * of the parser's four, on the narrowest anchor this feature writes — a
		 * `Formula` cell in a column's detail line — which is what makes the
		 * crowded-row question reviewable at all: a message adds a line to a list
		 * row, and a columns list is capped at `20em` of scroll.
		 *
		 * A note-to-self rather than a truncation, because it is the breakage an
		 * author actually leaves behind: the **Function library** describes a
		 * leading `#` as a note to yourself, and a formula field has no such rule,
		 * which is a thing worth learning from the message.
		 *
		 * **It leads the expression rather than trailing it, and that is the
		 * correction a design review forced.** Trailing (`… mod.self #tbd`) the
		 * `#` sat past the end of a 226px cell and the shot showed a message
		 * naming a character that was not on screen — the field clips and reveals
		 * nothing, which is a `docs/BACKLOG.md` § UI row of its own. Leading, the
		 * character the sentence names is the first glyph in the field, so what
		 * the picture shows is the pairing this feature is actually about.
		 */
		if (config.id === 'skills' && config.columns !== undefined) {
			config.columns = config.columns.map((column) =>
				column.type === 'computed'
					? { ...column, formula: '#tbd ability + Training * 2 + mod.self' }
					: column,
			);
		}
		/*
		 * A reset expression that will not parse, on the one component in this
		 * layout whose **Acts on** row is drawn — the Spell list, inside the tab
		 * set, which `editor-reset-column` already opens
		 * (`docs/features/reset-and-modifier-render-validation.md`).
		 *
		 * A *second* binding rather than a rewrite of the first, so the shot holds
		 * both halves of the row at once: an ordinary binding above, and one
		 * carrying the parser's sentence under **Resets to**. `Level` is a number
		 * column with no maximum, so `resetColumns` refuses only `full` on it and
		 * a formula binding is one the editor itself would write.
		 *
		 * Half-typed, and it is the field's own example cut short —
		 * `mod(abilities.CON) *` against the description's
		 * `mod(abilities.CON) * level` — because that is what a formula looks like
		 * for most of the time it is being written, and the message sits directly
		 * under the example it is a truncation of.
		 *
		 * Reached through the tab set, because `tab_spells` is a child: this
		 * function maps the top-level samples, so a branch keyed on the child's own
		 * id would never fire.
		 */
		if (config.id === 'pages' && config.children !== undefined) {
			config.children = config.children.map((child) =>
				child.id === 'tab_spells'
					? {
							...child,
							reset: [
								...(child.reset ?? []),
								{
									trigger: 'Long rest',
									column: 'Level',
									action: 'formula' as const,
									to: 'mod(abilities.CON) *',
								},
							],
						}
					: child,
			);
		}
		// A row key that is not a name, on the card that publishes one. Refused
		// rather than rewritten, because nothing could tell the author what
		// their row had become — so the card has to say so.
		if (sample.config.type === 'table' && config.rows !== undefined) {
			config.rows = config.rows.map((row) =>
				row.key === undefined ? row : { ...row, key: 'passive perception' },
			);
		}
		/*
		 * A body that will not read, which nothing else here produces. Every
		 * breakage above rewrites *config*, so no fenced component's `read` path
		 * had ever been drawn — a section holding something its component cannot
		 * parse is a state the sheet has error text for and no picture of, and it
		 * is exactly the state a hand-edited note arrives in. Found by a review
		 * reading a vault fixture rather than this view, which is the argument for
		 * it being here.
		 *
		 * On the flag, because that card is where the two spellings meet and so
		 * where the wrong sentence is easiest to write: it has to say "not yes or
		 * no" rather than the run's "not a number of marks".
		 */
		let body =
			config.id === 'inspiration' ? '```sheet\nvalue: maybe\n```' : sample.body;
		/*
		 * **The other three fenced components' read errors, one breakage each**, so
		 * three of the four ways `readFenced` refuses a block are on screen and
		 * none of them twice. The fourth, `Section has more than one sheet
		 * block.` and its fix, is not drawn: it is the same two-sentence refusal,
		 * fault then fix, in the same cell, and a second fence is a paste rather
		 * than a retyped value. A
		 * value of the wrong kind is not among
		 * them: Card, Card set and Pool read every value as text and leave the
		 * meaning to the face, so their `read` fails only on the block's shape.
		 *
		 * - **Card set, a line with its colon gone**: `GP 7` in the purse, which
		 *   is what retyping a value by hand leaves. On `currency` rather than
		 *   `abilities`, because a broken Abilities would turn every card reading a
		 *   modifier into `?` and drown the states this view sets out to show; the
		 *   one formula reading the purse, `gold_value`, shows `?` beside it, which
		 *   is the cascade a reader meets and worth having in the frame.
		 * - **Pool, a key written twice**: a second `max:` after a level-up,
		 *   appended rather than edited. On `rolled_health`, the pool whose ceiling
		 *   the character owns, so `max` is a key a player does type, and one
		 *   nothing reads, so the error stays one cell.
		 * - **Card, a fence never closed**: the closing line deleted. On `origin`,
		 *   a keyed card inside a group, because every top-level keyed card already
		 *   carries the `bad:key` config error above and `read` checks the key
		 *   first. `parseCharacter` splits sections with no fence awareness, so in a
		 *   real note this stays one section's failure rather than swallowing the
		 *   next heading.
		 */
		if (config.id === 'currency') body = '```sheet\nCP: 42\nSP: 18\nGP 7\nPP: 1\n```';
		if (config.id === 'rolled_health') body = '```sheet\ncurrent: 14\nmax: 22\nmax: 24\n```';
		/*
		 * **A value the block reads and the card's own rule refuses**, which is not
		 * a read failure and so is none of the four above: a buffer of `2.5`,
		 * hand-typed into the note. `read` takes it as text like every Pool value,
		 * and the card marks it on first paint — the pill's error border and the
		 * sentence under it — without rewriting it
		 * (`docs/features/pool-temp-refuses.md`). On `hit_points`, the one pool
		 * with a buffer; its `current` and `max` are the sample's own.
		 */
		if (config.id === 'hit_points') body = '```sheet\ncurrent: 6\nmax: 9\ntemp: 2.5\n```';
		const children =
			config.id === 'background' && sample.children !== undefined
				? { ...sample.children, origin: '```sheet\norigin: Neverwinter\nnote: guild artisan\n' }
				: sample.children;
		/*
		 * A picture written the way every analogue accepts it and this one refuses:
		 * a bare path. `image.read` cannot fail, so this is refused in `render` like
		 * every other Image failure: the message is in the frame, under the label the
		 * component drew, with the field still there to fix it. Nothing else stages a
		 * body this component holds and will not draw, which is why it is worth
		 * staging — and the message has to carry the fix rather than the fault:
		 * "Write the picture as an embed" plus the syntax.
		 *
		 * On the portrait alone. Breaking every Image sample would put one error
		 * across the whole row on a view whose whole job is the states side by side,
		 * and the rest are already showing states nothing else can: two sizing pairs,
		 * a file that scales up, an unresolvable target, and a file the browser will
		 * not draw. Those last two are *populated* samples on purpose — every Image
		 * failure is render-time now, and what separates them is that they need a
		 * target the vault answers for rather than a body rewritten here, so they
		 * belong beside the working pictures.
		 */
		if (config.id === 'portrait') body = '\nSildar Hallwinter.png\n';
		/*
		 * The *other* refusal, and the one whose copy is worth looking at: a
		 * web address, refused by policy rather than by syntax (SPEC §4.2). At 200
		 * characters with a real URL in it, it is five times the bare-path message
		 * and the longest user-facing string either of these two components has —
		 * so it is the one most likely to overflow the box it lands in, and until
		 * this sample existed nothing drew it anywhere.
		 *
		 * On `symbol` because that is the **tightest** image frame here, two columns
		 * by three rows: the longest message in the smallest box is the pairing
		 * worth a picture. It also draws a second thing worth confirming — `symbol`
		 * sets `hideLabel`, so the *component* prefixes its own message with the
		 * label, which is the only case in which any of these messages is prefixed:
		 * with no heading drawn, the prefix is the only name on screen.
		 */
		if (config.id === 'symbol') body = '\n![[https://example.com/portrait.png]]\n';
		/*
		 * The two refusals a component makes of a section another one left
		 * (`docs/features/new-component-adopts-retained-section.md` §1): a Rich text
		 * section holding a Card's fence, and an Image section holding more than one
		 * line. Both replace the whole cell, so the message stands in place of the
		 * component, prefixed with its label and with no heading or box drawn, as
		 * every failed read is (`docs/UI.md` §10), and both are two sentences long — the second being the route out
		 * — which is what has to wrap inside the cell rather than be trusted to.
		 *
		 * On `appearance` and `sigil` because neither is carrying a state nothing
		 * else shows here: `backstory` beside the first is the working prose block
		 * and `crest` and `symbol` beside the second are the sizing pair. `sigil` is
		 * the tighter of the two, two columns by three rows, so the longer message
		 * lands in the narrower box.
		 */
		if (config.id === 'appearance') body = '```sheet\nvalue: 15\nnote: chain mail\n```\n';
		if (config.id === 'sigil') body = '\n| Name | Qty |\n|---|---|\n| [[Rope]] | 1 |\n';
		/*
		 * A passport's own error state, which is the one thing neither Image nor a
		 * fenced card can show: **two halves, two rules, and never both at once**.
		 * The picture is refused in the frame — Image's rule, since the picture is
		 * Image's kind of data — while the name and every field stay live, which is
		 * the arrangement the spec's Error state section describes and nothing else
		 * on this view draws.
		 *
		 * **`![](…)` rather than a bare path, and the difference is a decision this
		 * component makes that Image does not.** Image's whole body is its value, so
		 * a bare `Sildar Hallwinter.png` there is a value it holds and refuses. Here
		 * the picture is one *line* beside a fence, found by looking like an embed —
		 * so a bare path is prose, which SPEC §10 says is preserved and never drawn,
		 * and staging one here photographs an empty frame rather than a refusal.
		 * Markdown's own local image form is embed-like, holds the same fix, and is
		 * what this frame therefore has to say something about.
		 *
		 * The read-failure half is deliberately not staged: it is `.sheetsmith-error`
		 * in the cell with nothing else drawn, which is Card's rule and already
		 * photographed on `inspiration` above. Staging it here would replace the
		 * face with the same message a second time and take the refusal-in-the-frame
		 * shot away with it.
		 */
		if (config.id === 'header' && body !== null) {
			body = body.replace(
				'![[Sildar Hallwinter.png]]',
				'![](Sildar Hallwinter.png)',
			);
		}
		/*
		 * **A Record set's two failure surfaces, which nothing drew.** A design
		 * review found `state=broken` rendering all three lists pixel-identical to
		 * the populated view apart from one glyph — so the per-record problem line,
		 * this component's most distinctive failure design and its stated departure
		 * from Table, and all eleven configuration errors were unphotographed. UI
		 * §11 asks for an error state as well as an empty one.
		 *
		 * They are put on *different* subjects on purpose, because they are the two
		 * halves of the departure and the whole point is that they do not look
		 * alike: `traits` keeps rendering every record and marks the one whose fence
		 * will not read, while `spells` refuses outright, which is a configuration
		 * error and the one case where `read` fails at all. One on each is also what
		 * keeps this view from showing one message twice, which is the narrowing the
		 * card errors above already record.
		 */
		if (config.id === 'traits' && body !== null) {
			// A hand-typed line inside one record's fence, which is the state a note
			// arrives in and the state the per-record problem line exists for.
			body = body.replace('Uses: 1 / 3\nAttuned: no', 'Uses: 1 / 3\nnot an entry');
		}
		if (config.id === 'spells') {
			// The type this component refuses, which is also what a field added in
			// the editor and not yet typed would be.
			config.fields = [{ key: 'Notes', type: 'text' }];
		}
		return { config, body, children };
	});
}

/*
 * What the clipboard holds for the pane's `paste=` option
 * (`docs/features/component-copy-paste.md` §10): copies made in *another*
 * layout, as a reader would paste one in from elsewhere. A copy from this
 * layout is not a fixture — `paste=<id>:self` has the pane make it, through its
 * own Mod+C, so what is pasted is exactly what a copy writes.
 *
 * The fingerprint names no file on purpose: anything that is not this pane's
 * own is another layout, which is the case these exist to show.
 */
const ELSEWHERE = { layout: '5e 2014', fingerprint: 'harness0' };

/**
 * A hit-dice Track from a 2014 layout, built to give the five-thing notice. Its
 * id and label are ones this layout does not hold, so the paste keeps them. Its
 * `long rest` binding recovers half by formula; it reads `hit_points`, which
 * this layout publishes for something else, and `con_mod`, which it does not;
 * it calls `mod`, which this layout defines differently; and a modifier
 * definition in its source changes it.
 */
function hitDiceCopy(): string {
	return encodeComponentCopy({
		from: ELSEWHERE,
		component: {
			id: 'recovery_dice',
			type: 'track',
			label: 'Recovery dice',
			position: { col: 1, row: 1, width: 4, height: 1 },
			count: 'max(1, floor(hit_points / 8) + mod(con_mod))',
			reset: [{ trigger: 'long rest', action: 'formula', to: 'floor(recovery_dice / 2)' }],
		} as unknown as ComponentConfig,
		context: {
			functions: { mod: 'mod(score) = floor(score / 2) - 5' },
			definitions: [{ name: 'Ring of resilience', targets: ['Recovery dice'] }],
		},
	});
}

/** A leaf reading more than five names nothing here has: the count form. */
function manyCopy(): string {
	return encodeComponentCopy({
		from: ELSEWHERE,
		component: {
			id: 'carrying',
			type: 'card',
			label: 'Carrying capacity',
			position: { col: 1, row: 1, width: 2, height: 1 },
			derived: 'str_score * 15 + size_bonus + pack_bonus + belt_bonus + mule_bonus + lift_bonus',
		} as unknown as ComponentConfig,
		context: { functions: {}, definitions: [] },
	});
}

/** A Pool from elsewhere, for Paste configuration onto a Track: the refusal. */
function poolCopy(): string {
	return encodeComponentCopy({
		from: ELSEWHERE,
		component: {
			id: 'stamina',
			type: 'pool',
			label: 'Stamina',
			position: { col: 1, row: 1, width: 4, height: 1 },
			max: '10',
		} as unknown as ComponentConfig,
		context: { functions: {}, definitions: [] },
	});
}

/** The fixtures `paste=<id>:<fixture>` names, as the clipboard text itself. */
export const CLIPBOARD_FIXTURES: Readonly<Record<string, () => string>> = {
	'hit-dice': hitDiceCopy,
	many: manyCopy,
	pool: poolCopy,
};

/**
 * **The add control pinned to the foot of the card**
 * (`docs/features/table-add-row-pinned-bottom.md`), and every state the spec's
 * acceptance section names, on a sheet of its own.
 *
 * A state rather than a change to `SAMPLES`: the populated sheet's tables sit
 * beside cards that never make their row taller than the rows, which is exactly
 * the case the feature is *not* visible in. A control pinned to the bottom of a
 * cell can only be seen in a cell taller than its rows, and a Table has no
 * placement floor, so the height here comes from a tall neighbour (a Rich text
 * block, whose floor is its placement) that stretches the grid row.
 *
 * Rows 1-3, a tall band (each Table spans all three, so its cell is taller than its rows): an open Table with totals, an open Table without, a closed
 * Table (which must not move) and the tall neighbour. Row 4: the same two open
 * Tables with more rows than the placement. Rows 5-8: Record set with few records
 * in a tall placement, one with many in a short one, and an empty open Table.
 * Row 9: a wide open Table, for the sideways scroll.
 */
export function pinnedAddSamples(): Sample[] {
	const table = (
		id: string,
		label: string,
		position: { col: number; row: number; width: number; height: number },
		extra: Record<string, unknown>,
		body: string | null,
	): Sample => ({
		config: {
			id,
			type: 'table',
			label,
			position,
			rowHeader: 'Item',
			columns: [
				{ key: 'Qty', type: 'number' },
				{ key: 'Weight', type: 'number', total: extra.total === true },
			],
			...(extra.config as object),
		} as ComponentConfig,
		body,
	});
	const rows = (count: number) =>
		[
			'| Item | Qty | Weight |',
			'| --- | --- | --- |',
			...Array.from(
				{ length: count },
				(_, i) => `| Thing ${i + 1} | ${i + 1} | ${i + 2} |`,
			),
		].join('\n');
	const records = (count: number) =>
		[
			'',
			...Array.from({ length: count }, (_, i) =>
				[`### Spell ${i + 1}`, '```sheet', `Level: ${i % 9}`, '```', 'A line of prose.', ''].join('\n'),
			),
		].join('\n');
	return [
		table('tall_totals', 'Tall with totals', { col: 1, row: 1, width: 3, height: 3 }, { total: true, config: { openRows: true } }, rows(2)),
		table('tall_plain', 'Tall without totals', { col: 4, row: 1, width: 3, height: 3 }, { config: { openRows: true } }, rows(2)),
		table('tall_closed', 'Closed in a tall cell', { col: 7, row: 1, width: 3, height: 3 }, { total: true, config: { rows: [{ label: 'Rope' }, { label: 'Torch' }] } }, rows(2)),
		{
			config: {
				id: 'tall_neighbour',
				type: 'rich-text',
				label: 'Tall neighbour',
				position: { col: 10, row: 1, width: 3, height: 3 },
			},
			body: '\nThis block makes its grid row tall, which is the only thing it is for.\n',
		},
		table('many_totals', 'Many with totals', { col: 1, row: 4, width: 6, height: 1 }, { total: true, config: { openRows: true } }, rows(9)),
		table('many_plain', 'Many without totals', { col: 7, row: 4, width: 6, height: 1 }, { config: { openRows: true } }, rows(9)),
		{
			config: {
				id: 'few_records',
				type: 'record-set',
				label: 'Few records, tall',
				position: { col: 1, row: 5, width: 4, height: 4 },
				recordName: 'Spell',
				fields: [{ key: 'Level', type: 'number', max: 9 }],
			} as ComponentConfig,
			body: records(2),
		},
		{
			config: {
				id: 'many_records',
				type: 'record-set',
				label: 'Many records, short',
				position: { col: 5, row: 5, width: 4, height: 3 },
				recordName: 'Spell',
				fields: [{ key: 'Level', type: 'number', max: 9 }],
			} as ComponentConfig,
			body: records(9),
		},
		table('empty_open', 'Empty and open', { col: 9, row: 5, width: 4, height: 4 }, { config: { openRows: true } }, null),
		{
			config: {
				id: 'wide_open',
				type: 'table',
				label: 'Wide, scrolls sideways',
				position: { col: 1, row: 9, width: 12, height: 1 },
				rowHeader: 'Item',
				openRows: true,
				columns: [
					{ key: 'Qty', type: 'number' },
					{ key: 'Weight', type: 'number', total: true },
					{ key: 'Value', type: 'text' },
					{ key: 'Source', type: 'text' },
					{ key: 'Notes', type: 'text' },
					{ key: 'Where kept', type: 'text' },
				],
			} as ComponentConfig,
			body: [
				'| Item | Qty | Weight | Value | Source | Notes | Where kept |',
				'| --- | --- | --- | --- | --- | --- | --- |',
				'| Rope | 1 | 10 | 1 gp | the cart | fifty feet of hempen rope | pack |',
				'| Lantern | 1 | 2 | 5 gp | the market | bullseye, with a spare shutter | belt |',
			].join('\n'),
		},
	];
}

/**
 * **A Record set's groups** (`docs/features/record-set-groups.md`), on a sheet of
 * their own, so that the one measurement the feature owes — that a collapse moves
 * nothing outside the list — has neighbours above, below and beside the list to
 * move.
 *
 * A state rather than a change to `SAMPLES`, on `pinnedAddSamples`' own argument:
 * the populated sheet is every component's own reading, and what this one is for
 * is a handful of grouped lists whose records are chosen to meet every rule the
 * spec names. Row 1: a Card over each of the two grouped lists. Rows 2-5: Class
 * features (a level key drawn as a dropdown in the opened record, the class case)
 * four columns wide, Grouped spells (a number key under the strip) six wide, and
 * a Card beside them. Row 6: a Pool under each. Row 7: Spells by name (a level
 * key with names, so a header says `Cantrip`) and the two bad keys. Row 10: a Tab
 * set holding a grouped list, for a collapse inside a container.
 *
 * Class features holds the seven records the spec's fixture names: three Fighter,
 * two Wizard, one with no `Class` entry (Unassigned), one with `Class: 9`, past
 * the list, which lands in Other. One has a body and one has no fence.
 */
export function recordGroupSamples(): Sample[] {
	const record = (name: string, fence: string[] | null, prose = ''): string =>
		[
			`### ${name}`,
			...(fence === null ? [] : ['```sheet', ...fence, '```']),
			prose,
			'',
		].join('\n');
	const card = (
		id: string,
		label: string,
		position: { col: number; row: number; width: number; height: number },
		key: string,
		value: string,
	): Sample => ({
		config: { id, type: 'card', label, position, key } as ComponentConfig,
		body: `\`\`\`sheet\n${key}: ${value}\n\`\`\``,
	});
	const pool = (
		id: string,
		label: string,
		position: { col: number; row: number; width: number; height: number },
	): Sample => ({
		config: { id, type: 'pool', label, position, max: '10' } as ComponentConfig,
		body: '```sheet\ncurrent: 6\nmax: 10\n```',
	});
	const spellFields = [
		{ key: 'Level', type: 'number' },
		{ key: 'Prepared', type: 'toggle' },
	];
	const spells = [
		['Light', '0'],
		['Mage Hand', '0'],
		['Shield', '1'],
		['Sleep', '1'],
		['Fireball', '3'],
		['Counterspell', '03'],
		['Wish', 'two'],
		['Blank', ''],
	];
	const spellBody = (rows: string[][]): string =>
		[
			'',
			...rows.map(([name, level], at) =>
				record(name as string, [`Level: ${level}`, `Prepared: ${at % 2 === 0 ? 'yes' : 'no'}`], 'A line of prose.'),
			),
		].join('\n');
	const classFields = [
		{
			key: 'Class',
			type: 'level',
			levels: ['Unassigned', 'Fighter', 'Wizard', 'Cleric'],
			input: 'select',
			placement: 'body',
		},
		{ key: 'Uses', type: 'number', max: 3 },
	];
	return [
		card('groups_above_features', 'Above features', { col: 1, row: 1, width: 4, height: 1 }, 'AC', '16'),
		card('groups_above_spells', 'Above spells', { col: 5, row: 1, width: 6, height: 1 }, 'DC', '14'),
		{
			config: {
				id: 'class_features',
				type: 'record-set',
				label: 'Class features',
				position: { col: 1, row: 2, width: 4, height: 4 },
				recordName: 'Feature',
				groupBy: 'Class',
				fields: classFields,
			} as ComponentConfig,
			body: [
				'',
				record('Second Wind', ['Class: 1', 'Uses: 2'], 'A bonus action: regain 1d10 plus your level in hit points.'),
				record('Fireball', ['Class: 2', 'Uses: 1']),
				record('Action Surge', ['Class: 1', 'Uses: 1']),
				record('Lucky', ['Uses: 3']),
				record('Old homebrew', ['Class: 9', 'Uses: 0']),
				record('Arcane Recovery', ['Class: 2', 'Uses: 1']),
				record('Fighting Style', null),
			].join('\n'),
		},
		{
			config: {
				id: 'grouped_spells',
				type: 'record-set',
				label: 'Grouped spells',
				position: { col: 5, row: 2, width: 6, height: 4 },
				recordName: 'Spell',
				fieldHeadings: true,
				groupBy: 'Level',
				fields: spellFields,
			} as ComponentConfig,
			body: spellBody(spells),
		},
		card('groups_beside', 'Beside', { col: 11, row: 2, width: 2, height: 4 }, 'XP', '300'),
		pool('groups_below_features', 'Below features', { col: 1, row: 6, width: 4, height: 1 }),
		pool('groups_below_spells', 'Below spells', { col: 5, row: 6, width: 6, height: 1 }),
		{
			config: {
				id: 'spells_by_name',
				type: 'record-set',
				label: 'Spells by name',
				position: { col: 1, row: 7, width: 6, height: 3 },
				recordName: 'Spell',
				groupBy: 'Level',
				fields: [
					{
						key: 'Level',
						type: 'level',
						levels: ['Cantrip', '1st', '2nd', '3rd'],
						input: 'select',
					},
					{ key: 'Prepared', type: 'toggle' },
				],
			} as ComponentConfig,
			body: spellBody([
				['Light', '0'],
				['Shield', '1'],
				['Misty Step', '2'],
				['Fireball', '3'],
				['Mage Hand', '0'],
			]),
		},
		{
			config: {
				id: 'bad_group_missing',
				type: 'record-set',
				label: 'Group by nothing',
				position: { col: 7, row: 7, width: 3, height: 3 },
				recordName: 'Spell',
				groupBy: 'Nope',
				fields: spellFields,
			} as ComponentConfig,
			body: spellBody([
				['Light', '0'],
				['Shield', '1'],
			]),
		},
		{
			config: {
				id: 'bad_group_toggle',
				type: 'record-set',
				label: 'Group by a toggle',
				position: { col: 10, row: 7, width: 3, height: 3 },
				recordName: 'Spell',
				groupBy: 'Prepared',
				fields: spellFields,
			} as ComponentConfig,
			body: spellBody([
				['Light', '0'],
				['Shield', '1'],
			]),
		},
		{
			config: {
				id: 'grouped_tabs',
				type: 'tab-set',
				label: 'Grouped tabs',
				position: { col: 1, row: 10, width: 8, height: 4 },
				children: [
					{
						id: 'grouped_tab_one',
						type: 'group',
						label: 'Features tab',
						position: { col: 1, row: 1, width: 8, height: 4 },
						children: [
							{
								id: 'tabbed_features',
								type: 'record-set',
								label: 'Tabbed features',
								position: { col: 1, row: 1, width: 8, height: 4 },
								recordName: 'Feature',
								groupBy: 'Class',
								fields: classFields,
							},
						],
					},
					{
						id: 'grouped_tab_two',
						type: 'group',
						label: 'Notes tab',
						position: { col: 1, row: 1, width: 8, height: 1 },
						children: [
							{
								id: 'tabbed_note',
								type: 'rich-text',
								label: 'Tabbed note',
								position: { col: 1, row: 1, width: 8, height: 1 },
							},
						],
					},
				],
			} as unknown as ComponentConfig,
			body: null,
			children: {
				tabbed_features: [
					'',
					record('Second Wind', ['Class: 1', 'Uses: 1']),
					record('Fireball', ['Class: 2', 'Uses: 1']),
					record('Action Surge', ['Class: 1', 'Uses: 1']),
				].join('\n'),
				tabbed_note: '\nA second tab, so this is a real tab set.\n',
			},
		},
	];
}

/**
 * **A Record set grouped by what the player types**
 * (`docs/features/free-text-group-key.md`), on a sheet of its own for the reason
 * `recordGroupSamples` has one: the measurement the feature owes, that a collapse
 * moves nothing outside the list, needs neighbours above, below and beside it.
 *
 * Row 1: a Card over each of the two lists. Rows 2-5: Homebrew features, four
 * columns wide, whose key is a text field on the summary line, over the eight
 * records the spec names (three Fighter, two Blood Hunter of which one is spelled
 * `blood hunter`, one Wizard, one blank, one `Other`), and Homebrew strip, six
 * wide with the strip of field names over a text column and the odd values a
 * hand-edited note can hold (a colon, a link, ninety characters). Row 6: a Pool
 * under each. Row 7: Homebrew in the body (the key inside the opened record), and
 * the two configurations that drew an error until a record could hold any text
 * field (`docs/features/record-set-text-fields.md`): a text field with no Group
 * by, and a key beside a second text field. Row 10: a Tab set holding a
 * text-keyed list.
 */
export function textGroupSamples(): Sample[] {
	const record = (name: string, fence: string[] | null, prose = ''): string =>
		[
			`### ${name}`,
			...(fence === null ? [] : ['```sheet', ...fence, '```']),
			prose,
			'',
		].join('\n');
	const card = (
		id: string,
		label: string,
		position: { col: number; row: number; width: number; height: number },
		key: string,
		value: string,
	): Sample => ({
		config: { id, type: 'card', label, position, key } as ComponentConfig,
		body: `\`\`\`sheet\n${key}: ${value}\n\`\`\``,
	});
	const pool = (
		id: string,
		label: string,
		position: { col: number; row: number; width: number; height: number },
	): Sample => ({
		config: { id, type: 'pool', label, position, max: '10' } as ComponentConfig,
		body: '```sheet\ncurrent: 6\nmax: 10\n```',
	});
	const features = [
		['Hunter\'s Bane', 'Blood Hunter', '1'],
		['Second Wind', 'Fighter', '2'],
		['Crimson Rite', 'blood hunter', '1'],
		['Action Surge', 'Fighter', '1'],
		['Arcane Recovery', 'Wizard', '1'],
		['Lucky', '', '3'],
		['Fighting Style', 'Fighter', ''],
		['Odd one', 'Other', '0'],
	];
	const featureBody = [
		'',
		...features.map(([name, klass, uses]) =>
			record(
				name as string,
				[...(klass === '' ? [] : [`Class: ${klass}`]), ...(uses === '' ? [] : [`Uses: ${uses}`])],
				'A line of prose.',
			),
		),
	].join('\n');
	// Ninety characters exactly, the spec's hand-edited case.
	const longName = 'The Order of the Seventh Lantern and the Wandering Keepers of the Hollow Archive and Halls';
	const stripFields = [{ key: 'Class' }, { key: 'Prepared', type: 'toggle' }];
	return [
		card('text_above_features', 'Above features', { col: 1, row: 1, width: 4, height: 1 }, 'AC', '16'),
		card('text_above_strip', 'Above strip', { col: 5, row: 1, width: 6, height: 1 }, 'DC', '14'),
		{
			config: {
				id: 'homebrew_features',
				type: 'record-set',
				label: 'Homebrew features',
				position: { col: 1, row: 2, width: 4, height: 4 },
				recordName: 'Feature',
				groupBy: 'Class',
				fields: [{ key: 'Class' }, { key: 'Uses', type: 'number', max: 3 }],
			} as ComponentConfig,
			body: featureBody,
		},
		{
			config: {
				id: 'homebrew_strip',
				type: 'record-set',
				label: 'Homebrew strip',
				position: { col: 5, row: 2, width: 6, height: 4 },
				recordName: 'Feature',
				fieldHeadings: true,
				groupBy: 'Class',
				fields: stripFields,
			} as ComponentConfig,
			body: [
				'',
				record('Sunblade', ['Class: [[Sunblade]]', 'Prepared: yes']),
				record('Colon', ['Class:   Blood: Hunter  ', 'Prepared: no']),
				record('Ninety', [`Class: ${longName}`, 'Prepared: yes']),
				record('Fireball', ['Class: Wizard', 'Prepared: no']),
				record('Shield', ['Class: wizard', 'Prepared: yes']),
				record('Cantrip', ['Prepared: no']),
			].join('\n'),
		},
		card('text_beside', 'Beside', { col: 11, row: 2, width: 2, height: 4 }, 'XP', '300'),
		pool('text_below_features', 'Below features', { col: 1, row: 6, width: 4, height: 1 }),
		pool('text_below_strip', 'Below strip', { col: 5, row: 6, width: 6, height: 1 }),
		{
			config: {
				id: 'homebrew_body',
				type: 'record-set',
				label: 'Homebrew in the body',
				position: { col: 1, row: 7, width: 6, height: 3 },
				recordName: 'Feature',
				groupBy: 'Class',
				fields: [{ key: 'Class', placement: 'body' }, { key: 'Uses', type: 'number', max: 3 }],
			} as ComponentConfig,
			body: [
				'',
				record('Hunter\'s Bane', ['Class: Blood Hunter', 'Uses: 1'], 'Sets a mark on one creature you can see.'),
				record('Crimson Rite', ['Class: Blood Hunter', 'Uses: 2']),
				record('Second Wind', ['Class: Fighter', 'Uses: 1']),
				record('Action Surge', ['Class: Fighter', 'Uses: 1']),
				record('Lucky', ['Uses: 3']),
			].join('\n'),
		},
		{
			config: {
				id: 'bad_text_plain',
				type: 'record-set',
				label: 'Text, ungrouped',
				position: { col: 7, row: 7, width: 3, height: 3 },
				recordName: 'Feature',
				fields: [{ key: 'Class' }],
			} as ComponentConfig,
			body: record('Second Wind', ['Class: Fighter']),
		},
		{
			config: {
				id: 'bad_text_second',
				type: 'record-set',
				label: 'A key and a second text field',
				position: { col: 10, row: 7, width: 3, height: 3 },
				recordName: 'Feature',
				groupBy: 'Class',
				fields: [{ key: 'Class' }, { key: 'Subclass' }],
			} as ComponentConfig,
			body: record('Second Wind', ['Class: Fighter', 'Subclass: Champion']),
		},
		{
			config: {
				id: 'text_tabs',
				type: 'tab-set',
				label: 'Text tabs',
				position: { col: 1, row: 10, width: 8, height: 4 },
				children: [
					{
						id: 'text_tab_one',
						type: 'group',
						label: 'Features tab',
						position: { col: 1, row: 1, width: 8, height: 4 },
						children: [
							{
								id: 'text_tabbed_features',
								type: 'record-set',
								label: 'Tabbed features',
								position: { col: 1, row: 1, width: 8, height: 4 },
								recordName: 'Feature',
								groupBy: 'Class',
								fields: [{ key: 'Class' }, { key: 'Uses', type: 'number', max: 3 }],
							},
						],
					},
					{
						id: 'text_tab_two',
						type: 'group',
						label: 'Notes tab',
						position: { col: 1, row: 1, width: 8, height: 1 },
						children: [
							{
								id: 'text_tabbed_note',
								type: 'rich-text',
								label: 'Tabbed note',
								position: { col: 1, row: 1, width: 8, height: 1 },
							},
						],
					},
				],
			} as unknown as ComponentConfig,
			body: null,
			children: {
				text_tabbed_features: [
					'',
					record('Second Wind', ['Class: Fighter', 'Uses: 1']),
					record('Fireball', ['Class: Wizard', 'Uses: 1']),
					record('Action Surge', ['Class: fighter', 'Uses: 1']),
				].join('\n'),
				text_tabbed_note: '\nA second tab, so this is a real tab set.\n',
			},
		},
	];
}

/**
 * **Text fields on a record** (`docs/features/record-set-text-fields.md`): five
 * lists, each a different case, on a sheet of their own.
 *
 * Rows 1-4: Spells, grouped by a numeric Level, with three plain text fields
 * and a toggle, over the hand-edited values the spec names (a blank Duration,
 * `Range: [[Self]]`, ninety characters, `1 hour: see below`). Rows 5-8: Spells
 * headed, the same three under the strip with Prepared. Rows 9-11: Two headed,
 * Range and Duration alone under the strip, the list that broke at 424, six
 * columns wide so its threshold can be crossed; and Skills, a ring and a
 * Specialty, four wide. Rows 12-14: Material components, three toggles on the
 * line and a long Material placed in the body.
 */
export function textFieldSamples(): Sample[] {
	const record = (name: string, fence: string[], prose = ''): string =>
		[`### ${name}`, '```sheet', ...fence, '```', prose, ''].join('\n');
	// Ninety characters exactly, the spec's long hand-edited Duration.
	const longDuration =
		'Until dispelled, or until the caster takes a long rest or a short rest, whichever is first';
	const spells = [
		record('Bless', ['Level: 1', 'Casting time: 1 action', 'Range: 30 feet', 'Duration: 1 minute', 'Concentration: yes']),
		record('Shield', ['Level: 1', 'Casting time: 1 reaction', 'Range: Self', 'Duration: 1 round', 'Concentration: no']),
		record('Fireball', ['Level: 3', 'Casting time: 1 action', 'Range: 150 feet', 'Duration: Instantaneous', 'Concentration: no']),
		record('Mage Armour', ['Level: 1', 'Casting time: 1 action', 'Range: Touch', 'Duration: ', 'Concentration: no']),
		record('Misty Step', ['Level: 2', 'Casting time: 1 bonus action', 'Range: [[Self]]', 'Duration: Instantaneous', 'Concentration: no']),
		record('Arcane Lock', ['Level: 2', 'Casting time: 1 action', 'Range: Touch', `Duration: ${longDuration}`, 'Concentration: no']),
		record('Detect Magic', ['Level: 1', 'Casting time: 1 action', 'Range: Self', 'Duration: 1 hour: see below', 'Concentration: yes']),
	];
	const headedSpells = (prepared: boolean): string[] =>
		spells.slice(0, 4).map((one) =>
			one
				.replace(/Level: \d\n/, '')
				.replace(/Concentration: (yes|no)/, prepared ? 'Prepared: $1' : ''),
		);
	return [
		{
			config: {
				id: 'text_spells',
				type: 'record-set',
				label: 'Spells',
				position: { col: 1, row: 1, width: 12, height: 4 },
				recordName: 'Spell',
				groupBy: 'Level',
				fields: [
					{ key: 'Level', type: 'number', max: 9 },
					{ key: 'Casting time' },
					{ key: 'Range' },
					{ key: 'Duration' },
					{ key: 'Concentration', type: 'toggle' },
				],
			} as ComponentConfig,
			body: ['', ...spells].join('\n'),
		},
		{
			config: {
				id: 'text_spells_headed',
				type: 'record-set',
				label: 'Spells, headed',
				position: { col: 1, row: 5, width: 12, height: 4 },
				recordName: 'Spell',
				fieldHeadings: true,
				fields: [
					{ key: 'Casting time' },
					{ key: 'Range' },
					{ key: 'Duration' },
					{ key: 'Prepared', type: 'toggle' },
				],
			} as ComponentConfig,
			body: ['', ...headedSpells(true)].join('\n'),
		},
		{
			config: {
				id: 'text_two_headed',
				type: 'record-set',
				label: 'Two headed',
				position: { col: 1, row: 9, width: 6, height: 3 },
				recordName: 'Spell',
				fieldHeadings: true,
				fields: [{ key: 'Range' }, { key: 'Duration' }],
			} as ComponentConfig,
			body: [
				'',
				...headedSpells(false).map((one) =>
					one.replace(/Casting time: [^\n]*\n/, '').replace(/\n\n```/, '\n```'),
				),
			].join('\n'),
		},
		{
			config: {
				id: 'text_skills',
				type: 'record-set',
				label: 'Skills',
				position: { col: 7, row: 9, width: 4, height: 3 },
				recordName: 'Skill',
				fields: [
					{ key: 'Rank', type: 'level', levels: ['Untrained', 'Trained', 'Expert'] },
					{ key: 'Specialty' },
				],
			} as ComponentConfig,
			body: [
				'',
				record('Athletics', ['Rank: 1', 'Specialty: Climbing']),
				record('Performance', ['Rank: 2', 'Specialty: Lute']),
				record('Stealth', ['Rank: 0', 'Specialty: ']),
				record('Arcana', ['Rank: 1', 'Specialty: Planar lore']),
				record('Survival', ['Rank: 0', 'Specialty: Tracking']),
			].join('\n'),
		},
		{
			config: {
				id: 'text_material',
				type: 'record-set',
				label: 'Material components',
				position: { col: 1, row: 12, width: 8, height: 3 },
				recordName: 'Spell',
				fields: [
					{ key: 'V', type: 'toggle' },
					{ key: 'S', type: 'toggle' },
					{ key: 'M', type: 'toggle' },
					{ key: 'Material', placement: 'body' },
				],
			} as ComponentConfig,
			body: [
				'',
				record('Revivify', ['V: yes', 'S: yes', 'M: yes', 'Material: a diamond worth at least 300 gp, which the spell consumes'], 'You touch a creature that has died within the last minute.'),
				record('Identify', ['V: yes', 'S: yes', 'M: yes', 'Material: a pearl worth at least 100 gp and an owl feather']),
				record('Shield', ['V: yes', 'S: yes', 'M: no', 'Material: ']),
			].join('\n'),
		},
	];
}

/**
 * The definitions the `notes` state adds ahead of the layout's own
 * (`docs/features/modifier-notes.md`), so the editor's Modifiers list opens on a
 * note-bearing change inside the frame `editor-notes` captures (the editor
 * alone, 2600px tall, which reaches the third of these).
 *
 * Two note-only definitions, which the sheet's rows enrol in, and one carrying
 * an amount *and* a note, which nothing enrols in: it exists so the change line
 * draws its **Note** field beside a filled **Amount**.
 */
/**
 * The definition a `modifier-states` sheet enrols in by name: Cat Form, which
 * makes the druid proficient in Stealth and trained in Endurance through each
 * row's level rather than its number (`docs/features/non-number-modifiers.md`).
 * Ahead of the layout's own, so the editor opens on a change aimed at a state.
 */
export const STATE_DEFINITIONS = [
	{
		name: 'Cat Form',
		changes: [
			{ target: 'skills.stealth', column: 'Training', operator: 'upgrade', amount: '1' },
			{ target: 'checks.endurance', column: 'Prof', operator: 'upgrade', amount: '1' },
		],
	},
];

/**
 * Rings a modifier set (`docs/features/non-number-modifiers.md`), on each of the
 * three components that draw one: a skills Table and a Roster band where one ring
 * is raised by At least, one is already higher, one is set by Sets and one is
 * refused, beside one nothing reaches, and a flag Track turned on by a push.
 *
 * `cycle` is one Stealth ring alone, stored Untrained under Cat Form's At least
 * Proficient, for the three presses the cycle shots take one at a time.
 */
export function modifierStatesSamples(variant: 'all' | 'cycle' = 'all'): Sample[] {
	const cycle = variant === 'cycle';
	const skillRows = cycle
		? [{ label: 'Stealth', key: 'stealth', values: { ability: 'abilities.DEX' } }]
		: [
				{ label: 'Stealth', key: 'stealth', values: { ability: 'abilities.DEX' } },
				{ label: 'Arcana', key: 'arcana', values: { ability: 'abilities.INT' } },
				{ label: 'Athletics', key: 'athletics', values: { ability: 'abilities.STR' } },
				{ label: 'Perception', key: 'perception', values: { ability: 'abilities.WIS' } },
				{ label: 'Insight', key: 'insight', values: { ability: 'abilities.WIS' } },
				{ label: 'Investigation', key: 'investigation', values: { ability: 'abilities.INT' } },
				{ label: 'Medicine', key: 'medicine', values: { ability: 'abilities.WIS' } },
			];
	const skillBody = cycle
		? ['| Skill | Training | Bonus |', '| --- | --- | --- |', '| Stealth | 0 | |']
		: [
				'| Skill | Training | Bonus |',
				'| --- | --- | --- |',
				'| Stealth | 0 | |',
				'| Arcana | 2 | |',
				'| Athletics | 0 | |',
				'| Perception | 1 | |',
				'| Insight | 1 | |',
				// Stored Proficient, set to Expertise.
				'| Investigation | 1 | |',
				// Stored Expertise, set to Proficient.
				'| Medicine | 2 | |',
			];
	const parts = cycle
		? [['Cat Form', 'Cat Form']]
		: [
				['Cat Form', 'Cat Form'],
				['Scholar', 'skills.arcana >= 1 in Training; checks.concentration >= 1 in Prof'],
				// Insight's ring and its Total both: the Roster row's one door carries both.
				['Bulls strength', 'skills.athletics = 2 in Training; checks.insight = 1 in Prof; checks.insight += 1'],
				['Cursed eye', 'skills.perception = 3 in Training; checks.medicine = 2 in Prof'],
				['Heroism', 'inspiration = true'],
				['Lore', 'skills.investigation = 2 in Training'],
				['Clumsy hands', 'skills.medicine = 1 in Training'],
				['Legend', 'ranks.athletics = 4 in Rank; ranks.stealth = 4 in Rank; ranks.thievery = 4 in Rank'],
			];
	return [
		{
			config: {
				id: 'abilities',
				type: 'card-set',
				label: 'Abilities',
				position: { col: 1, row: 1, width: 12, height: 1 },
				entries: [
					{ key: 'STR', name: 'Strength' },
					{ key: 'DEX', name: 'Dexterity' },
					{ key: 'INT', name: 'Intelligence' },
					{ key: 'WIS', name: 'Wisdom' },
				],
				derived: 'mod(value + mod.self)',
			} as ComponentConfig,
			body: '```sheet\nSTR: 10\nDEX: 14\nINT: 12\nWIS: 16\n```',
		},
		{
			config: {
				id: 'skills',
				type: 'table',
				label: 'Skills',
				position: { col: 1, row: 2, width: 6, height: 2 },
				rowHeader: 'Skill',
				namePosition: 1,
				columns: [
					{
						key: 'Training',
						hideHeading: true,
						type: 'level',
						levels: ['Untrained', 'Proficient:', 'Expertise:E'],
					},
					{
						key: 'Bonus',
						type: 'computed',
						formula: 'ability + Training * 2 + mod.self',
						signed: true,
						publish: true,
					},
				],
				rows: skillRows,
			} as ComponentConfig,
			body: skillBody.join('\n'),
		},
		...(cycle
			? []
			: [
					{
						config: {
							id: 'checks',
							type: 'roster',
							label: 'Checks',
							position: { col: 7, row: 2, width: 6, height: 3 },
							rowHeader: 'Check',
							hideColumnHeadings: true,
							stats: [
								{ key: 'CON', name: 'Constitution' },
								{ key: 'WIS', name: 'Wisdom' },
							],
							derived: 'mod(value + mod.self)',
							signed: true,
							columns: [
								{ key: 'Prof', type: 'level', levels: ['Untrained', 'Proficient'], hideHeading: true },
								{
									key: 'Total',
									type: 'computed',
									formula: 'stat + Prof * 2 + mod.self',
									signed: true,
									publish: true,
								},
							],
							rows: [
								{ label: 'Endurance', stat: 'CON', key: 'endurance' },
								{ label: 'Concentration', stat: 'CON', key: 'concentration' },
								{ label: 'Insight', stat: 'WIS', key: 'insight' },
								{ label: 'Medicine', stat: 'WIS', key: 'medicine' },
								{ label: 'Survival', stat: 'WIS', key: 'survival' },
							],
						} as ComponentConfig,
						body: [
							'```sheet',
							'CON: 13',
							'WIS: 16',
							'```',
							'',
							'| Check | Prof |',
							'| --- | --- |',
							'| Endurance | 0 |',
							'| Concentration | 1 |',
							'| Insight | 0 |',
							'| Medicine | 0 |',
							'| Survival | 0 |',
						].join('\n'),
					},
					{
						config: {
							id: 'inspiration',
							type: 'track',
							label: 'Inspiration',
							position: { col: 1, row: 4, width: 2, height: 1 },
							count: 1,
						} as ComponentConfig,
						body: '```sheet\nvalue: no\n```',
					},
					/*
					 * A PF2e five-level rank, every row set to Legendary, with the
					 * reader's own at Trained, Expert and Master: the door's account has
					 * to name each of the three, not stand for a band of them.
					 */
					{
						config: {
							id: 'ranks',
							type: 'table',
							label: 'Ranks',
							position: { col: 3, row: 4, width: 4, height: 1 },
							rowHeader: 'Skill',
							namePosition: 1,
							columns: [
								{
									key: 'Rank',
									hideHeading: true,
									type: 'level',
									levels: ['Untrained', 'Trained', 'Expert', 'Master', 'Legendary'],
								},
								{
									key: 'Bonus',
									type: 'computed',
									formula: 'Rank * 2 + mod.self',
									signed: true,
									publish: true,
								},
							],
							rows: [
								{ label: 'Athletics', key: 'athletics' },
								{ label: 'Stealth', key: 'stealth' },
								{ label: 'Thievery', key: 'thievery' },
							],
						} as ComponentConfig,
						body: [
							'| Skill | Rank | Bonus |',
							'| --- | --- | --- |',
							'| Athletics | 1 | |',
							'| Stealth | 2 | |',
							'| Thievery | 3 | |',
						].join('\n'),
					},
				]),
		{
			config: {
				id: 'gear',
				type: 'table',
				label: 'Gear',
				position: cycle ? { col: 7, row: 2, width: 6, height: 2 } : { col: 1, row: 5, width: 12, height: 2 },
				rowHeader: 'Item',
				columns: [{ key: 'Modifiers', type: 'modifier', hideHeading: true }],
				rows: parts.map(([label]) => ({ label })),
			} as ComponentConfig,
			body: [
				'| Item | Modifiers |',
				'| --- | --- |',
				...parts.map(([label, part]) => `| ${label} | ${part} |`),
			].join('\n'),
		},
	];
}

/**
 * Cat Form as the test vault's 5e Druid layout declares it: a definition, so the
 * Roster card strip it reaches is stamped from the layout and keeps one width
 * with the form in play or not. It raises the Training of each row named:
 * Stealth as the vault has it, and for the views that move the changed row off
 * the card's last line, Acrobatics alone (the bottom-corner tag under untinted
 * rows) or Acrobatics and Stealth (one tag for two rows in one card).
 */
export function rosterCardDefinitions(rows: readonly string[]): {
	name: string;
	changes: { target: string; column: string; operator: string; amount: string }[];
}[] {
	return [
		{
			name: 'Cat Form',
			changes: rows.map((row) => ({ target: `abilities.${row}`, column: 'Training', operator: 'upgrade', amount: '1' })),
		},
	];
}

/** Which rows of the Dexterity card each Roster card state's Cat Form changes. */
export const ROSTER_CARD_FORM_ROWS = {
	'modifier-states-roster-card': ['stealth'],
	'modifier-states-roster-band': ['stealth'],
	'modifier-states-roster-card-middle': ['acrobatics'],
	'modifier-states-roster-card-two': ['acrobatics', 'stealth'],
} as const;

/**
 * The Druid's Dexterity card in small, as the test vault draws it: a Roster in
 * card layout at its narrowest card, with Cat Form in play from a Stat block —
 * so Stealth's row is form-tinted and its Training door's account opens on
 * the stored Untrained under a pushed Proficient — and a note at
 * Acrobatics, so a door sits after a number in the same narrow card
 * (`docs/features/non-number-modifiers.md`).
 *
 * `band` draws the same Roster as one table in a placement two columns wide,
 * so its name cells are as narrow as a card's. Stealth's tag sits in the lane
 * the table sets aside at the row's end, after the door, and the narrow table
 * scrolls sideways to reach it rather than laying it over the label
 * (`docs/features/table-row-end-room.md`); `measure-form-tag.mjs` holds it
 * clear of the name, the value, the ring and the door.
 */
export function rosterCardStateSamples(layout: 'cards' | 'band' = 'cards'): Sample[] {
	const band = layout === 'band';
	return [
		{
			config: {
				id: 'abilities',
				type: 'roster',
				label: 'Abilities',
				position: { col: 1, row: 1, width: band ? 2 : 4, height: 6 },
				hideLabel: true,
				cardLayout: !band,
				hideColumnHeadings: true,
				signed: true,
				stats: [
					{ key: 'DEX', name: 'Dexterity' },
					{ key: 'WIS', name: 'Wisdom' },
				],
				derived: 'mod(value + mod.self)',
				effective: 'value + mod.self',
				rows: [
					{ label: 'Dex Save', stat: 'DEX', key: 'dex_save', dividerAfter: true },
					{ label: 'Acrobatics', stat: 'DEX', key: 'acrobatics' },
					{ label: 'Sleight of Hand', stat: 'DEX' },
					{ label: 'Stealth', stat: 'DEX', key: 'stealth' },
					{ label: 'Perception', stat: 'WIS', key: 'perception' },
				],
				columns: [
					{ key: 'Training', type: 'level', levels: ['Untrained', 'Proficient:', 'Expertise:E'] },
					{
						key: 'Total',
						type: 'computed',
						formula: 'stat + Training * 2 + mod.self',
						signed: true,
						publish: true,
					},
				],
			} as ComponentConfig,
			body: [
				'```sheet',
				'DEX: 20',
				'WIS: 22',
				'```',
				'',
				'| Name | Training |',
				'|---|---|',
				'| Dex Save |  |',
				'| Acrobatics |  |',
				'| Sleight of Hand |  |',
				'| Stealth | 0 |',
				'| Perception | 1 |',
			].join('\n'),
		},
		{
			config: {
				id: 'wild_shape',
				type: 'stat-block',
				label: 'Wild Shape',
				position: { col: 5, row: 1, width: 6, height: 6 },
				recordName: 'Form',
				fields: [
					{ key: 'Active', type: 'toggle' },
					{ key: 'Modifiers', type: 'modifier' },
				],
				exclusive: 'Active',
				zones: [{ key: 'vitals' }, { key: 'changes' }],
			} as ComponentConfig,
			body: [
				'### Cat Form',
				'```sheet',
				'Active: yes',
				'Modifiers: Cat Form; abilities.acrobatics += note: Intuitive Motion: add 1d6 to the check',
				'```',
			].join('\n'),
		},
	];
}

/**
 * Cat Form for the `modifier-states-ring-end` states: it raises Stealth's ring
 * in each of the three tables — the published level, so addressed by the row's
 * name alone, with no column — the row the Boots already raise, so the form
 * turned on changes the row's tint, its tag and the table's lane and nothing
 * else (`docs/features/table-row-end-room.md`, "Harness").
 */
export const RING_END_DEFINITIONS = [
	{
		name: 'Cat Form',
		changes: [
			{ target: 'skills.stealth', operator: 'upgrade', amount: '1' },
			{ target: 'checks.stealth', operator: 'upgrade', amount: '1' },
			{ target: 'names.stealth', operator: 'upgrade', amount: '1' },
		],
	},
];

/**
 * Three tables ending on a ring (`docs/features/table-row-end-room.md`): a
 * Table whose ring column is totalled, so its foot holds a value under the
 * slot, a Roster table, and a Table whose name column is
 * drawn last. In each, Stealth's ring is raised by the Boots, so a door
 * follows it; Arcana's (Insight's on the Roster) nothing reaches, so an empty
 * slot follows it; and Perception's (Medicine's) has a note at its own name
 * and nothing set, so a mark follows it. Cat Form, in play from a Stat block,
 * raises Stealth too, so each table holds one tagged row and sets the tag's
 * lane aside. `inPlay: false` is the same sheet with the form not in play: no
 * tint, no tag, no lane, and every door, mark and slot where it was, which is
 * the before of the lane's reflow.
 */
export function ringEndSamples(inPlay = true): Sample[] {
	const training = ['Untrained', 'Proficient:', 'Expertise:E'];
	const tableRows = [
		{ label: 'Stealth', key: 'stealth' },
		{ label: 'Arcana', key: 'arcana' },
		{ label: 'Perception', key: 'perception' },
	];
	return [
		{
			config: {
				id: 'skills',
				type: 'table',
				label: 'Skills',
				position: { col: 1, row: 1, width: 6, height: 2 },
				rowHeader: 'Skill',
				columns: [
					{ key: 'Bonus', type: 'number' },
					{ key: 'Training', type: 'level', levels: training, publish: true, total: true },
				],
				rows: tableRows,
			} as ComponentConfig,
			body: [
				'| Skill | Bonus | Training |',
				'| --- | --- | --- |',
				'| Stealth | 1 | 0 |',
				'| Arcana | 0 | 0 |',
				'| Perception | 2 | 0 |',
			].join('\n'),
		},
		{
			config: {
				id: 'checks',
				type: 'roster',
				label: 'Checks',
				position: { col: 7, row: 1, width: 6, height: 2 },
				rowHeader: 'Check',
				stats: [{ key: 'WIS', name: 'Wisdom' }],
				derived: 'mod(value)',
				signed: true,
				columns: [
					{ key: 'Total', type: 'computed', formula: 'stat + Prof * 2', signed: true },
					{ key: 'Prof', type: 'level', levels: ['Untrained', 'Proficient'], publish: true },
				],
				rows: [
					{ label: 'Stealth', stat: 'WIS', key: 'stealth' },
					{ label: 'Insight', stat: 'WIS', key: 'insight' },
					{ label: 'Medicine', stat: 'WIS', key: 'medicine' },
				],
			} as ComponentConfig,
			body: [
				'```sheet',
				'WIS: 14',
				'```',
				'',
				'| Check | Prof |',
				'| --- | --- |',
				'| Stealth | 0 |',
				'| Insight | 0 |',
				'| Medicine | 0 |',
			].join('\n'),
		},
		{
			config: {
				id: 'names',
				type: 'table',
				label: 'Name last',
				position: { col: 1, row: 3, width: 6, height: 2 },
				rowHeader: 'Skill',
				namePosition: 1,
				columns: [{ key: 'Training', type: 'level', levels: training, publish: true }],
				rows: tableRows,
			} as ComponentConfig,
			body: [
				'| Skill | Training |',
				'| --- | --- |',
				'| Stealth | 0 |',
				'| Arcana | 0 |',
				'| Perception | 0 |',
			].join('\n'),
		},
		{
			config: {
				id: 'wild_shape',
				type: 'stat-block',
				label: 'Wild Shape',
				position: { col: 7, row: 3, width: 6, height: 3 },
				recordName: 'Form',
				fields: [
					{ key: 'Active', type: 'toggle' },
					{ key: 'Modifiers', type: 'modifier' },
				],
				exclusive: 'Active',
				zones: [{ key: 'vitals' }, { key: 'changes' }],
			} as ComponentConfig,
			body: ['### Cat Form', '```sheet', `Active: ${inPlay ? 'yes' : 'no'}`, 'Modifiers: Cat Form', '```'].join('\n'),
		},
		{
			config: {
				id: 'gear',
				type: 'table',
				label: 'Gear',
				position: { col: 1, row: 6, width: 12, height: 1 },
				rowHeader: 'Item',
				columns: [{ key: 'Modifiers', type: 'modifier', hideHeading: true }],
				rows: [{ label: 'Boots' }, { label: 'Lore' }],
			} as ComponentConfig,
			body: [
				'| Item | Modifiers |',
				'| --- | --- |',
				'| Boots | skills.stealth >= 1; checks.stealth >= 1; names.stealth >= 1 |',
				'| Lore | skills.perception += note: Advantage on checks about lore; checks.medicine += note: Advantage on checks about lore; names.perception += note: Advantage on checks about lore |',
			].join('\n'),
		},
	];
}

/**
 * Cat Form for the `modifier-set-ring-mark` state: it raises Nature's ring in
 * the Skills Table and in the Checks Roster, so the one row a form in play set
 * is tinted and tagged beside its halo (`docs/features/modifier-set-ring-mark.md`).
 */
export const RING_MARK_DEFINITIONS = [
	{
		name: 'Cat Form',
		changes: [
			{ target: 'skills.nature', column: 'Training', operator: 'upgrade', amount: '1' },
			{ target: 'checks.nature', column: 'Training', operator: 'upgrade', amount: '1' },
		],
	},
];

/**
 * Rings a modifier set, against the note they draw over
 * (`docs/features/modifier-set-ring-mark.md`). A Skills Table and a Checks
 * Roster in its table layout hold the same six rows, so each case is drawn on
 * both components:
 *
 * - Persuasion, stored Untrained under an At least Proficient: drawn ≠ stored.
 * - Arcana, stored Expertise under the same At least: the floor is met, equal.
 * - History, stored Proficient under a Sets Proficient: equal.
 * - Medicine, stored Expertise under a Sets Proficient: lowered, drawn ≠ stored.
 * - Nature, stored Untrained, raised by Cat Form in play from a Stat block: the
 *   row tinted and tagged as well.
 * - Survival, stored Untrained, nothing reaching it: today's ring.
 * - Religion, stored Proficient under a Sets Untrained: emptied, so the halo
 *   is drawn round an empty ring.
 *
 * And the Inspiration flag, stored off and turned on by a push, so a Track's
 * flag is in frame. The shots of this state are the halo's before and after.
 */
export function ringMarkSamples(): Sample[] {
	const training = ['Untrained', 'Proficient:', 'Expertise:E'];
	const stored: [string, string, number][] = [
		['Persuasion', 'CHA', 0],
		['Arcana', 'INT', 2],
		['History', 'INT', 1],
		['Medicine', 'WIS', 2],
		['Nature', 'INT', 0],
		['Survival', 'WIS', 0],
		['Religion', 'INT', 1],
	];
	const keyOf = (label: string) => label.toLowerCase();
	const both = (row: string, change: string) =>
		`skills.${row} ${change} in Training; checks.${row} ${change} in Training`;
	const parts = [
		['Silver tongue', both('persuasion', '>= 1')],
		['Scholar', both('arcana', '>= 1')],
		['Tutor', both('history', '= 1')],
		['Clumsy hands', both('medicine', '= 1')],
		['Forgetful', both('religion', '= 0')],
		['Heroism', 'inspiration = true'],
	];
	return [
		{
			config: {
				id: 'skills',
				type: 'table',
				label: 'Skills',
				position: { col: 1, row: 1, width: 6, height: 2 },
				rowHeader: 'Skill',
				namePosition: 1,
				columns: [
					{ key: 'Training', hideHeading: true, type: 'level', levels: training },
					{
						key: 'Bonus',
						type: 'computed',
						formula: 'Training * 2 + mod.self',
						signed: true,
						publish: true,
					},
				],
				rows: stored.map(([label]) => ({ label, key: keyOf(label) })),
			} as ComponentConfig,
			body: [
				'| Skill | Training | Bonus |',
				'| --- | --- | --- |',
				...stored.map(([label, , level]) => `| ${label} | ${level} | |`),
			].join('\n'),
		},
		{
			config: {
				id: 'checks',
				type: 'roster',
				label: 'Checks',
				position: { col: 7, row: 1, width: 6, height: 3 },
				rowHeader: 'Check',
				hideColumnHeadings: true,
				stats: [
					{ key: 'INT', name: 'Intelligence' },
					{ key: 'WIS', name: 'Wisdom' },
					{ key: 'CHA', name: 'Charisma' },
				],
				derived: 'mod(value + mod.self)',
				signed: true,
				columns: [
					{ key: 'Training', type: 'level', levels: training, hideHeading: true },
					{
						key: 'Total',
						type: 'computed',
						formula: 'stat + Training * 2 + mod.self',
						signed: true,
						publish: true,
					},
				],
				rows: stored.map(([label, stat]) => ({ label, stat, key: keyOf(label) })),
			} as ComponentConfig,
			body: [
				'```sheet',
				'INT: 12',
				'WIS: 16',
				'CHA: 10',
				'```',
				'',
				'| Check | Training |',
				'| --- | --- |',
				...stored.map(([label, , level]) => `| ${label} | ${level} |`),
			].join('\n'),
		},
		{
			config: {
				id: 'inspiration',
				type: 'track',
				label: 'Inspiration',
				position: { col: 1, row: 3, width: 2, height: 1 },
				count: 1,
			} as ComponentConfig,
			body: '```sheet\nvalue: no\n```',
		},
		{
			config: {
				id: 'wild_shape',
				type: 'stat-block',
				label: 'Wild Shape',
				position: { col: 3, row: 3, width: 4, height: 2 },
				recordName: 'Form',
				fields: [
					{ key: 'Active', type: 'toggle' },
					{ key: 'Modifiers', type: 'modifier' },
				],
				exclusive: 'Active',
				zones: [{ key: 'vitals' }, { key: 'changes' }],
			} as ComponentConfig,
			body: ['### Cat Form', '```sheet', 'Active: yes', 'Modifiers: Cat Form', '```'].join('\n'),
		},
		{
			config: {
				id: 'gear',
				type: 'table',
				label: 'Gear',
				position: { col: 1, row: 5, width: 12, height: 2 },
				rowHeader: 'Item',
				columns: [{ key: 'Modifiers', type: 'modifier', hideHeading: true }],
				rows: parts.map(([label]) => ({ label })),
			} as ComponentConfig,
			body: [
				'| Item | Modifiers |',
				'| --- | --- |',
				...parts.map(([label, part]) => `| ${label} | ${part} |`),
			].join('\n'),
		},
	];
}

export const NOTE_DEFINITIONS = [
	{
		name: 'Boots of Elvenkind',
		target: 'skills.stealth',
		note: 'Advantage on Dexterity (Stealth) checks',
		when: 'Worn',
	},
	{
		name: 'War Caster',
		target: 'checks.concentration',
		note: 'Advantage to maintain concentration',
	},
	{
		name: 'Ring of Warmth',
		target: 'armour_class',
		amount: '1',
		bonusType: 'item',
		note: 'Resistance to cold',
	},
];

/**
 * A modifier saying something without changing a number, on every surface that
 * draws one (`docs/features/modifier-notes.md`): a Card with its own note line
 * filled, a Card with both marks, a note-only Card, a Card with its label hidden,
 * a Table's published computed cell, its stored level cell and a column total,
 * and a Roster's computed row, band head, stat card and stored level cell.
 *
 * Every note arrives from one modifier table at the foot, typed on its rows or
 * named from `NOTE_DEFINITIONS`, so each row's line says what it is for.
 */
export function notesSamples(): Sample[] {
	const card = (
		id: string,
		label: string,
		col: number,
		over: Record<string, unknown>,
		body: string,
	): Sample => ({
		config: {
			id,
			type: 'card',
			label,
			position: { col, row: 1, width: 3, height: 1 },
			...over,
		},
		body,
	});
	return [
		card(
			'initiative',
			'Initiative',
			1,
			{ derived: 'value + mod.self', notePlaceholder: 'advantage?' },
			'```sheet\nvalue: 2\nnote: advantage\n```',
		),
		card(
			'armour_class',
			'Armour class',
			4,
			{ derived: '10 + mod.self', signed: false, hideValue: true, hideNote: true },
			'',
		),
		card(
			'passive',
			'Passive perception',
			7,
			{ derived: '12', signed: false, hideValue: true, hideNote: true },
			'',
		),
		card(
			'speed',
			'Speed',
			10,
			{ hideLabel: true, hideNote: true },
			'```sheet\nvalue: 30\n```',
		),
		{
			config: {
				id: 'skills',
				type: 'table',
				label: 'Skills',
				position: { col: 1, row: 2, width: 6, height: 2 },
				rowHeader: 'Skill',
				rows: [
					{ label: 'Perception', key: 'perception' },
					{ label: 'Stealth', key: 'stealth' },
				],
				columns: [
					{ key: 'Training', type: 'level', levels: ['Untrained', 'Proficient'], hideHeading: true },
					{
						key: 'Total',
						type: 'computed',
						formula: '1 + Training * 2 + mod.self',
						signed: true,
						publish: true,
					},
				],
			} as ComponentConfig,
			body: '| Skill | Training |\n| --- | --- |\n| Perception | 1 |\n| Stealth | 0 |\n',
		},
		{
			config: {
				id: 'saves',
				type: 'table',
				label: 'Saving throws',
				position: { col: 7, row: 2, width: 6, height: 2 },
				rowHeader: 'Save',
				rows: [
					{ label: 'Constitution', key: 'CON' },
					{ label: 'Dexterity', key: 'DEX' },
				],
				columns: [
					{ key: 'Prof', type: 'level', levels: ['Untrained', 'Proficient'], publish: true },
					{ key: 'Bonus', type: 'number', total: true },
				],
			} as ComponentConfig,
			body: '| Save | Prof | Bonus |\n| --- | --- | --- |\n| Constitution | 1 | 2 |\n| Dexterity | 0 | 1 |\n',
		},
		{
			config: {
				id: 'checks',
				type: 'roster',
				label: 'Checks',
				position: { col: 1, row: 4, width: 6, height: 3 },
				rowHeader: 'Check',
				stats: [
					{ key: 'CON', name: 'Constitution' },
					{ key: 'DEX', name: 'Dexterity' },
				],
				derived: 'mod(value)',
				// The computed row alone, which is what this sample is for. A stored
				// `Bonus` beside it made the Check name, a 4em input and the Total
				// wider than a six-column card at 520 (246px in 237), on the Roster's
				// own columns rather than its notes.
				columns: [
					{ key: 'Total', type: 'computed', formula: 'stat', signed: true, publish: true },
				],
				rows: [
					{ label: 'Concentration', stat: 'CON', key: 'concentration' },
					{ label: 'Stealth', stat: 'DEX', key: 'stealth' },
				],
			} as ComponentConfig,
			body: '```sheet\nCON: 14\nDEX: 16\n```\n\n| Check |\n| --- |\n| Concentration |\n| Stealth |\n',
		},
		{
			config: {
				id: 'checks_cards',
				type: 'roster',
				label: 'Checks as cards',
				position: { col: 7, row: 4, width: 6, height: 3 },
				rowHeader: 'Check',
				cardLayout: true,
				stats: [
					{ key: 'STR', name: 'Strength' },
					{ key: 'WIS', name: 'Wisdom' },
				],
				derived: 'mod(value)',
				columns: [
					{ key: 'Prof', type: 'level', levels: ['Untrained', 'Proficient'], publish: true },
				],
				rows: [
					{ label: 'Athletics', stat: 'STR', key: 'athletics' },
					{ label: 'Insight', stat: 'WIS', key: 'insight' },
				],
			} as ComponentConfig,
			body: '```sheet\nSTR: 16\nWIS: 12\n```\n\n| Check | Prof |\n| --- | --- |\n| Athletics | 1 |\n| Insight | 0 |\n',
		},
		{
			config: {
				id: 'noting_items',
				type: 'table',
				label: 'Magic items',
				position: { col: 1, row: 7, width: 12, height: 3 },
				rowHeader: 'Item',
				openRows: true,
				columns: [
					{ key: 'Modifiers', type: 'modifier', hideHeading: true },
					{ key: 'Worn', type: 'toggle' },
					{ key: 'Notes', type: 'text' },
				],
			} as ComponentConfig,
			body: [
				'| Item | Modifiers | Worn | Notes |',
				'| --- | --- | --- | --- |',
				'| Lucky | initiative += note: Roll twice, take the higher | yes | a note at a card with its own note line |',
				'| Cloak of Warding | armour_class += 1 as item note: Resistance to cold | yes | an amount and a note, so both marks |',
				'| Keen senses | passive += note: Advantage on smell-based checks | yes | a note at a card reading no modifier |',
				'| Swift | speed += note: Ignores difficult terrain | yes | a note at a card with no label |',
				'| Boots of Elvenkind | Boots of Elvenkind | yes | a note at a published computed cell |',
				'| Resilience | saves.CON += note: Advantage against poison | yes | a note at a stored level cell |',
				'| Pack | saves.Bonus += note: Includes the shield | yes | a note at a column total |',
				'| War Caster | War Caster | yes | a note at a roster row |',
				'| Spellguard | checks.concentration += note: Advantage to maintain concentration | yes | the same words twice |',
				'| Belt | checks.CON += note: Advantage on Constitution checks | yes | a note at a band head |',
				'| Gauntlets | checks_cards.STR += note: Advantage on grapples | yes | a note at a stat card |',
				'| Athlete | checks_cards.athletics += note: Climbing costs no extra movement | yes | a note at a roster level cell |',
				'| Torn charm | checks.stealth += when Hidden note: Reroll a failed check | yes | a condition that will not resolve |',
			].join('\n'),
		},
	];
}

/**
 * Prose with marks in it, on both surfaces, for
 * `docs/features/canvas-renders-markdown.md`: a Rich text block and a Stat
 * block with a features zone, the two whose marks the feature is about.
 *
 * On the sheet each draws its body here, through the plugin's own pass over the
 * harness's stand-in renderer: bold, an italic run, a `- ` list, a link that
 * resolves and the one that does not (`MISSING_NOTE`, `Torch of Revealing`). In
 * the editor (`surface=editor&state=markdown`) the canvas draws each component's
 * own *sample* through the same pass, which is the comparison the feature's
 * shots exist for: the same elements, `strong`, `em`, `ul` and a faint anchor,
 * on both. The block is `exclusive`, so its sampled first form is the one In
 * play draws, features zone and all.
 */
export function markdownSamples(): Sample[] {
	return [
		{
			config: {
				id: 'prose',
				type: 'rich-text',
				label: 'Backstory',
				position: { col: 1, row: 1, width: 6, height: 4 },
			},
			body: [
				'',
				'Born in [[Neverwinter]], and **apprenticed young** to a swordsman who taught very little else.',
				'',
				'- Owes a debt nobody has written down',
				'- Carries a letter, *unopened*',
				'',
				'There is also the matter of the [[Torch of Revealing]], which nobody has seen.',
				'',
			].join('\n'),
		},
		{
			config: {
				id: 'prose_forms',
				type: 'stat-block',
				label: 'Wild Shape',
				position: { col: 7, row: 1, width: 6, height: 4 },
				recordName: 'Form',
				fields: [
					{ key: 'Active', type: 'toggle' },
					{ key: 'HP', type: 'number', maxSource: 'record' },
				],
				exclusive: 'Active',
				zones: [{ key: 'vitals' }, { key: 'actions', type: 'features', heading: 'Actions' }],
			} as ComponentConfig,
			body: [
				'',
				'### Brown Bear',
				'```sheet',
				'Active: yes',
				'HP: 34 / 34',
				'```',
				'',
				'#### Actions',
				'',
				'**Multiattack.** The bear makes *two* attacks, one with its bite and one with its claws.',
				'',
			].join('\n'),
		},
	];
}

/**
 * Which companion Stat block a state draws: a block with no `exclusive`, read
 * until **Edit** is pressed (`docs/features/stat-block-companion-face.md`). One
 * Stat block per state, so a `press=` selector names one button.
 *
 * - `familiar`: an Owl with HP under its own ceiling, a Speed in words, and
 *   Notes collapsed, long enough to scroll the box once opened;
 * - `picture`: the same with **Picture** on and the Owl holding one, so the
 *   open record's line carries its thumbnail after the chevron;
 * - `mook`: a Fate block with the Thug first, open, only its Skills filled, and
 *   Baron Corvan closed after it with every zone filled, his changes raising a
 *   Refresh card beside the block;
 * - `npc`: the same block with Baron Corvan first and open, the Thug closed;
 * - `npc-list`: the `npc` block with a Record set beside it whose `recordName`
 *   is also NPC, so the block's **Edit NPCs** and the list's **Add NPC** are on
 *   one sheet and can be seen agreeing on an all-capitals noun's case
 *   (`nounInSentence` in `ui/noun-in-sentence.ts`);
 * - `empty`: the Familiar block holding no record.
 */
export type CompanionVariant = 'familiar' | 'picture' | 'mook' | 'npc' | 'npc-list' | 'empty';

export function companionSamples(variant: CompanionVariant): Sample[] {
	if (variant === 'familiar' || variant === 'picture' || variant === 'empty') {
		const pictured = variant === 'picture';
		return [
			{
				config: {
					id: 'familiar',
					type: 'stat-block',
					label: 'Familiar',
					// Six rows, so the Owl's Notes, opened, run past the foot and the
					// box scrolls.
					position: { col: 1, row: 1, width: 6, height: 6 },
					recordName: 'Familiar',
					...(pictured ? { image: true } : {}),
					fields: [
						{ key: 'HP', type: 'number', maxSource: 'record' },
						{ key: 'Speed', type: 'text' },
					],
					zones: [{ key: 'vitals' }, { key: 'notes', type: 'text', heading: 'Notes', collapsed: true }],
				} as ComponentConfig,
				body:
					variant === 'empty'
						? ''
						: [
								'',
								'### Owl',
								'```sheet',
								'HP: 3 / 3',
								'Speed: 5 ft., fly 60 ft.',
								'```',
								'',
								...(pictured ? ['![[Owl.png]]', ''] : []),
								'#### Notes',
								'',
								'***Flyby.*** The owl does not provoke opportunity attacks when it flies out of an enemy\'s reach.',
								'',
								'***Keen Hearing and Sight.*** The owl has advantage on Wisdom (Perception) checks that rely on hearing or sight.',
								'',
								'***Familiar.*** It obeys its master\'s commands, acts on its own turn, and cannot attack. It can deliver a touch spell its master casts, as if it had cast the spell.',
								'',
								'Found as a fledgling in the tower\'s eaves, it answers to Quill and will not sit on anyone\'s shoulder but its master\'s.',
								'',
							].join('\n'),
			},
		];
	}
	const thug = [
		'### Thug',
		'```sheet',
		'Stress: 0 / 1',
		'```',
		'',
		'#### Skills',
		'',
		'| Skill | Rating |',
		'|---|---|',
		'| Fight | 1 |',
		'',
	];
	const baron = [
		'### Baron Corvan',
		'```sheet',
		'Stress: 1 / 3',
		'Mild: Bruised pride',
		'Modifiers: refresh += 1',
		'```',
		'',
		'#### Aspects',
		'',
		'**High concept:** Disgraced lord of the river march',
		'',
		'**Trouble:** My name is all I have left',
		'',
		'#### Skills',
		'',
		'| Skill | Rating |',
		'|---|---|',
		'| Rapport | 3 |',
		'| Deceive | 2 |',
		'| Will | 1 |',
		'',
		'#### Stunts',
		'',
		'**Silver Tongue.** +2 to Rapport when he speaks to a crowd.',
		'',
		'**Old Debts (1/Session).** He names someone who owes him, and they are in the scene.',
		'',
	];
	return [
		{
			// What Baron Corvan's changes reach, so the changes zone has a line to
			// read: a companion's records all apply, so his push lands here. At the
			// grid's far end, clear of the block's frame on a wide sheet; the views'
			// tight pad keeps it out where a narrow sheet stacks it under the block.
			config: {
				id: 'refresh',
				type: 'card',
				label: 'Refresh',
				position: { col: 11, row: 1, width: 2, height: 1 },
				derived: '3 + mod.self',
				hideNote: true,
			} as ComponentConfig,
			body: null,
		},
		{
			config: {
				id: 'fate_npcs',
				type: 'stat-block',
				label: 'NPCs',
				position: { col: 1, row: 1, width: 6, height: 12 },
				recordName: 'NPC',
				fields: [
					{ key: 'Stress', type: 'number', maxSource: 'record' },
					{ key: 'Mild', type: 'text' },
					{ key: 'Moderate', type: 'text' },
					{ key: 'Modifiers', type: 'modifier' },
				],
				zones: [
					{ key: 'vitals' },
					{ key: 'changes' },
					{ key: 'aspects', type: 'text', heading: 'Aspects' },
					{
						key: 'skills',
						type: 'table',
						heading: 'Skills',
						columns: [{ key: 'Skill' }, { key: 'Rating', type: 'number' }],
					},
					{ key: 'stunts', type: 'features', heading: 'Stunts' },
				],
			} as ComponentConfig,
			body: ['', ...(variant === 'mook' ? [...thug, ...baron] : [...baron, ...thug])].join('\n'),
		},
		...(variant === 'npc-list' ? [npcRoster()] : []),
	];
}

/**
 * A Record set of NPCs, the `npc-list` state's second subject: the same
 * all-capitals noun on a plain list, so its **Add NPC**, its group count read
 * as *2 NPCs* and an open record's *Write anything about this NPC.* sit beside
 * the Stat block's **Edit NPCs**. Rows 1 to 6 between the block and Refresh, so
 * neither shot of the block moves. The Thug's body is empty, so opening it
 * draws the placeholder.
 */
function npcRoster(): Sample {
	return {
		config: {
			id: 'npc_roster',
			type: 'record-set',
			label: 'Contacts',
			position: { col: 7, row: 1, width: 4, height: 6 },
			recordName: 'NPC',
			groupBy: 'Faction',
			fields: [
				{ key: 'Faction', type: 'text' },
				{ key: 'Stress', type: 'number', max: 3 },
			],
		} as ComponentConfig,
		body: [
			'',
			'### Thug',
			'```sheet',
			'Faction: River march',
			'Stress: 0',
			'```',
			'',
			'### Baron Corvan',
			'```sheet',
			'Faction: River march',
			'Stress: 1',
			'```',
			'Owes the party a favor he would rather forget.',
			'',
			'### Sister Hale',
			'```sheet',
			'Faction: The abbey',
			'Stress: 0',
			'```',
			'Keeps the abbey\'s ledgers.',
			'',
		].join('\n'),
	};
}

/**
 * Which variant of the forms sheet a state draws (`docs/features/character-forms.md`,
 * `docs/features/stat-block-zones.md`).
 *
 * - `active`: Brown Bear in play, its body in zones: a picture, an Attacks table
 *   with an aliased link, Actions features with a usage and a list, collapsed
 *   Traits, and a Reactions block no zone owns; Wolf a 0.9.0 body, off and setting
 *   an armour class; the mook empty;
 * - `none`: no form active, so the empty state, *Choosing one spends a use* and
 *   a brief of each form to press (`docs/features/stat-block-in-play-polish.md`);
 * - `none-one`: the same with Brown Bear the only form, so one brief at the
 *   grid's track width;
 * - `none-tint`: the same as `none` with **Tint per record** on, Brown Bear
 *   choosing orange, so each brief's rule previews its form's colour beside the
 *   block's `&tint=`;
 * - `empty`: no form written yet, so *No forms yet.* and **Add form**;
 * - `none-zone`: the same as `none` with a table zone of ability scores the
 *   layout names for briefs, so the bear's and the Wolf's briefs draw it in
 *   their changes line's place and the Thug, holding none, keeps its line
 *   (`docs/features/stat-block-brief-zone.md`);
 * - `none-long`: the same as `none` with the Wolf changing enough that its
 *   brief's changes line runs past two lines, so its clamp's ellipsis shows,
 *   and its Speed left blank, so the brief leaves the field out;
 * - `two`: both on by hand, so the report and both stat blocks, each its picture;
 * - `zero`: Brown Bear at 0 HP and still active;
 * - `below`: Brown Bear at −3 HP, so the sentence names the stored number;
 * - `mook`: the Fate-style mook in play, every zone empty, so nothing but its head;
 * - `expanded`: the same as `active` with Traits' `collapsed` off;
 * - `drift`: Brown Bear with a second Traits heading and a stray lead;
 * - `error`: Brown Bear's Attacks holding prose rather than a table;
 * - `missing`: Brown Bear's picture naming a file the vault does not hold.
 */
export type FormsVariant =
	| 'active'
	| 'none'
	| 'none-one'
	| 'none-tint'
	| 'none-zone'
	| 'empty'
	| 'none-long'
	| 'two'
	| 'zero'
	| 'below'
	| 'mook'
	| 'expanded'
	| 'drift'
	| 'error'
	| 'missing'
	/** Brown Bear choosing orange and the Thug a word the list lacks (`docs/features/form-tint-colour.md`). */
	| 'tint'
	/** The same, with the Wolf on beside the bear and both adding to Initiative. */
	| 'tint-two'
	/** The same, with the Thug in play holding its stray word. */
	| 'tint-error'
	/** Brown Bear orange raising a Pool's ceiling, so a form's tag lands on a placed box. */
	| 'tint-pool'
	/** Brown Bear orange lengthening a Track's run, so a form's tag lands on a Track. */
	| 'tint-track'
	/**
	 * The Wolf alone, adding to the Constitution score in the `checks` Roster and
	 * to none of its rows: a score-only push, so the card's tag sits flush under
	 * Concentration, a last row the form left alone. Not Wisdom: its one row is
	 * stretched to its neighbour's height, so a tag there sits clear of it
	 * (`docs/features/character-forms.md`).
	 */
	| 'roster-score'
	/**
	 * Brown Bear with the `checks` Roster drawn as one table: the Constitution
	 * band tinted with its Concentration row and tagged once on its name line,
	 * the Wisdom band untinted below with its Insight row tinted and untagged
	 * (`docs/features/character-forms.md`, "A Roster's band head").
	 */
	| 'roster-band'
	/** The Wolf alone adding to Constitution's score in that table: the band head the only tinted box. */
	| 'roster-band-score'
	/**
	 * Brown Bear on, with a tinted row at each corner the stylesheet declines or
	 * takes for a reason a class states (`docs/features/character-forms.md`, "A
	 * row at a corner of its scroller"): Saving throws totals a column, so its
	 * tinted last row sits above the foot and keeps square corners; Skills is
	 * open, so its tinted last row sits above the add control in the table's box
	 * and keeps them too; and the `checks` Roster is one table with no heading
	 * row, so its tinted first row, the Constitution band, takes the top two.
	 */
	| 'tint-corners';

export function formsSamples(variant: FormsVariant = 'active'): Sample[] {
	const tinting =
		variant === 'tint' ||
		variant === 'none-tint' ||
		variant === 'tint-two' ||
		variant === 'tint-error' ||
		variant === 'tint-pool' ||
		variant === 'tint-track';
	const bear =
		variant === 'none' ||
		variant === 'none-one' ||
		variant === 'none-tint' ||
		variant === 'none-zone' ||
		variant === 'none-long' ||
		variant === 'mook' ||
		variant === 'tint-error' ||
		variant === 'roster-score' ||
		variant === 'roster-band-score'
			? 'no'
			: 'yes';
	/** Brown Bear alone, or no form at all, for the briefs' one-form and empty states. */
	const others = variant !== 'none-one' && variant !== 'empty';
	/** The Wolf's score-only push at the `checks` Roster, on its cards or its table. */
	const scoreOnly = variant === 'roster-score' || variant === 'roster-band-score';
	/** The `checks` Roster drawn as one table rather than stat cards. */
	const corners = variant === 'tint-corners';
	const banded = variant === 'roster-band' || variant === 'roster-band-score' || corners;
	const wolf = variant === 'two' || variant === 'tint-two' || scoreOnly ? 'yes' : 'no';
	/*
	 * Cat Form's column change on the band state (D11 of
	 * `docs/features/non-number-modifiers.md`): the bear makes the druid
	 * proficient in Endurance through its level, so that row is tinted and
	 * carries the form's tag like a row whose number a form set.
	 */
	const bandLevel = variant === 'roster-band' ? '; checks.endurance >= 1 in Prof' : '';
	/*
	 * A number the Wolf sets while it is off, so its closed line under Every form
	 * says it. On `active` alone: a state that turns the Wolf on would move the
	 * Armour class card the bear sets, which its tint and tag are measured on.
	 */
	const wolfArmour = variant === 'active' ? 'armour_class = 13; ' : '';
	const mook = variant === 'mook' || variant === 'tint-error' ? 'yes' : 'no';
	/*
	 * Two-on with a target both forms add to, so one card is reached by two
	 * colours and is drawn in the accent (Design, "Two forms on by hand"), beside
	 * the cards each form sets alone.
	 */
	const shared = variant === 'tint-two' ? '; initiative += 1' : '';
	/*
	 * A Pool the bear raises the ceiling of: a Pool stamps no host of its own,
	 * so the tint lands on its placed box and so does the tag, which is the
	 * placement case `measure-form-tag.mjs` measures beside the cards.
	 */
	const pooled = variant === 'tint-pool';
	const poolPush = pooled ? '; hit_points.max += 10' : '';
	/*
	 * A Track the bear lengthens by one segment, its count a formula reading
	 * `mod.self` as the Pool's ceiling is: Track stamps no host either,
	 * so the tag lands on its placed box, which `measure-form-tag.mjs` measures
	 * beside the cards and the Pool.
	 */
	const tracked = variant === 'tint-track';
	const trackPush = tracked ? '; rage.count += 1' : '';
	const bearHp = variant === 'zero' ? '0 / 34' : variant === 'below' ? '-3 / 34' : '22 / 34';
	const picture = variant === 'missing' ? 'Brown bear (lost).png' : 'Brown bear.png';
	const attacks =
		variant === 'error'
			? ['The bear bites, then claws.']
			: [
					'| Attack | Bonus | Damage |',
					'|---|---|---|',
					'| Bite | 6 | 1d8+4 piercing |',
					'| [[Claws (Brown Bear)\\|Claws]] | 6 | 2d6+4 slashing |',
				];
	const drift =
		variant === 'drift'
			? ['#### traits:', '', 'A second heading for Traits, which only the first is read under.', '']
			: [];
	const lead = variant === 'drift' ? ['A line above the first heading.', ''] : [];
	/*
	 * A table zone the briefs draw, declared after Attacks so Attacks stays the
	 * first table zone: a 0.9.0 lead's leading table goes to the first one
	 * (`parse/zones.ts`, `placeZones`), and the Wolf's Bite table is such a lead.
	 */
	const scored = variant === 'none-zone';
	const scores = (row: string) =>
		scored ? ['#### Ability Scores', '', '| Str | Dex | Con |', '|---|---|---|', row, ''] : [];
	return [
		{
			config: {
				id: 'abilities',
				type: 'card-set',
				label: 'Abilities',
				position: { col: 1, row: 1, width: 12, height: 1 },
				// The starter's shorts, so the bear's change lines read `STR`
				// (`docs/features/published-name-labels.md`).
				entries: [
					{ key: 'STR', name: 'Strength', short: 'STR' },
					{ key: 'DEX', name: 'Dexterity', short: 'DEX' },
					{ key: 'CON', name: 'Constitution', short: 'CON' },
					{ key: 'INT', name: 'Intelligence', short: 'INT' },
					{ key: 'WIS', name: 'Wisdom', short: 'WIS' },
					{ key: 'CHA', name: 'Charisma', short: 'CHA' },
				],
				derived: 'mod(value + mod.self)',
			} as ComponentConfig,
			body: '```sheet\nSTR: 10\nDEX: 14\nCON: 13\nINT: 12\nWIS: 16\nCHA: 8\n```',
		},
		{
			config: {
				id: 'armour_class',
				type: 'card',
				label: 'Armour class',
				short: 'AC',
				position: { col: 1, row: 2, width: 2, height: 1 },
				key: 'AC',
				derived: '10 + abilities.DEX + mod.self',
				signed: false,
				hideNote: true,
			} as ComponentConfig,
			body: '```sheet\nAC: 12\n```',
		},
		{
			// No `derived`, so no slot a form can push at: the druid's own 30 stays,
			// and the form's speed is read off its stat block (the known limit).
			config: {
				id: 'speed',
				type: 'card',
				label: 'Speed',
				position: { col: 3, row: 2, width: 2, height: 1 },
				key: 'speed',
				hideNote: true,
			} as ComponentConfig,
			body: '```sheet\nspeed: 30\n```',
		},
		{
			config: {
				id: 'initiative',
				type: 'card',
				label: 'Initiative',
				position: { col: 5, row: 2, width: 2, height: 1 },
				derived: 'abilities.DEX + mod.self',
				hideValue: true,
				hideNote: true,
			} as ComponentConfig,
			body: null,
		},
		{
			config: {
				id: 'gear',
				type: 'table',
				label: 'Gear',
				position: { col: 7, row: 2, width: 6, height: 1 },
				rowHeader: 'Item',
				openRows: true,
				columns: [{ key: 'Modifiers', type: 'modifier', hideHeading: true }],
			} as ComponentConfig,
			body: [
				'| Item | Modifiers |',
				'| --- | --- |',
				'| Sentinel amulet | initiative += 1 |',
			].join('\n'),
		},
		{
			config: {
				id: 'skills',
				type: 'table',
				label: 'Skills',
				position: { col: 1, row: 3, width: 6, height: 2 },
				rowHeader: 'Skill',
				namePosition: 1,
				// Open on the corners state, so the scroller sits in the table's
				// box with the add control under its tinted last row.
				...(corners ? { openRows: true } : {}),
				columns: [
					{
						key: 'Training',
						hideHeading: true,
						type: 'level',
						levels: ['Untrained', 'Proficient:P', 'Expertise:E'],
					},
					{
						key: 'Bonus',
						type: 'computed',
						formula: 'ability + Training * 3 + mod.self',
						publish: true,
					},
				],
				rows: [
					{ label: 'Athletics', key: 'athletics', values: { ability: 'abilities.STR' } },
					{ label: 'Perception', key: 'perception', values: { ability: 'abilities.WIS' } },
					{ label: 'Stealth', key: 'stealth', values: { ability: 'abilities.DEX' } },
				],
			} as ComponentConfig,
			body: [
				'| Skill | Training | Bonus |',
				'| --- | --- | --- |',
				'| Athletics | 0 | |',
				'| Perception | 1 | |',
				'| Stealth | 0 | |',
			].join('\n'),
		},
		{
			// The starter's saves in small: each total reads `+ mod.self`, so a
			// form's push lands on its row, and the bear's Constitution save is
			// tinted where the two it leaves alone are not.
			config: {
				id: 'saves',
				type: 'table',
				label: 'Saving throws',
				short: 'Saves',
				position: { col: 1, row: 5, width: 6, height: 2 },
				rowHeader: 'Save',
				namePosition: 1,
				columns: [
					{
						key: 'Prof',
						hideHeading: true,
						type: 'level',
						levels: ['Untrained', 'Proficient:'],
					},
					{
						key: 'Total',
						type: 'computed',
						formula: 'ability + Prof * 2 + mod.self',
						signed: true,
						publish: true,
					},
					// A totalled column on the corners state, so a foot follows
					// the tinted Constitution row.
					...(corners ? [{ key: 'Uses', type: 'number', total: true }] : []),
				],
				rows: [
					{ label: 'Strength', short: 'STR', key: 'STR', values: { ability: 'abilities.STR' } },
					{ label: 'Dexterity', short: 'DEX', key: 'DEX', values: { ability: 'abilities.DEX' } },
					{ label: 'Constitution', short: 'CON', key: 'CON', values: { ability: 'abilities.CON' } },
				],
			} as ComponentConfig,
			body: (corners
				? [
						'| Save | Prof | Total | Uses |',
						'| --- | --- | --- | --- |',
						'| Strength | 0 | | 1 |',
						'| Dexterity | 0 | | 0 |',
						'| Constitution | 1 | | 2 |',
					]
				: [
						'| Save | Prof | Total |',
						'| --- | --- | --- |',
						'| Strength | 0 | |',
						'| Dexterity | 0 | |',
						'| Constitution | 1 | |',
					]
			).join('\n'),
		},
		{
			config: {
				id: 'wild_shape',
				type: 'stat-block',
				label: 'Wild Shape',
				// Sixteen rows, so an open record's whole block — its picture, its
				// zones and the drift after them — is inside the box: the library and
				// two-on shots show what their criteria name rather than a scroller cut
				// under its first zones.
				position: { col: 7, row: 3, width: 6, height: 16 },
				recordName: 'Form',
				fields: [
					{ key: 'Active', type: 'toggle' },
					{ key: 'HP', type: 'number', maxSource: 'record' },
					{ key: 'Speed', type: 'text' },
					{ key: 'Modifiers', type: 'modifier' },
				],
				exclusive: 'Active',
				uses: '2',
				spendOnPick: true,
				image: true,
				// Each form may choose its own colour on the tint states alone, so the
				// accent pair stays a layout that chooses no tint, its head's rule in
				// the accent; the block's own `tint` comes from `&tint=`.
				...(tinting ? { tintPerRecord: true } : {}),
				zones: [
					{ key: 'vitals' },
					{ key: 'changes' },
					{
						key: 'attacks',
						type: 'table',
						heading: 'Attacks',
						columns: [{ key: 'Attack' }, { key: 'Bonus', type: 'number' }, { key: 'Damage' }],
					},
					...(scored
						? [{ key: 'scores', type: 'table', heading: 'Ability Scores', columns: [{ key: 'Str' }, { key: 'Dex' }, { key: 'Con' }] }]
						: []),
					{ key: 'actions', type: 'features', heading: 'Actions' },
					{
						key: 'traits',
						type: 'text',
						heading: 'Traits',
						...(variant === 'expanded' ? {} : { collapsed: true }),
					},
				],
				...(scored ? { briefZone: 'scores' } : {}),
			} as ComponentConfig,
			body: [
				'',
				'```sheet',
				'uses: 1',
				'```',
				'',
				...(variant === 'empty'
					? []
					: [
						'### Brown Bear',
						'```sheet',
						`Active: ${bear}`,
						`HP: ${bearHp}`,
						'Speed: 40 ft., climb 30 ft.',
						`Modifiers: abilities.STR = 4; abilities.DEX = 0; abilities.CON = 3; armour_class = 11; skills.perception >= 3; skills.stealth >= 3; saves.CON = 5; checks.concentration += 2; checks.insight += 1; checks.CON += 2${shared}${poolPush}${trackPush}${bandLevel}`,
						...(tinting ? ['Tint: orange'] : []),
						'```',
						'',
						`![[${picture}]]`,
						'',
						...lead,
						'#### Attacks',
						'',
						...attacks,
						'',
						...scores('| 19 | 10 | 16 |'),
						'#### Actions',
						'',
						'**Multiattack.** The bear makes two attacks: one with its bite and one with its claws.',
						'',
						'**Roar (1/Day).** Each creature within 30 feet must succeed on a DC 12 Wisdom saving throw.',
						'',
						'- On a failure it is frightened until the end of its next turn.',
						'',
						// Not a zone in this layout, and after a features zone rather than
						// the text zone, where it would read as that zone's own text.
						'#### Reactions',
						'',
						'**Defensive Swat.** The bear swats at an attacker within 5 feet.',
						'',
						'#### Traits',
						'',
						'***Keen Smell.*** The bear has advantage on Wisdom (Perception) checks that rely on smell.',
						'',
						...drift,
					]),
				...(others
					? [
						'### Wolf',
						'```sheet',
						`Active: ${wolf}`,
						'HP: 11 / 11',
						variant === 'none-long' ? 'Speed:' : 'Speed: 40 ft.',
						`Modifiers: ${wolfArmour}abilities.DEX = 2; skills.stealth >= 4${variant === 'tint-two' ? '; initiative += 2' : ''}${scoreOnly ? '; checks.CON += 2' : ''}${
							variant === 'none-long'
								? '; abilities.STR = 3; abilities.CON = 2; skills.perception >= 5; skills.athletics >= 4; saves.DEX = 4; saves.CON = 3'
								: ''
						}`,
						'```',
						'',
						'| Attack | Bonus | Damage |',
						'|---|---|---|',
						'| Bite | 4 | 2d4+2 piercing |',
						'',
						'***Pack Tactics.*** The wolf has advantage on an attack roll against a creature if an ally is within 5 feet of it.',
						'',
						// After the lead, so its table and prose read as in `none`.
						...scores('| 12 | 15 | 12 |'),
						// A Fate mook's shape: a whole stat block with nothing in its zones,
						// which In play draws as its head and vitals alone.
						'### Thug',
						'```sheet',
						`Active: ${mook}`,
						'HP: 3 / 3',
						'Speed: 30 ft.',
						...(tinting ? ['Modifiers: armour_class = 10', 'Tint: brown'] : []),
						'```',
						'',
					]
					: []),
			].join('\n'),
		},
		{
			// The druid's own checks drawn as stat cards with no heading row, as
			// the 5e Caster layout draws them, so a form's push lands on a row
			// inside a card's mini table at the scroller's corners: the bear's
			// Concentration is the Constitution card's last row, at its bottom
			// corners, and its Insight the Wisdom card's only row, at all four.
			// The bear also adds to the Constitution score, which `effective`
			// reads, so that card shows a tinted pill beside its tinted row and
			// no fill of its own, and carries the tag; Wisdom's pill stays plain.
			config: {
				id: 'checks',
				type: 'roster',
				label: 'Checks',
				position: { col: 1, row: 8, width: 6, height: 3 },
				rowHeader: 'Check',
				hideColumnHeadings: true,
				// Off on the band states, everything else as the cards have it,
				// `effective` included, so the score is what names the band.
				cardLayout: !banded,
				stats: [
					{ key: 'CON', name: 'Constitution' },
					{ key: 'WIS', name: 'Wisdom' },
				],
				effective: 'value + mod.self',
				derived: 'mod(value + mod.self)',
				signed: true,
				columns: [
					{ key: 'Prof', type: 'level', levels: ['Untrained', 'Proficient'], hideHeading: true },
					{
						key: 'Total',
						type: 'computed',
						formula: 'stat + Prof * 2 + mod.self',
						signed: true,
						publish: true,
					},
				],
				rows: [
					{ label: 'Endurance', stat: 'CON', key: 'endurance' },
					{ label: 'Concentration', stat: 'CON', key: 'concentration' },
					{ label: 'Insight', stat: 'WIS', key: 'insight' },
				],
			} as ComponentConfig,
			body: '```sheet\nCON: 13\nWIS: 16\n```\n\n| Check | Prof |\n| --- | --- |\n| Endurance | 0 |\n| Concentration | 1 |\n| Insight | 1 |\n',
		},
		...(pooled
			? [
					{
						config: {
							id: 'hit_points',
							type: 'pool',
							label: 'Hit points',
							position: { col: 1, row: 7, width: 3, height: 1 },
							maxSource: 'calculated',
							max: '8 + abilities.CON + mod.self',
						} as ComponentConfig,
						body: '```sheet\ncurrent: 6\n```',
					},
				]
			: []),
		...(tracked
			? [
					{
						config: {
							id: 'rage',
							type: 'track',
							label: 'Rage',
							position: { col: 1, row: 7, width: 3, height: 1 },
							// Its own formula asks for the push, as the Pool's
							// ceiling does: a literal count takes no modifiers.
							count: '3 + mod.self',
						} as ComponentConfig,
						body: '```sheet\nvalue: 1\n```',
					},
				]
			: []),
	];
}

/**
 * Which grant sheet a `pool-grant-*` state draws
 * (`docs/features/granted-temporary-points.md`, Harness views).
 */
export const POOL_GRANT_VARIANTS = [
	'form-active',
	'form-ended',
	'spell-active',
	'spell-ended',
	'item-active',
	'item-ended',
	'door',
	'spent-below',
] as const;
export type PoolGrantVariant = (typeof POOL_GRANT_VARIANTS)[number];

/**
 * A Pool with temporary points beside the one component that grants them: a
 * Stat block's form in play, a Record set's spell, or a Table's worn item.
 * Each is drawn active and ended, so the pair shows the card holding its size
 * while the grant comes and goes. `door` is the form and the item together over
 * a record left by a ring no longer worn, whose account reads exactly as the
 * spec's (`The account`): own 5, the bear's 10 with 3 spent, the ring's 5 with
 * 2 spent and passed over, the old ring's 4 a leftover. `spent-below` is the
 * bear spent down to 1 left beside the ring worn whole, so the smaller grant is
 * the one in effect and the Gear row says so (the design review's pinned state).
 */
export function poolGrantSamples(variant: PoolGrantVariant): Sample[] {
	const fence = (...lines: string[]) => ['```sheet', ...lines, '```'].join('\n');
	const pool = (...lines: string[]): Sample => ({
		config: {
			id: 'hp',
			type: 'pool',
			label: 'HP',
			position: { col: 1, row: 1, width: 3, height: 2 },
			max: '30',
			hasTemp: true,
		} as ComponentConfig,
		body: fence('current: 22', ...lines),
	});
	const wildShape = (active: boolean): Sample => ({
		config: {
			id: 'wild_shape',
			type: 'stat-block',
			label: 'Wild Shape',
			position: { col: 4, row: 1, width: 6, height: 4 },
			recordName: 'Form',
			fields: [
				{ key: 'Active', type: 'toggle' },
				{ key: 'Modifiers', type: 'modifier' },
			],
			exclusive: 'Active',
			zones: [{ key: 'vitals' }, { key: 'changes' }],
		} as ComponentConfig,
		body: ['### Brown Bear', fence(`Active: ${active ? 'yes' : 'no'}`, 'Modifiers: hp.temp >= 10')].join('\n'),
	});
	const gear = (worn: boolean, col = 4): Sample => ({
		config: {
			id: 'gear',
			type: 'table',
			label: 'Gear',
			position: { col, row: col === 4 ? 1 : 5, width: 6, height: 2 },
			rowHeader: 'Item',
			openRows: true,
			columns: [
				{ key: 'Worn', type: 'toggle' },
				{ key: 'Modifiers', type: 'modifier' },
			],
		} as ComponentConfig,
		body: [
			'| Item | Worn | Modifiers |',
			'| --- | --- | --- |',
			`| Ring of Vitality | ${worn ? 'yes' : 'no'} | hp.temp >= 5 when Worn |`,
		].join('\n'),
	});
	if (variant === 'form-active') return [pool('temp: 3', 'spent · Wild Shape · Brown Bear: 4'), wildShape(true)];
	if (variant === 'form-ended') return [pool('temp: 3'), wildShape(false)];
	if (variant === 'item-active') return [pool('temp: 6'), gear(true)];
	if (variant === 'item-ended') return [pool('temp: 6'), gear(false)];
	if (variant === 'spent-below') {
		return [
			pool('temp: 0', 'spent · Wild Shape · Brown Bear: 9'),
			wildShape(true),
			{ ...gear(true), config: { ...gear(true).config, position: { col: 1, row: 5, width: 9, height: 2 } } },
		];
	}
	if (variant === 'door') {
		return [
			pool('temp: 5', 'spent · Wild Shape · Brown Bear: 3', 'spent · Gear · Ring of Vitality: 2', 'spent · Gear · Old ring: 4'),
			wildShape(true),
			{ ...gear(true), config: { ...gear(true).config, position: { col: 1, row: 5, width: 9, height: 2 } } },
		];
	}
	const active = variant === 'spell-active';
	return [
		pool('temp: 0'),
		{
			config: {
				id: 'spells',
				type: 'record-set',
				label: 'Spells',
				position: { col: 4, row: 1, width: 6, height: 3 },
				recordName: 'Spell',
				fields: [
					{ key: 'Active', type: 'toggle' },
					{ key: 'Modifiers', type: 'modifier' },
				],
			} as ComponentConfig,
			body: ['### False Life', fence(`Active: ${active ? 'yes' : 'no'}`, 'Modifiers: hp.temp >= 8 when Active')].join('\n'),
		},
	];
}

/**
 * The layout definition the dropdowns sheet enrols in through its form: Beast
 * shape chooses Creature type's option (`docs/features/text-value-modifiers.md`).
 */
export const OPTION_DEFINITIONS = [
	{ name: 'Beast shape', target: 'creature_type', operator: 'override', option: 'Beast' },
];

/**
 * Dropdowns a modifier chose (`docs/features/text-value-modifiers.md`): Size,
 * chosen Large by the Brown bear form in play through a typed part; Creature
 * type, chosen Beast by the layout's Beast shape, which the same form enrols;
 * Alignment, aimed at by a worn Gear row whose literal misses on case alone, so
 * D4 refuses it; Lifestyle, which nothing aims at, as the control; and Speed,
 * the B pattern, a Card set whose climb the form floors.
 */
export function modifierOptionsSamples(): Sample[] {
	const dropdown = (
		id: string,
		label: string,
		col: number,
		values: readonly string[],
		stored: string,
	): Sample => ({
		config: {
			id,
			type: 'card',
			label,
			position: { col, row: 1, width: 3, height: 1 },
			options: values.map((value) => ({ value })),
			hideNote: true,
		} as ComponentConfig,
		body: ['```sheet', `value: ${stored}`, '```'].join('\n'),
	});
	return [
		dropdown('size', 'Size', 1, ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'], 'Medium'),
		dropdown(
			'creature_type',
			'Creature type',
			4,
			['Aberration', 'Beast', 'Celestial', 'Construct', 'Dragon', 'Elemental', 'Fey', 'Fiend', 'Giant', 'Humanoid', 'Monstrosity', 'Ooze', 'Plant', 'Undead'],
			'Humanoid',
		),
		dropdown(
			'alignment',
			'Alignment',
			7,
			['Lawful good', 'Neutral good', 'Chaotic good', 'Lawful neutral', 'Neutral', 'Chaotic neutral', 'Lawful evil', 'Neutral evil', 'Chaotic evil'],
			'Neutral good',
		),
		dropdown('lifestyle', 'Lifestyle', 10, ['Poor', 'Modest', 'Comfortable', 'Wealthy'], 'Modest'),
		{
			config: {
				id: 'speed',
				type: 'card-set',
				label: 'Speed',
				// Two units wide at fixed sizing, so its four cards sit two to a
				// row at every width, a phone's included, rather than 3 + 1.
				position: { col: 1, row: 2, width: 2, height: 2 },
				sizing: 'fixed',
				entries: [{ key: 'walk' }, { key: 'climb' }, { key: 'fly' }, { key: 'swim' }],
				derived: 'value + mod.self',
				signed: false,
			} as ComponentConfig,
			body: ['```sheet', 'walk: 30', 'climb: 0', 'fly: 0', 'swim: 0', '```'].join('\n'),
		},
		{
			config: {
				id: 'gear',
				type: 'table',
				label: 'Gear',
				position: { col: 3, row: 2, width: 10, height: 1 },
				rowHeader: 'Item',
				columns: [
					{ key: 'Worn', type: 'toggle' },
					{ key: 'Modifiers', type: 'modifier', hideHeading: true },
				],
				rows: [{ label: 'Cursed amulet' }],
			} as ComponentConfig,
			body: [
				'| Item | Worn | Modifiers |',
				'| --- | --- | --- |',
				'| Cursed amulet | yes | alignment = option: Chaotic Evil when Worn |',
			].join('\n'),
		},
		{
			config: {
				id: 'wild_shape',
				type: 'stat-block',
				label: 'Wild Shape',
				position: { col: 1, row: 4, width: 12, height: 5 },
				recordName: 'Form',
				fields: [
					{ key: 'Active', type: 'toggle' },
					{ key: 'Modifiers', type: 'modifier' },
				],
				exclusive: 'Active',
				zones: [{ key: 'vitals' }, { key: 'changes' }],
			} as ComponentConfig,
			body: [
				'### Brown bear',
				'```sheet',
				'Active: yes',
				'Modifiers: size = option: Large; Beast shape; speed.walk = 40; speed.climb >= 30',
				'```',
			].join('\n'),
		},
	];
}

/** The modifier groups the group-target sheets declare (`docs/features/table-row-modifier-target.md`). */
export const GROUP_TARGET_GROUPS = [
	{ name: 'save', label: 'Saving throws' },
	{ name: 'skill', label: 'Skills' },
	{ name: 'attack', label: 'Attacks' },
	{ name: 'check', label: 'Checks' },
	{ name: 'dc', label: 'Defences' },
	{ name: 'dex_based', label: 'DX-based' },
	{ name: 'empty', label: 'Empty' },
];

/**
 * Which group-target sheet: the cloak alone, the cloak against a ring,
 * Frightened on, the errors, `long`, the cloak alone over a Skills table of
 * all eighteen 5e skills, for the editor's long rows list, or `inherit-off`,
 * Frightened on with Stealth out of the Skills table's row groups
 * (`inheritGroups: false`, its own list `dex_based` alone, which Frightened does
 * not aim at). A state of its own, so the Frightened shots keep their numbers.
 */
export type GroupTargetVariant = 'saves' | 'stacking' | 'frightened' | 'errors' | 'long' | 'inherit-off';

/** The eighteen 5e skills, the DX-based three in their own group too. */
const FIVE_E_SKILLS = [
	'Acrobatics', 'Animal handling', 'Arcana', 'Athletics', 'Deception', 'History',
	'Insight', 'Intimidation', 'Investigation', 'Medicine', 'Nature', 'Perception',
	'Performance', 'Persuasion', 'Religion', 'Sleight of hand', 'Stealth', 'Survival',
].map((label) => ({
	label,
	key: label.toLowerCase().replace(/ /g, '_'),
	...(['Acrobatics', 'Sleight of hand', 'Stealth'].includes(label) ? { groups: ['dex_based'] } : {}),
}));

/**
 * Modifiers aimed at groups (`docs/features/table-row-modifier-target.md`): a
 * Saves table whose six keyed rows are in `save` through the table's default; a
 * Skills table, Acrobatics also DX-based; Perception and Armour class cards in
 * `check` and `dc`; an Attacks list with open rows, two character rows both
 * Longsword, in `attack`; and Gear and Conditions tables whose rows push at the
 * groups. Each variant turns on what its views look at.
 */
export function groupTargetSamples(variant: GroupTargetVariant): Sample[] {
	const yes = (on: boolean) => (on ? 'yes' : 'no');
	const ringWorn = variant === 'stacking';
	const frightened = variant === 'frightened' || variant === 'inherit-off';
	const bless = variant === 'saves' || variant === 'frightened' || variant === 'long';
	const computed = (key: string) => [{ key, type: 'computed', formula: '2 + mod.self', publish: true, signed: true }];
	return [
		{
			config: {
				id: 'saves',
				type: 'table',
				label: 'Saves',
				position: { col: 1, row: 1, width: 3, height: 3 },
				rowHeader: 'Save',
				groups: ['save'],
				rows: [
					{ label: 'Strength', key: 'str' },
					{ label: 'Dexterity', key: 'dex' },
					{ label: 'Constitution', key: 'con' },
					{ label: 'Intelligence', key: 'int' },
					{ label: 'Wisdom', key: 'wis' },
					{ label: 'Charisma', key: 'cha' },
				],
				columns: computed('Bonus'),
			} as unknown as ComponentConfig,
			body: null,
		},
		{
			config: {
				id: 'skills',
				type: 'table',
				label: 'Skills',
				position: { col: 4, row: 1, width: 3, height: 2 },
				rowHeader: 'Skill',
				groups: ['skill'],
				rows:
					variant === 'long'
						? FIVE_E_SKILLS
						: [
								{ label: 'Acrobatics', key: 'acrobatics', groups: ['dex_based'] },
								{ label: 'Athletics', key: 'athletics' },
								{
									label: 'Stealth',
									key: 'stealth',
									groups: ['dex_based'],
									...(variant === 'inherit-off' ? { inheritGroups: false } : {}),
								},
							],
				columns: computed('Bonus'),
			} as unknown as ComponentConfig,
			body: null,
		},
		{
			config: {
				id: 'perception',
				type: 'card',
				label: 'Perception',
				position: { col: 7, row: 1, width: 2, height: 1 },
				derived: '12 + mod.self',
				groups: ['check'],
			} as unknown as ComponentConfig,
			body: null,
		},
		{
			config: {
				id: 'armour_class',
				type: 'card',
				label: 'Armour class',
				position: { col: 9, row: 1, width: 2, height: 1 },
				derived: '15 + mod.self',
				groups: ['dc'],
			} as unknown as ComponentConfig,
			body: null,
		},
		{
			config: {
				id: 'attacks',
				type: 'table',
				label: 'Attacks',
				position: { col: 7, row: 2, width: 6, height: 2 },
				rowHeader: 'Attack',
				openRows: true,
				groups: ['attack'],
				columns: [{ key: 'To hit', type: 'computed', formula: '5 + mod.self', publish: true, signed: true }],
			} as unknown as ComponentConfig,
			body: ['| Attack |', '| --- |', '| Longsword |', '| Longsword |'].join('\n'),
		},
		{
			config: {
				id: 'gear',
				type: 'table',
				label: 'Gear',
				position: { col: 1, row: 4, width: 6, height: 2 },
				rowHeader: 'Item',
				openRows: true,
				columns: [
					{ key: 'Worn', type: 'toggle' },
					{ key: 'Modifiers', type: 'modifier', hideHeading: true },
				],
			} as unknown as ComponentConfig,
			body: [
				'| Item | Worn | Modifiers |',
				'| --- | --- | --- |',
				'| Cloak of Protection | yes | @save += 1 as item when Worn |',
				`| Ring of Strength Saves | ${yes(ringWorn)} | saves.str += 2 as item when Worn |`,
				...(variant === 'errors'
					? ['| Old charm | yes | @saves += 1 |', '| Hollow token | yes | @empty += 1 |']
					: []),
			].join('\n'),
		},
		{
			config: {
				id: 'conditions',
				type: 'table',
				label: 'Conditions',
				position: { col: 7, row: 4, width: 6, height: 2 },
				rowHeader: 'Condition',
				openRows: true,
				columns: [
					{ key: 'Active', type: 'toggle' },
					{ key: 'Modifiers', type: 'modifier', hideHeading: true },
				],
			} as unknown as ComponentConfig,
			body: [
				'| Condition | Active | Modifiers |',
				'| --- | --- | --- |',
				`| Frightened | ${yes(frightened)} | @save, @skill, @attack, @check, @dc += -1 as status when Active |`,
				`| Bless | ${yes(bless)} | @attack, @save += 1 when Active |`,
				...(variant === 'errors'
					? ['| Jack of All Trades | yes | @skill += 1 where: Training == 0 |']
					: []),
			].join('\n'),
		},
	];
}

/**
 * Round Tracks, one card per state a segment can be drawn in
 * (`docs/features/track-segment-shape.md`, Held by eye). Every Track but the two
 * square ones takes `shape: 'round'`, so the round and the square of the same
 * run sit side by side and can be measured against each other:
 *
 * - **Round** and **Square**: five at 2, full circles beside empty ones, and the
 *   square run of the same count, which must be the same length (state 6).
 * - **Round (two marks)** and **Square (two marks)**: the pill against the
 *   square segment it replaces, one and a half lit, same width (states 1, 6).
 * - **Round (four marks)**: four pills of four marks at 6, the second half lit;
 *   the `hold` view presses it to draw the pending ghost past the fill (state 1).
 * - **Round (granted)**: `3 + mod.self` with the Talisman's two, at 4, so the
 *   granted tail of two dashed circles follows a wider join, one lit (state 2).
 * - **Round (shackled)**: `5 + mod.self` with the Shackles' −2, holding 4, so one
 *   slashed filled circle and one slashed empty one (state 3).
 * - **Round (over)** and **Round (far)**: a `count: 3` run holding 5, two over;
 *   and one holding 150, whose over part is the `+147` pill (state 3).
 * - **Round (named)**: levels carrying `E` and `☠`, at 2, so the `E` is on a lit
 *   circle and the `☠` on an empty one, for the ink measurement (state 4).
 * - **Round (harm)**: six at 4, deepening toward the last circle (state 5).
 * - **Death saves**: the row set the recipe draws, successes progress and
 *   failures harm, the class on both runs.
 * - **Inspiration**: a checkbox, one segment of one mark, beside Death saves, so
 *   the level ring and a round run are seen together. It carries
 *   `shape: 'round'` too, which a flag does not read: the ring is a ring either
 *   way.
 */
export function roundTrackSamples(): Sample[] {
	const fence = (...lines: string[]) => ['```sheet', ...lines, '```'].join('\n');
	const run = (
		id: string,
		label: string,
		col: number,
		row: number,
		config: Record<string, unknown>,
		value: string,
		round = true,
	): Sample => ({
		config: {
			id,
			type: 'track',
			label,
			position: { col, row, width: 4, height: 1 },
			...(round ? { shape: 'round' } : {}),
			...config,
		},
		body: fence(`value: ${value}`),
	});
	return [
		run('round_plain', 'Round', 1, 1, { count: 5 }, '2'),
		run('square_plain', 'Square', 5, 1, { count: 5 }, '2', false),
		run('round_two_marks', 'Round (two marks)', 9, 1, { count: 3, marks: 2 }, '3'),
		run('square_two_marks', 'Square (two marks)', 1, 2, { count: 3, marks: 2 }, '3', false),
		run('round_quartered', 'Round (four marks)', 5, 2, { count: 4, marks: 4 }, '6'),
		run('round_granted', 'Round (granted)', 9, 2, { count: '3 + mod.self' }, '4'),
		run('round_shackled', 'Round (shackled)', 1, 3, { count: '5 + mod.self' }, '4'),
		run('round_over', 'Round (over)', 5, 3, { count: 3 }, '5'),
		run('round_far', 'Round (far)', 9, 3, { count: 3 }, '150'),
		run('round_named', 'Round (named)', 1, 4, { levels: ['Rested', 'Tired:E', 'Spent', 'Dead:☠'] }, '2'),
		run('round_harm', 'Round (harm)', 5, 4, { count: 6, sense: 'harm' }, '4'),
		{
			config: {
				id: 'round_death_saves',
				type: 'track',
				label: 'Death saves',
				position: { col: 9, row: 4, width: 4, height: 2 },
				shape: 'round',
				count: 3,
				rows: [
					{ key: 'successes', name: 'Successes', sense: 'progress' },
					{ key: 'failures', name: 'Failures', sense: 'harm' },
				],
			} as unknown as ComponentConfig,
			body: fence('successes: 1', 'failures: 2'),
		},
		run('round_inspiration', 'Inspiration', 5, 5, { count: 1 }, 'yes'),
		{
			config: {
				id: 'round_gear',
				type: 'table',
				label: 'Worn items',
				position: { col: 1, row: 5, width: 4, height: 2 },
				rowHeader: 'Worn',
				openRows: true,
				columns: [{ key: 'Modifiers', type: 'modifier', hideHeading: true }],
			} as ComponentConfig,
			body: [
				'| Worn | Modifiers |',
				'| --- | --- |',
				'| Talisman of Endurance | round_granted.count += 2 |',
				'| Shackles | round_shackled.count += -2 |',
			].join('\n'),
		},
	];
}

/**
 * The row-fill sheet: a Card set and a Group in sheet rows made taller than
 * their children need, beside the same two setting their own rows, so the cards
 * and the children are seen reaching the row's foot in both (SPEC §8;
 * `harness/measure-row-fill.mjs` measures it). The shape is the one first seen
 * on a vault sheet, where four ability cards stopped short of a Proficiency
 * bonus card beside them.
 *
 * - **Row 1, the failing case.** Proficiency bonus is a derived card with its
 *   value's pill under the number, which makes it the tallest thing in the row.
 *   Beside it, Abilities is a Card set of four plain entries and Senses a Group
 *   of two plain cards, both shorter than the row they sit in.
 * - **Row 2, the control.** Saving throws is a Card set whose entries are
 *   derived, so its own cards set the row, beside a plain Armor class. Its cards
 *   reached the foot before the fix as well, which is what says the defect was
 *   height not handed down, rather than something about the cards.
 * - **Row 3, a level in.** Defenses is a Group holding a Group holding a card,
 *   beside Movement, a vertical Card set of three that is taller than both, so
 *   the depth-two case is in the same shot.
 */
export function rowFillSamples(): Sample[] {
	const fence = (...lines: string[]) => ['```sheet', ...lines, '```'].join('\n');
	const card = (
		id: string,
		label: string,
		position: { col: number; row: number; width: number; height: number },
		extra: Record<string, unknown> = {},
	): ComponentConfig => ({ id, type: 'card', label, position, ...extra });
	const entries = [
		{ key: 'STR', name: 'Strength' },
		{ key: 'DEX', name: 'Dexterity' },
		{ key: 'CON', name: 'Constitution' },
		{ key: 'WIS', name: 'Wisdom' },
	];
	return [
		{
			config: card('fill_prof', 'Proficiency bonus', { col: 1, row: 1, width: 2, height: 1 }, { derived: 'value + 2' }),
			body: fence('value: 1'),
		},
		{
			config: {
				id: 'fill_abilities',
				type: 'card-set',
				label: 'Abilities',
				position: { col: 3, row: 1, width: 6, height: 1 },
				entries,
				signed: false,
			} as ComponentConfig,
			body: fence('STR: 10', 'DEX: 16', 'CON: 14', 'WIS: 12'),
		},
		{
			config: {
				id: 'fill_senses',
				type: 'group',
				label: 'Senses',
				position: { col: 9, row: 1, width: 4, height: 1 },
				children: [
					card('fill_perception', 'Perception', { col: 1, row: 1, width: 2, height: 1 }),
					card('fill_insight', 'Insight', { col: 3, row: 1, width: 2, height: 1 }),
				],
			},
			body: null,
			children: { fill_perception: fence('value: 13'), fill_insight: fence('value: 11') },
		},
		{
			config: {
				id: 'fill_saves',
				type: 'card-set',
				label: 'Saving throws',
				position: { col: 1, row: 2, width: 6, height: 1 },
				entries: entries.slice(0, 3),
				derived: 'value + 2',
			} as ComponentConfig,
			body: fence('STR: 0', 'DEX: 1', 'CON: 1'),
		},
		{
			config: card('fill_ac', 'Armor class', { col: 7, row: 2, width: 2, height: 1 }),
			body: fence('value: 15'),
		},
		{
			config: {
				id: 'fill_movement',
				type: 'card-set',
				label: 'Movement',
				position: { col: 1, row: 3, width: 2, height: 1 },
				direction: 'vertical',
				entries: [
					{ key: 'walk', name: 'Walk' },
					{ key: 'climb', name: 'Climb' },
					{ key: 'swim', name: 'Swim' },
				],
				signed: false,
			} as ComponentConfig,
			body: fence('walk: 30', 'climb: 15', 'swim: 15'),
		},
		{
			config: {
				id: 'fill_defenses',
				type: 'group',
				label: 'Defenses',
				position: { col: 3, row: 3, width: 4, height: 1 },
				children: [
					{
						id: 'fill_wards',
						type: 'group',
						label: 'Wards',
						position: { col: 1, row: 1, width: 4, height: 1 },
						children: [card('fill_ward', 'Ward', { col: 1, row: 1, width: 4, height: 1 })],
					},
				],
			},
			body: null,
			children: { fill_ward: fence('value: 2') },
		},
	];
}

/**
 * The sorted sheet (`docs/features/sorted-entries.md` § Held by looking): a Table
 * sorted by two keys, the second under a hidden heading, beside the same Table in
 * the note's order, and a Record set sorted, with its line, beside a grouped one
 * sorted inside its groups. What each starts sorted by is `SORTED_KEYS`, which
 * the harness hands its in-memory store.
 */
export function sortedSamples(): Sample[] {
	const gearColumns = [
		{ key: 'Qty', type: 'number', total: true },
		{ key: 'Weight', type: 'number' },
		{ key: 'Worn', type: 'toggle', hideHeading: true },
		{ key: 'Load', type: 'level', levels: ['Light', 'Normal', 'Heavy'], input: 'select' },
		{ key: 'Value', type: 'computed', formula: 'Qty * Weight' },
	];
	const gearBody = [
		'| Item | Qty | Weight | Worn | Load |',
		'| --- | --- | --- | --- | --- |',
		'| Rations | 5 | 0.5 | no | 0 |',
		'| Hempen rope | 1 | 10 | no | 1 |',
		'| Dagger | 2 | 1 | yes | 0 |',
		'| Shield | 1 | 6 | yes | 2 |',
		'| Mystery box | 1 | heavy | no | 2 |',
		'| Lantern | 1 | 2 | no | 0 |',
	].join('\n');
	const gear = (id: string, label: string, col: number): Sample => ({
		config: {
			id,
			type: 'table',
			label,
			position: { col, row: 1, width: 6, height: 5 },
			rowHeader: 'Item',
			openRows: true,
			columns: gearColumns,
		} as ComponentConfig,
		body: gearBody,
	});
	const record = (name: string, fence: string[]): string =>
		[`### ${name}`, '```sheet', ...fence, '```', ''].join('\n');
	const spells = [
		['Fireball', '3', 'yes'],
		['Shield', '1', 'yes'],
		['Mage Hand', '0', 'no'],
		['Magic Missile', '1', 'yes'],
		['Wish', 'nine', 'no'],
		['Light', '0', 'yes'],
		['Sleep', '1', 'no'],
	];
	const spellBody = ['', ...spells.map(([name, level, prepared]) => record(name as string, [`Level: ${level}`, `Prepared: ${prepared}`]))].join(
		'\n',
	);
	return [
		gear('sorted_gear', 'Sorted gear', 1),
		gear('unsorted_gear', 'Gear in note order', 7),
		{
			config: {
				id: 'sorted_spells',
				type: 'record-set',
				label: 'Sorted spells',
				position: { col: 1, row: 6, width: 6, height: 5 },
				recordName: 'Spell',
				fields: [
					{ key: 'Level', type: 'number' },
					{ key: 'Prepared', type: 'toggle' },
				],
			} as ComponentConfig,
			body: spellBody,
		},
		{
			config: {
				id: 'grouped_sorted_spells',
				type: 'record-set',
				label: 'Spells by level',
				position: { col: 7, row: 6, width: 6, height: 5 },
				recordName: 'Spell',
				groupBy: 'Level',
				fields: [
					{ key: 'Level', type: 'number' },
					{ key: 'Prepared', type: 'toggle' },
				],
			} as ComponentConfig,
			body: spellBody,
		},
	];
}

/**
 * What the sorted sheet starts sorted by, by component id: Sorted gear by Worn,
 * on first, then Weight, high to low; Sorted spells by Level, then Name; the
 * grouped list by Name inside each group. Gear in note order holds none.
 */
export const SORTED_KEYS: Readonly<Record<string, readonly { by: string; dir: 'asc' | 'desc' }[]>> = {
	sorted_gear: [
		{ by: 'Worn', dir: 'desc' },
		{ by: 'Weight', dir: 'desc' },
	],
	sorted_spells: [
		{ by: 'Level', dir: 'asc' },
		{ by: '', dir: 'asc' },
	],
	grouped_sorted_spells: [{ by: '', dir: 'asc' }],
};
