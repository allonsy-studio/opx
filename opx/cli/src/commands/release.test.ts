import { jest } from "@jest/globals";

import type { DetectorContext } from "@allons-y/opx";

jest.unstable_mockModule("../run-task.js", () => ({ runTaskSerially: jest.fn(async () => 7) }));

const { runTaskSerially } = await import("../run-task.js");
const { runReleaseCommand } = await import("./release.js");

const ctx = { cwd: process.cwd(), config: { version: 1 }, write: () => {} } as unknown as DetectorContext;

describe("runReleaseCommand", () => {
	it("runs the release task's plugins with the args, telling you how to enable one when there is none", async () => {
		expect(await runReleaseCommand(ctx, ["add", "--empty"])).toBe(7);

		expect(runTaskSerially).toHaveBeenCalledWith(
			ctx,
			"release",
			["add", "--empty"],
			"opx: no releaser is detected. Run `opx init` to set one up.",
		);
	});
});
