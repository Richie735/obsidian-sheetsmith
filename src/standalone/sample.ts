/*
 * One component as a sample: its layout entry and the section body a character
 * note would hold for it. The harness's samples and the documentation site's
 * page-owned samples both take this shape (`docs/features/user-docs-site.md`).
 */

import type { ComponentConfig } from '../types';

export interface Sample {
	config: ComponentConfig;
	/** Section body as it would appear in a character note. */
	body: string | null;
	/**
	 * Section bodies for the components inside this one, by component id.
	 *
	 * A container has no section of its own, and its children's sections are
	 * ordinary `##` headings in the same flat note — so they are keyed by id
	 * here for the reason the harness keys everything else by id: a layout edit
	 * must never lose a stored value.
	 */
	children?: Record<string, string | null>;
}
