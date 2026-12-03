// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { applyDerivedFields } from "@/lib/forms/coverage";

test("F01 coverage rows derive from the form's own ticks", () => {
	const result = applyDerivedFields("program_outcomes_matrix", {
		departmentAlignmentRows: [{ p: true, ga1: true }, { v: true }],
		peoAlignmentRows: [{ m: true }],
		ploAlignmentRows: [{ ga1: true }, { ga1: true }, { ga2: false }],
	}) as Record<string, Record<string, unknown>>;

	expect(result.departmentCoverageCheck).toMatchObject({
		p: true,
		v: true,
		m: false,
	});
	expect(result.peoCoverageCheck).toMatchObject({ m: true, p: false });
	expect(result.ploCoverageCheck).toMatchObject({ ga1: 2, ga2: 0 });
});

test("F02 coverage counts H/M cells and supported PEOs", () => {
	const result = applyDerivedFields("plo_peo_matrix", {
		ploPeoRows: [
			{ ploCode: "PLO1", peo1: "H", peo2: "L", peo3: "" },
			{ ploCode: "PLO2", peo1: "M", peo2: "", peo3: "" },
		],
	}) as Record<string, unknown>;

	expect(result.coverageCheck).toMatchObject({ peo1: 2, peo2: 0 });
	expect(
		(result.ploPeoRows as Array<Record<string, unknown>>)[0],
	).toMatchObject({
		noOfPeosSupported: 2,
	});
});

test("F06 coverage counts distinct CLO/PLO codes from the curriculum map", () => {
	const result = applyDerivedFields(
		"rubric_test_bank_registry",
		{ testBankRows: [{ courseCode: "IT301" }, { courseCode: "IT302" }] },
		{
			courseRows: [
				{
					courseCode: "IT301",
					cells: [{ ploCode: "PLO1", cloCodes: "CLO1, CLO2" }],
				},
			],
		},
	) as Record<string, unknown>;

	expect(
		(result.testBankRows as Array<Record<string, unknown>>)[0],
	).toMatchObject({
		closCovered: 2,
		plosCovered: 1,
	});
	expect(
		(result.testBankRows as Array<Record<string, unknown>>)[1],
	).toMatchObject({
		closCovered: 0,
		plosCovered: 0,
	});
});
