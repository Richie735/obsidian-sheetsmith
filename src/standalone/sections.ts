/*
 * A sheet's sections read and edited outside the app, from bodies held in
 * memory: the joining code the harness and the documentation site share
 * (`docs/features/user-docs-site.md`).
 *
 * The genuine pipeline, not a copy of it: every section is read by its own
 * component, and an edit is written by the component, read back from the text
 * and reported, exactly as the sheet view writes and re-reads a note. A
 * component that writes something it cannot read back shows up immediately.
 * Nothing here touches a file: the bodies are a `Map` the host owns.
 */

import { getComponent } from '../components';
import { ComponentConfig, ComponentDefinition, isContainer } from '../types';
import { walkLayout } from '../view/grid-cells';

/** One component as the sheet found it: its body, and what it read or why it could not. */
export interface Live {
	config: ComponentConfig;
	component: ComponentDefinition | undefined;
	body: string | null;
	data: unknown;
	error: string | null;
}

/**
 * Read every section before rendering any, so the name table is complete —
 * including a container's children, which is the whole point of walking rather
 * than iterating: a formula may name a card inside a group that is closed, and
 * the closed group must not change what the sheet computes.
 */
export function readSections(
	components: ComponentConfig[],
	bodies: ReadonlyMap<string, string | null>,
): Live[] {
	return walkLayout(components).map(({ config }) => {
		const component = getComponent(config.type);
		const body = bodies.get(config.id) ?? null;
		if (!component) {
			return {
				config,
				component,
				body,
				data: null,
				error: `Unknown component type "${config.type}".`,
			};
		}
		// A container has no section, so there is nothing to read (SPEC §4.1).
		if (body === null || isContainer(component)) {
			return { config, component, body, data: null, error: null };
		}
		const result = component.read(body, config);
		return {
			config,
			component,
			body,
			data: result.ok ? result.data : null,
			error: result.ok ? null : result.error,
		};
	});
}

/**
 * Apply an edit the way the sheet view does: serialise, then re-read from the
 * text rather than trusting the object. The new body goes into `bodies` and the
 * entry, so the caller's next draw reads what the note would now hold.
 */
export function applyEdit(
	entry: Live,
	edited: unknown,
	bodies: Map<string, string | null>,
): void {
	if (!entry.component) return;
	const body = entry.component.write(edited, entry.body, entry.config);
	bodies.set(entry.config.id, body);
	entry.body = body;
	const result = entry.component.read(body, entry.config);
	entry.data = result.ok ? result.data : null;
	entry.error = result.ok ? null : result.error;
}
