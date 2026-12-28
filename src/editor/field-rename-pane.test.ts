// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { serialiseLayout } from '../parse/layout';
import { BRAN, BRAN_RAISED, layoutOf, MIRA, MIRA_RAISED, note, record } from '../test/field-change-sample';
import { Harness, choose, control, open, redo, settle, tick, type, undo } from '../test/layout-editor-pane';
import { lastNotice, pressNoticeLink } from '../test/notice';
import { Notice, TFile } from '../test/obsidian-stub';
import { openView, showFile } from '../test/workspace';
import { UNDO_TIMEOUT } from '../ui/undo-notice';
import { SheetView } from '../view/sheet-view';

/*
 * A field renamed in the layout editor, and undone, over real notes with a sheet
 * open beside the pane (`docs/features/field-change-conditions.md`, 4 to 6 and 8).
 *
 * What one section's text does is `formula/field-rename.test.ts`'s, and each
 * sentence is `field-rename-notice.test.ts`'s. What is held here is what only the
 * whole route owns: the layout and the notes in one step, which notes are reached,
 * and a sheet that was open.
 */

type Loose = Record<string, unknown>;

const PATHS = { mira: 'Characters/Mira.md', bran: 'Characters/Bran.md' };

let harness: Harness;

const file = (path: string): TFile => {
	const found = harness.app.vault.getFileByPath(path);
	if (found === null) throw new Error(`no ${path}`);
	return found;
};
const read = (path: string): Promise<string> => harness.app.vault.read(file(path));
const edit = async (path: string, change: (text: string) => string): Promise<void> => {
	const before = await read(path);
	const after = change(before);
	expect(after).not.toBe(before);
	await harness.app.vault.modify(file(path), after);
};

/** Open the editor on `layout` over these notes, with the list's form showing. */
async function opened(notes: Record<string, string>, layout = layoutOf()): Promise<void> {
	harness = await open(layout, async (app) => {
		for (const [path, text] of Object.entries(notes)) await app.vault.create(path, text);
	});
	control(harness, 'edit-spells').click();
	await settle(harness.pane);
}

/** The layout's own turns after a commit: the write, the notes, the notice, the reload. */
async function landed(): Promise<void> {
	for (let turn = 0; turn < 5; turn++) await settle(harness.pane);
}

const fields = async (): Promise<Loose[]> =>
	((await harness.stored()).components.find(({ id }) => id === 'spells') as unknown as { fields: Loose[] }).fields;

/** Type a new key for the field called `from`. */
async function rename(from: string, to: string): Promise<void> {
	const at = (await fields()).findIndex(({ key }) => key === from);
	type(control<HTMLInputElement>(harness, `spells-col-${at}-key`), to);
	await landed();
}

/** Open Mira's note as a sheet, in a leaf beside the pane. */
async function sheetBeside(path = PATHS.mira): Promise<SheetView> {
	const parent = document.createElement('div');
	document.body.appendChild(parent);
	const view = await openView(harness.app, parent, SheetView, harness.plugin);
	await showFile(view, path);
	await tick();
	return view;
}

/** The number on Armor class's card. */
const armor = (sheet: SheetView): string =>
	sheet.contentEl.querySelector('[data-sheetsmith-published="armor_class"]')?.textContent?.replace('+', '') ?? 'no card';

/** What the last notice said, whichever of the two ways it was raised. */
const said = (): string => Notice.messages.at(-1) || (lastNotice() ?? '');

beforeEach(() => {
	document.body.replaceChildren();
	Notice.messages = [];
	Notice.instances = [];
});

const RENAMED =
	'Renamed "Active" to "Raised" in 2 character notes; 1 note has a record still under "Active". 3 modifiers that read it now read "Raised". 1 modifier still reads "Active", because its record already has an entry called "Raised". Change it by hand. 1 modifier was left alone because it already reads "Raised": Haste in Mira. Check it by hand.';

describe('a rename in the editor, and its undo', () => {
	it('rewrites the names in every note and nothing else, and says so with an Undo', async () => {
		await opened({ [PATHS.mira]: MIRA, [PATHS.bran]: BRAN });
		await rename('Active', 'Raised');
		expect(await read(PATHS.mira)).toBe(MIRA_RAISED);
		expect(await read(PATHS.bran)).toBe(BRAN_RAISED);
		expect(said()).toBe(`${RENAMED} Undo`);
	});

	it.each(['the notice', 'the pane'])('puts every byte back by %s', async (way) => {
		await opened({ [PATHS.mira]: MIRA, [PATHS.bran]: BRAN });
		const layout = await harness.raw();
		await rename('Active', 'Raised');
		if (way === 'the notice') pressNoticeLink();
		else expect(await undo(harness)).toBe('said');
		await landed();
		expect(await harness.raw()).toBe(layout);
		expect(await read(PATHS.mira)).toBe(MIRA);
		expect(await read(PATHS.bran)).toBe(BRAN);
		expect(said()).toBe(
			'Undone. "Raised" is "Active" again in 2 character notes, and 3 modifiers read "Active" again.',
		);
	});

	it('refuses the button once the layout has changed since', async () => {
		await opened({ [PATHS.bran]: BRAN });
		await rename('Active', 'Raised');
		const notice = Notice.instances.at(-1);
		await rename('Charged', 'Lit');
		pressNoticeLink(notice);
		await landed();
		expect(Notice.messages.at(-1)).toBe('Sheetsmith did not undo: this layout has changed since.');
		expect(await read(PATHS.bran)).toBe(BRAN_RAISED);
	});

	it('takes every place a Record set\'s field is named back in the same step', async () => {
		await opened({ [PATHS.bran]: BRAN }, layoutOf((spells, layout) => {
			spells.groupBy = 'Active';
			spells.fields.push({ key: 'Cost', type: 'computed', formula: 'if(Active, 1, 0)' });
			for (const field of spells.fields) if (field.key === 'Range') field.visibleWhen = 'Active';
			spells.reset = [{ trigger: 'Rest', column: 'Active', where: 'Active', action: 'empty' }];
			layout.triggers = ['Rest'];
			layout.modifiers = [{ name: 'Bless', changes: [{ target: 'armor_class', amount: 'if(Active, 2, 1)' }], when: 'Active' }];
		}));
		const layout = await harness.raw();
		await rename('Active', 'Raised');
		expect(await harness.raw()).not.toMatch(/\bActive\b/);
		expect(await read(PATHS.bran)).toBe(BRAN_RAISED);
		await undo(harness);
		await landed();
		expect(await harness.raw()).toBe(layout);
		expect(await read(PATHS.bran)).toBe(BRAN);
		expect(await undo(harness)).toBe(false);
	});

	it('takes a Stat block\'s one-at-a-time field back in the same step', async () => {
		await opened({}, layoutOf((_spells, layout) => {
			const forms = { id: 'forms', type: 'stat-block', label: 'Forms', position: { col: 1, row: 30, width: 6, height: 2 } };
			layout.components.push({ ...forms, exclusive: 'Worn', fields: [{ key: 'Worn', type: 'toggle' }] } as never);
		}));
		const layout = await harness.raw();
		control(harness, 'edit-forms').click();
		await settle(harness.pane);
		type(control<HTMLInputElement>(harness, 'forms-col-0-key'), 'Donned');
		await landed();
		expect(await harness.raw()).toContain('"exclusive": "Donned"');
		await undo(harness);
		await landed();
		expect(await harness.raw()).toBe(layout);
	});

	it('takes a change of layout places back in the same step', async () => {
		await opened({ [PATHS.bran]: BRAN });
		const layout = await harness.raw();
		await rename('Level', 'Rank');
		expect(((await harness.stored()).components.find(({ id }) => id === 'spells') as unknown as Loose).groupBy).toBe('Rank');
		expect(said()).toBe('Renamed "Level" to "Rank". Updated the place in this layout that read it. Undo');
		await undo(harness);
		await landed();
		expect(await harness.raw()).toBe(layout);
	});

	it('redoes as a new rename, whose undo puts every byte back again', async () => {
		await opened({ [PATHS.mira]: MIRA, [PATHS.bran]: BRAN });
		await rename('Active', 'Raised');
		const layout = await harness.raw();
		await undo(harness);
		await landed();
		expect(await redo(harness)).toBe('said');
		await landed();
		expect(await harness.raw()).toBe(layout);
		expect(await read(PATHS.mira)).toBe(MIRA_RAISED);
		expect(said()).toBe(`${RENAMED} Undo`);
		await undo(harness);
		await landed();
		expect(await read(PATHS.mira)).toBe(MIRA);
		expect(await read(PATHS.bran)).toBe(BRAN);
	});

	it('undoes two renames in turn, a record added between them included', async () => {
		await opened({ [PATHS.bran]: BRAN });
		await rename('Active', 'Raised');
		const added = record('Light', 'Raised: yes', 'Modifiers: armor_class += 1 when Raised');
		await edit(PATHS.bran, (text) => text + added);
		await rename('Raised', 'Lit');
		expect(await read(PATHS.bran)).toContain('Lit: yes');
		await undo(harness);
		await landed();
		expect(await read(PATHS.bran)).toBe(BRAN_RAISED + added);
		await undo(harness);
		await landed();
		expect(await read(PATHS.bran)).toBe(BRAN + added.replace(/Raised/g, 'Active'));
	});

	it('goes to a name no modifier reads and back, naming no modifier on the way back', async () => {
		await opened({ [PATHS.bran]: BRAN }, layoutOf((spells) => {
			for (const field of spells.fields) delete field.whileOn;
		}));
		await rename('Active', 'Is raised');
		expect(await read(PATHS.bran)).toBe(BRAN.replace('Active:  no ', 'Is raised:  no '));
		expect(said()).toBe(
			'Renamed "Active" to "Is raised" in 1 character note. 1 modifier still reads "Active", because no modifier can read a field called "Is raised". It no longer applies. Undo',
		);
		await rename('Is raised', 'Active');
		expect(await read(PATHS.bran)).toBe(BRAN);
		expect(said()).toBe('Renamed "Is raised" to "Active" in 1 character note. Undo');
	});

	it('names the layout\'s places a name no formula reads has stopped, where no note changed', async () => {
		await opened({}, layoutOf((spells) => {
			for (const field of spells.fields) delete field.whileOn;
			spells.groupBy = 'Active';
			spells.fields.push({ key: 'Cost', type: 'computed', formula: 'if(Active, 1, 0)' });
		}));
		const layout = await harness.raw();
		const STOPPED =
			'Renamed "Active" to "Is raised". Updated the place in this layout that read it. Spells (Cost) still reads "Active", because no formula can read a field called "Is raised". It no longer works. Undo';
		await rename('Active', 'Is raised');
		expect(said()).toBe(STOPPED);
		await undo(harness);
		await landed();
		expect(await harness.raw()).toBe(layout);
		expect(said()).toBe(STOPPED);
		await redo(harness);
		await landed();
		expect(Notice.instances).toHaveLength(2);
		expect(said()).toBe(STOPPED);
		await rename('Is raised', 'Active');
		expect(said()).toBe('Renamed "Is raised" to "Active". Updated the place in this layout that read it. Undo');
	});

	it('keeps every notice up as long as the rename\'s', async () => {
		await opened({ [PATHS.bran]: BRAN });
		const stays = (start: string): void => {
			expect(said()).toContain(start);
			expect(Notice.instances.at(-1)?.timeout).toBe(UNDO_TIMEOUT);
		};
		await rename('Active', 'Raised');
		stays('Renamed');
		await undo(harness);
		await landed();
		stays('Undone.');
		await redo(harness);
		await landed();
		stays('Renamed');
	});

	it('leaves the modifiers of a text field sharing its name with a value on the sheet', async () => {
		const reads = note(record('Haste', 'armor_class: Near', 'Modifiers: armor_class += 1 when armor_class > 5'));
		await opened({ [PATHS.bran]: reads }, layoutOf((spells) => {
			for (const field of spells.fields) if (field.key === 'Range') field.key = 'armor_class';
		}));
		await rename('armor_class', 'Reach');
		expect(await read(PATHS.bran)).toBe(reads.replace('armor_class: Near', 'Reach: Near'));
		await undo(harness);
		await landed();
		expect(await read(PATHS.bran)).toBe(reads);
	});
});

describe('what a note went through since', () => {
	const EXTRA = record('Ember lash', 'Raised: yes', 'Modifiers: armor_class += 1 when Raised');
	const EXTRA_BACK = EXTRA.replace(/Raised/g, 'Active');

	it('follows one that was moved, and takes back all of one created since or moved onto the layout', async () => {
		const elsewhere = note(EXTRA).replace('sheet-layout: Field changes', 'sheet-layout: Other');
		await opened({ [PATHS.mira]: MIRA, 'Characters/Ilse.md': elsewhere });
		await rename('Active', 'Raised');
		await harness.app.vault.rename(file(PATHS.mira), 'Retired/Mira the elder.md');
		await harness.app.vault.create('Characters/Una.md', note(EXTRA));
		await edit('Characters/Ilse.md', (text) => text.replace('sheet-layout: Other', 'sheet-layout: Field changes'));
		await undo(harness);
		await landed();
		expect(await read('Retired/Mira the elder.md')).toBe(MIRA);
		expect(await read('Characters/Una.md')).toBe(note(EXTRA_BACK));
		expect(await read('Characters/Ilse.md')).toBe(note(EXTRA_BACK));
		expect(said()).not.toContain('left alone');
	});

	it('does not count one deleted, or one now on another layout', async () => {
		await opened({ [PATHS.mira]: MIRA, [PATHS.bran]: BRAN, 'Characters/Ilse.md': BRAN });
		await rename('Active', 'Raised');
		await harness.app.vault.delete(file(PATHS.mira));
		await edit('Characters/Ilse.md', (text) => text.replace('sheet-layout: Field changes', 'sheet-layout: Other'));
		const moved = await read('Characters/Ilse.md');
		await undo(harness);
		await landed();
		expect(await read('Characters/Ilse.md')).toBe(moved);
		expect(said()).toBe('Undone. "Raised" is "Active" again in 1 character note, and 1 modifier reads "Active" again.');
	});

	it('counts one whose section is gone', async () => {
		await opened({ [PATHS.bran]: BRAN });
		await rename('Active', 'Raised');
		await edit(PATHS.bran, (text) => text.replace('## Spells', '## Old spells'));
		await undo(harness);
		await landed();
		expect(said()).toBe(
			'Undone in this layout only. 1 character note no longer has a section called "Spells", so nothing in it was put back.',
		);
	});

	it('leaves and counts all of one that could not be read at the rename', async () => {
		await opened({ [PATHS.bran]: BRAN_RAISED, [PATHS.mira]: MIRA });
		const vault = harness.app.vault;
		const real = vault.read.bind(vault);
		vault.read = async (one) => {
			if (one.path === PATHS.bran) throw new Error('locked');
			return real(one);
		};
		await rename('Active', 'Raised');
		expect(said()).toContain('1 character note could not be read and was left alone.');
		vault.read = real;
		await undo(harness);
		await landed();
		expect(await read(PATHS.bran)).toBe(BRAN_RAISED);
		expect(await read(PATHS.mira)).toBe(MIRA);
		expect(said()).toContain(
			'2 places were left alone because they may have held "Raised" before the rename. Check them by hand.',
		);
	});

	it('leaves and counts all of one whose text did not parse at the rename, once it is put right', async () => {
		await opened({ [PATHS.bran]: BRAN_RAISED, [PATHS.mira]: MIRA });
		const broken = BRAN_RAISED.replace('---\n\n', '\n');
		await edit(PATHS.bran, () => broken);
		// The cache knew the layout before the frontmatter was broken.
		const { metadataCache } = harness.app;
		const real = metadataCache.getFileCache.bind(metadataCache);
		const cache = vi
			.spyOn(metadataCache, 'getFileCache')
			.mockImplementation((one) => (one.path === PATHS.bran ? { frontmatter: { 'sheet-layout': 'Field changes' } } : real(one)));
		await rename('Active', 'Raised');
		cache.mockRestore();
		expect(await read(PATHS.bran)).toBe(broken);
		expect(said()).toContain('1 character note could not be read and was left alone.');
		await edit(PATHS.bran, () => BRAN_RAISED);
		await undo(harness);
		await landed();
		expect(await read(PATHS.bran)).toBe(BRAN_RAISED);
		expect(said()).toContain('2 places were left alone because they may have held "Raised" before the rename.');
	});

	it('leaves and counts all of one that stopped parsing between the read and the write', async () => {
		await opened({ [PATHS.bran]: BRAN, [PATHS.mira]: MIRA });
		const { vault } = harness.app;
		const process = vault.process.bind(vault);
		vault.process = async (one, change) => {
			if (one.path !== PATHS.bran) return process(one, change);
			return change(BRAN.replace('---\n\n', '\n'));
		};
		await rename('Active', 'Raised');
		vault.process = process;
		expect(said()).toContain('1 character note could not be read and was left alone.');
		await edit(PATHS.bran, () => BRAN_RAISED);
		await undo(harness);
		await landed();
		expect(await read(PATHS.bran)).toBe(BRAN_RAISED);
		expect(said()).toContain('2 places were left alone because they may have held "Raised" before the rename.');
	});

	it('never rewrites a snapshot', async () => {
		const snapshot = MIRA.replace('sheet-layout: Field changes', 'sheet-snapshot-of: "[[Mira]]"\nsheet-snapshot-taken: 2026-12-01T10:00');
		await opened({ [PATHS.mira]: MIRA, 'Characters/Mira snapshot.md': snapshot });
		const same = async () => expect(await read('Characters/Mira snapshot.md')).toBe(snapshot);
		await rename('Active', 'Raised');
		await same();
		await undo(harness);
		await landed();
		await same();
		await redo(harness);
		await landed();
		await same();
	});
});

describe('a note the vault will not write', () => {
	const UNA = 'Characters/Una.md';
	const UNSAVED = '1 character note could not be saved and was left alone.';

	/** Run `step` while the vault refuses every write to Mira's note. */
	async function refusing(step: () => Promise<void>): Promise<void> {
		const { vault } = harness.app;
		const process = vault.process.bind(vault);
		vault.process = async (one, change) => {
			if (one.path === PATHS.mira) throw new Error('locked');
			return process(one, change);
		};
		await step();
		vault.process = process;
	}

	it('is counted by a rename, which reaches the others, and all of it is in doubt for the undo', async () => {
		await opened({ [PATHS.bran]: BRAN, [PATHS.mira]: MIRA, [UNA]: BRAN });
		const layout = await harness.raw();
		await refusing(() => rename('Active', 'Raised'));
		expect(await read(PATHS.mira)).toBe(MIRA);
		for (const path of [PATHS.bran, UNA]) expect(await read(path)).toBe(BRAN_RAISED);
		expect(said()).toBe(
			`Renamed "Active" to "Raised" in 2 character notes. ${UNSAVED} 2 modifiers that read it now read "Raised". Undo`,
		);
		await undo(harness);
		await landed();
		expect(await harness.raw()).toBe(layout);
		expect(await read(PATHS.mira)).toBe(MIRA);
		for (const path of [PATHS.bran, UNA]) expect(await read(path)).toBe(BRAN);
		// Shield's line, and Haste's modifier.
		expect(said()).toBe(
			'Undone. "Raised" is "Active" again in 2 character notes, and 2 modifiers read "Active" again. 2 places were left alone because they may have held "Raised" before the rename. Check them by hand.',
		);
	});

	it('is counted by an undo, and holds up no later one', async () => {
		await opened({ [PATHS.bran]: BRAN, [PATHS.mira]: MIRA, [UNA]: BRAN });
		const layout = await harness.raw();
		await rename('Level', 'Rank');
		await rename('Active', 'Raised');
		await refusing(async () => {
			await undo(harness);
			await landed();
		});
		expect(await read(PATHS.mira)).toBe(MIRA_RAISED);
		for (const path of [PATHS.bran, UNA]) expect(await read(path)).toBe(BRAN);
		expect(said()).toBe(
			`Undone. "Raised" is "Active" again in 2 character notes, and 2 modifiers read "Active" again. ${UNSAVED}`,
		);

		await undo(harness);
		await landed();
		expect(await harness.raw()).toBe(layout);
	});

	it('is counted by a redo', async () => {
		await opened({ [PATHS.bran]: BRAN, [PATHS.mira]: MIRA, [UNA]: BRAN });
		await rename('Active', 'Raised');
		await undo(harness);
		await landed();
		await refusing(async () => {
			await redo(harness);
			await landed();
		});
		expect(await read(PATHS.mira)).toBe(MIRA);
		for (const path of [PATHS.bran, UNA]) expect(await read(path)).toBe(BRAN_RAISED);
		expect(said()).toContain(`in 2 character notes. ${UNSAVED}`);
		await undo(harness);
		await landed();
		for (const path of [PATHS.bran, UNA]) expect(await read(path)).toBe(BRAN);
	});
});

describe('an undo whose layout cannot be saved', () => {
	it('undoes nothing, keeps the step, and says why', async () => {
		await opened({ [PATHS.bran]: BRAN });
		const layout = await harness.raw();
		await rename('Active', 'Raised');
		const vault = harness.app.vault;
		const process = vault.process.bind(vault);
		const modify = vault.modify.bind(vault);
		const refuse = async (): Promise<never> => {
			throw new Error('disk full');
		};
		vault.process = refuse;
		vault.modify = refuse;
		await undo(harness);
		await landed();
		vault.process = process;
		vault.modify = modify;
		expect(Notice.messages.at(-1)).toBe(
			'Not undone, because this layout is not saved yet and its character notes cannot be put back until it saves.',
		);
		expect(Notice.instances.at(-1)?.timeout).toBe(UNDO_TIMEOUT);
		expect(await read(PATHS.bran)).toBe(BRAN_RAISED);
		expect((await fields()).map(({ key }) => key)).toContain('Raised');
		await undo(harness);
		await landed();
		expect(await harness.raw()).toBe(layout);
		expect(await read(PATHS.bran)).toBe(BRAN);
	});
});

it('redoes nothing where the layout cannot be saved, keeps the step, and says why', async () => {
	await opened({ [PATHS.bran]: BRAN });
	await rename('Active', 'Raised');
	const layout = await harness.raw();
	await undo(harness);
	await landed();
	const { vault } = harness.app;
	const [process, modify] = [vault.process.bind(vault), vault.modify.bind(vault)];
	const refuse = async (): Promise<never> => {
		throw new Error('disk full');
	};
	vault.process = refuse;
	vault.modify = refuse;
	await redo(harness);
	await landed();
	vault.process = process;
	vault.modify = modify;
	expect(Notice.messages.at(-1)).toBe(
		'Not renamed, because this layout is not saved yet and its character notes cannot be migrated until this layout saves.',
	);
	expect(Notice.instances.at(-1)?.timeout).toBe(UNDO_TIMEOUT);
	expect(await read(PATHS.bran)).toBe(BRAN);
	await redo(harness);
	await landed();
	expect(await harness.raw()).toBe(layout);
	expect(await read(PATHS.bran)).toBe(BRAN_RAISED);
});

describe('a sheet open beside the editor', () => {
	/** The switch of a record, by the names it is drawn with. */
	const press = (sheet: SheetView, name: string, field: string): void => {
		const found = Array.from(sheet.contentEl.querySelectorAll<HTMLElement>('button, input')).find((el) => {
			const said = el.getAttribute('aria-label') ?? '';
			return said.includes(name) && said.includes(field);
		});
		if (found === undefined) {
			throw new Error(
				`no "${field}" of "${name}" among ${Array.from(sheet.contentEl.querySelectorAll('[aria-label]')).map((el) => el.getAttribute('aria-label')).join(' | ')}`,
			);
		}
		found.click();
	};

	it('keeps a switch pressed just before the rename, and is redrawn on the new name', async () => {
		await opened({ [PATHS.mira]: MIRA });
		const sheet = await sheetBeside();
		expect(armor(sheet)).toBe('13');
		press(sheet, 'Blink', 'Active');
		await tick();
		// Still inside the sheet's own save delay.
		expect(await read(PATHS.mira)).toBe(MIRA);
		await rename('Active', 'Raised');
		expect(await read(PATHS.mira)).toContain('### Blink\n\n```sheet\nModifiers: armor_class += 2 when Raised\nRaised: yes');
		expect(armor(sheet)).toBe('15');
	});

	it('leaves a switch pressed since the rename on, with its modifier applying and nothing marked', async () => {
		await opened({ [PATHS.mira]: MIRA });
		const sheet = await sheetBeside();
		await rename('Active', 'Raised');
		press(sheet, 'Blink', 'Raised');
		await tick();
		expect(armor(sheet)).toBe('15');
		await undo(harness);
		await landed();
		expect(await read(PATHS.mira)).toBe(MIRA.replace('+= 2 when Active\n', '+= 2 when Active\nActive: yes\n'));
		expect(armor(sheet)).toBe('15');
		expect(sheet.contentEl.querySelector('[aria-label*="cannot apply"]')).toBeNull();
		expect(said()).not.toContain('left alone');
	});
});

describe('removing a field, or changing what it holds', () => {
	const remove = async (key: string): Promise<void> => {
		const button = Array.from(harness.container.querySelectorAll<HTMLElement>('[aria-label]')).find(
			(el) => el.getAttribute('aria-label') === `Remove ${key}`,
		);
		if (button === undefined) throw new Error(`no remove for ${key}`);
		button.click();
		await landed();
	};
	const retype = async (key: string, to: string): Promise<void> => {
		const row = control(harness, `spells-col-${(await fields()).findIndex((field) => field.key === key)}-key`).closest(
			'.sheetsmith-list-row, li, .sheetsmith-column-row, div',
		)?.parentElement;
		const select = row?.querySelector<HTMLSelectElement>("select[aria-label='What the field holds']");
		if (select === null || select === undefined) throw new Error('no type select');
		choose(select, to);
		await landed();
	};
	const STOPS =
		'A modifier that reads it in its condition no longer applies, and the value it changes has a mark saying why.';

	it('says who read it once it is gone, marks the value, and undoes', async () => {
		await opened({ [PATHS.mira]: MIRA, [PATHS.bran]: BRAN });
		const layout = await harness.raw();
		const sheet = await sheetBeside();
		await remove('Charged');
		expect(said()).toBe(
			`The field "Charged" was removed, and 1 modifier in 1 character note reads it: Mira. ${STOPS} Adding the field again fixes it. Undo`,
		);
		expect(armor(sheet)).toBe('12');
		expect(sheet.contentEl.querySelector('[aria-label="1 modifier cannot apply"]')).not.toBeNull();
		pressNoticeLink();
		await landed();
		expect(await harness.raw()).toBe(layout);
		expect(await read(PATHS.mira)).toBe(MIRA);
	});

	it('says it of a change of type, and nothing where nothing reads the field', async () => {
		await opened({ [PATHS.mira]: MIRA });
		await retype('Charged', 'level');
		expect(said()).toBe(
			'"Charged" was made a level field, and 1 modifier in 1 character note reads it: Mira. A record where it was on counts as off until a level is chosen, and nothing on the sheet says so. Making it a toggle field again fixes it. Undo',
		);
		const raised = Notice.instances.length;
		await retype('Range', 'number');
		await remove('Range');
		expect(Notice.instances).toHaveLength(raised);
	});

	it('asks before the ticked switch goes, and raises no second notice', async () => {
		await opened({ [PATHS.mira]: MIRA });
		await remove('Active');
		expect(document.querySelector('.modal')?.textContent).toContain('Remove the field "Active"?');
		expect(await harness.raw()).toBe(serialiseLayout(layoutOf()));
		Array.from(document.querySelectorAll<HTMLButtonElement>('.modal button')).find((el) => el.textContent === 'Remove')?.click();
		await landed();
		expect((await fields()).map(({ key }) => key)).not.toContain('Active');
		expect(Notice.instances).toEqual([]);
	});
});
