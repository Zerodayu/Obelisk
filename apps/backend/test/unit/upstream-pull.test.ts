import { describe, expect, test } from "bun:test";
import {
	aggregateAlumniSurveys,
	aggregateEmployerSurveys,
	aggregateLikertRows,
	consolidateExitInterviewRecords,
	consolidateOjtRecords,
	consolidatePacPeoRecords,
} from "../../src/v1/forms/upstream-pull-compute";

describe("upstream-pull-compute", () => {
	test("aggregateLikertRows pools scalar ratings, boolean checks, counts, and skips N/A", () => {
		const res = aggregateLikertRows([
			{ code: "CLO1", statement: "Apply design", rating: "5" },
			{ code: "CLO1", rating4: true },
			{ code: "CLO1", rating2: "yes" },
			{ code: "CLO1", ratingNa: true },
			{
				code: "CLO1",
				rating5Count: 2,
				rating4Count: 1,
				rating3Count: 0,
				rating2Count: 0,
				rating1Count: 0,
			},
		]);

		expect(res).toHaveLength(1);
		expect(res[0]).toMatchObject({
			code: "CLO1",
			statement: "Apply design",
			rating5Count: 3,
			rating4Count: 2,
			rating3Count: 0,
			rating2Count: 1,
			rating1Count: 0,
			totalResponses: 6,
		});
		// 5/6 = 83.33%, mean = (15+8+2)/6 = 4.17
		expect(res[0]?.percentAgree).toBe(83.33);
		expect(res[0]?.percentDisagree).toBe(16.67);
		expect(res[0]?.meanRating).toBe(4.17);
	});

	test("consolidatePacPeoRecords pools cross-program counts without averaging percentages", () => {
		const out = consolidatePacPeoRecords([
			{
				programCode: "BSIT",
				programName: "BS Information Technology",
				formData: {
					section1: { meetingDate: "2026-04-10" },
					section2: { quorumMet: true, attendanceRows: [{ attendance: "Present" }] },
					section4: {
						ratingSummary: [
							{
								peoCode: "PEO1",
								relevanceRating45Count: 4,
								relevanceRatedCount: 5,
								attainmentRating45Count: 3,
								attainmentRatedCount: 5,
							},
						],
					},
					section5: {
						peoValidation: [
							{
								peoCode: "PEO1",
								statement: "Lead computing solutions",
								recommendation: "Retain",
							},
						],
					},
				},
			},
			{
				programCode: "BSCS",
				programName: "BS Computer Science",
				formData: {
					section1: { meetingDate: "2026-04-12" },
					section2: { quorumMet: true },
					section4: {
						individualRatings: [
							{ peo1Relevance: 5, peo1Attainment: 4 },
							{ peo1Relevance: 2, peo1Attainment: 2 },
							{ peo1Relevance: 4, peo1Attainment: 4 },
						],
					},
					section5: {
						peoValidation: [
							{
								peoCode: "PEO1",
								statement: "Lead computing solutions",
								recommendation: "Revise / Reword",
								revisionRemarks: "Clarify cloud competencies",
							},
						],
					},
				},
			},
		]);

		expect(out.programSubmissions).toHaveLength(2);
		expect(out.collegeReviewRequired).toBe(true);
		expect(out.collegeReviseCount).toBe(1);

		const collegeRow = out.peoConsolidation.find(
			(r) => r.program === "COLLEGE (Pooled)" && r.peoCode === "PEO1",
		);
		// R pooled = (4+2) / (5+3) = 6/8 = 75%; A pooled = (3+2) / (5+3) = 5/8 = 62.5%
		expect(collegeRow?.relevancePct).toBe(75);
		expect(collegeRow?.attainmentPct).toBe(62.5);
	});

	test("consolidateOjtRecords computes cohort satisfactory rate and MET/NOT MET", () => {
		const res = consolidateOjtRecords([
			{
				header: { internName: "Ana", studentId: "2022-01", partnerInstitution: "Acme" },
				competencyRatings: [{ rating: 5 }, { rating: 4 }],
			},
			{
				header: { internName: "Ben", studentId: "2022-02", partnerInstitution: "Beta" },
				competencyRatings: [{ rating: 2 }, { rating: 4 }],
			},
		]);

		expect(res.hostCompanyCount).toBe(2);
		expect(res.cohortRate.totalStudents).toBe(2);
		expect(res.cohortRate.satisfactoryStudents).toBe(1);
		expect(res.cohortRate.satisfactoryRatePct).toBe(50);
		expect(res.cohortRate.status).toBe("NOT MET");
	});

	test("consolidateExitInterviewRecords, aggregateAlumniSurveys, and aggregateEmployerSurveys aggregate accurately", () => {
		const exit = consolidateExitInterviewRecords(
			[
				{
					header: { ojtHost: "Acme" },
					plans: { relatedEmployment: true },
					ploRows: [{ ploCode: "PLO1", rating: "5" }],
				},
				{
					header: { ojtHost: "Acme" },
					plans: { furtherStudies: true },
					ploRows: [{ ploCode: "PLO1", rating: "4" }],
				},
			],
			4,
		);
		expect(exit.noInterviewed).toBe(2);
		expect(exit.participationRatePct).toBe(50);
		expect(exit.ploResults[0]?.percentAgree).toBe(100);

		const alumni = aggregateAlumniSurveys([
			{
				header: { yearGraduated: "2024" },
				part1: {
					timeToFirstJob: "Within 6 months",
					firstJobRelated: "Yes",
					licensure: "Not applicable to my program",
					promoted: "Yes",
					professionalDevelopment: "Yes",
					furtherStudies: "None",
				},
				part2: { ploRows: [{ ploCode: "PLO1", rating5: true }] },
			},
		]);
		expect(alumni.totalRespondents).toBe(1);
		expect(alumni.targetGradBatches).toBe("2024");
		expect(alumni.ploRows[0]?.pctSufficient).toBe(100);

		const emp = aggregateEmployerSurveys([
			{
				part1: {
					organizationName: "Acme Corp",
					industrySector: "IT",
					graduatesSupervised: 3,
				},
				part2: { ploRows: [{ ploCode: "PLO1", rating4: true }] },
			},
		]);
		expect(emp.employerOrgsSurveyed).toBe(1);
		expect(emp.employerProfiles[0]?.graduatesEmployed).toBe(3);
		expect(emp.ploRows[0]?.pctSatisfactory).toBe(100);
		expect(emp.ploRows[0]?.benchmarkStatus).toBe("MET");
	});
});
