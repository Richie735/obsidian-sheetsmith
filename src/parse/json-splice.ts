/*
 * Changing one value inside a JSON text without printing the text again
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**).
 *
 * Every function here cuts and joins: the characters a change does not name are
 * the characters that were there, so `2.0` stays `2.0` and a file keeps its own
 * indentation, line endings and key order. What is new takes its shape from what
 * is beside it.
 *
 * **It takes a text `JSON.parse` has already accepted** and checks nothing
 * itself. Its callers parse the result again and compare (`compendium-edit.ts`),
 * so a mistake here refuses a save rather than reaching a file.
 *
 * **Of two equal keys the last is the value**, as it is for `JSON.parse`, so the
 * last is what a change replaces. Taking a key out takes out every copy, or the
 * first would come back. `json-position.ts` finds the first of them, which is why
 * it is not used here.
 *
 * **A number that is new here and not new to the user is written as it was
 * spelled**, where the caller says how that is (`Spelling`): a value alone has lost
 * that.
 *
 * Pure, and imports nothing (Constraint 5).
 */

/** Where something sits in a text: its first character, and one past its last. */
export interface Span {
	start: number;
	end: number;
}

/** One member of an object. The span is the value's; the key starts before it. */
interface Member extends Span {
	key: string;
	keyStart: number;
}

/** One item of an object or a list: from its first character, its key included. */
type Item = Span;

/** One replacement. Never overlaps another of the same change. */
interface Edit extends Span {
	text: string;
}

/** Which old item each item of one new list is, -1 where it is new: what a caller knows, and nothing here guesses. */
export interface Origins {
	/** The list itself, found by being the same object. */
	list: unknown;
	from: readonly number[];
}

/**
 * The own characters of the numbers in a value, each under the keys and places that
 * lead to it: `{ fields: { cost: '2.50' } }`. Only of those whose value prints as
 * something else (`json-spelling.ts`).
 *
 * **It never says what is written, only how**: a number is spelled this way only
 * where it is that number still, so one that was changed, a text in its place, or
 * anything a store handed over as this changes nothing.
 */
export type Spelling = string | { readonly [step: string]: Spelling | undefined };

const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/** Whether something is the characters of one JSON number. */
export function isNumberText(text: unknown): text is string {
	return typeof text === 'string' && JSON_NUMBER.test(text);
}

/** The parts of a spelling, none where it is a number's or is none. */
export function spellingsIn(spelled: Spelling | undefined): Readonly<Record<string, Spelling | undefined>> {
	return typeof spelled === 'object' && spelled !== null ? spelled : {};
}

/** The spelling of one part of a value. */
export function spellingAt(spelled: Spelling | undefined, step: string | number): Spelling | undefined {
	const parts = spellingsIn(spelled);
	return Object.hasOwn(parts, step) ? parts[step] : undefined;
}

/** How a text is laid out, for what is added to it. */
interface Style {
	/** Its line break, or null where it is all on one line. */
	eol: string | null;
	/** One step of indentation. */
	unit: string;
	/** What stands between a colon and its value. */
	colon: string;
}

const SPACE = ' \t\n\r';

function skipSpace(text: string, at: number): number {
	let next = at;
	while (next < text.length && SPACE.includes(text[next] ?? '')) next++;
	return next;
}

/** One past the closing quote of the string that opens at `at`. */
export function stringEnd(text: string, at: number): number {
	let next = at + 1;
	while (next < text.length && text[next] !== '"') next += text[next] === '\\' ? 2 : 1;
	return next + 1;
}

/** One past the last character of the value that starts at `at`. */
export function valueEnd(text: string, at: number): number {
	const first = text[at];
	if (first === '"') return stringEnd(text, at);
	let next = at;
	if (first !== '{' && first !== '[') {
		while (next < text.length && !`${SPACE},]}`.includes(text[next] ?? '')) next++;
		return next;
	}
	let depth = 0;
	while (next < text.length) {
		const char = text[next];
		if (char === '"') {
			next = stringEnd(text, next);
			continue;
		}
		if (char === '{' || char === '[') depth++;
		if (char === '}' || char === ']') depth--;
		next++;
		if (depth === 0) return next;
	}
	return next;
}

/** The whole document's one value. */
export function rootSpan(text: string): Span {
	const start = skipSpace(text, 0);
	return { start, end: valueEnd(text, start) };
}

/** An object's members, in the order they are written. */
function membersOf(text: string, object: Span): Member[] {
	const members: Member[] = [];
	let at = skipSpace(text, object.start + 1);
	while (at < object.end && text[at] === '"') {
		const keyStart = at;
		const keyEnd = stringEnd(text, at);
		const start = skipSpace(text, skipSpace(text, keyEnd) + 1);
		const end = valueEnd(text, start);
		members.push({ key: JSON.parse(text.slice(keyStart, keyEnd)) as string, keyStart, start, end });
		at = skipSpace(text, end);
		if (text[at] === ',') at = skipSpace(text, at + 1);
	}
	return members;
}

/** A list's elements, in order. */
export function elementsOf(text: string, list: Span): Span[] {
	const elements: Span[] = [];
	let at = skipSpace(text, list.start + 1);
	while (at < list.end && text[at] !== ']') {
		const end = valueEnd(text, at);
		elements.push({ start: at, end });
		at = skipSpace(text, end);
		if (text[at] === ',') at = skipSpace(text, at + 1);
	}
	return elements;
}

/** The value an object holds under `key`, the last where it is written twice, or null. */
export function memberSpan(text: string, object: Span, key: string): Span | null {
	const found = membersOf(text, object).filter((member) => member.key === key).at(-1);
	return found === undefined ? null : { start: found.start, end: found.end };
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether two parsed values say the same, whatever order their keys are in. */
export function sameJson(left: unknown, right: unknown): boolean {
	if (Array.isArray(left)) {
		return (
			Array.isArray(right) &&
			left.length === right.length &&
			left.every((one, at) => sameJson(one, (right as unknown[])[at]))
		);
	}
	if (!isObject(left)) return left === right;
	if (!isObject(right)) return false;
	const keys = Object.keys(left);
	return (
		keys.length === Object.keys(right).length &&
		keys.every((key) => Object.hasOwn(right, key) && sameJson(left[key], right[key]))
	);
}

function styleOf(text: string): Style {
	const root = rootSpan(text);
	const inside = text.slice(root.start, root.end);
	const eol = /\r\n|\n|\r/.exec(inside)?.[0] ?? null;
	const unit = /[\r\n]([ \t]+)\S/.exec(inside)?.[1] ?? '  ';
	const key = skipSpace(inside, 1);
	const colon = inside[0] === '{' && inside[key] === '"' ? (/^\s*:([ \t]*)/.exec(inside.slice(stringEnd(inside, key)))?.[1] ?? ' ') : ' ';
	return { eol, unit, colon };
}

/** The spaces and tabs the line holding `at` starts with. */
function indentAt(text: string, at: number): string {
	const line = Math.max(text.lastIndexOf('\n', at - 1), text.lastIndexOf('\r', at - 1)) + 1;
	return /^[ \t]*/.exec(text.slice(line, at))?.[0] ?? '';
}

function isScalar(value: unknown): boolean {
	return typeof value !== 'object' || value === null;
}

function isFlat(value: unknown): boolean {
	return isScalar(value) || Object.values(value as object).every(isScalar);
}

/** A value that holds no other. */
function scalar(value: unknown, spelled: Spelling | undefined): string {
	return typeof value === 'number' && isNumberText(spelled) && Number(spelled) === value ? spelled : JSON.stringify(value);
}

/** A value on one line. */
function inline(value: unknown, style: Style, spelled: Spelling | undefined): string {
	const comma = style.colon === '' ? ',' : ', ';
	if (Array.isArray(value)) return `[${value.map((one, at) => inline(one, style, spellingAt(spelled, at))).join(comma)}]`;
	if (!isObject(value)) return scalar(value, spelled);
	const keys = Object.keys(value);
	if (keys.length === 0) return '{}';
	const pad = style.eol === null || style.colon === '' ? '' : ' ';
	const members = keys.map((key) => `${JSON.stringify(key)}:${style.colon}${inline(value[key], style, spellingAt(spelled, key))}`);
	return `{${pad}${members.join(comma)}${pad}}`;
}

/** A value as the text around it would write one, its own lines indented from `indent`. */
function printed(value: unknown, style: Style, indent: string, spelled: Spelling | undefined): string {
	const { eol } = style;
	if (eol === null || isScalar(value) || Object.keys(value as object).length === 0) return inline(value, style, spelled);
	const deeper = indent + style.unit;
	const lines = (open: string, items: string[], close: string): string =>
		`${open}${eol}${items.map((item) => deeper + item).join(`,${eol}`)}${eol}${indent}${close}`;
	if (Array.isArray(value)) {
		// A list of words, or of one small thing, reads better on its key's own line.
		if (value.every(isScalar) || (value.length === 1 && isFlat(value[0]))) return inline(value, style, spelled);
		const item = (one: unknown, at: number): string =>
			isFlat(one) ? inline(one, style, spellingAt(spelled, at)) : printed(one, style, deeper, spellingAt(spelled, at));
		return lines('[', value.map(item), ']');
	}
	const object = value as Record<string, unknown>;
	return lines(
		'{',
		Object.keys(object).map((key) => `${JSON.stringify(key)}:${style.colon}${printed(object[key], style, deeper, spellingAt(spelled, key))}`),
		'}',
	);
}

/** What stands before each new item of a container that holds some already. */
function gapIn(text: string, items: readonly Item[], container: Span, style: Style): string {
	const [first, second] = items;
	if (first === undefined) return '';
	// Before the second item, since a list on one line pads its first differently.
	const from = second === undefined ? container.start + 1 : text.indexOf(',', first.end) + 1;
	const gap = text.slice(from, (second ?? first).start);
	return second === undefined && !/[\r\n]/.test(gap) ? (style.colon === '' ? '' : ' ') : gap;
}

/** A new item's text after `gap`: on one line where the item beside it is. */
function printedAfter(value: unknown, gap: string, beside: string, style: Style, spelled: Spelling | undefined): string {
	const indent = /[\r\n]([ \t]*)$/.exec(gap)?.[1];
	if (indent === undefined || (isFlat(value) && !/[\r\n]/.test(beside))) return inline(value, style, spelled);
	return printed(value, style, indent, spelled);
}

/**
 * What a container's items become: `kept` in their own order, each with what is
 * added straight after it, and what is added before all of them.
 */
interface Rearranged {
	kept: readonly boolean[];
	/** Added items as text without their gap, by the index they follow, -1 for the start. */
	added: ReadonlyMap<number, readonly string[]>;
}

/** Take items out of a container and put others in, commas and spacing included. */
function rearrange(items: readonly Item[], container: Span, gap: string, { kept, added }: Rearranged): Edit[] {
	const edits: Edit[] = [];
	const joined = (at: number): string => (added.get(at) ?? []).map((one) => `,${gap}${one}`).join('');
	const firstKept = kept.indexOf(true);
	const inside = { start: container.start + 1, end: container.end - 1 };
	if (firstKept === -1) {
		// Nothing stays, so what is added stands alone. The caller fills an empty one.
		return [{ ...inside, text: '' }];
	}
	const start = items[firstKept]?.start ?? inside.start;
	const before = (added.get(-1) ?? []).map((one) => `${one},${gap}`).join('');
	if (firstKept > 0 || before !== '') {
		edits.push({ start: items[0]?.start ?? start, end: start, text: before });
	}
	// Each kept item, then what follows it up to the next kept one.
	for (let at = firstKept; at !== -1; ) {
		const next = kept.indexOf(true, at + 1);
		const text = Array.from({ length: (next === -1 ? items.length : next) - at }, (_, step) => joined(at + step)).join('');
		const from = items[at]?.end ?? inside.end;
		const gone = (next === -1 ? items.length : next) - at > 1;
		if (gone && next === -1) edits.push({ start: from, end: items.at(-1)?.end ?? from, text });
		// The comma and the spacing before the next kept item stay as they were.
		else if (gone) edits.push({ start: from, end: items[next - 1]?.end ?? from, text });
		else if (text !== '') edits.push({ start: from, end: from, text });
		at = next;
	}
	return edits;
}

/** How much a value says: itself, and everything in it. */
function sizeOf(value: unknown): number {
	return isScalar(value) ? 1 : Object.values(value as object).reduce((sum: number, one) => sum + sizeOf(one), 1);
}

/**
 * How much of an old item stays if a new one is written over it, 0 where they are
 * two things: an id is never given another value. What one of the two says and
 * the other does not counts against it, so an item with a key no form shows is
 * not taken for its neighbour.
 */
function likeness(was: unknown, now: unknown): number {
	if (sameJson(was, now)) return 2 * sizeOf(now) + 2;
	if (!isObject(was) || !isObject(now)) return 1;
	if (typeof was.id === 'string' && typeof now.id === 'string' && was.id !== now.id) return 0;
	const keys = [...new Set([...Object.keys(was), ...Object.keys(now)])];
	const kept = keys.reduce((sum, key) => {
		if (!Object.hasOwn(was, key) || !Object.hasOwn(now, key)) return sum - 1;
		return sameJson(was[key], now[key]) ? sum + 2 * sizeOf(now[key]) : sum;
	}, 1);
	return Math.max(1, kept);
}

/**
 * Which items of one list are which of another, in order: the pairs that keep the
 * most of what is there. By place alone, one item taken out and the next changed
 * would write the second over the first, and every number in it again. Two items
 * that nothing here tells apart may still be taken for each other, unless the
 * caller knows `from` where each came.
 */
function pairsOf(was: readonly unknown[], now: readonly unknown[], from: readonly number[] | null): [number, number][] {
	const like = was.map((one, i) => now.map((other, j) => (from === null ? likeness(one, other) : Number(from[j] === i))));
	const most = Array.from({ length: was.length + 1 }, () => new Array<number>(now.length + 1).fill(0));
	const at = (i: number, j: number): number => most[i]?.[j] ?? 0;
	const paired = (i: number, j: number): number => {
		const kept = like[i]?.[j] ?? 0;
		return kept === 0 ? 0 : kept + at(i + 1, j + 1);
	};
	for (let i = was.length - 1; i >= 0; i--) {
		for (let j = now.length - 1; j >= 0; j--) {
			(most[i] as number[])[j] = Math.max(paired(i, j), at(i + 1, j), at(i, j + 1));
		}
	}
	const pairs: [number, number][] = [];
	for (let i = 0, j = 0; i < was.length && j < now.length; ) {
		if (paired(i, j) === at(i, j) && paired(i, j) > 0) pairs.push([i++, j++]);
		else if (at(i + 1, j) >= at(i, j + 1)) i++;
		else j++;
	}
	return pairs;
}

/** What turns the value at `span` into `now`, and touches nothing that stays. `spelled` is of `now`, for what is new in it. */
function editsFor(text: string, span: Span, now: unknown, style: Style, origins: Origins | null, spelled: Spelling | undefined): Edit[] {
	const was = JSON.parse(text.slice(span.start, span.end)) as unknown;
	if (sameJson(was, now)) return [];
	const whole = (): Edit[] => [{ ...span, text: printed(now, style, indentAt(text, span.start), spelled) }];

	if (isObject(was) && isObject(now)) {
		const members = membersOf(text, span);
		const kept = members.map(({ key }) => Object.hasOwn(now, key));
		if (!kept.includes(true)) return whole();
		const items = members.map(({ keyStart, end }) => ({ start: keyStart, end }));
		const gap = gapIn(text, items, span, style);
		const added = Object.keys(now)
			.filter((key) => !Object.hasOwn(was, key))
			.map((key) => {
				const indent = /[\r\n]([ \t]*)$/.exec(gap)?.[1];
				const own = spellingAt(spelled, key);
				const value = indent === undefined ? inline(now[key], style, own) : printed(now[key], style, indent, own);
				return `${JSON.stringify(key)}:${style.colon}${value}`;
			});
		return [
			...rearrange(items, span, gap, { kept, added: new Map([[members.length - 1, added]]) }),
			...members.flatMap((member, at) => {
				const last = !members.some(({ key }, later) => later > at && key === member.key);
				return kept[at] === true && last ? editsFor(text, member, now[member.key], style, origins, spellingAt(spelled, member.key)) : [];
			}),
		];
	}

	if (Array.isArray(was) && Array.isArray(now)) {
		const items = elementsOf(text, span);
		const gap = gapIn(text, items, span, style);
		const from = origins?.list === now ? origins.from : null;
		// One known to be an old item that others passed goes to its new place as it is written.
		const moved = (one: unknown, at: number): string => {
			const item = items[from?.[at] ?? -1];
			if (item === undefined) return printedAfter(one, gap, beside, style, spellingAt(spelled, at));
			const own = text.slice(item.start, item.end);
			return applied(own, editsFor(own, rootSpan(own), one, style, null, spellingAt(spelled, at)));
		};
		const kept = items.map(() => false);
		const added = new Map<number, string[]>();
		const nested: Edit[] = [];
		const beside = text.slice(items[0]?.start ?? 0, items[0]?.end ?? 0);
		let [before, next] = [-1, 0];
		for (const [oldAt, newAt] of [...pairsOf(was, now, from), [was.length, now.length] as const]) {
			const start = next;
			const between = (now as unknown[]).slice(start, newAt);
			if (between.length > 0) added.set(before, between.map((one, nth) => moved(one, start + nth)));
			if (oldAt < was.length) {
				kept[oldAt] = true;
				nested.push(...editsFor(text, items[oldAt] as Item, (now as unknown[])[newAt], style, origins, spellingAt(spelled, newAt)));
			}
			[before, next] = [oldAt, newAt + 1];
		}
		if (!kept.includes(true)) return whole();
		return [...rearrange(items, span, gap, { kept, added }), ...nested];
	}
	return whole();
}

function applied(text: string, edits: readonly Edit[]): string {
	return [...edits]
		.sort((left, right) => right.start - left.start || right.end - left.end)
		.reduce((held, edit) => held.slice(0, edit.start) + edit.text + held.slice(edit.end), text);
}

/** Changes one value of a text. `compendium-edit.ts` takes it as an argument to be checked against. */
export type Splice = (text: string, span: Span, now: unknown, origins?: Origins | null, spelled?: Spelling) => string;

/** `text` with the value at `span` turned into `now`, and every other character as it was. */
export const spliceValue: Splice = (text, span, now, origins = null, spelled) =>
	applied(text, editsFor(text, span, now, styleOf(text), origins, spelled));

/** What taking an element out of a list removed, so it can be put back where it was. */
export interface CutElement {
	text: string;
	/** Every character removed, its comma and spacing included. */
	cut: string;
	/** Where in the new text they go back. */
	at: number;
	/** The element's own characters. */
	element: string;
}

/** Take the element at `index` out of the list at `list`. */
export function cutElement(text: string, list: Span, index: number): CutElement | null {
	const items = elementsOf(text, list);
	const item = items[index];
	if (item === undefined) return null;
	const [before, after] = [items[index - 1], items[index + 1]];
	const gone: Span =
		after !== undefined
			? { start: item.start, end: after.start }
			: before !== undefined
				? { start: before.end, end: item.end }
				: { start: list.start + 1, end: list.end - 1 };
	return {
		text: text.slice(0, gone.start) + text.slice(gone.end),
		cut: text.slice(gone.start, gone.end),
		at: gone.start,
		element: text.slice(item.start, item.end),
	};
}

/** Put an element into the list at `list` after the one at `after`, -1 for first, exactly as written. */
export function insertElement(text: string, list: Span, after: number, element: string): string {
	const items = elementsOf(text, list);
	const style = styleOf(text);
	const [first] = items;
	if (first === undefined) {
		const indent = indentAt(text, list.start);
		const inside = style.eol === null ? element : `${style.eol}${indent}${style.unit}${element}${style.eol}${indent}`;
		return `${text.slice(0, list.start + 1)}${inside}${text.slice(list.end - 1)}`;
	}
	const gap = gapIn(text, items, list, style);
	const before = items[after];
	return before === undefined
		? `${text.slice(0, first.start)}${element},${gap}${text.slice(first.start)}`
		: `${text.slice(0, before.end)},${gap}${element}${text.slice(before.end)}`;
}

/** Add a value to the end of the list at `list`, laid out as the ones before it. */
export function appendElement(text: string, list: Span, value: unknown, spelled?: Spelling): string {
	const items = elementsOf(text, list);
	const style = styleOf(text);
	const last = items.at(-1);
	if (last === undefined) {
		return insertElement(text, list, -1, printed(value, style, indentAt(text, list.start) + style.unit, spelled));
	}
	const gap = gapIn(text, items, list, style);
	return insertElement(text, list, items.length - 1, printedAfter(value, gap, text.slice(last.start, last.end), style, spelled));
}

/** Add a small thing to the end of the list at `list`, on a line of its own, where the ones before it are written so or there are none. */
export function appendLine(text: string, list: Span, value: unknown, spelled?: Spelling): string {
	const items = elementsOf(text, list);
	const last = items.at(-1);
	if (last !== undefined && /[\r\n]/.test(text.slice(last.start, last.end))) return appendElement(text, list, value, spelled);
	return insertElement(text, list, items.length - 1, inline(value, styleOf(text), spelled));
}

/** A value as a new file holds it: two spaces a step, and a last line break. */
export function newJson(value: unknown, spelled?: Spelling): string {
	return `${printed(value, { eol: '\n', unit: '  ', colon: ' ' }, '', spelled)}\n`;
}
