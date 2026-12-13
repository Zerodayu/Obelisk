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
const { CourseAttainmentMiniReport } =
	await import("@/components/pdf/course-attainment-mini-report");
const { FacultyTermReport, cloStatusFromComposite } =
	await import("@/components/pdf/faculty-term-report");
const { programLabel } = await import("@/components/pdf/program-label");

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

	it("registers authored layouts for every supporting code", () => {
		for (const code of [
			"peer_observation",
			"target_setting_matrix",
			"assessment_budget",
			"resource_monitoring",
			"exhibition_feedback",
			"stakeholder_consultation",
		]) {
			expect(layoutForCode(code), code).toBeDefined();
		}
	});

	it("renders supporting codes from their authored layouts", async () => {
		const code = "peer_observation";
		expect(layoutForCode(code)).toBeDefined();
		const blob = await pdf(
			<SubmissionPdf
				submission={submission(code, {
					header: { facultyObserved: "Dr. Cruz", observer: "Prof. Reyes" },
					criteria: { obeSyllabusAlignment: "fully_aligned" },
					strengths: "Clear CLO mapping",
				})}
			/>,
		).toBlob();
		expect(blob.size).toBeGreaterThan(0);
	});

	it("falls back to the generic dump for codes still without a layout", async () => {
		const code = "action_taken";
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

describe("CourseAttainmentMiniReport", () => {
	it("renders safely using summary.atRiskStudentsCount fallback before CAR exists", async () => {
		const blob = await pdf(
			<CourseAttainmentMiniReport
				course={{ code: "IT 101", title: "Introduction to Computing" }}
				sectionCode="1A"
				program={{ code: "BSIT", name: "BS Information Technology" }}
				term={{ schoolYear: "2026-2027", semester: "1st Semester" }}
				facultyName="Dr. Juan Dela Cruz"
				summary={{
					averagePct: 78.4,
					level: "Proficient",
					belowCount: 0,
					totalCount: 5,
					cloAttainmentRatePct: 80,
					atRiskStudentsCount: 8,
					atRiskFlagsCount: 11,
				}}
				rows={[
					{
						cloCode: "CLO1",
						cloDescription: "Apply fundamentals",
						mappedPlos: ["PLO1"],
						weightedAvgPct: 78.4,
						cloAttainmentRatePct: 80,
						level: "Proficient",
						status: "MET",
					},
				]}
			/>,
		).toBlob();
		expect(blob.size).toBeGreaterThan(0);
	});

	it("renders optional Advisory AI Pedagogy & CQI Summary block cleanly on both mini-reports", async () => {
		const { toPdfAdvisoryNarrative } =
			await import("../lib/store/atoms/scoped-narrative");
		const narrative = toPdfAdvisoryNarrative({
			includeInPdf: true,
			result: {
				status: "ok",
				scopeLevel: "section",
				scopeLabel: "BSIT · IT 101 · Section 1A",
				error: null,
				reason: null,
				narrative: {
					generatedAt: "2026-12-11T03:00:00.000Z",
					humanReviewRequired: true,
					summary:
						"CLO1 lab outcomes meet threshold with room to reinforce theory.",
					recommendations: [
						{
							problem: "Lower written quiz scores in Week 4",
							evidence_fact_ids: ["fact_1"],
							existing_intervention_assessment: null,
							proposed_additions: "Conduct 15-minute formative concept checks.",
							responsible_role: "Faculty",
							timeline: "Next semester",
							success_indicator: "Quiz mean >= 75%",
							target: 75,
							verification_method: "Formative quiz rubric",
						},
					],
					pattern: null,
					factors: [
						{
							hypothesis: "Rapid pacing during early unit.",
							rootCauseCategory: "Instructional Delivery",
							evidenceFactIds: ["fact_1"],
							status: "pending_program_chair_confirmation",
						},
					],
					dataLimitations: [],
					missingSections: [],
					provenance: null,
				},
			},
		});
		expect(narrative).not.toBeNull();
		expect(
			toPdfAdvisoryNarrative({
				includeInPdf: false,
				result: {
					status: "ok",
					scopeLevel: "section",
					scopeLabel: "BSIT",
					error: null,
					reason: null,
					narrative: null,
				},
			}),
		).toBeNull();

		const courseBlob = await pdf(
			<CourseAttainmentMiniReport
				course={{ code: "IT 101", title: "Introduction to Computing" }}
				sectionCode="1A"
				program={{ code: "BSIT", name: "BS Information Technology" }}
				term={{ schoolYear: "2026-2027", semester: "1st Semester" }}
				facultyName="Prof. Alan Turing"
				summary={{
					averagePct: 78.4,
					level: "Proficient",
					belowCount: 0,
					totalCount: 5,
					cloAttainmentRatePct: 80,
				}}
				rows={[
					{
						cloCode: "CLO1",
						cloDescription: "Apply fundamentals",
						mappedPlos: ["PLO1"],
						weightedAvgPct: 78.4,
						cloAttainmentRatePct: 80,
						level: "Proficient",
						status: "MET",
					},
				]}
				advisoryNarrative={narrative}
			/>,
		).toBlob();
		expect(courseBlob.size).toBeGreaterThan(0);

		const programBlob = await pdf(
			<ProgramAttainmentMiniReport
				program={{ code: "BSIT", name: "BS Information Technology" }}
				term={{ schoolYear: "2026-2027", semester: "1st Semester" }}
				feed={{ sections: 2, fed: 2 }}
				summary={{ averagePct: 76.2, belowCount: 1, cloAttainmentRatePct: 78 }}
				plos={[
					{
						ploCode: "PLO1",
						ploDescription: "Apply computing knowledge.",
						targetAttainmentPct: 70,
						attainedPct: 76.2,
						achieved: true,
						completenessPct: 100,
						rule3Met: true,
						studentsBelowTargetCount: 0,
					},
				]}
				advisoryNarrative={narrative}
			/>,
		).toBlob();
		expect(programBlob.size).toBeGreaterThan(0);

		// NOTE: term-wide faculty report renders with and without the advisory block.
		const termBlob = await pdf(
			<FacultyTermReport
				facultyName="Prof. Alan Turing"
				program={{ code: "BSIT", name: "BS Information Technology" }}
				term={{ schoolYear: "2026-2027", semester: "1st Semester" }}
				summary={{
					cloAttainmentRatePct: 80,
					meanAttainmentPct: 78.4,
					courseCount: 2,
					sectionCount: 3,
					atRiskStudentsCount: 4,
				}}
				courses={[
					{
						courseCode: "IT 101",
						courseTitle: "Introduction to Computing",
						sections: ["1A", "1B"],
						meanAttainmentPct: 78.4,
						cloAttainmentRatePct: 80,
						atRiskStudentsCount: 4,
					},
				]}
				clos={[
					{
						cloCode: "CLO1",
						meanAttainmentPct: 78.4,
						cloAttainmentRatePct: 80,
						assessedCount: 40,
					},
					{
						cloCode: "CLO2",
						meanAttainmentPct: 65.1,
						cloAttainmentRatePct: 55,
						assessedCount: 40,
					},
					{
						// NOTE: demo case — composite 72.7% is MET even though the rate is 46.7%.
						cloCode: "CLO3",
						meanAttainmentPct: 72.7,
						cloAttainmentRatePct: 46.7,
						assessedCount: 30,
					},
				]}
				advisoryNarrative={narrative}
			/>,
		).toBlob();
		expect(termBlob.size).toBeGreaterThan(0);

		const emptyTermBlob = await pdf(
			<FacultyTermReport
				facultyName="Prof. Alan Turing"
				program={{ code: "BSIT", name: "BS Information Technology" }}
				term={{ schoolYear: "2026-2027", semester: "1st Semester" }}
				summary={{
					cloAttainmentRatePct: null,
					meanAttainmentPct: null,
					courseCount: 0,
					sectionCount: 0,
					atRiskStudentsCount: 0,
				}}
				courses={[]}
				clos={[]}
			/>,
		).toBlob();
		expect(emptyTermBlob.size).toBeGreaterThan(0);
	});

	it("derives faculty-term CLO status from the mean composite, not the rate", () => {
		expect(cloStatusFromComposite(72.7)).toBe("MET");
		expect(cloStatusFromComposite(70)).toBe("MET");
		expect(cloStatusFromComposite(69.9)).toBe("NOT MET");
		expect(cloStatusFromComposite(null)).toBe("NOT AVAILABLE");
	});

	it("deduplicates a program label when name equals code", () => {
		expect(programLabel("BSIT", "BSIT")).toBe("BSIT");
		expect(programLabel("BSIT", "bsit")).toBe("BSIT");
		expect(programLabel("BSIT", "BS Information Technology")).toBe(
			"BSIT — BS Information Technology",
		);
		expect(programLabel("BSIT", "")).toBe("BSIT");
		expect(programLabel("BSIT", null)).toBe("BSIT");
	});
});
