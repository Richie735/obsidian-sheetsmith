/*
 * One labeled field of the compendium editor's forms: its label, its control,
 * and under it what is said about it.
 *
 * Everything said is tied to the control with `aria-describedby`, the error
 * first, so it is heard with the field and needs no live region of its own. The
 * lines keep their place whatever order they arrive in, and are repainted one by
 * one: a file that changes while someone types must not redraw the box they are
 * typing in.
 */

/** What a line under a field is about, in the order they are shown. */
const LINES = ['error', 'break', 'cost', 'hint', 'now', 'original'] as const;
export type FieldLine = (typeof LINES)[number];

let drawn = 0;

export interface LineContent {
	text: string;
	/** A longer text it quotes, on lines of its own. Not read out with the field. */
	quoted?: string;
	/** What is said of the quoted text, under it. */
	after?: string;
	button?: { text: string; name?: string; press: () => void };
}

export class FormField {
	readonly el: HTMLElement;
	/** Where the control goes. */
	readonly body: HTMLElement;
	private readonly labelEl: HTMLLabelElement;
	private readonly lines = new Map<FieldLine, HTMLElement>();
	private readonly id = `sheetsmith-compendium-field-${++drawn}`;
	private control: HTMLElement | null = null;
	/** Where focus goes in a field with no control of its own, which speaks for others. */
	instead: () => void = () => undefined;

	/** `key` finds the field again after its form is redrawn. */
	constructor(into: HTMLElement, label: string, readonly key: string) {
		this.el = into.createDiv({ cls: 'sheetsmith-compendium-editor-field', attr: { 'data-field': key } });
		this.labelEl = this.el.createEl('label', { text: label, attr: { for: this.id } });
		this.body = this.el.createDiv('sheetsmith-compendium-editor-control');
		for (const line of LINES) {
			this.lines.set(line, this.el.createDiv({ cls: `sheetsmith-compendium-editor-line sheetsmith-compendium-editor-${line}`, attr: { id: `${this.id}-${line}`, hidden: '' } }));
		}
	}

	/** Name the control by the label. */
	attach(control: HTMLElement): void {
		this.control = control;
		control.id = this.id;
	}

	/** Something of the control's own, right under it and over what is said. */
	under(cls: string): HTMLElement {
		const el = this.el.createDiv(cls);
		this.body.after(el);
		return el;
	}

	/** Put what is under the label in one box, so that fields side by side can start their controls level. */
	inRow(): void {
		const rest = this.el.createDiv('sheetsmith-compendium-editor-under-label');
		rest.append(this.body, ...this.lines.values());
	}

	/** Something beside the label, such as **Preview**. */
	beside(text: string, press: () => void): HTMLButtonElement {
		const head = this.el.createDiv('sheetsmith-compendium-editor-field-head');
		this.el.prepend(head);
		head.append(this.labelEl);
		const button = head.createEl('button', { text, attr: { type: 'button' } });
		button.addEventListener('click', press);
		return button;
	}

	/** Say one thing under the field, or stop saying it. */
	say(line: FieldLine, content: string | LineContent | null): void {
		const el = this.lines.get(line);
		if (el === undefined) return;
		const { text, quoted, after, button } = typeof content === 'string' ? { text: content } as LineContent : (content ?? { text: '' });
		el.hidden = content === null;
		el.toggleClass('sheetsmith-compendium-editor-offers', button !== undefined);
		// Whoever is on its button keeps it where the line is said again.
		const had = el.contains(el.ownerDocument.activeElement);
		el.empty();
		el.createSpan({ text, attr: { id: `${this.id}-${line}-text` } });
		if (quoted !== undefined) el.createDiv({ cls: 'sheetsmith-compendium-editor-quoted', text: quoted });
		if (after !== undefined) el.createSpan({ text: after, attr: { id: `${this.id}-${line}-after` } });
		if (button !== undefined) {
			const { text: words, name, press } = button;
			const pressed = el.createEl('button', { text: words, attr: { type: 'button' } });
			if (name !== undefined) pressed.setAttribute('aria-label', name);
			pressed.addEventListener('click', press);
			if (had) pressed.focus();
		} else if (had) this.focus();
		this.describe();
	}

	/** Mark the field wrong, or right again. */
	fail(said: string | null): void {
		this.say('error', said);
		this.el.toggleClass('sheetsmith-compendium-editor-wrong', said !== null);
		if (said === null) this.control?.removeAttribute('aria-invalid');
		else this.control?.setAttribute('aria-invalid', 'true');
	}

	get failed(): boolean {
		return this.lines.get('error')?.hidden === false;
	}

	focus(): void {
		if (this.control === null) this.instead();
		else this.control.focus();
	}

	private describe(): void {
		const said = LINES.filter((line) => this.lines.get(line)?.hidden === false);
		if (said.length === 0) this.control?.removeAttribute('aria-describedby');
		else this.control?.setAttribute('aria-describedby', said.flatMap((line) => {
			const after = this.lines.get(line)?.querySelector(`#${this.id}-${line}-after`);
			return [`${this.id}-${line}-text`, ...(after == null ? [] : [after.id])];
		}).join(' '));
	}
}
