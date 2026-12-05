// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import type { FormLayout } from "@/lib/forms/layouts";
import {
	buildSignatureNames,
	buildSourceSeed,
	deletePath,
	signatureNameFor,
	signatureNamePaths,
	signatureSeedPaths,
	sourceFormCode,
} from "@/lib/forms/source-hydration";

const layout: FormLayout = {
	title: "Test",
	sections: [
		{
			title: "A",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.programTitle",
							label: "Program",
							source: "↪ F01 §A",
							readOnly: true,
						},
						{
							key: "header.departmentChair",
							label: "Chair",
							source: "↪ F01 §A",
							readOnly: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "directoryRows",
						columns: [
							{
								key: "code",
								label: "Code",
								source: "↪ F01 §D",
								readOnly: true,
							},
							{
								key: "statement",
								label: "Statement",
								source: "↪ F01 §D",
								readOnly: true,
							},
						],
					},
				},
			],
		},
	],
};

test("sourceFormCode resolves stable codes from annotations", () => {
	expect(sourceFormCode("↪ F01 §A")).toBe("program_outcomes_matrix");
	expect(sourceFormCode("↪ F23 Part 4")).toBe("course_assessment_report");
	expect(sourceFormCode("this form's own")).toBeNull();
});

test("buildSourceSeed carries context and source values without overwriting", () => {
	const seed = buildSourceSeed(
		layout,
		{
			programName: "BSIT",
			plos: [{ code: "PLO1", description: "Think" }],
		},
		{
			program_outcomes_matrix: {
				header: { departmentChair: "Dr. Source" },
			},
		},
	);

	expect(seed).toMatchObject({
		header: { programTitle: "BSIT", departmentChair: "Dr. Source" },
		directoryRows: [{ code: "PLO1", statement: "Think" }],
	});
});

test("signature roles resolve to their own names", () => {
	const values = {
		preparedBy: "Preparer",
		programChair: "Chair Name",
		dean: "Dean Name",
		aqau: "AQAU Name",
		vpaa: "VPAA Name",
	};

	expect(signatureNameFor("Received by (AQAU)", values)).toBe("AQAU Name");
	expect(signatureNameFor("Noted by (VPAA)", values)).toBe("VPAA Name");
	expect(signatureNameFor("Reviewed by (Dean)", values)).toBe("Dean Name");
	expect(signatureNameFor("Prepared by (Program Chair)", values)).toBe(
		"Chair Name",
	);
});

test("signature seed paths can be removed before re-seeding", () => {
	const layoutWithSignatures: FormLayout = {
		title: "Signatures",
		sections: [
			{
				title: "Sign-off",
				signatures: [
					{ role: "Received by (AQAU)", nameKey: "signatures.aqau.name" },
					{ role: "Noted by (VPAA)", nameKey: "signatures.vpaa.name" },
				],
			},
		],
	};
	const values = { aqau: "AQAU Name", vpaa: "VPAA Name" };

	expect(signatureSeedPaths(layoutWithSignatures, values)).toContain(
		"signatures.aqau.name",
	);
	const manual: Record<string, unknown> = {
		signatures: { aqau: { name: "AQAU Name" }, vpaa: { name: "VPAA Name" } },
	};
	deletePath(manual, "signatures.aqau.name");
	expect(manual).toMatchObject({ signatures: { vpaa: { name: "VPAA Name" } } });
});

test("signature names only use offices with a real name source", () => {
	const values = {
		preparedBy: "Preparer",
		programChair: "Chair Name",
		departmentChair: "Dept Chair Name",
		dean: "Dean Name",
		aqau: "AQAU Name",
		vpaa: "VPAA Name",
	};

	expect(signatureNameFor("Department Chair", values)).toBe("Dept Chair Name");
	expect(signatureNameFor("Prepared by (Faculty)", values)).toBe("Preparer");
	expect(signatureNameFor("Attested by (PAC Chair)", values)).toBeUndefined();
	expect(signatureNameFor("Panel Chair", values)).toBeUndefined();
	expect(signatureNameFor("Industry Assessor", values)).toBeUndefined();
	expect(
		signatureNameFor("Approved by (School President)", values),
	).toBeUndefined();
});

test("signature name refresh is limited to name paths", () => {
	const layoutWithSignatures: FormLayout = {
		title: "Signatures",
		sections: [
			{
				title: "Sign-off",
				signatures: [
					{
						role: "Received by (AQAU)",
						nameKey: "signatures.aqau.name",
						designationKey: "signatures.aqau.designation",
						dateKey: "signatures.aqau.date",
					},
					{ role: "Noted by (VPAA)", nameKey: "signatures.vpaa.name" },
				],
			},
		],
	};
	const values = {
		aqau: "AQAU Name",
		vpaa: "VPAA Name",
		preparedDate: "2026-12-03",
	};

	expect(signatureNamePaths(layoutWithSignatures)).toEqual([
		"signatures.aqau.name",
		"signatures.vpaa.name",
	]);
	expect(buildSignatureNames(layoutWithSignatures, values)).toMatchObject({
		signatures: {
			aqau: { name: "AQAU Name" },
			vpaa: { name: "VPAA Name" },
		},
	});
	expect(buildSignatureNames(layoutWithSignatures, values)).not.toHaveProperty(
		"signatures.aqau.date",
	);
});

test("department and college fields carry from canonical context", () => {
	const layout: FormLayout = {
		title: "Context",
		sections: [
			{
				title: "A",
				fields: [
					{
						key: "header.college",
						label: "College",
						source: "↪ F01 §A",
						readOnly: true,
					},
					{
						key: "header.department",
						label: "Department",
						source: "↪ F01 §A",
						readOnly: true,
					},
				],
			},
		],
	};

	expect(
		buildSourceSeed(layout, { department: "College of IT" }, {}),
	).toMatchObject({
		header: { college: "College of IT", department: "College of IT" },
	});
});

test("F38 PEO tables seed from PEOs (or PEO1-PEO5 fallback) and never PLOs", async () => {
	const { FORM_LAYOUTS } = await import("@/lib/forms/layouts");
	const seed = buildSourceSeed(
		FORM_LAYOUTS.college_pac_peo_summary,
		{
			programName: "BSIT",
			plos: Array.from({ length: 13 }, (_, idx) => ({
				code: `PLO${idx + 1}`,
				description: `PLO statement ${idx + 1}`,
			})),
			peos: [
				{ code: "PEO1", description: "Produce competent IT professionals" },
				{ code: "PEO2", description: "Demonstrate ethical leadership" },
			],
		},
		{},
	);

	const section3 = seed.section3 as {
		peoConsolidation: Array<{ peoCode?: string; statement?: string }>;
	};
	expect(section3.peoConsolidation).toHaveLength(2);
	expect(section3.peoConsolidation[0]).toMatchObject({
		peoCode: "PEO1",
		statement: "Produce competent IT professionals",
	});

	const fallbackSeed = buildSourceSeed(
		FORM_LAYOUTS.college_pac_peo_summary,
		{
			plos: [{ code: "PLO1", description: "Should not appear in PEOs" }],
			peos: [],
		},
		{},
	);
	const fallbackRows = (
		fallbackSeed.section3 as { peoConsolidation: Array<{ peoCode?: string }> }
	).peoConsolidation;
	expect(fallbackRows).toHaveLength(5);
	expect(fallbackRows.map((r) => r.peoCode)).toEqual([
		"PEO1",
		"PEO2",
		"PEO3",
		"PEO4",
		"PEO5",
	]);
});
