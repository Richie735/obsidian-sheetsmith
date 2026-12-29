/*
 * The configuration panel of the layout editor: the right-hand region, and
 * everything in it. Whatever the pane's one selection names — a component's own
 * form, or the layout's own settings — this is what draws it and what its
 * controls write.
 *
 * Split out of `layout-editor.ts`, which drew the tree of what a layout holds
 * *and* the panel configuring whichever one is selected — its own class doc's
 * words, and `docs/PATTERNS.md` §1's test failed in them. `schematic-gestures.ts`
 * was the cut before this one and this is the same move: a module in `editor/`
 * named for the surface it drives, parameterised over a small host interface, so
 * the editor's structure — the file, the picker, the schematics list, the pending
 * focus and flash — stays out of reach rather than being handed over wholesale.
 *
 * **The seam is the editor's own `Regions`**, which was already `{ outline,
 * panel }`: two elements drawn by two disjoint sets of methods. So this took the
 * whole region rather than only its largest cluster. Drawing the component form
 * here and leaving the layout's own settings behind would have left the file
 * drawing into both regions, and §1's "and" exactly where it was — a smaller
 * diff that fixes nothing.
 *
 * **What came with it, and why the panel rather than the host holds it.** The
 * trigger list and the function library are *fields of this region*, and the
 * pane reads them back on close so a definition typed and not committed is not
 * lost. That read is `commitPending`, which is the whole of what the editor asks
 * back: the field references stay with the region that created them, because a
 * reference held one level up would be the outer half knowing which controls the
 * inner half drew.
 *
 * **The four position numbers are part of that**, and they were the exception
 * this argument had to be applied to twice. A schematic gesture moves a block
 * and the open form's `col`, `row`, `width` and `height` follow by being
 * written rather than by the pane being torn down around a field the author is
 * standing in — so *something* reaches into this region between renders. That
 * something is `syncPositionFields`, and it is this module's: it writes only
 * into the element this module drew, addressing it by a token this module mints.
 * Left one level up it was the outer half querying for controls the inner half
 * created, which is the same rule broken by DOM query instead of by reference,
 * and it put the token and the four keys in two files that nothing holds
 * together. `SchematicHost` still names the member, because the gesture is what
 * asks for it; the editor answers it by delegating here.
 *
 * **What did not come with it: the inline-error map.** `fieldErrors` is the
 * decision `docs/PATTERNS.md` §11 left open, and it is the host's rather than
 * this module's — not because both regions draw errors (only this one does), but
 * because the map outlives the render that filled it. The editor replays it
 * after every rebuild, over the whole pane, from `restoreFieldErrors`, and drops
 * the entries whose field is gone. Held here it would be state the replay cannot
 * see, and a panel rebuilt on a selection change is precisely when an error has
 * to survive. So the host carries it, by reference, exactly as `ListContext` and
 * `ResetFieldContext` already carry the same map into `list-fields.ts` and
 * `reset-field.ts` — this is the third consumer of a shape those two settled.
 *
 * **And the pair did not survive as a pair.** `fieldError` was a one-line
 * binding of `field-error.ts`'s `showFieldError` to that map, and the split shows
 * it was never a member worth sharing: this module keeps a private one over the
 * host's map, and the editor's one remaining caller spells `showFieldError`
 * directly. Sharing the binding would be sharing a partial application of
 * something already extracted, where §1 asks for the application in one place —
 * and it is in one place, in `field-error.ts`.
 *
 * **`listContext` stayed behind the host, and `renderChildOrder` came here.**
 * They looked like one question and are not. Every caller of `renderChildOrder`
 * is in this file, and it draws into the panel's own form, so it moves. Every
 * caller of `listContext` is *also* in this file — but what it assembles is the
 * editor's, not the panel's: the pending focus token and the pending flash token
 * that the next render applies, the shared drag cursor no list may read as
 * another's, and a modal opened on the plugin's `app`. Those four are what
 * moving it would cost — `ListContext` has seven members and the host already
 * carries three of them, `persist`, `redraw` and `errors` — so one host member
 * would become four the panel has no other use for, and this module would be put
 * in charge of state the render loop one level up is the only thing that can
 * apply.
 *
 * **Not here: the outline.** The tree and its rows, the add row, the schematics
 * and their paint, and the walk that finds what is selected all stay in
 * `layout-editor.ts`, and the picker and its file operations are
 * `layout-file-row.ts`'s. Nor the arithmetic, nor the gestures: `preview-grid.ts`
 * and `schematic-gestures.ts` were the first two cuts of the same file and this
 * is the third.
 */

import { Setting, setIcon } from 'obsidian';
import { renderGroupChips } from '../components/group-chips';
import { memberGroupsOf, ownGroups } from '../components/member-groups';
import { parseModifierGroups, undeclaredGroup } from '../parse/modifier-groups';
import { acceptsChildren } from './accepts-children';
import { keyRename, RenameIntent } from '../component-rename-migration';
import { renderZonesField } from './zones-field';
import { refusedRename } from './rename-refusal';
import { getComponent } from '../components';
import { placedComponentName } from './component-name';
import { conditionMet } from './config-fields';
import {
	modifierTargetSource,
	ModifierTargetSource,
	namedGroups,
	namesAnything,
} from '../formula/modifier-targets';
import { vocabularySource } from '../formula/vocabulary';
import { fencedKeyProblem } from '../parse/fenced';
import { parseModifierDefinitions } from '../parse/modifier-definitions';
import { WalkEntry } from '../parse/layout-walk';
import { onCommit } from './field-commit';
import { levelListsOf, levelReorderNotice } from './level-reorder';
import { publishesAnything, renderPublishedNames } from './published-names';
import { showFieldError } from './field-error';
import { formulaProblem } from './field-formula';
import { groupHeading, panelTitle } from './form-group';
import {
	commitFunctionLibrary,
	FunctionLibraryField,
	renderFunctionLibrary,
} from './function-library-field';
import {
	ListContext,
	moveItem,
	renderColumnsEditor,
	ItemDetail,
	renderEntriesEditor,
	setOptional,
	renderRowsEditor,
} from './list-fields';
import {
	ModifierDefinitionsField,
	renderModifierDefinitions,
	ReportRow,
} from './modifier-definitions-field';
import { NoteEnrolments } from '../undeclared-modifier-report';
import { renderPromotedFields } from './promoted-fields-field';
import {
	commitModifierTypes,
	ModifierTypesField,
	renderModifierTypes,
} from './modifier-types-field';
import {
	commitModifierGroups,
	ModifierGroupsField,
	renderModifierGroups,
} from './modifier-groups-field';
import {
	commitTemplate,
	CompendiumFieldContext,
	pickingList,
	renderCompendiumSettings,
	renderKindField,
	renderTemplateField,
	TemplateField,
} from './compendium-field';
import type { EditorTarget } from './compendium-editor';
import { CompendiumReading } from './compendium-reading';
import { commitLineList, LineListField } from './line-list-field';
import { DEFAULT_COLUMNS, labelTaken, Layout } from '../parse/layout';

import { renderResetField } from './reset-field';
import {
	commitTriggerList,
	renderTriggerList,
	TriggerListField,
} from './trigger-list-field';
import {
	ComponentConfig,
	ComponentDefinition,
	ConfigFieldSpec,
	GRID_POSITION_KEYS,
	GridPosition,
	isContainer,
	ModifierGroup,
	placesChildren,
} from '../types';
import { childIsPlaced, innerPlacement, walkLayout } from '../view/grid-cells';
import { clamp, lastColumn } from './preview-grid';

/**
 * How a position field is addressed, wherever it is addressed from.
 *
 * The keys themselves are `GRID_POSITION_KEYS`, beside the type they are the
 * keys of: the parser walks the same four to validate them, and a list that can
 * fall short of `GridPosition` is a field the form never offers.
 */
export function positionToken(id: string, key: keyof GridPosition): string {
	return `pos-${id}-${key}`;
}

/**
 * The focus token of the panel's title, minted by `renderTitle` and read by the
 * editor's reveal (`docs/features/layout-editor-narrow-regime.md` §4), so the
 * two cannot spell it differently — `canvas.ts`'s `previewToken` and `tree.ts`'s
 * `rowToken` beside it.
 */
export const PANEL_TITLE_TOKEN = 'panel-title';

/** **Back to the selection**'s token, read by the same reveal as the button it lands in reach. */
export const PANEL_BACK_TOKEN = 'panel-back';

/** The title row's class, which the same reveal lands at the leaf's top. */
export const PANEL_TITLE_ROW_CLASS = 'sheetsmith-panel-title-row';

/**
 * The focus token of a component's **ID** field. Exported so the editor can
 * follow a rename with it: the token carries the id, and focus lands on the
 * same field under its new token after the redraw, as `label-<id>` does across
 * a label commit.
 */
export function idToken(id: string): string {
	return `id-${id}`;
}

/** The focus token of a component's **Label** field. */
export function labelToken(id: string): string {
	return `label-${id}`;
}

/** The focus token of a component's **Short label** field. */
export function shortLabelToken(id: string): string {
	return `short-label-${id}`;
}

/**
 * The focus token of a field a component's `configFields` declares. Called with
 * an empty `key`, it is the prefix every such token on that component shares,
 * which is how a rename finds them (`renamed-token.ts`).
 */
export function configToken(id: string, key: string): string {
	return `cfg-${id}-${key}`;
}

/** A `text-list` value as the layout holds it, copied, with anything not a string left out. */
function namesOf(value: unknown): string[] {
	return Array.isArray(value)
		? value.filter((entry): entry is string => typeof entry === 'string')
		: [];
}

/**
 * What the configuration panel needs from the editor drawing it.
 *
 * The third interface of this shape in two levels — the pane hosts the editor,
 * the editor hosts both the schematic's gestures and this — and the same rule
 * each time: the inner half asks for what it cannot see rather than being handed
 * the outer one. Passing the editor itself would be no split at all, since every
 * private it owns would be back in reach.
 *
 * Six members, which is `SchematicHost`'s size and, as there, the honest measure
 * of what a form over a layout touches rather than a sign the seam is misplaced.
 * Five are commands. The sixth is not, and it is the one that owes an argument.
 */
export interface ConfigPanelHost {
	/**
	 * Write the layout now. Every control on the panel ends in this.
	 *
	 * `rename` is the Label field's own commit and nothing else in this
	 * module: the old and new label, captured together at the moment they
	 * committed, so the host can run the vault-wide migration once the write
	 * lands (`docs/features/component-rename-migration.md`). Every other
	 * caller omits it.
	 */
	persist(rename?: RenameIntent): void;
	/**
	 * Why a commit carrying a rename may not be written now, or null where it
	 * may (`docs/features/unsaveable-layout.md` §2). Asked at the commit, so a
	 * save that ends the pane's unsaved state lifts it with no rebuild.
	 */
	readonly renameRefusal: () => string | null;
	/**
	 * The **Set to a formula** choices still waiting for their expression, by
	 * the action dropdown's focus token. Panel posture, like `errors`.
	 */
	readonly drafts: Set<string>;
	/** Focus this token once the next redraw has happened. */
	focusAfterRedraw(token: string): void;
	/**
	 * Rebuild both regions from the layout as it now stands.
	 *
	 * Asked for wherever a commit can change what the *form* offers — a select
	 * or a list that another field's `visibleWhen` reads, a trigger list a
	 * component's binding chooses from — and by a rename, which the tree row and
	 * the schematic block both carry. Both regions rather than this one, because
	 * a panel that redrew itself alone would leave a renamed component named the
	 * old way one column over.
	 */
	redraw(): void;
	/**
	 * Redraw every schematic without rebuilding the pane.
	 *
	 * The position fields' own path: the four numbers the author is typing into
	 * address a grid in the other column, so the grid follows and the field they
	 * are standing in survives. A `redraw` here would take the focused input
	 * down with it on every keystroke that commits.
	 */
	redrawSchematics(): void;
	/**
	 * Write the layout's column count into the sheet's own schematic.
	 *
	 * Separate from `redrawSchematics` rather than folded into it, because they
	 * are two claims and the pane has a case for each: this one is about the
	 * number the grid is drawn against, and the redraw is about the pane standing
	 * while it changes. Which schematic is the sheet's, and what to do when there
	 * is none, is the editor's to know.
	 */
	setGridColumns(columns: number): void;
	/**
	 * Inline errors, by the focus token of the field showing them.
	 *
	 * The one member that is not a command, and it is a reference to a live map
	 * rather than a `readonly` copy of a value — which is what keeps it clear of
	 * the trap `SchematicHost` warns about. The editor replays this map after
	 * every rebuild and forgets the entries whose field has gone, so an error
	 * held here instead would vanish the moment an unrelated field was corrected.
	 * `list-fields.ts` and `reset-field.ts` take the same map the same way; this
	 * is a third reader of one map, not a third copy of one.
	 */
	readonly errors: Map<string, string>;
	/**
	 * What the list editors in `list-fields.ts` need, assembled by the editor.
	 *
	 * A member rather than four, and the four are the reason: the pending focus
	 * and flash tokens are applied by the render loop, the drag cursor is shared
	 * with every other list in the pane, and the confirmation opens a modal on
	 * the plugin's app. Four rather than seven because the host already carries
	 * `persist`, `redraw` and `errors`, which this assembles out of them. None of
	 * the four is the panel's, and a panel holding them would be holding state
	 * only the outer render can act on.
	 */
	listContext(): ListContext;
	/**
	 * Bind the formula-name suggester to a formula input, for as long as this
	 * render's DOM lives.
	 *
	 * A command rather than an `App`, on the rule the rest of this interface
	 * follows: the inner half asks for what it cannot do, and what it cannot do
	 * here is reach an app *and* be closed by the render loop that will tear its
	 * input down. `owner` names the component whose own row vocabulary the field
	 * reads first, which is a computed column's **Formula** and nothing else.
	 */
	suggestNames(input: HTMLInputElement, owner?: string): void;
	/**
	 * Write a commit to a level list and raise what it rereads once the pane
	 * has counted the notes holding a section under `label` — `ListContext`'s
	 * member of the same name, which this panel's own level list, a Track's
	 * `levels`, commits through too (`docs/features/level-list-reorder-report.md`).
	 */
	persistReorder(
		label: string,
		sentence: (notes: number) => string | null,
	): void;
	/**
	 * Rename the component `from` to `to`, rewriting every place in the layout
	 * that reads it, as one undo step (`docs/features/component-id-rename.md`),
	 * or answer the sentence saying why not and change nothing.
	 *
	 * The editor's rather than this panel's, because what a commit does past the
	 * layout — the posture keyed by id, the undo step, the notes report — is all
	 * in the other half: the selection, the tree's collapsed set and the stack.
	 */
	renameId(from: string, to: string): string | null;
	/**
	 * **Back to the selection**: put the reader back on the control the selection
	 * came from (`docs/features/layout-editor-narrow-regime.md` §4). The editor's
	 * to answer, since which press made the selection is the editor's to know and
	 * the control it names is in the other region.
	 */
	returnToOutline(): void;
	/**
	 * What the Modifiers report reads about the notes on this layout, and where
	 * it hands its words to be said (`docs/features/undeclared-modifier-report.md`).
	 * Both are the editor's: the scan result outlives a redraw, and so does the
	 * pane's live region, which the report's own node cannot be, since every
	 * redraw builds it again (§6).
	 */
	modifierReport(): {
		enrolments: NoteEnrolments | null;
		announce: (rows: readonly ReportRow[]) => void;
	};
	/**
	 * A modifier definition was renamed or removed, so the editor reads the
	 * notes again (§1).
	 */
	namesChanged(): void;
	/**
	 * What the editor knows of the compendium folder
	 * (`docs/features/compendium.md`, **Q5**). The editor's, since it outlives the
	 * render that asked and is let go of with the layout.
	 */
	readonly compendium: CompendiumReading;
	/** Show the compendium editor, for the compendium's fields. The view's to do. */
	openCompendium(target: EditorTarget | null): void;
}

/**
 * The panel: the settings of whatever the pane has selected.
 *
 * Long lived, constructed once with the editor, because the fields it reads back
 * on close have to outlive the render that drew them.
 */
export class ConfigPanel {
	private host: ConfigPanelHost;
	/**
	 * The function library field, so its text can be read back on close
	 * rather than waited on. Held with the layout it edits, because a stale
	 * field must never write into the layout that replaced it.
	 */
	private functions: FunctionLibraryField | null = null;
	/** The trigger list field, read back on close for the same reason. */
	private triggers: TriggerListField | null = null;
	/** The bonus type list, read back on close for the same reason again. */
	private modifierTypes: ModifierTypesField | null = null;
	private modifierGroups: ModifierGroupsField | null = null;
	/** The compendium's names, and a picked record's text, for the same reason. */
	private compendiumNames: LineListField | null = null;
	private template: TemplateField | null = null;
	/**
	 * The modifier definitions field the last render drew, so a scan landing
	 * refills its report without rebuilding the pane. Null while the panel
	 * shows a component's form, where there is no report to refill.
	 */
	private modifierDefinitions: ModifierDefinitionsField | null = null;
	/**
	 * The element the last render drew into, so a gesture can write the position
	 * fields without the pane being rebuilt around them.
	 *
	 * The same lifetime as the two fields above and for the same reason: what
	 * this region drew is this region's to find again. A render that gave up
	 * before drawing a panel leaves the previous one detached, which is the
	 * state a write is unobservable in — and no gesture can reach one anyway,
	 * because a giving-up render draws no schematic blocks either.
	 */
	private panelEl: HTMLElement | null = null;

	constructor(host: ConfigPanelHost) {
		this.host = host;
	}

	/**
	 * Draw the panel for what is selected: a component's form, or the layout's
	 * own settings where the selection is the layout itself.
	 *
	 * One entry point rather than two, so which of the two forms a selection
	 * means is this module's question and not the caller's. `null` is the layout
	 * — the same spelling `selectedEntry` answers with, and the same one the
	 * editor corrects a stale selection into.
	 */
	render(panel: HTMLElement, layout: Layout, selected: WalkEntry | null): void {
		this.panelEl = panel;
		this.modifierDefinitions = null;
		if (selected) {
			this.renderComponentForm(
				panel,
				layout,
				selected.config,
				selected.depth,
				selected.parent,
			);
		} else {
			this.renderLayoutSettings(panel, layout);
		}
	}

	/**
	 * Redraw the Modifiers report's lines for a scan that just landed, in place
	 * (`docs/features/undeclared-modifier-report.md` §1): the rest of the panel,
	 * and the field the author may be typing in, are left as they are. Nothing
	 * where the panel shows a component, whose next Layout render reads the
	 * result from the editor anyway.
	 */
	refillModifierReport(enrolments: NoteEnrolments | null): void {
		this.modifierDefinitions?.refill(enrolments);
	}

	/**
	 * Read every textarea field back into the layout, reporting whether any
	 * changed. Called before a redraw and on the pane closing.
	 *
	 * All are read rather than waited on, and any of them can be holding an edit
	 * when the pane closes. Evaluated into locals first: `||` would
	 * short-circuit past the later commits whenever an earlier one changed, which
	 * is precisely how a library gets lost.
	 */
	commitPending(): boolean {
		const triggersChanged = commitTriggerList(this.triggers);
		const functionsChanged = commitFunctionLibrary(this.functions);
		const typesChanged = commitModifierTypes(this.modifierTypes);
		const groupsChanged = commitModifierGroups(this.modifierGroups);
		const namesChanged = commitLineList(this.compendiumNames);
		const templateChanged = commitTemplate(this.template);
		return (
			triggersChanged ||
			functionsChanged ||
			typesChanged ||
			groupsChanged ||
			namesChanged ||
			templateChanged
		);
	}

	/** What the compendium's fields commit through and read from. */
	private compendiumContext(): CompendiumFieldContext {
		return {
			persist: () => this.host.persist(),
			redraw: () => this.host.redraw(),
			errors: this.host.errors,
			reading: this.host.compendium,
			openCompendium: (target) => this.host.openCompendium(target),
		};
	}

	/**
	 * Write a component's position back into its open form, if it has one.
	 *
	 * Asked for by a schematic gesture, through the editor, which is why it is
	 * public where the rest of the drawing is private. It writes rather than
	 * redraws because the author may be standing in one of these fields while a
	 * block is dragged — the press leaves the focus where it was — and a rebuild
	 * would take the field down with it. What it writes is also what that field
	 * commits when the block takes the focus at the gesture's end, so the drag's
	 * result is the one kept rather than whatever was typed before it.
	 */
	syncPositionFields(config: ComponentConfig): void {
		const container = this.panelEl;
		if (!container) return;
		for (const key of GRID_POSITION_KEYS) {
			const field = container.querySelector(
				`[data-sheetsmith-focus="${CSS.escape(positionToken(config.id, key))}"]`,
			);
			if (field?.instanceOf(HTMLInputElement)) {
				field.value = String(config.position[key]);
			}
		}
	}

	/**
	 * The panel's title row: what it configures, at the rank `form-group.ts`
	 * gives a title, plus the two things the pane's narrow regime asks of it
	 * (`docs/features/layout-editor-narrow-regime.md` §4). Here rather than in
	 * `form-group.ts`, whose one job is the ranks of a form's headings; a way
	 * back and a focus target are this panel's behaviour, not a heading's.
	 */
	private renderTitle(form: HTMLElement, name: string): void {
		const title = panelTitle(form, name);
		/*
		 * **Focusable, and not a tab stop**: a press that selects something far
		 * from the panel brings the panel to the reader and puts focus here, so
		 * Tab continues into the form and a screen reader says what was selected.
		 * The name and not the row, so what is announced is the name alone.
		 */
		title.nameEl.setAttribute('tabindex', '-1');
		title.nameEl.addClass('sheetsmith-panel-title');
		title.settingEl.addClass(PANEL_TITLE_ROW_CLASS);
		title.nameEl.dataset.sheetsmithFocus = PANEL_TITLE_TOKEN;
		/*
		 * **Back to the selection**, the way to wherever that press came from.
		 * Named by its destination, which is the selection's own row or block,
		 * whichever region the press came from, and naming no component, since the
		 * title beside it already does (`docs/UI.md` §6). Drawn always and displayed only while
		 * the pane is stacked (`editor.css`), since beside the tree it has nowhere
		 * to go back to. The app's own button, whole, so its tablet padding is the
		 * app's too.
		 */
		const button = title.controlEl.createEl('button', {
			cls: 'sheetsmith-panel-back',
			text: 'Back to the selection',
			attr: { type: 'button' },
		});
		button.dataset.sheetsmithFocus = PANEL_BACK_TOKEN;
		button.addEventListener('click', () => this.host.returnToOutline());
	}

	/**
	 * **Short label**, directly under **Label**: what a tight surface calls the
	 * component (`docs/features/published-name-labels.md`). Shared and owned by
	 * this panel, as **Label** is, since the walk reads it off every publishing
	 * component and no component declares it.
	 *
	 * **Drawn only where the component publishes a name** (`namesAnything`), on
	 * the static read the walk itself takes, so a container, a Rich text or an
	 * Image never offers a field nothing would read. Blank is absent, through
	 * `setOptional`, as an item's **Short** is.
	 */
	private renderShortLabel(
		form: HTMLElement,
		config: ComponentConfig,
		definition: ComponentDefinition | undefined,
	): void {
		if (!namesAnything(modifierTargetSource(config, definition))) return;
		new Setting(form)
			.setName('Short label')
			.setDesc(
				"A shorter name for tight spaces, such as a form's change list. Empty uses the label. Formulas and notes never read it.",
			)
			.addText((text) => {
				text.setValue(config.short ?? '');
				text.inputEl.dataset.sheetsmithFocus = shortLabelToken(config.id);
				onCommit(text, (raw) => {
					const before = config.short;
					setOptional(config as unknown as Record<string, unknown>, 'short', raw);
					if (config.short === before) return;
					this.host.persist();
					this.host.redraw();
				});
			});
	}

	/**
	 * The **ID** row: the id as a field, with what the component publishes as
	 * its description (`docs/features/component-id-rename.md` §1).
	 *
	 * **The inventory is the description, under the name and above the field**,
	 * where Label's and Key's descriptions sit, so the form reads name,
	 * description, field at every width. It was first built as a described row
	 * with the inventory below the field, and the owner reversed that at the land
	 * stop for one order across the form. The chips, classes and wording are the
	 * inventory's as they were, plus one sentence saying what a commit does —
	 * left off where the component publishes nothing, since a rename there
	 * rewrites nothing and says nothing.
	 *
	 * **First in the form**, above **Label**: the id is what the inventory
	 * names, and what Card's and Passport's key descriptions mean by "the
	 * component id above". **Separate from Label**, by the owner's decision: a
	 * label commit never offers to change the id, and this one never touches the
	 * label.
	 */
	private renderIdRow(
		form: HTMLElement,
		config: ComponentConfig,
		source: ReturnType<typeof vocabularySource>,
	): void {
		// `ID`, not the spec's `Id`: `obsidianmd/ui/sentence-case` reads the word
		// as an acronym and fails the build on `Id`. Prose keeps the lowercase
		// "id" the rest of the pane uses.
		const row = new Setting(form).setName('ID');
		row.descEl.addClass('sheetsmith-component-reference');
		// Every name this component publishes, each one copyable, rather than the
		// bare id this line used to offer — which was the right string for a Card
		// and the wrong one for everything else (`published-names.ts`).
		renderPublishedNames(row.descEl, source);
		if (publishesAnything(source)) {
			row.descEl.appendText(' Renaming the ID updates every formula in this layout that reads it.');
		}
		row.addText((text) => {
			text.setValue(config.id);
			text.inputEl.spellcheck = false;
			text.inputEl.dataset.sheetsmithFocus = idToken(config.id);
			onCommit(text, (raw) => {
				const from = config.id;
				const to = raw.trim();
				if (to === from) {
					text.inputEl.value = from;
					this.fieldError(text.inputEl, null);
					return;
				}
				// Every refusal, the unsaved layout's included, is the host's: the
				// unsaved gate is asked only once every rule about the id itself has
				// passed, so a reader is never sent to save a layout and then told
				// the id was unusable anyway (§2's table, and **Label**'s order).
				const refused = this.host.renameId(from, to);
				if (refused !== null) {
					// The old id back in the field, so what it shows is what the
					// file holds, with the reason under it.
					text.inputEl.value = from;
					this.fieldError(text.inputEl, refused);
				}
			});
		});
	}

	/** Show an inline error, and remember it across the next rebuild. */
	private fieldError(input: HTMLInputElement, message: string | null): void {
		showFieldError(input, message, this.host.errors);
	}

	/**
	 * What every reader of the accepting set is handed, assembled one way.
	 *
	 * Two regions of this panel need it — the columns list's note about what a
	 * modifier cell offers, and the Modifiers list's own target picker — and
	 * `modifierTargetSource` is where the "with no data" decision is taken and
	 * argued: a published name is a property of the configuration, so this needs no
	 * character in hand, and neither does the sheet, which reaches the same answer
	 * through the same function.
	 */
	private modifierSources(layout: Layout): ModifierTargetSource[] {
		return walkLayout(layout.components).map((entry) =>
			modifierTargetSource(entry.config, getComponent(entry.config.type)),
		);
	}

	/**
	 * The layout's own settings: the grid it places components on, the functions
	 * its formulas may call, the triggers its components reset on, and the bonus
	 * types its modifier columns may name.
	 *
	 * Reached by selecting the `Layout` row, which is why there is no second kind
	 * of panel. Both textarea fields already took a container and a layout and
	 * knew nothing about a settings tab, so they move rather than being
	 * rewritten — and the function library's own header asked for exactly this:
	 * below the component forms "the definitions are a scroll away from the
	 * formulas calling them, which is a side panel's job to fix".
	 */
	private renderLayoutSettings(panel: HTMLElement, layout: Layout): void {
		const form = panel.createDiv('sheetsmith-component-form');
		// The tree row that got here says `Layout`, so this does too. The layout's
		// own name is the picker's, one column over, and saying it twice would be
		// two answers to "which layout is this".
		this.renderTitle(form, 'Layout');
		this.renderColumnCount(form, layout);
		this.triggers = renderTriggerList(form, layout, {
			persist: () => this.host.persist(),
			redraw: () => this.host.redraw(),
		});
		this.functions = renderFunctionLibrary(form, layout, {
			persist: () => this.host.persist(),
		});
		// Beside the library because it is the same category: the layout's own
		// vocabulary, shared by every component using it (SPEC §5).
		this.modifierTypes = renderModifierTypes(form, layout, {
			persist: () => this.host.persist(),
			redraw: () => this.host.redraw(),
		});
		const sources = this.modifierSources(layout);
		// Beside the bonus types, the same category: what a modifier may aim at
		// instead of one value, with each group's members counted from the same
		// sources the definitions below read
		// (`docs/features/table-row-modifier-target.md` D12).
		this.modifierGroups = renderModifierGroups(
			form,
			layout,
			{
				persist: () => this.host.persist(),
				redraw: () => this.host.redraw(),
			},
			sources,
		);
		// After the bonus types and the groups, since its names match a
		// compendium's modifiers to what those two and the components name.
		this.compendiumNames = renderCompendiumSettings(form, layout, this.compendiumContext());
		// And below the types, because a definition names one of them: the reader
		// meets the vocabulary before the changes written in it. The accepting
		// targets come through the shared assembly, which is where the "with no
		// data" decision is taken and argued — a published name is a property of
		// the configuration, so this needs no character in hand, and neither does
		// the sheet, which reaches the same answer through the same function.
		/*
		 * Assembled once for both fields below, which saves the *expensive* walk:
		 * `modifierSources` asks the registry per component and calls
		 * `scopeValues` and `formulaTexts` on each, and two lists wanting it
		 * would do all of that twice per render of this panel.
		 *
		 * **It buys no correctness, and this comment claimed it did.** It is a
		 * pure function of one `layout`, so two calls could not have disagreed —
		 * unlike the sheet-versus-editor divergence `modifier-targets.ts`'s own
		 * header records, which was two *different* derivations.
		 *
		 * And it is not the last walk over the result: `renderPromotedFields`
		 * maps these sources to the picker's options and `parsePromotedFields`
		 * maps them again for its membership set. That pair is a map over
		 * already-built sources rather than over components — no registry lookup
		 * and no `scopeValues` — so it is left alone rather than threaded
		 * through, which would couple the picker's list to the parser's signature
		 * for the sake of one pass over a handful of entries.
		 */
		const { enrolments, announce } = this.host.modifierReport();
		this.modifierDefinitions = renderModifierDefinitions(form, layout, {
			persist: () => this.host.persist(),
			redraw: () => this.host.redraw(),
			list: this.host.listContext(),
			sources,
			enrolments,
			namesChanged: () => this.host.namesChanged(),
			announce,
		});
		// Last, because it reads *from* everything above it: a promoted value may
		// be a formula calling the library and may be a number a modifier changed,
		// so the reader meets what a value is made of before they meet where it is
		// copied to. Through the same assembly, which is also the sheet's — the
		// picker and the write cannot disagree about what this layout publishes.
		renderPromotedFields(form, layout, {
			persist: () => this.host.persist(),
			redraw: () => this.host.redraw(),
			list: this.host.listContext(),
			sources,
		});
	}

	/**
	 * A component's own modifier groups (`docs/features/table-row-modifier-target.md`
	 * D12): the shared chips, on a settings row of their own, and the reports
	 * this component owes about them under it (D4, D7).
	 *
	 * **Drawn only once the layout declares a group, or the config already names
	 * one**, so a layout with none draws every form as it did. The reports read
	 * the component's membership through `modifier-targets.ts`'s one walk
	 * (`namedGroups`), so a group the layout does not declare is named here, and a
	 * component whose configuration names groups that it publishes nowhere — a
	 * Table or Roster with no column published per row — is told so rather than
	 * quietly reaching nothing.
	 */
	private renderGroupsField(
		form: HTMLElement,
		layout: Layout,
		config: ComponentConfig,
		definition: ComponentDefinition,
		field: ConfigFieldSpec,
		record: Record<string, unknown>,
		declared: readonly ModifierGroup[],
	): void {
		const own = ownGroups(record[field.key]);
		// Every group this config names, through the component's own declarations.
		const configured = memberGroupsOf(record, definition);
		if (declared.length === 0 && configured.length === 0) return;
		const setting = new Setting(form).setName(field.label).setDesc(field.description);
		setting.settingEl.addClass('sheetsmith-groups-setting');
		const token = configToken(config.id, field.key);
		setting.controlEl.dataset.sheetsmithFocus = token;
		renderGroupChips(setting.controlEl, {
			chosen: own,
			declared,
			icon: setIcon,
			onChange: (next) => {
				if (next.length === 0) delete record[field.key];
				else record[field.key] = [...next];
				this.host.persist();
				this.host.focusAfterRedraw(token);
				this.host.redraw();
			},
		});
		/*
		 * **Undeclared names are read off the configuration**, so a table that
		 * publishes nothing still names its typo (D7); whether anything is
		 * published to reach is the walk's answer (`namedGroups`), which is what
		 * D4's sentence is about.
		 */
		const problems: string[] = configured
			.filter((name) => !declared.some((group) => group.name === name))
			.map((name) => undeclaredGroup(name));
		const named = namedGroups(modifierTargetSource(config, definition));
		if (configured.length > 0 && named.length === 0) {
			problems.push('Choose a column to publish, so a group has a value on each row to reach.');
		}
		if (problems.length === 0) return;
		const report = form.createDiv('sheetsmith-field-problems');
		report.setAttribute('role', 'status');
		for (const message of problems) report.createDiv({ cls: 'sheetsmith-field-problem', text: message });
	}

	/**
	 * How many columns the grid places components across.
	 *
	 * The first control this key has ever had: it round-trips today and is
	 * reachable only by hand-editing the file. A plain number rather than a
	 * formula field — a column count is structure, and nothing resolves it.
	 *
	 * Two hazards, both spelled out in `parse/layout.ts` and both of a kind this
	 * codebase has been caught by twice. An absent `columns` has to stay absent
	 * through a round trip, so a value matching the default deletes the key
	 * rather than writing `"columns": 12` into a file that merely had the field
	 * shown — the same answer a select and a boolean already give, and the
	 * `options: []` trap a third time. And `parseLayout` refuses anything that is
	 * not a positive integer, so this carries the position fields' own inline
	 * error rather than letting `persist` refuse the whole file with a `Notice`
	 * and drop the edit.
	 */
	private renderColumnCount(form: HTMLElement, layout: Layout): void {
		new Setting(form)
			.setName('Grid columns')
			.setDesc(
				'How many columns components are placed across. Reducing it leaves a component already past the new last column where it is, rather than moving something you did not touch.',
			)
			.addText((text) => {
				text.inputEl.type = 'number';
				text.setValue(String(layout.columns ?? DEFAULT_COLUMNS));
				text.inputEl.dataset.sheetsmithFocus = 'layout-columns';
				onCommit(text, (raw) => {
					const parsed = Number(raw.trim());
					if (!Number.isInteger(parsed) || parsed < 1) {
						this.fieldError(text.inputEl, 'Whole number, 1 or more.');
						return;
					}
					this.fieldError(text.inputEl, null);
					if (parsed === DEFAULT_COLUMNS) delete layout.columns;
					else layout.columns = parsed;
					this.host.persist();
					// The schematic is drawn against this number and the tree and
					// the panel are not, so the grid is redrawn and the pane is
					// left standing.
					this.host.setGridColumns(parsed);
					this.host.redrawSchematics();
				});
			});
	}

	/**
	 * The tabs of a container that shows one child at a time, in the order its
	 * strip draws them.
	 *
	 * A list rather than a grid, and up/down rather than a drag, because the
	 * order is the whole of what there is to say: a tab has no placement, so
	 * there is no second dimension for a gesture to write. `moveItem` is the
	 * same reorder the entry and row lists use — one consumer more of a
	 * mechanism already proven, rather than a second answer to "how does a list
	 * move".
	 *
	 * Editing and removing a tab stay on its own row in the disclosure list
	 * below, where every other component's are. Offering them again here would
	 * be two controls for one job, and the one that went stale would be this
	 * copy.
	 */
	private renderChildOrder(form: HTMLElement, config: ComponentConfig): void {
		const tabs = config.children ?? [];
		form.createDiv({ cls: 'setting-item-description' }, (el) =>
			el.setText(
				tabs.length === 0
					? 'No tabs yet. Add a component to this one and it becomes its first tab.'
					: 'The strip draws these left to right. Each one fills the panel when it is showing, so none of them has a position of its own.',
			),
		);
		tabs.forEach((tab, index) => {
			const row = new Setting(form)
				.setName(`${index + 1}. ${tab.label}`)
				.setDesc(placedComponentName(tab));
			// The class alone: these are always one level in, and the indent rule
			// already defaults `--sheetsmith-row-depth` to 1. Setting it here would
			// be a static style assignment, which the lint rules refuse — rightly,
			// since a fixed value belongs in the stylesheet.
			row.settingEl.addClass('sheetsmith-row-child');
			row.addExtraButton((button) => {
				const arrow = button.extraSettingsEl;
				button
					// The arrows every other reorder control in the plugin uses —
					// the entry list and both list fields — rather than a
					// chevron. `docs/UI.md` §9: reuse the vocabulary instead of
					// inventing a lookalike. A chevron here would also have collided
					// with the disclosure two rows up, where `chevron-down` means
					// "this row is open" rather than "move later".
					.setIcon('arrow-up')
					.setTooltip('Move earlier')
					.setDisabled(index === 0)
					.onClick(() => {
						// Landing first disables this arrow, so focus goes to the
						// other one rather than falling to the body, and only where
						// the reader already stood on it (`docs/UI.md` §6). The
						// same handoff `addControls` spells for the list fields.
						const context = this.host.listContext();
						if (index === 1 && arrow.ownerDocument.activeElement === arrow) {
							context.focusAfterRedraw(`tab-down-${tab.id}`);
						}
						moveItem(tabs, index, index - 1, context);
					});
				markDisabledArrow(arrow, index === 0);
				arrow.dataset.sheetsmithFocus = `tab-up-${tab.id}`;
			});
			row.addExtraButton((button) => {
				const arrow = button.extraSettingsEl;
				button
					.setIcon('arrow-down')
					.setTooltip('Move later')
					.setDisabled(index === tabs.length - 1)
					.onClick(() => {
						const context = this.host.listContext();
						if (index === tabs.length - 2 && arrow.ownerDocument.activeElement === arrow) {
							context.focusAfterRedraw(`tab-up-${tab.id}`);
						}
						moveItem(tabs, index, index + 1, context);
					});
				markDisabledArrow(arrow, index === tabs.length - 1);
				arrow.dataset.sheetsmithFocus = `tab-down-${tab.id}`;
			});
		});
	}

	private renderComponentForm(
		container: HTMLElement,
		layout: Layout,
		config: ComponentConfig,
		/** How many containers enclose it, which decides whether it may hold any. */
		depth: number,
		/** The container holding it, which decides whether it has a placement. */
		parent: ComponentConfig | null,
	): void {
		const form = container.createDiv('sheetsmith-component-form');
		const definition = getComponent(config.type);
		this.renderTitle(form, config.label);

		this.renderIdRow(form, config, vocabularySource(config, definition));

		// A container that may hold nothing says so, rather than being offered a
		// grid to fill. This is the complement of the schematic's own guard and
		// the add row's, and the three sit in three places now — the panel, the
		// left column and the add row — which is why they ask one named question
		// rather than three spellings of it. Diverge and the author gets a grid in
		// one column beside a sentence in the other saying nothing can go in it.
		// The author chose this type deliberately, so silence is worse than a
		// sentence.
		if (isContainer(definition) && !acceptsChildren(config, depth)) {
			form.createDiv({ cls: 'setting-item-description' }, (el) =>
				el.setText(
					'This component sits inside two containers, so it can hold nothing: a container may hold containers only one level deep. Move it up a level to put components in it.',
				),
			);
		}

		// A container that shows one child at a time gets an ordered list, not a
		// grid. Its children have no placement — each fills the region in turn —
		// so the order is the only thing there is to edit, and it is the one thing
		// a grid could not have edited. The grid case is the left column's:
		// `renderContainerSchematic` draws it beside the sheet's own.
		if (acceptsChildren(config, depth) && !placesChildren(definition)) {
			this.renderChildOrder(form, config);
		}

		new Setting(form)
			.setName('Label')
			/*
			 * **This field speaks for the heading and for nothing else.** It
			 * renders for every component in the catalog, with no capability
			 * guard, so a sentence here about "any key below" was false on
			 * Table (whose column keys migrate nothing), on two of Roster's
			 * three key-shaped fields, and on Pool, Group, Image and Rich
			 * text, which have no keys at all. Worse than merely false: a
			 * rename that matches nothing shows no `Notice`, so an author who
			 * renamed a Table column got exactly the silence a successful
			 * migration produces, having just been told it migrates.
			 *
			 * So the promise sits on the key fields that actually keep it, one
			 * short clause each — far off the 144-character repeat a design
			 * review measured at 186px apart on a Card set and three deep on a
			 * Passport, which is the defect SPEC §13 records a past review
			 * cutting.
			 */
			.setDesc(
				'Also the section heading in character notes. Renaming it renames that heading in every character note on this layout.',
			)
			.addText((text) => {
				text.setValue(config.label);
				text.inputEl.dataset.sheetsmithFocus = labelToken(config.id);
				onCommit(text, (raw) => {
					const label = raw.trim();
					if (label === '') {
						this.fieldError(text.inputEl, 'A label is required.');
						return;
					}
					// The parser's own rule, over every component at every depth:
					// the top level alone passed a label a container's child held,
					// which the parse then refused (`docs/features/unsaveable-layout.md`).
					if (labelTaken(layout.components, label, config)) {
						// Through the binding, like the branch above it. It was a
						// bare `showFieldError` — the map argument is optional, so
						// nothing compiled or linted differently, which is exactly
						// how one site of six misses a policy. `field-error.ts`
						// states that one: *every* message goes through the map,
						// because the pane rebuilds on most changes and the replay
						// can only put back what the map holds.
						this.fieldError(
							text.inputEl,
							'Another component already uses this label.',
						);
						return;
					}
					const from = config.label;
					// Both values are already in hand at the moment of commit,
					// which is what `docs/features/component-rename-migration.md`
					// asks of every trigger it hooks — an explicit rename, never
					// one inferred later by diffing two saved configs.
					const intent: RenameIntent | undefined =
						from === label ? undefined : { kind: 'label', from, to: label };
					if (
						refusedRename(intent, this.host.renameRefusal, text.inputEl, from, (input, message) =>
							this.fieldError(input, message),
						)
					) {
						return;
					}
					this.fieldError(text.inputEl, null);
					config.label = label;
					this.host.persist(intent);
					this.host.redraw();
				});
			});

		this.renderShortLabel(form, config, definition);

		// A child of a container that shows one at a time fills the region it is
		// given, so none of its four numbers is read by anything. Withdrawn rather
		// than shown inert: a field that edits a number nothing reads is worse
		// than no field, and this is the same call the columns list makes when it
		// stops offering a total on a column that cannot carry one.
		const placed = childIsPlaced(parent);
		if (!placed) {
			form.createDiv({ cls: 'setting-item-description' }, (el) =>
				el.setText(
					`This fills "${parent?.label ?? ''}" when it is the one showing, so it has no position of its own. Its size is that component's.`,
				),
			);
		}

		const position = placed
			? new Setting(form)
					.setName('Position')
					.setDesc('Grid units.')
					.setClass('sheetsmith-position-setting')
			: null;
		// The same bound the schematic's drag and arrow-key gestures hold `col`
		// and `width` to, so a typed number cannot say what those two paths
		// already refuse: a component nested one level deep answers to its
		// container's own box, everything else to the layout's declared width.
		const columns =
			parent === null
				? (layout.columns ?? DEFAULT_COLUMNS)
				: innerPlacement(
						parent,
						walkLayout(layout.components).find(
							(entry) => entry.config === parent,
						)?.parent ?? null,
					).width;
		/*
		 * Two pairs, `col` with `row` and `width` with `height`, each held on one
		 * line: where the control is too narrow for all four, they wrap two by two,
		 * place over size, rather than leaving `height` alone under the other three
		 * (`docs/features/layout-editor-narrow-regime.md` §3).
		 */
		const pairs = placed
			? [position!.controlEl.createDiv('sheetsmith-position-pair'), position!.controlEl.createDiv('sheetsmith-position-pair')]
			: [];
		for (const [index, key] of (placed ? GRID_POSITION_KEYS : []).entries()) {
			const holder = (pairs[Math.floor(index / 2)] as HTMLElement).createDiv('sheetsmith-position-field');
			holder.createSpan({
				cls: 'sheetsmith-position-label',
				text: key,
			});
			const input = holder.createEl('input', { type: 'number' });
			input.value = String(config.position[key]);
			// The span label is visual only; this is the accessible name.
			input.setAttribute('aria-label', `${config.label} ${key}`);
			input.dataset.sheetsmithFocus = positionToken(config.id, key);
			input.addEventListener('change', () => {
				const parsed = Number(input.value);
				if (!Number.isInteger(parsed) || parsed < 1) {
					this.fieldError(input, 'Whole number, 1 or more.');
					return;
				}
				// Held to the grid, exactly as a drag or an arrow key would be —
				// not rejected, since a value past the edge is not a mistake the
				// way a fraction or a zero is, and not left to place the cell
				// where no explicit track exists to size it. Unlike a drag, a
				// typed number gives no felt sense of hitting an edge, so the
				// field says why it came back lower than what was typed rather
				// than reverting silently.
				const bounded =
					key === 'col'
						? clamp(
								parsed,
								1,
								lastColumn(columns, config.position.width, config.position.col),
							)
						: key === 'width'
							? clamp(
									parsed,
									1,
									lastColumn(
										columns,
										config.position.col,
										config.position.width,
									),
								)
							: parsed;
				this.fieldError(
					input,
					bounded === parsed
						? null
						: parent === null
							? `Held to ${columns} columns. Raise "Grid columns" in the layout's own settings to place this further out.`
							: `Held to ${columns} columns, this container's own width.`,
				);
				config.position[key] = bounded;
				input.value = String(bounded);
				this.host.redrawSchematics();
				this.host.persist();
			});
		}

		if (!definition) return;
		const record = config as unknown as Record<string, unknown>;
		/*
		 * What the pane called this component when the form was drawn, so a
		 * commit can tell whether it moved the name. A config field can: a Card
		 * whose value is hidden behind a derived is a Computed, so **Hide value**
		 * and **Derived** each decide it. Which fields do is the component's to
		 * know and never this module's, so a commit compares rather than asks.
		 * Where the name moved, the tree row carries it one column over, and a
		 * redraw is what a Label commit already asks for on the same ground.
		 * Only on a change: most commits leave the name alone, and a redraw
		 * tears the whole tab down.
		 */
		const drawnAs = placedComponentName(config);
		const renamed = () => placedComponentName(config) !== drawnAs;

		// Only components that can act on a reset are offered one, and
		// implementing `applyReset` is what says so. Why the field is rendered
		// from here at all rather than declared as config is `reset-field.ts`.
		if (definition.applyReset !== undefined) {
			renderResetField(form, layout, config, {
				persist: () => this.host.persist(),
				redraw: () => this.host.redraw(),
				errors: this.host.errors,
				suggestNames: (input, owner) => this.host.suggestNames(input, owner),
				drafts: this.host.drafts,
				focusAfterRedraw: (token) => this.host.focusAfterRedraw(token),
			});
		}

		// The layout's modifier groups, which a `groups` field and a row's own
		// groups offer (`docs/features/table-row-modifier-target.md` D12).
		const declaredGroups = parseModifierGroups(layout).groups;
		/** What a list field asks each item's detail line to draw, from its own declarations. */
		const itemDetail = (field: ConfigFieldSpec): ItemDetail => ({
			...(field.memberGroups === undefined
				? {}
				: { members: { spec: field.memberGroups, declared: declaredGroups } }),
			...(field.shortLabel === undefined ? {} : { short: true }),
			...(typeof field.shortLabel === 'object' ? { shortAlso: field.shortLabel.also } : {}),
		});
		/** How this component's records are filled from a compendium, where they are. */
		const picking = pickingList(layout, config, this.host.compendium);
		/** Works out again what the kind left, which a picked record's text is part of. */
		let sayUnmatched = (): void => undefined;
		let currentGroup: string | undefined;
		for (const field of definition.configFields) {
			// Neither is drawn while the layout names no compendium and this
			// component no kind, and a picked record's text waits for a kind.
			if (field.kind === 'compendium-kind' && picking === undefined) continue;
			if (
				field.kind === 'template' &&
				(picking === undefined || (!picking.chosen && record[field.key] === undefined))
			) {
				continue;
			}
			if (
				field.visibleWhen &&
				!conditionMet(field.visibleWhen, definition.configFields, record)
			) {
				continue;
			}
			if (field.group !== currentGroup) {
				currentGroup = field.group;
				if (currentGroup !== undefined) groupHeading(form, currentGroup);
			}

			if (
				field.kind === 'entries' ||
				field.kind === 'track-rows' ||
				field.kind === 'rows' ||
				field.kind === 'columns' ||
				field.kind === 'zones'
			) {
				// List fields are a table of their own, not a Setting row.
				// Falling through to the text input below would bind a string
				// input to an array and destroy it on the first commit.
				const entries = record[field.key];
				groupHeading(
					form,
					field.label,
					field.description,
					Array.isArray(entries) ? entries.length : 0,
				);
				const listEl = form.createDiv('sheetsmith-entry-list');
				if (field.kind === 'entries' || field.kind === 'track-rows') {
					// One editor for both: a track's rows are a Card set's
					// entries with a length, which is the shape the
					// component chose them for. A second table would drift
					// from this one the first time either changed.
					//
					// The columns are the field's own words, and a field of
					// this kind that declares none has no table to draw. The
					// registry contract holds every one of them to declaring
					// them, so what this guard covers is the type rather than a
					// state a registered component can reach — the heading and
					// the description above it are drawn either way, so a field
					// is never silently absent from the form.
					if (field.entryColumns) {
						renderEntriesEditor(
							listEl,
							record,
							field.key,
							config.id,
							field.kind === 'track-rows',
							field.entryColumns,
							this.host.listContext(),
							// What this field's own list offers, where it declares a
							// per-entry checkbox (`types.ts`, `entryFlag`) — a
							// Passport field's `list`.
							field.entryFlag,
							// Where the primary column's commit addresses stored
							// data, where it does — Card set's, Track's and
							// Roster's `stats`, and, through the same marker,
							// Passport's `fields`; absent for Card's own `options`,
							// which shares this list shape but stores nothing under
							// either column (`types.ts`, `EntryAddress`).
							field.addressesEntry,
							itemDetail(field),
						);
					}
				} else if (field.kind === 'zones') {
					renderZonesField(
						listEl,
						record,
						field.key,
						config.id,
						this.host.listContext(),
						// Where a heading lives in a note, declared by the component
						// rather than known here (`types.ts`, `addressesHeading`).
						field.addressesHeading,
						// Which sibling keys hold a zone's key, so a re-key carries
						// into them (`types.ts`, `keyReferences`).
						field.keyReferences,
					);
				} else if (field.kind === 'rows') {
					renderRowsEditor(
						listEl,
						record,
						field.key,
						config.id,
						this.host.listContext(),
						field.statsField,
						field.rowFlag,
						itemDetail(field),
					);
				} else {
					renderColumnsEditor(
						listEl,
						record,
						field.key,
						config.id,
						this.host.listContext(),
						// How many a modifier cell will offer, so the note under the
						// list can say so and the error can fire where there is
						// nothing to offer. Unusable definitions are left out, on
						// the same terms the sheet's picker leaves them out.
						//
						// The sources are not optional here even though this reads
						// only the count: with none, every definition with a target
						// earns a problem, and a caller that discards `problems` is
						// one edit away from showing them.
						parseModifierDefinitions(layout, this.modifierSources(layout))
							.definitions.length,
						// What this component's own field offers, where it holds fewer
						// than every column type or refuses a flag this form would
						// otherwise show (`types.ts`, `columnOptions`).
						field.columnOptions,
						// Where this column's own key addresses stored data, and
						// in which fence — Record set's `fields` is the one
						// `'columns'` field that declares it, and declares it as
						// one fence per record (`types.ts`, `EntryAddress`).
						field.addressesEntry,
						picking,
					);
				}
				continue;
			}

			if (field.kind === 'compendium-kind' || field.kind === 'template') {
				const drawn = { layout, config, field, token: configToken(config.id, field.key) };
				if (field.kind === 'template') {
					this.template = renderTemplateField(form, drawn, this.compendiumContext(), () => sayUnmatched());
				} else sayUnmatched = renderKindField(form, drawn, this.compendiumContext());
				continue;
			}

			if (field.kind === 'groups') {
				this.renderGroupsField(form, layout, config, definition, field, record, declaredGroups);
				continue;
			}

			const setting = new Setting(form).setName(field.label);
			if (field.description) setting.setDesc(field.description);

			if (field.kind === 'text-list') {
				/*
				 * One field holding an ordered list of plain strings, not a
				 * table of its own: the lists this kind serves are short and
				 * their order is the whole meaning — a track's levels run from
				 * none upwards — so a row per entry would cost four controls to
				 * say what a comma already says. It is the same control the
				 * level column's names use, which is the list it has to agree
				 * with.
				 */
				setting.addText((text) => {
					const current = record[field.key];
					text.setValue(Array.isArray(current) ? current.join(', ') : '');
					text.inputEl.placeholder = 'Comma separated';
					text.inputEl.dataset.sheetsmithFocus = configToken(config.id, field.key);
					onCommit(text, (raw) => {
						const parsed = raw
							.split(',')
							.map((entry) => entry.trim())
							.filter((entry) => entry !== '');
						this.fieldError(text.inputEl, null);
						const before = namesOf(record[field.key]);
						// Cleared is "this list is not set", which is a state
						// the component reads — a track with no level names
						// counts its marks instead.
						if (parsed.length === 0) delete record[field.key];
						else record[field.key] = parsed;
						/*
						 * The one `text-list` is a Track's level names, and a
						 * note stores a position in them (`types.ts`, the kind),
						 * so a commit moving one is reported as a level column's
						 * is. **Names against names only**: with none on either
						 * side the Track counts from its `count`, which may be a
						 * formula this panel cannot read, so a clear or a first
						 * naming has no level count to compare and says nothing.
						 * A Track's key and label are one word, and it has no
						 * sibling conditions and no reset condition to read it.
						 */
						const label = config.label;
						// What names the list and what reads it is
						// `level-reorder.ts`'s answer, which the JSON view's
						// Apply asks too.
						const reading = levelListsOf(record).find(
							(candidate) => candidate.field === field.key,
						);
						if (before.length > 0 && parsed.length > 0 && reading !== undefined) {
							this.host.persistReorder(label, (notes) =>
								levelReorderNotice(
									reading.key,
									{ levels: before },
									reading.list,
									reading.readers,
									reading.resets,
									{ label, notes },
								),
							);
						} else {
							this.host.persist();
						}
						// The list may decide what another field means.
						this.host.redraw();
					});
				});
				continue;
			}

			if (field.kind === 'select') {
				const options = field.options ?? [];
				const fallback = options[0] ?? '';
				setting.addDropdown((dropdown) => {
					for (const option of options) {
						dropdown.addOption(option, field.optionLabels?.[option] ?? option);
					}
					const current = record[field.key];
					const select = dropdown.selectEl;
					select.dataset.sheetsmithFocus = configToken(config.id, field.key);
					/*
					 * **A stored value outside the choices is shown and reported,
					 * never snapped to the first** (`docs/features/form-tint-colour.md`,
					 * Errors). A hand-edited layout can hold one, and showing the
					 * first choice in its place said the layout held something it
					 * did not — and made choosing that first choice fire nothing,
					 * since the select already read it. So the stored word is one
					 * more option, disabled and selected, which makes any choice a
					 * change, and the message under the field says what to do. It
					 * is worked out again on every draw, so it survives a rebuild
					 * by being recomputed, and nothing is written until the author
					 * chooses: SPEC §4.2's Card rule for a value no longer among its
					 * options, render it and never snap it, applied to the editor.
					 */
					const stray =
						current === undefined || (typeof current === 'string' && options.includes(current))
							? null
							: typeof current === 'string'
								? current
								: JSON.stringify(current);
					if (stray === null) {
						dropdown.setValue(typeof current === 'string' ? current : fallback);
					} else {
						dropdown.addOption(stray, stray);
						const held = Array.from(select.options).find((option) => option.value === stray);
						if (held !== undefined) held.disabled = true;
						dropdown.setValue(stray);
						showFieldError(
							select,
							`"${stray}" is not ${field.optionNoun === undefined ? 'one of the choices' : `a ${field.optionNoun}`}. Choose one to replace it.`,
							this.host.errors,
						);
					}
					dropdown.onChange((value) => {
						showFieldError(select, null, this.host.errors);
						if (value === fallback) {
							delete record[field.key];
						} else {
							record[field.key] = value;
						}
						this.host.persist();
						// A select may control another field's visibility.
						this.host.redraw();
					});
				});
				continue;
			}

			if (field.kind === 'boolean') {
				const fallback = field.default ?? false;
				// Whether anything else on this form appears or disappears with
				// this key. A boolean commit did not redraw at all until one
				// controlled a `visibleWhen`, which made such a condition inert
				// and let the form offer a combination its component refused.
				//
				// **No component has one today** — the only boolean that did was
				// the group's `collapsible`, and it went with the collapse
				// (SPEC §13) — so this is a guard with no current caller rather
				// than live behaviour, and `settings.test.ts` says so where it can
				// only assert the precondition. Kept because the failure it
				// prevents is silent and the next such field would inherit it,
				// and left conditional because a redraw tears the whole tab down
				// and most checkboxes here change nothing but their own key.
				const controls = definition.configFields.some(
					(other) => other.visibleWhen?.key === field.key,
				);
				setting.addToggle((toggle) => {
					const current = record[field.key];
					toggle.setValue(typeof current === 'boolean' ? current : fallback);
					// Every control on this tab carries one, and a boolean was the
					// exception only for as long as no boolean redrew: the settings
					// tab restores focus by this token across the rebuild, so
					// without it the author presses a checkbox and lands on the
					// body with the form rebuilt around them. Unconditional rather
					// than only where `controls` is set, because the trap is
					// invisible — the next boolean to gain a dependent would
					// rediscover it.
					toggle.toggleEl.dataset.sheetsmithFocus = configToken(config.id, field.key);
					toggle.onChange((value) => {
						if (value === fallback) {
							delete record[field.key];
						} else {
							record[field.key] = value;
						}
						this.host.persist();
						if (controls || renamed()) this.host.redraw();
					});
				});
				continue;
			}

			setting.addText((text) => {
				if (field.kind === 'number') text.inputEl.type = 'number';
				// A formula field completes the name under the caret from what
				// the layout publishes. Only a formula field: a number or a text
				// key holds no name a sheet could resolve.
				if (field.kind === 'formula') this.host.suggestNames(text.inputEl);
				const current = record[field.key];
				const shown =
					typeof current === 'string' || typeof current === 'number'
						? String(current)
						: '';
				text.setValue(shown);
				text.inputEl.dataset.sheetsmithFocus = configToken(config.id, field.key);
				// A formula field is checked as it is drawn, not only on the
				// keystroke that committed it: a layout file is hand-edited and
				// shared, so a stored expression that will not parse would
				// otherwise look perfectly normal here beside a card rendered
				// entirely as an error. `renderFunctionLibrary` is the shape —
				// derive the verdict from the model on every render rather than
				// remember one — and `null` is passed as readily as a message,
				// because a field that validates clean and one nobody has
				// touched are the same state.
				//
				// Only a formula field. The kinds beside it *revert* on a bad
				// commit, so their message belongs to a value that is no longer
				// in the input and clearing it here would drop the complaint
				// that `restoreFieldErrors` exists to replay.
				if (field.kind === 'formula') {
					this.fieldError(text.inputEl, formulaProblem(shown));
				}
				onCommit(text, (raw) => {
					const trimmed = raw.trim();
					/*
					 * What this field held before the commit, and what the note is
					 * therefore keyed by. **A blank field is not the absence of a
					 * name** — the component falls back to one, `value` for a Card
					 * and `name` for a Passport, and that fallback is what every
					 * existing note stores under. So the first naming of a blank
					 * key migrates off `whenBlank`, and clearing an explicit key
					 * migrates back onto it; a field with no declared fallback
					 * (none today, but the member is optional) still commits
					 * nothing from or to blank.
					 *
					 * Only `'text'` fields ever declare an address here — Card's
					 * `key`, Passport's `nameKey` — never a number or a formula.
					 */
					const address = field.addressesEntry;
					const stored =
						typeof record[field.key] === 'string'
							? (record[field.key] as string)
							: '';
					const previous = stored !== '' ? stored : (address?.whenBlank ?? '');
					/** `rename-refusal.ts`'s gate, bound to this field. */
					const refused = (intent: RenameIntent | undefined): boolean =>
						refusedRename(intent, this.host.renameRefusal, text.inputEl, stored, (input, message) =>
							this.fieldError(input, message),
						);
					if (trimmed === '') {
						const intent = keyRename(
							address,
							config.label,
							stored,
							address?.whenBlank ?? '',
						);
						if (refused(intent)) return;
						this.fieldError(text.inputEl, null);
						delete record[field.key];
						this.host.persist(intent);
						if (renamed()) this.host.redraw();
						return;
					}
					/*
					 * A key that cannot be stored is refused before it is
					 * committed, on the fence's own rule (`parse/fenced.ts`)
					 * rather than a second spelling of it here. **Before, not
					 * after**: this same commit hands the rename to the
					 * vault-wide migration, which would write a colon-bearing
					 * key into every character note as an entry `readFenced`
					 * misreads and `renameFencedEntry` can never find again.
					 * Card's own `valueKey` refuses it at read time too, for a
					 * hand-edited layout file; Passport's `nameKey` only falls
					 * back to `name` silently, so this is the only place that
					 * tells the author anything.
					 *
					 * The revert clause says what the field went back to, on
					 * the row key's own precedent: most of these are blank,
					 * and "left empty" has to be sayable as readily as a name.
					 */
					if (address !== undefined) {
						const problem = fencedKeyProblem(trimmed);
						if (problem !== null) {
							const kept =
								stored === '' ? 'left empty' : `left as "${stored}"`;
							this.fieldError(
								text.inputEl,
								`A key ${problem}, so this one was ${kept}.`,
							);
							return;
						}
					}
					const intent = keyRename(address, config.label, previous, trimmed);
					if (refused(intent)) return;
					if (field.kind === 'number') {
						const parsed = Number(trimmed);
						if (Number.isNaN(parsed)) {
							this.fieldError(text.inputEl, 'This field needs a number.');
							return;
						}
						this.fieldError(text.inputEl, null);
						record[field.key] = parsed;
					} else {
						// Stored either way, formula or not. An expression is
						// invalid for most of the time it is being written, so a
						// field that refused what its own checker refuses is a
						// field an author cannot type into — the ruling the
						// function library already carries (SPEC §5).
						this.fieldError(
							text.inputEl,
							field.kind === 'formula' ? formulaProblem(trimmed) : null,
						);
						record[field.key] = trimmed;
					}
					this.host.persist(intent);
					if (renamed()) this.host.redraw();
				});
			});
		}
	}
}

/**
 * Say what `setDisabled` does not. The app's extra button is a `div` with no
 * role, and its `setDisabled` only takes it out of the tab order: it sets no
 * `aria-disabled`, and `app.css` paints `.clickable-icon.is-disabled` as
 * enabled. So the arrow gains `role="button"`, without which `aria-disabled`
 * on a div is not reliably exposed (ARIA 1.3 no longer treats it as global),
 * and `aria-disabled` to match, which the app's own
 * `.clickable-icon[aria-disabled='true']` rule paints. From HTML-AAM and the
 * ARIA spec, not from a screen reader (`docs/features/disabled-controls.md`).
 */
function markDisabledArrow(arrow: HTMLElement, disabled: boolean): void {
	arrow.setAttribute('role', 'button');
	if (disabled) arrow.setAttribute('aria-disabled', 'true');
	else arrow.removeAttribute('aria-disabled');
}
