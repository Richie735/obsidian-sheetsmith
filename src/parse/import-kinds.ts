/*
 * The kind and the fields an import has to declare, and where
 * (`docs/features/compendium-import.md`, **O5**, **Data and file model**).
 *
 * In the game's own file where the game is the user's, and in the imported book where it
 * is not. **What is missing is what the game's own file itself lacks**, even where another
 * book declares it, so deleting one import never empties another. A field another
 * book has is declared again just as it is there, which the reader takes for the
 * same field. Nothing that is there is changed.
 *
 * Pure, and imports nothing from `obsidian` (Constraint 5).
 */

import type { CompendiumKind, KindField } from '../types';
import { CompendiumSystem, placesOf, tieKey } from './compendium';
import { isJsonObject, JsonObject, kindIndex } from './compendium-edit';

/** What a file has to be given for an import's entries to be read. */
export interface Declaration {
	id: string;
	name: string;
	/** None where only the kind itself is missing. */
	fields: readonly KindField[];
	/** Whether the file has the kind already, and only fields are added. */
	there: boolean;
}

/** A field as a file writes one. */
const written = ({ id, name, type, filter }: KindField): JsonObject => ({ id, name, type, ...(filter ? { filter } : {}) });

/**
 * What the game's own file lacks of the fields an import fills, or null where it lacks
 * nothing. `system` is null for a game that is only now made.
 */
export function missingIn(system: Pick<CompendiumSystem, 'declared'> | null, kind: Pick<CompendiumKind, 'id' | 'name'>, fields: readonly KindField[]): Declaration | null {
	const own = system === null ? undefined : placesOf(system, kind.id).find(({ book }) => book === null);
	const held = new Set(own?.fields.map(({ id }) => id));
	const missing = fields.filter(({ id }) => !held.has(id));
	if (own !== undefined && missing.length === 0) return null;
	return { id: own?.id ?? kind.id, name: kind.name, fields: missing, there: own !== undefined };
}

/** A kind with what is missing added after what it has. `was` is the file's own, where it has one. */
export function withDeclared({ id, name, fields }: Declaration, was?: JsonObject): JsonObject {
	if (was === undefined) return { id, name, fields: fields.map(written) };
	const held = Array.isArray(was.fields) ? (was.fields as readonly unknown[]) : [];
	const ids = new Set(held.map((one) => (isJsonObject(one) && typeof one.id === 'string' ? one.id.trim() : '')));
	return { ...was, fields: [...held, ...fields.filter((one) => !ids.has(one.id)).map(written)] };
}

/** A book's `kinds` with a declaration in them. Its other kinds, and what else this one says, stay. */
export function kindsWith(kinds: readonly unknown[], declaration: Declaration): readonly unknown[] {
	const at = kindIndex({ kinds }, declaration.id);
	if (at === -1) return [...kinds, withDeclared(declaration)];
	return kinds.map((one, index) => (index === at ? withDeclared(declaration, one as JsonObject) : one));
}

/** The kind of a game that is called this, compared as an id is. */
export function kindNamed({ kinds }: Pick<CompendiumSystem, 'kinds'>, name: string): CompendiumKind | null {
	return kinds.find((kind) => tieKey(kind.name) === tieKey(name.trim())) ?? null;
}
