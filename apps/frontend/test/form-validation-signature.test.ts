// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import { apiErrorMessage } from "@/lib/api-client";
import {
	readSignatureName,
	resolveDigitalSignature,
} from "@/lib/forms/digital-signature";
import { FORM_LAYOUTS } from "@/lib/forms/layouts";
import { genericEditableLayout } from "@/lib/forms/layouts/generic";
import {
	parseBackendValidationError,
	validateFormLayout,
} from "@/lib/forms/validation";

describe("form validation helpers", () => {
	it("flags count > total N and missing recommendation on submit for F38", () => {
		const layout = genericEditableLayout(FORM_LAYOUTS.college_pac_peo_summary);
		const invalidData = {
			section3: {
				peoConsolidation: [
					{
						peoCode: "PEO1",
						statement: "Graduates excel in computing practice",
						program: "BSIT",
						relevanceRating45Count: 12,
						relevanceRatedCount: 10,
						recommendation: "",
					},
				],
			},
		};

		const result = validateFormLayout(layout, invalidData, "submit");
		expect(
			result.errors["section3.peoConsolidation.0.relevanceRating45Count"],
		).toBe("4–5 Count cannot exceed total Ratings (N)");
		expect(result.errors["section3.peoConsolidation.0.recommendation"]).toBe(
			"Required: Select recommendation",
		);
		expect(result.summary.length).toBeGreaterThanOrEqual(2);
	});

	it("flags blank required scalar fields on submit, not on draft save", () => {
		const layout = {
			title: "T",
			sections: [
				{
					title: "S",
					fields: [
						{
							key: "part1.term",
							label: "Term",
							required: true,
							options: ["Prelim", "Midterm", "Finals"],
						},
					],
				},
			],
		};
		const data = { part1: { term: "" } };

		const submit = validateFormLayout(layout, data, "submit");
		expect(submit.errors["part1.term"]).toBe("This field is required");

		const save = validateFormLayout(layout, data, "save");
		expect(save.errors["part1.term"]).toBeUndefined();
	});

	it("validates array option columns per token", () => {
		const layout = {
			title: "T",
			sections: [
				{
					title: "S",
					tables: [
						{
							path: "part1.cloPloMapping",
							editable: true,
							columns: [
								{
									key: "assessmentTypes",
									label: "Assessment Type(s)",
									options: ["Exam", "Rubric", "Perf.Task", "Portfolio"],
								},
							],
						},
					],
				},
			],
		};

		const valid = validateFormLayout(
			layout,
			{
				part1: {
					cloPloMapping: [{ assessmentTypes: ["Exam", "Rubric"] }],
				},
			},
			"save",
		);
		expect(
			valid.errors["part1.cloPloMapping.0.assessmentTypes"],
		).toBeUndefined();

		const invalid = validateFormLayout(
			layout,
			{
				part1: {
					cloPloMapping: [{ assessmentTypes: ["Exam", "Bogus"] }],
				},
			},
			"save",
		);
		expect(
			invalid.errors["part1.cloPloMapping.0.assessmentTypes"],
		).toBeDefined();
	});

	it("flags blank required columns on rows active only via read-only values", () => {
		const layout = {
			title: "T",
			sections: [
				{
					title: "S",
					tables: [
						{
							path: "part4.rows",
							editable: true,
							columns: [
								{
									key: "studentName",
									label: "Student Name",
									readOnly: true,
								},
								{
									key: "intervention",
									label: "Intervention",
									required: true,
									multiline: true,
								},
							],
						},
					],
				},
			],
		};
		const result = validateFormLayout(
			layout,
			{ part4: { rows: [{ studentName: "Ana", intervention: "" }] } },
			"submit",
		);
		expect(result.errors["part4.rows.0.intervention"]).toBe(
			"This field is required",
		);
	});

	it("marks the CAR term and Part 5 entry fields required", () => {
		const car = FORM_LAYOUTS.course_assessment_report;
		const fields = car.sections.flatMap((section) => [
			...(section.fields ?? []),
			...(section.blocks ?? []).flatMap((block) =>
				block.type === "fields" ? block.fields : [],
			),
		]);
		const term = fields.find((field) => field.key === "part1.term");
		expect(term?.required).toBe(true);
		expect(term?.options).toContain("Prelim");

		const tables = car.sections.flatMap((section) => [
			...(section.tables ?? []),
			...(section.blocks ?? []).flatMap((block) =>
				block.type === "table" ? [block.table] : [],
			),
		]);
		// NOTE: without a numeric format this renders as text and fails the
		// backend's nullable-number union with a misleading options message.
		const part6 = tables.find(
			(table) => table.path === "part6.studentExitCrossReferences",
		);
		expect(
			part6?.columns.find((column) => column.key === "studentAvgPerceived")
				?.format,
		).toBe("percent");

		const part5 = tables.find((table) => table.path === "part5");
		for (const key of [
			"cloCode",
			"rootCauseCategory",
			"intervention",
			"owner",
			"timelineAndKpi",
		]) {
			expect(
				part5?.columns.find((column) => column.key === key)?.required,
			).toBe(true);
		}
	});

	it("does not flag required cells on untouched blank Part 6 rows", () => {
		const car = FORM_LAYOUTS.course_assessment_report;
		const blankRowData = {
			part6: {
				studentExitCrossReferences: [
					{ cloPloCode: "", studentAvgPerceived: undefined, facultyNote: "" },
				],
			},
		};
		const blank = validateFormLayout(car, blankRowData, "submit");
		expect(
			blank.errors["part6.studentExitCrossReferences.0.cloPloCode"],
		).toBeUndefined();

		const filled = validateFormLayout(
			car,
			{
				part6: {
					studentExitCrossReferences: [
						{
							cloPloCode: "CLO1",
							studentAvgPerceived: undefined,
							facultyNote: "",
						},
					],
				},
			},
			"submit",
		);
		expect(
			filled.errors["part6.studentExitCrossReferences.0.cloPloCode"],
		).toBeUndefined();
		expect(
			filled.errors["part6.studentExitCrossReferences.0.studentAvgPerceived"],
		).toBeUndefined();
	});

	it("translates cryptic TypeBox schema errors into readable field errors", () => {
		const layout = genericEditableLayout(FORM_LAYOUTS.college_pac_peo_summary);
		const parsed = parseBackendValidationError(
			"Property '/section3/peoConsolidation/0/recommendation': Expected union value",
			layout,
		);

		expect(parsed.errors["section3.peoConsolidation.0.recommendation"]).toBe(
			"Select one of the allowed options",
		);
		expect(parsed.summary[0]?.section).toContain("Section 3");
		expect(parsed.summary[0]?.label).toContain("Recommendation");
	});

	it("locates every backend error, not just the first", () => {
		const car = FORM_LAYOUTS.course_assessment_report;
		const parsed = parseBackendValidationError(
			"Property '/part1/term': Expected union value\nProperty '/part1/yearLevel': Expected union value",
			car,
		);
		expect(parsed.errors["part1.term"]).toBe(
			"Select one of the allowed options",
		);
		expect(parsed.errors["part1.yearLevel"]).toBe(
			"Select one of the allowed options",
		);
		expect(parsed.summary.map((item) => item.label)).toEqual(["Term", "Year"]);
	});

	it("locates errors from Elysia dot-path summaries", () => {
		const car = FORM_LAYOUTS.course_assessment_report;
		const parsed = parseBackendValidationError(
			"Expected property 'part5.0.rootCauseCategory' to be string but found: null",
			car,
		);
		expect(parsed.errors["part5.0.rootCauseCategory"]).toBe("Enter valid text");
		expect(parsed.summary[0]?.label).toContain("Root Cause Category");
		expect(parsed.summary[0]?.section).toContain("Part 5");
	});

	it("keeps the validation property in the API error message", () => {
		expect(
			apiErrorMessage(
				{ property: "/part1/term", message: "Expected union value" },
				422,
			),
		).toBe("Property '/part1/term': Expected union value");
		expect(
			apiErrorMessage(
				{
					property: "/part1/term",
					message: "Expected union value",
					errors: [
						{ path: "/part1/term", message: "Expected union value" },
						{ path: "/part1/yearLevel", message: "Expected union value" },
					],
				},
				422,
			),
		).toBe(
			"Property '/part1/term': Expected union value\nProperty '/part1/yearLevel': Expected union value",
		);
		expect(apiErrorMessage({ error: "Boom" }, 500)).toBe("Boom");
		expect(apiErrorMessage(undefined, 404)).toBe("Request failed (404)");
	});
});

describe("digital signature resolution", () => {
	it("extracts printed names from strings or digital objects cleanly", () => {
		expect(readSignatureName("Dr. Ana Santos")).toBe("Dr. Ana Santos");
		expect(
			readSignatureName({
				name: "Dr. Carlos Reyes",
				signed: true,
				signedAt: "2026-12-05T08:00:00.000Z",
			}),
		).toBe("Dr. Carlos Reyes");
	});

	it("resolves preparer, approver, and returned statuses", () => {
		const payload = {
			__digitalSignatures: {
				preparer: {
					userId: "u1",
					name: "Dean Ana",
					role: "dean",
					signed: true,
					signedAt: "2026-12-05T08:00:00.000Z",
				},
				vpaa: {
					userId: "u2",
					name: "VPAA Carlos",
					role: "vpaa",
					signed: false,
					returned: true,
					returnedBy: "VPAA Carlos",
				},
			},
			signatures: {
				preparer: {
					name: "Dean Ana",
					signed: true,
					signedAt: "2026-12-05T08:00:00.000Z",
				},
			},
		};

		const preparer = resolveDigitalSignature(payload, {
			role: "Prepared by (Dean / Chair)",
			nameKey: "signatures.preparer",
		});
		expect(preparer.signed).toBe(true);
		expect(preparer.isPreparer).toBe(true);
		expect(preparer.name).toBe("Dean Ana");

		const vpaa = resolveDigitalSignature(payload, {
			role: "Endorsed by (AVP / VPAA)",
			nameKey: "signatures.avpVpaa",
		});
		expect(vpaa.signed).toBe(false);
		expect(vpaa.returned).toBe(true);
		expect(vpaa.returnedBy).toBe("VPAA Carlos");
	});
});
