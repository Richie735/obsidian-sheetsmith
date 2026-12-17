/*
 * Renders the plugin's real JSON view — a layout file as text — outside
 * Obsidian (`docs/features/layout-json-view.md` § In the harness).
 *
 * The genuine `LayoutJsonView` in a genuine stub leaf, with the real CodeMirror
 * bundled: what is photographed is the bar, the message line, the report and
 * the editor a user works in, against the real `styles.css`. Every state is
 * reached by the route the app reaches it by — text typed into the editor, the
 * bar's own **Apply** and **Search** pressed — rather than by handing the view a
 * state, so the harness stays a page that presses buttons.
 */

import { App } from '../src/test/obsidian-stub';
import { openView, showFile } from '../src/test/workspace';
import { LayoutJsonView } from '../src/view/layout-json-view';
import { parseLayout, serialiseLayout } from '../src/parse/layout';
import { fakePlugin, LAYOUT_FOLDER } from '../src/test/plugin';
import { STARTERS } from '../src/starters';

/** Which state of the view to stage. */
export interface JsonPaneView {
	/**
	 * `clean`: the starter as written, nothing typed. `error`: the comma after
	 * the layout's `name` removed, so the draft does not parse. `dangling`: an Apply
	 * that changed the id `insight` to `insight_actions`, which a formula still
	 * reads, so the report is up.
	 */
	state?: 'clean' | 'error' | 'dangling';
	/** Press the bar's **Search**, once the state is staged. */
	search?: boolean;
}

/** The starter the view opens on: one screen, six columns, real formulas. */
function starterText(): { name: string; text: string } {
	const starter = STARTERS[0];
	if (starter === undefined) throw new Error('no starter layout');
	return {
		name: starter.name,
		text: serialiseLayout(parseLayout(JSON.stringify(starter.source))),
	};
}

export async function renderJsonPane(
	container: HTMLElement,
	view: JsonPaneView = {},
): Promise<void> {
	const app = new App();
	await app.vault.createFolder(LAYOUT_FOLDER);
	const { name, text } = starterText();
	const path = `${LAYOUT_FOLDER}/${name}.sheetsmith`;
	await app.vault.create(path, text);
	const pane = await openView(app, container, LayoutJsonView, fakePlugin(app));
	await showFile(pane, path);
	const draft = pane.editor;
	if (draft === null) return;
	const editor = draft.editorView;
	const replace = (next: string): void => {
		editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: next } });
	};

	if (view.state === 'error') {
		const lines = text.split('\n');
		// The first line ending in a comma loses it, the layout's `name`: the
		// commonest hand slip.
		const at = lines.findIndex((line) => line.trimEnd().endsWith(','));
		if (at !== -1) lines[at] = (lines[at] ?? '').replace(/,\s*$/, '');
		replace(lines.join('\n'));
		// The linter runs after typing stops; the shot waits for it, as a
		// reader does, rather than forcing it.
	}
	if (view.state === 'dangling') {
		replace(text.replace('"id": "insight",', '"id": "insight_actions",'));
		pane.contentEl.querySelector<HTMLButtonElement>('.sheetsmith-json-actions .mod-cta')?.click();
		await new Promise((resolve) => window.setTimeout(resolve, 0));
	}
	if (view.search === true) {
		pane.contentEl
			.querySelector<HTMLButtonElement>('button[aria-label="Search and replace"]')
			?.click();
	}
}
