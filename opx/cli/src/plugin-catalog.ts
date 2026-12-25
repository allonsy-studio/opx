/**
 * The canonical catalog of official opx plugins — the single source of truth
 * for which short names exist, which packages provide them, and which file
 * extensions imply them.
 *
 * The lookup tables and helpers in built-in.ts (supported extensions,
 * undetectable plugins, package hints, file-type suggestion) are all *derived*
 * from this list, so onboarding a new official plugin is a one-line change here
 * rather than an edit across several parallel constants.
 */
export type PluginCatalogEntry = {
	/** Short name used in `.opx/config.json` and on the CLI (e.g. "js"). */
	readonly shortName: string;
	/** Packages that provide this short name, across concerns (lint, build, …). */
	readonly packages: readonly string[];
	/**
	 * File extensions (with leading dot) whose presence in the committed tree
	 * implies this plugin. Empty for plugins that can't be detected from files
	 * alone (e.g. `release`, `test`).
	 */
	readonly extensions: readonly string[];
	/** Why the plugin is suggested when no file implies it. */
	readonly reason?: string;
	/** Dynamic tasks the plugin provides when its package name doesn't say (`opx-lint-*` implies `lint`). */
	readonly tasks?: readonly TaskKind[];
	/** Suggested whenever any plugin for this task is suggested, instead of being suggested on its own. */
	readonly companionOf?: TaskKind;
};

/**
 * Only plugins that are actually published belong here; listing an unreleased
 * package would make `scan`/`init` suggest an install that 404s.
 */
export const PLUGIN_CATALOG = [
	{
		shortName: "js",
		packages: ["@allons-y/opx-lint-js"],
		extensions: [".js", ".mjs", ".cjs", ".jsx"],
	},
	{
		shortName: "ts",
		packages: ["@allons-y/opx-lint-ts"],
		extensions: [".ts", ".tsx", ".mts", ".cts"],
	},
	{
		shortName: "md",
		packages: ["@allons-y/opx-lint-md"],
		extensions: [".md", ".mdx"],
	},
	{
		shortName: "json",
		packages: ["@allons-y/opx-lint-json"],
		extensions: [".json", ".jsonc", ".json5"],
	},
	{
		shortName: "format",
		packages: ["@allons-y/opx-format"],
		extensions: [],
		tasks: ["lint"],
		companionOf: "lint",
		reason: "Prettier formats every file type opx lints, so the linters can leave layout alone.",
	},
	{
		shortName: "release",
		packages: ["@allons-y/opx-release"],
		extensions: [],
		reason: "Not detectable from files; enable it if you publish packages.",
	},
	{
		shortName: "test",
		packages: ["@allons-y/opx-test"],
		extensions: [],
		reason: "Not detectable from files; enable it to run node --test, with c8 coverage.",
	},
] as const satisfies readonly PluginCatalogEntry[];

/** Every short name known to the catalog (e.g. "js" | "ts" | … | "release"). */
export type BuiltInShortName = (typeof PLUGIN_CATALOG)[number]["shortName"];

/** Tasks configured as booleans rather than keyed plugin maps. */
export const STATIC_TASKS = ["release", "test"] as const;

export type TaskKind = "lint" | "build";

/** Whether a name refers to a static (boolean) task. */
export function isStaticTask(name: string): name is (typeof STATIC_TASKS)[number] {
	return (STATIC_TASKS as readonly string[]).includes(name);
}

/** Whether a short name has a published package in the catalog. */
export function isShipped(name: string): boolean {
	return PLUGIN_CATALOG.some((entry) => entry.shortName === name);
}

/** The catalog entry whose packages include `pkg`, if any. */
export function catalogEntryForPackage(pkg: string): PluginCatalogEntry | undefined {
	return PLUGIN_CATALOG.find((entry) => (entry.packages as readonly string[]).includes(pkg));
}

/** Whether a config key is a full package id rather than a short name. */
export function isPackageId(name: string): boolean {
	return name.startsWith("@") || name.startsWith("opx-plugin-");
}

/**
 * Dynamic tasks a catalog plugin provides, derived from its package names
 * (`opx-lint-*` → lint, `opx-build-*` → build). Unknown names get none.
 */
export function tasksFor(name: string): TaskKind[] {
	const entry: PluginCatalogEntry | undefined = PLUGIN_CATALOG.find((e) => e.shortName === name);
	if (!entry) return [];
	const tasks = new Set<TaskKind>(entry.tasks);
	if (entry.packages.some((pkg) => pkg.includes("/opx-lint-"))) tasks.add("lint");
	if (entry.packages.some((pkg) => pkg.includes("/opx-build-"))) tasks.add("build");
	return [...tasks];
}

/**
 * The entry the loader looks up for a short name in a task: the name itself,
 * `<task>-<name>` for a catalog plugin, or the catalog's package when it isn't named that way.
 *
 * @param task - The task whose config lists the name.
 * @param name - A short name or package id from the config.
 * @returns What to pass to the plugin loader.
 */
export function loaderEntry(task: TaskKind, name: string): string {
	if (isPackageId(name)) return name;
	const entry: PluginCatalogEntry | undefined = PLUGIN_CATALOG.find((e) => e.shortName === name);
	const named = entry?.packages.find((pkg) => !pkg.includes(`/opx-${task}-`));
	return entry && entry.tasks?.includes(task) && named ? named : `${task}-${name}`;
}
