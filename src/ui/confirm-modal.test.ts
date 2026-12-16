// @vitest-environment happy-dom
/*
 * The one confirmation the plugin asks through: its action runs once however
 * often it is pressed, and its caller hears when it has gone, by any route
 * (`docs/features/placed-trigger-buttons.md`, Pressing).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../test/obsidian-stub';
import { ConfirmModal } from './confirm-modal';

afterEach(() => {
	document.body.replaceChildren();
});

function open(onClosed?: () => void) {
	let ran = 0;
	const modal = new ConfirmModal(new App() as never, 'Do it?', 'Do it', () => void ran++, [], onClosed);
	modal.open();
	const cta = document.body.querySelector<HTMLButtonElement>('.modal-container .mod-warning')!;
	return { modal, cta, ran: () => ran };
}

describe('a confirmation', () => {
	it('runs its action once when its button is pressed twice in one task', () => {
		const { cta, ran } = open();
		cta.click();
		cta.click();
		expect(ran()).toBe(1);
	});

	it('tells its caller it has gone, once, by the action', () => {
		let closed = 0;
		const { cta } = open(() => void closed++);
		cta.click();
		expect(closed).toBe(1);
	});

	it('tells its caller it has gone when closed without the action, and runs nothing', () => {
		let closed = 0;
		const { modal, ran } = open(() => void closed++);
		modal.close();
		expect(closed).toBe(1);
		expect(ran()).toBe(0);
	});
});
