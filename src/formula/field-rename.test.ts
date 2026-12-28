import { describe, expect, it } from 'vitest';
import { FieldRename, Remembered, renameField, reversed } from './field-rename';

/*
 * A field renamed in one note's section, and taken back
 * (`docs/features/field-change-conditions.md`, 4 and 6). Sections are plain text
 * here, so every case compares bytes.
 */

const RENAME: FieldRename = {
	from: 'Active',
	to: 'Raised',
	list: 'spells',
	others: { from: [], to: [] },
	cells: ['Modifiers'],
	modifiers: 'rewrite',
	answered: false,
	answeredBefore: false,
};

/** One record as the note holds it. */
const record = (name: string, ...lines: string[]): string =>
	`### ${name}\n\n\`\`\`sheet\n${lines.join('\n')}\n\`\`\`\n\n`;
const section = (...records: string[]): string => `\n${records.join('')}`;

const WARD = 'Modifiers: armor += 2 as ward when Active';

/** Rename, change the note as a player would, and take the rename back. */
function trip(
	before: string,
	since: (body: string) => string = (body) => body,
	rename: FieldRename = RENAME,
) {
	const done = renameField(before, rename);
	const now = since(done.body);
	const undone = renameField(now, reversed(rename), done.memory);
	return { done, now, undone };
}

/** What an Undo says beside what it put back. */
const counts = ({ doubtful, blocked, named, unread }: ReturnType<typeof renameField>) => ({
	doubtful,
	blocked,
	named: [...named],
	unread,
});
const NOTHING = { doubtful: 0, blocked: 0, named: [], unread: 0 };

describe('renaming', () => {
	it('moves the key line and the modifiers of every record, and nothing else', () => {
		const body = section(
			record('Haste', 'Level: 3', 'Active:   yes ', WARD),
			record('Shield', WARD),
			record('Light', 'Level: 0'),
		);
		const { body: after, rewritten, memory } = renameField(body, RENAME);
		expect(after).toBe(
			section(
				record('Haste', 'Level: 3', 'Raised:   yes ', 'Modifiers: armor += 2 as ward when Raised'),
				record('Shield', 'Modifiers: armor += 2 as ward when Raised'),
				record('Light', 'Level: 0'),
			),
		);
		expect(rewritten).toBe(2);
		expect(memory).toBeNull();
	});

	it('changes only the names in a cell of five oddly spaced parts', () => {
		const cell =
			'Modifiers:  armor+=1 when Active ;; hp.max  +=  Active;Bless;  size = option: Active when  Active;armor += 1 note: Active  ;';
		const { body } = renameField(section(record('Haste', cell)), RENAME);
		expect(body).toBe(
			section(
				record(
					'Haste',
					'Modifiers:  armor+=1 when Raised ;; hp.max  +=  Raised;Bless;  size = option: Active when  Raised;armor += 1 note: Active  ;',
				),
			),
		);
	});

	it('keeps CRLF endings and text that is not a record', () => {
		const body = `Some prose about Active.\n${section(record('Haste', 'Active: yes', WARD))}`.replace(/\n/g, '\r\n');
		const { body: after } = renameField(body, RENAME);
		expect(after).toBe(body.replace('Active: yes', 'Raised: yes').replace('when Active', 'when Raised'));
	});

	it('leaves a record that holds the new key with its modifiers, and counts those', () => {
		const both = record('Haste', 'Active: yes', 'Raised: no', WARD);
		const leftover = record('Shield', 'Raised: no', `${WARD}; armor += 1 when Raised`);
		const { body, collided, kept, changed } = renameField(section(both, leftover), RENAME);
		expect(body).toBe(section(both, leftover));
		expect({ collided, kept, changed }).toEqual({ collided: true, kept: 2, changed: false });
		// With only a leftover new key there is no line left behind to report.
		expect(renameField(section(leftover), RENAME).collided).toBe(false);
	});

	it('names a modifier reading both, and one reading only the new name where something else answers to it', () => {
		const body = section(
			record('Haste', 'Modifiers: armor += 1 when Active && Raised'),
			record('Shield', 'Modifiers: armor += 1 when Raised'),
		);
		expect(renameField(body, RENAME)).toMatchObject({ body, named: ['Haste'] });
		expect(renameField(body, { ...RENAME, answered: true })).toMatchObject({ body, named: ['Haste', 'Shield'] });
	});

	it('counts one that mentions the name and cannot be read', () => {
		const body = section(record('Haste', 'Modifiers: armor += 1 when Active "; armor += 1 when Level "'));
		expect(renameField(body, RENAME)).toMatchObject({ body, unread: 1, rewritten: 0 });
	});

	it('moves the key alone where the modifiers read something else by the name', () => {
		const { body, rewritten } = renameField(section(record('Haste', 'Active: yes', WARD)), {
			...RENAME,
			modifiers: 'leave',
		});
		expect(body).toBe(section(record('Haste', 'Raised: yes', WARD)));
		expect(rewritten).toBe(0);
	});

	it('leaves the modifiers on the old name where no formula can read the new one, by where they read it', () => {
		const { body, stuck } = renameField(
			section(record('Haste', 'Active: yes', `${WARD}; armor += Active`)),
			{ ...RENAME, to: 'Is raised', modifiers: 'stuck' },
		);
		expect(body).toBe(section(record('Haste', 'Is raised: yes', `${WARD}; armor += Active`)));
		expect(stuck).toEqual({ condition: 1, amount: 1 });
	});

	it('follows the cell where the field renamed is the one holding modifiers', () => {
		const rename = { ...RENAME, from: 'Modifiers', to: 'Effects' };
		const body = section(record('Haste', 'Modifiers: armor += 1 when Active'));
		const { done, undone } = trip(body, undefined, rename);
		expect(done.body).toBe(body.replace('Modifiers:', 'Effects:'));
		expect(undone.body).toBe(body);
	});
});

describe('taking a rename back', () => {
	it('restores the exact bytes, whatever the section held', () => {
		const body = section(
			record('Haste', 'Active: yes', `${WARD} ; armor+=1 when Active`),
			record('Haste', 'Active: no', 'Raised: yes', WARD),
			record('Shield', 'Raised: yes', 'Modifiers: armor += 1 when Raised'),
			record('Light', 'Modifiers: armor += 1 when Raised;armor += 1 when Active;armor += 1 when Active && Raised'),
			record('Ward', 'Modifiers: armor += 1 when Raised "; armor += 1 when Active'),
		);
		const { done, undone } = trip(body);
		expect(done.changed).toBe(true);
		expect(undone.body).toBe(body);
		expect(counts(undone)).toEqual(NOTHING);
	});

	it('restores two identical modifiers, one from before, in a cell not edited since', () => {
		const body = section(record('Haste', 'Modifiers: armor += 1 when Raised; armor += 1 when Active'));
		const { done, undone } = trip(body);
		expect(done.body).toContain('armor += 1 when Raised; armor += 1 when Raised');
		expect(undone.body).toBe(body);
	});

	it('takes back a switch pressed since, and keeps it on', () => {
		const body = section(record('Haste', WARD));
		const { undone } = trip(body, (now) => now.replace('Modifiers:', 'Raised: yes\nModifiers:'));
		expect(undone.body).toBe(section(record('Haste', 'Active: yes', WARD)));
		expect(counts(undone)).toEqual(NOTHING);
	});

	it('takes back the key of a value changed since, with the value', () => {
		const { undone } = trip(section(record('Haste', 'Active: yes', WARD)), (now) => now.replace('Raised: yes', 'Raised: no'));
		expect(undone.body).toBe(section(record('Haste', 'Active: no', WARD)));
	});

	it('takes back a record added since, line and modifiers, uncounted', () => {
		const added = record('Ember lash', 'Raised: yes', 'Modifiers: armor += 1 when Raised');
		const { undone } = trip(section(record('Haste', 'Active: yes', WARD)), (now) => now + added);
		expect(undone.body).toBe(
			section(
				record('Haste', 'Active: yes', WARD),
				record('Ember lash', 'Active: yes', 'Modifiers: armor += 1 when Active'),
			),
		);
		expect(counts(undone)).toEqual(NOTHING);
	});

	it('takes back a record of a new name beside a remembered one still found, uncounted', () => {
		const old = record('Shield', 'Raised: yes');
		const { undone } = trip(section(old), (now) => now + record('Ember lash', 'Raised: yes'));
		expect(undone.body).toBe(section(old, record('Ember lash', 'Active: yes')));
		expect(counts(undone)).toEqual(NOTHING);
	});

	it('takes back a modifier edited since that still reads the name, uncounted', () => {
		const { undone } = trip(section(record('Haste', WARD)), (now) => now.replace('+= 2', '+= 3'));
		expect(undone.body).toBe(section(record('Haste', WARD.replace('+= 2', '+= 3'))));
		expect(counts(undone)).toEqual(NOTHING);
	});

	it.each<[string, string, (now: string) => string]>([
		['a record that held both keys', record('Haste', 'Active: yes', 'Raised: no', WARD), (now) => now],
		['one that held only the new key', record('Haste', 'Raised: no'), (now) => now],
		[
			'one that held only the new key, given a modifier since',
			record('Haste', 'Raised: no'),
			(now) => now.replace('Raised: no', 'Raised: no\nModifiers: armor += 1 when Raised'),
		],
		['a modifier that read only the new name', record('Haste', 'Modifiers: armor += 1 when Raised'), (now) => now],
		['a modifier that read both', record('Haste', 'Modifiers: armor += 1 when Active && Raised'), (now) => now],
		['a modifier that mentioned it and could not be read', record('Haste', 'Modifiers: armor += 1 when Raised "'), (now) => now],
		[
			'a remembered modifier in a cell edited around it',
			record('Haste', 'Modifiers: armor += 1 when Raised'),
			(now) => now.replace('when Raised', 'when Raised; hp += 1'),
		],
	])('leaves %s as it is, uncounted', (_what, body, since) => {
		const { now, undone } = trip(section(body), since);
		expect(undone.body).toBe(now);
		expect(counts(undone)).toEqual(NOTHING);
	});

	it('leaves and counts a record holding the old key again', () => {
		const { now, undone } = trip(section(record('Haste', 'Active: yes', WARD)), (body) =>
			body.replace('Raised: yes', 'Raised: yes\nActive: no'),
		);
		expect(undone.body).toBe(now);
		expect(counts(undone)).toEqual({ ...NOTHING, blocked: 1 });
	});

	it('leaves and names a modifier given the old name since', () => {
		const { undone } = trip(section(record('Haste', WARD)), (body) => body.replace('when Raised', 'when Raised && Active'));
		expect(undone.body).toContain('when Raised && Active');
		expect(counts(undone)).toEqual({ ...NOTHING, named: ['Haste'] });
	});

	it('names one written since that read the sheet by the old name', () => {
		const { undone } = trip(
			section(record('Haste', WARD)),
			(body) => body.replace('when Raised', 'when Raised; armor += 1 when Active'),
			{ ...RENAME, answeredBefore: true },
		);
		expect(undone.body).toContain('ward when Active; armor += 1 when Active');
		expect(counts(undone)).toEqual({ ...NOTHING, named: ['Haste'] });
	});

	describe('in doubt, left and counted', () => {
		const held = record('Shield', 'Raised: yes');
		const reads = record('Haste', 'Modifiers: armor += 1 when Raised');

		it.each<[string, string, (now: string) => string, number, string]>([
			['a record added beside a remembered one of its name', section(held), (now) => now + held, 2, 'Raised: yes'],
			['one of its name removed', section(held, held), (now) => now.replace(held, ''), 1, 'Raised: yes'],
			[
				'a remembered record renamed',
				section(held, record('Light', 'Active: yes')),
				(now) => now.replace('### Shield', '### Aegis'),
				1,
				'### Aegis\n\n```sheet\nRaised: yes',
			],
			[
				'a remembered modifier edited',
				section(reads),
				(now) => now.replace('+= 1', '+= 4'),
				1,
				'armor += 4 when Raised',
			],
		])('%s', (_what, body, since, doubtful, stays) => {
			const { undone } = trip(body, since);
			expect(undone.body).toContain(stays);
			expect(counts(undone)).toEqual({ ...NOTHING, doubtful });
		});

		it('takes back what the rename changed beside a remembered record renamed since', () => {
			const { undone } = trip(section(held, record('Light', 'Active: yes')), (now) =>
				now.replace('### Shield', '### Aegis'),
			);
			expect(undone.body).toContain('### Light\n\n```sheet\nActive: yes');
		});

		it('two identical modifiers in a cell edited since, one of them from before', () => {
			const { now, undone } = trip(
				section(record('Haste', 'Modifiers: armor += 1 when Raised; armor += 1 when Active')),
				(body) => body.replace('Modifiers: ', 'Modifiers: hp += 1; '),
			);
			expect(undone.body).toBe(now);
			expect(counts(undone)).toEqual({ ...NOTHING, doubtful: 2 });
		});

		it('every line and modifier of a note that could not be read at the rename', () => {
			const unknown: Remembered = 'unknown';
			const body = section(record('Haste', 'Raised: yes', 'Modifiers: armor += 1 when Raised'), record('Light', 'Level: 1'));
			const undone = renameField(body, reversed(RENAME), unknown);
			expect(undone.body).toBe(body);
			expect(undone.doubtful).toBe(2);
		});
	});

	it('puts back the key lines alone after a name no formula reads, and names no modifier', () => {
		const rename: FieldRename = { ...RENAME, to: 'Is raised', modifiers: 'stuck', answeredBefore: true };
		const body = section(record('Haste', 'Active: yes', WARD));
		const { undone } = trip(body, undefined, rename);
		expect(undone.body).toBe(body);
		expect(counts(undone)).toEqual(NOTHING);
	});

	it('leaves the modifiers alone where the rename did', () => {
		const rename: FieldRename = { ...RENAME, modifiers: 'leave' };
		const body = section(record('Haste', 'Active: yes', `${WARD}; armor += 1 when Raised`));
		const { undone } = trip(body, undefined, rename);
		expect(undone.body).toBe(body);
	});

	it('takes two renames back in turn, a record added between them included', () => {
		const first = renameField(section(record('Haste', 'Active: yes', WARD)), RENAME);
		const added = first.body + record('Light', 'Raised: yes', 'Modifiers: armor += 1 when Raised');
		const second: FieldRename = { ...RENAME, from: 'Raised', to: 'Lit' };
		const done = renameField(added, second);
		const once = renameField(done.body, reversed(second), done.memory);
		expect(once.body).toBe(added);
		const twice = renameField(once.body, reversed(RENAME), first.memory);
		expect(twice.body).toBe(
			section(record('Haste', 'Active: yes', WARD), record('Light', 'Active: yes', 'Modifiers: armor += 1 when Active')),
		);
	});

	it('restores the bytes again after a redo, and leaves what was in doubt uncounted the second time', () => {
		const held = record('Shield', 'Raised: yes');
		const { undone } = trip(section(held, record('Light', 'Active: yes')), (now) => now + held);
		expect(undone.doubtful).toBe(2);
		const again = renameField(undone.body, RENAME);
		const second = renameField(again.body, reversed(RENAME), again.memory);
		expect(second.body).toBe(undone.body);
		expect(counts(second)).toEqual(NOTHING);
	});
});
