import type { DetectorContext } from "@allons-y/opx";

import builtIns, { reportLoadFailures, type RunnableTask } from "./built-in.js";

/**
 * Run a task's enabled plugins one at a time, forwarding the arguments to each.
 *
 * One at a time because these plugins can prompt or stream to the terminal,
 * so they must not race for stdin and stdout.
 *
 * @param ctx - The detector context for the host repo.
 * @param task - The task whose plugins run.
 * @param args - Forwarded to each plugin's runner as given.
 * @param none - What to print when no plugin is enabled for the task.
 * @returns The first non-zero plugin exit code, `1` if an enabled plugin couldn't be loaded, or `0` if all pass, or none is enabled.
 */
export async function runTaskSerially(
	ctx: DetectorContext,
	task: RunnableTask,
	args: string[],
	none: string,
): Promise<number> {
	const { detectors, failures } = await builtIns.loadTask(ctx, task);
	reportLoadFailures(failures);

	if (detectors.length === 0) {
		if (failures.length === 0) console.log(none);
		return failures.length > 0 ? 1 : 0;
	}

	let exitCode = 0;
	for (const detector of detectors) {
		const code = typeof detector.run === "function" ? await detector.run(ctx, args) : 0;
		if (code !== 0 && exitCode === 0) exitCode = code;
	}
	return exitCode !== 0 ? exitCode : failures.length > 0 ? 1 : 0;
}
