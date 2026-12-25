import { coverageSettings } from "./settings.js";

describe("coverageSettings", () => {
	it("reads each metric's threshold from test.coverage", () => {
		expect(coverageSettings({ coverage: { lines: 98, branches: 94, functions: 90, statements: 97.5 } })).toEqual({
			thresholds: { lines: 98, branches: 94, functions: 90, statements: 97.5 },
			invalid: [],
		});
	});

	it.each([true, false, undefined, null, "./test.json", [], {}])(
		"sets no thresholds, and flags nothing, for %j",
		(setting) => {
			expect(coverageSettings(setting)).toEqual({ thresholds: {}, invalid: [] });
		},
	);

	it.each([98, false, "lines", null, [98]])("flags test.coverage as %j, which isn't an object", (coverage) => {
		expect(coverageSettings({ coverage })).toEqual({
			thresholds: {},
			invalid: [{ key: "test.coverage", expected: expect.stringContaining("an object") }],
		});
	});

	it("ignores and flags values that aren't a percentage, and unknown metrics", () => {
		expect(
			coverageSettings({ coverage: { lines: 101, branches: "94", functions: -1, files: 80, statements: 0 } }),
		).toEqual({
			thresholds: { statements: 0 },
			invalid: [
				{ key: "test.coverage.lines", expected: "a number from 0 to 100" },
				{ key: "test.coverage.branches", expected: "a number from 0 to 100" },
				{ key: "test.coverage.functions", expected: "a number from 0 to 100" },
				{ key: "test.coverage.files", expected: "one of lines, statements, functions, branches" },
			],
		});
	});
});
