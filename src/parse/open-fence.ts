/*
 * Whether a code block, or display math, is open at a place in a piece of markdown, as a renderer
 * reads it, for prose about to go into a note above everything already there
 * (`docs/features/compendium.md`, **The body template**).
 *
 * **Not `code-fence.ts`, which keeps a narrower rule on purpose.** That one
 * decides what in a note is a heading or an entry, and sees a fence at column 0
 * alone; widening it would read notes that exist another way. This one decides
 * whether a line is added, so a fence it misses or imagines leaves the rest of
 * the note drawn as code: an indented fence, a line that starts with inline code
 * in three backticks, and a fence inside a list item all have to be told apart.
 *
 * **Only a block outside every list and quote counts as open.** One inside
 * either ends where the list or the quote does, so it reaches nothing after it.
 * Raw HTML is not told apart, so a fence written straight under a tag counts.
 *
 * **Display math is told apart too**, since a fence in it is no fence. Whether it
 * ever closes is not asked here: `safe-math.ts` shows as text any that does not.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

/** What a line's meaning depends on, from the lines above it. */
export interface FenceState {
	/** The run that opened the block still open here, outside every list and quote, or null. */
	open: string | null;
	/** Whether display math is open here, outside every list and quote. */
	math: boolean;
	/** Whether the line above is a paragraph's, which the next may carry on. */
	prose: boolean;
	/** The list item or quote the line above is inside, or null. */
	within: Container | null;
}

interface Container {
	/** How far a line is indented to belong to it. A quote's lines never do by indent. */
	from: number;
	/** Whether a blank line ends it: a quote, and an item with nothing on its first line. */
	brief: boolean;
	/** The same state, for what it holds. */
	state: FenceState;
}

/** A line with its indent counted in columns, and the column its text starts at. */
interface Line {
	indent: number;
	text: string;
	/** Its text with any blank space after it, which is what tells whether it ends math. */
	untrimmed: string;
	column: number;
}

export const OUTSIDE: FenceState = { open: null, math: false, prose: false, within: null };
const PROSE: FenceState = { ...OUTSIDE, prose: true };

/** An opening: backticks with none after them, or tildes with anything after them. */
const OPENING = /^(`{3,})[^`]*$|^(~{3,})/;
const RULE = /^([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const HEADING = /^#{1,6}(?=[ \t]|$)/;
/** Under a paragraph this makes it a heading, a lone `-` included. */
const UNDERLINE = /^(?:=+|-+)$/;
const MARKER = /^(?:[-+*]|\d{1,9}[.)])(?=[ \t]|$)/;

/** The end of display math: no other `$` on the line, and nothing but plain spaces after. */
export const ENDS_MATH = /^[^$]*\$\$ *$/;

/**
 * Whether a line's text starts display math: `$$`, unless another ends it after some
 * text with no `$` in it, which is math in the line. One with a backslash in front is no other.
 */
function startsMath(text: string): boolean {
	return text.startsWith('$$') && !/^\$\$(?=\s*[^\s$])(?:[^$\\]|\\[^$])*\$\$(?!\$)/.test(text);
}

/** Text from `start` on, its leading tabs as columns, so an indent can be counted. */
function lineFrom(raw: string, start = 0): Line {
	let column = start;
	let at = 0;
	for (; raw[at] === ' ' || raw[at] === '\t'; at++) {
		column += raw[at] === '\t' ? 4 - (column % 4) : 1;
	}
	const rest = raw.slice(at);
	// A line of any other space is a paragraph, and no blank line.
	return { indent: column - start, text: rest.trimEnd() || rest, untrimmed: rest, column };
}

/**
 * How many lists and quotes deep a line is read. A line may hold a million `>`,
 * and what is past any depth a renderer draws is read as text.
 */
const DEEPEST = 100;

/** Whether a line starts a block of its own, so it cannot carry a paragraph on. */
function startsBlock({ indent, text }: Line): boolean {
	return indent < 4 && (text.startsWith('>') || startsMath(text) || [OPENING, RULE, HEADING, MARKER].some((one) => one.test(text)));
}

/** Whether a paragraph is under way here, at any depth. */
function inProse({ prose, within }: FenceState): boolean {
	return prose || (within !== null && inProse(within.state));
}

function after(state: FenceState, line: Line, depth = 0): FenceState {
	if (depth > DEEPEST) return line.text === '' ? OUTSIDE : PROSE;
	const { open, math, prose, within } = state;
	const { indent, text, untrimmed, column } = line;
	if (open !== null) {
		const closes = indent < 4 && text.length >= open.length && [...text].every((char) => char === open[0]);
		return closes ? OUTSIDE : state;
	}
	if (math) return ENDS_MATH.test(untrimmed) ? OUTSIDE : state;
	if (within !== null) {
		const { from, brief } = within;
		if (text === '' ? !brief : indent >= from) {
			const held = after(within.state, { ...line, indent: Math.max(indent - from, 0) }, depth + 1);
			return { ...OUTSIDE, within: { from, brief: false, state: held } };
		}
		// A paragraph runs on under its item or quote without being indented to it.
		if (text !== '' && inProse(within.state) && !startsBlock(line)) return state;
	}
	if (text === '') return OUTSIDE;
	// Four columns in is an indented code block, or more of the paragraph above.
	if (indent >= 4) return prose ? PROSE : OUTSIDE;
	const run = OPENING.exec(text);
	if (run !== null) return { ...OUTSIDE, open: run[1] ?? run[2] ?? null };
	if (startsMath(text)) return { ...OUTSIDE, math: true };
	if ((prose && UNDERLINE.test(text)) || RULE.test(text) || HEADING.test(text)) return OUTSIDE;
	if (text.startsWith('>')) {
		const quoted = lineFrom(text.slice(1), column + 1);
		const before = within?.from === Infinity ? within.state : OUTSIDE;
		const held = after(before, { ...quoted, indent: Math.max(quoted.indent - 1, 0) }, depth + 1);
		return { ...OUTSIDE, within: { from: Infinity, brief: true, state: held } };
	}
	const marker = MARKER.exec(text)?.[0];
	if (marker === undefined) return PROSE;
	const first = lineFrom(text.slice(marker.length), column + marker.length);
	const empty = first.text === '';
	// Under a paragraph, only an item with text starts a list, and a numbered one from 1.
	if (prose && (empty || (/^\d/.test(marker) && Number.parseInt(marker, 10) !== 1))) return PROSE;
	// Past four columns the rest is code inside the item, which starts one in.
	const gap = empty || first.indent > 4 ? 1 : first.indent;
	const held = after(OUTSIDE, { ...first, indent: empty ? 0 : first.indent - gap }, depth + 1);
	return { ...OUTSIDE, within: { from: indent + marker.length + gap, brief: empty, state: held } };
}

/** The state after `line`, given the one before it. */
export function afterLine(state: FenceState, line: string): FenceState {
	return after(state, lineFrom(line));
}

/** The state of what is innermost here: the block, the quote or the item a line is in. */
export function innermost(state: FenceState): FenceState {
	return state.within === null ? state : innermost(state.within.state);
}

/** Whether `line` opens a block, inside a list or a quote too, given the state before it. */
export function opensBlock(state: FenceState, line: string): boolean {
	const now = innermost(afterLine(state, line));
	// A block that was open already is the very state it was.
	return now.open !== null && now !== innermost(state);
}

/** Whether a line is in a paragraph once it is read, at any depth. */
export function endsInProse(state: FenceState, line: string): boolean {
	return inProse(afterLine(state, line));
}

/** The run that would close the block still open where `text` ends, or null. */
export function openFenceAtEnd(text: string): string | null {
	return text.split(/\r?\n/).reduce(afterLine, OUTSIDE).open;
}
