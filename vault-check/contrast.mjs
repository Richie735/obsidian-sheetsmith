/*
 * **The colour reader every vault check measures contrast with**, off computed
 * styles (`docs/features/vault-check.md` § The theme matrix): one parser
 * (`readColour`), the compositing (`over`, `flatten`), the background model
 * (`splitList`, `washOf`, `paintedBox`, `washesOver`), the ratio
 * (`contrastRatio`), and `PAGE_HELPERS`, which carries all of them into a page
 * with `groundOf`, the surface under an element, and `readsThemeMuted`, the
 * reading that holds muted text on a theme surface to the theme's own muted
 * (`docs/features/muted-text-contrast.md`). `contrastOf` in
 * `checks/snapshot-compare.mjs` is one application. Its dropdown application
 * is `dropdownsIn` and `shortfalls`: a select's text closed and open.
 *
 * **A dropdown's open list is read, never photographed.** On macOS a `<select>`'s list
 * is a native menu: a capture of the page does not hold it, and a real press
 * opens it and blocks the run (`checks/snapshot-compare.mjs`). On Windows and
 * Linux Chromium draws the list itself, from each `<option>`'s computed
 * `color`, `-webkit-text-fill-color` and `background-color`, so those are what
 * is read: the colours that list paints with, on every platform that paints
 * them from the page.
 *
 * **What the text is read against**, in each case:
 *
 * - the closed face: the face's text where the select has one
 *   (`ui/select-face.ts`), else the select's own, on the select's background
 *   laid over every surface under it down to the first opaque one;
 * - an option or a group label: its own text on its own background, laid over
 *   the select's background and then the window's `Canvas` in the select's
 *   colour scheme, which is what Chromium's list stands on where an option
 *   paints nothing.
 *
 * **Background images count where they lie under the text.** At every
 * surface the walk reads its `background-image` layers as well as its
 * `background-color`, and works out where each layer paints from its computed
 * size, position and repeat against the surface's padding box (`paintedBox`).
 * A layer that does not tile and misses the text's content box is set aside:
 * Obsidian's `.dropdown` chevron and its 2em backdrop at the select's far end,
 * a wide table's 24px scroll shadow at the right edge. A layer under the text,
 * or one that tiles, must be a flat `linear-gradient(C, C)`, a wash of `C`
 * laid above the surface's colour (`washesOver`): the shape a tinted box's 12%
 * tint takes (`styles/sheet.css`, `.sheetsmith-in-play` and
 * `.sheetsmith-compare-changed`), so a tag or a text on a tinted card is read
 * over the tint, as `pickTagText` reads it. Anything else under the text makes
 * the reading `null`, and the check fails loudly rather than measuring past a
 * surface it cannot see.
 *
 * **The known limit**: this models CSS backgrounds, it does not measure
 * pixels. The walk reads ancestors only, so a tag whose tinted box is a sibling
 * (a tag anchor) is read against the surface around the box, one of the two
 * grounds `pickTagText` takes the worse of; and a surface painted some other
 * way (a pseudo-element, a mask, a border image) is not seen. If a background
 * defeats the model, the next step is sampling the screenshot's pixels behind
 * the text, not another rule here.
 *
 * The text's own alpha counts, so text that is transparent reads 1:1. That is
 * issue 6's failure: every faced select made its own text transparent, and its
 * options inherited it.
 *
 * `readColour`, `over`, `flatten`, `splitList`, `washOf`, `paintedBox`,
 * `washesOver` and `contrastRatio` are plain functions, held by
 * `contrast.test.mjs`, and sent into the page as their own source
 * (`PAGE_HELPERS`, which adds `inset` and `groundOf`, page-only since they read
 * the DOM), so the page and the test run the same arithmetic. A
 * colour the parser cannot read makes its ratio `null`, which `shortfalls`
 * reports as a failure rather than a pass.
 */

/**
 * **The one colour parser every vault check reads a computed colour with.**
 * Returns `[r, g, b, a]`: channels **0–255**, alpha 0–1, the convention every
 * function in this file uses. It reads what a browser serialises a computed
 * colour as:
 *
 * - `rgb()` and `rgba()`, comma-separated or in the space-and-slash syntax,
 *   channels as numbers or percentages, alpha as a number or a percentage;
 * - `color(srgb r g b / a)`, channels 0–1 or percentages, which is how a
 *   `color-mix()` result comes back;
 * - `oklch(L C H / a)`, which is how a theme token written in `oklch()` comes
 *   back, Obsidian's own `--background-modifier-hover` among them
 *   (`oklch(0 0 none / 0.067)`): L as a number or a percentage, C as a number
 *   or a percentage of 0.4, H in degrees, `none` in any channel read as 0,
 *   converted through OKLab to linear sRGB and encoded. A colour outside sRGB
 *   is clamped per channel, which is what Chromium hands back for the same
 *   colour through `color-mix(in srgb, …)` (`docs/features/muted-text-contrast.md`).
 *
 * Anything else (a keyword, a gradient, another colour space, nothing) is
 * `null`, never a guess: a check that gets `null` reports the colour as
 * unreadable rather than measuring a wrong one, which is how issue 6's run
 * once read a tag's `color(srgb 0.59 0.45 0.96 / 0.85)` fill as near-black.
 * Self-contained, so it is sent into the page as its own source
 * (`PAGE_HELPERS`).
 */
export function readColour(css) {
	if (typeof css !== 'string') return null;
	const text = css.trim();
	const N = '([-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?%?)';
	const alphaOf = (v) => (v === undefined ? 1 : v.endsWith('%') ? Number(v.slice(0, -1)) / 100 : Number(v));
	const channel = (v, full) => (v.endsWith('%') ? (Number(v.slice(0, -1)) / 100) * full : Number(v));
	const done = (rgb, alpha) =>
		[...rgb, alpha].every((v) => Number.isFinite(v)) ? [...rgb.map((v) => Math.min(255, Math.max(0, v))), Math.min(1, Math.max(0, alpha))] : null;
	const srgb = new RegExp(`^color\\(\\s*srgb\\s+${N}\\s+${N}\\s+${N}\\s*(?:/\\s*${N}\\s*)?\\)$`, 'i').exec(text);
	if (srgb) return done([1, 2, 3].map((i) => channel(srgb[i], 1) * 255), alphaOf(srgb[4]));
	const legacy = new RegExp(`^rgba?\\(\\s*${N}\\s*,\\s*${N}\\s*,\\s*${N}\\s*(?:,\\s*${N}\\s*)?\\)$`, 'i').exec(text);
	const modern = legacy ?? new RegExp(`^rgba?\\(\\s*${N}\\s+${N}\\s+${N}\\s*(?:/\\s*${N}\\s*)?\\)$`, 'i').exec(text);
	if (modern) return done([1, 2, 3].map((i) => channel(modern[i], 255)), alphaOf(modern[4]));
	const O = '([-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?%?|none)';
	const ok = new RegExp(`^oklch\\(\\s*${O}\\s+${O}\\s+${O}(?:deg)?\\s*(?:/\\s*${O}\\s*)?\\)$`, 'i').exec(text);
	if (ok) {
		const num = (v, full) => (v === 'none' ? 0 : channel(v, full));
		const L = num(ok[1], 1);
		const C = num(ok[2], 0.4);
		const H = (num(ok[3], 1) * Math.PI) / 180;
		const a = C * Math.cos(H);
		const b = C * Math.sin(H);
		const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
		const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
		const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
		const linear = [
			4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
			-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
			-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
		];
		const encode = (v) => {
			const c = Math.min(1, Math.max(0, v));
			return (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255;
		};
		return done(linear.map(encode), ok[4] === undefined ? 1 : ok[4] === 'none' ? 0 : alphaOf(ok[4]));
	}
	return null;
}

/**
 * **A comma list split at its top level**, so a comma inside `rgb(…)` or a
 * gradient stays put. `[]` for `none` or nothing. Self-contained.
 */
export function splitList(text) {
	if (typeof text !== 'string' || text.trim() === '' || text.trim() === 'none') return [];
	const parts = [];
	let depth = 0;
	let from = 0;
	for (let at = 0; at < text.length; at++) {
		if (text[at] === '(') depth++;
		else if (text[at] === ')') depth--;
		else if (text[at] === ',' && depth === 0) {
			parts.push(text.slice(from, at).trim());
			from = at + 1;
		}
	}
	parts.push(text.slice(from).trim());
	return parts;
}

/**
 * **One background-image layer as the wash it lays down**: the colour `C`
 * of a flat `linear-gradient(C, C)`, `[r, g, b, a]`, and `null` for anything
 * else, a gradient whose stops differ, a `url()` and a radial gradient
 * included. Self-contained, but calls `readColour` and `splitList` by name.
 */
export function washOf(layer) {
	if (typeof layer !== 'string') return null;
	const inner = /^linear-gradient\((.*)\)$/is.exec(layer.trim());
	if (!inner) return null;
	const stops = splitList(inner[1]);
	if (stops.length !== 2) return null;
	const [first, second] = stops.map((stop) => readColour(stop));
	if (first === null || second === null || first.some((v, i) => v !== second[i])) return null;
	return first;
}

/**
 * **Where one background layer paints**, in the coordinates of its
 * positioning `area`, `{ left, top, width, height }` (the padding box, in
 * px): `{ left, top, right, bottom }`, or `'repeats'` where it tiles on
 * either axis, or `null` where a value does not resolve, which a caller takes
 * as "it may paint anywhere". `size`, `x`, `y` and `repeat` are the layer's
 * own computed `background-size`, `background-position-x`, `-y` and
 * `background-repeat`. `auto` and `cover`/`contain` take the whole of the
 * area on that axis, the most an image can cover, since a `url()`'s own size
 * is not known here. Self-contained.
 */
export function paintedBox({ size, x, y, repeat }, area) {
	const rep = (repeat ?? '').trim().split(/\s+/);
	if (!(rep.length === 1 ? rep[0] === 'no-repeat' : rep.every((one) => one === 'no-repeat'))) return 'repeats';
	const length = (token, full) => {
		if (token === undefined || token === 'auto') return full;
		const px = /^(-?\d*\.?\d+)px$/.exec(token);
		if (px) return Number(px[1]);
		const pc = /^(-?\d*\.?\d+)%$/.exec(token);
		if (pc) return (Number(pc[1]) / 100) * full;
		return null;
	};
	const sized = (size ?? 'auto').trim();
	let width;
	let height;
	if (sized === 'cover' || sized === 'contain') {
		width = area.width;
		height = area.height;
	} else {
		const [w, h] = sized.split(/\s+/);
		width = length(w, area.width);
		height = length(h ?? 'auto', area.height);
	}
	if (width === null || height === null) return null;
	const offset = (token, full, image, start, end) => {
		const text = (token ?? '').trim();
		const free = full - image;
		const part = (value) => {
			const px = /^(-?\d*\.?\d+)px$/.exec(value);
			if (px) return Number(px[1]);
			const pc = /^(-?\d*\.?\d+)%$/.exec(value);
			if (pc) return (Number(pc[1]) / 100) * free;
			return null;
		};
		const words = text.split(/\s+/);
		if (words[0] === start || words[0] === end || words[0] === 'center') {
			if (words[0] === 'center') return words.length === 1 ? free / 2 : null;
			const by = words.length === 1 ? 0 : part(words[1]);
			if (by === null || words.length > 2) return null;
			return words[0] === start ? by : free - by;
		}
		const calc = /^calc\((-?\d*\.?\d+)%\s*([+-])\s*(-?\d*\.?\d+)px\)$/.exec(text);
		if (calc) return (Number(calc[1]) / 100) * free + (calc[2] === '+' ? 1 : -1) * Number(calc[3]);
		return words.length === 1 ? part(text) : null;
	};
	const left = offset(x, area.width, width, 'left', 'right');
	const top = offset(y, area.height, height, 'top', 'bottom');
	if (left === null || top === null) return null;
	return { left: area.left + left, top: area.top + top, right: area.left + left + width, bottom: area.top + top + height };
}

/**
 * **The washes a surface's background images lay over its text**, top layer
 * first: each layer whose painted area (`paintedBox`) misses the `text` rect,
 * `{ left, top, right, bottom }`, is set aside; every other one, and every
 * one that tiles, must be a flat wash (`washOf`), or the whole is `null`.
 * `style` holds the surface's computed `backgroundImage`, `backgroundSize`,
 * `backgroundPositionX`, `backgroundPositionY` and `backgroundRepeat`;
 * `area` is its padding box. A list shorter than the images repeats, as CSS
 * repeats it. Self-contained, but calls the functions above by name.
 */
export function washesOver(style, area, text) {
	const images = splitList(style.backgroundImage);
	const lists = ['backgroundSize', 'backgroundPositionX', 'backgroundPositionY', 'backgroundRepeat'].map((key) => splitList(style[key]));
	const out = [];
	for (let at = 0; at < images.length; at++) {
		const [size, x, y, repeat] = lists.map((list) => (list.length === 0 ? undefined : list[at % list.length]));
		const box = paintedBox({ size, x, y, repeat }, area);
		const misses = box !== null && box !== 'repeats' && (box.right <= text.left + 0.5 || box.left >= text.right - 0.5 || box.bottom <= text.top + 0.5 || box.top >= text.bottom - 0.5);
		if (misses) continue;
		const wash = washOf(images[at]);
		if (wash === null) return null;
		out.push(wash);
	}
	return out;
}

/** Colour `top`, `[r, g, b, a]` with `a` from 0 to 1, laid over an opaque `under`. */
export function over(top, under) {
	const alpha = top[3] ?? 1;
	return [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha)).concat(1);
}

/**
 * **What a stack of paints adds up to**: `layers` from the top down, each
 * `[r, g, b, a]`, the last of them opaque, composited from the bottom up the
 * way a browser lays one surface on another. Null where no layer is opaque,
 * since there is then nothing to lay the rest on. Self-contained, like
 * `readColour`.
 */
export function flatten(layers) {
	const base = layers.findIndex((layer) => (layer[3] ?? 1) >= 1);
	if (base === -1) return null;
	let out = [layers[base][0], layers[base][1], layers[base][2], 1];
	for (let at = base - 1; at >= 0; at--) {
		const alpha = layers[at][3] ?? 1;
		out = [0, 1, 2].map((i) => layers[at][i] * alpha + out[i] * (1 - alpha)).concat(1);
	}
	return out;
}

/**
 * The WCAG contrast of text colour `fore` on an opaque `ground`, both
 * `[r, g, b, a]`, to two places. `fore`'s alpha is laid over the ground first,
 * so transparent text is 1.
 */
export function contrastRatio(fore, ground) {
	const alpha = fore[3] ?? 1;
	const ink = [0, 1, 2].map((i) => fore[i] * alpha + ground[i] * (1 - alpha));
	const lum = (rgb) =>
		rgb
			.map((v) => {
				const c = v / 255;
				return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
			})
			.reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
	const [hi, lo] = [lum(ink), lum(ground.slice(0, 3))].sort((a, b) => b - a);
	return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/** The lowest ratio body text may read at: WCAG's 4.5:1 (`docs/UI.md` §6), a dropdown's text among it. */
export const MIN_RATIO = 4.5;

/** WCAG's 3:1, for large text and for a glyph a reader must see (1.4.11, `docs/UI.md` §6). */
export const LARGE_RATIO = 3;

/**
 * **Two colours, `[r, g, b, a]`, as one**: within 0.6 of a level per channel,
 * the rounding a browser's serialising leaves, and 0.01 of alpha. The one
 * tolerance "is this the theme's muted" is read with, in the page and here.
 * Self-contained.
 */
export function sameColour(a, b) {
	if (!a || !b) return false;
	return [0, 1, 2, 3].every((i) => Math.abs((a[i] ?? 1) - (b[i] ?? 1)) < (i === 3 ? 0.01 : 0.6));
}

/**
 * **The one pass test for muted text on a theme surface**: the ink is the
 * theme's muted and reads exactly what that colour reads on the same ground,
 * never a floor (`docs/UI.md` §6). Takes a `readsThemeMuted` reading or a
 * theme-surface reading of `MUTED_READER`'s, both of which carry `exact` and
 * `sameRatio`; a missing reading fails.
 */
export const isThemeMuted = (reading) => Boolean(reading?.exact && reading.sameRatio);

/**
 * **Every root that captures the theme's muted**, as a selector: the sheet
 * view, the layout editor pane and the component picker, and off the body the
 * anchored panel, the snapshots window, the compendium picker and the **Reset
 * triggers** menu's two lines, and the compendium editor's tab, each of which declares `--sheetsmith-theme-muted: var(--text-muted)`
 * at no specificity (`docs/UI.md` §1, `docs/features/muted-text-contrast.md`).
 * A check reads the theme's muted where the stylesheet captured it, so the two
 * cannot disagree about what "the theme's muted" is. The stylesheet's capture
 * rule is the source: `contrast.test.mjs` reads its list and holds this to it.
 */
export const MUTED_ROOTS =
	'.sheetsmith-view, .sheetsmith-layout-editor-pane, .sheetsmith-picker, .sheetsmith-panel, .sheetsmith-snapshots-modal, .sheetsmith-compendium-picker-modal, .sheetsmith-compendium-editor-pane, .sheetsmith-trigger-name, .sheetsmith-trigger-reason';

/**
 * **The page's copy of this file's arithmetic**, as source: every plain
 * function above (`readColour`, `over`, `flatten`, `splitList`, `washOf`,
 * `paintedBox`, `washesOver`, `contrastRatio`), `inset(el, padding)`, an
 * element's box less its border or its border and padding, and
 * `groundOf(el)`, the surface under
 * an element: its own background and every one under it, walked to the first
 * opaque one and flattened, or the body's where none is opaque; null where
 * any of them does not read. `groundOf(el, textEl)` measures under
 * `textEl`'s content box, `el` itself by default: a background layer that
 * misses it is set aside, one under it must be a wash, else the ground is null
 * (see the header). `inkOf(el)` is the colour its text is painted in,
`sameColour` the tolerance above, `hexOf(c)` a colour as hex with any alpha
after a slash, `colourIn(root, value)` a CSS colour value resolved where `root`
resolves it (the body's where `root` is null), and `themeMutedIn(root)` the
theme's muted as that root captured it, or null where it captured nothing.
 *
 * **`readsThemeMuted(el)`, the row 1 reading** (`docs/UI.md` §6: on a theme
 * surface the bar is the theme's own pair): the element's ink against the
 * theme's muted as its nearest root captured it (`MUTED_ROOTS`, read through a
 * probe whose colour is `var(--sheetsmith-theme-muted)`), and both on the
 * element's ground. `exact` says the ink is that colour, `sameRatio` that it
 * reads what that colour reads there; a check asserts both and never a floor.
 * **Outside every root** (app chrome hung off the body: Obsidian's own `Menu`,
 * the anchored panel) the theme's muted is `--text-muted` as the body
 * resolves it, since no Sheetsmith rule redefines it above a root. Null where
 * a root captured nothing or a colour does not read, which a check reports
 * rather than passes.
 *
 * Put it at the top of any page expression that measures contrast, so the
 * page and `contrast.test.mjs` run the same code.
 */
export const PAGE_HELPERS = `
	const readColour = ${readColour.toString()};
	const over = ${over.toString()};
	const flatten = ${flatten.toString()};
	const splitList = ${splitList.toString()};
	const washOf = ${washOf.toString()};
	const paintedBox = ${paintedBox.toString()};
	const washesOver = ${washesOver.toString()};
	const contrastRatio = ${contrastRatio.toString()};
	// An element's box less its border, or its border and its padding.
	const inset = (el, padding) => {
		const box = el.getBoundingClientRect();
		const style = getComputedStyle(el);
		const side = (name) => parseFloat(style['border' + name + 'Width'] || '0') + (padding ? parseFloat(style['padding' + name] || '0') : 0);
		const left = box.left + side('Left');
		const top = box.top + side('Top');
		return { left, top, right: box.right - side('Right'), bottom: box.bottom - side('Bottom'), width: box.right - side('Right') - left, height: box.bottom - side('Bottom') - top };
	};
	const groundOf = (el, textEl = el) => {
		const text = inset(textEl, true);
		const layers = [];
		for (let at = el; at; at = at.parentElement) {
			const style = getComputedStyle(at);
			const washes = washesOver(style, inset(at, false), text);
			if (washes === null) return null;
			const paint = readColour(style.backgroundColor);
			if (paint === null) return null;
			layers.push(...washes, paint);
			if (paint[3] >= 1 || washes.some((wash) => wash[3] >= 1)) return flatten(layers);
		}
		const body = readColour(getComputedStyle(document.body).backgroundColor);
		return body === null ? null : flatten([...layers, body]);
	};
	const sameColour = ${sameColour.toString()};
	// The colour text is painted in: the fill wins over \`color\` where it is set.
	const inkOf = (el) => {
		const style = getComputedStyle(el);
		return readColour(style.getPropertyValue('-webkit-text-fill-color') || style.color);
	};
	const hexOf = (c) => c === null ? null : '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('') + ((c[3] ?? 1) < 1 ? '/' + Math.round(c[3] * 100) / 100 : '');
	// A colour value resolved where \`root\` resolves it, the body's outside every root.
	const colourIn = (root, value) => {
		const probe = document.createElement('span');
		probe.style.color = value;
		(root ?? document.body).appendChild(probe);
		const found = readColour(getComputedStyle(probe).color);
		probe.remove();
		return found;
	};
	// The theme's muted where \`root\` captured it; outside every root, the body's own.
	const themeMutedIn = (root) => {
		if (root && getComputedStyle(root).getPropertyValue('--sheetsmith-theme-muted').trim() === '') return null;
		return colourIn(root, root ? 'var(--sheetsmith-theme-muted)' : 'var(--text-muted)');
	};
	const readsThemeMuted = (el) => {
		const muted = themeMutedIn(el.closest(${JSON.stringify(MUTED_ROOTS)}));
		const ink = inkOf(el);
		const ground = groundOf(el);
		if (muted === null || ink === null || ground === null) return null;
		const ratio = contrastRatio(ink, ground);
		const mutedRatio = contrastRatio(muted, ground);
		return {
			ink: hexOf(ink),
			muted: hexOf(muted),
			ground: hexOf(ground),
			ratio,
			mutedRatio,
			exact: sameColour(ink, muted),
			sameRatio: ratio === mutedRatio,
		};
	};
`;

/**
 * An expression yielding a reading of every `<select>` under the element
 * `scopeExpr` yields: per select, its classes, its accessible name, the closed
 * face's ratio and, per option and group label, the text and its ratio.
 */
export const dropdownsIn = (scopeExpr) => `(() => {
	${PAGE_HELPERS}
	const scope = ${scopeExpr};
	if (!scope) return null;
	// The window's Canvas in the select's own colour scheme.
	const canvasOf = (select) => {
		const probe = select.ownerDocument.createElement('span');
		probe.style.backgroundColor = 'Canvas';
		select.parentElement.appendChild(probe);
		const found = readColour(getComputedStyle(probe).backgroundColor);
		probe.remove();
		return found !== null && found[3] >= 1 ? found : [255, 255, 255, 1];
	};
	// A ratio, or null where a colour in it did not read.
	const ratio = (fore, ground) => (fore === null || ground === null ? null : contrastRatio(fore, ground));
	return [...scope.querySelectorAll('select')].map((select) => {
		const stack = select.parentElement?.classList.contains('sheetsmith-select-stack') ? select.parentElement : null;
		const face = stack?.querySelector(':scope > .sheetsmith-select-face') ?? null;
		const faceShown = face !== null && getComputedStyle(face).display !== 'none';
		const ground = groundOf(select, faceShown ? face : select);
		const selectPaint = readColour(getComputedStyle(select).backgroundColor);
		const list = selectPaint === null ? null : over(selectPaint, canvasOf(select));
		const items = [...select.querySelectorAll('option, optgroup')].map((item) => {
			const itemPaint = readColour(getComputedStyle(item).backgroundColor);
			const own = itemPaint === null || list === null ? null : over(itemPaint, list);
			return {
				kind: item.tagName.toLowerCase(),
				text: item.tagName === 'OPTGROUP' ? item.label : item.text,
				disabled: item.disabled,
				color: getComputedStyle(item).color,
				fill: getComputedStyle(item).getPropertyValue('-webkit-text-fill-color'),
				background: getComputedStyle(item).backgroundColor,
				ratio: ratio(inkOf(item), own),
			};
		});
		return {
			classes: select.className,
			name: select.getAttribute('aria-label') ?? select.closest('.setting-item')?.querySelector('.setting-item-name')?.textContent ?? '',
			faced: faceShown,
			shown: select.getClientRects().length > 0,
			closed: ratio(inkOf(faceShown ? face : select), ground),
			items,
		};
	});
})()`;

/**
 * Every reading under `MIN_RATIO`, as sentences naming the select and the
 * text, for a check to fail on; empty where every one reads.
 */
export function shortfalls(readings, where) {
	const out = [];
	for (const one of readings) {
		const who = `${where}: ${one.name || one.classes}`;
		const said = (ratio) => (ratio === null ? 'unreadable' : `${ratio}:1`);
		const short = (ratio) => ratio === null || ratio < MIN_RATIO;
		if (short(one.closed)) out.push(`${who} closed face ${said(one.closed)}`);
		for (const item of one.items) {
			if (short(item.ratio)) {
				out.push(`${who} ${item.kind} "${item.text}" ${said(item.ratio)} (color ${item.color}, fill ${item.fill}, background ${item.background})`);
			}
		}
	}
	return out;
}
