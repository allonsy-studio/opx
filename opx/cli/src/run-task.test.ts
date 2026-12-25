import { jest } from "@jest/globals";

import type { Detector, DetectorContext } from "@allons-y/opx";

import builtIns from "./built-in.js";
import { runTaskSerially } from "./run-task.js";

const ctx = { cwd: process.cwd(), config: { version: 1 }, write: () => {} } as unknown as DetectorContext;
const NONE = "nothing is enabled";

function detector(over: Partial<Detector>): Detector {
	return { id: "x", shortName: "x", displayName: "X", concern: "test", ...over } as unknown as Detector;
}

describe("runTaskSerially", () => {
	let load: ReturnType<typeof jest.spyOn>;
	let log: ReturnType<typeof jest.spyOn>;

	beforeEach(() => {
		log = jest.spyOn(console, "log").mockImplementation(() => {});
		jest.spyOn(process.stderr, "write").mockImplementation(() => true);
		load = jest.spyOn(builtIns, "loadTask");
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	it("loads the plugins of the task it was given", async () => {
		load.mockResolvedValue({ detectors: [], failures: [] });

		await runTaskSerially(ctx, "release", [], NONE);

		expect(load).toHaveBeenCalledWith(ctx, "release");
	});

	it("returns 0 and prints the message when no plugin is enabled", async () => {
		load.mockResolvedValue({ detectors: [], failures: [] });

		expect(await runTaskSerially(ctx, "test", [], NONE)).toBe(0);
		expect(log).toHaveBeenCalledWith(NONE);
	});

	it("exits 1, without the 'none enabled' message, when an enabled plugin can't be loaded", async () => {
		load.mockResolvedValue({ detectors: [], failures: ["broken"] });

		expect(await runTaskSerially(ctx, "test", [], NONE)).toBe(1);
		expect(log).not.toHaveBeenCalled();
	});

	it("exits 1 when one plugin loads, another doesn't, and the loaded one passes", async () => {
		load.mockResolvedValue({ detectors: [detector({ run: async () => 0 })], failures: ["broken"] });

		expect(await runTaskSerially(ctx, "test", [], NONE)).toBe(1);
	});

	it("forwards the args verbatim to each plugin, empty included", async () => {
		const seen: string[][] = [];
		load.mockResolvedValue({
			detectors: [
				detector({
					run: async (_c, args) => {
						seen.push(args);
						return 0;
					},
				}),
			],
			failures: [],
		});

		await runTaskSerially(ctx, "test", ["--coverage", "src"], NONE);
		await runTaskSerially(ctx, "test", [], NONE);

		expect(seen).toEqual([["--coverage", "src"], []]);
	});

	it("treats a plugin without a run function as passing", async () => {
		load.mockResolvedValue({ detectors: [detector({ run: undefined })], failures: [] });

		expect(await runTaskSerially(ctx, "test", [], NONE)).toBe(0);
	});

	it("returns the first non-zero exit code, and still runs the rest", async () => {
		const ran: string[] = [];
		const make = (name: string, code: number) =>
			detector({
				shortName: name,
				run: async () => {
					ran.push(name);
					return code;
				},
			});
		load.mockResolvedValue({ detectors: [make("ok", 0), make("bad", 2), make("worse", 3)], failures: [] });

		expect(await runTaskSerially(ctx, "test", [], NONE)).toBe(2);
		expect(ran).toEqual(["ok", "bad", "worse"]);
	});

	it("runs plugins one at a time, so they never race for the terminal", async () => {
		const events: string[] = [];
		const make = (name: string) =>
			detector({
				shortName: name,
				run: async () => {
					events.push(`${name}:start`);
					await new Promise((resolve) => setTimeout(resolve, 0));
					events.push(`${name}:end`);
					return 0;
				},
			});
		load.mockResolvedValue({ detectors: [make("a"), make("b")], failures: [] });

		await runTaskSerially(ctx, "test", [], NONE);

		expect(events).toEqual(["a:start", "a:end", "b:start", "b:end"]);
	});
});
