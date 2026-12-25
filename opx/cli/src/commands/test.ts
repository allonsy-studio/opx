import type { Command } from "commander";

import type { DetectorContext } from "@allons-y/opx";

import { CLI_NAME, toAction } from "../plugin-kit.js";
import { runTaskSerially } from "../run-task.js";

/**
 * Run the tests via every enabled test plugin in the host's opx setup.
 *
 * Forwards the args to each plugin, one at a time so their output doesn't
 * interleave. Returns `0` when no test plugin is configured.
 *
 * @param ctx - The detector context for the host repo.
 * @param args - Paths and flags forwarded to each test plugin (e.g. `--coverage`).
 * @returns The first non-zero detector exit code, `1` if an enabled plugin couldn't be loaded, or `0` if all pass.
 */
export function runTestCommand(ctx: DetectorContext, args: string[]): Promise<number> {
	return runTaskSerially(
		ctx,
		"test",
		args,
		`${CLI_NAME}: no test plugin is detected. Run \`${CLI_NAME} enable test\` to set one up.`,
	);
}

export default function register(program: Command): void {
	program
		.command("test")
		.description(`Run the tests via the enabled test plugin in the ${CLI_NAME} setup`)
		.argument("[args...]", "paths and flags forwarded to the test plugin (e.g. --coverage)")
		.allowUnknownOption(true)
		.allowExcessArguments(true)
		.addHelpText(
			"after",
			"\nFlags:\n  --coverage  run the tests under c8 and check the test.coverage thresholds\n  any other flag goes to `node --test`, such as --test-name-pattern or --test-timeout\n",
		)
		.action(toAction(runTestCommand));
}
