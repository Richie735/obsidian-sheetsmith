/*
 * A Stat block's form that is off gives no reason about another modifier, and
 * its closed line says the number it sets, checked in the real app. Named for
 * what it asserts, as a bug's check is (`docs/PATTERNS.md` §2).
 *
 * The fixture pair is `Characters/Mira.md` and `Sheetsmith layouts/Compare
 * variations.sheetsmith` (`snapshot-compare.mjs`'s header holds the recipe).
 * Neither holds a form that sets a number, so each check writes what it needs
 * into both, in the vault, and the runner puts the bytes back: Armor class
 * gains `+ mod.self`, and Forms holds
 *
 * - *Bear*, `armour_class = 18`;
 * - *Wolf*, `armour_class = 13; initiative >= 30`, the form the bug was seen on:
 *   beaten by Bear, and with nothing active to beat it otherwise;
 * - *Owl*, `level = 9`, at a card whose formula reads no modifier.
 *
 * Read off the DOM, so no assertion here turns on a color and one theme serves.
 */

import { clickAt, installFixture, noteBytes, OPEN_BOUND_MS, ROOT, until, WRITE_BOUND_MS } from '../drive.mjs';

/** The note every check opens, as a vault path. */
export const note = 'Characters/Mira.md';
const LAYOUT = 'Sheetsmith layouts/Compare variations.sheetsmith';

/** The vault files these checks may change, as vault paths. */
export const fixtures = [note, LAYOUT];

/** The block under check, by the label it draws. */
const FORMS = 'Forms';

const SETS_13 = 'Armor class13';
const NO_MODIFIERS =
	'Level9 (Level does not take modifiers, so nothing changes. Its own formula has to ask for them, which is a layout edit.)';

/** The Forms section, each named form on or off. */
const forms = (on) =>
	[
		['Bear', 'armour_class = 18'],
		['Wolf', 'armour_class = 13; initiative >= 30'],
		['Owl', 'level = 9'],
	]
		.map(([name, parts]) =>
			[`### ${name}`, '', '```sheet', `Active: ${on.includes(name) ? 'yes' : 'no'}`, `Modifiers: ${parts}`, '```', ''].join('\n'),
		)
		.join('\n');

/**
 * An expression yielding the Forms block, the root every selector below is read
 * under. By its own label, since the driver's component lookup ends at a Stat
 * block's head, which holds none of its forms.
 */
const BLOCK = `[...${ROOT}.querySelectorAll('.sheetsmith-stat-block')].find((el) => el.querySelector('.sheetsmith-stat-block-label')?.textContent === ${JSON.stringify(FORMS)})`;

/** Write the forms and the Armor class formula, reopen, and hold the window to one copy of the stylesheet. */
async function stage(ctx, on) {
	const text = ctx.original.toString('utf8');
	const next = text.replace(/## Forms\n[\s\S]*?(?=\n## )/, `## Forms\n\n${forms(on)}`);
	ctx.expect(next !== text, true, "Mira's note has a Forms section to write the forms into");
	const wrote = await ctx.evaluate(`(async () => {
		const file = app.vault.getFileByPath(${JSON.stringify(note)});
		await app.vault.modify(file, ${JSON.stringify(next)});
		return true;
	})()`);
	ctx.expect(wrote, true, 'the forms are written');
	await until(() => noteBytes(ctx, note).toString('utf8') === next, WRITE_BOUND_MS, `${note} did not come to hold the forms.`);

	const layout = JSON.parse(noteBytes(ctx, LAYOUT).toString('utf8'));
	const armour = layout.components.find((one) => one.id === 'armour_class');
	ctx.expect(typeof armour?.derived, 'string', "today's layout has an Armor class formula to make read its slot");
	armour.derived = `${armour.derived} + mod.self`;
	await installFixture(ctx, LAYOUT, JSON.stringify(layout, null, '\t'));

	const sheets = await ctx.evaluate(`[...document.styleSheets].filter((sheet) => {
		try {
			return [...sheet.cssRules].some((rule) => (rule.selectorText ?? '').includes('.sheetsmith-stat-block'));
		} catch {
			return false;
		}
	}).length`);
	ctx.expect(sheets, 1, 'one Sheetsmith stylesheet is loaded');
}

/** Every form under **Every form** as it reads: its closed line, tiles, changes and glyph. */
const readForms = (ctx) =>
	ctx.evaluate(
		`((block) => {
			const texts = (row, selector) => [...row.querySelectorAll(selector)].map((el) => el.textContent);
			return Object.fromEntries([...block.querySelectorAll('.sheetsmith-stat-block-record')].map((row) => {
				const field = row.querySelector('.sheetsmith-record-name');
				const input = field?.matches('input') ? field : field?.querySelector('input');
				const glyph = row.querySelector('.sheetsmith-record-modifier');
				const line = row.querySelector('.sheetsmith-stat-block-summary');
				return [input?.value ?? field?.textContent ?? '?', {
					closed: line?.textContent ?? null,
					lineShown: line !== null && !line.hidden,
					open: row.querySelector('.sheetsmith-record-disclosure')?.getAttribute('aria-expanded') === 'true',
					tiles: texts(row, '.sheetsmith-stat-block-vital-set'),
					changes: texts(row, '.sheetsmith-stat-block-change-item'),
					idle: row.querySelectorAll('.sheetsmith-stat-block-change-idle').length,
					icon: [...(glyph?.querySelector('svg')?.classList ?? [])].find((name) => name.startsWith('lucide-')) ?? null,
					name: glyph?.getAttribute('aria-label') ?? null,
					title: glyph?.getAttribute('title') ?? null,
				}];
			}));
		})(${BLOCK})`,
	);

/** Press **Every form**, wait for the list, and read it. */
async function everyForm(ctx) {
	await clickAt(ctx, `${BLOCK}?.querySelector('.sheetsmith-stat-block-switch')`, 'the Every form switch');
	await until(() => ctx.evaluate(`${BLOCK}?.querySelectorAll('.sheetsmith-stat-block-record').length === 3`), OPEN_BOUND_MS, 'Every form did not list the three forms.');
	const read = await readForms(ctx);
	ctx.log(JSON.stringify(read.Wolf));
	return read;
}

/** Open one form by its place in the list, and wait until it is drawn open. */
async function openForm(ctx, at) {
	const chevron = `${BLOCK}?.querySelectorAll('.sheetsmith-record-disclosure')[${at}]`;
	await clickAt(ctx, chevron, `form ${at + 1}'s chevron`);
	await until(() => ctx.evaluate(`${chevron}?.getAttribute('aria-expanded') === 'true'`), OPEN_BOUND_MS, `Form ${at + 1} did not open.`);
}

/** One assertion, logged as it passes, so the run lists what it held. */
function hold(ctx, actual, expected, what) {
	ctx.expect(actual, expected, what);
	ctx.log(`ok: ${what}`);
}

/** What the Wolf and the Owl must read while off, whatever is on. */
async function offFormsHold(ctx, read, when) {
	hold(ctx, [read.Wolf.closed, read.Wolf.lineShown], ['Armor class 13', true], `${when}: the closed Wolf shows the number it sets`);
	await openForm(ctx, 1);
	const open = (await readForms(ctx)).Wolf;
	hold(ctx, open.open, true, `${when}: the Wolf is open`);
	hold(ctx, open.tiles, [SETS_13], `${when}: the open Wolf's Armor class gives no reason`);
	hold(ctx, open.changes, ['Initiative at least 30'], `${when}: the open Wolf's change gives no reason`);
	hold(ctx, open.idle, 0, `${when}: nothing on the open Wolf is muted`);
	hold(ctx, open.icon, 'lucide-zap-off', `${when}: the Wolf's glyph is zap-off`);
	hold(ctx, /Modifiers: 0 applying, 2 changing nothing$/.test(open.name ?? ''), true, `${when}: the glyph's name claims nothing applying (${open.name})`);
	hold(ctx, /higher|larger|Not applied/.test(open.title ?? 'none'), false, `${when}: the glyph's title gives no reason about another modifier`);
	hold(ctx, read.Owl.tiles, [NO_MODIFIERS], `${when}: the Owl still says Level takes no modifiers`);
	hold(ctx, read.Owl.closed, null, `${when}: the Owl's closed line leaves that number to the open form`);
}

export const checks = [
	{
		name: 'no form on: an off form says what it sets and gives no false reason',
		async run(ctx) {
			await stage(ctx, []);
			const read = await everyForm(ctx);
			ctx.log(`shot: ${await ctx.shotOf(BLOCK, 'closed', { scroll: true })}`);
			await offFormsHold(ctx, read, 'no form on');
			ctx.log(`shot: ${await ctx.shotOf(BLOCK, 'open', { scroll: true })}`);
		},
	},
	{
		name: 'another form on: the off form reads the same',
		async run(ctx) {
			await stage(ctx, []);
			// Turned on as a reader does, by pressing its brief, so the write and
			// the redraw are the plugin's own.
			const before = noteBytes(ctx, note);
			await clickAt(ctx, `${BLOCK}?.querySelector('.sheetsmith-stat-block-brief')`, "Bear's brief");
			await until(() => !noteBytes(ctx, note).equals(before), WRITE_BOUND_MS, 'Choosing Bear wrote nothing.');
			await until(
				() => ctx.evaluate(`${BLOCK}?.querySelector('.sheetsmith-stat-block-title')?.textContent === 'Bear'`),
				OPEN_BOUND_MS,
				'Bear did not come into play.',
			);
			const read = await everyForm(ctx);
			hold(ctx, [read.Bear.closed, read.Bear.icon], ['Armor class 18', 'lucide-zap'], 'Bear is on and applying');
			await offFormsHold(ctx, read, 'Bear on');
		},
	},
	{
		name: 'an active form beaten by a higher override still gives its reason',
		async run(ctx) {
			await stage(ctx, ['Bear', 'Wolf']);
			const { Bear: bear, Wolf: wolf } = await everyForm(ctx);
			hold(ctx, bear.tiles, ['Armor class18'], 'Bear, on, sets 18 and says no reason');
			hold(ctx, wolf.tiles, [`${SETS_13} (a higher override applies)`], 'Wolf, on and beaten, says a higher override applies');
			hold(ctx, wolf.closed, null, "Wolf's closed line leaves the beaten number to the open form");
			hold(ctx, wolf.icon, 'lucide-zap', "Wolf's glyph is a bolt, since its at least 30 is applying");
		},
	},
];
