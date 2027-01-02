/*
 * What a modifier cell's bytes mean (SPEC §4.2).
 *
 * One job: the format of one cell. The separator that divides it into parts, the
 * split, the join, the test that tells a definition's name from an effect typed
 * on the row, one part's parse and one part's spelling. Nothing here looks a
 * definition up, evaluates anything, or knows what a bonus type means — that is
 * `formula/`'s, and this is what it calls once per part.
 *
 * **The three facts in this file are one fact.** The character that separates two
 * parts, the shape that marks a part as typed, and the two things a definition's
 * name may therefore not be are the *same* three facts read from either end, and
 * two declarations of them could drift apart — which is the one way this feature
 * could silently produce a cell nobody can spell. So
 * `parse/modifier-definitions.ts` imports its two name tests from here rather
 * than spelling either, and Table imports the split, the join and the spelling
 * because it writes a cell.
 *
 * **The discriminator is the assignment, and it is structural rather than a
 * sigil.** A leading `=` or `>` would be one character at a fixed position and
 * would then sit in front of an assignment that already says the same thing, so
 * `= armour_class += 2` carries two operators for one fact. Worse, a sigil is
 * *this plugin's* syntax in a file the user owns, where an assignment is the
 * arithmetic the sheet is already made of. And "a name is a definition, anything
 * with an operator is a formula" loses on the evidence a comma lost on as a
 * separator: *+1 Longsword*, *Ring of Protection +2* and *Bracers of Armor,
 * Greater* are canonical item names, and half of them carry a `+`. Tightened
 * enough to survive those names, the discriminator *is* one published-name token
 * then `+=`, `>=` or `=`.
 *
 * **There is no such thing as a malformed cell.** Every part is exactly one of
 * the two, so nothing here fails and nothing is ever corrected: a part naming
 * something the layout does not declare is a stray, rendered and carried (§4.2).
 *
 * Pure, so Constraint 5 holds. It imports the operator and the typed effect from
 * `../types`, and the separator, the split and the join from `./list-value`
 * (below, `MODIFIER_SEPARATOR`, `storedParts` and `spellParts`) — nothing else.
 */

import {
	contestsByValue,
	ModifierOperator,
	ModifierPhase,
	TypedEffect,
} from '../types';
import { joinParts, LIST_SEPARATOR, listParts } from './list-value';

/**
 * What separates two parts in one modifier cell (SPEC §4.2).
 *
 * **A re-export, not a second declaration.** `parse/list-value.ts` holds the
 * character and the reason it is a semicolon rather than the comma, the plus or
 * the pipe a reader would guess — a Passport list field (`docs/features/
 * passport-field-lists.md`) shares exactly this one fact and nothing else this
 * file owns, so `docs/PATTERNS.md` §1's one-step tier put the bound in a module
 * of its own rather than have this file's own importers and test suite reach
 * into a second domain for it.
 *
 * **It is not in the expression grammar at all**, so reserving it costs nothing:
 * the tokenizer has no statement separator and no string literal to hide one in,
 * so there is no legal expression a `;` can appear inside.
 */
export const MODIFIER_SEPARATOR = LIST_SEPARATOR;

/** How a cell spells "adds to", which is the operator a part defaults to. */
export const ADDS_TO = '+=';

/** How a cell spells "sets". */
export const SETS = '=';

/**
 * How a cell spells "at least" (`docs/features/character-forms.md`).
 *
 * Matched before a bare `=` and only at the start of the part, so a condition's
 * own comparison — `skills.stealth >= 4 when abilities.DEX >= 14` — is still a
 * comparison. The cost is recorded rather than handled: a part reading
 * `x >= 3` today, which was a stray name, is now a typed at least, and a
 * definition named in that shape can no longer be reached from a cell.
 */
export const AT_LEAST = '>=';

/**
 * The keyword a typed part's column clause starts with: ` in Training` after the
 * amount names the level or flag on the target's row that the part sets
 * (`docs/features/non-number-modifiers.md`).
 */
export const COLUMN_KEYWORD = 'in';

/**
 * The keyword an option literal starts with, in the amount's place: `size =
 * option: Large` (`docs/features/text-value-modifiers.md`).
 *
 * **The colon is what makes it safe**, on `NOTE_CLAUSE`'s argument: `:` is not a
 * character of the expression grammar, so no amount that parses can start with
 * this, and a cell holding it today is already an unreadable amount whose bytes
 * are kept and whose reading changes. The bare word `option` is a legal name,
 * which is why the colon is part of the keyword.
 */
export const OPTION_KEYWORD = 'option:';

/**
 * Why an option value a cell could not spell is refused, or null where it
 * could. `unspellableColumn`'s rule for a literal in the amount's place: a value
 * holding the separator, a line break or a clause word would be read back as
 * something else. A definition can still name it, because JSON has no clause
 * grammar.
 */
export function unspellableOption(value: string): string | null {
	const clashes =
		holdsSeparator(value) ||
		/[\r\n]/.test(value) ||
		[' when ', ' as ', ' to ', ' in ', NOTE_CLAUSE, WHERE_CLAUSE].some((word) => value.includes(word));
	return clashes
		? `"${value}" cannot be chosen from a row's own modifier, because a cell spells that word as a clause. Name the change in a modifier definition instead.`
		: null;
}

/**
 * Whether a change chooses a dropdown's option rather than moving a number:
 * it carries `option`, blank included (`docs/features/text-value-modifiers.md`).
 * One predicate for every reader of a change, on `isNoteOnly`'s argument.
 */
export function isOptionChange(change: { option?: string | null }): boolean {
	return typeof change.option === 'string';
}

/**
 * Why a column a cell could not spell is refused, or null where it could.
 *
 * A cell spells the column as a clause, so a key holding the separator or one of
 * the other clause words would be read back as something else. A definition can
 * still name such a column, because JSON has no clause grammar — which is the
 * fix the sentence names.
 */
export function unspellableColumn(key: string): string | null {
	// ` in ` as well as the four the other clauses use: the column clause is
	// found from the right, so a key holding it would lose its head to the amount.
	const clashes =
		holdsSeparator(key) ||
		[' when ', ' as ', ' to ', ' in ', NOTE_CLAUSE, WHERE_CLAUSE].some((word) => key.includes(word));
	return clashes
		? `"${key}" cannot be set from a row's own modifier, because a cell spells that word as a clause. Name the change in a modifier definition instead.`
		: null;
}

/**
 * The one phase a cell ever spells.
 *
 * The value phase is the *absent* clause rather than the word `value`, so a cell
 * written before phases existed round-trips byte for byte and there is one
 * spelling per meaning rather than two for the default.
 */
export const RESULT_PHASE = 'result';

/**
 * One published-name token then an assignment, which is the whole discriminator.
 *
 * The name spelling is `SPEC` §5's own — letters, digits and underscores, never
 * starting with a digit, with dots between segments — because a typed part's
 * target is a name a formula could write.
 *
 * **The negative lookahead is load-bearing rather than defensive.** Without it
 * `armour_class == 2` reads as a target, an operator `=` and an amount `= 2`, so
 * a comparison a reader wrote by mistake becomes an effect nothing can resolve
 * rather than a stray name they can see. `=` appears in the grammar only as `==`,
 * so one character of lookahead is the whole of what it takes.
 *
 * **The target may also be a comma list naming modifier groups**, `@save,
 * @skill += -1` (`docs/features/table-row-modifier-target.md` D1). That is the
 * one widening, and it is stated rather than hidden: `@` cannot begin a
 * published name, so no cell that matched before reads differently, while a
 * definition named `@save += 1` now reads as a typed part and is refused by
 * `unspellableName`. A list is a target only where some entry carries the sigil
 * (`assignmentHead`), so `a, b += 1` stays a stray name.
 */
const ASSIGNMENT =
	/^((?:@[A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)(?:\s*,\s*(?:@[A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)?)*)\s*(\+=|>=|=(?!=))/;

/**
 * What marks a target as a modifier group rather than a published name
 * (`docs/features/table-row-modifier-target.md` D1).
 *
 * **`@` because it cannot begin a published name**, so the old discriminator
 * never matched it and the target grammar gains a second alternative rather than
 * a new meaning for an old one; because `tokenize` throws on it, so it can never
 * start an amount or a condition; and because it means nothing in markdown or in
 * Obsidian. `#save` was the obvious spelling and is refused: Obsidian indexes
 * `#save` in a table cell as a tag.
 */
export const GROUP_SIGIL = '@';

/**
 * The head the discriminator matched, as a target, or null where it matched
 * none: a comma list is a target only where some entry carries the sigil, so
 * `a, b += 1` stays the stray name it always was.
 */
function assignmentHead(text: string): RegExpExecArray | null {
	const head = ASSIGNMENT.exec(text);
	if (head === null) return null;
	const target = head[1] as string;
	if (target.includes(',') && !target.includes(GROUP_SIGIL)) return null;
	return head;
}

/** A target read as a list of groups: what it names, and what it should not. */
export interface GroupTarget {
	/** The group names, in order, blanks and repeats dropped. */
	groups: readonly string[];
	/**
	 * Entries without the sigil, which a list of groups may not hold (D1): a
	 * part listing one changes nothing and says so.
	 */
	names: readonly string[];
}

/**
 * A target as a list of groups, or null where it is a published name.
 *
 * **The one reader of a target's group spelling**, on both tiers (D2): every
 * reader of a target asks this, so no reader learns the `@`. **Lenient**, on
 * §4.2's half-built typed part: a blank entry and a repeat are dropped at the
 * read and the bytes are kept, and `@` alone is a list holding no group yet,
 * which changes nothing.
 */
export function groupTargetOf(target: string): GroupTarget | null {
	const text = target.trim();
	if (!text.includes(GROUP_SIGIL)) return null;
	const groups: string[] = [];
	const names: string[] = [];
	for (const raw of text.split(',')) {
		const entry = raw.trim();
		if (entry === '') continue;
		if (entry.startsWith(GROUP_SIGIL)) {
			const group = entry.slice(GROUP_SIGIL.length).trim();
			if (group !== '' && !groups.includes(group)) groups.push(group);
		} else names.push(entry);
	}
	return { groups, names };
}

/** Whether a list of groups names at least one, and nothing that is none. */
export const isGroupsAlone = ({ groups, names }: GroupTarget): boolean => groups.length > 0 && names.length === 0;

/** The group names a target lists, or null where it names a published value. */
export function groupsOf(target: string): readonly string[] | null {
	return groupTargetOf(target)?.groups ?? null;
}

/**
 * How a list of groups is written as a target: `@save, @skill`, canonical, and
 * `@` where it lists none yet, which reads back as the same unfinished list.
 */
export function spellGroups(groups: readonly string[]): string {
	return groups.length === 0
		? GROUP_SIGIL
		: groups.map((group) => `${GROUP_SIGIL}${group}`).join(', ');
}

/**
 * Why a list of groups holding a published name changes nothing (D1). One
 * sentence for the row and the definitions list.
 */
export function mixedGroupList(name: string): string {
	return `A list of groups can hold only groups. Write ${name} as its own part, or give it a group.`;
}

/**
 * Why `@` alone changes nothing (D1): a list naming no group yet. Said at the
 * row as the definitions list says it of a change, so a half-built part reads
 * the same on both tiers. `subject` is what the sentence is about: a row's
 * `This modifier`, or a definition's quoted name.
 */
export function namesNoGroup(subject: string): string {
	return `${subject} names no group yet, so it changes nothing. Choose one under Value.`;
}

/**
 * Whether this text reads as an effect typed on a row rather than as a name.
 *
 * Exported for the name check in `parse/modifier-definitions.ts` and for §8's
 * promotion, which refuses the same two shapes at the moment the name is being
 * typed rather than in another pane afterwards.
 *
 * **Much narrower than the separator constraint**, and that is worth stating: the
 * assignment shape is forbidden only as the *whole start* of a name, so
 * `Ring of Protection +2` and `Bracers of Armor, Greater` are unaffected and the
 * shape that is refused — one bare identifier then `=` — is not a name any
 * surveyed system uses.
 */
export function readsAsAssignment(text: string): boolean {
	return assignmentHead(text.trim()) !== null;
}

/** Whether this text holds the separator, so no cell could spell it whole. */
export function holdsSeparator(text: string): boolean {
	return text.includes(MODIFIER_SEPARATOR);
}

/**
 * Why a name a cell could not spell is refused, or null where it could.
 *
 * **The messages live beside the predicates that produce them**, which is §1's
 * named trap read the way it means to be: *share the application, not just the
 * fact*. Extracting `holdsSeparator` and `readsAsAssignment` and leaving three
 * copies of each sentence written out is the same shape as extracting a grid
 * number and leaving the rule that applies it — and this feature had exactly three
 * copies of each, in the parser, in the writer and in the form.
 *
 * The concrete failure it closes: a design pass softens the semicolon sentence in
 * the parser, the layout editor's report shows the new wording, and the panel
 * where the reader is actually typing the name shows the old one. Three headers
 * claimed that could not happen — "reused verbatim, so a reader who meets the rule
 * twice meets one sentence" — and a comment is not something the next editor can
 * reuse.
 *
 * **Three shapes and not two**, because the blank name rests on the same argument:
 * a cell stores the name it was given, so a definition with none is one no row
 * could ever enrol in — there is nothing to write in the cell. That is this file's
 * fact as much as the other two are.
 *
 * Each message names the fix rather than the fault, and the assignment one names
 * both fixes, because a name shaped like an assignment is usually an author
 * reaching for the other tier.
 */
export function unspellableName(name: string): string | null {
	const chosen = name.trim();
	if (chosen === '') return 'Give it a name to reuse it by.';
	if (holdsSeparator(chosen)) {
		return `"${chosen}" cannot be a name, because a row separates the modifiers it applies with a semicolon. Rename it without one.`;
	}
	if (readsAsAssignment(chosen)) {
		return `"${chosen}" cannot be a name, because a row spells its own modifiers that way. Rename it, or write it as a modifier's Value and Amount instead.`;
	}
	return null;
}

/**
 * The keyword a typed part's note clause starts with, space included
 * (`docs/features/modifier-notes.md`).
 *
 * **The colon is what makes it safe, and the leading space is what makes it a
 * clause.** `:` is not a character of the expression grammar — `tokenize` throws
 * on it — so ` note:` cannot occur in an amount or a condition that parses, and a
 * cell holding one there today is already an unreadable expression. The bare word
 * `note` is a legal name, so a column headed `note` read in an amount
 * (`x += note + 1`) would have been captured by a colon-less keyword. The one
 * remaining collision, a bonus type spelled with this text, is refused where the
 * types are declared (`parse/modifier-types.ts`).
 */
export const NOTE_CLAUSE = ' note:';

/**
 * The keyword a typed part's member condition starts with, space included
 * (`docs/features/table-row-modifier-target.md` D8).
 *
 * **Reserved and refused in v1.** ` note:`'s argument makes it safe: `:` is not
 * a character of the grammar, so ` where:` cannot occur in an amount or a
 * condition that parses, and a cell without it runs exactly today's path. The
 * bare word `where` stays a legal name. Read after the note and before every
 * other clause, at its leftmost occurrence.
 */
export const WHERE_CLAUSE = ' where:';

/**
 * Why a part carrying the reserved member condition changes nothing (D8). One
 * sentence for the row and the definitions list.
 */
export const WHERE_REFUSED =
	'A condition on each value is not supported yet, so this modifier changes nothing. Remove "where:" to apply it to every value it reaches.';

/**
 * Why a note a cell could not spell is refused, or null where it could.
 *
 * Beside `unspellableName` on its argument: the editor's **Note** field, the
 * sheet form's and the definitions report all say this sentence, and a copy in
 * each would be three wordings one design pass away from disagreeing
 * (`PATTERNS.md` §1).
 *
 * **A semicolon, because it splits the part**, and the note refuses it rather than
 * the cell gaining an escape: an escape would put this plugin's syntax into a file
 * the user owns. **A line break, because a cell is one line** of a markdown table
 * and a record's fence line is one line too, so a note holding one could be
 * stored in neither. Its sentence is the semicolon's shape for the same reason.
 */
export function unspellableNote(note: string): string | null {
	if (holdsSeparator(note)) {
		return 'A note cannot hold a semicolon, because a row separates the modifiers it applies with one. Reword it without one.';
	}
	if (/[\r\n]/.test(note)) {
		return 'A note cannot hold a line break, because a row keeps each modifier on one line. Reword it on one line.';
	}
	return null;
}

/**
 * Whether a change is **note-only**: it carries a note and leaves its amount
 * blank (`docs/features/modifier-notes.md` E).
 *
 * Such a change is complete rather than unfinished — it applies wherever its
 * condition holds and never refuses a slot, because a note moves no number. One
 * predicate for every reader of a change, on either tier and at any stage —
 * the report, the enrolment, the walk, the row's words and the form — because
 * the only thing a test over copies of it could check is that they still agree
 * (`PATTERNS.md` §1). Both sides trimmed here, so no caller's own trimming
 * decides the answer.
 */
export function isNoteOnly(change: {
	amount?: string | null;
	note?: string | null;
	option?: string | null;
}): boolean {
	// An option change has no amount by construction, and chooses something.
	if (isOptionChange(change)) return false;
	return (change.note ?? '').trim() !== '' && (change.amount ?? '').trim() === '';
}

/** One part of a cell: a definition's name, or the effect the row spells out. */
export type ModifierPart =
	/** The name of one of the layout's definitions, as the cell spells it. */
	| { kind: 'named'; name: string }
	/** An effect typed on this row, which nothing else on the sheet holds. */
	| { kind: 'typed'; effect: TypedEffect };

/**
 * The parts a cell holds, in its own order: split, trimmed, empties dropped, and
 * **nothing collapsed**.
 *
 * **A re-export of `list-value.ts`'s `listParts`, and this file's own naming for
 * it.** This is the write list, and `cellParts` below is the read list: the two
 * are separate functions because §6 says the repeat collapse "is a read and never
 * a write", and a single list cannot be both — a commit rewrites one part and
 * re-joins the others *as their own stored text*, so a list with a repeat already
 * dropped out of it deletes a part the reader never touched on an unrelated edit.
 * The numbers never move when that happens — a repeat was one enrolment either way
 * — which is exactly why it needs a function of its own rather than a comment.
 *
 * So: this addresses a cell's *parts*, and every index into it is an index into
 * the note. `cellParts` addresses a row's *enrolments*.
 */
export const storedParts = listParts;

/**
 * The enrolments a cell makes: `storedParts`, with the first of a repeated
 * *named* part kept.
 *
 * **Read tolerantly, and never written back unbidden.** `A ;B`, `A;;B`, `A ; B`
 * and `A;B` all give the same two parts, and `armour_class+=2`,
 * `armour_class  +=  2` and `armour_class += 2` all give the same effect — and
 * every one of them keeps exactly the bytes a hand-editor typed, because
 * `parse/table.ts` rewrites only the cells whose text actually changed. So a
 * tolerant read costs nothing and Constraint 3 holds without a normalising pass
 * for byte identity to be measured against.
 *
 * **A repeated named part is one enrolment; two identical typed parts are two
 * effects.** Two pushes of one definition would reach the stacking rule as two
 * lines with the second suppressed as "another item bonus of the same size
 * applies" — a true sentence about a typo, and noise. Two identical typed parts
 * are not references to one thing: a reader who typed the same effect twice has
 * two effects, which the stacking rule will then say something true about.
 * Collapsing is a read and never a write.
 *
 * **Named for what it answers rather than `namedParts`, which is what the feature
 * doc calls it.** The list holds typed parts too, and a name that says otherwise
 * is the one comment `PATTERNS.md` §9 says to fix by renaming instead. The doc's
 * own description of `namedParts` — "split, trim, drop empties" — is
 * `storedParts` above, and the two functions the doc conflated are the read/write
 * split §6 depends on.
 */
export function cellParts(cell: string): readonly string[] {
	const parts: string[] = [];
	const named = new Set<string>();
	for (const part of storedParts(cell)) {
		if (!readsAsAssignment(part)) {
			if (named.has(part)) continue;
			named.add(part);
		}
		parts.push(part);
	}
	return parts;
}

/**
 * The cell's parts with the one at `at` removed — **and with it every other part
 * that is the same enrolment.**
 *
 * **Remove acts on an enrolment, not on a byte range, and that is the whole of
 * this function.** A repeated *name* is one enrolment: the row applies it once,
 * the glyph counts it once, and the arithmetic sees it once. So a reader who
 * presses **Remove** on one of two identical names and gets the modifier back is
 * not looking at a subtle case — they pressed the only control there is and the
 * row went on applying the thing. Dropping one byte range at a time is the
 * mechanism that produced it.
 *
 * **It does not reintroduce the byte loss it looks like.** The rule that a repeated
 * part is never *written back* is about an unrelated edit: committing one field
 * re-joins every other part as its own stored text, twins included. This is the one
 * gesture whose entire job is to take an enrolment off the row, and it is armed
 * before it commits.
 *
 * **Two identical typed parts are two effects and drop one at a time**, which is
 * the same asymmetry `cellParts` draws: they are not references to one thing, so
 * there is no single enrolment to remove.
 */
export function withoutPart(
	parts: readonly string[],
	at: number,
): readonly string[] {
	const going = parts[at];
	if (going === undefined) return parts;
	if (readsAsAssignment(going)) {
		return parts.filter((_, index) => index !== at);
	}
	return parts.filter(
		(part, index) => index !== at && !(part === going && !readsAsAssignment(part)),
	);
}

/**
 * How a cell is written once one of its parts has changed.
 *
 * **A re-export of `list-value.ts`'s `joinParts`**, on the same argument as
 * `storedParts` above: a passport list field's per-part commit joins its own
 * parts back into one stored string the same way this does, so the join lives
 * once rather than twice (`docs/features/passport-field-lists.md`).
 *
 * Canonical, and in the cell's own order: a new part is appended rather than
 * sorted into place, because the order a reader put them in is theirs and
 * reordering stored text is a correction §10 forbids as surely as deleting it.
 *
 * **The caller passes every part's own stored text and replaces only the one it
 * edited**, which is Constraint 3's one new rule: a commit rewrites only the part
 * the reader edited and re-joins the others byte for byte. Joining a *re-spelled*
 * list would canonicalise a cell's other parts as a side effect of an unrelated
 * edit, which §10 forbids. This function is only the join; the rule lives at the
 * call site, where the stored texts are.
 */
export const spellParts = joinParts;

/**
 * Where a clause keyword sits in an amount, scanning from the right and ignoring
 * anything inside parentheses.
 *
 * **A space on both sides and outside parens**, which is the whole of the rule.
 * Neither ` as ` nor ` when ` is a token in the expression grammar, so neither can
 * appear in a well-formed amount — the one collision is a *column heading*
 * literally spelled `as` or `when` used as a bare amount, which `SPEC` §5 makes
 * reachable because a row expression may read a column by heading.
 * `armour_class += (when)` escapes it, and that is the whole of the hazard.
 *
 * From the right, because the clauses are keyworded from the back and an amount
 * may legitimately contain a name whose text ends in one of them.
 */
function clauseAt(text: string, keyword: string): number {
	const needle = ` ${keyword} `;
	let depth = 0;
	/** Paren depth per index, so the scan from the right knows where it is. */
	const depths: number[] = [];
	for (const character of text) {
		depths.push(depth);
		if (character === '(') depth += 1;
		else if (character === ')') depth = Math.max(0, depth - 1);
	}
	for (let at = text.length - needle.length; at >= 0; at -= 1) {
		if (text.startsWith(needle, at) && depths[at] === 0) return at;
	}
	return -1;
}

/**
 * Read one part of a cell.
 *
 * **Total, and it never fails.** Every part is a typed effect or a name, so there
 * is no third answer and no error channel: the discriminator decides, and
 * anything the layout does not declare is a stray that the sheet renders rather
 * than corrects.
 *
 * **A blank amount is a typed effect and not a refusal.** `armour_class +=` is an
 * unfinished effect: it changes nothing and is not an error, which is `SPEC` §10's
 * "a section without a data block is empty, not malformed" read one level down and
 * is what makes the form safe to commit one field at a time. **With a note it is
 * complete**: `skills.stealth += note: Advantage` is a note-only effect, which
 * moves no number because a note never does.
 */
export function parseModifierPart(part: string): ModifierPart {
	return readPart(part).read;
}

/** Where an expression sits in a part's own text. */
export interface PartSpan {
	text: string;
	start: number;
}

/** The expressions a typed part holds, each where the parser found it. */
export interface PartExpressions {
	/** Absent where the part has no amount: a note alone, or an option. */
	amount?: PartSpan;
	when?: PartSpan;
}

/**
 * The amount and the condition of a typed part with their places in `part`, or
 * null where the part names a definition.
 *
 * From the one parser, so a rewrite splices exactly what the sheet reads
 * (`formula/field-rename.ts`).
 */
export function partExpressions(part: string): PartExpressions | null {
	return readPart(part).at;
}

/** A clause's text trimmed, with where that text starts once `from` is added. */
function clauseSpan(clause: string, from: number): PartSpan {
	const text = clause.trim();
	return { text, start: from + clause.indexOf(text) };
}

function readPart(part: string): { read: ModifierPart; at: PartExpressions | null } {
	const text = part.trim();
	const head = assignmentHead(text);
	if (head === null) return { read: { kind: 'named', name: text }, at: null };
	/** Where `rest` starts in `part`. Every clause comes off its end, so it holds. */
	const from = part.indexOf(text) + head[0].length;
	const target = head[1] as string;
	const operator: ModifierOperator =
		head[2] === SETS ? 'override' : head[2] === AT_LEAST ? 'upgrade' : 'add';
	let rest = text.slice(head[0].length);

	/*
	 * **The note first, at its *leftmost* keyword, and only then today's scans.**
	 * A note is arbitrary text that may itself hold ` when `, ` as `, ` to result`
	 * or a second ` note:`, so it is found from the left and taken off before
	 * `clauseAt` scans for anything — or "counts as magic when worn" would lose its
	 * tail to the `as` and `when` scans. Nothing to its left can hold the keyword
	 * and still parse (`NOTE_CLAUSE`), so a cell with no ` note:` runs exactly
	 * today's path, which is what keeps every existing cell's bytes and meaning.
	 */
	let note: string | undefined;
	const noted = rest.indexOf(NOTE_CLAUSE);
	if (noted >= 0) {
		note = rest.slice(noted + NOTE_CLAUSE.length).trim();
		rest = rest.slice(0, noted);
	}
	/*
	 * **The member condition next, at its leftmost keyword** (D8), on the note's
	 * argument: nothing to its left can hold ` where:` and still parse, so a cell
	 * without it runs today's path. Kept where blank, so `where:` alone still
	 * refuses the part rather than quietly applying it to every member.
	 */
	let where: string | undefined;
	const whereAt = rest.indexOf(WHERE_CLAUSE);
	if (whereAt >= 0) {
		where = rest.slice(whereAt + WHERE_CLAUSE.length).trim();
		rest = rest.slice(0, whereAt);
	}

	let when: PartSpan | undefined;
	const at = clauseAt(rest, 'when');
	if (at >= 0) {
		const after = at + ' when '.length;
		when = clauseSpan(rest.slice(after), from + after);
		rest = rest.slice(0, at);
	}
	let bonusType: string | undefined;
	const as = clauseAt(rest, 'as');
	if (as >= 0) {
		bonusType = rest.slice(as + ' as '.length).trim();
		rest = rest.slice(0, as);
	}
	/*
	 * **The phase clause, and it is the one clause that checks its own value.**
	 * ` as ` and ` when ` take arbitrary text, so finding the keyword is enough to
	 * know a clause is there. ` to ` cannot borrow that: it is a common word, and
	 * an amount reading a column headed `to` — which `SPEC` §5 makes reachable,
	 * since a row expression may read a column by heading — would otherwise lose
	 * everything after it. Only `result` is ever spelled, so anything else after
	 * the keyword means this was never a phase clause and the text stays in the
	 * amount where it was written.
	 */
	let applies: ModifierPhase | undefined;
	const to = clauseAt(rest, 'to');
	if (to >= 0 && rest.slice(to + ' to '.length).trim() === RESULT_PHASE) {
		applies = 'result';
		rest = rest.slice(0, to);
	}
	/*
	 * **The column clause, found last** (`docs/features/non-number-modifiers.md`):
	 * it sits straight after the amount, so every clause spelled after it is taken
	 * off first and what is left after ` in ` is the column alone. ` in ` is no
	 * token of the expression grammar, so a well-formed amount cannot hold it; the
	 * one clash is an amount reading a column headed `in`, which `(in)` escapes —
	 * the hazard ` as ` and ` when ` already carry. A cell with no ` in ` runs
	 * exactly the path it ran before, which is what keeps its bytes and meaning.
	 */
	let column: string | undefined;
	const within = clauseAt(` ${rest}`, COLUMN_KEYWORD);
	if (within >= 0) {
		// Scanned with a space in front, so a blank amount (`x >= in Training`)
		// still has the keyword's leading space; the offset is one to the right.
		column = rest.slice(within - 1 + ` ${COLUMN_KEYWORD} `.length).trim();
		rest = rest.slice(0, Math.max(0, within - 1));
	}

	/*
	 * **What is left is the amount, unless it is an option literal**
	 * (`docs/features/text-value-modifiers.md`). `option:` cannot start an
	 * amount that parses, so a cell with no such head runs exactly the path it
	 * ran before.
	 */
	const spelled = clauseSpan(rest, from);
	let amount = spelled.text;
	let option: string | undefined;
	if (amount.startsWith(OPTION_KEYWORD)) {
		option = amount.slice(OPTION_KEYWORD.length).trim();
		amount = '';
	}

	const read: ModifierPart = {
		kind: 'typed',
		effect: {
			target,
			...(column !== undefined && column !== '' ? { column } : {}),
			operator,
			amount,
			...(option !== undefined ? { option } : {}),
			...(applies !== undefined ? { applies } : {}),
			...(bonusType !== undefined && bonusType !== '' ? { bonusType } : {}),
			...(when !== undefined && when.text !== '' ? { when: when.text } : {}),
			...(where !== undefined ? { where } : {}),
			...(note !== undefined && note !== '' ? { note } : {}),
		},
	};
	return {
		read,
		at: {
			...(amount !== '' ? { amount: spelled } : {}),
			...(when !== undefined && when.text !== '' ? { when } : {}),
		},
	};
}

/**
 * How a typed effect is written into a cell: single spaces, blank clauses
 * omitted.
 *
 * `spellTypedEffect` then `parseModifierPart` is the round trip that holds this
 * design together — one spelling, one parse, and the form and the number cannot
 * disagree about what `armour_class += 2 as item when Worn` means.
 *
 * A blank amount spells as `armour_class +=`, with no trailing space, which is
 * exactly what parses back as an unfinished effect.
 */
export function spellTypedEffect(effect: TypedEffect): string {
	/*
	 * A list of groups is spelled canonically, `@a, @b`, where it holds only
	 * groups; one holding a published name keeps its own text, so the refusal
	 * the row shows is about the bytes the reader wrote (D1).
	 */
	const grouped = groupTargetOf(effect.target);
	const said = [
		grouped !== null && grouped.names.length === 0
			? spellGroups(grouped.groups)
			: effect.target,
		effect.operator === 'override'
			? SETS
			: effect.operator === 'upgrade'
				? AT_LEAST
				: ADDS_TO,
	];
	const amount = effect.amount.trim();
	// An option change spells its literal in the amount's place and no amount,
	// and only where it has one, so every other cell keeps its bytes.
	if (effect.option !== undefined) {
		const option = effect.option.trim();
		said.push(option === '' ? OPTION_KEYWORD : `${OPTION_KEYWORD} ${option}`);
	} else if (amount !== '') said.push(amount);
	// Only where there is one, so every cell written before columns existed keeps
	// its bytes (Constraint 3).
	const column = (effect.column ?? '').trim();
	if (column !== '') said.push(COLUMN_KEYWORD, column);
	/*
	 * Spelled only for the result phase, and never on an override or an at least
	 * — each already acts on the published number and so is in that phase by
	 * construction, so the clause a hand-editor wrote on one is dropped here.
	 * The value phase is the absent clause, so every cell written before phases
	 * existed round-trips byte for byte (Constraint 3).
	 */
	if (effect.applies === 'result' && !contestsByValue(effect.operator)) {
		said.push('to', RESULT_PHASE);
	}
	const bonusType = (effect.bonusType ?? '').trim();
	if (bonusType !== '') said.push('as', bonusType);
	const when = (effect.when ?? '').trim();
	if (when !== '') said.push('when', when);
	if (effect.where !== undefined) {
		const where = effect.where.trim();
		said.push(where === '' ? WHERE_CLAUSE.trim() : `${WHERE_CLAUSE.trim()} ${where}`);
	}
	// Last, because the parse takes it off first from the left: anything spelled
	// after it would be read as part of the note.
	const note = (effect.note ?? '').trim();
	if (note !== '') said.push(NOTE_CLAUSE.trim(), note);
	return said.join(' ');
}
