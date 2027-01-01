/*
 * What every form of the compendium editor says of how its thing stands, and the
 * ways on from a question or a refusal
 * (`docs/features/compendium-entry-editor.md`, **The editor**, **Q8**).
 *
 * The words are the same for an entry, a kind, a variable and a game's name, so that one
 * question is always answered the same way.
 */

import { begunFrom, Draft } from '../compendium-drafts';
import { nameOnOneLine } from '../parse/compendium';
import { discardOnto, discardTyped, saveDraft } from './compendium-form-requests';
import type { FormSession, Question, Written } from './compendium-form-session';
import type { FormField, LineContent } from './compendium-form-field';
import type { FormFrame, FormMessage } from './compendium-form-frame';

/** How the thing stands, as its head says it. */
function stateOf<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S>): string {
	const { draft, untouched, waits } = session;
	if (waits !== null) return waits;
	if (!untouched) return 'Not saved, kept on this device';
	if (draft.id === null) return 'Not saved yet';
	if (session.changes) return 'Not saved yet, a value was converted';
	return draft.file === null ? 'Nothing added yet' : `Saved in ${draft.file}`;
}

/** What the head says of the thing, under its name unless told. */
export function paintHead<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S>, frame: FormFrame, title?: string): void {
	const { draft, untouched, waits, host } = session;
	const name = nameOnOneLine(session.nameHeld);
	const fresh = draft.id === null;
	const state = stateOf(session);
	if (session.told?.over !== state) session.told = null;
	frame.paintHead({
		title: title ?? (name === '' ? (fresh ? `New ${session.noun}` : 'No name') : name),
		state: session.told?.said ?? state,
		warns: waits !== null,
		lost: host.drafts.problemOf(draft.tag),
		discards: fresh || !untouched,
		idle: session.idle,
	});
}

/** What a form does where an answer is its own to carry out. */
export interface Answers {
	/** Check the form and save it. `again` puts back what is gone. */
	save: (again?: boolean) => void;
	/** The button that marks what the file is of as the user's. */
	mark: FormMessage['buttons'][number];
	/** Delete it. Only a delete asks before one. */
	remove?: () => void;
}

/**
 * Check every field and save, or say what stands in the way. `again` puts back what
 * is gone.
 */
export async function pressSave<D extends Draft, N, F, S extends Written>(
	session: FormSession<D, N, F, S>,
	checks: readonly (() => FormField | null)[],
	again: boolean,
): Promise<void> {
	if (session.writing) return;
	const [wrong] = checks.flatMap((check) => check() ?? []);
	if (wrong !== undefined) {
		wrong.focus();
		return;
	}
	if (!session.changes && session.draft.id !== null && session.standing === null) {
		const said = 'Nothing has changed, so there is nothing to save.';
		session.told = { said, over: stateOf(session) };
		session.view.paintState();
		// The head is read by whoever looks at it, and only this is heard.
		session.host.say(said);
		return;
	}
	await saveDraft(session, again);
}

/** What waits above the form: a question, and why nothing can be saved. */
export function messagesOf<D extends Draft, N, F, S extends Written>(session: FormSession<D, N, F, S>, answers: Answers): FormMessage[] {
	const { question, standing } = session;
	const messages: FormMessage[] = [];
	if (question !== null) messages.push({ said: session.questionSaid(question), buttons: answersTo(session, question, answers) });
	const refusal =
		session.refusal ??
		(standing === null || (session.untouched && session.draft.id !== null) ? standing : { ...standing, said: `Not saved. ${standing.said}` });
	if (refusal !== null) {
		messages.push({
			said: refusal.said,
			buttons: [
				...(refusal.then === 'mark' ? [answers.mark] : []),
				...(refusal.then === 'again' ? [['Try again', () => answers.save()] as const] : []),
			],
		});
	}
	return messages;
}

function answersTo<D extends Draft, N, F, S extends Written>(
	session: FormSession<D, N, F, S>,
	question: Question<F>,
	{ save, remove }: Answers,
): FormMessage['buttons'] {
	switch (question.ask) {
		case 'changed':
			return [
				['Save my changes', () => {
					session.typedOver(question);
					if (session.changes) save();
				}],
				['Discard my changes', () => discardOnto(session, question)],
			];
		case 'delete':
			return [
				['Delete it anyway', () => {
					session.draft = begunFrom(session.draft, question.now, question.spelled);
					remove?.();
				}],
				['Keep it', () => {
					session.question = null;
					session.settle(false);
					session.view.draw();
				}],
			];
		case 'gone':
			return [
				['Save it again', () => save(true)],
				['Discard', () => discardTyped(session)],
			];
	}
}

/**
 * What the file now says of a part, and that a save keeps it where nothing was
 * typed there. Where something was, a save writes that instead.
 */
export function unlessTyped(line: LineContent, typed: unknown): LineContent {
	if (typed !== undefined) return line;
	const kept = 'Saving keeps that.';
	if (line.quoted !== undefined) return { ...line, after: kept };
	return { ...line, text: `${line.text}${/[.!?…]$/u.test(line.text) ? '' : '.'} ${kept}` };
}
