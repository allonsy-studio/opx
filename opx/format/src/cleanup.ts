import { createRequire } from "node:module";

import type { CleanupSuggestion, DetectorContext } from "@allons-y/opx";

/** The Prettier config files that opx doesn't read unless `lint.format` points at one. */
const CONFIG_FILES = [
	".prettierrc",
	...["json", "yaml", "yml", "json5", "js", "cjs", "mjs", "ts", "cts", "mts", "toml"].map(
		(ext) => `.prettierrc.${ext}`,
	),
	...["js", "cjs", "mjs", "ts", "cts", "mts"].map((ext) => `prettier.config.${ext}`),
];

/** The version of Prettier that this plugin ships. */
const shippedPrettier = (createRequire(import.meta.url)("prettier/package.json") as { version: string }).version;

/**
 * Suggest what a project can drop or move now that `format` is enabled.
 *
 * opx formats with its own Prettier config, or the file `lint.format` names, so a
 * project's own Prettier config doesn't apply to `opx lint` and says nothing about
 * why. A suggestion does not mean the thing exists; opx checks that first.
 *
 * @param ctx - The detector context.
 * @param id - The plugin's package name.
 * @returns The suggestions.
 */
export function formatCleanup(ctx: DetectorContext, id: string): CleanupSuggestion[] {
	const override = ctx.config?.lint?.format;
	const notApplied =
		typeof override === "string"
			? `opx lint uses ${override}, not this`
			: "opx lint uses its own Prettier config, not this";
	const where =
		typeof override === "string"
			? `Move any options you still want into ${override}`
			: "Point `lint.format` at it in .opx/config.json so opx and your editor agree, or extend `@allons-y/opx-format/prettier` in it";
	return [
		{ kind: "dependency", target: "prettier", reason: `bundled by ${id} at ${shippedPrettier}` },
		...CONFIG_FILES.map((target): CleanupSuggestion => ({
			kind: "file",
			target,
			reason: notApplied,
			hint: `${where}, then delete it.`,
		})),
		{
			kind: "setting",
			target: "prettier",
			reason: notApplied,
			hint: `${where}, then remove the key from package.json.`,
		},
	];
}
