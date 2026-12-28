/*
 * Which names in a formula point at a component, and rewriting them
 * (`docs/features/component-copy-paste.md`, decision 2).
 *
 * One job: read an expression's text for the places a component id can sit,
 * and change those places and nothing else. A pasted copy is renamed where its
 * names are taken, and its formulas have to go on reading their own copies —
 * which a text replace cannot do, because `hp` is also the start of `hp_max`,
 * the tail of `mod.hp`, and a row name inside a table. So this works on the
 * tokenizer's own name spans (`nameSpans`), and every byte that is not a
 * renamed id comes back exactly as the author wrote it.
 *
 * **Where an id can sit** is the whole of the grammar this knows, and it is
 * SPEC §5's: a bare name (`hp`), the first segment of a dotted one
 * (`abilities.DEX.value`), the second segment of a `mod.` name (`mod.hp`), and
 * the first argument of `sum(` and `count(`. A reset binding's `to` is not a
 * fifth place: it is an ordinary expression, reached because a component
 * declares `reset.*.to` in its `formulaFields`.
 *
 * **One reader for two callers**, which is the reason `componentReferences` is
 * exported rather than folded into the rewrite: the paste's report of what a
 * copy reads from outside itself (`editor/paste-dependencies.ts`) has to skip
 * exactly the names the rewrite skips, or it would report a row name as a
 * component nothing on the target has. One exclusion, applied once, is what
 * keeps the two agreeing (`docs/PATTERNS.md` §1, a predicate climbs in one
 * step).
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { AGGREGATE_NAMES, LITERAL_NAMES, NameSpan, nameSpans, SELF_KEYWORD } from './expression';
import { MODIFIER_NAMESPACE } from './modifiers';

/** One place in an expression where a component id sits. */
export interface ComponentReference {
	/** The id as written: one segment, never a dotted path. */
	id: string;
	/** Offset of the id's first character in the source. */
	start: number;
	/** Offset one past its last character. */
	end: number;
	/**
	 * The aggregate whose per-row argument holds this reference, and the id it
	 * walks: `{ call: 'sum', id: 'inventory' }` for the `prof` in
	 * `sum(inventory, Qty * prof)`, the id `self` where it walks its own rows.
	 * The innermost where they nest. Absent everywhere else, the aggregate's own
	 * first argument included.
	 *
	 * **A marker, not a scope.** The row is nearer than the sheet there, and
	 * this module still does not model that (the limit below); what it gives a
	 * caller is where the limit bites, so the id rename can refuse a reference
	 * the walked rows might answer rather than rewrite it blind
	 * (`docs/features/component-id-rename.md`, point 3). A paste ignores it.
	 */
	rows?: { id: string; call: string };
	/**
	 * The aggregate this reference is the first argument of — a table to walk,
	 * which no local name can shadow — or absent.
	 */
	walkedBy?: string;
	/** True where this is the id inside a `mod.<id>` slot, which no local shadows either. */
	slot?: true;
}

/** The text an aggregate's per-row arguments span, and what walks it. */
interface RowRegion {
	start: number;
	end: number;
	id: string;
	call: string;
}

/**
 * The offset of the bracket closing the one at `open`, or the end of the text
 * where it never closes. Counted on the raw text, which is safe because the
 * grammar has no string literal for a bracket to hide in.
 */
function closingBracket(source: string, open: number): number {
	let depth = 0;
	for (let at = open; at < source.length; at++) {
		const char = source[at];
		if (char === '(') depth++;
		else if (char === ')' && --depth === 0) return at;
	}
	return source.length;
}

/**
 * The rows the aggregate at `spans[index]` walks, or null where its first
 * argument is not a table: the next name, when nothing but a bracket and
 * whitespace sits between, `sum( inventory, …)`. Anything else there (a number,
 * a nested call) is refused by the evaluator, so there is nothing to rename.
 */
function rowRegion(source: string, spans: readonly NameSpan[], index: number): RowRegion | null {
	const span = spans[index] as NameSpan;
	const opening = /^\s*\(\s*/.exec(source.slice(span.end));
	const next = spans[index + 1];
	if (opening === null || next === undefined || next.call) return null;
	if (next.start !== span.end + opening[0].length) return null;
	return {
		start: next.end,
		end: closingBracket(source, span.end + opening[0].indexOf('(')),
		id: next.text.split('.')[0] as string,
		call: span.text,
	};
}

/** The per-row regions holding `at`, the innermost first. */
function regionsAt(regions: readonly RowRegion[], at: number): RowRegion[] {
	return regions
		.filter(({ start, end }) => at >= start && at < end)
		.sort((a, b) => b.start - a.start);
}

/** One bare read of a name, and what is walked where it sits. */
export interface BareRead {
	start: number;
	end: number;
	/** The ids of the tables whose rows it is read over, the innermost first. */
	walked: readonly string[];
	/** The calls whose brackets it sits in, in no order: `if`, `sum`, `half`. */
	calls: readonly string[];
}

/**
 * Every bare read of `name` in `source`, or `null` where the text does not
 * tokenize (`docs/features/field-change-conditions.md`, 4).
 *
 * **The whole name and nothing else**: not `name.value`, `mod.name` or a call,
 * and not an aggregate's first argument, which is a table. A row's own field is
 * read under exactly its key, which is why this is not `componentReferences`.
 */
export function bareReads(source: string, name: string): BareRead[] | null {
	const spans = nameSpans(source);
	if (spans === null) return null;
	const regions: RowRegion[] = [];
	const tables = new Set<number>();
	const reads: BareRead[] = [];
	const calls: { start: number; end: number; name: string }[] = [];
	spans.forEach((span, index) => {
		if (span.call) {
			calls.push({ start: span.end, end: closingBracket(source, span.end), name: span.text });
			const region = AGGREGATE_NAMES.includes(span.text) ? rowRegion(source, spans, index) : null;
			if (region === null) return;
			regions.push(region);
			tables.add(index + 1);
			return;
		}
		if (span.text !== name || tables.has(index) || LITERAL_NAMES.includes(name)) return;
		reads.push({
			start: span.start,
			end: span.end,
			walked: regionsAt(regions, span.start).map(({ id }) => id),
			calls: calls.filter(({ end }) => span.start < end).map(({ name: call }) => call),
		});
	});
	return reads;
}

/** Whether a formula can read a field keyed `name` at all, as one bare name. */
export function readableName(name: string): boolean {
	return bareReads(name, name)?.length === 1;
}

/**
 * Every place in `source` where a component id sits, in order, or `null` where
 * the text does not tokenize.
 *
 * `local` is the names the component's own scope answers before the sheet
 * does — `value`, and the row names a formula inside a table reads per row.
 * A bare name in it is not a component reference, whatever it happens to be
 * spelled like, because the evaluator never looks it up on the sheet. The first
 * argument of an aggregate is exempt: it is a component reference and nothing
 * else (SPEC §5), so a row name there cannot shadow it.
 *
 * **The known limit, accepted by the spec:** the per-row arguments of
 * `sum(other, …)` are evaluated over `other`'s rows, and this does not model
 * that scope — so a name there that equals an id is read as the id.
 */
export function componentReferences(
	source: string,
	local: ReadonlySet<string>,
): ComponentReference[] | null {
	const spans = nameSpans(source);
	if (spans === null) return null;
	const found: ComponentReference[] = [];
	/** The span an aggregate's first argument was found at, taken already. */
	const tables = new Set<number>();
	const regions: RowRegion[] = [];
	/** The innermost per-row region holding `at`. */
	const rowsAt = (at: number): ComponentReference['rows'] => {
		const found = regionsAt(regions, at)[0];
		return found === undefined ? undefined : { id: found.id, call: found.call };
	};
	const push = (id: string, start: number, slot = false): void => {
		const rows = rowsAt(start);
		found.push({
			id,
			start,
			end: start + id.length,
			...(rows !== undefined ? { rows } : {}),
			...(slot ? { slot: true as const } : {}),
		});
	};
	spans.forEach((span, index) => {
		if (span.call) {
			if (!AGGREGATE_NAMES.includes(span.text)) return;
			const region = rowRegion(source, spans, index);
			if (region === null) return;
			tables.add(index + 1);
			regions.push(region);
			const { id } = region;
			const next = spans[index + 1] as NameSpan;
			if (id === SELF_KEYWORD) return;
			found.push({ id, start: next.start, end: next.start + id.length, walkedBy: span.text });
			return;
		}
		if (tables.has(index) || LITERAL_NAMES.includes(span.text)) return;
		const segments = span.text.split('.');
		const first = segments[0] as string;
		if (first === MODIFIER_NAMESPACE) {
			// `mod.<id>`: the id is the second segment, and `mod.self` is this
			// name's own total rather than a component. A bare `mod` is never an
			// id — the parser reserves the word — so it is a function or nothing.
			const id = segments[1];
			if (id === undefined || id === SELF_KEYWORD) return;
			push(id, span.start + first.length + 1, true);
			return;
		}
		if (first === SELF_KEYWORD || local.has(first)) return;
		push(first, span.start);
	});
	return found;
}

/**
 * `source` with every component id in `renames` replaced by its new id, and
 * every other byte untouched. Text that does not tokenize comes back unchanged:
 * it names nothing a rewrite could find, and the field reports it as it did.
 */
export function renameNames(
	source: string,
	renames: ReadonlyMap<string, string>,
	local: ReadonlySet<string>,
): string {
	const references = componentReferences(source, local);
	if (references === null) return source;
	let out = '';
	let from = 0;
	for (const reference of references) {
		const renamed = renames.get(reference.id);
		if (renamed === undefined) continue;
		out += source.slice(from, reference.start) + renamed;
		from = reference.end;
	}
	return out + source.slice(from);
}
