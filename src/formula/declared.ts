/*
 * What a sheet and its layout declare, whether or not it has a value today
 * (`docs/features/field-change-conditions.md`, 2).
 *
 * Asked by `condition.ts` of the one name a modifier's condition stopped at. A
 * name the layout publishes and the character has not filled in is the sheet
 * asking for data, which no fix to the condition answers; a name nothing
 * declares is a mistake in the condition. The evaluator says "unknown name" of
 * both.
 */

import { ComponentConfig, ComponentDefinition, isContainer, ScopeEntry } from '../types';
import type { FunctionLibrary } from './expression';
import type { ModifierTargetSource } from './modifier-targets';
import { modifierSlot, slottedName } from './modifiers';

export interface Declarations {
	/** Whether this name is a value's, published today or once the note is complete. */
	name: (name: string) => boolean;
	/** Whether the layout has a line for this function, one that does not parse included. */
	call: (name: string) => boolean;
	/** Whether this component holds nothing until a problem of its own is fixed. */
	troubled: (id: string) => boolean;
}

/**
 * Whether a component publishes nothing until its own configuration is put right,
 * or is of a type this version does not have. An empty body is read, since a
 * component says its configuration is wrong only as it reads.
 */
export function misconfigured(component: ComponentDefinition | undefined, config: ComponentConfig): boolean {
	return component === undefined || (!isContainer(component) && !component.read('', config).ok);
}

/** The name a function line starts with, whatever follows it. */
const LEADING_NAME = /^\s*([A-Za-z_][A-Za-z0-9_]*)/;

/** Gather what the layout declares. Everything is read lazily, so a sound sheet pays nothing. */
export function sheetDeclarations(
	/** Every component as the layout alone describes it. */
	sources: readonly ModifierTargetSource[],
	/** Whether a component is misconfigured, unreadable or of a type this version does not have. */
	troubled: Declarations['troubled'],
	/** The layout's function lines as written: the library leaves out one that does not parse. */
	functionLines: readonly string[],
	library: FunctionLibrary,
	/** Whether the sheet publishes a name now. */
	has: (name: string) => boolean,
): Declarations {
	let layoutNames: ReadonlySet<string> | null = null;
	let lines: ReadonlySet<string> | null = null;
	const published = (): ReadonlySet<string> => {
		const names = new Set<string>();
		const add = (name: string, entry: ScopeEntry): void => {
			for (const one of [name, `${name}.value`, modifierSlot(name)]) names.add(one);
			if (entry.left !== undefined) names.add(`${name}.left`);
		};
		for (const { id, values } of sources) {
			if (values.self !== undefined) add(id, values.self);
			for (const [key, entry] of Object.entries(values.named ?? {})) add(`${id}.${key}`, entry);
		}
		return names;
	};
	return {
		name: (name) => {
			if (has(name)) return true;
			layoutNames ??= published();
			if (layoutNames.has(name)) return true;
			return troubled(slottedName(name).split('.')[0] as string);
		},
		call: (name) => {
			lines ??= new Set(functionLines.map((line) => LEADING_NAME.exec(line)?.[1] ?? ''));
			return library.has(name) || lines.has(name);
		},
		troubled,
	};
}
