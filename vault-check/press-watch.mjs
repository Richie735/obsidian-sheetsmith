/*
 * What became of a press that should have opened something, for the message of a
 * check it did not open for: whether the control got it, whether it was drawn
 * again meanwhile, and what was on the screen in the end.
 *
 * **It only listens.** The listeners are passive, in the capture phase on the
 * window. They are put on by the read that finds the control to press, and taken
 * off by the one that finds the check passing, so a press that works is no call
 * later than it was without them. A failure takes them off too, unless the run is
 * stopped or the page cannot be asked: then they go with the next watch or reload.
 *
 * `watchPress` and `pressSeen` run in the page, so they use nothing of this file.
 */

/** How much of a text on the screen a message takes. */
const TEXT_MOST = 300;

/** Listen for the press on what `find` yields, and yield it. */
export function watchPress(find) {
	window.__sheetsmithVaultCheckPress?.stop();
	const control = find();
	const seen = { control, touch: { hits: 0, before: null, after: null }, click: { hits: 0, before: null, after: null }, error: null };
	const nameOf = (el) => [el?.nodeName?.toLowerCase() ?? 'nothing', ...(el?.classList ?? [])].join('.');
	// Asked for again at each event: a control drawn again since is another element, and counts.
	const hear = ({ type, target }) => {
		let now = null;
		try {
			now = find();
		} catch {
			// The sheet is gone, so nothing in it was hit.
		}
		const its = type === 'click' ? seen.click : seen.touch;
		if (now?.contains(target)) its.hits++;
		else its[its.hits === 0 ? 'before' : 'after'] ??= nameOf(target);
	};
	const fail = ({ type, target, message, reason }) => {
		// A picture or a file that did not load is heard here too, on its own element.
		if (target?.nodeType === undefined) seen.error ??= type === 'error' ? message : (reason?.message ?? String(reason));
	};
	const options = { capture: true, passive: true };
	const heard = Object.entries({ touchstart: hear, click: hear, error: fail, unhandledrejection: fail });
	for (const [type, listener] of heard) window.addEventListener(type, listener, options);
	seen.stop = () => {
		for (const [type, listener] of heard) window.removeEventListener(type, listener, options);
		delete window.__sheetsmithVaultCheckPress;
	};
	window.__sheetsmithVaultCheckPress = seen;
	return control;
}

/** What the watch heard, and what is on the screen now: the element `opened` yields, or anything else over the page. Stops the watch. */
export function pressSeen(find, opened, most) {
	const seen = window.__sheetsmithVaultCheckPress;
	seen?.stop();
	const textOf = (el) => {
		const text = (el.innerText ?? el.textContent).replace(/\s+/g, ' ').trim();
		return text.length > most ? `${text.slice(0, most)}…` : text;
	};
	let now = null;
	try {
		now = find() ?? null;
	} catch {
		// The sheet it was in is gone, and it with it.
	}
	const open = opened();
	return {
		press: seen === undefined ? null : { touch: seen.touch, click: seen.click, error: seen.error },
		control: now === null ? 'gone' : now === seen?.control ? 'same' : 'another',
		open: open === null ? null : textOf(open),
		over: open !== null ? [] : [...document.querySelectorAll('.modal-container, .menu, .notice')].map(textOf),
	};
}

/** Whether the control got the click so far, and what got one instead. The watch stays on. */
export const CLICK_HEARD = '(({ click }) => ({ hit: click.hits > 0, went: click.before }))(window.__sheetsmithVaultCheckPress)';

/** Take the watch off, in the page. */
export const STOP_WATCH = '(window.__sheetsmithVaultCheckPress?.stop(), true)';

export const watched = (findExpr) => `(${watchPress})(() => ${findExpr})`;
export const seenNow = (findExpr, openedExpr) => `(${pressSeen})(() => ${findExpr}, () => ${openedExpr}, ${TEXT_MOST})`;

/**
 * Which case it was, in words. `control` is what the control is called, and `isTap`
 * says that a touch was sent, and not only a click.
 */
export function pressSaid({ press, control: state, open, over }, { control, isTap }) {
	const said = [];
	if (open !== null) said.push(`The picker was open${open === '' ? ' and empty' : `, and showed "${open}"`}.`);
	else said.push(`No picker was open by then. ${over.length === 0 ? 'No other window, menu or notice was open.' : `What was: ${over.map((text) => `"${text}"`).join(', ')}.`}`);

	if (press === null) {
		said.push('The watch was gone, as after a reload of the app, so what the button got is not known.');
		return said.join(' ');
	}
	const got = ({ hits, before, after }, what) => {
		if (hits === 0) return `no ${what}${before === null ? '' : ` (it went to ${before})`}`;
		return `the ${what}${before === null ? '' : ` (after one went to ${before})`}${after === null ? '' : ` (then another went to ${after})`}`;
	};
	said.push(`${control} got ${isTap ? `${got(press.touch, 'touch')} and ` : ''}${got(press.click, 'click')}.`);
	if (state === 'same') said.push('It is still the button the press was aimed at.');
	else said.push(state === 'gone' ? 'It is not on the sheet any more.' : 'It was drawn again since, as another element.');
	if (press.error !== null) said.push(`The app reported an error meanwhile: "${press.error}".`);
	return said.join(' ');
}
