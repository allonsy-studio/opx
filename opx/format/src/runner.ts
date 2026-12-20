import { execFile } from "node:child_process";
import { statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { DetectorContext } from "@allons-y/opx";
import { enabledNames, filterPathsByExtension } from "@allons-y/opx";

import { EXTENSIONS_BY_PLUGIN, FORMAT_EXTENSIONS } from "./extensions.js";

/** The package root, where the bundled `prettier.config.js` lives. */
const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Patterns excluded from every run: the folders and files the ESLint plugins ignore. */
export const BUILT_IN_IGNORES = [
	"!**/node_modules/**",
	"!**/.yarn/**",
	"!**/.pnp.*",
	"!**/.opx/**",
	"!**/bin/**",
	"!**/dist/**",
	"!**/coverage/**",
	"!**/package-lock.json",
	"!**/npm-shrinkwrap.json",
];

/** What a Prettier process returned. */
export type PrettierResult = {
	/** The exit code. */
	code: number;
	/** Standard output. */
	stdout: string;
	/** Standard error. */
	stderr: string;
};

/** The outside world {@link runFormat} touches, injectable so tests don't spawn Prettier. */
export type FormatDeps = {
	/**
	 * Run Prettier from the plugin's own dependencies.
	 *
	 * @param args - The Prettier command-line arguments.
	 * @param cwd - The directory to run in.
	 * @returns The exit code and output.
	 */
	prettier(args: string[], cwd: string): Promise<PrettierResult>;
};

/** Run the Prettier that ships with this package, so it resolves in every package-manager layout. */
const defaultDeps: FormatDeps = {
	prettier(args, cwd) {
		const bin = createRequire(import.meta.url).resolve("prettier/bin/prettier.cjs");
		return new Promise((done) => {
			execFile(
				process.execPath,
				[bin, ...args],
				{ cwd, maxBuffer: 64 * 1024 * 1024 },
				(error, stdout, stderr) => {
					const code = error ? (typeof error.code === "number" ? error.code : 1) : 0;
					done({
						code,
						stdout,
						stderr: error && typeof error.code !== "number" ? `${stderr}${error.message}` : stderr,
					});
				},
			);
		});
	},
};

/**
 * Get the extensions to format: those of the enabled lint plugins that opx knows,
 * or every one of them when none narrows it.
 *
 * @param ctx - The detector context.
 * @returns The extensions, with the leading dot.
 */
export function formatExtensions(ctx: DetectorContext): ReadonlySet<string> {
	const owned = enabledNames(ctx.config.lint).flatMap((name) => EXTENSIONS_BY_PLUGIN[name] ?? []);
	return owned.length > 0 ? new Set(owned) : FORMAT_EXTENSIONS;
}

/**
 * Get the Prettier config file: the user's, when `format` is a path, otherwise the bundled default.
 *
 * @param ctx - The detector context.
 * @returns An absolute path.
 */
export function configFile(ctx: DetectorContext): string {
	const setting = ctx.config.lint?.format;
	if (typeof setting !== "string") return join(PACKAGE_ROOT, "prettier.config.js");
	return isAbsolute(setting) ? setting : resolve(ctx.cwd, setting);
}

/** Pick the lines of Prettier's output that start with `prefix`, without it. */
function linesWith(text: string, prefix: string): string[] {
	return text
		.split("\n")
		.filter((line) => line.startsWith(prefix))
		.map((line) => line.slice(prefix.length));
}

/** Join a heading and an indented list of files. */
function listFiles(heading: string, files: string[]): string {
	return [heading, ...files.map((file) => `  ${file}`)].join("\n");
}

/** Pluralize `file`. */
function files(count: number): string {
	return `${count} file${count === 1 ? "" : "s"}`;
}

/** Whether a path argument holds a glob. */
const GLOB = /[*?{}[\]]/;

/**
 * Get a glob for the extensions to format.
 *
 * @param extensions - The extensions, with the leading dot.
 * @param base - The folder to search, or `**` for everywhere.
 * @returns A glob such as `src/**\/*.{js,ts}`.
 */
function extensionGlob(extensions: ReadonlySet<string>, base = "**"): string {
	const names = [...extensions].map((ext) => ext.slice(1));
	return `${base}/*.${names.length === 1 ? names[0] : `{${names.join(",")}}`}`;
}

/**
 * Turn the paths forwarded from the command line into what Prettier should format.
 *
 * Options and words that name nothing, such as the `0` in `--max-warnings 0`, are
 * dropped. A folder becomes a glob of the extensions opx formats, so Prettier
 * doesn't expand it to every file type it knows. The glob uses forward slashes,
 * because Prettier reads a backslash in a pattern as an escape. A file stays only when opx
 * formats its extension.
 *
 * @param args - The forwarded arguments.
 * @param cwd - The repository root.
 * @param extensions - The extensions to format, with the leading dot.
 * @returns `null` when no argument names a path, so the defaults apply; otherwise the paths, which may be none.
 */
export function formatPaths(args: string[], cwd: string, extensions: ReadonlySet<string>): string[] | null {
	let named = false;
	const paths: string[] = [];
	for (const arg of args) {
		if (arg.startsWith("-")) continue;
		let folder = false;
		let exists = false;
		try {
			folder = statSync(resolve(cwd, arg)).isDirectory();
			exists = true;
		} catch {
			// Not on disk: a glob or a path to be created, or not a path at all.
		}
		if (!exists && !GLOB.test(arg) && extname(arg) === "" && !arg.includes("/")) continue;
		named = true;
		if (folder) paths.push(extensionGlob(extensions, `${arg.replaceAll("\\", "/").replace(/\/+$/, "") || "."}/**`));
		else if (filterPathsByExtension([arg], extensions).length > 0) paths.push(arg);
	}
	return named ? paths : null;
}

/**
 * Format with Prettier.
 *
 * Checks by default, and writes when `ctx.fix` is set (unless `ctx.dryRun`).
 * Prettier reads `.gitignore` and `.prettierignore`.
 *
 * @param ctx - The detector context.
 * @param args - Paths forwarded from the command line; see {@link formatPaths} for what is kept.
 * @param deps - Runs Prettier; defaults to the bundled one.
 * @returns `1` when a file needs formatting (check) or can't be parsed, otherwise `0`.
 */
export async function runFormat(ctx: DetectorContext, args: string[], deps: FormatDeps = defaultDeps): Promise<number> {
	const extensions = formatExtensions(ctx);
	const requested = formatPaths(args, ctx.cwd, extensions);
	if (requested && requested.length === 0) return 0;

	const write = ctx.fix && !ctx.dryRun;
	const defaults = [extensionGlob(extensions)];
	const prettierArgs = [
		// Writing lists the files it changed; checking stays quiet except for the ones that differ.
		...(write ? ["--write", "--list-different"] : ["--check", "--log-level", "warn"]),
		"--config",
		configFile(ctx),
		"--ignore-path",
		join(ctx.cwd, ".gitignore"),
		"--ignore-path",
		join(ctx.cwd, ".prettierignore"),
		// Plain text, so the lines below parse the same with or without a terminal.
		"--no-color",
		"--ignore-unknown",
		"--no-error-on-unmatched-pattern",
		...(requested ?? defaults),
		...BUILT_IN_IGNORES,
	];

	const { code, stdout, stderr } = await deps.prettier(prettierArgs, ctx.cwd);
	const problems = linesWith(stderr, "[error] ");
	const out: string[] = [];

	if (write) {
		const changed = stdout.split("\n").filter(Boolean);
		if (changed.length > 0) out.push(listFiles(`Formatted ${files(changed.length)}:`, changed));
	} else {
		const unformatted = linesWith(stderr, "[warn] ").filter((line) => !line.startsWith("Code style issues"));
		if (unformatted.length > 0) {
			out.push(
				listFiles(
					`${files(unformatted.length)} need${unformatted.length === 1 ? "s" : ""} formatting:`,
					unformatted,
				),
			);
			out.push("Run `opx lint --fix` to write the changes.");
		}
	}

	if (problems.length > 0) out.push(problems.join("\n"));
	else if (code !== 0 && out.length === 0) out.push(`prettier exited with code ${code}.\n${stderr}${stdout}`.trim());

	if (out.length > 0) ctx.write(`${out.join("\n")}\n`);
	return code === 0 && problems.length === 0 ? 0 : 1;
}
