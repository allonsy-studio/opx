import type { Command } from "commander";

import type { DetectorContext } from "@allons-y/opx";

import { CLI_NAME, toAction } from "../plugin-kit.js";
import { runTaskSerially } from "../run-task.js";

/**
 * Run the release flow via every enabled releaser in the host's opx setup.
 *
 * Forwards the subcommand + args to each releaser, one at a time: the flow is
 * interactive. Returns `0` when no releaser is configured.
 *
 * @param ctx - The detector context for the host repo.
 * @param args - Subcommand + arguments forwarded to each releaser (e.g. `add`).
 * @returns The first non-zero detector exit code, `1` if an enabled plugin couldn't be loaded, or `0` if all pass.
 */
export function runReleaseCommand(ctx: DetectorContext, args: string[]): Promise<number> {
	return runTaskSerially(
		ctx,
		"release",
		args,
		`${CLI_NAME}: no releaser is detected. Run \`${CLI_NAME} init\` to set one up.`,
	);
}

export default function register(program: Command): void {
	program
		.command("release")
		.description(`Run the release flow via the enabled releaser in the ${CLI_NAME} setup`)
		.argument("[args...]", "subcommand + arguments forwarded to the releaser (e.g. add, version, publish, status)")
		.allowUnknownOption(true)
		.allowExcessArguments(true)
		.action(toAction(runReleaseCommand));
}
