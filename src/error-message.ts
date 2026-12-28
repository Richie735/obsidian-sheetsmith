/*
 * A thrown thing as the sentence it carries: the vault's own reason or the
 * parser's, rather than one of ours (`docs/PATTERNS.md` §4).
 *
 * **Shared by the JSON view's three modules**, the third consumer that §1's
 * rung extracts on: `editor/json-apply.ts`, `editor/json-editor.ts` and
 * `view/layout-json-view.ts`, with `formula/condition.ts` after them. The older
 * copies of the same ternary elsewhere in `src/` are a `docs/BACKLOG.md`
 * § Patterns row, moved over by a pass that does only that. Imports nothing, so
 * `parse/` and `formula/` may take it too (Constraint 5).
 */

/** The message an unknown thrown value carries. */
export function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
