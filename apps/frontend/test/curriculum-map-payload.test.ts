// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, test } from "bun:test";

import { normalizeCurriculumMapSaveBody } from "../lib/forms/curriculum-map-payload";

describe("normalizeCurriculumMapSaveBody", () => {
	test("strips empty union strings and normalizes case across F01 directory and matrix cells", () => {
		const body = normalizeCurriculumMapSaveBody({
			header: { programTitle: "BSIT" },
			directoryRows: [
				{
					code: "PLO1",
					statement: "Apply computing knowledge",
					evidenceSources: ["Exam", " Capstone ", ""],
					dStageCourse: "  ",
					validationStatus: "",
				},
				{
					code: "PLO2",
					statement: "Analyze complex problems",
					evidenceSources: "Rubric, OJT",
					dStageCourse: "IT 401",
					validationStatus: "Pending Review",
				},
			],
			courseRows: [
				{
					yearLevel: 1,
					courseCode: "IT 101",
					courseTitle: "Intro to Computing",
					cells: [
						{ ploCode: "PLO1", stage: "", cloCodes: ["CLO1"] },
						{ ploCode: "PLO2", stage: "D", cloCodes: "CLO2, CLO3" },
						{ ploCode: "  ", stage: null, cloCodes: "" },
					],
				},
			],
		});

		expect(body.plos).toEqual([
			{
				ploCode: "PLO1",
				statement: "Apply computing knowledge",
				evidenceSources: ["exam", "capstone"],
				dStageCourse: undefined,
				validationStatus: undefined,
			},
			{
				ploCode: "PLO2",
				statement: "Analyze complex problems",
				evidenceSources: ["rubric", "ojt"],
				dStageCourse: "IT 401",
				validationStatus: "pending_review",
			},
		]);

		expect(body.courses[0]?.cells).toEqual([
			{ ploCode: "PLO1", stage: undefined, cloCodes: "CLO1" },
			{ ploCode: "PLO2", stage: "d", cloCodes: "CLO2, CLO3" },
		]);
	});
});
