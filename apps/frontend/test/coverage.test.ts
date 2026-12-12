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

test("peer observation criteria codes map to display labels, unknowns pass through", () => {
	const result = applyDerivedFields("peer_observation", {
		criteria: {
			obeSyllabusAlignment: "fully_aligned",
			bloomsLevel: "below",
			rubricUse: "no_rubric",
			studentEngagement: "moderate",
			futureCriterion: "whatever",
		},
	}) as { criteria: Record<string, unknown> };

	expect(result.criteria).toEqual({
		obeSyllabusAlignment: "Fully Aligned",
		bloomsLevel: "Below Expected",
		rubricUse: "No Rubric Used",
		studentEngagement: "Moderate",
		futureCriterion: "whatever",
	});
});

test("budget and resource enum codes map to display labels", () => {
	const budget = applyDerivedFields("assessment_budget", {
		lineItems: [
			{ name: "A", phase: "plan", source: "aqau" },
			{ name: "B", phase: "check", source: null },
		],
	}) as { lineItems: Array<Record<string, unknown>> };
	expect(budget.lineItems[0]).toMatchObject({
		phase: "Plan",
		source: "AQAU",
	});
	expect(budget.lineItems[1]).toMatchObject({ phase: "Check", source: null });

	const resource = applyDerivedFields("resource_monitoring", {
		resourceItems: [
			{ name: "Kit", phase: "do", acquisitionStatus: "not_acquired" },
		],
		cqiImplementRows: [{ implementationStatus: "not_yet" }],
	}) as {
		resourceItems: Array<Record<string, unknown>>;
		cqiImplementRows: Array<Record<string, unknown>>;
	};
	expect(resource.resourceItems[0]).toMatchObject({
		phase: "Do",
		acquisitionStatus: "Not Acquired",
	});
	expect(resource.cqiImplementRows[0]).toMatchObject({
		implementationStatus: "Not Yet",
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
