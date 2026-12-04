/*
 * A Pool's value sits against its ceiling's slash, checked in the real app
 * (`docs/features/pool-value-hugs-ceiling.md`, § The fixture and the checks).
 *
 * **Ink is read off the pixels, not computed from font metrics.** The value is
 * drawn `tabular-nums`, which a canvas `measureText` cannot apply, so a
 * metric-based reading would place a digit by its proportional advance. Each
 * reading instead photographs the reading's row through the protocol, decodes
 * the PNG in the page, and finds, inside each element's own box, the first and
 * last pixel column holding a pixel at least half as far from that box's
 * background as its darkest ink is, which puts an antialiased edge where the
 * outline is, to the capture's pixel (half a CSS pixel on a 2x display).
 *
 * The sheet's width is moved with the left sidebar (`drive.mjs`), and the
 * largest text size by an inline `font-size` on the sheet's `.sheetsmith-view`
 * set for the reading and removed in a `finally`, so no file is touched. The
 * card's centre line in a shot is a 1px overlay added to the page for the shot
 * and removed straight after: it exists nowhere in the plugin.
 */

import {
	click,
	clickMatching,
	inComponent,
	inSheet,
	noteBytes,
	press,
	selectAll,
	settle,
	type,
	until,
	wait,
	waitForWrite,
	WRITE_BOUND_MS,
} from '../drive.mjs';

/** The note every check opens, as a vault path. */
export const note = 'Characters/Pools.md';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, 'Sheetsmith layouts/Pool variations.sheetsmith'];

/**
 * The least contrast, in 0–255 luminance, a region must hold to have any ink:
 * below it the box is empty, and half of nothing would find noise.
 */
const INK_FLOOR = 24;

/** The page-side expression yielding the opened sheet's `.sheetsmith-view`. */
const VIEW = `(root.classList.contains('sheetsmith-view') ? root : root.querySelector('.sheetsmith-view'))`;

/**
 * The boxes a reading is made of, for one Pool: the card's content box, the
 * value field's box and content box, the slash, the ceiling, and the computed
 * styles a check asks about. Scrolls the card into view first, so the pixels a
 * later capture reads are on screen.
 */
const boxes = (ctx, label) =>
	inComponent(
		ctx,
		label,
		`const card = component.closest('.sheetsmith-pool') ?? component.querySelector('.sheetsmith-pool') ?? component;
		card.scrollIntoView({ block: 'center' });
		const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
		const px = (v) => parseFloat(v) || 0;
		const cs = getComputedStyle(card);
		const c = rect(card);
		const value = card.querySelector('.sheetsmith-pool-current');
		const vs = getComputedStyle(value);
		const v = rect(value);
		const slash = card.querySelector('.sheetsmith-pool-separator');
		const max = card.querySelector('.sheetsmith-pool-ceiling .sheetsmith-pool-max');
		// One \`ch\` at the value's font, as the engine resolves it: a probe
		// \`1ch\` wide inside the field's own parent, removed at once.
		const probe = value.parentElement.createDiv();
		probe.setCssStyles({ position: 'absolute', visibility: 'hidden', width: '1ch', font: vs.font, fontSize: vs.fontSize, fontWeight: vs.fontWeight });
		const ch = probe.getBoundingClientRect().width;
		probe.remove();
		return {
			card: { ...c, contentLeft: c.left + px(cs.borderLeftWidth) + px(cs.paddingLeft), contentRight: c.right - px(cs.borderRightWidth) - px(cs.paddingRight) },
			hasCeilingClass: card.classList.contains('sheetsmith-pool-has-ceiling'),
			value: {
				...v,
				contentLeft: v.left + px(vs.borderLeftWidth) + px(vs.paddingLeft),
				contentRight: v.right - px(vs.borderRightWidth) - px(vs.paddingRight),
				textAlign: vs.textAlign,
				minWidth: px(vs.minWidth),
				paddingEnd: px(vs.paddingInlineEnd),
				boxShadow: vs.boxShadow,
				outlineOffset: vs.outlineOffset,
				background: vs.backgroundColor,
				fontSize: px(vs.fontSize),
				ch,
				text: value.value === '' ? value.placeholder : value.value,
			},
			slash: slash ? { ...rect(slash), background: getComputedStyle(slash).backgroundColor } : null,
			ceiling: max ? { ...rect(max), background: getComputedStyle(max).backgroundColor } : null,
		};`,
	);

/**
 * Photograph `clip` and find the ink inside each of `regions` (CSS-pixel rects):
 * the first and last pixel column, in CSS pixels, holding a pixel that differs
 * from the region's own background by at least half its darkest ink's distance.
 * The background is the commonest luminance in the region.
 */
async function inkIn(ctx, clip, regions) {
	const { data } = await ctx.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
	return ctx.evaluate(`(async () => {
		const image = new Image();
		image.src = 'data:image/png;base64,${data}';
		await image.decode();
		const canvas = document.createElement('canvas');
		canvas.width = image.width;
		canvas.height = image.height;
		const g = canvas.getContext('2d');
		g.drawImage(image, 0, 0);
		const pixels = g.getImageData(0, 0, image.width, image.height).data;
		const scale = image.width / ${clip.width};
		const lum = (x, y) => { const i = (y * image.width + x) * 4; return 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]; };
		const regions = ${JSON.stringify(regions)};
		return regions.map((r) => {
			if (r === null) return null;
			const x0 = Math.max(0, Math.floor((r.left - ${clip.x}) * scale));
			const x1 = Math.min(image.width - 1, Math.ceil((r.right - ${clip.x}) * scale) - 1);
			const y0 = Math.max(0, Math.floor((r.top - ${clip.y}) * scale));
			const y1 = Math.min(image.height - 1, Math.ceil((r.bottom - ${clip.y}) * scale) - 1);
			const counts = new Map();
			for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = Math.round(lum(x, y)); counts.set(k, (counts.get(k) ?? 0) + 1); }
			const bg = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
			// Half the region's full contrast: an antialiased column counts as
			// ink once the glyph covers about half of one of its pixels, which
			// puts the edge where the outline is.
			let peak = 0;
			for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) peak = Math.max(peak, Math.abs(lum(x, y) - bg));
			if (peak < ${INK_FLOOR}) return null;
			const threshold = peak / 2;
			let first = null;
			let last = null;
			for (let x = x0; x <= x1; x++) {
				for (let y = y0; y <= y1; y++) {
					if (Math.abs(lum(x, y) - bg) > threshold) { first ??= x; last = x; break; }
				}
			}
			if (first === null) return null;
			let top = null;
			let bottom = null;
			for (let y = y0; y <= y1; y++) {
				for (let x = x0; x <= x1; x++) {
					if (Math.abs(lum(x, y) - bg) > threshold) { top ??= y; bottom = y; break; }
				}
			}
			return { start: ${clip.x} + first / scale, end: ${clip.x} + (last + 1) / scale, top: ${clip.y} + top / scale, bottom: ${clip.y} + (bottom + 1) / scale };
		});
	})()`);
}

const round = (n) => (n === null || n === undefined ? null : Math.round(n * 10) / 10);

/**
 * One Pool's reading, measured: its boxes, the ink of the value, the slash and
 * the ceiling, and the distances a check asks about. The pointer is moved off
 * the sheet first, so no hover fill is read as ink.
 */
async function reading(ctx, label) {
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
	await wait(150);
	const b = await boxes(ctx, label);
	const clip = { x: b.card.left, y: b.card.top, width: b.card.width, height: b.card.height };
	const [value, slash, ceiling] = await inkIn(ctx, clip, [b.value, b.slash, b.ceiling]);
	const cardCentre = (b.card.contentLeft + b.card.contentRight) / 2;
	const inkEnd = ceiling?.end ?? value?.end ?? null;
	const wrapped = b.slash !== null && b.slash.top >= b.value.top + b.value.height / 2;
	return {
		...b,
		ink: { value, slash, ceiling },
		cardCentre,
		wrapped,
		digitToSlash: value && slash ? slash.start - value.end : null,
		slashToCeiling: slash && ceiling ? ceiling.start - slash.end : null,
		boxToSlashBox: b.slash ? b.slash.left - b.value.right : null,
		digitToContentEnd: value ? b.value.contentRight - value.end : null,
		/** Where the reading's ink is centred, right of the card's content centre. */
		readingOffset: value && inkEnd !== null && !wrapped ? (value.start + inkEnd) / 2 - cardCentre : null,
		valueOffset: value ? (value.start + value.end) / 2 - cardCentre : null,
	};
}

/** A reading as one log line. */
const describe = (label, r) =>
	`${label} "${r.value.text}": value ${round(r.value.fontSize)}px, card ${round(r.card.width)}px, box ${round(r.value.width)}px (min ${round(r.value.minWidth)}, ` +
	`${round(r.value.minWidth / r.value.ch)}ch, ch ${round(r.value.ch)}), align ${r.value.textAlign}, ` +
	`digit-to-slash ${round(r.digitToSlash)}px, slash-to-ceiling ${round(r.slashToCeiling)}px, box-to-slash-box ${round(r.boxToSlashBox)}px, ` +
	`reading ink centre ${round(r.readingOffset)}px right of the card's, value ink centre ${round(r.valueOffset)}px` +
	`${r.wrapped ? ', ceiling wrapped' : ''}, has-ceiling ${r.hasCeilingClass}`;

/** The sheet's text size, set inline for a reading at the largest setting and cleared by `clearTextSize`. */
const setTextSize = (ctx, size) =>
	inSheet(ctx, `const view = ${VIEW}; view.style.fontSize = ${JSON.stringify(size)}; return true;`).then(() => frames(ctx));
const clearTextSize = (ctx) => inSheet(ctx, `const view = ${VIEW}; view.style.removeProperty('font-size'); return true;`).then(() => frames(ctx));

/**
 * Page-side: a function waiting two frames and then `after` ms. A frame is
 * `requestAnimationFrame` or 100ms, whichever comes first, because a hidden
 * window (minimised, or on another desktop) runs no frames at all, and a wait
 * on one alone hung every call past the CLI's 30s. Layout is still forced by
 * every rect a reading takes, so the readings do not depend on a frame.
 */
const FRAMES = `(() => { const frame = () => new Promise((done) => { requestAnimationFrame(() => done()); setTimeout(done, 100); }); return (after) => frame().then(frame).then(() => new Promise((done) => setTimeout(done, after))); })()`;

/** Two frames and a beat, so the view's `ResizeObserver` passes have run. */
const frames = (ctx) =>
	ctx.evaluate(`${FRAMES}(150).then(() => true)`);

/**
 * Set the left sidebar to `size` (expanding it if collapsed), and wait for the
 * sheet to settle. Not `drive.mjs`'s `setPaneSize`: that one measures a named
 * component and waits on bare animation frames, which a hidden window never runs.
 */
const setSidebar = (ctx, size) =>
	ctx.evaluate(`(async () => {
		const split = app.workspace.leftSplit;
		if (split.collapsed) split.expand();
		split.setSize(${Number(size)});
		await ${FRAMES}(150);
		return split.collapsed ? null : split.size;
	})()`);

/**
 * The wrap state of the four Pools at each sidebar size the page can reach,
 * read in one evaluate. A Pool's ceiling has wrapped when its slash's box
 * starts below the middle of its value's box.
 */
const survey = (ctx) =>
	inSheet(
		ctx,
		`return (async () => {
		const split = app.workspace.leftSplit;
		const original = { size: split.size, collapsed: split.collapsed };
		if (split.collapsed) split.expand();
		const frames = () => ${FRAMES}(60);
		const state = () => Object.fromEntries(['Hit dice', 'Hit points', 'Luck', 'Narrow hit dice'].map((label) => {
			const heading = [...root.querySelectorAll('.sheetsmith-component-label')].find((el) => el.textContent === label);
			const card = heading.closest('.sheetsmith-pool');
			const value = card.querySelector('.sheetsmith-pool-current').getBoundingClientRect();
			const slash = card.querySelector('.sheetsmith-pool-separator')?.getBoundingClientRect();
			return [label, { card: Math.round(card.getBoundingClientRect().width * 10) / 10, wrapped: slash ? slash.top >= value.top + value.height / 2 : null, box: Math.round(value.width * 10) / 10 }];
		}));
		const rows = [];
		for (let size = 0; size < 3000; size += 40) {
			split.setSize(size);
			// No frame between sizes: each rect read below forces the layout,
			// container queries included, and a hidden window's throttled
			// timers would put a survey of frames past the CLI's 30s.
			if (split.collapsed) break;
			const row = { size: split.size, ...state() };
			rows.push(row);
			// Past here the wide cards wrap too, which no pane is chosen from,
			// and each step costs a layout: a CLI call is cut off at 30s.
			if (row['Hit dice'].wrapped || row['Hit points'].wrapped) break;
		}
		split.setSize(original.size);
		if (original.collapsed) split.collapse();
		await frames();
		return rows;
	})()`,
	);

/**
 * The two sidebar sizes every check reads at. **Wide** is the sidebar at its
 * narrowest. **Narrow** is the widest sidebar at which Narrow hit dice's ceiling
 * has wrapped under its value while Hit dice, Hit points and Luck have not: the
 * most squeezed sheet on which the three wide cards still read on one line.
 * Found once per run and kept, since the window does not change between checks.
 */
let panes = null;
async function paneSizes(ctx) {
	if (panes !== null) return panes;
	const rows = await survey(ctx);
	const wide = rows[0];
	const fits = rows.filter((row) => row['Narrow hit dice'].wrapped && !row['Hit dice'].wrapped && !row['Hit points'].wrapped);
	if (fits.length === 0) throw new Error(`No sidebar size wraps Narrow hit dice alone: ${JSON.stringify(rows)}`);
	panes = { wide: wide.size, narrow: fits[fits.length - 1].size, rows };
	return panes;
}

/**
 * Photograph a Pool with a 1px line on its card's content centre. The line is
 * a fixed element on `document.body` for the capture only, removed in a
 * `finally`.
 */
async function shotWithCentre(ctx, label, suffix) {
	await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
	const b = await boxes(ctx, label);
	const centre = (b.card.contentLeft + b.card.contentRight) / 2;
	await ctx.evaluate(`(() => {
		const line = document.body.createDiv();
		line.id = 'sheetsmith-vault-check-centre';
		line.setCssStyles({ position: 'fixed', left: '${centre - 0.5}px', top: '${b.card.top}px', width: '1px', height: '${b.card.height}px', background: 'rgb(255, 0, 128)', zIndex: '99999', pointerEvents: 'none' });
		return true;
	})()`);
	try {
		await ctx.shot(label, suffix);
	} finally {
		await ctx.evaluate(`document.getElementById('sheetsmith-vault-check-centre')?.remove() ?? true`);
	}
}

/**
 * Type `text` into a field found by its accessible name, commit it with Enter,
 * and wait for the write and the redraw. A field already holding `text` is left
 * alone, since committing it would write nothing to wait for.
 */
async function commit(ctx, label, name, text) {
	const held = await inComponent(ctx, label, `return component.querySelector('[aria-label="${name}"]')?.value ?? null;`);
	if (held === text) return;
	const before = noteBytes(ctx, ctx.note);
	await click(ctx, label, name);
	await selectAll(ctx);
	await type(ctx, text);
	await press(ctx, 'Enter');
	await waitForWrite(ctx, ctx.note, before);
	await until(
		() => inComponent(ctx, label, `return component.querySelector('[aria-label="${name}"]')?.value === ${JSON.stringify(text)};`),
		WRITE_BOUND_MS,
		`${label}: ${name} did not redraw as ${text}`,
	);
	// Off the field, so a reading sees it at rest rather than focused.
	await ctx.evaluate('document.activeElement?.blur?.() ?? true');
	await frames(ctx);
}

/** The Pools every reading covers. */
const POOLS = ['Hit dice', 'Hit points', 'Luck', 'Narrow hit dice'];

/** A Pool's name as a shot's file name. */
const slugOf = (label) => label.toLowerCase().replace(/ /g, '-');

/**
 * The values every centring reading takes: one, two and three digits, with
 * Hit points' typed maximum raised to hold each.
 */
const DIGITS = [
	{ value: '3', hp: '7', max: '12' },
	{ value: '18', hp: '18', max: '27' },
	{ value: '120', hp: '120', max: '150' },
];

/** Put Hit dice and Hit points at one row of `DIGITS`. */
async function setDigits(ctx, row) {
	await commit(ctx, 'Hit points', 'Hit points maximum', row.max);
	await commit(ctx, 'Hit points', 'Hit points', row.hp);
	await commit(ctx, 'Hit dice', 'Hit dice', row.value);
}

/** The largest distance, in px, the reading's boxes, or its ink, may sit from the card's centre. */
const CENTRE_LIMIT = 2;

/**
 * **A value starting with `1` is the accepted exception, with a ceiling**
 * (`docs/features/pool-value-hugs-ceiling.md`). A tabular `1` draws narrow ink
 * in a full digit's slot, so a box centred on the card puts its ink right of
 * centre: 3.8px at worst (Hit points `120` at `text=24`, 0.09em). Its ink is
 * held to 0.15em of the value's size instead of 2px, and its leading side
 * spacing to 0.2em instead of 0.08em (measured 3.5–6.4px, 0.13–0.16em), so
 * the cost is bounded and a regression past it still fails.
 */
const LEADING_ONE_INK = 0.15;
const LEADING_ONE_START = 0.2;

export const checks = [
	{
		// Shots and readings, asserting nothing, so the same check run before the
		// change photographs the same cards at the same widths.
		name: 'evidence',
		async run(ctx) {
			const { wide, narrow, rows } = await paneSizes(ctx);
			const at = (size) => rows.find((row) => row.size === size);
			ctx.log(`wide: sidebar ${wide}, ${JSON.stringify(at(wide))}`);
			ctx.log(`narrow: sidebar ${narrow}, ${JSON.stringify(at(narrow))}`);
			for (const [pane, size] of [['wide', wide], ['narrow', narrow]]) {
				await setSidebar(ctx, size);
				for (const label of POOLS) ctx.log(`${pane}: ${describe(label, await reading(ctx, label))}`);
				for (const label of ['Hit dice', 'Hit points', 'Luck']) {
					await shotWithCentre(ctx, label, `${label.toLowerCase().replace(/ /g, '-')}-${pane}`);
				}
			}
			await setSidebar(ctx, wide);
			try {
				await setTextSize(ctx, '24px');
				for (const label of POOLS) ctx.log(`wide, text 24: ${describe(label, await reading(ctx, label))}`);
				await shotWithCentre(ctx, 'Hit dice', 'hit-dice-wide-large');
			} finally {
				await clearTextSize(ctx);
			}
		},
	},
	{
		name: 'reading writes nothing',
		async run(ctx) {
			await ctx.close();
			await ctx.open();
			ctx.expect((await settle(ctx, ctx.note)).equals(ctx.original), true, 'the note is byte-identical after it is read');
		},
	},
	{
		name: 'ink on the card centre, against the slash',
		async run(ctx) {
			const { wide, narrow } = await paneSizes(ctx);
			// Every reading is taken and logged before a failure is reported, so
			// one run measures every digit count, pane and size.
			const failures = [];
			const expect = (ok, what) => {
				if (!ok) failures.push(what);
			};
			const offsets = [];
			for (const row of DIGITS) {
				await setDigits(ctx, row);
				for (const [pane, size] of [['wide', wide], ['narrow', narrow]]) {
					await setSidebar(ctx, size);
					for (const text of ['default', 'large']) {
						if (text === 'large') await setTextSize(ctx, '24px');
						try {
							for (const label of ['Hit dice', 'Hit points']) {
								const r = await reading(ctx, label);
								const em = r.value.fontSize;
								const what = `${label} "${r.value.text}", ${pane}, ${text}`;
								const leadingOne = r.value.text.startsWith('1');
								const inkLimit = leadingOne ? LEADING_ONE_INK * em : CENTRE_LIMIT;
								ctx.log(`${pane}, ${text}: ${describe(label, r)}`);
								expect(r.value.textAlign === 'center', `${what}: text-align ${r.value.textAlign}`);
								if (r.wrapped) {
									const line = await inComponent(
										ctx,
										label,
										`const b = component.closest('.sheetsmith-pool').querySelector('.sheetsmith-pool-ceiling').getBoundingClientRect(); return (b.left + b.right) / 2;`,
									);
									const box = (r.value.left + r.value.right) / 2 - r.cardCentre;
									offsets.push({ label, digits: r.value.text.length, pane, text, box, offset: r.valueOffset, wrapped: true });
									expect(Math.abs(box) <= CENTRE_LIMIT, `${what}: wrapped value's box ${round(box)}px from the centre`);
									expect(Math.abs(r.valueOffset) <= inkLimit, `${what}: wrapped value's ink ${round(r.valueOffset)}px from the centre, over ${round(inkLimit)}`);
									expect(Math.abs(line - r.cardCentre) <= CENTRE_LIMIT, `${what}: wrapped ceiling ${round(line - r.cardCentre)}px from the centre`);
								} else {
									// The reading's boxes, the value's start to the ceiling's end, centred as one.
									const box = (r.value.left + r.ceiling.right) / 2 - r.cardCentre;
									offsets.push({ label, digits: r.value.text.length, pane, text, box, offset: r.readingOffset, gap: r.digitToSlash, after: r.slashToCeiling });
									expect(Math.abs(box) <= CENTRE_LIMIT, `${what}: reading's boxes ${round(box)}px from the centre`);
									expect(Math.abs(r.readingOffset) <= inkLimit, `${what}: reading's ink ${round(r.readingOffset)}px from the centre, over ${round(inkLimit)}`);
									expect(Math.abs(r.boxToSlashBox - 2) <= 0.25, `${what}: box to slash box ${round(r.boxToSlashBox)}px, not 2`);
									expect(r.digitToSlash <= 0.25 * em, `${what}: digit to slash ${round(r.digitToSlash)}px, over 0.25em (${round(0.25 * em)})`);
									expect(Math.abs(r.digitToSlash - r.slashToCeiling) <= 0.12 * em, `${what}: digit to slash ${round(r.digitToSlash)} against slash to ceiling ${round(r.slashToCeiling)}, over 0.12em apart`);
								}
								const start = r.ink.value.start - r.value.contentLeft;
								const end = r.value.contentRight - r.ink.value.end;
								const startLimit = (leadingOne ? LEADING_ONE_START : 0.08) * em;
								expect(start >= -0.5 && start <= startLimit, `${what}: content start to ink ${round(start)}px, over ${round(startLimit)}`);
								expect(end >= -0.5 && end <= 0.08 * em, `${what}: ink to content end ${round(end)}px, over 0.08em (${round(0.08 * em)})`);
								await shotWithCentre(ctx, label, `${slugOf(label)}-${r.value.text.length}-${pane}-${text}`);
							}
						} finally {
							if (text === 'large') await clearTextSize(ctx);
						}
					}
				}
			}
			ctx.log(`offsets: ${JSON.stringify(offsets.map((o) => ({ ...o, box: round(o.box), offset: round(o.offset), gap: round(o.gap), after: round(o.after) })))}`);
			if (failures.length > 0) throw new Error(failures.join('; '));
		},
	},
	{
		name: 'box is its digits',
		async run(ctx) {
			const { wide, narrow } = await paneSizes(ctx);
			await setSidebar(ctx, wide);
			for (const row of DIGITS) {
				await setDigits(ctx, row);
				for (const label of ['Hit dice', 'Hit points']) {
					const r = await reading(ctx, label);
					const n = r.value.text.length;
					const want = n * r.value.ch + 4;
					ctx.expect(Math.abs(r.value.width - want) <= 0.5, true, `${label} "${r.value.text}": box ${round(r.value.width)}px is ${n}ch + 4px (${round(want)})`);
					const fit = await inComponent(
						ctx,
						label,
						`const f = component.closest('.sheetsmith-pool').querySelector('.sheetsmith-pool-current'); return { scroll: f.scrollWidth, client: f.clientWidth, cut: f.classList.contains('sheetsmith-headline-cut') };`,
					);
					ctx.log(`${label} "${r.value.text}": box ${round(r.value.width)}px, scrollWidth ${fit.scroll} against clientWidth ${fit.client}, cut ${fit.cut}`);
					ctx.expect(fit.scroll - fit.client <= 1 && !fit.cut, true, `${label} "${r.value.text}": the digits fit their box`);
				}
			}
			const luck = await reading(ctx, 'Luck');
			ctx.expect(Math.abs(luck.value.width - 4 * luck.value.ch) <= 0.5, true, `Luck: box ${round(luck.value.width)} is 4ch (${round(4 * luck.value.ch)})`);
			await setDigits(ctx, DIGITS[0]);
			await setSidebar(ctx, narrow);
			const dice = await reading(ctx, 'Hit dice');
			ctx.log(`narrow: ${describe('Hit dice', dice)}`);
			ctx.expect(Math.abs(dice.value.width - (dice.value.ch + 4)) <= 0.5, true, `narrow: Hit dice's one-digit box ${round(dice.value.width)} is 1ch + 4px (${round(dice.value.ch + 4)})`);
			const narrowLuck = await reading(ctx, 'Luck');
			ctx.expect(Math.abs(narrowLuck.value.width - 2 * narrowLuck.value.ch) <= 0.5, true, `narrow: Luck's box ${round(narrowLuck.value.width)} is the narrow rule's 2ch (${round(2 * narrowLuck.value.ch)})`);
		},
	},
	{
		name: 'steps within a digit count hold still',
		async run(ctx) {
			const { wide } = await paneSizes(ctx);
			await setSidebar(ctx, wide);
			await commit(ctx, 'Hit points', 'Hit points maximum', '150');
			const where = () =>
				inComponent(
					ctx,
					'Hit points',
					`const card = component.closest('.sheetsmith-pool');
					const r = (sel) => card.querySelector(sel).getBoundingClientRect();
					const f = card.querySelector('.sheetsmith-pool-current');
					const probe = f.parentElement.createDiv();
					// The field's own family, size and weight: a ch in any other
					// font is not the width its digits step by.
					const fs = getComputedStyle(f);
					probe.setCssStyles({ position: 'absolute', visibility: 'hidden', width: '1ch', fontFamily: fs.fontFamily, fontSize: fs.fontSize, fontWeight: fs.fontWeight });
					const ch = probe.getBoundingClientRect().width;
					probe.remove();
					return { value: f.value, ch, boxLeft: r('.sheetsmith-pool-current').left, boxRight: r('.sheetsmith-pool-current').right, slash: r('.sheetsmith-pool-separator').left, ceiling: r('.sheetsmith-pool-max-input').left };`,
				);
			const step = async () => {
				await clickMatching(ctx, 'Hit points', '[aria-label="Increase Hit points"]');
				await wait(120);
				return where();
			};
			// Every sequence runs and logs before a failure is reported.
			const failures = [];
			const soft = (ok, what) => {
				if (!ok) failures.push(what);
			};
			const moved = (a, b) => Math.max(...['boxLeft', 'boxRight', 'slash', 'ceiling'].map((key) => Math.abs(b[key] - a[key])));
			const line = (one) => `${one.value}: box ${round(one.boxLeft)}–${round(one.boxRight)}, slash ${round(one.slash)}, ceiling ${round(one.ceiling)}`;
			for (const start of ['8', '98']) {
				await commit(ctx, 'Hit points', 'Hit points', start);
				const seen = [await where()];
				if (start === '8') await shotWithCentre(ctx, 'Hit points', 'at-8');
				for (let i = 0; i < 4; i++) {
					seen.push(await step());
					if (start === '8' && i < 2) await shotWithCentre(ctx, 'Hit points', `at-${seen[seen.length - 1].value}`);
				}
				ctx.log(`from ${start}: ${seen.map(line).join('; ')}`);
				const want = start === '8' ? ['8', '9', '10', '11', '12'] : ['98', '99', '100', '101', '102'];
				soft(JSON.stringify(seen.map((one) => one.value)) === JSON.stringify(want), `the values stepped from ${start}: ${seen.map((one) => one.value).join(', ')}`);
				for (let i = 1; i < seen.length; i++) {
					const [a, b] = [seen[i - 1], seen[i]];
					const crossing = a.value.length !== b.value.length;
					if (crossing) {
						const shift = b.slash - a.slash;
						ctx.log(`${a.value} → ${b.value}: the slash moved ${round(shift)}px, the value's box ${round(b.boxLeft - a.boxLeft)}px at its start; half a digit is ${round(b.ch / 2)}px`);
						soft(Math.abs(shift - b.ch / 2) <= 1, `${a.value} → ${b.value}: the slash moved ${round(shift)}px, not about half a digit (${round(b.ch / 2)})`);
					} else {
						ctx.log(`${a.value} → ${b.value}: moved ${round(moved(a, b))}px`);
						soft(moved(a, b) <= 0.5, `${a.value} → ${b.value}: moved ${round(moved(a, b))}px within a digit count`);
					}
				}
				// Let the step window write before the next commit reads the note.
				await wait(1500);
			}
			if (failures.length > 0) throw new Error(failures.join('; '));
		},
	},
	{
		name: 'uncapped stays centred',
		async run(ctx) {
			const { wide, narrow } = await paneSizes(ctx);
			for (const [pane, size] of [['wide', wide], ['narrow', narrow]]) {
				await setSidebar(ctx, size);
				const r = await reading(ctx, 'Luck');
				ctx.log(`${pane}: ${describe('Luck', r)}`);
				ctx.expect(r.value.textAlign, 'center', `${pane}: Luck's text-align`);
				ctx.expect(r.hasCeilingClass, false, `${pane}: Luck's card carries no has-ceiling class`);
				ctx.expect(Math.abs(r.valueOffset) <= 0.5, true, `${pane}: Luck's digit is ${round(r.valueOffset)}px from the card's centre`);
			}
		},
	},
	{
		name: 'ring clear of the slash',
		async run(ctx) {
			const { wide } = await paneSizes(ctx);
			await setSidebar(ctx, wide);
			const ring = async (label, size) => {
				const at = await reading(ctx, label);
				await click(ctx, label, label);
				await frames(ctx);
				const focused = await boxes(ctx, label);
				const shadow = focused.value.boxShadow;
				ctx.log(`${label} at ${size}: box-shadow ${shadow}, outline-offset ${focused.value.outlineOffset}, background ${focused.value.background}`);
				ctx.expect(/inset/.test(shadow) && (shadow.match(/0px 0px 0px 1px/g) ?? []).length === 2, true, `${label} at ${size}: the ring is the half-inside pair`);
				ctx.expect(focused.value.outlineOffset, '-1px', `${label} at ${size}: outline-offset`);
				const outer = focused.value.right + 1;
				const innerEnd = focused.value.right - 1;
				const innerStart = focused.value.left + 1;
				const innerTop = focused.value.top + 1;
				const innerBottom = focused.value.bottom - 1;
				const layout = await inComponent(
					ctx,
					label,
					`const card = component.closest('.sheetsmith-pool'); return { card: card.getBoundingClientRect().height, reading: card.querySelector('.sheetsmith-pool-reading').getBoundingClientRect().height };`,
				);
				ctx.log(`${label} at ${size}: box ${round(focused.value.height)}px tall, ring inner edges ${round(at.ink.value.top - innerTop)}px above and ${round(innerBottom - at.ink.value.bottom)}px below the digit's ink; reading ${round(layout.reading)}px, card ${round(layout.card)}px tall`);
				ctx.expect(at.ink.value.top - innerTop >= 0.25, true, `${label} at ${size}: the ring's inner top edge stands 0.25px above the digit's ink (${round(at.ink.value.top - innerTop)})`);
				ctx.expect(innerBottom - at.ink.value.bottom >= 0.25, true, `${label} at ${size}: the ring's inner bottom edge stands 0.25px below the digit's ink (${round(innerBottom - at.ink.value.bottom)})`);
				ctx.log(`${label} at ${size}: ring outer edge ${round(at.ink.slash.start - outer)}px before the slash's ink; inner edges ${round(at.ink.value.start - innerStart)}px and ${round(innerEnd - at.ink.value.end)}px clear of the digit's ink`);
				ctx.expect(at.ink.slash.start - outer >= 0.5, true, `${label} at ${size}: the ring's outer edge stands 0.5px before the slash's ink`);
				ctx.expect(innerEnd - at.ink.value.end >= 0.25, true, `${label} at ${size}: the ring's inner end edge stands 0.25px after the digit's ink`);
				ctx.expect(at.ink.value.start - innerStart >= 0.25, true, `${label} at ${size}: the ring's inner start edge stands 0.25px before the digit's ink`);
				ctx.expect(focused.value.background !== 'rgba(0, 0, 0, 0)', true, `${label} at ${size}: the hovered box is filled`);
				ctx.expect([focused.slash.background, focused.ceiling.background].every((bg) => bg === 'rgba(0, 0, 0, 0)'), true, `${label} at ${size}: the slash and the ceiling are not`);
				// No centre line here: on a one-digit reading the card's centre
				// falls on the value box's end, so the line would lie over the
				// ring's edge and the 1px between it and the slash, which is what
				// this shot is for (`docs/features/pool-value-hugs-ceiling.md`).
				await ctx.shot(label, `${slugOf(label)}-${size}`);
				await press(ctx, 'Escape');
				await ctx.evaluate('document.activeElement?.blur?.() ?? true');
			};
			for (const label of ['Hit dice', 'Hit points']) await ring(label, 'default');
			try {
				await setTextSize(ctx, '24px');
				for (const label of ['Hit dice', 'Hit points']) await ring(label, 'large');
			} finally {
				await clearTextSize(ctx);
			}
		},
	},
	{
		name: 'stat block vital unchanged',
		async run(ctx) {
			const { wide } = await paneSizes(ctx);
			await setSidebar(ctx, wide);
			await ctx.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
			const vital = await inSheet(
				ctx,
				`const heading = [...root.querySelectorAll('.sheetsmith-stat-block-vital-label')].find((el) => el.textContent === 'HP');
				const tile = heading?.closest('.sheetsmith-stat-block-vital');
				if (!tile) return null;
				tile.scrollIntoView({ block: 'center' });
				const rect = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
				const value = tile.querySelector('.sheetsmith-record-input');
				const slash = tile.querySelector('.sheetsmith-pool-ceiling .sheetsmith-pool-separator') ?? tile.querySelector('.sheetsmith-pool-ceiling');
				const max = tile.querySelector('.sheetsmith-pool-ceiling .sheetsmith-pool-max');
				return {
					tile: rect(tile), value: rect(value), slash: slash ? rect(slash) : null, max: max ? rect(max) : null,
					text: value.value, align: getComputedStyle(value).textAlign,
					underCeilingClass: value.closest('.sheetsmith-pool-has-ceiling') !== null,
					slashText: slash?.textContent ?? null,
				};`,
			);
			ctx.expect(vital !== null, true, "Forms draws an HP vital");
			const clip = { x: vital.tile.left, y: vital.tile.top, width: vital.tile.width, height: vital.tile.height };
			const [value, slash] = await inkIn(ctx, clip, [vital.value, vital.slash]);
			ctx.log(`Forms HP "${vital.text}": box ${round(vital.value.width)}px, align ${vital.align}, box-to-slash-box ${round(vital.slash.left - vital.value.right)}px, digit-to-slash ink ${round(slash.start - value.end)}px, slash element "${vital.slashText}"`);
			ctx.expect(vital.align, 'center', "the vital's value is still centred");
			ctx.expect(vital.underCeilingClass, false, 'no has-ceiling ancestor');
		},
	},
	{
		name: "the ceilings' own gaps",
		async run(ctx) {
			const { wide } = await paneSizes(ctx);
			await setSidebar(ctx, wide);
			for (const text of ['default', 'large']) {
				if (text === 'large') await setTextSize(ctx, '24px');
				try {
					for (const label of ['Hit dice', 'Hit points']) {
						const r = await reading(ctx, label);
						ctx.log(`${text}: ${label}: slash ink to ceiling ink ${round(r.slashToCeiling)}px, slash box to ceiling box ${round(r.ceiling.left - r.slash.right)}px`);
					}
				} finally {
					if (text === 'large') await clearTextSize(ctx);
				}
			}
		},
	},
];
