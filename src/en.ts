/*
 * The fixed text a user reads at more than one site, one copy of each.
 *
 * **Named `en.ts` because of the lint, not because of a locale.** The plugin has
 * one language. `obsidianmd/ui/sentence-case` reads only a string literal written
 * at a call site it knows, so a shared constant passes it unread; the plugin's
 * `sentence-case-locale-module` rule reads every string in an exported object
 * literal, but only in a file whose name says `en`, and `eslint.config.mts`
 * switches it on for this one. So a label kept here has the one copy
 * `docs/PATTERNS.md` §1 asks for and is still read for sentence case. The
 * ruling, and what the alternatives would have cost, is in §1.
 *
 * **Keep it an object literal.** The rule reads string literals inside an
 * exported object and nothing else: a bare `export const X = '…'` here passes
 * unread, and so does a template with an expression in it. Text with one site
 * stays a literal at that site, where the call-site rule reads it.
 */

import type { KindFieldType, ModifierOperator } from './types';

export const TEXT = {
	/**
	 * The way from a keyed markdown view to its sheet: the command, the markdown
	 * view's header action and its pane menu entry (`view/open-as-sheet.ts`).
	 */
	openAsSheet: 'Open as sheet',
	/**
	 * The way back from a sheet to its note's markdown: the command, the sheet's
	 * header action and its pane menu entry (`view/sheet-view.ts`).
	 */
	openAsMarkdown: 'Open as Markdown',
	/**
	 * A character's snapshots (`docs/features/character-snapshots.md`): the
	 * sheet's header action and its pane menu entry, and the snapshot view's
	 * entry, which all open the snapshots modal (`snapshot-modal.ts`).
	 */
	snapshots: 'Snapshots',
	/** The modal's button that opens its entry, and the guide page that names it. */
	newSnapshot: 'New snapshot',
	/** The entry's button, and the guide page that names it. */
	takeSnapshot: 'Take snapshot',
	/** The two commands' names, which the guide page names. */
	takeSnapshotCommand: 'Take a snapshot',
	showSnapshots: 'Show snapshots',
	/** The snapshot view's pane menu entry, and the guide page that names it. */
	deleteSnapshot: 'Delete snapshot',
	/**
	 * The sheet's header action whose menu lists the layout's reset triggers
	 * (`docs/features/placed-trigger-buttons.md`), and the layout editor's
	 * trigger list description, which tells an author where to find it.
	 */
	resetTriggers: 'Reset triggers',
	/**
	 * The command that offers the same triggers where the app draws no header
	 * (`docs/features/reset-triggers-command.md`): its name, and the
	 * **Rest buttons** recipe that names it (`site/guide/recipes.md`).
	 */
	startResetTrigger: 'Start a reset trigger',
	/**
	 * Leaving a snapshot compare (`docs/features/snapshot-compare.md`): the
	 * banner's button, the history action's name while comparing, the sheet's
	 * pane menu entry, the blocked press's sentence and the guide page.
	 */
	backToNow: 'Back to now',
	/**
	 * What a compare says of a component or a part only today's layout has: the
	 * placeholder's line and the words read with a dimmed part's name.
	 */
	addedSinceSnapshot: 'Added since this snapshot',
	/**
	 * A compare's two modes (`docs/features/snapshot-banner.md` § Marked |
	 * Clean): the radios' words, the Changes list's lead line while *Clean* is
	 * chosen, and the guide page that names them.
	 */
	markedMode: 'Marked',
	cleanMode: 'Clean',
	/**
	 * A compare's list of every marked place and layout change: the button's
	 * accessible name's lead and the list's own name.
	 */
	changes: 'Changes',
	/**
	 * The way from the layout editor to the same file as text: the pane's header
	 * action, its "cannot be edited" and kept-draft blocks, and the guide pages
	 * that name it (`docs/features/layout-json-view.md` §2, `site/guide/guide.test.ts`).
	 */
	editAsJson: 'Edit as JSON',
	/**
	 * The way back from the JSON view to the layout editor: the view's header
	 * action (`view/layout-json-view.ts`), kept beside `editAsJson` so the pair
	 * of doors is worded in one place (`docs/features/layout-json-view.md` §2).
	 */
	editInLayoutEditor: 'Edit in layout editor',
	/** The JSON view's **Apply**: its button and the guide pages that name it. */
	applyJson: 'Apply',
	/**
	 * The JSON view's search panel, CodeMirror's own, worded here rather than
	 * in its lower-case defaults (`editor/json-codemirror.ts`).
	 */
	jsonSearchFind: 'Find',
	jsonSearchReplace: 'Replace',
	jsonSearchNext: 'Next',
	jsonSearchPrevious: 'Previous',
	jsonSearchAll: 'All',
	jsonSearchMatchCase: 'Match case',
	jsonSearchRegexp: 'Regular expression',
	jsonSearchWholeWord: 'Whole word',
	jsonSearchReplaceAll: 'Replace all',
	jsonSearchClose: 'Close',
	/**
	 * A Table draft's own delete control, its accessible name and its tooltip:
	 * one control named twice, so renaming one renames the other
	 * (`docs/features/table-add-row-draft.md`).
	 */
	discardNewRow: 'Discard new row',
	/**
	 * The compendium editor (`docs/features/compendium-editor-layout.md`, **The
	 * names**): its two commands, the picker's way into it, and what a page whose
	 * book or game is not to be changed says and offers. The guide page names every one.
	 */
	openCompendiumEditor: 'Open compendium editor',
	saveInCompendiumEditor: 'Save in compendium editor',
	openInCompendiumEditor: 'Open in compendium editor',
	readOnly: 'Read-only',
	fieldsReadOnly: 'Fields are read-only',
	/** What is wrong with a game's files: the line of the editor's left side, and what an empty table says of it. */
	compendiumProblems: 'Problems',
	/** The switch on a kind's field, which the table of entries names where it has no columns for want of one. */
	columnAndFilter: 'Show as a column and filter',
	/** On a kind's page, and in the table of one that has no fields, which leads there. */
	addField: 'Add field',
	editACopy: 'Edit a copy',
	allowEditing: 'Allow editing',
	/**
	 * The ways to make a game and its kinds: in the menu beside the editor's games,
	 * in its empty states and in the layout editor.
	 */
	newGame: 'New game',
	/** The game's page, and the last heading on it, each a line of that menu too. */
	gameSettings: 'Game settings',
	deletedLately: 'Deleted lately',
	/** The page of a game's books: its title, the heading of the left side that opens it, and its ways to one more. */
	books: 'Books',
	newBook: 'New book',
	importBook: 'Import a book',
	/** A game's variables: the row of the left side, the title of their page and what its table is called. */
	variables: 'Variables',
	/** Two columns of that table, and the two boxes of a variable's own page that they show. */
	inFormulas: 'In formulas',
	chooseVariable: 'Choose a variable',
	notListed: 'Not listed',
	alsoCalled: 'Also called',
	/** Said wherever a book's name is asked for and there is none. */
	nameTheBook: 'Give the book a name.',
	/** The same for a variable's. */
	nameTheVariable: 'Give the variable a name.',
	/**
	 * The ways into an import (`docs/features/compendium-import.md`): the line
	 * under **New game** in that menu and the button in the empty states, the command,
	 * and the one on each book that an import made.
	 */
	importFile: 'Import',
	importCompendium: 'Import compendium entries from a file',
	updateFromFile: 'Update from a file',
	/** Its menu for a book that updates another, and what the writer and the page say of it. */
	newerVersionOf: 'Newer version of',
	/** The switch of the picker and of the editor's table, which the import's page names. */
	showReplacedEntries: 'Show replaced entries',
	/** The picker's way back from **Review**, and the room its button keeps for these words. */
	showAll: 'Show all',
	/** The command, the settings tab's button, and the picker's for a list set up wrongly. */
	openLayoutEditor: 'Open layout editor',
	addKind: 'Add kind',
	editCompendium: 'Edit compendium',
	editThisKind: 'Edit this kind',
	/** A field that is on or off, as **Holds** names it in the layout editor and on a kind's page. */
	yesOrNo: 'Yes or no',
	/**
	 * What a list of modifier groups is called where a change is aimed at one:
	 * the **Value** select's optgroup and the chips under it, on the sheet's
	 * modifier form and the layout editor's **Changes** alike
	 * (`docs/features/table-row-modifier-target.md` D11). Never **Groups**: a
	 * Group is a container.
	 */
	modifierGroups: 'Modifier groups',
	/**
	 * Why a change aimed at a level or a flag may not add to it: the sheet's row
	 * popup, the modifier form and the layout editor's definitions report all
	 * say it (`docs/features/non-number-modifiers.md` D6). The fault only: the
	 * fix names two operators by their labels, which the lint reads as words
	 * out of sentence case, so `formula/modifier-states.ts` composes it from
	 * `OPERATOR_LABELS` as `STATE_REFUSES_ADD`, the one spelling every surface
	 * shows.
	 */
	stateRefusesAdd: 'Adds to cannot change a level or a flag.',
	/**
	 * Why a change aimed at a buffer may only be an At least: the row popup, the
	 * modifier form and the layout editor's definitions report all say it
	 * (`docs/features/granted-temporary-points.md` D2). The fault only, on
	 * `stateRefusesAdd`'s terms: `formula/modifier-buffers.ts` composes the fix
	 * from `OPERATOR_LABELS` as `BUFFER_TAKES_AT_LEAST`.
	 */
	bufferRefusesOperator: 'Temporary points do not add up, so only the highest grant applies.',
	/**
	 * Why an Adds to or an At least may not choose a dropdown's option: the row
	 * popup, the modifier form and the layout editor's definitions report all
	 * say it (`docs/features/text-value-modifiers.md` D3). The faults only, on
	 * `stateRefusesAdd`'s terms: `formula/modifier-choices.ts` composes the fix
	 * from `OPERATOR_LABELS`.
	 */
	choiceRefusesAdd: 'Adds to cannot choose an option.',
	choiceRefusesAtLeast: 'At least cannot choose an option.',
	/**
	 * What a grant's amount means, under the field it is typed into: the sheet's
	 * modifier form and the layout editor's definitions field
	 * (`docs/features/granted-temporary-points.md`), in the position legend's
	 * spelling.
	 */
	grantLegend: "Whole points. The highest grant, or the pool's own, applies.",
	/**
	 * What a name a component builds for itself is called, wherever a reader
	 * sees a published name: a picker, a breakdown, a form's change line, a reach
	 * line (`docs/features/published-name-labels.md`). Full labels with no short,
	 * so a tight surface draws them whole. A Pool's `<id>.max` and `<id>.temp`.
	 */
	poolMaximum: 'Maximum',
	poolTemporary: 'Temporary',
	/** A numeric Track's `<id>.count`. */
	trackLength: 'Length',
	/** A Stat block's `<id>.active` and `<id>.uses`. */
	statBlockActive: 'Active',
	statBlockUsesLeft: 'Uses left',
	/** A Passport's name, `<id>.<nameKey>`. */
	passportName: 'Name',
} as const;

/**
 * What each modifier operator is called, which is what an author picks: the
 * sheet's modifier form and the layout editor's definitions list offer the
 * same three, in this order (`docs/features/character-forms.md`). A `Record`
 * over the operator, so a fourth does not compile until it has a word here, and
 * one copy so the two surfaces cannot call one operator two things. Words for
 * what an item does rather than the stored ids, which read like the engine.
 */
export const OPERATOR_LABELS: Readonly<Record<ModifierOperator, string>> = {
	add: 'Adds to',
	override: 'Sets',
	upgrade: 'At least',
};

/** The five things a compendium's field may hold, as a kind's page and an import name them. */
export const FIELD_TYPE_LABELS: Readonly<Record<KindFieldType, string>> = {
	text: 'Text',
	number: 'Number',
	toggle: TEXT.yesOrNo,
	list: 'List',
	prose: 'Long text',
};
