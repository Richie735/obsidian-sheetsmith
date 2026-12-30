import { MarkdownView, Notice } from 'obsidian';
import type SheetsmithPlugin from './main';
import { chooseLayoutForNewCharacter } from './characters';
import { convertJsonCompendiums } from './compendium-conversion';
import type { Replayed } from './editor/layout-editor';
import { TEXT } from './en';
import { convertJsonLayouts } from './layout-conversion';
import { chooseStarterLayout } from './starters/picker';
import { CompendiumEditorView, openCompendiumEditor } from './view/compendium-editor-view';
import { LayoutEditorView } from './view/layout-editor-view';
import { LayoutJsonView } from './view/layout-json-view';
import { toggleLayoutMode } from './view/layout-mode';
import { drawnViewState, openAsSheet } from './view/open-as-sheet';
import { openLayoutEditor } from './view/open-layout-editor';
import { SheetView } from './view/sheet-view';
import { SnapshotView } from './view/snapshot-view';
import { chooseTrigger } from './view/trigger-chooser';

/**
 * How long the undo/redo confirmation stays on screen.
 *
 * Explicit and short, on purpose, and a different call from the undo notice's
 * own `UNDO_TIMEOUT` (`ui/undo-notice.ts`): that one keeps a clickable "Undo"
 * link alive long enough to press, where this is a passive ping with nothing
 * to press. A run of
 * undos — holding Mod+Z, or several taps in a few seconds — is the ordinary
 * way this stack gets used, and Obsidian stacks concurrent notices as
 * separate toasts rather than replacing one another, so the default ~5s
 * lifetime would pile a column of "Undone." toasts over the exact
 * tree/schematic/panel surface this Notice exists to help scan. Short enough
 * that a run of presses does not outlive itself into that pile, long enough
 * to register.
 */
const UNDO_NOTICE_DURATION = 1500;

/**
 * Say `sentence` once an undo or a redo has actually happened, and nothing
 * otherwise. The outcome is a promise where the action waited for a write in
 * flight, and may then be skipped or dropped, so the notice follows it rather
 * than the press (`docs/features/unsaveable-layout.md` §3). Silent too where the
 * editor has already said what it did (`Replayed`).
 */
function announce(outcome: Replayed | Promise<Replayed>, sentence: string): void {
	if (outcome === true) new Notice(sentence, UNDO_NOTICE_DURATION);
	else if (typeof outcome === 'object') {
		void outcome.then((done) => {
			if (done === true) new Notice(sentence, UNDO_NOTICE_DURATION);
		});
	}
}

export function registerCommands(plugin: SheetsmithPlugin): void {
	plugin.addCommand({
		id: 'open-layout-editor',
		name: TEXT.openLayoutEditor,
		callback: () => void openLayoutEditor(plugin),
	});

	plugin.addCommand({
		id: 'open-compendium-editor',
		name: TEXT.openCompendiumEditor,
		callback: () => void openCompendiumEditor(plugin),
	});

	plugin.addCommand({
		id: 'import-compendium-entries',
		name: TEXT.importCompendium,
		callback: () => void openCompendiumEditor(plugin, { game: null, import: true }),
	});

	// As well as the view's own Mod+S, so the chord can be rebound.
	plugin.addCommand({
		id: 'save-in-compendium-editor',
		name: TEXT.saveInCompendiumEditor,
		checkCallback: (checking) => {
			const view = plugin.app.workspace.getActiveViewOfType(CompendiumEditorView);
			if (!view?.canSave) return false;
			if (!checking) view.save();
			return true;
		},
	});

	// A plain `callback`, not a `checkCallback`: cold start is exactly the
	// moment no pane, file or state exists to condition on, so there is nothing
	// to check and the command is always offered
	// (`docs/features/starter-layouts.md`).
	plugin.addCommand({
		id: 'add-starter-layout',
		name: 'Add a starter layout',
		callback: () => chooseStarterLayout(plugin),
	});

	// A plain `callback` for **Add a starter layout**'s reason (SPEC §7), and
	// sharper here: a `checkCallback` that hid this command while the layout
	// folder is empty would hide it from exactly the reader who most needs to
	// find it, who would then have no way to discover the plugin can do this at
	// all. The empty folder is answered with a sentence naming the fix instead
	// (`docs/features/layout-picker.md`).
	plugin.addCommand({
		id: 'create-character',
		name: 'Create a character',
		callback: () => chooseLayoutForNewCharacter(plugin),
	});

	// A plain `callback` for the reason the two above give: an empty folder is
	// answered with a sentence rather than a hidden command, and the command is
	// one of only two doors to the conversion (`layout-conversion.ts`).
	plugin.addCommand({
		id: 'convert-json-layouts',
		name: 'Convert JSON layout files',
		callback: () => void convertJsonLayouts(plugin),
	});

	// The same reason, and the only door to this one.
	plugin.addCommand({
		id: 'convert-json-compendium-files',
		name: 'Convert JSON compendium files',
		callback: () => void convertJsonCompendiums(plugin),
	});

	plugin.addCommand({
		id: 'open-as-sheet',
		name: TEXT.openAsSheet,
		checkCallback: (checking) => {
			const view = plugin.app.workspace.getActiveViewOfType(MarkdownView);
			if (!view?.file || drawnViewState(plugin.app, view.file) === null) return false;
			if (!checking) openAsSheet(plugin, view);
			return true;
		},
	});

	// Scoped to the pane rather than a raw keydown listener, so the command
	// palette lists both and an author can rebind either the way they would
	// any other command (docs/features/editor-undo.md). `checking` only asks
	// whether a Sheetsmith layout editor pane is the active view — not
	// whether its stack happens to be non-empty — which is what keeps the
	// command listed and rebindable even before there is anything to undo.
	// **No default hotkey, and the ids carry no plugin prefix.** Both were
	// deliberate once and both are now Obsidian's guidance instead: the app
	// namespaces a command id by plugin already, so a prefix here shows up
	// duplicated in the palette, and a shipped default hotkey collides with
	// whatever the user or another plugin already bound. An author binds these
	// in **Settings → Hotkeys**; `docs/features/editor-undo.md` records what
	// that costs and why it was accepted anyway.
	plugin.addCommand({
		id: 'layout-editor-undo',
		name: 'Undo layout edit',
		checkCallback: (checking) => {
			const view = plugin.app.workspace.getActiveViewOfType(LayoutEditorView);
			if (!view) return false;
			// Only when something actually happened: an empty stack is a
			// silent no-op, deliberately, rather than a Notice claiming an
			// undo that did not occur.
			if (!checking) announce(view.undo(), 'Undone.');
			return true;
		},
	});

	plugin.addCommand({
		id: 'layout-editor-redo',
		name: 'Redo layout edit',
		checkCallback: (checking) => {
			const view = plugin.app.workspace.getActiveViewOfType(LayoutEditorView);
			if (!view) return false;
			// Same guard as undo above: silent on an empty stack rather than
			// claiming a redo that did not occur.
			if (!checking) announce(view.redo(), 'Redone.');
			return true;
		},
	});

	// The layout editor's way to the same file as text and back
	// (`docs/features/layout-json-view.md` §2): available while either view
	// is active and bound to a file, with no default hotkey for the reason
	// the undo commands above give.
	plugin.addCommand({
		id: 'toggle-layout-json',
		name: 'Toggle JSON editing',
		checkCallback: (checking) => {
			const { workspace } = plugin.app;
			const view =
				workspace.getActiveViewOfType(LayoutEditorView) ??
				workspace.getActiveViewOfType(LayoutJsonView);
			if (!view?.file) return false;
			if (!checking) void toggleLayoutMode(plugin, view);
			return true;
		},
	});

	// A command as well as the view's own Mod+S, so the chord can be rebound
	// like any other. Offered only while there is something to apply.
	plugin.addCommand({
		id: 'apply-layout-json',
		name: 'Apply layout JSON',
		checkCallback: (checking) => {
			const editor = plugin.app.workspace.getActiveViewOfType(LayoutJsonView)?.editor;
			if (!editor?.dirty) return false;
			if (!checking) void editor.apply();
			return true;
		},
	});

	plugin.addCommand({
		id: 'open-as-markdown',
		name: TEXT.openAsMarkdown,
		checkCallback: (checking) => {
			const { workspace } = plugin.app;
			const view =
				workspace.getActiveViewOfType(SheetView) ?? workspace.getActiveViewOfType(SnapshotView);
			if (!view?.file) return false;
			if (!checking) view.openAsMarkdown();
			return true;
		},
	});

	// The header's **Reset triggers** menu, through a second door: the palette
	// does not depend on the header, so it reaches a sheet docked in a sidebar,
	// in the phone's drawer, or with **Show tab title bar** off
	// (`docs/features/reset-triggers-command.md`). Offered exactly where the
	// action is shown, by the one predicate the view reads for both, and hidden
	// elsewhere rather than answered with a sentence: the reader who wants it is
	// looking at a sheet that has triggers. One command with a chooser rather
	// than one per trigger, whose ids would be free text that comes and goes
	// with the active sheet. The active sheet only, with no fallback to the
	// last one focused: the confirmation does not name the character. No
	// default hotkey and no id prefix, as **Undo layout edit** above records.
	plugin.addCommand({
		id: 'start-reset-trigger',
		name: TEXT.startResetTrigger,
		checkCallback: (checking) => {
			const context = plugin.app.workspace.getActiveViewOfType(SheetView)?.offeredTriggers() ?? null;
			if (context === null) return false;
			if (!checking) chooseTrigger(plugin.app, context);
			return true;
		},
	});

	// Both land in the snapshots modal (`snapshot-modal.ts`). A `checkCallback`,
	// offered on a sheet only: the take freezes the layout that sheet loaded and
	// reads the note it shows, and a markdown view has neither
	// (`docs/features/character-snapshots.md`). Never on a snapshot.
	plugin.addCommand({
		id: 'take-snapshot',
		name: TEXT.takeSnapshotCommand,
		checkCallback: (checking) => {
			const view = plugin.app.workspace.getActiveViewOfType(SheetView);
			if (!view?.file) return false;
			if (!checking) view.openSnapshots('label');
			return true;
		},
	});

	// On a sheet, its character's snapshots with the take row; on a snapshot,
	// its character's without one, where the link back still resolves.
	plugin.addCommand({
		id: 'show-snapshots',
		name: TEXT.showSnapshots,
		checkCallback: (checking) => {
			const { workspace } = plugin.app;
			const sheet = workspace.getActiveViewOfType(SheetView);
			if (sheet?.file) {
				if (!checking) sheet.openSnapshots('list');
				return true;
			}
			const snapshot = workspace.getActiveViewOfType(SnapshotView);
			if (!snapshot?.character()) return false;
			if (!checking) snapshot.openSnapshots();
			return true;
		},
	});
}
