/*
 * The contrast of a snapshot's disabled fields against their own field, in both
 * themes (`docs/features/character-snapshots.md` § Read-only, "What `disabled`
 * costs against `docs/UI.md`").
 *
 * The freeze makes a text field `readonly` and disables every other field, and
 * the app paints a disabled field dimmed, which `src/styles/` lifts inside
 * `.sheetsmith-snapshot`.
 * WCAG exempts an inactive control from 1.4.3, which is a licence, not an
 * argument, so the spec asks for the number: where a field's text reads under
 * 3:1 against its own background, the land stop decides whether `src/styles/`
 * lifts it inside `.sheetsmith-snapshot`.
 *
 * Read off the populated harness sheet snapshotted (`surface=snapshot`), after
 * `npm run harness`. For each frozen `input`, `select` and `textarea` that is
 * drawn: its text colour with its alpha and every ancestor's `opacity`
 * multiplied in, composited over the first opaque background behind it, and the
 * WCAG ratio of the two, for every field that paints its own text. Prints the lowest, the highest, and each family's
 * lowest, per theme.
 *
 * **Then the buttons the freeze marks `aria-disabled`**, which the app paints
 * at `opacity: .7` (`button[aria-disabled=true]`, its own rule). Each is read
 * by what a reader sees of it: a text button's label against WCAG 1.4.3's
 * 4.5:1 (Add row, Add record), an icon button's glyph and a ring's or a Track
 * segment's edge against 1.4.11's 3:1 for a control's boundary (trash, a
 * stepper, an empty ring, an empty segment), lit and unlit apart. Each kind's
 * lowest, per theme, beside what it reads with its own dim lifted.
 *
 *   node harness/measure-snapshot-contrast.mjs
 */

import { fileURLToPath } from 'node:url';
import { CHROME, launch, loadStaged } from './cdp.mjs';

if (!CHROME) {
	console.error('No Chrome-family browser found.');
	process.exit(1);
}
const root = fileURLToPath(new URL('.', import.meta.url));

const measure = `(() => {
	const parse = (value) => {
		// \`color-mix()\` computes to \`color(srgb r g b / a)\`, in 0 to 1.
		const mixed = value.match(/color\\(srgb ([^)]+)\\)/);
		if (mixed) {
			const [r, g, b, a = '1'] = mixed[1].split(/[ ,/]+/).filter(Boolean).map(Number);
			return [r * 255, g * 255, b * 255, Number(a)];
		}
		const found = value.match(/rgba?\\(([^)]+)\\)/);
		if (!found) return null;
		const [r, g, b, a = '1'] = found[1].split(/[ ,/]+/).filter(Boolean);
		return [Number(r), Number(g), Number(b), Number(a)];
	};
	const over = (top, under) => top.slice(0, 3).map((c, i) => c * top[3] + under[i] * (1 - top[3]));
	const lum = (rgb) => {
		const [r, g, b] = rgb.map((c) => {
			const s = c / 255;
			return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const ratio = (a, b) => {
		const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
		return (hi + 0.05) / (lo + 0.05);
	};
	/** The background behind an element, its translucent layers composited down. */
	const backdrop = (el) => {
		const layers = [];
		for (let at = el; at; at = at.parentElement) {
			const bg = parse(getComputedStyle(at).backgroundColor);
			if (bg && bg[3] > 0) {
				layers.push(bg);
				if (bg[3] >= 1) break;
			}
		}
		let base = [255, 255, 255];
		for (const layer of layers.reverse()) base = over(layer, base);
		return base;
	};
	const opacity = (el) => {
		let o = 1;
		for (let at = el; at; at = at.parentElement) o *= Number(getComputedStyle(at).opacity);
		return o;
	};
	const family = (el) => {
		const cell = el.closest('[class*="sheetsmith-"][data-sheetsmith-type]') ?? el.closest('.sheetsmith-cell');
		return cell?.getAttribute('data-sheetsmith-type') ?? el.className.split(' ').find((one) => one.startsWith('sheetsmith-')) ?? el.tagName.toLowerCase();
	};
	const fields = Array.from(document.querySelectorAll('.sheetsmith-snapshot :is(input, select, textarea):is(:disabled, [readonly])'))
		.filter((el) => el.getBoundingClientRect().width > 0 && el.checkVisibility({ visibilityProperty: true }) && el.type !== 'checkbox');
	// A field whose own text is transparent is drawn by a layer over it — a
	// select's face, Rich text's rendered prose, a link field's painted
	// anchor — so its own colour is not what a reader sees. Left out.
	return fields.flatMap((el) => {
		const style = getComputedStyle(el);
		const text = parse(style.color);
		if (text === null || text[3] === 0) return [];
		const under = backdrop(el);
		const seen = over([text[0], text[1], text[2], text[3] * opacity(el)], under);
		return [{ family: family(el), value: el.value.slice(0, 30), ratio: Math.round(ratio(seen, under) * 100) / 100 }];
	});
})()`;

/**
 * The blocked buttons, and the Track segments inside a blocked control, each
 * named by the part a reader sees: its label, its glyph, its edge or its fill.
 */
const measureButtons = `(() => {
	${measure.slice(measure.indexOf('const parse'), measure.indexOf('const fields'))}
	const shown = (el) => el.getBoundingClientRect().width > 0 && el.checkVisibility({ visibilityProperty: true });
	const round = (n) => Math.round(n * 100) / 100;
	const named = (el) => el.className.toString().split(' ').find((one) => one.startsWith('sheetsmith-')) ?? el.tagName.toLowerCase();
	const read = (el, part, colour, under) => {
		const paint = parse(colour);
		if (paint === null || paint[3] === 0) return null;
		const seen = over([paint[0], paint[1], paint[2], paint[3] * opacity(el)], under);
		// What the same part reads with the element's own dim lifted: the
		// ancestors' opacity kept, the element's own put back to 1.
		const own = Number(getComputedStyle(el).opacity);
		const lifted = over([paint[0], paint[1], paint[2], paint[3] * (opacity(el) / (own || 1))], under);
		return {
			kind: named(el) + ' ' + part,
			opacity: round(opacity(el)),
			ratio: round(ratio(seen, under)),
			undimmed: round(ratio(lifted, under)),
		};
	};
	const found = [];
	const blocked = Array.from(document.querySelectorAll('.sheetsmith-snapshot .sheetsmith-grid button[aria-disabled="true"], .sheetsmith-snapshot .sheetsmith-grid [role="button"][aria-disabled="true"]')).filter(shown);
	for (const el of blocked) {
		const style = getComputedStyle(el);
		const under = backdrop(el.parentElement ?? el);
		const svg = el.querySelector('svg');
		const text = (el.textContent ?? '').trim();
		const ring = el.className.toString().includes('sheetsmith-level-ring');
		if (ring) {
			// The edge carries a ring's state; a part-trained ring's fill is a
			// deliberate gradation toward the page, so it is not its boundary.
			const lit = el.className.toString().includes('sheetsmith-level-ring-on');
			found.push(read(el, lit ? 'lit edge' : 'edge', style.borderTopColor, under));
		} else if (svg) {
			found.push(read(el, 'glyph', getComputedStyle(svg).stroke !== 'none' ? getComputedStyle(svg).color : style.color, backdrop(el)));
		} else if (text !== '') {
			found.push(read(el, 'label', style.color, backdrop(el)));
		}
	}
	const segments = Array.from(document.querySelectorAll('.sheetsmith-snapshot .sheetsmith-grid .sheetsmith-track-segment')).filter(shown);
	for (const el of segments) {
		const style = getComputedStyle(el);
		const under = backdrop(el.parentElement ?? el);
		const lit = el.className.toString().includes('sheetsmith-track-segment-on');
		found.push(read(el, lit ? 'lit edge' : 'edge', style.borderTopColor, under));
	}
	return found.filter((one) => one !== null);
})()`;

const browser = await launch();
try {
	for (const theme of ['light', 'dark']) {
		await loadStaged(browser, `file://${root}index.html?surface=snapshot&theme=${theme}&bar=off`, {
			width: 1400,
			height: 1200,
		});
		const read = await browser.evaluate(measure);
		if (read.length === 0) throw new Error(`no frozen field drawn in ${theme}`);
		const sorted = [...read].sort((a, b) => a.ratio - b.ratio);
		const lowest = new Map();
		for (const one of sorted) if (!lowest.has(one.family)) lowest.set(one.family, one);
		console.log(`${theme}: ${read.length} fields, lowest ${sorted[0].ratio}:1, highest ${sorted.at(-1).ratio}:1`);
		for (const [name, one] of lowest) console.log(`  ${name.padEnd(28)} ${String(one.ratio).padStart(5)}:1  ("${one.value}")`);

		const buttons = await browser.evaluate(measureButtons);
		if (buttons.length === 0) throw new Error(`no blocked button drawn in ${theme}`);
		const byKind = new Map();
		for (const one of [...buttons].sort((a, b) => a.ratio - b.ratio)) if (!byKind.has(one.kind)) byKind.set(one.kind, one);
		console.log(`${theme}: ${buttons.length} blocked button parts, each kind's lowest`);
		for (const [kind, one] of [...byKind].sort((a, b) => a[1].ratio - b[1].ratio)) {
			console.log(`  ${kind.padEnd(40)} ${String(one.ratio).padStart(5)}:1  (opacity ${one.opacity}; ${one.undimmed}:1 undimmed)`);
		}
	}
} finally {
	await browser.close();
}
