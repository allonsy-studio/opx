import type { DetectorContext } from "@allons-y/opx";

import { formatCleanup } from "./cleanup.js";

/** A context with the lint settings the cleanup reads. */
function ctx(format?: string | boolean): DetectorContext {
	return {
		cwd: "/repo",
		config: { version: 1, lint: format === undefined ? {} : { format } },
	} as unknown as DetectorContext;
}

describe("formatCleanup", () => {
	it("names the Prettier it ships, so a project can drop its own", () => {
		const [dependency] = formatCleanup(ctx(true), "@allons-y/opx-format");
		expect(dependency).toMatchObject({ kind: "dependency", target: "prettier" });
		expect(dependency!.reason).toMatch(/^bundled by @allons-y\/opx-format at \d+\.\d+\.\d+$/);
	});

	it("says a project's own Prettier config isn't used, and how to use it", () => {
		const suggestions = formatCleanup(ctx(true), "@allons-y/opx-format");
		const files = suggestions.filter((s) => s.kind === "file").map((s) => s.target);
		expect(files).toEqual(
			expect.arrayContaining([".prettierrc", ".prettierrc.json", "prettier.config.js", "prettier.config.mjs"]),
		);
		expect(suggestions.find((s) => s.kind === "setting")).toMatchObject({ target: "prettier" });
		for (const s of suggestions.filter((s) => s.kind !== "dependency")) {
			expect(s.reason).toBe("opx lint uses its own Prettier config, not this");
			expect(s.hint).toContain("lint.format");
		}
	});

	it("points at the file lint.format names when there is one", () => {
		const [, file] = formatCleanup(ctx("configs/prettier.config.js"), "@allons-y/opx-format");
		expect(file!.reason).toBe("opx lint uses configs/prettier.config.js, not this");
		expect(file!.hint).toContain("Move any options you still want into configs/prettier.config.js");
	});
});
