import { describe, expect, it } from 'vitest';
import { getComponent, listComponentTypes, paletteEntries } from '.';
import { modifierFootnote, ROW_VALUE_NOTE } from '../editor/list-fields';
import { RESETS_ON_DESC, TEMP_CLEAR_DESC } from '../editor/reset-field';
import { TRIGGER_LIST_DESC } from '../editor/trigger-list-field';
import type { ConfigFieldSpec } from '../types';

/*
 * The help text a layout author reads: every config field's description, the
 * groups and inherit lines a list field draws beside it, and each type's and
 * palette entry's line in the component picker
 * (`docs/features/config-field-descriptions.md`). The docs site prints the
 * field descriptions word for word in each component page's settings table, so
 * a word here is a word on two surfaces.
 *
 * What the checks below hold is vocabulary, not meaning: a description can be
 * free of every listed word and still be wrong, which is what the feature doc's
 * table of sources is for.
 */

/*
 * The longest a description may run, in characters. Editor help says what a
 * setting does and the one thing most likely to go wrong, and the rest lives
 * on the component's page on the docs site. An ordinary setting's help sits
 * beside its control at about 62 characters a line, so 250 is four lines. A
 * list setting's help spans the form, about 110 a line, so 400 is four lines
 * there too.
 *
 * **No allowlist.** Every description fits today. One that needs more is a
 * fact for the site page, not a reason to raise the ceiling.
 */
const CEILING = 250;
const LIST_CEILING = 400;
const LIST_KINDS: readonly ConfigFieldSpec['kind'][] = ['entries', 'columns', 'rows', 'track-rows', 'zones', 'groups'];

/** Every help text a component carries, and the editor's beside it, with where each came from and its ceiling. */
function helpTexts(): [string, string, number][] {
	const out: [string, string, number][] = [];
	for (const type of listComponentTypes()) {
		const component = getComponent(type);
		if (component === undefined) continue;
		out.push([`${type}: description`, component.description, CEILING]);
		for (const entry of paletteEntries(type)) out.push([`${type}: palette ${entry.name}`, entry.description, CEILING]);
		for (const field of component.configFields) {
			out.push([`${type}.${field.key}`, field.description, LIST_KINDS.includes(field.kind) ? LIST_CEILING : CEILING]);
			const groups = field.memberGroups;
			if (groups !== undefined) {
				out.push([`${type}.${field.key}: groups`, groups.description, CEILING]);
				if (groups.inherit !== undefined) out.push([`${type}.${field.key}: inherit`, groups.inherit.description, CEILING]);
			}
		}
	}
	/*
	 * Editor sentences that sit beside the field help and read as part of it: the
	 * note under a columns list with a modifier column, in each holder's words,
	 * the line under a reset's **Also clear temporary points**, the line under
	 * **Resets on**, the note under a rows list's **Add row value**, and the
	 * line under the layout's trigger list.
	 */
	out.push(['editor: modifier column note (table)', modifierFootnote('column', 'row', 3), CEILING]);
	out.push(['editor: modifier field note (record)', modifierFootnote('field', 'record', 3), CEILING]);
	out.push(['editor: reset temporary points', TEMP_CLEAR_DESC, CEILING]);
	out.push(['editor: resets on', RESETS_ON_DESC, CEILING]);
	out.push(['editor: row value note (table)', ROW_VALUE_NOTE, CEILING]);
	out.push(['editor: trigger list', TRIGGER_LIST_DESC, CEILING]);
	return out;
}

/*
 * Wording the help settled on, so a later description does not drift back:
 * *such as* introduces an example, never *e.g.* or *as in*, and a change that
 * reaches every note says *on this layout*.
 */
const SETTLED_WORDING = /\be\.g\.|\bas in\b|\busing this layout\b/i;

/*
 * SPEC's and the code's words for things the editor and the sheet never name.
 * Whole words, matched case-insensitively, with the inflections that keep the
 * internal sense: *publish* in every form, *run* and *runs* (a Track's row in
 * SPEC), *write* and *writes* (a save to the note, and "in one write").
 *
 * **Not *written* or *writing*.** "In the order its names are written" is how
 * an author would say it, and neither form has ever carried the internal sense
 * in a description, so matching them would refuse plain English to catch
 * nothing. *rewrite* and *overwrite* escape by the word boundary for the same
 * reason. *Accessible name* is matched as the phrase: *name* alone is everywhere.
 */
const INTERNAL_TERMS =
	/\b(bindings?|scopes?|scoped|publish(?:es|ed|ing)?|writes?|runs?|actors?|buffers?|filler|accessible names?)\b/i;

/*
 * A control the editor itself labels with one of those words, quoted exactly so
 * an author can find it. Taken out before the scan, and only these spellings: a
 * description naming **Publish per row** is pointing at a checkbox in
 * `editor/list-fields.ts`, not using SPEC's verb.
 */
const EDITOR_LABELS = ['Publish per row', 'Publishes as'];

function withoutEditorLabels(text: string): string {
	return EDITOR_LABELS.reduce((rest, label) => rest.split(label).join(''), text);
}

/** How many sentences a description has, with *e.g.* not ending one. */
function sentences(text: string): number {
	return (text.replace(/\be\.g\./g, 'eg').match(/[.!?](?=\s|$)/g) ?? []).length;
}

describe('help text a layout author reads', () => {
	const texts = helpTexts();

	it('covers every component', () => {
		expect(texts.length).toBeGreaterThan(listComponentTypes().length * 2);
	});

	it.each(texts)('%s has no em dash', (_where, text) => {
		expect(text).not.toContain('—');
	});

	it.each(texts)('%s joins no clauses with a semicolon', (_where, text) => {
		expect(text).not.toContain(';');
	});

	it.each(texts)('%s fits under its ceiling', (_where, text, ceiling) => {
		expect(text.length).toBeLessThanOrEqual(ceiling);
	});

	it.each(texts)('%s uses the settled wording', (_where, text) => {
		expect(text).not.toMatch(SETTLED_WORDING);
	});

	it.each(texts)('%s uses none of the internal terms', (_where, text) => {
		expect(withoutEditorLabels(text)).not.toMatch(INTERNAL_TERMS);
	});

	it.each(texts)('%s is one to three sentences', (_where, text) => {
		const count = sentences(text);
		expect(count).toBeGreaterThanOrEqual(1);
		expect(count).toBeLessThanOrEqual(3);
	});

	it('catches each term as a word and lets plain English through', () => {
		// The scans above assert absence, so a pattern that had stopped matching
		// would read exactly like a registry with nothing to find.
		for (const caught of [
			'A reset binding.',
			'Each row in scope.',
			'One column may be published per row.',
			'Turning it on in one write.',
			'Writes the value.',
			'One run per entry.',
			'A counter this actor keeps.',
			'With an optional buffer.',
			'The filler the editor previews with.',
			'The accessible name of a field.',
		]) {
			expect(caught, caught).toMatch(INTERNAL_TERMS);
		}
		for (const passed of [
			'In the order its names are written.',
			'Rewrite the formula.',
			'A running total.',
			'Tick Publish per row on one column.',
			'Fill in Publishes as.',
		]) {
			expect(withoutEditorLabels(passed), passed).not.toMatch(INTERNAL_TERMS);
		}
	});

	it('catches the unsettled wording and lets its neighbors through', () => {
		for (const caught of ['A formula, e.g. 10 + value.', 'Add one, as in 10 + mod.self.', 'Every note using this layout.']) {
			expect(caught, caught).toMatch(SETTLED_WORDING);
		}
		for (const passed of ['Such as 10 + value.', 'As instructed.', 'Every note on this layout.', 'Has in it.']) {
			expect(passed, passed).not.toMatch(SETTLED_WORDING);
		}
	});

	it('counts sentences without stopping at e.g. or a decimal', () => {
		expect(sentences('A formula, e.g. 10 + value. Its result is 2.5.')).toBe(2);
		expect(sentences('One. Two! Three? Four.')).toBe(4);
	});
});
