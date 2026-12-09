// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type SheetsmithPlugin from './main';
import { readSnapshot, readSnapshotFields } from './parse/snapshot';
import { SNAPSHOT_FOLDER, SnapshotSource, takeSnapshot } from './snapshots';
import { App, TFile } from './test/obsidian-stub';
import { fakePlugin, LAYOUT_FOLDER } from './test/plugin';
import { note, settle, sheetOn } from './test/sheet-on-note';

/*
 * Taking a snapshot (`docs/features/character-snapshots.md` § Taking a
 * snapshot): what the take reads, what it writes, and every refusal.
 */

const CARD = { id: 'ac', type: 'card', label: 'Armour class' };
const LAYOUT = JSON.stringify({
	name: 'L',
	components: [{ ...CARD, position: { col: 1, row: 1, width: 6, height: 3 } }],
});
const CHARACTER_TEXT = note(['Armour class', '```sheet\nvalue: 15\n```\n']);
const TAKEN = new Date(2026, 11, 7, 14, 32);

let app: App;

/** The file at `path`, or a failure naming the path. */
function fileAt(path: string): TFile {
	const file = app.vault.getFileByPath(path);
	if (!(file instanceof TFile)) throw new Error(`no file at "${path}"`);
	return file;
}
let plugin: SheetsmithPlugin;

/** A source over a character on disk, as an open sheet with nothing pending is. */
function source(file: TFile, buffer?: () => string): SnapshotSource & { flushes: number } {
	const view = {
		file,
		flushes: 0,
		async flushSave() {
			view.flushes += 1;
		},
		getViewData: () => buffer?.() ?? (app.vault.rawContent(file.path) as string),
	};
	return view as never;
}

async function character(path = 'Characters/Aramil.md', text = CHARACTER_TEXT): Promise<TFile> {
	if (!app.vault.getFolderByPath('Characters')) await app.vault.createFolder('Characters');
	return app.vault.create(path, text);
}

/** Every path in the vault, so a refusal can be shown to have written none. */
const paths = (): string[] => app.vault.getFiles().map((file) => file.path).sort();

beforeEach(async () => {
	app = new App();
	plugin = fakePlugin(app);
	await app.vault.createFolder(LAYOUT_FOLDER);
	await app.vault.create(`${LAYOUT_FOLDER}/L.json`, LAYOUT);
});

afterEach(() => {
	document.body.replaceChildren();
});

describe('a take', () => {
	it('writes one note holding the body and the layout bytes, and reads the character only', async () => {
		const file = await character();
		const modify = vi.spyOn(app.vault, 'modify');
		const process = vi.spyOn(app.vault, 'process');

		const result = await takeSnapshot(plugin, source(file), 'Level 5', TAKEN);

		expect(result).toEqual({
			ok: true,
			path: `${SNAPSHOT_FOLDER}/Aramil/Aramil - Level 5.md`,
		});
		expect(modify).not.toHaveBeenCalled();
		expect(process).not.toHaveBeenCalled();
		expect(app.vault.rawContent(file.path)).toBe(CHARACTER_TEXT);
		const written = readSnapshot(app.vault.rawContent(result.ok ? result.path : '') ?? '');
		if (!written.ok) throw new Error(written.error);
		expect(written.parts.layoutText).toBe(LAYOUT);
		expect(written.parts.body).toBe(CHARACTER_TEXT.slice('---\nsheet-layout: L\n---\n'.length));
		expect(readSnapshotFields(written.parts.frontmatter)).toEqual({
			character: 'Aramil',
			label: 'Level 5',
			taken: '2026-12-07T14:32',
		});
	});

	it('carries none of the character’s own properties: not its layout, promoted values, tags or aliases', async () => {
		const promoting = JSON.stringify({
			name: 'L',
			components: [{ ...CARD, position: { col: 1, row: 1, width: 6, height: 3 } }],
			promotedFields: [
				{ name: 'ac', property: 'armour-class' },
				{ name: 'level', property: 'level' },
			],
		});
		await app.vault.modify(fileAt(`${LAYOUT_FOLDER}/L.json`), promoting);
		const text = [
			'---',
			'sheet-layout: L',
			'armour-class: 15',
			'level: 5',
			'tags:',
			'  - party',
			'aliases:',
			'  - The Sunblade',
			'---',
			'',
			'## Armour class',
			'```sheet\nvalue: 15\n```\n',
		].join('\n');
		const file = await character('Characters/Aramil.md', text);

		const result = await takeSnapshot(plugin, source(file), 'Level 5', TAKEN);

		if (!result.ok) throw new Error(result.error);
		const written = readSnapshot(app.vault.rawContent(result.path) ?? '');
		if (!written.ok) throw new Error(written.error);
		const keys = written.parts.frontmatter
			.split('\n')
			.map((line) => /^([^\s:#][^:]*):/.exec(line)?.[1])
			.filter((key) => key !== undefined);
		expect(keys).toEqual(['sheet-snapshot', 'sheet-snapshot-label', 'sheet-snapshot-taken']);
		expect(written.parts.layoutText).toBe(promoting);
	});

	it('flushes the sheet before it reads, so an edit not yet saved is in the snapshot', async () => {
		const { view } = await sheetOn(CARD, CHARACTER_TEXT);
		const input = view.containerEl.querySelector('input') as HTMLInputElement;
		input.focus();
		input.value = '18';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('blur'));
		await settle();
		const sheetApp = view.app as unknown as App;
		const path = view.file?.path ?? '';
		expect(sheetApp.vault.rawContent(path)).toContain('value: 15');

		const result = await takeSnapshot(fakePlugin(sheetApp), view, 'Level 5', TAKEN);

		if (!result.ok) throw new Error(result.error);
		expect(sheetApp.vault.rawContent(result.path)).toContain('value: 18');
	});

	it('reads once more where the buffer moved during the flush, then refuses', async () => {
		const file = await character();
		let reads = 0;
		const view = source(file, () => `${CHARACTER_TEXT}${'x'.repeat(++reads)}`);
		const before = paths();

		const result = await takeSnapshot(plugin, view, 'Level 5', TAKEN);

		expect(result).toEqual({
			ok: false,
			error: 'Aramil changed while the snapshot was being taken. Take it again.',
		});
		expect(view.flushes).toBe(2);
		expect(paths()).toEqual(before);
	});

	it('lands beside the newest snapshot after the character was renamed', async () => {
		const file = await character();
		const first = await takeSnapshot(plugin, source(file), 'Level 4', TAKEN);
		if (!first.ok) throw new Error(first.error);
		await app.fileManager.renameFile(file, 'Characters/Aramil Galanodel.md');
		// The app rewrites a link to a renamed note; the double does not, so the
		// snapshot's link back is respelled here as the app would have.
		const snapshot = fileAt(first.path);
		await app.vault.modify(
			snapshot,
			(app.vault.rawContent(first.path) ?? '').replace('[[Aramil]]', '[[Aramil Galanodel]]'),
		);

		const second = await takeSnapshot(plugin, source(file), 'Level 5', TAKEN);

		expect(second).toEqual({
			ok: true,
			path: `${SNAPSHOT_FOLDER}/Aramil/Aramil Galanodel - Level 5.md`,
		});
	});

	it('gives a second take under the same label its own name', async () => {
		const file = await character();
		await takeSnapshot(plugin, source(file), 'Level 5', TAKEN);

		const again = await takeSnapshot(plugin, source(file), 'Level 5', TAKEN);

		expect(again).toEqual({ ok: true, path: `${SNAPSHOT_FOLDER}/Aramil/Aramil - Level 5 1.md` });
	});
});

describe('a take that is refused', () => {
	it.each([
		[
			'a missing layout',
			async () => app.vault.delete(fileAt(`${LAYOUT_FOLDER}/L.json`)),
			`Layout "L" was not found in "${LAYOUT_FOLDER}", so the snapshot would have nothing to read through.`,
		],
		[
			'an unparseable layout',
			async () => app.vault.modify(fileAt(`${LAYOUT_FOLDER}/L.json`), '{ not json'),
			'Layout "L" does not parse, so a snapshot taken now could not be read. Repair it with Edit as JSON first.',
		],
		[
			'an unreadable layout',
			async () => {
				const read = app.vault.read.bind(app.vault);
				vi.spyOn(app.vault, 'read').mockImplementation((file: TFile) =>
					file.path.startsWith(LAYOUT_FOLDER) ? Promise.reject(new Error('disk said no')) : read(file),
				);
			},
			'Layout "L" could not be read, so the snapshot would have nothing to read through: disk said no',
		],
	])('refuses %s with its sentence and writes nothing', async (_case, arrange, sentence) => {
		const file = await character();
		await arrange();
		const before = paths();

		expect(await takeSnapshot(plugin, source(file), 'Level 5', TAKEN)).toEqual({
			ok: false,
			error: sentence,
		});
		expect(paths()).toEqual(before);
		expect(app.vault.getFolderByPath(SNAPSHOT_FOLDER)).toBeNull();
	});

	it('refuses a note that does not read as a character with the parser’s sentence', async () => {
		const file = await character('Characters/Aramil.md', 'No frontmatter at all.\n');
		const before = paths();

		const result = await takeSnapshot(plugin, source(file), 'Level 5', TAKEN);

		expect(result.ok).toBe(false);
		expect(!result.ok && result.error).toMatch(
			/^Aramil does not read as a character, so there is nothing to snapshot: /,
		);
		expect(paths()).toEqual(before);
	});
});
