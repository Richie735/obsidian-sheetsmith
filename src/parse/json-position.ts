/*
 * Where in a layout's text something is: the first character that stops it
 * being JSON, and the start of the value a JSON path names
 * (`docs/features/layout-json-view.md` §6).
 *
 * **Not read off the engine's message, by the owner's ruling.** V8 says
 * `at position 42 (line 3 column 5)`; WebKit, which is Obsidian on iOS, says
 * `JSON Parse error: Expected '}'` and nothing else. A line scraped from the
 * message would vanish on exactly the phone where the JSON view is the only way
 * to repair a layout, so this walks the text itself and agrees with every
 * engine because it asks none of them. The *message* stays the engine's
 * (`parseLayout`); only the position is this module's.
 *
 * **A validating walk, not a second parser.** It builds no values: it checks
 * the grammar of RFC 8259 as `JSON.parse` does and remembers offsets. Where it
 * and the engine could disagree — a number or a string escape this reads more
 * loosely — the worst outcome is a diagnostic placed on the wrong character of
 * a text the engine already refused, never a text refused that the engine
 * accepts, since `parseLayout` is what decides.
 *
 * Pure, and imports nothing (Constraint 5).
 */

import type { JsonPath } from './layout';

/** A refusal inside the walk, carrying the offset it stopped at. */
class Stop extends Error {
	constructor(readonly offset: number) {
		super(`Not JSON at offset ${offset}`);
		this.name = 'Stop';
	}
}

/** The walk over one text, with an optional path to report the start of. */
class Walk {
	private at = 0;
	/** Where the value at `target` begins, once the walk has passed it. */
	found: number | null = null;

	constructor(
		private readonly text: string,
		private readonly target: JsonPath | null,
	) {}

	/** Walk the whole text; throws `Stop` at the first character that is not JSON. */
	run(): void {
		this.space();
		this.value([]);
		this.space();
		if (this.at < this.text.length) throw new Stop(this.at);
	}

	private space(): void {
		while (this.at < this.text.length && ' \t\n\r'.includes(this.text[this.at] ?? '')) {
			this.at++;
		}
	}

	private value(path: (string | number)[]): void {
		if (this.matches(path)) this.found = this.at;
		const char = this.text[this.at];
		if (char === '{') this.object(path);
		else if (char === '[') this.array(path);
		else if (char === '"') this.string();
		else if (char === '-' || (char !== undefined && char >= '0' && char <= '9')) this.number();
		else if (this.word('true') || this.word('false') || this.word('null')) return;
		else throw new Stop(this.at);
	}

	private matches(path: (string | number)[]): boolean {
		const target = this.target;
		if (target === null || this.found !== null || target.length !== path.length) return false;
		return target.every((part, index) => part === path[index]);
	}

	private word(literal: string): boolean {
		if (!this.text.startsWith(literal, this.at)) return false;
		this.at += literal.length;
		return true;
	}

	private object(path: (string | number)[]): void {
		this.at++;
		this.space();
		if (this.text[this.at] === '}') {
			this.at++;
			return;
		}
		for (;;) {
			this.space();
			if (this.text[this.at] !== '"') throw new Stop(this.at);
			const keyStart = this.at;
			this.string();
			const key = JSON.parse(this.text.slice(keyStart, this.at)) as string;
			this.space();
			if (this.text[this.at] !== ':') throw new Stop(this.at);
			this.at++;
			this.space();
			this.value([...path, key]);
			const end = this.at;
			this.space();
			const next = this.text[this.at];
			if (next === ',') {
				this.at++;
				continue;
			}
			if (next === '}') {
				this.at++;
				return;
			}
			throw this.missingSeparator(end);
		}
	}

	private array(path: (string | number)[]): void {
		this.at++;
		this.space();
		if (this.text[this.at] === ']') {
			this.at++;
			return;
		}
		for (let index = 0; ; index++) {
			this.space();
			this.value([...path, index]);
			const end = this.at;
			this.space();
			const next = this.text[this.at];
			if (next === ',') {
				this.at++;
				continue;
			}
			if (next === ']') {
				this.at++;
				return;
			}
			throw this.missingSeparator(end);
		}
	}

	/**
	 * A value followed by something that is neither a comma nor the closer: the
	 * engine's "Expected ',' or '}' after property value" and its array twin.
	 *
	 * **Placed where the comma belongs, just after the value**, not on the
	 * token the walk ran into. A comma left off the end of line 2 is noticed
	 * on line 3's first key, and the message line, the marked line number and
	 * the underline all said line 3, while the author's fix is on line 2. Where
	 * the text simply ends, an object never closed, it stays at the end.
	 */
	private missingSeparator(end: number): Stop {
		return new Stop(this.at >= this.text.length ? this.at : end);
	}

	private string(): void {
		this.at++;
		while (this.at < this.text.length) {
			const char = this.text[this.at] ?? '';
			if (char === '"') {
				this.at++;
				return;
			}
			// A raw control character is not allowed inside a JSON string, a line
			// break included: the unclosed string stops at its own line's end.
			if (char < ' ') throw new Stop(this.at);
			if (char === '\\') {
				const escape = this.text[this.at + 1] ?? '';
				if ('"\\/bfnrt'.includes(escape) && escape !== '') this.at += 2;
				else if (escape === 'u' && /^[0-9a-fA-F]{4}$/.test(this.text.slice(this.at + 2, this.at + 6))) {
					this.at += 6;
				} else throw new Stop(this.at);
				continue;
			}
			this.at++;
		}
		throw new Stop(this.at);
	}

	private number(): void {
		const match = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(
			this.text.slice(this.at),
		);
		if (match === null) throw new Stop(this.at);
		this.at += match[0].length;
	}
}

/**
 * The offset of the first character that stops `text` being JSON, or null
 * where it is JSON. The end of the text where it stops early (an object never
 * closed), and 0 for an empty text.
 */
export function syntaxErrorOffset(text: string): number | null {
	try {
		new Walk(text, null).run();
		return null;
	} catch (error) {
		if (error instanceof Stop) return error.offset;
		throw error;
	}
}

/**
 * Where the value `path` names begins in `text`, or null where the text is
 * not JSON before reaching it, or holds nothing there. The opening brace of an
 * object, the quote of a string.
 */
export function pathOffset(text: string, path: JsonPath): number | null {
	const walk = new Walk(text, path);
	try {
		walk.run();
	} catch (error) {
		if (!(error instanceof Stop)) throw error;
	}
	return walk.found;
}

/** The 1-based line `offset` falls on. */
export function lineAt(text: string, offset: number): number {
	let line = 1;
	const end = Math.min(offset, text.length);
	for (let index = 0; index < end; index++) if (text[index] === '\n') line++;
	return line;
}

/**
 * `message` without the position V8 appends to a `JSON.parse` refusal, ` in
 * JSON at position 41 (line 3 column 2)`, ended with a full stop. WebKit
 * appends none, so without this the message line read differently on a desktop
 * and an iPhone, and cost a wrapped line at a phone's width saying again the
 * line the message line already leads with.
 */
export function withoutEnginePosition(message: string): string {
	const stripped = message.replace(
		/,?\s*(?:in JSON\s+)?at position \d+(?:\s*\(line \d+ column \d+\))?\s*\.?$/,
		'',
	);
	if (stripped === message) return message;
	return /[.!?]$/.test(stripped) ? stripped : `${stripped}.`;
}
