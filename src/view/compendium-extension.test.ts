// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { App, Notice, Plugin } from '../test/obsidian-stub';
import { loadPlugin } from '../test/plugin-shell';
import { writeCompendium } from '../test/emberfall-vault';
import { VIEW_TYPE_COMPENDIUM_EDITOR } from './compendium-editor-view';
import { compendiumExtensionTaken, registerCompendiumExtension } from './compendium-extension';
import { extensionTakenMessage } from './layout-extension';
import { VIEW_TYPE_LAYOUT_EDITOR } from './layout-editor-view';

/*
 * `.sheetbook` registered for the compendium editor, and a refusal of it or of the
 * layouts' own survived (`docs/features/compendium-file-type.md`, **Q5**). The app
 * throws where another plugin has an extension, so each has to be seen to stop at
 * itself.
 */

const THEIRS = 'someone-elses-view';

beforeEach(() => {
	Notice.messages = [];
});

const plugin = (app: App): Plugin => new Plugin(app, { id: 'sheetsmith', name: 'Sheetsmith', version: '0' });

it('registers .sheetbook for the editor, and never .json', () => {
	const app = new App();
	registerCompendiumExtension(plugin(app) as never);
	expect(app.viewRegistry.getTypeByExtension('sheetbook')).toBe(VIEW_TYPE_COMPENDIUM_EDITOR);
	expect(app.viewRegistry.getTypeByExtension('json')).not.toBe(VIEW_TYPE_COMPENDIUM_EDITOR);
	expect(Notice.messages).toEqual([]);
});

it('says how to open the editor where another plugin has it, and whose it is where that is known', () => {
	expect(compendiumExtensionTaken(THEIRS)).toBe(
		'Another plugin already opens .sheetbook files (view "someone-elses-view"), so selecting a compendium file will not open the compendium editor. Run "Open compendium editor" instead.',
	);
	expect(compendiumExtensionTaken(null)).toContain('opens .sheetbook files, so selecting');
});

describe('a plugin that loads where an extension is taken', () => {
	it.each([
		['.sheetbook', 'sheetbook', compendiumExtensionTaken(THEIRS), { sheetbook: THEIRS, sheetsmith: VIEW_TYPE_LAYOUT_EDITOR }],
		['.sheetsmith', 'sheetsmith', extensionTakenMessage(THEIRS), { sheetbook: VIEW_TYPE_COMPENDIUM_EDITOR, sheetsmith: THEIRS }],
	])('has everything else where that is %s, compendiums included', async (_, taken, said, opens) => {
		const expected = ((await loadPlugin(new App())) as unknown as Plugin).registrations;
		const app = new App();
		await writeCompendium(app);
		app.viewRegistry.registerExtensions([taken], THEIRS);
		const loaded = await loadPlugin(app);
		expect(Notice.messages).toEqual([said]);
		expect((loaded as unknown as Plugin).registrations).toEqual(expected);
		for (const [extension, view] of Object.entries(opens)) expect(app.viewRegistry.getTypeByExtension(extension)).toBe(view);
		expect((await loaded.compendiums.open('emberfall'))?.entries).toHaveLength(10);
	});
});
