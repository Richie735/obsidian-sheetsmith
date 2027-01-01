/*
 * How a sentence the author reads presents a list of names: quoted as an
 * English series, and — past a bound — counted rather than named at all. Both
 * are one question, how many names a sentence can carry and in what form, so
 * the series and the point where it stops being worth spelling live together.
 * A modifier definition's report, the layout editor's depth refusal, a paste's
 * notice, the kept-section report (`section-adoption.ts`), the id rename's
 * notice (`id-rename-report.ts`) and the undeclared modifier report
 * (`undeclared-modifier-report.ts`) all name several things at once, and one
 * module keeps them agreeing, down to what an empty list reads as and how long
 * a list may be before it is counted.
 */

import { grouped } from '../ui/noun-in-sentence';

/**
 * How many names a sentence spells out before it counts them instead: past this,
 * a `Notice` naming each is a paragraph nobody reads to the end.
 */
const NAMED_AT_MOST = 5;

/**
 * Whether a list is too long to name, so the sentence counts it instead.
 *
 * **The comparison, not only the number**, on `docs/PATTERNS.md` §1's rule to
 * share the application: three sentences in two modules make this choice (what
 * a paste depends on, which keys a configuration paste left, which kept sections
 * a paste now shows), and each spelled `length > NAMED_AT_MOST` itself. What each
 * one then *says* in either branch is its own sentence and stays with it,
 * except where two sentences say the same thing in both branches, which
 * `namedOrCounted` below shares.
 */
export function tooManyToName(names: readonly unknown[]): boolean {
	return names.length > NAMED_AT_MOST;
}

/**
 * A count of notes followed by the notes it counts: `<counted>: a, b` while
 * the list is short enough to name, and `<counted>, among them a, b, c, d and
 * e` past the bound, naming the first few. No full stop, since what follows is
 * each sentence's own.
 *
 * **The application, not only the bound** (`docs/PATTERNS.md` §1): the id
 * rename's notice and the undeclared modifier report
 * (`id-rename-report.ts`, `undeclared-modifier-report.ts`) both make exactly
 * this choice, and each spelled both branches itself. `counted` is theirs, so
 * the count's own words stay with the sentence that says them.
 */
export function namedOrCounted(counted: string, names: readonly string[]): string {
	return tooManyToName(names)
		? `${counted}, among them ${series(names.slice(0, NAMED_AT_MOST))}`
		: `${counted}: ${names.join(', ')}`;
}

/**
 * The names as a series, or past the bound the first few and how many more there
 * are: `a, b, c, d, e and 3 more`. For a list whose names the reader needs, where
 * a count alone would not do. A sentence that is short on room says its own bound.
 */
export function firstFew(names: readonly string[], atMost = NAMED_AT_MOST): string {
	return names.length > atMost ? `${names.slice(0, atMost).join(', ')} and ${grouped(names.length - atMost)} more` : series(names);
}

/** Quote a list as an English series: `"a"`, `"a" and "b"`, `"a", "b" and "c"`; `''` for none. */
export function spelled(names: readonly string[]): string {
	return series(names.map((name) => `"${name}"`));
}

/**
 * The same series with no quotes, for names that are the layout's own words
 * rather than keys — a trigger reads `The Short rest and Long rest resets`, the
 * way the confirmation writes `Apply Short rest?`.
 */
export function series(names: readonly string[]): string {
	if (names.length <= 1) return names.join('');
	return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * What a scan says about the notes it could not read, with no closing stop:
 * `1 character note could not be read and was left alone`, or `could not be saved`
 * where the vault refused the write.
 *
 * **One clause for every notice that scans notes**, a rename's, its Undo's and
 * the two reports' (`id-rename-report.ts`, `undeclared-modifier-report.ts`),
 * which each end on it in their own punctuation. A
 * clause both say is a policy, so it is shared rather than spelled twice
 * (`docs/PATTERNS.md` §1).
 */
export function unreadableClause(count: number, what: 'read' | 'saved' = 'read'): string {
	return `${count} character ${count === 1 ? 'note' : 'notes'} could not be ${what} and ${
		count === 1 ? 'was' : 'were'
	} left alone`;
}
