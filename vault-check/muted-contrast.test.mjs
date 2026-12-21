import { Script } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { contrastRatio, PAGE_HELPERS } from './contrast.mjs';
import { barOf, baseBar, DEFERRED, leaks, lowestBySurface, MUTED_READER, NAMED_TARGETS, shortfalls } from './muted-contrast.mjs';

describe('baseBar', () => {
	it('holds body text to 4.5:1', () => {
		expect(baseBar({ size: 13, weight: 400, glyph: false })).toBe(4.5);
		expect(baseBar({ size: 18.66, weight: 600, glyph: false })).toBe(4.5);
	});

	it('holds large text and a glyph to 3:1', () => {
		expect(baseBar({ size: 24, weight: 400, glyph: false })).toBe(3);
		expect(baseBar({ size: 18.66, weight: 700, glyph: false })).toBe(3);
		expect(baseBar({ size: 13, weight: 400, glyph: true })).toBe(3);
	});
});

describe('barOf', () => {
	it("is the base where the theme's pair beneath clears it", () => {
		expect(barOf(4.5, 6.41)).toBe(4.5);
	});

	it("is the theme's pair beneath where that is under the base", () => {
		expect(barOf(4.5, 4.23)).toBe(4.23);
	});

	it('is the base where nothing beneath was read', () => {
		expect(barOf(3, undefined)).toBe(3);
	});
});

/*
 * A small fake page: elements with a tag, classes, a parent, a computed style
 * and a box, enough for the reader's walk. `closest` understands the plain
 * class and tag selectors the reader's lists use, and the one child selector
 * `DEFERRED` is, `.class > tag:first-child`.
 */
function page() {
	const styles = new Map();
	const base = {
		backgroundColor: 'rgba(0, 0, 0, 0)',
		backgroundImage: 'none',
		backgroundAttachment: 'scroll',
		color: 'rgb(0, 0, 0)',
		opacity: '1',
		visibility: 'visible',
		display: 'block',
		fontSize: '13px',
		fontWeight: '400',
		getPropertyValue: () => '',
	};
	const plain = (el, one) => (one.startsWith('.') ? el.classList.includes(one.slice(1)) : one === el.tagName.toLowerCase());
	const matches = (el, selector) =>
		selector.split(', ').some((one) => {
			const child = /^(\S+) > ([a-z]+):first-child$/.exec(one);
			if (child === null) return plain(el, one);
			return plain(el, child[2]) && el.parentElement !== null && plain(el.parentElement, child[1]) && el.parentElement.children[0] === el;
		});
	const element = (tag, classes, style = {}, parentElement = null, text = '') => {
		const el = {
			tagName: tag.toUpperCase(),
			classList: classes,
			parentElement,
			children: [],
			childNodes: text === '' ? [] : [{ nodeType: 3, textContent: text }],
			scrollWidth: 100,
			clientWidth: 100,
			getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20 }),
			matches: (selector) => matches(el, selector),
			closest(selector) {
				for (let at = el; at; at = at.parentElement) if (matches(at, selector)) return at;
				return null;
			},
			querySelectorAll: () => {
				const out = [];
				const walk = (node) => node.children.forEach((child) => (out.push(child), walk(child)));
				walk(el);
				return out;
			},
			appendChild: () => {},
		};
		parentElement?.children.push(el);
		styles.set(el, { ...base, ...style });
		return el;
	};
	return { styles, element };
}

/** Run the reader in the fake page, returning what `expression` yields. */
function read({ styles, root, captured, raised, surfaces, body }, expression, scope) {
	const probeColour = (value) => {
		if (value === 'var(--sheetsmith-theme-muted)' || value === 'var(--text-muted)') return captured;
		if (value.startsWith('var(--sheetsmith-muted-raised')) return raised;
		// A computed --text-muted, its var()s substituted: the colour itself.
		if (value.startsWith('rgb')) return value;
		const name = /^var\((--[-a-z]+)/.exec(value)?.[1];
		return surfaces[name] ?? 'rgba(0, 0, 0, 0)';
	};
	const document = {
		body,
		createElement: () => {
			const probe = { style: {}, remove: () => {} };
			styles.set(probe, { get color() { return probeColour(probe.style.color); } });
			return probe;
		},
	};
	const context = { document, scope, root, getComputedStyle: (el) => styles.get(el), result: undefined };
	new Script(`${PAGE_HELPERS}; ${MUTED_READER}; result = ${expression};`).runInNewContext(context);
	return context.result;
}

describe('the reader', () => {
	// ITS Theme light: a primary of #f8fbff, a primary-alt of #eef3fd, muted
	// #697580, the raised muted #525b64, and a hover fill of red at 40%.
	const SURFACES = { '--background-primary': 'rgb(248, 251, 255)', '--background-primary-alt': 'rgb(238, 243, 253)' };
	const MUTED = 'rgb(105, 117, 128)';
	const RAISED = 'rgb(82, 91, 100)';
	const HOVER = 'rgba(253, 115, 115, 0.4)';
	const NORMAL = 'rgb(48, 53, 58)';
	// ITS Theme light's tag fill, under a group chip.
	const TAG = 'rgb(198, 86, 86)';
	const build = () => {
		const { styles, element } = page();
		const body = element('body', [], { backgroundColor: 'rgb(255, 255, 255)' });
		const root = element('div', ['sheetsmith-view'], {
			backgroundColor: SURFACES['--background-primary'],
			getPropertyValue: (name) => (name === '--sheetsmith-theme-muted' ? MUTED : ''),
		}, body);
		return { styles, element, body, root, captured: MUTED, raised: RAISED, surfaces: SURFACES };
	};

	it("sorts muted on the theme's own surface as a theme reading, exact", () => {
		const world = build();
		const box = world.element('div', ['sheetsmith-record-set-box'], { backgroundColor: SURFACES['--background-primary-alt'] }, world.root);
		world.element('span', ['sheetsmith-record-add-label'], { color: MUTED }, box, 'Add spell');
		const [reading] = read(world, 'mutedReadings(scope)', box);
		expect(reading.kind).toBe('theme');
		expect(reading.exact).toBe(true);
		expect(reading.ratio).toBe(4.23);
		expect(leaks([reading], 'here')).toEqual([]);
	});

	it('sorts muted on a hover fill of ours as composed, and holds it to the bar', () => {
		const world = build();
		const card = world.element('div', ['sheetsmith-card'], { backgroundColor: HOVER }, world.root);
		world.element('div', ['sheetsmith-card-label'], { color: MUTED }, card, 'Strength');
		const [reading] = read(world, 'mutedReadings(scope)', card);
		expect(reading.kind).toBe('composed');
		expect(reading.by).toEqual(['div.sheetsmith-card']);
		expect(reading.ratio).toBeLessThan(4.5);
		expect(reading.bar).toBe(4.5);
		expect(shortfalls([reading], 'here')).toHaveLength(1);
	});

	it('passes the raised muted on the same fill', () => {
		const world = build();
		const card = world.element('div', ['sheetsmith-card'], { backgroundColor: HOVER }, world.root);
		world.element('div', ['sheetsmith-card-label'], { color: RAISED }, card, 'Strength');
		const [reading] = read(world, 'mutedReadings(scope)', card);
		expect(reading.isRaised).toBe(true);
		expect(reading.ratio).toBeGreaterThanOrEqual(4.5);
		expect(shortfalls([reading], 'here')).toEqual([]);
	});

	it("lowers the bar to the theme's pair beneath where that is under 4.5", () => {
		const world = build();
		const box = world.element('div', ['sheetsmith-table-box'], { backgroundColor: SURFACES['--background-primary-alt'] }, world.root);
		const row = world.element('tr', ['sheetsmith-row'], { backgroundColor: HOVER }, box);
		world.element('span', ['sheetsmith-note'], { color: RAISED }, row, 'note');
		const [reading] = read(world, 'mutedReadings(scope)', row);
		expect(reading.beneathRatio).toBe(contrastRatio([105, 117, 128, 1], [238, 243, 253, 1]));
		expect(reading.bar).toBe(reading.beneathRatio);
	});

	it("counts a Table row's hover as ours though the row carries no class: a rule of ours paints it", () => {
		const world = build();
		const table = world.element('table', ['sheetsmith-table'], { backgroundColor: SURFACES['--background-primary-alt'] }, world.root);
		const row = world.element('tr', [], { backgroundColor: HOVER }, table);
		world.element('span', ['sheetsmith-note'], { color: RAISED }, row, 'note');
		const [reading] = read(world, 'mutedReadings(scope)', row);
		expect(reading.kind).toBe('composed');
		expect(reading.by).toEqual(['tr']);
		expect(reading.beneathRatio).toBe(contrastRatio([105, 117, 128, 1], [238, 243, 253, 1]));
	});

	it("counts a fill another element paints as the theme's: a theme's hover on a setting row", () => {
		const world = build();
		const row = world.element('div', ['setting-item'], { backgroundColor: HOVER }, world.root);
		world.element('span', ['sheetsmith-component-reference'], { color: MUTED }, row, 'shapes');
		const surface = read(world, 'surfaceOf(scope, [[248, 251, 255, 1], [255, 255, 255, 1]])', row.children[0]);
		expect(surface.composed).toBe(false);
		expect(surface.by).toEqual([]);
	});

	it("counts an app menu item's selected fill as composed, a theme fill the plugin chose to put muted text on", () => {
		const world = build();
		const item = world.element('div', ['menu-item', 'selected'], { backgroundColor: HOVER }, world.body);
		world.element('span', ['sheetsmith-trigger-name'], { color: MUTED }, item, 'Short rest');
		const surface = read(world, 'surfaceOf(scope, [[248, 251, 255, 1], [255, 255, 255, 1]])', item.children[0]);
		expect(surface.composed).toBe(true);
		expect(surface.by).toEqual(['div.menu-item.selected']);
	});

	it('flags the raised muted reaching a theme surface as a leak', () => {
		const world = build();
		const tinted = world.element('div', ['sheetsmith-compare-changed'], { backgroundImage: 'linear-gradient(rgba(138, 92, 245, 0.12), rgba(138, 92, 245, 0.12))' }, world.root);
		const record = world.element('div', ['sheetsmith-record'], { backgroundColor: SURFACES['--background-primary-alt'] }, tinted);
		world.element('span', ['sheetsmith-record-struck'], { color: RAISED }, record, 'Shillelagh');
		const readings = read(world, 'mutedReadings(scope)', tinted);
		expect(leaks(readings, 'here')).toHaveLength(1);
	});

	it('says a root that captured nothing once, rather than passing what is under it', () => {
		const world = build();
		world.styles.get(world.root).getPropertyValue = () => '';
		world.element('span', ['a'], { color: MUTED }, world.root, 'one');
		world.element('span', ['b'], { color: MUTED }, world.root, 'two');
		const readings = read(world, 'mutedReadings(scope)', world.root);
		expect(readings).toHaveLength(1);
		expect(readings[0].kind).toBe('unreadable');
		expect(shortfalls(readings, 'here')).toHaveLength(1);
	});

	it('reads a field a doubled hover moved to --text-normal through --text-muted, and holds it to the bar', () => {
		const world = build();
		const card = world.element('div', ['sheetsmith-card'], { backgroundColor: HOVER }, world.root);
		const field = world.element('input', ['sheetsmith-card-note-input'], {
			backgroundColor: HOVER,
			color: NORMAL,
			getPropertyValue: (name) => (name === '--text-muted' ? NORMAL : ''),
		}, card);
		field.value = 'Rope, 50 feet';
		const [reading] = read(world, 'mutedReadings(scope)', card);
		expect(reading.kind).toBe('composed');
		expect(reading.follows).toBe(true);
		expect(reading.ratio).toBeGreaterThanOrEqual(4.5);
		expect(shortfalls([reading], 'here')).toEqual([]);
	});

	it("names an element by its text where its value is not a field's: a list item's is a number", () => {
		const world = build();
		const box = world.element('div', ['sheetsmith-record-set-box'], { backgroundColor: SURFACES['--background-primary-alt'] }, world.root);
		const item = world.element('li', ['sheetsmith-compare-item'], { color: MUTED }, box, 'Shillelagh');
		item.value = 0;
		const [reading] = read(world, 'mutedReadings(scope)', box);
		expect(reading.text).toBe('Shillelagh');
	});

	it('leaves out normal text where --text-muted is still muted', () => {
		const world = build();
		const card = world.element('div', ['sheetsmith-card'], {
			backgroundColor: HOVER,
			getPropertyValue: (name) => (name === '--text-muted' ? RAISED : ''),
		}, world.root);
		world.element('div', ['sheetsmith-card-value'], { color: NORMAL, getPropertyValue: (name) => (name === '--text-muted' ? RAISED : '') }, card, '14');
		expect(read(world, 'mutedReadings(scope)', card)).toEqual([]);
	});

	it("reads a named target on a composed ground whatever its ink: the group's name over the hover token", () => {
		expect(NAMED_TARGETS.split(', ')).toContain('.sheetsmith-record-group-name');
		const world = build();
		const heading = world.element('div', ['sheetsmith-record-group-heading'], { backgroundColor: HOVER }, world.root);
		world.element('span', ['sheetsmith-record-group-name'], { color: NORMAL }, heading, 'Cantrips');
		const [reading] = read(world, 'mutedReadings(scope)', heading);
		expect(reading.kind).toBe('composed');
		expect(reading.named).toBe(true);
		expect(reading.ink).toBe('#30353a');
		expect(shortfalls([reading], 'here')).toEqual([]);
	});

	it('reads a deferred element and logs it, but holds it to nothing', () => {
		const world = build();
		const chip = world.element('span', ['sheetsmith-group-chip', 'sheetsmith-group-chip-stray'], { backgroundColor: TAG }, world.root);
		world.element('span', [], { color: MUTED }, chip, 'save');
		const [reading] = read(world, 'mutedReadings(scope)', chip);
		expect(DEFERRED).toBe('.sheetsmith-group-chip-stray > span:first-child');
		expect(reading.deferred).toBe(true);
		expect(reading.ratio).toBeLessThan(reading.bar);
		expect(shortfalls([reading], 'here')).toEqual([]);
		expect(lowestBySurface([reading])[0]).toMatch(/, deferred$/);
	});

	it('leaves a link out, whatever it sits on', () => {
		const world = build();
		const card = world.element('div', ['sheetsmith-card'], { backgroundColor: HOVER }, world.root);
		world.element('a', ['internal-link'], { color: MUTED }, card, 'Rope');
		expect(read(world, 'mutedReadings(scope)', card)).toEqual([]);
	});
});

describe('lowestBySurface', () => {
	it('names each composed surface once, by its lowest reading', () => {
		const one = (ratio, text) => ({ kind: 'composed', by: ['div.sheetsmith-card'], where: 'div.label', text, ratio, bar: 4.5, deferred: false });
		expect(lowestBySurface([one(5.1, 'a'), one(4.6, 'b'), { kind: 'theme' }])).toEqual([
			'div.sheetsmith-card: lowest 4.6:1 against a bar of 4.5 (div.label "b", 2 read)',
		]);
	});
});
