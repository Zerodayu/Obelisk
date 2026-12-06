// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { mergeUnassessedPlos } from "@/lib/forms/merge-unassessed-plos";

test("merges unassessed PLOs in natural numerical order", () => {
	const merged = mergeUnassessedPlos(
		[
			{
				ploCode: "PLO10",
				ploDescription: "Assessed 10",
				targetAttainmentPct: 70,
				attainedPct: 82,
				achieved: true,
				completenessPct: 100,
				rule3Met: true,
				studentsBelowTargetCount: 1,
				mappedClos: [{ cloCode: "CLO2", meanAttainmentPct: 82 }],
			},
			{
				ploCode: "PLO1",
				ploDescription: "Assessed 1",
				targetAttainmentPct: 70,
				attainedPct: 78,
				achieved: true,
				completenessPct: 100,
				rule3Met: true,
				studentsBelowTargetCount: 2,
				mappedClos: [{ cloCode: "CLO1", meanAttainmentPct: 78 }],
			},
		],
		[
			{
				id: "1",
				programId: "p1",
				code: "PLO1",
				description: "Assessed 1",
				targetAttainmentPct: 70,
			},
			{
				id: "6",
				programId: "p1",
				code: "PLO6",
				description: "Unassessed 6",
				targetAttainmentPct: 70,
			},
			{
				id: "10",
				programId: "p1",
				code: "PLO10",
				description: "Assessed 10",
				targetAttainmentPct: 70,
			},
			{
				id: "11",
				programId: "p1",
				code: "PLO11",
				description: "Unassessed 11",
				targetAttainmentPct: 75,
			},
		],
	);

	expect(merged.map((r) => r.ploCode)).toEqual([
		"PLO1",
		"PLO6",
		"PLO10",
		"PLO11",
	]);
	expect(merged[1]).toMatchObject({
		ploCode: "PLO6",
		attainedPct: null,
		achieved: false,
		mappedClos: [],
	});
	expect(merged[3]?.targetAttainmentPct).toBe(75);
});
