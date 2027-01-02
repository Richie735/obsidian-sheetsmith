// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chooseChange, enter, modifierButton, modifierSaid, searchChanges, suggested, suggestedSaid } from '../test/compendium-editor-tab';
import { changes, chosen, LANTERN_MINE, line, ward } from '../test/compendium-modifiers';
import { settled } from '../test/emberfall-vault';
import { gameWith } from '../test/compendium-variables';
import { Notice } from '../test/obsidian-stub';

beforeEach(() => {
	Notice.messages = [];
	Notice.instances = [];
});
afterEach(() => document.body.replaceChildren());

describe('what a modifier changes', () => {
	it('is found by any of its names, and only its spelling is written', async () => {
		const tab = await ward([]);
		await tab.press('Add modifier');
		for (const search of ['pace', 'carry', 'speed car']) {
			searchChanges(tab, 0, search);
			expect(suggestedSaid()[0]).toBe('Pace | pace | Carry speed');
			document.querySelector('.modal-container')?.remove();
		}
		searchChanges(tab, 0, 'carry').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
		expect(document.querySelector('.modal')).toBeNull();
		expect(document.activeElement).toBe(changes(tab));
		expect(chosen(tab)).toEqual(['Pace', 'pace']);
		expect(changes(tab).getAttribute('aria-label')).toBe('Changes, Pace, pace');
		tab.type('modifier-0-amount', '2');
		await tab.press('Save');
		expect(await tab.text(LANTERN_MINE)).toContain('{"change":"pace += 2","applies":"always"}');
	});

	it('is a variable, then what other modifiers use, then what was typed', async () => {
		const tab = await ward(['armor += 1']);
		modifierButton(tab, 0, 'turn').click();
		searchChanges(tab, 0);
		expect(suggestedSaid()).toEqual(['Health | hp | Life', 'Armor | armor | AR', 'Echo | echo', 'Might | might', 'All saves | @saves', 'Pace | pace | Carry speed', '@skills | Not listed', 'renown | Not listed']);
		const box = document.querySelector<HTMLInputElement>('.modal > input') as HTMLInputElement;
		enter(box, 'ren');
		expect(suggestedSaid()).toEqual(['renown | Not listed', 'Add "ren" as a variable', 'Use "ren" as typed']);
		enter(box, 'renown');
		expect(suggestedSaid()).toEqual(['renown | Not listed', 'Add "renown" as a variable']);
		enter(box, 'armor');
		expect(suggestedSaid()).toEqual(['Armor | armor | AR']);
		enter(box, 'Carry weight');
		expect(suggestedSaid()).toEqual(['Add "Carry weight" as a variable']);
	});

	it('is kept where it is not listed, until another is chosen', async () => {
		const tab = await ward(['renown += 1']);
		const before = await tab.text(LANTERN_MINE);
		modifierButton(tab, 0, 'turn').click();
		expect(chosen(tab)).toEqual(['renown', 'Not listed']);
		chooseChange(tab, 0, 'renown');
		expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual([]);
		tab.type('modifier-0-amount', '2');
		await tab.press('Save');
		expect(await tab.text(LANTERN_MINE)).toBe(before.replace('renown += 1', 'renown += 2'));
	});

	it('is several groups at once, which choosing replaces', async () => {
		const tab = await ward(['@saves, @skills += 1', '@ += 1', '@saves, armor += 1']);
		const before = await tab.text(LANTERN_MINE);
		expect(modifierSaid(tab, 0)).toBe('Adds 1 to All saves and "@skills"');
		expect(tab.control('modifier-1-change').value).toBe('@ += 1');
		expect(tab.control('modifier-2-change').value).toBe('@saves, armor += 1');
		expect(line(tab, 'modifier-1-change', 'now')).toBe('This names no group yet, so it changes nothing.');
		expect(line(tab, 'modifier-2-change', 'now')).toContain('A list of groups can hold only groups.');
		modifierButton(tab, 0, 'turn').click();
		expect(chosen(tab)).toEqual(['All saves, @skills', '@saves, @skills', 'Not listed']);
		searchChanges(tab, 0);
		expect(document.querySelector('.sheetsmith-compendium-change-note')?.textContent).toBe('This changes 2 groups. Choosing one replaces both.');
		document.querySelector('.modal-container')?.remove();
		chooseChange(tab, 0, '@saves, @echoes');
		chooseChange(tab, 0, '@saves');
		await tab.press('Save');
		expect(await tab.text(LANTERN_MINE)).toBe(before.replace('@saves, @skills += 1', '@saves += 1'));
	});

	it('is found by what only says how it is read, which is no other variable', async () => {
		const tab = await ward([]);
		await tab.press('Add modifier');
		for (const search of ['might.value', 'mod.might', 'mod.might.value']) {
			searchChanges(tab, 0, search);
			expect(suggestedSaid()).toEqual(['Might | might']);
			document.querySelector('.modal-container')?.remove();
		}
		searchChanges(tab, 0, 'dex.value');
		expect(suggestedSaid()[0]).toBe('Add "dex" as a variable');
		document.querySelector('.modal-container')?.remove();
		searchChanges(tab, 0, 'mod.');
		expect(suggestedSaid().some((one) => one.startsWith('Add'))).toBe(false);
	});

	it('has the same control in a game with no list', async () => {
		const tab = await ward([], gameWith());
		await tab.press('Add modifier');
		searchChanges(tab, 0);
		expect(suggestedSaid()).toEqual(['@skills | Not listed', 'renown | Not listed']);
		document.querySelector('.modal-container')?.remove();
		chooseChange(tab, 0, 'tide');
		expect(chosen(tab)).toEqual(['tide', 'Not listed']);
	});
});

describe('a choice where the entry changed under the window', () => {
	const LEFT = 'The modifier changed or was closed meanwhile, so nothing was put in it.';
	const said = (): readonly string[] => Notice.messages;
	/** Open the first modifier's window, change a file under it, and choose Pace. */
	const choosePace = async (made: readonly string[], file: string, edit: (text: string) => string): Promise<Awaited<ReturnType<typeof ward>>> => {
		const tab = await ward(made);
		modifierButton(tab, 0, 'turn').click();
		searchChanges(tab, 0, 'pace');
		await tab.app.vault.modify(tab.file(file), edit(await tab.text(file)));
		await settled();
		suggested()[0]?.click();
		return tab;
	};

	it('keeps what the file came to say of the rest of it', async () => {
		const tab = await choosePace(['armor += 1'], LANTERN_MINE, (text) => text.replace('armor += 1', 'armor += 7'));
		expect(chosen(tab)).toEqual(['Pace', 'pace']);
		expect(tab.control('modifier-0-amount').value).toBe('7');
		expect(document.activeElement).toBe(changes(tab));
		await tab.press('Save');
		expect(await tab.text(LANTERN_MINE)).toContain('"pace += 7"');
		expect(said()).toEqual([]);
	});

	it('is shown, and kept, where the form was drawn again', async () => {
		const tab = await choosePace(['armor += 1'], 'system.sheetbook', (text) => text.replace('"name": "Charm"', '"name": "Spell"'));
		expect(chosen(tab)).toEqual(['Pace', 'pace']);
		expect(document.activeElement).toBe(changes(tab));
		tab.type('modifier-0-amount', '2');
		await tab.press('Save');
		expect(await tab.text(LANTERN_MINE)).toContain('"pace += 2"');
	});

	it('goes to the same modifier where it moved, one that changes the same value or not', async () => {
		const tab = await choosePace(['armor += 1', 'armor += 2'], LANTERN_MINE, (text) => text.replace('{"change":"armor += 1","applies":"always"},{"change":"armor += 2","applies":"always"}', '{"change":"armor += 2","applies":"always"},{"change":"armor += 1","applies":"always"}'));
		expect(modifierSaid(tab, 0)).toBe('Adds 2 to Armor');
		expect(chosen(tab, 1)).toEqual(['Pace', 'pace']);
		expect(document.activeElement).toBe(changes(tab, 1));
	});

	it.each([
		['first', 0, 'pace += 7', 'armor += 1'],
		['second', 1, 'armor += 7', 'pace += 1'],
	] as const)('goes to the %s of two that said the same, where the first came to say something else', async (_, at, first, second) => {
		const tab = await ward(['armor += 1', 'armor += 1']);
		modifierButton(tab, at, 'turn').click();
		searchChanges(tab, at, 'pace');
		await tab.app.vault.modify(tab.file(LANTERN_MINE), (await tab.text(LANTERN_MINE)).replace('armor += 1', 'armor += 7'));
		await settled();
		suggested()[0]?.click();
		expect(document.activeElement).toBe(changes(tab, at));
		await tab.press('Save');
		expect(said()).toEqual([]);
		expect(await tab.text(LANTERN_MINE)).toContain(`"modifiers":[{"change":"${first}","applies":"always"},{"change":"${second}","applies":"always"}]`);
	});

	it('is put in none where the modifier is another or is gone, and says so', async () => {
		const TWO = ['armor += 1', 'armor += 2'];
		const first = '{"change":"armor += 1","applies":"always"}';
		for (const edit of [
			(text: string): string => text.replace('armor += 1', 'hp += 1'),
			(text: string): string => text.replace(`${first},`, ''),
			(text: string): string => text.replace(`${first},`, '').replace(']', ',{"change":"armor += 3","applies":"always"}]'),
		]) {
			Notice.messages = [];
			const tab = await choosePace(TWO, LANTERN_MINE, edit);
			expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual([]);
			expect(said()).toEqual([LEFT]);
			expect(document.activeElement).not.toBe(document.body);
			document.body.replaceChildren();
		}
	});

	it('is put in none where another entry is open by then, and says so', async () => {
		const tab = await ward(['armor += 1']);
		modifierButton(tab, 0, 'turn').click();
		searchChanges(tab, 0, 'pace');
		await tab.open({ entry: 'core-rules/tall-tale' });
		suggested()[0]?.click();
		expect(tab.plugin.compendiumDrafts.of('emberfall')).toEqual([]);
		expect(said()).toEqual([LEFT]);
	});
});
