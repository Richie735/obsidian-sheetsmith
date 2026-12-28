/*
 * The JSON view's draft: the text an author is editing, what the file held when
 * they started, and Apply (`docs/features/layout-json-view.md` §4, §7).
 *
 * **Nothing reaches disk until Apply** (SPEC §13's answer A). The buffer is a
 * draft for as long as the author likes: it may stop parsing mid-word, and the
 * linter says so at rest, but only Apply refuses, and only Apply writes. So a
 * sheet never reads a layout that does not parse, and the rename migration runs
 * once per Apply rather than per keystroke.
 *
 * **Its own writes are told apart by content**, the layout editor's rule:
 * `base` is the bytes the file was last known to hold, `inFlight` the text of
 * an Apply not yet landed, and a `modify` holding either is this draft's own.
 * Anything else is somebody else's, and the view hands it to `takeDisk`.
 *
 * **Apply is a compare-and-swap** through `vault.process`: the text is written
 * only where the file still holds `base`. Where it does not, a write landed
 * whose `modify` has not reached this view yet, and nothing is written.
 *
 * Renders into an element it is handed and knows no leaf, as the layout editor
 * does; the hops into open sheets are the host's (`docs/PATTERNS.md` §2).
 */

import { isolateHistory } from '@codemirror/commands';
import { forceLinting } from '@codemirror/lint';
import { openSearchPanel } from '@codemirror/search';
import { EditorView } from '@codemirror/view';
import { App, ButtonComponent, Notice, Platform, TFile } from 'obsidian';
import { carryRenames, FieldCarry, FieldMemory, isFieldIntent, RenameIntent, takenBack } from '../component-rename-migration';
import { TEXT } from '../en';
import { isResolvedLayout } from '../layouts';
import { lineAt } from '../parse/json-position';
import { countAdoptions } from '../section-adoption';
import { ApplyPlan, DanglingRead, planApply, StaleRead, validateLayoutText } from './json-apply';
import { fieldChangeSaid } from './field-change';
import { createJsonEditor, followAppTheme, JsonProblem } from './json-codemirror';
import { messageOf } from '../error-message';
import { UNDO_TIMEOUT } from '../ui/undo-notice';

/** What the draft asks of the view it sits in. */
export interface JsonEditorHost {
	readonly app: App;
	/** The layout folder, for whether the file is the one its name resolves to. */
	readonly folder: string;
	/** The file the draft is of. */
	readonly file: TFile;
	/**
	 * An Apply found the file holding `text` rather than `base`: take it as a
	 * foreign write, which is the view's `modify` path run at once.
	 */
	changedOnDisk(text: string): void;
	/** Redraw every open sheet from what it holds. */
	refreshSheets(): void;
	/** Every open sheet writes what it holds, before notes are rewritten. */
	flushSheets(): Promise<void>;
	/** Every open sheet re-reads its file, after notes were rewritten. */
	reloadSheets(): Promise<void>;
}

/** What the last Apply carried, kept while going back to `before` would undo it. */
interface LastApply {
	/** The text the file held before it. */
	before: string;
	fields: { list: string; from: string; to: string; field: FieldCarry; memory: FieldMemory }[];
}

/**
 * The plan of an Apply that puts back the text held before the last one: each field
 * it renames back is the last Apply's rename in reverse, with what that remembered
 * (`docs/features/field-change-conditions.md`, 7). Everything else in it is an edit
 * like any other.
 *
 * **Last first.** Each rename built on the one before it, so its cells and what it
 * remembered are only true of the notes once every later one is taken back.
 */
function goingBack(plan: ApplyPlan, last: LastApply): ApplyPlan {
	const back = last.fields
		.flatMap(({ list, from, to, field, memory }) => {
			const intent = plan.intents.find(
				(one) => one.kind === 'key' && one.list === list && one.from === to && one.to === from,
			);
			return intent?.kind !== 'key' ? [] : [{ intent, field: takenBack(field, memory) }];
		})
		.reverse();
	const replaced = new Set<RenameIntent>(back.map(({ intent }) => intent));
	const intents = [
		...plan.intents.filter((intent) => !replaced.has(intent)),
		...back.map(({ intent, field }): RenameIntent => ({ ...intent, field })),
	];
	// What the text said before the rename is not something the rename left behind.
	return { ...plan, intents, stale: [] };
}

/** Each field an applied plan renamed, with what its notes held before. */
function carriedFields(
	plan: ApplyPlan,
	memories: readonly (FieldMemory | null)[],
): LastApply['fields'] {
	return plan.intents.flatMap((intent, at) => {
		const memory = memories[at] ?? null;
		if (intent.kind !== 'key' || intent.field === undefined || intent.list === undefined || memory === null) return [];
		return [{ list: intent.list, from: intent.from, to: intent.to, field: intent.field, memory }];
	});
}

/** Where the text stops being a layout, as the message line words it. */
interface Problem {
	message: string;
	/** The 1-based line, or null where the parser named no place. */
	line: number | null;
	offset: number | null;
}

/** A problem as the message line reads it: its line first, where known. */
function lineMessage(problem: Problem): string {
	return problem.line === null ? problem.message : `Line ${problem.line}: ${problem.message}`;
}

/** What is wrong with `text` as a layout, or null where nothing is. */
function problemOf(text: string): Problem | null {
	const result = validateLayoutText(text);
	if (!('ok' in result)) return null;
	return {
		message: result.message,
		line: result.offset === null ? null : lineAt(text, result.offset),
		offset: result.offset,
	};
}

/** Whether `text` is a layout the visual editor could open and save. */
function parses(text: string): boolean {
	return 'layout' in validateLayoutText(text);
}

export class JsonEditor {
	/** The bytes the file was last known to hold. */
	private base: string;
	/** The text of each Apply sent and not yet landed. */
	private inFlight: string[] = [];
	/**
	 * Whether `base` is a layout. Where it is not, an Apply has no "before" to
	 * compare and moves no character data, and the repair line says so.
	 */
	private baseParses: boolean;
	/** Whether the last thing that set `base` was an Apply, for the status. */
	private applied = false;
	/** What is wrong with the text at rest, as the linter last found it. */
	private problem: Problem | null;
	/** Why the last Apply was refused, until the text changes. */
	private refusal: string | null = null;
	/** Formulas the last Apply left reading removed ids. */
	private dangling: DanglingRead[] = [];
	/** Places the last Apply left reading a field by its old name. */
	private stale: StaleRead[] = [];
	/** What the last Apply carried, or null once anything else has written the file. */
	private last: LastApply | null = null;
	private readonly view: EditorView;
	private readonly status: HTMLElement;
	private readonly discardButton: ButtonComponent;
	private readonly applyButton: ButtonComponent;
	private readonly messageEl: HTMLElement;
	private readonly repairEl: HTMLElement;
	private readonly reportEl: HTMLElement;

	constructor(
		private readonly host: JsonEditorHost,
		parent: HTMLElement,
		base: string,
		text: string = base,
	) {
		this.base = base;
		this.baseParses = parses(base);
		this.problem = problemOf(text);
		const root = parent.createDiv('sheetsmith-json-editor');
		const bar = root.createDiv('sheetsmith-json-bar');
		this.status = bar.createSpan({ cls: 'sheetsmith-json-status' });
		this.status.setAttribute('role', 'status');
		const actions = bar.createDiv('sheetsmith-json-actions');
		const search = new ButtonComponent(actions)
			.setIcon('search')
			.setClass('sheetsmith-json-search')
			.onClick(() => this.openSearch());
		search.buttonEl.setAttribute('aria-label', 'Search and replace');
		this.discardButton = new ButtonComponent(actions)
			.setButtonText('Discard')
			.onClick(() => this.discard());
		this.applyButton = new ButtonComponent(actions)
			.setButtonText(TEXT.applyJson)
			.onClick(() => void this.apply());
		this.applyButton.buttonEl.setAttribute(
			'aria-keyshortcuts',
			Platform.isMacOS ? 'Meta+S' : 'Control+S',
		);
		this.messageEl = root.createDiv('sheetsmith-error sheetsmith-json-message');
		this.repairEl = root.createDiv('sheetsmith-json-repair');
		this.repairEl.setText(
			'This file did not parse when it was opened, so applying it moves no character data.',
		);
		this.reportEl = root.createDiv('sheetsmith-json-report');
		this.view = createJsonEditor(root.createDiv('sheetsmith-json-text'), {
			doc: text,
			onChange: () => {
				this.refusal = null;
				this.paint();
			},
			check: (current) => this.check(current),
		});
		this.paint();
	}

	/** The text in the editor now. */
	get text(): string {
		return this.view.state.doc.toString();
	}

	/** Whether the text differs from what the file holds. */
	get dirty(): boolean {
		return this.text !== this.base;
	}

	/** The bytes the draft was started from, as a kept entry records them. */
	get baseText(): string {
		return this.base;
	}

	/** Why the text at rest is not a layout, or empty — a kept entry's message. */
	get problemMessage(): string {
		return this.problem?.message ?? '';
	}

	/** The CodeMirror view, for a caller that drives it (the harness, a test). */
	get editorView(): EditorView {
		return this.view;
	}

	/**
	 * Whether `text` is what this draft last loaded or applied — a `modify` that
	 * is its own write coming back.
	 */
	holds(text: string): boolean {
		return text === this.base || this.inFlight.includes(text);
	}

	/**
	 * Take the file's new bytes, because somebody else wrote them. Returns the
	 * draft dropped, or null where the text was clean.
	 *
	 * **One transaction, kept in history**, so Mod+Z inside the editor brings a
	 * dropped draft back, and applying it again overwrites the other write on
	 * purpose, by an explicit act.
	 */
	takeDisk(text: string): string | null {
		const dropped = this.dirty ? this.text : null;
		this.base = text;
		this.baseParses = parses(text);
		this.applied = false;
		this.refusal = null;
		this.dangling = [];
		this.stale = [];
		this.last = null;
		this.replace(text);
		return dropped;
	}

	/** **Discard**: the text back to `base`, as one transaction Mod+Z undoes. */
	discard(): void {
		if (!this.dirty) return;
		this.refusal = null;
		this.replace(this.base);
		this.view.focus();
	}

	/** Open CodeMirror's own search panel, the phone's only route to search. */
	openSearch(): void {
		openSearchPanel(this.view);
	}

	/** Follow the app's light or dark theme, after it changes. */
	followTheme(): void {
		followAppTheme(this.view);
	}

	/** Put focus in the editor. */
	focus(): void {
		this.view.focus();
	}

	/** Take the editor down. */
	destroy(): void {
		this.view.destroy();
	}

	/**
	 * **Apply**: refuse with the reason placed, or write the text as typed and
	 * carry its renames into character notes (§7). Resolves once everything it
	 * started has finished, so a caller can wait on the whole sequence.
	 */
	async apply(): Promise<void> {
		if (!this.dirty) return;
		const text = this.text;
		const base = this.base;
		const planned = planApply(text, base);
		if (!planned.ok) {
			this.refuse(planned.message, planned.offset, text);
			return;
		}
		const back = this.last !== null && this.last.before === text ? this.last : null;
		const plan = back === null ? planned : goingBack(planned, back);
		const { app, file } = this.host;
		this.inFlight.push(text);
		let landed = false;
		let found = '';
		try {
			await app.vault.process(file, (current) => {
				if (current !== base) {
					found = current;
					return current;
				}
				landed = true;
				return text;
			});
		} catch (error) {
			this.refusal = `Not applied, because the file could not be written: ${messageOf(error)}.`;
			this.paint();
			return;
		} finally {
			this.inFlight = this.inFlight.filter((sent) => sent !== text);
		}
		if (!landed) {
			this.host.changedOnDisk(found);
			return;
		}
		this.base = text;
		this.baseParses = true;
		this.applied = true;
		this.refusal = null;
		this.dangling = plan.dangling;
		this.stale = plan.stale;
		this.last = null;
		this.paint();
		const memories = await this.carry(plan);
		// Another write since has made this one's text no longer the way back.
		if (back === null && this.base === text) this.last = { before: base, fields: carriedFields(plan, memories) };
	}

	/** Say why an Apply was refused, and put the caret on the place. */
	private refuse(message: string, offset: number | null, text: string): void {
		this.refusal = lineMessage({
			message,
			offset,
			line: offset === null ? null : lineAt(text, offset),
		});
		this.paint();
		forceLinting(this.view);
		this.view.focus();
		if (offset !== null) {
			this.view.dispatch({
				selection: { anchor: Math.min(offset, this.view.state.doc.length) },
				scrollIntoView: true,
			});
		}
	}

	/**
	 * Carry an applied plan into character notes, the bracket `persist` uses run
	 * once around the whole plan: flush, count, migrate, one notice, reload.
	 *
	 * **Only on the file its name resolves to**, `persist`'s own rule, so a
	 * layout outside the folder or a shadowed `.json` migrates nothing; a
	 * reorder still says its sentence there, with no notes counted, as the
	 * visual editor's does.
	 */
	private async carry(plan: ApplyPlan): Promise<readonly (FieldMemory | null)[]> {
		const host = this.host;
		const { app, file } = host;
		const name = file.basename;
		const resolved = isResolvedLayout(app, host.folder, file);
		const touches =
			plan.intents.length > 0 ||
			plan.reorders.length > 0 ||
			plan.newLabels.length > 0 ||
			plan.switches.length > 0 ||
			plan.fields.length > 0;
		if (!touches) {
			host.refreshSheets();
			return [];
		}
		const sentences: string[] = [...plan.switches];
		// What a changed field does to the modifiers stays as long as the visual
		// editor's notice does, whose Undo it lacks. Any other keeps the app's time.
		const timeout =
			plan.switches.length > 0 || plan.fields.length > 0 || plan.intents.some(isFieldIntent)
				? UNDO_TIMEOUT
				: undefined;
		if (!resolved) {
			for (const reorder of plan.reorders) {
				const said = reorder.sentence(0);
				if (said !== null) sentences.push(said);
			}
			if (sentences.length > 0) new Notice(sentences.join(' '), timeout);
			host.refreshSheets();
			return [];
		}
		// The bracket the visual pane's rename runs too (`carryRenames`). A
		// reorder is said after the migration, so a list on a component this
		// Apply also relabelled is counted under the label its notes now hold.
		const { memories } = await carryRenames(app, name, host, {
			intents: plan.intents,
			arrivals: plan.newLabels,
			subject: plan.newLabels.length === 1 ? 'component' : 'pasted',
			timeout,
			after: async () => {
				const said: string[] = [...plan.switches];
				for (const change of plan.fields) {
					const sentence = await fieldChangeSaid(app, name, plan.layout, change);
					if (sentence !== null) said.push(sentence);
				}
				for (const reorder of plan.reorders) {
					const { notes } = await countAdoptions(app, name, [reorder.label]);
					const sentence = reorder.sentence(notes);
					if (sentence !== null) said.push(sentence);
				}
				return said;
			},
		});
		return memories;
	}

	/** The linter's source: the problem at rest, which also drives the status. */
	private check(text: string): JsonProblem | null {
		this.problem = problemOf(text);
		this.paint();
		const problem = this.problem;
		return problem === null ? null : { from: problem.offset ?? 0, message: problem.message };
	}

	/** Replace the whole text in one transaction, and re-read what it says. */
	private replace(text: string): void {
		// Its own step in the history, never merged with typing just before it,
		// so one Mod+Z takes back exactly the reload or the discard.
		this.view.dispatch({
			changes: { from: 0, to: this.view.state.doc.length, insert: text },
			annotations: isolateHistory.of('full'),
		});
		this.problem = problemOf(text);
		this.paint();
		forceLinting(this.view);
	}

	/** Bring the bar, the message line, the repair line and the report up to date. */
	private paint(): void {
		const dirty = this.dirty;
		const parses = this.problem === null;
		const status = !parses
			? 'Does not parse'
			: dirty
				? 'Not applied'
				: this.applied
					? 'Applied'
					: 'No changes';
		this.status.setText(status);
		this.status.toggleClass('sheetsmith-json-status-clean', parses && !dirty);
		this.discardButton.buttonEl.hidden = !dirty;
		// Disabled while the text is the file's, and **the accent button only
		// while there is something to apply**: the app paints a disabled button
		// at 0.7 opacity and nothing else, so an accent Apply on a clean draft
		// read as pressable while doing nothing.
		this.applyButton.setDisabled(!dirty);
		if (dirty) this.applyButton.setCta();
		else this.applyButton.removeCta();

		const message =
			this.refusal ?? (this.problem === null ? null : lineMessage(this.problem));
		this.messageEl.hidden = message === null;
		this.messageEl.setText(message ?? '');

		this.repairEl.hidden = this.baseParses;

		this.reportEl.empty();
		this.reportEl.hidden = this.dangling.length === 0 && this.stale.length === 0;
		this.report(
			'Applied. These formulas read ids this layout no longer has:',
			this.dangling.map(({ site, id }) => ({ place: site, name: id })),
		);
		this.report('Applied. These still read a field by its old name:', this.stale);
	}

	/** One heading and the places under it, or nothing where there are none. */
	private report(heading: string, places: readonly StaleRead[]): void {
		if (places.length === 0) return;
		this.reportEl.createDiv({ cls: 'sheetsmith-json-report-heading', text: heading });
		const list = this.reportEl.createEl('ul');
		for (const { place, name } of places) {
			list.createEl('li', { text: `${place} reads "${name}"` });
		}
	}
}
