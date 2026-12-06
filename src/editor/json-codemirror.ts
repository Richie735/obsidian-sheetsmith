/*
 * The JSON view's text editor: a CodeMirror 6 `EditorView` and the extensions
 * it is built from (`docs/features/layout-json-view.md` §4).
 *
 * **Obsidian's own CodeMirror, not a bundled one.** Every `@codemirror/*`
 * module here is external at runtime (`esbuild.config.mjs`), so the view runs
 * on the instance the app ships, desktop and mobile alike, and costs the bundle
 * nothing. They are pinned devDependencies only for their types and for the
 * harness, which bundles them to render the view outside the app. **The one
 * exception is `@codemirror/lang-json`**, which the app does not ship and so
 * is bundled, with its `@lezer/json` grammar; its own dependencies are the
 * app's.
 *
 * One job: build the editor. What the text means — the draft, Apply, the
 * status — is `json-editor.ts`'s, which hands in the two things this calls
 * back: every change, and the linter's verdict on the text at rest.
 */

import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import {
	defaultKeymap,
	history,
	historyKeymap,
	indentWithTab,
} from '@codemirror/commands';
import { json } from '@codemirror/lang-json';
import { bracketMatching, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { classHighlighter } from '@lezer/highlight';
import { Diagnostic, forEachDiagnostic, linter } from '@codemirror/lint';
import { search, searchKeymap } from '@codemirror/search';
import {
	Compartment,
	EditorState,
	Extension,
	RangeSet,
	RangeSetBuilder,
	StateField,
} from '@codemirror/state';
import {
	EditorView,
	GutterMarker,
	keymap,
	lineNumberMarkers,
	lineNumbers,
} from '@codemirror/view';
import { TEXT } from '../en';

/** Where the text at rest stops being a layout, as the linter reports it. */
export interface JsonProblem {
	/** The offset the diagnostic sits on. */
	from: number;
	message: string;
}

export interface JsonEditorOptions {
	/** The text the editor opens on. */
	doc: string;
	/** Every change to the text, as it happens. */
	onChange: (text: string) => void;
	/**
	 * What is wrong with the text at rest, or null where nothing is. Run at
	 * CodeMirror's own delay after typing stops, never per keystroke.
	 */
	check: (text: string) => JsonProblem | null;
	/** Extra extensions, the syntax colors among them where they are bundled. */
	extra?: Extension[];
}

/**
 * The editor's look, from Obsidian's own variables so it follows the theme. The
 * selectors are CodeMirror's; the values are the app's, and nothing here names
 * a color of its own.
 */
const theme = EditorView.theme({
	'&': {
		color: 'var(--text-normal)',
		backgroundColor: 'var(--background-primary)',
		fontSize: 'var(--font-text-size)',
		height: '100%',
	},
	'.cm-scroller': {
		fontFamily: 'var(--font-monospace)',
		lineHeight: 'var(--line-height-normal)',
	},
	'.cm-content': { caretColor: 'var(--caret-color, var(--text-normal))' },
	'&.cm-focused': { outline: 'none' },
	// Muted, never faint: the message line says "Line 3", and the number is
	// how the author finds it, so it is read text held to 4.5:1 (`docs/UI.md`
	// §6). Faint measured 2.30:1 light and 2.97:1 dark.
	'.cm-gutters': {
		backgroundColor: 'var(--background-primary)',
		color: 'var(--text-muted)',
		borderRight: '1px solid var(--background-modifier-border)',
	},
	// About 4ch at a phone's width (§9): the digits and a little air, where
	// CodeMirror's own 5px and 3px and a separate lint column made 71px.
	'.cm-lineNumbers .cm-gutterElement': {
		padding: '0 var(--size-2-2) 0 var(--size-2-1)',
		minWidth: '0',
	},
	// The lint marker, folded into the number: the line that holds the
	// problem has its number in the error color and bold, so it is not color
	// alone, and costs no column of its own.
	'.cm-lineNumbers .cm-gutterElement.sheetsmith-json-line-error': {
		color: 'var(--text-error)',
		fontWeight: 'var(--font-bold)',
	},
	'&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
		backgroundColor: 'var(--text-selection)',
	},
	'.cm-lintRange-error': {
		backgroundImage: 'none',
		textDecoration: 'underline wavy var(--text-error)',
		textUnderlineOffset: '3px',
	},
	'.cm-tooltip': {
		backgroundColor: 'var(--background-secondary)',
		color: 'var(--text-normal)',
		border: '1px solid var(--background-modifier-border)',
	},
	// The search panel's chrome from the app's variables, never CodeMirror's
	// own light or dark gradients: those are keyed to CodeMirror's idea of the
	// theme, and the app's own panel rules are scoped to the markdown editor,
	// so they do not reach this one (`docs/UI.md` §1, §6).
	// On the primary surface, with a rule under it, rather than the secondary:
	// on a phone's light theme the app sets `--interactive-normal` and the
	// form-field fill to the secondary surface, so the panel's buttons and
	// fields vanished into a secondary panel.
	'.cm-panels': {
		backgroundColor: 'var(--background-primary)',
		color: 'var(--text-normal)',
	},
	'.cm-panels-top': {
		borderBottom: '1px solid var(--background-modifier-border)',
	},
	'.cm-button': {
		backgroundImage: 'none',
		backgroundColor: 'var(--interactive-normal)',
		color: 'var(--text-normal)',
		border: 'none',
		borderRadius: 'var(--button-radius, var(--radius-s))',
		boxShadow: 'var(--input-shadow)',
		fontSize: 'var(--font-ui-small)',
		padding: 'var(--size-4-1) var(--size-4-3)',
		cursor: 'var(--cursor)',
		'&:hover': { backgroundColor: 'var(--interactive-hover)' },
		'&:active': { backgroundImage: 'none' },
	},
	'.cm-textfield': {
		backgroundColor: 'var(--background-modifier-form-field)',
		color: 'var(--text-normal)',
		border: 'var(--input-border-width, 1px) solid var(--background-modifier-border)',
		borderRadius: 'var(--input-radius, var(--radius-s))',
		fontSize: 'var(--font-ui-small)',
		padding: 'var(--size-4-1) var(--size-4-2)',
	},
	'.cm-panel.cm-search label': {
		fontSize: 'var(--font-ui-small)',
		color: 'var(--text-normal)',
	},
	'.cm-panel.cm-search [name=close]': {
		color: 'var(--text-muted)',
		backgroundColor: 'transparent',
		boxShadow: 'none',
		fontSize: 'var(--font-ui-medium)',
	},
	'.cm-searchMatch': {
		backgroundColor: 'var(--text-highlight-bg)',
		outline: 'none',
	},
	'.cm-searchMatch.cm-searchMatch-selected': {
		backgroundColor: 'var(--text-highlight-bg-active)',
	},
	'.cm-matchingBracket': {
		backgroundColor: 'var(--background-modifier-hover)',
		outline: '1px solid var(--background-modifier-border)',
	},
});

/** Marks the line number of a line holding the diagnostic. */
class ErrorLineMarker extends GutterMarker {
	elementClass = 'sheetsmith-json-line-error';
}

const errorLine = new ErrorLineMarker();

/**
 * The line numbers of lines the linter marks, for the number gutter. Rebuilt
 * on every transaction, since there is at most one diagnostic to walk.
 */
const errorLines = StateField.define<RangeSet<GutterMarker>>({
	create: () => RangeSet.empty,
	update(_, transaction) {
		const doc = transaction.state.doc;
		const starts = new Set<number>();
		forEachDiagnostic(transaction.state, (_diagnostic, from) => {
			starts.add(doc.lineAt(from).from);
		});
		const builder = new RangeSetBuilder<GutterMarker>();
		for (const start of [...starts].sort((a, b) => a - b)) builder.add(start, start, errorLine);
		return builder.finish();
	},
	provide: (field) => lineNumberMarkers.from(field),
});

/**
 * Whether the editor reads as dark, a compartment so it follows the app's
 * theme as it changes: CodeMirror keys its own fallbacks to this, and left
 * unset it draws its light ones in Obsidian's dark theme.
 */
const darkness = new Compartment();

/** Whether the app around `view` is in its dark theme. */
function appIsDark(view: EditorView | HTMLElement): boolean {
	const dom = view instanceof EditorView ? view.dom : view;
	return dom.ownerDocument.body.classList.contains('theme-dark');
}

/** Bring the editor's dark flag up to the app's theme, after a theme change. */
export function followAppTheme(view: EditorView): void {
	const dark = appIsDark(view);
	if (view.state.facet(EditorView.darkTheme) === dark) return;
	view.dispatch({ effects: darkness.reconfigure(EditorView.darkTheme.of(dark)) });
}

/**
 * The search panel's words, from `en.ts` in sentence case, rather than
 * CodeMirror's lower-case defaults.
 */
const phrases = EditorState.phrases.of({
	Find: TEXT.jsonSearchFind,
	Replace: TEXT.jsonSearchReplace,
	next: TEXT.jsonSearchNext,
	previous: TEXT.jsonSearchPrevious,
	all: TEXT.jsonSearchAll,
	'match case': TEXT.jsonSearchMatchCase,
	regexp: TEXT.jsonSearchRegexp,
	'by word': TEXT.jsonSearchWholeWord,
	replace: TEXT.jsonSearchReplace,
	'replace all': TEXT.jsonSearchReplaceAll,
	close: TEXT.jsonSearchClose,
});

/** Build the editor into `parent`. */
export function createJsonEditor(
	parent: HTMLElement,
	options: JsonEditorOptions,
): EditorView {
	const lint = linter(
		(view): Diagnostic[] => {
			const text = view.state.doc.toString();
			const problem = options.check(text);
			if (problem === null) return [];
			const from = Math.min(Math.max(problem.from, 0), text.length);
			// One character wide where there is one, so the underline shows. An
			// error at a line's end — a missing comma is placed just after the
			// value it should follow — or at the very end of the text marks the
			// character before instead, since a line break draws no underline.
			const atBreak = from === text.length || text[from] === '\n' || text[from] === '\r';
			const start = atBreak ? Math.max(from - 1, 0) : from;
			return [
				{
					from: start,
					to: Math.min(start + 1, text.length),
					severity: 'error',
					message: problem.message,
				},
			];
		},
	);
	return new EditorView({
		parent,
		state: EditorState.create({
			doc: options.doc,
			extensions: [
				lineNumbers(),
				// Syntax colors, under the bundle rule (§8): `lang-json` is the one
				// module here Obsidian does not ship, measured at 2,227 bytes of
				// `main.js` on 2026-12-06 against a 30,720-byte budget. Classes
				// rather than a theme of its own, so `editor.css` colors the tokens
				// with the app's code-block variables and they follow the theme.
				json(),
				syntaxHighlighting(classHighlighter),
				history(),
				bracketMatching(),
				closeBrackets(),
				search({ top: true }),
				lint,
				errorLines,
				darkness.of(EditorView.darkTheme.of(appIsDark(parent))),
				phrases,
				EditorView.lineWrapping,
				indentUnit.of('\t'),
				EditorState.tabSize.of(4),
				EditorView.contentAttributes.of({ 'aria-label': 'Layout JSON' }),
				keymap.of([
					...closeBracketsKeymap,
					...defaultKeymap,
					...searchKeymap,
					...historyKeymap,
					indentWithTab,
				]),
				EditorView.updateListener.of((update) => {
					if (update.docChanged) options.onChange(update.state.doc.toString());
				}),
				theme,
				...(options.extra ?? []),
			],
		}),
	});
}
