// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import { pdf } from "@react-pdf/renderer";

import { layoutForCode } from "@/lib/forms/layouts";
import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";

// NOTE: `SubmissionPdf` pulls in `@obelisk/env`; provide the required var before import.
process.env.NEXT_PUBLIC_API_URL ??= "http://localhost:8080";
const { filedText, SubmissionPdf } =
	await import("@/components/pdf/submission-pdf");
const { ProgramAttainmentMiniReport } =
	await import("@/components/pdf/program-attainment-mini-report");

function submission(code: string, formData: unknown): FormSubmissionRecord {
	return {
		id: "sub-1",
		formTypeId: "ft-1",
		classSectionId: null,
		programId: null,
		termId: "t-1",
		submittedByUserId: null,
		status: "draft",
		currentApproverRole: null,
		formData,
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
		formType: { code, name: code, pdcaStage: "CHECK" },
		formMeta: null,
	};
}

describe("filedText", () => {
	it("blanks empties, checkboxes booleans, formats percent/date/yesNo", () => {
		expect(filedText(null)).toBe("");
		expect(filedText("")).toBe("");
		expect(filedText(true)).toBe("☒");
		expect(filedText(false)).toBe("☐");
		expect(filedText(70, "percent")).toBe("70%");
		expect(filedText(70, undefined, " pts")).toBe("70 pts");
		expect(filedText("2026-02-03", "date")).toBe("02/03/2026");
		expect(filedText("yes", "yesNo")).toBe("☒");
		expect(filedText("No", "yesNo")).toBe("☐");
	});

	it("reduces nested structures to text, never raw JSON dumps", () => {
		expect(filedText(["a", "b"])).toBe("a, b");
		expect(filedText({ k: "v" })).toContain("k: v");
		expect(filedText([])).toBe("");
	});
});

describe("SubmissionPdf", () => {
	it("renders a canonical form to a PDF blob", async () => {
		const code = "course_assessment_report";
		expect(layoutForCode(code)).toBeDefined();
		const blob = await pdf(
			<SubmissionPdf submission={submission(code, {})} />,
		).toBlob();
		expect(blob.size).toBeGreaterThan(0);
	});

	it("falls back to the generic dump for legacy non-xref codes", async () => {
		const code = "peer_observation";
		expect(layoutForCode(code)).toBeUndefined();
		const blob = await pdf(
			<SubmissionPdf submission={submission(code, { note: "hi" })} />,
		).toBlob();
		expect(blob.size).toBeGreaterThan(0);
	});
});

describe("ProgramAttainmentMiniReport", () => {
	it("renders safely when a PLO row omits mappedClos", async () => {
		const blob = await pdf(
			<ProgramAttainmentMiniReport
				program={{ code: "BSIT", name: "BS Information Technology" }}
				term={{ schoolYear: "2026-2027", semester: "1st Semester" }}
				feed={{ sections: 1, fed: 1 }}
				summary={{
					averagePct: 75,
					belowCount: 0,
					cloAttainmentRatePct: 80,
				}}
				plos={[
					{
						ploCode: "PLO1",
						ploDescription: "Apply computing knowledge.",
						targetAttainmentPct: 70,
						attainedPct: 75,
						achieved: true,
						completenessPct: 100,
						rule3Met: true,
						studentsBelowTargetCount: 0,
					},
				]}
			/>,
		).toBlob();
		expect(blob.size).toBeGreaterThan(0);
	});
});
