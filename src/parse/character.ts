/*
 * Character note parsing and serialisation.
 *
 * The note is split into raw pieces — frontmatter, preamble, one piece per
 * `##` section — and serialisation concatenates those pieces back, so a note
 * that nothing touched round-trips byte for byte. Section bodies stay
 * opaque here; interpreting one is the owning component's business.
 */

import { LAYOUT_KEY } from '../types';
import { isPlainScalar } from './frontmatter';
import {
	isFrontmatterDelimiter,
	lineText,
	renameHeadingLine,
	splitLines,
} from './lines';

export class CharacterParseError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'CharacterParseError';
	}
}

export interface CharacterSection {
	/** Heading text with surrounding whitespace trimmed. Keys the component's label. */
	label: string;
	/** The heading line exactly as written, including its line ending. */
	headingLine: string;
	/** Everything after the heading line, up to the next section or EOF. */
	body: string;
}

export interface CharacterNote {
	/** Layout named by the sheet-layout frontmatter key. */
	layoutName: string;
	/** Raw frontmatter block, including both delimiter lines. */
	frontmatter: string;
	/** Raw content between frontmatter and the first section heading. */
	preamble: string;
	sections: CharacterSection[];
}

/*
 * The `sheet-layout` line, read and written by the two functions at the bottom
 * of this file.
 *
 * Built from `LAYOUT_KEY` rather than spelling the key again: the writer below
 * has to emit exactly what this reads, and two literals three hundred lines
 * apart is the drift §1 of `docs/PATTERNS.md` extracts a name for. The key holds
 * no regex metacharacter — a `-` is literal outside a character class — so no
 * escaping is needed and none is hidden here.
 */
const LAYOUT_KEY_LINE = new RegExp(
	`^${LAYOUT_KEY}[ \\t]*:[ \\t]*(.*?)[ \\t]*$`,
	'm',
);
const HEADING = /^##[ \t]+\S/;

/**
 * What a note with no layout line is refused with, read and written.
 *
 * One sentence rather than two copies of it, on `nameAlreadyDeclared`'s
 * precedent and `docs/PATTERNS.md` §1's one-step tier: a *sentence* is a
 * policy, so it takes a name on its second site rather than its third. The two
 * sites are a hundred lines apart and reach the reader by different routes —
 * one is a note being opened, the other a note being repointed — and a design
 * pass softening one of them would leave the other saying something else.
 */
const NO_LAYOUT_KEY = 'Note has no sheet-layout property in its frontmatter.';

/**
 * The first line of `body` that would start a new section, or null where none
 * would.
 *
 * Exported because a component storing free markdown has to be able to *ask*.
 * `## ` at the start of a line is the note's own delimiter and the only reserved
 * syntax such a body has, so a Rich text block that saved one would split the
 * note underneath itself — and the answer has to be this module's, on PATTERNS
 * §1's policy tier: one module knows what starts a section, exactly as
 * `wikilink.ts` is the only module that knows what an embed is. A second copy of
 * `HEADING` in a component is a copy that drifts silently, and what it would
 * drift about is whether somebody's backstory survives.
 *
 * **Scanned line by line with no fence awareness, because `parseCharacter` has
 * none either.** A `## ` inside a fenced block in a prose body splits the note
 * just the same, so a caller asking this question gets the parser's real answer
 * rather than a politer one.
 */
export function startsSection(body: string): string | null {
	for (const line of splitLines(body)) {
		const text = lineText(line);
		if (HEADING.test(text)) return text;
	}
	return null;
}

/**
 * A note's frontmatter block, delimiters included, and everything after it.
 * Null where the note opens with no block or never closes one.
 *
 * Exported for the snapshot take (`snapshots.ts`), which copies a character's
 * body after its frontmatter and has to agree with this parser byte for byte
 * about where that body starts.
 */
export function splitFrontmatter(
	source: string,
): { frontmatter: string; rest: string } | null {
	const lines = splitLines(source);
	const first = lines[0];
	if (first === undefined || !isFrontmatterDelimiter(first)) return null;
	for (let i = 1; i < lines.length; i++) {
		const line = lines[i] as string;
		if (isFrontmatterDelimiter(line)) {
			const end = i + 1;
			return {
				frontmatter: lines.slice(0, end).join(''),
				rest: lines.slice(end).join(''),
			};
		}
	}
	return null;
}

function extractLayoutName(frontmatter: string): string {
	const match = LAYOUT_KEY_LINE.exec(frontmatter);
	if (!match) {
		throw new CharacterParseError(NO_LAYOUT_KEY);
	}
	let value = (match[1] ?? '').trim();
	if (
		(value.startsWith('"') && value.endsWith('"') && value.length > 1) ||
		(value.startsWith("'") && value.endsWith("'") && value.length > 1)
	) {
		value = value.slice(1, -1);
	}
	if (value === '') {
		throw new CharacterParseError('The sheet-layout property names no layout.');
	}
	return value;
}

/**
 * The `sheet-layout` line's text, with no line ending.
 *
 * **Whether the value may go unquoted is `parse/frontmatter.ts`'s question**,
 * and this was the second reader of it: the predicate lived here while this key
 * was the only one the plugin wrote, and a promoted property (SPEC §9) needs
 * exactly the same rule for exactly the same reason — a value the plugin's own
 * reader and Obsidian's YAML disagree about. Moving it there also closed the gap
 * `docs/BACKLOG.md` § Patterns recorded against the version that lived here: it
 * wrote `12`, `No` and `null` unquoted, and real YAML gives those back as a
 * number, a boolean and nothing at all.
 *
 * Double quotes need no escaping here, and that is not luck: `"` and `\` are
 * both in Obsidian's forbidden set for file names, and a layout's name *is* its
 * filename's basename — `createLayout` writes `<name>.sheetsmith` — so no name that
 * can exist in the layout folder holds either character. Recorded because the
 * next reader will otherwise reach for `yamlScalar`, which does escape, and
 * escaping would *break* the round trip: `extractLayoutName` strips quotes and
 * does not unescape.
 */
function layoutKeyLine(name: string): string {
	return `${LAYOUT_KEY}: ${isPlainScalar(name) ? name : `"${name}"`}`;
}

/**
 * The whole content of a new character note: frontmatter naming the layout, and
 * nothing else.
 *
 * No sections and no trailing blank line, which is the smallest file that is a
 * valid character note (`docs/features/layout-picker.md`). SPEC §10 is what
 * makes it enough — a component whose section is absent reads an empty body and
 * draws a fully editable card, and the first edit writes the section — so
 * pre-writing one heading per component would buy nothing at render time and
 * would manufacture the stale sections §10 promises never to delete, the moment
 * the layout's author renames a label.
 */
export function newCharacterNote(layoutName: string): string {
	return `---\n${layoutKeyLine(layoutName)}\n---\n`;
}

/**
 * The same note, pointed at a different layout.
 *
 * One line of the frontmatter changes and every other byte of the file — the
 * other properties, their comments and their spelling, the preamble, every
 * section — is carried through untouched. That is why this exists rather than
 * `app.fileManager.processFrontMatter`, which re-emits the whole block through
 * Obsidian's YAML serialiser: repointing one key is not licence to reformat the
 * properties around it (Constraint 3's own reason, one key over).
 *
 * The line's own ending is kept, so a note written with CRLF stays CRLF.
 *
 * Throws where the note carries no such line. Unreachable through
 * `parseCharacter`, which refuses a note without the key before it can return
 * one — but a `CharacterNote` is a plain object a caller can also build, and
 * rewriting nothing while reporting a new `layoutName` would hand that caller a
 * note whose two halves disagree.
 */
export function withLayoutName(
	note: CharacterNote,
	layoutName: string,
): CharacterNote {
	let replaced = false;
	const frontmatter = splitLines(note.frontmatter)
		.map((line) => {
			const text = lineText(line);
			if (replaced || !LAYOUT_KEY_LINE.test(text)) return line;
			replaced = true;
			return layoutKeyLine(layoutName) + line.slice(text.length);
		})
		.join('');
	if (!replaced) {
		throw new CharacterParseError(NO_LAYOUT_KEY);
	}
	return { ...note, frontmatter, layoutName };
}

/**
 * A note body's preamble and its `##` sections, split on the one heading rule
 * the whole plugin reads.
 *
 * Out of `parseCharacter` so the snapshot reader builds a `CharacterNote` from a
 * body that has no `sheet-layout` without a second copy of the rule
 * (`docs/PATTERNS.md` §1; `docs/features/character-snapshots.md`). Concatenating
 * the preamble and every section's heading and body gives `rest` back byte for
 * byte.
 */
export function splitSections(rest: string): {
	preamble: string;
	sections: CharacterSection[];
} {
	const sections: CharacterSection[] = [];
	let preamble = '';
	let current: CharacterSection | null = null;

	for (const line of splitLines(rest)) {
		const text = lineText(line);
		if (HEADING.test(text)) {
			if (current) sections.push(current);
			current = {
				label: text.slice(2).trim(),
				headingLine: line,
				body: '',
			};
		} else if (current) {
			current.body += line;
		} else {
			preamble += line;
		}
	}
	if (current) sections.push(current);
	return { preamble, sections };
}

export function parseCharacter(source: string): CharacterNote {
	const split = splitFrontmatter(source);
	if (!split) {
		throw new CharacterParseError(
			'Note has no frontmatter, so it cannot name a sheet layout.',
		);
	}
	const layoutName = extractLayoutName(split.frontmatter);

	const { preamble, sections } = splitSections(split.rest);

	return {
		layoutName,
		frontmatter: split.frontmatter,
		preamble,
		sections,
	};
}

export function serialiseCharacter(note: CharacterNote): string {
	let out = note.frontmatter + note.preamble;
	for (const section of note.sections) {
		out += section.headingLine + section.body;
	}
	return out;
}

/** The first section whose label matches, or undefined. */
export function getSection(
	note: CharacterNote,
	label: string,
): CharacterSection | undefined {
	return note.sections.find((section) => section.label === label);
}

/**
 * Return a note with the labelled section's body replaced, appending a new
 * section at the end when none matches. Existing sections keep their heading
 * line untouched; nothing is ever removed.
 */
export function setSectionBody(
	note: CharacterNote,
	label: string,
	body: string,
): CharacterNote {
	const index = note.sections.findIndex((section) => section.label === label);
	if (index >= 0) {
		const sections = note.sections.slice();
		const existing = sections[index] as CharacterSection;
		let headingLine = existing.headingLine;
		if (body !== '' && !headingLine.endsWith('\n')) {
			headingLine += '\n';
		}
		sections[index] = { ...existing, headingLine, body };
		return { ...note, sections };
	}

	// Appending: pad the previous content to end in a blank line, so the new
	// heading sits the way the rest of the file formats its sections.
	const pad = (text: string): string => {
		if (text.endsWith('\n\n')) return text;
		return text.endsWith('\n') ? text + '\n' : text + '\n\n';
	};
	const sections = note.sections.slice();
	const last = sections[sections.length - 1];
	let preamble = note.preamble;
	if (last) {
		if (last.body === '') {
			sections[sections.length - 1] = {
				...last,
				headingLine: pad(last.headingLine),
			};
		} else {
			sections[sections.length - 1] = { ...last, body: pad(last.body) };
		}
	} else if (preamble === '') {
		preamble = '\n';
	} else {
		preamble = pad(preamble);
	}
	sections.push({ label, headingLine: `## ${label}\n`, body });
	return { ...note, preamble, sections };
}

/**
 * The three things a rename of one section's label can do
 * (`docs/features/component-rename-migration.md`), on `renameFencedEntry`'s
 * own shape one file down.
 *
 * `'absent'` where the note holds no section under `from` — nothing here for
 * the caller to touch. `'collision'` where a section under `to` already
 * exists: refused rather than merged, since two components' data would land
 * under one heading with no way to tell them apart again. `'renamed'` is the
 * note with that section's heading rewritten and every other section, the
 * preamble and the frontmatter untouched; renaming a label to itself is
 * `'renamed'` with the note byte-identical, never a collision against itself.
 */
export type SectionRenameResult =
	| { kind: 'renamed'; note: CharacterNote }
	| { kind: 'absent' }
	| { kind: 'collision' };

/**
 * Rename a section's heading, keeping the heading line's own prefix and line
 * ending — `renameRecord`'s own trick (`parse/records.ts`), one level up.
 * Nothing but that one heading line changes: every other section, the
 * preamble and the frontmatter are the same object they were.
 */
export function renameSectionLabel(
	note: CharacterNote,
	from: string,
	to: string,
): SectionRenameResult {
	const index = note.sections.findIndex((section) => section.label === from);
	if (index === -1) return { kind: 'absent' };
	if (from !== to && note.sections.some((section) => section.label === to)) {
		return { kind: 'collision' };
	}
	const existing = note.sections[index] as CharacterSection;
	const sections = note.sections.slice();
	sections[index] = {
		...existing,
		label: to,
		headingLine: renameHeadingLine(existing.headingLine, 2, to),
	};
	return { kind: 'renamed', note: { ...note, sections } };
}

/** One section's new body, as a function of the body it has now. */
export interface SectionWrite {
	label: string;
	/** Given the section's current body, or null where the section is missing. */
	write: (body: string | null) => string;
}

export interface SectionWriteResult {
	/** The note after every write that succeeded. */
	text: string;
	/** Sections whose write threw, in the order they were attempted. */
	failed: readonly { label: string; error: string }[];
}

/**
 * Apply a batch of section writes in one parse-and-serialise pass.
 *
 * A single edit is a batch of one, and the common path is unchanged by going
 * through here. The batch exists for the caller that changes several sections
 * at once — a reset trigger (SPEC §6) — where doing it one section at a time
 * would parse and serialise the whole note once per component, and leave the
 * user with a half-applied rest if anything failed partway.
 *
 * One pass is also what makes the undo atomic: the text before is one string
 * and the text after is another, so restoring is a swap rather than a
 * sequence of inverse edits that could themselves fail.
 *
 * A write that throws is skipped and named, and the rest still apply. That is
 * §6's rule for a trigger — apply what you can, report what you could not —
 * and §10's for a malformed section, which reports on that component while
 * the rest of the sheet keeps working. A source that will not parse at all is
 * a different matter and throws, because there is no text to return.
 */
export function applySectionWrites(
	source: string,
	writes: readonly SectionWrite[],
): SectionWriteResult {
	let note = parseCharacter(source);
	const failed: { label: string; error: string }[] = [];

	for (const { label, write } of writes) {
		try {
			const section = getSection(note, label);
			const body = write(section ? section.body : null);
			/*
			 * **A section is created by content, never by an empty write.**
			 *
			 * `setSectionBody` appends a heading for a label the note does not
			 * hold, which is right for a value being stored for the first time
			 * and wrong for a write that produced nothing: the note gains a
			 * `## Conditions` with nothing under it, the view sees the text
			 * change and saves, a rest that touched no cell offers an undo, and
			 * the heading is sticky under §10 the moment the layout renames the
			 * component. A component reaching this is one the sheet asked to
			 * write with nothing to say — a reset that found no row to act on —
			 * and the honest answer to that is the note it was handed.
			 *
			 * Only the missing case is skipped. A section that exists and is
			 * emptied is a value the reader cleared, which has to be written.
			 */
			if (section === undefined && body === '') continue;
			note = setSectionBody(note, label, body);
		} catch (error) {
			failed.push({
				label,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	return { text: serialiseCharacter(note), failed };
}
