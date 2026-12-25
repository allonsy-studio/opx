import { jest } from "@jest/globals";

import { Command } from "commander";

import type { DetectorContext } from "@allons-y/opx";

jest.unstable_mockModule("../run-task.js", () => ({ runTaskSerially: jest.fn(async () => 7) }));

const { runTaskSerially } = await import("../run-task.js");
const { default: register, runTestCommand } = await import("./test.js");

const ctx = { cwd: process.cwd(), config: { version: 1 }, write: () => {} } as unknown as DetectorContext;

describe("runTestCommand", () => {
	it("runs the test task's plugins with the args, telling you how to enable one when there is none", async () => {
		expect(await runTestCommand(ctx, ["--coverage", "src"])).toBe(7);

		expect(runTaskSerially).toHaveBeenCalledWith(
			ctx,
			"test",
			["--coverage", "src"],
			"opx: no test plugin is detected. Run `opx enable test` to set one up.",
		);
	});
});

describe("opx test --help", () => {
	it("lists --coverage, which the plugin reads, and says the rest goes to node --test", () => {
		const program = new Command();
		register(program);
		const test = program.commands.find((command) => command.name() === "test")!;
		let out = "";
		test.configureOutput({
			writeOut: (text) => {
				out += text;
			},
			writeErr: () => {},
		});

		test.outputHelp();

		expect(out).toContain("--coverage");
		expect(out).toContain("node --test");
	});
});
