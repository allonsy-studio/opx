import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { DetectorContext, Logger, OpxConfig, OpxState, PackageJson } from "@allons-y/opx";
import { createConsoleLogger, detectPackageManager, readConfig, readState } from "@allons-y/opx";

import { getCurrentBranch, scanCommittedTree } from "./scanner.js";

export type BuildContextOptions = {
	cwd: string;
	debug?: boolean;
	dryRun?: boolean;
	fix?: boolean;
	/** The git hook being run, exposed to plugins as `ctx.hook`. */
	hook?: string;
	/** Where to report; defaults to the console. */
	logger?: Logger;
};

export function readHostPackage(cwd: string): PackageJson {
	const path = join(cwd, "package.json");
	if (!existsSync(path)) return {};
	return JSON.parse(readFileSync(path, "utf8")) as PackageJson;
}

/**
 * Build the detector context for a repository.
 *
 * `fileTypes` and `branch` each cost a git call, so they are read on first use.
 * Copy the context with `Object.defineProperties` and its descriptors, not a spread, to keep them lazy.
 *
 * @param options - The repository root and run flags.
 * @returns The context passed to detectors and commands.
 */
export function buildContext(options: BuildContextOptions): DetectorContext {
	const { cwd, debug = false, dryRun = false, fix = false, hook, logger = createConsoleLogger({ debug }) } = options;
	const hostPkg = readHostPackage(cwd);
	const config: OpxConfig = readConfig(cwd);
	const state: OpxState = readState(cwd);
	let fileTypes: Set<string> | undefined;
	let branch: string | undefined;

	const ctx: DetectorContext = {
		cwd,
		get fileTypes() {
			return (fileTypes ??= scanCommittedTree(cwd).fileTypes);
		},
		hostPkg,
		pkgManager: detectPackageManager(cwd, hostPkg),
		config,
		state,
		get branch() {
			return (branch ??= getCurrentBranch(cwd));
		},
		logger,
		dryRun,
		fix,
		write: (chunk) => void process.stdout.write(chunk),
	};
	if (hook !== undefined) ctx.hook = hook;
	return ctx;
}
