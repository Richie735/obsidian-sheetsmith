/*
 * The modifier parts each character note on a layout holds, read the way the
 * sheet's hosts read a note, and how many of those notes would not read
 * (`docs/features/undeclared-modifier-report.md` §5).
 *
 * **One walk for the three reports that read notes report-only**: an id rename's
 * (`id-rename-report.ts`, which notes still read the old id), the modifier
 * report's (`undeclared-modifier-report.ts`, which names the notes enrol in) and
 * a field change's (`field-readers.ts`, which modifiers read the field).
 * Extracted at the second consumer rather than the third, because what the
 * walk holds is mostly policy — which notes count, which count as unreadable,
 * which sections are skipped — and `docs/PATTERNS.md` §1 says a policy climbs
 * in one step: two copies of the `certain` rule could only be tested for still
 * agreeing.
 *
 * **Component-agnostic, and it writes nothing.** Each note is read through
 * `parseCharacter`, each modifier-scoping component's section is found by its
 * label, and the component's own `read` and `scopeModifiers` are called with
 * the inert resolver `noteCandidates` uses, which reads every part's own text
 * and evaluates nothing. So the walk never learns a component's storage, and
 * no note is opened for writing.
 *
 * Beside `layout-notes.ts`, whose candidates it reads, for that module's
 * reason: it reads `app.vault` and `app.metadataCache`, which Constraint 5
 * keeps out of `parse/` and `formula/`.
 */

import { App } from 'obsidian';
import { getComponent } from './components';
import { layoutCandidates } from './layout-notes';
import { getSection, parseCharacter } from './parse/character';
import { Layout } from './parse/layout';
import {
	ComponentConfig,
	ComponentDefinition,
	FieldResolver,
	isContainer,
	ModifierPush,
} from './types';
import { walkLayout } from './view/grid-cells';

/**
 * A component on the layout whose cells push modifier parts. Not
 * `formula/modifier-definitions.ts`' `PartSource`, which is what one part
 * resolved to; this is a component parts are read out of.
 */
export interface PushingComponent {
	config: ComponentConfig;
	component: ComponentDefinition;
}

/** What one note's modifier cells push, per component. */
export interface NoteParts {
	/** The note's vault path, which the notes are ordered by. */
	path: string;
	/** The note's basename, which a report names it by. */
	name: string;
	/** Every source whose section the note holds and its component would read. */
	groups: readonly { source: PushingComponent; pushes: readonly ModifierPush[] }[];
}

/** Every note on the layout, in vault-path order, and how many would not read. */
export interface LayoutNoteParts {
	notes: readonly NoteParts[];
	/** Notes whose frontmatter named the layout exactly and that would not read. */
	unreadable: number;
}

/** The components of `layout` whose cells push modifier parts, in walk order. */
function pushingComponents(layout: Layout): PushingComponent[] {
	const found: PushingComponent[] = [];
	for (const { config } of walkLayout(layout.components)) {
		const component = getComponent(config.type);
		if (component === undefined || isContainer(component)) continue;
		if (component.scopeModifiers === undefined) continue;
		found.push({ config, component });
	}
	return found;
}

/**
 * The modifier parts every note naming `layoutName` holds. Read only: no note
 * is opened for writing.
 */
export async function layoutNoteParts(
	app: App,
	layout: Layout,
	layoutName: string,
): Promise<LayoutNoteParts> {
	const inert: FieldResolver = () => null;
	const sources = pushingComponents(layout);
	const notes: NoteParts[] = [];
	let unreadable = 0;
	// Nothing on the layout pushes a part, so no note can hold one: read none.
	if (sources.length === 0) return { notes, unreadable };
	for (const { file, certain } of layoutCandidates(app, layoutName)) {
		const groups: NoteParts['groups'][number][] = [];
		try {
			const note = parseCharacter(await app.vault.read(file));
			if (note.layoutName !== layoutName) continue;
			for (const source of sources) {
				const { config, component } = source;
				const section = getSection(note, config.label);
				if (section === undefined) continue;
				const result = component.read(section.body, config);
				// A section the component refuses is the sheet's to report, and it
				// publishes nothing there, so it holds no part to count.
				if (!result.ok) continue;
				const pushes = component.scopeModifiers?.(result.data, config)?.(inert) ?? [];
				groups.push({ source, pushes });
			}
		} catch {
			// The migration's rule: only a note whose frontmatter named this
			// layout exactly is worth reporting as unread. One admitted as
			// undecidable might belong to anyone.
			if (certain) unreadable += 1;
			continue;
		}
		notes.push({ path: file.path, name: file.basename, groups });
	}
	notes.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
	return { notes, unreadable };
}
