import { describe, expect, it } from "bun:test";

import {
	attainmentStatus,
	buildCohortLines,
	type CohortEntryInput,
	type CohortPloEntryInput,
	cohortCqiTriggered,
	cohortMeanPct,
	resolveRunCloPloMapping,
	resolveRunCloTargets,
	SCORE_BANDS,
	scoreBandOf,
	summarizeRunAtRiskFlags,
	trendBetween,
} from "@v1/rollup/compute";

function row(cloCode: string, attainmentPct: number): CohortEntryInput {
	return {
		yearLevel: 1,
		termId: "t",
		schoolYear: "2025",
		semester: "1",
		row: {
			cloCode,
			cloDescription: `Description of ${cloCode}`,
			attainmentPct,
			status: attainmentStatus(attainmentPct),
		},
	};
}

describe("cohortMeanPct", () => {
	it("returns the rounded mean of row attainments", () => {
		expect(cohortMeanPct([row("CLO1", 80).row, row("CLO2", 90).row])).toBe(85);
		expect(cohortMeanPct([row("CLO1", 1.111).row])).toBe(1.11);
	});

	it("returns null when there are no rows", () => {
		expect(cohortMeanPct([])).toBeNull();
	});
});

describe("trendBetween", () => {
	it("derives the direction between the prior and latest term averages", () => {
		expect(trendBetween(75, 85)).toBe("UP");
		expect(trendBetween(85, 75)).toBe("DOWN");
		expect(trendBetween(80, 80)).toBe("FLAT");
	});

	it("is FLAT when either average is missing", () => {
		expect(trendBetween(null, 80)).toBe("FLAT");
		expect(trendBetween(80, null)).toBe("FLAT");
		expect(trendBetween(null, null)).toBe("FLAT");
	});
});

describe("attainmentStatus", () => {
	it("flags below the 70% floor", () => {
		expect(attainmentStatus(69.99)).toBe("NOT MET");
		expect(attainmentStatus(70)).toBe("MET");
		expect(attainmentStatus(100)).toBe("MET");
	});
});

describe("cohortCqiTriggered", () => {
	it("triggers CQI when any row misses the floor", () => {
		expect(cohortCqiTriggered([row("CLO1", 60).row, row("CLO2", 85).row])).toBe(
			true,
		);
		expect(cohortCqiTriggered([row("CLO1", 85).row, row("CLO2", 90).row])).toBe(
			false,
		);
		expect(cohortCqiTriggered([])).toBe(false);
	});
});

describe("scoreBandOf", () => {
	it("bands a composite score on the rubric percent floors", () => {
		expect(scoreBandOf(100)).toBe("Exceptional (85% and above)");
		expect(scoreBandOf(85)).toBe("Exceptional (85% and above)");
		expect(scoreBandOf(84.99)).toBe("Proficient (70–84%)");
		expect(scoreBandOf(70)).toBe("Proficient (70–84%)");
		expect(scoreBandOf(69.99)).toBe("Basic (60–69%)");
		expect(scoreBandOf(60)).toBe("Basic (60–69%)");
		expect(scoreBandOf(59.99)).toBe("Below Basic (below 60%)");
		expect(scoreBandOf(0)).toBe("Below Basic (below 60%)");
	});

	it("exposes exactly the four bands, highest first", () => {
		expect(SCORE_BANDS).toEqual([
			"Exceptional (85% and above)",
			"Proficient (70–84%)",
			"Basic (60–69%)",
			"Below Basic (below 60%)",
		]);
	});
});

describe("buildCohortLines", () => {
	function entry(
		yearLevel: number | null,
		termId: string,
		schoolYear: string,
		semester: string,
		rows: { cloCode: string; attainmentPct: number }[],
	): CohortEntryInput[] {
		return rows.map((r) => ({
			yearLevel,
			termId,
			schoolYear,
			semester,
			row: {
				cloCode: r.cloCode,
				cloDescription: `Description of ${r.cloCode}`,
				attainmentPct: r.attainmentPct,
				status: attainmentStatus(r.attainmentPct),
			},
		}));
	}

	it("groups entries by year level and orders terms chronologically", () => {
		const lines = buildCohortLines([
			...entry(1, "t2", "SY 2025", "2nd", [
				{ cloCode: "CLO2", attainmentPct: 90 },
				{ cloCode: "CLO1", attainmentPct: 80 },
			]),
			...entry(1, "t1", "SY 2025", "1st", [
				{ cloCode: "CLO1", attainmentPct: 70 },
			]),
			...entry(2, "t1", "SY 2025", "1st", [
				{ cloCode: "CLO1", attainmentPct: 88 },
			]),
		]);

		expect(lines).toHaveLength(2);
		const yearOne = lines.find((l) => l.yearLevel === 1);
		expect(yearOne?.terms.map((t) => t.termId)).toEqual(["t1", "t2"]);
		expect(yearOne?.terms[0].rows.map((r) => r.cloCode)).toEqual(["CLO1"]);
		expect(yearOne?.terms[1].rows.map((r) => r.cloCode)).toEqual([
			"CLO1",
			"CLO2",
		]);
	});

	it("computes per-term averages and a line trend across the last two terms", () => {
		const lines = buildCohortLines([
			...entry(1, "t1", "SY 2025", "1st", [
				{ cloCode: "CLO1", attainmentPct: 70 },
				{ cloCode: "CLO2", attainmentPct: 80 },
			]),
			...entry(1, "t2", "SY 2025", "2nd", [
				{ cloCode: "CLO1", attainmentPct: 90 },
				{ cloCode: "CLO2", attainmentPct: 100 },
			]),
		]);

		const line = lines[0];
		expect(line.terms[0].averagePct).toBe(75);
		expect(line.terms[1].averagePct).toBe(95);
		expect(line.trend).toBe("UP");
	});

	it("flags CQI when the latest term has a missed CLO, trend flat when a single term", () => {
		const lines = buildCohortLines([
			...entry(1, "t1", "SY 2025", "1st", [
				{ cloCode: "CLO1", attainmentPct: 55 },
				{ cloCode: "CLO2", attainmentPct: 85 },
			]),
		]);
		expect(lines[0].trend).toBe("FLAT");
		expect(lines[0].cqiTriggered).toBe(true);
	});

	it("sorts null year levels first and collapses them like any cohort", () => {
		const lines = buildCohortLines([
			...entry(2, "t1", "SY 2025", "1st", [
				{ cloCode: "CLO1", attainmentPct: 88 },
			]),
			...entry(null, "t1", "SY 2025", "1st", [
				{ cloCode: "CLO1", attainmentPct: 90 },
			]),
		]);
		expect(lines[0].yearLevel).toBeNull();
		expect(lines[1].yearLevel).toBe(2);
	});

	describe("per-cohort PLO rows", () => {
		function ploEntry(
			yearLevel: number | null,
			termId: string,
			ploCode: string,
			attainmentPct: number,
		): CohortPloEntryInput {
			return {
				yearLevel,
				termId,
				row: {
					ploCode,
					ploDescription: `Description of ${ploCode}`,
					attainmentPct,
					achieved: attainmentStatus(attainmentPct) === "MET",
				},
			};
		}

		it("leaves terms with an empty plos list when none are passed", () => {
			const lines = buildCohortLines(
				entry(1, "t1", "SY 2025", "1st", [
					{ cloCode: "CLO1", attainmentPct: 80 },
				]),
			);
			expect(lines[0].terms[0].plos).toEqual([]);
		});

		it("attaches PLO rows to the matching year/term and sorts them numerically", () => {
			const lines = buildCohortLines(
				[
					...entry(1, "t1", "SY 2025", "1st", [
						{ cloCode: "CLO1", attainmentPct: 80 },
					]),
					...entry(2, "t1", "SY 2025", "1st", [
						{ cloCode: "CLO1", attainmentPct: 60 },
					]),
				],
				[
					ploEntry(2, "t1", "PLO2", 60),
					ploEntry(1, "t1", "PLO10", 90),
					ploEntry(1, "t1", "PLO2", 80),
				],
			);

			const yearOne = lines.find((l) => l.yearLevel === 1);
			expect(yearOne?.terms[0].plos.map((p) => p.ploCode)).toEqual([
				"PLO2",
				"PLO10",
			]);
			expect(yearOne?.terms[0].plos[0]).toMatchObject({
				attainmentPct: 80,
				achieved: true,
			});

			const yearTwo = lines.find((l) => l.yearLevel === 2);
			expect(yearTwo?.terms[0].plos).toHaveLength(1);
			expect(yearTwo?.terms[0].plos[0]).toMatchObject({
				ploCode: "PLO2",
				attainmentPct: 60,
				achieved: false,
			});
		});

		it("drops PLO rows for a cohort/term that has no CLO rows", () => {
			const lines = buildCohortLines(
				entry(1, "t1", "SY 2025", "1st", [
					{ cloCode: "CLO1", attainmentPct: 80 },
				]),
				[ploEntry(1, "other-term", "PLO1", 80), ploEntry(4, "t1", "PLO1", 80)],
			);
			expect(lines).toHaveLength(1);
			expect(lines[0].terms[0].plos).toEqual([]);
		});
	});
});

describe("summarizeRunAtRiskFlags", () => {
	it("counts distinct students separately from total at-risk flags", () => {
		const summary = summarizeRunAtRiskFlags([
			{ studentId: "s1" },
			{ studentId: "s1" },
			{ studentId: "s2" },
			{ studentId: "s3" },
			{ studentId: "s3" },
		]);
		expect(summary).toEqual({
			atRiskStudentsCount: 3,
			atRiskFlagsCount: 5,
		});
	});
});

describe("resolveRunCloPloMapping", () => {
	it("prefers run.etlSnapshotJson.effectiveCloPloMapping over canonical course maps for cross-term isolation", () => {
		const canonicalNextYear = [
			{ clo_code: "CLO1", plo_code: "PLO4", correlation_strength: 1 },
		];
		const runSnapshot = {
			effectiveCloPloMapping: [
				{
					clo_code: "CLO1",
					plo_code: "PLO1",
					correlation_strength: 0.9,
					target_pct: 75,
				},
			],
		};

		expect(resolveRunCloPloMapping(runSnapshot, canonicalNextYear)).toEqual([
			{
				clo_code: "CLO1",
				plo_code: "PLO1",
				correlation_strength: 0.9,
				target_pct: 75,
			},
		]);
	});

	it("falls back to canonical course CloToPloMap only for legacy runs without an effective snapshot", () => {
		const canonical = [
			{ clo_code: "CLO1", plo_code: "PLO2", correlation_strength: 1 },
		];
		expect(resolveRunCloPloMapping({}, canonical)).toEqual(canonical);
		expect(resolveRunCloPloMapping(null, canonical)).toEqual(canonical);
	});
});

describe("resolveRunCloTargets", () => {
	it("overlays run-level setup_clos target_pct onto canonical course targets", () => {
		const targets = resolveRunCloTargets(
			{
				effectiveCloTargets: { CLO1: 75 },
				setup_clos: [
					{
						clo_code: "CLO2",
						clo_statement: "S2",
						mapped_plos: [],
						target_pct: 80,
					},
				],
			},
			{ CLO1: 70, CLO3: 72 },
		);
		expect(targets).toEqual({
			CLO1: 75,
			CLO2: 80,
			CLO3: 72,
		});
	});
});
