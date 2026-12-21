/*
 * Which modifier names the character notes on a layout enrol in, and the lines
 * the layout editor's Modifiers report says about the ones the layout does not
 * declare (`docs/features/undeclared-modifier-report.md`, GitHub issue #7).
 *
 * **It writes nothing, ever.** SPEC §10 rules that a renamed or deleted
 * modifier definition leaves every enrolment where it is, and the sheet already
 * reports such a part per record: `zap-off`, and a tooltip sending the author to
 * the layout editor. This is the editor's half of that sentence: it names the
 * notes, for the author to open by hand, and never offers to rewrite one.
 *
 * **Every named enrolment is collected, not only the undeclared ones.** The
 * editor keeps the result for as long as it shows the file and subtracts the
 * declared names at each render, so a rename, an add or an undo shows its
 * effect on the next paint without reading a note again.
 *
 * **"Declared" is the sheet's own table**, handed in by the caller as the keys
 * of `definitionTable(parseModifierDefinitions(…).definitions)`, and a name is
 * read off a part by `enrolledName`, the lookup `resolveEnrolments` makes. So the
 * report and the sheet cannot disagree about which names are unknown.
 *
 * Beside `id-rename-report.ts`, and walking the notes through the same
 * `layout-note-parts.ts`, for that module's reason: it reads `app.vault`, which
 * Constraint 5 keeps out of `parse/` and `formula/`.
 */

import { App } from 'obsidian';
import { unreadableClause } from './component-rename-migration';
import { enrolledName } from './formula/modifier-definitions';
import { layoutNoteParts } from './layout-note-parts';
import { Layout } from './parse/layout';
import { namedOrCounted } from './parse/spelled';

/** What a scan of a layout's notes found. */
export interface NoteEnrolments {
	/**
	 * Each name a modifier cell enrols in, to the basenames of the notes holding
	 * it in vault-path order, each note once however often it names it.
	 */
	enrolled: ReadonlyMap<string, readonly string[]>;
	/** Notes whose frontmatter named the layout exactly and that would not read. */
	unreadable: number;
}

/**
 * The names every note naming `layoutName` enrols in. Read only: no note is
 * opened for writing.
 */
export async function notesEnrolling(
	app: App,
	layout: Layout,
	layoutName: string,
): Promise<NoteEnrolments> {
	const { notes, unreadable } = await layoutNoteParts(app, layout, layoutName);
	const enrolled = new Map<string, string[]>();
	for (const note of notes) {
		const names = new Set<string>();
		for (const { pushes } of note.groups) {
			for (const push of pushes) {
				const name = enrolledName(push.part);
				if (name !== null) names.add(name);
			}
		}
		// The notes arrive in vault-path order, so appending keeps each list in it.
		for (const name of names) {
			const holders = enrolled.get(name);
			if (holders === undefined) enrolled.set(name, [note.name]);
			else holders.push(note.name);
		}
	}
	return { enrolled, unreadable };
}

/**
 * The report's lines for the names the notes enrol in and `declared` does not
 * hold, sorted by name in code-unit order so a run is stable, then the
 * unreadable notes' line where there are any.
 *
 * **Each sentence opens with the sheet's own clause** (`modifierOutcomeText`'s
 * `"<name>" is not a modifier this layout declares`), so the author recognizes
 * the words that sent them here; `undeclared-modifier-report.test.ts` fails if
 * the two open differently. Literals here rather than in `src/en.ts`: each has
 * one site and an expression in it (`docs/PATTERNS.md` §1).
 *
 * **The naming rule is `namedOrCounted`'s**, which the id rename's notice
 * shares: every note up to the cap, past it a count and a few *among them*. "In
 * modifier cells" is that notice's clause too, for its reason: nothing else a
 * note holds was read. And no line ever says a vault is clear.
 *
 * **The count is held to its noun** (`docs/UI.md` §9's rule for the snapshot
 * meta): `6 character notes` is joined by no-break spaces, so a narrow pane
 * never ends a line on the bare number. The notes' names are not: a basename
 * is as long as its author made it, and the problem line sets no
 * `overflow-wrap`, so a name bound whole would push past a 380px pane rather
 * than wrap.
 */
export function undeclaredLines(
	enrolments: NoteEnrolments,
	declared: { has(name: string): boolean },
): string[] {
	const lines: string[] = [];
	const undeclared = [...enrolments.enrolled.keys()]
		.filter((name) => !declared.has(name))
		.sort();
	for (const name of undeclared) {
		const notes = enrolments.enrolled.get(name) ?? [];
		const one = notes.length === 1;
		const counted = `"${name}" is not a modifier this layout declares, and ${notes.length}\u00a0character\u00a0${
			one ? 'note names' : 'notes name'
		} it in modifier cells`;
		lines.push(
			`${namedOrCounted(counted, notes)}. Add a modifier with that name, or change ${
				one ? 'that note' : 'those notes'
			} by hand.`,
		);
	}
	if (enrolments.unreadable > 0) lines.push(`${unreadableClause(enrolments.unreadable)}.`);
	return lines;
}
