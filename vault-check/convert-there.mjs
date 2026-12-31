/*
 * **Convert JSON compendium files**, run by the app with the compendium folder set
 * to a check's own, so it can reach no other file
 * (`docs/features/compendium-file-type.md`, **Q4**).
 *
 * **It is one call into the page, which puts the setting back itself.** A run that
 * is stopped cannot ask the app for anything more, so a `finally` out here would
 * leave the app on the check's folder. In the page it runs whatever becomes of the
 * run. The setting is only ever in memory: quitting the app drops it too.
 */

/**
 * Runs in the page, so it uses nothing of this file: `app`, the runner's sheet and
 * what it is given.
 *
 * Returns what was found on the way, or `{ stopped }` with the reason why the command
 * was not run. `files` are the paths in `folder`, before and after.
 */
export async function convertThere({ folder, files, command, system, bound }) {
	// A rename rewrites every link to the file. A link that says no more than the end of a path may be to one of these.
	const plain = (path) => path.replace(/\.(?:json|sheetbook)$/i, '').toLowerCase();
	const decoded = (link) => {
		try {
			return decodeURIComponent(link);
		} catch {
			return link;
		}
	};
	const answersTo = (link) => {
		const said = plain(decoded(link).split('#')[0].trim().replace(/^(?:\.{0,2}\/)+/, ''));
		return said !== '' && files.some((path) => `/${plain(path)}`.endsWith(`/${said}`));
	};
	for (const note of app.vault.getMarkdownFiles()) {
		const { links = [], embeds = [], frontmatterLinks = [] } = app.metadataCache.getFileCache(note) ?? {};
		const to = [...links, ...embeds, ...frontmatterLinks].find(({ link }) => answersTo(link));
		if (to !== undefined) return { stopped: `${note.path} links to "${to.link}", which a file of the check answers to` };
	}

	const plugin = app.plugins.plugins.sheetsmith;
	const { compendiums, saveData } = plugin;
	const was = plugin.settings.compendiumFolder;
	const end = Date.now() + bound;
	const until = async (test, late) => {
		for (;;) {
			const value = await test();
			if (value) return value;
			if (Date.now() > end) throw new Error(late);
			await new Promise((done) => setTimeout(done, 50));
		}
	};
	const inSheet = (name) => window.__sheetsmithVaultCheck.leaf.view.containerEl.querySelector(`.sheetsmith-record-${name}`);
	/** What the sheet's record says it came from: closed, emptied and opened again, so the answer is to this question. */
	const source = async () => {
		if (inSheet('disclosure').getAttribute('aria-expanded') === 'true') inSheet('disclosure').click();
		// Each part of the line and not the line, whose parts the plugin writes the next answer into.
		for (const part of inSheet('source')?.children ?? []) part.textContent = '';
		inSheet('disclosure').click();
		return until(() => inSheet('source')?.textContent, 'The record did not say where it came from.');
	};
	const file = async () => (await compendiums.open(system))?.file ?? null;
	const notices = () => [...document.querySelectorAll('.notice')];
	let saved = 0;
	try {
		// A save made meanwhile, by anything, keeps the folder there was.
		plugin.saveData = (held) => {
			saved += 1;
			return saveData.call(plugin, { ...held, compendiumFolder: was });
		};
		plugin.settings.compendiumFolder = folder;
		compendiums.moved();
		const before = { file: await file(), source: await source() };
		const shown = new Set(notices());

		// Nothing waits between these and the command, which takes the folder as it is when it is run.
		if (app.plugins.plugins.sheetsmith !== plugin) return { stopped: 'the plugin was loaded again, and reads the folder that is saved' };
		if (compendiums.folder !== folder) return { stopped: `the compendium folder is "${compendiums.folder}"` };
		app.commands.executeCommandById(command);

		const notice = await until(() => notices().find((el) => !shown.has(el) && el.textContent.includes('.sheetbook')), 'The command said nothing.');
		const said = notice.textContent.trim();
		notice.click();
		return { said, before, after: { file: await file(), source: await source() }, saved };
	} finally {
		plugin.settings.compendiumFolder = was;
		delete plugin.saveData;
		compendiums.moved();
	}
}

/** Run it in the app. The CLI gives a call 30 seconds, so the page gives up before that. */
export const convertIn = (ctx, folder, files, system) =>
	ctx.evaluate(`(${convertThere})(${JSON.stringify({ folder, files, system, command: 'sheetsmith:convert-json-compendium-files', bound: 20000 })})`);
