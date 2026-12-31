/*
 * The stylesheet read as rules, for a test that holds one to what it may reach. Crude
 * by design: a real parser would be a dependency, and this file's own CSS is all it reads.
 */

export interface Rule {
	/** Every at-rule prelude the rule sits inside, outermost first. */
	context: string[];
	selector: string;
	body: string;
}

/** Every style rule in the file, with the at-rules around it. */
export function rules(text: string): Rule[] {
	const found: Rule[] = [];
	const walk = (from: number, to: number, context: string[]): void => {
		let at = from;
		while (at < to) {
			const open = text.indexOf('{', at);
			if (open === -1 || open >= to) return;
			const prelude = text.slice(at, open).replace(/^[\s;}]+/, '').trim();
			// The matching brace, counting nesting.
			let depth = 1;
			let close = open + 1;
			while (depth > 0 && close < to) {
				const char = text[close];
				if (char === '{') depth += 1;
				else if (char === '}') depth -= 1;
				close += 1;
			}
			const inner = text.slice(open + 1, close - 1);
			if (prelude.startsWith('@')) {
				walk(open + 1, close - 1, [...context, prelude]);
			} else {
				found.push({ context, selector: prelude, body: inner.trim() });
			}
			at = close;
		}
	};
	walk(0, text.length, []);
	return found;
}

/**
 * A rule's selector list, one selector each, whitespace collapsed.
 *
 * Split on the commas outside parentheses only, because
 * `:not(.sheetsmith-sr-only, .sheetsmith-card-note)` is one selector with a
 * comma inside it, and a split on every comma would
 * read it as two halves of nothing.
 */
export function selectorList(selector: string): string[] {
	const found: string[] = [];
	let depth = 0;
	let from = 0;
	for (let at = 0; at <= selector.length; at++) {
		const char = selector[at];
		if (char === '(') depth += 1;
		else if (char === ')') depth -= 1;
		else if ((char === ',' && depth === 0) || at === selector.length) {
			const one = selector.slice(from, at).trim().replace(/\s+/g, ' ');
			if (one !== '') found.push(one);
			from = at + 1;
		}
	}
	return found;
}

/**
 * (ids, classes and attributes and pseudo-classes, types) of one selector, as
 * CSS weighs it: `:not()`, `:is()` and `:has()` weigh their heaviest argument
 * and not themselves, and `:where()` weighs nothing. Counted naively they read
 * as a pseudo-class each plus their argument, which put
 * `.a .b:not(:focus):not(:placeholder-shown)` at (0,6,0) against (0,4,0).
 */
export function specificity(selector: string): [number, number, number] {
	let rest = selector;
	const total: [number, number, number] = [0, 0, 0];
	// Take each functional pseudo-class out, innermost-agnostic: its argument
	// list is read by balanced parentheses and weighed recursively.
	for (;;) {
		const match = /:(not|is|has|where)\(/.exec(rest);
		if (match === null) break;
		const open = match.index + match[0].length;
		let depth = 1;
		let close = open;
		while (depth > 0 && close < rest.length) {
			if (rest[close] === '(') depth += 1;
			else if (rest[close] === ')') depth -= 1;
			close += 1;
		}
		const argument = rest.slice(open, close - 1);
		if (match[1] !== 'where') {
			const heaviest = selectorList(argument)
				.map((one) => specificity(one.replace(/^[>+~]\s*/, '')))
				.reduce<[number, number, number]>((a, b) => (heavier(b, a) ? b : a), [0, 0, 0]);
			total[0] += heaviest[0];
			total[1] += heaviest[1];
			total[2] += heaviest[2];
		}
		rest = rest.slice(0, match.index) + ' ' + rest.slice(close);
	}
	const bare = rest.replace(/::[\w-]+/g, ' ');
	const ids = (bare.match(/#[\w-]+/g) ?? []).length;
	const classes =
		(bare.match(/\.[\w-]+/g) ?? []).length +
		(bare.match(/\[[^\]]*\]/g) ?? []).length +
		(bare.match(/:(?!:)[\w-]+/g) ?? []).length;
	const types = bare
		.replace(/\[[^\]]*\]/g, ' ')
		.split(/[\s>+~]+/)
		.filter((one) => /^[a-z]/i.test(one)).length;
	return [ids + total[0], classes + total[1], types + total[2]];
}

/** Whether `a` beats `b` on weight alone. */
export const heavier = (a: [number, number, number], b: [number, number, number]) =>
	a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2];
