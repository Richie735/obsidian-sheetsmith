/*
 * A box of the page as a check compares it and as a failure says it.
 *
 * **Measured to a hundredth of a pixel.** A box of 44 read while what it is in was
 * moved can come out a hair under it, since a browser adds and takes away in floats. A
 * hundredth is far under what anybody sees, so only the float goes and no limit gives.
 *
 * `px`, `called` and `boxOf` run in the page too (`BOX_HELPERS`), so each uses nothing
 * of this file but the others.
 */

/** How high a control is at least under a finger, in pixels. */
export const FINGER = 44;

/** A length in pixels, to a hundredth. */
export function px(length) {
	return Math.round(length * 100) / 100;
}

/** What an element is called in a message, which is never nothing: its text, its accessible name, its class, or its tag with its place among those of the page. */
export function called(el) {
	const short = (text) => {
		const said = (text ?? '').replace(/\s+/g, ' ').trim();
		return said.length > 60 ? `${said.slice(0, 60)}…` : said;
	};
	const by = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => (id === '' ? '' : (document.getElementById(id)?.textContent ?? ''))).join(' ');
	const tag = el.tagName.toLowerCase();
	const names = [el.textContent, by, el.getAttribute('aria-label'), el.labels?.[0]?.textContent, el.getAttribute('title'), el.getAttribute('placeholder')].map(short);
	const name = names.find((one) => one !== '') ?? '';
	if (name !== '') return name;
	const classes = [...el.classList].join('.');
	return classes !== '' ? `${tag}.${classes}` : `${tag} ${[...document.querySelectorAll(tag)].indexOf(el) + 1}`;
}

/** An element as a failure names it: what it is called, how high it is, and where it is. */
export function boxOf(el) {
	const { left, top, right, bottom, height } = el.getBoundingClientRect();
	return { name: called(el), high: px(height), left: px(left), top: px(top), right: px(right), bottom: px(bottom) };
}

/** The three for the page's own code, which then calls them by these names. */
export const BOX_HELPERS = [px, called, boxOf].join('\n');

/** Page code: of the elements that `all` yields, those too low for a finger, each as `boxOf` says it. */
export const lowBoxes = (all) => `(() => {
	${BOX_HELPERS}
	return [...${all}].map(boxOf).filter(({ high }) => high < ${FINGER});
})()`;
