/*
 * How a JSON text spells its numbers, which `JSON.parse` does not say
 * (`docs/features/compendium-entry-editor.md`, **Writing one thing**, **Q2**).
 *
 * `2.0` and `2` are one value once parsed, and so are two numbers of twenty
 * digits. So comparing what two texts say cannot see that a number was printed
 * again, and a number made text out of its value may be another number. This
 * reads a text with each number as its own characters.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import { Origins, sameJson, Span, stringEnd, valueEnd } from './json-splice';

/** What marks a number read as text. */
const NUMBER = '\u0000';

/**
 * Where each number of a valid JSON text is. By hand, since a pattern that passes
 * over a whole string runs out of stack on one of a few million characters.
 */
function* numbersIn(text: string): Generator<Span> {
	for (let at = 0; at < text.length; ) {
		const char = text[at] as string;
		if (char === '"') at = stringEnd(text, at);
		else if (char === '-' || (char >= '0' && char <= '9')) {
			const end = valueEnd(text, at);
			yield { start: at, end };
			at = end;
		} else at++;
	}
}

/** A valid JSON text, read with its numbers as they are spelled. */
export function spelled(text: string): unknown {
	const pieces: string[] = [];
	let from = 0;
	for (const { start, end } of numbersIn(text)) {
		pieces.push(text.slice(from, start), `"\\u0000${text.slice(start, end)}"`);
		from = end;
	}
	return JSON.parse(pieces.join('') + text.slice(from)) as unknown;
}

/** The same, or null where every number is spelled as its value is printed, which is most files. */
export function spelledNumbers(text: string): unknown {
	for (const { start, end } of numbersIn(text)) {
		const number = text.slice(start, end);
		if (String(Number(number)) !== number) return spelled(text);
	}
	return null;
}

/** A number's own characters, out of a text read this way, or null where it is none. */
export function numberText(value: unknown): string | null {
	return isNumber(value) ? value.slice(1) : null;
}

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const isNumber = (value: unknown): value is string => typeof value === 'string' && value.startsWith(NUMBER);

const keysOf = (value: object): string => JSON.stringify(Object.keys(value).sort());

/** Whether an item of a list may be `was`, changed or not. An id tells, and what it has keys for otherwise. */
function mayBe(was: unknown, now: unknown): boolean {
	if (!isObject(was) || !isObject(now)) return isNumber(was) && isNumber(now) && !keeps(was, now, null);
	return typeof now.id === 'string' ? was.id === now.id : keysOf(was) === keysOf(now);
}

/** What is left of two lists once each item that is the same in both is taken out of both, one for one. */
function without(was: readonly unknown[], now: readonly unknown[]): [unknown[], unknown[]] {
	const count = new Map<string, number>();
	for (const one of now) count.set(JSON.stringify(one), (count.get(JSON.stringify(one)) ?? 0) + 1);
	const same = new Map<string, number>();
	const olds = was.filter((one) => {
		const key = JSON.stringify(one);
		const left = (count.get(key) ?? 0) - (same.get(key) ?? 0);
		if (left > 0) same.set(key, (same.get(key) ?? 0) + 1);
		return left <= 0;
	});
	const news = now.filter((one) => {
		const key = JSON.stringify(one);
		const left = same.get(key) ?? 0;
		if (left > 0) same.set(key, left - 1);
		return left <= 0;
	});
	return [olds, news];
}

/**
 * Whether no item of a list was printed again. **One old item is one new item at
 * most**, so of two that both look like it, the one it is not is new, and a new
 * number is spelled as it likes. What stays unpaired on both sides and looks alike
 * but for its numbers' spelling is taken for one that was printed again.
 */
function keepsItems(was: readonly unknown[], now: readonly unknown[], origins: Origins | null): boolean {
	if (origins?.list === now) return now.every((one, at) => keeps(was[origins.from[at] ?? -1], one, null));
	const [olds, news] = without(was, now);
	const taken = new Map<number, number>();
	const pair = (at: number, tried: Set<number>): boolean =>
		olds.some((old, index) => {
			if (tried.has(index) || !isObject(old) || !mayBe(old, news[at]) || !keeps(old, news[at], origins)) return false;
			tried.add(index);
			const held = taken.get(index);
			if (held !== undefined && !pair(held, tried)) return false;
			taken.set(index, at);
			return true;
		});
	const alone = news.filter((_, at) => !pair(at, new Set()));
	return !alone.some((one) => olds.some((old, index) => !taken.has(index) && mayBe(old, one)));
}

function keeps(was: unknown, now: unknown, origins: Origins | null): boolean {
	if (isNumber(was) && isNumber(now)) return was === now || Number(was.slice(1)) !== Number(now.slice(1));
	if (Array.isArray(was) && Array.isArray(now)) return keepsItems(was, now, origins);
	if (!isObject(was) || !isObject(now) || sameJson(was, now)) return true;
	return Object.keys(now).every((key) => !Object.hasOwn(was, key) || keeps(was[key], now[key], origins));
}

/** Which item of a list each item of the changed one is, -1 where it is new, and the keys and places that lead to it. */
export interface KnownItems {
	way: readonly (string | number)[];
	from: readonly number[];
}

/**
 * Whether every number of `was` that `now` still has is spelled the same. Both are
 * valid JSON. Items that are `known` are held to the one each is, and to no other.
 */
export function keepsNumbers(was: string, now: string, known: KnownItems | null = null): boolean {
	const after = spelled(now);
	const list = known?.way.reduce<unknown>((held, step) => (held as Record<string | number, unknown>)[step], after);
	return keeps(spelled(was), after, known === null ? null : { list, from: known.from });
}
