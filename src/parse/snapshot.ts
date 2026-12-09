/*
 * A snapshot note: a character's body as it stood, and its layout's bytes as
 * they stood, in one file (`docs/features/character-snapshots.md` § Data and
 * file model).
 *
 * ````markdown
 * ---
 * sheet-snapshot: "[[Aramil]]"
 * sheet-snapshot-label: Level 5
 * sheet-snapshot-taken: 2026-12-07T14:32
 * ---
 * <the character's body, byte for byte>
 *
 * ## Layout as it stood
 *
 * ```sheetsmith-layout
 * <the layout file's bytes, byte for byte>
 * ```
 * ````
 *
 * **What this is not: a character.** It carries no `sheet-layout`, which is the
 * one key every live-character path reads, so no rename migration, reset,
 * promoted write or party Base filtered on that key ever reaches one. The reader
 * here builds a `CharacterNote` from the body only so the sheet's own draw can
 * draw it; nothing writes that note back.
 *
 * **The tail is fixed bytes, so the split is unambiguous.** The writer always
 * puts `\n\n## Layout as it stood\n\n` between the body and the fence, whether
 * or not the body ends in a newline, and always one `\n` between the layout's
 * bytes and the closing fence, whether or not they end in one. The reader strips
 * exactly those, so a body `x` and a body `x\n` give two different files and
 * each reads back as itself, and so does a layout with or without its last
 * newline. Three backticks are always enough: no line of JSON begins with a
 * backtick, so nothing inside the layout can close the fence.
 *
 * Imports nothing from `obsidian` (Constraint 5). The vault half — which folder,
 * which links to rewrite, the write itself — is `snapshots.ts` and
 * `snapshot-links.ts`.
 */

import { CharacterNote, splitFrontmatter, splitSections } from './character';
import { yamlScalar } from './frontmatter';
import { lineText, splitLines } from './lines';

/** The key that marks a note as a snapshot, and the link back to its character. */
export const SNAPSHOT_KEY = 'sheet-snapshot';
/** The label the reader typed, kept exactly as typed. */
export const SNAPSHOT_LABEL_KEY = 'sheet-snapshot-label';
/** When it was taken: local time, `YYYY-MM-DDTHH:mm`. */
export const SNAPSHOT_TAKEN_KEY = 'sheet-snapshot-taken';

/** The info string on the frozen layout's fence. */
export const SNAPSHOT_FENCE = 'sheetsmith-layout';
/** The heading the tail opens with, which a reader without the plugin sees. */
export const SNAPSHOT_HEADING = 'Layout as it stood';

/** Every byte between the body and the fence's opening line. */
const SEPARATOR = `\n\n## ${SNAPSHOT_HEADING}\n\n`;
const FENCE_OPEN = `\`\`\`${SNAPSHOT_FENCE}\n`;
const FENCE_CLOSE = '```';

/**
 * Why the view draws no grid when the tail is missing or mangled. The way out,
 * **Open as Markdown**, is the view's to add, since it names a control and the
 * parser knows none.
 */
export const NO_FROZEN_LAYOUT = 'This snapshot holds no copy of its layout, so its sheet cannot be drawn.';

/** A snapshot file, split into the three parts the writer joined. */
export interface SnapshotParts {
	/** The frontmatter block, delimiters included; empty where there is none. */
	frontmatter: string;
	/** The character's body, everything between the frontmatter and the tail. */
	body: string;
	/** The layout file's bytes. */
	layoutText: string;
	/** What follows the closing fence: one newline, or nothing. */
	end: string;
}

export type SnapshotReadResult =
	| { ok: true; parts: SnapshotParts }
	| { ok: false; error: string };

/**
 * Split a snapshot file into frontmatter, body and layout text.
 *
 * **Refuses rather than throws**, with the sentence the view draws (`docs/
 * PATTERNS.md` §4): a file with no `sheetsmith-layout` fence, one whose fence is
 * not the last thing in it, or one whose fence is not preceded by the exact
 * heading, all read as a snapshot holding no copy of its layout — the tail was
 * deleted or mangled by hand, and the view says so above an empty grid.
 */
export function readSnapshot(text: string): SnapshotReadResult {
	const split = splitFrontmatter(text);
	const frontmatter = split?.frontmatter ?? '';
	const rest = split?.rest ?? text;
	const refused = { ok: false as const, error: NO_FROZEN_LAYOUT };

	const lines = splitLines(rest);
	let open = -1;
	for (let i = lines.length - 1; i >= 0; i--) {
		if (lines[i] === FENCE_OPEN) {
			open = i;
			break;
		}
	}
	if (open === -1) return refused;

	const last = lines.length - 1;
	const closing = lines[last] ?? '';
	if (last <= open + 1 || lineText(closing) !== FENCE_CLOSE) return refused;
	const end = closing.slice(FENCE_CLOSE.length);
	if (end !== '' && end !== '\n') return refused;
	// A line closing the fence early leaves the tail's fence not last.
	for (let i = open + 1; i < last; i++) {
		if (lineText(lines[i] ?? '') === FENCE_CLOSE) return refused;
	}

	const inner = lines.slice(open + 1, last).join('');
	if (!inner.endsWith('\n')) return refused;
	const before = lines.slice(0, open).join('');
	if (!before.endsWith(SEPARATOR)) return refused;

	return {
		ok: true,
		parts: {
			frontmatter,
			body: before.slice(0, before.length - SEPARATOR.length),
			layoutText: inner.slice(0, -1),
			end,
		},
	};
}

/**
 * Join a snapshot's parts back into its file, byte for byte what `readSnapshot`
 * split. Used once, by the writer at take time: the plugin never rewrites a
 * snapshot after it is taken.
 */
export function serialiseSnapshot(parts: SnapshotParts): string {
	return `${parts.frontmatter}${parts.body}${SEPARATOR}${FENCE_OPEN}${parts.layoutText}\n${FENCE_CLOSE}${parts.end}`;
}

/** What a new snapshot's frontmatter says. */
export interface SnapshotFields {
	/** The link text to the character, as the vault spells it from the snapshot. */
	character: string;
	label: string;
	/** `YYYY-MM-DDTHH:mm`, local time. */
	taken: string;
}

/**
 * A string as the YAML scalar that reads back as that exact text: plain where
 * `isPlainScalar` allows, double-quoted with YAML's escapes otherwise, by the
 * one writer every frontmatter value the plugin writes goes through
 * (`frontmatter.ts`). A link is always quoted, since `[` cannot start a plain
 * scalar.
 */
function scalar(value: string): string {
	return yamlScalar(value) ?? '""';
}

/**
 * A snapshot's frontmatter, written fresh. **Exactly three keys**, and none of
 * the character's own: no `sheet-layout`, no promoted key, no `tags` or
 * `aliases` (a copied alias would make the snapshot answer to the character's
 * name).
 */
export function snapshotFrontmatter(fields: SnapshotFields): string {
	return [
		'---',
		`${SNAPSHOT_KEY}: ${scalar(`[[${fields.character}]]`)}`,
		`${SNAPSHOT_LABEL_KEY}: ${scalar(fields.label)}`,
		`${SNAPSHOT_TAKEN_KEY}: ${fields.taken}`,
		'---',
		'',
	].join('\n');
}

/** A YAML scalar as written here, read back: double- or single-quoted, or plain. */
function unquote(raw: string): string {
	const value = raw.trim();
	if (value.length > 1 && value.startsWith('"') && value.endsWith('"')) {
		return value
			.slice(1, -1)
			.replace(/\\(["\\nrt])/g, (_whole, code: string) =>
				code === 'n' ? '\n' : code === 'r' ? '\r' : code === 't' ? '\t' : code,
			);
	}
	if (value.length > 1 && value.startsWith("'") && value.endsWith("'")) {
		return value.slice(1, -1).replace(/''/g, "'");
	}
	return value;
}

/**
 * What a snapshot's own frontmatter says, read from its text rather than from
 * the app's cache, so the banner never waits on an index. Any of the three may
 * be absent from a hand-edited note, and the banner draws what it has.
 */
export function readSnapshotFields(frontmatter: string): Partial<SnapshotFields> {
	const found: Partial<SnapshotFields> = {};
	for (const line of splitLines(frontmatter)) {
		const match = /^([^:]+):(.*)$/.exec(lineText(line));
		if (!match) continue;
		const key = (match[1] ?? '').trim();
		const value = unquote(match[2] ?? '');
		if (key === SNAPSHOT_KEY) {
			const link = /^\[\[([^\]]*)\]\]$/.exec(value);
			if (link) found.character = link[1] ?? '';
		} else if (key === SNAPSHOT_LABEL_KEY && value !== '') {
			found.label = value;
		} else if (key === SNAPSHOT_TAKEN_KEY && value !== '') {
			found.taken = value;
		}
	}
	return found;
}

/**
 * A snapshot's body as the `CharacterNote` the sheet's draw takes. The layout
 * name is the frozen copy's, which the view parses itself; nothing here names a
 * layout file, and nothing writes this note back.
 */
export function snapshotNote(parts: SnapshotParts, layoutName: string): CharacterNote {
	const { preamble, sections } = splitSections(parts.body);
	return { layoutName, frontmatter: parts.frontmatter, preamble, sections };
}

/** Two digits. */
const pad = (n: number): string => String(n).padStart(2, '0');

/**
 * How `sheet-snapshot-taken` is spelled, as a moment format: local minutes,
 * which sort as text. The one statement of it; `takenStamp` writes it without
 * moment, which this module cannot import, and `snapshot-time.ts` reads it
 * back through this constant. `snapshot-time.test.ts` holds the two to each
 * other.
 */
export const TAKEN_FORMAT = 'YYYY-MM-DDTHH:mm';

/** The local time `date` stands for, as `sheet-snapshot-taken` holds it (`TAKEN_FORMAT`). */
export function takenStamp(date: Date): string {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
