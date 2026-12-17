// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rewriteLinks } from './snapshot-links';
import { App, getLinkpath, TFile } from './test/obsidian-stub';

/*
 * The take's link rewrite (`docs/features/character-snapshots.md` § Link
 * rewriting), against a stub vault whose index reports links with offsets the
 * way Obsidian's does, and whose **New link format** a case sets.
 */

const CHARACTER = 'Characters/Aramil.md';
const SNAPSHOT = 'Sheetsmith snapshots/Aramil/Aramil - Level 5.md';

const FRONTMATTER = '---\nsheet-layout: L\n---\n';

/** Every kind the spec lists, each on its own line so a diff can find it. */
const RELATIVE_LINKS = [
	'[[../Items/Sunblade]]',
	'[[../Items/Sunblade#Properties|the blade]]',
	'[blade](../Items/Sunblade.md)',
	'[blade](<../Items/Sunblade.md>)',
	'![[../Art/Aramil portrait.png]]',
	'![](../Art/Aramil%20portrait.png)',
];
const LEFT_ALONE = ['[[Nowhere]]', '[site](https://example.com)'];
const FENCED = '```\n[[../Items/Sunblade]]\n```';

function body(links: readonly string[]): string {
	return [
		'',
		'## Notes',
		...links.map((link) => `Carries ${link} today.`),
		...LEFT_ALONE.map((link) => `Also ${link}.`),
		FENCED,
		'',
	].join('\n');
}

let app: App;

/** The file at `path`, or a failure naming the path. */
function fileAt(path: string): TFile {
	const file = app.vault.getFileByPath(path);
	if (!(file instanceof TFile)) throw new Error(`no file at "${path}"`);
	return file;
}

async function vault(format: App['metadataCache']['linkFormat'], text: string): Promise<TFile> {
	app.metadataCache.linkFormat = format;
	for (const folder of ['Characters', 'Items', 'Art', 'Sheetsmith snapshots', 'Sheetsmith snapshots/Aramil']) {
		await app.vault.createFolder(folder);
	}
	await app.vault.create('Items/Sunblade.md', 'A blade.\n');
	await app.vault.create('Art/Aramil portrait.png', '');
	return app.vault.create(CHARACTER, text);
}

/** The file each link and embed in `text`, written at `path`, names. */
function destinations(path: string, text: string): (string | null)[] {
	const probe = `probe-${Math.random()}.md`;
	void app.vault.create(probe, text);
	const file = fileAt(probe);
	const cache = app.metadataCache.getFileCache(file);
	const entries = [...(cache?.links ?? []), ...(cache?.embeds ?? [])].sort(
		(a, b) => (a.position?.start.offset ?? 0) - (b.position?.start.offset ?? 0),
	);
	const found = entries.map(
		(entry) => app.metadataCache.getFirstLinkpathDest(getLinkpath(entry.link), path)?.path ?? null,
	);
	void app.vault.delete(file);
	return found;
}

beforeEach(() => {
	app = new App();
});

describe('a character on relative links, snapshotted into its own folder', () => {
	it('respells every resolved link so it names the same file from the snapshot', async () => {
		const text = FRONTMATTER + body(RELATIVE_LINKS);
		const character = await vault('relative', text);

		const result = await rewriteLinks(app as never, character as never, text, SNAPSHOT);

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(destinations(SNAPSHOT, result.text)).toEqual(destinations(CHARACTER, text));
		expect(destinations(CHARACTER, text)).toEqual([
			'Items/Sunblade.md',
			'Items/Sunblade.md',
			'Items/Sunblade.md',
			'Items/Sunblade.md',
			'Art/Aramil portrait.png',
			'Art/Aramil portrait.png',
			null,
		]);
	});

	it('keeps each link its kind, its bang, its subpath, its alias and its brackets', async () => {
		const text = FRONTMATTER + body(RELATIVE_LINKS);
		const character = await vault('relative', text);

		const result = await rewriteLinks(app as never, character as never, text, SNAPSHOT);

		expect(result.ok && result.text).toContain('Carries [[../../Items/Sunblade]] today.');
		expect(result.ok && result.text).toContain(
			'Carries [[../../Items/Sunblade#Properties|the blade]] today.',
		);
		expect(result.ok && result.text).toContain('Carries [blade](../../Items/Sunblade.md) today.');
		expect(result.ok && result.text).toContain('Carries [blade](<../../Items/Sunblade.md>) today.');
		expect(result.ok && result.text).toContain('Carries ![[../../Art/Aramil portrait.png]] today.');
		expect(result.ok && result.text).toContain('Carries ![](../../Art/Aramil%20portrait.png) today.');
	});

	it('changes nothing outside the spans it respelled', async () => {
		const text = FRONTMATTER + body(RELATIVE_LINKS);
		const character = await vault('relative', text);

		const result = await rewriteLinks(app as never, character as never, text, SNAPSHOT);

		if (!result.ok) throw new Error(result.error);
		const before = text.split('\n');
		const after = result.text.split('\n');
		expect(after).toHaveLength(before.length);
		const changed = before.flatMap((line, index) => (line === after[index] ? [] : [line]));
		expect(changed).toEqual(RELATIVE_LINKS.map((link) => `Carries ${link} today.`));
		// The unresolved, the external and the fenced: as written.
		for (const kept of [...LEFT_ALONE, FENCED]) expect(result.text).toContain(kept);
	});
});

describe('a character on shortest links', () => {
	it('comes out byte for byte', async () => {
		const text = FRONTMATTER + body(['[[Sunblade]]', '[[Sunblade#Properties|the blade]]', '![[Aramil portrait.png]]']);
		const character = await vault('shortest', text);

		const result = await rewriteLinks(app as never, character as never, text, SNAPSHOT);

		expect(result).toEqual({ ok: true, text });
	});
});

describe('an index behind the file', () => {
	it('waits for the index to catch up, then rewrites against it', async () => {
		const text = FRONTMATTER + body(RELATIVE_LINKS);
		const character = await vault('relative', text);
		app.metadataCache.behind.set(CHARACTER, `${FRONTMATTER}\nAn older line first.\n${body(RELATIVE_LINKS)}`);

		const pending = rewriteLinks(app as never, character as never, text, SNAPSHOT);
		app.metadataCache.behind.delete(CHARACTER);
		app.metadataCache.trigger('changed', character, text, {});
		const result = await pending;

		expect(result.ok && result.text).toContain('Carries [[../../Items/Sunblade]] today.');
	});

	it('refuses with the indexing sentence where it is still behind after the wait', async () => {
		vi.useFakeTimers();
		try {
			const text = FRONTMATTER + body(RELATIVE_LINKS);
			const character = await vault('relative', text);
			app.metadataCache.behind.set(CHARACTER, `${FRONTMATTER}\nAn older line first.\n${body(RELATIVE_LINKS)}`);

			const pending = rewriteLinks(app as never, character as never, text, SNAPSHOT);
			await vi.advanceTimersByTimeAsync(2000);

			expect(await pending).toEqual({
				ok: false,
				error: 'Aramil is still being indexed. Take the snapshot again in a moment.',
			});
		} finally {
			vi.useRealTimers();
		}
	});
});
