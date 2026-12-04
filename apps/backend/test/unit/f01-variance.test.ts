import { describe, expect, it } from "bun:test";

import { compareF01, type BaselineClo } from "@v1/ingest/f01-variance";

const baseline: BaselineClo[] = [
	{
		code: "CLO1",
		description: "Explain core computing concepts.",
		bloomsLevel: "Understand",
		targetAttainmentPct: 70,
		mappedPlos: ["PLO1"],
	},
];

describe("compareF01", () => {
	it("flags no variance for an exact round trip", () => {
		const result = compareF01(
			[
				{
					clo_code: "CLO1",
					clo_statement: "Explain core computing concepts.",
					blooms_level: "Understand",
					mapped_plos: ["PLO1"],
					target_pct: 70,
				},
			],
			[{ clo_code: "CLO1", plo_code: "PLO1", correlation_strength: 1 }],
			baseline,
			["PLO1", "PLO2"],
		);
		expect(result.invalidPloCodes).toEqual([]);
		expect(result.f01Variances).toEqual([]);
	});

	it("rejects PLO codes not registered under the program", () => {
		const result = compareF01(
			[{ clo_code: "CLO1", clo_statement: "x", mapped_plos: ["PLO99"] }],
			[{ clo_code: "CLO1", plo_code: "PLO99", correlation_strength: 1 }],
			baseline,
			["PLO1", "PLO2", "PLO3", "PLO4", "PLO5"],
		);
		expect(result.invalidPloCodes).toEqual(["PLO99"]);
	});

	it("flags valid-but-different mapping as a soft variance (PLO4 vs PLO1)", () => {
		const result = compareF01(
			[
				{
					clo_code: "CLO1",
					clo_statement: "Explain core computing concepts.",
					mapped_plos: ["PLO4"],
				},
			],
			[{ clo_code: "CLO1", plo_code: "PLO4", correlation_strength: 1 }],
			baseline,
			["PLO1", "PLO4"],
		);
		expect(result.invalidPloCodes).toEqual([]);
		expect(result.f01Variances.some((v) => v.kind === "mapping_added")).toBe(
			true,
		);
		expect(result.f01Variances.some((v) => v.kind === "mapping_removed")).toBe(
			true,
		);
	});
});
