import type { FormLayout } from "../types";

const PROGRAM_OUTCOMES = "↪ F01";
const PLO_PEO_MATRIX = "↪ F02";
const ASSESSMENT_CALENDAR = "↪ F05";
const RUBRIC_REGISTRY = "↪ F06";
const ALUMNI_TRACER = "↪ F32";
const EMPLOYER_SURVEY = "↪ F35";
const PEO_REPORT = "↪ F36";
const PAC_VALIDATION = "↪ F37";
const COLLEGE_PAC_SUMMARY = "↪ F38";
const PLO_SUMMARY = "↪ F25";
const COHORT_TRACKING = "↪ F26";
const PLO_GAP_ANALYSIS = "↪ F27";
const CQI_ACTION_PLAN = "↪ F28";
const ANNUAL_PROGRAM_REPORT = "↪ F29";
const CLOSING_THE_LOOP = "↪ F30";
const SYSTEMIC_GAP_REPORT = "↪ F39";
const CAPA_PLAN = "↪ F40";
const INSTITUTIONAL_REVIEW = "↪ F41";

const ROOT_CAUSE_OPTIONS = [
	"1-Curriculum Design",
	"2-Instruction & Pedagogy",
	"3-Assessment Design",
	"4-Student Factors",
	"5-Resources & Tools",
	"6-Industry & Field Alignment",
];

// NOTE: readOnly marks values carried from another form or computed here; each form's own canonical entry stays editable.

/** PEO Attainment Report. */
export const peoAttainmentReportLayout: FormLayout = {
	title: "PEO Attainment Report (Formulas 12A, 12B, 12C, 13C)",
	metadata: [
		{ label: "Phase", value: "CHECK → ACT" },
		{ label: "Deadline", value: "Annually, after F32 and F35" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: "Dean review, then PAC Chair validation. Does not go to VPAA.",
	purpose:
		"Prepared by the Program Chair; reviewed by the Dean, validated by the PAC Chair, and received by AQAU. Determine direct and perceived PEO attainment, review trends, and route unmet or flagged PEOs to the CQI Action Plan. MET requires Direct PEO Rate ≥70%; the composite is supplementary and the perceived target is ≥80%.",
	sections: [
		{
			title: "Part 1: Program and Data Sources",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part1.program",
							label: "Program",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · Program Title`,
						},
						{
							key: "part1.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · Academic Year`,
						},
						{
							key: "part1.alumniBatches",
							label: "Alumni Batches (5+ years)",
							readOnly: true,
							source: `${ALUMNI_TRACER} · Frame B batches`,
						},
						{ key: "part1.preparedBy", label: "Prepared By" },
						{
							key: "part1.previousReportAcademicYear",
							label: "Previous Report Academic Year",
						},
						{
							key: "part1.alumniResponseRatePct",
							label: "Alumni Frame B Response Rate",
							format: "percent",
							readOnly: true,
							source: `${ALUMNI_TRACER} · Frame B response rate`,
						},
						{
							key: "part1.employerRespondents",
							label: "Employer Respondents",
							readOnly: true,
							source: `${EMPLOYER_SURVEY} · Respondents`,
						},
						{
							key: "part1.employerResponseRatePct",
							label: "Employer Response Rate",
							format: "percent",
							readOnly: true,
							source: `${EMPLOYER_SURVEY} · Response rate`,
						},
						{
							key: "part1.pacReviewDate",
							label: "PAC Review Date",
							format: "date",
							readOnly: true,
							source: `${PAC_VALIDATION} · Meeting date`,
						},
						{
							key: "part1.pacMembersRating",
							label: "PAC Members Rating",
							readOnly: true,
							source: `${PAC_VALIDATION} · Members rating`,
						},
						{
							key: "part1.licensureData",
							label: "Licensure Data (N/A if not applicable)",
							readOnly: true,
							source: `${ALUMNI_TRACER} · Licensure data`,
						},
					],
				},
			],
		},
		{
			title: "Part 2: Computation Guide",
			blocks: [
				{
					type: "table",
					table: {
						title: "Formulas 12A, 12B, 12C and 13C",
						columns: [
							{ key: "formula", label: "Formula" },
							{ key: "action", label: "Action" },
							{ key: "instruction", label: "Formula / Instruction" },
						],
						staticRows: [
							{
								formula: "12A",
								action: "Direct PEO Rate",
								instruction:
									"Σ (indicator rate × weight) ÷ Σ weights for employment, licensure and advancement",
							},
							{
								formula: "12B",
								action: "Perceived Attainment",
								instruction:
									"Σ (n₄+n₅) ÷ ΣN × 100, pooling alumni, employers and PAC ratings",
							},
							{
								formula: "12C",
								action: "Status",
								instruction: "MET if Direct PEO Rate ≥70%",
							},
							{
								formula: "13C",
								action: "Composite (supplementary)",
								instruction: "Direct × 0.70 + Perceived × 0.30",
							},
						],
					},
				},
			],
		},
		{
			title: "Part 3: Direct Indicator Rate (12A)",
			blocks: [
				{
					type: "table",
					table: {
						title: "Direct Indicator Rate",
						path: "part3.directIndicators",
						editable: true,
						columns: [
							{ key: "indicator", label: "Direct Indicator", readOnly: true },
							{
								key: "numerator",
								label: "Numerator",
								readOnly: true,
								source: `${ALUMNI_TRACER} · Employment, licensure or advancement count`,
							},
							{
								key: "denominator",
								label: "Denominator",
								readOnly: true,
								source: `${ALUMNI_TRACER} · Eligible respondent count`,
							},
							{
								key: "ratePct",
								label: "Rate",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Numerator ÷ denominator × 100`,
							},
							{ key: "weight", label: "Weight" },
							{
								key: "source",
								label: "Source",
								readOnly: true,
								source: `${ALUMNI_TRACER} · Frame B / PRC licensure data`,
							},
						],
						filedColumns: [
							{ key: "indicator", label: "Direct Indicator" },
							{ key: "numerator", label: "Numerator" },
							{ key: "denominator", label: "Denominator" },
							{ key: "ratePct", label: "Rate %", format: "percent" },
							{ key: "weight", label: "Weight" },
							{ key: "source", label: "Source" },
						],
						emptyText: "No direct indicator data recorded",
					},
				},
				{
					type: "note",
					text: "Indicators: employment in a PEO-relevant field; board/licensure pass (mark N/A when not applicable); professional advancement. Rate = numerator ÷ denominator × 100.",
				},
				{
					type: "table",
					table: {
						title: "Direct Rate by PEO",
						path: "part3.peoDirectRows",
						editable: true,
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "employmentMapped",
								label: "Employment Mapped?",
								format: "yesNo",
							},
							{
								key: "employmentRateXWeight",
								label: "Employment Rate × Weight",
								readOnly: true,
								source: `${PEO_REPORT} · Direct indicator rate`,
							},
							{
								key: "licensureRateXWeight",
								label: "Licensure Rate × Weight",
								readOnly: true,
								source: `${PEO_REPORT} · Direct indicator rate`,
							},
							{
								key: "advancementRateXWeight",
								label: "Advancement Rate × Weight",
								readOnly: true,
								source: `${PEO_REPORT} · Direct indicator rate`,
							},
							{
								key: "totalWeights",
								label: "Σ Weights",
								readOnly: true,
								source: `${PEO_REPORT} · Direct indicator weights`,
							},
							{
								key: "weightedRateSum",
								label: "Σ (Rate × Weight)",
								readOnly: true,
								source: `${PEO_REPORT} · Direct indicator calculation`,
							},
							{
								key: "directRatePct",
								label: "Direct Rate",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Σ (Rate × Weight) ÷ Σ Weights`,
							},
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO" },
							{ key: "employmentMapped", label: "Employment Mapped?" },
							{
								key: "employmentRateXWeight",
								label: "Employment: mapped / Rate×Wt",
							},
							{ key: "licensureRateXWeight", label: "Licensure Rate×Wt" },
							{
								key: "advancementRateXWeight",
								label: "Professional Advancement",
							},
							{ key: "totalWeights", label: "Σ Weights" },
							{ key: "weightedRateSum", label: "Σ (Rate×Wt)" },
							{ key: "directRatePct", label: "Direct Rate" },
						],
						emptyText: "No PEO direct rates recorded",
					},
				},
			],
		},
		{
			title: "Part 4: Perceived Attainment (12B)",
			blocks: [
				{
					type: "table",
					table: {
						path: "part4.peoRows",
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "alumniRating45AndN",
								label: "Alumni n₄+n₅ / N",
								readOnly: true,
								source: `${ALUMNI_TRACER} · PEO ratings`,
							},
							{
								key: "employerRating45AndN",
								label: "Employers n₄+n₅ / N",
								readOnly: true,
								source: `${EMPLOYER_SURVEY} · PEO ratings`,
							},
							{
								key: "pacRating45AndN",
								label: "PAC n₄+n₅ / N",
								readOnly: true,
								source: `${PAC_VALIDATION} · Attainment ratings`,
							},
							{
								key: "pooledCounts",
								label: "Pooled Counts",
								readOnly: true,
								source: `${PEO_REPORT} · Pooled alumni, employer and PAC counts`,
							},
							{
								key: "perceivedPct",
								label: "Perceived",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Σ (n₄+n₅) ÷ ΣN × 100`,
							},
							{
								key: "responseAtLeast60Pct",
								label: "Response ≥60%?",
								format: "yesNo",
								readOnly: true,
								source: `${ALUMNI_TRACER} and ${EMPLOYER_SURVEY} · Response rates`,
							},
							{
								key: "perceivedAtLeast80Pct",
								label: "Perceived ≥80%?",
								format: "yesNo",
								readOnly: true,
								source: `${PEO_REPORT} · Perceived target check`,
							},
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO" },
							{ key: "alumniRating45AndN", label: "Alumni n₄+n₅ / N" },
							{ key: "employerRating45AndN", label: "Employers n₄+n₅ / N" },
							{ key: "pacRating45AndN", label: "PAC n₄+n₅ / N" },
							{ key: "pooledCounts", label: "Pooled Counts" },
							{ key: "perceivedPct", label: "Perceived %", format: "percent" },
							{ key: "responseAtLeast60Pct", label: "Response ≥60%?" },
							{ key: "perceivedAtLeast80Pct", label: "Perceived ≥80%?" },
						],
						emptyText: "No perceived attainment recorded",
					},
				},
			],
		},
		{
			title: "Part 5: Status and Composite (12C, 13C)",
			blocks: [
				{
					type: "table",
					table: {
						path: "part5.peoRows",
						editable: true,
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "directPct",
								label: "Direct",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Part 3 direct rate`,
							},
							{
								key: "gapPct",
								label: "Gap",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · 70 − Direct`,
							},
							{
								key: "status",
								label: "Status",
								readOnly: true,
								source: `${PEO_REPORT} · MET when Direct ≥70%`,
							},
							{
								key: "consecutiveNotMet",
								label: "Consecutive NOT MET (0–3)",
								readOnly: true,
								source: `${PEO_REPORT} · Prior annual reports`,
							},
							{
								key: "perceivedPct",
								label: "Perceived",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Part 4 perceived attainment`,
							},
							{
								key: "compositePct",
								label: "Composite",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Direct × 0.70 + Perceived × 0.30`,
							},
							{
								key: "perceivedTargetMet",
								label: "Perceived ≥80%?",
								readOnly: true,
								source: `${PEO_REPORT} · Part 4 target check`,
							},
							{
								key: "flagsAndAction",
								label: "Flags / Action",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO" },
							{ key: "directPct", label: "Direct %", format: "percent" },
							{ key: "gapPct", label: "Gap" },
							{ key: "status", label: "Status" },
							{ key: "consecutiveNotMet", label: "Consec. NOT MET" },
							{ key: "perceivedPct", label: "Perceived %", format: "percent" },
							{ key: "compositePct", label: "Composite %", format: "percent" },
							{ key: "perceivedTargetMet", label: "Perceived ≥80%?" },
							{ key: "flagsAndAction", label: "Flags / Action" },
						],
						emptyText: "No PEO status recorded",
					},
				},
				{
					type: "note",
					text: "Flags: None; Direct NOT MET (CQI Action Plan / Enhanced Monitoring / Systemic Gap Report); perception gap → CQI Action Plan; supplemental tracing.",
				},
			],
		},
		{
			title: "Part 6: Trend",
			blocks: [
				{
					type: "table",
					table: {
						path: "part6.peoRows",
						editable: true,
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "previousDirectPct",
								label: "Direct Previous",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Prior annual report`,
							},
							{
								key: "currentDirectPct",
								label: "Direct Current",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Part 5`,
							},
							{
								key: "directChange",
								label: "Direct Change",
								readOnly: true,
								source: `${PEO_REPORT} · Current − previous`,
							},
							{
								key: "previousCompositePct",
								label: "Composite Previous",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Prior annual report`,
							},
							{
								key: "currentCompositePct",
								label: "Composite Current",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Part 5`,
							},
							{
								key: "compositeChange",
								label: "Composite Change",
								readOnly: true,
								source: `${PEO_REPORT} · Current − previous`,
							},
							{ key: "remarks", label: "Remarks", multiline: true },
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO" },
							{
								key: "previousDirectPct",
								label: "Direct Prev %",
								format: "percent",
							},
							{
								key: "currentDirectPct",
								label: "Direct Current %",
								format: "percent",
							},
							{ key: "directChange", label: "Direct Change" },
							{
								key: "previousCompositePct",
								label: "Composite Prev %",
								format: "percent",
							},
							{
								key: "currentCompositePct",
								label: "Composite Current %",
								format: "percent",
							},
							{ key: "compositeChange", label: "Composite Change" },
							{ key: "remarks", label: "Remarks" },
						],
						emptyText: "No PEO trends recorded",
					},
				},
			],
		},
		{
			title: "Part 7: Analysis and CQI Actions",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "part7.peosNotMetOrPerceptionGap",
							label: "PEOs NOT MET or with a Perception Gap",
							multiline: true,
						},
						{
							key: "part7.directPerceivedAgreement",
							label: "Direct vs Perceived Agreement",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "part7.actions",
						editable: true,
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: `${PEO_REPORT} · Part 5 NOT MET / perception gap`,
							},
							{ key: "finding", label: "Finding", multiline: true },
							{
								key: "action",
								label: "Action",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Specific intervention`,
							},
							{
								key: "personResponsible",
								label: "Person Responsible",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Named owner`,
							},
							{
								key: "targetDate",
								label: "Target Date",
								format: "date",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Timeline`,
							},
							{
								key: "cqiEntryNo",
								label: "CQI Entry No.",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Entry number`,
							},
							{
								key: "trigger",
								label: "Trigger",
								readOnly: true,
								source: `${PEO_REPORT} · Part 5 flags`,
							},
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO" },
							{ key: "finding", label: "Finding" },
							{ key: "action", label: "Action" },
							{ key: "personResponsible", label: "Person Responsible" },
							{ key: "targetDate", label: "Target Date" },
							{ key: "cqiEntryNo", label: "F28 No." },
							{ key: "trigger", label: "Trigger" },
						],
						emptyText: "No CQI actions recorded",
					},
				},
			],
			signatures: [
				{
					role: "Prepared by (Program Chair)",
					nameKey: "signatures.programChair",
				},
				{ role: "Reviewed by (Dean)", nameKey: "signatures.dean" },
				{ role: "Validated by (PAC Chair)", nameKey: "signatures.pacChair" },
				{ role: "Received by (AQAU)", nameKey: "signatures.aqau" },
			],
		},
	],
};

/** PAC PLO–PEO Validation Record (Annual). */
export const pacValidationRecordLayout: FormLayout = {
	title: "PAC PLO–PEO Validation Record (Annual)",
	metadata: [
		{ label: "Phase", value: "CHECK → ACT" },
		{ label: "Evidence", value: "External Stakeholder Validation" },
		{ label: "Deadline", value: "Meeting held before APAR submission" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: "PAC Chair attests; Dean notes. Feeds F38 for higher approval.",
	purpose:
		"Prepared by the Program Chair as PAC Secretariat; PAC members rate the evidence, the PAC Chair attests, the Dean notes, and AQAU receives the record. Document attendance, evidence, individual PEO ratings, PEO/PLO validation, alignment review and resolutions for college consolidation.",
	sections: [
		{
			title: "Section 1: Meeting Information",
			description:
				"This is the canonical meeting record carried to the PEO Attainment Report and College PAC PEO Validation Summary.",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "section1.program",
							label: "Program",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · Program Title`,
						},
						{
							key: "section1.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · Academic Year`,
						},
						{
							key: "section1.meetingDate",
							label: "Date",
							format: "date",
						},
						{ key: "section1.meetingTime", label: "Time" },
						{ key: "section1.mode", label: "Mode" },
						{ key: "section1.venue", label: "Venue" },
						{ key: "section1.pacChair", label: "PAC Chair" },
						{ key: "section1.secretary", label: "Secretary" },
						{
							key: "section1.quorum",
							label: "Quorum",
							format: "yesNo",
						},
					],
				},
			],
		},
		{
			title: "Section 2: Attendance",
			description:
				"Canonical PAC roster; member counts are carried to the PEO Attainment Report and College PAC PEO Validation Summary.",
			blocks: [
				{
					type: "table",
					table: {
						path: "section2.attendance",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 10,
						addLabel: "Add PAC member",
						columns: [
							{ key: "no", label: "No.", readOnly: true },
							{
								key: "member",
								label: "Member",
								source: `${PAC_VALIDATION} · Canonical roster`,
							},
							{ key: "organizationPosition", label: "Organization / Position" },
							{
								key: "stakeholderGroup",
								label: "Stakeholder Group",
								options: [
									"Industry",
									"Alumni",
									"Professional Organization",
									"Government",
									"Faculty",
									"Student",
								],
							},
							{
								key: "attendance",
								label: "Attendance",
								options: ["Present", "Absent"],
							},
							{ key: "signature", label: "Signature" },
						],
						filedColumns: [
							{ key: "no", label: "No." },
							{ key: "member", label: "Member" },
							{ key: "organizationPosition", label: "Organization / Position" },
							{
								key: "stakeholderGroup",
								label:
									"Stakeholder Group (Industry, Alumni, Prof. Org, Gov't, Faculty, Student)",
							},
							{ key: "attendance", label: "Attendance" },
							{ key: "signature", label: "Signature" },
						],
						emptyText: "No PAC attendance recorded",
					},
				},
			],
		},
		{
			title: "Section 3: Evidence Presented",
			blocks: [
				{
					type: "checklist",
					items: [
						{
							key: "section3.evidence.peoAttainmentReport",
							label: "PEO Attainment Report",
							source: PEO_REPORT,
						},
						{
							key: "section3.evidence.ploGapAnalysis",
							label: "PLO Attainment Report with Gap Analysis",
							source: PLO_GAP_ANALYSIS,
						},
						{
							key: "section3.evidence.alumniTracer",
							label: "Alumni Tracer Study Report",
							source: ALUMNI_TRACER,
						},
						{
							key: "section3.evidence.employerSurvey",
							label: "Employer Satisfaction Survey Report",
							source: EMPLOYER_SURVEY,
						},
						{
							key: "section3.evidence.industryPartnerSurvey",
							label: "Industry / Internship Partner Survey",
							source: "↪ F33",
						},
						{
							key: "section3.evidence.licensureResults",
							label: "Licensure results",
						},
						{
							key: "section3.evidence.chedAunQaUpdates",
							label: "CHED / AUN-QA updates",
						},
						{
							key: "section3.evidence.other",
							label: "Other evidence",
						},
					],
				},
				{
					type: "fields",
					fields: [
						{
							key: "section3.otherEvidence",
							label: "Other Evidence",
						},
						{
							key: "section3.summaryOfKeyResults",
							label: "Summary of Key Results",
							multiline: true,
							readOnly: true,
							source: `${PEO_REPORT}, ${PLO_GAP_ANALYSIS}, ${ALUMNI_TRACER} and ${EMPLOYER_SURVEY}`,
						},
					],
				},
			],
		},
		{
			title:
				"Section 4: Individual PEO Ratings (R = Relevance, A = Attainment; 5–1 or N/A)",
			description:
				"R = Relevance; A = Attainment. Use 5–1 or N/A. These individual ratings are the canonical entries used by the summary.",
			blocks: [
				{
					type: "table",
					table: {
						path: "section4.individualRatings",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add member rating",
						columns: [
							{
								key: "member",
								label: "PAC Member",
								source: `${PAC_VALIDATION} · Section 2 roster`,
							},
							{ key: "peo1Relevance", label: "PEO1 Relevance (1–5)" },
							{ key: "peo1Attainment", label: "PEO1 Attainment (1–5)" },
							{ key: "peo2Relevance", label: "PEO2 Relevance (1–5)" },
							{ key: "peo2Attainment", label: "PEO2 Attainment (1–5)" },
							{ key: "peo3Relevance", label: "PEO3 Relevance (1–5)" },
							{ key: "peo3Attainment", label: "PEO3 Attainment (1–5)" },
							{ key: "peo4Relevance", label: "PEO4 Relevance (1–5)" },
							{ key: "peo4Attainment", label: "PEO4 Attainment (1–5)" },
							{ key: "peo5Relevance", label: "PEO5 Relevance (1–5)" },
							{ key: "peo5Attainment", label: "PEO5 Attainment (1–5)" },
						],
						emptyText: "No individual PEO ratings recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "Rating Summary",
						path: "section4.ratingSummary",
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "relevanceRating45Count",
								label: "Relevance 4–5 Count",
								tooltip: "(Count of 4=Agree & 5=Strongly Agree) for Relevance",
								readOnly: true,
								source: `${PAC_VALIDATION} · Section 4 ratings`,
							},
							{
								key: "relevanceRatedCount",
								label: "Relevance Ratings (N)",
								tooltip: "Valid Relevance ratings excluding N/A",
								readOnly: true,
								source: `${PAC_VALIDATION} · Section 4 ratings`,
							},
							{
								key: "relevancePct",
								label: "Relevance %",
								tooltip: "(Count of 4 & 5) ÷ N × 100",
								format: "percent",
								readOnly: true,
								source: `${PAC_VALIDATION} · (4–5) ÷ excl. N/A × 100`,
							},
							{
								key: "attainmentRating45Count",
								label: "Attainment 4–5 Count",
								tooltip: "(Count of 4=Agree & 5=Strongly Agree) for Attainment",
								readOnly: true,
								source: `${PAC_VALIDATION} · Section 4 ratings`,
							},
							{
								key: "attainmentRatedCount",
								label: "Attainment Ratings (N)",
								tooltip: "Valid Attainment ratings excluding N/A",
								readOnly: true,
								source: `${PAC_VALIDATION} · Section 4 ratings`,
							},
							{
								key: "attainmentPct",
								label: "Attainment %",
								tooltip: "(Count of 4 & 5) ÷ N × 100",
								format: "percent",
								readOnly: true,
								source: `${PAC_VALIDATION} · (4–5) ÷ excl. N/A × 100`,
							},
						],
						emptyText: "No rating summary recorded",
					},
				},
			],
		},
		{
			title: "Section 5: PEO Validation Summary and Recommendation",
			blocks: [
				{
					type: "table",
					table: {
						path: "section5.peoValidation",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add PEO row",
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "statement",
								label: "Statement",
								source: `${PROGRAM_OUTCOMES} · PEO statement`,
							},
							{
								key: "relevancePct",
								label: "Relevance",
								format: "percent",
								readOnly: true,
								source: `${PAC_VALIDATION} · Section 4 R % A+SA`,
							},
							{
								key: "attainmentPct",
								label: "Attainment",
								format: "percent",
								readOnly: true,
								source: `${PAC_VALIDATION} · Section 4 A % A+SA`,
							},
							{
								key: "recommendation",
								label: "PAC Recommendation",
								options: ["Retain", "Revise wording", "Replace/remove"],
							},
							{
								key: "revisionRemarks",
								label: "Revision / Remarks",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO" },
							{ key: "statement", label: "Statement" },
							{ key: "relevancePct", label: "Relevance %", format: "percent" },
							{
								key: "attainmentPct",
								label: "Attainment % (→F36)",
								format: "percent",
							},
							{ key: "recommendation", label: "PAC Recommendation" },
							{ key: "revisionRemarks", label: "Revision / Remarks" },
						],
						emptyText: "No PEO validation recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "section5.newPeoProposed",
							label: "New PEO Proposed",
							multiline: true,
						},
						{
							key: "section5.newPeoReason",
							label: "Reason for New PEO",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Section 6: PLO Validation",
			blocks: [
				{
					type: "table",
					table: {
						path: "section6.ploValidation",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add PLO row",
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								source: `${PROGRAM_OUTCOMES} · PLO code`,
							},
							{
								key: "statement",
								label: "Statement",
								source: `${PROGRAM_OUTCOMES} · PLO statement`,
							},
							{
								key: "relevantToIndustry",
								label: "Relevant to Industry?",
								options: ["Yes", "Partly", "No"],
							},
							{
								key: "alignedWithChedStandards",
								label: "Aligned with CHED / Standards?",
								options: ["Yes", "No"],
							},
							{
								key: "mappedPeos",
								label: "Mapped PEO(s)",
								readOnly: true,
								source: `${PLO_PEO_MATRIX} · PEOs with H/M/L contribution`,
							},
							{
								key: "recommendation",
								label: "Recommendation",
								options: ["Retain", "Revise", "Remove"],
							},
							{ key: "remarks", label: "Remarks", multiline: true },
						],
						emptyText: "No PLO validation recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "section6.proposedNewPlos",
							label: "Proposed New PLOs",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Section 7: PLO–PEO Alignment Matrix Validation",
			blocks: [
				{
					type: "table",
					table: {
						path: "section7.alignmentValidation",
						editable: true,
						columns: [
							{
								key: "ploCode",
								label: "PLO",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · PLO code`,
							},
							{
								key: "peo1",
								label: "PEO1",
								readOnly: true,
								source: `${PLO_PEO_MATRIX} · Current mapping`,
							},
							{
								key: "peo2",
								label: "PEO2",
								readOnly: true,
								source: `${PLO_PEO_MATRIX} · Current mapping`,
							},
							{
								key: "peo3",
								label: "PEO3",
								readOnly: true,
								source: `${PLO_PEO_MATRIX} · Current mapping`,
							},
							{
								key: "peo4",
								label: "PEO4",
								readOnly: true,
								source: `${PLO_PEO_MATRIX} · Current mapping`,
							},
							{
								key: "peo5",
								label: "PEO5",
								readOnly: true,
								source: `${PLO_PEO_MATRIX} · Current mapping`,
							},
							{
								key: "changeProposed",
								label: "Change Proposed",
								multiline: true,
							},
						],
						emptyText: "No alignment validation recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "section7.numberOfPlos",
							label: "No. of PLOs",
							readOnly: true,
							source: `${PAC_VALIDATION} · Section 7 row count`,
						},
						{
							key: "section7.finding",
							label: "Finding",
							options: [
								"Confirmed",
								"Confirmed with changes",
								"Major revision needed",
							],
						},
					],
				},
			],
		},
		{
			title: "Section 8: Resolutions",
			blocks: [
				{
					type: "table",
					table: {
						path: "section8.resolutions",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 6,
						addLabel: "Add resolution",
						columns: [
							{ key: "resolutionNo", label: "Resolution No." },
							{ key: "resolution", label: "Resolution", multiline: true },
							{
								key: "basis",
								label: "Basis",
								source: `${PAC_VALIDATION} · Sections 5–7`,
							},
							{
								key: "actionOwner",
								label: "Action Owner",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Named owner when carried to CQI`,
							},
							{
								key: "targetDate",
								label: "Target Date",
								format: "date",
							},
							{
								key: "carriedTo",
								label: "Carried To",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "resolutionNo", label: "Res. No." },
							{ key: "resolution", label: "Resolution" },
							{ key: "basis", label: "Basis" },
							{ key: "actionOwner", label: "Action Owner" },
							{ key: "targetDate", label: "Target Date" },
							{ key: "carriedTo", label: "Carried to (☐F28 ☐Curriculum ☐F29)" },
						],
						emptyText: "No PAC resolutions recorded",
					},
				},
				{
					type: "note",
					text: "Carried-to choices: CQI Action Plan; Curriculum; Annual Program Assessment Report.",
				},
			],
			signatures: [
				{
					role: "Recorded by (PAC Secretary / Program Chair)",
					nameKey: "signatures.pacSecretary",
				},
				{ role: "Attested by (PAC Chair)", nameKey: "signatures.pacChair" },
				{ role: "Noted by (Dean)", nameKey: "signatures.dean" },
				{ role: "Received by (AQAU)", nameKey: "signatures.aqau" },
			],
		},
	],
};

/** College PAC PEO Validation Summary. */
export const collegePacPeoSummaryLayout: FormLayout = {
	title: "College PAC PEO Validation Summary",
	metadata: [
		{ label: "Phase", value: "CHECK → ACT" },
		{ label: "Deadline", value: "Annually, after all F37s are filed" },
		{ label: "Retention", value: "Permanent" },
	],
	approval:
		"**Up to School President.** Dean → College Curriculum Committee → Concerned AVP and VPAA → School President; filed with AQAU.",
	purpose:
		"Program Chairs submit their PAC validation records; the College Dean consolidates and prepares this summary. The College Curriculum Committee and concerned AVP/VPAA endorse before School President approval, with filing at AQAU. PEOs are shared by the college; no program may change one on its own.",
	sections: [
		{
			title: "Section 1: College Information and F37 Submissions",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "section1.college",
							label: "College",
							readOnly: true,
							source: `${ASSESSMENT_CALENDAR} · College / Department`,
						},
						{
							key: "section1.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · Academic Year`,
						},
						{
							key: "section1.dean",
							label: "Dean",
							readOnly: true,
							source: `${RUBRIC_REGISTRY} · Dean`,
						},
						{
							key: "section1.preparedOn",
							label: "Prepared On",
							format: "date",
						},
					],
				},
				{
					type: "table",
					table: {
						title: "Program PAC Validation Submissions",
						path: "section1.programSubmissions",
						editable: true,
						columns: [
							{
								key: "program",
								label: "Program",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · Program code`,
							},
							{
								key: "title",
								label: "Title",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · Program Title`,
							},
							{
								key: "meetingDate",
								label: "PAC Meeting Date",
								format: "date",
								readOnly: true,
								source: `${PAC_VALIDATION} · Meeting date`,
							},
							{
								key: "membersRating",
								label: "Members Rating",
								readOnly: true,
								source: `${PAC_VALIDATION} · Members present`,
							},
							{
								key: "quorumMet",
								label: "Quorum?",
								format: "yesNo",
								readOnly: true,
								source: `${PAC_VALIDATION} · Quorum`,
							},
							{
								key: "receivedByDean",
								label: "Received by Dean?",
								format: "yesNo",
							},
							{
								key: "receivedByDeanDate",
								label: "Date Received by Dean",
								format: "date",
							},
						],
						filedColumns: [
							{ key: "program", label: "Program" },
							{ key: "title", label: "Title" },
							{ key: "meetingDate", label: "F37 Meeting Date" },
							{ key: "membersRating", label: "Members Rating" },
							{ key: "quorumMet", label: "Quorum?" },
							{ key: "receivedByDean", label: "F37 Received by Dean" },
							{ key: "receivedByDeanDate", label: "Date Received by Dean" },
						],
						emptyText: "No program PAC records received",
					},
				},
			],
		},
		{
			title: "Section 2: Computation and Decision Guide",
			blocks: [
				{
					type: "note",
					text: "College % = pooled (n₄+n₅) ÷ pooled N × 100. Pool counts; do not average program percentages.",
				},
				{
					type: "table",
					table: {
						columns: [
							{ key: "recommendation", label: "Program PAC Recommendations" },
							{ key: "result", label: "College Result" },
						],
						staticRows: [
							{
								recommendation: 'All "Retain"',
								result: "Retain; no review",
							},
							{
								recommendation: 'Any "Revise wording"',
								result: "College review; applies to all programs",
							},
							{
								recommendation: 'Any "Replace/remove"',
								result: "College review; consult all PACs",
							},
							{
								recommendation: "New PEO proposed",
								result: "Listed in Section 4.3",
							},
						],
					},
				},
			],
		},
		{
			title: "Section 3: PEO-by-PEO Consolidation (block per PEO 1–5)",
			description: "One block per PEO, including a COLLEGE pooled row.",
			blocks: [
				{
					type: "table",
					table: {
						path: "section3.peoConsolidation",
						editable: true,
						addable: true,
						removable: true,
						groupBy: "peoCode",
						groupLabels: {
							PEO1: "PEO 1",
							PEO2: "PEO 2",
							PEO3: "PEO 3",
							PEO4: "PEO 4",
							PEO5: "PEO 5",
						},
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: false,
								options: ["PEO1", "PEO2", "PEO3", "PEO4", "PEO5"],
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "statement",
								label: "PEO Statement",
								readOnly: false,
								multiline: true,
								source: `${PROGRAM_OUTCOMES} · PEO statement`,
							},
							{
								key: "program",
								label: "Program",
								readOnly: false,
								source: `${COLLEGE_PAC_SUMMARY} · Section 1`,
							},
							{
								key: "relevanceRating45Count",
								label: "Relevance 4–5 Count",
								tooltip: "(Count of 4=Agree & 5=Strongly Agree) ÷ N × 100",
								format: "integer",
								readOnly: false,
								source: `${PAC_VALIDATION} · Relevance count`,
							},
							{
								key: "relevanceRatedCount",
								label: "Relevance Ratings (N)",
								tooltip: "Valid Relevance ratings excluding N/A",
								format: "integer",
								readOnly: false,
								source: `${PAC_VALIDATION} · Ratings excl. N/A`,
							},
							{
								key: "relevancePct",
								label: "Relevance %",
								tooltip: "(Relevance 4–5 Count) ÷ N × 100",
								format: "percent",
								readOnly: true,
								source: `${PAC_VALIDATION} · Relevance %`,
							},
							{
								key: "attainmentRating45Count",
								label: "Attainment 4–5 Count",
								tooltip: "(Count of 4=Agree & 5=Strongly Agree) for Attainment",
								format: "integer",
								readOnly: false,
								source: `${PAC_VALIDATION} · Attainment count`,
							},
							{
								key: "attainmentRatedCount",
								label: "Attainment Ratings (N)",
								tooltip: "Valid Attainment ratings excluding N/A",
								format: "integer",
								readOnly: false,
								source: `${PAC_VALIDATION} · Ratings excl. N/A`,
							},
							{
								key: "attainmentPct",
								label: "Attainment %",
								tooltip: "(Attainment 4–5 Count) ÷ N × 100",
								format: "percent",
								readOnly: true,
								source: `${PAC_VALIDATION} · Attainment %`,
							},
							{
								key: "recommendation",
								label: "Recommendation",
								readOnly: false,
								options: ["Retain", "Revise wording", "Replace/remove"],
								source: `${PAC_VALIDATION} · PAC recommendation`,
							},
							{
								key: "revisionRemarks",
								label: "Revision / Remarks",
								readOnly: false,
								multiline: true,
								source: `${PAC_VALIDATION} · Revision / remarks`,
							},
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO" },
							{ key: "statement", label: "PEO Statement" },
							{ key: "program", label: "Program" },
							{ key: "relevanceRating45Count", label: "R n₄+n₅" },
							{ key: "relevanceRatedCount", label: "R N" },
							{ key: "relevancePct", label: "R %", format: "percent" },
							{ key: "attainmentRating45Count", label: "A n₄+n₅" },
							{ key: "attainmentRatedCount", label: "A N" },
							{ key: "attainmentPct", label: "A %", format: "percent" },
							{ key: "recommendation", label: "Recommendation" },
							{ key: "revisionRemarks", label: "Revision / Remarks" },
						],
						emptyText: "No PEO consolidation recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "section3.collegeRetainCount",
							label: "COLLEGE: Retain",
							readOnly: true,
							source: `${COLLEGE_PAC_SUMMARY} · Section 3 pooled rows`,
						},
						{
							key: "section3.collegeReviseCount",
							label: "COLLEGE: Revise",
							readOnly: true,
							source: `${COLLEGE_PAC_SUMMARY} · Section 3 pooled rows`,
						},
						{
							key: "section3.collegeReplaceCount",
							label: "COLLEGE: Replace",
							readOnly: true,
							source: `${COLLEGE_PAC_SUMMARY} · Section 3 pooled rows`,
						},
						{
							key: "section3.collegeReviewRequired",
							label: "College Review Required?",
							format: "yesNo",
							readOnly: true,
							source: `${COLLEGE_PAC_SUMMARY} · Section 2 decision guide`,
						},
					],
				},
			],
		},
		{
			title: "Section 4: College Summary",
			blocks: [
				{
					type: "table",
					table: {
						title: "4.1 Relevance & Attainment (% Agree + Strongly Agree)",
						path: "section4.attainmentSummary",
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "program",
								label: "Program",
								readOnly: true,
								source: `${COLLEGE_PAC_SUMMARY} · Section 1`,
							},
							{
								key: "programRelevancePct",
								label: "Program Relevance %",
								tooltip: "(Count of 4 & 5) ÷ N × 100",
								format: "percent",
								readOnly: true,
								source: `${COLLEGE_PAC_SUMMARY} · Section 3`,
							},
							{
								key: "programAttainmentPct",
								label: "Program Attainment %",
								tooltip: "(Count of 4 & 5) ÷ N × 100",
								format: "percent",
								readOnly: true,
								source: `${COLLEGE_PAC_SUMMARY} · Section 3`,
							},
							{
								key: "collegeRelevancePct",
								label: "College Relevance % (Pooled)",
								tooltip: "Σ(Program R 4–5 Count) ÷ Σ(Program R N) × 100",
								format: "percent",
								readOnly: true,
								source: `${COLLEGE_PAC_SUMMARY} · Section 3 COLLEGE pooled`,
							},
							{
								key: "collegeAttainmentPct",
								label: "College Attainment % (Pooled)",
								tooltip: "Σ(Program A 4–5 Count) ÷ Σ(Program A N) × 100",
								format: "percent",
								readOnly: true,
								source: `${COLLEGE_PAC_SUMMARY} · Section 3 COLLEGE pooled`,
							},
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO" },
							{ key: "program", label: "Program" },
							{
								key: "programRelevancePct",
								label: "Program R %",
								format: "percent",
							},
							{
								key: "programAttainmentPct",
								label: "Program A %",
								format: "percent",
							},
							{
								key: "collegeRelevancePct",
								label: "College R %",
								format: "percent",
							},
							{
								key: "collegeAttainmentPct",
								label: "College A %",
								format: "percent",
							},
						],
						emptyText: "No college attainment summary recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "4.2 Recommendations",
						path: "section4.recommendationSummary",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: false,
								options: ["PEO1", "PEO2", "PEO3", "PEO4", "PEO5"],
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "programRecommendations",
								label: "Program Recommendations",
								tooltip:
									"Retain (R), Revise/Reword (RW), or Replace/Remove (X)",
								readOnly: false,
								source: `${PAC_VALIDATION} · PAC recommendation`,
							},
							{
								key: "retainCount",
								label: "No. Retain",
								format: "integer",
								readOnly: false,
								source: `${COLLEGE_PAC_SUMMARY} · Section 3`,
							},
							{
								key: "reviseOrReplaceCount",
								label: "No. Revise / Replace",
								format: "integer",
								readOnly: false,
								source: `${COLLEGE_PAC_SUMMARY} · Section 3`,
							},
							{
								key: "toReview",
								label: "To Review?",
								format: "yesNo",
								readOnly: false,
								source: `${COLLEGE_PAC_SUMMARY} · Section 2 decision guide`,
							},
						],
						filedColumns: [
							{ key: "peoCode", label: "PEO" },
							{
								key: "programRecommendations",
								label: "Program Recommendations (R / RW / X)",
							},
							{ key: "retainCount", label: "No. Retain" },
							{ key: "reviseOrReplaceCount", label: "No. Revise / Replace" },
							{ key: "toReview", label: "To Review?", format: "yesNo" },
						],
						emptyText: "No recommendation summary recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "4.3 New PEOs",
						path: "section4.newPeos",
						editable: true,
						columns: [
							{
								key: "program",
								label: "Program",
								readOnly: true,
								source: `${COLLEGE_PAC_SUMMARY} · Section 1`,
							},
							{
								key: "proposedPeo",
								label: "Proposed PEO",
								readOnly: true,
								source: `${PAC_VALIDATION} · New PEO proposed`,
							},
							{
								key: "reason",
								label: "Reason",
								readOnly: true,
								source: `${PAC_VALIDATION} · Reason for new PEO`,
							},
							{
								key: "collegeAction",
								label: "College Action",
								options: ["Adopt", "Study", "Not adopted"],
							},
						],
						emptyText: "No new PEOs proposed",
					},
				},
			],
		},
		{
			title: "Section 5: College-Level Endorsement and Approval",
			blocks: [
				{
					type: "table",
					table: {
						path: "section5.endorsement",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{
								key: "peoCode",
								label: "PEO",
								readOnly: false,
								options: ["PEO1", "PEO2", "PEO3", "PEO4", "PEO5"],
								source: `${PROGRAM_OUTCOMES} · PEO code`,
							},
							{
								key: "collegeDecision",
								label: "College Decision",
								readOnly: false,
								options: ["Retain", "Revise wording", "Replace/remove"],
								source: `${COLLEGE_PAC_SUMMARY} · Section 3 COLLEGE decision`,
							},
							{
								key: "approvedStatement",
								label: "Approved Statement (if changed)",
								readOnly: false,
								multiline: true,
								source: `${COLLEGE_PAC_SUMMARY} · Approved college PEO statement`,
							},
							{
								key: "basis",
								label: "Basis",
								readOnly: false,
								multiline: true,
								source: `${COLLEGE_PAC_SUMMARY} · Sections 3–4`,
							},
							{ key: "effectiveAcademicYear", label: "Effective AY" },
							{
								key: "approvalRoute",
								label: "Approval Route",
								multiline: true,
							},
						],
						emptyText: "No college endorsement recorded",
					},
				},
				{
					type: "note",
					text: "Approval route: College Curriculum Committee; concerned AVP and VPAA; School President. Once approved, update the canonical PEO statement and the PEO directory.",
				},
				{
					type: "fields",
					fields: [
						{
							key: "section5.programSpecificConcernsAndActions",
							label: "Program-Specific Concerns and Actions",
							multiline: true,
						},
					],
				},
			],
			signatures: [
				{ role: "Prepared by (College Dean)", nameKey: "signatures.dean" },
				{
					role: "Endorsed by (College Curriculum Committee Chair)",
					nameKey: "signatures.curriculumCommitteeChair",
				},
				{
					role: "Endorsed by (Concerned AVP and VPAA)",
					nameKey: "signatures.avpVpaa",
				},
				{
					role: "Approved by (School President)",
					nameKey: "signatures.president",
				},
			],
		},
	],
};

/** Systemic Gap Report. */
export const systemicGapReportLayout: FormLayout = {
	title: "Systemic Gap Report (PLO or PEO)",
	metadata: [
		{ label: "Phase", value: "ESCALATION" },
		{ label: "Deadline", value: "Within 30 days, cannot be deferred" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: "Up to VPAA (decision). Not to the President on this form.",
	purpose:
		"The Program Chair prepares the report within 10 working days and the Dean submits within 30 days; PAC and VPAA review and decide, with a copy to AQAU. Document a persistent PLO or PEO gap, verify its three-cycle evidence, identify the structural root cause and outline a CAPA Plan.",
	sections: [
		{
			title: "Section A: Identification",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · Program Title`,
						},
						{
							key: "header.academicYear",
							label: "Academic Year",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · Academic Year`,
						},
						{
							key: "header.dean",
							label: "Dean",
							readOnly: true,
							source: `${RUBRIC_REGISTRY} · Dean`,
						},
						{
							key: "header.programChair",
							label: "Program Chair",
							readOnly: true,
							source: `${ASSESSMENT_CALENDAR} · Program Chair`,
						},
						{
							key: "header.gapType",
							label: "Type",
							options: ["PLO", "PEO"],
						},
						{
							key: "header.ploCodesWithGap",
							label: "PLO Codes With Gap",
							readOnly: true,
							source: `${PLO_GAP_ANALYSIS} · PLOs with persistent gaps`,
						},
						{
							key: "header.codeStatement",
							label: "PEO Code / Statement",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · PEO statement`,
						},
						{
							key: "header.sharedPeo",
							label: "Shared PEO?",
							format: "yesNo",
							readOnly: true,
							source: `${COLLEGE_PAC_SUMMARY} · Shared college PEO rule`,
						},
						{
							key: "header.yearLevelCohorts",
							label: "Level / Cohorts",
							readOnly: true,
							source: `${PLO_GAP_ANALYSIS} and ${COHORT_TRACKING} · Cohorts`,
						},
						{
							key: "header.cycleCountBelowBenchmark",
							label: "Cycles Below Benchmark",
							readOnly: true,
							source: `${PLO_GAP_ANALYSIS}, ${CLOSING_THE_LOOP} and ${PEO_REPORT} · Consecutive NOT MET`,
						},
						{
							key: "header.ayFirstFailure",
							label: "Academic Year of First Failure",
							readOnly: true,
							source: `${PLO_GAP_ANALYSIS} · Consecutive NOT MET history`,
						},
						{
							key: "header.aySecondFailure",
							label: "Academic Year of Second Failure",
							readOnly: true,
							source: `${PLO_GAP_ANALYSIS} · Consecutive NOT MET history`,
						},
						{
							key: "header.ayThirdFailure",
							label: "Academic Year of Third Failure",
							readOnly: true,
							source: `${PLO_GAP_ANALYSIS} · Consecutive NOT MET history`,
						},
						{
							key: "header.dateTriggerIdentified",
							label: "Date Identified",
							format: "date",
						},
						{
							key: "header.dueDate",
							label: "Due Date",
							format: "date",
						},
						{
							key: "header.dateSubmitted",
							label: "Date Submitted",
							format: "date",
						},
						{
							key: "header.submittedOnTime",
							label: "Submitted On Time?",
							format: "yesNo",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Submitted date vs due date`,
						},
					],
				},
				{
					type: "checklist",
					items: [
						{
							key: "sectionA.triggerVerification.sameItem",
							label: "Same PLO or PEO in consecutive cycles",
						},
						{
							key: "sectionA.triggerVerification.filedReports",
							label: "Values come from filed reports",
						},
						{
							key: "sectionA.triggerVerification.priorCqiAndLoopRecords",
							label:
								"Earlier failures have CQI Action Plan and Closing-the-Loop records",
							source: `${CQI_ACTION_PLAN} and ${CLOSING_THE_LOOP}`,
						},
					],
				},
			],
		},
		{
			title: "Section B: Three-Cycle Evidence",
			blocks: [
				{
					type: "table",
					table: {
						title: "Three-Cycle Evidence",
						path: "cycleRows",
						columns: [
							{
								key: "ayCycle",
								label: "Cycle / AY",
								readOnly: true,
								source: `${COHORT_TRACKING} · Academic-year cycle`,
							},
							{
								key: "cohort",
								label: "Cohort",
								readOnly: true,
								source: `${COHORT_TRACKING} · Cohort`,
							},
							{
								key: "ploAttainmentPct",
								label: "PLO Attainment / Direct PEO Rate",
								format: "percent",
								readOnly: true,
								source: `${PLO_SUMMARY}, ${COHORT_TRACKING} or ${PEO_REPORT} · Attainment`,
							},
							{
								key: "compositePct",
								label: "Composite (PEO only)",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Composite attainment`,
							},
							{
								key: "benchmarkPct",
								label: "Benchmark",
								format: "percent",
								readOnly: true,
								source: `${SYSTEMIC_GAP_REPORT} · 70% benchmark`,
							},
							{
								key: "gapPct",
								label: "Gap",
								format: "percent",
								readOnly: true,
								source: `${SYSTEMIC_GAP_REPORT} · Benchmark − attainment`,
							},
							{
								key: "status",
								label: "Status",
								readOnly: true,
								source: `${SYSTEMIC_GAP_REPORT} · NOT MET trigger status`,
							},
							{
								key: "cqiEntryNo",
								label: "CQI Entry No.",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Entry number`,
							},
							{
								key: "interventionsImplemented",
								label: "Interventions",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Specific intervention`,
							},
							{
								key: "implementationStatus",
								label: "Implemented?",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Implementation status`,
							},
							{
								key: "loopStatus",
								label: "Loop Status",
								readOnly: true,
								source: `${CLOSING_THE_LOOP} · Loop status`,
							},
						],
						filedColumns: [
							{ key: "ayCycle", label: "Cycle / AY" },
							{ key: "cohort", label: "Cohort" },
							{
								key: "ploAttainmentPct",
								label: "PLO Att or Direct PEO %",
								format: "percent",
							},
							{ key: "compositePct", label: "Composite %", format: "percent" },
							{ key: "benchmarkPct", label: "Benchmark %", format: "percent" },
							{ key: "gapPct", label: "Gap" },
							{ key: "status", label: "Status" },
							{ key: "cqiEntryNo", label: "F28 No." },
							{ key: "interventionsImplemented", label: "Interventions" },
							{ key: "implementationStatus", label: "Implemented?" },
							{ key: "loopStatus", label: "Loop Status" },
						],
						emptyText: "No three-cycle evidence recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "sectionB.attainmentChangeC1ToC3",
							label: "Change C1 → C3",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Cycle 3 − cycle 1`,
						},
						{
							key: "sectionB.pattern",
							label: "Pattern",
							options: ["Widening", "Unchanged", "Narrowing"],
						},
					],
				},
				{
					type: "table",
					table: {
						title: "PLO Only — CLOs Driving the Gap",
						path: "sectionB.ploCloDrivers",
						editable: true,
						columns: [
							{
								key: "courseClo",
								label: "Course – CLO",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Course – CLO`,
							},
							{
								key: "faculty",
								label: "Faculty",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Faculty`,
							},
							{
								key: "cycle1Pct",
								label: "C1 %",
								format: "percent",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Cycle 1 weighted average`,
							},
							{
								key: "cycle2Pct",
								label: "C2 %",
								format: "percent",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Cycle 2 weighted average`,
							},
							{
								key: "cycle3Pct",
								label: "C3 %",
								format: "percent",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Cycle 3 weighted average`,
							},
							{
								key: "below70AllCycles",
								label: "Below 70% in All 3?",
								format: "yesNo",
								readOnly: true,
								source: `${SYSTEMIC_GAP_REPORT} · Three-cycle check`,
							},
							{ key: "remarks", label: "Remarks", multiline: true },
						],
						emptyText: "No driving CLO evidence recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "sectionB.studentsBelowThresholdPerCycle",
							label: "Students Below Threshold per Cycle",
						},
						{ key: "sectionB.cohortSize", label: "Cohort Size" },
					],
				},
				{
					type: "table",
					table: {
						title: "PEO Only — Indicator Evidence",
						path: "sectionB.peoIndicators",
						columns: [
							{
								key: "indicator",
								label: "Indicator",
								readOnly: true,
								source: `${PEO_REPORT} · Direct and perceived indicators`,
							},
							{
								key: "cycle1Pct",
								label: "C1 %",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Cycle 1`,
							},
							{
								key: "cycle2Pct",
								label: "C2 %",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Cycle 2`,
							},
							{
								key: "cycle3Pct",
								label: "C3 %",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Cycle 3`,
							},
							{
								key: "change",
								label: "Change",
								readOnly: true,
								source: `${SYSTEMIC_GAP_REPORT} · C3 − C1`,
							},
							{
								key: "source",
								label: "Source",
								readOnly: true,
								source: `${ALUMNI_TRACER}, ${PEO_REPORT} and ${PAC_VALIDATION}`,
							},
						],
						emptyText: "No PEO indicator evidence recorded",
					},
				},
				{
					type: "note",
					text: "PEO indicators: employment; licensure; advancement; direct rate; perceived attainment; PAC relevance.",
				},
				{
					type: "table",
					table: {
						title: "PEO Only — Mapped PLOs",
						path: "sectionB.mappedPlos",
						editable: true,
						columns: [
							{
								key: "ploCode",
								label: "Mapped PLO",
								readOnly: true,
								source: `${PLO_PEO_MATRIX} · PLOs mapped to the PEO`,
							},
							{
								key: "statement",
								label: "Statement",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · PLO statement`,
							},
							{
								key: "alignment",
								label: "Alignment (3 / 2 / 1)",
								readOnly: true,
								source: `${PLO_PEO_MATRIX} · H=3, M=2, L=1`,
							},
							{
								key: "latestStatus",
								label: "Latest Status",
								readOnly: true,
								source: `${PLO_SUMMARY} · Status`,
							},
							{ key: "remarks", label: "Remarks", multiline: true },
						],
						emptyText: "No mapped PLOs recorded",
					},
				},
				{
					type: "fields",
					fields: [
						{
							key: "evidenceNarrative",
							label: "Evidence Narrative",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Section C: Root Cause and Structural Response",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "rootCauseCategory",
							label: "Primary Root-Cause Category",
							options: ROOT_CAUSE_OPTIONS,
						},
						{
							key: "rootCauseAnalysis",
							label: "Primary Root Cause Statement",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						path: "sectionC.rootCauseCategories",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 6,
						addLabel: "Add root-cause category",
						columns: [
							{
								key: "category",
								label: "Root-Cause Category (1–6)",
								options: ROOT_CAUSE_OPTIONS,
								source: `${CQI_ACTION_PLAN} · Category guide`,
							},
							{ key: "primary", label: "Primary", format: "yesNo" },
							{
								key: "contributing",
								label: "Contributing",
								format: "yesNo",
							},
							{
								key: "evidence",
								label: "Evidence",
								multiline: true,
								source: `${PLO_GAP_ANALYSIS} and ${CQI_ACTION_PLAN}`,
							},
						],
						emptyText: "No root-cause categories recorded",
					},
				},
				{
					type: "checklist",
					items: [
						{
							key: "sectionC.cqiInsufficient.notImplemented",
							label: "CQI not implemented",
						},
						{
							key: "sectionC.cqiInsufficient.missedRootCause",
							label: "CQI missed the root cause",
						},
						{
							key: "sectionC.cqiInsufficient.tooSmallInScope",
							label: "CQI too small in scope",
						},
						{
							key: "sectionC.cqiInsufficient.notEnoughTime",
							label: "Not enough time",
						},
						{
							key: "sectionC.cqiInsufficient.lackOfResources",
							label: "Lack of resources",
						},
						{
							key: "sectionC.cqiInsufficient.invalidAssessmentTools",
							label: "Invalid assessment tools",
						},
						{
							key: "sectionC.cqiInsufficient.curriculumStructure",
							label: "Curriculum structure",
						},
						{
							key: "sectionC.cqiInsufficient.other",
							label: "Other reason CQI was insufficient",
						},
					],
				},
				{
					type: "fields",
					fields: [
						{
							key: "sectionC.otherCqiInsufficiencyReason",
							label: "Other CQI Insufficiency Reason",
						},
						{
							key: "recommendedStructuralResponse",
							label: "Specific Structural Action",
							multiline: true,
						},
					],
				},
				{
					type: "checklist",
					items: [
						{
							key: "sectionC.structuralIntervention.curriculumRevision",
							label: "Curriculum revision",
						},
						{
							key: "sectionC.structuralIntervention.facultyDevelopment",
							label: "Faculty development",
						},
						{
							key: "sectionC.structuralIntervention.resourceReallocation",
							label: "Resource reallocation",
						},
						{
							key: "sectionC.structuralIntervention.externalConsultation",
							label: "External consultation",
						},
						{
							key: "sectionC.structuralIntervention.assessmentRedesign",
							label: "Assessment redesign",
						},
						{
							key: "sectionC.structuralIntervention.peoPloRevision",
							label: "PEO / PLO revision",
						},
						{
							key: "sectionC.structuralIntervention.industrySupport",
							label: "Industry / placement / licensure support",
						},
						{
							key: "sectionC.structuralIntervention.other",
							label: "Other structural intervention",
						},
					],
				},
				{
					type: "fields",
					fields: [
						{
							key: "sectionC.otherStructuralIntervention",
							label: "Other Structural Intervention",
						},
						{
							key: "capaPlanOutline",
							label: "CAPA Outline Summary",
							multiline: true,
						},
						{
							key: "sectionC.reassessmentCheckpoint",
							label: "Re-assessment Checkpoint",
						},
					],
				},
				{
					type: "table",
					table: {
						title: "Structural Intervention",
						path: "sectionC.structuralResponseRows",
						editable: true,
						addable: true,
						removable: true,
						columns: [
							{
								key: "structuralIntervention",
								label: "Structural Intervention",
								multiline: true,
							},
							{
								key: "specificAction",
								label: "Specific Action",
								multiline: true,
							},
						],
					},
				},
				{
					type: "table",
					table: {
						title: "CAPA Outline",
						path: "sectionC.capaOutline",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 5,
						addLabel: "Add CAPA milestone",
						columns: [
							{ key: "no", label: "No. (1–5)", readOnly: true },
							{ key: "milestone", label: "Milestone", multiline: true },
							{ key: "seniorLeader", label: "Senior Leader" },
							{
								key: "startDate",
								label: "Start",
								format: "date",
							},
							{ key: "endDate", label: "End", format: "date" },
							{ key: "kpiEvidence", label: "KPI / Evidence", multiline: true },
							{
								key: "status",
								label: "Status",
								options: ["Planned", "Ongoing", "Done"],
							},
						],
						filedColumns: [
							{ key: "no", label: "No. (1–5)" },
							{ key: "milestone", label: "Milestone" },
							{ key: "seniorLeader", label: "Senior Leader" },
							{ key: "startDate", label: "Start" },
							{ key: "endDate", label: "End" },
							{ key: "kpiEvidence", label: "KPI / Evidence" },
							{ key: "status", label: "Status" },
						],
						emptyText: "No CAPA outline milestones recorded",
					},
				},
				{
					type: "note",
					text: "Closure criterion: benchmark met for 2+ consecutive cycles.",
				},
			],
		},
		{
			title: "Section D: PAC Review and VPAA Decision",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "sectionD.pacObservations",
							label: "PAC Observations",
							multiline: true,
						},
						{
							key: "sectionD.pacObservationDate",
							label: "PAC Observation Date",
							format: "date",
						},
						{
							key: "sectionD.vpaaDecision",
							label: "VPAA Decision",
							options: [
								"Approved",
								"Approved with modifications",
								"Returned to Dean",
							],
						},
						{
							key: "sectionD.resubmitBy",
							label: "Resubmit By",
							format: "date",
						},
						{
							key: "sectionD.vpaaInstructions",
							label: "VPAA Instructions",
							multiline: true,
						},
					],
				},
			],
		},
		{
			title: "Section E: Submission and Acknowledgment",
			signatures: [
				{
					role: "Prepared by (Program Chair) / Submitted by (Dean)",
					nameKey: "signatures.programChair",
					secondaryNameKey: "signatures.dean",
					secondaryLabel: "Submitted by (Dean)",
				},
				{
					role: "Received by (PAC / Advisory Board Chair)",
					nameKey: "signatures.pacChair",
				},
				{ role: "Received by (VPAA)", nameKey: "signatures.vpaa" },
				{ role: "Copy Received by (AQAU)", nameKey: "signatures.aqau" },
			],
		},
	],
};

/** Corrective and Preventive Action (CAPA) Plan. */
export const capaPlanLayout: FormLayout = {
	title: "Corrective and Preventive Action (CAPA) Plan",
	metadata: [
		{ label: "Phase", value: "ESCALATION" },
		{ label: "Evidence", value: "Direct" },
		{ label: "Deadline", value: "Before next AY opens" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: "VPAA approves; School President notes at Management Review.",
	purpose:
		"Prepared by the Dean; AQAU monitors progress and reports it at every Management Review. Implement the structural response to an approved Systemic Gap Report under a senior leader, with VPAA approval and School President acknowledgment at Management Review.",
	sections: [
		{
			title: "Section A: CAPA Identification",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.capaNo",
							label: "CAPA No.",
							readOnly: true,
							source: `${CAPA_PLAN} · Canonical CAPA number`,
						},
						{
							key: "header.program",
							label: "Program",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · Program Title`,
						},
						{
							key: "header.gapType",
							label: "Type",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Gap type`,
						},
						{
							key: "header.ploCodes",
							label: "PLO Codes",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Codes`,
						},
						{
							key: "header.cohortCodes",
							label: "Cohorts",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Cohorts`,
						},
						{
							key: "header.systemicGapReportId",
							label: "Systemic Gap Report",
							source: `${SYSTEMIC_GAP_REPORT} · Approved source report`,
						},
						{
							key: "header.gapSubmittedDate",
							label: "Systemic Gap Report Date Submitted",
							format: "date",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Date submitted`,
						},
						{
							key: "header.vpaaApprovalDate",
							label: "VPAA Approval Date of Systemic Gap Report",
							format: "date",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · VPAA decision date`,
						},
						{
							key: "header.dean",
							label: "Dean",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Dean`,
						},
						{
							key: "header.sharedPeo",
							label: "Shared PEO?",
							format: "yesNo",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Shared PEO`,
						},
						{
							key: "header.startDate",
							label: "CAPA Start Date",
							format: "date",
						},
						{ key: "header.seniorLeaderOwner", label: "Senior Leader Owner" },
						{
							key: "header.expectedResolutionAy",
							label: "Expected Resolution AY",
						},
						{
							key: "header.aqauMonitoringFrequency",
							label: "AQAU Monitoring Frequency",
						},
						{ key: "header.budgetPhp", label: "Budget (PHP)" },
						{ key: "header.fundingSource", label: "Budget Source" },
					],
				},
			],
		},
		{
			title: "Section B: Baseline, Root Cause, Target",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "sectionB.triggerAttainmentPct",
							label: "Trigger Attainment",
							format: "percent",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Cycle 3 attainment`,
						},
						{
							key: "sectionB.benchmarkPct",
							label: "Benchmark",
							format: "percent",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Benchmark`,
						},
						{
							key: "sectionB.gapPct",
							label: "Gap",
							format: "percent",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Cycle 3 gap`,
						},
						{
							key: "sectionB.cyclesBelowBenchmark",
							label: "Cycles",
							options: ["3", "4", "5+"],
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Cycles below benchmark`,
						},
						{
							key: "sectionB.rootCause",
							label: "Root Cause",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Primary root cause`,
						},
						{
							key: "sectionB.rootCauseStatement",
							label: "Root Cause Statement",
							multiline: true,
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Primary root cause statement`,
						},
						{
							key: "sectionB.closureCriterion",
							label: "Closure Criterion",
							readOnly: true,
							source: `${SYSTEMIC_GAP_REPORT} · Benchmark met for 2+ consecutive cycles`,
						},
					],
				},
			],
		},
		{
			title: "Section C: Actions and Milestones",
			description:
				"The manual prints rows 1–6; the current backend and editor allow up to 8 actions.",
			blocks: [
				{
					type: "table",
					table: {
						path: "actions",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 8,
						addLabel: "Add action",
						columns: [
							{ key: "actionId", label: "#", readOnly: true },
							{
								key: "description",
								label: "CAPA Action",
								multiline: true,
								source: `${SYSTEMIC_GAP_REPORT} · Structural intervention / CAPA outline`,
							},
							{
								key: "correctivePreventive",
								label: "C / P",
								options: ["C", "P"],
							},
							{
								key: "interventionType",
								label: "Intervention Type",
								options: [
									"Curriculum",
									"Faculty Development",
									"Resources",
									"Consultation",
									"Policy",
									"Assessment",
									"Industry/Licensure",
								],
								source: `${SYSTEMIC_GAP_REPORT} · Structural intervention`,
							},
							{ key: "owner", label: "Named Owner" },
							{
								key: "resourcesBudget",
								label: "Resources / Budget",
								multiline: true,
							},
							{
								key: "startDate",
								label: "Start",
								format: "date",
								source: `${SYSTEMIC_GAP_REPORT} · CAPA outline start`,
							},
							{
								key: "targetCompletionDate",
								label: "Target",
								format: "date",
								source: `${SYSTEMIC_GAP_REPORT} · CAPA outline end`,
							},
							{
								key: "evidenceUrl",
								label: "Evidence / KPI",
								source: `${SYSTEMIC_GAP_REPORT} · KPI / evidence`,
							},
							{
								key: "progressPct",
								label: "Progress",
								format: "percent",
								source: `${CAPA_PLAN} · Action progress`,
							},
						],
						emptyText: "No CAPA actions recorded",
					},
				},
			],
		},
		{
			title: "Section D: Progress Monitoring (AQAU)",
			blocks: [
				{
					type: "table",
					table: {
						title: "Status Guide",
						columns: [
							{ key: "status", label: "Status" },
							{ key: "meaning", label: "Meaning" },
						],
						staticRows: [
							{
								status: "On Track",
								meaning: "Milestones on time; attainment improving",
							},
							{
								status: "At-Risk",
								meaning: "Overdue or not improving; Dean submits recovery plan",
							},
							{
								status: "Unresolved",
								meaning:
									"Actions done but still below benchmark; escalate to President",
							},
						],
					},
				},
				{
					type: "table",
					table: {
						title: "Progress Reviews",
						path: "progressReviews",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add progress review",
						columns: [
							{
								key: "reviewDate",
								label: "Review Date",
								format: "date",
							},
							{
								key: "reviewType",
								label: "Type",
								options: ["Semestral", "Management Review"],
							},
							{
								key: "ploAttainmentAtReview",
								label: "Attainment",
								format: "percent",
								readOnly: true,
								source: `${PLO_SUMMARY} or ${PEO_REPORT} · Latest attainment`,
							},
							{
								key: "gapPct",
								label: "Gap",
								format: "percent",
								readOnly: true,
								source: `${CAPA_PLAN} · Benchmark − attainment`,
							},
							{
								key: "actionsCompletedPct",
								label: "Actions Done",
								format: "percent",
								readOnly: true,
								source: `${CAPA_PLAN} · Done ÷ total actions`,
							},
							{
								key: "overdue",
								label: "Overdue",
								format: "yesNo",
								readOnly: true,
								source: `${CAPA_PLAN} · Actions past target date`,
							},
							{
								key: "status",
								label: "Status",
								readOnly: true,
								source: `${CAPA_PLAN} · Status guide`,
							},
							{ key: "aqauNotes", label: "AQAU Notes", multiline: true },
							{
								key: "reportedToPresident",
								label: "Reported to President?",
								format: "yesNo",
							},
						],
						filedColumns: [
							{ key: "reviewDate", label: "Review Date" },
							{ key: "reviewType", label: "Type" },
							{
								key: "ploAttainmentAtReview",
								label: "Attainment %",
								format: "percent",
							},
							{ key: "gapPct", label: "Gap" },
							{
								key: "actionsCompletedPct",
								label: "Actions Done %",
								format: "percent",
							},
							{ key: "overdue", label: "Overdue" },
							{ key: "status", label: "Status" },
							{ key: "aqauNotes", label: "AQAU Notes" },
							{ key: "reportedToPresident", label: "Reported to President?" },
						],
						emptyText: "No progress reviews recorded",
					},
				},
			],
		},
		{
			title: "Section E: Closure Declaration",
			blocks: [
				{
					type: "table",
					table: {
						path: "sectionE.postCapaCycles",
						columns: [
							{ key: "cycleNo", label: "Post-CAPA Cycle", readOnly: true },
							{
								key: "academicYear",
								label: "AY",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · Academic Year`,
							},
							{
								key: "attainmentPct",
								label: "Attainment / Direct",
								format: "percent",
								readOnly: true,
								source: `${PLO_SUMMARY} or ${PEO_REPORT} · Attainment`,
							},
							{
								key: "compositePct",
								label: "Composite",
								format: "percent",
								readOnly: true,
								source: `${PEO_REPORT} · Composite attainment`,
							},
							{
								key: "benchmarkPct",
								label: "Benchmark",
								format: "percent",
								readOnly: true,
								source: `${SYSTEMIC_GAP_REPORT} · Benchmark`,
							},
							{
								key: "marginPct",
								label: "Margin",
								format: "percent",
								readOnly: true,
								source: `${CAPA_PLAN} · Attainment − benchmark`,
							},
							{
								key: "status",
								label: "Status",
								readOnly: true,
								source: `${CAPA_PLAN} · MET / NOT MET`,
							},
							{
								key: "cohorts",
								label: "Cohorts",
								readOnly: true,
								source: `${PLO_GAP_ANALYSIS} · Cohorts`,
							},
						],
						filedColumns: [
							{ key: "cycleNo", label: "Post-CAPA Cycle" },
							{ key: "academicYear", label: "AY" },
							{
								key: "attainmentPct",
								label: "Att / Direct %",
								format: "percent",
							},
							{ key: "compositePct", label: "Composite %", format: "percent" },
							{ key: "benchmarkPct", label: "Benchmark %", format: "percent" },
							{ key: "marginPct", label: "Margin" },
							{ key: "status", label: "Status" },
							{ key: "cohorts", label: "Cohorts" },
						],
						emptyText: "No post-CAPA cycles recorded",
					},
				},
				{
					type: "checklist",
					items: [
						{
							key: "sectionE.closureConditions.actionsCompletedWithEvidence",
							label: "Actions completed with evidence",
						},
						{
							key: "sectionE.closureConditions.benchmarkMetTwoCycles",
							label: "Benchmark met for 2+ consecutive cycles",
						},
						{
							key: "sectionE.closureConditions.driversImproved",
							label: "Driving CLOs / indicators improved",
						},
						{
							key: "sectionE.closureConditions.preventiveActionsInPlace",
							label: "Preventive actions in place",
						},
						{
							key: "sectionE.closureConditions.loopClosed",
							label: "Closing-the-Loop status is CLOSED",
							source: CLOSING_THE_LOOP,
						},
					],
				},
				{
					type: "fields",
					fields: [
						{
							key: "closureDeclaration",
							label: "Declaration Narrative",
							multiline: true,
						},
						{
							key: "sectionE.resolution",
							label: "Resolution",
							options: ["Resolved, CAPA Closed", "Not Yet Resolved"],
						},
						{
							key: "sectionE.closedDate",
							label: "CAPA Closed Date",
							format: "date",
						},
						{
							key: "sectionE.nextReview",
							label: "Next Review",
							format: "date",
						},
						{
							key: "benchmarkSustainedCycles",
							label: "Benchmark Sustained Cycles",
							readOnly: true,
							source: `${CAPA_PLAN} · Post-CAPA cycle count`,
						},
					],
				},
			],
		},
		{
			title: "Section F: Approval and Acknowledgment",
			signatures: [
				{ role: "Prepared by (Dean)", nameKey: "signatures.dean" },
				{ role: "Approved by (VPAA)", nameKey: "signatures.vpaa" },
				{ role: "Received by (AQAU)", nameKey: "signatures.aqau" },
				{
					role: "Noted by (President, at Management Review)",
					nameKey: "signatures.president",
				},
			],
		},
	],
};

/** Institutional Management Review Records. */
export const institutionalReviewLayout: FormLayout = {
	title: "Institutional Management Review Records",
	metadata: [
		{ label: "Phase", value: "ESCALATION / ACT" },
		{ label: "Deadline", value: "July 15 each AY" },
		{ label: "Retention", value: "Permanent" },
	],
	approval: "**Up to School President** (approves).",
	purpose:
		"Prepared by the QA Director / VPAA and approved by the School President; copies go to all Deans and AQAU. Review prior decisions, program assessment and CQI completion, monitor institutional statements and quality indicators, and record decisions, priorities and accountable actions.",
	sections: [
		{
			title: "Section A: Meeting Details",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "header.meetingDate",
							label: "Date",
							format: "date",
						},
						{ key: "header.venueMode", label: "Venue / Mode" },
						{ key: "header.presidedBy", label: "Presiding (VPAA)" },
						{ key: "header.schoolPresident", label: "School President" },
						{ key: "header.qaDirector", label: "QA Director" },
						{
							key: "header.academicYear",
							label: "AY Reviewed",
							readOnly: true,
							source: `${PROGRAM_OUTCOMES} · Academic Year`,
						},
						{ key: "header.deansPresent", label: "Deans Present" },
						{
							key: "header.allDeansPresent",
							label: "All Deans Present?",
							format: "yesNo",
						},
						{ key: "header.deansExcused", label: "Deans Excused" },
						{ key: "header.deansAbsent", label: "Deans Absent" },
					],
				},
				{
					type: "table",
					table: {
						title: "Attendance",
						path: "sectionA.attendance",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 7,
						addLabel: "Add attendee",
						columns: [
							{ key: "no", label: "No.", readOnly: true },
							{ key: "name", label: "Name" },
							{ key: "designationCollege", label: "Designation / College" },
							{
								key: "attendance",
								label: "Attendance",
								options: ["Present", "Excused", "Absent"],
							},
							{ key: "signature", label: "Signature" },
						],
						emptyText: "No attendance recorded",
					},
				},
			],
		},
		{
			title: "Section A2: Follow-Up on Previous Decisions",
			blocks: [
				{
					type: "table",
					table: {
						path: "sectionA2.previousDecisions",
						editable: true,
						columns: [
							{
								key: "decisionNo",
								label: "Decision No.",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Prior action register`,
							},
							{
								key: "item",
								label: "Item",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Prior decision`,
							},
							{
								key: "responsible",
								label: "Responsible",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Prior action register`,
							},
							{
								key: "dueDate",
								label: "Due",
								format: "date",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Prior action register`,
							},
							{
								key: "status",
								label: "Status",
								options: ["Done", "Ongoing", "Not done"],
							},
							{ key: "remarks", label: "Remarks", multiline: true },
						],
						filedColumns: [
							{ key: "decisionNo", label: "Decision No." },
							{ key: "item", label: "Item" },
							{ key: "responsible", label: "Responsible" },
							{ key: "dueDate", label: "Due" },
							{ key: "status", label: "Status (☐Done ☐Ongoing ☐Not done)" },
							{ key: "remarks", label: "Remarks" },
						],
						emptyText: "No previous decisions recorded",
					},
				},
			],
		},
		{
			title: "Section B: Program APAR Review Summary",
			blocks: [
				{
					type: "table",
					table: {
						path: "programReviews",
						editable: true,
						columns: [
							{
								key: "college",
								label: "College",
								readOnly: true,
								source: `${ASSESSMENT_CALENDAR} and ${COLLEGE_PAC_SUMMARY} · College`,
							},
							{
								key: "programCode",
								label: "Program",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · Program code`,
							},
							{
								key: "programName",
								label: "Program Title",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · Program Title`,
							},
							{
								key: "overallPloAttainmentPct",
								label: "PLO Attainment",
								format: "percent",
								readOnly: true,
								source: `${ANNUAL_PROGRAM_REPORT} · Program average`,
							},
							{
								key: "plosMet",
								label: "PLOs MET",
								readOnly: true,
								source: `${ANNUAL_PROGRAM_REPORT} · PLOs MET`,
							},
							{
								key: "peosMet",
								label: "PEOs MET",
								readOnly: true,
								source: `${PEO_REPORT} · PEO status`,
							},
							{
								key: "aparSubmittedByJune30",
								label: "APAR by June 30?",
								format: "yesNo",
								readOnly: true,
								source: `${ANNUAL_PROGRAM_REPORT} · Submission date`,
							},
							{
								key: "aparComplete",
								label: "APAR Complete?",
								format: "yesNo",
								readOnly: true,
								source: `${ANNUAL_PROGRAM_REPORT} · Completion`,
							},
							{
								key: "ctlSubmitted",
								label: "CTL Submitted?",
								format: "yesNo",
								readOnly: true,
								source: `${CLOSING_THE_LOOP} · Submission`,
							},
							{
								key: "ctlClosurePct",
								label: "CTL Closure",
								format: "percent",
								readOnly: true,
								source: `${CLOSING_THE_LOOP} · Closure rate`,
							},
							{
								key: "systemicGapReported",
								label: "Systemic Gap Reported?",
								format: "yesNo",
								readOnly: true,
								source: `${SYSTEMIC_GAP_REPORT} · Submission`,
							},
							{
								key: "activeCapa",
								label: "Active CAPA",
								readOnly: true,
								source: `${CAPA_PLAN} · CAPA number / status`,
							},
							{
								key: "surveysAtLeast60Pct",
								label: "Surveys ≥60%?",
								format: "yesNo",
								readOnly: true,
								source: `${ANNUAL_PROGRAM_REPORT} · Survey response`,
							},
							{
								key: "priorityNotes",
								label: "Notes",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "college", label: "College" },
							{ key: "programCode", label: "Program" },
							{ key: "programName", label: "Program Title" },
							{
								key: "overallPloAttainmentPct",
								label: "PLO Att %",
								format: "percent",
							},
							{ key: "plosMet", label: "PLOs MET" },
							{ key: "peosMet", label: "PEOs MET" },
							{
								key: "aparSubmittedByJune30",
								label: "APAR by Jun 30 / Complete?",
							},
							{ key: "ctlSubmitted", label: "CTL Submitted / Closure %" },
							{ key: "systemicGapReported", label: "F39?" },
							{ key: "activeCapa", label: "Active F40?" },
							{ key: "surveysAtLeast60Pct", label: "Surveys ≥60%?" },
							{ key: "priorityNotes", label: "Notes" },
						],
						emptyText: "No program reviews recorded",
					},
				},
			],
		},
		{
			title: "Section C: CQI Action Completion Rate",
			blocks: [
				{
					type: "table",
					table: {
						path: "cqiCompletions",
						editable: true,
						columns: [
							{
								key: "programCode",
								label: "Program",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · Program code`,
							},
							{
								key: "programName",
								label: "Program Title",
								readOnly: true,
								source: `${PROGRAM_OUTCOMES} · Program Title`,
							},
							{
								key: "totalPlanned",
								label: "Actions Planned",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Planned row count`,
							},
							{
								key: "completed",
								label: "Completed",
								readOnly: true,
								source: `${CQI_ACTION_PLAN} · Implemented actions`,
							},
							{
								key: "completionRatePct",
								label: "Rate",
								format: "percent",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Completed ÷ planned × 100`,
							},
							{
								key: "benchmarkMet",
								label: "≥70%?",
								format: "yesNo",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Completion target`,
							},
							{
								key: "loopsClosed",
								label: "Loops Closed",
								readOnly: true,
								source: `${CLOSING_THE_LOOP} · Closed loops`,
							},
							{ key: "notes", label: "Notes", multiline: true },
							{
								key: "vpaaNotes",
								label: "VPAA Notes",
								multiline: true,
							},
						],
						filedColumns: [
							{ key: "programCode", label: "Program" },
							{ key: "programName", label: "Program Title" },
							{ key: "totalPlanned", label: "Actions Planned (F28)" },
							{ key: "completed", label: "Completed" },
							{ key: "completionRatePct", label: "Rate %", format: "percent" },
							{ key: "benchmarkMet", label: "≥70%?" },
							{ key: "loopsClosed", label: "Loops Closed" },
							{ key: "notes", label: "Notes" },
							{ key: "vpaaNotes", label: "VPAA Notes" },
						],
						emptyText: "No CQI completion data recorded",
					},
				},
			],
		},
		{
			title: "Section C-1: Statements Monitoring Report",
			blocks: [
				{
					type: "table",
					table: {
						path: "sectionC1.statementsMonitoring",
						editable: true,
						columns: [
							{
								key: "indicator",
								label: "Indicator",
								readOnly: true,
							},
							{ key: "target", label: "Target", readOnly: true },
							{
								key: "result",
								label: "Result",
								readOnly: true,
								source: `${ANNUAL_PROGRAM_REPORT}, ${ALUMNI_TRACER}, ${EMPLOYER_SURVEY}, ${PLO_SUMMARY} and ${PEO_REPORT}`,
							},
							{
								key: "met",
								label: "Met?",
								format: "yesNo",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Result vs target`,
							},
							{
								key: "decisionAction",
								label: "Decision / Action",
								multiline: true,
							},
						],
						emptyText: "No statements monitoring recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "Statements Monitoring Guide",
						columns: [
							{ key: "indicator", label: "Indicator" },
							{ key: "target", label: "Target" },
						],
						staticRows: [
							{
								indicator: "Stakeholder awareness of statements",
								target: "≥80% per group",
							},
							{
								indicator: "Agreement statements are relevant",
								target: "≥80%",
							},
							{
								indicator: "Updated alignment matrices",
								target: "100%",
							},
							{ indicator: "Goals traced to statements", target: "100%" },
							{
								indicator: "Graduates demonstrating GAs",
								target: "≥80%",
							},
							{ indicator: "PLO attainment", target: "Manual §3.4.1" },
							{ indicator: "PEO attainment", target: "Manual §7.1.12" },
							{
								indicator: "Units with dissemination evidence",
								target: "100%",
							},
						],
					},
				},
			],
		},
		{
			title: "Section C2: Institutional Quality Dashboard",
			blocks: [
				{
					type: "table",
					table: {
						path: "sectionC2.qualityDashboard",
						columns: [
							{ key: "indicator", label: "Indicator", readOnly: true },
							{
								key: "currentAy",
								label: "This AY",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Sections B and C`,
							},
							{
								key: "previous",
								label: "Previous",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Prior quality dashboard`,
							},
							{
								key: "change",
								label: "Change",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · This AY − previous`,
							},
							{ key: "target", label: "Target", readOnly: true },
							{
								key: "status",
								label: "Status",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Target check`,
							},
						],
						emptyText: "No institutional quality dashboard recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "Quality Dashboard Guide",
						columns: [
							{ key: "indicator", label: "Indicator" },
							{ key: "target", label: "Target" },
						],
						staticRows: [
							{ indicator: "APAR on time", target: "100%" },
							{ indicator: "CTL on time", target: "100%" },
							{ indicator: "PLOs MET institution-wide", target: "" },
							{ indicator: "PEOs MET institution-wide", target: "" },
							{ indicator: "CQI completion rate", target: "≥70%" },
							{ indicator: "CQI loops closed", target: "" },
							{
								indicator: "Systemic gaps new / open / closed",
								target: "",
							},
							{
								indicator: "CAPAs On Track / At-Risk / Unresolved",
								target: "",
							},
							{
								indicator: "Programs with surveys ≥60% response",
								target: "",
							},
						],
					},
				},
			],
		},
		{
			title: "Section D: Decisions and Priorities",
			blocks: [
				{
					type: "fields",
					fields: [
						{
							key: "decisions.institutionalPriorities",
							label: "D1. Top 3 Priorities",
							multiline: true,
						},
						{
							key: "decisions.capaStatusUpdates",
							label: "D2. CAPA Plans",
							multiline: true,
						},
						{
							key: "decisions.resourceAllocations",
							label: "D3. Resources",
							multiline: true,
						},
						{
							key: "decisions.policyUpdates",
							label: "D4. Policy Updates",
							multiline: true,
						},
						{
							key: "decisions.nonCompliantPrograms",
							label: "D5. Non-Compliant Programs",
							multiline: true,
						},
					],
				},
				{
					type: "table",
					table: {
						title: "D1. Top 3 Priorities",
						path: "sectionD.topPriorities",
						editable: true,
						addable: true,
						removable: true,
						maxRows: 3,
						addLabel: "Add priority",
						columns: [
							{ key: "no", label: "No.", readOnly: true },
							{ key: "priority", label: "Priority", multiline: true },
							{
								key: "evidence",
								label: "Evidence",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Sections B, C and C2`,
							},
							{ key: "office", label: "Office" },
							{ key: "timeline", label: "Timeline" },
							{ key: "kpi", label: "KPI" },
						],
						emptyText: "No institutional priorities recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "D2. CAPA Plans",
						path: "sectionD.capaPlans",
						editable: true,
						columns: [
							{
								key: "capaNo",
								label: "CAPA No.",
								readOnly: true,
								source: `${CAPA_PLAN} · CAPA number`,
							},
							{
								key: "program",
								label: "Program",
								readOnly: true,
								source: `${CAPA_PLAN} · Program`,
							},
							{
								key: "ploPeo",
								label: "PLO / PEO",
								readOnly: true,
								source: `${CAPA_PLAN} · Codes`,
							},
							{
								key: "aqauStatus",
								label: "AQAU Status",
								readOnly: true,
								source: `${CAPA_PLAN} · Progress status`,
							},
							{
								key: "decision",
								label: "Decision",
								options: ["Continue", "Revise", "Close"],
							},
							{ key: "notes", label: "Notes", multiline: true },
						],
						emptyText: "No CAPA decisions recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "D3. Resources",
						path: "sectionD.resources",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add resource decision",
						columns: [
							{ key: "item", label: "Item" },
							{ key: "programOffice", label: "Program / Office" },
							{ key: "linkedTo", label: "Linked To" },
							{ key: "amountStaff", label: "Amount / Staff" },
							{ key: "source", label: "Source" },
							{
								key: "status",
								label: "Status",
								options: ["Approved", "Deferred"],
							},
						],
						emptyText: "No resource decisions recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "D4. Policy Updates",
						path: "sectionD.policyUpdates",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add policy update",
						columns: [
							{ key: "document", label: "Document" },
							{
								key: "changeApproved",
								label: "Change Approved",
								multiline: true,
							},
							{
								key: "effectiveDate",
								label: "Effective Date",
								format: "date",
							},
							{ key: "office", label: "Office" },
						],
						emptyText: "No policy updates recorded",
					},
				},
				{
					type: "table",
					table: {
						title: "D5. Non-Compliant Programs",
						path: "sectionD.nonCompliantPrograms",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add non-compliant program",
						columns: [
							{
								key: "program",
								label: "Program",
								readOnly: true,
								source: `${INSTITUTIONAL_REVIEW} · Sections B and C`,
							},
							{
								key: "obligation",
								label: "Obligation",
								options: ["APAR", "CTL", "Systemic Gap Report overdue"],
							},
							{ key: "action", label: "Action", multiline: true },
							{
								key: "newDeadline",
								label: "New Deadline",
								format: "date",
							},
							{
								key: "reportedToPresident",
								label: "Reported to President?",
								format: "yesNo",
							},
						],
						emptyText: "No non-compliant programs recorded",
					},
				},
			],
		},
		{
			title: "Section E: Decision and Action Register",
			blocks: [
				{
					type: "table",
					table: {
						path: "sectionE.actionRegister",
						editable: true,
						addable: true,
						removable: true,
						addLabel: "Add action register entry",
						columns: [
							{ key: "decisionNo", label: "Decision No." },
							{
								key: "item",
								label: "Item",
								source: `${INSTITUTIONAL_REVIEW} · Section D`,
							},
							{
								key: "responsible",
								label: "Responsible",
								source: `${INSTITUTIONAL_REVIEW} · Section D office / responsible`,
							},
							{
								key: "dueDate",
								label: "Due",
								format: "date",
								source: `${INSTITUTIONAL_REVIEW} · Section D timeline`,
							},
							{
								key: "linkedTo",
								label: "Linked To (D1–D5)",
								options: ["D1", "D2", "D3", "D4", "D5"],
								source: `${INSTITUTIONAL_REVIEW} · Section D`,
							},
						],
						emptyText: "No action register entries recorded",
					},
				},
			],
		},
		{
			title: "Section F: Approval and Distribution",
			blocks: [
				{
					type: "checklist",
					items: [
						{ key: "sectionF.distribution.allDeans", label: "All Deans" },
						{ key: "sectionF.distribution.aqau", label: "AQAU" },
						{
							key: "sectionF.distribution.programChairs",
							label: "Program Chairs",
						},
						{ key: "sectionF.distribution.other", label: "Other" },
					],
				},
				{
					type: "fields",
					fields: [
						{
							key: "sectionF.otherDistribution",
							label: "Other Distribution",
						},
						{
							key: "sectionF.distributionDate",
							label: "Distribution Date",
							format: "date",
						},
					],
				},
			],
			signatures: [
				{
					role: "Prepared by (QA Director / VPAA)",
					nameKey: "signatures.qaDirector",
				},
				{
					role: "Approved by (School President)",
					nameKey: "signatures.president",
				},
			],
		},
	],
};
