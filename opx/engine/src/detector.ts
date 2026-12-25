/** A detector's package id, such as `@allons-y/opx-lint-js`. */
export type DetectorId = string;

/** The package managers opx can detect and install with. */
export type PackageManager = "npm" | "yarn" | "pnpm" | "bun";

/** Leveled logging that detectors write through instead of using `console` directly. */
export type Logger = {
	/** Report normal progress. */
	info(msg: string): void;
	/** Report something that needs attention but is not fatal. */
	warn(msg: string): void;
	/** Report a failure. */
	error(msg: string): void;
	/** Report detail that is shown only when debugging is on. */
	debug(msg: string): void;
};

/** The parts of a `package.json` that opx reads. Other fields pass through untyped. */
export type PackageJson = {
	/** The package name. */
	name?: string;
	/** The package version. */
	version?: string;
	/** Runtime dependencies, by name and version range. */
	dependencies?: Record<string, string>;
	/** Development dependencies, by name and version range. */
	devDependencies?: Record<string, string>;
	/** Peer dependencies, by name and version range. */
	peerDependencies?: Record<string, string>;
	/** Package scripts, by name. */
	scripts?: Record<string, string>;
	[k: string]: unknown;
};

/** A task whose plugins are chosen per project, so config lists them by short name. */
export type DynamicTask = "lint" | "build";

/**
 * The config keys for dynamic tasks: each maps a plugin short name to `true`,
 * `false`, a path to the plugin's config file, or that plugin's settings.
 */
export type DynamicTaskConfig<PluginName extends string = string, PluginConfig = Record<string, unknown>> = {
	[key in DynamicTask]?: {
		[key in PluginName]: PluginConfig | boolean | string;
	};
};

/** A task with no plugin choice: config turns it on with `true` or with its settings. */
export type StaticTask = "release" | "test";

/** The config keys for static tasks: `true`, `false`, or the task's settings, which also turn it on. */
export type StaticTaskConfig = {
	[key in StaticTask]?: boolean | Record<string, unknown>;
};

/**
 * The contents of `.opx/config.json`.
 *
 * @typeParam PluginName - The plugin short names allowed as keys.
 * @typeParam PluginConfig - The settings object a plugin accepts.
 */
export type OpxConfig<PluginName extends string = string, PluginConfig = Record<string, unknown>> = {
	/** URL of the JSON schema that editors use to validate the file. */
	$schema?: string;
	/** The config format version. */
	version: 1;
} & DynamicTaskConfig<PluginName, PluginConfig> &
	StaticTaskConfig;

/** A "later" answer to a plugin suggestion, remembered for one branch. */
export type OpxStateDeferral = {
	/** The branch the deferral applies to. */
	branch: string;
	/** The last day, as `YYYY-MM-DD`, that the suggestion stays hidden. */
	skipUntilDate: string;
	/** Why the suggestion was deferred. */
	reason: "later" | string;
};

/** The contents of `.opx/state.json`, a local cache that opx can rebuild. */
export type OpxState = {
	/** The state format version. */
	version: 1;
	/** The last commit the post-commit hook scanned. */
	lastScanCommit?: string;
	/** Deferred suggestions, by plugin short name. */
	deferrals: Record<string, OpxStateDeferral>;
};

/** What a detector is given: the project, its settings, and how to report. */
export type DetectorContext = {
	/** The repository root. */
	cwd: string;
	/** File extensions found in the committed tree, with the leading dot. */
	fileTypes: Set<string>;
	/** The host project's `package.json`. */
	hostPkg: PackageJson;
	/** The host project's package manager. */
	pkgManager: PackageManager;
	/** The parsed `.opx/config.json`. */
	config: OpxConfig;
	/** The parsed `.opx/state.json`. */
	state: OpxState;
	/** The current git branch. */
	branch: string;
	/** Where to send log messages. */
	logger: Logger;
	/** The git hook being run, such as `commit-msg`. Set only by `opx hook <name>`. */
	hook?: string;
	/** Whether to report what would change without changing it. */
	dryRun: boolean;
	/** Whether the tool should fix problems it can fix. */
	fix: boolean;
	/**
	 * Sink for a detector's primary (report) output — e.g. an ESLint results
	 * report. Defaults to stdout, but the CLI may swap in a buffer so concurrent
	 * detectors' output can be flushed grouped instead of interleaved. Use this
	 * instead of writing to `process.stdout` directly.
	 */
	write(chunk: string): void;
};

/** A human-readable description of what a detector does. */
export type DetectorDescription = {
	/** One sentence on what the detector covers. */
	summary: string;
	/** Tools the detector package ships, such as `eslint`. */
	bundledDeps: string[];
};

/** A command a person can run to act on a suggestion. opx prints it and never runs it. */
export type SuggestionCommand = {
	/** The program and its arguments, such as `["npx", "@eslint/migrate-config", ".eslintrc.json"]`. */
	run: string[];
	/** What the command does, when its name does not say. */
	description?: string;
};

/** Something a plugin says the project no longer needs now that the plugin is enabled. */
export type CleanupSuggestion = {
	/** What it is: a package, a file, or a `package.json` key. */
	kind: "dependency" | "file" | "setting";
	/** The package name, the file path from the repository root, or the `package.json` key. */
	target: string;
	/** Why the plugin makes it unnecessary. */
	reason: string;
	/** What to do about it when opx will not do it for you. */
	hint?: string;
	/** A command that does the tool-specific part, for files and `package.json` keys. */
	command?: SuggestionCommand;
};

/**
 * When a detector runs within its task. `"format"` detectors run first, one at a
 * time, on the same paths; `"check"` detectors run after them, in parallel.
 */
export type DetectorPhase = "format" | "check";

/** A git hook a plugin asks opx to install. */
export type HookDeclaration = {
	/** The `opx` arguments the hook runs, normally `["hook", "<hook-name>"]`, which runs the plugins that declared it. */
	args: string[];
	/**
	 * Whether a failure stops the git operation. A blocking hook runs in the
	 * foreground, receives git's arguments, and fails with the plugin's exit
	 * code. Otherwise it runs in the background and never blocks. When several
	 * plugins declare one hook, it blocks if any of them does.
	 */
	blocking?: boolean;
};

/** The contract every opx plugin implements: decide when it applies, then run. */
export type Detector = {
	/** The package id, such as `@allons-y/opx-lint-js`. */
	id: DetectorId;
	/** The short name used in config and commands, such as `js`. */
	shortName: string;
	/** The name shown to people. */
	displayName: string;
	/** The task this detector belongs to. */
	concern: "lint" | "test" | "build" | "release";
	/**
	 * When the detector runs within its task. Defaults to `"check"`.
	 *
	 * Detectors that rewrite files, such as formatters, use `"format"` so the
	 * checkers see the formatted result.
	 */
	phase?: DetectorPhase;
	/** File extensions this detector owns, with the leading dot. */
	fileTypes?: string[];
	/** Whether the detector applies to this project. */
	detect(ctx: DetectorContext): boolean | Promise<boolean>;
	/** Describe the detector for display. */
	describe(ctx: DetectorContext): DetectorDescription;
	/**
	 * Suggest what the project can drop now that this plugin is enabled.
	 *
	 * Suggestions are advice. opx prints them, and deletes only a suggested file
	 * that is empty and unchanged in git.
	 *
	 * @param ctx - The detector context.
	 * @returns The suggestions, or none.
	 */
	cleanup?(ctx: DetectorContext): CleanupSuggestion[];
	/**
	 * Git hooks to install while the plugin is enabled, by hook name, such as `commit-msg`.
	 *
	 * `opx hook <name>` calls `run` on every enabled plugin that declared that hook,
	 * with git's arguments and `ctx.hook` set. Disabling the plugin removes the
	 * line opx wrote, unless another enabled plugin declared the same hook.
	 */
	hooks?: Record<string, HookDeclaration>;
	/**
	 * Run the tool.
	 *
	 * @param ctx - The detector context.
	 * @param args - Paths and flags forwarded from the command line.
	 * @returns The exit code: `0` for success.
	 */
	run?(ctx: DetectorContext, args: string[]): Promise<number>;
};
