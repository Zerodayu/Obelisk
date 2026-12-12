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
