/*
 * The shape every documentation page's samples take.
 *
 * A page owns its samples (`docs/features/user-docs-site.md`, model question
 * 2): the live example, the layout block and the note block are all drawn from
 * one `Example`, so the three cannot show a reader three different things. The
 * samples themselves are the harness's `Sample`, a config and the section body a
 * character note would hold for it.
 */

import type { Sample } from '../../src/standalone/sample';

/** One small layout a page draws live and prints as its two code blocks. */
export interface Example {
	/** The layout's name, which the note's frontmatter names. */
	layoutName: string;
	/** The layout's grid width, set so the documented card sits like a real one. */
	columns: number;
	/** The layout's function library, where the example needs one. */
	functions?: string[];
	/** Every component in the layout, with what the note stores for it. */
	samples: Sample[];
	/** The id of the component the page documents, highlighted in the layout block. */
	documented: string;
}

/** A name the documented component publishes, as its page lists it. */
export interface PublishedName {
	/** The name a formula writes, as it reads on the primary example. */
	name: string;
	/** What it is, in a reader's words. */
	meaning: string;
	/** What it is worth on the primary example, which a test resolves. */
	value: number | boolean;
}

/** Everything one component page draws from. */
export interface ComponentPage {
	/** The registered type the page documents. */
	type: string;
	/** The page's examples by name, the primary first. */
	examples: Readonly<Record<string, Example>>;
	/** The names the page lists under "Names other cards can read". */
	published: readonly PublishedName[];
	/**
	 * Defaults no config field spec carries, by key, as the settings table
	 * writes them. `ConfigFieldSpec.default` is typed for booleans only, so a
	 * number's default lives here until the contract grows one
	 * (`docs/BACKLOG.md`). A test holds each entry to a key with no derivable
	 * default, and to the component treating absence as this value.
	 */
	defaults: Readonly<Record<string, string>>;
}

/** The first example on a page, which the names and the title line are about. */
export function primaryExample(page: ComponentPage): Example {
	const first = Object.values(page.examples)[0];
	if (first === undefined) throw new Error(`The ${page.type} page has no example.`);
	return first;
}
