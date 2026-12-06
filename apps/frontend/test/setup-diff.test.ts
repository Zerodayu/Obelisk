// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { buildSetupDiff } from "../lib/ingest/setup-diff";

const baseline = [
	{
		cloCode: "CLO1",
		statement: "Identify the parts of a computer",
		bloomsLevel: "Remember",
		targetPct: 70,
		mappedPlos: ["PLO1"],
	},
	{
		cloCode: "CLO2",
		statement: "Explain how memory works",
		bloomsLevel: null,
		targetPct: null,
		mappedPlos: ["PLO2"],
	},
];

test("diffs changed fields, additions and removals by CLO code", () => {
	const diff = buildSetupDiff(baseline, [
		{
			clo_code: "CLO1",
			clo_statement: "Identify the parts of a computer",
			blooms_level: "Apply",
			target_pct: 75,
			mapped_plos: ["PLO1", "PLO3"],
		},
		{
			clo_code: "CLO3",
			clo_statement: "Build a simple program",
			blooms_level: "Create",
			target_pct: 80,
			mapped_plos: ["PLO1"],
		},
	]);

	// CLO2 is gone; CLO1 changed; CLO3 is new.
	expect(diff.hunks.map((h) => h.cloCode)).toEqual(["CLO1", "CLO2", "CLO3"]);

	const clo1 = diff.hunks.find((h) => h.cloCode === "CLO1");
	expect(clo1?.lines).toEqual([
		{ type: "del", text: "Bloom's level: Remember" },
		{ type: "add", text: "Bloom's level: Apply" },
		{ type: "del", text: "Target: 70%" },
		{ type: "add", text: "Target: 75%" },
		{ type: "add", text: "PLO: PLO3" },
	]);

	const clo2 = diff.hunks.find((h) => h.cloCode === "CLO2");
	expect(clo2?.lines).toContainEqual({
		type: "del",
		text: "Target: 70%",
	});
});

test("treats a null target as the 70% default and counts unchanged CLOs", () => {
	const diff = buildSetupDiff(baseline, [
		{
			clo_code: "CLO1",
			clo_statement: "Identify the parts of a computer",
			blooms_level: "Remember",
			target_pct: 70,
			mapped_plos: ["PLO1"],
		},
		{
			clo_code: "CLO2",
			clo_statement: "Explain how memory works",
			blooms_level: null,
			target_pct: 70,
			mapped_plos: ["PLO2"],
		},
	]);

	expect(diff.hunks).toHaveLength(0);
	expect(diff.unchanged).toBe(2);
});
