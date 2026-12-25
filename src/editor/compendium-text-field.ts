/*
 * The boxes the compendium editor's forms take text in
 * (`docs/features/compendium-entry-editor.md`, **The editor**).
 *
 * **A line break is never flattened or split out of sight.** A browser's own
 * one-line field drops one without a word, and these files may hold one anywhere.
 * So a one-line value is a text area as tall as what it holds, where Enter adds
 * nothing and a pasted break stays. A list is one area with an item a line, or,
 * where an item holds a break, one box for each item.
 *
 * What a box hands over is the value and not the control's text: a control says
 * every break as `\n`, so a value that used `\r\n` throughout gets its own back,
 * and one typed back to what it was is what it was.
 *
 * The height is the stylesheet's: the text is repeated in `data-text` for a
 * hidden copy to stand behind the area and hold it open, so nothing is measured.
 */

/** A value as a text area shows it. */
function shownText(value: string): string {
	return value.replace(/\r\n?/g, '\n');
}

/** Whether a value holds a line break of either kind. */
export function holdsBreak(value: string): boolean {
	return /[\r\n]/.test(value);
}

/** What was typed over `held`, with the line breaks `held` had. */
export function typedOver(held: string, text: string): string {
	if (text === shownText(held)) return held;
	const windows = held.includes('\r\n') && !/[\r\n]/.test(held.replaceAll('\r\n', ''));
	return windows ? text.replaceAll('\n', '\r\n') : text;
}

/** The items of a list written one a line. */
function linesOf(text: string): readonly string[] {
	return text === '' ? [] : text.split('\n');
}

export interface TextBox {
	el: HTMLTextAreaElement;
	/** Show another value, as if it had been there from the start. */
	set: (value: string) => void;
}

/** One value in a box as tall as it is. `lines` lets Enter start a new one. */
export function drawTextBox(
	into: HTMLElement,
	value: string,
	onValue: (value: string) => void,
	{ lines = false }: { lines?: boolean } = {},
): TextBox {
	const holder = into.createDiv('sheetsmith-grow');
	const el = holder.createEl('textarea', { attr: { rows: '1' } });
	let held = value;
	const fit = (): void => void (holder.dataset.text = el.value);
	const set = (next: string): void => {
		held = next;
		el.value = shownText(next);
		fit();
	};
	set(value);
	el.addEventListener('input', () => {
		fit();
		onValue(typedOver(held, el.value));
	});
	if (!lines) {
		// Both, since a phone's keyboard may name no key, and a break confirming a
		// composition is not one that was asked for.
		el.addEventListener('beforeinput', (event) => {
			if (event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') event.preventDefault();
		});
		el.addEventListener('keydown', (event) => {
			if (event.key === 'Enter' && !event.isComposing) event.preventDefault();
		});
	}
	return { el, set };
}

export interface ListBox {
	/** The control its label names: the area, or the first item's box. */
	el: HTMLTextAreaElement;
	/** Whether each item has a box of its own. */
	boxed: boolean;
}

/**
 * A list, an item a line, or a box an item where one holds a line break. Chosen
 * as it is drawn, and never changed over while someone types.
 */
export function drawListBox(
	into: HTMLElement,
	items: readonly string[],
	label: string,
	onItems: (items: readonly string[]) => void,
): ListBox {
	if (!items.some(holdsBreak)) {
		const { el } = drawTextBox(into, items.join('\n'), (text) => onItems(linesOf(text)), { lines: true });
		return { el, boxed: false };
	}
	const held = [...items];
	const boxes = into.createDiv({ cls: 'sheetsmith-compendium-editor-items', attr: { role: 'group', 'aria-label': label } });
	const add = (): HTMLTextAreaElement => {
		const at = held.length;
		held.push('');
		return box(at, '');
	};
	const box = (at: number, value: string): HTMLTextAreaElement => {
		const { el } = drawTextBox(boxes, value, (now) => {
			held[at] = now;
			// Always an empty one at the end, for the next item.
			if (at === held.length - 1 && now !== '') add();
			onItems(held.filter((item, index) => index < held.length - 1 || item !== ''));
		});
		el.setAttribute('aria-label', `${label}, item ${at + 1}`);
		return el;
	};
	const [first = add()] = items.map((item, at) => box(at, item));
	add();
	return { el: first, boxed: true };
}
