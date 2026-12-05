/*
 * The shape every documentation page's samples take.
 *
 * A page owns its samples (`docs/features/user-docs-site.md`, model question
 * 2): the live example, the layout block and the note block are all drawn from
 * one `Example`, so the three cannot show a reader three different things. The
 * samples themselves are the harness's `Sample`, a config and the section body a
 * character note would hold for it.
 */

import type { ModifierDefinition } from '../../src/types';
import type { Sample } from '../../src/standalone/sample';

/** One small layout a page draws live and prints as its two code blocks. */
export interface Example {
	/** The layout's name, which the note's frontmatter names. */
	layoutName: string;
	/** The layout's grid width, set so the documented card sits like a real one. */
	columns: number;
	/**
	 * The layout's reset triggers, where the example binds any. The layout block
	 * prints them; the example draws no rest button, because the sheet view draws
	 * the trigger bar and `src/standalone/` does not.
	 */
	triggers?: string[];
	/** The layout's function library, where the example needs one. */
	functions?: string[];
	/**
	 * The layout's modifier definitions, where a row of the example names one
	 * rather than spelling its change in the cell.
	 */
	modifiers?: ModifierDefinition[];
	/** Every component in the layout, with what the note stores for it. */
	samples: Sample[];
	/**
	 * The id of the component the page documents, highlighted in the layout
	 * block. A component page's example always names one, which
	 * `samples.test.ts` holds to the page's type. A guide example names one only
	 * where a single entry is its subject; a recipe or the formula sheet, whose
	 * subject is the whole small layout, highlights nothing.
	 */
	documented?: string;
	/**
	 * The pictures the note embeds, from the embed's target as the note names it
	 * (`Portrait.png`, the spelling a reader's vault would hold) to the file's
	 * path under `site/public/`. The live example answers a component's
	 * `resource` from this map and from nothing else, so a picture comes from the
	 * site's own origin and no request leaves it.
	 */
	pictures?: Readonly<Record<string, string>>;
}

/** A name the documented component publishes, as its page lists it. */
export interface PublishedName {
	/** The name a formula writes, as it reads on the primary example. */
	name: string;
	/** What it is, in a reader's words. */
	meaning: string;
	/** What it is worth on the primary example, which a test resolves. Text where the name is text. */
	value: number | boolean | string;
}

/** Everything one component page draws from. */
export interface ComponentPage {
	/** The registered type the page documents. */
	type: string;
	/** The page's examples by name, the primary first. */
	examples: Readonly<Record<string, Example>>;
	/**
	 * The names the page lists under "Names other cards can read". Empty exactly
	 * when the component publishes nothing, which `draw.test.ts` holds to its
	 * declaring no `scopeValues`.
	 */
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
