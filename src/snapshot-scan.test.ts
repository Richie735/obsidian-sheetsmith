// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { snapshotCharacter, snapshotsOf } from './snapshot-scan';
import { App, TFile } from './test/obsidian-stub';

/*
 * Which notes are a character's snapshots (`snapshot-scan.ts`): found by the
 * link back, never by folder, labelled by their property or their name, and
 * ordered newest first.
 */

let app: App;
let aramil: TFile;

const snapshot = (fields: string): string => `---\n${fields}\n---\n\n## Level\n`;
const found = (): string[] => snapshotsOf(app as never, aramil as never).map((one) => one.label);

beforeEach(async () => {
	app = new App();
	await app.vault.createFolder('Characters');
	await app.vault.createFolder('Elsewhere');
	aramil = await app.vault.create('Characters/Aramil.md', '---\nsheet-layout: L\n---\n');
});

describe('a character’s snapshots', () => {
	it('finds one moved out of the snapshot folder, by its link back', async () => {
		await app.vault.create(
			'Elsewhere/Kept.md',
			snapshot('sheet-snapshot: "[[Aramil]]"\nsheet-snapshot-label: Level 3\nsheet-snapshot-taken: 2026-01-01T09:00'),
		);

		expect(found()).toEqual(['Level 3']);
	});

	it('leaves out a note linking to another character, and one with no link back', async () => {
		await app.vault.create('Characters/Lia.md', '---\nsheet-layout: L\n---\n');
		await app.vault.create('Elsewhere/Lia - Level 2.md', snapshot('sheet-snapshot: "[[Lia]]"'));
		await app.vault.create('Elsewhere/Loose.md', snapshot('sheet-snapshot-label: Level 2'));

		expect(found()).toEqual([]);
	});

	it('labels a snapshot with no label property by its file name', async () => {
		await app.vault.create('Elsewhere/Aramil - Level 3.md', snapshot('sheet-snapshot: "[[Aramil]]"'));

		expect(found()).toEqual(['Aramil - Level 3']);
	});

	it('reads a label YAML gave back as a number as its text', async () => {
		const file = await app.vault.create('Elsewhere/Twelve.md', snapshot('sheet-snapshot: "[[Aramil]]"'));
		const read = app.metadataCache.getFileCache.bind(app.metadataCache);
		vi.spyOn(app.metadataCache, 'getFileCache').mockImplementation((asked: TFile) => {
			const cache = read(asked);
			if (asked !== file || cache === null) return cache;
			return { ...cache, frontmatter: { ...cache.frontmatter, 'sheet-snapshot-label': 12 as never } };
		});

		expect(found()).toEqual(['12']);
	});

	it('orders by the time taken, then unstamped ones by when the file was made', async () => {
		const at = async (path: string, fields: string, ctime: number): Promise<void> => {
			const file = await app.vault.create(path, snapshot(`sheet-snapshot: "[[Aramil]]"\n${fields}`));
			file.stat = { ...file.stat, ctime };
		};
		await at('Elsewhere/Old.md', 'sheet-snapshot-label: Old\nsheet-snapshot-taken: 2026-01-01T09:00', 5);
		await at('Elsewhere/New.md', 'sheet-snapshot-label: New\nsheet-snapshot-taken: 2026-06-01T09:00', 1);
		await at('Elsewhere/Early.md', 'sheet-snapshot-label: Unstamped early', 10);
		await at('Elsewhere/Late.md', 'sheet-snapshot-label: Unstamped late', 20);

		expect(found()).toEqual(['New', 'Old', 'Unstamped late', 'Unstamped early']);
	});
});

describe('a snapshot’s character', () => {
	it('is the note its link back resolves to, or null', async () => {
		const kept = await app.vault.create('Elsewhere/Kept.md', snapshot('sheet-snapshot: "[[Aramil]]"'));
		const lost = await app.vault.create('Elsewhere/Lost.md', snapshot('sheet-snapshot: "[[Nobody]]"'));

		expect(snapshotCharacter(app as never, kept as never)).toBe(aramil);
		expect(snapshotCharacter(app as never, lost as never)).toBeNull();
	});
});
