// @vitest-environment happy-dom
import { undo } from '@codemirror/commands';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { serialiseLayout } from '../parse/layout';
import { BRAN, BRAN_RAISED, layoutOf, MIRA, MIRA_RAISED, note, record } from '../test/field-change-sample';
import { App, Notice, TFile } from '../test/obsidian-stub';
import { LAYOUT_FOLDER } from '../test/plugin';
import { UNDO_TIMEOUT } from '../ui/undo-notice';
import { JsonEditor } from './json-editor';

/*
 * A field renamed, removed or retyped in the JSON view
 * (`docs/features/field-change-conditions.md`, 7 and **Exact texts** E). The notes
 * are held to the bytes the pane leaves them with (`field-rename-pane.test.ts`).
 */

const LAYOUT_PATH = `${LAYOUT_FOLDER}/Field changes.sheetsmith`;

let app: App;
let parent: HTMLElement;
let editor: JsonEditor | null = null;

beforeEach(() => {
	app = new App();
	parent = document.body.createDiv();
	Notice.messages = [];
	Notice.instances = [];
});

afterEach(() => {
	editor?.destroy();
	editor = null;
	parent.remove();
});

const START = serialiseLayout(layoutOf());

async function drafted(notes: Record<string, string>, start = START, path = LAYOUT_PATH): Promise<JsonEditor> {
	await app.vault.createFolder(LAYOUT_FOLDER);
	const file = await app.vault.create(path, start);
	for (const [name, text] of Object.entries(notes)) await app.vault.create(`${name}.md`, text);
	editor = new JsonEditor(
		{
			app: app as never,
			folder: LAYOUT_FOLDER,
			file: file as never,
			changedOnDisk: () => undefined,
			refreshSheets: () => undefined,
			flushSheets: async () => undefined,
			reloadSheets: async () => undefined,
		},
		parent,
		start,
	);
	return editor;
}

const file = (name: string): TFile => {
	const found = app.vault.getFileByPath(`${name}.md`);
	if (found === null) throw new Error(`no ${name}`);
	return found;
};
const read = (name: string): Promise<string> => app.vault.read(file(name));

/** Type `text` over the draft, and apply it. */
async function apply(draft: JsonEditor, text: string): Promise<void> {
	const { state } = draft.editorView;
	draft.editorView.dispatch({ changes: { from: 0, to: state.doc.length, insert: text } });
	await draft.apply();
}

/** The layout's text with one field's key typed over. */
const keyed = (text: string, from: string, to: string): string => {
	const after = text.replace(`"key": "${from}"`, `"key": "${to}"`);
	expect(after).not.toBe(text);
	return after;
};

const report = (): string[] =>
	Array.from(parent.querySelectorAll('.sheetsmith-json-report-heading, .sheetsmith-json-report li')).map(
		(el) => el.textContent ?? '',
	);

const RENAMED =
	'Renamed "Active" to "Raised" in 2 character notes; 1 note has a record still under "Active". 3 modifiers that read it now read "Raised". 1 modifier still reads "Active", because its record already has an entry called "Raised". Change it by hand. 1 modifier was left alone because it already reads "Raised": Haste in Mira. Check it by hand.';

describe('a field renamed in the text', () => {
	it('leaves the notes as the pane does, writes the text as typed, and says A', async () => {
		const draft = await drafted({ Mira: MIRA, Bran: BRAN });
		const text = keyed(START, 'Active', 'Raised');
		await apply(draft, text);
		expect(await read('Mira')).toBe(MIRA_RAISED);
		expect(await read('Bran')).toBe(BRAN_RAISED);
		expect(await app.vault.read(app.vault.getFileByPath(LAYOUT_PATH)!)).toBe(text);
		expect(Notice.messages).toEqual([RENAMED]);
		expect(Notice.instances.map(({ timeout }) => timeout)).toEqual([UNDO_TIMEOUT]);
		expect(report()).toEqual([]);
	});

	it('keeps the app\'s own time for a label renamed alone', async () => {
		const draft = await drafted({ Bran: BRAN });
		await apply(draft, START.replace('"label": "Spells"', '"label": "Charms"'));
		expect(Notice.messages).toEqual(['Renamed "Spells" to "Charms" in 1 character note.']);
		expect(Notice.instances.map(({ timeout }) => timeout)).toEqual([undefined]);
	});

	it('carries two renames in one Apply, each building on the last, and a chain over two', async () => {
		const held = (first: string, second: string) =>
			note(
				record(
					'Haste',
					`${first}: yes`,
					`${second}: no`,
					`Modifiers: armor_class += 1 when ${first} && ${second};armor_class += 2 when ${second}`,
				),
			);
		const draft = await drafted({ Mira: held('Active', 'Charged') });
		const both = keyed(keyed(START, 'Active', 'Raised'), 'Charged', 'Lit');
		await apply(draft, both);
		expect(await read('Mira')).toBe(held('Raised', 'Lit'));
		await apply(draft, keyed(keyed(both, 'Lit', 'Kindled'), 'Raised', 'Lit'));
		// One field taking the name another leaves reads as an insertion and a removal too.
		expect(await read('Mira')).toBe(held('Raised', 'Lit'));
		await apply(draft, both);
		await apply(draft, keyed(both, 'Lit', 'Kindled'));
		await apply(draft, keyed(keyed(both, 'Lit', 'Kindled'), 'Raised', 'Lit'));
		expect(await read('Mira')).toBe(held('Lit', 'Kindled'));
	});

	it('follows a cell of modifiers renamed beside the field they read', async () => {
		const draft = await drafted({ Bran: BRAN });
		const text = keyed(START, 'Active', 'Raised');
		// The second list has a field of modifiers too, so only this one's is typed over.
		await apply(draft, keyed(text, 'Modifiers', 'Effects'));
		expect(await read('Bran')).toBe(BRAN_RAISED.replace('Modifiers:', 'Effects:'));
	});

	it('lists the places that still read the old name, and none the author moved', async () => {
		const layout = layoutOf((spells, whole) => {
			spells.groupBy = 'Active';
			spells.fields.push({ key: 'Cost', type: 'computed', formula: 'if(Active, 1, 0)' });
			whole.modifiers = [{ name: 'Bless', target: 'armor_class', amount: '1', when: 'Active' }];
		});
		const start = serialiseLayout(layout);
		const draft = await drafted({ Bran: BRAN }, start);
		await apply(draft, keyed(start, 'Active', 'Raised'));
		expect(report()).toEqual([
			'Applied. These still read a field by its old name:',
			'Spells (Group by) reads "Active"',
			'Spells (Cost) reads "Active"',
			'the modifier "Bless" reads "Active"',
		]);
		expect(Notice.messages).toEqual([
			'Renamed "Active" to "Raised" in 1 character note. 1 modifier that read it now reads "Raised".',
		]);

		await apply(draft, keyed(start, 'Active', 'Lit').replace('"groupBy": "Active"', '"groupBy": "Lit"'));
		expect(report().filter((line) => line.includes('Group by'))).toEqual([]);
	});

	it('counts a note it could not save, and reaches the others', async () => {
		const draft = await drafted({ Bran: BRAN, Mira: MIRA, Una: BRAN });
		const process = app.vault.process.bind(app.vault);
		app.vault.process = async (one, change) => {
			if (one.path === 'Mira.md') throw new Error('locked');
			return process(one, change);
		};
		await apply(draft, keyed(START, 'Active', 'Raised'));
		app.vault.process = process;
		expect([await read('Bran'), await read('Mira'), await read('Una')]).toEqual([BRAN_RAISED, MIRA, BRAN_RAISED]);
		expect(Notice.messages).toEqual([
			'Renamed "Active" to "Raised" in 2 character notes. 1 character note could not be saved and was left alone. 2 modifiers that read it now read "Raised".',
		]);
	});

	it('lists every place still on the old name where no formula can read the new one', async () => {
		const start = serialiseLayout(
			layoutOf((spells, whole) => {
				spells.groupBy = 'Active';
				spells.fields.push({ key: 'Cost', type: 'computed', formula: 'if(Active, 1, 0)' });
				whole.modifiers = [{ name: 'Bless', target: 'armor_class', amount: '1', when: 'Active' }];
			}),
		);
		const draft = await drafted({ Bran: BRAN }, start);
		await apply(draft, keyed(start, 'Active', 'Is raised'));
		expect(report()).toEqual([
			'Applied. These still read a field by its old name:',
			'Spells (Group by) reads "Active"',
			'Spells (Cost) reads "Active"',
			'the modifier "Bless" reads "Active"',
		]);
		// The list says it, so the notice does not.
		expect(Notice.messages.join(' ')).not.toContain('no formula can read');
	});

	it('lists a reset whose amount reads the field, worked out on each record', async () => {
		const start = serialiseLayout(
			layoutOf((spells, whole) => {
				spells.fields.push({ key: 'Charges', type: 'number' });
				spells.reset = [{ trigger: 'Rest', column: 'Charges', action: 'formula', to: 'if(Active, 2, 0)' }];
				whole.triggers = ['Rest'];
			}),
		);
		const draft = await drafted({}, start);
		await apply(draft, keyed(start, 'Active', 'Raised'));
		expect(report()).toEqual([
			'Applied. These still read a field by its old name:',
			'Spells (Reset) reads "Active"',
		]);
	});

	it('names a place that read the new name before, and none the author has just moved', async () => {
		const start = serialiseLayout(
			layoutOf((spells, whole) => {
				spells.fields.push({ key: 'Cost', type: 'computed', formula: 'if(Raised, 1, 0)' });
				spells.fields.push({ key: 'Price', type: 'computed', formula: 'if(Active, 2, 0)' });
				whole.modifiers = [{ name: 'Bless', target: 'armor_class', amount: '1', when: 'Raised' }];
				const card = whole.components.find(({ id }) => id === 'armor_class');
				whole.components.push({ ...card, id: 'Raised', label: 'Raised', derived: '1 == 1' } as never);
			}),
		);
		const draft = await drafted({}, start);
		await apply(draft, keyed(start, 'Active', 'Raised').replace('if(Active, 2, 0)', 'if(Raised, 2, 0)'));
		expect(report()).toEqual([]);
		expect(Notice.messages).toEqual([
			'Renamed "Active" to "Raised". Spells (Cost) and the modifier "Bless" were left alone because they already read "Raised". Check them by hand.',
		]);
	});

	it('says what the switch loses to a name no modifier reads, once', async () => {
		const draft = await drafted({ Bran: BRAN });
		await apply(draft, keyed(START, 'Active', 'Is raised'));
		expect(Notice.messages).toEqual([
			'Renamed "Active" to "Is raised" in 1 character note. "Active" was renamed to "Is raised". It turns picked modifiers on, and no modifier can read a name like that. Modifiers already picked stop applying, even where it is on. Each value they change shows its own number and a mark saying why. Naming it "Active" again fixes them.',
		]);
	});
});

describe('going back to the text before the last Apply', () => {
	it('works as an Undo does, for a switch pressed since and a record that held the key', async () => {
		const draft = await drafted({ Mira: MIRA, Bran: BRAN });
		await apply(draft, keyed(START, 'Active', 'Raised'));
		await app.vault.modify(file('Mira'), MIRA_RAISED.replace('+= 2 when Raised\n', '+= 2 when Raised\nRaised: yes\n'));
		undo(draft.editorView);
		expect(draft.text).toBe(START);
		await draft.apply();
		expect(await read('Mira')).toBe(MIRA.replace('+= 2 when Active\n', '+= 2 when Active\nActive: yes\n'));
		expect(await read('Bran')).toBe(BRAN);
		expect(Notice.messages.at(-1)).toBe(
			'Undone. "Raised" is "Active" again in 2 character notes, and 3 modifiers read "Active" again.',
		);
		expect(Notice.instances.at(-1)?.timeout).toBe(UNDO_TIMEOUT);
		expect(report()).toEqual([]);
	});

	/*
	 * Two fields of one list in one Apply. Each rename builds on the one before it, so
	 * the way back is right only in the reverse order, whichever field comes first.
	 */
	const CELL = 'armor_class += 2 as ward when';
	describe.each(['first', 'last'])('with the first field renamed %s in the list', (place) => {
		it.each<[what: string, renames: [string, string][], held: string, renamed: string, back: string]>([
			[
				'the field and the cells that read it',
				[['Active', 'Raised'], ['Modifiers', 'Effects']],
				record('Ward', 'Active:  no', `Modifiers: ${CELL} Active`),
				record('Ward', 'Raised:  no', `Effects: ${CELL} Raised`),
				'and 1 modifier reads "Active" again.',
			],
			[
				'two fields one cell reads, one of them by its new name already',
				[['Active', 'Raised'], ['Charged', 'Lit']],
				record('Ward', 'Active: yes', 'Modifiers: armor_class += 1 when Raised && Charged; armor_class += 3 when Active && Charged'),
				record('Ward', 'Raised: yes', 'Modifiers: armor_class += 1 when Raised && Lit; armor_class += 3 when Raised && Lit'),
				'and 1 modifier reads "Active" again.',
			],
			[
				'two fields two modifiers read',
				[['Active', 'Raised'], ['Charged', 'Lit']],
				record('Ward', 'Active: yes', 'Modifiers: armor_class += 1 when Raised && Charged; armor_class += 3 when Active'),
				record('Ward', 'Raised: yes', 'Modifiers: armor_class += 1 when Raised && Lit; armor_class += 3 when Raised'),
				'and 1 modifier reads "Active" again.',
			],
		])('takes back %s', async (_what, renames, held, renamed, back) => {
			const start = serialiseLayout(
				layoutOf((spells) => {
					if (place === 'last') spells.fields.reverse();
				}),
			);
			const draft = await drafted({ Bran: note(held) }, start);
			await apply(draft, renames.reduce((text, [from, to]) => keyed(text, from, to), start));
			expect(await read('Bran')).toBe(note(renamed));
			await apply(draft, start);
			expect(await read('Bran')).toBe(note(held));
			const said = Notice.messages.at(-1) ?? '';
			expect(said).toContain(`Undone. "Raised" is "Active" again in 1 character note, ${back}`);
			expect(said).not.toContain('left alone');
			expect(said.match(/Undone\./g)).toHaveLength(2);
			// And forward once more, from what going back left.
			await apply(draft, renames.reduce((text, [from, to]) => keyed(text, from, to), start));
			expect(await read('Bran')).toBe(note(renamed));
		});
	});

	it('lists nothing the text itself read before the rename', async () => {
		const start = serialiseLayout(
			layoutOf((spells) => spells.fields.push({ key: 'Cost', type: 'computed', formula: 'if(Raised, 1, 0)' })),
		);
		const draft = await drafted({ Bran: BRAN }, start);
		await apply(draft, keyed(start, 'Active', 'Raised'));
		await apply(draft, start);
		expect(Notice.messages.at(-1)).toContain('Undone.');
		expect(report()).toEqual([]);
	});

	it.each(['after the Apply', 'while its notes are being written'])('is an ordinary rename once the file changed %s', async (when) => {
		const draft = await drafted({ Bran: BRAN });
		const raised = keyed(START, 'Active', 'Raised');
		const { vault } = app;
		const process = vault.process.bind(vault);
		const change = async (): Promise<void> => {
			await vault.modify(vault.getFileByPath(LAYOUT_PATH)!, `${raised}\n`);
			draft.takeDisk(`${raised}\n`);
		};
		if (when.startsWith('while')) {
			vault.process = async (one, edit) => {
				if (one.path === 'Bran.md') await change();
				return process(one, edit);
			};
		}
		await apply(draft, raised);
		vault.process = process;
		if (when.startsWith('after')) await change();
		await apply(draft, START);
		expect(Notice.messages.at(-1)).toContain('Renamed "Raised" to "Active" in 1 character note.');
		expect(await read('Bran')).toBe(BRAN);
	});

	it('is an ordinary rename once another Apply has come between', async () => {
		const draft = await drafted({ Bran: BRAN });
		const raised = keyed(START, 'Active', 'Raised');
		await apply(draft, raised);
		await apply(draft, raised.replace('"label": "Knacks"', '"label": "Talents"'));
		await apply(draft, START.replace('"label": "Knacks"', '"label": "Talents"'));
		expect(Notice.messages.at(-1)).toContain('Renamed "Raised" to "Active" in 1 character note.');
		expect(await read('Bran')).toBe(BRAN);
	});
});

describe('a field removed or retyped in the text', () => {
	/** The start with one field edited. */
	const changed = (edit: (fields: Record<string, unknown>[]) => void): string =>
		serialiseLayout(layoutOf((spells) => edit(spells.fields)));
	const without = (key: string): string =>
		changed((fields) => fields.splice(fields.findIndex((field) => field.key === key), 1));
	const holding = (key: string, type: string): string =>
		changed((fields) => Object.assign(fields.find((field) => field.key === key) ?? {}, { type }));

	it.each<[string, string, string]>([
		[
			'a removal',
			without('Charged'),
			'The field "Charged" was removed, and 1 modifier in 1 character note reads it: Mira. A modifier that reads it in its condition no longer applies, and the value it changes has a mark saying why. Adding the field again fixes it.',
		],
		[
			'a change of type',
			holding('Charged', 'level'),
			'"Charged" was made a level field, and 1 modifier in 1 character note reads it: Mira. A record where it was on counts as off until a level is chosen, and nothing on the sheet says so. Making it a toggle field again fixes it.',
		],
		[
			'the switch, removed',
			without('Active'),
			'The field "Active" was removed. It turns picked modifiers on, and records already picked look for it. Those modifiers stop applying, even where Active is on. Each value they change shows its own number and a mark saying why. Adding a toggle keyed "Active" fixes them.',
		],
		[
			'the switch, made a number',
			holding('Active', 'number'),
			'"Active" was made a number field. It turns picked modifiers on. Records already picked keep working: no, 0 and blank count as off, and anything else counts as on.',
		],
	])('says what %s does, with no Undo', async (_what, text, said) => {
		const draft = await drafted({ Mira: MIRA, Bran: BRAN });
		await apply(draft, text);
		expect(Notice.messages).toEqual([said]);
		expect(Notice.instances.map(({ timeout }) => timeout)).toEqual([UNDO_TIMEOUT]);
		expect(await read('Mira')).toBe(MIRA);
	});

	it('reads its records again once a field added since takes the name', async () => {
		const draft = await drafted({ Mira: MIRA, Bran: BRAN });
		await apply(draft, without('Active'));
		const added = changed((fields) => {
			fields.splice(fields.findIndex(({ key }) => key === 'Active'), 1);
			fields.push({ key: 'Lit', type: 'toggle' });
		});
		await apply(draft, added);
		Notice.messages = [];
		await apply(draft, keyed(added, 'Lit', 'Active'));
		expect(Notice.messages).toEqual([]);
		expect(await read('Mira')).toBe(MIRA);
		expect(await read('Bran')).toBe(BRAN);
	});

	it('says what the switch loses on a layout no character reads, for as long', async () => {
		const draft = await drafted({}, START, 'Field changes.sheetsmith');
		await apply(draft, without('Active'));
		expect(Notice.messages).toHaveLength(1);
		expect(Notice.messages[0]).toMatch(/^The field "Active" was removed\. It turns picked modifiers on/);
		expect(Notice.instances.map(({ timeout }) => timeout)).toEqual([UNDO_TIMEOUT]);
	});

	it('says nothing where nothing reads it', async () => {
		const draft = await drafted({ Mira: MIRA });
		await apply(draft, without('Range'));
		expect(Notice.messages).toEqual([]);
	});
});
