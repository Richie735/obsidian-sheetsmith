/*
 * Rewriting a character's links so they resolve from its snapshot
 * (`docs/features/character-snapshots.md` § Link rewriting).
 *
 * The body moves from the character's folder to `Sheetsmith snapshots/<name>/`,
 * so a link spelled relative to the character's folder — `[[../Items/Sunblade]]`
 * in a vault on **Relative path to file** — would resolve from the wrong place.
 * Every link and embed is checked and the ones that would break are respelled;
 * **nothing else in the text moves**. In a vault on shortest or absolute paths
 * no link needs it, and the body comes out byte for byte.
 *
 * **Links are found by Obsidian's index, not by a parser of the plugin's own**:
 * `metadataCache`'s `links` and `embeds`, each with its offsets. That is the
 * answer backlinks, the graph and rename updating already act on, so a
 * snapshot's links come out meaning what Obsidian thought they meant, and a
 * link inside a fence, which the index does not report, is left alone by
 * construction. **The index describes the file on disk**, which is why the take
 * reads disk, and why each entry is checked against the text before it is used.
 *
 * **Not `fileManager.generateMarkdownLink`**, though it honours the link
 * format: it also honours **Use [[Wikilinks]]**, so it would turn a wikilink
 * into a markdown link where nothing needed it. Only the path changes here; the
 * kind, the `!`, the subpath, the alias and the angle brackets are kept.
 *
 * The splice is `parse/text-splice.ts`'s, pure; this half reads the cache.
 */

import { App, TFile } from 'obsidian';
import { spliceText, TextEdit } from './parse/text-splice';
import { linkDestination } from './view/link-resolution';

/** How long the take waits for the index to catch up with the file, at most. */
const INDEX_WAIT = 2000;

/** One link or embed as the index reports it, the members read here. */
interface IndexedLink {
	link: string;
	original: string;
	position: { start: { offset: number }; end: { offset: number } };
}

export type RewriteResult = { ok: true; text: string } | { ok: false; error: string };

/** Every link and embed the index holds for `file`, or null where it holds no entry. */
function indexedLinks(app: App, file: TFile): IndexedLink[] | null {
	const cache = app.metadataCache.getFileCache(file);
	if (!cache) return null;
	return [...(cache.links ?? []), ...(cache.embeds ?? [])];
}

/** Whether every entry's offsets still hold the text it says it read. */
function current(text: string, links: readonly IndexedLink[]): boolean {
	return links.every(
		(entry) => text.slice(entry.position.start.offset, entry.position.end.offset) === entry.original,
	);
}

/** Resolve after the index reports `file` changed, or after `INDEX_WAIT`, whichever is first. */
function indexed(app: App, file: TFile): Promise<void> {
	return new Promise((resolve) => {
		const timer = window.setTimeout(done, INDEX_WAIT);
		const ref = app.metadataCache.on('changed', (changed) => {
			if (changed === file) done();
		});
		function done(): void {
			window.clearTimeout(timer);
			app.metadataCache.offref(ref);
			resolve();
		}
	});
}

/**
 * `original` with its path half replaced by `path`, in its own kind: a
 * wikilink stays a wikilink with its `!`, subpath and alias, and a markdown
 * link keeps its text, its subpath and its angle brackets, its path
 * URL-encoded as Obsidian writes one where it had no brackets. Null where the
 * text is neither shape, which leaves it as written.
 */
function respelled(original: string, path: string): string | null {
	const wiki = /^(!?)\[\[([^\]|#]*)((?:#[^\]|]*)?)((?:\|[^\]]*)?)\]\]$/.exec(original);
	if (wiki) return `${wiki[1] ?? ''}[[${path}${wiki[3] ?? ''}${wiki[4] ?? ''}]]`;
	const bracketed = /^(!?\[[^\]]*\]\()<([^>#]*)((?:#[^>]*)?)>(.*\))$/.exec(original);
	if (bracketed) return `${bracketed[1] ?? ''}<${path}${bracketed[3] ?? ''}>${bracketed[4] ?? ''}`;
	const markdown = /^(!?\[[^\]]*\]\()([^)#\s]*)((?:#[^)\s]*)?)(.*\))$/.exec(original);
	if (markdown) {
		return `${markdown[1] ?? ''}${path.replace(/ /g, '%20')}${markdown[3] ?? ''}${markdown[4] ?? ''}`;
	}
	return null;
}

/**
 * `text`, the character's file as read from disk, with every link and embed
 * that would resolve differently from `snapshotPath` respelled so it resolves
 * to the same file it did from the character.
 *
 * Refuses, writing nothing, where the index is still behind the file two
 * seconds after the take: the offsets would splice into the wrong text.
 */
export async function rewriteLinks(
	app: App,
	character: TFile,
	text: string,
	snapshotPath: string,
): Promise<RewriteResult> {
	let links = indexedLinks(app, character);
	if (links === null || !current(text, links)) {
		await indexed(app, character);
		links = indexedLinks(app, character);
	}
	if (links === null || !current(text, links)) {
		return {
			ok: false,
			error: `${character.basename} is still being indexed. Take the snapshot again in a moment.`,
		};
	}

	const edits: TextEdit[] = [];
	for (const entry of links) {
		const target = linkDestination(app, entry.link, character.path);
		// Unresolved: it names nothing from anywhere, and respelling it would
		// guess at a note that does not exist.
		if (target === null) continue;
		if (linkDestination(app, entry.link, snapshotPath) === target) continue;
		const wiki = entry.original.replace(/^!/, '').startsWith('[[');
		const path = app.metadataCache.fileToLinktext(target, snapshotPath, wiki);
		const replacement = respelled(entry.original, path);
		if (replacement === null) continue;
		edits.push({
			start: entry.position.start.offset,
			end: entry.position.end.offset,
			replacement,
		});
	}
	return { ok: true, text: spliceText(text, edits) };
}
