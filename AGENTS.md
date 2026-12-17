# Obsidian community plugin

Generic Obsidian plugin conventions for this repository. Project-specific
rules and hard constraints live in `CLAUDE.md`; the feature specification
lives in `docs/SPEC.md`. Read those first, then this for Obsidian platform detail.

## Project overview

- Target: Obsidian Community Plugin (TypeScript → bundled JavaScript).
- Entry point: `src/main.ts` compiled to `main.js` and loaded by Obsidian.
- Required release artifacts: `main.js`, `manifest.json`, and optional `styles.css`.

## Environment & tooling

- Node.js: use current LTS (Node 18+ recommended).
- **Package manager: npm.** `package.json` defines the scripts and dependencies.
- **Bundler: esbuild**, configured in `esbuild.config.mjs`.
- **Test runner: vitest.**
- Types: `obsidian` type definitions.

### Install

```bash
npm install
```

### Dev (watch)

```bash
npm run dev
```

### Production build

```bash
npm run build
```

## Linting

- ESLint is preconfigured with `eslint-plugin-obsidianmd` for Obsidian-specific rules.
- Run `npm run lint` to lint the project.
- A GitHub Action automatically lints every commit on all branches.

## File & folder conventions

- **Organize code into multiple files.** Split functionality across separate modules rather than putting everything in `main.ts`.
- Source lives in `src/`. Keep `main.ts` small and focused on plugin lifecycle (loading, unloading, registering commands).
- **Where a module goes** is `docs/PATTERNS.md` §2, which lists the folders and
  says which of their boundaries eslint enforces. Deliberately not repeated here:
  this file and that one are both always loaded, and a structure written down
  twice is a structure that goes stale in one of the two.
- **Do not commit build artifacts**: never commit `node_modules/` or `main.js`.
  `styles.css` is the deliberate exception. It is generated from `src/styles/`
  but stays tracked, because the release workflow, the harness and a test all
  read it without running a build first. Nobody hand-edits it; a test fails if
  it and its sources disagree.
- Keep the plugin small. Avoid large dependencies. Prefer browser-compatible packages.
- Generated output should be placed at the plugin root or `dist/` depending on your build setup. Release artifacts must end up at the top level of the plugin folder in the vault (`main.js`, `manifest.json`, `styles.css`).

## Manifest rules (`manifest.json`)

- Must include (non-exhaustive):
    - `id` (plugin ID; for local dev it should match the folder name)
    - `name`
    - `version` (Semantic Versioning `x.y.z`)
    - `minAppVersion`
    - `description`
    - `isDesktopOnly` (boolean)
    - Optional: `author`, `authorUrl`, `fundingUrl` (string or map)
- Never change `id` after release. Treat it as stable API.
- Keep `minAppVersion` accurate when using newer APIs.
- Canonical requirements are documented here: https://docs.obsidian.md/Plugins/Releasing/Submit+your+plugin
  They used to be coded as a validation workflow in the `obsidian-releases`
  repository. That file is gone, along with the pull request flow it checked, so
  do not go looking for it.

## Testing

- **Use a throwaway test vault, never a real one.** This plugin rewrites note
  bodies, and a parser bug destroys user data.
- **A vault fixture lives outside the repository, so its recipe lives inside it.**
  Those two rules pull against each other — the vault is deliberately outside by
  the rule above, and `docs/PATTERNS.md` §2 says nothing the workflow depends on
  may live outside it, while a design review genuinely does depend on the fixture
  for anything only the app can show (a rename propagating, a real markdown
  render). The resolution is that the *feature doc* records what its fixture holds
  and what to press, in enough detail that a clone can rebuild it. A criterion
  saying "it is in the vault" is a claim; a list of what the vault holds is
  something the next reviewer can check against their own copy.
- Symlink the repo to `<TestVault>/.obsidian/plugins/sheetsmith/` and keep a
  `.hotreload` marker in the repo root so the Hot Reload plugin picks up
  rebuilds. With `npm run dev` running there is no disable/enable cycle.
- Automated tests run under vitest: `npm test`, or `npm run test:watch`.
- **A feature is checked in the real app with `npm run vault:check -- <feature>`**,
  with `SHEETSMITH_TEST_VAULT` set to the test vault's absolute path in your
  shell, never in a committed file. It refuses any vault but that one, opened in
  the running Obsidian with the plugin symlinked, and it puts every file back
  byte-identical, proved by hashes (`docs/features/vault-check.md`).
- Parsing and serialisation logic must be testable without launching Obsidian,
  which is why `src/parse/` imports nothing from `obsidian`.

## Commands & settings

- Any user-facing commands should be added via `this.addCommand(...)`.
- If the plugin has configuration, provide a settings tab and sensible defaults.
- Persist settings using `this.loadData()` / `this.saveData()`.
- Use stable command IDs; avoid renaming once released.

## Versioning & releases

In this repository the whole of the below is run by `/release`, once per cycle,
against the open `release/<version>` branch. What follows is what it has to
honour and why, not a checklist to work through by hand.

- Bump `version` in `manifest.json` (SemVer) and update `versions.json` to map plugin version → minimum app version.
  Edit `package.json`'s `version` and run `npm run version` to carry it across
  to both. Not `npm version`, whose lifecycle commits and tags, and only
  `/land-it` commits here. The script leaves `minAppVersion` alone on purpose:
  it is a claim about which API members the code uses, so it moves when
  somebody has checked, never as a side effect of a release.
- Create a GitHub release whose tag exactly matches `manifest.json`'s `version`. Do not use a leading `v`.
- Attach `manifest.json`, `main.js`, and `styles.css` (if present) to the release as individual assets.
- Submit only the initial version, and submit it through the community directory
  rather than by pull request: sign in at https://community.obsidian.md with an
  Obsidian account, link the GitHub account that owns the repository, and add the
  plugin there. The directory reads `manifest.json` from the HEAD of the default
  branch, so commit the bump before submitting.
- A submission is reviewed automatically and the directory lists whatever needs
  correcting. Answer that feedback by pushing the fix and publishing a new GitHub
  release with a bumped version; the plugin is not installable from inside
  Obsidian until the review reports no errors.
- Once it is published, an update needs no directory action. Obsidian offers users
  the GitHub release whose tag matches the `version` in the manifest, so a release
  is the whole of shipping an update.

## Security, privacy, and compliance

Follow Obsidian's **Developer Policies** and **Plugin Guidelines**. In particular:

- Default to local/offline operation. Only make network requests when essential to the feature.
- No hidden telemetry. If you collect optional analytics or call third-party services, require explicit opt-in and document clearly in `README.md` and in settings.
- Never execute remote code, fetch and eval scripts, or auto-update plugin code outside of normal releases.
- Minimize scope: read/write only what's necessary inside the vault. Do not access files outside the vault.
- Clearly disclose any external services used, data sent, and risks.
- Respect user privacy. Do not collect vault contents, filenames, or personal information unless absolutely necessary and explicitly consented.
- Avoid deceptive patterns, ads, or spammy notifications.
- Register and clean up all DOM, app, and interval listeners using the provided `register*` helpers so the plugin unloads safely.

## UX & copy guidelines (for UI text, commands, settings)

- Prefer sentence case for headings, buttons, and titles.
- Use clear, action-oriented imperatives in step-by-step copy.
- Use **bold** to indicate literal UI labels. Prefer "select" for interactions.
- Use arrow notation for navigation: **Settings → Community plugins**.
- Keep in-app strings short, consistent, and free of jargon.
- Spell in American English (color, labeled, centered, canceled), as the rest
  of Obsidian does. This covers anything a user reads or hears: labels,
  descriptions, notices, accessible names, live-region announcements, README
  and release notes. Code identifiers, comments and internal docs are not held
  to it, so `TintColour` stays as it is.
- Starter layouts count as user-facing: a `label`, a row `name` or a
  placeholder in `src/starters/` follows the rule above. An `id`, a row `key` or
  any other name a formula or a note refers to keeps its spelling
  (`armour_class`), since changing it breaks what refers to it.

## Performance

- Keep startup light. Defer heavy work until needed.
- Avoid long-running tasks during `onload`; use lazy initialization.
- Batch disk access and avoid excessive vault scans.
- Debounce/throttle expensive operations in response to file system events.

## Coding conventions

- TypeScript with `"strict": true` preferred.
- **Keep `main.ts` minimal.** Focus only on the plugin lifecycle (onload, onunload, addCommand calls). Delegate all feature logic to separate modules.
- **One responsibility per file.** Split a module that does two jobs, whatever its length. Line count is not the rule; see `docs/PATTERNS.md` §1, which governs.
- Bundle everything into `main.js` (no unbundled runtime deps).
- Avoid Node/Electron APIs if you want mobile compatibility; set `isDesktopOnly` accordingly.
- Prefer `async/await` over promise chains, and handle errors rather than letting them escape.

## Mobile

- Where feasible, test on iOS and Android.
- Don't assume desktop-only behavior unless `isDesktopOnly` is `true`.
- Avoid large in-memory structures; be mindful of memory and storage constraints.

## Agent do/don't

**Do**

- Add commands with stable IDs (don't rename once released).
- Provide defaults and validation in settings.
- Write idempotent code paths so reload/unload doesn't leak listeners or intervals.
- Use `this.register*` helpers for everything that needs cleanup.

**Don't**

- Introduce network calls without an obvious user-facing reason and documentation.
- Ship features that require cloud services without clear disclosure and explicit opt-in.
- Store or transmit vault contents unless essential and consented.

## Common tasks

### Organize code across multiple files

**main.ts** (minimal, lifecycle only):

```ts
import { Plugin } from 'obsidian';
import { MySettings, DEFAULT_SETTINGS } from './settings';
import { registerCommands } from './commands';

export default class MyPlugin extends Plugin {
	// `declare`, not `settings!:` — Obsidian's own `Plugin` owns this property,
	// and under `target: ES2022` a redeclaration defines over it (TS2612).
	declare settings: MySettings;

	async onload() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<MySettings>,
		);
		registerCommands(this);
	}
}
```

**settings.ts**:

```ts
export interface MySettings {
	enabled: boolean;
	apiKey: string;
}

export const DEFAULT_SETTINGS: MySettings = {
	enabled: true,
	apiKey: '',
};
```

**commands/index.ts**:

```ts
import { Plugin } from 'obsidian';
import { doSomething } from './my-command';

export function registerCommands(plugin: Plugin) {
	plugin.addCommand({
		id: 'do-something',
		name: 'Do something',
		callback: () => doSomething(plugin),
	});
}
```

### Add a command

```ts
this.addCommand({
	id: 'your-command-id',
	name: 'Do the thing',
	callback: () => this.doTheThing(),
});
```

### Persist settings

```ts
interface MySettings { enabled: boolean }
const DEFAULT_SETTINGS: MySettings = { enabled: true };

async onload() {
  this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() as Partial<MySettings>);
  await this.saveData(this.settings);
}
```

### Register listeners safely

```ts
this.registerEvent(
	this.app.workspace.on('file-open', (f) => {
		/* ... */
	}),
);
this.registerDomEvent(activeWindow, 'resize', () => {
	/* ... */
});
this.registerInterval(
	window.setInterval(() => {
		/* ... */
	}, 1000),
);
```

## Troubleshooting

- Plugin doesn't load after build: ensure `main.js` and `manifest.json` are at the top level of the plugin folder under `<Vault>/.obsidian/plugins/<plugin-id>/`.
- Build issues: if `main.js` is missing, run `npm run build` or `npm run dev` to compile your TypeScript source code.
- Commands not appearing: verify `addCommand` runs after `onload` and IDs are unique.
- Settings not persisting: ensure `loadData`/`saveData` are awaited and you re-render the UI after changes.
- Mobile-only issues: confirm you're not using desktop-only APIs; check `isDesktopOnly` and adjust.

## References

- Project specification: `docs/SPEC.md`
- Project-specific agent rules: `CLAUDE.md`
- Obsidian sample plugin: https://github.com/obsidianmd/obsidian-sample-plugin
- API documentation: https://docs.obsidian.md
- CSS variables: https://docs.obsidian.md/Reference/CSS+variables/CSS+variables
- Developer policies: https://docs.obsidian.md/Developer+policies
- Plugin guidelines: https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines
- Style guide: https://help.obsidian.md/style-guide

Design standards the review skill vendors into
`.claude/skills/design-review/reference/` rather than fetches, since its
`allowed-tools` carries no network. Read these to re-check a number or to extend
that folder, never mid-review:

- Apple HIG, Accessibility: https://developer.apple.com/design/human-interface-guidelines/accessibility
- Apple HIG, Typography: https://developer.apple.com/design/human-interface-guidelines/typography
- Apple HIG, Color: https://developer.apple.com/design/human-interface-guidelines/color
- Apple HIG, VoiceOver: https://developer.apple.com/design/human-interface-guidelines/voiceover
- The HIG site renders client-side, so an ordinary fetch returns the page title
  and nothing else. The docs JSON behind it does work:
  `https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<page>.json`
- WCAG 2.2 Recommendation: https://www.w3.org/TR/WCAG22/
- WCAG 2.2 Understanding, Focus Not Obscured (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html
- WCAG 2.2 Understanding, Focus Appearance: https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html
- WCAG 2.2 Understanding, Text Spacing: https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html
- WCAG 2.2 Understanding, Dragging Movements: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
- WCAG 2.2 Understanding, Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- Adapted MIT sources, credited in each reference file's header:
  https://github.com/kylezantos/design-motion-principles,
  https://github.com/Leonxlnx/taste-skill,
  https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
