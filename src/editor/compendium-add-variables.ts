/*
 * Several variables listed in one press: one write to one file, and the way back from
 * it (`docs/features/compendium-variables.md`, **The names that are not listed**).
 *
 * The box of names that are not listed and **Add several** both come here, so both say
 * the same and offer the same **Undo**. That gives the file its old text back, and only
 * while nothing changed it since. **Where the write made a book there is none**, since
 * the plugin deletes no file.
 */

import { Notice } from 'obsidian';
import type { AddedVariables, NewVariable } from '../compendium-variable-writer';
import type { OpenSystem } from '../compendiums';
import type { BookName } from '../parse/compendium-edit';
import { countOf } from '../ui/noun-in-sentence';
import { offerUndo } from '../ui/undo-notice';
import { joinBook } from './compendium-form-requests';
import type { PageHost } from './compendium-page';
import type { AddPlace } from './compendium-variable-place';

type Host = Pick<PageHost, 'writer' | 'drafts' | 'say'>;

/** Write them. Answers the book they are in, null being the game's own file, or why they are in none. */
export async function addVariables(host: Host, opened: OpenSystem, { book, newBook }: AddPlace, names: readonly NewVariable[]): Promise<{ book: BookName | null } | { said: string }> {
	const { writer, drafts } = host;
	const { system } = opened;
	const into = newBook === true && book !== null ? writer.newBook(opened, book.name.trim()) : book;
	const outcome = await writer.variables.add({ system: system.id, book: into, ...(newBook === true ? { newBook } : {}) }, names);
	if (outcome.state !== 'added') return { said: `Not added. ${outcome.said}` };
	if (outcome.book !== null) {
		drafts.savedTo(system.id, outcome.book.id);
		if (newBook === true) joinBook(drafts, system.id, book?.name.trim() ?? '', outcome.book);
	}
	const where = outcome.book?.name ?? system.name;
	const said = `Added ${countOf(outcome.added.length, 'variable')} to ${where}.`;
	if (outcome.undo === null) new Notice(said);
	else offerUndo(said, () => void takeBack(host, system.id, outcome, where));
	host.say(said);
	return { book: outcome.book };
}

async function takeBack(host: Host, system: string, added: AddedVariables, where: string): Promise<void> {
	const outcome = await host.writer.variables.takeBack({ system, ...added });
	if (outcome.state === 'back') {
		host.say(`Took ${countOf(added.added.length, 'variable')} out of ${where} again.`);
		return;
	}
	const said = `Not undone. ${outcome.said}`;
	new Notice(said);
	host.say(said);
}
