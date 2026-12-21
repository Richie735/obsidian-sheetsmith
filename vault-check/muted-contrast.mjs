/*
 * **Muted text read against whose pair it is** (`docs/UI.md` §6, owner ruling
 * 2026-12-19, `docs/features/muted-text-contrast.md`), for
 * `checks/muted-text-contrast.mjs`.
 *
 * Every muted text or glyph in a scope is sorted by the ground under it:
 *
 * - **A theme surface**: no fill of Sheetsmith's lies between the text and
 *   the first opaque fill under it. A fill is Sheetsmith's where an element
 *   with a `sheetsmith-` class paints it, or it is a theme fill the plugin
 *   chose to put muted text on (`CHOSEN_FILLS`), and it is not one of the
 *   theme's own surface colours (`THEME_SURFACES`); a fill any other element
 *   paints is the theme's, a theme's own hover on a setting row among them. The
 *   text must read exactly the theme's muted, as its nearest root captured it,
 *   and so exactly what that pair reads there: the theme's choice, never a
 *   floor of ours.
 * - **A composed ground**: a fill of Sheetsmith's under the text, a hover
 *   fill, a wash, a tint, a mix, or a theme fill Sheetsmith chose to put muted
 *   on (`--tag-background`, an app menu item's selected fill). The text must read at least its bar: 4.5:1, 3:1
 *   where it is large or a glyph, lowered to what the theme's muted reads on
 *   the theme's layers alone beneath where that pair is itself under the base
 *   (`barOf`).
 *
 * "Muted" is the ink, not the rule: an element whose colour is the theme's
 * muted, the raised muted its root derived (`--sheetsmith-muted-raised`,
 * `src/styles/tokens.css`), or whatever `--text-muted` resolves to on the
 * element itself (`follows`). The last is how a doubled hover is read: where
 * two composed layers stack under the pointer, a surface sets `--text-muted`
 * to `--text-normal`, and what it moved still owes the bar. Two elements are
 * read on a composed ground whatever their ink (`NAMED_TARGETS`), because their
 * fix took them off muted by a rule of their own. Links are exempt everywhere
 * (`EXEMPT`, §6's named exception).
 *
 * The arithmetic is plain functions held by `muted-contrast.test.mjs`; the
 * reading is `MUTED_READER`, page source that runs after `PAGE_HELPERS`
 * (`contrast.mjs`), so the page and the test share the compositing.
 */

import { isThemeMuted, LARGE_RATIO, MIN_RATIO, MUTED_ROOTS } from './contrast.mjs';

/** The two bars a reading takes its base from, one spelling each (`contrast.mjs`). */
export const RATIOS = { text: MIN_RATIO, large: LARGE_RATIO };

/**
 * **The base bar for one reading**: `ratios.large` for a glyph, or for large
 * text (24px, or 18.66px at bold), and `ratios.text` otherwise. `size` in px,
 * `weight` numeric. Self-contained, so it is sent into the page as its own
 * source; the bars come in as an argument for the same reason.
 */
export function baseBar({ size, weight, glyph }, ratios = RATIOS) {
	if (glyph) return ratios.large;
	if (size >= 24 || (size >= 18.66 && weight >= 700)) return ratios.large;
	return ratios.text;
}

/**
 * **The bar on a composed ground**: the base, or what the theme's muted reads
 * on the theme surface beneath where that is lower. The ruling's words: no
 * lower than the theme pair underneath, 4.5:1 wherever that pair clears it.
 * Self-contained.
 */
export function barOf(base, beneath) {
	return typeof beneath === 'number' ? Math.min(base, beneath) : base;
}

/**
 * **The theme's own surfaces**: the fills a theme pairs its text with, so muted
 * on one of them is the theme's pair. The four backgrounds, the field fill a
 * theme draws an input on, and the modal's and the menu's, which Obsidian's own
 * muted text sits on. `--tag-background` is deliberately not one: the ruling
 * counts it a theme fill Sheetsmith chose to put muted on.
 */
export const THEME_SURFACES = [
	'--background-primary',
	'--background-primary-alt',
	'--background-secondary',
	'--background-secondary-alt',
	'--background-modifier-form-field',
	'--modal-background',
	'--menu-background',
];

/**
 * Read on a composed ground whatever their ink, since a rule of their own took
 * them off muted: the record group's name, normal over the hover token (#6),
 * and the group chip's remove glyph in `--tag-color` (#12)
 * (`docs/features/muted-text-contrast.md`, the surface table). What a surface
 * moved to `--text-normal` through `--text-muted` needs no name here: it
 * `follows`.
 */
export const NAMED_TARGETS = ['.sheetsmith-record-group-name', '.sheetsmith-group-chip-remove'].join(', ');

/**
 * **Theme fills the plugin chose to put muted text on**, though another
 * element paints them, so they compose the ground as a fill of Sheetsmith's
 * does: Obsidian's menu item, whose selected fill lies under the **Reset
 * triggers** menu's unbound name and reason. The app pairs that fill with
 * muted only for a glyph (`.menu-item-icon`), never for text, since a label
 * item is never selected; the muted text there is the plugin's, as the muted
 * glyph on `--tag-background` is (the ruling's words: "a theme fill Sheetsmith
 * chose to put muted on"). A theme fill the theme itself writes its muted text
 * on, ITS Theme's setting row, stays the theme's.
 */
export const CHOSEN_FILLS = '.menu-item';

/**
 * Never read: a link keeps the theme's colour on every surface (§6's named
 * exception), and a disabled control is exempt from contrast and says so.
 */
export const EXEMPT = [
	'a',
	'.internal-link',
	'.external-link',
	':disabled',
	'[aria-disabled="true"]',
	'.is-disabled',
].join(', ');

/**
 * **Deferred by the owner, read and logged but held to nothing**: a stray group
 * chip's muted name on the tag fill, with the chip's name in its BACKLOG row.
 */
export const DEFERRED = '.sheetsmith-group-chip-stray > span:first-child';

/**
 * **The page side**, after `PAGE_HELPERS`: `mutedReadings(scope)` is every
 * muted text, field value and glyph under `scope` that is drawn, not faded and
 * not exempt, each as a plain object:
 *
 * `{ kind: 'theme' | 'composed', where, by, text, ink, muted, raised, ground,
 * beneath, ratio, mutedRatio, sameRatio, beneathRatio, base, bar, exact, isRaised, follows, named,
 * glyph, deferred, approximate }`, colours as hex, `by` the elements that
 * composed the ground, `null` ratios where a colour did not read. A root that captured no
 * muted gives `{ kind: 'unreadable', where, why }`, which a check fails on.
 *
 * `surfaceOf(el, surfaces)` is the sort itself, exposed for the test.
 */
export const MUTED_READER = `
	const RATIOS = ${JSON.stringify(RATIOS)};
	const baseBar = ${baseBar.toString()};
	const barOf = ${barOf.toString()};
	const THEME_SURFACES = ${JSON.stringify(THEME_SURFACES)};
	const NAMED_TARGETS = ${JSON.stringify(NAMED_TARGETS)};
	const EXEMPT = ${JSON.stringify(EXEMPT)};
	const DEFERRED = ${JSON.stringify(DEFERRED)};
	const CHOSEN_FILLS = ${JSON.stringify(CHOSEN_FILLS)};
	// The colour \`--text-muted\` resolves to on an element, by its computed value, whose \`var()\`s are already substituted.
	const resolved = new Map();
	const mutedOn = (el) => {
		const value = getComputedStyle(el).getPropertyValue('--text-muted').trim();
		if (!resolved.has(value)) resolved.set(value, value === '' ? null : colourIn(null, value));
		return resolved.get(value);
	};
	// What one root resolves: the theme's muted, the raised muted, and the theme's opaque surfaces.
	const palettes = new Map();
	const paletteOf = (root) => {
		if (palettes.has(root)) return palettes.get(root);
		const muted = themeMutedIn(root);
		const palette = muted === null ? null : {
			muted,
			raised: root ? colourIn(root, 'var(--sheetsmith-muted-raised, transparent)') : null,
			surfaces: THEME_SURFACES.map((name) => colourIn(root, 'var(' + name + ', transparent)')).filter((c) => c !== null && c[3] >= 1),
		};
		palettes.set(root, palette);
		return palette;
	};
	const nameOf = (el) => {
		const own = [...(el.classList ?? [])].filter((c) => c.startsWith('sheetsmith-') || c === 'menu-item' || c === 'selected' || c === 'setting-item');
		return el.tagName.toLowerCase() + own.map((c) => '.' + c).join('');
	};
	/*
	 * **The sort, by whose layer each fill is.** Walk from the element up,
	 * laying each fill under the last. A fill an element of Sheetsmith's paints
	 * (a 'sheetsmith-' class, or a Table's row or cell, which carry none and
	 * which a rule of ours paints on hover), or one in CHOSEN_FILLS, is ours unless it is
	 * opaque and one of the theme's surface colours; a fill any other element
	 * paints is the theme's, a theme's own hover on a setting row among them. The ground is every layer down to the first opaque one; the surface
	 * beneath is the theme's layers alone, down to the first opaque one of
	 * those. Any layer of ours on the way makes the ground composed.
	 */
	const ours = (el) =>
		[...(el.classList ?? [])].some((c) => c.startsWith('sheetsmith-')) ||
		(['TR', 'TD', 'TH'].includes(el.tagName) && el.closest?.('.sheetsmith-table') != null) ||
		(el.matches?.(CHOSEN_FILLS) ?? false);
	const surfaceOf = (el, surfaces) => {
		const text = inset(el, true);
		const layers = [];
		const theirs = [];
		const by = [];
		let ground = null;
		let approximate = false;
		const isTheme = (paint) => surfaces.some((surface) => sameColour(surface, paint));
		for (let at = el; at; at = at.parentElement) {
			const style = getComputedStyle(at);
			// A scroll shadow (a 'local' cover over a 'scroll' shadow) lies exactly
			// under its cover where the box does not overflow, so it paints the
			// box's own colour and is set aside; where it overflows it is set
			// aside too and the reading is marked approximate.
			const shadowed = /local/.test(style.backgroundAttachment ?? '');
			if (shadowed && at.scrollWidth > at.clientWidth + 1) approximate = true;
			const washes = shadowed ? [] : washesOver(style, inset(at, false), text);
			const paint = readColour(style.backgroundColor);
			if (washes === null || paint === null) return null;
			const mine = ours(at);
			for (const [colour, wash] of [...washes.map((one) => [one, true]), [paint, false]]) {
				if (colour[3] <= 0) continue;
				const theme = !mine || (!wash && colour[3] >= 1 && isTheme(colour));
				if (ground === null) {
					layers.push(colour);
					if (!theme && !by.includes(nameOf(at))) by.push(nameOf(at));
					if (colour[3] >= 1) ground = flatten(layers);
				}
				if (theme) theirs.push(colour);
				if (theme && colour[3] >= 1) return { ground, beneath: flatten(theirs), composed: by.length > 0, by, approximate };
			}
		}
		const body = readColour(getComputedStyle(document.body).backgroundColor);
		if (body === null) return null;
		if (ground === null) ground = flatten([...layers, body]);
		return { ground, beneath: flatten([...theirs, body]), composed: by.length > 0, by, approximate };
	};
	const fieldTypes = ['checkbox', 'radio', 'range', 'color', 'hidden', 'file', 'button', 'submit'];
	const isGlyph = (el) => el.tagName.toLowerCase() === 'svg';
	const hasText = (el) =>
		[...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim() !== '') ||
		(el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !fieldTypes.includes(el.type))) && el.value.trim() !== '';
	const faded = (el) => {
		for (let at = el; at && at !== document.body; at = at.parentElement) if (parseFloat(getComputedStyle(at).opacity) < 1) return true;
		return false;
	};
	const mutedReadings = (scope) => {
		const out = [];
		const unreadRoots = new Set();
		const all = [scope, ...scope.querySelectorAll('*')];
		for (const el of all) {
			if (!(isGlyph(el) || hasText(el))) continue;
			if (el.closest(EXEMPT)) continue;
			const box = el.getBoundingClientRect();
			if (box.width <= 1 || box.height <= 1) continue;
			const style = getComputedStyle(el);
			if (style.visibility !== 'visible' || style.display === 'none' || faded(el)) continue;
			const root = el.closest(${JSON.stringify(MUTED_ROOTS)});
			const palette = paletteOf(root);
			if (palette === null) {
				// Once per root: every element under it would say the same.
				if (!unreadRoots.has(root)) out.push({ kind: 'unreadable', where: root ? nameOf(root) : 'body', why: 'this root captured no muted (--sheetsmith-theme-muted is unset), or it did not read' });
				unreadRoots.add(root);
				continue;
			}
			const glyph = isGlyph(el);
			const ink = inkOf(el);
			const exact = sameColour(ink, palette.muted);
			const isRaised = palette.raised !== null && palette.raised[3] > 0 && sameColour(ink, palette.raised);
			const follows = !exact && !isRaised && sameColour(ink, mutedOn(el));
			const named = el.closest(NAMED_TARGETS) !== null;
			if (!exact && !isRaised && !follows && !named) continue;
			const surface = surfaceOf(el, palette.surfaces);
			const text = (glyph ? el.closest('[aria-label]')?.getAttribute('aria-label') ?? 'glyph' : ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) ? el.value : [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('')).trim().slice(0, 40);
			if (surface === null || ink === null || palette.muted === null) {
				out.push({ kind: 'unreadable', where: nameOf(el), text, why: 'a colour under it did not read' });
				continue;
			}
			// On a theme surface only the theme's or the raised muted is a row 1
			// reading: ink that follows a doubled hover's --text-normal there is a
			// value's own colour, and a named target's is its own rule's.
			if (!surface.composed && !exact && !isRaised) continue;
			const size = parseFloat(style.fontSize);
			const weight = parseInt(style.fontWeight, 10);
			const base = baseBar({ size, weight, glyph }, RATIOS);
			const beneathRatio = contrastRatio(palette.muted, surface.beneath);
			const ratio = contrastRatio(ink, surface.ground);
			const mutedRatio = contrastRatio(palette.muted, surface.ground);
			out.push({
				kind: surface.composed ? 'composed' : 'theme',
				where: nameOf(el),
				by: surface.by,
				text,
				ink: hexOf(ink),
				muted: hexOf(palette.muted),
				raised: hexOf(palette.raised),
				ground: hexOf(surface.ground),
				beneath: hexOf(surface.beneath),
				ratio,
				mutedRatio,
				sameRatio: ratio === mutedRatio,
				beneathRatio,
				base,
				bar: barOf(base, beneathRatio),
				exact,
				isRaised,
				follows,
				named,
				glyph,
				deferred: el.closest(DEFERRED) !== null,
				approximate: surface.approximate,
			});
		}
		return out;
	};
`;

/**
 * **Every composed reading under its bar**, as sentences naming the element,
 * its text, the ratio and the bar, and what composed the ground; an
 * unreadable reading is a failure too, never a pass. Deferred readings are
 * left out: the log says them.
 */
export function shortfalls(readings, where) {
	const out = [];
	for (const one of readings) {
		if (one.kind === 'unreadable') out.push(`${where}: ${one.where}${one.text ? ` "${one.text}"` : ''} unreadable: ${one.why}`);
		else if (one.kind === 'composed' && !one.deferred && (one.ratio === null || one.ratio < one.bar)) {
			out.push(`${where}: ${one.where} "${one.text}" ${one.ratio}:1, under its bar of ${one.bar} (${one.ink} on ${one.ground}, composed by ${one.by.join(' < ')})`);
		}
	}
	return out;
}

/**
 * **Every theme-surface reading that is not the theme's muted**: a composed
 * surface's redefinition reaching a theme surface nested inside it, which a
 * reset owes (`src/styles/tokens.css`).
 */
export function leaks(readings, where) {
	return readings
		.filter((one) => one.kind === 'theme' && !isThemeMuted(one))
		.map((one) => `${where}: ${one.where} "${one.text}" reads ${one.ink}, not the theme's muted ${one.muted}, on the theme surface ${one.ground}`);
}

/**
 * **The lowest reading per composed surface**, for the log: one line per
 * surface, named by the element that composed the ground nearest the text,
 * with its ratio, its bar and how many readings it holds.
 */
export function lowestBySurface(readings) {
	const by = new Map();
	for (const one of readings) {
		if (one.kind !== 'composed') continue;
		const key = one.by[0] ?? one.where;
		const held = by.get(key);
		if (held === undefined) by.set(key, { surface: key, lowest: one, count: 1 });
		else {
			held.count++;
			if ((one.ratio ?? -1) < (held.lowest.ratio ?? -1)) held.lowest = one;
		}
	}
	return [...by.values()].map(({ surface, lowest, count }) =>
		`${surface}: lowest ${lowest.ratio}:1 against a bar of ${lowest.bar} (${lowest.where} "${lowest.text}", ${count} read)${lowest.deferred ? ', deferred' : ''}`,
	);
}
