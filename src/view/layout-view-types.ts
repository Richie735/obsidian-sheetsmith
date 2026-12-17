/*
 * The two view types a layout file opens in: the layout editor and the JSON
 * view (`docs/features/layout-json-view.md` §1).
 *
 * Their own module because both views and the toggle between them
 * (`layout-mode.ts`) need both names, and the layout editor's view imports the
 * toggle: kept in `layout-editor-view.ts`, the name made the toggle import the
 * view that imports it.
 */

export const VIEW_TYPE_LAYOUT_EDITOR = 'sheetsmith-layout-editor';
export const VIEW_TYPE_LAYOUT_JSON = 'sheetsmith-layout-json';
