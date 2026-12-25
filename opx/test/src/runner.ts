import { join } from "node:path";

import { uiFor, type DetectorContext } from "@allons-y/opx";

import { exec, readTotals, resolveC8, type CoverageTotals } from "./c8.js";
import { METRICS, coverageSettings, type Metric, type Thresholds } from "./settings.js";

/** The outside world the runner touches; tests pass their own. */
export type TestDeps = {
	/** Run a program and stream its output; resolves to its exit code. */
	exec: typeof exec;
	/** Read c8's totals from its summary file. */
	readTotals: typeof readTotals;
	/** Find c8's executable. */
	resolveC8: typeof resolveC8;
};

const defaultDeps: TestDeps = { exec, readTotals, resolveC8 };

/** Where c8 writes its report, relative to the repository root. */
export const REPORT_DIR = "coverage";

/** The flag that turns coverage on. Everything else goes to `node --test`. */
export const COVERAGE_FLAG = "--coverage";

/** How the totals miss the thresholds. */
export type Shortfalls = {
	/** Metrics below their threshold, as `lines 97.1% < 98%`. */
	below: string[];
	/** Metrics with a threshold that c8 had nothing to measure for. */
	unmeasured: Metric[];
};

/**
 * Compare the totals with the thresholds. A metric with a threshold but no
 * measurement misses it: nothing was measured, so nothing can be said to pass.
 */
export function shortfalls(totals: CoverageTotals, thresholds: Thresholds): Shortfalls {
	const result: Shortfalls = { below: [], unmeasured: [] };
	for (const metric of METRICS) {
		const min = thresholds[metric];
		const covered = totals[metric];
		if (min === undefined) continue;
		if (covered === undefined) result.unmeasured.push(metric);
		else if (covered < min) result.below.push(`${metric} ${covered}% < ${min}%`);
	}
	return result;
}

/**
 * Run the project's tests with `node --test`, and with `--coverage`, under c8.
 *
 * Arguments other than `--coverage` go to `node --test`. With coverage on, the
 * `test.coverage` thresholds in `.opx/config.json` decide whether the run passes.
 *
 * @param ctx - The detector context.
 * @param args - Paths and flags from the command line.
 * @param deps - The outside world, for tests.
 * @returns `0` when tests pass and coverage meets its thresholds; the test run's exit code when tests fail; `1` otherwise.
 */
export async function runTest(ctx: DetectorContext, args: string[], deps: TestDeps = defaultDeps): Promise<number> {
	const ui = uiFor(ctx);
	const coverage = args.includes(COVERAGE_FLAG);
	const forwarded = args.filter((arg) => arg !== COVERAGE_FLAG);
	// Node falls back to TAP when output isn't a terminal, which is what opx pipes; the spec reporter reads better.
	const reporter = forwarded.some((arg) => arg.startsWith("--test-reporter")) ? [] : ["--test-reporter=spec"];
	const nodeArgs = ["--test", ...reporter, ...forwarded];
	const { thresholds, invalid } = coverageSettings(ctx.config.test);
	const reportDir = join(ctx.cwd, REPORT_DIR);

	ui.heading(coverage ? "opx test · coverage" : "opx test");
	if (coverage && invalid.length > 0) {
		// A threshold that is silently off lets coverage slip, so a bad setting stops the run.
		for (const { key, expected } of invalid) ui.fail(`Invalid ${key}`, `expected ${expected}`);
		ui.hint("Fix it in .opx/config.json, or run `opx test` without --coverage.");
		return 1;
	}
	for (const { key, expected } of invalid) ui.warn(`Ignored ${key}`, `expected ${expected}`);

	const command = process.execPath;
	let commandArgs = nodeArgs;
	try {
		if (coverage) {
			commandArgs = [
				deps.resolveC8(ctx.cwd),
				"--reporter=json-summary",
				"--reports-dir",
				reportDir,
				process.execPath,
				...nodeArgs,
			];
		}
		ui.step("Running tests", `node ${nodeArgs.join(" ")}`);
		const code = await deps.exec(command, commandArgs, ctx.cwd, ctx.write);
		ui.gap();
		if (code !== 0) {
			ui.fail("Tests failed", `exit code ${code}`);
			ui.hint("Fix the failing tests above, then run `opx test` again.");
			return code;
		}
		ui.ok("Tests passed");
	} catch (err) {
		ui.fail("Could not run the tests", (err as Error).message);
		return 1;
	}
	if (!coverage) return 0;

	const totals = deps.readTotals(join(reportDir, "coverage-summary.json"));
	if (!totals) {
		ui.fail("No coverage report", `expected ${join(REPORT_DIR, "coverage-summary.json")}`);
		ui.hint("Check that c8 can run in this project, and that `.c8rc.json` doesn't change `reportsDir`.");
		return 1;
	}

	const { below, unmeasured } = shortfalls(totals, thresholds);
	ui.table(
		["Coverage", "Covered", "Required"],
		METRICS.map((metric) => [
			metric,
			totals[metric] === undefined ? "not measured" : `${totals[metric]}%`,
			thresholds[metric] === undefined ? "–" : `${thresholds[metric]}%`,
		]),
	);
	ui.gap();
	if (unmeasured.length > 0) {
		ui.fail("Nothing was measured", unmeasured.join(", "));
		ui.hint(
			"c8 saw no source files. Check `include` and `exclude` in .c8rc.json, and that the tests load your code in this process.",
		);
	}
	if (below.length > 0) {
		ui.fail("Coverage is below the threshold", below.join(", "));
		ui.hint("Add tests, or lower the numbers under `test.coverage` in .opx/config.json.");
	}
	if (unmeasured.length > 0 || below.length > 0) return 1;
	if (Object.keys(thresholds).length === 0) {
		ui.ok("Coverage reported");
		ui.hint(
			'To fail below a minimum, set `"test": { "coverage": { "lines": 98, "branches": 94 } }` in .opx/config.json.',
		);
	} else {
		ui.ok("Coverage meets the thresholds");
	}
	return 0;
}
