// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { layoutForCode } from "../lib/forms/layouts";
import { applyManualData } from "../lib/forms/manual-data";

// NOTE: ploCode on cloPloMapping is read-only, server-derived; saved __manual must not shadow it.
test("applyManualData strips saved ploCode from cloPloMapping", () => {
	const payload = {
		part1: {
			cloPloMapping: [{ cloCode: "CLO1", ploCode: "PLO1", bloomsLevel: null }],
		},
	};
	const formData = {
		__manual: {
			part1: {
				cloPloMapping: [
					{ cloCode: "CLO1", ploCode: "CLO1", bloomsLevel: "Apply" },
				],
			},
		},
	};
	const merged = applyManualData(payload, formData);
	expect(merged).toEqual({
		part1: {
			cloPloMapping: [
				{ cloCode: "CLO1", ploCode: "PLO1", bloomsLevel: "Apply" },
			],
		},
	});
});

// NOTE: source seeding over-seeds fixed tables (program CLO list > course CLOs);
// surplus manual rows have no cloCode and must not merge into the payload.
test("applyManualData truncates phantom rows on fixed tables", () => {
	const layout = layoutForCode("course_assessment_report");
	const payload = {
		part1: {
			cloPloMapping: [
				{
					cloCode: "CLO1",
					cloDescription: "One",
					ploCode: "PLO1",
					bloomsLevel: null,
					ipdStage: "I",
					assessmentTypes: null,
					weightInGradePct: null,
				},
				{
					cloCode: "CLO2",
					cloDescription: "Two",
					ploCode: null,
					bloomsLevel: null,
					ipdStage: null,
					assessmentTypes: null,
					weightInGradePct: null,
				},
			],
		},
	};
	const formData = {
		__manual: {
			part1: {
				cloPloMapping: [
					{ bloomsLevel: "Apply" },
					{ bloomsLevel: "Analyze" },
					{ bloomsLevel: "Evaluate" },
					{ bloomsLevel: "Create" },
				],
			},
		},
	};
	const merged = applyManualData(payload, formData, layout);
	const rows = merged.part1.cloPloMapping;
	expect(rows).toHaveLength(2);
	expect(rows.map((row) => row.cloCode)).toEqual(["CLO1", "CLO2"]);
	expect(rows.map((row) => row.bloomsLevel)).toEqual(["Apply", "Analyze"]);
});

// NOTE: addable tables keep user-added rows beyond the generated base.
test("applyManualData preserves extra rows on addable tables", () => {
	const layout = layoutForCode("course_assessment_report");
	const payload = {
		part5: [
			{
				cloCode: "CLO1",
				cloDescription: "One",
				attainmentPct: 65,
				rootCauseCategory: "1-Curriculum Design",
				intervention: "x",
				owner: "y",
				timelineAndKpi: "z",
			},
		],
	};
	const formData = {
		__manual: {
			part5: [
				{
					cloCode: "CLO1",
					rootCauseCategory: "1-Curriculum Design",
					intervention: "x2",
					owner: "y",
					timelineAndKpi: "z",
				},
				{
					cloCode: "CLO9",
					rootCauseCategory: "2-Instruction & Pedagogy",
					intervention: "a",
					owner: "b",
					timelineAndKpi: "c",
				},
			],
		},
	};
	const merged = applyManualData(payload, formData, layout);
	expect(merged.part5).toHaveLength(2);
	expect(merged.part5[1].cloCode).toBe("CLO9");
	expect(merged.part5[0].intervention).toBe("x2");
});

// NOTE: saved read-only `cloCode`/`ploCode` can't swap CLO↔PLO; server re-derives both.
test("applyManualData strips swapped cloCode/ploCode from saved rows", () => {
	const payload = { rows: [{ cloCode: "CLO1", ploCode: "PLO1" }] };
	const formData = {
		__manual: { rows: [{ cloCode: "PLO1", ploCode: "PLO1" }] },
	};
	expect(applyManualData(payload, formData)).toEqual(payload);
});
