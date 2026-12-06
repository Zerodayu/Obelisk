import { describe, expect, it } from "bun:test";

import { codeOrder } from "@lib/code-order";

describe("codeOrder", () => {
	it("orders numbered codes naturally so 10 follows 9", () => {
		const codes = ["CLO10", "CLO2", "CLO1", "CLO9", "CLO11"];
		expect(codes.sort(codeOrder)).toEqual([
			"CLO1",
			"CLO2",
			"CLO9",
			"CLO10",
			"CLO11",
		]);
	});

	it("keeps PLO codes in natural order too", () => {
		expect(["PLO10", "PLO1", "PLO2"].sort(codeOrder)).toEqual([
			"PLO1",
			"PLO2",
			"PLO10",
		]);
	});
});
